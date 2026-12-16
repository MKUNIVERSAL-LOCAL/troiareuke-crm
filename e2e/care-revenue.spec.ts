import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer } from './helpers';
import { addProgram, sellProgramToCustomer, logTreatment } from './flows';

/**
 * 관리 매출 탭 (오너 2026-12-16) — 결제 내역과 지출 내역 사이. 10회권 300,000원을 팔고 시술 1회 차감하면
 * 관리 매출 30,000원(차감 1회 × 회당 30,000) 한 줄이 보이고, 합계가 이달 지표의 "회원권 실현"과 같다.
 */
const acc = makeAccount('CR');

test('시술로 차감된 회차가 관리 매출 탭에 회당 가격으로 보인다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);
  await addProgram(page, { name: '관리매출 10회권', price: 300000, sessions: 10 });
  await sellProgramToCustomer(page, acc, '관리매출 10회권 — 300,000원');
  await logTreatment(page, acc, '관리매출 10회권 · 잔여 10회 (0/10)');

  await page.goto('/sales');
  const tabs = page.getByRole('button', { name: /^(결제 내역|관리 매출|지출 내역)/ });
  await expect(tabs.nth(0)).toContainText('결제 내역');
  await expect(tabs.nth(1)).toContainText('관리 매출 (1)');
  await expect(tabs.nth(2)).toContainText('지출 내역');
  await tabs.nth(1).click();
  const care = page.getByTestId('care-revenue');
  await expect(care.getByTestId('care-row')).toHaveCount(1);
  await expect(care.getByTestId('care-row').first()).toContainText('관리매출 10회권');
  await expect(care.getByTestId('care-row').first()).toContainText('1회');
  await expect(care.getByTestId('care-row').first()).toContainText('30,000원');
  await expect(care.getByTestId('care-total')).toHaveText('30,000원');
});
