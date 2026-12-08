import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer, visibleButton } from './helpers';

/**
 * 피부 상담 홈케어 추천 (오너 2026-12-08)
 * - [자동 입력]은 1:1 맞춤 솔루션 칸에 세트 이름만 적고, 추천 제품·프로그램 칸은 건드리지 않는다.
 * - 체크한 피부 문제와 추천된 세트 이름이 상담에 구조화돼 저장된다(본사 고객 인사이트 집계용) — 다시 열면 체크가 남아 있다.
 */

const acc = makeAccount('HC');

test('홈케어 자동 입력은 세트 이름만 솔루션 칸에, 체크한 문제와 세트는 상담에 저장된다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);

  await page.goto('/customers');
  await page.getByText(acc.customer).filter({ visible: true }).first().click();
  await visibleButton(page, '피부 상담').click();
  const consult = page.getByRole('dialog').filter({ hasText: '진단 후 피부 문제 체크' });
  await expect(consult).toBeVisible();

  await consult.getByRole('button', { name: '기미/잡티', exact: true }).click();
  await expect(consult.getByRole('button', { name: '기미/잡티', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await consult.getByRole('button', { name: /추천 홈케어를 1:1 맞춤 솔루션 칸에 자동 입력/ }).click();
  await expect(consult.getByLabel('1:1 맞춤 솔루션 (추천)')).toHaveValue('■ 추천 홈케어\n[기미/잡티 케어세트]');
  await expect(consult.getByLabel('추천 제품·프로그램 (쉼표로 구분)')).toHaveValue('');

  await consult.getByRole('button', { name: '상담 저장' }).click();
  await expect(consult).toHaveCount(0);

  // 저장된 상담 행에 구조화 값이 있다(NAS 에는 같은 행이 그대로 올라간다)
  const saved = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.endsWith('_consultations')) return JSON.parse(localStorage.getItem(k) || '[]');
    }
    return [];
  });
  expect(saved).toHaveLength(1);
  expect(saved[0].homecareProblems ?? saved[0].homecare_problems).toEqual(['기미/잡티']);
  expect(saved[0].homecareSets ?? saved[0].homecare_sets).toEqual(['기미/잡티 케어세트']);

  // 다시 열면 체크가 남아 있다
  await visibleButton(page, /상담 수정$/, false).first().click();
  const edit = page.getByRole('dialog').filter({ hasText: '진단 후 피부 문제 체크' });
  await expect(edit.getByRole('button', { name: '기미/잡티', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
