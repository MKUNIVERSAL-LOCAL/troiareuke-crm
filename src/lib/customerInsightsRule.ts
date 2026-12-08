/**
 * 본사 고객 인사이트 집계 — 순수 함수 (오너 2026-12-08: "뷰티토탈기업으로 나아가기 위한 데이터 집계").
 *
 * 입력은 NAS `crm_records` 의 행 그대로(snake_case JSON)다. 어드민이 지점별로 읽어 온 행을 넘기면
 * 지점·지역(시·도)·전체 어느 범위로든 같은 모양의 집계를 돌려준다.
 *
 * - 연령대: 고객 생년월일(birth_date) 기준, 기준일 만 나이. 없거나 읽을 수 없으면 '미입력'.
 * - 고민: 상담(consultations.concerns) 태그 — 상담 1건에 1번씩.
 * - 피부 증상: 시술 기록의 피부 상태(skin_condition, 쉼표 구분) — 기록 1건에 1번씩.
 * - 피부 타입: 상담의 종합 판정(skin_type_result), 없으면 고객 카드의 skin_type 은 쓰지 않는다(판정과 섞지 않는다).
 * - 프로그램: 시술 기록의 program_name(받은 시술) 과 회차권 구매(customer_programs.program_name) 를 따로 센다.
 * - 홈케어: 상담에 저장된 homecare_sets(12-08 부터). 그 전 상담은 1:1 맞춤 솔루션 글의 "[…세트]" 를 읽어 살린다.
 *
 * 개인 식별 정보(이름·연락처)는 집계 결과에 들어가지 않는다 — 숫자만 나간다.
 */

export type Row = Record<string, unknown>;

export interface BranchRaw {
  branchId: string;
  branchName: string;
  /** 지점 주소(가입 때 적은 매장 주소). 비어 있으면 지역 '미입력' */
  address?: string | null;
  customers: Row[];
  consultations: Row[];
  treatments: Row[];
  customerPrograms: Row[];
}

const AGE_BUCKETS = ['10대 이하', '20대', '30대', '40대', '50대', '60대 이상', '미입력'] as const;
export type AgeBucket = typeof AGE_BUCKETS[number];

export interface Count { label: string; count: number }

export interface InsightSummary {
  branches: number;
  customers: number;
  consultations: number;
  treatments: number;
  passSales: number;
  /** 생년월일이 있는 고객 비율(0~1) — 연령대 집계를 얼마나 믿을 수 있는지 */
  ageKnownRate: number;
  /** 홈케어를 구조화해 저장한 상담 수(12-08 이후) + 솔루션 글에서 읽어 살린 상담 수 */
  homecareStructured: number;
  homecareFromText: number;
  ages: Count[];
  concerns: Count[];
  symptoms: Count[];
  skinTypes: Count[];
  treatmentPrograms: Count[];
  passPrograms: Count[];
  homecare: Count[];
  /** 연령대별 많이 받은 프로그램·추천된 홈케어 (상위 N) */
  byAge: { age: AgeBucket; customers: number; programs: Count[]; homecare: Count[] }[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

const SIDO: [RegExp, string][] = [
  [/^서울/, '서울'], [/^부산/, '부산'], [/^대구/, '대구'], [/^인천/, '인천'], [/^광주/, '광주'],
  [/^대전/, '대전'], [/^울산/, '울산'], [/^세종/, '세종'], [/^경기/, '경기'], [/^강원/, '강원'],
  [/^충(청)?북|^충청북/, '충북'], [/^충(청)?남|^충청남/, '충남'], [/^전(라)?북|^전북/, '전북'], [/^전(라)?남/, '전남'],
  [/^경(상)?북/, '경북'], [/^경(상)?남/, '경남'], [/^제주/, '제주'],
];

/** 주소 첫 낱말에서 시·도를 읽는다("서울특별시 강남구…" → "서울"). 읽지 못하면 '미입력' */
export function regionOf(address: string | null | undefined): string {
  const first = str(address).replace(/^[([]?\d{5}[)\]]?\s*/, '').split(/\s+/)[0] || ''; // "(06234) 서울…" 처럼 우편번호가 앞에 오는 꼴
  for (const [re, name] of SIDO) if (re.test(first)) return name;
  return '미입력';
}

/** 생년월일 → 연령대. 기준일(asOf, YYYY-MM-DD) 만 나이. 형식이 틀리거나 0~120 밖이면 '미입력' */
export function ageBucketOf(birthDate: unknown, asOf: string): AgeBucket {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(str(birthDate));
  const t = /^(\d{4})-(\d{2})-(\d{2})/.exec(asOf);
  if (!m || !t) return '미입력';
  let age = Number(t[1]) - Number(m[1]);
  if (Number(t[2]) * 100 + Number(t[3]) < Number(m[2]) * 100 + Number(m[3])) age -= 1;
  if (!Number.isFinite(age) || age < 0 || age > 120) return '미입력';
  if (age < 20) return '10대 이하';
  if (age >= 60) return '60대 이상';
  return `${Math.floor(age / 10) * 10}대` as AgeBucket;
}

/** 피부 상태 글("건조, 피지과다 / 트러블") → 낱말 목록 */
export function splitSymptoms(text: unknown): string[] {
  return str(text).split(/[,，、/·\n]+/).map(s => s.trim()).filter(s => s.length > 0 && s.length <= 20);
}

/** 1:1 맞춤 솔루션 글에서 "■ 추천 홈케어" 아래의 [세트명] 을 읽는다 — 12-08 이전 상담 살리기 */
export function homecareFromSolution(text: unknown): string[] {
  const s = str(text);
  const at = s.indexOf('■ 추천 홈케어');
  if (at < 0) return [];
  const out: string[] = [];
  for (const m of s.slice(at).matchAll(/\[([^\]\n]{1,40})\]/g)) {
    const name = m[1].trim();
    if (/세트/.test(name) && !out.includes(name)) out.push(name);
  }
  return out;
}

function bump(map: Map<string, number>, key: string, n = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + n);
}

function toCounts(map: Map<string, number>, limit?: number): Count[] {
  const list = [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));
  return limit ? list.slice(0, limit) : list;
}

/** 상담 1건의 홈케어 세트 — 구조화 값이 있으면 그것, 없으면 솔루션 글 */
function homecareOf(c: Row): { sets: string[]; structured: boolean } {
  const sets = strList(c.homecare_sets);
  if (sets.length > 0) return { sets, structured: true }; // 빈 배열은 "구조화 안 됨" 과 같게 — 옛 상담을 고쳐 저장해도 글 폴백이 살아 있다
  return { sets: homecareFromSolution(c.recommended_solution), structured: false };
}

/** 지점들의 행을 한 범위로 합쳐 집계한다. asOf = 연령 기준일(YYYY-MM-DD) */
export function summarizeInsights(branches: BranchRaw[], asOf: string, topN = 10): InsightSummary {
  const ages = new Map<string, number>();
  const concerns = new Map<string, number>();
  const symptoms = new Map<string, number>();
  const skinTypes = new Map<string, number>();
  const treatmentPrograms = new Map<string, number>();
  const passPrograms = new Map<string, number>();
  const homecare = new Map<string, number>();
  const ageCustomers = new Map<string, number>();
  const agePrograms = new Map<string, Map<string, number>>();
  const ageHomecare = new Map<string, Map<string, number>>();
  for (const a of AGE_BUCKETS) { agePrograms.set(a, new Map()); ageHomecare.set(a, new Map()); }

  let customers = 0, ageKnown = 0, consultations = 0, treatments = 0, passSales = 0;
  let homecareStructured = 0, homecareFromText = 0;

  for (const b of branches) {
    // 고객 id → 연령대 (지점 안에서만 — 고객 id 는 지점마다 따로다)
    const ageById = new Map<string, AgeBucket>();
    const inactive = new Set<string>();
    for (const c of b.customers) {
      if (c.is_active === false) { inactive.add(str(c.id)); continue; }
      const bucket = ageBucketOf(c.birth_date, asOf);
      ageById.set(str(c.id), bucket);
      customers += 1;
      if (bucket !== '미입력') ageKnown += 1;
      bump(ages, bucket);
      bump(ageCustomers, bucket);
    }
    const ageFor = (customerId: unknown): AgeBucket => ageById.get(str(customerId)) ?? '미입력';

    for (const c of b.consultations) {
      if (inactive.has(str(c.customer_id))) continue; // 비활성(삭제·익명화) 고객의 기록은 고객 수와 같이 뺀다
      consultations += 1;
      for (const k of new Set(strList(c.concerns))) bump(concerns, k);
      bump(skinTypes, str(c.skin_type_result));
      const { sets, structured } = homecareOf(c);
      if (sets.length > 0) { if (structured) homecareStructured += 1; else homecareFromText += 1; }
      const age = ageFor(c.customer_id);
      for (const s of new Set(sets)) { bump(homecare, s); bump(ageHomecare.get(age)!, s); }
    }

    for (const t of b.treatments) {
      if (inactive.has(str(t.customer_id))) continue;
      treatments += 1;
      for (const s of new Set(splitSymptoms(t.skin_condition))) bump(symptoms, s);
      const name = str(t.program_name);
      if (name) { bump(treatmentPrograms, name); bump(agePrograms.get(ageFor(t.customer_id))!, name); }
    }

    for (const p of b.customerPrograms) {
      if (inactive.has(str(p.customer_id))) continue;
      passSales += 1;
      bump(passPrograms, str(p.program_name));
    }
  }

  return {
    branches: branches.length,
    customers, consultations, treatments, passSales,
    ageKnownRate: customers > 0 ? ageKnown / customers : 0,
    homecareStructured, homecareFromText,
    ages: AGE_BUCKETS.map(label => ({ label, count: ages.get(label) || 0 })),
    concerns: toCounts(concerns, topN),
    symptoms: toCounts(symptoms, topN),
    skinTypes: toCounts(skinTypes, topN),
    treatmentPrograms: toCounts(treatmentPrograms, topN),
    passPrograms: toCounts(passPrograms, topN),
    homecare: toCounts(homecare, topN),
    byAge: AGE_BUCKETS.map(age => ({
      age,
      customers: ageCustomers.get(age) || 0,
      programs: toCounts(agePrograms.get(age)!, 5),
      homecare: toCounts(ageHomecare.get(age)!, 5),
    })),
  };
}

/** 집계를 CSV 로 — 엑셀에서 바로 열리게 BOM 을 붙이는 것은 내려받는 쪽에서 한다 */
export function insightsCsv(scopeLabel: string, s: InsightSummary): string {
  const q = (v: string | number) => {
    let t = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`; // 엑셀 수식으로 실행되지 않게 (리뷰 LOW-5)
    return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lines: string[] = [['범위', '항목', '구분', '값'].join(',')];
  const add = (section: string, list: Count[]) => { for (const c of list) lines.push([scopeLabel, section, c.label, c.count].map(q).join(',')); };
  lines.push([scopeLabel, '요약', '고객 수', s.customers].map(q).join(','));
  lines.push([scopeLabel, '요약', '상담 수', s.consultations].map(q).join(','));
  lines.push([scopeLabel, '요약', '시술 기록 수', s.treatments].map(q).join(','));
  lines.push([scopeLabel, '요약', '회차권·프로그램 등록 수(환불 포함)', s.passSales].map(q).join(','));
  add('연령대', s.ages);
  add('피부 고민', s.concerns);
  add('피부 증상', s.symptoms);
  add('피부 타입', s.skinTypes);
  add('받은 시술 프로그램', s.treatmentPrograms);
  add('등록한 회차권·프로그램', s.passPrograms);
  add('추천 홈케어', s.homecare);
  for (const a of s.byAge) {
    add(`${a.age} 프로그램`, a.programs);
    add(`${a.age} 홈케어`, a.homecare);
  }
  return lines.join('\n');
}
