/**
 * 회차권 사용 회차의 파생 규칙(순수 — store 를 import 하지 않는다, lib-units 스펙 대상).
 * 코어는 사용 회차를 로컬 캐시 기준 절대값으로 서버에 PATCH 한다(store.useSession). 두 기기가 같은 회차권을 동시에 차감하면
 * 둘 다 "5→6" 을 보내 서버는 6(정답 7)이 되고 한 회가 공짜가 된다(16차 점검 #H2, 2026-11-24). 시술 기록(treatment_logs)은 기기마다
 * 따로 생기므로 그 합이 정본이다 — 표시와 자가 치유는 기록에서 다시 센다.
 * 근거 기록이 하나도 없는 회차권(옛 데이터·수기 조정)은 저장값을 그대로 둔다 — customerStats 의 "근거 없으면 내리지 않는다" 와 같은 가드.
 */
export type SessionLogLike = { customerProgramId?: string; sessionsUsed?: number };
export type ProgramLike = { id: string; usedSessions: number; totalSessions: number | null };
export type UsedSessionsIndex = Map<string, number>;
/** 회차권 id → 노쇼로 차감한 회차 수 (12-08). 시술 기록이 아니라 설정 행 noShowDeductions 가 근거 */
export type ForfeitIndex = Map<string, number>;

/**
 * 노쇼 차감 기록(예약 id → "회차권 id" 또는 "회차권 id|auto") → 회차권별 차감 수.
 * 총 회차를 줄이지 않고 **쓴 회차로 센다** — 1회 단가(결제액 ÷ 총 회차)가 그대로라 환불·매출·잔여금액이 틀어지지 않는다(12-08 리뷰 HIGH).
 */
export function buildForfeitIndex(map: Record<string, string> | undefined): ForfeitIndex {
  const idx: ForfeitIndex = new Map();
  for (const v of Object.values(map ?? {})) {
    const id = parseForfeitValue(v).programId;
    if (id) idx.set(id, (idx.get(id) || 0) + 1);
  }
  return idx;
}

/** 기록 값 "cpId" 또는 "cpId|auto"(이 차감으로 회차권이 소진 완료됨 — 되돌리면 다시 연다) */
export function parseForfeitValue(v: string | undefined): { programId: string; autoCompleted: boolean } {
  const [programId = '', flag] = String(v ?? '').split('|');
  return { programId, autoCompleted: flag === 'auto' };
}

/** 회차권 id → 시술 기록이 차감한 회차 합 */
export function buildUsedSessionsIndex(logs: SessionLogLike[]): UsedSessionsIndex {
  const idx: UsedSessionsIndex = new Map();
  for (const t of logs) {
    if (!t.customerProgramId) continue;
    const n = Math.max(0, Number(t.sessionsUsed) || 0);
    idx.set(t.customerProgramId, (idx.get(t.customerProgramId) || 0) + n);
  }
  return idx;
}

/**
 * 기록이 있으면 기록 합 + 노쇼 차감, 없으면 저장값.
 * 저장값 쪽은 차감 때 +1 을 함께 써 두므로 다시 더하지 않는다(기록이 없는 회차권은 저장값만 정본).
 */
export function derivedUsedSessions(cp: ProgramLike, idx: UsedSessionsIndex, forfeits?: ForfeitIndex): number {
  const fromLogs = idx.get(cp.id);
  return fromLogs === undefined ? Math.max(0, cp.usedSessions || 0) : fromLogs + (forfeits?.get(cp.id) || 0);
}

/** 잔여 회차 — 기간제(총 회차 없음)는 null, 0 아래로 내려가지 않는다 */
export function remainingSessions(cp: Pick<ProgramLike, 'totalSessions'>, used: number): number | null {
  return cp.totalSessions == null ? null : Math.max(0, cp.totalSessions - used);
}

/** 저장값이 기록 합과 다르면 고쳐 쓸 값, 같거나 근거가 없으면 null */
export function sessionsDrift(cp: ProgramLike, idx: UsedSessionsIndex, forfeits?: ForfeitIndex): number | null {
  const fromLogs = idx.get(cp.id);
  if (fromLogs === undefined) return null;
  const want = fromLogs + (forfeits?.get(cp.id) || 0);
  return want === (cp.usedSessions || 0) ? null : want;
}
