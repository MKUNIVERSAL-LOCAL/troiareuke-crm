/**
 * careRevenueRule — 관리 매출(시술로 차감된 회차의 매출)의 순수 규칙 (오너 2026-12-16 요청, 매출·손익 > 관리 매출 탭).
 *  - 줄 = 그 달 시술 기록 중 회차권을 차감한 것. 금액 = 차감 회차 × 회당 가격(결제액 ÷ 총 회차), **줄마다 반올림**.
 *  - 합계 = 줄 합 — 이달 지표 카드의 "회원권 실현"(revenueMetricsRule)도 이 합계를 쓴다(탭과 카드 숫자가 같아야 매장이 믿는다, 260).
 *  - 기간제(총 회차 없음)·회차 0 인 회차권은 회당 가격을 정할 수 없어 0원 줄로 보여 준다(차감 사실은 남긴다).
 */
export interface CareProgram { id: string; pricePaid: number; totalSessions: number | null; usedSessions?: number; programName?: string; customerName?: string }
export interface CareLog { id?: string; treatmentDate: string; customerProgramId?: string; sessionsUsed?: number; customerName?: string; programName?: string; staffName?: string }

export interface CareRow {
  key: string;
  date: string;
  customerName: string;
  programName: string;
  staffName: string;
  sessions: number;
  perSession: number;   // 회당 가격(반올림, 표시용)
  amount: number;       // 차감 회차 × 회당 가격(반올림)
  priced: boolean;      // 회당 가격을 정할 수 있었는지
}

export function careRevenueRows(month: string, logs: CareLog[], programs: CareProgram[]): CareRow[] {
  const byId = new Map(programs.map(p => [p.id, p]));
  return logs
    .filter(l => l.customerProgramId && l.treatmentDate.startsWith(month))
    .map((l, i) => {
      const p = byId.get(l.customerProgramId as string);
      const sessions = Math.max(0, Number(l.sessionsUsed) || 0);
      const per = p && p.totalSessions && p.totalSessions > 0 ? p.pricePaid / p.totalSessions : 0;
      return {
        key: l.id || `${l.treatmentDate}-${i}`,
        date: l.treatmentDate,
        customerName: l.customerName || p?.customerName || '',
        programName: l.programName || p?.programName || '',
        staffName: l.staffName || '',
        sessions,
        perSession: Math.round(per),
        amount: Math.round(per * sessions),
        priced: per > 0,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function careRevenueTotal(rows: CareRow[]): number {
  return rows.reduce((s, r) => s + r.amount, 0);
}
