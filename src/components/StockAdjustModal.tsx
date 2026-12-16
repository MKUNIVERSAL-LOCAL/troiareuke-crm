import { useState } from 'react';
import Modal from './ui/Modal';
import { ProductStore } from '../lib/store';
import { ExpenseStore } from '../lib/expenseStore';
import { recordStockMovement } from '../lib/stockLedger';
import { monthCloseBlock } from '../lib/monthClose';
import { todayISO, formatPrice } from '../lib/format';
import { getAllPaymentMethods } from '../lib/paymentMethods';
import { notify } from '../lib/notify';
import { PROMO_OPTIONS, bonusFor, effectiveUnitCost, movingAverageCost } from '../lib/promoReceive';
import type { Product, PaymentMethod } from '../types';

type Mode = 'in' | 'set';

/**
 * 재고 입고·조정 모달 (2026-11-18, 원장 145) — 제품 화면 PC·모바일 공용(공용 Modal: Escape·스크롤 잠금).
 * 입고: 수량을 더하고, 매입 단가를 넣으면 지출 원장에 '제품 매입'으로 같이 기록한다(손익계산서 원가 반영). 원가 갱신은 지출을 기록할 때만.
 *   프로모션(10+3 등)을 고르면 증정 수량이 재고에 함께 들어가고, 결제 금액은 직접 고칠 수 있다.
 *   원가는 마지막 단가로 덮어쓰지 않고 이동평균(증정분까지 나눈 실제 단가)으로 갱신한다 (오너 2026-12-16).
 * 조정: 실사 결과로 재고 수를 맞춘다(폐기·분실·오기록). 이유를 원장 행에 남긴다.
 * 모든 이동은 재고 원장(stockLedger)에 한 줄씩 남아 "왜 바뀌었는지"를 설명한다 — 입고 행은 지출 id 로 매입과 연결 (145, GAP P-5).
 * 저장 시점에 스토어를 다시 읽어 그 사이 판매로 바뀐 재고 위에 더한다(다른 기기와는 last-writer-wins — 서버 델타 API 없음).
 */
export default function StockAdjustModal({ product, actor, onClose, onDone }: { product: Product; actor?: string; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('in');
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState(product.cost ? String(product.cost) : '');
  const [vendor, setVendor] = useState(product.brand || '');
  const [logExpense, setLogExpense] = useState(true);
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('계좌이체');
  const [memo, setMemo] = useState('');
  const [promo, setPromo] = useState('');
  const [bonusRaw, setBonusRaw] = useState('');   // 비우면 프로모션 비율로 계산
  const [amountRaw, setAmountRaw] = useState(''); // 비우면 단가 × 구매 수량
  const methods = getAllPaymentMethods().filter(m => m !== '혼합');

  const digits = (raw: string): number | null => {
    const s = raw.replace(/[,\s]/g, '');
    return /^\d+$/.test(s) ? Number(s) : null;
  };
  const n = digits(qty);
  const cost = logExpense ? digits(unitCost) : null;
  const bonus = mode !== 'in' ? 0 : bonusRaw.trim() !== '' ? digits(bonusRaw) : bonusFor(n ?? 0, promo);
  const inQty = (n ?? 0) + (bonus ?? 0); // 구매 + 증정
  const previewStock = n === null ? null : mode === 'in' ? product.stock + inQty : n;
  const amountOverride = amountRaw.trim() !== '' ? digits(amountRaw) : null;
  const total = amountOverride !== null ? amountOverride : n !== null && cost !== null ? n * cost : 0;
  const realUnit = effectiveUnitCost(total, inQty);
  const nextAvgCost = movingAverageCost(product.stock, product.cost, inQty, total);

  function handleSave() {
    if (n === null) { notify('수량은 숫자만 입력해주세요.'); return; }
    if (mode === 'in' && n <= 0) { notify('입고 수량은 1 이상이어야 합니다.'); return; }
    if (mode === 'in' && bonus === null) { notify('증정 수량은 숫자만 입력해주세요.'); return; }
    if (mode === 'in' && logExpense && amountRaw.trim() !== '' && amountOverride === null) { notify('결제 금액은 숫자만 입력해주세요.'); return; }
    if (mode === 'in' && logExpense && cost === null && amountOverride === null) { notify('매입 단가 또는 결제 금액을 숫자로 입력해주세요(없으면 지출 기록을 끄세요).'); return; }
    if (mode === 'in' && logExpense && !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) { notify('매입일을 선택해주세요.'); return; }
    if (mode === 'in' && logExpense) { const blocked = monthCloseBlock(expenseDate); if (blocked) { notify.error(blocked); return; } } // 월 마감 잠금 — 매입 지출이 그 달에 들어간다 (147)
    const fresh = ProductStore.getAll().find(p => p.id === product.id);
    if (!fresh) { notify('제품을 찾을 수 없습니다.'); return; }
    if (fresh.stock !== product.stock) notify(`그 사이 재고가 ${product.stock}→${fresh.stock}${product.unit}로 바뀌어 최신 재고 기준으로 반영합니다.`);
    const nextStock = mode === 'in' ? fresh.stock + inQty : n;
    if (mode === 'set' && nextStock === fresh.stock) { notify('현재 재고와 같습니다.'); return; }
    if (mode === 'set' && nextStock === 0 && !window.confirm(`${product.name} 재고를 0${product.unit}으로 맞출까요?`)) return;
    // 원가는 이동평균 — 결제 금액(직접 입력 또는 단가 × 구매 수량)을 증정분까지 나눠 기존 재고와 합친다
    const priced = mode === 'in' && logExpense && (amountOverride !== null || (cost !== null && cost > 0));
    const newCost = priced ? movingAverageCost(fresh.stock, fresh.cost, inQty, total) : fresh.cost;
    const updated = ProductStore.update(product.id, { stock: nextStock, ...(newCost !== fresh.cost ? { cost: newCost } : {}) });
    if (!updated) { notify('제품을 찾을 수 없습니다.'); return; }
    let expenseId: string | undefined;
    if (mode === 'in' && logExpense && total > 0) {
      expenseId = ExpenseStore.save({
        expenseDate,
        category: '제품 매입',
        vendor: vendor.trim() || undefined,
        description: `${product.name} ${inQty}${product.unit} 입고${bonus ? ` (구매 ${n} + 증정 ${bonus}${promo ? `, ${promo}` : ''})` : ''}`,
        amount: total,
        paymentMethod,
        memo: memo.trim() || undefined,
      }).id;
    }
    // 원장 행 — 입고는 단가·지출 id, 실사는 실제 수량과 이유 (145)
    recordStockMovement(mode === 'in'
      ? { product: fresh, kind: 'in', qty: inQty, date: logExpense ? expenseDate : undefined, unitCost: priced ? effectiveUnitCost(total, inQty) : undefined, refId: expenseId, note: [promo ? `${promo} 프로모션` : '', bonus ? `구매 ${n} + 증정 ${bonus}` : '', vendor.trim() || '', memo.trim() || ''].filter(Boolean).join(' · ') || undefined, actor }
      : { product: fresh, kind: 'count', qty: nextStock - fresh.stock, note: `실사 ${nextStock}${product.unit}${memo.trim() ? ` · ${memo.trim()}` : ''}`, actor });
    notify(mode === 'in'
      ? `${product.name} ${inQty}${product.unit} 입고${bonus ? `(증정 ${bonus} 포함)` : ''} → 재고 ${nextStock}${product.unit}${logExpense && total > 0 ? ` · 지출 ${formatPrice(total)} 기록` : ''}`
      : `${product.name} 재고를 ${fresh.stock}${product.unit} → ${nextStock}${product.unit}로 조정했습니다.`);
    onDone();
  }

  return (
    <Modal isOpen onClose={onClose} title="재고 입고·조정" size="sm">
      <div className="space-y-4">
        <p className="text-sm text-gray-700"><b>{product.name}</b> · 현재 재고 <b>{product.stock}{product.unit}</b>{product.minStock ? ` (안전재고 ${product.minStock}${product.unit})` : ''}</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="작업 종류">
          <button type="button" aria-pressed={mode === 'in'} onClick={() => setMode('in')}
            className={`py-2 rounded-xl text-sm font-medium border leading-tight ${mode === 'in' ? 'bg-[#1a3a8f] text-white border-[#1a3a8f]' : 'bg-white text-gray-600 border-gray-200'}`}>
            입고<span className="block text-xs font-normal">수량 더하기</span>
          </button>
          <button type="button" aria-pressed={mode === 'set'} onClick={() => setMode('set')}
            className={`py-2 rounded-xl text-sm font-medium border leading-tight ${mode === 'set' ? 'bg-[#1a3a8f] text-white border-[#1a3a8f]' : 'bg-white text-gray-600 border-gray-200'}`}>
            실사 조정<span className="block text-xs font-normal">재고 맞추기</span>
          </button>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">{mode === 'in' ? '입고 수량' : '실제 재고 수량'}</label>
          <input inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} placeholder="0" aria-label={mode === 'in' ? '입고 수량' : '실제 재고 수량'} autoFocus
            className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1a3a8f]/30" />
          <p className="text-xs text-gray-400 mt-1">
            {qty && n === null ? <span className="text-rose-600">숫자만 입력하세요</span> : <>저장 후 재고: <b className={previewStock !== null && previewStock <= product.minStock ? 'text-red-600' : 'text-gray-700'}>{previewStock ?? product.stock}{product.unit}</b></>}
          </p>
        </div>
        {mode === 'in' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">프로모션</label>
              <select value={promo} onChange={e => { setPromo(e.target.value); setBonusRaw(''); }} aria-label="프로모션" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white">
                <option value="">없음</option>
                {PROMO_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">증정 수량</label>
              <input inputMode="numeric" value={bonusRaw !== '' ? bonusRaw : bonus ? String(bonus) : ''} onChange={e => setBonusRaw(e.target.value)} placeholder="0" aria-label="증정 수량"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
            </div>
          </div>
        )}
        {mode === 'in' && (
          <div className="space-y-3 p-3 bg-slate-50 rounded-xl">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={logExpense} onChange={e => setLogExpense(e.target.checked)} />
              매입 비용을 지출 원장에 기록 (손익계산서 원가)
            </label>
            {logExpense && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">매입 단가(원)</label>
                    <input inputMode="numeric" value={unitCost} onChange={e => setUnitCost(e.target.value)} placeholder="0" aria-label="매입 단가"
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">매입일</label>
                    <input type="date" value={expenseDate} onChange={e => setExpenseDate(e.target.value)} aria-label="매입일" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">지불 수단</label>
                    <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as PaymentMethod)} aria-label="지불 수단" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white">
                      {methods.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">거래처</label>
                    <input value={vendor} onChange={e => setVendor(e.target.value)} placeholder="예: OO코스메틱" aria-label="거래처" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">결제 금액(원) — 비우면 단가 × 입고 수량</label>
                  <input inputMode="numeric" value={amountRaw} onChange={e => setAmountRaw(e.target.value)} placeholder={n !== null && cost !== null ? String(n * cost) : '직접 입력'} aria-label="결제 금액"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
                </div>
                <p className="text-xs text-gray-500">
                  매입 합계 <b className="text-gray-800">{formatPrice(total)}</b>
                  {inQty > 0 && total > 0 ? <> · 실제 단가 <b className="text-gray-800">{formatPrice(realUnit)}</b>{bonus ? ` (증정 ${bonus} 포함 ${inQty}${product.unit})` : ''}</> : null}
                  {inQty > 0 && (amountOverride !== null || (cost !== null && cost > 0)) && nextAvgCost !== product.cost ? <> · 제품 원가 {formatPrice(product.cost)} → <b className="text-gray-800">{formatPrice(nextAvgCost)}</b> (이동평균)</> : null}
                </p>
              </>
            )}
          </div>
        )}
        {/* 메모·이유는 재고 원장 행에 남는다(입고는 지출 기록에도) (145) */}
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">{mode === 'in' ? '메모 (재고 이력·지출 기록에 남음)' : '조정 이유 (재고 이력에 남음)'}</label>
          <input value={memo} onChange={e => setMemo(e.target.value)} aria-label={mode === 'in' ? '메모' : '조정 이유'} placeholder={mode === 'in' ? '예: 11월 정기 발주' : '예: 파손 2개 폐기'}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
          {mode === 'set' && <p className="text-xs text-gray-500 mt-1">폐기·분실로 비용이 생기면 매출·손익 &gt; [지출 등록]에도 남겨주세요.</p>}
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className="py-2.5 px-4 border border-gray-200 rounded-xl text-sm text-gray-600">취소</button>
          <button type="button" onClick={handleSave} className="flex-1 py-2.5 bg-[#1a3a8f] hover:bg-[#15306e] text-white rounded-xl text-sm font-semibold">
            {mode === 'in' ? '입고 저장' : '조정 저장'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
