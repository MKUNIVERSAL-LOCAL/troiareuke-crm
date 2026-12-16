import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard } from './helpers';
import { dialog, expectStock } from './flows';

/**
 * 본사 상품 적용하기 (오너 2026-12-16) — 트로이몰 트로이아르케·담향 상품을 등록·입고한다.
 *  - 체크만 한 상품은 재고 0 으로 등록, 구매 10 + 10+3 + 원가 10,000 → 재고 13, 원가 10,000, 매입 지출 100,000(증정분 금액 제외).
 *  - 같은 상품을 다시 적용하면 새로 만들지 않고 입고만 더한다: 10+10, 매입 금액 직접 90,000 → 재고 33, 지출 90,000.
 *  - 단건 입고 창도 프로모션을 받고 매입 금액은 단가 × 구매 수량(증정 제외).
 *  - 프로모션을 고르면 구매 수량이 기준 수량으로 채워진다(10+5 → 구매 10, 총 입고 15). 매입 비용은 필수 — 없으면 저장되지 않는다(오너 12-16).
 *  - 용량이 둘인 상품(힐링칵테일 70ml/200ml 등 7종)은 용량별로 따로 나온다 → 92종.
 */
const acc = makeAccount('CI');

async function productCost(page: import('@playwright/test').Page, name: string): Promise<number | undefined> {
  return page.evaluate((n) => {
    const key = Object.keys(localStorage).find(k => /^crm_.*_products$/.test(k))!;
    return (JSON.parse(localStorage.getItem(key) || '[]') as { name: string; cost: number }[]).find(p => p.name === n)?.cost;
  }, name);
}
async function purchaseAmounts(page: import('@playwright/test').Page, name: string): Promise<number[]> {
  return page.evaluate((n) => {
    const key = Object.keys(localStorage).find(k => /^crm_.*_expenses$/.test(k))!;
    return (JSON.parse(localStorage.getItem(key) || '[]') as { category: string; description: string; amount: number }[])
      .filter(e => e.category === '제품 매입' && e.description.includes(n)).map(e => e.amount);
  }, name);
}

test('본사 상품 적용 — 등록·프로모션 입고·증정분은 금액 제외', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await page.goto('/products');

  const A = '아쿠아포린 크림', B = '딥슬립 에센셜오일 10ml';
  await page.getByTestId('catalog-open').click();
  let d = dialog(page, '본사 상품 적용하기');
  await expect(d.getByTestId('catalog-row')).toHaveCount(92);
  await d.getByRole('button', { name: '담향', exact: true }).click();
  await expect(d.getByTestId('catalog-row')).toHaveCount(17);
  await d.getByLabel(`${B} 선택`).check();
  await d.getByRole('button', { name: '전체', exact: true }).click();
  await d.getByLabel('상품 검색').fill('힐링칵테일');
  await expect(d.getByLabel('힐링칵테일 70ml 선택')).toBeVisible();
  await expect(d.getByLabel('힐링칵테일 200ml 선택')).toBeVisible();
  await d.getByLabel('상품 검색').fill('아쿠아포린 크림');
  await d.getByLabel(`${A} 구매 수량`).fill('10');
  await d.getByLabel(`${A} 프로모션`).selectOption('10+3');
  await expect(d.getByLabel(`${A} 증정 수량`)).toHaveValue('3');
  await d.getByTestId('catalog-apply').click(); // 원가·매입 금액이 없으면 적용되지 않는다(필수)
  await expect(d).toBeVisible();
  await d.getByLabel(`${A} 원가`).fill('10000');
  await expect(d.getByLabel(`${A} 매입 금액`)).toHaveAttribute('placeholder', '100,000');
  await d.getByTestId('catalog-apply').click();
  await expect(d).toHaveCount(0);

  await expectStock(page, A, 13);
  await expectStock(page, B, 0);
  expect(await productCost(page, A)).toBe(10000);
  expect(await purchaseAmounts(page, A)).toEqual([100000]);

  // 다시 적용 — 새로 만들지 않고 입고만, 매입 금액 직접 입력
  await page.getByTestId('catalog-open').click();
  d = dialog(page, '본사 상품 적용하기');
  await d.getByLabel('상품 검색').fill('아쿠아포린 크림');
  await expect(d.getByTestId('catalog-row').first()).toContainText('등록됨 · 재고 13');
  await d.getByLabel(`${A} 프로모션`).selectOption('10+10'); // 구매 수량이 비어 있으면 기준 수량 10 으로 채워진다
  await expect(d.getByLabel(`${A} 구매 수량`)).toHaveValue('10');
  await d.getByLabel(`${A} 매입 금액`).fill('90000');
  await d.getByTestId('catalog-apply').click();
  await expect(d).toHaveCount(0);
  await expectStock(page, A, 33);
  expect(await productCost(page, A)).toBe(10000);
  expect((await purchaseAmounts(page, A)).sort()).toEqual([100000, 90000].sort());
  const count = await page.evaluate((n) => {
    const key = Object.keys(localStorage).find(k => /^crm_.*_products$/.test(k))!;
    return (JSON.parse(localStorage.getItem(key) || '[]') as { name: string }[]).filter(p => p.name === n).length;
  }, A);
  expect(count).toBe(1);

  // 단건 입고 창 — 10+5 를 고르면 구매 10·총 입고 15 가 보이고, 5+1 로 바꾸면 구매 5 로 따라간다. 단가 12,000 → 재고 +6, 매입 60,000(증정 제외), 원가 12,000
  await page.getByTestId('product-row').filter({ hasText: A }).filter({ visible: true }).first().getByRole('button', { name: `${A} 입고·조정` }).click();
  const adj = dialog(page, '재고 입고·조정');
  await adj.getByLabel('프로모션').selectOption('10+5');
  await expect(adj.getByLabel('구매 수량')).toHaveValue('10');
  await expect(adj.getByTestId('receive-total')).toContainText('총 입고 15개');
  await adj.getByLabel('프로모션').selectOption('5+1');
  await expect(adj.getByLabel('구매 수량')).toHaveValue('5');
  await expect(adj.getByLabel('증정 수량')).toHaveValue('1');
  await adj.getByLabel('매입 단가').fill('');
  await adj.getByRole('button', { name: '입고 저장' }).click(); // 매입 비용이 없으면 저장되지 않는다(필수)
  await expect(adj).toBeVisible();
  await adj.getByLabel('매입 단가').fill('12000');
  await adj.getByRole('button', { name: '입고 저장' }).click();
  await expect(adj).toHaveCount(0);
  await expectStock(page, A, 39);
  expect(await productCost(page, A)).toBe(12000);
  expect(await purchaseAmounts(page, A)).toContain(60000);
});
