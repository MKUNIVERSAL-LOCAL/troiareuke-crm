// 본사 샵별 상세 통계 (오너 2026-12-16 "어드민도 샵별로의 통계를 좀더 자세히 볼수 있도록") —
// 일·월·분기·년 기간을 골라 지점별 매출·관리 매출·회원권·제품·예약·고객을 비교하고, 한 지점을 눌러 직원별 실적·인기 프로그램·제품을 본다.
// 직전 같은 기간(지난달·지난 분기 등)과의 증감을 함께 보여 준다. 고객 이름·연락처는 다루지 않는다.
// 라우트는 코어 App.tsx 를 건드리지 않기 위해 통계 화면의 쿼리 뷰(?view=branches)로 붙인다.
import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, ChevronLeft, ChevronRight, Store } from 'lucide-react';
import { loadBranchStatsData, type BranchStatsLoadResult } from '../../lib/adminBranchStatsLoad';
import { branchStats, periodRange, previousRange, shiftAnchor, changeRate, type BranchStats as Stats, type PeriodKind, type RankItem } from '../../lib/branchStatsRule';
import { todayISO } from '../../lib/format';

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 1000) / 10}%`);
const KINDS: [PeriodKind, string][] = [['day', '일'], ['month', '월'], ['quarter', '분기'], ['year', '년']];
const PREV_LABEL: Record<PeriodKind, string> = { day: '전날', month: '지난달', quarter: '지난 분기', year: '작년' };

function Delta({ now, prev }: { now: number; prev: number }) {
  const r = changeRate(now, prev);
  if (r === null) return <span className="text-xs text-slate-400">비교 없음</span>;
  const cls = r > 0 ? 'text-emerald-400' : r < 0 ? 'text-rose-400' : 'text-slate-400';
  return <span className={`text-xs font-semibold ${cls}`}>{r > 0 ? '▲' : r < 0 ? '▼' : ''} {Math.abs(r)}%</span>;
}

function Card({ label, value, sub, now, prev }: { label: string; value: string; sub?: string; now?: number; prev?: number }) {
  return (
    <div className="bg-slate-900 border border-slate-700/50 rounded-2xl p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="text-2xl font-bold text-white mt-1 tabular-nums">{value}</p>
      <div className="flex items-center gap-2 mt-1 min-h-[18px]">
        {now !== undefined && prev !== undefined && <Delta now={now} prev={prev} />}
        {sub && <span className="text-xs text-slate-400">{sub}</span>}
      </div>
    </div>
  );
}

function Ranking({ title, items, unit, empty }: { title: string; items: RankItem[]; unit: string; empty: string }) {
  const max = Math.max(1, ...items.map(i => i.amount));
  return (
    <section className="bg-slate-900 border border-slate-700/50 rounded-2xl p-6" aria-label={title}>
      <h3 className="text-base font-bold text-white mb-4">{title}</h3>
      {items.length === 0 ? <p className="text-sm text-slate-400">{empty}</p> : (
        <ul className="space-y-3">
          {items.map(i => (
            <li key={i.label}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-slate-200 truncate mr-3" title={i.label}>{i.label}</span>
                <span className="text-slate-300 font-semibold flex-shrink-0 tabular-nums">{won(i.amount)} · {i.count.toLocaleString('ko-KR')}{unit}</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden" aria-hidden="true">
                <div className="h-2 bg-blue-500 rounded-full" style={{ width: `${(i.amount / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function sumStats(list: Stats[]): Stats {
  const z = branchStats({ branchId: '', branchName: '', payments: [], treatments: [], customerPrograms: [], reservations: [], productSales: [], customers: [] }, { from: '9999-12-31', to: '9999-12-31', label: '' });
  for (const s of list) {
    z.revenue += s.revenue; z.refunded += s.refunded; z.paymentCount += s.paymentCount; z.discount += s.discount;
    z.careRevenue += s.careRevenue; z.careSessions += s.careSessions; z.passSold += s.passSold; z.passSoldCount += s.passSoldCount; z.passBalance += s.passBalance;
    z.productSales += s.productSales; z.productQty += s.productQty;
    z.reservations += s.reservations; z.completed += s.completed; z.noshow += s.noshow; z.cancelled += s.cancelled;
    z.newCustomers += s.newCustomers; z.visitors += s.visitors; z.returning += s.returning;
  }
  z.avgTicket = z.paymentCount ? Math.round(z.revenue / z.paymentCount) : 0;
  z.noshowRate = z.reservations ? z.noshow / z.reservations : null;
  z.cancelRate = z.reservations ? z.cancelled / z.reservations : null;
  return z;
}

export default function BranchStats() {
  const [data, setData] = useState<BranchStatsLoadResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchor, setAnchor] = useState(todayISO());
  const [selected, setSelected] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setData(await loadBranchStatsData((done, total) => setProgress({ done, total })));
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : '통계 데이터를 불러오지 못했습니다.');
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const range = useMemo(() => periodRange(kind, anchor), [kind, anchor]);
  const rows = useMemo(() => {
    const prevRange = previousRange(kind, anchor);
    return (data?.branches ?? []).map(b => ({ id: b.branchId, name: b.branchName, now: branchStats(b, range), prev: branchStats(b, prevRange) }));
  }, [data, kind, anchor, range]);
  const total = useMemo(() => ({ now: sumStats(rows.map(r => r.now)), prev: sumStats(rows.map(r => r.prev)) }), [rows]);
  const detail = rows.find(r => r.id === selected) ?? null;

  return (
    <div className="p-8" data-testid="branch-stats">
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Store size={22} className="text-blue-400" />샵별 상세 통계</h1>
          <p className="text-slate-400 text-sm mt-1">기간을 골라 지점별 실적을 비교하고, 지점을 누르면 직원별 실적·인기 프로그램·제품을 봅니다. 증감은 {PREV_LABEL[kind]} 대비입니다.</p>
        </div>
        <button type="button" onClick={() => void load()} className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-300 hover:text-white hover:bg-slate-800">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />새로고침
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex gap-1 bg-slate-900 border border-slate-700/50 p-1 rounded-xl" role="group" aria-label="기간 단위">
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${kind === k ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/50 rounded-xl px-2 py-1.5">
          <button type="button" aria-label="이전 기간" onClick={() => setAnchor(shiftAnchor(kind, anchor, -1))} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"><ChevronLeft size={16} /></button>
          <span className="text-base font-bold text-white min-w-[150px] text-center" data-testid="branch-stats-period">{range.label}</span>
          <button type="button" aria-label="다음 기간" onClick={() => setAnchor(shiftAnchor(kind, anchor, 1))} className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"><ChevronRight size={16} /></button>
        </div>
        <button type="button" onClick={() => setAnchor(todayISO())} className="px-3 py-2 rounded-xl text-sm text-slate-300 hover:text-white hover:bg-slate-800">오늘로</button>
      </div>

      {loading ? (
        <p className="text-slate-300 text-sm" role="status">지점 자료를 읽는 중… {progress.total ? `${progress.done}/${progress.total}곳` : ''}</p>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-6 text-rose-200 text-sm" role="alert">{error}</div>
      ) : rows.length === 0 ? (
        <p className="text-slate-300 text-sm">승인된 지점이 없습니다.</p>
      ) : (
        <>
          {data && data.truncated.length > 0 && (
            <p className="mb-4 text-sm text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
              자료가 많아 일부만 집계한 지점: {data.truncated.join(', ')}
            </p>
          )}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            <Card label="전체 매출" value={won(total.now.revenue)} now={total.now.revenue} prev={total.prev.revenue} sub={`결제 ${total.now.paymentCount}건`} />
            <Card label="전체 관리 매출" value={won(total.now.careRevenue)} now={total.now.careRevenue} prev={total.prev.careRevenue} sub={`차감 ${total.now.careSessions}회`} />
            <Card label="회원권 판매" value={won(total.now.passSold)} now={total.now.passSold} prev={total.prev.passSold} sub={`${total.now.passSoldCount}건`} />
            <Card label="제품 판매" value={won(total.now.productSales)} now={total.now.productSales} prev={total.prev.productSales} sub={`${total.now.productQty}개`} />
          </div>

          <div className="bg-slate-900 border border-slate-700/50 rounded-2xl overflow-x-auto mb-6">
            <table className="w-full text-sm" data-testid="branch-stats-table">
              <caption className="sr-only">{range.label} 지점별 실적</caption>
              <thead>
                <tr className="text-slate-300 border-b border-slate-700/50 text-left">
                  <th className="p-3 font-semibold">지점</th>
                  <th className="p-3 font-semibold text-right">매출</th>
                  <th className="p-3 font-semibold text-right">관리 매출</th>
                  <th className="p-3 font-semibold text-right">회원권 판매</th>
                  <th className="p-3 font-semibold text-right">제품 판매</th>
                  <th className="p-3 font-semibold text-right">객단가</th>
                  <th className="p-3 font-semibold text-right">신규·재방문</th>
                  <th className="p-3 font-semibold text-right">노쇼율</th>
                  <th className="p-3 font-semibold text-right">회원권 잔액</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} data-testid="branch-stats-row" className={`border-b border-slate-800 ${selected === r.id ? 'bg-blue-600/15' : 'hover:bg-slate-800/60'}`}>
                    <td className="p-3">
                      <button type="button" onClick={() => setSelected(selected === r.id ? null : r.id)} aria-expanded={selected === r.id}
                        className="text-white font-semibold underline-offset-4 hover:underline text-left">{r.name}</button>
                    </td>
                    <td className="p-3 text-right tabular-nums text-white">{won(r.now.revenue)}<div><Delta now={r.now.revenue} prev={r.prev.revenue} /></div></td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{won(r.now.careRevenue)}<div><Delta now={r.now.careRevenue} prev={r.prev.careRevenue} /></div></td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{won(r.now.passSold)}</td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{won(r.now.productSales)}</td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{won(r.now.avgTicket)}</td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{r.now.newCustomers}명 · {r.now.returning}명</td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{pct(r.now.noshowRate)}</td>
                    <td className="p-3 text-right tabular-nums text-slate-200">{won(r.now.passBalance)}</td>
                  </tr>
                ))}
                <tr className="text-white font-bold" data-testid="branch-stats-total">
                  <td className="p-3">합계</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.revenue)}</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.careRevenue)}</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.passSold)}</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.productSales)}</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.avgTicket)}</td>
                  <td className="p-3 text-right tabular-nums">{total.now.newCustomers}명 · {total.now.returning}명</td>
                  <td className="p-3 text-right tabular-nums">{pct(total.now.noshowRate)}</td>
                  <td className="p-3 text-right tabular-nums">{won(total.now.passBalance)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400 mb-6">
            지점 이름을 누르면 상세가 열립니다. 관리 매출 = 시술로 차감된 회차 × 회당 가격. 회원권 잔액은 기간과 무관한 지금 남은 금액입니다. 재방문 = 이 기간에 시술받은 고객 중 전에도 시술 기록이 있는 고객.
          </p>

          {detail && (
            <section data-testid="branch-detail" aria-label={`${detail.name} 상세`} className="space-y-6">
              <h2 className="text-xl font-bold text-white">{detail.name} · {range.label}</h2>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <Card label="매출" value={won(detail.now.revenue)} now={detail.now.revenue} prev={detail.prev.revenue} sub={detail.now.refunded ? `환불 ${won(detail.now.refunded)}` : undefined} />
                <Card label="관리 매출" value={won(detail.now.careRevenue)} now={detail.now.careRevenue} prev={detail.prev.careRevenue} sub={`차감 ${detail.now.careSessions}회`} />
                <Card label="객단가" value={won(detail.now.avgTicket)} now={detail.now.avgTicket} prev={detail.prev.avgTicket} sub={`결제 ${detail.now.paymentCount}건`} />
                <Card label="회원권 잔액(지금)" value={won(detail.now.passBalance)} sub="남은 회차 × 회당 가격" />
                <Card label="방문 고객" value={`${detail.now.visitors}명`} now={detail.now.visitors} prev={detail.prev.visitors} sub={`재방문 ${detail.now.returning}명 · 신규 등록 ${detail.now.newCustomers}명`} />
                <Card label="예약" value={`${detail.now.reservations}건`} now={detail.now.reservations} prev={detail.prev.reservations} sub={`완료 ${detail.now.completed} · 노쇼 ${detail.now.noshow} · 취소 ${detail.now.cancelled}`} />
                <Card label="노쇼율 · 취소율" value={`${pct(detail.now.noshowRate)} · ${pct(detail.now.cancelRate)}`} sub={`${PREV_LABEL[kind]} ${pct(detail.prev.noshowRate)} · ${pct(detail.prev.cancelRate)}`} />
                <Card label="할인 합계" value={won(detail.now.discount)} now={detail.now.discount} prev={detail.prev.discount} />
              </div>

              <section className="bg-slate-900 border border-slate-700/50 rounded-2xl p-6" aria-label="매출 구성">
                <h3 className="text-base font-bold text-white mb-3">매출 구성</h3>
                <dl className="grid grid-cols-2 xl:grid-cols-4 gap-4 text-sm">
                  {([['회원권', detail.now.revenueByType.program], ['단건 시술', detail.now.revenueByType.treatment], ['제품', detail.now.revenueByType.product], ['기타', detail.now.revenueByType.other]] as [string, number][]).map(([l, v]) => (
                    <div key={l}><dt className="text-slate-400">{l}</dt><dd className="text-lg font-bold text-white tabular-nums">{won(v)}</dd></div>
                  ))}
                </dl>
              </section>

              <section className="bg-slate-900 border border-slate-700/50 rounded-2xl p-6 overflow-x-auto" aria-label="직원별 실적">
                <h3 className="text-base font-bold text-white mb-3">직원별 실적</h3>
                {detail.now.staff.length === 0 ? <p className="text-sm text-slate-400">이 기간에 직원 기록이 없습니다.</p> : (
                  <table className="w-full text-sm" data-testid="staff-table">
                    <thead><tr className="text-slate-300 text-left border-b border-slate-700/50">
                      <th className="p-2 font-semibold">직원</th><th className="p-2 font-semibold text-right">시술</th><th className="p-2 font-semibold text-right">관리 매출</th>
                      <th className="p-2 font-semibold text-right">제품 판매</th><th className="p-2 font-semibold text-right">완료 예약</th>
                    </tr></thead>
                    <tbody>
                      {detail.now.staff.map(s => (
                        <tr key={s.name} className="border-b border-slate-800 text-slate-200">
                          <td className="p-2 text-white">{s.name}</td>
                          <td className="p-2 text-right tabular-nums">{s.treatments}건</td>
                          <td className="p-2 text-right tabular-nums">{won(s.careRevenue)}</td>
                          <td className="p-2 text-right tabular-nums">{won(s.productSales)}</td>
                          <td className="p-2 text-right tabular-nums">{s.reservationsDone}건</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <div className="grid xl:grid-cols-2 gap-6">
                <Ranking title="인기 프로그램 (관리 매출)" items={detail.now.topPrograms} unit="회" empty="이 기간에 회차 차감이 없습니다." />
                <Ranking title="인기 제품 (판매 금액)" items={detail.now.topProducts} unit="개" empty="이 기간에 제품 판매가 없습니다." />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
