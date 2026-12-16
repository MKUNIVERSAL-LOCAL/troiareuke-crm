/**
 * branchStatsRule — 본사 샵별 상세 통계의 순수 규칙 (오너 2026-12-16 "어드민도 샵별로의 통계를 좀더 자세히").
 *  - 입력: 지점 하나의 서버 행(결제·시술 기록·회차권·예약·제품 판매·고객). 서버는 snake_case 로 저장하고, 옛 행은 camelCase 일 수 있다.
 *  - 기간: 일·월·분기·년(시작~끝 날짜, 끝 포함). 직전 같은 길이 기간과 비교한다.
 *  - 매출 = 기간 안 '완료' 결제 금액 합(환불은 따로) — 서버 통계(/api/admin/analytics)와 같은 기준.
 *  - 관리 매출 = 기간 안 시술로 차감된 회차 × 회당 가격(careRevenueRule — 지점 매출·손익 화면의 관리 매출 탭과 같은 규칙).
 *  - 회원권 잔액 = 지금 남은 회차 × 회당 가격(기간과 무관, 지금 시점). 기간제(총 회차 없음)는 셀 수 없어 뺀다.
 *  - 노쇼율·취소율 = 기간 안 예약 중 노쇼·취소 비율. 예약이 없으면 null(0% 로 꾸미지 않는다).
 *  - 재방문 = 기간 안에 시술받은 고객 중 기간 시작 전에도 시술 기록이 있는 고객.
 */
import { careRevenueRows, type CareLog, type CareProgram } from './careRevenueRule';

export type Row = Record<string, unknown>;
export type PeriodKind = 'day' | 'month' | 'quarter' | 'year';
export interface Range { from: string; to: string; label: string }

export interface BranchStatRaw {
  branchId: string;
  branchName: string;
  payments: Row[];
  treatments: Row[];
  customerPrograms: Row[];
  reservations: Row[];
  productSales: Row[];
  customers: Row[];
}

export interface StaffStat { name: string; treatments: number; careRevenue: number; productSales: number; reservationsDone: number }
export interface RankItem { label: string; count: number; amount: number }

export interface BranchStats {
  revenue: number;
  refunded: number;
  paymentCount: number;
  avgTicket: number;
  discount: number;
  revenueByType: { program: number; product: number; treatment: number; other: number };
  careRevenue: number;
  careSessions: number;
  passSold: number;
  passSoldCount: number;
  passBalance: number;
  productSales: number;
  productQty: number;
  reservations: number;
  completed: number;
  noshow: number;
  cancelled: number;
  noshowRate: number | null;
  cancelRate: number | null;
  newCustomers: number;
  visitors: number;
  returning: number;
  staff: StaffStat[];
  topPrograms: RankItem[];
  topProducts: RankItem[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, (m || 1) - 1, d || 1)); };

/** anchor(YYYY-MM-DD)가 속한 기간 */
export function periodRange(kind: PeriodKind, anchor: string): Range {
  const a = parse(anchor);
  const y = a.getUTCFullYear(), m = a.getUTCMonth();
  if (kind === 'day') return { from: iso(a), to: iso(a), label: `${y}년 ${m + 1}월 ${a.getUTCDate()}일` };
  if (kind === 'month') return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))), label: `${y}년 ${m + 1}월` };
  if (kind === 'quarter') {
    const q = Math.floor(m / 3);
    return { from: iso(new Date(Date.UTC(y, q * 3, 1))), to: iso(new Date(Date.UTC(y, q * 3 + 3, 0))), label: `${y}년 ${q + 1}분기` };
  }
  return { from: `${y}-01-01`, to: `${y}-12-31`, label: `${y}년` };
}

/** 기간 단위로 anchor 를 앞뒤로 옮긴다(달 끝 날짜 넘침 없이 1일 기준) */
export function shiftAnchor(kind: PeriodKind, anchor: string, delta: number): string {
  const a = parse(anchor);
  if (kind === 'day') return iso(new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate() + delta)));
  const months = kind === 'month' ? 1 : kind === 'quarter' ? 3 : 12;
  return iso(new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + delta * months, 1)));
}

/** 직전 같은 단위 기간(이달 → 지난달, 이번 분기 → 지난 분기) */
export function previousRange(kind: PeriodKind, anchor: string): Range {
  return periodRange(kind, shiftAnchor(kind, anchor, -1));
}

const pick = (r: Row, ...keys: string[]): unknown => { for (const k of keys) if (r[k] !== undefined && r[k] !== null) return r[k]; return undefined; };
const str = (r: Row, ...keys: string[]) => { const v = pick(r, ...keys); return typeof v === 'string' ? v : v === undefined ? '' : String(v); };
const num = (r: Row, ...keys: string[]) => { const v = Number(pick(r, ...keys)); return Number.isFinite(v) ? v : 0; };
const day = (r: Row, ...keys: string[]) => str(r, ...keys).slice(0, 10);
const inRange = (d: string, g: Range) => d !== '' && d >= g.from && d <= g.to;

function bump<T>(m: Map<string, T>, key: string, init: () => T, f: (t: T) => void) {
  let t = m.get(key); if (!t) { t = init(); m.set(key, t); } f(t);
}

function rank(m: Map<string, RankItem>, topN: number): RankItem[] {
  return [...m.values()].sort((a, b) => b.amount - a.amount || b.count - a.count || a.label.localeCompare(b.label, 'ko')).slice(0, topN);
}

export function branchStats(raw: BranchStatRaw, g: Range, topN = 5): BranchStats {
  // 결제
  let revenue = 0, refunded = 0, paymentCount = 0, discount = 0;
  const byType = { program: 0, product: 0, treatment: 0, other: 0 };
  for (const p of raw.payments) {
    if (!inRange(day(p, 'payment_date', 'paymentDate'), g)) continue;
    const status = str(p, 'status'), amount = num(p, 'amount');
    if (status === 'refunded') { refunded += amount; continue; }
    if (status !== 'completed') continue;
    revenue += amount; paymentCount += 1; discount += num(p, 'discount_amount', 'discountAmount');
    const t = str(p, 'type');
    if (t === 'program') byType.program += amount;
    else if (t === 'product') byType.product += amount;
    else if (t === 'single_treatment') byType.treatment += amount;
    else byType.other += amount;
  }

  // 회차권 — 관리 매출 규칙에 넘길 모양으로
  const programs: CareProgram[] = raw.customerPrograms.map(p => ({
    id: str(p, 'id'),
    pricePaid: num(p, 'price_paid', 'pricePaid'),
    totalSessions: pick(p, 'total_sessions', 'totalSessions') == null ? null : num(p, 'total_sessions', 'totalSessions'),
    usedSessions: num(p, 'used_sessions', 'usedSessions'),
    programName: str(p, 'program_name', 'programName'),
  }));
  let passSold = 0, passSoldCount = 0, passBalance = 0;
  for (const p of raw.customerPrograms) {
    if (inRange(day(p, 'purchase_date', 'purchaseDate'), g)) { passSold += num(p, 'price_paid', 'pricePaid'); passSoldCount += 1; }
  }
  for (const p of programs) {
    if (!p.totalSessions || p.totalSessions <= 0) continue;
    const left = Math.max(0, p.totalSessions - (p.usedSessions ?? 0));
    passBalance += Math.round((p.pricePaid / p.totalSessions) * left);
  }

  // 시술 기록 — 관리 매출·방문·직원
  const logs: CareLog[] = raw.treatments.map(t => ({
    id: str(t, 'id'),
    treatmentDate: day(t, 'treatment_date', 'treatmentDate'),
    customerProgramId: str(t, 'customer_program_id', 'customerProgramId') || undefined,
    sessionsUsed: num(t, 'sessions_used', 'sessionsUsed'),
    programName: str(t, 'program_name', 'programName'),
    staffName: str(t, 'staff_name', 'staffName'),
  }));
  const care = careRevenueRows('', logs, programs).filter(r => inRange(r.date, g));
  const careRevenue = care.reduce((s, r) => s + r.amount, 0);
  const careSessions = care.reduce((s, r) => s + r.sessions, 0);

  const staff = new Map<string, StaffStat>();
  const staffOf = (name: string) => name.trim() || '미지정';
  const newStaff = (name: string) => () => ({ name, treatments: 0, careRevenue: 0, productSales: 0, reservationsDone: 0 });
  const programRank = new Map<string, RankItem>();
  for (const r of care) {
    const n = staffOf(r.staffName);
    bump(staff, n, newStaff(n), s => { s.careRevenue += r.amount; });
    const label = r.programName || '(이름 없음)';
    bump(programRank, label, () => ({ label, count: 0, amount: 0 }), x => { x.count += r.sessions; x.amount += r.amount; });
  }

  const visitors = new Set<string>(), before = new Set<string>();
  for (const t of raw.treatments) {
    const d = day(t, 'treatment_date', 'treatmentDate'), c = str(t, 'customer_id', 'customerId');
    if (c && d && d < g.from) before.add(c);
    if (!inRange(d, g)) continue;
    if (c) visitors.add(c);
    const n = staffOf(str(t, 'staff_name', 'staffName'));
    bump(staff, n, newStaff(n), s => { s.treatments += 1; });
  }
  const returning = [...visitors].filter(c => before.has(c)).length;

  // 제품 판매
  let productSales = 0, productQty = 0;
  const productRank = new Map<string, RankItem>();
  for (const s of raw.productSales) {
    if (!inRange(day(s, 'sale_date', 'saleDate'), g)) continue;
    const amount = num(s, 'total_price', 'totalPrice'), qty = num(s, 'quantity');
    productSales += amount; productQty += qty;
    const label = str(s, 'product_name', 'productName') || '(이름 없음)';
    bump(productRank, label, () => ({ label, count: 0, amount: 0 }), x => { x.count += qty; x.amount += amount; });
    const n = staffOf(str(s, 'staff_name', 'staffName'));
    bump(staff, n, newStaff(n), x => { x.productSales += amount; });
  }

  // 예약
  let reservations = 0, completed = 0, noshow = 0, cancelled = 0;
  for (const r of raw.reservations) {
    if (!inRange(day(r, 'date'), g)) continue;
    reservations += 1;
    const st = str(r, 'status');
    if (st === 'completed') {
      completed += 1;
      const n = staffOf(str(r, 'staff_name', 'staffName'));
      bump(staff, n, newStaff(n), s => { s.reservationsDone += 1; });
    } else if (st === 'noshow') noshow += 1;
    else if (st === 'cancelled') cancelled += 1;
  }

  const newCustomers = raw.customers.filter(c => inRange(day(c, 'registered_at', 'registeredAt'), g)).length;

  return {
    revenue, refunded, paymentCount, avgTicket: paymentCount ? Math.round(revenue / paymentCount) : 0, discount,
    revenueByType: byType,
    careRevenue, careSessions, passSold, passSoldCount, passBalance,
    productSales, productQty,
    reservations, completed, noshow, cancelled,
    noshowRate: reservations ? noshow / reservations : null,
    cancelRate: reservations ? cancelled / reservations : null,
    newCustomers, visitors: visitors.size, returning,
    staff: [...staff.values()]
      .filter(s => s.treatments || s.careRevenue || s.productSales || s.reservationsDone)
      .sort((a, b) => (b.careRevenue + b.productSales) - (a.careRevenue + a.productSales) || b.treatments - a.treatments || a.name.localeCompare(b.name, 'ko')),
    topPrograms: rank(programRank, topN),
    topProducts: rank(productRank, topN),
  };
}

/** 직전 기간 대비 증감률(%) — 직전이 0 이면 비교할 수 없어 null */
export function changeRate(now: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((now - prev) / Math.abs(prev)) * 1000) / 10;
}
