import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer, dismissToasts, pickCustomer } from './helpers';

/**
 * 시술 기록 메모를 눌러 열지 않아도 본다 (오너 2026-12-08).
 * 시술 기록 목록(PC·모바일 2중 DOM)과 고객관리 > 최근 시술 기록 두 곳 모두에 메모 줄이 보여야 한다.
 */

const acc = makeAccount('TM');

test('시술 기록 메모가 목록과 고객 상세에 바로 보인다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);

  await page.goto('/treatments?new=1');
  const dialog = page.getByRole('dialog', { name: '시술 기록 추가' });
  await expect(dialog).toBeVisible();
  await pickCustomer(page, acc.customer, dialog);
  await dialog.getByPlaceholder('시술 특이사항, 다음 방문 시 주의사항 등').fill('성격 예민함');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await dismissToasts(page);

  // 시술 기록 목록 — 상세 창을 열지 않고 메모가 보인다
  await page.goto('/treatments');
  const rowMemo = page.getByTestId('treatment-row-memo').filter({ visible: true }).first();
  await expect(rowMemo).toHaveText('메모: 성격 예민함');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 고객관리 > 고객 상세의 최근 시술 기록
  await page.goto('/customers');
  await page.getByText(acc.customer).filter({ visible: true }).first().click();
  await expect(page.getByTestId('customer-treatment-memo').filter({ visible: true }).first()).toHaveText('메모: 성격 예민함');
});
