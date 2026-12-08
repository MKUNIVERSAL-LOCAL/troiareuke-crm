// ReservationPolicyCard — 설정 > 영업시간 > 예약 정책(겹침 예약 금지) (비코어, 173, GAP R-3)
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { notify } from '../../lib/notify';
import { isAuthApiConfigured } from '../../lib/authApi';
import { getReservationPolicy, setReservationPolicy } from '../../lib/reservationPolicy';
import { describePrefLoss } from '../../lib/prefLandedRule'; // 저장이 정말 남았는지 (304)
import { prefSaveMode } from '../../lib/prefSaveMode';
import { NO_SHOW_PASS_LABELS, noShowPassModeOf, type NoShowPassMode } from '../../lib/reservationPolicyRule';

export default function ReservationPolicyCard() {
  const [policy, setPolicy] = useState(() => getReservationPolicy());
  const toggle = (blockOverlap: boolean) => {
    const next = { ...policy, blockOverlap };
    const landed = setReservationPolicy(next);
    setPolicy(next);
    // 304: 안 남았는데 "이제 저장할 수 없습니다" 라고 말하지 않는다 — 다시 열면 겹침이 다시 허용된다
    const lost = describePrefLoss(landed, '겹치는 예약 금지 설정', prefSaveMode());
    if (lost) { notify.error(lost); return; }
    notify.success(blockOverlap ? '같은 담당자의 겹치는 예약은 이제 저장할 수 없습니다(빈 시간 제안만).' : '겹치는 예약은 경고 뒤 저장할 수 있습니다.');
  };
  const setNoShowPass = (noShowPass: NoShowPassMode) => {
    const next = { ...policy, noShowPass };
    const landed = setReservationPolicy(next);
    setPolicy(next);
    const lost = describePrefLoss(landed, '노쇼 회차 처리 설정', prefSaveMode());
    if (lost) { notify.error(lost); return; }
    notify.success(`노쇼 때 회차권: ${NO_SHOW_PASS_LABELS[noShowPass]}`);
  };
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden" data-testid="reservation-policy-card">
      <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
        <ShieldAlert size={15} className="text-[#1a3a8f]" />
        <h3 className="text-sm font-bold text-gray-900">예약 정책</h3>
      </div>
      <div className="px-6 py-5 space-y-3">
        <label className="flex items-start gap-3 text-sm text-gray-800">
          <input type="checkbox" role="switch" checked={policy.blockOverlap} onChange={e => toggle(e.target.checked)} className="rounded mt-0.5" aria-label="겹치는 예약 금지" />
          <span>
            <b>겹치는 예약 금지</b> — 같은 담당자의 시간이 겹치면 "그래도 등록" 없이 막고 빈 시간만 제안합니다. 꺼져 있으면(기본) 경고 뒤 등록할 수 있습니다.
            <span className="block text-xs text-gray-500 mt-1">준비·정리 시간, 근무 외 시간, 휴무일 경고는 이 설정과 무관하게 확인만 합니다. 이미 저장된 겹침 예약의 시간을 바꾸지 않는 수정(메모 등)은 막지 않습니다.{isAuthApiConfigured ? ' 이 지점의 모든 PC 에 적용됩니다.' : ''} 두 PC 가 동시에 같은 칸을 잡는 경우는 서버 검사(승인 B-2) 뒤 막힙니다.</span>
          </span>
        </label>
        <fieldset className="pt-3 border-t border-gray-100" data-testid="noshow-pass-policy">
          <legend className="text-sm font-bold text-gray-800">노쇼 때 회차권</legend>
          <p className="text-xs text-gray-500 mt-1 mb-2">회차권이 있는 고객을 노쇼로 기록할 때 회차를 깎을지 정합니다. 깎으면 회차 이력에 "노쇼 차감" 으로 남고, [예약 복구]나 [완료처리]로 되돌리면 회차도 돌아옵니다.</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NO_SHOW_PASS_LABELS) as NoShowPassMode[]).map(m => (
              <label key={m} className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm cursor-pointer ${noShowPassModeOf(policy) === m ? 'border-[#1a3a8f] bg-blue-50 text-[#1a3a8f] font-semibold' : 'border-gray-200 text-gray-700'}`}>
                <input type="radio" name="noshow-pass" value={m} checked={noShowPassModeOf(policy) === m} onChange={() => setNoShowPass(m)} />
                {NO_SHOW_PASS_LABELS[m]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
