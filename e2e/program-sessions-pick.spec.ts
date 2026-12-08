import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer, visibleButton } from './helpers';
import { addProgram, sellProgramToCustomer, logTreatment, openProgramManage, expectProgramSessions, openCustomer, dialog } from './flows';

/**
 * 회차권 등록 때 회차를 0~99 로 고른다 (오너 2026-12-08).
 * 프로그램이 10회권이어도 20회로 팔 수 있고, 시술 기록이 그 20회에서 차감되며 회차 이력의 등록 줄도 +20회다.
 */

const acc = makeAccount('PS');

test('회차권 등록에서 회차를 직접 골라 팔고, 그 회차에서 차감된다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);
  await addProgram(page, { name: '수분관리 10회권', price: 300000, sessions: 10 });

  // 프로그램을 고르면 회차 칸이 프로그램 기본(10회)으로 채워지고 0~99 를 고를 수 있다
  await openCustomer(page, acc);
  await visibleButton(page, '회차권 등록').click();
  const d = dialog(page, '회차권 등록');
  await d.getByLabel('프로그램 선택').selectOption({ label: '수분관리 10회권 — 300,000원' });
  const pick = d.getByTestId('program-sessions');
  await expect(pick).toHaveValue('10');
  await expect(pick.locator('option')).toHaveCount(100);
  await expect(pick.locator('option').first()).toHaveText('0회 (기간제 — 회차를 세지 않음)');
  await expect(pick.locator('option').last()).toHaveText('99회');
  await d.getByRole('button', { name: '취소' }).click();
  await expect(d).toHaveCount(0);

  await sellProgramToCustomer(page, acc, '수분관리 10회권 — 300,000원', { sessions: 20 });
  await openCustomer(page, acc);
  await expectProgramSessions(page, '수분관리 10회권', 0, 20);

  await logTreatment(page, acc, '수분관리 10회권 · 잔여 20회 (0/20)');
  await openCustomer(page, acc);
  await expectProgramSessions(page, '수분관리 10회권', 1, 20);
  const manage = await openProgramManage(page, '수분관리 10회권');
  const rows = manage.getByTestId('program-ledger-row');
  await expect(rows.nth(1)).toContainText('+20회');
  await expect(rows.nth(0)).toContainText('잔여 19회');
});
