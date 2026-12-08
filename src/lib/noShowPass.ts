// 노쇼 때 회차권 처리 (오너 2026-12-08) — 설정 > 예약 정책 > "노쇼 때 회차권"(매번 묻기 · 1회 차감 · 차감하지 않음).
// 차감은 시술 기록을 만들지 않고 **쓴 회차 1회**로 센다 — 근거는 설정 행 noShowDeductions(예약 id → 회차권 id).
// 총 회차를 줄이면 1회 단가(결제액 ÷ 총 회차)가 바뀌어 환불·매출·잔여금액이 틀어진다(12-08 리뷰 HIGH) — 그래서 총 회차는 건드리지 않는다.
// 사용 회차를 세는 곳(programSessions·dataExport·programAlerts)이 이 기록을 더하고, 저장값(usedSessions)에도 +1 을 써 둔다.
// 방문 수·시술 통계는 시술 기록만 세므로 부풀지 않는다. [예약 복구]·[완료처리] 때 1회를 돌려준다.
import type { CustomerProgram, Reservation } from '../types';
import { CustomerProgramStore, PaymentStore } from './store';
import { getUsablePrograms } from './customerPrograms';
import { usedSessionsFor } from './programSessions';
import { parseForfeitValue } from './programSessionsRule';
import { appendProgramNote } from './programNotes';
import { getPreference, setPreference } from './shopPreferences';
import { getReservationPolicy } from './reservationPolicy';
import { noShowPassModeOf } from './reservationPolicyRule';
import { askConfirmWithChoice } from './confirmDialog';
import { notify } from './notify';
import { formatDate } from './format';
import { describePrefLoss } from './prefLandedRule';
import { prefSaveMode } from './prefSaveMode';

/** 깎을 수 있는 회차권 — 예약일 현재 쓸 수 있고(구매 뒤·만료 전) 회차를 세며 남은 회차가 있는 것 */
function deductible(customerId: string, date: string): CustomerProgram[] {
  return getUsablePrograms(customerId, date)
    .filter(cp => !cp.purchaseDate || cp.purchaseDate.slice(0, 10) <= date) // 노쇼 뒤에 산 회차권은 깎지 않는다 (리뷰 LOW)
    .filter(cp => cp.totalSessions !== null && (cp.totalSessions as number) - usedSessionsFor(cp) > 0);
}

function saveMap(map: Record<string, string>, what: string): boolean {
  const lost = describePrefLoss(setPreference('noShowDeductions', map), what, prefSaveMode());
  if (lost) { notify.error(lost); return false; }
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
  const used = usedSessionsFor(target);
  const total = target.totalSessions as number;
  const autoCompleted = !target.isCompleted && used + 1 >= total;
  // 기록 먼저 — 기록이 안 남으면 사용 회차 계산에 들어가지 않으므로 저장값도 건드리지 않는다(가짜 차감 금지)
  const map = { ...(getPreference('noShowDeductions') ?? {}), [r.id]: autoCompleted ? `${target.id}|auto` : target.id };
  if (!saveMap(map, '노쇼 차감 기록')) return null;
  CustomerProgramStore.update(target.id, { usedSessions: Math.max(0, target.usedSessions || 0) + 1, ...(autoCompleted ? { isCompleted: true } : {}) });
  appendProgramNote(target.id, `노쇼 1회 차감 (사용 ${used}회 → ${used + 1}회)`, `${formatDate(r.date)} ${r.startTime} 예약${actor ? ` · ${actor}` : ''}`);
  return target.programName;
}

/**
 * 노쇼로 깎았던 예약을 되돌릴 때 — 그 회차권에 1회를 돌려준다. 돌려줬으면 회차권 이름.
 * 그 사이 회차권을 환불했거나 손으로 종료했으면 돌려주지 않고 알린다(닫힌 회차권을 몰래 다시 열지 않는다, 리뷰 MED).
 */
export function returnNoShowDeduction(reservationId: string, actor?: string): string | null {
  const map = getPreference('noShowDeductions') ?? {};
  const raw = map[reservationId];
  if (!raw) return null;
  const { programId, autoCompleted } = parseForfeitValue(raw);
  const cp = CustomerProgramStore.getById(programId);
  const refunded = !!cp && PaymentStore.getAll().some(p => p.type === 'program' && p.status === 'refunded' && p.referenceId === cp.id);
  if (cp && (refunded || (cp.isCompleted && !autoCompleted))) {
    notify.info(`${cp.programName} 회차권이 ${refunded ? '환불' : '종료'}되어 노쇼 차감 1회는 되돌리지 않았습니다. 필요하면 고객 상세의 [관리]에서 보정해주세요.`);
    return null; // 기록은 남긴다 — 그 회차는 계속 쓴 회차로 센다
  }
  const { [reservationId]: _gone, ...rest } = map;
  if (!saveMap(rest, '노쇼 차감 되돌림 기록')) return null;
  if (!cp) return null; // 회차권이 지워졌으면 기록만 정리
  const used = usedSessionsFor(cp); // 기록을 지운 뒤라 이미 1 줄어든 값
  CustomerProgramStore.update(cp.id, { usedSessions: Math.max(0, (cp.usedSessions || 0) - 1), ...(autoCompleted && cp.isCompleted ? { isCompleted: false } : {}) });
  appendProgramNote(cp.id, `노쇼 차감 되돌림 (사용 ${used + 1}회 → ${used}회)`, actor);
  return cp.programName;
}
