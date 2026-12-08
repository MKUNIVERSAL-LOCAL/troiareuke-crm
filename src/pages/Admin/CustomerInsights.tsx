// 본사 고객 인사이트 (오너 2026-12-08) — 지점별·지역별·전체로 연령대·피부 고민·피부 증상·피부 타입·프로그램·홈케어 집계,
// 그리고 연령대별 많이 받은 프로그램·추천된 홈케어. 숫자만 보여 주고 고객 이름·연락처는 다루지 않는다.
// 라우트는 코어 App.tsx 를 건드리지 않기 위해 통계 화면의 쿼리 뷰(?view=insights)로 붙인다.
import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Download } from 'lucide-react';
import { loadInsightsData, type InsightsLoadResult } from '../../lib/adminInsightsLoad';
import { summarizeInsights, regionOf, insightsCsv, type Count } from '../../lib/customerInsightsRule';
import { exportFile } from '../../lib/mobileBridge';
import { todayISO } from '../../lib/format';
import { notify } from '../../lib/notify';

type Scope = { kind: 'all' } | { kind: 'region'; region: string } | { kind: 'branch'; branchId: string };

function BarList({ title, items, unit, empty }: { title: string; items: Count[]; unit: string; empty: string }) {
  const max = Math.max(1, ...items.map(i => i.count));
  return (
    <section className="bg-slate-900 border border-slate-700/50 rounded-2xl p-6" aria-label={title}>
      <h3 className="text-base font-bold text-white mb-4">{title}</h3>
      {items.length === 0 || items.every(i => i.count === 0) ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map(i => (
            <li key={i.label}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-slate-200 truncate mr-3" title={i.label}>{i.label}</span>
                <span className="text-slate-300 font-semibold flex-shrink-0">{i.count.toLocaleString('ko-KR')}{unit}</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden" aria-hidden="true">
                <div className="h-2 bg-blue-500 rounded-full" style={{ width: `${(i.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function CustomerInsights() {
  const [data, setData] = useState<InsightsLoadResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [scope, setScope] = useState<Scope>({ kind: 'all' });

  async function load() {
    setLoading(true);
    setError('');
    try {
      setData(await loadInsightsData((done, total) => setProgress({ done, total })));
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : '집계 데이터를 불러오지 못했습니다.');
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const b of data?.branches ?? []) set.add(regionOf(b.address));
    return [...set].sort((a, b) => (a === '미입력' ? 1 : b === '미입력' ? -1 : a.localeCompare(b, 'ko')));
  }, [data]);

  const targets = useMemo(() => {
    const all = data?.branches ?? [];
    if (scope.kind === 'region') return all.filter(b => regionOf(b.address) === scope.region);
    if (scope.kind === 'branch') return all.filter(b => b.branchId === scope.branchId);
    return all;
  }, [data, scope]);

  const summary = useMemo(() => summarizeInsights(targets, todayISO()), [targets]);

  const scopeLabel = scope.kind === 'all'
    ? '전체 지점'
    : scope.kind === 'region'
      ? `${scope.region} 지역`
      : data?.branches.find(b => b.branchId === scope.branchId)?.branchName ?? '지점';

  async function downloadCsv() {
    const csv = String.fromCharCode(0xfeff) + insightsCsv(scopeLabel, summary);
    const result = await exportFile(`고객인사이트_${scopeLabel}_${todayISO()}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    if (result === 'downloaded' || result === 'shared') notify.success('집계 CSV 를 내려받았습니다.');
  }

  const scopeValue = scope.kind === 'all' ? 'all' : scope.kind === 'region' ? `r:${scope.region}` : `b:${scope.branchId}`;
  const onScope = (v: string) => {
    if (v === 'all') setScope({ kind: 'all' });
    else if (v.startsWith('r:')) setScope({ kind: 'region', region: v.slice(2) });
    else setScope({ kind: 'branch', branchId: v.slice(2) });
  };

  const pct = (n: number) => `${Math.round(n * 100)}%`;

  return (
    <div className="p-8" data-testid="customer-insights">
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">고객 인사이트</h1>
          <p className="text-slate-400 text-sm mt-1">지점·지역·전체 고객의 연령대, 피부 고민·증상, 프로그램, 홈케어 집계 (NAS 실데이터, 이름·연락처 없이 숫자만)</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button type="button" onClick={() => void downloadCsv()} disabled={loading || !!error || !data}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40">
            <Download size={14} />CSV 내려받기
          </button>
          <button type="button" onClick={() => void load()}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-300 hover:text-white hover:bg-slate-800">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />새로고침
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center h-64 gap-3" role="status">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-300">지점 데이터를 읽는 중… {progress.total > 0 ? `${progress.done}/${progress.total}곳` : ''}</p>
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-8 text-center">
          <p className="text-red-300 font-bold text-sm">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-4 px-4 py-2 bg-slate-800 text-white text-sm rounded-xl">다시 시도</button>
        </div>
      ) : !data || data.branches.length === 0 ? (
        <div className="bg-slate-900 border border-slate-700/50 rounded-2xl p-10 text-center text-slate-300 text-sm">
          아직 지점 데이터가 없습니다. 지점 계정이 로그인해 데이터를 저장하면 여기에 표시됩니다.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <label htmlFor="insights-scope" className="text-sm font-semibold text-slate-200">집계 범위</label>
            <select id="insights-scope" data-testid="insights-scope" value={scopeValue} onChange={e => onScope(e.target.value)}
              className="min-w-[260px] px-3 py-2.5 rounded-xl text-sm bg-slate-900 text-white border border-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="all">전체 지점 ({data.branches.length}곳)</option>
              <optgroup label="지역별 (매장 주소의 시·도)">
                {regions.map(r => (
                  <option key={r} value={`r:${r}`}>{r} ({data.branches.filter(b => regionOf(b.address) === r).length}곳)</option>
                ))}
              </optgroup>
              <optgroup label="지점별">
                {data.branches.map(b => <option key={b.branchId} value={`b:${b.branchId}`}>{b.branchName}</option>)}
              </optgroup>
            </select>
          </div>

          {data.truncated.length > 0 && (
            <p className="mb-4 text-sm text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
              일부만 집계한 지점이 있습니다(데이터가 매우 많거나 읽는 중에 기록이 바뀌었습니다 — [새로고침]으로 다시 읽으세요): {data.truncated.join(', ')}
            </p>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4" data-testid="insights-summary">
            {[
              { label: '고객', value: summary.customers, sub: `생년월일 있는 고객 ${pct(summary.ageKnownRate)}` },
              { label: '피부 상담', value: summary.consultations, sub: `홈케어 기록 ${summary.homecareStructured + summary.homecareFromText}건` },
              { label: '시술 기록', value: summary.treatments, sub: '받은 시술 프로그램 기준' },
              { label: '회차권·프로그램 등록', value: summary.passSales, sub: '고객에게 등록한 건수(환불 포함)' },
            ].map(c => (
              <div key={c.label} className="bg-slate-900 border border-slate-700/50 rounded-2xl p-5">
                <p className="text-sm text-slate-300">{c.label}</p>
                <p className="text-2xl font-bold text-white mt-1">{c.value.toLocaleString('ko-KR')}</p>
                <p className="text-xs text-slate-400 mt-1">{c.sub}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 mb-6">
            {scopeLabel} · 연령은 오늘 기준 만 나이 · 홈케어는 12-08 이후 상담은 저장된 추천 세트({summary.homecareStructured}건), 그 전 상담은 1:1 맞춤 솔루션 글의 [세트명]({summary.homecareFromText}건)으로 셉니다.
          </p>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
            <BarList title="연령대" items={summary.ages} unit="명" empty="고객이 없습니다." />
            <BarList title="피부 고민 (상담)" items={summary.concerns} unit="건" empty="상담에 체크한 고민이 없습니다." />
            <BarList title="피부 증상 (시술 기록의 피부 상태)" items={summary.symptoms} unit="건" empty="시술 기록에 적은 피부 상태가 없습니다." />
            <BarList title="피부 타입 (상담 종합 판정)" items={summary.skinTypes} unit="건" empty="상담의 피부 타입 판정이 없습니다." />
            <BarList title="많이 받은 시술 프로그램" items={summary.treatmentPrograms} unit="회" empty="프로그램이 연결된 시술 기록이 없습니다." />
            <BarList title="많이 등록한 회차권·프로그램" items={summary.passPrograms} unit="건" empty="고객에게 등록한 회차권·프로그램이 없습니다." />
            <BarList title="많이 추천된 홈케어" items={summary.homecare} unit="건" empty="홈케어를 추천한 상담이 없습니다." />
          </div>

          <section className="bg-slate-900 border border-slate-700/50 rounded-2xl p-6" aria-label="연령대별 프로그램·홈케어" data-testid="insights-by-age">
            <h3 className="text-base font-bold text-white mb-4">연령대별 많이 받은 프로그램 · 추천된 홈케어 (상위 5)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-300 border-b border-slate-700">
                    <th scope="col" className="py-2 pr-4 font-semibold w-28">연령대</th>
                    <th scope="col" className="py-2 pr-4 font-semibold w-20">고객</th>
                    <th scope="col" className="py-2 pr-4 font-semibold">프로그램</th>
                    <th scope="col" className="py-2 font-semibold">홈케어</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.byAge.map(a => (
                    <tr key={a.age} className="border-b border-slate-800 align-top">
                      <th scope="row" className="py-3 pr-4 text-left text-slate-100 font-semibold">{a.age}</th>
                      <td className="py-3 pr-4 text-slate-200">{a.customers.toLocaleString('ko-KR')}명</td>
                      <td className="py-3 pr-4 text-slate-200">{a.programs.length ? a.programs.map(p => `${p.label} ${p.count}`).join(' · ') : <span className="text-slate-400">—</span>}</td>
                      <td className="py-3 text-slate-200">{a.homecare.length ? a.homecare.map(h => `${h.label} ${h.count}`).join(' · ') : <span className="text-slate-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
