/**
 * promoReceive — 프로모션 입고(10+10·5+3 등)의 순수 규칙 (저장소 의존 없음, 오너 2026-12-16 요청).
 *  - 프로모션 "구매 N + 증정 M": 구매 수량에 비례해 증정 수량을 계산한다(10+3 으로 20개 사면 증정 6개).
 *  - 증정분은 재고에만 들어가고 매입 금액에는 넣지 않는다(매입 금액 = 원가 × 구매 수량, 오너 12-16).
 */

interface Promo { buy: number; bonus: number }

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


/** 프로모션의 기준 구매 수량('10+5' → 10). 프로모션을 고르면 구매 수량 칸을 이 값으로 채운다(오너 12-16). 없으면 null */
export function promoBuyBase(promo: string | undefined | null): number | null {
  return parsePromo(promo)?.buy ?? null;
}
