/**
 * 지점 카카오톡 채널 연동 정보 (오너 2026-12-08: "각 사용자의 카카오톡 채널을 연동할 수 있게만") — 순수 규칙.
 *
 * 연동 단계
 *  - none   : 채널 정보 없음
 *  - linked : 채널 주소(pf.kakao.com/_xxxx)가 확인됨 → 고객에게 보내는 문자에 "채널 추가" 링크를 넣을 수 있다
 *  - sender : 발신 프로필 키까지 적음 → 본사 발송 계약(알림톡·브랜드메시지)이 열리면 이 채널 이름으로 발송한다
 * 실제 카카오 발송은 이 단계와 무관하게 서버 발송 계약 뒤에 열린다 — 그 전엔 문자로 나간다(화면이 그렇게 말한다).
 */
import type { KakaoSettings } from '../types';

export type KakaoChannelStage = 'none' | 'linked' | 'sender';

/** 검색용 아이디: 앞의 @ 를 붙이고 공백 제거. 비어 있으면 '' */
export function normalizeSearchId(v: string | undefined): string {
  const t = (v ?? '').trim().replace(/\s+/g, '');
  if (!t) return '';
  return t.startsWith('@') ? t : `@${t}`;
}

/** 검색용 아이디 형식 — @ 뒤 한글·영문·숫자·._- 1~30자 */
export function isValidSearchId(v: string): boolean {
  return /^@[0-9A-Za-z가-힣._-]{1,30}$/.test(v);
}

/** 채널 주소 정리 — 앞뒤 공백, http→https, 끝의 / 와 /friend·/chat 꼬리를 뗀다. 형식이 아니면 null */
export function normalizeChannelUrl(v: string | undefined): string | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  // 대문자 스킴·www·뒤의 경로(/friend·/chat·/posts…)·쿼리(?from=…)는 붙여 넣기에서 흔하다 — 채널 id 만 뽑는다 (12-08 리뷰 LOW)
  const m = /^(?:https?:\/\/)?(?:www\.)?pf\.kakao\.com\/(_[0-9A-Za-z]{2,20})(?:[/?#].*)?$/i.exec(t);
  return m ? `https://pf.kakao.com/${m[1]}` : null;
}

/** 오픈채팅 주소 — https://open.kakao.com/o/xxxx 꼴만 */
export function normalizeOpenchatUrl(v: string | undefined): string | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  const m = /^(?:https?:\/\/)?(?:www\.)?open\.kakao\.com\/o\/([0-9A-Za-z]{4,20})(?:[/?#].*)?$/i.exec(t);
  return m ? `https://open.kakao.com/o/${m[1]}` : null;
}

/** 발신 프로필 키 — 발송 업체(SOLAPI 등)에서 채널을 등록하면 받는 영문·숫자 키(20~60자) */
export function isValidSenderKey(v: string): boolean {
  return /^[0-9A-Za-z_-]{20,60}$/.test(v.trim());
}

export function kakaoChannelStage(k: KakaoSettings | undefined): KakaoChannelStage {
  if (!k || !normalizeChannelUrl(k.channelUrl)) return 'none';
  return k.senderKey && isValidSenderKey(k.senderKey) ? 'sender' : 'linked';
}

/** 고객이 눌러 채널을 친구 추가하는 주소 */
export function channelFriendUrl(k: KakaoSettings | undefined): string | null {
  const u = normalizeChannelUrl(k?.channelUrl);
  return u ? `${u}/friend` : null;
}

export interface KakaoFormInput { channelName: string; searchId: string; channelUrl: string; senderKey: string; openchatUrl: string }

/** 설정 입력 검사 → 저장할 값 또는 첫 오류 문구. 채널 주소는 연동의 필수값, 나머지는 선택 */
export function validateKakaoForm(f: KakaoFormInput, prev: KakaoSettings): { ok: true; value: KakaoSettings } | { ok: false; error: string } {
  const searchId = normalizeSearchId(f.searchId);
  if (searchId && !isValidSearchId(searchId)) return { ok: false, error: '검색용 아이디는 @ 뒤에 한글·영문·숫자로 30자까지 적어주세요.' };
  const channelUrl = f.channelUrl.trim() ? normalizeChannelUrl(f.channelUrl) : '';
  if (channelUrl === null) return { ok: false, error: '채널 주소는 https://pf.kakao.com/_xxxx 꼴입니다. 카카오톡 채널 관리자센터 > 채널 홈 주소를 복사해 붙여 주세요.' };
  const senderKey = f.senderKey.trim();
  if (senderKey && !isValidSenderKey(senderKey)) return { ok: false, error: '발신 프로필 키는 발송 업체에서 받은 영문·숫자 키(20자 이상)입니다. 모르면 비워 두세요.' };
  if (senderKey && !channelUrl) return { ok: false, error: '발신 프로필 키를 쓰려면 채널 주소를 먼저 적어주세요.' };
  const openchatUrl = f.openchatUrl.trim() ? normalizeOpenchatUrl(f.openchatUrl) : '';
  if (openchatUrl === null) return { ok: false, error: '오픈채팅 주소는 https://open.kakao.com/o/xxxx 꼴입니다.' };
  return {
    ok: true,
    value: {
      ...prev,
      channelName: f.channelName.trim() || undefined,
      channelId: searchId || undefined,
      channelUrl: channelUrl || undefined,
      senderKey: senderKey || undefined,
      openchatUrl: openchatUrl || undefined,
      linkedAt: channelUrl ? (prev.channelUrl === channelUrl && prev.linkedAt ? prev.linkedAt : new Date().toISOString()) : undefined,
    },
  };
}

/** 문자 본문 끝에 붙이는 채널 안내 줄 */
export function channelLinkLine(k: KakaoSettings | undefined): string | null {
  const url = channelFriendUrl(k);
  if (!url) return null;
  return `카카오톡 채널${k?.channelName ? ` '${k.channelName}'` : ''} 추가하기: ${url}`;
}
