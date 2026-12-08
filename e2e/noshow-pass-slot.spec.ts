import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer, pickCustomer } from './helpers';
import { addProgram, sellProgramToCustomer, addReservation, openReservationDetail, acceptAppConfirm, setReservationStatus, openCustomer, expectProgramSessions, plusDaysISO, dialog } from './flows';

/**
 * 오너 2026-12-08
 * ① 시간표 빈 칸을 눌러 그 날짜·시각으로 바로 예약을 연다.
 * ② 노쇼 때 회차권 — 설정 > 예약 정책에서 매번 묻기(기본)·1회 차감·차감하지 않음. 차감은 총 회차를 그대로 두고 쓴 회차 1회로 센다(1회 단가 유지 — 환불·매출이 틀어지지 않게),
 *    [예약 복구]로 되돌리면 1회가 돌아온다.
 */

const acc = makeAccount('NS');

test('빈 시간 칸으로 예약하고, 노쇼 회차 차감은 설정대로 묻고·깎고·되돌린다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);
  await addProgram(page, { name: '노쇼테스트 10회권', price: 100000, sessions: 10 });
  await sellProgramToCustomer(page, acc, '노쇼테스트 10회권 — 100,000원');

  // ① 빈 칸 → 예약 추가가 그 날짜·15:30 으로 열린다
  const today = plusDaysISO(0);
  await page.goto('/reservations');
  await page.locator(`[data-testid="slot-add"][data-slot="${today} 15:30"]`).filter({ visible: true }).first().click();
  const add = dialog(page, '예약 추가');
  await expect(add).toBeVisible();
  await expect(add.getByLabel('예약 날짜')).toHaveValue(today);
  await expect(add.getByLabel('시작 시간')).toHaveValue('15:30');
  await pickCustomer(page, acc.customer, add);
  await add.getByLabel('담당 직원').selectOption({ index: 1 });
  await add.getByLabel('시술', { exact: true }).selectOption({ index: 1 });
  await add.getByRole('button', { name: '예약 저장' }).click();
  await expect(add).toHaveCount(0);

  // ② 기본(매번 묻기): 노쇼 기록 뒤 차감 여부를 묻고, [1회 차감] → 사용 0회 → 1회(총 10회 그대로)
  let d = await openReservationDetail(page, '15:30');
  await d.getByRole('button', { name: '노쇼', exact: true }).click();
  await acceptAppConfirm(page, '노쇼 처리', '노쇼 기록');
  await acceptAppConfirm(page, '노쇼 회차 차감', '1회 차감');
  await expect(page.getByText(/노쇼테스트 10회권 1회를 차감했습니다/).first()).toBeVisible();
  await openCustomer(page, acc);
  await expectProgramSessions(page, '노쇼테스트 10회권', 1, 10);

  // [예약 복구] → 1회가 돌아온다
  await page.goto('/reservations');
  await setReservationStatus(page, '15:30', '예약 복구');
  await expect(page.getByText(/노쇼로 차감한 노쇼테스트 10회권 1회를 돌려놓았습니다/).first()).toBeVisible();
  await openCustomer(page, acc);
  await expectProgramSessions(page, '노쇼테스트 10회권', 0, 10);

  // 묻는 창에서 [차감 안 함] → 회차 그대로
  await page.goto('/reservations');
  d = await openReservationDetail(page, '15:30');
  await d.getByRole('button', { name: '노쇼', exact: true }).click();
  await acceptAppConfirm(page, '노쇼 처리', '노쇼 기록');
  await acceptAppConfirm(page, '노쇼 회차 차감', '차감 안 함');
  await openCustomer(page, acc);
  await expectProgramSessions(page, '노쇼테스트 10회권', 0, 10);

  // 설정을 '1회 차감' 으로 — 회차권이 하나면 묻지 않고 깎는다
  await page.goto('/settings?tab=hours');
  const policy = page.getByTestId('noshow-pass-policy');
  await policy.getByRole('radio', { name: '1회 차감' }).check();
  await expect(page.getByText('노쇼 때 회차권: 1회 차감').first()).toBeVisible();
  await page.goto('/reservations');
  await addReservation(page, acc, '17:00');
  d = await openReservationDetail(page, '17:00');
  await d.getByRole('button', { name: '노쇼', exact: true }).click();
  await acceptAppConfirm(page, '노쇼 처리', '노쇼 기록');
  await expect(page.getByRole('dialog', { name: '노쇼 회차 차감' })).toHaveCount(0);
  await openCustomer(page, acc);
  await expectProgramSessions(page, '노쇼테스트 10회권', 1, 10);

  // '차감하지 않음' — 묻지도 깎지도 않는다
  await page.goto('/settings?tab=hours');
  await page.getByTestId('noshow-pass-policy').getByRole('radio', { name: '차감하지 않음' }).check();
  await page.goto('/reservations');
  await addReservation(page, acc, '18:00');
  d = await openReservationDetail(page, '18:00');
  await d.getByRole('button', { name: '노쇼', exact: true }).click();
  await acceptAppConfirm(page, '노쇼 처리', '노쇼 기록');
  await expect(page.getByRole('dialog', { name: '노쇼 회차 차감' })).toHaveCount(0);
  await openCustomer(page, acc);
  await expectProgramSessions(page, '노쇼테스트 10회권', 1, 10);
});
