import { useMemo, useState } from 'react';
import Modal from './ui/Modal';
import { ProductStore } from '../lib/store';
import { ExpenseStore } from '../lib/expenseStore';
import { recordStockMovement } from '../lib/stockLedger';
import { monthCloseBlock } from '../lib/monthClose';
import { todayISO, formatPrice } from '../lib/format';
import { getAllPaymentMethods } from '../lib/paymentMethods';
import { notify } from '../lib/notify';
import { BRAND_CATALOG, catalogCategory, type CatalogBrand, type CatalogItem } from '../data/brandCatalog';
import { PROMO_OPTIONS, bonusFor, promoBuyBase } from '../lib/promoReceive';
import type { Product, PaymentMethod } from '../types';

interface Row { checked: boolean; buy: string; promo: string; bonus: string; cost: string; amount: string }
const EMPTY: Row = { checked: false, buy: '', promo: '', bonus: '', cost: '', amount: '' };
type BrandFilter = '전체' | CatalogBrand;

const digits = (raw: string): number | null => {
  const s = raw.replace(/[,\s]/g, '');
  return /^\d+$/.test(s) ? Number(s) : null;
};
const sameName = (a: string, b: string) => a.trim() === b.trim();

/**
 * 본사 상품 적용하기 (오너 2026-12-16) — 트로이몰 트로이아르케·담향 상품을 한 화면에서 등록·입고한다.
 *  - 체크만 하면 재고 0 으로 등록, 구매 수량을 넣으면 등록 + 입고(프로모션 증정 포함).
 *  - 이미 있는 제품(이름이 같은 제품)은 새로 만들지 않고 입고만 더한다.
 *  - 원가(구매 1개당)를 넣으면 제품 원가를 그 값으로 바꾸고, 매입 금액 = 원가 × 구매 수량(**증정분은 금액에 넣지 않는다**, 오너 12-16)을
 *    지출 원장에 '제품 매입'으로 남긴다. 실제 결제가 다르면 매입 금액을 직접 고친다. 둘 다 비우면 원가·지출은 건드리지 않는다.
 *    손익은 매출(판매 금액) − 지출(제품 매입)로 매출·손익 화면이 계산한다.
 */
export default function CatalogImportModal({ actor, onClose, onDone }: { actor?: string; onClose: () => void; onDone: () => void }) {
  const [brand, setBrand] = useState<BrandFilter>('전체');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [date, setDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('계좌이체');
  const [saving, setSaving] = useState(false);
  const methods = getAllPaymentMethods().filter(m => m !== '혼합');
  const existing = useMemo(() => ProductStore.getAll(), []);
  const findProduct = (item: CatalogItem, list: Product[]) => list.find(p => sameName(p.name, item.name));

  const visible = BRAND_CATALOG.filter(i =>
    (brand === '전체' || i.brand === brand) &&
    (!search.trim() || i.name.toLowerCase().includes(search.trim().toLowerCase()) || i.code.includes(search.trim())));

  const rowOf = (code: string) => rows[code] ?? EMPTY;
  const patch = (code: string, p: Partial<Row>) => setRows(prev => {
    const next = { ...(prev[code] ?? EMPTY), ...p };
    // 프로모션을 고르면 구매 수량을 기준 수량(10+5 → 10)으로 채운다 — 비어 있거나 직전 프로모션 기준 그대로일 때만 (오너 12-16)
    if (p.promo !== undefined) {
      const prevBase = promoBuyBase(prev[code]?.promo), base = promoBuyBase(p.promo);
      if (base !== null && (next.buy.trim() === '' || (prevBase !== null && digits(next.buy) === prevBase))) next.buy = String(base);
    }
    if (digits(next.buy)) next.checked = true; // 수량이 있으면 자동 선택
    return { ...prev, [code]: next };
  });
  /** 증정 수량: 직접 고친 값이 있으면 그 값, 아니면 프로모션 비율로 계산 */
  const bonusOf = (r: Row) => (r.bonus.trim() !== '' ? digits(r.bonus) : bonusFor(digits(r.buy) ?? 0, r.promo));
  /** 매입 금액: 직접 고친 값이 있으면 그 값, 아니면 원가 × 구매 수량(증정 제외). 원가도 없으면 null */
  const amountOf = (r: Row): number | null => {
    if (r.amount.trim() !== '') return digits(r.amount);
    const c = r.cost.trim() !== '' ? digits(r.cost) : null;
    return c === null ? null : c * (digits(r.buy) ?? 0);
  };

  const selected = BRAND_CATALOG.filter(i => rowOf(i.code).checked);
  const allVisibleChecked = visible.length > 0 && visible.every(i => rowOf(i.code).checked);
  const toggleAllVisible = () => setRows(prev => {
    const next = { ...prev };
    for (const i of visible) next[i.code] = { ...(prev[i.code] ?? EMPTY), checked: !allVisibleChecked };
    return next;
  });

  function handleApply() {
    if (selected.length === 0) { notify('적용할 상품을 선택하거나 구매 수량을 입력해주세요.'); return; }
    for (const i of selected) {
      const r = rowOf(i.code);
      if (r.buy.trim() && digits(r.buy) === null) { notify(`${i.name}: 구매 수량은 숫자만 입력해주세요.`); return; }
      if (r.bonus.trim() && digits(r.bonus) === null) { notify(`${i.name}: 증정 수량은 숫자만 입력해주세요.`); return; }
      if (r.cost.trim() && digits(r.cost) === null) { notify(`${i.name}: 원가는 숫자만 입력해주세요.`); return; }
      if (r.amount.trim() && digits(r.amount) === null) { notify(`${i.name}: 매입 금액은 숫자만 입력해주세요.`); return; }
    }
    // 입고하는 상품은 매입 비용 필수(오너 12-16 "매입비용은 무조건 입력") — 체크만 한 등록 전용 행은 제외
    for (const i of selected) {
      const r = rowOf(i.code);
      const qty = (digits(r.buy) ?? 0) + (bonusOf(r) ?? 0);
      if (qty > 0 && !((amountOf(r) ?? 0) > 0)) { notify(`${i.name}: 매입 비용을 입력해주세요 — 원가 또는 매입 금액(필수).`); return; }
    }
    if (selected.some(i => (amountOf(rowOf(i.code)) ?? 0) > 0)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { notify('매입일을 선택해주세요.'); return; }
      const blocked = monthCloseBlock(date); if (blocked) { notify.error(blocked); return; } // 월 마감 잠금 (147)
    }
    setSaving(true);
    let created = 0, received = 0, failed = 0, expenseTotal = 0;
    for (const item of selected) {
      const r = rowOf(item.code);
      const buy = digits(r.buy) ?? 0, bonus = bonusOf(r) ?? 0, qty = buy + bonus;
      const amount = amountOf(r);
      const unitCost = r.cost.trim() ? digits(r.cost) : null;
      let product = findProduct(item, ProductStore.getAll());
      if (!product) {
        product = ProductStore.save({
          name: item.name, category: catalogCategory(item), brand: item.brand,
          price: item.consumerPrice ?? 0, cost: unitCost ?? 0, stock: 0, minStock: 0, unit: '개',
          description: `트로이몰 상품코드 ${item.code}`, isActive: true,
        });
        created += 1;
      }
      const fresh = ProductStore.getById(product.id) ?? product;
      if (qty <= 0) {
        if (unitCost !== null && unitCost !== fresh.cost) ProductStore.update(fresh.id, { cost: unitCost }); // 등록만 — 원가만 반영
        continue;
      }
      const updated = ProductStore.update(fresh.id, { stock: fresh.stock + qty, ...(unitCost !== null && unitCost !== fresh.cost ? { cost: unitCost } : {}) });
      if (!updated) { failed += 1; continue; }
      let expenseId: string | undefined;
      if (amount !== null && amount > 0) {
        expenseId = ExpenseStore.save({
          expenseDate: date, category: '제품 매입', vendor: item.brand,
          description: `${item.name} ${qty}개 입고${bonus > 0 ? ` (구매 ${buy} + 증정 ${bonus})` : ''}`,
          amount, paymentMethod,
        }).id;
        expenseTotal += amount;
      }
      const promoNote = r.promo ? `${r.promo} 프로모션` : bonus > 0 ? '증정 포함' : '';
      recordStockMovement({
        product: fresh, kind: 'in', qty, date,
        ...(unitCost !== null ? { unitCost } : {}),
        refId: expenseId,
        note: [promoNote, bonus > 0 ? `구매 ${buy} + 증정 ${bonus}` : ''].filter(Boolean).join(' · ') || undefined,
        actor,
      });
      received += 1;
    }
    setSaving(false);
    const parts = [created ? `새로 등록 ${created}종` : '', received ? `입고 ${received}종` : '', expenseTotal ? `지출 ${formatPrice(expenseTotal)} 기록` : ''].filter(Boolean);
    if (failed) notify.error(`${failed}종은 저장하지 못했습니다(제품을 찾을 수 없음). 화면을 새로 고쳐 다시 시도해주세요.`);
    notify(parts.length ? `본사 상품 적용 완료 — ${parts.join(' · ')}` : '이미 등록된 상품이라 바뀐 것이 없습니다.');
    onDone();
  }

  const input = 'w-full px-2 py-1.5 text-sm border border-gray-200 rounded-lg text-right';
  return (
    <Modal isOpen onClose={onClose} title="본사 상품 적용하기" size="xl">
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          트로이몰 <b>트로이아르케·담향</b> 상품 {BRAND_CATALOG.length}종입니다. 체크하면 재고 0으로 등록되고, <b>구매 수량</b>을 넣으면 등록과 함께 입고됩니다.
          프로모션을 고르면 증정 수량이 계산되어 재고에 함께 들어갑니다. <b>원가</b>(1개당)를 넣으면 <b>매입 금액 = 원가 × 구매 수량</b>(증정분 제외)으로 계산되고, 실제 결제가 다르면 매입 금액을 고치세요.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl w-fit" role="group" aria-label="브랜드">
            {(['전체', '트로이아르케', '담향'] as BrandFilter[]).map(b => (
              <button key={b} type="button" aria-pressed={brand === b} onClick={() => setBrand(b)}
                className={`px-4 py-2 text-sm font-medium rounded-lg ${brand === b ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>{b}</button>
            ))}
          </div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="상품명·코드 검색" aria-label="상품 검색"
            className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-200 rounded-xl" />
        </div>

        <div className="overflow-auto max-h-[50vh] border border-gray-100 rounded-xl">
          <table className="w-full text-sm min-w-[940px]">
            <thead className="bg-gray-50 text-xs text-gray-600 sticky top-0 z-10">
              <tr>
                <th className="p-2 w-10"><input type="checkbox" checked={allVisibleChecked} onChange={toggleAllVisible} aria-label="보이는 상품 모두 선택" /></th>
                <th className="p-2 text-left w-16">코드</th>
                <th className="p-2 text-left">상품명</th>
                <th className="p-2 text-left w-28">상태</th>
                <th className="p-2 w-20">구매 수량</th>
                <th className="p-2 w-24">프로모션</th>
                <th className="p-2 w-20">증정 수량</th>
                <th className="p-2 text-right w-16">입고 합계</th>
                <th className="p-2 w-24">원가(1개)</th>
                <th className="p-2 w-28">매입 금액(원)</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(item => {
                const r = rowOf(item.code);
                const p = findProduct(item, existing);
                const buy = digits(r.buy) ?? 0, bonus = bonusOf(r) ?? 0, qty = buy + bonus;
                const autoAmount = r.cost.trim() !== '' && digits(r.cost) !== null ? digits(r.cost)! * buy : null;
                return (
                  <tr key={item.code} data-testid="catalog-row" className={`border-t border-gray-100 ${r.checked ? 'bg-blue-50/40' : ''}`}>
                    <td className="p-2 text-center"><input type="checkbox" checked={r.checked} onChange={e => patch(item.code, { checked: e.target.checked })} aria-label={`${item.name} 선택`} /></td>
                    <td className="p-2 text-gray-500 tabular-nums">{item.code}</td>
                    <td className="p-2"><span className="text-gray-900">{item.name}</span><span className="block text-xs text-gray-400">{item.brand}{item.group ? ` · ${item.group}` : ''}</span></td>
                    <td className="p-2 text-xs">{p ? <span className="text-emerald-700">등록됨 · 재고 {p.stock}{p.unit}</span> : <span className="text-gray-400">미등록</span>}</td>
                    <td className="p-2"><input inputMode="numeric" value={r.buy} onChange={e => patch(item.code, { buy: e.target.value })} aria-label={`${item.name} 구매 수량`} placeholder="0" className={input} /></td>
                    <td className="p-2">
                      <select value={r.promo} onChange={e => patch(item.code, { promo: e.target.value, bonus: '' })} aria-label={`${item.name} 프로모션`} className="w-full px-1 py-1.5 text-sm border border-gray-200 rounded-lg bg-white">
                        <option value="">없음</option>
                        {PROMO_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </td>
                    <td className="p-2"><input inputMode="numeric" value={r.bonus !== '' ? r.bonus : bonus ? String(bonus) : ''} onChange={e => patch(item.code, { bonus: e.target.value })} aria-label={`${item.name} 증정 수량`} placeholder="0" className={input} /></td>
                    <td className="p-2 text-right tabular-nums text-gray-700" aria-label={`${item.name} 입고 합계`}>{qty > 0 ? `${qty}개` : '—'}</td>
                    <td className="p-2"><input inputMode="numeric" value={r.cost} onChange={e => patch(item.code, { cost: e.target.value })} aria-label={`${item.name} 원가`} placeholder={p && p.cost ? String(p.cost) : '필수'} className={input} /></td>
                    <td className="p-2"><input inputMode="numeric" value={r.amount} onChange={e => patch(item.code, { amount: e.target.value })} aria-label={`${item.name} 매입 금액`} placeholder={autoAmount !== null ? autoAmount.toLocaleString('ko-KR') : '자동'} className={input} /></td>
                  </tr>
                );
              })}
              {visible.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-gray-400">검색 결과가 없습니다</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-end gap-3 p-3 bg-slate-50 rounded-xl">
          <p className="w-full text-sm text-gray-700">매입 금액은 지출 원장에 <b>제품 매입</b>으로 기록됩니다(손익계산서 매입) — 입고하는 상품은 원가 또는 매입 금액이 <b className="text-rose-700">필수</b>입니다.</p>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">매입일</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="매입일" className="px-3 py-2 text-sm border border-gray-200 rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">지불 수단</label>
                <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as PaymentMethod)} aria-label="지불 수단" className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white">
                  {methods.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="py-2.5 px-4 border border-gray-200 rounded-xl text-sm text-gray-600">취소</button>
          <button type="button" onClick={handleApply} disabled={saving} data-testid="catalog-apply"
            className="flex-1 py-2.5 bg-[#1a3a8f] hover:bg-[#15306e] disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold">
            {selected.length ? `선택한 ${selected.length}종 적용` : '적용'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
