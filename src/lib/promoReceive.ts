/**
 * promoReceive — 프로모션 입고(10+10·5+3 등)와 이동평균 원가의 순수 규칙 (저장소 의존 없음, 오너 2026-12-16 요청).
 *  - 프로모션 "구매 N + 증정 M": 구매 수량에 비례해 증정 수량을 계산한다(10+3 으로 20개 사면 증정 6개).
 *  - 실제 단가 = 결제 금액 ÷ (구매 + 증정). 증정분을 0원으로 따로 잡으면 그 물건을 팔 때 마진이 부풀려진다.
 *  - 제품 원가 = 이동평균. 어느 병이 어느 프로모션 물건인지 매장에서 가릴 수 없으므로 묶음(로트)별로 나누지 않는다.
 */

export interface Promo { buy: number; bonus: number }

/** 선택지: 없음 · 10+1~10+10 · 5+1~5+5 */
export const PROMO_OPTIONS: string[] = [
  ...Array.from({ length: 10 }, (_, i) => `10+${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `5+${i + 1}`),
];

/** '10+3' → { buy: 10, bonus: 3 }. 빈 값·잘못된 값은 null(프로모션 없음) */
function parsePromo(raw: string | undefined | null): Promo | null {
  const m = /^\s*(\d+)\s*\+\s*(\d+)\s*$/.exec(raw || '');
  if (!m) return null;
  const buy = Number(m[1]), bonus = Number(m[2]);
  return buy > 0 && bonus > 0 ? { buy, bonus } : null;
}

/** 구매 수량에 맞는 증정 수량(내림). 프로모션이 없으면 0 */
export function bonusFor(buyQty: number, promo: string | undefined | null): number {
  const p = parsePromo(promo);
  if (!p || !(buyQty > 0)) return 0;
  return Math.floor((buyQty * p.bonus) / p.buy);
}

/** 결제 금액 ÷ 총 입고 수량(반올림). 수량이 0 이면 0 */
export function effectiveUnitCost(amount: number, totalQty: number): number {
  return totalQty > 0 ? Math.round(amount / totalQty) : 0;
}

/**
 * 이동평균 원가 — 기존 재고(oldStock × oldCost)와 이번 입고(amount, addQty)를 합쳐 나눈다.
 * 기존 재고가 0 이하이거나 원가를 모르면(0) 이번 입고의 실제 단가가 그대로 원가가 된다.
 * 무상 입고(amount 0)는 평균을 낮춘다 — 공짜로 받은 만큼 원가가 내려가는 게 실제와 맞다.
 */
export function movingAverageCost(oldStock: number, oldCost: number, addQty: number, amount: number): number {
  if (!(addQty > 0)) return oldCost;
  if (!(oldStock > 0) || !(oldCost > 0)) return effectiveUnitCost(amount, addQty);
  return Math.round((oldStock * oldCost + amount) / (oldStock + addQty));
}
