import { test, expect } from '@playwright/test';
import { makeAccount, signupAndOnboard, createCustomer, dismissToasts } from './helpers';
import { addReservation, openReservationDetail } from './flows';

/**
 * 취소·노쇼 사유 (244, GAP R-10 후속) — 취소·노쇼를 숫자로만 세던 것을 "왜" 까지 남긴다.
 * 확인창에서 사유를 고르면 그 예약 상세에 남고 이달 집계 줄에 쌓이며, 되돌리면(복구) 집계에서 빠져야 한다.
 * 사유는 선택 입력이라 적지 않은 건을 "사유 미기록 N건" 으로 정직하게 말하는지도 함께 본다.
 */

const acc = makeAccount('CR');

const statusFilter = (page: import('@playwright/test').Page) =>
  page.getByLabel('예약 상태 필터').filter({ visible: true }).first(); // PC·모바일 두 벌이 DOM 에 있다

test('취소·노쇼에 사유를 남기면 예약 상세와 이달 집계에 쌓이고, 복구하면 빠진다', async ({ page }) => {
  test.slow();
  page.on('dialog', d => d.accept());
  await signupAndOnboard(page, acc);
  await createCustomer(page, acc);

  await page.goto('/reservations');
  // 취소·노쇼가 없을 때는 줄 자체가 없다(장식 UI 금지)
  await expect(page.getByTestId('cancel-reason-summary')).toHaveCount(0);

  await addReservation(page, acc, '11:00');
  await addReservation(page, acc, '13:00');
  await addReservation(page, acc, '15:00');
  await dismissToasts(page);

  // ── ① 취소 처리 + 사유 칩 ──
  let detail = await openReservationDetail(page, '11:00');
  await detail.getByRole('button', { name: '취소처리' }).click();
  const cancelConfirm = page.getByRole('dialog', { name: '예약 취소 처리' });
  await expect(cancelConfirm).toBeVisible();
  await cancelConfirm.getByTestId('confirm-choices').getByRole('radio', { name: '고객 일정 변경' }).click();
  await cancelConfirm.getByRole('button', { name: '취소 처리' }).click();
  await expect(cancelConfirm).toHaveCount(0);
  await dismissToasts(page);

  // 다시 열면 사유가 남아 있다
  detail = await openReservationDetail(page, '11:00');
  await expect(detail.getByTestId('reservation-reason')).toContainText('고객 일정 변경');
  await expect(detail.getByTestId('reservation-reason')).toContainText('취소 사유');
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  // ── ② 노쇼 + 직접 입력 사유 ──
  detail = await openReservationDetail(page, '13:00');
  await detail.getByRole('button', { name: '노쇼', exact: true }).click();
  const noShowConfirm = page.getByRole('dialog', { name: '노쇼 처리' });
  await expect(noShowConfirm).toBeVisible();
  await noShowConfirm.getByRole('radio', { name: '직접 입력' }).click();
  await noShowConfirm.getByPlaceholder('사유를 짧게 적어주세요 (30자)').fill('연락처가  바뀌어  안내 못 감');
  await noShowConfirm.getByRole('button', { name: '노쇼 기록' }).click();
  await expect(noShowConfirm).toHaveCount(0);
  await dismissToasts(page);
  detail = await openReservationDetail(page, '13:00');
  await expect(detail.getByTestId('reservation-reason')).toContainText('연락처가 바뀌어 안내 못 감'); // 공백은 한 칸으로 정리된다
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  // ── ③ 사유 없이 취소 — 집계가 "사유 미기록" 으로 말해야 한다 ──
  detail = await openReservationDetail(page, '15:00');
  await detail.getByRole('button', { name: '취소처리' }).click();
  const plain = page.getByRole('dialog', { name: '예약 취소 처리' });
  await expect(plain).toBeVisible();
  await plain.getByRole('button', { name: '취소 처리' }).click();
  await expect(plain).toHaveCount(0);
  await dismissToasts(page);
  detail = await openReservationDetail(page, '15:00');
  await expect(detail.getByTestId('reservation-reason')).toHaveCount(0); // 적지 않았으면 없는 척하지 않는다
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  // ── 이달 집계 줄 ──
  const summary = page.getByTestId('cancel-reason-summary').filter({ visible: true }).first(); // PC·모바일 두 벌이 DOM 에 있다
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('취소 2건 · 노쇼 1건'); // 앞에는 보고 있는 달(예: 11월)이 붙는다
  await expect(summary).toContainText('고객 일정 변경 1건');
  await expect(summary).toContainText('사유 미기록 1건');
  // 지난달 자료가 없으면 비교 꼬리말을 붙이지 않는다 — 0 에서 늘었다고 말하지 않는다 (253)
  await expect(summary).not.toContainText('지난달 대비');

  // ── 복구하면 그 예약의 사유도 사라지고 집계에서 빠진다 ──
  await statusFilter(page).selectOption('cancelled');
  detail = await openReservationDetail(page, '11:00');
  await detail.getByRole('button', { name: '예약 복구' }).click();
  const restore = page.getByRole('dialog', { name: '예약 복구' });
  await expect(restore).toBeVisible();
  await restore.getByRole('button', { name: '복구' }).click();
  await expect(restore).toHaveCount(0);
  await dismissToasts(page);

  await statusFilter(page).selectOption('all');
  detail = await openReservationDetail(page, '11:00');
  await expect(detail.getByTestId('reservation-reason')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);

  await expect(summary).toContainText('취소 1건 · 노쇼 1건');
  await expect(summary).not.toContainText('고객 일정 변경');

  // ── 달을 넘나드는 주에서도 **보고 있는 달**을 센다 (417, 414~416 리뷰 H-2) ──
  // 246 은 주간 보기만 **그 주 월요일의 달**로 셌다. 1일이 월요일이 아닌 달이면 그 달 1~6일 동안
  // 이번 달 취소·노쇼가 한 줄도 보이지 않았고(지난달 수를 지난달 라벨로 보여 주었다), 2026-12-01 에
  // 머지 관문이 이 자리에서 **결정론적으로** 빨갰다. 오늘이 며칠이든 같은 조건을 만들어 확인한다 —
  // **1일이 월요일이 아닌 다음 달**을 골라(그러면 그 주 월요일은 지난달이다) 그 주로 넘어간다.
  const straddling = (() => {
    const now = new Date();
    for (let i = 1; i <= 4; i += 1) {
      const first = new Date(now.getFullYear(), now.getMonth() + i, 1);
      if (first.getDay() !== 1) return first; // 1(월)이 아니면 그 주 월요일은 지난달이다
    }
    throw new Error('1일이 월요일이 아닌 달을 넉 달 안에서 찾지 못했다');
  })();
  const pad = (n: number) => String(n).padStart(2, "0");
  const straddlingYmd = `${straddling.getFullYear()}-${pad(straddling.getMonth() + 1)}-${pad(straddling.getDate())}`;
  const mondayOf = (d: Date) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); // 월요일 시작
    return m;
  };
  const weeksAhead = Math.round((mondayOf(straddling).getTime() - mondayOf(new Date()).getTime()) / (7 * 24 * 60 * 60 * 1000));
  // 420(417~419 리뷰 H-1): 417 은 여기에 `toBeGreaterThan(0)` 을 적어 "오늘이 며칠이든 같은 조건" 이라고
  //      말했는데, **오늘이 다음 달 1일과 같은 주**면 `weeksAhead === 0` 이라 그 단정에서 스스로 실패한다.
  //      2026~2030 전수로 재니 **180일**(해마다 31~40일)이고 가장 가까운 자리는 **2026-12-28~31 나흘 연속**이다 —
  //      417 이 고친 결함(달의 **앞** 1~6일)의 **반대쪽 끝**에서 관문이 다시 빨갰을 것이다.
  //      0 이면 **이동 없이 지금 주가 이미 달 경계**이므로 그대로 확인하면 된다.
  expect(weeksAhead).toBeGreaterThanOrEqual(0);

  await addReservation(page, acc, '10:00', { date: straddlingYmd });
  await dismissToasts(page);
  for (let i = 0; i < weeksAhead; i += 1) await page.keyboard.press('ArrowRight'); // 주간 보기는 한 번에 한 주
  detail = await openReservationDetail(page, '10:00');
  await detail.getByRole('button', { name: '취소처리' }).click();
  const straddleConfirm = page.getByRole('dialog', { name: '예약 취소 처리' });
  await expect(straddleConfirm).toBeVisible();
  await straddleConfirm.getByTestId('confirm-choices').getByRole('radio', { name: '고객 일정 변경' }).click();
  await straddleConfirm.getByRole('button', { name: '취소 처리' }).click();
  await expect(straddleConfirm).toHaveCount(0);
  await dismissToasts(page);

  // 그 주의 월요일은 **지난달**이다 — 월요일의 달로 셌다면 이 달 라벨도, 이 건도 보이지 않는다
  // 420(리뷰 L-1): 417 은 라벨·건수·사유를 **따로** 단정해, `취소 1건` 이 **오늘의 달 줄**로도 충족됐다
  //      (전수에서 1826일 중 1553일). 라벨부터 사유까지 **한 덩이로** 단정해 그 달 줄만 받게 한다.
  const straddleLabel = `${straddling.getMonth() + 1}월`;
  await expect(summary).toContainText(`${straddleLabel} 취소 1건 · 노쇼 0건 — 고객 일정 변경 1건`);
  // 424(417~419 리뷰 M-5): 달이 둘이면 **달마다 줄을 나눈다** — 전에는 ` / ` 로 한 줄에 이어 붙여
  //      흔한 경우 275자가 됐다. 그 달의 글이 **자기 줄의 맨 앞**에서 시작하는지로 못 박는다.
  // 447(427~430 리뷰 L-6): `hasText: '1월'` 은 `11월` 도 맞는다(지금은 한 주가 1월과 11월에 동시에
  //      걸칠 수 없어 우연히 안전했을 뿐이다) — **줄 머리로** 정확히 고른다.
  const straddleSpan = summary.locator(`span`).filter({ hasText: new RegExp(`^${straddleLabel} 취소`) }).first();
  await expect(straddleSpan).toHaveText(new RegExp(`^${straddleLabel} 취소`));
  // 430(420~425 리뷰 M-8): 위 단정은 **라벨로 골라** 보므로 두 줄의 순서를 뒤집어도 통과한다 —
  //      424 가 고친 핵심(**보고 있는 달을 먼저**)이 기계 밖이었다. 아래로 못 박는다.
  //      조건부인 이유: 앵커 달(오늘+N주)이 **오늘의 달과 같을 때만** 그 달에 자료가 있다고 보장된다
  // 439(427~430 리뷰 M-5): **이 단정은 2026~2030 전수 1826일 중 827일(45.3%)만 돈다**(내가 다시
  //      셌다 — 조용한 날 999일. **[456 정정]** 439 는 "그중 weeksAhead 0 인 날 180일" 이라고
  //      적었는데 그 180일은 **조용한 날이 아니다**: weeksAhead 0 이면 앵커가 오늘이라 달이 같아
  //      단정이 **돈다**(도는 827일 쪽이다). 다시 세어 확인했고, 이제 그 수를 lib-units 의
  //      "조건부 단정이 도는 날" 시험이 기계로 센다 — 440~447 리뷰 M-11). 조건을 넓히면 자료 없는 달에
  //      앵커가 놓이는 날 관문이 빨개질 수 있어(420 이 고친 부류) **조건은 그대로 두고**, 순서
  //      규칙을 `summaryMonths` 로 떼어내 `lib-units` 에서 **날짜와 무관하게** 못 박았다.
  //      (1일이 월요일인 달이 이어지면 앵커가 자료 없는 달에 놓일 수 있다 — 그때는 M-7 의 고침대로
  //      살아남은 첫 줄이 먼저 온다).
  const anchorDate = new Date();
  anchorDate.setDate(anchorDate.getDate() + weeksAhead * 7);
  if (anchorDate.getMonth() === new Date().getMonth()) {
    await expect(summary.locator(`span`).first()).toContainText(`${anchorDate.getMonth() + 1}월`);
  }
  // 430: 추세 꼬리말이 **어느 줄에 붙는가**는 이 스펙의 자료로는 못 문다 — 두 달 모두 추세가 붙으려면
  //      각 달의 **지난달에도** 자료가 있어야 하고, 여기서는 straddling 달의 지난달이 비어 있다
  //      (변이로 확인: 추세를 모든 줄에 붙여도 이 스펙은 통과했다). 그래서 **헛도는 단정을 두지 않고**
  //      그 판단을 순수 규칙 reasonLines 로 꺼내 lib-units 스펙에서 못 박았다(420~425 리뷰 M-7).
});
