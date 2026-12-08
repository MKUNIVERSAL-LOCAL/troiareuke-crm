// KakaoChannelCard — 설정 > 연동 > 카카오톡 채널 (비코어, 오너 2026-12-08 "각 사용자의 카카오톡 채널을 연동할 수 있게만")
// 지점이 자기 채널(이름·검색용 아이디·채널 주소·발신 프로필 키·오픈채팅 주소)을 적어 연동한다.
// 연동되면 문자 발송 창에서 "채널 추가" 링크를 본문에 넣을 수 있다. 카카오 알림톡·브랜드메시지 발송 자체는
// 본사 발송 계약 뒤에 열린다 — 이 카드는 그 전까지 "문자로 나갑니다" 를 숨기지 않는다.
import { useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import type { KakaoSettings } from '../../types';
import { SettingsStore, getShopId } from '../../lib/store';
import { notify } from '../../lib/notify';
import { prefLanded } from '../../lib/prefLandedRule';
import { validateKakaoForm, kakaoChannelStage, channelFriendUrl, normalizeChannelUrl } from '../../lib/kakaoChannelRule';

const STAGE_TEXT = {
  none: { label: '미연동', tone: 'bg-gray-100 text-gray-700' },
  linked: { label: '채널 연동됨', tone: 'bg-green-100 text-green-800' },
  sender: { label: '채널·발신 프로필 연동됨', tone: 'bg-green-100 text-green-800' },
} as const;

/** 저장 직후 디스크의 설정 행을 되읽어 kakao 칸이 정말 남았는지 (저장 공간 초과는 조용히 삼켜진다) */
function kakaoLanded(value: KakaoSettings) {
  try {
    const raw = localStorage.getItem(`crm_${getShopId()}_settings`);
    if (!raw) return prefLanded(null, value);
    return prefLanded(JSON.parse(raw)?.kakao, value);
  } catch {
    return prefLanded(null, value);
  }
}

export default function KakaoChannelCard({ beforeSave }: { beforeSave: () => Promise<void> }) {
  const [saved, setSaved] = useState<KakaoSettings>(() => SettingsStore.get().kakao);
  const [form, setForm] = useState(() => ({
    channelName: saved.channelName ?? '',
    searchId: saved.channelId ?? '',
    channelUrl: saved.channelUrl ?? '',
    senderKey: saved.senderKey ?? '',
    openchatUrl: saved.openchatUrl ?? '',
  }));
  const [error, setError] = useState('');
  const stage = kakaoChannelStage(saved);
  const friendUrl = channelFriendUrl(saved);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => { setForm(f => ({ ...f, [k]: e.target.value })); setError(''); };

  const save = async () => {
    const checked = validateKakaoForm(form, SettingsStore.get().kakao);
    if (!checked.ok) { setError(checked.error); return; }
    await beforeSave();
    SettingsStore.save({ kakao: checked.value });
    const landed = kakaoLanded(checked.value);
    if (landed === 'lost') { notify.error('카카오톡 채널 정보가 이 PC 에 저장되지 않았습니다(저장 공간 부족). 백업 탭에서 공간을 확인한 뒤 다시 저장해주세요.'); return; }
    setSaved(checked.value);
    setForm(f => ({ ...f, searchId: checked.value.channelId ?? '', channelUrl: checked.value.channelUrl ?? '', openchatUrl: checked.value.openchatUrl ?? '' }));
    notify.success(checked.value.channelUrl ? '카카오톡 채널을 연동했습니다. 문자 발송 창에서 채널 추가 링크를 넣을 수 있습니다.' : '카카오톡 채널 정보를 저장했습니다.');
  };

  const disconnect = async () => {
    await beforeSave();
    const next: KakaoSettings = { ...SettingsStore.get().kakao, channelName: undefined, channelId: undefined, channelUrl: undefined, senderKey: undefined, linkedAt: undefined };
    SettingsStore.save({ kakao: next });
    if (kakaoLanded(next) === 'lost') { notify.error('연동 해제가 이 PC 에 저장되지 않았습니다(저장 공간 부족).'); return; }
    setSaved(next);
    setForm(f => ({ ...f, channelName: '', searchId: '', channelUrl: '', senderKey: '' }));
    notify.success('카카오톡 채널 연동을 해제했습니다.');
  };

  const input = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-300';
  return (
    <div className="space-y-4" data-testid="kakao-channel-card">
      <div className="flex items-center gap-3 p-4 rounded-xl border bg-yellow-50 border-yellow-200">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-900 text-lg font-bold bg-yellow-300" aria-hidden="true">K</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-gray-900">카카오톡 채널{saved.channelName ? ` · ${saved.channelName}` : ''}</p>
            <span data-testid="kakao-channel-stage" className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full ${STAGE_TEXT[stage].tone}`}>
              {stage === 'none' ? <AlertCircle size={11} /> : <CheckCircle2 size={11} />}{STAGE_TEXT[stage].label}
            </span>
          </div>
          {friendUrl && (
            <a href={normalizeChannelUrl(saved.channelUrl) ?? undefined} target="_blank" rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 underline">
              채널 열어 확인 <ExternalLink size={11} />
            </a>
          )}
        </div>
      </div>

      <div className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-1">
        <p className="font-semibold text-gray-800">연동 방법</p>
        <p>1. 카카오톡 채널 관리자센터(center-pf.kakao.com)에서 매장 채널을 엽니다.</p>
        <p>2. 채널 홈 주소(https://pf.kakao.com/_xxxx)와 검색용 아이디(@xxx)를 복사해 아래에 붙여 넣습니다.</p>
        <p>3. 발신 프로필 키는 본사가 발송 업체에 채널을 등록해 드린 뒤 받는 값입니다. 모르면 비워 두세요.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-gray-700">채널 이름
          <input className={`${input} mt-1`} value={form.channelName} onChange={set('channelName')} placeholder="예: 트로이아르케 강남점" aria-label="채널 이름" />
        </label>
        <label className="block text-xs font-medium text-gray-700">검색용 아이디
          <input className={`${input} mt-1`} value={form.searchId} onChange={set('searchId')} placeholder="@troiareuke" aria-label="검색용 아이디" />
        </label>
        <label className="block text-xs font-medium text-gray-700 sm:col-span-2">채널 홈 주소 (연동에 필요)
          <input className={`${input} mt-1`} value={form.channelUrl} onChange={set('channelUrl')} placeholder="https://pf.kakao.com/_xxxx" aria-label="채널 홈 주소" inputMode="url" />
        </label>
        <label className="block text-xs font-medium text-gray-700 sm:col-span-2">발신 프로필 키 (선택)
          <input className={`${input} mt-1`} value={form.senderKey} onChange={set('senderKey')} placeholder="본사 발송 등록 뒤 받는 키" aria-label="발신 프로필 키" autoComplete="off" />
        </label>
        <label className="block text-xs font-medium text-gray-700 sm:col-span-2">오픈채팅 주소 (선택)
          <input className={`${input} mt-1`} value={form.openchatUrl} onChange={set('openchatUrl')} placeholder="https://open.kakao.com/o/xxxx" aria-label="오픈채팅 주소" inputMode="url" />
        </label>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
        <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
        <span>연동하면 문자 발송 창에서 [카카오 채널 링크 넣기]로 고객에게 채널 추가 주소를 보낼 수 있습니다. 카카오톡 알림톡·브랜드메시지로 직접 보내는 것은 본사 발송 계약 뒤에 열리며, 그 전에는 문자로 나갑니다.</span>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => void save()} className="px-6 py-2.5 text-sm font-medium bg-[#1a3a8f] text-white rounded-xl hover:bg-[#15306e] transition-colors">
          {stage === 'none' ? '채널 연동하기' : '변경 저장'}
        </button>
        {stage !== 'none' && (
          <button type="button" onClick={() => void disconnect()} className="px-4 py-2.5 text-sm font-medium border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50">
            연동 해제
          </button>
        )}
      </div>
    </div>
  );
}
