import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard } from './helpers';
import { dialog, expectStock } from './flows';

/**
 * 본사 상품 적용하기 (오너 2026-12-16) — 트로이몰 트로이아르케·담향 상품을 등록·입고한다.
 *  - 체크만 한 상품은 재고 0 으로 등록, 구매 10 + 10+3 프로모션 + 결제 100,000원 → 재고 13, 원가 7,692(증정분까지 나눈 실제 단가).
 *  - 같은 상품을 다시 적용하면 새로 만들지 않고 입고만 더한다: 10+10, 결제 100,000원 → 재고 33, 원가 이동평균 6,060.
 *  - 단건 입고 창도 프로모션·결제 금액 직접 입력을 받는다.
 */
const acc = makeAccount('CI');

async function productCost(page: import('@playwright/test').Page, name: string): Promise<number | undefined> {
  return page.evaluate((n) => {
    const key = Object.keys(localStorage).find(k => /^crm_.*_products$/.test(k))!;
    return (JSON.parse(localStorage.getItem(key) || '[]') as { name: string; cost: number }[]).find(p => p.name === n)?.cost;
  }, name);
}

test('본사 상품 적용 — 등록·프로모션 입고·이동평균 원가', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await page.goto('/products');

  const A = '아쿠아포린 크림', B = '딥슬립 에센셜오일 10ml';
  await page.getByTestId('catalog-open').click();
  let d = dialog(page, '본사 상품 적용하기');
  await expect(d.getByTestId('catalog-row')).toHaveCount(85);
  await d.getByRole('button', { name: '담향', exact: true }).click();
  await expect(d.getByTestId('catalog-row')).toHaveCount(17);
  await d.getByLabel(`${B} 선택`).check();
  await d.getByRole('button', { name: '전체', exact: true }).click();
  await d.getByLabel('상품 검색').fill('아쿠아포린 크림');
  await d.getByLabel(`${A} 구매 수량`).fill('10');
  await d.getByLabel(`${A} 프로모션`).selectOption('10+3');
  await expect(d.getByLabel(`${A} 증정 수량`)).toHaveValue('3');
  await d.getByLabel(`${A} 결제 금액`).fill('100000');
  await d.getByTestId('catalog-apply').click();
  await expect(d).toHaveCount(0);

  await expectStock(page, A, 13);
  await expectStock(page, B, 0);
  expect(await productCost(page, A)).toBe(7692);

  // 다시 적용 — 새로 만들지 않고 입고만
  await page.getByTestId('catalog-open').click();
  d = dialog(page, '본사 상품 적용하기');
  await d.getByLabel('상품 검색').fill('아쿠아포린 크림');
  await expect(d.getByTestId('catalog-row').first()).toContainText('등록됨 · 재고 13');
  await d.getByLabel(`${A} 구매 수량`).fill('10');
  await d.getByLabel(`${A} 프로모션`).selectOption('10+10');
  await d.getByLabel(`${A} 결제 금액`).fill('100000');
  await d.getByTestId('catalog-apply').click();
  await expect(d).toHaveCount(0);
  await expectStock(page, A, 33);
  expect(await productCost(page, A)).toBe(Math.round((13 * 7692 + 100000) / 33)); // 저장된 원가가 원 단위라 6,060 (실제 200,000/33 = 6,061 과 1원 차)
  const count = await page.evaluate((n) => {
    const key = Object.keys(localStorage).find(k => /^crm_.*_products$/.test(k))!;
    return (JSON.parse(localStorage.getItem(key) || '[]') as { name: string }[]).filter(p => p.name === n).length;
  }, A);
  expect(count).toBe(1);

  // 단건 입고 창 — 5+1, 구매 5, 결제 금액 직접 60,000 → 재고 +6
  await page.getByTestId('product-row').filter({ hasText: A }).filter({ visible: true }).first().getByRole('button', { name: `${A} 입고·조정` }).click();
  const adj = dialog(page, '재고 입고·조정');
  await adj.getByLabel('입고 수량').fill('5');
  await adj.getByLabel('프로모션').selectOption('5+1');
  await expect(adj.getByLabel('증정 수량')).toHaveValue('1');
  await adj.getByLabel('결제 금액').fill('60000');
  await adj.getByRole('button', { name: '입고 저장' }).click();
  await expect(adj).toHaveCount(0);
  await expectStock(page, A, 39);
  expect(await productCost(page, A)).toBe(Math.round((33 * 6060 + 60000) / 39));
});
