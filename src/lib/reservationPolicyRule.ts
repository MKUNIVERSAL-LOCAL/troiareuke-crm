// reservationPolicyRule — 예약 정책 판정 (순수, 173, GAP R-3 2단계). 저장은 reservationPolicy.ts(설정 행)
/** 노쇼 때 회차권 처리 (오너 2026-12-08: "노쇼가 나도 회차를 깎을지 사용자가 선택") — ask 매번 묻기 · deduct 1회 차감 · keep 차감 안 함 */
export type NoShowPassMode = 'ask' | 'deduct' | 'keep';
export const NO_SHOW_PASS_LABELS: Record<NoShowPassMode, string> = { ask: '매번 묻기', deduct: '1회 차감', keep: '차감하지 않음' };
export interface ReservationPolicy { blockOverlap: boolean; noShowPass?: NoShowPassMode }
export const DEFAULT_RESERVATION_POLICY: ReservationPolicy = { blockOverlap: false, noShowPass: 'ask' };
/** 저장값이 깨졌으면 '매번 묻기' — 조용히 깎거나 조용히 안 깎지 않는다 */
export function noShowPassModeOf(p: ReservationPolicy | undefined): NoShowPassMode {
  const v = p?.noShowPass;
  return v === 'deduct' || v === 'keep' || v === 'ask' ? v : 'ask';
}

export type OverlapDecision = 'allow' | 'confirm' | 'block';
/** 겹침이 있을 때 — 정책이 켜져 있으면 막고(block), 꺼져 있으면 확인(confirm). 겹침이 없으면 allow. 버퍼·근무 창 경고는 정책과 무관하게 confirm */
export function decideOverlap(policy: ReservationPolicy, hasStaffOverlap: boolean): OverlapDecision {
  if (!hasStaffOverlap) return 'allow';
  return policy.blockOverlap ? 'block' : 'confirm';
}
