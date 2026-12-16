import { notify } from '../../lib/notify';
import { useDataRefreshed } from '../../hooks/useDataRefreshed';
import { askConfirm } from '../../lib/confirmDialog';
import { useOverlayClose, useFocusTrap } from '../../lib/overlayStack';
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { createSubmitLock } from '../../lib/submitLock';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  TrendingUp, TrendingDown, Plus, X, CheckCircle, DollarSign,
  ShoppingBag, Scissors, ChevronLeft, ChevronRight, Pencil, Trash2, Search, Layers,
  Receipt, FileText, CreditCard
} from 'lucide-react';
import ChartFallback from '../../components/charts/ChartFallback';
const DailySalesChart = lazy(() => import('../../components/charts/DailySalesChart')); // recharts는 첫 화면 번들에서 분리 (2026-11-18)
const PnlTrendChart = lazy(() => import('../../components/charts/PnlTrendChart'));
import { PaymentStore, CustomerStore, CustomerProgramStore, TreatmentLogStore, SettingsStore } from '../../lib/store';
import RevenueMetricsCard from '../../components/RevenueMetricsCard';
import { monthMetrics } from '../../lib/revenueMetricsRule';
import { careRevenueRows, careRevenueTotal } from '../../lib/careRevenueRule'; // 관리 매출 탭 (오너 12-16)
import { newCustomerRows, discountRows, unusedBalanceRows } from '../../lib/revenueDrilldownRule'; // 지표 근거 보기 (260)
import { confirmIfDuplicatePayment } from '../../lib/duplicatePayment'; // 중복 결제 의심 경고 (264, GAP P-4)
import { monthCloseBlock, isMonthClosed, monthlyTarget } from '../../lib/monthClose';
import { isAdminRole } from '../../lib/permissions';
import { getLastPaymentMethod, rememberPaymentMethod } from '../../lib/lastUsed';
import CustomerCombobox from '../../components/ui/CustomerCombobox';
import Header from '../../components/layout/Header';
import DateQuickChips from '../../components/ui/DateQuickChips';
import { useAuth } from '../../contexts/AuthContext';
import { ExpenseStore, loadExpenses } from '../../lib/expenseStore';
import type { Payment, PaymentMethod, Expense, ExpenseCategory, CustomerProgram } from '../../types';
import { EXPENSE_CATEGORIES, COGS_CATEGORIES } from '../../types';

import { formatPrice, formatDate, todayISO as today, parseISODate, toManwon } from '../../lib/format';
import { usedSessionsFor } from '../../lib/programSessions';
import { splitPercent } from '../../lib/percent';
import { countPaymentUnits } from '../../lib/paymentCount';
import PaymentMethodPicker from '../../components/PaymentMethodPicker';
import PaymentLinkModal from '../../components/PaymentLinkModal';
import { isPaymentLinkAvailable, fetchPgConfig } from '../../lib/paymentLinks';
import { growthPct } from '../../lib/growth';
import { tagRefund, refundedOn, memoWithoutRefundTag } from '../../lib/refundDate';
import { parseAmount, isISODate } from '../../lib/inputRules';
import { getAllPaymentMethods } from '../../lib/paymentMethods';
import { suggestRebookFor, type RebookTarget } from '../../lib/rebook'; // 결제 직후 다음 방문 예약 유도 (231, GAP R-11)
import { exportReceiptPdf } from '../../lib/receiptPdf'; // 결제 영수증 PDF (235, GAP P-9)
import { splitPaymentNote } from '../../lib/receiptRule'; // 분할 결제 요약 (238, 리뷰 M-1)
import { logRebookShown, logRebookClicked, rebookStatsFor } from '../../lib/rebookLog'; // 재예약 안내 성과 기록 (243)
import { describeRebookSummary, REBOOK_STATS_CAVEAT } from '../../lib/rebookStatsRule';
import { CalendarPlus, ReceiptText } from 'lucide-react';
// 로컬(KST) 기준 — toISOString()은 UTC라 매월 1일 오전에 지난달로 어긋남
function getYearMonth(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }

type PnlPeriodMode = 'month' | 'quarter' | 'year';

/** 기준 월(YYYY-MM)과 기간 모드로 손익 집계 대상 월 목록을 만든다 */
function periodMonths(viewMonth: string, mode: PnlPeriodMode, shift = 0): string[] {
  const [y, m] = viewMonth.split('-').map(Number);
  if (mode === 'month') {
    const d = new Date(y, m - 1 + shift, 1);
    return [getYearMonth(d)];
  }
  if (mode === 'quarter') {
    const qStartMonth = Math.floor((m - 1) / 3) * 3; // 0,3,6,9
    const start = new Date(y, qStartMonth + shift * 3, 1);
    return [0, 1, 2].map(i => getYearMonth(new Date(start.getFullYear(), start.getMonth() + i, 1)));
  }
  const year = y + shift;
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
}

function periodLabel(months: string[], mode: PnlPeriodMode): string {
  const [y, m] = months[0].split('-').map(Number);
  if (mode === 'month') return `${y}년 ${m}월`;
  if (mode === 'quarter') return `${y}년 ${Math.floor((m - 1) / 3) + 1}분기`;
  return `${y}년`;
}


export default function Sales() {
  const { user: authUser } = useAuth(); // 전화번호 마스킹 기준 역할 (리뷰 2026-11-18)
  const [tab, setTab] = useState<'overview' | 'list' | 'care' | 'expense' | 'pnl'>('overview');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // 결제 직후 "다음 방문 예약" 추천 (231) — 이미 다가오는 예약이 있으면 null 이라 뜨지 않는다
  const [rebook, setRebook] = useState<RebookTarget | null>(null);
  // 그 추천이 예약으로 이어졌는지 세기 위한 기록 id (243) — 저장 실패면 null 이고 지표에 안 들어간다
  const [rebookLogId, setRebookLogId] = useState<string | null>(null);
  const [rebookTick, setRebookTick] = useState(0);
  const [viewMonth, setViewMonth] = useState(getYearMonth(new Date()));
  const [listSearch, setListSearch] = useState('');
  const [listType, setListType] = useState<'all' | Payment['type']>('all');
  const [listMethod, setListMethod] = useState<'all' | PaymentMethod>('all');

  // 지출(매입) 상태
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  useOverlayClose(showModal, closeModal, { escape: false }); // Android 뒤로가기 — 결제 등록 폼은 Esc 제외
  useOverlayClose(showExpenseModal, closeExpenseModal, { escape: false });
  const payModalRef = useRef<HTMLDivElement>(null);
  const expenseModalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(showModal, payModalRef); // 첫 입력란 포커스·Tab 순환·닫힐 때 복원
  useFocusTrap(showExpenseModal, expenseModalRef);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [pnlMode, setPnlMode] = useState<PnlPeriodMode>('month');

  // 결제 요청 링크 (NAS 서버 모드 전용)
  const [showPaymentLinkModal, setShowPaymentLinkModal] = useState(false);
  // PG 계약 전엔 모달을 열어야 "준비 중"을 알 수 있었다 — 버튼 라벨에 미리 표시 (9차 점검 #19). 조회 실패는 라벨 그대로(모달이 안내)
  const [pgEnabled, setPgEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isPaymentLinkAvailable) return;
    fetchPgConfig().then(c => setPgEnabled(c.enabled)).catch(() => setPgEnabled(null));
  }, []);
  const payLinkLabel = pgEnabled === false ? '결제 요청 (준비 중)' : '결제 요청';

  const emptyExpenseForm = {
    expenseDate: today(),
    category: '제품 매입' as ExpenseCategory,
    vendor: '',
    description: '',
    amount: '',
    paymentMethod: '카드' as PaymentMethod,
    memo: '',
  };
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);

  // 결제 등록 폼
  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    type: 'single_treatment' as Payment['type'],
    amount: '',
    paymentMethod: (getLastPaymentMethod() ?? '카드') as PaymentMethod, // 지난번 결제수단 (입력 속도 감사 2026-11-18)
    paymentDate: today(),
    memo: '',
    discountAmount: '0',
    status: 'completed' as Payment['status'],
    referenceId: '', // 예약 완료 처리에서 넘어온 결제 → 예약 id (중복 등록 방지·예약 상세의 [결제 등록하기] 노출 판단, pendingCompletion.registeredPaymentsFor)
  });

  const customers = useMemo(() => CustomerStore.getAll(), []);
  const payableCustomers = useMemo(() => customers.filter(c => c.isActive !== false || c.id === form.customerId), [customers, form.customerId]); // 익명화 고객은 새 결제 대상에서 빼되 수정 중인 결제의 고객은 남긴다 (11차 #M11) — 인라인 filter 는 콤보박스 메모를 매 렌더 깨뜨린다 (리뷰 #L3)

  // 시술 기록 저장 → 결제 연계 / 대시보드 빠른 작업: ?new=1(&customer=&amount=&memo=&reference=) 이면 등록 모달을 프리필해 연다 (2026-11-17, reference 2026-11-18)
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // 결제 행의 고객명 → 고객 상세 (2026-11-18)
  const customerLink = (p: Payment, fallback: string) => p.customerId ? (
    <button type="button" onClick={() => navigate(`/customers?open=${encodeURIComponent(p.customerId!)}`)}
      className="inline max-w-full truncate align-bottom hover:underline text-left" title="고객 상세 열기">{p.customerName || fallback}</button>
  ) : (p.customerName || fallback);
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    const customerId = searchParams.get('customer') || '';
    const customer = customerId ? customers.find(c => c.id === customerId) : undefined;
    const amount = searchParams.get('amount') || '';
    setForm(prev => ({
      ...prev,
      customerId: customer ? customer.id : prev.customerId,
      customerName: customer ? customer.name : prev.customerName,
      amount: amount || prev.amount,
      memo: searchParams.get('memo') || prev.memo,
      type: 'single_treatment',
      referenceId: searchParams.get('reference') || '',
    }));
    setShowModal(true);
    setSearchParams({}, { replace: true }); // 1회 캡처 후 URL 정리 — 뒤로가기 때 프리필 모달이 다시 뜨지 않게 (리뷰 2026-11-17)
  }, [searchParams, setSearchParams, customers]);

  // 수정 중인 원본 결제 (환불 가드·프로그램 타입 유지에 사용)
  const editingPayment = useMemo(
    () => (editingId ? payments.find(p => p.id === editingId) : undefined),
    [editingId, payments]
  );

  useEffect(() => {
    loadPayments();
    refreshExpenses();
    // NAS 서버에서 지출 원장 최신화 (실패 시 localStorage 캐시 유지)
    loadExpenses().then(ok => { refreshExpenses(); if (!ok) notify('서버에서 지출 원장을 받지 못해 이 기기에 저장된 기록을 표시합니다.'); }).catch(() => {});
  }, []);

  function loadPayments() {
    setPayments(PaymentStore.getAll());
  }

  function refreshExpenses() {
    setExpenses(ExpenseStore.getAll());
  }
  useDataRefreshed(() => { loadPayments(); refreshExpenses(); setMetricsTick(t => t + 1); }); // (16차 #H3) 다른 기기의 마감·목표·고객도 반영 (149 리뷰 L-2)

  // 현재 보는 월 데이터
  const monthPayments = useMemo(
    () => payments.filter(p => p.paymentDate.startsWith(viewMonth) && p.status === 'completed'),
    [payments, viewMonth]
  );

  // 결제 내역 탭용: 환불/대기 상태도 함께 표시 (통계에는 미포함)
  const monthAllPayments = useMemo(
    () => payments.filter(p => p.paymentDate.startsWith(viewMonth)),
    [payments, viewMonth]
  );

  // 이달에 환불 "처리"한 금액 — 매출 정의(결제일 기준)와 별개로 보조 표시 (10차 #M1)
  const monthRefunded = useMemo(() => payments.filter(p => (refundedOn(p) || '').startsWith(viewMonth)).reduce((s, p) => s + p.amount, 0), [payments, viewMonth]);
  // 이번 달 집계 — 기타(other) 포함해야 총매출과 비중 합이 일치
  const thisSummary = useMemo(() => ({
    treatment: monthPayments.filter(p => p.type === 'program' || p.type === 'single_treatment').reduce((s, p) => s + p.amount, 0),
    product: monthPayments.filter(p => p.type === 'product').reduce((s, p) => s + p.amount, 0),
    other: monthPayments.filter(p => p.type === 'other').reduce((s, p) => s + p.amount, 0),
    total: monthPayments.reduce((s, p) => s + p.amount, 0),
    count: countPaymentUnits(monthPayments), // 분할 결제 2행 = 1건 — 마감 요약·대시보드와 같은 정의 (금액 감사 2026-11-20)
    paidCount: countPaymentUnits(monthPayments.filter(p => p.amount > 0)), // 0원 회차권(이벤트)은 건당 평균에서 제외 (10차 #M8)
    shares: splitPercent([
      monthPayments.filter(p => p.type === 'program' || p.type === 'single_treatment').reduce((s, p) => s + p.amount, 0),
      monthPayments.filter(p => p.type === 'product').reduce((s, p) => s + p.amount, 0),
      monthPayments.filter(p => p.type === 'other').reduce((s, p) => s + p.amount, 0),
    ]), // [시술, 제품, 기타] 비중 — 합이 100 (10차 #L3)
  }), [monthPayments]);

  const listPayments = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    return [...monthAllPayments]
      .filter(payment => {
        const typeMatches = listType === 'all' || payment.type === listType;
        const methodMatches = listMethod === 'all' || payment.paymentMethod === listMethod;
        const searchMatches = !query || [
          payment.customerName || '',
          payment.typeLabel,
          payment.paymentMethod,
          payment.memo || '',
        ].some(value => value.toLowerCase().includes(query));
        return typeMatches && methodMatches && searchMatches;
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [monthAllPayments, listSearch, listType, listMethod]);

  // 합계는 완료 결제만 (환불/대기 제외)
  const listTotal = useMemo(
    () => listPayments.filter(p => p.status === 'completed').reduce((sum, payment) => sum + payment.amount, 0),
    [listPayments],
  );

  // 지난 달 집계
  const lastSummary = useMemo(() => {
    const d = parseISODate(viewMonth + '-01'); // new Date('YYYY-MM-01')은 UTC 자정 — 서쪽 시간대에서 한 달이 어긋난다 (금액 감사 2026-11-20)
    d.setMonth(d.getMonth() - 1);
    const lastMonth = getYearMonth(d);
    const lastPayments = payments.filter(p => p.paymentDate.startsWith(lastMonth) && p.status === 'completed');
    return { total: lastPayments.reduce((s, p) => s + p.amount, 0) };
  }, [payments, viewMonth]);

  // 일별 차트 데이터
  const dailyChartData = useMemo(() => {
    const daysInMonth = new Date(parseInt(viewMonth.split('-')[0]), parseInt(viewMonth.split('-')[1]), 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      const dateStr = `${viewMonth}-${day}`;
      const dayPayments = monthPayments.filter(p => p.paymentDate === dateStr);
      return {
        day: `${i + 1}일`,
        시술: toManwon(dayPayments.filter(p => p.type === 'program' || p.type === 'single_treatment').reduce((s, p) => s + p.amount, 0)),
        제품: toManwon(dayPayments.filter(p => p.type === 'product').reduce((s, p) => s + p.amount, 0)),
        기타: toManwon(dayPayments.filter(p => p.type === 'other').reduce((s, p) => s + p.amount, 0)),
        total: dayPayments.reduce((s, p) => s + p.amount, 0),
      };
    });
  }, [monthPayments, viewMonth]);

  // 결제 수단 분포
  const methodData = useMemo(() => {
    const counts: Record<string, number> = {};
    monthPayments.forEach(p => { counts[p.paymentMethod] = (counts[p.paymentMethod] || 0) + p.amount; });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [monthPayments]);

  // ─── 지출(매입) 집계 — 지출 탭은 월 단위 ─────────────────────
  const monthExpenses = useMemo(
    () => expenses.filter(x => x.expenseDate.startsWith(viewMonth)),
    [expenses, viewMonth]
  );

  const expenseList = useMemo(
    () => monthExpenses
      .filter(x => expenseCategoryFilter === 'all' || x.category === expenseCategoryFilter)
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate)),
    [monthExpenses, expenseCategoryFilter]
  );

  const expenseSummary = useMemo(() => {
    const cogs = monthExpenses.filter(x => COGS_CATEGORIES.includes(x.category)).reduce((s, x) => s + x.amount, 0);
    const total = monthExpenses.reduce((s, x) => s + x.amount, 0);
    return { total, cogs, sga: total - cogs, count: monthExpenses.length };
  }, [monthExpenses]);

  // ─── 손익계산서 집계 (월/분기/연도) ──────────────────────────
  const pnl = useMemo(() => {
    const months = periodMonths(viewMonth, pnlMode);
    const prevMonths = periodMonths(viewMonth, pnlMode, -1);
    const calc = (ms: string[]) => {
      const set = new Set(ms);
      const pays = payments.filter(p => p.status === 'completed' && set.has(p.paymentDate.slice(0, 7)));
      const exps = expenses.filter(x => set.has(x.expenseDate.slice(0, 7)));
      const revenue = {
        treatment: pays.filter(p => p.type === 'program' || p.type === 'single_treatment').reduce((s, p) => s + p.amount, 0),
        product: pays.filter(p => p.type === 'product').reduce((s, p) => s + p.amount, 0),
        other: pays.filter(p => p.type === 'other').reduce((s, p) => s + p.amount, 0),
        total: pays.reduce((s, p) => s + p.amount, 0),
      };
      const byCategory: Partial<Record<ExpenseCategory, number>> = {};
      exps.forEach(x => { byCategory[x.category] = (byCategory[x.category] || 0) + x.amount; });
      const totalExpense = exps.reduce((s, x) => s + x.amount, 0);
      const cogs = COGS_CATEGORIES.reduce((s, c) => s + (byCategory[c] || 0), 0);
      const sga = totalExpense - cogs;
      const grossProfit = revenue.total - cogs;
      const operatingProfit = grossProfit - sga;
      return { revenue, byCategory, totalExpense, cogs, sga, grossProfit, operatingProfit };
    };
    return {
      months,
      label: periodLabel(months, pnlMode),
      prevLabel: periodLabel(prevMonths, pnlMode),
      cur: calc(months),
      prev: calc(prevMonths),
    };
  }, [payments, expenses, viewMonth, pnlMode]);

  // 손익 추이 차트 — 월간 모드는 최근 6개월, 분기/연간은 기간 내 월별 (만원)
  const pnlTrend = useMemo(() => {
    const months = pnlMode === 'month'
      ? Array.from({ length: 6 }, (_, i) => {
          const [y, m] = viewMonth.split('-').map(Number);
          return getYearMonth(new Date(y, m - 1 - (5 - i), 1));
        })
      : pnl.months;
    return months.map(mo => {
      const rev = payments.filter(p => p.status === 'completed' && p.paymentDate.startsWith(mo)).reduce((s, p) => s + p.amount, 0);
      const exp = expenses.filter(x => x.expenseDate.startsWith(mo)).reduce((s, x) => s + x.amount, 0);
      return {
        month: `${parseInt(mo.split('-')[1], 10)}월`,
        매출: toManwon(rev),
        지출: toManwon(exp),
        이익: toManwon(rev - exp),
      };
    });
  }, [pnlMode, pnl.months, payments, expenses, viewMonth]);

  // 월 이동 — 손익 탭에서는 선택한 기간 단위(분기/연도)만큼 이동
  function changeMonth(delta: number) {
    const step = tab === 'pnl' ? (pnlMode === 'quarter' ? 3 : pnlMode === 'year' ? 12 : 1) : 1;
    const d = parseISODate(viewMonth + '-01'); // new Date('YYYY-MM-01')은 UTC 자정 — 서쪽 시간대에서 한 달이 어긋난다 (금액 감사 2026-11-20)
    d.setMonth(d.getMonth() + delta * step);
    setViewMonth(getYearMonth(d));
  }

  const resetForm = () => setForm({ customerId: '', customerName: '', type: 'single_treatment', amount: '', paymentMethod: (getLastPaymentMethod() ?? '카드') as PaymentMethod, paymentDate: today(), memo: '', discountAmount: '0', status: 'completed', referenceId: '' });

  const saveLock = useRef(createSubmitLock());
  function closeModal() {
    saveLock.current.release(); // 폼을 닫으면 다시 저장할 수 있게 (221)
    setShowModal(false);
    setEditingId(null);
    resetForm();
  }

  // 결제 수정 — 목록에서 편집 클릭 시 폼 채우고 모달 오픈
  function openEdit(p: Payment) {
    setForm({
      customerId: p.customerId || '',
      customerName: p.customerName || '',
      type: p.type,
      amount: String(p.amount),
      paymentMethod: p.paymentMethod,
      paymentDate: p.paymentDate,
      memo: memoWithoutRefundTag(p.memo), // 목록처럼 [환불 날짜] 태그는 숨긴다 — 사용자가 지우면 마감 "환불 처리" 집계가 영구히 빠졌다(저장 때 다시 붙임) (리뷰 #M4)
      discountAmount: String(p.discountAmount || 0),
      status: p.status,
      referenceId: p.referenceId || '',
    });
    setEditingId(p.id);
    setShowModal(true);
  }

  // 결제 삭제 — 판매 기록과 연결된 제품 결제(referenceId)는 차단 (PaymentStore.delete는 재고·판매기록을 복구하지 않아
  // 수정 모달의 환불 차단과 동일한 크로스 모듈 불일치 발생). 연결 없는 옛 제품 결제는 일반 결제처럼 지운다 (UX 점검 2026-11-19)
  async function handleDelete(p: Payment) {
    if (p.type === 'product' && p.referenceId) {
      notify('제품 결제는 여기서 삭제하면 재고·판매 기록과 어긋납니다. [제품/재고 > 판매 기록]에서 판매 취소를 사용해주세요.');
      return;
    }
    // 회차권 결제도 같은 이유 — 지우면 회차권만 남아 계속 차감된다. 고객 상세 [관리] > [등록 취소]가 결제와 회차권을 함께 지운다 (정합성 감사 2026-11-19)
    const linkedProgram = p.type === 'program' && p.referenceId ? CustomerProgramStore.getById(p.referenceId) : undefined;
    if (linkedProgram) {
      // [등록 취소]는 한 번도 쓰지 않은 회차권에만 있다 — 쓴 회차권은 환불 경로로 (리뷰 2026-11-19). 사용 회차는 기록 기준 (리뷰 #L4)
      const usedLinked = usedSessionsFor(linkedProgram);
      notify(usedLinked > 0
        ? `이미 ${usedLinked}회 사용한 회차권의 결제는 삭제할 수 없습니다. 고객 상세의 [관리]에서 완료 처리한 뒤 이 결제를 [수정] > 환불로 바꿔주세요.`
        : '회차권 결제는 여기서 지우면 회차권만 남아 계속 차감됩니다. 고객 상세의 해당 프로그램 [관리] > [등록 취소]로 결제와 회차권을 함께 지워주세요.');
      return;
    }
    { const blocked = monthCloseBlock(p.paymentDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    if (!(await askConfirm({ title: '결제 삭제', message: `${formatDate(p.paymentDate)} · ${p.customerName || '고객'} · ${formatPrice(p.amount)} 결제를 삭제할까요?\n삭제 시 고객 누적 결제액에서도 차감됩니다.`, confirmLabel: '삭제', danger: true }))) return; // 앱 확인창 (15차 #H3)
    PaymentStore.delete(p.id);
    loadPayments();
  }

  // 결제 등록/수정
  // 결제 1건 → 영수증 PDF (235). 실패하면 사유를 알린다(조용히 아무 일도 안 일어나는 버튼 금지)
  const [receiptBusy, setReceiptBusy] = useState<string | null>(null);
  async function handleReceipt(p: Payment & { typeLabel?: string }) {
    setReceiptBusy(p.id);
    try {
      // 같은 건(같은 예약·회차권)에 결제가 나뉘어 있으면 합계를 함께 적는다 — 한 장만 보면 절반 금액만 보였다 (238, 리뷰 M-1)
      const siblings = p.referenceId
        ? PaymentStore.getAll().filter(q => q.referenceId === p.referenceId && q.type === p.type)
        : [p];
      const result = await exportReceiptPdf(
        {
          paymentDate: p.paymentDate,
          amount: p.amount,
          discountAmount: p.discountAmount,
          paymentMethod: p.paymentMethod,
          typeLabel: p.typeLabel,
          status: p.status,
          splitNote: splitPaymentNote(siblings) ?? undefined,
        },
        p.customerId ? (CustomerStore.getById(p.customerId)?.name ?? null) : null,
      );
      const docName = p.status === 'pending' ? '결제 예정 내역서' : p.status === 'refunded' ? '환불 영수증' : '영수증';
      (result === 'cancelled' ? notify.info : notify)(
        result === 'cancelled' ? `공유를 취소했습니다 — ${docName}는 저장되지 않았습니다.`
          : result === 'shared' ? `${docName}를 공유 시트로 전달했습니다.` : `${docName} PDF를 저장했습니다.`,
      );
    } catch (err) {
      // 글꼴·PDF 모듈 지연 로드 실패도 한글로 알린다(영문 오류 문구만 띄우지 않게) (238, 리뷰 LOW)
      notify(`영수증을 만들지 못했습니다. 잠시 뒤 다시 시도해주세요.${err instanceof Error && err.message ? ` (${err.message})` : ''}`);
    } finally {
      setReceiptBusy(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const customer = customers.find(c => c.id === form.customerId);
    const typeLabels = { single_treatment: '단건 시술', program: '프로그램', product: '제품 판매', other: '기타' };

    if (!isISODate(form.paymentDate)) { notify('결제일을 선택해주세요(YYYY-MM-DD).'); return; } // 빈 결제일은 어떤 달에도 안 잡혀 매출에서 영구 누락 (14차 #H3)
    const amount = parseAmount(form.amount) ?? NaN; // "50 000"→50원 같은 조용한 손실 대신 거부 (14차 #H6)
    const zeroAllowed = !!editingId && editingPayment?.amount === 0; // 0원 이벤트 회차권 결제는 메모·수단만 고칠 수 있게 (정합성 감사 2026-11-19)
    if (Number.isNaN(amount) || amount < 0 || (amount === 0 && !zeroAllowed)) {
      notify('결제 금액을 0보다 큰 숫자로 입력해주세요. (쉼표·공백·원 표기는 자동 정리됩니다)');
      return;
    }
    const discountAmount = form.discountAmount.trim() === '' || form.discountAmount === '0' ? 0 : parseAmount(form.discountAmount);
    if (discountAmount === null) { notify('할인 금액을 0 이상 정수로 입력해주세요.'); return; } // 결제 금액과 같은 기준 — '1500.9'·'-100' 이 조용히 0 이 되던 것 (120~122 리뷰 #L3)

    const payload = {
      customerId: form.customerId || undefined,
      customerName: customer?.name || form.customerName || undefined,
      paymentDate: form.paymentDate,
      type: form.type,
      typeLabel: typeLabels[form.type],
      amount,
      paymentMethod: form.paymentMethod,
      discountAmount,
      status: form.status,
      memo: form.memo || undefined,
      referenceId: form.referenceId || undefined,
    };

    // 제품 결제를 '환불'로 저장하면 매출에선 빠지지만 재고·판매기록은 안 돌아오는
    // 크로스 모듈 불일치(QA⑤) — 신규·수정 모두 차단, 판매 기록 삭제(재고 자동 복구)로 유도
    if (form.status === 'refunded' && editingId && editingPayment?.type === 'product' && editingPayment.referenceId) {
      notify(
        '제품 결제의 환불은 [제품/재고 > 판매 기록]에서 [판매 취소]로 처리해주세요.\n' +
        '재고 복구와 함께 이 결제가 환불로 기록됩니다.'
      );
      return;
    }
    // 회차권 결제 환불: 회차권이 살아 있으면 함께 종료해야 계속 차감되지 않는다 (정합성 감사 2026-11-19)
    // 종료는 결제 저장과 같은 자리에서 — 사이에 다른 검사가 끼어 결제는 안 바뀌고 회차권만 닫히는 일이 없게 (리뷰 2026-11-19)
    let closeProgram: CustomerProgram | null = null;
    if (form.status === 'refunded' && editingId && editingPayment?.type === 'program' && editingPayment.referenceId && editingPayment.status !== 'refunded') {
      const cp = CustomerProgramStore.getById(editingPayment.referenceId);
      if (cp && !cp.isCompleted) {
        const usedCp = usedSessionsFor(cp); // 기록 기준 (리뷰 #L4)
        if (usedCp > 0) {
          notify(`이미 ${usedCp}회 사용한 회차권입니다. 부분 환불은 고객 상세의 [관리]에서 먼저 완료 처리한 뒤 이 결제를 환불로 바꿔주세요.`);
          return;
        }
        if (!(await askConfirm({ title: '회차권 함께 종료', message: `환불로 저장하면 ${cp.programName} 회차권(${cp.totalSessions != null ? `잔여 ${cp.totalSessions - cp.usedSessions}회` : '기간제'})을 함께 종료합니다. 계속할까요?`, confirmLabel: '환불로 저장', cancelLabel: '닫기' }))) return;
        closeProgram = cp;
      }
    }

    // 제품 판매와 연결된 결제의 금액·날짜·고객을 여기서 바꾸면 판매 기록·재고 집계와 어긋난다 — 메모·결제 수단만 (UX 점검 2026-11-19)
    if (editingId && editingPayment?.type === 'product' && editingPayment.referenceId
      && (amount !== editingPayment.amount || form.paymentDate !== editingPayment.paymentDate || (form.customerId || '') !== (editingPayment.customerId || '')
        || form.status !== editingPayment.status || discountAmount !== (editingPayment.discountAmount || 0))) {
      notify('제품 판매와 연결된 결제는 금액·할인·날짜·고객·상태를 여기서 바꿀 수 없습니다. [제품/재고 > 판매 기록]에서 취소한 뒤 다시 기록해주세요. (메모·결제 수단은 수정 가능)');
      return;
    }

    // 환불 처리일 — Payment 에 환불일 필드가 없어 memo 태그로(이달 환불 처리 N원 표시의 근거) (10차 #M1)
    if (form.status === 'refunded' && editingPayment?.status !== 'refunded') payload.memo = tagRefund(payload.memo, today());
    else if (form.status === 'refunded' && editingPayment && refundedOn(editingPayment)) payload.memo = tagRefund(payload.memo, refundedOn(editingPayment)!); // 폼에서 숨긴 기존 태그 재부착
    { const blocked = monthCloseBlock(form.paymentDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    { const blocked = monthCloseBlock(editingPayment?.paymentDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    // 중복 결제 의심 — 새 등록에만(수정은 이미 있는 줄을 고치는 것이다). 막지 않고 사실을 보여 주고 사람이 고른다 (264, GAP P-4)
    if (!editingId && !(await confirmIfDuplicatePayment({
      customerId: payload.customerId, customerName: payload.customerName,
      amount: payload.amount, paymentDate: payload.paymentDate, status: payload.status,
      // 281(리뷰 M-2): 지금 등록할 결제도 창에 한 줄 적어 기존 결제와 비교하게 한다
      typeLabel: payload.typeLabel, paymentMethod: payload.paymentMethod, discountAmount: payload.discountAmount,
    }))) return;
    // 이중 제출 — 검증을 모두 통과한 뒤에만 잠근다. 앞에서 잠그면 조기 반환마다 풀어야 해서 하나라도 빠지면 버튼이 조용히 죽는다 (224, 221 리뷰 H-2)
    if (!saveLock.current.acquire()) return;
    if (editingId) {
      PaymentStore.update(editingId, payload);
      if (closeProgram) CustomerProgramStore.update(closeProgram.id, { isCompleted: true, notes: `${closeProgram.notes ? closeProgram.notes + '\n' : ''}[${today()}] 결제 환불로 종료` });
      // 고객 상세 카드는 회차권의 pricePaid·paymentMethod를 보여준다 — 결제 쪽만 고치면 두 숫자가 갈라진다 (정합성 감사 2026-11-19)
      if (editingPayment?.type === 'program' && editingPayment.referenceId && CustomerProgramStore.getById(editingPayment.referenceId)) {
        CustomerProgramStore.update(editingPayment.referenceId, { pricePaid: amount, paymentMethod: form.paymentMethod });
      }
    } else {
      PaymentStore.save(payload);
      // 체크아웃 재예약 유도 — 상용 CRM(Fresha·Boulevard)의 "다음 예약 잡기" 흐름 (231, GAP R-11).
      // 환불·수정 건에는 띄우지 않고, 추천할 것이 없으면(다가오는 예약 있음·주기 모름) 조용히 지나간다.
      if (payload.customerId && payload.status === 'completed') {
        try {
          const target = suggestRebookFor(payload.customerId, payload.paymentDate);
          setRebook(target);
          // 추천이 실제 예약으로 이어지는지 세기 위해 기록한다 (243) — 기록 실패는 안내를 막지 않는다
          setRebookLogId(target ? logRebookShown({ customerId: target.customerId, suggestedDate: target.suggestion.date, basis: target.suggestion.basis }) : null);
        } catch { setRebook(null); setRebookLogId(null); }
      }
    }
    rememberPaymentMethod(form.paymentMethod);

    closeModal();
    loadPayments();
  }

  // ─── 지출(매입) 등록/수정/삭제 ─────────────────────────────
  function closeExpenseModal() {
    setShowExpenseModal(false);
    setEditingExpenseId(null);
    setExpenseForm(emptyExpenseForm);
  }

  function openExpenseEdit(x: Expense) {
    setExpenseForm({
      expenseDate: x.expenseDate,
      category: x.category,
      vendor: x.vendor || '',
      description: x.description,
      amount: String(x.amount),
      paymentMethod: x.paymentMethod,
      memo: x.memo || '',
    });
    setEditingExpenseId(x.id);
    setShowExpenseModal(true);
  }

  async function handleExpenseDelete(x: Expense) {
    if (!(await askConfirm({ title: '지출 삭제', message: `${x.expenseDate} · ${x.category} · ${formatPrice(x.amount)} 지출을 삭제할까요?`, confirmLabel: '삭제', danger: true }))) return;
    { const blocked = monthCloseBlock(x.expenseDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    ExpenseStore.delete(x.id);
    refreshExpenses();
  }

  function handleExpenseSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isISODate(expenseForm.expenseDate)) { notify('지출일을 선택해주세요(YYYY-MM-DD).'); return; } // (14차 #H3)
    const amount = parseAmount(expenseForm.amount) ?? NaN;
    if (Number.isNaN(amount) || amount <= 0) {
      notify('지출 금액을 0보다 큰 숫자로 입력해주세요.');
      return;
    }
    const description = expenseForm.description.trim();
    if (!description) {
      notify('지출 내용을 입력해주세요. (예: 앰플 20개 매입)');
      return;
    }
    const payload = {
      expenseDate: expenseForm.expenseDate,
      category: expenseForm.category,
      vendor: expenseForm.vendor.trim() || undefined,
      description,
      amount,
      paymentMethod: expenseForm.paymentMethod,
      memo: expenseForm.memo.trim() || undefined,
    };
    { const blocked = monthCloseBlock(expenseForm.expenseDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    { const blocked = monthCloseBlock(editingExpenseId ? expenses.find(e => e.id === editingExpenseId)?.expenseDate : null); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 (147, GAP P-7)
    if (editingExpenseId) {
      ExpenseStore.update(editingExpenseId, payload);
    } else {
      ExpenseStore.save(payload);
    }
    closeExpenseModal();
    refreshExpenses();
  }

  const growthRate = growthPct(thisSummary.total, lastSummary.total); // 대시보드와 같은 규칙 — 지난달 0 이면 null(배지 없음), 같으면 0% (10차 #M9)
  // 이달 지표 — 순수 revenueMetricsRule(정의 ANALYTICS-DEFINITIONS). 목표·마감은 설정 행 (147, GAP P-6·P-7)
  const [metricsTick, setMetricsTick] = useState(0);
  const metrics = useMemo(() => {
    const st = SettingsStore.get();
    return monthMetrics({ month: viewMonth, today: today(), payments, expenses, programs: CustomerProgramStore.getAll(), logs: TreatmentLogStore.getAll(), customers, target: monthlyTarget(viewMonth), businessHours: st.businessHours, holidays: st.holidays, cogsCategories: [...COGS_CATEGORIES] });
  }, [viewMonth, payments, expenses, customers, metricsTick]);
  // 지표 근거 보기 — 카드 숫자를 만든 줄들(같은 입력·같은 정의라 합계가 카드와 같다) (260, GAP P-6)
  const drills = useMemo(() => {
    const programs = CustomerProgramStore.getAll();
    const nameOf = new Map(customers.map(c => [c.id, c.name]));
    const payRows = payments.map(p => ({ id: p.id, paymentDate: p.paymentDate, status: p.status, amount: p.amount, discountAmount: p.discountAmount, customerId: p.customerId, customerName: p.customerId ? nameOf.get(p.customerId) : undefined }));
    return {
      newCustomer: newCustomerRows(viewMonth, payRows, customers.map(c => ({ id: c.id, name: c.name, registeredAt: c.registeredAt }))),
      discount: discountRows(viewMonth, payRows),
      unused: unusedBalanceRows(today(), programs.map(p => ({ id: p.id, customerName: p.customerId ? nameOf.get(p.customerId) : undefined, programName: p.programName, pricePaid: p.pricePaid, totalSessions: p.totalSessions, usedSessions: p.usedSessions, isCompleted: p.isCompleted, expiryDate: p.expiryDate }))),
    };
  }, [viewMonth, payments, customers, metricsTick]);
  const monthClosed = useMemo(() => isMonthClosed(viewMonth), [viewMonth, metricsTick]);
  // 관리 매출 — 그 달 시술로 차감된 회차 × 회당 가격. 합계는 지표 카드 "회원권 실현"과 같은 규칙 (오너 12-16)
  const careRows = useMemo(() => careRevenueRows(viewMonth, TreatmentLogStore.getAll(), CustomerProgramStore.getAll()), [viewMonth, payments, metricsTick]);
  const careTotal = careRevenueTotal(careRows);
  const careSessions = careRows.reduce((s, r) => s + r.sessions, 0);
  // 체크아웃 재예약 안내 성과 (243, GAP R-11 후속) — 추천이 없었던 달에는 줄 자체를 보여 주지 않는다
  const rebookStatsLine = useMemo(() => { const r = rebookStatsFor(viewMonth); return describeRebookSummary(r.summary, r.truncated); }, [viewMonth, payments, rebookTick]);

  const [viewDate] = viewMonth.split('-');
  const monthLabel = tab === 'pnl' ? pnl.label : `${viewDate}년 ${parseInt(viewMonth.split('-')[1])}월`;

  return (
    <>
      <Header title="매출·손익 관리" subtitle="매출 · 지출(매입) · 손익계산서 통합 현황" actions={<div className="hidden lg:flex items-center gap-3">
        {isPaymentLinkAvailable && (
          <button type="button" onClick={() => setShowPaymentLinkModal(true)} className="flex items-center gap-2 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors">
            <CreditCard size={16} />{payLinkLabel}
          </button>
        )}
        <button type="button" onClick={() => setShowExpenseModal(true)} className="flex items-center gap-2 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors">
          <Receipt size={16} />지출 등록
        </button>
        <button type="button" onClick={() => setShowModal(true)} className="flex items-center gap-2 px-4 py-2 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium hover:bg-[#152f75] transition-colors">
          <Plus size={16} />결제 등록
        </button>
      </div>} />
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      {/* 모바일: 헤더 액션이 제목 아래로 줄바꿈되며 뒤섞였다 — 본문 첫 줄에 같은 세 버튼 (7차 UX 점검 2026-11-20) */}
      <div className="lg:hidden flex gap-2 mb-4">
        <button type="button" onClick={() => setShowModal(true)} className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium">
          <Plus size={16} />결제 등록
        </button>
        <button type="button" onClick={() => setShowExpenseModal(true)} className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium">
          <Receipt size={16} />지출 등록
        </button>
        {isPaymentLinkAvailable && (
          <button type="button" onClick={() => setShowPaymentLinkModal(true)} className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium">
            <CreditCard size={16} />{payLinkLabel}
          </button>
        )}
      </div>

      {/* 월 선택 */}
      <div className="flex items-center gap-3 mb-6 bg-white border border-gray-100 rounded-2xl p-3 w-fit">
        <button onClick={() => changeMonth(-1)} aria-label={tab === 'pnl' && pnlMode !== 'month' ? '이전 기간' : '이전 달'} className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors">
          <ChevronLeft size={16} className="text-gray-400" />
        </button>
        <span className="text-sm font-bold text-gray-900 min-w-[100px] text-center">{monthLabel}</span>
        <button onClick={() => changeMonth(1)} aria-label={tab === 'pnl' && pnlMode !== 'month' ? '다음 기간' : '다음 달'} className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors">
          <ChevronRight size={16} className="text-gray-400" />
        </button>
      </div>

      {/* 탭 */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-xl w-fit overflow-x-auto no-scrollbar pr-6 max-w-full">
        <button onClick={() => setTab('overview')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${tab === 'overview' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
          매출 현황
        </button>
        <button onClick={() => setTab('list')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${tab === 'list' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
          결제 내역 ({countPaymentUnits(monthAllPayments)})
        </button>
        <button onClick={() => setTab('care')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${tab === 'care' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
          관리 매출 ({careRows.length})
        </button>
        <button onClick={() => setTab('expense')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${tab === 'expense' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
          지출 내역 ({monthExpenses.length})
        </button>
        <button onClick={() => setTab('pnl')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${tab === 'pnl' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
          손익계산서
        </button>
      </div>

      {rebook && (
        <div className="mb-4 flex flex-wrap items-center gap-3 px-4 py-3 bg-blue-50 border border-blue-200 rounded-2xl" data-testid="rebook-prompt">
          <CalendarPlus size={16} className="text-[#1a3a8f]" />
          {/* 라이브 영역에는 상태 문장만 둔다 — 버튼을 함께 넣으면 낭독이 어긋난다 (234, 리뷰 L-1) */}
          <p className="text-sm text-blue-900" role="status" aria-live="polite">
            <b>{rebook.customerName}</b> 님 다음 방문 추천 — <b data-testid="rebook-date">{formatDate(rebook.suggestion.date)}</b>
            <span className="text-blue-700"> · {rebook.suggestion.reason}</span>
          </p>
          <div className="flex gap-2 ml-auto">
            <button type="button" onClick={() => { const t = rebook; setRebook(null); logRebookClicked(rebookLogId); setRebookLogId(null); setRebookTick(n => n + 1); navigate(`/reservations?new=1&customer=${t.customerId}&date=${t.suggestion.date}`); }}
              className="px-4 py-2 min-h-[40px] bg-[#1a3a8f] text-white text-sm font-medium rounded-xl hover:bg-[#15306e]">예약 잡기</button>
            <button type="button" onClick={() => setRebook(null)}
              className="px-3 py-2 min-h-[40px] bg-white border border-blue-200 text-blue-800 text-sm rounded-xl hover:bg-blue-100">나중에</button>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-5">
          {/* 요약 카드 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-gray-400">총 매출</p>
                {growthRate !== null && (
                  <span className={`text-xs font-medium flex items-center gap-0.5 ${growthRate > 0 ? 'text-green-700' : growthRate < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                    {growthRate > 0 ? <TrendingUp size={12} /> : growthRate < 0 ? <TrendingDown size={12} /> : null}
                    {growthRate === 0 ? '전월과 같음' : `${Math.abs(growthRate)}%`}
                  </span>
                )}
              </div>
              <p className="text-2xl font-bold text-gray-900" data-testid="sales-total-amount">{formatPrice(thisSummary.total)}</p>
              <p className="text-xs text-gray-500 mt-1">
                지난달 {formatPrice(lastSummary.total)}
                {thisSummary.other > 0 && <span className="ml-1.5 text-gray-400">· 기타 {formatPrice(thisSummary.other)} 포함</span>}
              </p>
              {monthRefunded > 0 && (
                <p className="text-xs text-red-600 mt-1" data-testid="sales-month-refunded">이달 환불 처리 {formatPrice(monthRefunded)} — 원 결제월 매출에서 차감됨</p>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">시술 매출</p>
              <p className="text-2xl font-bold text-gray-900" data-testid="sales-treatment-amount">{formatPrice(thisSummary.treatment)}</p>
              <p className="text-xs text-gray-500 mt-1">
                {thisSummary.shares[0]}% 비중
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">제품 매출</p>
              <p className="text-2xl font-bold text-gray-900" data-testid="sales-product-amount">{formatPrice(thisSummary.product)}</p>
              <p className="text-xs text-gray-500 mt-1">
                {thisSummary.shares[1]}% 비중{thisSummary.other > 0 ? ` · 기타 ${thisSummary.shares[2]}%` : ''}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">결제 건수</p>
              <p className="text-2xl font-bold text-gray-900">{thisSummary.count}건</p>
              <p className="text-xs text-gray-500 mt-1">
                건당 {thisSummary.paidCount > 0 ? formatPrice(Math.round(thisSummary.total / thisSummary.paidCount)) : '-'}{thisSummary.count !== thisSummary.paidCount ? ` · 0원 ${thisSummary.count - thisSummary.paidCount}건 제외` : ''}
              </p>
            </div>
          </div>

          <RevenueMetricsCard key={viewMonth} m={metrics} closed={monthClosed} canLock={isAdminRole(authUser?.role)} onChanged={() => setMetricsTick(t => t + 1)} drills={drills} />

          {rebookStatsLine && (
            <div className="bg-white rounded-2xl border border-gray-100 p-5" data-testid="rebook-stats">
              <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2"><CalendarPlus size={16} className="text-[#1a3a8f]" />체크아웃 재예약 안내</h3>
              <p className="text-sm text-gray-900">{rebookStatsLine}</p>
              <p className="text-xs text-gray-500 mt-2">{REBOOK_STATS_CAVEAT}</p>
            </div>
          )}

          {/* 일별 매출 차트 */}
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <h3 className="font-bold text-gray-900 mb-4">일별 매출 현황 (만원)</h3>
            <Suspense fallback={<ChartFallback height={220} />}><DailySalesChart data={dailyChartData} /></Suspense>
          </div>

          {/* 결제 수단 & 최근 결제 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <h3 className="font-bold text-gray-900 mb-4">결제 수단</h3>
              {methodData.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">이 기간 결제가 없어요</p>
              ) : (
                <div className="space-y-3">
                  {methodData.map(({ name, value }) => {
                    const pct = thisSummary.total > 0 ? (value / thisSummary.total) * 100 : 0;
                    return (
                      <div key={name}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-700 font-medium">{name}</span>
                          <span className="text-gray-500">{formatPrice(value)}</span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full">
                          <div className="h-2 bg-[#1a3a8f] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <h3 className="font-bold text-gray-900 mb-4">최근 결제</h3>
              {monthPayments.length === 0 ? (
                <div className="text-center py-6">
                  <DollarSign size={32} className="text-gray-200 mx-auto mb-2" />
                  <p className="text-sm text-gray-400">이번 달 결제 내역이 없어요</p>
                  <button onClick={() => setShowModal(true)} className="mt-2 text-xs text-primary-600 hover:underline">결제 등록하기</button>
                </div>
              ) : (
                <div className="space-y-2">
                  {[...monthPayments].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)).slice(0, 5).map(p => (
                    <div key={p.id} className="flex items-center gap-3 py-1.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${p.type === 'product' ? 'bg-purple-50' : 'bg-blue-50'}`}>
                        {p.type === 'product' ? <ShoppingBag size={13} className="text-purple-500" /> : <Scissors size={13} className="text-primary-600" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{customerLink(p, '고객')}</p>
                        <p className="text-xs text-gray-400">{p.typeLabel} · {formatDate(p.paymentDate)}</p>
                      </div>
                      <p className="text-sm font-bold text-gray-900 flex-shrink-0">{formatPrice(p.amount)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-100">
          <div className="p-3 border-b border-gray-100 flex flex-col lg:flex-row gap-2 lg:items-center">
            <label className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={listSearch}
                onChange={e => setListSearch(e.target.value)}
                placeholder="고객명, 구분, 결제 수단, 메모 검색"
                className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
                aria-label="결제 내역 검색"
              />
            </label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pr-6">
              <select
                value={listType}
                onChange={e => setListType(e.target.value as 'all' | Payment['type'])}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none"
                aria-label="결제 구분 필터"
              >
                <option value="all">전체 구분</option>
                <option value="single_treatment">단건 시술</option>
                <option value="program">프로그램</option>
                <option value="product">제품 판매</option>
                <option value="other">기타</option>
              </select>
              <select
                value={listMethod}
                onChange={e => setListMethod(e.target.value as 'all' | PaymentMethod)}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white outline-none"
                aria-label="결제 수단 필터"
              >
                <option value="all">전체 결제 수단</option>
                {getAllPaymentMethods().map(method => <option key={method} value={method}>{method}</option>)}
              </select>
            </div>
            <span className="text-xs text-gray-400 whitespace-nowrap">{countPaymentUnits(listPayments)}건 표시</span>
          </div>
          {listPayments.length === 0 ? (
            <div className="text-center py-12">
              <DollarSign size={40} className="text-gray-200 mx-auto mb-3" />
              <p className="text-gray-400">조건에 맞는 결제 내역이 없어요</p>
              <button onClick={() => setShowModal(true)} className="mt-3 px-4 py-2 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium">
                결제 등록하기
              </button>
            </div>
          ) : (
            <div>
              {/* 모바일(lg 미만): 카드 목록 — 표는 720px 폭이라 가로 스크롤만 생긴다 (2026-11-17) */}
              <ul className="lg:hidden divide-y divide-gray-50" data-testid="sales-mobile-list">
                {listPayments.map(p => (
                  <li key={p.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">
                          {customerLink(p, '-')}
                          {p.status === 'refunded' && <span className="ml-1.5 text-xs px-1.5 py-0.5 bg-red-50 text-red-700 rounded-full font-medium">환불</span>}
                          {p.status === 'pending' && <span className="ml-1.5 text-xs px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded-full font-medium">대기</span>}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                          <span>{formatDate(p.paymentDate)}</span>
                          <span className={`px-2 py-0.5 rounded-full font-medium ${p.type === 'product' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-700'}`}>{p.typeLabel}</span>
                          <span>{p.paymentMethod}</span>
                          {p.discountAmount > 0 && <span className="text-orange-700">-{formatPrice(p.discountAmount)}</span>}
                        </p>
                        {memoWithoutRefundTag(p.memo) && <p className="mt-0.5 text-xs text-gray-500 truncate">{memoWithoutRefundTag(p.memo)}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        <span className="font-bold text-gray-900">{formatPrice(p.amount)}</span>
                        <span className="flex items-center gap-1">
                          <button onClick={() => handleReceipt(p)} disabled={receiptBusy === p.id} className="p-2.5 text-gray-400 hover:text-[#1a3a8f] rounded-lg disabled:opacity-40" aria-label={p.status === 'pending' ? '결제 예정 내역서 저장' : '영수증 저장'}><ReceiptText size={16} /></button>
                          <button onClick={() => openEdit(p)} className="p-2.5 text-gray-400 hover:text-[#1a3a8f] rounded-lg" aria-label="결제 수정"><Pencil size={16} /></button>
                          <button onClick={() => handleDelete(p)} className="p-2.5 text-gray-400 hover:text-red-600 rounded-lg" aria-label="결제 삭제"><Trash2 size={16} /></button>
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden lg:block overflow-auto max-h-[65vh]">
                <div className="min-w-[720px]">
                  <div className="sticky top-0 z-10 bg-white grid grid-cols-6 text-xs text-gray-500 font-medium px-4 py-3 border-b border-gray-100">
                    <span>날짜</span>
                    <span className="col-span-2">고객</span>
                    <span>구분</span>
                    <span>결제 수단</span>
                    <span className="text-right">금액</span>
                  </div>
                  {listPayments.map(p => (
                    <div key={p.id} className="group grid grid-cols-6 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 items-center text-sm">
                      <span className="text-gray-500 text-xs">{formatDate(p.paymentDate)}</span>
                      <span className="col-span-2 font-medium text-gray-800">
                        {customerLink(p, '-')}
                        {p.discountAmount > 0 && <span className="ml-1.5 text-xs text-orange-700">-{formatPrice(p.discountAmount)}</span>}
                        {p.status === 'refunded' && <span className="ml-1.5 text-xs px-1.5 py-0.5 bg-red-50 text-red-700 rounded-full font-medium">환불</span>}
                        {p.status === 'pending' && <span className="ml-1.5 text-xs px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded-full font-medium">대기</span>}
                        {memoWithoutRefundTag(p.memo) && <span className="block text-xs text-gray-500 font-normal truncate" title={memoWithoutRefundTag(p.memo)}>{memoWithoutRefundTag(p.memo)}</span>}
                      </span>
                      <span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${p.type === 'product' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-700'}`}>
                          {p.typeLabel}
                        </span>
                      </span>
                      <span className="text-gray-500 text-xs">{p.paymentMethod}</span>
                      <span className="flex items-center justify-end gap-1.5">
                        <span className="font-bold text-gray-900">{formatPrice(p.amount)}</span>
                        <button onClick={() => handleReceipt(p)} disabled={receiptBusy === p.id} className="p-1 text-gray-400 hover:text-[#1a3a8f] hover:bg-gray-100 rounded disabled:opacity-40 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition" aria-label={p.status === 'pending' ? '결제 예정 내역서 저장' : '영수증 저장'}>
                          <ReceiptText size={13} />
                        </button>
                        <button onClick={() => openEdit(p)} className="p-1 text-gray-400 hover:text-[#1a3a8f] hover:bg-gray-100 rounded [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition" aria-label="결제 수정">
                          <Pencil size={13} />
                        </button>
                        <button onClick={() => handleDelete(p)} className="p-1 text-gray-400 hover:text-red-700 hover:bg-red-50 rounded [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition" aria-label="결제 삭제">
                          <Trash2 size={13} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-4 py-3 bg-gray-50 rounded-b-2xl flex items-center justify-between">
                <span className="text-sm font-medium text-gray-600">
                  표시 {countPaymentUnits(listPayments)}건 · 완료 합계 (환불/대기 제외)
                </span>
                <span className="text-base font-bold text-gray-900">{formatPrice(listTotal)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'care' && (
        <div className="space-y-5" data-testid="care-revenue">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">관리 매출</p>
              <p className="text-2xl font-bold text-[#1a3a8f]" data-testid="care-total">{formatPrice(careTotal)}</p>
              <p className="text-xs text-gray-500 mt-1">시술로 차감된 회차 × 회당 가격</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">차감 회차</p>
              <p className="text-2xl font-bold text-gray-900">{careSessions}회</p>
              <p className="text-xs text-gray-500 mt-1">관리 {careRows.length}건</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4 col-span-2 lg:col-span-1">
              <p className="text-xs text-gray-400 mb-2">이달 회원권 판매(결제)</p>
              <p className="text-2xl font-bold text-gray-900">{formatPrice(metrics.programSold)}</p>
              <p className="text-xs text-gray-500 mt-1">결제는 결제 내역, 관리로 소진된 몫은 이 탭</p>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {careRows.length === 0 ? (
              <p className="p-10 text-center text-sm text-gray-400">이 달에 회차권을 차감한 관리가 없어요</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">날짜</th>
                      <th className="px-4 py-3 text-left font-semibold">고객</th>
                      <th className="px-4 py-3 text-left font-semibold">회원권(프로그램)</th>
                      <th className="px-4 py-3 text-left font-semibold">담당</th>
                      <th className="px-4 py-3 text-right font-semibold">차감</th>
                      <th className="px-4 py-3 text-right font-semibold">회당 가격</th>
                      <th className="px-4 py-3 text-right font-semibold">관리 매출</th>
                    </tr>
                  </thead>
                  <tbody>
                    {careRows.map(r => (
                      <tr key={r.key} data-testid="care-row" className="border-t border-gray-100">
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.date)}</td>
                        <td className="px-4 py-3 text-gray-900">{r.customerName || '—'}</td>
                        <td className="px-4 py-3 text-gray-700">{r.programName || '—'}</td>
                        <td className="px-4 py-3 text-gray-500">{r.staffName || '—'}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{r.sessions}회</td>
                        <td className="px-4 py-3 text-right tabular-nums text-gray-500">{r.priced ? formatPrice(r.perSession) : '기간제'}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-gray-900">{formatPrice(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-gray-200 bg-gray-50">
                      <td colSpan={4} className="px-4 py-3 text-sm text-gray-600">합계 · 이달 지표의 "회원권 실현"과 같은 값</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{careSessions}회</td>
                      <td />
                      <td className="px-4 py-3 text-right font-bold text-gray-900 tabular-nums">{formatPrice(careTotal)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'expense' && (
        <div className="space-y-5">
          {/* 지출 요약 카드 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">총 지출</p>
              <p className="text-2xl font-bold text-gray-900">{formatPrice(expenseSummary.total)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">매입 (매출원가)</p>
              <p className="text-2xl font-bold text-orange-600">{formatPrice(expenseSummary.cogs)}</p>
              <p className="text-xs text-gray-500 mt-1">제품·소모품 매입</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">판매비·관리비</p>
              <p className="text-2xl font-bold text-rose-500">{formatPrice(expenseSummary.sga)}</p>
              <p className="text-xs text-gray-500 mt-1">인건비·임대료 등</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs text-gray-400 mb-2">지출 건수</p>
              <p className="text-2xl font-bold text-gray-900">{expenseSummary.count}건</p>
            </div>
          </div>

          {/* 지출 목록 */}
          <div className="bg-white rounded-2xl border border-gray-100">
            <div className="p-3 border-b border-gray-100 flex items-center gap-2 overflow-x-auto no-scrollbar pr-6" role="group" aria-label="지출 분류 필터">
              <button
                aria-pressed={expenseCategoryFilter === 'all'} /* (217) */
                onClick={() => setExpenseCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${expenseCategoryFilter === 'all' ? 'bg-[#1a3a8f] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                전체
              </button>
              {EXPENSE_CATEGORIES.map(c => (
                <button
                  key={c}
                  aria-pressed={expenseCategoryFilter === c} /* (217) */
                  onClick={() => setExpenseCategoryFilter(c)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${expenseCategoryFilter === c ? 'bg-[#1a3a8f] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                  {c}
                </button>
              ))}
            </div>
            {expenseList.length === 0 ? (
              <div className="text-center py-12">
                <Receipt size={40} className="text-gray-200 mx-auto mb-3" />
                <p className="text-gray-400">
                  {expenseCategoryFilter === 'all' ? '이번 달 지출 내역이 없어요' : '해당 분류의 지출이 없어요'}
                </p>
                <p className="text-xs text-gray-500 mt-1">제품 매입, 임대료, 인건비 등을 기록하면 손익계산서가 자동 작성됩니다</p>
                <button onClick={() => setShowExpenseModal(true)} className="mt-3 px-4 py-2 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium">
                  지출 등록하기
                </button>
              </div>
            ) : (
              <div>
                <ul className="lg:hidden divide-y divide-gray-50" data-testid="expense-mobile-list">
                  {expenseList.map(x => (
                    <li key={x.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 truncate">
                            {x.description}
                            {x.vendor && <span className="ml-1.5 text-xs font-normal text-gray-400">· {x.vendor}</span>}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                            <span>{formatDate(x.expenseDate)}</span>
                            <span className={`px-2 py-0.5 rounded-full font-medium ${COGS_CATEGORIES.includes(x.category) ? 'bg-orange-100 text-orange-800' : 'bg-rose-50 text-rose-700'}`}>{x.category}</span>
                            <span>{x.paymentMethod}</span>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 flex-shrink-0">
                          <span className="font-bold text-gray-900">{formatPrice(x.amount)}</span>
                          <span className="flex items-center gap-1">
                            <button onClick={() => openExpenseEdit(x)} className="p-2.5 text-gray-400 hover:text-[#1a3a8f] rounded-lg" aria-label="지출 수정"><Pencil size={16} /></button>
                            <button onClick={() => handleExpenseDelete(x)} className="p-2.5 text-gray-400 hover:text-red-600 rounded-lg" aria-label="지출 삭제"><Trash2 size={16} /></button>
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hidden lg:block overflow-auto max-h-[65vh]">
                  <div className="min-w-[720px]">
                    <div className="sticky top-0 z-10 bg-white grid grid-cols-6 text-xs text-gray-500 font-medium px-4 py-3 border-b border-gray-100">
                      <span>날짜</span>
                      <span>분류</span>
                      <span className="col-span-2">내용 / 거래처</span>
                      <span>지불 수단</span>
                      <span className="text-right">금액</span>
                    </div>
                    {expenseList.map(x => (
                      <div key={x.id} className="group grid grid-cols-6 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 items-center text-sm">
                        <span className="text-gray-500 text-xs">{formatDate(x.expenseDate)}</span>
                        <span>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${COGS_CATEGORIES.includes(x.category) ? 'bg-orange-100 text-orange-800' : 'bg-rose-50 text-rose-700'}`}>
                            {x.category}
                          </span>
                        </span>
                        <span className="col-span-2 font-medium text-gray-800 truncate">
                          {x.description}
                          {x.vendor && <span className="ml-1.5 text-xs text-gray-400">· {x.vendor}</span>}
                        </span>
                        <span className="text-gray-500 text-xs">{x.paymentMethod}</span>
                        <span className="flex items-center justify-end gap-1.5">
                          <span className="font-bold text-gray-900">{formatPrice(x.amount)}</span>
                          <button onClick={() => openExpenseEdit(x)} className="p-1 text-gray-400 hover:text-[#1a3a8f] hover:bg-gray-100 rounded [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition" aria-label="지출 수정">
                            <Pencil size={13} />
                          </button>
                          <button onClick={() => handleExpenseDelete(x)} className="p-1 text-gray-400 hover:text-red-700 hover:bg-red-50 rounded [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition" aria-label="지출 삭제">
                            <Trash2 size={13} />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="px-4 py-3 bg-gray-50 rounded-b-2xl flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-600">표시 {expenseList.length}건 합계</span>
                  <span className="text-base font-bold text-gray-900">
                    {formatPrice(expenseList.reduce((s, x) => s + x.amount, 0))}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'pnl' && (
        <div className="space-y-5">
          {/* 기간 단위 선택 */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
              {([
                { v: 'month', label: '월간' },
                { v: 'quarter', label: '분기' },
                { v: 'year', label: '연간' },
              ] as { v: PnlPeriodMode; label: string }[]).map(({ v, label }) => (
                <button
                  key={v}
                  onClick={() => setPnlMode(v)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${pnlMode === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400">
              결제(완료)와 지출 기록 기준의 운영 참고용 간이 손익계산서입니다 · 세무 신고 자료는 세무사와 확인하세요
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* 손익계산서 본문 */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 flex items-center gap-2"><FileText size={16} className="text-[#1a3a8f]" />손익계산서</h3>
                <span className="text-xs text-gray-400">{pnl.label}</span>
              </div>
              <div className="text-sm">
                {/* 매출 */}
                <div className="flex justify-between py-2 font-bold text-gray-900 border-b border-gray-100">
                  <span>매출액</span><span>{formatPrice(pnl.cur.revenue.total)}</span>
                </div>
                <div className="flex justify-between py-1.5 text-gray-500 text-xs pl-3">
                  <span>시술 매출</span><span>{formatPrice(pnl.cur.revenue.treatment)}</span>
                </div>
                <div className="flex justify-between py-1.5 text-gray-500 text-xs pl-3">
                  <span>제품 매출</span><span>{formatPrice(pnl.cur.revenue.product)}</span>
                </div>
                {pnl.cur.revenue.other > 0 && (
                  <div className="flex justify-between py-1.5 text-gray-500 text-xs pl-3">
                    <span>기타 매출</span><span>{formatPrice(pnl.cur.revenue.other)}</span>
                  </div>
                )}
                {/* 매출원가 */}
                <div className="flex justify-between py-2 font-medium text-gray-700 border-b border-gray-100 mt-1">
                  <span>매출원가 (매입)</span><span className="text-orange-700" data-testid="pnl-cogs">−{formatPrice(pnl.cur.cogs)}</span>
                </div>
                {COGS_CATEGORIES.map(c => (pnl.cur.byCategory[c] || 0) > 0 && (
                  <div key={c} className="flex justify-between py-1.5 text-gray-500 text-xs pl-3">
                    <span>{c}</span><span>{formatPrice(pnl.cur.byCategory[c] || 0)}</span>
                  </div>
                ))}
                <div className="flex justify-between py-2 font-bold text-gray-900 bg-gray-50 -mx-2 px-2 rounded-lg my-1">
                  <span>매출총이익</span>
                  <span className={pnl.cur.grossProfit >= 0 ? 'text-gray-900' : 'text-red-600'} data-testid="pnl-gross">{formatPrice(pnl.cur.grossProfit)}</span>
                </div>
                {/* 판관비 */}
                <div className="flex justify-between py-2 font-medium text-gray-700 border-b border-gray-100">
                  <span>판매비와 관리비</span><span className="text-rose-700">−{formatPrice(pnl.cur.sga)}</span>
                </div>
                {EXPENSE_CATEGORIES.filter(c => !COGS_CATEGORIES.includes(c)).map(c => (pnl.cur.byCategory[c] || 0) > 0 && (
                  <div key={c} className="flex justify-between py-1.5 text-gray-500 text-xs pl-3">
                    <span>{c}</span><span>{formatPrice(pnl.cur.byCategory[c] || 0)}</span>
                  </div>
                ))}
                {/* 영업이익 */}
                <div className={`flex justify-between py-3 font-bold text-base -mx-2 px-2 rounded-lg mt-1 ${pnl.cur.operatingProfit >= 0 ? 'bg-blue-50 text-[#1a3a8f]' : 'bg-red-50 text-red-700'}`}>
                  <span>영업이익</span><span data-testid="pnl-operating">{formatPrice(pnl.cur.operatingProfit)}</span>
                </div>
                <div className="flex justify-between pt-2 text-xs text-gray-400">
                  <span>영업이익률</span>
                  <span>{pnl.cur.revenue.total > 0 ? `${Math.round((pnl.cur.operatingProfit / pnl.cur.revenue.total) * 100)}%` : '-'}</span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* 전기 대비 */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5">
                <h3 className="font-bold text-gray-900 mb-3">전기 대비 ({pnl.prevLabel})</h3>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {([
                    { label: '매출', cur: pnl.cur.revenue.total, prev: pnl.prev.revenue.total },
                    { label: '지출', cur: pnl.cur.totalExpense, prev: pnl.prev.totalExpense },
                    { label: '영업이익', cur: pnl.cur.operatingProfit, prev: pnl.prev.operatingProfit },
                  ]).map(({ label, cur, prev }) => {
                    const diff = cur - prev;
                    return (
                      <div key={label} className="bg-gray-50 rounded-xl p-3">
                        <p className="text-xs text-gray-400 mb-1">{label}</p>
                        <p className="text-sm font-bold text-gray-900">{formatPrice(cur)}</p>
                        <p className={`text-xs mt-1 font-medium ${diff > 0 ? 'text-green-700' : diff < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                          {diff === 0 ? '-' : `${diff > 0 ? '+' : ''}${formatPrice(diff)}`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 추이 차트 */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5">
                <h3 className="font-bold text-gray-900 mb-4">
                  {pnlMode === 'month' ? '최근 6개월 손익 추이 (만원)' : `${pnl.label} 월별 손익 (만원)`}
                </h3>
                <Suspense fallback={<ChartFallback height={200} />}><PnlTrendChart data={pnlTrend} /></Suspense>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 결제 등록 모달 */}
      {showModal && (
        <div className="modal-backdrop fixed inset-0 bg-black/40 flex justify-center z-50 p-4 overflow-y-auto">
          <div ref={payModalRef} role="dialog" aria-modal="true" aria-label={editingId ? '결제 수정' : '결제 등록'} className="modal-card bg-white rounded-2xl w-full max-w-md my-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h2 className="font-bold text-gray-900">{editingId ? '결제 수정' : '결제 등록'}</h2>
              <button onClick={closeModal} aria-label="닫기"><X size={18} className="text-gray-400" /></button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              {/* 구분 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">구분 (매출/환불)</label>
                <div className={`grid gap-2 ${editingPayment?.type === 'program' || editingPayment?.type === 'product' ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {[
                    { v: 'single_treatment', label: '단건 시술', icon: Scissors },
                    // 프로그램 결제는 고객 페이지에서 생성 — 신규 등록엔 미노출,
                    // 편집 대상이 프로그램일 때만 타입 유지를 위해 표시
                    ...(editingPayment?.type === 'program'
                      ? [{ v: 'program', label: '프로그램', icon: Layers }]
                      : []),
                    // 제품 결제는 제품/재고 > [판매]에서 재고와 함께 생성 — 여기서 만들면 판매 기록 없는 막다른 결제가 된다(삭제·환불 불가). 편집 때만 타입 유지 (UX 점검 2026-11-19)
                    ...(editingPayment?.type === 'product'
                      ? [{ v: 'product', label: '제품 판매', icon: ShoppingBag }]
                      : []),
                    { v: 'other', label: '기타', icon: DollarSign },
                  ].map(({ v, label, icon: Icon }) => (
                    <button
                      type="button"
                      key={v}
                      aria-pressed={form.type === v}
                      onClick={() => setForm(f => ({ ...f, type: v as Payment['type'] }))}
                      className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-colors ${
                        form.type === v ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <Icon size={16} />
                      {label}
                    </button>
                  ))}
                </div>
                {editingPayment?.type === 'product' && editingPayment.referenceId && (
                  <p className="text-xs text-amber-700 mt-2">제품 판매와 연결된 결제입니다 — 금액·할인·날짜·고객·상태는 [제품/재고 &gt; 판매 기록]에서 취소한 뒤 다시 기록하세요. 여기서는 메모·결제 수단만 바꿀 수 있습니다.</p>
                )}
              </div>

              {/* 고객 선택 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">고객</label>
                <CustomerCombobox customers={payableCustomers} value={form.customerId} onChange={id => setForm(f => ({ ...f, customerId: id }))} maskRole={authUser?.role ?? 'staff'} placeholder="이름·전화번호 검색 (선택사항)" />
              </div>

              {/* 금액 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">결제 금액 *</label>
                <div className="relative">
                  <input aria-label="결제 금액"
                    required
                    type="text"
                    value={form.amount ? (parseAmount(form.amount)?.toLocaleString('ko-KR') ?? form.amount) : ''} /* 표시도 저장과 같은 규칙 — "50 000" 이 50 으로 보이고 50,000 으로 저장되던 불일치 (120~122 리뷰 #M6); 못 읽는 값은 원문 그대로 보여 거부 이유가 드러나게 */
                    onChange={e => setForm(f => ({ ...f, amount: e.target.value.replace(/,/g, '') }))}
                    className="w-full pl-3 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                    placeholder="0"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400">원</span>
                </div>
                <div className="flex gap-2 mt-1.5">
                  {[50000, 80000, 100000, 120000].map(n => (
                    <button type="button" key={n} onClick={() => setForm(f => ({ ...f, amount: n.toString() }))}
                      className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200">
                      {(n / 10000)}만
                    </button>
                  ))}
                </div>
              </div>

              {/* 할인 금액 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">할인 금액 (참고 기록)</label>
                <div className="relative">
                  <input aria-label="할인 금액"
                    type="text"
                    value={form.discountAmount && form.discountAmount !== '0' ? (parseAmount(form.discountAmount)?.toLocaleString('ko-KR') ?? form.discountAmount) : ''}
                    onChange={e => setForm(f => ({ ...f, discountAmount: e.target.value.replace(/,/g, '') || '0' }))}
                    className="w-full pl-3 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                    placeholder="0"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400">원</span>
                </div>
                {form.amount && parseInt(form.discountAmount || '0') > 0 && (
                  <p className="text-xs text-gray-400 mt-1">
                    정가 {formatPrice((parseInt(form.amount.replace(/,/g, ''), 10) || 0) + (parseInt(form.discountAmount.replace(/,/g, ''), 10) || 0))} − 할인 {formatPrice(parseInt(form.discountAmount.replace(/,/g, ''), 10) || 0)} = 결제 <strong className="text-gray-600">{formatPrice(parseInt(form.amount.replace(/,/g, ''), 10) || 0)}</strong> · 할인은 참고 기록이라 결제 금액에서 자동으로 빼지 않습니다
                  </p>
                )}
              </div>

              {/* 결제 상태 — 환불/취소 기록 가능 (누적결제액은 자동 정합 조정) */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">결제 상태</label>
                <div className="flex gap-1">
                  {([
                    { v: 'completed', label: '완료' },
                    { v: 'refunded', label: '환불' },
                    { v: 'pending', label: '대기' },
                  ] as { v: Payment['status']; label: string }[]).map(({ v, label }) => (
                    <button
                      type="button"
                      key={v}
                      onClick={() => setForm(f => ({ ...f, status: v }))}
                      className={`px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors ${
                        form.status === v
                          ? v === 'refunded' ? 'border-red-400 bg-red-50 text-red-700' : 'border-blue-500 bg-blue-50 text-blue-700'
                          : 'border-gray-200 text-gray-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {form.status === 'refunded' && (
                  <p className="text-xs text-red-600 mt-1">환불로 저장하면 매출 통계와 고객 누적 결제액에서 제외됩니다.</p>
                )}
                {form.status === 'pending' && (
                  <p className="text-xs text-amber-700 mt-1">입금 확인 전 기록 — 매출·고객 누적 결제액에 포함되지 않습니다. 입금이 확인되면 '완료'로 바꿔주세요.</p>
                )}
              </div>

              {/* 결제 수단 & 날짜 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">결제 수단</label>
                  <PaymentMethodPicker
                    value={form.paymentMethod}
                    onChange={m => setForm(f => ({ ...f, paymentMethod: m }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">결제일</label>
                  <input aria-label="결제일" type="date" required value={form.paymentDate} onChange={e => setForm(f => ({ ...f, paymentDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300" />
                  <DateQuickChips value={form.paymentDate} onChange={iso => setForm(f => ({ ...f, paymentDate: iso }))} options={[{ label: '오늘', days: 0 }, { label: '어제', days: -1 }]} />
                </div>
              </div>

              {/* 메모 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
                <input aria-label="메모" value={form.memo} onChange={e => setForm(f => ({ ...f, memo: e.target.value }))}
                  placeholder="시술명, 제품명 등"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300" />
              </div>

              {/* 저장 행은 바닥에 고정 — 폰에서 키보드가 올라오면 보이지 않았다 (7차 UX 점검 2026-11-20) */}
              <div className="flex gap-2 sticky bottom-0 bg-white pt-3 -mx-5 px-5 -mb-5 pb-5 border-t border-gray-100 lg:rounded-b-2xl">
                <button type="button" onClick={closeModal} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600">취소</button>
                <button type="submit" className="flex-1 py-2.5 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2">
                  <CheckCircle size={14} />{editingId ? '저장' : '결제 등록'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 결제 요청 링크 모달 (카드·무통장입금) */}
      <PaymentLinkModal
        open={showPaymentLinkModal}
        onClose={() => setShowPaymentLinkModal(false)}
        customers={customers}
      />

      {/* 지출(매입) 등록 모달 */}
      {showExpenseModal && (
        <div className="modal-backdrop fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div ref={expenseModalRef} role="dialog" aria-modal="true" aria-label={editingExpenseId ? '지출 수정' : '지출(매입) 등록'} className="modal-card bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h2 className="font-bold text-gray-900">{editingExpenseId ? '지출 수정' : '지출(매입) 등록'}</h2>
              <button onClick={closeExpenseModal} aria-label="닫기"><X size={18} className="text-gray-400" /></button>
            </div>
            <form onSubmit={handleExpenseSave} className="p-5 space-y-4">
              {/* 분류 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">지출 분류 *</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {EXPENSE_CATEGORIES.map(c => (
                    <button
                      type="button"
                      key={c}
                      aria-pressed={expenseForm.category === c}
                      onClick={() => setExpenseForm(f => ({ ...f, category: c }))}
                      className={`py-2 rounded-xl border text-xs font-medium transition-colors ${
                        expenseForm.category === c
                          ? COGS_CATEGORIES.includes(c)
                            ? 'border-orange-400 bg-orange-50 text-orange-700'
                            : 'border-blue-500 bg-blue-50 text-blue-700'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  제품·소모품 매입은 손익계산서에서 매출원가로, 나머지는 판매비·관리비로 집계됩니다
                </p>
              </div>

              {/* 내용 & 거래처 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">내용 *</label>
                <input aria-label="내용"
                  required
                  value={expenseForm.description}
                  onChange={e => setExpenseForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="예: 앰플 20개 매입, 8월 임대료"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">거래처</label>
                <input aria-label="거래처"
                  value={expenseForm.vendor}
                  onChange={e => setExpenseForm(f => ({ ...f, vendor: e.target.value }))}
                  placeholder="예: 본사, 건물주 (선택)"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                />
              </div>

              {/* 금액 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">금액 *</label>
                <div className="relative">
                  <input aria-label="금액"
                    required
                    type="text"
                    value={expenseForm.amount && !Number.isNaN(parseInt(expenseForm.amount, 10)) ? parseInt(expenseForm.amount, 10).toLocaleString('ko-KR') : ''}
                    onChange={e => setExpenseForm(f => ({ ...f, amount: e.target.value.replace(/,/g, '') }))}
                    className="w-full pl-3 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                    placeholder="0"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400">원</span>
                </div>
              </div>

              {/* 결제 수단 & 날짜 — 모바일은 1열(지불 수단 칩이 한 줄씩 끊기지 않게, UX QA 2026-11-17) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">지불 수단</label>
                  <PaymentMethodPicker
                    value={expenseForm.paymentMethod}
                    onChange={m => setExpenseForm(f => ({ ...f, paymentMethod: m }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">지출일</label>
                  <input aria-label="지출일"
                    type="date"
                    required
                    value={expenseForm.expenseDate}
                    onChange={e => setExpenseForm(f => ({ ...f, expenseDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                  />
                </div>
              </div>

              {/* 메모 */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
                <input aria-label="메모"
                  value={expenseForm.memo}
                  onChange={e => setExpenseForm(f => ({ ...f, memo: e.target.value }))}
                  placeholder="세금계산서 발행 여부 등 (선택)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                />
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={closeExpenseModal} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600">취소</button>
                <button type="submit" className="flex-1 py-2.5 bg-[#1a3a8f] text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2">
                  <CheckCircle size={14} />{editingExpenseId ? '저장' : '지출 등록'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
