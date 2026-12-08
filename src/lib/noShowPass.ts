// 노쇼 때 회차권 처리 (오너 2026-12-08) — 설정 > 예약 정책 > "노쇼 때 회차권"(매번 묻기 · 1회 차감 · 차감하지 않음).
// 차감은 시술 기록을 만들지 않고 **총 회차 −1 보정**으로 남긴다 — 방문 수·시술 통계가 부풀지 않게, 회차 이력에는
// "총 회차 N회 → N-1회 · 노쇼 차감" 으로 보인다(수동 보정과 같은 형식이라 원장 잔여 계산이 그대로 맞는다).
// 어느 회차권에서 깎았는지는 설정 행(noShowDeductions)에 남겨 [예약 복구]·[완료처리] 때 1회를 돌려준다.
import type { CustomerProgram, Reservation } from '../types';
import { CustomerProgramStore } from './store';
import { getUsablePrograms } from './customerPrograms';
import { usedSessionsFor } from './programSessions';
import { appendProgramNote } from './programNotes';
import { totalChangeLine } from './programNoteFormat';
import { getPreference, setPreference } from './shopPreferences';
import { getReservationPolicy } from './reservationPolicy';
import { noShowPassModeOf } from './reservationPolicyRule';
import { askConfirmWithChoice } from './confirmDialog';
import { notify } from './notify';
import { formatDate } from './format';
import { describePrefLoss } from './prefLandedRule';
import { prefSaveMode } from './prefSaveMode';

/** 깎을 수 있는 회차권 — 쓸 수 있고(만료 전) 회차를 세며 남은 회차가 있는 것 */
function deductible(customerId: string, date: string): CustomerProgram[] {
  return getUsablePrograms(customerId, date).filter(cp => cp.totalSessions !== null && (cp.totalSessions as number) - usedSessionsFor(cp) > 0);
}

function changeTotal(cp: CustomerProgram, delta: number, reason: string): boolean {
  const from = cp.totalSessions as number;
  const to = from + delta;
  if (to < 0) return false;
  const used = usedSessionsFor(cp);
  if (!CustomerProgramStore.update(cp.id, { totalSessions: to, isCompleted: used >= to })) return false;
  appendProgramNote(cp.id, totalChangeLine(from, to), reason);
  return true;
}

/** 노쇼로 기록한 직후 — 정책에 따라 묻거나 깎는다. 깎았으면 회차권 이름, 아니면 null */
export async function handleNoShowPass(r: Reservation, actor?: string): Promise<string | null> {
  const mode = noShowPassModeOf(getReservationPolicy());
  if (mode === 'keep') return null;
  const passes = deductible(r.customerId, r.date);
  if (passes.length === 0) return null;
  let target: CustomerProgram | undefined;
  if (mode === 'deduct' && passes.length === 1) {
    target = passes[0];
  } else {
    const ans = await askConfirmWithChoice({
      title: '노쇼 회차 차감',
      message: `${r.customerName} 고객의 회차권에서 노쇼 1회를 차감할까요? 차감하지 않으려면 [차감 안 함]을 누르세요.`,
      confirmLabel: '1회 차감', cancelLabel: '차감 안 함',
      choices: passes.map(cp => ({ id: cp.id, label: `${cp.programName} · 잔여 ${(cp.totalSessions as number) - usedSessionsFor(cp)}회` })),
      choiceTitle: passes.length > 1 ? '차감할 회차권' : '회차권',
      allowOtherText: false,
    });
    if (!ans.ok) return null;
    target = passes.find(cp => cp.id === ans.choice) ?? (passes.length === 1 ? passes[0] : undefined);
    if (!target) { notify.error('차감할 회차권을 골라주세요. 노쇼 기록은 그대로이며 회차는 깎지 않았습니다.'); return null; }
  }
  const reason = `노쇼 차감 · ${formatDate(r.date)} ${r.startTime} 예약${actor ? ` · ${actor}` : ''}`;
  if (!changeTotal(target, -1, reason)) { notify.error('회차를 차감하지 못했습니다. 고객 상세의 [관리]에서 직접 보정해주세요.'); return null; }
  const map = { ...(getPreference('noShowDeductions') ?? {}), [r.id]: target.id };
  // 기록이 안 남으면 [예약 복구] 때 1회를 자동으로 돌려주지 못한다 — 숨기지 않고 알린다
  const lost = describePrefLoss(setPreference('noShowDeductions', map), '노쇼 차감 기록(예약 복구 때 자동 되돌림용)', prefSaveMode());
  if (lost) notify.error(lost);
  return target.programName;
}

/** 노쇼로 깎았던 예약을 되돌릴 때 — 그 회차권에 1회를 돌려준다. 돌려줬으면 회차권 이름 */
export function returnNoShowDeduction(reservationId: string, actor?: string): string | null {
  const map = getPreference('noShowDeductions') ?? {};
  const cpId = map[reservationId];
  if (!cpId) return null;
  const { [reservationId]: _gone, ...rest } = map;
  const lost = describePrefLoss(setPreference('noShowDeductions', rest), '노쇼 차감 기록 정리', prefSaveMode());
  if (lost) notify.error(lost);
  const cp = CustomerProgramStore.getById(cpId);
  if (!cp || cp.totalSessions === null) return null;
  return changeTotal(cp, +1, `노쇼 차감 되돌림${actor ? ` · ${actor}` : ''}`) ? cp.programName : null;
}
