import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard } from './helpers';

/**
 * 지점 카카오톡 채널 연동 (오너 2026-12-08 "각 사용자의 카카오톡 채널을 연동할 수 있게만")
 * 설정 > 연동 설정에서 채널을 연동하면 → 문자 발송 창에 [카카오 채널 링크 넣기]가 생기고, 발송 화면은 "발송은 문자" 라고 정직하게 말한다.
 * 잘못된 주소는 저장하지 않고 이유를 알린다. 연동 해제하면 링크 버튼이 사라진다.
 */

const acc = makeAccount('KC');

test('카카오톡 채널을 연동하면 문자에 채널 추가 링크를 넣을 수 있다', async ({ page }) => {
  test.slow();
  await signupAndOnboard(page, acc);

  // 연동 전: 문자 발송 창에 링크 버튼이 없다
  await page.goto('/messaging');
  await page.getByRole('button', { name: '메시지 보내기' }).click();
  let compose = page.getByRole('dialog', { name: '메시지 발송' });
  await expect(compose).toBeVisible();
  await expect(compose.getByTestId('insert-kakao-channel')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/settings?tab=integrations');
  const card = page.getByTestId('kakao-channel-card');
  await expect(card.getByTestId('kakao-channel-stage')).toHaveText('미연동');

  // 형식이 틀리면 저장하지 않고 이유를 알린다
  await card.getByLabel('채널 홈 주소').fill('https://example.com/abc');
  await card.getByRole('button', { name: '채널 연동하기' }).click();
  await expect(card.getByRole('alert')).toContainText('https://pf.kakao.com/_xxxx');
  await expect(card.getByTestId('kakao-channel-stage')).toHaveText('미연동');

  // 올바른 값 — 검색용 아이디는 @ 를 붙여 주고, /friend 꼬리는 떼어 저장
  await card.getByLabel('채널 이름').fill('트로이 강남점');
  await card.getByLabel('검색용 아이디').fill('troia_gn');
  await card.getByLabel('채널 홈 주소').fill('pf.kakao.com/_AbC123/friend');
  await card.getByLabel('오픈채팅 주소').fill('https://open.kakao.com/o/gXyZ1234');
  await card.getByRole('button', { name: '채널 연동하기' }).click();
  await expect(card.getByTestId('kakao-channel-stage')).toHaveText('채널 연동됨');
  await expect(card.getByLabel('검색용 아이디')).toHaveValue('@troia_gn');
  await expect(card.getByLabel('채널 홈 주소')).toHaveValue('https://pf.kakao.com/_AbC123');
  await expect(card.getByRole('link', { name: /채널 열어 확인/ })).toHaveAttribute('href', 'https://pf.kakao.com/_AbC123');

  // 다시 열어도 남아 있다
  await page.goto('/');
  await page.goto('/settings?tab=integrations');
  await expect(page.getByTestId('kakao-channel-card').getByTestId('kakao-channel-stage')).toHaveText('채널 연동됨');

  // 문자 발송: 정직한 상태 칩 + 링크 넣기(두 번 넣지 않는다)
  await page.goto('/messaging');
  await expect(page.getByTestId('kakao-channel-chip')).toContainText('@troia_gn 연동됨 · 발송은 문자');
  await page.getByRole('button', { name: '메시지 보내기' }).click();
  compose = page.getByRole('dialog', { name: '메시지 발송' });
  const body = compose.getByPlaceholder(/발송할 메시지 내용을 입력하세요/);
  await body.fill('이번 달 이벤트 안내드립니다.');
  await compose.getByTestId('insert-kakao-channel').click();
  await expect(body).toHaveValue("이번 달 이벤트 안내드립니다.\n카카오톡 채널 '트로이 강남점' 추가하기: https://pf.kakao.com/_AbC123/friend");
  await expect(compose.getByTestId('insert-kakao-channel')).toBeDisabled();
  await compose.getByTestId('insert-kakao-openchat').click();
  await expect(body).toHaveValue(/\n오픈채팅 참여하기: https:\/\/open\.kakao\.com\/o\/gXyZ1234$/);
  await page.keyboard.press('Escape');

  // 연동 해제 → 링크 버튼이 사라진다(오픈채팅은 남는다)
  await page.goto('/settings?tab=integrations');
  await page.getByTestId('kakao-channel-card').getByRole('button', { name: '연동 해제' }).click();
  await expect(page.getByTestId('kakao-channel-card').getByTestId('kakao-channel-stage')).toHaveText('미연동');
  await page.goto('/messaging');
  await page.getByRole('button', { name: '메시지 보내기' }).click();
  compose = page.getByRole('dialog', { name: '메시지 발송' });
  await expect(compose.getByTestId('insert-kakao-channel')).toHaveCount(0);
  await expect(compose.getByTestId('insert-kakao-openchat')).toBeVisible();
});
