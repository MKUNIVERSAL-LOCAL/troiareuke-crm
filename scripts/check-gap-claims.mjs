#!/usr/bin/env node
/**
 * GAP 표 검증 가드 (303) — `npm run check:gap`
 *
 * 왜: `docs/GLOBAL-CRM-GAP-ANALYSIS.md` 는 **무엇을 다음에 할지 고르는 근거**다. 묶음마다 이 표를 보고
 *     "승인 없이 비코어로 닫을 수 있는 것" 을 고른다. 그래서 이 표가 낡으면 **계획 전체가 낡은 사실 위에서 돈다**.
 *     283 이 기록 문서에 같은 장치(`check:docs`)를 넣었는데 GAP 표는 그 밖에 있었다.
 *     첫 실행은 4건을 보고했는데 **진짜는 하나**였다 — 0절의 "서버 자동 테스트 0건"(실제 35건).
 *     나머지 셋은 **이 가드 자신의 거짓 경보**였고(이스케이프한 파이프를 칸 구분으로 셈, 승인 번호
 *     `A-15`·`B-2` 를 없는 항목으로 봄) 그 자리에서 고치고 덫으로 박았다. 가드가 거짓을 말하면
 *     사람이 가드를 끄게 되므로, 거짓 경보는 못 잡는 것보다 나쁠 수 있다.
 *
 * 검사(실패하면 그 줄을 적는다):
 *   ① 표 구조 — 머리글과 열 수가 다른 행(셀이 하나 어긋나면 상태·승인 칸이 옆으로 밀려 **다른 뜻**이 된다)
 *   ② 상태 칸 — 머리말이 정의한 기호(✅ 🔧 ◐ ✗ 🔒 ⛔)로 시작한다
 *   ③ 상태 칸의 묶음 번호 — 로드맵에 `- [x] NNN` 으로 실재한다(없는 번호를 근거로 적지 않는다)
 *   ④ 위치 칸의 파일 — 백틱으로 적은 경로가 실재한다. **위치 칸만** 본다: 개선 방법 칸의 경로는
 *      아직 없는 **제안**이다(`analytics/rfm.ts` 처럼). 그 둘을 섞으면 가드가 거짓 경보를 낸다.
 *   ⑤ 완료 기준 칸 — `npm run X` 는 package.json 에 있고, `*.spec.ts` 는 e2e 에 있다
 *   ⑥ "서버 자동 테스트 0건" 류 — 테스트 파일이 있는데 0건이라고 적지 않는다
 *      (정확한 개수는 러너가 세는 수를 쓴다 — 이 검사는 **0 과 0 아님**만 본다)
 *   ⑦ 우선순위 요약(8절)의 항목 코드 — 표에 실재한다(행을 지우거나 이름을 바꾼 뒤 요약만 남으면 유령 계획이다)
 *   ⑨ **"✅ 가 아닌 줄은 N개" 주장 ↔ 표에서 센 수**(395, 388~392 리뷰 H-1) — 388 이 오너 승인
 *      대기열 머리에 "네 개" 라고 적었는데 실제는 **22개**였다(`[A-D]-` 접두만 세고 R·P·M·Q 행을
 *      빼먹었다. 넷은 그 부분집합이다). 같은 파일의 지난 절은 "23개" 라고 적고 있어 자기 모순이기도
 *      했다. 오너가 월요일에 결정하려고 여는 **첫 문단의 수**이므로 기계가 센다.
 *   ⑩ **9절 공수 산수**(412, 406~408 리뷰 L-6) — 9-2 표의 산정 수 합 ↔ 9-2 선언, 9-1+9-2 ↔ 전체 합,
 *      9-3 표의 행 합 ↔ 전체 합. 405 가 두 번 어긋나고 406 이 손으로 맞춘 수다(오너가 일정을 읽는다).
 *   ⑧ **✅ 행의 완료 기준은 확인 가능한 것을 가리킨다**(343, 344 에서 '—' 면제 제거) — 스펙 파일 이름·
 *      `lib-units`·npm 명령 중 하나가 있어야 한다. "스펙"·"E2E" 라고만 적힌 칸이나 **비운 칸**은 ✅ 가
 *      맞는지 되짚을 길이 없다(처음 돌렸을 때 15행, 비운 칸 3행은 344 에서 드러났다).
 *
 * `--selftest` 는 아래 덫으로 검사가 정말 무는지 본다(게이트에서 본검사와 함께 돈다).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAP = 'docs/GLOBAL-CRM-GAP-ANALYSIS.md';
const ROADMAP = 'docs/COMMERCIALIZATION-ROADMAP-2026-11-17.md';
const STATUS_MARKS = ['✅', '🔧', '◐', '✗', '🔒', '⛔'];
/** 백틱 안 경로를 찾을 때 붙여 볼 디렉터리 — 표는 파일 이름만 적는 자리가 많다 */
const DIRS = ['', 'src/lib/', 'src/lib/ai/', 'src/components/', 'e2e/', 'scripts/', 'docs/', 'server/src/'];

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/**
 * 표의 한 줄을 셀 배열로 — 양끝의 빈 칸은 버린다.
 * `\|` 는 **칸을 나누지 않는다**(표 안에 파이프를 쓰려면 그렇게 적는다 — `data \| jsonb`).
 * 처음 짰을 때 그냥 `split('|')` 로 세어 302 가 적은 `data \|\| jsonb` 행을 "칸이 2개 밀렸다" 고 보고했다.
 */
function cells(line) {
  const parts = line.split(/(?<!\\)\|/);
  if (parts.length < 3) return null;
  return parts.slice(1, -1).map(c => c.trim().replace(/\\\|/g, '|'));
}

/** 표를 머리글 기준으로 묶는다 */
function tablesOf(text) {
  const tables = [];
  const lines = text.split(/\r?\n/);
  let current = null;
  let inFence = false; // 311(303~308 리뷰 L-1): 펜스 안의 예시 표를 진짜 표로 세어 거짓 경보가 났다
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) { inFence = !inFence; current = null; continue; }
    if (inFence) continue;
    if (!line.trim().startsWith('|')) { current = null; continue; }
    const row = cells(line);
    if (!row) { current = null; continue; }
    if (row.every(c => /^-{3,}$/.test(c))) continue; // 구분 줄
    if (!current) {
      current = { header: row, rows: [], headerLine: i + 1 };
      tables.push(current);
      continue;
    }
    current.rows.push({ cells: row, line: i + 1 });
  }
  return tables;
}

const pathsIn = cell => [...cell.matchAll(/`([A-Za-z0-9_@./-]+\.(?:ts|tsx|mjs|cjs|js|md|json))`/g)].map(m => m[1]);
const exists = p => DIRS.some(d => fs.existsSync(path.join(ROOT, d + p)));

/**
 * 이 완료 기준이 **사람이 돌려 볼 수 있는 것**을 가리키는가 (343)
 * — e2e 스펙 파일 이름(실재해야 한다) · lib-units · npm 명령 중 하나.
 */
function verifiable(done, specExists) {
  if (/lib-units|test:outbox|test:server|npm run [a-z:-]+/.test(done)) return true;
  for (const m of done.matchAll(/([a-z0-9-]+)\.spec(?:\.ts)?/g)) if (specExists(`${m[1]}.spec.ts`)) return true;
  // 343: `cancel-reason(사유 칩…)` 처럼 괄호가 바로 붙은 이름도 **그 파일이 실재할 때만** 인정한다
  for (const m of done.matchAll(/([a-z0-9-]{3,})\s*\(/g)) if (specExists(`${m[1]}.spec.ts`)) return true;
  // `sales 스펙`·`month-view 스펙` 처럼 확장자 없이 적은 자리도 파일이 실재하면 인정한다
  for (const m of done.matchAll(/([a-z0-9-]{3,})\s*(?:스펙|spec)/gi)) if (specExists(`${m[1]}.spec.ts`)) return true;
  return false;
}

/**
 * ⑨ 가 보는 글에서 **펜스·인라인 코드를 공백으로** — 거기 적힌 수는 과거 인용이지 지금 주장이 아니다
 * (398, 393~396 리뷰 M-3: 코드로 인용한 옛 수에 거짓 경보가 났다).
 * 자리를 지키려고 **같은 길이의 공백**으로 바꾼다(앞을 되읽는 과거 표시 검사가 밀리지 않게).
 * 한계: 진짜 주장을 코드로 감싸 적으면 ⑨ 가 비켜 간다 — 목록은 끝이 없다(378 의 교훈).
 */
/**
 * 펜스 줄과 그 안의 줄을 **같은 길이의 공백**으로 — 자리(인덱스)를 지키며 가린다.
 * 414(410~413 리뷰 L-2): ⑦ 는 펜스를 가리지 않아 8절 본문의 예시 제목(```markdown ## 9. …```)이
 *      절을 끊었고, 그 뒤의 유령 항목을 한 개도 보지 않았다(리뷰가 실측).
 */
function blankFences(md) {
  const out = [];
  let fence = null; // { ch, len }
  for (const line of md.split(String.fromCharCode(10))) {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (m) {
      const ch = m[1][0], len = m[1].length;
      if (fence === null) fence = { ch, len };
      else if (ch === fence.ch && len >= fence.len) fence = null;
      out.push(' '.repeat(line.length));
      continue;
    }
    out.push(fence === null ? line : ' '.repeat(line.length));
  }
  return out.join(String.fromCharCode(10));
}

/**
 * 절 본문 — 제목 `head` 부터 **그 절의 하위가 아닌 다음 제목** 앞까지. 없으면 null.
 * 384·405·406·413 이 ⑦ 에서 네 번 고친 자르기인데, 412 가 ⑩ 을 새로 넣으면서 `slice(at9)`
 * **문서 끝까지** 로 같은 결함을 되살렸다(410~413 리뷰 H-2: 10절의 표 행이 9절 합에 섞여 거짓
 * 경보가 났다). 한 자를 두 검사가 함께 쓰게 모은다 — 다음에 고칠 자리가 하나다.
 * `num` 은 그 절의 번호(`8`·`9`·`9-2`)이고, **그 번호로 시작하는 하위 제목은 끊지 않는다**
 * (`### 8-1.` 은 8절 안, `### 9-2.` 는 9절 안).
 * 한계: setext 제목(`9. 공수` + 밑줄 `---`)은 끊지 못한다 — 이 문서는 `#` 제목만 쓴다(378).
 *   같은 한계로 **7단 이상**(`####### 9.`, 마크다운에서는 제목이 아니다)과 **제목 앞의 BOM**도
 *   끊지 못한다 — 둘 다 이 문서에 없는 모양이다(410~413 리뷰 L-3). 목록은 끝이 없다(378).
 */
function sectionBody(md, head, num) {
  const at = md.indexOf(head);
  if (at < 0) return null;
  const cut = new RegExp('^#{2,6}(?!#)[ \\t]*(?=\\S)(?!' + num + '[-.\\s])', 'm');
  return blankFences(md).slice(at).split(cut)[0];
}

function hiddenForClaims(md) {
  // 414: 펜스 셈은 `blankFences` 한 벌만 둔다 — 여기 있던 같은 걸음을 지웠다.
  return blankFences(md).split(String.fromCharCode(10))
    .map(l => l.replace(/`[^`\n]*`/g, s => ' '.repeat(s.length))).join(String.fromCharCode(10));
}

/**
 * 그 자리가 "과거다" 라고 밝힌 자리인지 — **주장 바로 앞**에 당시/그때가 있을 때만 과거다.
 * 398(393~396 리뷰 L-6): 전에는 **앞 30자 아무 데나** 당시가 있으면 면제해서 `check:docs` 의
 * markedPast(앞 24자, 바로 앞) 와 기준이 달랐다 — 같은 문서를 두 가드가 다르게 읽으면 어느 쪽도 못 믿는다.
 */
function pastMark(text, at) {
  // 400(397~399 리뷰 L-4): `그때` 를 빼서 `check-docs-claims.mjs` 의 markedPast 와 **글자까지 같게** 한다
  //      — 398 은 "같은 기준" 이라고 적었지만 이 쪽만 `그때` 를 과거로 보고 있었다.
  const before = text.slice(Math.max(0, at - 24), at);
  return /당시[\s)\]—–\-:,·*]*$|당시\s*\([^)]*\)[\s—–\-:,·*]*$|당시 기준[\s—–\-:,·*]*$/.test(before);
}

/**
 * ⑩ **9절 공수 산수** — 손으로 맞춘 네 수가 서로 맞는지 (412, 406~408 리뷰 L-6)
 *
 * 왜: 405 가 이 수를 처음 적을 때 **두 번 어긋났고**(9-1 합계가 열거와 불일치, Q-5 제외 환산이
 *     자기 규칙으로 재현되지 않음), 406 이 **손으로** 맞췄다. 이 저장소는 리뷰에서 나온 결함마다
 *     덫을 박아 왔는데 이 자리만 예외여서, 다음 묶음이 표의 작업량 칸 하나만 고쳐도 조용히 다시
 *     어긋난다. 오너가 일정을 읽는 수이므로 기계가 다시 센다.
 *
 * 세는 법: 9-2 표의 산정 수를 더해 9-2 선언과, 9-3 표의 "N단위" 를 더해 전체 선언과, 그리고
 * 9-1 + 9-2 가 전체와 같은지 본다. `8+` 처럼 `+` 가 붙은 수는 **그 수 그대로** 센다(Q-5).
 */
/**
 * 묶음 하나가 실제로 몇 분이었나 — **커밋 시각**으로 잰다 (416).
 *
 * 로드맵 묶음 줄의 `커밋 <hash>` 를 읽어 **번호가 이어지는 쌍의 커밋 시각 차이**를 그 묶음의
 * 시간으로 본다(구현 + 스펙 + 게이트 + 기록이 다 들어간 값이다). 3시간을 넘는 간격은 묶음 시간이
 * 아니라 **세션 사이의 쉬는 시간**이라 뺀다. `src`·`e2e`·`server`·`electron`·`android`·`ios` 를
 * 고친 묶음만 **구현 묶음**으로 센다.
 *
 * 얕은 복제에는 그 커밋이 없다 — 그때는 `{ kind: 'too-few' }` 를 돌려주고
 * ⑪ 이 **찍기만** 한다(환경 차이는 찍고, 기록 문제만 신고한다). 못 잰 이유는 `no-git`·`no-hashes`·
 * `too-few` 로 나눠 돌려주고, 그중 `no-hashes` 만 **기록 문제**라 신고한다(418).
 *
 * 420(417~419 리뷰 M-1): 416 이 적은 이 머리말이 **두 가지로 거짓**이었다 — ㉠ 이 저장소 `client-ci` 는
 * `fetch-depth: 0` 이라 **CI 에서도 실제로 잰다**(얕은 복제는 이 저장소 CI 가 아니다) ㉡ 418 이 반환을
 * `{kind}` 로 바꾼 뒤에도 `null` 이라고 적혀 있었다. 418 은 70줄 아래 보고 지점에만 고침을 적어,
 * **한 파일 안에서 두 주석이 정면으로 충돌**했다.
 */
// 418(414~416 리뷰 H-3): 416 은 세 가지 전혀 다른 고장(git 못 돌림 · 해시 0개 · 표본 적음)을
//      **글자까지 같은 한 문장**으로 말하고, 측정 함수 자체에는 덫이 **0개**였다(리뷰가 변이로
//      실측: 바닥을 100000 으로 올려도 selftest 통과). 414 가 ⑦ 에서 고친 "조용한 잠" 을 416 이
//      새 검사에 다시 만든 것이다. **이유를 나눠 돌려주고**, git 호출을 주입해 덫을 박는다.
function gitLogOnce() {
  // 425(417~419 리뷰 H-3): `--numstat` 으로 바꿔 **추가 줄**까지 읽는다 — 오너의 계획 수가 나오는
  //      "큰 묶음"(추가 300줄 이상) 행을 기계가 겨루려면 그 수가 필요하다.
  return execFileSync('git', ['log', '--numstat', '--format=%x01%H %ct'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}
function measureBatchMinutes(roadmap, gitLog = gitLogOnce) {
  let out;
  try {
    out = gitLog();
  } catch { return { kind: 'no-git' }; }
  const time = new Map(), impl = new Map(), addedOf = new Map();
  for (const chunk of out.split(String.fromCharCode(1)).slice(1)) {
    const nl = chunk.indexOf(String.fromCharCode(10));
    const head = (nl < 0 ? chunk : chunk.slice(0, nl)).trim().split(/\s+/);
    if (head.length < 2) continue;
    const rows = (nl < 0 ? [] : chunk.slice(nl + 1).split(String.fromCharCode(10))).filter(Boolean);
    // `--numstat` 의 줄은 `추가\t삭제\t경로` 다(이진 파일은 `-`). **추가만** 센다 — 삭제는 지우는
    //      일이고 크기의 대리로는 추가가 맞다(425, 그 규칙을 9-4 에도 글자로 적었다).
    const files = [];
    let added = 0;
    for (const r of rows) {
      const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(r);
      if (!m) continue;
      if (m[1] !== '-') added += Number(m[1]);
      files.push(m[3]);
    }
    time.set(head[0], Number(head[1]) * 1000);
    impl.set(head[0], files.some(f => /^(src|e2e|server|electron|android|ios)\//.test(f)));
    addedOf.set(head[0], added);
  }
  const short = new Map();
  for (const sha of time.keys()) short.set(sha.slice(0, 7), sha);
  const rows = [];
  for (const line of roadmap.split(/\r?\n/)) {
    const m = /^- \[x\] (\d+) — /.exec(line);
    if (!m) continue;
    const h = /커밋 ([0-9a-f]{7,40})\b/.exec(line);
    if (!h) continue;
    const full = short.get(h[1].slice(0, 7));
    if (full) rows.push({ n: Number(m[1]), sha: full });
  }
  if (rows.length === 0) return { kind: 'no-hashes' };
  rows.sort((a, b) => a.n - b.n);
  const mins = [];
  const bigMins = []; // 425: 추가 300줄 이상 — 오너의 계획 수가 이 참조류에서 나온다
  let pairs = 0, recMins = 0;
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1], cur = rows[i];
    if (cur.n !== prev.n + 1) continue;
    pairs += 1;
    const min = (time.get(cur.sha) - time.get(prev.sha)) / 60000;
    if (min <= 0 || min > 180) continue;
    if (!impl.get(cur.sha)) { recMins += 1; continue; }
    mins.push(min);
    if ((addedOf.get(cur.sha) ?? 0) >= 300) bigMins.push(min);
  }
  if (mins.length < 30) return { kind: 'too-few', n: mins.length }; // 표본이 적으면 "쟀다" 고 말할 수 없다
  mins.sort((a, b) => a - b);
  bigMins.sort((a, b) => a - b);
  const pick = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(arr.length * p))];
  const q = p => pick(mins, p);
  return {
    kind: 'ok',
    n: mins.length,
    median: Math.round(q(0.5)),
    p90: Math.round(q(0.9)),
    max: Math.round(mins[mins.length - 1]), // 427(리뷰 L-2)
    pairs,
    rec: recMins,
    // 425: 큰 묶음은 표본이 작아 **없을 수도** 있다 — 그때는 null 로 두고 ⑪ 이 찍기만 한다
    q3: Math.round(q(0.75)), // 438: 9-4 표의 3사분 칸도 찍는다(겨루지는 않는다 — 표의 as-of 수다)
    big: bigMins.length === 0 ? null : { n: bigMins.length, median: Math.round(pick(bigMins, 0.5)), p90: Math.round(pick(bigMins, 0.9)), max: Math.round(bigMins[bigMins.length - 1]) },
  };
}

/**
 * ⑪ 9-4 가 적은 "구현 묶음 중앙 N분·9할 N분" 을 실측과 대조한다 (416).
 *
 * 왜: 9절의 **시간·영업일 전부가** 1단위가 몇 분인가에 걸려 있는데, 405~415 는 그 값을 "1~2시간"
 * 이라고 **손으로** 적고 있었다. 416 에서 커밋 시각으로 재니 구현 묶음 **중앙 32분**이었다 —
 * 오너에게 **합계로 1.9~2.5배** 비관적인 답이 가 있었다(420 정정: 416 은 이 자리를 "2~4배" 로
 * 적었다 — 그 수는 옛 상한을 새 하한으로 나눌 때만 나온다). 사람이 적은 수에 기계를 붙인다(412).
 * 허용 오차는 **8분**이다 — 묶음이 쌓이면 중앙값은 천천히 움직이므로 그보다 벌어지면 낡은 것이다.
 */
// 419(414~416 리뷰 M-2): 이 8분이 **영업일로 얼마인지** 적어 둔다 — 52단위 × 8분 ÷ 60 × 1.33 ÷ 6시간
//      = 약 **1.5 영업일**이다. 즉 9-4 가 "중앙 33분" 이라고 적은 동안 참값이 25~41분일 수 있고,
//      오너가 읽는 영업일은 그만큼 흔들린다. 좁히려면 묶음마다 9-4 를 다시 적어야 하므로(기록 비용),
//      **대신 "언제 잰 수인가" 를 요구**한다(398 규칙).
const UNIT_TOL = 8;
function unitClaimProblems(gap, measured, log) {
  const out = [];
  const sec = sectionBody(gap, '### 9-4.', '9-4');
  if (sec === null) {
    out.push(`${GAP}: 단위 실측 절(\`### 9-4.\`)을 찾지 못했다 — ⑪ 이 1단위가 몇 분인지 대조하지 않는다(제목을 바꿨는가?, 416)`);
    return out;
  }
  // 419(398 규칙): 이 수는 묶음이 쌓이면 움직인다 — **언제 잰 수인지**를 글자로 요구한다.
  //      398 이 "언제 잰 수인지 함께 적는다" 를 세운 뒤에도 416 은 9-4 에 그 날짜를 적지 않았고,
  //      리뷰가 "같은 푸시 안에서 이미 낡았다" 를 세 수에서 찾았다(M-1).
  // 422(리뷰 M-3): 419 의 이 검사는 **존재 검사**일 뿐이어서 `2020-01-01 … 기준` 도, 측정과 무관한
  //      날짜 문장도 통과했다. 날짜를 **읽어서** ㉠ 앞날이 아닌지 ㉡ 너무 낡지 않았는지(90일) 본다.
  const asOf = /(\d{4}-\d{2}-\d{2})[^\n]{0,60}기준/.exec(sec);
  if (!asOf) {
    out.push(`${GAP}: 9-4 에 **언제 잰 수인지**가 없다(YYYY-MM-DD … 기준 꼴) — 이 수는 묶음이 쌓이면 움직인다(398 규칙, 419)`);
  } else {
    const days = (Date.now() - Date.parse(asOf[1] + "T00:00:00")) / 86400000;
    if (days < -1) out.push(`${GAP}: 9-4 의 잰 시각 ${asOf[1]} 이 **앞날**이다 — 아직 오지 않은 시각으로 잰 수를 적을 수 없다(422)`);
    else if (days > 90) out.push(`${GAP}: 9-4 의 잰 시각 ${asOf[1]} 이 **${Math.round(days)}일 전**이다 — 1단위가 몇 분인지 다시 재서 9-4 를 고치세요(90일 상한, 422)`);
  }
  const mid = /구현 묶음 중앙 \*\*(\d+)분\*\*/.exec(sec);
  const p90 = /9할 \*\*(\d+)분\*\*/.exec(sec);
  if (!mid || !p90) {
    out.push(`${GAP}: 9-4 에서 "구현 묶음 중앙 **N분**" 또는 "9할 **N분**" 을 읽지 못했다 — ⑪ 이 아무것도 대조하지 않는다(416)`);
    return out;
  }
  // 418(리뷰 H-3): 못 잰 이유를 나눠 적는다. **CI 는 `fetch-depth: 0` 이라 실제로 재고 있다**
  //      (리뷰가 워크플로를 읽어 확인) — 그러므로 "CI 라서 못 잰다" 는 면제는 이 저장소에 없다.
  if (!measured || measured.kind !== 'ok') {
    const why = !measured ? '호출부가 측정을 넘기지 않았다' : {
      'no-git': 'git 을 돌릴 수 없었다(이 작업 트리에 git 이 없는가?)',
      'no-hashes': '로드맵에서 `커밋 <hash>` 를 한 개도 읽지 못했다',
    }[measured.kind] ?? `구현 묶음 표본이 ${measured.n}개뿐이다(30개 미만 — 얕은 복제인가?)`;
    log(`⑪ 단위 실측 — **재지 못했다**: ${why} · 적힌 수 중앙 ${mid[1]}분 · 9할 ${p90[1]}분`);
    if (measured?.kind === 'no-hashes') {
      out.push(`${GAP}: 묶음 줄의 커밋 해시를 한 개도 읽지 못해 ⑪ 이 1단위를 재지 못했다 — 9절의 시간·영업일이 그 수에 걸려 있다(418)`);
    }
    return out;
  }
  // 425(417~419 리뷰 H-3): 오너의 **계획 수**(8~12 영업일)는 "큰 묶음" 행에서 나오는데 419 는 그
  //      행을 기계에 걸지 않았다 — 손으로 적은 수가 계획을 정하고 있었다. 그 행도 겨룬다.
  const big = /큰 묶음\([^)]*\)은 \*\*(\d+)개\*\* · 중앙 \*\*(\d+)분\*\* · 9할 \*\*(\d+)분\*\*/.exec(sec);
  const bigSaid = big ? { n: Number(big[1]), median: Number(big[2]), p90: Number(big[3]) } : null;
  log(`⑪ 단위 실측 — 구현 묶음 ${measured.n}개(쌍 ${measured.pairs ?? "?"} 중 기록·가드 ${measured.rec ?? "?"}) · 중앙 ${measured.median}분(적힘 ${mid[1]}) · 9할 ${measured.p90}분(적힘 ${p90[1]}) · 3사분 ${measured.q3}분 · 최대 ${measured.max}분 · 큰 묶음 ${measured.big ? `${measured.big.n}개 · 중앙 ${measured.big.median}분 · 9할 ${measured.big.p90}분` : "없음"}(적힘 ${bigSaid ? `${bigSaid.n}개 · ${bigSaid.median}분 · ${bigSaid.p90}분` : "없음"})`);
  if (!bigSaid) {
    out.push(`${GAP}: 9-4 에서 **큰 묶음** 수를 읽지 못했다 — 오너의 계획 수가 그 행에서 나오므로 "큰 묶음(추가 300줄 이상)은 **N개** · 중앙 **N분** · 9할 **N분**" 꼴로 적으세요(425)`);
  } else if (measured.big) {
    // 427(420~425 리뷰 M-1): 425 는 "개수·중앙·9할을 대조한다" 고 적었는데 **개수는 로그에만** 있었다.
    //      표본 수는 큰 묶음이 생길 때마다 **늘기만** 하므로 ±3 을 허용하고, 그보다 벌어지면 신고한다
    //      (그 폭을 넘으면 9-4 의 표가 다른 표본을 말하는 것이다).
    if (Math.abs(measured.big.n - bigSaid.n) > 3) {
      out.push(`${GAP}: 9-4 가 큰 묶음 **${bigSaid.n}개** 라고 적었는데 다시 세면 **${measured.big.n}개**다 — 표가 다른 표본을 말한다(허용 ±3, 427)`);
    }
    if (Math.abs(measured.big.median - bigSaid.median) > UNIT_TOL) {
      out.push(`${GAP}: 9-4 가 큰 묶음 중앙 **${bigSaid.median}분** 이라고 적었는데 다시 재면 **${measured.big.median}분**이다(${measured.big.n}개) — **계획 수가 이 수에서 나온다**(425)`);
    }
    if (Math.abs(measured.big.p90 - bigSaid.p90) > UNIT_TOL) {
      out.push(`${GAP}: 9-4 가 큰 묶음 9할 **${bigSaid.p90}분** 이라고 적었는데 다시 재면 **${measured.big.p90}분**이다(${measured.big.n}개) — 계획 수의 상한이 이 수다(425)`);
    }
  }
  // 438(427~430 리뷰 L-3): **구현 묶음 개수**를 기계가 보지 않았다(427 의 ±3 은 큰 묶음 행만) —
  //      9-4 가 "84개" 라고 적은 사이 실측은 86개가 됐다. 표본은 묶음이 쌓이면 **늘기만** 하므로
  //      ±5 를 허용하고, 그보다 벌어지면 표가 다른 표본을 말하는 것이라 신고한다.
  const nSaid = /\*\*구현 묶음 (\d+)개\*\*/.exec(sec);
  if (!nSaid) {
    out.push(`${GAP}: 9-4 에 "**구현 묶음 N개**" 가 없다 — ⑪ 이 표본 크기를 대조하지 않는다(438)`);
  } else if (Math.abs(measured.n - Number(nSaid[1])) > 5) {
    out.push(`${GAP}: 9-4 가 구현 묶음 **${nSaid[1]}개** 라고 적었는데 다시 세면 **${measured.n}개**다 — 표가 다른 표본을 말한다(허용 ±5, 438)`);
  }
  // 438(리뷰 L-2): 427 이 `max` 를 재게 했지만 **본검사가 문서와 겨루지 않았다**(selftest 전용이었다).
  //      9-4 의 `최대` 칸이 무방비였다 — 그 칸도 겨룬다.
  const maxSaid = /최대 \*\*(\d+)분\*\*/.exec(sec);
  if (!maxSaid) {
    out.push(`${GAP}: 9-4 에 "최대 **N분**" 이 없다 — ⑪ 이 최대값을 재 두고도 겨루지 않는다(438)`);
  } else if (Math.abs(measured.max - Number(maxSaid[1])) > UNIT_TOL) {
    out.push(`${GAP}: 9-4 가 최대 **${maxSaid[1]}분** 이라고 적었는데 다시 재면 **${measured.max}분**이다 — 표의 최대 칸이 낡았다(438)`);
  }
  if (Math.abs(measured.median - Number(mid[1])) > UNIT_TOL) {
    out.push(`${GAP}: 9-4 가 "구현 묶음 중앙 **${mid[1]}분**" 이라고 적었는데 커밋 시각으로 다시 재면 **${measured.median}분**이다(${measured.n}개) — 9절의 시간·영업일이 이 수에 걸려 있다(416)`);
  }
  if (Math.abs(measured.p90 - Number(p90[1])) > UNIT_TOL) {
    out.push(`${GAP}: 9-4 가 "9할 **${p90[1]}분**" 이라고 적었는데 다시 재면 **${measured.p90}분**이다(${measured.n}개) — 윗값이 영업일 상한을 정한다(416)`);
  }
  return out;
}

function effortSumProblems(gap) {
  const out = [];
  // 414(410~413 리뷰 H-2): 412 는 `gap.slice(at9)` 로 **문서 끝까지** 보면서 "9절" 이라고 적었고,
  //      9절이 사라지면 `return out` 으로 **조용히** 통과하면서 "있다가 사라지면 ⑪ 이 말한다" 라는
  //      주석을 달았다 — **⑪ 은 이 파일에 없다**(리뷰가 grep 으로 확인). 둘 다 고친다:
  //      ① 절 자르기를 ⑦ 와 같은 `sectionBody` 로, ② 9절이 없으면 **신고**로.
  const sec = sectionBody(gap, '## 9.', '9');
  if (sec === null) {
    out.push(`${GAP}: 공수 산정 절(\`## 9.\`)을 찾지 못했다 — ⑩ 이 공수 산수를 한 번도 대조하지 않는다(제목을 바꿨는가?, 414)`);
    return out;
  }
  const num = s2 => { const m = /\*\*(\d+)\+?\*\*/.exec(s2); return m ? Number(m[1]) : null; };
  const decl = re => { const m = re.exec(sec); return m ? Number(m[1]) : null; };
  // 414(리뷰 L-4): 선언을 아무 줄에서나 읽어, 9절 안에 닮은 문장이 한 줄 생기면 엉뚱한 수를
  //      선언으로 집었다. **하위 절 제목 줄**(`### 9-1. … 합 **22단위**`)에서만 읽는다.
  const d91 = decl(/^#{2,6}[ \t]*9-1\.[^\n]*합 \*\*(\d+)단위\*\*/m);
  const d92 = decl(/^#{2,6}[ \t]*9-2\.[^\n]*합 \*\*(\d+)단위\*\*/m);
  const dTotal = decl(/합 \*\*(\d+)단위 \+ 되돌림/);
  // 9-2 표: `| A-2 | 이름 | **2** | 근거 |`
  // 414(리뷰 L-5): 두 표를 **같은 9절 전체**에서 훑어, 9-2 에 코드 없는 소계 행 한 줄이 생기면
  //      그 수가 9-3 합에 섞였다(거짓 경보). 각자의 하위 절에서만 센다.
  const sec92 = sectionBody(gap, '### 9-2.', '9-2') ?? sec;
  const sec93 = sectionBody(gap, '### 9-3.', '9-3') ?? sec;
  let sum92 = 0, rows92 = 0;
  for (const line of sec92.split(/\r?\n/)) {
    const m = /^\|\s*([A-Z]-\d+)\s*\|[^|]*\|([^|]*)\|/.exec(line);
    if (!m) continue;
    const v = num(m[2]);
    if (v === null) continue;
    sum92 += v; rows92 += 1;
  }
  // 9-3 표: 마지막 칸이 `**24단위**`
  let sum93 = 0, rows93 = 0;
  for (const line of sec93.split(/\r?\n/)) {
    if (!/^\|/.test(line) || /^\|\s*[A-Z]-\d+/.test(line)) continue;
    const m = /\*\*(\d+)단위\*\*/.exec(line);
    if (!m) continue;
    sum93 += Number(m[1]); rows93 += 1;
  }
  if (d91 === null || d92 === null || dTotal === null) {
    out.push(`${GAP}: 9절의 공수 선언(9-1 합·9-2 합·전체 합)을 한 개 이상 읽지 못했다 — ⑩ 이 아무것도 대조하지 않는다(412)`);
    return out;
  }
  if (rows92 === 0 || rows93 === 0) {
    out.push(`${GAP}: 9절의 표(9-2 ${rows92}행 · 9-3 ${rows93}행)를 읽지 못했다 — ⑩ 이 아무것도 더하지 않는다(412)`);
    return out;
  }
  if (sum92 !== d92) out.push(`${GAP}: 9-2 가 "산정 합 **${d92}단위**" 라고 적었는데 그 표의 수를 더하면 **${sum92}** 이다(${rows92}행) — 손으로 적지 말고 더한 값을 적으세요(412)`);
  if (d91 + d92 !== dTotal) out.push(`${GAP}: 전체 합이 "**${dTotal}단위**" 인데 9-1(${d91}) + 9-2(${d92}) = **${d91 + d92}** 다 — 세 수가 서로 맞지 않는다(412)`);
  if (sum93 !== dTotal) out.push(`${GAP}: 9-3 표의 행을 더하면 **${sum93}단위**(${rows93}행)인데 전체 합은 **${dTotal}단위** 다 — 어느 줄이 어느 행에도 없는지 보세요(405 에서 세 줄이 빠져 있었다, 412)`);
  out.total = dTotal;
  return out;
}
function checkGap({ gap, roadmap, pkg, hasServerTests, specExists, scriptExists, fileExists, claimDocs = [], batchMinutes = null, log = () => {} }) {
  const problems = [];
  const tables = tablesOf(gap);
  const codes = new Set();

  for (const table of tables) {
    const iStatus = table.header.indexOf('상태');
    const iWhere = table.header.indexOf('위치');
    const iDone = table.header.indexOf('완료 기준');
    const iCode = table.header.indexOf('#');
    for (const { cells: row, line } of table.rows) {
      if (row.length !== table.header.length) {
        problems.push(`${GAP}:${line} 열이 ${row.length}개다(머리글 ${table.header.length}개) — 칸이 밀리면 상태·승인이 다른 뜻이 된다`);
        continue;
      }
      if (iCode >= 0 && /^[A-Z]-\d+$/.test(row[iCode])) codes.add(row[iCode]);

      // ⑧ ✅ 행의 완료 기준은 확인 가능한 것을 가리켜야 한다 (343, 344 에서 '—' 면제 제거)
      // 347(344~346 리뷰 L-4): **완료 기준 열이 아예 없는 표**의 ✅ 행은 조용히 빠져 있었다 —
      // 344 가 "빈 칸 면제" 라는 조용한 구멍을 막은 묶음이었으니 이 구멍도 같이 막는다.
      if (iStatus >= 0 && iDone < 0 && row[iStatus].startsWith('✅')) {
        problems.push(`${GAP}:${line} ${row[iCode] || ''} 가 ✅ 인데 이 표에는 "완료 기준" 열이 없다 — 되짚을 길이 없다. 열을 더하거나 그 행을 완료 기준이 있는 표로 옮기세요`);
      }
      if (iStatus >= 0 && iDone >= 0 && row[iStatus].startsWith('✅')) {
        const done = row[iDone];
        // 344(리뷰 M-4): 전에는 '—' 를 면제했는데, 그것이 **가장 되짚을 수 없는 모양**이다.
        // 343 이 "이름이 아예 없는 칸은 늘 통과였다" 를 고쳤다고 적었으면서 빈 칸을 넘기고 있었다(✅ 3행).
        if (!verifiable(done, specExists)) {
          const what = done && done !== '—' ? `"${done.slice(0, 24)}" 뿐이다` : '비어 있다';
          problems.push(`${GAP}:${line} ${row[iCode] || ''} 의 완료 기준이 ${what} — ✅ 를 되짚을 수 없다. 스펙 파일 이름·lib-units·npm 명령 중 하나를 적으세요`);
        }
      }

      if (iStatus >= 0) {
        const status = row[iStatus];
        if (!STATUS_MARKS.some(m => status.startsWith(m))) {
          problems.push(`${GAP}:${line} 상태 칸이 "${status.slice(0, 20)}" 로 시작한다 — 머리말이 정의한 기호(${STATUS_MARKS.join(' ')}) 중 하나로 시작해야 한다`);
        }
        // 311(리뷰 L-2): 상태 칸의 세 자리 숫자를 **전부** 묶음 번호로 봐서 `409`(HTTP)·`080`(수신거부
        // 번호)·`500행` 같은 값이 들어가면 거짓 경보가 났다 — 뒤에 단위가 붙은 숫자는 묶음이 아니다.
        const statusNos = [...status.matchAll(/\b(\d{3})\b(\s*(?:행|건|개|번|자|%|원|초|분|시간|칸))?/g)]
          .filter(m => !m[2]).map(m => m[1]);
        for (const no of statusNos) {
          if (!new RegExp(`^- \\[x\\] ${no} `, 'm').test(roadmap)) {
            problems.push(`${GAP}:${line} 상태 칸이 묶음 ${no} 를 근거로 적었는데 로드맵에 그 묶음이 없다`);
          }
        }
      }

      if (iWhere >= 0) {
        for (const p of pathsIn(row[iWhere])) {
          if (!fileExists(p)) problems.push(`${GAP}:${line} 위치 칸의 \`${p}\` 가 없다 — 옮겼거나 지웠으면 표도 같이 고쳐야 한다`);
        }
      }

      if (iDone >= 0) {
        for (const m of row[iDone].matchAll(/npm run ([a-z0-9:-]+)/g)) {
          if (!scriptExists(m[1])) problems.push(`${GAP}:${line} 완료 기준의 \`npm run ${m[1]}\` 가 package.json 에 없다`);
        }
        for (const m of row[iDone].matchAll(/([A-Za-z0-9_-]+)\.spec\.ts/g)) {
          if (!specExists(`${m[1]}.spec.ts`)) problems.push(`${GAP}:${line} 완료 기준의 \`${m[0]}\` 가 e2e 에 없다`);
        }
      }
    }
  }

  // ⑨ "✅ 가 아닌 줄은 N개" 주장 ↔ 표에서 센 수 (395, 388~392 리뷰 H-1)
  {
    let notDone = 0;
    for (const table of tables) {
      const iStatus = table.header.indexOf('상태');
      if (iStatus < 0) continue;
      for (const { cells: row } of table.rows) {
        if (row.length !== table.header.length) continue;
        if (!row[iStatus].startsWith('✅')) notDone += 1;
      }
    }
    // 395: **한글 수사**도 읽는다 — 388 이 적은 모양이 "네 개" 였다. 숫자만 보면 그 자리를 못 잡는다.
    // 398(393~396 리뷰 M-2): 열까지만 알아서 **"스물두 개" 를 못 읽었다**(지금 실측이 바로 22다).
    //      손으로 적는 대신 열·스물·서른·마흔에 한~아홉을 **붙여서 만든다**.
    const ONES = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
    const TENS = { 열: 10, 스물: 20, 서른: 30, 마흔: 40 };
    const HANGUL_NUM = { ...ONES, ...TENS };
    for (const [tn, tv] of Object.entries(TENS)) for (const [on, ov] of Object.entries(ONES)) HANGUL_NUM[tn + on] = tv + ov;
    // 긴 것부터 늘어놓는다 — `스물` 이 먼저 걸리면 `스물두` 를 2 로 읽는다
    const NUM = ['\\d+', ...Object.keys(HANGUL_NUM).sort((a, b) => b.length - a.length)].join('|');
    // 398(리뷰 M-2): 낱말 변종도 읽는다 — `완료(✅)가 아닌 행`·`미완 행은 4개` 는 조용히 지나갔다.
    const MARK = '✅\\s*(?:가\\s*)?아닌|완료\\s*\\(\\s*✅\\s*\\)\\s*(?:가\\s*)?아닌|완료가\\s*아닌|미완(?:료)?';
    // 400(397~399 리뷰 H-2): 398 이 MARK 를 넓힌 탓에 **평범한 문장**이 주장으로 읽혔다 —
    //      "미완 항목은 한 개도 없다"(뜻과 반대로 신고)·"완료가 아닌 행 세 개는 승인 대기다".
    //      대상이 **묶음마다 다시 쓰는 오너 문서 4곳**이라 푸시 관문을 거짓으로 멈출 자리였다.
    //      총수 주장은 **줄/행 + 은/는 + 수** 꼴이다(`아닌 줄은 22개`). 수가 단위 뒤에 바로 오는
    //      매김꼴(`아닌 행 세 개는 …`)은 **부분 집합**을 가리키는 말이라 총수 주장이 아니고,
    //      단위가 `항목`·`사유` 처럼 표의 줄이 아닌 것도 주장이 아니다.
    const CLAIM = `(?:${MARK})\\s*(?:줄|행)\\s*(?:은|는)\\s*\\*{0,2}\\s*(${NUM})\\s*\\*{0,2}\\s*(?:개|줄|행)`;
    // 400(리뷰 H-1·M-5): **바닥을 낱말에서 떼어 자리에 건다.** 398 의 바닥은 주장과 **같은 낱말
    //      목록**을 방아쇠로 썼기 때문에, 표시 낱말만 바꾸면(`✅ 표시가 없는 줄은`·`완료 안 된 행은`·
    //      `아직 닫지 않은 행은`·`미처리 행은`) 주장과 바닥이 **함께 꺼졌다** — 바닥이 아니었다.
    //      오너가 먼저 읽는 승인 대기열 머리 문단의 그 수가 ⑨ 의 존재 이유이므로, **그 문서에서
    //      주장을 한 개도 읽지 못하면** 신고한다. 낱말을 바꾸든 코드로 감싸든 펜스로 가리든 걸린다.
    const HOME = 'docs/OWNER-APPROVAL-QUEUE.md';
    let matched = 0, homeMatched = 0; // read 로 쓰면 파일 읽기 함수를 가린다
    for (const { rel, text: raw } of claimDocs) {
      const text = hiddenForClaims(raw);
      for (const m of text.matchAll(new RegExp(CLAIM, 'g'))) {
        if (pastMark(text, m.index)) continue; // 과거로 밝힌 자리는 그때의 사실이다
        matched += 1;
        if (rel === HOME) homeMatched += 1;
        const claimed = /^\d+$/.test(m[1]) ? Number(m[1]) : HANGUL_NUM[m[1]];
        if (claimed !== notDone) problems.push(`${rel}: 적힌 "${m[0].trim()}" 가 실측과 다르다 — ${GAP} 의 표에서 ✅ 가 아닌 줄은 **${notDone}개**다(395)`);
      }
    }
    const homeDoc = claimDocs.find(d => d.rel === HOME);
    if (homeDoc && homeMatched === 0) {
      problems.push(`${HOME}: ✅ 가 아닌 줄 수를 적은 주장을 **한 개도** 읽지 못했다 — 오너가 먼저 읽는 머리 문단의 그 수가 ⑨ 의 존재 이유다(낱말을 바꿨거나 코드·펜스로 가렸는가?). 그 수를 \`✅ 가 아닌 줄은 N개\` 꼴로 적거나 ⑨ 를 넓히세요(400)`);
    }
    if (!homeDoc && claimDocs.length > 0) problems.push(`${HOME} 를 읽지 못했다 — ⑨ 의 바닥이 걸려 있는 자리다(400)`);
    // 398(리뷰 M-2): 몇 개를 실제로 대조했는지 **찍는다** — 0 이면 가드가 꺼져 있다는 뜻이다
    log(`⑨ ✅ 가 아닌 줄 실측 ${notDone}개 — 주장 ${matched}개 대조(대기열 ${homeMatched}개, 문서 ${claimDocs.length}곳)`);
  }

  // ⑥ 는 **표 밖의 글**(머리말·0절)만 본다 — 표의 항목 이름 "서버 테스트 0건·단위 프레임워크 없음" 은
  //    그 갭이 처음 무엇이었는지를 적은 **이름**이지 지금 상태 주장이 아니다(처음 짰을 때 그것을 잡았다).
  const prose = gap.split(/\r?\n/).filter(l => !l.trim().startsWith('|')).join('\n');
  const zero = prose.match(/서버(?: 자동)? 테스트 0건/);
  if (zero && hasServerTests) {
    problems.push(`${GAP}: "${zero[0]}" 은 사실이 아니다 — server/src 에 테스트가 있다(개수는 \`npm run test:server\` 가 센다)`);
  }

  // ⑦ 요약 절의 항목 코드가 표에 있는지 — 표를 지우고 요약만 남기면 유령 계획이 된다.
  //    **승인 대기열을 가리키는 줄은 건너뛴다**: 그 줄의 `A-15`·`B-2` 는 GAP 항목이 아니라 승인 번호다
  //    (처음 짰을 때 그 둘을 "표에 없는 항목" 이라고 보고했다).
  // 405: ⑦ 은 "요약(8절)" 이라고 말하면서 **문서 끝까지** 읽고 있었다 — 8절이 마지막 절이던 동안만
  //      맞는 말이었다. 9절(공수 산정)을 붙이자 그 절의 `B-2`(승인 번호)를 "표에 없는 항목" 으로
  //      신고했다 — 384 에서 ㉒ 가 겪은 것과 같은 모양이다. **8절 본문만** 읽는다.
  const at8 = gap.indexOf('## 8.');
  // 410(406~408 리뷰 M-2): 407 까지 이 자리는 `if (at8 >= 0)` 뿐이어서 **8절 제목 이름만 바꾸면**
  //      (`## 8장`) ⑦ 가 통째로 꺼지는데 아무 말도 없었다 — 리뷰가 실물 본검사로 재현했다.
  //      384·405·406 이 세 번 손댄 블록이고, 구멍이 "거짓 경보" 에서 **"조용한 무동작"** 으로 옮겨간 것이다.
  if (at8 < 0) {
    problems.push(`${GAP}: 우선순위 요약 절(\`## 8.\`)을 찾지 못했다 — ⑦ 가 요약의 유령 항목을 한 개도 보지 않는다(제목을 바꿨는가?, 410)`);
  }
  if (at8 >= 0) {
    // 406(403~405 리뷰 M-4): 405 는 `## ` **2단 제목만** 잘라서, 공수 절을 `### 9.` 로 적으면
    //      거짓 경보가 그대로 돌아왔다(리뷰가 네 모양을 심어 재현: `### 9.`·`##9.`·`## 8.1` 에서 재발).
    //      2~3단 제목을 모두 끊고, `8.`·`8.1` 처럼 **8절의 하위 제목만** 8절 안으로 둔다.
    //      406 에서 한 번 틀렸다: ` *`(공백 0개 허용)로 쓰자 `##` + 뒤의 ` 8.` 가 부정 선읽기를 통과해
    //      **8절 제목 자체를 잘라** sec8 이 비었고, 기존 덫("요약의 유령 항목")이 그 자리에서 잡았다.
    //      `(?=\S)` 로 **제목 글자 바로 앞**임을 요구해 공백 0개 길을 막는다.
    //      두 번째로 틀렸다: `#{2,3}` 이 **2개로 되물려** `### 8.1` 의 세 번째 `#` 을 제목 글자로 보아
    //      8절의 하위 제목에서 잘렸다(덫이 그 자리에서 잡았다). `(?!#)` 로 해시 줄 전체를 요구한다.
    //      413(406~408 리뷰 L-3): `#{2,3}` 은 **4단 이상 제목**(`#### 9.`)을 끊지 못하고 ` *` 는 **탭**을
    //      먹지 못했다 — 둘 다 유령 항목이 8절 안으로 들어온다(리뷰가 실측). 그리고 `8[.\s]` 는
    //      `### 8-1.`(8절의 하위 제목)을 **8절 밖으로 끊어** 버렸다. 6단까지 보고, 탭을 먹고, `8-1` 도
    //      8절 안으로 남긴다. **한계**: setext 제목(`9. 공수` + 밑줄 `---`)은 끊지 못한다 — 이 문서는
    //      `#` 제목만 쓰고, 목록은 끝이 없다(378 의 교훈).
    //      414(410~413 리뷰 L-2·H-2): 자르기를 `sectionBody` 로 모았다 — 펜스를 가리고(8절 본문의
    //      예시 제목이 절을 끊던 자리), ⑩ 이 같은 자를 쓰게 한다.
    const sec8 = sectionBody(gap, '## 8.', '8');
    for (const line of (sec8 ?? "").split(/\r?\n/)) {
      if (/OWNER-APPROVAL|승인 필요/.test(line)) continue;
      for (const m of line.matchAll(/\b([A-Z]-\d+)\b/g)) {
        if (!codes.has(m[1])) problems.push(`${GAP}: 요약(8절)이 ${m[1]} 을 가리키는데 표에 그 항목이 없다`);
      }
    }
  }

  // ⑩ 9절 공수 산수 (412)
  {
    const found = effortSumProblems(gap);
    // 414(리뷰 L-4·H-2): 로그가 선언 정규식을 **다시** 돌려(`at9` 도 두 번 계산) 검사와 다른 수를
    //      찍을 수 있었고, 9절이 없으면 **한 줄도 찍지 않아** 조용히 잠들었다(364 의 교훈).
    log(`⑩ 9절 공수 산수 — 전체 ${found.total ?? '?'}단위 · 어긋남 ${found.length}건`);
    for (const p of found) problems.push(p);
  }
  // ⑪ 단위의 실측 (416)
  for (const p of unitClaimProblems(gap, batchMinutes, log)) problems.push(p);
  if (!pkg) problems.push('package.json 을 읽지 못했다');
  return problems;
}

function liveInputs() {
  const pkg = JSON.parse(read('package.json'));
  const serverTests = fs.readdirSync(path.join(ROOT, 'server', 'src')).filter(f => f.endsWith('.test.js'));
  // 395: ⑨ 가 보는 '지금 상태' 문서들 — 오너가 결정하려고 여는 자리다
  const CLAIM_DOCS = ['docs/OWNER-APPROVAL-QUEUE.md', 'docs/NEXT-ACTION.md', 'docs/MASTER-DEVELOPMENT-STATUS.md', ...fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^OWNER-BRIEFING-.*\.md$/.test(f)).sort().slice(-1).map(f => `docs/${f}`)];
  return {
    gap: read(GAP),
    roadmap: read(ROADMAP),
    claimDocs: CLAIM_DOCS.filter(r => exists(r)).map(rel => ({ rel, text: read(rel) })),
    pkg,
    hasServerTests: serverTests.some(f => /\btest\(/.test(read(path.join('server', 'src', f)))),
    specExists: name => fs.existsSync(path.join(ROOT, 'e2e', name)),
    scriptExists: name => Boolean(pkg.scripts?.[name]),
    fileExists: exists,
    batchMinutes: measureBatchMinutes(read(ROADMAP)),
  };
}

function selftest() {
  const base = liveInputs();
  // 368: 덫 수를 **세어서 찍는다** — 전에는 라벨에 "13종" 을 손으로 적어 두었는데 실제로 도는 덫은
  //      그보다 훨씬 많았다(366 의 H-3 과 같은 모양: 기록이 적은 수와 가드가 도는 수가 다르다).
  //      ⑳(check:docs)이 이 수를 읽어 기록과 대조하므로, 찍는 모양은 `덫 N종` 이어야 한다.
  let traps = 0;
  // 370(366~368 리뷰 M-1): 368 은 라벨의 "13종" 을 **손으로 적은 총계**라고 보고 지웠는데,
  //      그 13 은 `확인 가능한 완료 기준` **범주의 수**였고 343→344→347 에서 10→12→13 으로
  //      함께 올려 온 값이다(사실 오인이었다 — `git log -L` 로 확인). 범주 수도 **세어서** 찍는다.
  let verifiableTraps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  const okV = (name, cond) => { verifiableTraps += 1; ok(name, cond); };
  // 340: 덫이 살아 있는 문서 글귀에 묶여 있으면, 그 글귀를 고친 날 치환이 헛돌고 덫은 조용히 약해진다
  //      (305 에서 같은 사고를 겪고 적어 두었는데 글귀로 치환하는 덫이 그대로 남아 있었다).
  //      sub() 는 **바꾼 것이 없으면 그 자리에서 멈춘다** — 면제 덫이 헛돌아 통과하는 길을 막는다.
  const sub = (text, find, rep) => {
    const out = text.replace(find, rep);
    if (out === text) { console.error(`[selftest] 덫이 헛돌았다 — 문서에서 ${find} 를 찾지 못했다(덫을 지금 문서에 맞게 고치세요)`); process.exit(1); }
    return out;
  };
  const with_ = over => checkGap({ ...base, ...over });
  const bite = (name, over, re) => ok(name, with_(over).some(p => re.test(p)));

  // 표 구조
  bite('칸 하나가 밀린 행', { gap: sub(base.gap, '| P-5 | 재고 입출고 원장·실사·발주 제안 |', '| P-5 | 재고 입출고 원장·실사·발주 제안 | 군더더기 |') }, /칸이 밀리면/);
  // 상태 기호
  bite('상태 기호 없음', { gap: sub(base.gap, '| P-6 | 매출 지표 | ✅ 147·260 |', '| P-6 | 매출 지표 | 완료 147·260 |') }, /기호.*중 하나로 시작/);
  // 없는 묶음 번호
  bite('없는 묶음 번호', { gap: sub(base.gap, '✅ 221·264·279·302', '✅ 221·264·279·999') }, /묶음 999 를 근거로 적었는데/);
  // 위치 칸의 없는 파일
  bite('위치 칸의 없는 파일', { gap: sub(base.gap, '`refundRule.ts`', '`refundRuleGone.ts`') }, /위치 칸의 `refundRuleGone\.ts` 가 없다/);
  // 개선 방법 칸의 제안 경로는 잡지 않는다(거짓 경보 금지)
  ok('제안 경로 면제', !with_({}).some(p => /analytics\/rfm\.ts/.test(p)));
  // 완료 기준의 없는 명령·스펙
  // 덫을 **문서 문구가 아니라 줄 모양**에 건다 — 처음엔 P-4 행의 완료 기준 글을 그대로 적어 두었다가
  // 305 에서 그 칸을 고치자 덫이 허공을 쳤다(가드의 덫이 낡으면 가드가 조용히 약해진다).
  // 341(리뷰 L-1): 이 덫도 sub() 로 가져온다 — P-4 행이 없어지면 **조용히** 헛돌지 않고 멈춘다
  const withFakeCmd = sub(base.gap, /^\| P-4 .*\|\s*$/m, m => m.replace(/\|\s*$/, '· 완료 기준은 npm run check:nope |'));
  bite('없는 npm 명령', { gap: withFakeCmd }, /npm run check:nope` 가 package.json 에 없다/);
  bite('없는 스펙 파일', { gap: sub(base.gap, 'month-view 스펙', 'month-view-gone.spec.ts 스펙') }, /month-view-gone\.spec\.ts` 가 e2e 에 없다/);
  // 395(388~392 리뷰 H-1): "✅ 가 아닌 줄은 N개" 주장을 표에서 센 수와 대조
  // 400(397~399 리뷰 H-1·H-2): 덫도 다시 짰다 — 바닥이 **자리**(승인 대기열)에 걸렸고,
  //      주장은 **줄/행 + 은/는 + 수** 꼴로 좁혔다. 덫은 **스스로 세지 않는다**: 가드의 신고
  //      문구에서 실측을 읽어 되먹인다(395 — 덫 안에서 따로 세면 셈법이 갈려 헛돈다).
  const HOME_REL = 'docs/OWNER-APPROVAL-QUEUE.md';
  const realNotDone = (() => {
    const msg = with_({ claimDocs: [{ rel: 'q.md', text: '✅ 가 아닌 줄은 **1개**다' }] }).find(p => /실측과 다르다/.test(p));
    return Number((/\*\*(\d+)개\*\*다/.exec(msg || '') || [])[1]);
  })();
  ok('실측을 신고 문구에서 읽어 온다', realNotDone > 0);
  // 바닥이 걸린 자리는 **늘 채워서** 준다 — 그러지 않으면 모든 덫이 바닥 신고에 묻힌다
  const homeOk = { rel: HOME_REL, text: `✅ 가 아닌 줄은 **${realNotDone}개**다` };
  const claims = extra => ({ claimDocs: [homeOk, ...extra] });
  const quiet = with_(claims([])).length;
  bite('✅ 아닌 줄 수가 틀렸다', claims([{ rel: 'q.md', text: '✅ 가 아닌 줄은 **4개**다' }]), /✅ 가 아닌 줄은 \*\*\d+개\*\*다/);
  ok('맞는 수는 조용하다', quiet === with_({ claimDocs: [] }).length);
  ok('당시로 밝힌 과거 수는 면제', with_(claims([{ rel: 'q.md', text: '11-26 당시 ✅ 아닌 행은 23개' }])).length === quiet);
  bite('한글 수사로 적은 수도 읽는다', claims([{ rel: 'q.md', text: '✅ 가 아닌 줄은 **네 개**다' }]), /실측과 다르다/);
  bite('줄/행 표기와 굵게도 읽는다', claims([{ rel: 'q.md', text: '✅ 아닌 행은 7줄' }]), /실측과 다르다/);
  // 398(393~396 리뷰 M-2): 열까지만 알던 한글 수사 — 실측이 22 인데 `스물두 개` 를 2 로도 못 읽고 지나갔다
  bite('스물 단위 수사도 읽는다', claims([{ rel: 'q.md', text: '✅ 가 아닌 줄은 **서른세 개**다' }]), /실측과 다르다/);
  ok('맞는 스물 단위 수사는 조용하다', (() => {
    const word = { 20: '스물', 21: '스물한', 22: '스물두', 23: '스물세', 24: '스물네' }[realNotDone];
    if (!word) return true; // 실측이 스물 단위가 아니면 이 덫은 해당 없음
    return with_({ claimDocs: [{ rel: HOME_REL, text: `✅ 가 아닌 줄은 **${word} 개**다` }] }).length === with_({ claimDocs: [] }).length;
  })());
  // 398(리뷰 M-2): 낱말 변종 — 전에는 둘 다 **아무것도 대조하지 않고** 조용히 통과했다
  bite('완료(✅)가 아닌 꼴도 읽는다', claims([{ rel: 'q.md', text: '완료(✅)가 아닌 행은 4개다' }]), /실측과 다르다/);
  bite('미완 꼴도 읽는다', claims([{ rel: 'q.md', text: '미완 행은 4개다' }]), /실측과 다르다/);
  // 400(리뷰 H-2): **평범한 문장**은 주장이 아니다 — 묶음마다 다시 쓰는 오너 문서 4곳이 대상이라
  //      이 거짓 경보는 푸시 관문을 멈춘다. 매김꼴(단위 뒤에 바로 오는 수)과 `항목`·`사유` 단위를 뺀다.
  for (const [name, line] of [
    ['뜻이 반대인 문장', '미완 항목은 한 개도 없다.'],
    ['넘긴다는 문장', '미완 항목 두 개를 다음 묶음으로 넘긴다.'],
    ['부분을 가리키는 매김꼴', '완료가 아닌 행 세 개는 승인 대기다.'],
    ['고쳤다는 문장', '미완료 상태 표시를 한 줄 고쳤다.'],
    ['모았다는 문장', '미완 항목을 한 자리에 모았다'],
    ['사유를 적었다는 문장', '완료가 아닌 사유 두 개를 적었다'],
  ]) ok(`평범한 문장은 주장이 아니다 — ${name}`, with_(claims([{ rel: 'q.md', text: line }])).length === quiet);
  // 400(리뷰 H-1): **바닥은 낱말이 아니라 자리에 걸린다** — 표시 낱말을 바꾸면 전에는 전부 조용했다
  for (const [name, line] of [
    ['✅ 표시가 없는', '✅ 표시가 없는 줄은 4개다'],
    ['완료 안 된', '완료 안 된 행은 4개다'],
    ['아직 닫지 않은', '아직 닫지 않은 행은 4개다'],
    ['미처리', '미처리 행은 4개다'],
  ]) bite(`대기열의 낱말을 바꾸면 바닥이 운다 — ${name}`, { claimDocs: [{ rel: HOME_REL, text: line }] }, /한 개도\*\* 읽지 못했다/);
  // 400(리뷰 M-5): 닫지 않은 펜스로 대기열 전체가 가려져도 바닥이 운다(전에는 조용히 통과했다)
  bite('펜스로 대기열을 가리면 바닥이 운다', { claimDocs: [{ rel: HOME_REL, text: '```\n✅ 가 아닌 줄은 4개다\n' }] }, /한 개도\*\* 읽지 못했다/);
  bite('대기열 자체가 없으면 바닥이 운다', { claimDocs: [{ rel: 'q.md', text: '아무 말' }] }, /를 읽지 못했다 — ⑨ 의 바닥이 걸려 있는 자리다/);
  // 서버 테스트 0건 주장
  bite('서버 테스트 0건 주장', { gap: sub(base.gap, /서버 자동 테스트는 node 내장 러너 \*\*\d+건\*\*/, '서버 자동 테스트 0건') }, /사실이 아니다/);
  ok('표의 항목 이름 속 0건 은 잡지 않는다', !with_({}).some(p => /0건/.test(p)));
  ok('서버 테스트가 정말 없으면 0건은 사실', !checkGap({ ...base, gap: sub(base.gap, /서버 자동 테스트는 node 내장 러너 \*\*\d+건\*\*/, '서버 자동 테스트 0건'), hasServerTests: false }).some(p => /사실이 아니다/.test(p)));
  // 343: 완료 기준이 확인 가능한지
  okV('스펙 이름이 있으면 인정', verifiable('month-view 스펙', n => n === 'month-view.spec.ts'));
  okV('확장자까지 적어도 인정', verifiable('`receipt.spec.ts`(PDF 저장)', n => n === 'receipt.spec.ts'));
  okV('lib-units 는 인정', verifiable('lib-units 공식 고정', () => false));
  okV('npm 명령은 인정', verifiable('npm run test:outbox 1건', () => false));
  okV('"스펙" 만 적으면 거절', !verifiable('스펙', () => false));
  okV('비운 칸도 거절', !verifiable('—', () => false));
  okV('빈 문자열도 거절', !verifiable('', () => false));
  // 347(리뷰 L-4): 완료 기준 열이 없는 표의 ✅ 행
  bite('기준 열 없는 표의 ✅', { gap: base.gap + '\n\n| # | 항목 | 상태 |\n|---|---|---|\n| Z-1 | 예시 | ✅ 343 |\n' }, /"완료 기준" 열이 없다/);
  okV('"E2E" 만 적으면 거절', !verifiable('PC·모바일 E2E', () => false));
  okV('확장자 없는 spec 도 인정', verifiable('(photo-backup.spec)', n => n === 'photo-backup.spec.ts'));
  okV('괄호가 붙은 이름도 인정', verifiable('cancel-reason(사유 칩·복구)', n => n === 'cancel-reason.spec.ts'));
  okV('괄호가 붙었어도 파일이 없으면 거절', !verifiable('무언가(설명)', () => false));
  okV('없는 스펙 이름은 거절', !verifiable('nope 스펙', () => false));
  // 요약의 유령 코드
  bite('요약의 유령 항목', { gap: sub(base.gap, '5. C-8/M-4 수신 동의', '5. C-99/M-4 수신 동의') }, /요약\(8절\)이 C-99/);
  // 405: ⑦ 은 **8절 본문만** 읽는다 — 9절을 붙이자 그 절의 승인 번호를 유령 항목으로 신고했다
  // 406(403~405 리뷰 M-4·L-1·L-2): 405 의 덫 둘 중 하나는 기존 덫과 **같은 경로**였고(중복),
  //      다른 하나에는 **무동작 replace** 가 끼어 있었다. 제목 모양을 네 가지로 바꿔 심어
  //      "8절 뒤의 절은 ⑦ 밖" 을 모양마다 확인한다 — `### 9.` 에서 거짓 경보가 돌아오던 자리다.
  // 414(410~413 리뷰 H-1): 413 까지 이 덫 여섯은 가짜 절을 **문서 끝**(= 실제 9절 뒤)에 붙이고
  //      거기 적은 코드도 실재(B-2·A-4)여서, **자르기가 아예 안 돌아도 전부 통과**했다 — 413 이
  //      고친 두 결함(`#### 9.` 4단·탭)이 그래서 덫 없이 지나갔다(리뷰가 변이로 실측). 406 이
  //      바로 아래 하위 제목 덫에만 적용한 교훈("문서 끝에 붙이면 9절 뒤가 된다")을 여기에도 쓴다:
  //      **9절 앞에 끼워 넣고 유령 코드**(표에 없는 Z-8x)를 두어, 제목이 끊기지 않으면 그 유령이
  //      8절 안으로 들어와 ⑦ 가 신고하게 만든다. 5·6단도 더했다(리뷰 L-8).
  {
    const i9 = base.gap.indexOf(String.fromCharCode(10) + '## 9.');
    const shapes = ['## 9.', '### 9.', '##9.', '## 10.', '#### 9.', '##### 9.', '###### 9.', '##\t9.'];
    shapes.forEach((head, i) => {
      const ghost = `Z-8${i}`;
      const extra = `\n\n${head} 공수\n\n- ${ghost} 다음 절의 유령\n`;
      const gap = i9 >= 0 ? base.gap.slice(0, i9) + extra + base.gap.slice(i9) : base.gap + extra;
      ok(`8절 뒤의 절은 ⑦ 밖이다 — ${JSON.stringify(head)}`, !with_({ gap }).some(p => p.includes(ghost)));
    });
  }
  // 8절의 **하위** 제목은 8절 안으로 남는다 — 요약을 쪼개 적어도 ⑦ 가 계속 본다
  // 8절의 **하위** 제목은 8절 안으로 남는다 — 9절 **앞에** 끼워 넣어 확인한다(문서 끝에 붙이면 9절 뒤가 된다)
  {
    const i9 = base.gap.indexOf(String.fromCharCode(10) + "## 9.");
    const sub = String.fromCharCode(10,10) + "### 8.1 더 보기" + String.fromCharCode(10,10) + "- Z-98 무언가" + String.fromCharCode(10);
    const withSub = i9 >= 0 ? base.gap.slice(0, i9) + sub + base.gap.slice(i9) : base.gap + sub;
    bite('8절 하위 제목의 유령 항목은 잡는다', { gap: withSub }, /요약\(8절\)이 Z-98/);
    const sub2 = String.fromCharCode(10,10) + '### 8-1. 더 보기' + String.fromCharCode(10,10) + '- Z-97 무언가' + String.fromCharCode(10);
    const withSub2 = i9 >= 0 ? base.gap.slice(0, i9) + sub2 + base.gap.slice(i9) : base.gap + sub2;
    bite('8-1 꼴 하위 제목도 8절 안이다', { gap: withSub2 }, /요약\(8절\)이 Z-97/);
  }
  // 414(리뷰 L-2): 8절 본문의 **펜스 안 예시 제목**이 절을 끊어, 그 뒤의 유령을 못 보던 자리
  {
    const i9 = base.gap.indexOf(String.fromCharCode(10) + '## 9.');
    const fenced = String.fromCharCode(10,10) + '```markdown' + String.fromCharCode(10) + '## 9. 예시 제목'
      + String.fromCharCode(10) + '```' + String.fromCharCode(10,10) + '- Z-94 펜스 뒤의 유령' + String.fromCharCode(10);
    const withFence = i9 >= 0 ? base.gap.slice(0, i9) + fenced + base.gap.slice(i9) : base.gap + fenced;
    bite('펜스 안 예시 제목은 8절을 끊지 않는다', { gap: withFence }, /요약\(8절\)이 Z-94/);
  }
  // 414(리뷰 H-2·L-5·M-5): ⑩ 의 범위와 바닥
  {
    const tail9 = '\n\n## 10. 부록\n\n| # | 항목 | 산정 | 근거 |\n|---|---|---|---|\n| A-4 | 부록 | **99** | 없음 |\n';
    ok('10절의 산정 행은 9절 합에 안 섞인다', !with_({ gap: base.gap + tail9 }).some(p => /9-2 가 "산정 합/.test(p)));
    const tail10 = '\n\n## 10. 부록\n\n| 막는 것 | 줄 | 공수 |\n|---|---|---|\n| 부록 | 없음 | **99단위** |\n';
    ok('10절의 단위 줄은 9-3 합에 안 섞인다', !with_({ gap: base.gap + tail10 }).some(p => /9-3 표의 행을 더하면/.test(p)));
    const i9 = base.gap.indexOf('## 9.');
    bite('9절이 사라지면 ⑩ 이 운다', { gap: base.gap.slice(0, i9) }, /공수 산정 절/);
    bite('9절 제목만 바꿔도 ⑩ 이 운다', { gap: base.gap.replace('## 9. ', '## 9장 ') }, /공수 산정 절/);
    const i92 = base.gap.indexOf('### 9-2.'), i93 = base.gap.indexOf('### 9-3.');
    const gutted = base.gap.slice(0, i92) + base.gap.slice(i92, i93).replace(/^\|.*$/gm, '') + base.gap.slice(i93);
    bite('9-2 표를 읽지 못하면 ⑩ 이 운다', { gap: gutted }, /9-2 0행/);
    const subtotalRow = '| 소계 | — | **30단위** | 참고 |' + String.fromCharCode(10);
    const withSubtotal = i93 >= 0 ? base.gap.slice(0, i93) + subtotalRow + String.fromCharCode(10) + base.gap.slice(i93) : base.gap;
    ok('9-2 안의 소계 줄은 9-3 합에 안 섞인다', !with_({ gap: withSubtotal }).some(p => /9-3 표의 행을 더하면/.test(p)));
    // 418(리뷰 M-5): 414 는 "9-2·9-3 **각자의** 하위 절에서 센다" 고 적었는데 **9-2 쪽에는 덫이
    //      없었다**(그 자르기를 지워도 selftest 통과). 9-1 에 산정 꼴 행을 심어 확인한다.
    {
      const i91 = base.gap.indexOf('### 9-1.');
      const row = '| A-9 | 9-1 에 끼어든 행 | **5** | 없음 |' + String.fromCharCode(10);
      const end91 = base.gap.indexOf('### 9-2.');
      const withRow = i91 >= 0 && end91 > i91
        ? base.gap.slice(0, end91) + row + String.fromCharCode(10) + base.gap.slice(end91)
        : base.gap;
      ok('9-1 의 산정 꼴 행은 9-2 합에 안 섞인다', !with_({ gap: withRow }).some(p => /9-2 가 "산정 합/.test(p)));
    }
  }
  // 416: ⑪ 단위의 실측 — 9절의 시간·영업일 전부가 이 수에 걸려 있다
  {
    const m = { kind: 'ok', n: 81, median: 32, p90: 48 }; // 덫의 입력(실측값이 아니다)
    ok('지금 9-4 의 수는 실측과 맞는다', with_({ batchMinutes: base.batchMinutes }).every(p => !/9-4 가/.test(p)));
    bite('중앙값이 틀리면 운다', { batchMinutes: { ...m, median: 75 } }, /구현 묶음 중앙 \*\*\d+분\*\*" 이라고 적었는데/);
    // 422(리뷰 M-4): 위 덫은 차이 42 라서 **tol 41 까지 조용**했다 — 그 폭은 영업일로 약 7.9일이고
    //      8~12 영업일 구간 전체보다 크다. **경계 둘**(차이 9 는 울고, 차이 8 은 조용)을 박는다.
    {
      const dec = /구현 묶음 중앙 \*\*(\d+)분\*\*/.exec(base.gap);
      const mid = Number(dec[1]);
      bite('허용 오차보다 1분 넘으면 운다', { batchMinutes: { ...m, median: mid + 9 } }, /구현 묶음 중앙/);
      ok('허용 오차 안이면 조용하다', !with_({ batchMinutes: { ...m, median: mid + 8 } }).some(p => /구현 묶음 중앙/.test(p)));
    }
    bite('9할 값이 틀리면 운다', { batchMinutes: { ...m, p90: 120 } }, /9할 \*\*\d+분\*\*" 이라고 적었는데/);
    // 438(427~430 리뷰 L-2·L-3): **개수·최대 칸도 겨룬다** — 둘 다 기계 밖이었다(427 이 `max` 를
    //      재게 했지만 본검사가 쓰지 않았고, 개수는 9-4 가 "84개" 로 적은 사이 86개가 됐다).
    {
      const nDec = /\*\*구현 묶음 (\d+)개\*\*/.exec(base.gap);
      const maxDec = /최대 \*\*(\d+)분\*\*/.exec(base.gap);
      ok('개수·최대가 적혀 있으면 조용하다', !with_({ batchMinutes: m }).some(p => /다른 표본을 말한다|최대 칸이 낡았다|표본 크기를 대조하지 않는다|최대값을 재 두고도/.test(p)));
      bite('개수가 여섯 넘게 벌어지면 운다', { batchMinutes: { ...m, n: Number(nDec[1]) + 6 } }, /다른 표본을 말한다/);
      ok('개수 ±5 는 조용하다', !with_({ batchMinutes: { ...m, n: Number(nDec[1]) + 5 } }).some(p => /다른 표본을 말한다/.test(p)));
      bite('최대가 허용 오차를 넘으면 운다', { batchMinutes: { ...m, max: Number(maxDec[1]) + 9 } }, /최대 칸이 낡았다/);
      ok('최대도 허용 오차 안이면 조용하다', !with_({ batchMinutes: { ...m, max: Number(maxDec[1]) + 8 } }).some(p => /최대 칸이 낡았다/.test(p)));
      bite('개수 문장이 없으면 운다', { gap: base.gap.replace(/\*\*구현 묶음 \d+개\*\*/, '구현 묶음 여러 개'), batchMinutes: m }, /표본 크기를 대조하지 않는다/);
      bite('최대 문장이 없으면 운다', { gap: base.gap.replace(/최대 \*\*\d+분\*\*/, '최대는 길다'), batchMinutes: m }, /최대값을 재 두고도 겨루지 않는다/);
    }
    // 433(420~425 리뷰 L-3): 위 덫은 차이가 멀어서 **9할 쪽 경계가 한쪽도 박혀 있지 않았다** —
    //      비교를 `>=` 로 바꿔도 selftest 가 녹색이었다(리뷰가 변이로 실측). 중앙 쪽과 같은 모양으로
    //      **경계 둘**을 박는다. 9할은 영업일 **상한**을 정하는 수다.
    {
      const decP = /9할 \*\*(\d+)분\*\*/.exec(base.gap);
      const p90said = Number(decP[1]);
      bite('9할도 허용 오차보다 1분 넘으면 운다', { batchMinutes: { ...m, p90: p90said + 9 } }, /9할 \*\*\d+분\*\*" 이라고 적었는데/);
      ok('9할도 허용 오차 안이면 조용하다', !with_({ batchMinutes: { ...m, p90: p90said + 8 } }).some(p => /9할 \*\*\d+분\*\*" 이라고 적었는데/.test(p)));
    }
    bite('9-4 절이 사라지면 운다', { gap: base.gap.replace('### 9-4.', '### 9-9.'), batchMinutes: m }, /단위 실측 절/);
    bite('9-4 에서 수를 읽지 못하면 운다', { gap: base.gap.replace(/구현 묶음 중앙 \*\*\d+분\*\*/, '구현 묶음은 짧다'), batchMinutes: m }, /읽지 못했다 — ⑪ 이 아무것도 대조하지 않는다/);
    // 419(398 규칙): 잰 시각이 없으면 운다 — 날짜를 지우고 확인한다
    bite('9-4 에 잰 시각이 없으면 운다', { gap: base.gap.replace(/\d{4}-\d{2}-\d{2}([^\n]{0,60}기준)/g, '언젠가$1'), batchMinutes: m }, /언제 잰 수인지/);
    // 422(리뷰 M-3): 낡은 날짜·앞날 날짜도 잡는다
    bite('잰 시각이 너무 낡으면 운다', { gap: base.gap.replace(/\d{4}-\d{2}-\d{2}([^\n]{0,60}기준)/g, '2020-01-01$1'), batchMinutes: m }, /일 전\*\*이다/);
    bite('잰 시각이 앞날이면 운다', { gap: base.gap.replace(/\d{4}-\d{2}-\d{2}([^\n]{0,60}기준)/g, '2099-01-01$1'), batchMinutes: m }, /앞날\*\*이다/);
    ok('잰 시각이 있으면 조용하다', !with_({ batchMinutes: m }).some(p => /언제 잰 수인지/.test(p)));
    // 433(420~425 리뷰 L-3): 위 두 덫은 2020·2099 라 **경계가 멀었다** — `days < -1` 을 `< -400` 으로,
    //      `days > 90` 을 `> 400` 으로 바꿔도 똑같이 울어 **경계가 한쪽도 박혀 있지 않았다**.
    //      오늘을 기준으로 **바로 밖과 바로 안**을 각각 심는다(하루치 여유는 시간대 차이를 위한 것이라
    //      내일 날짜는 통과시킨다 — 그 뜻도 덫으로 못 박는다).
    {
      const dayStr = d => { const x = new Date(); x.setDate(x.getDate() + d); const p2 = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`; };
      const asOf = day => base.gap.replace(/\d{4}-\d{2}-\d{2}([^\n]{0,60}기준)/g, `${dayStr(day)}$1`);
      bite('이틀 뒤로 적으면 앞날로 운다', { gap: asOf(2), batchMinutes: m }, /앞날\*\*이다/);
      ok('내일로 적으면 조용하다(시간대 여유)', !with_({ gap: asOf(1), batchMinutes: m }).some(p => /앞날\*\*이다/.test(p)));
      bite('91일 전이면 운다', { gap: asOf(-91), batchMinutes: m }, /일 전\*\*이다/);
      ok('89일 전은 조용하다', !with_({ gap: asOf(-89), batchMinutes: m }).some(p => /일 전\*\*이다/.test(p)));
    }
    // 425(b): 큰 묶음 대조 둘(**오너의 계획 수가 나오는 행**)에 덫이 없었다 — 그 `if` 를 지워도
    //      selftest 가 녹색이었다. 주입한 큰 묶음 수로 두 경계를 각각 박는다.
    {
      const dec = /큰 묶음\([^)]*\)은 \*\*(\d+)개\*\* · 중앙 \*\*(\d+)분\*\* · 9할 \*\*(\d+)분\*\*/.exec(base.gap);
      const said = { n: Number(dec[1]), median: Number(dec[2]), p90: Number(dec[3]) };
      const withBig = big => ({ batchMinutes: { ...m, big } });
      ok('큰 묶음이 적힌 수와 같으면 조용하다', !with_(withBig(said)).some(p => /큰 묶음/.test(p)));
      bite('큰 묶음 중앙이 틀리면 운다', withBig({ ...said, median: said.median + 9 }), /큰 묶음 중앙/);
      bite('큰 묶음 9할이 틀리면 운다', withBig({ ...said, p90: said.p90 + 9 }), /큰 묶음 9할/);
      ok('큰 묶음도 허용 오차 안이면 조용하다', !with_(withBig({ ...said, median: said.median + 8, p90: said.p90 + 8 })).some(p => /큰 묶음/.test(p)));
      // 427(420~425 리뷰 M-1): **개수** 대조에는 덫이 없었다 — 그 `if` 를 지워도 통과했다.
      bite('큰 묶음 개수가 크게 틀리면 운다', withBig({ ...said, n: said.n + 4 }), /큰 묶음 \*\*\d+개\*\* 라고 적었는데/);
      ok('큰 묶음 개수 ±3 은 조용하다', !with_(withBig({ ...said, n: said.n + 3 })).some(p => /다른 표본을 말한다/.test(p)));
      bite('큰 묶음 문장이 없으면 운다', { gap: base.gap.replace('큰 묶음(추가 300줄 이상)은', '큰 묶음은'), batchMinutes: m }, /\*\*큰 묶음\*\* 수를 읽지 못했다/);
    }
    ok('git 을 못 돌리면 신고하지 않는다(환경 차이)', with_({ batchMinutes: { kind: 'no-git' } }).every(p => !/9-4|단위 실측 절/.test(p)));
    bite('해시를 한 개도 못 읽으면 신고한다', { batchMinutes: { kind: 'no-hashes' } }, /커밋 해시를 한 개도 읽지 못해/);
    ok('표본이 적으면 신고하지 않는다(환경 차이)', with_({ batchMinutes: { kind: 'too-few', n: 3 } }).every(p => !/9-4|단위 실측 절/.test(p)));
    // 418(리뷰 H-3): **재는 함수 자체**에 덫을 박는다 — 416 은 비교 래퍼만 시험했다
    {
      const sec = 60;
      const fake = (rowsText, log) => measureBatchMinutes(rowsText, () => log);
      // 425: `--numstat` 꼴(`추가\t삭제\t경로`)로 주입한다 — 가드가 추가 줄을 읽기 때문이다.
      const chunkAdded = (sha, t, files, added) => String.fromCharCode(1) + `${sha} ${t}` + String.fromCharCode(10)
        + files.map(f => `${added}\t0\t${f}`).join(String.fromCharCode(10)) + String.fromCharCode(10);
      const chunk = (sha, t, files) => chunkAdded(sha, t, files, 10);
      // 422(417~419 리뷰 H-2): 418 은 간격을 **전부 30분**으로 주입해 **분산이 0** 이었다 — 그래서
      //      `median` 을 최소값·상수·p90 과 뒤바꿔도, `n` 을 상수로 둬도 **전부 통과**했다(리뷰가
      //      변이 다섯으로 실측). ⑪ 이 9-4 와 대조하는 수가 바로 그 둘인데 산출이 무방비였던 것이다.
      //      간격을 **10·20·…·400분**으로 서로 다르게 주어 중앙·9할·최대·개수가 **모두 다른 수**가
      //      되게 하고 넷을 각각 단정한다. 3시간(180분) 넘는 간격은 빠지므로 그것까지 셈에 넣는다.
      //      간격 10~180분 18개 + 190~400분은 버려진다 → 표본 18개? 바닥(30)에 걸리므로 10~180 을
      //      **두 바퀴** 돌려 36개를 만들고, 마지막에 1000분 하나를 더해 상한을 시험한다.
      // 427(420~425 리뷰 M-10): 422 는 10~180분을 **두 바퀴** 돌려 값이 둘씩 짝지어 있었다 —
      //      그래서 분위 색인을 **하나 올려도** 같은 값이 나오고 `floor`→`ceil` 도 조용했다.
      //      **서로 다른 37값**(4·8·…·148분)으로 바꾼다: 37 은 홀수라 `37*0.5 = 18.5` 이고
      //      `floor`(18)과 `ceil`(19)이 **다른 값**을 가리킨다.
      const gaps = [];
      for (let g = 4; g <= 148; g += 4) gaps.push(g);
      let gitText = '', roadmapText = '';
      let tNow = 1700000000;
      const shaOf = i => String(1000000 + i) + String(i).padStart(2, '0'); // 앞 7자가 서로 다른 가짜 해시
      gitText += chunk(shaOf(0), tNow, ['src/x.tsx']);
      roadmapText += `- [x] 500 — 무언가. 커밋 ${shaOf(0).slice(0, 7)}. ` + String.fromCharCode(10);
      gaps.forEach((g, i) => {
        tNow += g * sec;
        gitText += chunk(shaOf(i + 1), tNow, ['src/x.tsx']);
        roadmapText += `- [x] ${501 + i} — 무언가. 커밋 ${shaOf(i + 1).slice(0, 7)}. ` + String.fromCharCode(10);
      });
      const got = fake(roadmapText, gitText);
      // 10~180분 두 바퀴 = 36개. 정렬하면 [10,10,20,20,…,180,180] 이라 중앙(18번째, floor(36*0.5))은 100,
      //      9할(floor(36*0.9)=32번째)은 170, 최대는 180 — 셋이 서로 다르다.
      // 4·8·…·148 (37값) → 중앙은 색인 floor(37*0.5)=18 → 76, 9할은 floor(37*0.9)=33 → 136, 최대 148
      ok('주입한 git 출력으로 실제로 잰다(개수)', got.kind === 'ok' && got.n === 37);
      ok('중앙을 중앙으로 센다', got.median === 76);
      ok('9할을 9할로 센다', got.p90 === 136);
      ok('최대도 잰다', got.max === 148); // 427(리뷰 L-2): 422 는 "최대" 를 단정하지 않았다
      ok('중앙·9할·최대·개수가 서로 다른 수다', new Set([got.median, got.p90, got.max, got.n]).size === 4);
      // 425: 큰 묶음(추가 300줄 이상)을 **추가 줄로 가르는지** — 주입 자료는 전부 작은 묶음이다
      ok('작은 묶음만 있으면 큰 묶음은 없다', got.big === null);
      {
        // 같은 자료에 추가 400줄짜리 묶음 둘을 더하면 큰 묶음이 둘로 잡힌다
        // 427(420~425 리뷰 H-2): 425 는 큰 묶음 둘을 **둘 다 40분** 간격으로 주입해 `median === p90 === 40`
        //      이었다 — 422 가 주 표본에서 고친 **분산 0** 을 큰 묶음 자료에 다시 만든 것이다(일곱 번째).
        //      셋·서로 다른 간격(20·50·90분)으로 바꿔 중앙 50·9할 90·최대 90 이 갈리게 한다.
        const bigSha1 = '4000050', bigSha2 = '4000051', bigSha3 = '4000052'; // 앞 7자가 서로 다르다
        const bigGit = gitText
          + chunkAdded(bigSha1, tNow + 20 * sec, ['src/big1.tsx'], 400)
          + chunkAdded(bigSha2, tNow + 70 * sec, ['src/big2.tsx'], 400)
          + chunkAdded(bigSha3, tNow + 160 * sec, ['src/big3.tsx'], 400);
        // 주입 자료의 마지막 묶음은 500 + gaps.length 이므로 **식으로** 이어 붙인다(427, 리뷰 H-1:
        //      422 가 자료를 줄이면서 번호를 글자로 둬 541 이 되어 **연속쌍이 아니게** 됐다)
        const nextNo = 500 + gaps.length + 1;
        const bigRoad = roadmapText + `- [x] ${nextNo} — 큰 묶음. 커밋 ${bigSha1}. ` + String.fromCharCode(10)
          + `- [x] ${nextNo + 1} — 큰 묶음. 커밋 ${bigSha2}. ` + String.fromCharCode(10)
          + `- [x] ${nextNo + 2} — 큰 묶음. 커밋 ${bigSha3}. ` + String.fromCharCode(10);
        const gotBig = fake(bigRoad, bigGit);
        // 간격 20·50·90 → 중앙은 색인 floor(3*0.5)=1 → 50, 9할은 floor(3*0.9)=2 → 90
        ok('추가 줄로 큰 묶음을 가른다', gotBig.big !== null && gotBig.big.n === 3);
        ok('큰 묶음의 중앙도 잰다', gotBig.big.median === 50);
        ok('큰 묶음의 9할도 잰다', gotBig.big.p90 === 90);
        ok('큰 묶음의 중앙과 9할이 서로 다른 수다', gotBig.big.median !== gotBig.big.p90);
        // 427(리뷰 M-2): 문턱 **300** 에 경계가 없었다 — 299 는 빠지고 300 은 들어가는지 본다
        const edgeGit = gitText + chunkAdded('4000060', tNow + 30 * sec, ['src/e1.tsx'], 299);
        const edgeRoad = roadmapText + `- [x] ${nextNo} — 문턱 아래. 커밋 4000060. ` + String.fromCharCode(10);
        ok('추가 299줄은 큰 묶음이 아니다', fake(edgeRoad, edgeGit).big === null);
        const edgeGit2 = gitText + chunkAdded('4000061', tNow + 30 * sec, ['src/e2.tsx'], 300);
        const edgeRoad2 = roadmapText + `- [x] ${nextNo} — 문턱 바로. 커밋 4000061. ` + String.fromCharCode(10);
        ok('추가 300줄은 큰 묶음이다', fake(edgeRoad2, edgeGit2).big?.n === 1);
      }
      ok('git 이 던지면 no-git', measureBatchMinutes(roadmapText, () => { throw new Error('nope'); }).kind === 'no-git');
      ok('해시가 없으면 no-hashes', fake('- [x] 500 — 해시가 없다.' + String.fromCharCode(10), gitText).kind === 'no-hashes');
      ok('표본이 적으면 too-few', fake(roadmapText.split(String.fromCharCode(10)).slice(0, 5).join(String.fromCharCode(10)), gitText).kind === 'too-few');
      // 418(리뷰 H-3): **두 가지 자르기**에도 덫을 박는다 — 리뷰가 "둘 다 변이에 조용하다" 고 적었다.
      //      ㉠ 3시간 넘는 간격은 묶음 시간이 아니라 세션 사이의 쉬는 시간이다
      //      ㉡ 기록·가드 묶음은 "구현 묶음" 표본이 아니다
      const extra = (sha, t, files) => chunk(sha, t, files);
      const lastT = tNow; // 422: 주입 자료의 마지막 커밋 시각(등간격이 아니다)
      const restSha = '200000041';
      const restGit = gitText + extra(restSha, lastT + 1000 * sec, ['src/y.tsx']); // 1000분 뒤 = 쉬는 시간
      // 427(리뷰 H-1): **422 가 이 번호를 541 로 둬 두 덫이 꺼져 있었다** — 주입 자료의 마지막 묶음이
      //      536 이라 541 은 연속쌍이 아니고, 그래서 `n === got.n` 이 무엇을 해도 참이었다. 식으로 적는다.
      const nextRest = 500 + gaps.length + 1;
      const restRoad = roadmapText + `- [x] ${nextRest} — 쉬고 돌아왔다. 커밋 ${restSha.slice(0, 7)}. ` + String.fromCharCode(10);
      // 422: 고정 숫자(40)가 아니라 **기준선과 같은지**로 단정한다 — 주입 자료를 바꿔도 뜻이 남는다.
      ok('3시간 넘는 간격은 세지 않는다', fake(restRoad, restGit).n === got.n);
      const docSha = '300000041';
      const docGit = gitText + extra(docSha, lastT + 30 * sec, ['docs/x.md']);
      const docRoad = roadmapText + `- [x] ${nextRest} — 문서만 고쳤다. 커밋 ${docSha.slice(0, 7)}. ` + String.fromCharCode(10);
      ok('기록·가드 묶음은 구현 표본이 아니다', fake(docRoad, docGit).n === got.n);
    }
  }
  // 414: ⑩ 의 로그가 **읽은 전체 수**를 찍는지 — 검사와 다른 경로로 수를 구하면(412 가 그랬다)
  //      로그와 검사가 어긋나고, 아무 수도 못 읽으면 조용히 잠든다(364).
  {
    const said = [];
    checkGap({ ...base, log: l => said.push(l) });
    ok('⑩ 이 읽은 전체 공수를 말한다', said.some(l => /⑩ .*전체 \d+단위/.test(l)));
  }
  // 410(406~408 리뷰 M-2): 8절 제목 이름만 바꾸면 ⑦ 가 통째로 꺼지던 조용한 구멍
  bite('8절 제목이 사라지면 신고한다', { gap: base.gap.replace('## 8. ', '## 8장 ') }, /우선순위 요약 절.*찾지 못했다/);
  // 412(406~408 리뷰 L-6): 손으로 맞춘 공수 산수에 덫이 없었다
  ok('지금 9절 산수는 맞는다', effortSumProblems(base.gap).length === 0 || (console.error(effortSumProblems(base.gap).join('\n')), false));
  bite('9-2 합이 표와 다르면 잡는다', { gap: base.gap.replace('산정 합 **30단위**', '산정 합 **31단위**') }, /9-2 가 "산정 합/);
  bite('세 수가 서로 안 맞으면 잡는다', { gap: base.gap.replace('합 **22단위**', '합 **23단위**') }, /세 수가 서로 맞지 않는다/);
  bite('9-3 표의 합이 전체와 다르면 잡는다', { gap: base.gap.replace('| **24단위** |', '| **25단위** |') }, /9-3 표의 행을 더하면/);
  bite('9-2 표의 한 줄을 고치면 잡는다', { gap: base.gap.replace('| Q-2 | 서버 권한·PII 마스킹·감사로그 | **3** |', '| Q-2 | 서버 권한·PII 마스킹·감사로그 | **5** |') }, /9-2 가 "산정 합/);
  bite('선언을 지우면 아무것도 대조하지 않는다고 말한다', { gap: base.gap.replace('합 **22단위**', '합 스물두 단위') }, /한 개 이상 읽지 못했다/);
  // 311(리뷰 L-1·L-2): 펜스 안 예시 표와 단위가 붙은 숫자는 잡지 않는다
  ok('코드 펜스 면제', !with_({ gap: base.gap + '\n\n```markdown\n| # | 항목 | 상태 |\n|---|---|---|\n| X-1 | 예시 | 대기 |\n```\n' }).some(p => /상태 칸이|칸이 밀리면/.test(p)));
  ok('단위 붙은 숫자 면제', !with_({ gap: sub(base.gap, '✅ 221·264·279·302·305', '✅ 221·264·279·302·305 (표는 500행까지)') }).some(p => /묶음 500/.test(p)));
  // 처음 짰을 때 낸 거짓 경보 두 가지가 다시 생기지 않게
  ok('이스케이프한 파이프는 칸을 나누지 않는다', !with_({}).some(p => /칸이 밀리면/.test(p)));
  ok('승인 번호는 유령 항목이 아니다', !with_({}).some(p => /A-15|B-2/.test(p)));
  // 멀쩡한 상태에서는 0건
  const live = with_({});
  ok('지금 표는 통과', live.length === 0 || (console.error(live.join('\n')), false));

  console.log(`[check-gap-claims] selftest OK — 덫(코드 펜스·단위 붙은 숫자·밀린 칸·상태 기호·없는 묶음·위치 파일·제안 경로 면제·없는 명령·없는 스펙·0건 주장 2종·유령 항목·이스케이프 파이프·승인 번호·항목 이름 속 0건·확인 가능한 완료 기준 ${verifiableTraps}종) 통과 — 덫 ${traps}종(**이 수는 세어서 찍는다** — 손으로 적지 말 것, 366 리뷰 H-3)`);
}

const problems = (() => {
  if (process.argv.includes('--selftest')) { selftest(); return []; }
  return checkGap({ ...liveInputs(), log: m => console.log(`[check-gap-claims] ${m}`) });
})();

if (problems.length > 0) {
  console.error(`[check-gap-claims] GAP 표가 사실과 다른 곳 ${problems.length}건:`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\nGAP 표는 "다음에 무엇을 할지" 를 고르는 근거다 — 낡은 표는 계획을 낡게 만든다.');
  process.exit(1);
}
if (!process.argv.includes('--selftest')) {
  console.log('[check-gap-claims] OK — 표 구조·상태 기호·묶음 번호·위치 파일·완료 기준 명령/스펙·요약 항목 전부 확인');
}
