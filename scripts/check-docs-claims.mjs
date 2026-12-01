#!/usr/bin/env node
/**
 * 기록 검증 가드 — 문서가 **확인할 수 없는 말**을 적지 못하게 한다 (283, CLAUDE.md §3·§5).
 *
 * 왜: 274~282 의 독립 리뷰가 찾아낸 결함 중 상당수는 코드가 아니라 **기록**이었다 —
 * "고쳤다" 고 적었지만 단언은 여전히 통과할 수 없는 모양이었고(277 M-1), "네 곳 전부" 라고
 * 적었지만 한 곳뿐이었고(279 M-2), "쓸이에 모두 들어 있다" 는 네 항목 중 셋이 사실과 달랐다(279 M-3).
 * 숫자도 묶음을 거듭할수록 낡았다("54모듈·229함수" 가 실제 231 이었다 — 279 에서 손으로 발견).
 * 사람이 매번 다시 세는 대신, **기계가 셀 수 있는 주장만 기계가 지킨다**.
 *
 * 검사 네 가지:
 *  ① 묶음 기록의 커밋 해시 — 로드맵의 `- [x] NNN — …` 항목(243 번부터 해시를 적는 규약, **가장 최근 묶음 하나는 면제** — 해시는 커밋 뒤에 적는다)마다
 *     `커밋 <7자 이상 hex>` 가 있고 그 커밋이 **이 저장소에 실재**해야 한다. 없으면 그 묶음의
 *     주장을 아무도 되짚을 수 없다.
 *  ② "지금 상태" 문서의 숫자 — 아래 CURRENT_DOCS 안의 `N모듈·M함수`·`N칸 중 M칸`·`lib-units N개`,
 *     그리고 **가장 빨리 낡는 세 가지**(291, 리뷰 M-4 / 294 에서 어순·개수까지): **문서가 말하는 자기 범위**
 *     `NNN~MMM`(끝 번호 = 로드맵의 마지막 묶음, 같은 줄의 `묶음 N개`·`N묶음` 은 **그 범위의 실제 묶음 수**).
 *     표시(개수 동반·앞의 "묶음"·"완료 묶음/묶음 범위/출장 기간/지점이 보는 변화")가 있는 자리만 본다 —
 *     298 에서 "표시 없으면 기본 검사" 로 뒤집어 봤으나 **역사 줄에 거짓 경고 10건**이 나 되돌렸다(아래 ⑥ 과 짝),
 *     `묶음 155~NNN(MMM개)`·`누계 155~NNN 묶음 MMM개`(로드맵이 스스로 적은 누계와 같아야 한다),
 *     `REVIEW-*.md N건`(실제 파일 수). 로드맵·REVIEW-* 처럼 날짜가 붙은 **문서 전체**는 그때의 사실이라
 *     검사하지 않는다 — 과거 기록을 고치는 것은 역사 조작이다.
 *     "지금 상태" 문서 **안에** 과거 숫자를 적고 싶으면 그 자리에 **"당시"** 를 함께 적는다
 *     (예: "11-24 당시 54모듈"). 리뷰 M-7 은 "날짜가 있는 줄을 건너뛰자" 고 했지만 그러면
 *     M-4 가 찾은 낡은 줄("출장 기간(11-25 저녁~) 218~285")이 **날짜 때문에 면제**된다 — 낡은 것을
 *     숨기는 쪽이 아니라, 과거라고 밝힌 자리만 면제한다.
 *  ③ 문서가 가리키는 파일 — 문서 안의 `docs/X.md`·`scripts/Y.mjs` 는 실재해야 한다(깨진 포인터 금지).
 *  ⑬ **부분 집합 리뷰 수**(335) — "기록 N개(`docs/REVIEW-*.md` 중 NNN 번 이상을 다루는 것)" 는 파일 이름의
 *     첫 묶음 번호로 **세어** 맞춘다. ② 는 전체 건수만 봐서, 오너가 가장 먼저 읽는 브리핑 §1 에서
 *     이 수가 낡은 것을 못 봤다(335 가 손으로 찾았다 — 그래서 가드가 덮게 했다).
 *  ⑭ **오너 브리핑의 품질 장치 표**(341, 335~340 리뷰 M-2) — `scripts/gate-light.mjs` 가 돌리는 `check:*` 가
 *     브리핑 §5 표에 **빠지지 않았는가**. 그 절은 오너가 "무엇이 기계로 막히나" 를 읽는 자리인데,
 *     335 가 세 줄을 더한 바로 뒤 묶음에서 `check:e2e-conv` 가 또 빠졌다(`check:routes`·`check:distribution` 은
 *     처음부터 없었다). ⑬ 은 **수**만 보고 **빠진 줄**은 보지 못한다.
 *  ⑮ **테스트 exe 빌드 시각**(341, 335~340 리뷰 M-6) — "테스트 exe … MM-DD HH:MM/HH:MM" 는
 *     `release`·`release-admin` 의 `win-unpacked/resources/app.asar` 수정 시각과 같아야 한다
 *     (경로를 글롭으로 적으면 별표와 슬래시가 이 주석을 닫아 버린다 — 341 에서 겪었다). 세 묶음 연속
 *     낡아 있었다(11-26 08:04·11-27 04:31 이라고 적혀 있었고 실제는 11-28 01:06/01:07).
 *     asar 가 없는 환경에서는 건너뛴다.
 *  ⑯ **코어 잠금 문서의 표 ↔ 정본**(353, 349~351 리뷰가 승인한 경계선) — `docs/CORE-LOCK.md` 의 보호 대상
 *     표에 적힌 경로 집합이 `scripts/core-lock.mjs` 의 `CORE_FILES`+`CORE_DIRS` 와 **같아야** 한다.
 *     350 이 이 표에서 배포 관련 **세 파일이 빠진 것**을 손으로 찾았다 — 표만 본 세션은 "잠금이 아니다"
 *     라고 믿고 코어를 고치려 든다(훅이 막지만 문서가 거짓을 말한 것이다). 반대 방향도 본다:
 *     잠기지 않은 파일을 잠금으로 적으면 아무도 그 파일을 고치지 않는다(352 가 겪은 M-3 의 이웃).
 *  ⑰ **브리핑 §4 가 선언한 범위 ↔ 그 표가 덮는 묶음 집합**(353, 349~351 리뷰 M-1) — 머리말이
 *     `(218~352, …)` 라고 적으면 표는 그 범위를 **빠짐없이** 덮어야 한다. 349 가 이 결함을 고쳤는데
 *     **한 묶음 뒤에 재발**했다(350·351 이 머리말 수만 올려 42개가 어디에도 없었다). 한 줄로 덮는
 *     행("위 행에 없는 나머지 전부")이 있으면 그 행의 범위가 머리말과 같아야 하고, 없으면 열거가
 *     완전해야 한다. 표에 적힌 번호가 **로드맵에 없는 묶음**이거나 머리말 범위를 벗어나는 것도 막는다.
 *  ⑱ **로드맵이 적은 시각 ↔ git 이 아는 커밋 시각**(354) — 묶음 줄 `(MM-DD HH:MM)` 과 재검증 줄의
 *     시각은 그 묶음이 적어 둔 커밋의 시각과 맞아야 한다. 353 에서 전수로 재니 **27곳**이 어긋나 있었고
 *     가장 심한 자리는 **3시간 39분**이었다(342 부터 벌어졌다 — 시계를 읽지 않고 더해 적었다).
 *     규칙이 비대칭인 이유: 묶음 줄은 **커밋하기 직전에** 적으므로 커밋이 뒤여야 한다(검사·푸시가
 *     사이에 든다 → 뒤로 20분까지). 거꾸로 **적은 시각이 커밋보다 뒤**면 아직 오지 않은 시각을
 *     적은 것이라 반올림 몫 5분만 둔다. 해시가 없는 줄(243 번 이전)은 git 에 물을 것이 없어 건너뛴다.
 *  ④ 리뷰 기록의 반영 표시 — `docs/REVIEW-*.md` 머리말(앞 3줄)에 "반영" 상태가 적혀 있어야 한다.
 *     조용히 묻힌 리뷰가 없다는 뜻이다.
 *  ⑥ 자기 범위 표시가 사라지지 않는가 — `NEXT-ACTION`·`OWNER-BRIEFING`·`MASTER-DEVELOPMENT-STATUS` 는
 *     **표시된 범위**("완료 묶음: NNN~MMM" 같은 것)를 하나 이상 가져야 한다(298, 리뷰 M-4). 표시를 지우고
 *     "지금까지 …를 끝냈습니다" 로 바꿔 적으면 ② 가 보지 못하므로, **표시 자체가 없어지는 것**을 막는다.
 *  ⑤ 버전·브랜치 — "지금 상태" 문서가 적은 `vX.Y.Z` 와 `feat/...` 브랜치 이름이 **실물과 같아야** 한다.
 *     291(리뷰 M-5): `MASTER-DEVELOPMENT-STATUS.md` 에는 `(package.json)` 표기가 **적어도 하나** 있어야 한다 —
 *     그 표기가 없으면 버전 검사가 **아무것도 보지 않는** 상태가 된다(마커를 안 적으면 검사 밖인 구조).
 *     286 에서 `MASTER-DEVELOPMENT-STATUS.md` 가 11-24 상태(v1.0.62·PR #56)에 멈춘 채 발견됐다 —
 *     CLAUDE.md 7절이 세션 시작에 읽으라고 하는 문서인데 그 사이 묶음 150개가 지났다. 사람이 아니라
 *     기계가 지켜야 하는 종류다(코드 버전은 package.json, 브랜치는 git 이 답을 안다).
 *
 * 사용: node scripts/check-docs-claims.mjs [--selftest]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// ⑯ 은 **코드를 정본으로** 본다 — 문서를 문서와 맞추면 둘이 같이 낡는다(350 이 그 상태였다).
import { CORE_FILES, CORE_DIRS } from './core-lock.mjs';
// 363: 묶음 줄 삽입기의 덫도 여기서 함께 돈다 — 그 lib 이 지키는 것이 바로 이 로드맵이다.
import { selftest as insertSelftest } from './lib/insert-batch-line.mjs';
import { blankComments } from './lib/blank-comments.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROADMAP = 'docs/COMMERCIALIZATION-ROADMAP-2026-11-17.md';
/** 해시 규약이 시작된 묶음 — 그 앞은 기록 당시 규약이 없었다 */
const HASH_FROM = 243;
// ⑱ 시각 대조의 허용 몫 (354) — 검사 블록이 최상위에서 바로 도므로 선언이 위에 있어야 한다
// 361(355~359 리뷰 L-5): 5분은 **잘못 적힌 창 셋을 덮고 있었다**(묶음 258·340·재검증 340 — 창이
// 커밋 시각을 아예 포함하지 않았다). 그 셋을 실측으로 고치고 몫을 2로 줄였다. 실측 분포는
// -4~+5분이고 -1(34줄)·-2(13줄)은 "커밋한 뒤 1~2분 안에 시각을 적은" 자리라 남긴다 —
// 지어낸 시각은 그보다 멀다(360 에서 내가 낸 것이 -5분이었다).
/**
 * ㉙ 가 보는 **앱 소스 경로** — 지점 exe 안에 들어가는 폴더들(441).
 * 459: 선언을 위로 올렸다 — `selftest()` 가 이 파일 중간에서 돌아가므로 `const` 가 그보다
 * 아래에 있으면 **초기화 전 접근**(TDZ)으로 터진다(459 에서 겪었다).
 */
const ASSET_PATHS = ['src', 'electron', 'server'];
const TIME_BEFORE = 2;   // 적은 시각이 커밋보다 뒤여도 되는 몫(적는 순서·반올림)
const TIME_AFTER = 20;   // 커밋이 적은 시각보다 뒤일 수 있는 몫(검사·푸시가 사이에 든다)
/** "지금 상태" 를 말하는 문서 — 숫자가 낡으면 읽는 사람이 틀린 상태를 믿는다 */
/** 일부러 비운 칸 — 이유가 사실이어야 한다 */
const EMPTY_CELL_ALLOWED = [
  { rel: 'docs/RESEARCH-MESSAGING-BILLING.md', line: 73, why: '요금 비교 표에서 해당 없는 칸을 비워 둔 자리(값이 없다는 뜻이 맞다)' },
];

const CURRENT_DOCS = [
  'docs/GLOBAL-CRM-GAP-ANALYSIS.md',
  'docs/NEXT-ACTION.md',
  'docs/OWNER-APPROVAL-QUEUE.md',
  // 307: 브리핑은 날짜가 파일명에 있다 — 이름이 바뀌면 조용히 검사 밖이 되므로 글롭으로 잡는다
  // (301 이 검사 ⑥ 에서 같은 구멍을 메웠는데 이 목록은 그대로 박혀 있었다).
  // **가장 최근 것만** 본다 — 지난 브리핑은 그때의 상태를 적은 역사다(그것까지 "지금 상태" 로 검사하면
  // 과거 기록을 고치게 만든다. 298 이 뒤집기를 되돌린 것과 같은 이유다).
  ...fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^OWNER-BRIEFING-.*\.md$/.test(f)).sort().slice(-1).map(f => `docs/${f}`),
  'docs/MASTER-DEVELOPMENT-STATUS.md',
];

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** 로드맵에서 묶음 번호 → 그 줄 */
/**
 * 로드맵이 적은 **모든 묶음 번호** — 155~164 는 `- [x] 155 PHASE 4 1/5 — …` 꼴이라
 * `batchLines()`(`- [x] NNN — `)로는 세어지지 않는다. 341: 누계를 실측하려고 느슨한 모양으로 센다.
 */
function allBatchNos(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    // 347(리뷰 L-1): 세 자리만 보면 네 자리 묶음(1000~)을 못 세고, 그 번호들이 "빠진 번호" 로 신고된다.
    // 같은 파일이 298 에서 범위 정규식으로 이미 겪은 종류다.
    const m = /^- \[x\] (\d{3,4})\b/.exec(line);
    // 347: 네 자리를 열면 `- [x] 2026 …` 같은 **연도**가 묶음으로 세어진다(덫이 그 자리를 지킨다).
    // 묶음 번호는 100~1999 로 본다 — 2000 이상은 연도다.
    if (m && Number(m[1]) < 2000) out.push(Number(m[1]));
  }
  return [...new Set(out)];
}

function batchLines(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^- \[x\] (\d+) — /.exec(line);
    if (m) out.push({ no: Number(m[1]), line });
  }
  return out;
}

/** 그 줄이 적어 둔 커밋 해시(없으면 null) */
function hashOf(line) {
  const m = /커밋 ([0-9a-f]{7,40})/.exec(line);
  return m ? m[1] : null;
}

/**
 * 그 자리가 "과거다" 라고 밝힌 자리인지 — **그 숫자 바로 앞**에 "당시" 가 있을 때만 과거 숫자다 (291, 리뷰 M-7).
 * 294(288~292 리뷰 M-5): 앞뒤 20자를 보던 탓에 **"11-24 당시 54모듈 → 지금 99모듈"** 처럼 적으면
 * 뒤의 **현재 숫자까지 함께 면제**됐다 — 가드가 존재하는 이유를 정면으로 비켜 간다. **앞쪽 24자만** 본다
 * (298 에서 `당시(11-24)`·`당시 기준` 까지 받아들이려고 12 → 24자로 넓혔다. 301, 리뷰 LOW-3: 주석이 12자로 남아 있었다).
 */
function markedPast(text, at) {
  // 298(리뷰 LOW-6): `당시(11-24) 54모듈`·`당시 기준 54모듈` 도 과거다 — 괄호·"기준" 까지 허용한다.
  // 312: `당시 — 213개`·`당시, 213개` 처럼 **줄표·쉼표·콜론**이 끼면 못 읽어 거짓 실패가 났다
  // (한국어로 자연스러운 모양이다 — 문서를 가드에 맞춰 비틀게 만들지 않는다).
  // 347: **굵게 표시**가 끼어도 과거다("**11-25 당시** 테스트 exe …") — 312 가 줄표·쉼표에 넓힌 것과 같은 이유.
  return /당시[\s)\]—–\-:,·*]*$|당시\s*\([^)]*\)[\s—–\-:,·*]*$|당시 기준[\s—–\-:,·*]*$/.test(text.slice(Math.max(0, at - 24), at));
}

/**
 * ㉖ 가 겨룰 **스펙 수 주장**을 한 글에서 모은다 (456, 440~447 리뷰 M-11 의 이웃 문제)
 *
 * 두 꼴을 받는다: `N 통과·M 건너뜀`(합을 겨룬다) · `스펙 N개`(총수를 겨룬다).
 * 둘 다 **같은 줄에 주제어**(Playwright·E2E·스펙·조각·shard·테스트·--list)가 있어야 하고,
 * 앞에 "당시" 표시나 `MM-DD HH:MM` 시각이 붙은 **과거 실행 기록**은 그때의 사실이므로 건너뛴다.
 *
 * 총수 꼴을 받는 이유(456): 스펙을 더한 묶음은 전수를 다시 돌리기 전까지 "N 통과" 를 **참으로 적을
 * 수 없다**(전수는 메모리 규칙 때문에 오너 지시 뒤에만 돈다). 바닥이 그 주장을 요구하면 거짓을 적게
 * 만든다 — 세는 방법이 같은(`--list`) 총수 주장을 같은 자격으로 받는다.
 */
export function specCountClaims(text) {
  const claims = [];
  const skipped = [];
  const topic = /Playwright|playwright|E2E|e2e|스펙|조각|shard|테스트|--list/;
  const lineOf = at => {
    const s = text.lastIndexOf('\n', at) + 1;
    const e = text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at);
    return text.slice(s, e);
  };
  for (const m of text.matchAll(/(\d{2,4})\s*통과\s*[·,]\s*(?:(?:조건부\s*)?건너뜀\s*(\d{1,4})|(\d{1,4})\s*건너뜀)/g)) {
    if (markedPast(text, m.index)) continue;
    if (!topic.test(lineOf(m.index))) { skipped.push(`${m[0].trim()}(주제 밖)`); continue; }
    if (/\d{2}-\d{2} \d{2}:\d{2}/.test(text.slice(Math.max(0, m.index - 40), m.index))) { skipped.push(`${m[0].trim()}(시각 박힌 과거 실행)`); continue; }
    claims.push({ raw: m[0], sum: Number(m[1]) + Number(m[2] ?? m[3]) });
  }
  for (const m of text.matchAll(/스펙(?:은|이|을)?\s*\*{0,2}(\d{2,4})개/g)) {
    if (markedPast(text, m.index)) continue;
    if (!topic.test(lineOf(m.index))) { skipped.push(`${m[0].trim()}(주제 밖)`); continue; }
    if (/\d{2}-\d{2} \d{2}:\d{2}/.test(text.slice(Math.max(0, m.index - 40), m.index))) { skipped.push(`${m[0].trim()}(시각 박힌 과거 실행)`); continue; }
    claims.push({ raw: m[0], sum: Number(m[1]) });
  }
  return { claims, skipped };
}

/**
 * 면제·남은 수 주장(321) — 어느 가드의 수인지까지 고른다. 인용문·'당시'·기준 문구의 과거 표시는 주장이 아니다.
 *
 * 324(321~323 리뷰 M-4): 전에는 앞 220자에 `화면 칸`·`창 자리` 라는 **낱말**이 있으면 파생 수로 읽었다.
 * 그래서 "화면 칸 커버리지 작업 뒤, 승인 대기 결정 중 **남은 2개**는 다음 주에 처리한다" 처럼 주제가
 * 전혀 다른 수를 면제 수로 신고했다(리뷰가 심어 확인한 **거짓 경보**). 이제 **기준 문구**
 * (`N칸 중 M칸`·`N개 중 M자리`)가 앞에 실제로 있어야 파생 수로 보고, 가드는 **그 문구의 모양**으로 고른다 —
 * `칸` 쌍이면 화면 칸 가드, `자리` 쌍이면 창 가드다. 낱말 근접보다 좁고 분명하다.
 */
const EXEMPT_GUARDS = {
  testids: { script: 'scripts/check-testid-coverage.mjs', label: 'npm run check:testids' },
  modal: { script: 'scripts/check-modal-a11y.mjs', label: 'npm run check:modal-a11y' },
};
// 324: 굵게 표시(`**53자리**`)도 같은 기준 문구다 — 못 읽으면 앞 줄의 다른 쌍을 집어 가드를 잘못 고른다
// 368: `N자리 중 M자리`(GAP 표의 모양)도 창 가드의 기준 문구다 — 없으면 그 뒤의 `남은 N개` 가
//      앞 줄의 **칸** 쌍에 붙어 가드를 잘못 고른다
const BASE_PAIR = /(\d+)칸 중 \*{0,2}(\d+)칸|(?:화면\s*)?칸 \*{0,2}(\d+)개 중 \*{0,2}(\d+)개|\*{0,2}(\d+)개 중 \*{0,2}(\d+)자리|\*{0,2}(\d+)자리 중 \*{0,2}(\d+)자리/g;
function exemptionClaims(text, rel) {
  const out = [];
  for (const m of text.matchAll(/(?:남은|면제(?:는)?)\s*(\d+)\s*(?:칸|자리|개)/g)) {
    if (markedPast(text, m.index)) continue;
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    if ((text.slice(lineStart, m.index).match(/"/g) || []).length % 2 === 1) continue;
    const before = text.slice(Math.max(0, m.index - 220), m.index);
    const base = [...before.matchAll(BASE_PAIR)].pop();
    if (!base) continue; // 기준 문구가 없으면 이 수는 커버리지 파생 수가 아니다(324)
    if (markedPast(text, m.index - before.length + base.index)) continue;
    const key = /자리/.test(base[0]) ? 'modal' : 'testids';
    out.push({ rel, raw: m[0], n: Number(m[1]), guard: { key, ...EXEMPT_GUARDS[key] } });
  }
  return out;
}

/**
 * 창 자리 커버리지 기준 수 주장(324, 리뷰 M-5) — ② 는 `칸` 쌍만 봐서 `56개 중 53자리` 는 검사 밖이었다.
 *
 * 368: 324 가 막은 것은 **한 모양**(`N개 중 M자리`)뿐이었다. GAP 표는 같은 수를 "지금 **56자리 중 55자리**"
 *      로 적고, 그 자리에 `99자리 중 98자리` 를 심어도 두 가드가 통과했다(심어 확인했다).
 *
 * 369(366~368 리뷰 H-2·M-2·M-3·H-3): 368 의 판이 **주제를 전혀 보지 않아** 거짓 경보를 냈다 —
 *      이 문서들은 `자리` 를 네 가드에 쓴다(대비 18자리·초점 200자리·키보드 18자리·창 56자리).
 *      리뷰가 "지금 18자리 중 17자리가 키보드로 닿는다" 를 심어 **창 가드의 낡은 수**로 신고되는 것을
 *      보였고(재현했다), 324 가 리뷰 M-4 를 받아 좁혀 둔 것을 368 이 다시 넓힌 셈이다.
 *      → 수 앞 60자(같은 칸 안)에 **창·모달·modal-a11y** 중 하나를 요구한다. 두 모양 모두에 건다.
 *
 *      인용 면제도 **표의 칸 단위**로 좁혔다. 전에는 줄 시작부터 `"` 홀짝을 셌는데 이 표의 Q-3 행은
 *      한 줄이 1만 자가 넘어, 앞쪽 글의 따옴표 짝이 깨지면 뒤의 모든 주장이 **조용히** 면제됐다.
 *      그리고 건너뛴 자리는 종류별로 **세어 찍는다**(과거·주제 밖·인용) — 조용한 건너뜀을 남기지 않는다.
 *
 *      **한계**(396, 388~392 리뷰 L-7): `N자리 중 M자리` 모양은 수 앞 12자에 `지금` 이 없으면
 *      **과거 서술**로 분류해 대조하지 않는다(369 의 설계다 — 그 모양은 역사 줄에 많다). 그래서
 *      지금 상태를 그 모양으로 적으려면 **`지금` 을 함께 적어야** 기계가 본다. `N개 중 M자리`
 *      모양에는 그 제약이 없다(주제어만 있으면 대조한다). 로그가 과거로 분류한 수를 찍는다.
 *
 *      `지금` 과 `당시` 가 함께 참일 수는 **없다**(당시 뒤에는 분리자만 와야 한다). 368 이 그 자리에
 *      "가까운 쪽이 이긴다" 는 우선순위 규칙을 적어 두었는데 **사실이 아니고**, 그 줄은 도달 불가였다
 *      (조합 전수로 동시 참 0회를 확인했다). 줄을 지우고 덫을 실제 갈림에 걸었다.
 */
const MODAL_SLOT_PAIR = /\*{0,2}(\d+)\*{0,2}자리 중 \*{0,2}(\d+)\*{0,2}자리/g;
const MODAL_COUNT_PAIR = /\*{0,2}(\d+)\*{0,2}개 중 (?:게이트가 여는 것 )?\*{0,2}(\d+)\*{0,2}자리/g;
/** 창 가드 이야기라는 표시 — 낱말 근접이 아니라 **같은 칸의 수 앞 60자**만 본다 */
/**
 * 창 가드 이야기인지 — **가장 가까운 주제 낱말이 이긴다** (372, 369~371 리뷰 M-5).
 *
 * 369 는 **수 앞 60자**만 봤다. 그래서 `지금 99자리 중 98자리가 창 접근성 게이트가 여는 자리입니다`
 * 처럼 주제 낱말이 **뒤**에 오면, 또 표에서 라벨이 **다른 칸**에 있으면(`| 창 접근성 | 지금 … |`)
 * 조용히 면제됐다. 넓히기만 하면 리뷰가 심은 "키보드 18자리" 류가 다시 걸리므로, 같은 `자리` 를
 * 쓰는 **다른 가드 낱말**(키보드·대비·초점)을 겨루게 두고 **수에 더 가까운 쪽**을 택한다.
 * 369 가 `지금`/`당시` 에 대해 "가까운 쪽이 이긴다" 고 **틀리게** 적어 둔 그 규칙을, 이번에는
 * 실제로 구현하고 덫으로 고정한다.
 */
// 375(372~374 리뷰 M-1): `창` 이 **창고·창구·창가·창문·창업** 에 걸렸다. 372 가 보는 범위를
//      "수 앞 60자" 에서 "같은 칸 + 라벨 칸" 으로 넓히면서 **수 뒤와 라벨 칸**이 새로
//      사정거리에 들어와, 평범한 두 문장이 창 가드의 낡은 수로 신고됐다(리뷰가 심어 보였고
//      나도 재현했다). 복합어만 인정하는 쪽으로 좁혀 보니 **GAP 표의 살아 있는 주장**
//      ("어드민 창 열한 개 … 지금 56자리 중 55자리")이 주제 밖으로 떨어졌다 — 이 글에서
//      홀로 선 `창` 은 진짜 주제어다. 그래서 **뒤에 붙어 다른 낱말이 되는 자리**만 뺀다.
// 378(375~377 리뷰 M-1): 375 의 `창(?![고구가문업])` 는 **리뷰가 심어 보인 다섯 음절만 뺀**
//      금지 목록이었다. 그래서 창작·창립·창출·창틀·창원·창조·창의·창살·창단·창간이 모두
//      "창 주제" 로 읽혀, 같은 칸에 자리 수가 있으면 **머지 관문이 거짓 실패**한다(리뷰가 재현).
//      금지 목록을 늘리는 쪽은 끝이 없으므로 **단독 토큰**일 때만 주제어로 본다 —
//      `어드민 창 열한 개`·`창 접근성`·`창 자리` 는 통과하고 복합어 열다섯 개는 전부 떨어진다(재서 확인).
// 384(378~380 리뷰 M-1): 378 의 단독 토큰은 **한국어 조사를 전부 떨어뜨렸다** — `창을`·`창이`·
//      `창은`·`창에서`·`창들` 이 주제어가 아니어서 ⑪-2 가 그 주장을 **대조하지 않았다**
//      (신고가 아니라 조용한 분류라 눈에 띄지 않는다 — 리뷰가 문서 변이로 재현했다).
//      거짓 경보를 줄이려다 **조용한 거짓 통과**를 만든 자리다. 그래서 금지 목록도 단독
//      토큰도 아닌 **조사 허용 목록**으로 바꾼다: 복합어 열다섯(창고·창구·창가·창문·창업·창작·
//      창립·창출·창틀·창원·창조·창살·창단·창간)은 둘째 음절이 조사가 아니라 그대로 떨어진다.
//      남는 겹침은 `창의` 하나뿐이다 — 홀로 선 `창의`(창의성의 뜻)는 이 문서들에 없고,
//      `창의적`·`창의성` 은 뒤에 한글이 더 붙어 떨어진다. 그 하나를 덫으로 적어 둔다.
//      조사 목록에서 **가·와·로 는 뺀다** — `창` 은 자음으로 끝나므로 그 셋은 붙지 않고(이·과·으로
//      가 붙는다), 넣어 두면 `창가`(창문 옆)·`창와`·`창로` 가 주제어로 읽힌다. 실제로 첫 판에서
//      **내 덫이 창가를 잡았다** — 목록을 먼저 쓰고 재니 그 자리가 드러났다.
// 390(384~387 리뷰 M-6): 384 는 **조사 하나**만 봤다 — `창에서는`·`창들이`·`창에도`·`창으로만`·
//      `창까지도`·`창마다의`·`창과의`·`창에서만` 처럼 **겹친 조사**가 조용히 주제 밖이었다
//      (리뷰가 열두 모양을 재 보였다). `+` 로 겹침을 허용하고 `뿐·이나·라도` 를 더한다 —
//      복합어 열아홉(창고·창구·창가·창문·창업·창작·창립·창출·창틀·창원·창조·창살·창단·창간·
//      창의성·창의적·창호·창포·창녕)은 둘째 음절이 목록 밖이라 그대로 떨어진다(표로 확인).
const MODAL_PARTICLE = '을|이|은|는|에서|에|과|도|들|만|까지|의|으로|부터|마다|보다|처럼|조차|밖에|뿐|이나|라도';
const MODAL_TOPIC = new RegExp(`(?<![가-힣])창(?:(?:${MODAL_PARTICLE})+)?(?![가-힣])|모달|modal-a11y`, 'g');
const OTHER_TOPIC = /키보드|대비|초점|keyboard|contrast|focus/g;
/** 표 행이면 그 수가 든 칸의 끝(다음 `|`), 아니면 줄 끝 */
function cellEnd(text, at) {
  const lineEnd = text.indexOf('\n', at) === -1 ? text.length : text.indexOf('\n', at);
  const bar = text.indexOf('|', at);
  return bar !== -1 && bar < lineEnd ? bar : lineEnd;
}
/** 표 행의 첫 칸(라벨) — 주제가 거기 적히는 모양이 흔하다 */
function rowLabel(text, at) {
  const lineStart = text.lastIndexOf('\n', at) + 1;
  if (text[lineStart] !== '|') return null;
  const second = text.indexOf('|', lineStart + 1);
  if (second === -1 || second > at) return null;
  return { from: lineStart + 1, to: second };
}
function modalTopicNear(text, at) {
  const from = cellStart(text, at);
  const to = cellEnd(text, at);
  const hay = [{ from, to }];
  const label = rowLabel(text, at);
  if (label) hay.push(label);
  let best = null;
  for (const span of hay) {
    const seg = text.slice(span.from, span.to);
    for (const [re, kind] of [[MODAL_TOPIC, true], [OTHER_TOPIC, false]]) {
      re.lastIndex = 0;
      for (let m = re.exec(seg); m !== null; m = re.exec(seg)) {
        const pos = span.from + m.index;
        const dist = pos < at ? at - pos : pos - at;
        if (best === null || dist < best.dist) best = { dist, modal: kind };
      }
    }
  }
  return best !== null && best.modal;
}
/** 표 행이면 그 수가 든 **칸**의 시작, 아니면 줄 시작 (369, 리뷰 M-2) */
function cellStart(text, at) {
  const lineStart = text.lastIndexOf('\n', at) + 1;
  if (text[lineStart] !== '|') return lineStart;
  const bar = text.lastIndexOf('|', at);
  return bar > lineStart ? bar + 1 : lineStart;
}
function modalSlotClaims(text, rel) {
  const out = [];
  const taken = [];
  const look = (at) => {
    const from = cellStart(text, at);
    const span = text.slice(from, at);
    return {
      quoted: (span.match(/"/g) || []).length % 2 === 1,
      topic: modalTopicNear(text, at),
    };
  };
  const add = (m, total, covered, kind) => out.push({ rel, raw: m[0], total, covered, kind });
  for (const m of text.matchAll(MODAL_COUNT_PAIR)) {
    taken.push([m.index, m.index + m[0].length]);
    const { quoted, topic } = look(m.index);
    if (quoted) { add(m, Number(m[1]), Number(m[2]), 'quoted'); continue; }
    if (markedPast(text, m.index)) { add(m, Number(m[1]), Number(m[2]), 'past'); continue; }
    if (!topic) { add(m, Number(m[1]), Number(m[2]), 'offtopic'); continue; }
    add(m, Number(m[1]), Number(m[2]), 'now');
  }
  for (const m of text.matchAll(MODAL_SLOT_PAIR)) {
    if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const { quoted, topic } = look(m.index);
    if (quoted) { add(m, Number(m[1]), Number(m[2]), 'quoted'); continue; }
    // 수 **바로 앞**의 `지금` 만 지금 주장이다 — `당시` 와 함께 참일 수는 없다(369 에서 전수 확인)
    const now = /지금[\s—–\-:,·*]{0,4}$/.test(text.slice(Math.max(0, m.index - 12), m.index));
    if (!now) { add(m, Number(m[1]), Number(m[2]), 'past'); continue; }
    if (!topic) { add(m, Number(m[1]), Number(m[2]), 'offtopic'); continue; }
    add(m, Number(m[1]), Number(m[2]), 'now');
  }
  return out;
}

/**
 * 368: 대조할 주장만 고른다 — 비교부 안에 `filter(c => c.kind !== 'past')` 를 적어 두면
 *      셀프테스트가 그 줄을 볼 수 없다(364 H-1 에서 겪은 모양: 비교기만 찔러 배선이 덫 0종).
 */
function nowSlotClaims(claims) { return claims.filter(c => c.kind === 'now'); }
function pastSlotClaims(claims) { return claims.filter(c => c.kind === 'past'); }
const skippedSlotClaims = claims => claims.filter(c => c.kind === 'quoted' || c.kind === 'offtopic');

/**
 * 369(리뷰 H-1·M-3): **주장이 0개면 통과가 아니다.** 368 까지는 모양을 조금만 바꿔 적으면
 * (`지금` 한 낱말을 지우는 것만으로도) 대조 대상이 0개가 되고 가드는 조용히 통과했다.
 * 모양을 열거하는 쪽은 끝이 없으므로 **바닥**을 둔다 — 창 가드를 적은 문서에는 지금 주장이
 * 하나 이상 있어야 하고, 전체가 0개면 ⑪-2 가 꺼진 것이다. 366 이 ②-2 에서 쓴 "본검사가
 * 스스로 입력을 검사" 와 같은 장치다(그때도 리뷰가 "절반에 덫이 없다" 고 지적했다).
 */
const MODAL_GUARD_MENTION = /check:modal-a11y|창 자리/;
/**
 * 369(리뷰 M-3): **대조한 수가 지금 주장 수와 같아야 한다.** 비교부를 끄거나(`if (false)`),
 * 과거 쪽을 대조하거나, 수집을 지워도 전에는 조용히 통과했다(리뷰가 변이 셋으로 보였다).
 * 배선은 셀프테스트가 볼 수 없으므로 **본검사가 스스로 센다** — 366 의 ②-2 와 같은 장치.
 */
function comparedCountProblems(claimed, compared) {
  if (claimed === compared) return [];
  return [`창 자리 지금 주장 ${claimed}개 중 ${compared}개만 대조했다 — ⑪-2 의 배선이 끊겼다(369)`];
}

function slotFloorProblems(docs) {
  const out = [];
  let total = 0;
  for (const { rel, text, claims } of docs) {
    const now = claims.filter(c => c.kind === 'now');
    total += now.length;
    if (!MODAL_GUARD_MENTION.test(text)) continue;
    if (now.length === 0) out.push(`${rel}: 창 접근성 가드를 적으면서 **지금 주장이 하나도 없다** — 표기를 바꿔 ⑪-2 를 끈 것일 수 있다(369)`);
  }
  if (docs.length > 0 && total === 0) out.push('창 자리 "지금" 주장이 어느 문서에도 없다 — ⑪-2 가 아무것도 대조하지 않는다(369)');
  return out;
}

/** outbox 테스트 수 주장(321) */
function outboxClaims(text, rel) {
  const out = [];
  // 324(321~323 리뷰 M-1): `N/N` 만 보던 탓에 `test:outbox 9` (슬래시 없음)가 **세션 시작 문서에
  // 그대로 남아** 있었다 — 321 이 그 피해를 막겠다고 만든 검사가 같은 피해를 놓쳤다. 두 표기를 다 본다.
  for (const m of text.matchAll(/outbox[^\n]{0,40}?(\d+)\s*\/\s*(\d+)|test:outbox[`\s*]*(\d+)(?![\d/])/g)) {
    if (markedPast(text, m.index)) continue;
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    if ((text.slice(lineStart, m.index).match(/"/g) || []).length % 2 === 1) continue;
    out.push({ rel, raw: m[0].slice(0, 40), n: Number(m[2] ?? m[3]) });
  }
  return out;
}

/** 문서가 주장하는 숫자들 */
function claimedNumbers(text) {
  const out = { rules: [], testids: [], libUnits: [], ranges: [], cumulative: [], reviews: [], reviewsFrom: [], reviewRuns: [] };
  const fresh = m => !markedPast(text, m.index, m[0].length);
  // 285(리뷰 M-2): 문구를 좁게 보던 탓에 `lib-units.spec.ts 160건`·`lib-units(165개)`·맨 `231함수` 가
  // 전부 가드 밖이었다. 283 이 기계가 보던 표현을 지우고 못 보는 표현만 남겨 한 묶음 뒤 낡은 적도 있다.
  for (const m of text.matchAll(/(\d+)\s*모듈/g)) if (fresh(m)) out.rules.push({ modules: Number(m[1]), fns: null, raw: m[0] });
  for (const m of text.matchAll(/(\d+)\s*함수/g)) if (fresh(m)) out.rules.push({ modules: null, fns: Number(m[1]), raw: m[0] });
  // 312: `N칸 중 M칸` 만 보던 탓에 **"화면 칸 222개 중 217개"**(NEXT-ACTION) 가 검사 밖이었다 —
  // 311 은 이 넓히기를 셀프테스트 라벨에만 적고 **실제로는 넣지 않았다**(라벨이 거짓이었다).
  // 317(312~315 리뷰 L-6): `칸 224개 중 219개`(앞의 "화면" 없음)·`화면칸`(붙여쓰기)도 같은 주장이다
  for (const m of text.matchAll(/(\d+)칸 중 (\d+)칸|(?:화면\s*)?칸 (\d+)개 중 (\d+)개/g)) {
    if (!fresh(m)) continue;
    const total = Number(m[1] ?? m[3]);
    const covered = Number(m[2] ?? m[4]);
    out.testids.push({ total, covered, raw: m[0] });
  }
  // 291(리뷰 M-4): 묶음 범위·누계·리뷰 건수 — 묶음마다 바뀌어 가장 빨리 낡는다
  // 383(열한 번째 조용한 자리): 전에는 `묶음 155~N(M개)` 처럼 **닫는 괄호까지** 요구했다. 그런데
  //      세션 시작 문서의 실제 표기는 `묶음 155~382(227개 — 묶음 161 은 없다…)` 로 괄호 안에
  //      설명이 이어진다 → **개수가 어느 검사에도 걸리지 않았다**(227 을 999 로 바꿔도 조용했다.
  //      pre-push 훅을 시험하려고 그 수를 망가뜨렸는데 가드가 통과해서 알았다). 범위 끝 번호만
  //      ② 의 ranges 쪽에서 검사되고 있었다. 이제 `개` 뒤에 숫자만 오지 않으면 누계로 읽는다.
  for (const m of text.matchAll(/누계 155~(\d+) 묶음 (\d+)개|묶음 155~(\d+)\s*\((\d+)개(?!\d)/g)) {
    if (fresh(m)) out.cumulative.push({ end: Number(m[1] ?? m[3]), count: Number(m[2] ?? m[4]), raw: m[0] });
  }
  // 294(리뷰 M-4): 전에는 `묶음 NNN~MMM` 어순만 봐서 **"출장 기간에 218~290 묶음 73개"** 가 비켜 갔다.
  // 같은 줄에 "묶음" 이 있으면 범위로 보고, 같은 줄의 `묶음 N개`·`N묶음` 은 **그 범위의 묶음 수**와 맞춘다.
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('묶음')) continue;
    // 298(293~296 리뷰 M-4): 294 는 **면제가 기본**이었다 — 자기 범위 표시 셋(개수 동반·앞의 "묶음"·힌트)
    // 중 하나도 없으면 검사하지 않았다. 그래서 "지금까지 218~290 을 끝냈습니다" 처럼 **조금만 다르게 쓰면
    // 낡은 주장이 그대로 통과**했다(리뷰가 샌드박스로 재현). 이제 "묶음" 이 있는 줄의 범위는 **기본으로 검사**하고,
    // **참조 표시**가 있는 자리만 면제한다 — 294 가 덫으로 고정한 거짓 경고 7건(리뷰·exe·주기)은 그 목록이 그대로 막는다.
    const SCOPE_HINT = /완료 묶음|묶음 범위|출장 기간|지점이 보는 변화|끝낸 묶음|마친 묶음|진행 묶음|지금까지|현재까지/;
    // 개수 표기는 **그 앞의 가장 가까운 범위**에만 붙인다 — 한 줄에 범위가 둘이면(`155~264 묶음 110개 … (263~265 리뷰)`)
    // 모두에 붙여 엉뚱한 자리를 "맞지 않는다" 고 말했다 (294, 넓히면서 생긴 거짓 경고)
    // `3~4묶음마다` 는 개수가 아니라 **주기**다 — 개수로 세면 엉뚱한 범위에 붙는다 (294)
    const counts = [...line.matchAll(/묶음 (\d+)개|(?<![~\d])(\d+)묶음(?!마다)/g)].map(c => ({ at: c.index, n: Number(c[1] ?? c[2]), raw: c[0] }));
    const ranges = [...line.matchAll(/(\d{3,4})\s*~\s*(\d{3,4})/g)]; // 298(리뷰 LOW-7): 네 자리가 되면 `1000~1002` 를 `000~100` 으로 읽었다
    for (const m of ranges) {
      if (/^\s*\(\d+개\)/.test(line.slice(m.index + m[0].length, m.index + m[0].length + 12))) continue; // 누계 표기는 cumulative 가 센다
      if (/누계 155~/.test(line.slice(Math.max(0, m.index - 6), m.index + 4))) continue;
      if (markedPast(line, m.index, m[0].length)) continue;
      const end = m.index + m[0].length;
      const after = counts.filter(c => c.at > m.index);
      // 개수는 **바로 뒤**(15자 안)에 붙은 것만 그 범위의 것이다 — "271~273 뒤 … 3~4묶음마다" 처럼 한 줄에
      // 멀리 떨어진 개수를 끌어다 쓰면 엉뚱한 자리를 "맞지 않는다" 고 말한다 (294)
      const near = after.length > 0 && after[0].at - end <= 15 && !ranges.some(r => r.index > m.index && r.index < after[0].at);
      const owned = near ? after[0] : null;
      // **자기 범위 표시**가 있는 자리만 본다 — 개수 동반·바로 앞의 "묶음"·앞 30자의 자기 범위 말.
      // 298 에서 "표시가 없으면 기본 검사" 로 뒤집어 봤더니 **역사 줄에 거짓 경고 10건**이 났다
      // (`(완료 278~282)`·`155~183 은 v1.0.62 로 릴리스됨`·갭 표의 `225~230`). 낡은 주장을 막으려고
      // 과거 기록을 고치게 만드는 것은 이 가드가 금지하는 바로 그 일이다(리뷰 M-7 과 같은 이유).
      // 301(297~299 리뷰 M-7): 298 은 이 자리에 "리뷰 M-4 의 걱정은 검사 ⑥ 에서 막는다" 고 적었는데 **사실과 다르다** —
      // ⑥ 은 "표시된 범위가 **하나라도** 있는지" 만 본다. 올바른 한 줄이 이미 있으면 ⑥ 은 만족되고, 같은 문서에
      // **표시 없는 낡은 자기 주장을 새로 적어도** 아무 검사가 없다. 그래서 자기 범위를 뜻하는 말을 넓혔다
      // (끝낸/마친 묶음·지금까지·현재까지·진행 묶음) — 그래도 "표시 없이 적으면 ② 밖" 이라는 한계는 남는다.
      const prefixed = /묶음\s*$/.test(line.slice(Math.max(0, m.index - 4), m.index));
      const hinted = SCOPE_HINT.test(line.slice(Math.max(0, m.index - 30), m.index));
      if (!owned && !prefixed && !hinted) continue;
      out.ranges.push({
        start: Number(m[1]), end: Number(m[2]), raw: m[0],
        count: owned ? owned.n : null,
        countRaw: owned ? owned.raw : null,
      });
    }
  }
  for (const m of text.matchAll(/REVIEW-\*\.md[^\d]{0,4}(\d+)\s*건/g)) if (fresh(m)) out.reviews.push({ count: Number(m[1]), raw: m[0] });
  // 335: **부분 집합 주장** — "기록 28개(`docs/REVIEW-*.md` 중 218 번 이상을 다루는 것)".
  // 전체 건수와 다른 수라서 기존 검사가 보지 못했고, 오너가 가장 먼저 읽는 문서에서 낡아 있었다.
  for (const m of text.matchAll(/기록\s*(\d+)\s*개\*{0,2}\(`?docs\/REVIEW-\*\.md`?\s*중\s*(\d+)\s*번\s*이상/g)) {
    if (fresh(m)) out.reviewsFrom.push({ count: Number(m[1]), from: Number(m[2]), raw: m[0] });
  }
  // 341(335~340 리뷰 H-1): "독립 리뷰 **40회**(이 기간만 25회)" 가 실측 42/28 과 어긋난 채
  // 세션 시작 문서에 있었다. ⑬ 은 "기록 N개(REVIEW-*.md 중 …)" 꼴만 봐서 이 말투를 지나쳤다.
  // 리뷰 1회 = 기록 1건이므로 전체는 파일 수와 같아야 하고, "이 기간만" 은 그 문서가 선언한
  // 범위 시작 번호로 센 값 **중 하나**와 같아야 한다(문서가 155~·218~ 둘을 선언하므로).
  for (const m of text.matchAll(/독립 리뷰 \*{0,2}(\d+)회\*{0,2}(?:\s*\(이 기간만 \*{0,2}(\d+)회)?/g)) {
    if (fresh(m)) out.reviewRuns.push({ total: Number(m[1]), subset: m[2] ? Number(m[2]) : null, raw: m[0] });
  }
  // lib-units 뒤에 공백·괄호·`.spec.ts` 가 끼어도 센다(개·건 둘 다)
  for (const m of text.matchAll(/lib-units(?:\.spec\.ts)?[^\d]{0,4}(\d+)\s*(?:개|건)/g)) out.libUnits.push({ count: Number(m[1]), raw: m[0] });
  return out;
}

/**
 * 시험 선언 세기(368) — **열 상관없이** 센다. 주석 줄은 세지 않는다.
 * 367 의 H-2: 열 0 만 세어 도움 함수 안의 선언을 못 보고 '선언 256개' 라고 적었다(실제 257).
 */
function countTestDecls(text) {
  let total = 0; let indented = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trimStart();
    // 369(리뷰 H-3): 전에는 여기서 `//`·`*` 로 시작하는 줄을 건너뛰었는데 **막는 것이 0이었다** —
    //      아래 `^test` 가 이미 그 줄을 떨어뜨린다(주석 접두 7종으로 도달 0회 확인). 죽은 줄을 지웠다.
    //      주석 줄을 세지 않는다는 성질은 그대로이고, 그것을 보는 덫은 아래 정규식에 걸려 있다.
    if (!/^test(\.\w+)?\s*\(/.test(t)) continue;
    total += 1;
    if (line !== t) indented += 1;
  }
  return { total, indented };
}

/** 지금 세어 나오는 값 */
function liveNumbers() {
  const run = args => {
    const r = spawnSync('node', args, { cwd: ROOT, encoding: 'utf8' });
    return (r.stdout || '') + (r.stderr || '');
  };
  const rules = /순수 규칙 (\d+)개 모듈, export 함수 (\d+)개/.exec(run(['scripts/check-rule-coverage.mjs']));
  const ids = /화면 칸 (\d+)개 중 스펙이 보는 것 (\d+)개/.exec(run(['scripts/check-testid-coverage.mjs']));
  // 368: 전에는 `startsWith('test(')` 로 **열 0** 만 셌다. 367 이 바로 그 모양으로 틀렸다 —
  //      `e2e/a11y-shared.ts:71` 의 들여쓴 선언을 못 보고 '선언 256개' 라고 적었다(실제 257).
  //      이 파일은 지금 전부 열 0 이라 수가 같지만, 한 줄만 들여쓰면 조용히 줄어드는 잠복 결함이었다.
  //      몇 개가 들여쓰여 있는지도 함께 찍어 수를 설명할 수 있게 한다.
  const unitCounts = countTestDecls(read('e2e/lib-units.spec.ts'));
  const units = unitCounts.total;
  const roadmap = read(ROADMAP);
  const newestBatch = Math.max(...batchLines(roadmap).map(l => l.no));
  // 341(335~340 리뷰 M-5): 전에는 누계를 **로드맵이 스스로 적은 값**으로 믿었다("155~164 는 형식이 달라
  // 전수 집계를 할 수 없다"). 느슨한 모양(`- [x] NNN`)으로 세면 그 열 줄도 세어지므로 **실측**한다.
  // 그 가정 때문에 "묶음 186개" 가 통과했는데 실제는 185개였다 — 묶음 **161 이 없다**(162 줄이 순서를 바꿨다).
  // 340-155+1 같은 산수를 그대로 적으면 또 어긋나므로, 틀렸을 때 **빠진 번호**를 함께 말한다.
  const cums = [...roadmap.matchAll(/누계 155~(\d+) 묶음 (\d+)개/g)];
  const lastCum = cums.length > 0 ? cums[cums.length - 1] : null;
  const allNos = allBatchNos(roadmap);
  const cumReal = allNos.filter(n => n >= 155 && n <= newestBatch).length;
  const missingNos = [];
  for (let n = 155; n <= newestBatch; n += 1) if (!allNos.includes(n)) missingNos.push(n);
  // 범위 안의 묶음 수는 셀 수 있다 — `- [x] NNN — ` 형식이 쓰이기 시작한 165 번부터 (294, 리뷰 M-4)
  const UNIFORM_FROM = 165;
  // 341: 155~164 까지 세는 느슨한 모양을 쓴다 — 전에는 165 번부터만 세어 "155~340(186개)" 를 못 봤다
  const countInRange = (start, end) => allBatchNos(roadmap).filter(n => n >= start && n <= end).length;
  const reviewFiles = fs.readdirSync(path.join(ROOT, 'docs')).filter(x => /^REVIEW-.*\.md$/.test(x)).length;
  // 335: 부분 집합 실측 — 파일 이름의 **첫 묶음 번호**가 N 이상인 것을 센다
  const reviewNames = fs.readdirSync(path.join(ROOT, 'docs')).filter(x => /^REVIEW-\d+-\d+-\d{4}-\d{2}-\d{2}\.md$/.test(x));
  const reviewsFromCount = from => reviewNames.filter(x => Number(x.replace('REVIEW-', '').split('-')[0]) >= from).length;
  if (!rules || !ids) {
    // 이 가드는 다른 두 가드의 출력을 세므로, 그쪽이 실패하면 여기서 숫자를 읽을 수 없다.
    // 남의 실패를 떠안고 스택 트레이스로 끝내지 않고 **무엇을 먼저 고쳐야 하는지** 적는다 (285, 리뷰 LOW)
    console.error('[check-docs-claims] 숫자를 셀 수 없다 — 먼저 통과해야 하는 가드:');
    if (!rules) console.error('  - npm run check:rules (순수 규칙 커버리지)');
    if (!ids) console.error('  - npm run check:testids (화면 칸 커버리지)');
    console.error('  이 가드는 그 두 출력을 세어 "지금 상태" 문서의 숫자와 맞춥니다.');
    process.exit(2);
  }
  return {
    modules: Number(rules[1]), fns: Number(rules[2]), idTotal: Number(ids[1]), idCovered: Number(ids[2]), libUnits: units,
    newestBatch, cumCount: cumReal, cumClaimed: lastCum ? Number(lastCum[2]) : null, missingNos,
    reviewFiles, reviewsFromCount, countInRange, UNIFORM_FROM,
  };
}

function selftest() {
  const c = claimedNumbers('가드는 54모듈·231함수 를 센다. 화면 칸 222칸 중 217칸. lib-units 165개.');
  if (c.rules.length !== 2 || c.rules[0].modules !== 54 || c.rules[1].fns !== 231) { console.error(`[selftest] 모듈·함수 추출 실패: ${JSON.stringify(c.rules)}`); process.exit(1); }
  // 285(리뷰 M-2): 좁은 문구만 보던 세 형태도 센다
  const wide = claimedNumbers('e2e/lib-units.spec.ts 160건, lib-units(165개), 그리고 231함수');
  if (wide.libUnits.length !== 2 || wide.libUnits[0].count !== 160 || wide.libUnits[1].count !== 165) { console.error(`[selftest] lib-units 넓게 보기 실패: ${JSON.stringify(wide.libUnits)}`); process.exit(1); }
  if (!wide.rules.some(r => r.fns === 231)) { console.error('[selftest] 맨 함수 수 추출 실패'); process.exit(1); }
  if (c.testids.length !== 1 || c.testids[0].covered !== 217) { console.error('[selftest] 칸 추출 실패'); process.exit(1); }
  if (c.libUnits.length !== 1 || c.libUnits[0].count !== 165) { console.error('[selftest] lib-units 추출 실패'); process.exit(1); }
  const b = batchLines('- [x] 243 — 무언가 (11-26 10:00): 커밋 abc1234. 끝\n- [ ] 999 — 아직\n- [x] 100 — 옛 묶음 해시 없음');
  if (b.length !== 2 || b[0].no !== 243) { console.error(`[selftest] 묶음 줄 추출 실패: ${JSON.stringify(b.map(x => x.no))}`); process.exit(1); }
  if (hashOf(b[0].line) !== 'abc1234' || hashOf(b[1].line) !== null) { console.error('[selftest] 해시 추출 실패'); process.exit(1); }
  // 291(리뷰 M-4·M-7): 묶음 범위·누계·리뷰 건수와 "당시" 면제
  // 301(리뷰 M-7): 넓힌 자기 범위 말
  const widened = claimedNumbers('- 끝낸 묶음: 218~290');
  if (widened.ranges.length !== 1) { console.error('[selftest] 넓힌 자기 범위 말 덫 실패'); process.exit(1); }
  const n291 = claimedNumbers('묶음 218~290 진행. 묶음 155~290(136개). docs/REVIEW-*.md 31건.');
  if (n291.ranges.length !== 1 || n291.ranges[0].end !== 290) { console.error(`[selftest] 묶음 범위 추출 실패: ${JSON.stringify(n291.ranges)}`); process.exit(1); }
  // 294(리뷰 M-4): 어순이 반대인 "출장 기간에 218~290 묶음 73개" 도 범위·개수로 잡는다
  const wideOrder = claimedNumbers('출장 기간에 218~290 묶음 73개를 끝냈습니다.');
  if (wideOrder.ranges.length !== 1 || wideOrder.ranges[0].count !== 73) { console.error(`[selftest] 어순 반대 범위 덫 실패: ${JSON.stringify(wideOrder.ranges)}`); process.exit(1); }
  const noBatchWord = claimedNumbers('전화 218~290 사이로 연락');
  if (noBatchWord.ranges.length !== 0) { console.error('[selftest] 묶음 없는 줄 덫 실패'); process.exit(1); }
  // 294: 특정 묶음 묶음을 가리키는 **참조**는 자기 범위가 아니다 — 검사하지 않는다
  const ref = claimedNumbers('exe 재빌드(288~290 포함, 묶음 기록). 독립 리뷰(196~198) 반영.');
  if (ref.ranges.length !== 0) { console.error(`[selftest] 참조 면제 덫 실패: ${JSON.stringify(ref.ranges)}`); process.exit(1); }
  // 298(리뷰 M-4): 표시가 없는 범위는 ② 가 보지 않는다(역사 줄을 고치게 만들지 않으려고) —
  // 그 대신 검사 ⑥ 이 "표시된 범위가 문서에 하나도 없으면" 실패한다. 둘이 짝이다.
  // 301(리뷰 M-7): '지금까지' 는 이제 자기 범위 말이다 — 298 때 빠져나간 그 문장이 검사에 들어온다
  const nowChecked = claimedNumbers('지금까지 218~290 을 끝냈습니다(묶음 목록은 로드맵에).');
  if (nowChecked.ranges.length !== 1) { console.error('[selftest] 넓힌 말이 검사에 들어와야 한다'); process.exit(1); }
  // 그래도 아무 말도 없는 문장은 ② 밖이다 — 그 한계는 머리말에 적어 둔다
  const plain = claimedNumbers('그동안 218~290 을 했습니다(묶음 목록은 로드맵에).');
  if (plain.ranges.length !== 0) { console.error(`[selftest] 표시 없는 범위는 ② 밖이어야 한다: ${JSON.stringify(plain.ranges)}`); process.exit(1); }
  const marked = claimedNumbers('- **완료 묶음**: 218~290');
  if (marked.ranges.length !== 1) { console.error('[selftest] 표시된 범위 수집 실패'); process.exit(1); }
  // 298(리뷰 LOW-6·LOW-7)
  const past2 = claimedNumbers('당시(11-24) 54모듈 이었다');
  if (past2.rules.length !== 0) { console.error('[selftest] 당시(괄호) 덫 실패'); process.exit(1); }
  const past3 = claimedNumbers('당시 기준 54모듈 이었다');
  if (past3.rules.length !== 0) { console.error('[selftest] 당시 기준 덫 실패'); process.exit(1); }
  const four = claimedNumbers('묶음 1000~1002 진행');
  if (four.ranges.length !== 1 || four.ranges[0].end !== 1002) { console.error(`[selftest] 네 자리 묶음 덫 실패: ${JSON.stringify(four.ranges)}`); process.exit(1); }
  const mixedLine = claimedNumbers('- **완료 묶음**: 218~293 (PR #58). 리뷰 반영(285~287)·3~4묶음마다 exe');
  if (mixedLine.ranges.length !== 1 || mixedLine.ranges[0].end !== 293) { console.error(`[selftest] 한 줄에 섞인 참조 덫 실패: ${JSON.stringify(mixedLine.ranges)}`); process.exit(1); }
  const scoped = claimedNumbers('- **완료 묶음**: 218~293 (PR #58, 묶음 기록)');
  if (scoped.ranges.length !== 1 || scoped.ranges[0].end !== 293) { console.error(`[selftest] 자기 범위 덫 실패: ${JSON.stringify(scoped.ranges)}`); process.exit(1); }
  // 294(리뷰 M-5): "당시" 는 **그 숫자 앞**만 면제한다 — 뒤의 현재 숫자는 계속 검사
  const mixed = claimedNumbers('11-24 당시 54모듈 → 지금 99모듈');
  if (mixed.rules.length !== 1 || mixed.rules[0].modules !== 99) { console.error(`[selftest] 당시 범위 덫 실패: ${JSON.stringify(mixed.rules)}`); process.exit(1); }
  if (n291.cumulative.length !== 1 || n291.cumulative[0].count !== 136) { console.error(`[selftest] 누계 추출 실패: ${JSON.stringify(n291.cumulative)}`); process.exit(1); }
  if (n291.reviews.length !== 1 || n291.reviews[0].count !== 31) { console.error(`[selftest] 리뷰 건수 추출 실패: ${JSON.stringify(n291.reviews)}`); process.exit(1); }
  // 335(검사 ⑬): 부분 집합 주장("기록 N개(REVIEW-*.md 중 NNN 번 이상을 다루는 것)")을 뽑아내는가.
  // 오너가 가장 먼저 읽는 브리핑 §1 에서 이 수가 낡아 있었는데 전체 건수만 보던 ② 는 못 봤다.
  {
    const sub = claimedNumbers('이 기간 분만 **기록 28개**(`docs/REVIEW-*.md` 중 218 번 이상을 다루는 것)이고');
    if (sub.reviewsFrom.length !== 1 || sub.reviewsFrom[0].count !== 28 || sub.reviewsFrom[0].from !== 218) {
      console.error(`[selftest] 부분 집합 리뷰 수 추출 실패: ${JSON.stringify(sub.reviewsFrom)}`); process.exit(1);
    }
    const none = claimedNumbers('리뷰 기록은 `docs/REVIEW-*.md` 42건이고');
    if (none.reviewsFrom.length !== 0) { console.error('[selftest] 전체 건수를 부분 집합으로 오인'); process.exit(1); }
    const past = claimedNumbers('11-25 당시 기록 24개(`docs/REVIEW-*.md` 중 218 번 이상을 다루는 것)');
    if (past.reviewsFrom.length !== 0) { console.error('[selftest] "당시" 가 붙은 과거 수를 세었다'); process.exit(1); }
  }
  const past = claimedNumbers('11-24 당시 54모듈 이었다. 당시 묶음 155~285(131개) 였다.');
  if (past.rules.length !== 0 || past.cumulative.length !== 0) { console.error(`[selftest] "당시" 면제 실패: ${JSON.stringify(past)}`); process.exit(1); }
  const dated = claimedNumbers('11-25 저녁~ 묶음 218~285 를 했다');  // 날짜만 있으면 면제되지 않는다(M-4 가 찾은 자리)
  if (dated.ranges.length !== 1) { console.error('[selftest] 날짜만 있는 줄 면제 금지 실패'); process.exit(1); }
  // 291(리뷰 M-5): 브랜치 이름 뒤 마침표를 먹지 않는다
  const br = /feat\/[A-Za-z0-9_\/-]+(?:\.[A-Za-z0-9_\/-]+)*/.exec('브랜치 feat/post-v1.0.63-2026-11-25.');
  if (br[0] !== 'feat/post-v1.0.63-2026-11-25') { console.error(`[selftest] 브랜치 마침표 덫 실패: ${br[0]}`); process.exit(1); }
  // 307: 표 열 수 — 칸이 밀린 행을 잡고, 이스케이프한 파이프와 "표가 아닌 글" 은 잡지 않는다
  const tbl = tableProblems('| # | 요청 | 상태 |\n|---|---|---|\n| 1 | 가 | 나 |\n| 2 | 가 | 나 | 다 |', 'x.md');
  if (tbl.length !== 1 || !/칸이 4개다/.test(tbl[0])) { console.error('[selftest] 표 열 수 덫 실패: ' + JSON.stringify(tbl)); process.exit(1); }
  if (tableProblems('| # | 값 |\n|---|---|\n| 1 | data \\| jsonb |', 'x.md').length !== 0) { console.error('[selftest] 이스케이프 파이프 면제 덫 실패'); process.exit(1); }
  if (tableProblems('| 이건 표가 아니다 |\n그냥 글', 'x.md').length !== 0) { console.error('[selftest] 구분 줄 없는 표 면제 덫 실패'); process.exit(1); }
  // 312: "화면 칸 N개 중 M개" 도 같은 주장으로 모은다(311 의 라벨이 이 덫 없이 그렇게 적혀 있었다)
  const idsForm = claimedNumbers('화면 칸 222개 중 217개가 스펙에 닿는다.');
  if (idsForm.testids.length !== 1 || idsForm.testids[0].total !== 222 || idsForm.testids[0].covered !== 217) {
    console.error('[selftest] 화면 칸 개수형 덫 실패: ' + JSON.stringify(idsForm.testids)); process.exit(1);
  }
  const idsPast = claimedNumbers('당시 화면 칸 222개 중 217개였다.');
  if (idsPast.testids.length !== 0) { console.error('[selftest] 개수형 "당시" 면제 덫 실패'); process.exit(1); }
  // 312: 줄표·쉼표가 끼어도 과거 표시다
  for (const dash of ['당시 — 화면 칸 222개 중 217개', '당시, 화면 칸 222개 중 217개', '당시(11-26) — 화면 칸 222개 중 217개']) {
    if (claimedNumbers(dash).testids.length !== 0) { console.error('[selftest] 줄표 끼운 "당시" 면제 덫 실패: ' + dash); process.exit(1); }
  }
  if (claimedNumbers('화면 칸 222개 중 217개').testids.length !== 1) { console.error('[selftest] 표시 없는 개수형은 검사한다 덫 실패'); process.exit(1); }
  // 311(리뷰 L-1): 코드 펜스 안의 표는 보기용이라 검사하지 않는다
  if (tableProblems('```markdown\n| # | 내용 | 상태 |\n|---|---|---|\n| 1 | 가 |\n```', 'x.md').length !== 0) { console.error('[selftest] 코드 펜스 면제 덫 실패'); process.exit(1); }
  // 310: 중간 칸이 비면 잡는다(마지막 칸이 비는 것은 "아직 없음" 이라 잡지 않는다)
  const midEmpty = tableProblems('| # | 내용 | 상태 |\n|---|---|---|\n| 1 |  | 미반영 |', 'x.md');
  if (midEmpty.length !== 1 || !/2번 칸이 비어 있다/.test(midEmpty[0])) { console.error('[selftest] 중간 빈 칸 덫 실패: ' + JSON.stringify(midEmpty)); process.exit(1); }
  if (tableProblems('| # | 내용 | 상태 |\n|---|---|---|\n| 1 | 가 |  |', 'x.md').length !== 0) { console.error('[selftest] 마지막 빈 칸 면제 덫 실패'); process.exit(1); }
  // 317(리뷰 L-6): 앞의 "화면" 이 없거나 붙여쓴 꼴도 모은다
  for (const form of ['칸 224개 중 219개', '화면칸 224개 중 219개']) {
    if (claimedNumbers(form).testids.length !== 1) { console.error('[selftest] 개수형 변형 덫 실패: ' + form); process.exit(1); }
  }
  // 309: 릴리스 단계 대조 — 지금 안내는 통과해야 하고, 빠진 단계·순서 어긋남은 잡아야 한다
  if (releaseStepProblems().length !== 0) { console.error('[selftest] 릴리스 단계 대조 실패: ' + releaseStepProblems().join(' / ')); process.exit(1); }
  const runnerSrc = "{ id: 'preflight' }, { id: 'checks' }, { id: 'build' }, { id: 'verify' }";
  const okBrief = '| 단계 |\n|---|\n| preflight |\n| checks |\n| build |\n| verify |';
  if (releaseStepProblems({ runner: runnerSrc, briefing: okBrief }).length !== 0) { console.error('[selftest] 단계 대조 거짓 경보'); process.exit(1); }
  const missBrief = '| 단계 |\n|---|\n| preflight |\n| checks |\n| verify |';
  if (!releaseStepProblems({ runner: runnerSrc, briefing: missBrief }).some(p => /build 가 안내에 없다/.test(p))) { console.error('[selftest] 빠진 단계 덫 실패'); process.exit(1); }
  const orderBrief = '| 단계 |\n|---|\n| checks |\n| preflight |\n| build |\n| verify |';
  if (!releaseStepProblems({ runner: runnerSrc, briefing: orderBrief }).some(p => /순서가 실제와 다르다/.test(p))) { console.error('[selftest] 단계 순서 덫 실패'); process.exit(1); }
  // 309: 서버 테스트 수 주장 — 인용문·"당시" 는 주장이 아니고, 맨 주장은 모은다
  const stc = serverTestClaims('서버 테스트 45개가 돈다.\n첫 실행에서 "서버 자동 테스트 0건" 을 잡았다.\n당시 서버 테스트 25개였다.', 'x.md');
  if (stc.length !== 1 || stc[0].n !== 45) { console.error('[selftest] 서버 테스트 주장 수집 덫 실패: ' + JSON.stringify(stc)); process.exit(1); }
  // 340: '테스트' 라는 말 없이 "러너 **35건**" 으로 적힌 자리(GAP 0절 실사고) — 숫자 아닌 말은 세지 않는다
  const stc3 = serverTestClaims('서버 자동 테스트는 node 내장 러너 **35건**(225~230).\n러너 두 벌을 쓴다.', 'x.md');
  if (stc3.length !== 1 || stc3[0].n !== 35) { console.error('[selftest] 러너만 적힌 수 덫 실패: ' + JSON.stringify(stc3)); process.exit(1); }
  // 341(리뷰 M-6): exe 빌드 시각 주장 수집 — "당시" 는 면제
  const exeA = exeTimeClaims('- 테스트 exe: 지점·어드민 11-27 04:31/04:32 빌드\n- 11-24 당시 테스트 exe 11-24 01:02/01:03');
  if (exeA.length !== 1 || exeA[0].md !== '11-27' || exeA[0].branch !== '04:31' || exeA[0].admin !== '04:32') { console.error('[selftest] exe 시각 수집 덫 실패: ' + JSON.stringify(exeA)); process.exit(1); }
  const exeB = exeTimeClaims('- 테스트 exe(바탕화면 바로가기) = 11-26 **08:04**/08:05(지점·어드민)');
  if (exeB.length !== 1 || exeB[0].branch !== '08:04') { console.error('[selftest] exe 시각(굵게) 덫 실패: ' + JSON.stringify(exeB)); process.exit(1); }
  // 344(리뷰 M-1): 날짜 없이 시각만 적은 꼴도 모은다
  const exeD = exeTimeClaims('- 테스트 exe 19:56/19:57(184~224 포함)');
  if (exeD.length !== 1 || exeD[0].md !== null || exeD[0].branch !== '19:56') { console.error('[selftest] 날짜 없는 exe 시각 덫 실패: ' + JSON.stringify(exeD)); process.exit(1); }
  // 347(리뷰 H-1): "당시" 가 **시각 쪽**에 있는 꼴은 면제가 아니다 — 그 면제는 구분력이 없어 뗐다.
  // 과거 기록은 "11-25 당시 테스트 exe …" 처럼 **앞에서** 밝힌다(그 꼴은 markedPast 가 면제한다).
  const exeE = exeTimeClaims('- 테스트 exe(바탕화면) 11-25 당시 19:56/19:57');
  if (exeE.length !== 1) { console.error('[selftest] 시각 쪽 당시는 면제 아님 덫 실패: ' + JSON.stringify(exeE)); process.exit(1); }
  const exeF = exeTimeClaims('- 11-25 당시 테스트 exe 19:56/19:57');
  if (exeF.length !== 0) { console.error('[selftest] 앞에서 밝힌 과거 면제 덫 실패: ' + JSON.stringify(exeF)); process.exit(1); }
  // 347(리뷰 L-6): 쉼표를 넘어 무관한 시각 쌍을 집지 않는다
  const exeG = exeTimeClaims('- 테스트 exe 빌드 10분, 게이트 13:00/14:00 에 돌렸다');
  if (exeG.length !== 0) { console.error('[selftest] 쉼표 건너 시각쌍 덫 실패: ' + JSON.stringify(exeG)); process.exit(1); }
  // 347(리뷰 L-6): 인용은 주장이 아니다
  const exeH = exeTimeClaims('- 그때 가드가 "테스트 exe 19:56/19:57" 를 잡았다');
  if (exeH.length !== 0) { console.error('[selftest] exe 인용 면제 덫 실패: ' + JSON.stringify(exeH)); process.exit(1); }
  const exeC = exeTimeClaims('- 테스트 exe 는 다시 만들지 않았다(앱 변경 0건)');
  if (exeC.length !== 0) { console.error('[selftest] exe 시각 없는 줄 덫 실패'); process.exit(1); }
  // 341(335~340 리뷰 H-1): 리뷰 회수 주장 수집 — 전체와 "이 기간만", 그리고 "당시" 면제
  const rr = claimedNumbers('독립 리뷰 **40회**(이 기간만 25회) 했다.\n11-24 당시 독립 리뷰 30회.');
  if (rr.reviewRuns.length !== 1 || rr.reviewRuns[0].total !== 40 || rr.reviewRuns[0].subset !== 25) { console.error('[selftest] 리뷰 회수 수집 덫 실패: ' + JSON.stringify(rr.reviewRuns)); process.exit(1); }
  const rr2 = claimedNumbers('독립 리뷰 42회 돌렸다.');
  if (rr2.reviewRuns.length !== 1 || rr2.reviewRuns[0].subset !== null) { console.error('[selftest] 리뷰 회수(부분 없음) 덫 실패'); process.exit(1); }
  // 341(리뷰 M-5): 느슨한 모양으로 155~164 까지 센다 — 빠진 번호도 드러나야 한다
  const nos = allBatchNos('- [x] 155 PHASE 4 1/5 — 가\n- [x] 162 PHASE 5 — 나\n- [x] 165 — 다\n- 아닌 줄 170\n- [x] 2026 — 날짜');
  if (nos.join(',') !== '155,162,165') { console.error('[selftest] 느슨한 묶음 번호 덫 실패: ' + nos.join(',')); process.exit(1); }
  // 347(리뷰 L-1): 네 자리 묶음은 세고, 연도(2000 이상)는 세지 않는다
  const nos4 = allBatchNos('- [x] 999 — 가\n- [x] 1002 — 나\n- [x] 2026 — 날짜');
  if (nos4.join(',') !== '999,1002') { console.error('[selftest] 네 자리 묶음 덫 실패: ' + nos4.join(',')); process.exit(1); }
  // 341(리뷰 M-2): 브리핑 §5 에 빠진 가드를 찾는다
  const gateFake = "run('check-aaa.mjs');\nrun('check-bbb.mjs');";
  const scriptsFake = { 'check:aaa': 'node scripts/check-aaa.mjs', 'check:bbb': 'node scripts/check-bbb.mjs' };
  const briefFake = '## 4. 앞 절\n| x |\n## 5. 품질 장치\n| `npm run check:aaa` | 설명 |\n## 6. 다음 절\n| `npm run check:bbb` | 다른 절이라 세지 않는다 |';
  const missFake = missingGuardRows(briefFake, gateFake, scriptsFake);
  if (missFake.join(',') !== 'check:bbb') { console.error('[selftest] 빠진 가드 줄 덫 실패: ' + JSON.stringify(missFake)); process.exit(1); }
  const okFake = missingGuardRows(briefFake.replace('## 6. 다음 절', '| `npm run check:bbb` | 같은 절 |\n## 6. 다음 절'), gateFake, scriptsFake);
  if (okFake.length !== 0) { console.error('[selftest] 가드 줄 면제 덫 실패: ' + JSON.stringify(okFake)); process.exit(1); }
  // 321(318~320 리뷰 H-2): 파생 수(면제·남은) 주장 수집 — 가드 고르기·인용문·기준 문구의 과거 표시
  const ex1 = exemptionClaims('화면 칸 227개 중 227개, 면제 0개다.', 'x.md');
  if (ex1.length !== 1 || ex1[0].n !== 0 || ex1[0].guard.key !== 'testids') { console.error('[selftest] 면제 수 수집 덫 실패: ' + JSON.stringify(ex1.map(c => [c.n, c.guard.key]))); process.exit(1); }
  const ex2 = exemptionClaims('창 자리 56개 중 42자리 덮임, 남은 14개는 사유를 적음', 'x.md');
  if (ex2.length !== 1 || ex2[0].guard.key !== 'modal') { console.error('[selftest] 창 자리 가드 고르기 덫 실패'); process.exit(1); }
  // 윗줄의 "화면 칸" 이 아랫줄 "창 자리" 주장을 가로채지 않는다(표의 이웃 줄에서 실제로 그랬다)
  const ex3 = exemptionClaims('| check:testids | 화면 칸 227개 중 227개 |\n| check:modal-a11y | 창 자리 56개 중 42자리, 남은 14개 |', 'x.md');
  if (ex3.length !== 1 || ex3[0].guard.key !== 'modal') { console.error('[selftest] 가장 가까운 가드 덫 실패: ' + JSON.stringify(ex3.map(c => c.guard.key))); process.exit(1); }
  // 인용문·기준 문구가 과거로 표시된 자리는 주장이 아니다
  if (exemptionClaims('화면 칸 기록의 "남은 5칸" 을 고쳤다', 'x.md').length !== 0) { console.error('[selftest] 인용문 면제 덫 실패'); process.exit(1); }
  if (exemptionClaims('276~277 당시 — 화면 칸 213개 중 204개가 닿고, 남은 9개는 사유를 적어 둔다', 'x.md').length !== 0) { console.error('[selftest] 당시 물려받기 덫 실패'); process.exit(1); }
  if (exemptionClaims('승인 대기 남은 3개', 'x.md').length !== 0) { console.error('[selftest] 다른 주제 면제 덫 실패'); process.exit(1); }
  // 324(321~323 리뷰 M-4): **기준 문구가 없으면 파생 수가 아니다** — 낱말 근접만 보던 탓에
  // "화면 칸 커버리지 작업 뒤, 승인 대기 결정 중 남은 2개는…" 을 면제 수로 신고했다(거짓 경보)
  if (exemptionClaims('화면 칸 커버리지 작업 뒤, 승인 대기 결정 중 남은 2개는 다음 주에 처리한다.', 'x.md').length !== 0) { console.error('[selftest] 기준 문구 없는 수 덫 실패'); process.exit(1); }
  // 324(리뷰 M-4): 기준 문구가 **굵게** 적히면 앞 줄의 다른 쌍을 집어 **가드를 잘못 골랐다**
  const exBold = exemptionClaims('| check:testids | 227칸 중 227칸 덮임 |\n| check:modal-a11y | 창 자리 56개 중 **53자리** 덮임, 남은 3개는 사유를 적음 |', 'x.md');
  if (exBold.length !== 1 || exBold[0].guard.key !== 'modal') { console.error('[selftest] 굵은 기준 문구 덫 실패: ' + JSON.stringify(exBold.map(c => c.guard.key))); process.exit(1); }
  // 324(리뷰 M-5): 창 자리 **기준 수**도 주장이다(② 는 칸 쌍만 본다)
  const ms = modalSlotClaims('창 자리 56개 중 게이트가 여는 것 53자리\n창 자리 56개 중 **51자리** 덮임\n289 당시 — 56개 중 42자리', 'x.md');
  // 369: 368 부터 과거 자리도 kind 로 **돌려준다**(세어 찍기 위해) — 대조 대상은 nowSlotClaims 가 고른다
  const msNow = nowSlotClaims(ms);
  if (msNow.length !== 2 || msNow[0].covered !== 53 || msNow[1].covered !== 51 || pastSlotClaims(ms).length !== 1) { console.error('[selftest] 창 자리 기준 수 덫 실패: ' + JSON.stringify(ms)); process.exit(1); }
  // 324(리뷰 M-1): `test:outbox 9` (슬래시 없음)도 주장이고, 명령 이름이 아닌 글은 아니다
  const ob2 = outboxClaims('· test:updater · test:outbox 9 · mobile:prepare\nSQL 계약 10건 + outbox ⑩~⑫ 로 고정했다\n24(outbox 합치기 키 — 246 리뷰)', 'x.md');
  if (ob2.length !== 1 || ob2[0].n !== 9) { console.error('[selftest] 맨 outbox 수 덫 실패: ' + JSON.stringify(ob2)); process.exit(1); }
  // 324(리뷰 M-2): "러너 테스트 45개"·"지금은 45개)" 도 서버 테스트 수 주장이다
  const st2 = serverTestClaims('node 내장 러너 테스트 **45개**가 돈다.\n서버 테스트 도입(당시 25개, 지금은 45개)', 'x.md');
  if (st2.length !== 2 || st2.some(c => c.n !== 45)) { console.error('[selftest] 넓힌 서버 테스트 수 덫 실패: ' + JSON.stringify(st2)); process.exit(1); }
  // 321(리뷰 M-6): outbox 수 주장
  const ob = outboxClaims('npm run test:outbox  # 12/12\n당시 outbox 9/9 였다', 'x.md');
  if (ob.length !== 1 || ob[0].n !== 12) { console.error('[selftest] outbox 주장 수집 덫 실패: ' + JSON.stringify(ob)); process.exit(1); }
  // 308: 칸이 **모자란** 행도 잡는다 — 상태 칸이 비어 "대기인지 완료인지" 가 사라진다
  const shortRow = tableProblems('| # | 내용 | 상태 |\n|---|---|---|\n| 1 | 가 |', 'x.md');
  if (shortRow.length !== 1 || !/칸이 2개다/.test(shortRow[0])) { console.error('[selftest] 모자란 칸 덫 실패: ' + JSON.stringify(shortRow)); process.exit(1); }
// ── 새 검사(⑯⑰⑱)의 덫 — **수는 세어서 찍는다**(356, 352~354 리뷰 M-2).
  //    353·354 는 손으로 "12종"·"10종" 이라고 적었고 둘 다 틀렸다(실제 13·11).
  //    이 저장소의 다른 가드 넷은 이미 trapCount 를 쓴다(check-contrast-classes.mjs:803 의 교훈).
  // 363: 묶음 줄 삽입기(로드맵에 줄을 넣는 도구)의 덫 — 던지면 여기서 멈춘다
  const insertTraps = insertSelftest();
  let newTraps = 0;
  let skippedTraps = 0; // 361(리뷰 L-2): git 이 없으면 오프셋 덫이 돌지 않는다 — 수가 환경에 따라 달라지는 것을 **드러낸다**
  const trap = (name, cond) => { newTraps += 1; if (!cond) { console.error('[selftest] ' + name + ' 덫 실패'); process.exit(1); } };

  // ⑯ 코어 잠금 표 — 정본이 집합이므로 양방향 모두 본다 (353)
  {
    const lockDoc = rows => '# x\n\n## 보호 대상 (코어)\n\n| 파일 | 역할 |\n|---|---|\n' + rows + '\n\n## 다음 절\n';
    const real = ['a/b.ts', 'c/d.cjs', 'c/e.cjs', 'sb/'];
    const full = '| `a/b.ts` | 가 |\n| `c/d.cjs`, `c/e.cjs` | 나 |\n| `sb/**` | 다 |';
    trap('잠금 표 거짓 경보', lockDocProblems(lockDoc(full), real).length === 0);
    const dropped = lockDocProblems(lockDoc('| `a/b.ts` | 가 |\n| `sb/**` | 다 |'), real);
    trap('빠진 잠금 파일', dropped.length === 2 && /c\/d\.cjs/.test(dropped[0]));
    const extra = lockDocProblems(lockDoc(full + '\n| `x/y.ts` | 라 |'), real);
    trap('잠기지 않은 파일', extra.length === 1 && /정본\(scripts\/core-lock\.mjs\)에 없다/.test(extra[0]));
    // 한 칸에 두 경로를 적는 줄(electron/main.cjs, electron/preload.cjs)을 한 개로 세면 안 된다
    trap('한 칸 두 경로', lockDocPaths(lockDoc(full)).size === 4);
    // 디렉터리는 표가 sb/**, 정본이 sb/ 로 적는다 — 꼬리 별표만 떼고 같다고 본다
    trap('디렉터리 표기', lockDocProblems(lockDoc('| `a/b.ts` | 가 |\n| `c/d.cjs`, `c/e.cjs` | 나 |\n| `sb/` | 다 |'), real).length === 0);
    const noSec = lockDocProblems('# x\n\n## 딴 절\n', real);
    trap('절 없음', noSec.length === 1 && /절이 없다/.test(noSec[0]));
    // 356(리뷰 L-3): 렌더되지 않는 자리의 행을 "있다" 고 세면, 문서에서 사라진 줄이 가드를 통과한다
    const hiddenHtml = lockDocProblems(lockDoc('| `a/b.ts` | 가 |\n<!--\n| `c/d.cjs`, `c/e.cjs` | 나 |\n-->\n| `sb/**` | 다 |'), real);
    trap('HTML 주석 안의 행은 없는 것', hiddenHtml.length === 2 && /c\/d\.cjs/.test(hiddenHtml[0]));
    const fence = '```\n| `c/d.cjs`, `c/e.cjs` | 나 |\n```';
    const hiddenFence = lockDocProblems(lockDoc('| `a/b.ts` | 가 |\n' + fence + '\n| `sb/**` | 다 |'), real);
    trap('코드 펜스 안의 행은 없는 것', hiddenFence.length === 2);
  }

  // ⑰ 브리핑 §4 범위 (353, 349~351 리뷰 M-1)
  {
    const nos = [218, 219, 220, 221, 222];
    const sec4 = (head, rows) => '## 4. 지점이 보는 변화 (' + head + ', 기능군별)\n\n| 묶음 | 지점이 보는 것 |\n|---|---|\n' + rows + '\n\n## 5. 다음\n';
    const cover = '| **위 행에 없는 나머지 전부**(218~222 중 — 품질) | 품질 작업 |';
    const good = sec4('218~222', '| 218·219 | 가 |\n| 220~222 | 나 |\n' + cover);
    trap('§4 거짓 경보', section4Problems(good, nos).length === 0);
    // 머리말만 올리는 것이 349 가 고치고 350·351 이 되풀이한 모양이다
    const bumped = section4Problems(sec4('218~223', '| 218·219 | 가 |\n' + cover), [...nos, 223]);
    trap('머리말만 올림', bumped.length === 1 && /나머지 전부/.test(bumped[0]));
    // 덮개 줄이 없으면 열거가 완전해야 한다 — 범위 표기(218~220)는 펼쳐서 센다
    const holes = section4Problems(sec4('218~222', '| 218~220 | 가 |'), nos);
    trap('빠진 묶음', holes.length === 1 && /덮지 않는 묶음이 2개/.test(holes[0]));
    const outside = section4Problems(sec4('218~222', '| 999 | 가 |\n' + cover), nos);
    trap('범위 밖 묶음', outside.length === 1 && /머리말 범위\(218~222\) 밖/.test(outside[0]));
    const ghost = section4Problems(sec4('218~222', '| 221 | 가 |\n' + cover), [218, 219, 220, 222]);
    trap('없는 묶음', ghost.length === 1 && /로드맵에 없다/.test(ghost[0]));
    const noSec = section4Problems('## 3. 딴 절\n\n글\n', nos);
    trap('§4 절 없음', noSec.length === 1 && /"## 4\." 절이 없다/.test(noSec[0]));
    const noRange = section4Problems('## 4. 지점이 보는 변화 (기능군별)\n\n| 묶음 | 것 |\n|---|---|\n| 218 | 가 |\n', nos);
    trap('§4 범위 없음', noRange.length === 1 && /범위가 없다/.test(noRange[0]));
    // 356(리뷰 L-2): 앞쪽에 끼운 거짓 덮개가 조용히 묻히던 자리
    const twoCovers = section4Problems(sec4('218~222', '| **나머지 전부**(218~219 중) | 가 |\n' + cover), nos);
    trap('덮개가 둘', twoCovers.some(p => /"나머지 전부" 행이 2개/.test(p)));
    // 356(리뷰 L-4): 네 자리 묶음의 앞 세 자리를 번호로 읽으면 거짓 경보가 난다
    const four = section4Problems(sec4('218~222', '| 1000·1001 | 가 |\n' + cover), nos);
    trap('네 자리 묶음을 자르지 않는다', four.length === 2 && four.every(p => /묶음 100[01] /.test(p)));
    const year = section4Problems(sec4('218~222', '| 2026 년 작업 | 가 |\n' + cover), nos);
    trap('연도를 묶음으로 세지 않는다', year.length === 0);
  }

  // ⑱ 시각 ↔ 커밋 (354)
  {
    trap('같은 시각', timeGap('11-28', '07:30', '11-28', '07:30') === 0);
    trap('분 자리 창', timeGap('11-28', '07:3x', '11-28', '07:37') === 0);
    trap('커밋이 뒤', timeGap('11-28', '07:30', '11-28', '07:50') === 20);
    trap('적은 시각이 미래', timeGap('11-28', '07:40', '11-28', '07:30') === -10);
    trap('창 아래로 벗어남', timeGap('11-28', '07:4x', '11-28', '07:30') === -10);
    trap('날짜 넘김', timeGap('11-27', '23:50', '11-28', '00:05') === 15);
    // 352 가 실제로 적고 있던 값 — 219분 미래였다
    trap('352 실측', timeGap('11-28', '10:5x', '11-28', '07:11') === -219);
    // 356(리뷰 H-3): 달을 31일로 단순화하면 11-30 → 12-01 이 이틀이 된다(1455분). 달력으로 센다.
    trap('달 경계(11-30 → 12-01)', timeGap('11-30', '23:50', '12-01', '00:05', 2026) === 15);
    trap('해 넘김(12-31 → 01-01)', timeGap('12-31', '23:50', '01-01', '00:05', 2027) === 15);
    trap('2월 끝(02-28 → 03-01)', timeGap('02-28', '23:50', '03-01', '00:05', 2026) === 15);
    const road = [
      '- [x] 352 — **가**(11-28 07:11): 검증. 커밋 c0aacdb. 누계 155~352 묶음 197개.',
      '- [x] 240 — **나**(11-25 01:02): 해시 규약 앞이라 해시가 없다.',
      '- 2026-11-28 07:30 354차 재검증(353, PR #58): 가드 통과',
      '- 2026-11-28 07:11 353차 재검증(352, PR #58): 가드 통과',
      '- [x] 353 — **다**(11-28 07:30): 커밋 d1df183.',
    ].join('\n');
    const rows = timeClaimRows(road);
    trap('시각 줄 수집', rows.length === 4);
    trap('재검증 줄 수집', rows.filter(r => r.kind === '재검증').length === 2);
    trap('해시 없는 줄 면제', !rows.some(r => r.no === 240));
    trap('재검증 줄이 그 묶음 해시를 본다', rows.find(r => r.kind === '재검증' && r.no === 353).hash === 'd1df183');
    // 356(리뷰 H-2): 전에는 커밋 시각을 **돌리는 PC 의 지역시각**으로 읽어 UTC 러너에서 194건 거짓 경보가 났다.
    // 처음 쓴 덫은 같은 명령을 TZ 만 바꿔 두 번 불러 비교했는데, spawnSync 로 넘긴 TZ 를 이 환경의
    // git 이 따르지 않아 **두 값이 늘 같았다** — 덫이 돌지도 않는데 통과하는 모양이었다(변이 시험이 잡았다).
    // 이제 **커밋 자신의 오프셋**(%aI)에서 뽑은 값과 맞춘다 — 그게 이 검사의 정의다.
    {
      const r = spawnSync('git', ['log', '-1', '--format=%H %aI'], { cwd: ROOT, encoding: 'utf8' });
      const m = r.status === 0 ? /^([0-9a-f]{40}) (\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec((r.stdout || '').trim()) : null;
      const ct = m ? commitTimes() : null;
      const row = ct ? ct.find(x => x.h === m[1]) : null;
      if (m === null || ct === null) { skippedTraps += 1; console.log('[check-docs-claims] ⑱ 오프셋 덫 건너뜀 — git 을 읽을 수 없습니다'); }
      else trap('커밋 시각은 커밋 자신의 오프셋으로 읽는다', !!row && row.y === Number(m[2]) && row.md === m[3] + '-' + m[4] && row.hm === m[5] + ':' + m[6]);
    }
// 361(리뷰 L-1): 없는 날짜를 굴리지 않는다 — 전에는 11-31·02-30·04-31 등 20개 조합이 gap 0 으로 통과했다
    trap('없는 날짜는 null', timeGap('11-31', '07:30', '12-01', '07:30', 2026) === null);
    trap('없는 2월 말도 null', timeGap('02-30', '07:30', '03-02', '07:30', 2026) === null);
    trap('있는 날짜는 null 이 아니다', timeGap('11-30', '07:30', '12-01', '07:30', 2026) !== null);
    // 361(리뷰 L-3): 펜스·주석의 세 구멍
    {
      const doc = rows => '# x\n\n## 보호 대상 (코어)\n\n| 파일 | 역할 |\n|---|---|\n' + rows + '\n\n## 끝\n';
      const real = ['a/b.ts'];
      // 덫은 **절 안쪽**에 둬야 한다 — lockDocPaths 는 "## 보호 대상" 과 다음 "## " 사이만 본다.
      // (가) 인라인 코드 안의 <!-- 가 뒤의 진짜 --> 와 짝지으면 **가운데 진짜 행이 지워진다**
      const inline = doc('주의: `<!--` 로 감싸면 숨는다\n| `a/b.ts` | 가 |\n설명 끝 -->');
      trap('인라인 코드 안의 주석 시작은 주석이 아니다', lockDocProblems(inline, real).length === 0);
      // (나) 네 겹 펜스 안의 세 겹 줄이 토글을 뒤집으면 **안쪽 예시 행이 살아나** 정본에 없다고 신고된다
      const nested = doc('| `a/b.ts` | 가 |\n````\n```\n| `x/y.ts` | 예시 |\n```\n````');
      trap('네 겹 펜스 안은 전부 숨는다', lockDocProblems(nested, real).length === 0);
      // (다) 물결 펜스를 보지 않으면 그 안의 예시 행이 살아난다
      const tilde = doc('| `a/b.ts` | 가 |\n~~~\n| `x/y.ts` | 예시 |\n~~~');
      trap('물결 펜스 안도 숨는다', lockDocProblems(tilde, real).length === 0);
    }
    // 361(리뷰 L-4): §4 첫 칸이 묶음 번호 목록이 아니면 숫자를 묶음으로 읽지 않는다
    {
      const nos4 = [218, 219, 220, 221, 222];
      const sec = (rows) => '## 4. 지점이 보는 변화 (218~222, 기능군별)\n\n| 묶음 | 것 |\n|---|---|\n' + rows + '\n| **위 행에 없는 나머지 전부**(218~222 중) | 품질 |\n\n## 5. 끝\n';
      trap('분 단위 숫자를 묶음으로 읽지 않는다', section4Problems(sec('| 1455분 어긋남 | 가 |'), nos4).length === 0);
      trap('픽셀 숫자를 묶음으로 읽지 않는다', section4Problems(sec('| 412px 폭 | 가 |'), nos4).length === 0);
      trap('run 번호를 묶음으로 읽지 않는다', section4Problems(sec('| run 46083001984 | 가 |'), nos4).length === 0);
      trap('번호 목록은 그대로 읽는다', section4Problems(sec('| **218·219** | 가 |'), nos4).length === 0);
      trap('번호 목록의 범위 밖은 잡는다', section4Problems(sec('| 999 | 가 |'), nos4).some(p => /범위\(218~222\) 밖/.test(p)));
    }
// 363(리뷰 L-4): 02-29 를 "없는 날짜" 로 거짓 신고하던 자리 — 후보 연도를 ±2 로 넓혔다
    trap('02-29 는 없는 날짜가 아니다', timeGap('02-29', '23:50', '03-01', '00:05', 2026) !== null);
    trap('11-31 은 여전히 없는 날짜', timeGap('11-31', '23:50', '12-01', '00:05', 2026) === null);
    // 363(리뷰 L-3): 주석 안에 백틱이 홀수면 닫힌 주석도 안 지워졌다(설명과 동작이 달랐다)
    {
      const doc = rows => '# x\n\n## 보호 대상 (코어)\n\n| 파일 | 역할 |\n|---|---|\n' + rows + '\n\n## 끝\n';
      // 닫는 줄 **자신에** 홀수 백틱이 있을 때만 드러난다 — 줄이 바뀌면 codeLen 이 0 으로 돌아가므로.
      const hidden = doc('| `a/b.ts` | 가 |\n<!--\n| `x/y.ts` | 예시 |\n` 여기서 닫는다 -->');
      trap('주석 안의 표 행은 없는 것(닫는 줄에 홀수 백틱이어도)', lockDocProblems(hidden, ['a/b.ts']).length === 0);
      const oneLine = doc('| `a/b.ts` | 가 |\n<!-- 숨김 `코드 열고 끝 -->\n| `x/y.ts` | 예시 |');
      trap('한 줄 주석의 홀수 백틱이 뒤를 삼키지 않는다', lockDocProblems(oneLine, ['a/b.ts', 'x/y.ts']).length === 0);
    }
    // 363(리뷰 L-5): 붙임표 범위도 묶음 목록이다 — 전에는 그 칸을 통째로 건너뛰어 번호가 검사 밖이었다
    {
      const nos5 = [218, 219, 220, 221, 222];
      const sec = rows => '## 4. 지점이 보는 변화 (218~222, 기능군별)\n\n| 묶음 | 것 |\n|---|---|\n' + rows + '\n| **위 행에 없는 나머지 전부**(218~222 중) | 품질 |\n\n## 5. 끝\n';
      trap('붙임표 범위를 펼친다', section4Problems(sec('| 218-222 | 가 |'), nos5).length === 0);
      trap('붙임표 범위의 범위 밖도 잡는다', section4Problems(sec('| 900-902 | 가 |'), nos5).some(p => /범위\(218~222\) 밖/.test(p)));
      // 표 머리 칸("묶음")도 모양이 아니므로 함께 센다 — 특별 취급을 두지 않는다
      trap('모양이 아닌 칸은 센 수에 남는다', section4Scope(sec('| 1455분 | 가 |')).skippedCells.join(',') === '묶음,1455분');
    }
    // 363(리뷰 H-1): 자기를 가리키는 문장이 자기 커밋을 말하는가
    {
      const road = [
        '- [x] 360 — **가**(11-28 09:37): 검증. 커밋 0294575. **[자기 정정]** 이 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37 이다.',
        '- [x] 362 — **나**(11-28 09:53): 검증. 커밋 5780390. **[자기 정정]** 이 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37 이다.',
        '- [x] 354 — **다**(11-28 07:39): 342 는 04:4x 로 적었지만 실제 커밋은 04:13. 커밋 57f25e5.',
      ].join('\n');
      const claims = selfTimeClaims(road);
      trap('자기 시각 주장 둘만 모은다', claims.length === 2);
      trap('다른 묶음 커밋을 인용한 줄은 보지 않는다', !claims.some(c => c.no === 354));
      // 363: 따옴표로 **인용한** 자기 지칭 문장은 그 줄의 주장이 아니다
      const quoted = '- [x] 363 — **가**(11-28 10:30): 360 의 "**[자기 정정]** 이 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37" 을 되돌렸다. 커밋 c39e445.';
      trap('인용한 자기 지칭 문장은 보지 않는다', selfTimeClaims(quoted).length === 0);
      // 366(리뷰 L-3): "이 줄의" 뒤에 처음 오는 시각만 묶는다 — 줄 뒤쪽의 **다른 묶음** 커밋 시각은 아니다
      const withOther = '- [x] 363 — **가**(11-28 10:30): **[자기 정정]** 이 줄의 시각을 09:42 로 적었다 — 커밋은 10:31 이다. 그리고 362 의 커밋은 09:54 다. 커밋 c39e445.';
      const got = selfTimeClaims(withOther);
      trap('자기 지칭 뒤의 첫 시각만 본다', got.length === 1 && got[0].hm === '10:31');
      // 한글 따옴표로 인용한 자기 지칭도 면제한다
      const hangul = '- [x] 363 — **가**(11-28 10:30): 360 의 “이 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37” 을 되돌렸다. 커밋 c39e445.';
      trap('한글 따옴표 인용도 면제', selfTimeClaims(hangul).length === 0);
      // 376(리뷰 M-8): 같은 뜻의 말투도 본다
      const other = '- [x] 364 — **가**(11-28 10:30): **[자기 정정]** 이 기록 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37 이다. 커밋 c39e445.';
      trap('이 기록 줄의 도 자기 지칭이다', selfTimeClaims(other).length === 1);
      const other2 = other.replace('이 기록 줄의', '이 묶음 줄의');
      trap('이 묶음 줄의 도 자기 지칭이다', selfTimeClaims(other2).length === 1);
      trap('그냥 이 줄 은 아니다', selfTimeClaims(other.replace('이 기록 줄의', '이 줄 가까이의')).length === 0);
      // 366: ⑳ — 따옴표 안의 덫 수는 인용이다(만든 날 바로 이 거짓 경보가 났다)
      const roadTrap = [
        '- [x] 366 — **가**(11-28 11:50): 리뷰가 "덫 31종 통과" 가 찍히는 것을 보였다. 덫 57종 · 덫 43종. 커밋 abc1234.',
      ].join('\n');
      // 372(리뷰 M-6): 판정은 이제 `pairTrapClaims` 한 곳에서 한다 — 덫도 그쪽을 본다.
      //      전에는 `newestTrapClaims` 안의 복제된 판정을 보고 있었고, 프로덕션은 그 결과를 쓰지 않았다.
      const tc = newestTrapClaims(roadTrap);
      const tcPairs = pairTrapClaims(tc.line).map(p => p.n);
      trap('가장 새 묶음 줄을 고른다', tc.no === 366);
      trap('인용한 덫 수는 보지 않는다', !tcPairs.includes(31));
      trap('인용 밖의 덫 수는 본다', tcPairs.includes(57) && tcPairs.includes(43));
      // 372(리뷰 H-1): ⑳ 바닥 — 주장이 없으면 신고하고, 단위만 다른 모양은 집어서 말한다
      trap('덫 수 주장이 없으면 신고', trapFloorProblems(372, '- [x] 372 — **가**(11-28 15:00): 아무 수도 없다. 커밋 abc1234.', []).length === 1);
      trap('덫 N개 는 단위를 집어 말한다', trapFloorProblems(372, '- [x] 372 — 덫 106개 통과', [])[0].includes('덫 106개'));
      trap('덫은 N종 어순도 집어 말한다', trapFloorProblems(372, '- [x] 372 — 그 가드의 덫은 106종', [])[0].includes('덫은 106종'));
      trap('주장이 있으면 조용하다', trapFloorProblems(372, '- [x] 372 — 덫 106종(`check:docs`)', [{ n: 106, npm: 'check:docs' }]).length === 0);
      trap('줄을 못 찾으면 신고', trapFloorProblems(null, '', []).length === 1);
      // 370(366~368 리뷰 M-4): ⑳ 은 합집합과 비교해 **허용값이 7개**였다 — 기록은 이미 가드 이름을
      //      짝지어 적으니 그 짝을 읽어 **그 가드의 수와만** 겨룬다. 짝이 없으면 합집합으로 떨어진다.
      const pairLine = '- [x] 370 — **가**(11-28 14:00): 덫 85종(`check:docs`)·덫 29종(`check:gap`)·덫 7종. 커밋 abc1234.';
      const pairs = pairTrapClaims(pairLine);
      trap('덫 수에 붙은 가드 이름을 읽는다', pairs.length === 3 && pairs[0].npm === 'check:docs' && pairs[1].npm === 'check:gap' && pairs[2].npm === null);
      trap('굵게 적은 덫 수도 짝짓는다', pairTrapClaims('덫 **85종**(`check:docs`)')[0].npm === 'check:docs');
      // 452: 가드가 아닌 스크립트(`morning`·`prune:builds`)의 덫 수도 짝짓는다
      trap('check: 가 아닌 이름도 짝짓는다', pairTrapClaims('덫 22종(`morning`)·덫 18종(`prune:builds`)').map(p => p.npm).join(',') === 'morning,prune:builds');
      trap('한글 설명이 먼저 오면 여전히 짝이 아니다', pairTrapClaims('덫 8종(앞에 설명이 먼저 오고 `morning`)')[0].npm === null);
      trap('--selftest 를 돌리는 스크립트는 목록에 든다', (() => {
        const pkg = JSON.stringify({ scripts: { morning: 'node scripts/morning-prepare.mjs --selftest && node scripts/morning-prepare.mjs', dev: 'vite' } });
        return guardScriptsFromPkg(pkg).join(',') === 'morning-prepare';
      })());
      trap('--selftest 가 없는 스크립트는 들지 않는다', guardScriptsFromPkg(JSON.stringify({ scripts: { 'release:run': 'node scripts/release-run.mjs' } })).length === 0);
      // 374: 괄호 안에 설명이 이어져도 짝을 읽는다
      // 374: 괄호 안 설명이 **길게** 이어져도 짝을 읽는다 — 처음 덫은 짧은 글이라 통과했는데
      //      실제 기록(설명 40자 이상)에서는 못 읽었다. 덫 입력을 실제 길이로 맞춘다.
      trap('괄호 안 긴 설명이 이어져도 짝짓는다', pairTrapClaims('덫 8종(`check:notes`: 있는 이름·없는 이름·N 자리 2종·아이콘·띄어쓰기·수만 2종)')[0].npm === 'check:notes');
      trap('이름이 괄호 뒤에 바로 오지 않으면 짝이 아니다', pairTrapClaims('덫 8종(앞에 설명이 먼저 오고 `check:notes`)')[0].npm === null);
      trap('인용한 덫 수는 짝짓지 않는다', pairTrapClaims('리뷰가 "덫 31종(`check:docs`)" 이라고 적었다').length === 0);
      // package.json 이 npm 이름 → 스크립트의 정본이다(표를 두면 낡는다)
      const pkgFix = JSON.stringify({ scripts: { 'check:docs': 'node scripts/check-docs-claims.mjs --selftest && node scripts/check-docs-claims.mjs', 'check:gap': 'node scripts/check-gap-claims.mjs' } });
      trap('npm 이름을 스크립트로 바꾼다', guardScriptOf(pkgFix, 'check:docs') === 'check-docs-claims' && guardScriptOf(pkgFix, 'check:gap') === 'check-gap-claims');
      trap('없는 npm 이름은 null', guardScriptOf(pkgFix, 'check:nope') === null);
      // 456: ㉖ 가 겨룰 주장 모으기 — 두 꼴과 세 가지 면제
      trap('통과·건너뜀 쌍을 합으로 읽는다', (() => { const r = specCountClaims('전체 Playwright 257 통과·2 건너뜀'); return r.claims.length === 1 && r.claims[0].sum === 259; })());
      trap('총수 주장도 받는다', (() => { const r = specCountClaims('지금 Playwright 스펙 261개(--list 실측)'); return r.claims.length === 1 && r.claims[0].sum === 261; })());
      trap('당시 표시는 과거다', specCountClaims('전체 Playwright 11-30 당시 257 통과·2 건너뜀').claims.length === 0);
      trap('총수도 당시 표시를 본다', specCountClaims('Playwright 11-30 당시 스펙 259개').claims.length === 0);
      trap('주제어가 없으면 건너뛴다', (() => { const r = specCountClaims('서버 시험 47 통과·0 건너뜀'); return r.claims.length === 0 && r.skipped.length === 1; })());
      trap('시각이 박힌 과거 실행은 건너뛴다', specCountClaims('- 2026-11-30 23:59 재검증: Playwright 238 통과·21 건너뜀').claims.length === 0);
      trap('총수와 쌍이 함께 있으면 둘 다 모은다', specCountClaims('Playwright 스펙 261개 · 전수 259 통과·2 건너뜀').claims.length === 2);
      // 다른 가드의 수를 적으면 **짝이 있을 때** 잡힌다(리뷰가 심어 통과시킨 바로 그 자리)
      const printedFix = { seen: new Set([85, 43, 29]), byGuard: new Map([['check-docs-claims', new Set([85, 7])], ['check-gap-claims', new Set([29])]]), dead: [] };
      const scriptOf = npm => guardScriptOf(pkgFix, npm);
      trap('짝이 맞으면 조용하다', trapClaimProblems([{ n: 85, npm: 'check:docs' }], printedFix, scriptOf).problems.length === 0);
      trap('다른 가드의 수를 적으면 잡는다', trapClaimProblems([{ n: 43, npm: 'check:docs' }], printedFix, scriptOf).problems.length === 1);
      trap('짝이 없으면 합집합과 겨룬다', trapClaimProblems([{ n: 43, npm: null }], printedFix, scriptOf).problems.length === 0);
      trap('짝 없는 주장 수를 센다', trapClaimProblems([{ n: 43, npm: null }], printedFix, scriptOf).unpaired === 1);
      trap('아무도 안 찍는 수는 짝이 없어도 잡는다', trapClaimProblems([{ n: 99, npm: null }], printedFix, scriptOf).problems.length === 1);
      // 370(리뷰 L-3): **새로 적는 재검증 차수는 직전+1** 이어야 한다(번호와 줄 수가 어긋나 있었다)
      // 371(366~368 리뷰 H-1 의 남은 몫): 계열 바닥 — 주장 0개는 통과가 아니다
      // 372(리뷰 H-2): 문서별 바닥 — 가드를 적은 문서가 수를 빼면 신고한다
      trap('문서별 바닥이 수 빠진 문서를 집는다', perDocFloorProblems([{ rel: 'a.md', mentions: true, claims: 0 }], '화면 칸').length === 1);
      trap('수가 있으면 조용하다', perDocFloorProblems([{ rel: 'a.md', mentions: true, claims: 2 }], '화면 칸').length === 0);
      trap('언급하지 않는 문서는 바닥 밖', perDocFloorProblems([{ rel: 'a.md', mentions: false, claims: 0 }], '화면 칸').length === 0);
      // 384(378~380 리뷰 L-1): 숨은 표 행은 **있는 것이 아니다** — ⑭ 는 주석으로 감싼 §5 를
      //      빈 절로 읽어야 하고, 펜스 안의 예시 행도 세지 않아야 한다.
      const briefOn = ['## 5. 품질 장치', '', '| 장치 | 무엇 | 어디서 |', '|---|---|---|', '| `npm run check:a` | 가 | client-ci |', '', '## 6. 끝'].join('\n');
      const gateSrcFake = "flags.A = step('A', '가', 'node', ['scripts/check-a.mjs'])";
      // 384: 가드 이름은 **package.json 모양**으로 줘야 한다 — 처음엔 배열을 줘서 "빠진 가드 0개"
      //      가 나왔고 내 덫 둘이 그 자리에서 실패했다(지그부터 재라는 교훈을 또 받았다).
      const pkgA = { 'check:a': 'node scripts/check-a.mjs' };
      trap('§5 의 가드 행을 읽는다', missingGuardRows(briefOn, gateSrcFake, pkgA).length === 0);
      trap('주석으로 감싼 §5 는 빈 절이다', missingGuardRows(briefOn.replace('| `npm run check:a` | 가 | client-ci |', '<!-- | `npm run check:a` | 가 | client-ci | -->'), gateSrcFake, pkgA).includes('check:a'));
      trap('펜스 안의 예시 행은 세지 않는다', missingGuardRows(['## 5. 품질 장치', '', '```', '| `npm run check:a` | 예시 | client-ci |', '```', '', '## 6. 끝'].join('\n'), gateSrcFake, pkgA).includes('check:a'));
      // 384(378~380 리뷰 M-1): 조사가 붙은 `창` 도 주제어다 — 378 의 단독 토큰은 이것들을
      //      조용히 주제 밖으로 보냈다. 복합어는 여전히 떨어진다.
      for (const w of ['창을', '창이', '창은', '창에서', '창들', '창의', '창과', '창까지', '창에서는', '창들이', '창들을', '창에도', '창이나', '창뿐', '창으로만', '창까지도', '창이라도', '창마다의', '창과의', '창에서만']) {
        trap(`조사가 붙은 ${w} 도 주제어다`, new RegExp(MODAL_TOPIC.source).test(`어드민 ${w} 자리는`));
      }
      for (const w of ['창고', '창구', '창가', '창문', '창업', '창작', '창립', '창출', '창틀', '창원', '창조', '창살', '창단', '창간', '창의성', '창의적', '창호', '창포', '창녕']) {
        trap(`복합어 ${w} 는 주제어가 아니다`, !new RegExp(MODAL_TOPIC.source).test(`${w} 자리는`));
      }
      // 383(열한 번째 조용한 자리): 누계 표기는 괄호 안에 **설명이 이어진다** — 닫는 괄호를
      //      요구하면 세션 시작 문서의 그 수가 어느 검사에도 걸리지 않는다(실제로 그랬다).
      const cum383 = claimedNumbers('- **묶음 155~382(227개 — 묶음 161 은 없다. 162 줄이 순서를 바꿨다)**. 전수 기록은 로드맵.');
      trap('괄호 안에 설명이 이어지는 누계도 읽는다', cum383.cumulative.length === 1 && cum383.cumulative[0].count === 227 && cum383.cumulative[0].end === 382);
      trap('그 표기도 당시 면제는 지킨다', claimedNumbers('11-24 당시 묶음 155~285(131개 — 그때 수다) 였다.').cumulative.length === 0);
      trap('개 뒤에 숫자가 붙으면 누계가 아니다', claimedNumbers('묶음 155~382(227개2 — 오타)').cumulative.length === 0);
      // 379(375~377 리뷰 M-3 의 뿌리): 게이트 칸 ↔ 실물. **호출 모양 둘**을 모두 본다 —
      //      스크립트 경로로 부르는 가드를 못 보면 **내가 틀렸던 그 결론**이 나온다.
      const pkgFake = { 'check:a': 'node scripts/check-a.mjs --selftest && node scripts/check-a.mjs', 'check:b': 'node scripts/check-b.mjs' };
      const fa = gateFacts('check:a', pkgFake, 'run: npm run check:a', "flags.A = step('A', '가', 'node', ['scripts/check-a.mjs'])", 'npm run check:a', 'npm run check:a');
      trap('npm 이름으로 불러도 본다', fa.ci === true && fa.gate === true && fa.relAll === true && fa.relChecks === true);
      const fb = gateFacts('check:b', pkgFake, 'run: node scripts/check-b.mjs', '', '', '');
      trap('스크립트 경로로 불러도 본다', fb.ci === true && fb.gate === false && fb.relAll === false);
      trap('없는 가드는 전부 거짓', gateFacts('check:zz', pkgFake, '', '', '', '').ci === false);
      // 382(리뷰 M-2): 릴리스 두 경로는 **따로** 본다 — 한쪽에만 있으면 한쪽만 참이다
      const fr = gateFacts('check:a', pkgFake, '', '', 'npm run check:a', 'npm run check:b');
      trap('release:all 과 release:checks 를 따로 본다', fr.relAll === true && fr.relChecks === false);
      trap('한쪽에만 있는데 둘 다 적으면 잡는다', gateCellProblems([gRowFixture('check:a', 'release:all · release:checks', { ci: false, relAll: true, relChecks: false, gate: false })]).some(p => /release:checks/.test(p)));
      // 382(리뷰 H-1): **꺼진 단계는 도는 것이 아니다**. 379 는 원문 글자만 봐서 셋 다 침묵했다.
      const wfOn = ['jobs:', '  build:', '    steps:', '      - name: 가', '        run: npm run check:a'].join('\n');
      trap('도는 단계는 남는다', enabledWorkflowText(wfOn).includes('check:a'));
      trap('주석 처리한 단계는 도는 것이 아니다', !enabledWorkflowText(wfOn.replace('        run: npm run check:a', '        # run: npm run check:a')).includes('check:a'));
      trap('if: false 단계는 도는 것이 아니다', !enabledWorkflowText(wfOn + '\n        if: false').includes('check:a'));
      trap('if: ${{ false }} 도 마찬가지다', !enabledWorkflowText(wfOn + '\n        if: ${{ false }}').includes('check:a'));
      trap('continue-on-error 단계는 막지 못한다', !enabledWorkflowText(wfOn + '\n        continue-on-error: true').includes('check:a'));
      trap('job 을 끄면 그 단계 전부가 꺼진다', !enabledWorkflowText(['jobs:', '  build:', '    if: false', '    steps:', '      - run: npm run check:a'].join('\n')).includes('check:a'));
      trap('단계를 끈 것이 job 전부를 끄지 않는다', enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - run: npm run check:a', '        if: false', '      - run: npm run check:b'].join('\n')).includes('check:b'));
      trap('if: failure() 같은 평범한 조건은 살려 둔다', enabledWorkflowText(wfOn + '\n        if: failure()').includes('check:a'));
      trap('여러 줄 run 블록을 자르지 않는다', enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - name: 가', '        run: |', '          npm run check:a', '      - run: npm run check:b'].join('\n')).includes('check:a'));
      trap('옆 단계를 함께 지우지 않는다', enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - name: 가', '        run: npm run check:a', '        if: false', '      - run: npm run check:b'].join('\n')).includes('check:b'));
      // 389(384~387 리뷰 M-4): 부분의 합이 전체와 같아야 한다 — 네 건이 사라진 글이 있었다.
      trap('합이 맞으면 조용하다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 3·LOW 6)·387(MED 2·LOW 1)에서 반영했다').length === 0);
      trap('MED 가 모자라면 잡는다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 2·LOW 6)·387(MED 2·LOW 1)에서 반영했다').some(p => /MED/.test(p)));
      trap('LOW 가 모자라면 잡는다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 3·LOW 3)·387(MED 2·LOW 1)에서 반영했다').some(p => /LOW/.test(p)));
      trap('부분이 없으면 보지 않는다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 다음 묶음에서 반영한다').length === 0);
      trap('HIGH 를 적지 않은 부분도 더한다', reviewSumProblems('s.md', '**381~383 분**(HIGH 0·MED 4·LOW 2)은 386(MED 2·LOW 1)·387(MED 2·LOW 1)에서').length === 0);
      trap('한 등급만 적은 부분도 더한다', reviewSumProblems('s.md', '**378~380 분**(HIGH 1·MED 5·LOW 11)은 382(HIGH 1·MED 3·LOW 3)·384(MED 2·LOW 3)·385(LOW 5)에서').length === 0);
      trap('수가 없는 괄호는 부분이 아니다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(가드)·387(기록)에서').length === 0);
      // 421(417~419 리뷰 H-4): 지금 쓰는 꼴("A~B 리뷰(HIGH …)")도 읽는가 — 383 뒤로 못 읽고 있었다
      trap('리뷰 꼴 선언도 읽는다', reviewSumProblems('s.md', '414~416 리뷰(HIGH 4·MED 6·LOW 8)를 417(HIGH 1)·418(HIGH 2·MED 1·LOW 3)에서 반영했다').some(p => /MED|LOW/.test(p)));
      trap('분 꼴 선언도 그대로 읽는다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 2·LOW 6)에서').some(p => /MED/.test(p)));
      // ㉗-2 — "전부 반영" 에는 항목 이름을 전부 적는다
      // 428(c): 새 바닥은 **묶음 번호 ≥ 421** 인 줄만 요구한다 — 덫 입력에 묶음 머리를 붙인다.
      trap('열거가 없으면 잡는다', reviewItemListProblems('s.md', '- [x] 425 — 414~416 리뷰(HIGH 4·MED 6·LOW 8)를 **전부 반영**했다').some(p => /항목 열거가 없다/.test(p)));
      trap('열거가 모자라면 잡는다', reviewItemListProblems('s.md', '414~416 리뷰(HIGH 4·MED 6·LOW 8)를 **전부 반영**했다(항목: H-1·H-2·H-3·H-4 · M-1~M-6 · L-1·L-4)').some(p => /L 가 8건인데 열거한 이름은 2개/.test(p)));
      trap('열거가 맞으면 조용하다', reviewItemListProblems('s.md', '414~416 리뷰(HIGH 4·MED 6·LOW 8)를 **전부 반영**했다(항목: H-1~H-4 · M-1~M-6 · L-1~L-8)').length === 0);
      trap('전부 반영이 아니면 열거를 요구하지 않는다', reviewItemListProblems('s.md', '414~416 리뷰(HIGH 4·MED 6·LOW 8) 가운데 둘을 반영했다').length === 0);
      // 421(b): **인용된** "전부 반영" 은 주장이 아니다 — 첫 실행에서 내 묶음 줄이 그렇게 걸렸다
      trap('인용된 전부 반영은 주장이 아니다', reviewItemListProblems('s.md', '417~419 리뷰(HIGH 5·MED 9·LOW 12) 중 열둘을 닫았다 — "전부 반영" 이라고 적지 않는다').length === 0);
      trap('인용 밖의 주장은 그대로 본다', reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰(HIGH 5·MED 9·LOW 12)를 전부 반영했다 — "그 리뷰" 는 어제 것이다').some(p => /항목 열거가 없다/.test(p)));
      // 428(420~425 리뷰 H-3): **선언 괄호가 없어도** 본다 — 수는 리뷰 기록에서 가져온다
      {
        const counts = new Map([['417~419', { H: 5, M: 9, L: 12 }]]);
        const road = n => `- [x] ${n} — 417~419 리뷰 H-3 로 그 리뷰를 전부 반영했다`;
        trap('괄호가 없어도 열거를 요구한다', reviewItemListProblems('s.md', road(425), counts).some(p => /항목 열거가 없다/.test(p)));
        trap('괄호가 없어도 수를 겨룬다', reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-3)', counts).some(p => /L 가 12건인데 열거한 이름은 3개/.test(p)));
        trap('괄호 없는 꼴도 맞으면 조용하다', reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)', counts).length === 0);
        // 450(440~447 리뷰 H-1): **열거한 이름이 반영 지도에 있는지**도 본다(개수만 맞추면 숨는다)
        {
          const full = new Set(['H-1','H-2','H-3','H-4','H-5','M-1','M-2','M-3','M-4','M-5','M-6','M-7','M-8','M-9','L-1','L-2','L-3','L-4','L-5','L-6','L-7','L-8','L-9','L-10','L-11','L-12']);
          const miss = new Set([...full].filter(c => c !== 'L-12'));
          const line = '- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)';
          const maps = new Map([['417~419', full]]);
          trap('지도에 다 있으면 조용하다', reviewItemListProblems('s.md', line, counts, 421, maps).length === 0);
          trap('지도에 없는 항목을 잡는다', reviewItemListProblems('s.md', line, counts, 421, new Map([['417~419', miss]])).some(p => /반영 지도에 없는 항목/.test(p) && /L-12/.test(p)));
          trap('지도가 없으면 건너뛴다(옛 기록)', reviewItemListProblems('s.md', line, counts, 421, new Map()).length === 0);
          trap('반영 지도를 읽는다', reviewMapCodes('# 417~419 … **반영 지도**: H-1·M-2 → 420 · L-3 → 421.').size === 3);
          trap('지도가 없는 머리말은 null 이다', reviewMapCodes('# 417~419 리뷰 기록 — 반영 420') === null);
        }
        // 442(427~430 리뷰 L-7): **200 상한**에 덫이 없었다 — 떼어도 조용했다(자릿수가 큰 범위로
        //      반복을 늘리는 것을 막는 장치인데 재현 수단이 없었다). 상한이 살아 있으면 그 범위는
        //      **읽히지 않아** 열거가 0개로 신고된다 — 상한을 떼면 2000000개로 신고되어 수가 달라진다.
        trap('자릿수가 큰 범위는 읽지 않는다', reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-2000000 · M-1~M-9 · L-1~L-12)', counts).some(p => /H 가 5건인데 열거한 이름은 0개/.test(p)));
        trap('상한 안의 범위는 읽는다', reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)', counts).length === 0);
        trap('수를 셀 수 없으면 새 줄에서만 신고한다', reviewItemListProblems('s.md', '- [x] 425 — 500~502 리뷰를 전부 반영했다(항목: H-1)', counts).some(p => /셀 수가 없다/.test(p)));
        trap('과거 줄은 건너뛴다', reviewItemListProblems('s.md', '- [x] 300 — 200~202 리뷰를 전부 반영했다', counts).length === 0);
        trap('건너뛴 자리를 센다', reviewItemListProblems('s.md', '- [x] 300 — 200~202 리뷰를 전부 반영했다', counts).skipped === 1);
        // 436(427~430 리뷰 H-1): 바닥은 로드맵 줄에만 — 상태 문서는 번호가 없어 **전부 면제**였다
        trap('상태 문서의 바닥은 0이다', reviewFloorFor('docs/OWNER-BRIEFING-2026-11-30.md', 'docs/R.md') === 0 && reviewFloorFor('docs/R.md', 'docs/R.md') === 421);
        trap('번호 없는 줄에서도 열거를 요구한다', reviewItemListProblems('b.md', '받은 지적은 417~419 리뷰까지 전부 반영했습니다', counts, 0).some(p => /항목 열거가 없다/.test(p)));
        trap('그 줄도 바닥이 421 이면 조용하다(옛 동작)', reviewItemListProblems('b.md', '받은 지적은 417~419 리뷰까지 전부 반영했습니다', counts, 421).length === 0);
        // 436(리뷰 M-1): 줄 셈 넷이 같은 단위여야 한다 — 대조 + 선언 없음 + 건너뜀 = 전부 반영 줄
        {
          const many = ['- [x] 425 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)',
            '전부 반영했다(선언이 없는 줄)',
            '- [x] 300 — 200~202 리뷰를 전부 반영했다'].join('\n');
          const r = reviewItemListProblems('s.md', many, counts);
          trap('줄 셈 넷이 더해진다', r.lines === 3 && r.checked === 1 && r.noDecl === 1 && r.skipped === 1 && r.reported === 0);
          trap('신고한 줄도 센다', (() => { const q = reviewItemListProblems('s.md', '- [x] 425 — 417~419 리뷰를 전부 반영했다', counts); return q.reported === 1 && q.lines === 1 && q.skipped === 0; })());
          trap('대조한 줄만 센다', reviewItemListProblems('s.md', '전부 반영했다(선언 없음)', counts).checked === 0);
        }
        // 428 에서 한 번 틀렸다: 한 줄에 여러 범위가 있으면 **다른 범위의 열거**가 끌려왔다
        trap('열거는 바로 앞 범위와만 짝짓는다', reviewItemListProblems('s.md', '- [x] 425 — 393~396 리뷰를 보고 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)', counts).length === 0);
        // 428(e): `항목:` 이라는 **낱말만** 적은 산문은 열거가 아니다(내 428 줄이 그렇게 걸렸다)
        trap('낱말만 적은 항목: 은 열거가 아니다', reviewItemListProblems('s.md', '- [x] 428 — 417~419 리뷰 H-3 를 전부 반영했다. `항목:` 열거는 앞 범위와 짝짓는다', counts).some(p => /항목 열거가 없다/.test(p)));
        // ㉙(429): 게시 자산 뒤의 앱 소스 커밋 수
      {
        const doc = '**[420 추가 · 429 정정]** 자산 빌드(**2026-11-30 15:25:44**) 뒤 앱 소스를 고친 커밋은 **3개**입니다 — **404** · **417** · **424**';
        const three = () => [{ hash: 'a', subject: 'fix: 424 무언가' }, { hash: 'b', subject: 'fix: 417 무언가' }, { hash: 'c', subject: 'release: 404 무언가' }];
        trap('수와 번호가 맞으면 조용하다', assetSourceProblems('p.md', doc, three).length === 0);
        trap('커밋이 하나 늘면 잡는다', assetSourceProblems('p.md', doc, () => [...three(), { hash: 'd', subject: 'fix: 430 또 고쳤다' }]).some(p => /4개\*\*인데/.test(p)));
        trap('문단에 없는 묶음을 잡는다', assetSourceProblems('p.md', doc.replace('**424**', '**(없음)**'), three).some(p => /424\*\* 이 그 문단에 적혀 있지 않다/.test(p)));
        trap('꼴을 읽지 못하면 신고한다', assetSourceProblems('p.md', '자산은 그대로입니다', three).some(p => /꼴을 읽지 못했다/.test(p)));
        trap('git 을 못 돌리면 찍기만 한다', assetSourceProblems('p.md', doc, () => null).length === 0);
        // 441(427~430 리뷰 L-8·L-9): 문단 좁히기와 경로 목록
        trap('문단 밖의 번호는 적힌 것으로 보지 않는다', assetSourceProblems('p.md', doc.replace('**424**', '**(없음)**') + String.fromCharCode(10) + String.fromCharCode(10) + '다른 문단에 424 가 있다', three).some(p => /424 이 그 문단에|424[*]{2} 이 그 문단에/.test(p)));
        trap('같은 문단 안이면 조용하다', assetSourceProblems('p.md', doc, three).length === 0);
        trap('경로 셋이 다 있으면 조용하다', assetPathProblems(['src', 'electron', 'server']).length === 0);
        trap('electron 이 빠지면 잡는다', assetPathProblems(['src', 'server']).some(p => /electron/.test(p)));
        trap('server 가 빠지면 잡는다', assetPathProblems(['src', 'electron']).some(p => /server/.test(p)));
        trap('src 하나로 줄이면 잡는다', assetPathProblems(['src']).length === 1);
        // 459(440~447 리뷰 L-4): 기준이 **한 벌**인지 — ASSET_PATHS 가 늘면 이 검사도 함께 안다
        trap('기준이 늘면 빠진 것을 안다', assetPathProblems(ASSET_PATHS, [...ASSET_PATHS, 'nasOutbox']).some(p => /nasOutbox/.test(p)));
        trap('기준이 그대로면 조용하다', assetPathProblems(ASSET_PATHS, ASSET_PATHS).length === 0);
        // 431: 머지 관문이 두 번 빨갰던 자리 — `--since` 에 시간대가 없으면 기계마다 다른 창을 본다
        trap('--since 에 +09:00 을 박는다', assetSinceIso('2026-11-30', '15', '25', '44') === '2026-11-30T15:25:44+09:00');
        // 437(리뷰 M-3): 날짜를 **문서에서** 받는다 — 상수로 굳히면 다시 빌드한 날 창이 틀어진다
        trap('날짜도 인자로 받는다', assetSinceIso('2026-12-07', '09', '00', '00') === '2026-12-07T09:00:00+09:00');
        trap('시각만 적힌 옛 꼴은 날짜를 요구한다', assetSourceProblems('p.md', doc.replace('2026-11-30 15:25:44', '15:25:44'), three).some(p => /날짜가 없다/.test(p)));
        trap('시간대를 떼면 잡는다', assetSinceProblems('2026-11-30 15:25:44').some(p => /시간대가 없다/.test(p)));
        trap('오프셋이 있으면 조용하다', assetSinceProblems(assetSinceIso('2026-11-30', '15', '25', '44')).length === 0);
        trap('두 시간대의 수가 다르면 잡는다', assetTzProblems([1, 2, 3], [1, 2, 3, 4]).some(p => /UTC 3개 · KST 4개/.test(p)));
        trap('같으면 조용하다', assetTzProblems([1, 2, 3], [1, 2, 3]).length === 0);
        trap('한쪽을 못 돌리면 조용하다', assetTzProblems(null, [1]).length === 0 && assetTzProblems([1], null).length === 0);
        // 453(440~447 리뷰 M-1): 문단 좁히기를 **LF 와 CRLF 두 꼴**로 돌린다 — 전에는 LF 덫만 있어
        //      CRLF 사본에서 문단이 문서 전체로 넓어진 것을 아무도 몰랐다.
        {
          const doc = ['머리말', '', '첫 문단 404 숫자', '', '둘째 문단 417 숫자', '', '끝'].join('\n');
          for (const [kind, text] of [['LF', doc], ['CRLF', doc.split('\n').join('\r\n')]]) {
            const at = text.indexOf('404');
            const para = paragraphAround(text, at);
            trap(`${kind}: 그 문단만 돌려준다`, para.includes('404') && !para.includes('417') && !para.includes('머리말'));
            trap(`${kind}: 문단이 문서 전체가 아니다`, para.length < text.length / 2);
          }
          const spaced = ['가 404 나', '   ', '다 417 라'].join('\r\n');
          trap('공백만 있는 줄도 빈 줄로 본다', !paragraphAround(spaced, spaced.indexOf('404')).includes('417'));
          trap('빈 줄이 없으면 글 전체다', paragraphAround('한 문단 404 뿐', 4) === '한 문단 404 뿐');
          // 한 문단은 **여러 줄**이다 — 줄 하나로 좁히면 3-2 의 열거(여러 줄)를 못 본다
          for (const nl of ['\n', '\r\n']) {
            const multi = ['머리말', '', '첫 줄 404', '둘째 줄 417 같은 문단', '', '끝'].join(nl);
            const p = paragraphAround(multi, multi.indexOf('404'));
            trap('한 문단은 줄바꿈을 넘어 이어진다', p.includes('404') && p.includes('417') && !p.includes('머리말'));
            // 가리킨 자리가 **둘째 줄**이어도 그 문단의 앞 줄까지 돌려준다(시작을 줄바꿈으로 좁히면 깨진다)
            const p2 = paragraphAround(multi, multi.indexOf('417'));
            trap('문단의 앞 줄도 함께 돌려준다', p2.includes('404') && !p2.includes('머리말'));
          }
          trap('첫 문단은 글머리부터', paragraphAround(doc, 1).startsWith('머리말'));
          trap('마지막 문단은 글끝까지', paragraphAround(doc, doc.indexOf('끝')).trim() === '끝');
        }
        // ㉚(434, 420~425 리뷰 L-9): 머리말의 열린 항목이 묶음 줄의 반영 목록과 겹치면 잡는다
        {
          const rv = ['# 420~425 독립 리뷰 기록 — **반영 427**(HIGH 1·MED 0·LOW 11)', '',
            '> **아직 열려 있는 셋**: L-1(가) · L-6(나) · L-9(다).', '>', '> **M-6 은 반박했다**: L-3 은 여기 있어도 열린 목록이 아니다.'].join('\n');
          const road = ['- [x] 433 — 무언가(12-01 06:40, 420~425 리뷰 L-3·L-4): 고쳤다.',
            '- [x] 434 — 또 무언가(12-01 07:00, 420~425 리뷰 L-9): 고쳤다.'].join('\n');
          const no434 = road.split('\n')[0];
          trap('열린 항목을 닫았다고 적으면 잡는다', openItemProblems('r.md', rv, road).some(p => /L-9 를 \*\*아직 열려 있다\*\*고 적었는데 묶음 \*\*434\*\*/.test(p)));
          trap('닫힌 목록에 없으면 조용하다', openItemProblems('r.md', rv, no434).length === 0);
          trap('열린 목록 밖의 이름은 겨루지 않는다', !openItemProblems('r.md', rv, no434 + '\n- [x] 435 — (420~425 리뷰 L-1)').some(p => /L-3/.test(p)));
          // 434: 처음 이 덫을 "낱말 경계" 로 적었는데 **그 변이에 조용했다**(이름을 집합으로 겨루므로
          //      `\b` 와 무관하다 — 헛도는 덫이었다). 실제로 지켜야 하는 것은 **이름을 통째로** 겨루는
          //      것이다: `startsWith`·`includes` 로 겨루는 구현이면 열린 L-1 이 닫힌 L-10 에 끌려간다.
          trap('이름을 통째로 겨룬다(L-1 이 L-10 에 끌려가지 않는다)', openItemProblems('r.md', rv, '- [x] 436 — 무언가(420~425 리뷰 L-10·L-11): 고쳤다.').length === 0);
          trap('다른 범위의 묶음 줄과는 짝짓지 않는다', openItemProblems('r.md', rv, '- [x] 437 — 무언가(410~413 리뷰 L-9): 고쳤다.').length === 0);
          // 458(440~447 리뷰 M-5): 리뷰 범위 끝보다 **앞선 묶음**의 언급은 인용이다 — 닫음으로 읽지 않는다
          const rvCite = '# 420~425 리뷰 기록\n\n> **아직 열려 있는**: L-9\n';
          trap('범위 끝보다 앞선 묶음은 인용이다', openItemProblems('r.md', rvCite, '- [x] 423 — 무언가(420~425 리뷰 L-9 가 찾았다): 적었다.').length === 0);
          trap('그 인용을 세어 둔다', openItemProblems('r.md', rvCite, '- [x] 423 — 무언가(420~425 리뷰 L-9 가 찾았다): 적었다.').cited === 1);
          trap('범위 끝과 같은 묶음도 인용이다', openItemProblems('r.md', rvCite, '- [x] 425 — 무언가(420~425 리뷰 L-9): 적었다.').length === 0);
          trap('범위 끝 다음 묶음은 닫음이다', openItemProblems('r.md', rvCite, '- [x] 426 — 무언가(420~425 리뷰 L-9): 고쳤다.').length === 1);
          trap('닫음 자리는 인용으로 세지 않는다', openItemProblems('r.md', rvCite, '- [x] 426 — 무언가(420~425 리뷰 L-9): 고쳤다.').cited === 0);
          trap('열린 항목을 읽는다', openItemProblems('r.md', rv, no434).open.join('·') === 'L-1·L-6·L-9');
          trap('머리말에 열린 자리가 없으면 겨루지 않는다', openItemProblems('r.md', '# 420~425 리뷰 기록', road).open.length === 0);
        }
      }
      // 428(f): 인라인 코드 안의 인용도 주장이 아니다 — 내 428 줄이 그렇게 걸렸다
      //      (446, 427~430 리뷰 L-11: 이 주석이 ㉙ 블록에 밀려 자기 덫과 떨어져 있었다)
      trap('백틱 안의 전부 반영은 주장이 아니다', reviewItemListProblems('s.md', '- [x] 428 — 425 줄은 `417~419 리뷰 … 전부 반영(항목: …)` 으로 적었다', counts).length === 0);
        trap('이름이 뒤따르면 열거로 읽는다', reviewItemListProblems('s.md', '- [x] 428 — 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)', counts).length === 0);
        trap('앞의 낱말을 건너뛰고 뒤의 열거를 찾는다', reviewItemListProblems('s.md', '- [x] 428 — `항목:` 꼴로 적는다. 417~419 리뷰를 전부 반영했다(항목: H-1~H-5 · M-1~M-9 · L-1~L-12)', counts).length === 0);
      }
      trap('같은 이름을 두 번 적어도 한 개로 센다', reviewItemListProblems('s.md', '400~402 리뷰(HIGH 1·MED 0·LOW 0)를 **전부 반영**했다(항목: H-1·H-1)').length === 0);
      // 396(리뷰 M-1): 같은 뜻의 다른 낱말도 본다
      // 397(리뷰 M-4): **완료된 과거 서술**은 주장이 아니다(396 이 낸 거짓 경보 셋).
      trap('나머지 절반은 … 에서 반영했다 는 조용하다', reflectBatchProblems('r.md', '나머지 절반은 390 에서 반영했다', 396).length === 0);
      trap('보류한 결정 셋은 … 에서 정리했다 도 조용하다', reflectBatchProblems('r.md', '보류한 결정 셋은 **395** 에서 정리했다', 396).length === 0);
      trap('미처리 분은 … 에서 처리했다 도 조용하다', reflectBatchProblems('r.md', '미처리 분은 **390** 에서 처리했다', 396).length === 0);
      trap('나머지 N가지는 … 에서 닫는다 를 잡는다', reflectBatchProblems('r.md', '나머지 10가지는 **383** 에서 닫는다', 383).length === 1);
      trap('보류·미처리·못 닫은 도 본다', reflectBatchProblems('r.md', '보류한 3건은 **382** 에서 처리한다', 383).length === 1 && reflectBatchProblems('r.md', '미처리 2건은 **381** 에서 고친다', 383).length === 1);
      // 396(리뷰 M-2): `남은 …` 몫은 **미래 묶음**을 가리켜야 한다
      // 397(리뷰 M-5·L-8): 번호 없는 몫·한 등급만 적은 몫도 더한다
      trap('번호 없는 남은 몫도 더한다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 3·LOW 6)·387(MED 2·LOW 1)에서 반영했고 **남은 MED 0·LOW 0 은 다음 묶음에서 닫는다**').length === 0);
      trap('HIGH 만 적은 몫도 읽는다', reviewSumProblems('s.md', '**400~402 분**(HIGH 3·MED 0·LOW 0)은 403(HIGH 2·MED 0·LOW 0)에서 반영했고 **남은 HIGH 1 은 다음 묶음에서 닫는다**').length === 0);
      trap('남은 몫이 끝난 묶음을 가리키면 잡는다', reviewSumProblems('s.md', '**381~383 분**(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 3·LOW 6)·387(MED 2·LOW 1)에서 반영했고 **남은 MED 0·LOW 0 은 300 에서 닫는다**', read(ROADMAP)).some(p => /이미 끝난 묶음/.test(p)));
      trap('아직 닫지 않은 몫도 더한다', reviewSumProblems('s.md', '**384~387 분**(HIGH 3·MED 6·LOW 8)은 389(HIGH 3·MED 3·LOW 2)에서 반영했고 **남은 MED 3·LOW 6 은 390 에서 닫는다**').length === 0);
      trap('남은 몫까지 더해도 모자라면 잡는다', reviewSumProblems('s.md', '**384~387 분**(HIGH 3·MED 6·LOW 8)은 389(HIGH 3·MED 3·LOW 2)에서 반영했고 **남은 MED 1·LOW 6 은 390 에서 닫는다**').some(p => /MED/.test(p)));
      // 389: 리뷰 기록은 결함을 **인용**한다 — 인용 안의 수는 주장이 아니다.
      trap('백틱 안의 수는 인용이다', reflectBatchProblems('r.md', '잡힌 것은 `미반영 — **383**` 꼴뿐이었다', 383).length === 0);
      trap('따옴표 안의 수도 인용이다', reflectBatchProblems('r.md', '실제 글("남은 10가지는 **383** 에서 닫는다")에는 그 낱말이 없다', 383).length === 0);
      trap('인용 밖의 같은 모양은 그대로 잡는다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 — **383** |', 383).length === 1);
      // 389(384~387 리뷰 H-3): 훅은 **코드로** 막아야 한다 — 주석은 막는 것이 아니다.
      const hookOk = ['#!/usr/bin/env bash', '# 설명', 'if [ "$SKIP" = "1" ]; then', '  exit 0', 'fi', 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n');
      trap('도는 훅은 조용하다', hookProblems('h', hookOk, ['check-a']).length === 0);
      trap('이름이 주석에만 있으면 잡는다', hookProblems('h', ['#!/usr/bin/env bash', '# node scripts/check-a.mjs 를 돌린다', 'exit 1'].join('\n'), ['check-a']).some(p => /코드에서/.test(p)));
      trap('exit 1 이 주석에만 있으면 잡는다', hookProblems('h', ['node scripts/check-a.mjs', '# 실패하면 exit 1 한다'].join('\n'), ['check-a']).some(p => /코드에/.test(p)));
      trap('가드 앞의 조건 없는 exit 0 을 잡는다', hookProblems('h', ['#!/usr/bin/env bash', 'exit 0', 'out=$(node scripts/check-a.mjs) || exit 1'].join('\n'), ['check-a']).some(p => /조건 없이/.test(p)));
      trap('조건 안의 exit 0 은 정상이다', hookProblems('h', hookOk, ['check-a']).length === 0 && hookOk.includes('  exit 0'));
      trap('본문을 비우고 주석만 남기면 세 건 다 잡는다', hookProblems('h', ['#!/usr/bin/env bash', '# node scripts/check-a.mjs · exit 1 설명', 'exit 0'].join('\n'), ['check-a']).length >= 2);
      // 395(388~392 리뷰 H-2): **끄면서 이유를 적는** 모양 — 389 는 줄 전체 일치만 봐서 전부 통과했다.
      const offShape = (...extra) => hookProblems('h', ['#!/usr/bin/env bash', ...extra, 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']);
      trap('exit 0 뒤에 주석이 붙어도 잡는다', offShape('exit 0  # 11-29 급해서 잠깐 끈다').some(p => /빠져나간다/.test(p)));
      trap('exit 0; 도 잡는다', offShape('exit 0;').some(p => /빠져나간다/.test(p)));
      trap('exec true 도 잡는다', offShape('exec true').some(p => /빠져나간다/.test(p)));
      trap('trap … exit 0 을 잡는다', offShape('trap "exit 0" EXIT').some(p => /trap/.test(p)));
      trap('가드가 함수 안에만 있고 아무도 부르지 않으면 잡는다', hookProblems('h', ['#!/usr/bin/env bash', 'run_guards() {', '  out=$(node scripts/check-a.mjs) || exit 1', '}', 'exit 0'].join('\n'), ['check-a']).some(p => /함수/.test(p)));
      trap('그 함수를 부르면 조용하다', hookProblems('h', ['#!/usr/bin/env bash', 'run_guards() {', '  out=$(node scripts/check-a.mjs) || exit 1', '}', 'run_guards', 'exit 0'].join('\n'), ['check-a']).length === 0);
      trap('조건 안의 exit 0 은 여전히 정상이다', hookProblems('h', ['#!/usr/bin/env bash', 'if [ "$SKIP" = "1" ]; then', '  exit 0', 'fi', 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']).length === 0);
      // 400(397~399 리뷰 M-1): 397 의 깊이 셈이 **한 줄 블록에서 +1 을 남겨** 그 뒤의 맨 왼쪽
      //      `exit 0` 을 '조건 안' 으로 보냈다(신고는 '깊이를 잃었다' 뿐이고 그 줄 이름은 불리지 않았다).
      //      그리고 정당한 한 줄 블록만 있어도 가드가 멈췄다 — 둘 다 거짓이다.
      const oneLineBlock = ['#!/usr/bin/env bash', 'if [ -n "$X" ]; then :; fi'];
      trap('한 줄 블록 뒤의 조건 없는 exit 0 을 이름까지 집는다', hookProblems('h', [...oneLineBlock, 'exit 0', 'out=$(node scripts/check-a.mjs) || exit 1'].join('\n'), ['check-a']).some(p => /조건 없이/.test(p)));
      trap('정당한 한 줄 블록만 있으면 조용하다', hookProblems('h', [...oneLineBlock, 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']).length === 0);
      trap('한 줄 for 블록도 깊이를 남기지 않는다', hookProblems('h', ['#!/usr/bin/env bash', 'for f in a b; do :; done', 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']).length === 0);
      // 400(리뷰 M-2): 따옴표 안의 영어 낱말을 블록 여닫기로 세어 거짓 경보가 났다
      trap('따옴표 안의 for 는 블록이 아니다', hookProblems('h', ['#!/usr/bin/env bash', 'echo "주의: for 루프를 확인하세요" >&2', 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']).length === 0);
      trap('따옴표 안의 if 도 블록이 아니다', hookProblems('h', ['#!/usr/bin/env bash', "echo '주의: if 문을 확인하세요' >&2", 'out=$(node scripts/check-a.mjs) || exit 1', 'exit 0'].join('\n'), ['check-a']).length === 0);
      // 400(리뷰 H-3): **한 줄 함수** 안의 간접 호출 — 397 이 닫았다고 적은 바로 그 모양이 조용했다
      trap('한 줄 함수 안에만 있는 가드를 잡는다', hookProblems('h', ['#!/usr/bin/env bash', 'run_guards() {', '  out=$(node scripts/check-a.mjs) || exit 1', '}', 'never() { run_guards; }', 'exit 0'].join('\n'), ['check-a']).some(p => /함수/.test(p)));
      trap('한 줄 함수를 맨 바깥에서 부르면 조용하다', hookProblems('h', ['#!/usr/bin/env bash', 'run_guards() {', '  out=$(node scripts/check-a.mjs) || exit 1', '}', 'wrap() { run_guards; }', 'wrap', 'exit 0'].join('\n'), ['check-a']).length === 0);
      trap('while 블록 안의 exit 0 도 정상이다', hookProblems('h', ['#!/usr/bin/env bash', 'while read -r x; do', '  exit 0', 'done', 'out=$(node scripts/check-a.mjs) || exit 1'].join('\n'), ['check-a']).length === 0);
      trap('블록을 닫은 뒤의 exit 0 은 잡는다', hookProblems('h', ['#!/usr/bin/env bash', 'if [ "$SKIP" = "1" ]; then', '  echo 가', 'fi', 'exit 0', 'out=$(node scripts/check-a.mjs) || exit 1'].join('\n'), ['check-a']).some(p => /빠져나간다/.test(p)));
      // 387(381~383 리뷰 M-5): 반영 칸이 **끝난 묶음**을 "앞으로 닫을 묶음" 으로 가리키면 잡는다.
      trap('미반영이 끝난 묶음을 가리키면 잡는다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 — **383** |', 383).length === 1);
      trap('미반영이 앞으로 올 묶음을 가리키면 조용하다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 — **384** |', 383).length === 0);
      // 389(384~387 리뷰 H-2): **실제로 383 이 남긴 문장**을 지그로 쓴다 — 387 의 지그는 굵게가
      //      문장 전체를 감싼, 이 저장소에 없는 표기여서 통과했고 진짜 모양은 통과했다.
      trap('남은 N가지는 383·384 에서 닫는다 를 잡는다', reflectBatchProblems('r.md', '남은 10가지는 **383·384** 에서 닫는다', 383).length === 1);
      trap('굵게가 문장을 감싼 표기도 잡는다', reflectBatchProblems('r.md', '**미반영 10가지는 383·384 에서**', 383).length === 1);
      trap('앞으로 올 번호는 조용하다', reflectBatchProblems('r.md', '남은 10가지는 **384·385** 에서 닫는다', 383).length === 0);
      trap('아직·예정·다음 묶음도 본다', reflectBatchProblems('r.md', '아직 **383** 에서 닫지 않았다', 383).length === 1 && reflectBatchProblems('r.md', '다음 묶음 **382** 에서', 383).length === 1);
      trap('방향 표지가 없는 평범한 글은 보지 않는다', reflectBatchProblems('r.md', '남은 격차는 기기별 기록이다(382 에서 적었다)', 383).length === 0);
      trap('닫는 뜻이 없는 산문은 보지 않는다', reflectBatchProblems('r.md', '남은 1개는 사유를 적음 — 289 신설, 322~325 에서 흉내 서버 빌드로 덮었다', 383).length === 0);
      trap('범위는 묶음 하나가 아니다', reflectBatchProblems('r.md', '남은 것은 322~325 에서 반영했다', 383).length === 0);
      trap('미반영 칸은 닫는 뜻이 없어도 본다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 — **383** |', 383).length === 1);
      trap('주장을 세어 돌려준다', (() => { const seen = new Set(); reflectBatchProblems('r.md', '남은 10가지는 **384·385** 에서 닫는다', 383, seen); return seen.size === 2; })());
      trap('반영된 칸은 보지 않는다', reflectBatchProblems('r.md', '| L-1 | 가 | **382** — 고쳤다 |', 383).length === 0);
      trap('번호가 없는 칸은 보지 않는다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 |', 383).length === 0);
      trap('두 자리 수는 번호로 읽지 않는다', reflectBatchProblems('r.md', '| L-1 | 가 | 미반영 — **25**자리 |', 383).length === 0);
      trap('미반영보다 앞에 있는 수는 보지 않는다', reflectBatchProblems('r.md', '| L-1 | 378 이 만든 자리 | 미반영 — **390** |', 383).length === 0);
      trap('미반영분 같은 다른 낱말은 보지 않는다', reflectBatchProblems('r.md', '**미반영분 마무리(259, 발주 제안)**', 383).length === 0);
      trap('괄호 안 산문의 수는 대상이 아니다', reflectBatchProblems('r.md', '| M-5 | 가 | 미반영 — **390**(그 줄은 384 에서 다시 썼다) |', 383).length === 0);
      // 386(381~383 리뷰 M-4): 게이트도 **실제 호출 줄만** 본다 — 돌지 않게 만든 대입은 밖이다.
      const gateSrc = ["flags.T = step('T', '앱 타입', 'npx', ['tsc']);", "if (false) flags.W = step('W', '기록', 'node', ['scripts/check-docs-claims.mjs']);", "  flags.G = step('G', '갭', 'node', ['scripts/check-gap-claims.mjs']);", "// flags.H = step('H', '노트', 'node', ['scripts/check-release-notes.mjs']);"].join('\n');
      trap('맨 왼쪽 열의 대입은 도는 것이다', gateStepText(gateSrc).includes('tsc'));
      trap('조건 안으로 들어간 대입은 아니다', !gateStepText(gateSrc).includes('check-docs-claims'));
      trap('들여쓴 대입도 아니다', !gateStepText(gateSrc).includes('check-gap-claims'));
      trap('주석 처리한 대입도 아니다', !gateStepText(gateSrc).includes('check-release-notes'));
      trap('호출이 없으면 빈 글이다', gateStepText('const x = 1;') === '');
      // 386(381~383 리뷰 H-1): `jobs:` **밖**의 글은 도는 것이 아니다 — `on: … paths:` 목록에
      //      이름이 적힌 가드가 **단계를 지워도** "돈다" 로 읽혔다(그 행은 만든 날부터 꺼져 있었다).
      const wfPaths = ['on:', '  push:', '    paths:', "      - 'scripts/check-a.mjs'", 'jobs:', '  build:', '    steps:', '      - run: npm run check:b'].join('\n');
      trap('경로 필터의 이름은 도는 것이 아니다', !enabledWorkflowText(wfPaths).includes('check-a.mjs'));
      trap('같은 글의 진짜 단계는 남는다', enabledWorkflowText(wfPaths).includes('check:b'));
      trap('jobs 가 없으면 빈 글이다', enabledWorkflowText(['on:', '  push:', '    paths:', "      - 'scripts/check-a.mjs'"].join('\n')) === '');
      // 386(리뷰 H-2): **끄면서 왜 껐는지 적는** 모양이 전부 통과했다 — 모양마다 박는다.
      const wfJob = (...extra) => ['jobs:', '  build:', '    steps:', '      - run: npm run check:a', ...extra].join('\n');
      trap('줄 끝 주석이 붙은 if: false', !enabledWorkflowText(wfJob('        if: false # 11-29 임시로 끔')).includes('check:a'));
      trap('줄 끝 주석이 붙은 continue-on-error', !enabledWorkflowText(wfJob('        continue-on-error: true  # 당분간')).includes('check:a'));
      trap('블록 스칼라 if', !enabledWorkflowText(wfJob('        if: >-', '          false')).includes('check:a'));
      trap('따옴표 친 식 ${{ \'false\' }}', !enabledWorkflowText(wfJob("        if: ${{ 'false' }}")).includes('check:a'));
      trap('식으로 쓴 continue-on-error', !enabledWorkflowText(wfJob('        continue-on-error: ${{ true }}')).includes('check:a'));
      trap('한 줄 플로우 매핑의 if: false', !enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - { run: npm run check:a, if: false }'].join('\n')).includes('check:a'));
      trap('job 이름에 줄 끝 주석이 있어도 job 이다', !enabledWorkflowText(['jobs:', '  build: # 주 작업', '    if: false', '    steps:', '      - run: npm run check:a'].join('\n')).includes('check:a'));
      trap('네 칸 들여쓴 job 도 본다', !enabledWorkflowText(['jobs:', '    build:', '        if: false', '        steps:', '          - run: npm run check:a'].join('\n')).includes('check:a'));
      trap('job 의 if 에 줄 끝 주석', !enabledWorkflowText(['jobs:', '  build:', '    if: false # 잠시', '    steps:', '      - run: npm run check:a'].join('\n')).includes('check:a'));
      trap('run 본문의 \'if: false\' 글자는 조건이 아니다', enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - run: |', '          echo "if: false"', '          npm run check:a'].join('\n')).includes('check:a'));
      trap('평범한 조건은 살려 둔다(주석까지)', enabledWorkflowText(wfJob('        if: failure() # 실패 때만')).includes('check:a'));
      // 390(384~387 리뷰 M-1): **깃허브 기본 들여쓰기**(`steps:` 와 같은 열의 `- run:`)와
      //      **따옴표 친 job 이름**에서 한 단계의 `if: false` 가 job 전체를 끈 것으로 읽혔다.
      const flat = ['jobs:', '  build:', '    steps:', '    - run: npm run check:a', '      if: false', '    - run: npm run check:b'].join('\n');
      trap('기본 들여쓰기에서 끈 단계만 꺼진다', !enabledWorkflowText(flat).includes('check:a') && enabledWorkflowText(flat).includes('check:b'));
      const quotedJob = ['jobs:', '  "build":', '    steps:', '      - run: npm run check:a', '        if: false', '      - run: npm run check:b'].join('\n');
      trap('따옴표 친 job 이름도 job 이다', !enabledWorkflowText(quotedJob).includes('check:a') && enabledWorkflowText(quotedJob).includes('check:b'));
      trap('따옴표 친 job 을 끄면 그 단계 전부가 꺼진다', !enabledWorkflowText(['jobs:', '  "build":', '    if: false', '    steps:', '      - run: npm run check:a'].join('\n')).includes('check:a'));
      // 390(리뷰 M-2): 단계의 **표시 이름**에 가드 이름이 있어도 그것은 도는 것이 아니다.
      const named = ['jobs:', '  build:', '    steps:', '      - name: 기록 검증(npm run check:a)', '        run: npm run check:b'].join('\n');
      trap('단계 표시 이름은 도는 것이 아니다', !enabledWorkflowText(named).includes('check:a'));
      trap('같은 단계의 run 은 그대로 본다', enabledWorkflowText(named).includes('check:b'));
      trap('플로우 매핑의 name 토막도 뺀다', !enabledWorkflowText(['jobs:', '  build:', '    steps:', '      - { name: npm run check:a, run: npm run check:b }'].join('\n')).includes('check:a'));
      const gRow = gRowFixture;
      trap('적었는데 안 돌면 잡는다', gateCellProblems([gRow('check:a', 'client-ci · 묶음 게이트', { ci: false, relAll: false, relChecks: false, gate: true })]).some(p => /실물에 없다/.test(p)));
      trap('도는데 안 적었으면 잡는다', gateCellProblems([gRow('check:a', '묶음 게이트', { ci: true, relAll: false, relChecks: false, gate: true })]).some(p => /적혀 있지 않다/.test(p)));
      trap('맞으면 조용하다', gateCellProblems([gRow('check:a', 'client-ci · release:all · release:checks · 묶음 게이트', { ci: true, relAll: true, relChecks: true, gate: true })]).length === 0);
      trap('같음 칸은 위 줄을 물려받는다', gateCellProblems([gRow('check:a', 'client-ci · release:all · release:checks · 묶음 게이트', { ci: true, relAll: true, relChecks: true, gate: true }), gRow('check:b', '같음', { ci: true, relAll: true, relChecks: true, gate: true })]).length === 0);
      trap('물려받은 칸도 틀리면 잡는다', gateCellProblems([gRow('check:a', 'client-ci · release:all · release:checks · 묶음 게이트', { ci: true, relAll: true, relChecks: true, gate: true }), gRow('check:b', '같음', { ci: false, relAll: true, relChecks: true, gate: true })]).length === 1);
      trap('주장이 있는 계열은 조용하다', familyFloorProblems({ 모듈: 2, 화면칸: 5 }).length === 0);
      // 399: ㉘ — ㉒ 는 **있는 행**만 본다. 행이 아예 없는 가드를 표가 모르는 것을 잡는다.
      const tBody = ['| `npm run check:a` | 설명 | client-ci |', '| `npm run check:b` | 설명 | 같음 |'].join('\n');
      trap('표에 없는 가드를 잡는다', tableCoverageProblems(['check:a', 'check:c'], tBody, {}).out.some(p => /check:c` 행이 없다/.test(p)));
      trap('사유를 적은 면제는 조용하다', tableCoverageProblems(['check:a', 'check:c'], tBody, { 'check:c': '사유' }).out.length === 0);
      trap('행이 생긴 면제는 잡는다', tableCoverageProblems(['check:a'], tBody, { 'check:a': '사유' }).out.some(p => /면제 목록에도 있다/.test(p)));
      trap('없는 스크립트를 가리키는 면제는 잡는다', tableCoverageProblems(['check:a'], tBody, { 'check:gone': '사유' }).out.some(p => /낡은 면제다/.test(p)));
      trap('전부 행이 있으면 조용하다', tableCoverageProblems(['check:a', 'check:b'], tBody, {}).out.length === 0);
      trap('덮은 행 수를 센다', tableCoverageProblems(['check:a', 'check:b', 'check:c'], tBody, { 'check:c': '사유' }).covered === 2);
      // 400(397~399 리뷰 L-1): 닫는 백틱을 `.` 로 둬서 **접두사 이름**이 남의 행에 가려졌다
      trap('접두사 이름은 남의 행으로 세지 않는다', tableCoverageProblems(['check:a-conv', 'check:a'], ['| `npm run check:a-conv` | 설명 | client-ci |'].join('\n'), {}).out.some(p => /check:a` 행이 없다/.test(p)));
      trap('이름이 정확히 맞는 행은 센다', tableCoverageProblems(['check:a'], ['| `npm run check:a` | 설명 | client-ci |'].join('\n'), {}).out.length === 0);
      // 400(리뷰 M-4): 한 행도 알아보지 못하면 **아무것도 대조하지 않는다** — 그 사실을 센 수로 알린다
      trap('아무 행도 못 읽으면 덮은 수가 0 이다', tableCoverageProblems(['check:a'], '표가 아닌 글', {}).covered === 0);
      trap('주장 0개 계열을 신고한다', familyFloorProblems({ 모듈: 0, 화면칸: 5 }).length === 1);
      trap('어느 계열인지 말한다', familyFloorProblems({ libUnits: 0 })[0].includes('libUnits'));
      trap('여러 계열이 비면 각각 신고한다', familyFloorProblems({ 모듈: 0, 함수: 0 }).length === 2);
      trap('재검증 차수가 직전+1 이면 조용하다', recheckSequenceProblems([370, 369, 368]).length === 0);
      trap('차수를 건너뛰면 잡는다', recheckSequenceProblems([372, 369, 368])[0].includes('370차'));
      trap('같은 차수를 또 적으면 잡는다', recheckSequenceProblems([370, 370, 369])[0].includes('두 번'));
      trap('줄이 하나뿐이면 보지 않는다', recheckSequenceProblems([370]).length === 0);
      // 370: 이 문서는 **오름 블록**(옛 3차~247차)과 **내림 블록**(지금)을 함께 가진다 —
      //      첫 판은 "문서 순서의 첫 줄" 을 가장 새 것으로 보아 134차를 가장 새 차수로 찍었다.
      trap('오름 블록 뒤의 내림 블록 맨 위를 본다', recheckSequenceProblems([100, 101, 370, 369, 368]).length === 0);
      // 372(리뷰 M-1): 370 은 여기서 "오름 블록만 있으면 보지 않는다" 를 지켰는데, 그 면제가
      //      **문서 끝에 새 줄을 붙이는 수법**을 그대로 통과시켰다(399차를 붙여도 조용했다).
      //      이 저장소의 새 줄 규칙은 "내림 블록 맨 위" 이므로, 최댓값이 마지막 줄이면 신고한다.
      // 373(리뷰 L-1): 최댓값 아래 창 안의 중복·건너뜀·뒤바뀜
      // 375(372~374 리뷰 L-1): 이 덫은 `372` 만 봐서, 중복 가지를 지워도 바로 아래 "1씩 줄어들지
      //      않는다" 가지가 같은 입력을 잡고 메시지에 372 가 들어가 **그대로 통과**했다.
      trap('창 안의 잇따른 중복을 잡는다', recheckSequenceProblems([373, 372, 372, 371])[0].includes('잇따라 두 번'));
      trap('창 안의 건너뜀을 잡는다', recheckSequenceProblems([373, 372, 370, 369])[0].includes('370'));
      trap('창 안의 뒤바뀜을 잡는다', recheckSequenceProblems([373, 372, 369, 370, 368]).length === 1);
      trap('창 밖(11번째 아래)의 불규칙은 보지 않는다', recheckSequenceProblems([383, 382, 381, 380, 379, 378, 377, 376, 375, 374, 326, 326, 324]).length === 0);
      trap('멀쩡한 내림 블록은 조용하다', recheckSequenceProblems([373, 372, 371, 370, 369]).length === 0);
      // 373(리뷰 M-2 의 뿌리): 가드 목록은 package.json 에서 뽑는다
      const pkgList = guardScriptsFromPkg(JSON.stringify({ scripts: {
        'check:docs': 'node scripts/check-docs-claims.mjs --selftest && node scripts/check-docs-claims.mjs',
        'check:gap': 'node scripts/check-gap-claims.mjs', 'build': 'vite build', 'check:e2e-types': 'tsc -p e2e --noEmit',
      } }));
      trap('check:* 의 스크립트만 모은다', pkgList.join(',') === 'check-docs-claims,check-gap-claims');
      trap('스크립트가 없는 check:* 는 건너뛴다', !guardScriptsFromPkg(JSON.stringify({ scripts: { 'check:e2e-types': 'tsc -p e2e --noEmit' } })).length);
      trap('망가진 package.json 은 빈 목록', guardScriptsFromPkg('{{{').length === 0);
      trap('지금 package.json 에서 여덟 개 이상 뽑힌다', guardScriptsFromPkg(read('package.json')).length >= 8);
      trap('최댓값이 마지막 줄이면 신고한다', recheckSequenceProblems([100, 101, 102]).length === 1);
      trap('문서 끝에 붙인 새 차수를 잡는다', recheckSequenceProblems([370, 369, 368, 399]).length === 1);
      trap('재검증 줄이 하나도 없으면 신고한다', recheckSequenceProblems([]).length === 1);
      trap('내림 블록 맨 위가 어긋나면 잡는다', recheckSequenceProblems([100, 101, 375, 369, 368]).length === 1);
    }
    // 356: ⑮ 의 asar 시각도 같은 결함이었다 — 서울 기준으로 못 박았는지 고정된 순간으로 확인한다
    {
      const kst = seoulStamp(new Date(Date.UTC(2026, 10, 27, 16, 6)));
      trap('asar 시각은 서울 기준', kst.md === '11-28' && kst.hm === '01:06');
      // 368: ⑪-2 — GAP 표의 모양(`N자리 중 M자리`)을 44묶음 동안 아무 가드도 보지 않았다.
      //      369: 덫 입력에 **주제 표시**(창)를 넣는다 — 368 의 덫 글은 주제가 없어 이제 'offtopic' 이다.
      const slotNow = modalSlotClaims('창 접근성: 지금 **56자리 중 55자리**이며 1개만 사유를 적어 둔다', 'x.md');
      trap('지금 표시가 붙은 자리-자리 주장을 본다', slotNow.length === 1 && slotNow[0].kind === 'now' && slotNow[0].total === 56 && slotNow[0].covered === 55);
      const slotPast = modalSlotClaims('295 에서 미룬 창 다섯 개를 넣어 56자리 중 42자리가 덮였고', 'x.md');
      trap('지금 표시가 없으면 과거 서술로 센다', slotPast.length === 1 && slotPast[0].kind === 'past');
      trap('과거 서술은 대조 대상이 아니다', nowSlotClaims(slotPast).length === 0 && pastSlotClaims(slotPast).length === 1);
      trap('지금 주장은 대조 대상이다', nowSlotClaims(slotNow).length === 1 && pastSlotClaims(slotNow).length === 0);
      const slotBoth = modalSlotClaims('창 자리 56개 중 게이트가 여는 것 55자리. 295 당시 — 창 56자리 중 42자리', 'x.md');
      trap('개-자리 모양과 섞여도 각각 센다', nowSlotClaims(slotBoth).length === 1 && nowSlotClaims(slotBoth)[0].covered === 55);
      // 369(리뷰 H-3): 368 은 "표시가 둘이면 가까운 쪽이 이긴다" 는 **우선순위 규칙을 적어 두었지만**
      //      `지금` 과 `당시` 는 함께 참일 수 없다(당시 뒤에는 분리자만 와야 한다 — 조합 전수로 동시 참 0회).
      //      그래서 그 판정 줄은 도달 불가였고, 그것을 "지킨다" 던 덫은 다른 이유로 통과했다.
      //      이제 **실제 갈림**을 본다: `당시` 뒤 수는 지금 표시가 없어 과거, `당시 … 지금 N` 은 지금이다.
      trap('당시 표시만 있으면 과거 서술', modalSlotClaims('창 289 당시 — 56자리 중 42자리', 'x.md').every(c => c.kind === 'past'));
      const slotMixed = modalSlotClaims('창 289 당시 지금 56자리 중 42자리', 'x.md');
      trap('당시가 앞서도 수 바로 앞 지금이 이긴다', slotMixed.length === 1 && slotMixed[0].kind === 'now');
      trap('개-자리 모양에 당시가 붙으면 과거', modalSlotClaims('창 자리 289 당시 56개 중 42자리', 'x.md').every(c => c.kind === 'past'));
      // 369(리뷰 H-2): **주제 표시가 없으면 창 가드의 수가 아니다** — 이 문서들은 `자리` 를 네 가드에 쓴다.
      //      리뷰가 "지금 18자리 중 17자리가 키보드로 닿는다" 를 심어 거짓 경보를 재현했다(나도 재현했다).
      const offTopic = modalSlotClaims('키보드 경로 가드: 훑은 자리 중 지금 18자리 중 17자리가 키보드로 닿는다', 'x.md');
      trap('주제 표시가 없으면 대조하지 않는다', offTopic.length === 1 && offTopic[0].kind === 'offtopic' && nowSlotClaims(offTopic).length === 0);
      // 375(리뷰 H-4): 372 기록은 "덫으로 고정했고" 라고 적었지만 `modalTopicNear` 를 찌르는 덫이
      //      **하나도 없었다**(거리 규칙·라벨 칸·칸 경계 전부). 리뷰가 세 변이를 무사통과시켰다.
      //      아래 기댓값은 **먼저 재서** 적은 것이다 — 372 는 기대를 먼저 적어 틀렸다.
      const topicAt = (text) => { const at = text.search(/\d+자리 중|\d+개 중/); return modalTopicNear(text, at); };
      trap('라벨 칸에만 주제가 있어도 본다', topicAt('| 창 접근성 | 지금 99자리 중 98자리 — 확인 |') === true);
      trap('가운데 칸의 주제는 보지 않는다', topicAt('| 가 | 창 자리 | 지금 99자리 중 98자리 |') === false);
      trap('같은 칸에서 다른 주제가 더 가까우면 주제 밖', topicAt('창 자리 이야기였지만 키보드 지금 99자리 중 98자리') === false);
      trap('같은 칸에서 창이 더 가까우면 주제', topicAt('키보드 이야기였지만 창 자리 지금 99자리 중 98자리') === true);
      trap('창고는 주제 낱말이 아니다', topicAt('지금 99자리 중 98자리를 치우고 창고로 옮겼다.') === false);
      trap('창구도 주제 낱말이 아니다', topicAt('| 예약 창구 수용 | 지금 99자리 중 98자리 |') === false);
      // 378(리뷰 M-1): 금지 목록이 아니라 **단독 토큰**이어야 한다 — 창작·창의·창출로 고정한다
      trap('창작은 주제 낱말이 아니다', topicAt('신규 창작 과제: 지금 99자리 중 98자리') === false);
      trap('창의도 아니다', topicAt('창의적인 개선을 모아 지금 99자리 중 98자리를 적었다') === false);
      trap('창출도 아니다', topicAt('| 신규 가치 창출 과제 | 지금 99자리 중 98자리 |') === false);
      trap('홀로 선 창은 주제 낱말이다', topicAt('어드민 창 열한 개를 덮어 지금 56자리 중 55자리') === true);
      trap('대비 문장도 대조하지 않는다', modalSlotClaims('글자 대비: 지금 18자리 중 18자리가 기준을 넘는다', 'x.md').every(c => c.kind === 'offtopic'));
      trap('개-자리 모양도 주제 표시를 요구한다', modalSlotClaims('초점 표시: 지금 200개 중 199자리가 덮였다', 'x.md').every(c => c.kind === 'offtopic'));
      // 369(리뷰 M-2): 인용 면제는 **표의 칸 단위**다 — 전에는 줄 시작부터 따옴표를 세어, 1만 자가 넘는
      //      Q-3 행의 앞쪽 따옴표 짝이 깨지면 그 뒤 모든 주장이 **조용히** 면제됐다(리뷰가 심어 확인).
      const cellRow = '| 앞 칸에 짝 안 맞는 따옴표 " 가 있다 | 창 자리: 지금 56자리 중 55자리 |';
      trap('다른 칸의 따옴표는 면제하지 않는다', nowSlotClaims(modalSlotClaims(cellRow, 'x.md')).length === 1);
      const sameCell = '| 창 자리: 리뷰가 "지금 56자리 중 42자리 라고 적었다 |';
      trap('같은 칸의 인용은 면제한다', modalSlotClaims(sameCell, 'x.md').every(c => c.kind === 'quoted'));
      trap('건너뛴 자리는 종류별로 세어 돌려준다', skippedSlotClaims(modalSlotClaims(sameCell, 'x.md')).length === 1);
      // 369(리뷰 H-1·M-3): **주장이 0개면 통과가 아니다** — `지금` 한 낱말을 지우면 꺼지던 길을 닫는다
      const floorOff = slotFloorProblems([{ rel: 'a.md', text: '`npm run check:modal-a11y` 가 지킨다. 덮어 56자리 중 55자리.', claims: modalSlotClaims('`npm run check:modal-a11y` 가 지킨다. 덮어 56자리 중 55자리.', 'a.md') }]);
      trap('가드를 적고 지금 주장이 없으면 신고', floorOff.length === 2 && floorOff.some(p => /지금 주장이 하나도 없다/.test(p)));
      const floorOk = [{ rel: 'a.md', text: '`npm run check:modal-a11y`', claims: modalSlotClaims('창 자리: 지금 56자리 중 55자리', 'a.md') }];
      trap('지금 주장이 있으면 조용하다', slotFloorProblems(floorOk).length === 0);
      trap('주장이 전부 0개면 신고', slotFloorProblems([{ rel: 'a.md', text: '그냥 글', claims: [] }]).some(p => /아무것도 대조하지 않는다/.test(p)));
      trap('대조한 수가 주장 수와 같으면 조용하다', comparedCountProblems(3, 3).length === 0);
      trap('비교를 끄면 신고한다', comparedCountProblems(3, 0).length === 1);
      trap('일부만 대조하면 신고한다', comparedCountProblems(3, 2)[0].includes('2개만 대조'));
      trap('가드를 적지 않은 문서는 바닥 검사 밖', slotFloorProblems([{ rel: 'a.md', text: '그냥 글', claims: [] }, { rel: 'b.md', text: '창 자리: 지금 56자리 중 55자리', claims: modalSlotClaims('창 자리: 지금 56자리 중 55자리', 'b.md') }]).length === 0);
      // 368: 같은 수를 한 번만 센다 — 덮인 것의 **내역**을 적으면 두 모양이 겹친다
      //      ("창 자리 56개 중 55자리 중 42자리는 PC 게이트"). 겹친 자리를 또 세면 거짓 경보가 난다.
      //      처음 쓴 덫은 두 모양에 걸리지 않는 글이라 변이를 놓쳤다 — 겹침이 실제로 일어나는 글로 바꿨다.
      const slotNest = modalSlotClaims('창 자리 56개 중 55자리 중 42자리는 PC 게이트', 'x.md');
      trap('겹치는 자리를 두 번 세지 않는다', slotNest.length === 1 && slotNest[0].covered === 55);
      // 368: 기준 문구가 `자리 중 자리` 모양이어도 면제 수가 **창 가드**에 붙는다(BASE_PAIR)
      const exSlot = exemptionClaims('| check:testids | 227칸 중 227칸 |\n| check:modal-a11y | 지금 56자리 중 55자리, 남은 1개는 사유를 적음 |', 'x.md');
      trap('자리-자리 기준 문구도 창 가드를 고른다', exSlot.length === 1 && exSlot[0].guard.key === 'modal');
      // 368: 선언 세기 — 열 0 만 세던 367 의 H-2 가 다시 생기지 않게
      const decl = countTestDecls(['test(\'a\', () => {});', '  test(\'b\', () => {});', '// test(\'c\') 주석', ' * test(\'d\') 머리말', "  test.skip('e', () => {});"].join('\n'));
      trap('들여쓴 선언도 센다', decl.total === 3 && decl.indented === 2);
      trap('주석 줄의 test( 는 세지 않는다', countTestDecls("// test('x', () => {});").total === 0);
      trap('이름 안의 test( 는 세지 않는다', countTestDecls('latest(1);').total === 0);
    }
  }
  console.log(`[check-docs-claims] selftest OK — 덫(코드 펜스·화면 칸 개수형 2종·줄표 끼운 당시 3종·표시 없는 개수형·중간 빈 칸 2종·릴리스 단계 3종·서버 테스트 주장·표 열 수·모자란 칸·이스케이프 파이프·표 아닌 글·넓힌 자기 범위 말·숫자 3종·넓은 표현 2종·묶음 해시·범위·누계·리뷰 건수·당시 면제 3종·날짜만 면제 금지·브랜치 마침표·어순 반대 범위·범위 개수·묶음 없는 줄·당시 범위·참조 면제·자기 범위·한 줄에 섞인 참조·표시 없는 범위는 ② 밖·표시된 범위·네 자리 묶음·면제 수 6종·outbox 수·기준 문구 없는 수·굵은 기준 문구·창 자리 기준 수·맨 outbox 수·넓힌 서버 테스트 수·러너만 적힌 수·리뷰 회수 2종·exe 시각 8종·느슨한 묶음 번호 2종·빠진 가드 줄 2종·부분 집합 리뷰 수 3종) 통과 + 새 검사 덫 ${newTraps}종 + 삽입기 덫 ${insertTraps}종${skippedTraps > 0 ? ' (+ 건너뜀 ' + skippedTraps + '종 — git 을 읽을 수 없는 환경)' : ''}(코어 잠금 표·§4 범위·기록 시각 — **이 수는 세어서 찍는다**, 352~354 리뷰 M-2)`);
}

if (process.argv.includes('--selftest')) { selftest(); process.exit(0); }

const problems = [];

// ① 묶음 기록의 커밋 해시가 실재하는가
{
  const lines = batchLines(read(ROADMAP));
  // 해시는 묶음 커밋 **뒤에** 적는다(커밋하기 전에는 해시를 알 수 없다) — 그래서 **가장 최근 묶음 하나**는
  // 아직 해시가 없을 수 있다. 그 하나만 면제하고, 그 앞 묶음은 전부 해시가 있어야 한다 (283).
  const newest = Math.max(...lines.map(l => l.no));
  for (const { no, line } of lines) {
    if (no < HASH_FROM || no === newest) continue;
    const h = hashOf(line);
    if (!h) { problems.push(`${ROADMAP}: 묶음 ${no} 에 커밋 해시가 없다 — 그 묶음의 주장을 되짚을 수 없다`); continue; }
    // 301(리뷰 LOW-2): 해시를 두 번 적어 둔 줄이 네 개 있었다(기록 커밋이 이미 있던 해시를 또 붙였다).
    // `hashOf` 는 첫 매치만 보므로 조용히 통과했다 — 한 줄에 둘이면 실패한다.
    const hashCount = (line.match(/커밋 [0-9a-f]{7,40}/g) || []).length;
    if (hashCount > 1) problems.push(`${ROADMAP}: 묶음 ${no} 줄에 커밋 해시가 ${hashCount}개다 — 하나만 남기세요`);
    const r = spawnSync('git', ['cat-file', '-e', `${h}^{commit}`], { cwd: ROOT });
    if (r.status !== 0) { problems.push(`${ROADMAP}: 묶음 ${no} 의 커밋 ${h} 가 이 저장소에 없다`); continue; }
    // 리베이스로 버려진 커밋도 `cat-file -e` 는 통과한다 — 지금 HEAD 에서 닿는지까지 본다 (291, 리뷰 LOW-9)
    const reach = spawnSync('git', ['merge-base', '--is-ancestor', h, 'HEAD'], { cwd: ROOT });
    if (reach.status !== 0) { problems.push(`${ROADMAP}: 묶음 ${no} 의 커밋 ${h} 는 지금 브랜치에서 닿지 않는다(리베이스로 버려진 커밋일 수 있다)`); continue; }
    // 실재만 보면 **남의 커밋 해시**를 적어도 통과한다 — 제목에 그 묶음 번호가 있는지까지 본다 (285, 리뷰 LOW)
    const subject = (spawnSync('git', ['show', '-s', '--format=%s', h], { cwd: ROOT, encoding: 'utf8' }).stdout || '').trim();
    if (!new RegExp(`(^|[^0-9])${no}([^0-9]|$)`).test(subject)) {
      problems.push(`${ROADMAP}: 묶음 ${no} 이 적은 커밋 ${h} 의 제목에 그 번호가 없다 — "${subject.slice(0, 60)}"`);
    }
  }
}

/**
 * ㉑ **수 계열마다 바닥**(371, 366~368 리뷰 H-1 의 남은 몫)
 *
 * 왜: 369 가 창 자리에 바닥을 두면서 "다른 수의 바닥 검사는 371" 이라고 적었다. 그 계열들은
 *     아직 **표기만 바꾸면 주장 0개가 되고 조용히 통과**한다(리뷰가 `모듈 99개·함수 98개` 처럼
 *     어순을 바꿔 빠져나가는 것을 전수로 보였다). 모양을 열거하는 쪽은 끝이 없으므로,
 *     "한 계열의 주장이 **하나도 없으면** 그 계열은 아무것도 대조하지 않는다" 를 신고한다.
 *
 * 설계 판단(371 에서 두 안을 측정해 고름):
 *   - **문서별 바닥**(그 가드를 적은 문서는 그 수를 적어야 한다)은 **면제가 필요해 버렸다** —
 *     여덟 계열 중 다섯에서 "가드를 언급하지만 수는 적지 않는" 정당한 문서가 있다(게이트 목록 등).
 *   - **낱말 가까이의 "수+단위" 가 전부 파서에 인정돼야 한다**는 안은 지금 문서에서 **거짓 경보 8건**을
 *     낸다(과거 서술·다른 주제의 수). 거짓을 말하는 가드는 사람이 끄게 되므로 쓰지 않는다(303).
 *   - 남은 것이 **계열별 전체 바닥**이다. 지금 문서에서 거짓 경보 0이고, 파서가 깨지거나 표기가
 *     전부 바뀌면 그 자리에서 울린다. 한계: 한 문서만 표기를 바꾸고 다른 문서가 수를 그대로 적고
 *     있으면 그 한 자리는 여전히 검사 밖이다(그 한계를 숨기지 않고 적는다).
 */
/**
 * 계열의 **문서별 바닥** (372, 369~371 리뷰 H-2 의 남은 몫)
 *
 * 371 은 "문서별 바닥은 여덟 계열 중 다섯에서 면제가 필요하다" 며 전체 바닥만 뒀다. 그 측정은
 * 맞았지만 **모든 계열이 그런 것은 아니다** — `화면 칸` 은 가드를 언급하는 다섯 문서가 **모두**
 * 수를 적고 있어 면제 없이 문서별 바닥을 걸 수 있다(369 의 ⑪-2 와 같은 장치).
 * `장식 UI` 는 GAP 표가 가드를 언급하면서 수는 적지 않으므로(정당한 산문) 전체 바닥만 둔다.
 */
function perDocFloorProblems(docs, label) {
  const out = [];
  for (const { rel, mentions, claims } of docs) {
    if (!mentions) continue;
    if (claims === 0) out.push(`${rel}: ${label} 가드를 적으면서 **그 수를 적지 않았다** — 표기를 바꿔 검사를 끈 것일 수 있다(372)`);
  }
  return out;
}

function familyFloorProblems(counts) {
  const out = [];
  for (const [name, n] of Object.entries(counts)) {
    if (n === 0) out.push(`"${name}" 계열의 주장이 어느 문서에도 없다 — 표기를 바꿔 이 검사를 끈 것일 수 있다(371). 적어도 한 문서가 지금 수를 적어야 한다`);
  }
  return out;
}

/** ㉑ 집계 그릇 — 각 블록이 자기 계열 수를 여기에 더한다 */
const familyCounts = {
  모듈: 0, 함수: 0, 화면칸: 0, libUnits: 0, 리뷰기록: 0, 리뷰회수: 0, 누계: 0, 묶음범위: 0, 서버테스트: 0, outbox: 0,
  // 372(369~371 리뷰 H-2): 371 은 "리뷰 H-1 의 남은 몫" 을 했다고 적었지만 리뷰가 **이름까지 적어 준**
  //      `장식 UI` 와 ⑪(면제·남은 수)를 빠뜨렸다. 둘 다 표기만 바꾸면 틀린 수가 통과했다
  //      (리뷰가 `단추 999개 · 입력칸 998개` 로 가운뎃점 앞뒤에 공백만 넣어 통과시켰고, 나도 재현했다).
  장식UI: 0, 면제: 0,
  // 376(372~374 리뷰 H-1, **여덟 번째**): `claimedNumbers` 가 모으는 여덟 중 `reviewsFrom` 만
  //      계열에 없었다 — 말투를 바꾸면 **오너가 가장 먼저 읽는 브리핑 §1 의 수**가 조용히 낡는다.
  //      하필 ⑬ 자신이 335 에서 바로 그 자리의 낡음 때문에 생긴 검사다(리뷰가 심어 보였고 나도 확인했다).
  부분집합리뷰: 0,
  // 376(리뷰 H-2, **아홉 번째**): ⑮ 는 `테스트 exe` 라는 글자에만 걸려, `테스트용 exe`·
  //      `테스트 실행 파일` 로 바꾸면 틀린 시각이 통과했다. 341 이 "세 묶음 연속 낡아 있었다" 는
  //      피해 때문에 만든 검사다.
  exe시각: 0,
};

// ② "지금 상태" 문서의 숫자가 지금 값과 같은가
{
  const live = liveNumbers();
  const idDocs = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) { problems.push(`${rel}: CURRENT_DOCS 목록에 있는데 파일이 없다`); continue; }
    const c = claimedNumbers(read(rel));
    for (const r of c.rules) {
      if (r.modules !== null) familyCounts.모듈 += 1;
      if (r.fns !== null) familyCounts.함수 += 1;
      if (r.modules !== null && r.modules !== live.modules) problems.push(`${rel}: "${r.raw}" 가 낡았다 — 지금은 ${live.modules}모듈`);
      if (r.fns !== null && r.fns !== live.fns) problems.push(`${rel}: "${r.raw}" 가 낡았다 — 지금은 ${live.fns}함수`);
    }
    familyCounts.화면칸 += c.testids.length;
    // 372(리뷰 H-2): 화면 칸은 **문서별 바닥**도 걸 수 있다 — 언급 문서 다섯이 모두 수를 적는다
    idDocs.push({ rel, mentions: /check:testids|화면\s*칸/.test(read(rel)), claims: c.testids.length });
    familyCounts.libUnits += c.libUnits.length;
    familyCounts.리뷰기록 += c.reviews.length;
    familyCounts.리뷰회수 += c.reviewRuns.length;
    familyCounts.부분집합리뷰 += c.reviewsFrom.length;
    familyCounts.묶음범위 += c.ranges.length;
    for (const t of c.testids) {
      if (t.total !== live.idTotal || t.covered !== live.idCovered) problems.push(`${rel}: "${t.raw}" 가 낡았다 — 지금은 ${live.idTotal}칸 중 ${live.idCovered}칸`);
    }
    for (const u of c.libUnits) {
      if (u.count !== live.libUnits) problems.push(`${rel}: "${u.raw}" 가 낡았다 — 지금은 lib-units ${live.libUnits}개`);
    }
    // 291(리뷰 M-4): 묶음 범위의 끝은 마지막 묶음이어야 한다("218~285" 로 멈춘 채 다섯 묶음이 지났다)
    for (const g of c.ranges) {
      if (g.start >= 155 && g.end !== live.newestBatch) problems.push(`${rel}: "${g.raw}" 가 낡았다 — 마지막 묶음은 ${live.newestBatch} (과거 범위면 "당시" 를 함께 적으세요)`);
      // 294(리뷰 M-4): 범위와 묶음 수를 같은 줄에 적었으면 **그 범위의 실제 묶음 수**와 같아야 한다
      if (g.count !== null) {
        const real = live.countInRange(g.start, g.end);
        // 377(372~374 리뷰 L-2): 전에는 두 원문을 " … " 로 이어 붙여 **문서에 없는 문구**를 인용했다
        //      — 그 문구로 검색해도 찾을 수 없다. 읽은 원문을 **각각** 인용한다(373 이 누계에서 고친 것과 같은 이유).
        if (g.count !== real) problems.push(`${rel}: 범위 "${g.raw}" 와 개수 "${g.countRaw}" 가 맞지 않는다 — 로드맵에 ${g.start}~${g.end} 묶음은 ${real}개`);
      }
    }
    for (const u of c.cumulative) {
      if (u.end !== live.newestBatch || (live.cumCount !== null && u.count !== live.cumCount)) {
        const miss = live.missingNos.length > 0 ? ` (빠진 번호: ${live.missingNos.join('·')} — 산수로 적지 마세요)` : '';
        // 373(369~371 리뷰 L-2): 전에는 실측 번호와 다른 줄의 값을 **합성해** 따옴표로 적어,
        //      문서에서 검색해도 찾을 수 없는 문구를 인용했다. 읽은 **원문**을 그대로 인용한다.
        problems.push(`${rel}: 적힌 "${u.raw}" 가 실측과 다르다 — 로드맵의 묶음 줄을 세면 155~${live.newestBatch} 는 ${live.cumCount}개다${miss}`);
      }
    }
    for (const v of c.reviews) {
      if (v.count !== live.reviewFiles) problems.push(`${rel}: "${v.raw}" 가 낡았다 — docs/REVIEW-*.md 는 ${live.reviewFiles}건`);
    }
    // 341(리뷰 H-1): "독립 리뷰 N회(이 기간만 M회)" — 리뷰 1회 = 기록 1건
    for (const v of c.reviewRuns) {
      if (v.total !== live.reviewFiles) {
        problems.push(`${rel}: "${v.raw}" 가 낡았다 — 리뷰 기록은 ${live.reviewFiles}건이다(리뷰 1회 = 기록 1건)`);
      }
      if (v.subset !== null) {
        // 347(리뷰 M-1): 344 는 "가장 큰 시작 번호" 로 바꿨는데 그것도 틀린 기준이었다 —
        // 그 문서에 `341~346` 같은 줄이 하나 들어오면 정당한 줄이 **거짓 경보**를 만들고(리뷰 B),
        // 범위를 누계 꼴로만 적은 문서에서는 `real === null` 로 **조용히 넘어갔다**(리뷰 C).
        // "이 기간" 은 그 문서가 **자기 보고 범위로 선언한 것**이다 — 완료 묶음·출장 기간 같은 표시가 붙은 범위.
        const scoped = c.ranges.filter(g => g.start >= 155 && /완료 묶음|출장 기간|묶음 범위|지점이 보는 변화/.test(g.raw));
        const pool = scoped.length > 0 ? scoped : c.ranges.filter(g => g.start >= 155);
        const starts = [...new Set(pool.map(g => g.start))].sort((a, b) => a - b);
        const base = starts.length > 0 ? starts[starts.length - 1] : null;
        if (base === null) {
          problems.push(`${rel}: "${v.raw}" 가 "이 기간만" 을 적었는데 이 문서는 **자기 보고 범위를 선언하지 않았다** — "완료 묶음 NNN~MMM" 같은 줄이 있어야 셀 수 있다`);
        } else {
          const real = live.reviewsFromCount(base);
          if (v.subset !== real) {
            problems.push(`${rel}: "${v.raw}" 의 "이 기간만" 이 맞지 않는다 — 이 문서가 선언한 보고 범위(${base} 번부터)로 세면 ${real}건`);
          }
        }
      }
    }
    // 335(검사 ⑬): 부분 집합 주장도 센다
    for (const v of c.reviewsFrom) {
      const real = live.reviewsFromCount(v.from);
      if (v.count !== real) problems.push(`${rel}: "${v.raw}…" 가 낡았다 — ${v.from} 번 이상을 다루는 리뷰 기록은 ${real}개`);
    }
  }
  // 372(리뷰 H-2): 화면 칸은 문서별 바닥도 걸 수 있다 — 이 블록 안에서 모은 자료로 본다
  problems.push(...perDocFloorProblems(idDocs, '화면 칸'));
}

// ③ 문서가 가리키는 파일이 실재하는가
{
  const docs = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md'));
  let pointerSeen = 0;
  for (const f of docs) {
    const text = read(`docs/${f}`);
    const seen = new Set();
    // 하위 폴더(`docs/archive/x.md`)도 본다 (285, 리뷰 LOW)
    for (const m of text.matchAll(/(?:docs\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.md|scripts\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:mjs|cjs))/g)) {
      const rel = m[0];
      // 뒤에 (신설)·(예정)·(계획) 이 붙은 것은 **앞으로 만들 파일**을 적은 계획이다 — 깨진 포인터가 아니다
      if (/^`?\s*\((신설|예정|계획)\)/.test(text.slice(m.index + rel.length, m.index + rel.length + 20))) continue;
      if (seen.has(rel)) continue;
      seen.add(rel);
      if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`docs/${f}: 가리키는 파일이 없다 — ${rel}`);
      pointerSeen += 1;
    }
  }
  // 376(372~374 리뷰 M-7): 배선을 끊어도(읽는 글을 빈 문자열로 바꾸면) 아무 덫도 물지 않았다 —
  //      순수 함수에는 덫이 있지만 **부르는 줄**에는 없다. 본 수를 찍고 0이면 신고한다.
  console.log(`[check-docs-claims] ③ 문서 ${docs.length}개에서 가리킨 파일 ${pointerSeen}개 확인`);
  if (docs.length === 0 || pointerSeen === 0) problems.push('③ 이 문서 포인터를 한 개도 읽지 못했다 — 배선이 끊겼다(376)');
}

// ④ 리뷰 기록마다 반영 상태가 적혀 있는가
{
  const doneBatches = new Set(batchLines(read(ROADMAP)).map(l => l.no));
  const reviewFiles = fs.readdirSync(path.join(ROOT, 'docs')).filter(x => /^REVIEW-.*\.md$/.test(x));
  for (const f of reviewFiles) {
    const head = read(`docs/${f}`).split(/\r?\n/).slice(0, 3).join('\n');
    // '반영' 글자만 있으면 통과하던 것 → **상태를 읽을 수 있는 형태**를 요구한다 (285, 리뷰 LOW).
    // 옛 규약 "반영 165"(= 그 묶음에서 반영했다)도 상태를 말하므로 받아들인다.
    if (!/반영\s*완료|미반영|반영 범위|전부 반영|반영 \d+/.test(head)) {
      problems.push(`docs/${f}: 머리말(앞 3줄)에 반영 상태가 없다 — "반영 완료"·"미반영"·"반영 <묶음번호>" 중 하나로 적으세요`);
    }
    // "반영 NNN 예정" 인데 그 묶음이 **이미 끝났으면** 낡은 표시다 — 반영했는지 아무도 알 수 없다
    const planned = /반영 (\d+) 예정/.exec(head);
    if (planned && doneBatches.has(Number(planned[1]))) {
      problems.push(`docs/${f}: "반영 ${planned[1]} 예정" 인데 묶음 ${planned[1]} 은 이미 끝났다 — 반영 결과로 바꾸세요`);
    }
  }
  // 377(372~374 리뷰 M-7): 목록을 빈 배열로 바꿔도 아무 덫이 물지 않았다 — 본 수를 찍고 0이면 신고한다.
  console.log(`[check-docs-claims] ④ 리뷰 기록 ${reviewFiles.length}건의 반영 표시 확인(끝난 묶음 ${doneBatches.size}개 기준)`);
  if (reviewFiles.length === 0) problems.push('④ 가 리뷰 기록을 한 건도 읽지 못했다 — 배선이 끊겼다(377)');
  if (doneBatches.size === 0) problems.push('④ 가 끝난 묶음을 한 개도 읽지 못했다 — "반영 N 예정" 검사가 비어 있다(377)');
}

// ⑤ "지금 상태" 문서의 버전·브랜치가 실물과 같은가 (286)
//
// 버전은 **"(package.json)" 이라고 적어 둔 자리만** 본다 — 그 괄호가 "이건 실물 버전이다" 는 약속이다.
// 문서는 지난 릴리스(v1.0.62)·다음 릴리스(v1.0.64)·옛 실사고(v1.0.34)도 적으므로, 보이는 버전을
// 전부 package.json 과 맞추면 거짓 경고만 쏟아진다(286 에서 실제로 7건 났다).
// 브랜치도 **지난 릴리스를 적어 둔 줄은 그때의 브랜치가 맞다** — 그 줄은 역사이므로 건너뛴다.
{
  const pkgVersion = JSON.parse(read('package.json')).version;
  const branch = (spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout || '').trim();
  const lineOf = (text, at) => {
    const from = text.lastIndexOf('\n', at) + 1;
    const to = text.indexOf('\n', at);
    return to === -1 ? text.slice(from) : text.slice(from, to);
  };
  let verSeen = 0;
  let brAll = 0;
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = read(rel);
    for (const m of text.matchAll(/v(\d+\.\d+\.\d+)\*{0,2}\(package\.json\)/g)) {
      verSeen += 1;
      if (m[1] !== pkgVersion) problems.push(`${rel}: "${m[0]}" 가 실물과 다르다 — package.json 은 v${pkgVersion}`);
    }
    // `.` 를 문자 집합에 두면 문장 끝 마침표까지 먹어 "브랜치가 다르다" 는 거짓 실패가 난다 (291, 리뷰 M-5)
    for (const m of text.matchAll(/feat\/[A-Za-z0-9_\/-]+(?:\.[A-Za-z0-9_\/-]+)*/g)) {
      if (!branch || branch === 'HEAD' || m[0] === branch) continue;
      if (/릴리스 완료|머지\(/.test(lineOf(text, m.index))) continue; // 지난 릴리스 기록 = 역사
      problems.push(`${rel}: 브랜치 "${m[0]}" 가 지금 브랜치와 다르다 — ${branch}`);
    }
    brAll += [...text.matchAll(/feat\/[A-Za-z0-9_\/-]+/g)].length;
  }
  // 377(리뷰 M-7): 버전·브랜치 주장을 몇 개 봤는지 찍고, 둘 다 0이면 신고한다.
  //      ⑤-2 는 **버전 마커**만 보므로 브랜치 쪽은 지금까지 아무도 세지 않았다.
  console.log(`[check-docs-claims] ⑤ 버전 주장 ${verSeen}개 · 브랜치 주장 ${brAll}개(지금 ${branch || '(git 없음)'})`);
  // 377: 처음에는 **둘 다 0일 때만** 신고해서 버전 세기만 끊으면 조용했다(변이를 놓쳐서 알았다).
  if (verSeen === 0) problems.push('⑤ 가 버전 주장(`v… (package.json)`)을 한 개도 읽지 못했다 — 배선이 끊겼다(377). ⑤-2 는 문서에 마커가 있는지만 보므로 이 자리를 덮지 못한다');
  if (brAll === 0) problems.push('⑤ 가 브랜치 주장(`feat/…`)을 한 개도 읽지 못했다 — 배선이 끊겼다(377)');
}

// ⑥ 자기 범위를 말하는 문서는 **표시된 범위**를 하나 이상 가져야 한다 (298, 293~296 리뷰 M-4)
//
// ② 는 "자기 범위 표시가 있는 자리" 만 본다 — 표시 없이 "지금까지 218~290 을 끝냈습니다" 로 바꿔 적으면
// 검사 밖이 된다(리뷰가 샌드박스로 재현). 표시를 **기본 검사**로 뒤집으면 역사 줄에 거짓 경고가 쏟아지므로,
// 대신 **표시 자체가 사라지는 것**을 막는다: 아래 문서들은 "완료 묶음: NNN~MMM"·"묶음 NNN~MMM"·
// "NNN~MMM 묶음 N개" 같은 표시된 범위를 적어도 하나 가져야 한다. 그 한 줄이 ② 의 검사 대상이다.
{
  // 301(리뷰 LOW-6): 브리핑은 날짜가 파일명에 있어 다음 브리핑으로 바뀌면 **조용히 검사 밖**이 됐다 —
  // 글롭으로 잡고, 하나도 없으면 그것 자체를 문제로 적는다(면제가 기본이 되지 않게).
  const briefings = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^OWNER-BRIEFING-.*\.md$/.test(f)).map(f => `docs/${f}`);
  if (briefings.length === 0) problems.push('docs/OWNER-BRIEFING-*.md 가 없다 — 복귀 브리핑은 자기 범위를 적는 문서다(검사 ⑥)');
  const SCOPED_DOCS = ['docs/NEXT-ACTION.md', 'docs/MASTER-DEVELOPMENT-STATUS.md', ...briefings.slice(-1)];
  for (const rel of SCOPED_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    if (claimedNumbers(read(rel)).ranges.length === 0) {
      problems.push(`${rel}: 자기 범위를 **표시된 형태**로 적은 자리가 없다 — "완료 묶음: NNN~MMM" 처럼 적으세요(그러면 검사 ② 가 그 범위를 지킵니다)`);
    }
  }
}


// ⑦ **표의 행 열 수가 머리글과 같다** (307)
//
// 왜: 2026-11-26 에 승인 요청 23~26 을 적을 때, 열이 10개인 행을 열이 4개인 "C. 외부 계약" 표 아래에
//     붙였다. 마크다운은 **뒤쪽 칸을 조용히 버리므로** 오너가 읽는 화면에서 그 네 항목의
//     추천·검증·**상태** 칸이 보이지 않았다(상태가 "대기" 인지조차 알 수 없었다).
//     글은 다 적혀 있는데 화면에서 사라지는 종류라, 사람 눈으로는 몇 주를 지나칠 수 있다.
// 한계: 열 수만 본다 — 칸 **내용**이 머리글과 맞는지는 보지 못한다(그건 리뷰가 본다).
function tableProblems(text, rel) {
  const out = [];
  const lines = text.split(/\r?\n/);
  const cellsOf = line => line.split(/(?<!\\)\|/).slice(1, -1);
  let header = null;
  let inFence = false; // 311(303~308 리뷰 L-1): ``` 펜스 안의 "표" 는 보기용 예시다 — 거짓 경보였다
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (/^```/.test(line)) { inFence = !inFence; header = null; continue; }
    if (inFence) continue;
    if (!line.startsWith('|')) { header = null; continue; }
    const next = (lines[i + 1] || '').trim();
    if (!header) {
      // 머리글은 **구분 줄**(|---|---|)이 바로 뒤에 와야 표다 — 그냥 파이프가 있는 글은 표가 아니다
      if (/^\|(\s*:?-{3,}:?\s*\|)+$/.test(next)) header = { cols: cellsOf(line).length, line: i + 1 };
      continue;
    }
    if (/^\|(\s*:?-{3,}:?\s*\|)+$/.test(line)) continue; // 구분 줄
    const cells = cellsOf(line);
    if (cells.length !== header.cols) {
      out.push(`${rel}:${i + 1} 표 행의 칸이 ${cells.length}개다(머리글 ${header.cols}개, ${header.line}줄) — 마크다운이 뒤쪽 칸을 버려 **화면에서 사라진다**`);
      continue;
    }
    // 310(303~308 리뷰 H-1): 칸 수만 맞으면 통과하던 탓에 **뜻이 어긋난 줄**을 놓쳤다 — 308 이 파이프를
    // 거꾸로 이스케이프해 수정 방향 칸이 비고 상태 칸에 본문 800자가 들어간 줄이 여덟 개 있었다.
    // 마지막이 아닌 칸이 비면 읽는 사람에게 "그 칸은 내용이 없다" 는 거짓이 된다.
    const emptyAt = cells.slice(0, -1).findIndex(c => c.trim() === '');
    if (emptyAt >= 0 && !EMPTY_CELL_ALLOWED.some(a => a.rel === rel && a.line === i + 1)) {
      out.push(`${rel}:${i + 1} 표 행의 ${emptyAt + 1}번 칸이 비어 있다 — 칸이 밀렸는지 보세요(일부러 비운 칸이면 EMPTY_CELL_ALLOWED 에 이유를 적으세요)`);
    }
  }
  return out;
}
{
  // 308: **docs 전체**를 본다(`archive/` 만 뺀다 — 폐기 기록은 그때 모습대로 둔다).
  // 307 은 "지금 상태" 다섯 문서만 봤는데, 전수로 세어 보니 **23줄이 더** 잘려 있었다 —
  // 로드맵 둘(세션마다 읽는 문서)에서 6줄은 칸이 **모자라** 상태·GAP 칸이 비어 있었고,
  // 리뷰 기록 9개에서 17줄은 글 안의 파이프(정규식·코드)가 칸을 나눠 **지적 내용이 잘려** 있었다.
  const mdFiles = (function walk(dir) {
    return fs.readdirSync(dir).flatMap(name => {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) return name === 'archive' ? [] : walk(full);
      return name.endsWith('.md') ? [path.relative(ROOT, full).replace(/\\/g, '/')] : [];
    });
  })(path.join(ROOT, 'docs'));
  let tableRows = 0;
  for (const rel of mdFiles) {
    const text = read(rel);
    tableRows += text.split(/\r?\n/).filter(l => /^\|/.test(l)).length;
    problems.push(...tableProblems(text, rel));
  }
  // 377(372~374 리뷰 M-7): 읽는 글을 빈 문자열로 바꿔도 아무 덫이 물지 않았다 —
  //      본 파일·표 줄 수를 찍고 0이면 신고한다(이 문서들에는 늘 표가 있다).
  console.log(`[check-docs-claims] ⑦ 문서 ${mdFiles.length}개의 표 줄 ${tableRows}개에서 열 수 확인`);
  if (mdFiles.length === 0 || tableRows === 0) problems.push('⑦ 이 표 줄을 한 개도 읽지 못했다 — 배선이 끊겼다(377)');
}


// ⑧ **복귀 안내의 릴리스 단계 목록이 실제 단계와 같은 순서인가** (309)
//
// 왜: 오너는 복귀 당일 이 표를 보고 순서대로 누른다. 287 에서 손으로 대조해 **단계 이름 하나가 실제와
//     다르고 배포 검증 항목 수가 틀린 것**을 찾았는데, 그 뒤로도 단계는 계속 바뀐다(302~305 가 검사를 더했다).
//     손 대조는 다음에 또 낡으므로 기계가 본다 — 단계 id 와 **순서**까지 맞춘다.
function releaseStepProblems(injected) {
  const out = [];
  const runner = 'scripts/release-run.mjs';
  if (!injected && !fs.existsSync(path.join(ROOT, runner))) return [`${runner} 가 없다 — 복귀 안내가 가리키는 릴리스 명령이다`];
  const real = [...(injected ? injected.runner : read(runner)).matchAll(/id: '([a-z]+)'/g)].map(m => m[1]);
  const briefings = injected ? ['INJECTED'] : fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^OWNER-BRIEFING-.*\.md$/.test(f)).sort();
  const rel = briefings.length > 0 ? `docs/${briefings[briefings.length - 1]}` : null;
  if (!rel) return out; // ⑥ 이 "브리핑이 없다" 를 이미 말한다
  const text = injected ? injected.briefing : read(rel);
  // 표에서 `| id | …` 꼴 첫 칸만 모은다 — 단계 표는 id 를 그대로 쓴다
  const listed = [...text.matchAll(/^\|\s*([a-z]{4,12})\s*\|/gm)].map(m => m[1]).filter(id => real.includes(id));
  if (listed.length === 0) {
    out.push(`${rel}: 릴리스 단계 표가 없다 — ${runner} 의 단계(${real.join('·')})를 순서대로 적으세요`);
    return out;
  }
  const missing = real.filter(id => !listed.includes(id));
  if (missing.length > 0) out.push(`${rel}: 릴리스 단계 ${missing.join('·')} 가 안내에 없다 — 오너가 그 단계를 모른 채 릴리스한다`);
  const order = listed.filter((id, i) => listed.indexOf(id) === i);
  const realOrder = real.filter(id => order.includes(id));
  if (order.join('>') !== realOrder.join('>')) {
    out.push(`${rel}: 릴리스 단계 순서가 실제와 다르다 — 안내 ${order.join('>')} vs 실제 ${realOrder.join('>')}`);
  }
  return out;
}
problems.push(...releaseStepProblems());

// ⑭ 브리핑 품질 장치 표 (341)
{
  // 344(리뷰 H-1): 파일 이름을 박아 두면 다음 브리핑이 생기는 순간 조용히 검사 밖이 된다 —
  // 301·307 이 검사 ⑥·CURRENT_DOCS 에서 메운 바로 그 구멍을 341 이 다시 냈다. 글롭으로 가장 최근 것을 본다.
  const brief = newestBriefing();
  if (brief === null) {
    problems.push('docs/OWNER-BRIEFING-*.md 가 없다 — 품질 장치 표를 검사할 문서가 없다(검사 ⑭)');
  } else {
    const miss = missingGuardRows(read(brief), read('scripts/gate-light.mjs'), JSON.parse(read('package.json')).scripts);
    for (const g of miss) {
      if (g === '!없는 절') { problems.push(`${brief}: "## 5." 절이 없다 — 품질 장치 표를 찾을 수 없다(검사 ⑭)`); continue; }
      problems.push(`${brief}: §5 품질 장치 표에 \`npm run ${g}\` 줄이 없다 — 게이트는 돌리는데 오너는 모른다`);
    }
  }
}

// ⑮ 테스트 exe 빌드 시각 (341)
{
  const branch = asarStamp('release/win-unpacked/resources/app.asar');
  const admin = asarStamp('release-admin/win-unpacked/resources/app.asar');
  if (!branch || !admin) {
    // 344(리뷰 M-2): 조용히 건너뛰면 CI 에서는 **없는 검사**인데 문서는 "가드가 지킨다" 고 적는다
    console.log('[check-docs-claims] ⑮ 건너뜀 — release/·release-admin 의 app.asar 가 없습니다(이 검사는 exe 를 빌드한 PC 에서만 돕니다)');
  }
  if (branch && admin) {
    let seen = 0;
    for (const rel of CURRENT_DOCS) {
      if (!fs.existsSync(path.join(ROOT, rel))) continue;
      for (const c of exeTimeClaims(read(rel))) {
        seen += 1;
        const dateOff = c.md !== null && c.md !== branch.md;
        if (dateOff || c.branch !== branch.hm || c.admin !== admin.hm) {
          problems.push(`${rel}: "…${c.raw}" 가 낡았다 — 지금 빌드는 ${branch.md} ${branch.hm}/${admin.hm}(asar 수정 시각). 과거 기록이면 "테스트 exe" **앞**에 "당시" 를 적으세요(예: 11-25 당시 테스트 exe …)`);
        }
      }
    }
    // 376(리뷰 H-2): 무엇을 봤는지 찍고, 계열 바닥이 세도록 넘긴다
    console.log(`[check-docs-claims] ⑮ 테스트 exe 시각 주장 ${seen}개 대조(지금 빌드 ${branch.md} ${branch.hm}/${admin.hm})`);
    familyCounts.exe시각 = seen;
  } else {
    // asar 이 없는 환경(CI)에서는 이 계열을 바닥에서 뺀다 — 셀 수 없는 것을 신고하지 않는다
    delete familyCounts.exe시각;
  }
}

// ⑯ 코어 잠금 문서의 표 ↔ scripts/core-lock.mjs (353)
{
  const doc = 'docs/CORE-LOCK.md';
  if (!fs.existsSync(path.join(ROOT, doc))) {
    problems.push(`${doc}: 코어 잠금 문서가 없다 — CLAUDE.md §1 이 상세로 가리키는 문서다(검사 ⑯)`);
  } else {
    for (const p of lockDocProblems(read(doc), [...CORE_FILES, ...CORE_DIRS])) problems.push(`${doc}: ${p}`);
  }
}

// ⑰ 브리핑 §4 가 선언한 범위 ↔ 표가 덮는 묶음 집합 (353)
{
  const brief = newestBriefing();
  if (brief === null) {
    problems.push('docs/OWNER-BRIEFING-*.md 가 없다 — §4 의 묶음 집합을 검사할 문서가 없다(검사 ⑰)');
  } else {
    for (const p of section4Problems(read(brief), allBatchNos(read(ROADMAP)))) problems.push(`${brief}: ${p}`);
    // 363(리뷰 L-5): 모양이 아니어서 **번호로 읽지 않은 칸**을 찍는다 — 조용히 빠지는 것을 막는다
    const sc = section4Scope(read(brief));
    if (sc !== null && sc.skippedCells.length > 0) {
      console.log(`[check-docs-claims] ⑰ 번호로 읽지 않은 §4 첫 칸 ${sc.skippedCells.length}개: ${sc.skippedCells.join(' · ')}`);
    }
  }
}

// ⑱ 로드맵의 시각 ↔ git 커밋 시각 (354)
{
  const commits = commitTimes();
  if (commits === null) {
    console.log('[check-docs-claims] ⑱ 건너뜀 — git log 를 읽을 수 없습니다');
  } else {
    const rows18 = timeClaimRows(read(ROADMAP));
    let compared18 = 0;
    // 366(리뷰 L-8): 자기가 본 줄 수를 찍는다 — 354 가 적은 "이제 세어서 찍는다" 를 사실로 만든다
    // 378(375~377 리뷰 H-1, **열 번째**): 372~374 리뷰 M-7 이 이름까지 적은 여섯 중 ③(376)·
    //      ④⑤⑦(377)·⑲(376, 바닥 없는 이유를 적음)는 처리됐는데 **⑱ 만 아무것도 받지 못했고**,
    //      그런데도 377 기록은 "반영하지 않은 것은 없다" 고 적었다. 더해 찍던 수가 **읽은 줄 수**라
    //      커밋 찾기를 끊어도 수가 그대로였다 — 이제 **대조에 성공한 줄**을 따로 세어 함께 찍는다.
    const unmatched18 = [];
    for (const r of rows18) {
      const c = commits.find(x => x.h.startsWith(r.hash));
      if (c) compared18 += 1; else unmatched18.push(`${r.where}(${r.hash})`);
      if (!c) continue; // 해시 실재는 ① 이 본다
      const d = timeGap(r.md, r.hm, c.md, c.hm, c.y);
      // 361(리뷰 L-1): 이제 timeGap 은 **없는 날짜**에 null 을 돌려준다(356 에서 죽은 가지로 지웠던 자리가
      // 실은 막아야 할 구멍이었다 — `11-31` 같은 날을 적어도 가드가 "맞다" 고 말했다).
      if (d === null) { problems.push(`${ROADMAP}: ${r.where} 줄의 날짜 ${r.md} 는 **없는 날짜**다(커밋은 ${c.md} ${c.hm})`); continue; }
      if (d < -TIME_BEFORE) problems.push(`${ROADMAP}: ${r.where} 줄의 시각 ${r.md} ${r.hm} 는 커밋(${c.md} ${c.hm})보다 ${-d}분 뒤다 — 아직 오지 않은 시각을 적었다(시계를 읽어 적으세요)`);
      else if (d > TIME_AFTER) problems.push(`${ROADMAP}: ${r.where} 줄의 시각 ${r.md} ${r.hm} 가 커밋(${c.md} ${c.hm})보다 ${d}분 앞이다 — 시각을 사실대로 적으세요`);
    }
    console.log(`[check-docs-claims] ⑱ 시각 주장 ${rows18.length}줄(묶음 ${rows18.filter(r => r.kind === '묶음').length} + 재검증 ${rows18.filter(r => r.kind === '재검증').length}) 중 ${compared18}줄을 커밋과 대조`);
    if (rows18.length === 0) problems.push('⑱ 이 시각 주장을 한 줄도 읽지 못했다 — 배선이 끊겼다(378)');
    if (rows18.length > 0 && compared18 === 0) problems.push('⑱ 이 읽은 줄의 커밋을 하나도 찾지 못했다 — 해시가 전부 틀렸거나 배선이 끊겼다(378)');
    // 384(378~380 리뷰 L-4): 378 의 바닥은 **0줄만** 봤다 — 가장 새 묶음 줄의 해시 하나를 깨면
    //      대조 줄 수가 244 에서 242 로 줄 뿐 신고가 없었다(묶음 줄과 그 재검증 줄이 함께 빠진다).
    //      ① 은 가장 새 묶음의 해시를 면제하므로(283 규약) 그 자리를 보지 않는다 — 기록을 적는
    //      **그 순간**이 가장 틀리기 쉬운데 창이 비어 있었다. 해시를 아직 적지 않은 줄은 애초에
    //      rows18 에 들어오지 않으니(해시 없는 줄은 건너뛴다) 이 규칙에 면제가 필요 없다 — 재서 확인했다.
    else if (unmatched18.length > 0) problems.push(`⑱ 이 ${rows18.length}줄 중 ${unmatched18.length}줄의 커밋을 찾지 못해 **그 줄의 시각을 대조하지 않았다** — ${unmatched18.slice(0, 3).join(" · ")}${unmatched18.length > 3 ? " 등" : ""}(384)`);
  }
}

// ⑳ 가장 새 묶음 줄의 "덫 N종" 이 가드가 찍는 수인가 (366)
{
  const { no, line } = newestTrapClaims(read(ROADMAP));
  const pairs = line ? pairTrapClaims(line) : [];
  // 372(369~371 리뷰 H-1): **⑳ 에는 바닥이 없었다.** `덫 106종` 을 `덫 106개` 로 한 글자만 바꾸면
  //      `pairs` 가 비어 블록 전체가 no-op 이 되고, 370 이 더한 **죽은 가드 신고까지 함께 꺼졌다**
  //      (리뷰가 심어 보였고 나도 재현했다). 369 가 ⑪-2 에서 비교를 `if` 밖으로 꺼낸 그 결함이
  //      ⑳ 에 그대로 남아 있었다 — "내 덫이 아무것도 보지 않는다" 의 일곱 번째다.
  //      묶음 줄은 **늘 덫 수를 적는다**(이 저장소의 규칙)이므로 면제가 필요 없다.
  problems.push(...trapFloorProblems(no, line, pairs));
  // 죽은 가드 신고는 주장이 없어도 해야 한다 — `if` 밖으로 꺼낸다
  {
    const printedAlways = pairs.length > 0 ? null : trapCountsPrinted();
    if (printedAlways) for (const g of printedAlways.dead) problems.push(`scripts/${g}.mjs --selftest 가 실패했다 — ⑳ 이 그 가드의 덫 수를 알 수 없다(먼저 그 가드를 보세요)`);
  }
  if (pairs.length > 0) {
    const printed = trapCountsPrinted();
    const pkg = read('package.json');
    const res = trapClaimProblems(pairs, printed, npm => guardScriptOf(pkg, npm));
    console.log(`[check-docs-claims] ⑳ 묶음 ${no} 줄의 덫 수 주장 ${pairs.length}개(가드 이름 짝 ${pairs.length - res.unpaired}개) / 가드가 찍는 수 ${[...printed.seen].sort((a, b) => a - b).join('·')}`);
    for (const p of res.problems) problems.push(`${ROADMAP}: ${p}`);
    // 372(리뷰 M-2): 짝이 없으면 합집합과 겨루게 되고 허용값이 여럿이다 — **짝을 적으라고** 신고한다
    if (res.unpaired > 0) problems.push(`${ROADMAP}: 묶음 ${no} 줄의 덫 수 ${res.unpaired}개에 **가드 이름이 붙어 있지 않다** — \`덫 N종(\\\`check:docs\\\`)\` 처럼 적으세요(짝이 없으면 다른 가드의 수로도 통과합니다)`);
    // 370(리뷰 M-4): 가드가 **죽으면** 그 수가 조용히 집합에서 빠진다 — 죽은 가드를 신고한다
    for (const g of printed.dead) problems.push(`scripts/${g}.mjs --selftest 가 실패했다 — ⑳ 이 그 가드의 덫 수를 알 수 없다(먼저 그 가드를 보세요)`);
  }
  // 370(리뷰 L-3): 새로 적는 재검증 차수가 직전+1 인가
  const rn = recheckNumbers(read(ROADMAP));
  // 443(427~430 리뷰 M-4): **어떤 꼴로 셌는지를 함께 찍는다.** 429 가 "재검증 줄 151개" 를 손으로
  //      적었는데 내가 다섯 꼴로 다시 세니 그 커밋에서 25·361·419·425·426 이 나왔고 **151 은
  //      어느 꼴에도 없었다** — 수만 적으면 다음 사람이 감사할 수 없다. 그래서 기록에 옮길 수는
  //      이 로그의 수이고, 그 수가 어떤 꼴인지도 이 줄이 말한다.
  console.log(`[check-docs-claims] ⑳-2 재검증 줄 ${rn.length}개 · 가장 새 차수 ${rn.length > 0 ? Math.max(...rn) : "(없음)"}(오름 블록 + 내림 블록 · 꼴: 줄머리 "- YYYY-MM-DD HH:MM N차 재검증(" 의 N 이 세 자리 이상)`);
  for (const p of recheckSequenceProblems(rn)) problems.push(`${ROADMAP}: ${p}`);
}

// ⑲ 자기를 가리키는 문장이 자기 커밋을 말하는가 (363)
{
  const commits = commitTimes();
  if (commits !== null) {
    const selfClaims = selfTimeClaims(read(ROADMAP));
    console.log(`[check-docs-claims] ⑲ 자기를 가리킨 시각 주장 ${selfClaims.length}개`);
    for (const r of selfClaims) {
      const c = commits.find(x => x.h.startsWith(r.hash));
      if (!c) continue; // 해시 실재는 ① 이 본다
      if (c.hm !== r.hm) {
        problems.push(`${ROADMAP}: 묶음 ${r.no} 줄이 "이 줄의 … 커밋은 ${r.hm}" 이라고 적었는데 그 줄의 커밋(${r.hash})은 ${c.hm} 이다 — 다른 줄의 문장이 끌려왔는지 보세요(360~362 리뷰 H-1)`);
      }
    }
  }
}

// 341(리뷰 M-5): 로드맵이 스스로 적은 **마지막 누계**도 실측과 맞아야 한다 — 전에는 이 값을 사실로 믿었다
{
  const live2 = liveNumbers();
  if (live2.cumClaimed !== null && live2.cumClaimed !== live2.cumCount) {
    const miss = live2.missingNos.length > 0 ? ` (빠진 번호: ${live2.missingNos.join('·')})` : '';
    problems.push(`${ROADMAP}: 마지막 "누계 155~${live2.newestBatch} 묶음 ${live2.cumClaimed}개" 가 실측과 다르다 — 묶음 줄을 세면 ${live2.cumCount}개${miss}`);
  }
}

// ⑭ **오너 브리핑의 품질 장치 표에 게이트의 가드가 빠지지 않았는가** (341, 335~340 리뷰 M-2)
//
// 왜: 브리핑 §5 는 오너가 "무엇이 기계로 막히나" 를 읽는 자리다. 335 가 세 줄을 더한 바로 다음
//     묶음에서 `check:e2e-conv` 가 또 빠졌고, `check:routes`·`check:distribution` 은 처음부터 없었다.
//     ⑬ 은 **수**만 보고 **빠진 줄**은 보지 못한다. 기준은 "게이트가 실제로 돌리는 것" 이다.
// ⑱ **로드맵이 적은 시각은 git 이 아는 커밋 시각과 맞아야 한다** (354)
//
// 왜: 353 에서 전수로 재니 묶음·재검증 줄 **27곳**이 어긋나 있었고 가장 심한 자리는 **3시간 39분**
//     이었다(352 는 10:5x 라고 적었지만 실제 커밋은 07:11). 342 부터 벌어진 것인데, 원인은
//     **시계를 읽지 않고 앞 묶음 시각에 더해 적은 것**이다. 오너는 월요일에 이 시각으로 "한 묶음에
//     얼마나 걸렸나" 를 읽는다 — 틀린 시각은 그 판단을 조용히 왜곡한다. git 이 정본인 비교라
//     352 가 받아들인 경계선 안에 있다(코드·VCS 가 답을 아는 것만 가드로 만든다).
/** 묶음 줄·재검증 줄에서 (시각, 묶음 번호, 해시)를 모은다 */
function timeClaimRows(text) {
  const hashOfBatch = new Map();
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const m = /^- \[x\] (\d{3,4}) — /.exec(line);
    const h = hashOf(line);
    if (m && h && Number(m[1]) < 2000) hashOfBatch.set(Number(m[1]), h);
  }
  const out = [];
  for (const line of lines) {
    const bm = /^- \[x\] (\d{3,4}) — /.exec(line);
    const rm = /^- \d{4}-(\d{2})-(\d{2}) (\d{2}):(\d)([0-9x]) (\d{3,4})차 재검증\((\d{3,4})[,)]/.exec(line);
    let row = null;
    if (bm && Number(bm[1]) < 2000) {
      const t = /\((\d{2})-(\d{2}) (\d{2}):(\d)([0-9x])/.exec(line);
      if (t) row = { no: Number(bm[1]), md: t[1] + '-' + t[2], hm: t[3] + ':' + t[4] + t[5], kind: '묶음', seq: null };
    } else if (rm) {
      // 384(378~380 리뷰 L-5): 차수를 버리지 않는다 — `재검증 380 줄` 이라고 부르면 실제로는
      //      `381차` 줄이라 읽는 사람이 **엉뚱한 줄**을 고친다(두 줄이 같은 묶음을 가리킨다).
      row = { no: Number(rm[7]), md: rm[1] + '-' + rm[2], hm: rm[3] + ':' + rm[4] + rm[5], kind: '재검증', seq: Number(rm[6]) };
    }
    if (row === null) continue;
    const hash = hashOfBatch.get(row.no);
    if (!hash) continue; // 243 번 이전 줄은 해시가 없다 — git 에 물을 것이 없다
    const where = row.kind === '재검증' ? `재검증 ${row.seq}차(묶음 ${row.no})` : `묶음 ${row.no}`;
    out.push({ ...row, hash, where });
  }
  return out;
}
/** 적은 시각과 커밋 시각의 분 차이 — 0 이면 맞다. 음수는 적은 시각이 그만큼 미래 */
function timeGap(md, hm, cmd, chm, cYear = 2026) {
  if (md === cmd) return timeGapSameDay(hm, chm);
  // 356(352~354 리뷰 H-3): 전에는 `월*31 + 일` 로 셌다. 11월은 30일이므로 **11-30 → 12-01 이
  // 이틀**로 계산돼 1455분 어긋남을 신고했고(릴리스 경로가 이틀 뒤 막힐 자리였다), 12-31 → 01-01 은
  // -535665 분이 나왔다. 달력으로 센다. 기록은 MM-DD 만 적으므로 **연도는 커밋 연도 전후에서
  // 가장 가까운 해**를 고른다 — 그래야 해를 넘기는 자리(12-31 ↔ 01-01)가 맞는다.
  // 361(리뷰 L-1): `Date.UTC` 는 **없는 날짜를 다음 달로 굴린다** — 그래서 `11-31`·`02-30`·`04-31` 처럼
  // 존재하지 않는 날을 적어도 가드가 "맞다"(gap 0) 고 말했다(전수 탐색에서 20개 조합). 되읽어 월·일이
  // 보존되는지 확인하고, 어느 해에도 성립하지 않으면 **null** 을 돌려 호출부가 신고하게 한다.
  const dayIndex = (x, y) => {
    const mm = Number(x.slice(0, 2)), dd = Number(x.slice(3));
    const t = Date.UTC(y, mm - 1, dd);
    const d = new Date(t);
    if (d.getUTCMonth() + 1 !== mm || d.getUTCDate() !== dd) return null; // 없는 날짜
    return Math.floor(t / 86400000);
  };
  const ci = dayIndex(cmd, cYear);
  if (ci === null) return null;
  const within = timeGapSameDay(hm, chm);
  // 363(리뷰 L-4): ±1 만 보면 **02-29 가 "없는 날짜" 로 거짓 신고**된다(2025·2026·2027 에 윤년이 없다).
  // ±2 로 넓히면 윤년이 반드시 들어오고, 엉뚱한 해를 골라 어긋남을 숨길 위험은 없다 —
  // 한 해만 틀려도 차이가 50만 분이라 허용 몫(-2~+20)에 들 수 없다.
  let best = null;
  for (const y of [cYear - 2, cYear - 1, cYear, cYear + 1, cYear + 2]) {
    const si = dayIndex(md, y);
    if (si === null) continue;
    const g = (ci - si) * 1440 + within;
    if (best === null || Math.abs(g) < Math.abs(best)) best = g;
  }
  return best; // 전부 없는 날짜면 null
}
function timeGapSameDay(hm, chm) {
  const toMin = x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3));
  const low = toMin(hm.endsWith('x') ? hm.replace('x', '0') : hm);
  const high = toMin(hm.endsWith('x') ? hm.replace('x', '9') : hm);
  const t = toMin(chm);
  if (t < low) return t - low;
  if (t > high) return t - high;
  return 0;
}
/**
 * ⑲ **자기를 가리키는 문장이 자기 커밋을 말하는가** (363, 360~362 리뷰 H-1)
 *
 * 왜: 361·362 를 넣을 때 내 패치가 **앞 줄의 꼬리를 그 줄로 끌어갔다** — 360 의
 * "**[자기 정정]** 이 줄의 시각을 처음에 09:42 로 적었다 — 커밋은 09:37" 이 362 줄 끝으로 옮겨져,
 * 362 줄이 **자기에 대해 거짓**을 말했다(362 의 커밋은 09:54). ⑱ 은 한 줄의 **첫** 시각만 보므로
 * 이 모양을 구조적으로 못 본다.
 *
 * 좁은 검사임을 밝혀 둔다: **"이 줄의"** 라고 스스로를 가리킨 문장에서 `커밋은 HH:MM` 을 적었을 때만
 * 본다. 다른 묶음의 커밋 시각을 인용하는 문장(354 가 342 의 04:13 을 적은 것처럼)은 "이 줄의" 가
 * 없으므로 걸리지 않는다 — 그 구분이 기계가 셀 수 있는 유일한 경계다.
 */
function selfTimeClaims(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    // 376(372~374 리뷰 M-8): `이 줄의` 다섯 글자에만 걸려 `이 기록 줄의`·`이 묶음 줄의` 로 적으면
    //      자기 지칭 거짓이 통과했다(리뷰가 심어 보였다). 같은 뜻의 말투를 함께 받는다.
    //      바닥은 두지 않는다 — 자기를 가리키는 문장은 **없을 수도 있는** 글이라 0개가 잘못은 아니다.
    if (!/이 (?:기록 |묶음 )?줄의/.test(line)) continue;
    const b = /^- \[x\] (\d{3,4}) — /.exec(line);
    const h = hashOf(line);
    if (!b || !h || Number(b[1]) >= 2000) continue;
    // 366(363~365 리뷰 L-3): 전에는 **줄의 첫 매치**만 보고 ASCII 따옴표만 셌다. 모든 매치로 넓히니
    // **거짓 경보**가 났다 — 363 줄의 "(362 의 커밋은 09:54)" 를 자기 주장으로 읽었다. "이 줄의" 와
    // 어느 시각이 묶이는지는 **말의 관계**라 줄 단위로는 알 수 없으므로 **위치로** 묶는다:
    // 각 "이 줄의" **뒤에 처음 오는** 커밋 시각 하나만 그 자기 지칭의 주장으로 본다(다음 "이 줄의" 전까지).
    // 그러면 리뷰가 걱정한 "인용이 먼저, 진짜가 나중" 도 자기 지칭마다 따로 보므로 함께 덮인다.
    const selfPos = [...line.matchAll(/이 (?:기록 |묶음 )?줄의/g)].map(x => x.index);
    for (let k = 0; k < selfPos.length; k += 1) {
      const from = selfPos[k];
      const until = k + 1 < selfPos.length ? selfPos[k + 1] : line.length;
      const m = /커밋은 (\d{2}):(\d{2})/.exec(line.slice(from, until));
      if (!m) continue;
      const before = line.slice(0, from + m.index);
      const ascii = (before.match(/"/g) || []).length;
      const open = (before.match(/[“‘]/g) || []).length;
      const close = (before.match(/[”’]/g) || []).length;
      // ASCII 는 홀짝으로, 한글 따옴표는 **열린 것이 더 많으면** 인용 안이다
      if (ascii % 2 === 1 || open > close) continue;
      out.push({ no: Number(b[1]), hm: m[1] + ':' + m[2], hash: h });
    }
  }
  return out;
}

/**
 * ⑳ **기록이 적은 "덫 N종" 이 어느 가드도 찍지 않는 수인가** (366, 363~365 리뷰 H-3)
 *
 * 왜: 363 의 기록이 삽입기 덫을 **6종**으로 적었는데 가드는 **7종**을 찍고 있었다. 하필 그 묶음이
 * "이 수는 세어서 찍는다 — 손으로 적지 말 것" 을 가드 안에 박아 둔 묶음이다. 가드 출력이 정본인
 * 비교이므로 352 의 경계선 안이다.
 *
 * 범위: **가장 새 묶음 줄 하나**만 본다 — 지난 줄의 수는 그때의 사실이다(역사 조작 금지, 350).
 * 한계: 다른 가드의 수와 **우연히 같은** 틀린 수는 통과한다.
 */
/**
 * 370(366~368 리뷰 M-4): 가드 **이름별로** 모은다. 전에는 합집합 하나였고 허용값이 7개여서
 * `덫 43종(check:docs)` 처럼 **다른 가드의 수**를 적어도 통과했다(리뷰가 심어 확인).
 * 그리고 `--selftest` 의 **종료 코드를 보지 않아** 가드가 죽으면 그 수가 조용히 집합에서 빠졌다
 * (리뷰의 사본에서 실제로 69 가 사라졌다) — 이제 죽은 가드를 신고한다.
 */
function trapCountsPrinted() {
  // 373(369~371 리뷰 M-2 의 뿌리): 전에는 **여덟 개를 박아** 두었다. 기록이 그 밖의 가드를 짝으로
  //      적으면 짝을 찾지 못해 합집합으로 떨어졌다(372 가 "짝을 적어라" 로 막았지만, 목록 자체가
  //      낡는 것은 그대로였다). `package.json` 의 `check:*` 가 정본이다 — 가드를 늘리면 함께 늘어난다.
  const guards = guardScriptsFromPkg(read('package.json'));
  const byGuard = new Map();
  const dead = [];
  const seen = new Set();
  for (const g of guards) {
    const r = spawnSync(process.execPath, [path.join('scripts', g + '.mjs'), '--selftest'], { cwd: ROOT, encoding: 'utf8' });
    const out = (r.stdout || '') + (r.stderr || '');
    const mine = new Set();
    for (const m of out.matchAll(/덫 \*{0,2}(\d+)종/g)) { mine.add(Number(m[1])); seen.add(Number(m[1])); }
    byGuard.set(g, mine);
    if (r.status !== 0) dead.push(g);
  }
  return { seen, byGuard, dead };
}

/**
 * ⑳ 바닥 (372, 369~371 리뷰 H-1) — 가장 새 묶음 줄에 **덫 수 주장이 하나라도** 있어야 한다.
 * `덫 N개`·`덫은 N종` 처럼 단위/어순을 바꾸면 ⑳ 이 통째로 꺼졌다. 단위만 다른 모양은
 * **무엇이 잘못됐는지 집어서** 말한다(그냥 "없다" 보다 고치기 쉽다).
 */
function trapFloorProblems(no, line, pairs) {
  if (pairs.length > 0) return [];
  if (!line) return ['로드맵에서 묶음 줄을 찾지 못했다 — ⑳ 이 아무것도 대조하지 않는다(372)'];
  const near = line.match(/덫 \*{0,2}\d+(개|가지|종류)|덫(?:은|이)\s*\*{0,2}\d+종/);
  if (near) return [`묶음 ${no} 줄이 덫 수를 "${near[0]}" 로 적었다 — ⑳ 은 \`덫 N종\` 만 읽는다(단위/어순을 맞추세요). 지금은 ⑳ 이 꺼진 상태다(372)`];
  return [`묶음 ${no} 줄에 **덫 수 주장이 없다** — ⑳ 이 아무것도 대조하지 않는다. 가드가 찍는 \`덫 N종(\\\`check:X\\\`)\` 를 그대로 옮기세요(372)`];
}

/**
 * `package.json` 의 `check:*` 가 부르는 스크립트 이름들 (373).
 * `--selftest` 를 받는 가드만 덫 수를 찍으므로, 그 스크립트 전부를 돌려 모은다.
 */
/**
 * ㉒ **브리핑 §5 의 게이트 칸 ↔ 실물**(379, 375~377 리뷰 M-3 의 뿌리)
 *
 * 왜: §5 는 오너가 "무엇이 기계로 막히나" 를 읽는 자리다. 375 가 노트 가드를 묶음 게이트에
 *     넣고도 그 칸을 고치지 않아 그 줄이 거짓이 됐고, ⑭ 는 npm 명령 **글자만** 보므로 칸
 *     내용은 아무도 보지 않았다. 칸이 적은 곳과 실제로 도는 곳은 **집합 비교**라 기계가
 *     할 수 있다(352 의 경계선 안).
 *
 * 호출 모양 둘: 어떤 가드는 npm 이름이 아니라 **스크립트 경로**로 불린다(check:routes·
 *     check:distribution 이 그렇다). 이 검사를 만들며 **내가 그 자리에서 틀렸다** — 처음
 *     재 보니 그 둘이 머지 관문에 없는 것처럼 보여 "브리핑이 거짓" 이라고 판단했다.
 *     두 모양을 모두 본다.
 *
 * "같음" 칸은 **바로 위 줄의 칸을 물려받는다**(이 표의 표기 규약).
 */
/**
 * 워크플로에서 **실제로 실행되는 부분만** 남긴다 (382, 378~380 리뷰 H-1)
 *
 * 왜: 379 의 첫 판은 YAML **원문에 대한 부분 문자열 검사**였다. 단계를 **지우면** 잡았지만
 *     **끄면** 못 잡았다 — 주석 처리·`if: false`·`continue-on-error: true` 는 현장에서 가장 흔한
 *     끄기 방식이고, 그 상태에서 ㉒ 는 꺼진 단계를 "돈다" 고 **오너에게 보증**한다. 리뷰가 변이
 *     세 개로 침묵을 전부 재현했다(브리핑 §5 는 오너가 1단계 판단에 쓰는 자리다).
 *
 * 전제(덫으로 고정한다): **주석은 도는 것이 아니다**. `if: failure()` 같은 평범한 조건은
 *     살려 둔다 — 그것은 끈 것이 아니라 실패 때 도는 단계다. 여러 줄 `run: |` 블록은 자르지
 *     않는다(들여쓰기가 더 깊은 줄은 그 단계의 몸이다).
 */
/**
 * ㉗ **리뷰 반영 수의 합**(389, 384~387 리뷰 M-4)
 *
 * 왜: `381~383 분(HIGH 2·MED 5·LOW 7)은 386(HIGH 2·MED 2·LOW 3)·387(MED 2·LOW 1)에서` 라고
 * 적혀 있었는데 MED 는 2+2=4≠5, LOW 는 3+1=4≠7 이었다 — **네 건이 어디에도 없는 글**이다
 * (실제로는 386 이 MED 3·LOW 6 을 반영했다). 선언한 전체와 묶음별 부분의 **합이 같은지**는
 * 산수이므로 기계가 본다. 부분이 하나도 없으면(아직 안 적었으면) 보지 않는다.
 */
function reviewSumProblems(rel, text, roadmapForSum = '') {
  const out = [];
  // 421(417~419 리뷰 H-4): 이 정규식이 범위와 `(HIGH` 사이에 **글자 " 분"** 을 요구해서,
  //      지금 쓰는 꼴("414~416 리뷰(HIGH 4·MED 6·LOW 8)")을 **한 개도 읽지 못했다** — 로드맵에서
  //      읽히는 선언은 **381~383 하나**뿐이었고, 그 뒤 리뷰 여섯의 선언은 아무도 보지 않았다.
  //      그런데도 ㉗ 는 "선언 26개 · 어긋남 0건" 을 찍어 **잘 도는 것처럼 보였다**(그 26은 다른
  //      문서에서 온 수다). 이 저장소에서 가장 무거운 품질 주장이 기계 사정거리 밖이었다.
  const TOTAL = /\*{0,2}(\d{3,4})~(\d{3,4})\s*(?:분|리뷰)\*{0,2}\s*\(\s*HIGH (\d+)[·,]\s*MED (\d+)[·,]\s*LOW (\d+)\s*\)/g;
  // 389 고침: 부분은 **한 등급만** 적을 수도 있다(`385(LOW 5)`) — MED 를 요구하니 그 부분을
  //      못 읽어 합이 모자라 보였다(거짓 경보 하나를 내가 만들었다. 재며 알았다).
  const PART = /(\d{3,4})\(\s*(?:HIGH (\d+)\s*[·,]?\s*)?(?:MED (\d+)\s*[·,]?\s*)?(?:LOW (\d+)\s*)?\)/g;
  // 389 고침: 창을 **다음 선언 앞까지**(최대 160자)로 좁힌다. 400자로 두니 뒤 선언의 괄호 수를
  //      끌어와 거짓 경보 21건이 났다 — 세션 시작 문서는 이런 선언을 스물두 개 들고 있다.
  const starts = [...text.matchAll(TOTAL)].map(x => x.index);
  for (const m of text.matchAll(TOTAL)) {
    const next = starts.find(i => i > m.index);
    const stop = Math.min(next === undefined ? text.length : next, m.index + m[0].length + 160);
    const window = text.slice(m.index + m[0].length, stop);
    const parts = [...window.matchAll(PART)];
    if (parts.length === 0) continue;
    const sum = { HIGH: 0, MED: 0, LOW: 0 };
    let any = false;
    for (const p of parts) {
      if (!p[2] && !p[3] && !p[4]) continue; // 수가 없는 괄호는 부분이 아니다
      any = true;
      sum.HIGH += Number(p[2] || 0);
      sum.MED += Number(p[3] || 0);
      sum.LOW += Number(p[4] || 0);
    }
    if (!any) continue;
    // 389 고침: **아직 닫지 않은 몫**도 더한다 — "남은 MED 3·LOW 6 은 390 에서 닫는다" 가
    //      그 글의 뜻이고, 그러지 않으면 반영이 진행 중인 리뷰를 "합이 모자라다" 고 말한다.
    // 396(388~392 리뷰 M-2): `남은 …` 더하기는 **공짜 크레딧**이었다 — 틀린 부분 수에 그 한 조각을
    //      붙이면 통과했다. 그 몫을 적으려면 **아직 오지 않은 묶음**을 가리켜야 한다(끝난 묶음에
    //      "남은 몫" 을 적는 것은 그 자체가 거짓이고, ㉔ 가 한 묶음 늦게야 잡는다).
    // 397(리뷰 M-5·L-8): 번호는 **있을 때만** 보고, 세 등급 중 **하나만** 적어도 몫으로 읽는다.
    //      396 은 번호를 필수로 만들어 "남은 … 다음 묶음에서" 를 몫에서 빼 버렸고, 그 결과
    //      원인과 무관한 "합이 모자라다" 신고가 났다(리뷰가 S4 로 재현). LOW 필수도 푼다.
    const rest = /남은 (?:HIGH (\d+)\s*[·,]?\s*)?(?:MED (\d+)\s*[·,]?\s*)?(?:LOW (\d+)\s*)?(?:[^\n]{0,24}?(\d{3,4})\s*(?:에서|부터|에))?/.exec(window);
    if (rest && (rest[1] || rest[2] || rest[3])) {
      const restBatch = rest[4] ? Number(rest[4]) : null;
      // 396: 로드맵 글을 받지 못한 호출(덫)에서는 미래 여부를 알 수 없다 — 그 가지만 건너뛴다.
      const sumNos = roadmapForSum ? [...allBatchNos(roadmapForSum)] : [];
      if (restBatch !== null && sumNos.length > 0 && restBatch <= Math.max(...sumNos)) {
        out.push(`${rel}: ${m[1]}~${m[2]} 리뷰의 "남은 …" 이 **이미 끝난 묶음 ${restBatch}** 를 가리킨다 — 그 몫을 그 묶음에서 닫았으면 부분으로 적고, 아직이면 앞으로 올 번호를 적으세요(396)`);
      }
      sum.HIGH += Number(rest[1] || 0);
      sum.MED += Number(rest[2] || 0);
      sum.LOW += Number(rest[3] || 0);
    }
    const want = { HIGH: Number(m[3]), MED: Number(m[4]), LOW: Number(m[5]) };
    for (const k of ['HIGH', 'MED', 'LOW']) {
      if (sum[k] !== want[k]) out.push(`${rel}: ${m[1]}~${m[2]} 리뷰의 ${k} 가 전체 ${want[k]}인데 묶음별 합은 ${sum[k]}다(${parts.map(p => p[1]).join("·")}) — 어느 항목이 어느 묶음에서 닫혔는지 세어 적으세요(389)`);
    }
  }
  return out;
}
/**
 * ㉗-2 **"전부 반영" 에는 항목을 열거한다** (421, 417~419 리뷰 H-4)
 *
 * 왜: 419 가 "414~416 리뷰(HIGH 4·MED 6·LOW 8)를 **전부 반영**했다" 고 적었는데, 그 리뷰의
 * **L-2·L-3·L-7·L-8 은 저장소 어디에도 이름이 없었다**(리뷰가 전수로 찾았다). ㉗ 는 묶음별 괄호
 * 수가 있을 때만 합을 겨루므로, 묶음 번호만 적는 지금 꼴("H-2 는 417, … 는 418")에서는 **아무것도
 * 보지 않는다**. 그래서 선언 옆에 **항목 이름을 전부 적게** 하고 그 수를 등급별로 겨룬다.
 *
 * 꼴: `… 전부 반영**했다(항목: H-1·H-2 · M-1~M-3 · L-1·L-2)` — `A-B` 범위는 펼친다.
 * 한계: 이름이 적혀 있다고 그 항목을 **옳게** 닫았다는 뜻은 아니다(그것은 리뷰가 본다).
 *       "지적이 아니라 확인" 이나 "한계로 적었다" 도 **열거에는 들어간다** — 무엇을 어떻게 했는지는
 *       묶음 글이 말하고, 기계는 **빠진 이름이 없는지**만 센다.
 */
/**
 * ㉗-2 의 바닥은 **로드맵 줄에만** 쓴다 (436, 427~430 리뷰 H-1)
 *
 * 왜: 바닥(421)은 "과거 묶음 줄은 고치지 않는다" 를 위한 것인데, 묶음 번호를 **로드맵 줄 머리**에서만
 * 읽으므로 **지금 상태 문서는 번호가 없어 `no = 0 < 421`** 이 되어 열거 없는 "전부 반영" 이 전부
 * 조용히 건너뛰어졌다. 428 이 M-4 를 닫으며 "문서 6개를 본다" 고 적었지만 **읽기 시작한 것과
 * 집행하는 것은 다르다** — 리뷰가 브리핑에 문장을 심어 신고 0건임을 보였다.
 * 상태 문서는 **지금의 상태**를 적는 곳이라 과거 면제가 필요 없다 → 바닥 0.
 */
function reviewFloorFor(rel, roadmap = ROADMAP) {
  return rel === roadmap ? 421 : 0;
}
/**
 * 리뷰 기록 머리말의 **반영 지도**에서 항목 이름을 모은다 (450, 440~447 리뷰 H-1)
 *
 * 왜: ㉗-2 는 열거한 **개수만** 겨뤘다. 447 이 `L-1~L-14`(14개)를 적어 선언 `LOW 14` 와 수가
 * 맞았지만 **L-14 는 어느 묶음도 닫지 않았다** — 반영 지도에 21개만 있었고 ㉔·㉚ 도 각각의 이유로
 * 조용했다(기계 셋이 동시에 눈이 멀었다). 그래서 **이름 하나하나가 지도에 있는지** 본다.
 * 한계: 지도가 없는 옛 기록은 겨룰 것이 없어 **건너뛰고 그 수를 찍는다**(㉔ 가 빠진 함정을 피한다).
 */
function reviewMapCodes(head) {
  const at = String(head).indexOf("**반영 지도**");
  if (at < 0) return null;
  // 450 변이에서 드러났다: 1200자 창이 **뒤에 오는 정정 문단**의 항목 이름까지 삼켰다 —
  //      지도는 인용 블록 한 토막이므로 빈 인용줄에서 끊는다.
  const br = String(head).slice(at).search(/\r?\n>[ \t]*\r?\n|\r?\n[ \t]*\r?\n/);
  const end = br < 0 ? -1 : at + br;
  const seg = String(head).slice(at, end < 0 ? at + 600 : end);
  return new Set([...seg.matchAll(/\b([HML])-(\d{1,2})\b/g)].map(m => `${m[1]}-${m[2]}`));
}
function reviewItemListProblems(rel, text, counts = new Map(), floorNo = 421, maps = new Map()) {
  const out = [];
  out.skipped = 0;
  // 436(리뷰 M-1): 로그가 **출현 횟수**와 **줄 사건 수**를 나눠 "122 중 32" 처럼 읽혔다 —
  //      실제로 열거를 대조한 줄은 아홉이었다. 같은 단위(줄)로 넷을 세어 호출부가 찍게 한다.
  out.lines = 0; out.noDecl = 0; out.checked = 0; out.reported = 0;
  // 428(420~425 리뷰 H-3): 처음 판은 **선언 괄호**가 같은 줄에 있어야 발동해서, 425 가 쓴
  //      `417~419 리뷰 … 전부 반영(항목: …)` 을 **한 글자도 보지 않았다** — 421 이 만든 가드가
  //      그 주장을 처음 쓴 묶음을 통과시킨 것이다(로드맵의 "전부 반영" 76줄 중 괄호를 가진 것은 7줄).
  //      이제 괄호가 없어도 보고, 수는 **그 리뷰의 기록 파일 머리말**에서 가져온다.
  // 428 에서 한 번 틀렸다: 괄호 요구만 풀자 **한 줄에 여러 범위**가 있는 과거 줄에서 다른 범위의
  //      `항목:` 열거가 끌려와 거짓 경보 46건이 났다. 그래서 **짝짓는 규칙**을 둔다 —
  //      `항목:` 열거는 **그 앞에 가장 가까운** "A~B 리뷰" 와만 짝짓는다.
  const DECL = /(\d{3,4})~(\d{3,4})\s*(?:분|리뷰)/g;
  for (const line of text.split(/\r?\n/)) {
    // 421(b): 인용 안의 "전부 반영" 은 주장이 아니다(따옴표 안을 지우고 본다 — ⑨ 가 펜스를 지우는 뜻).
    // 428(f): 인용부호에 이어 **인라인 코드**(백틱)도 지운다 — 내 428 줄이 425 의 문장을 `…` 안에
    //      인용했는데 그것을 주장으로 읽었다(같은 교훈을 한 밤에 두 번: 따옴표·백틱).
    //      ⑨ 의 hiddenForClaims 와 같은 사상이다.
    const plain = line.replace(/"[^"]*"/g, ' ').replace(/`[^`]*`/g, ' ');
    if (!/전부 반영/.test(plain)) continue;
    out.lines += 1;
    const decls = [...line.matchAll(DECL)];
    if (decls.length === 0) { out.noDecl += 1; continue; }
    // 428(e): 첫 실행에서 **내 428 줄**이 걸렸다 — 그 줄은 `항목:` 이라는 **낱말을 설명**할 뿐
    //      열거하지 않는다. 뒤에 **항목 이름이 하나라도** 따라올 때만 열거로 본다(421(b) 가 인용을
    //      주장에서 뺀 것과 같은 뜻 — 낱말이 있다고 주장인 것은 아니다).
    const at = (() => {
      for (const m of line.matchAll(/항목:/g)) {
        const tail = /^[^)]*/.exec(line.slice(m.index))[0];
        if (/[HML]-\d/.test(tail)) return m.index;
      }
      return -1;
    })();
    // 묶음 줄이면 그 번호를 읽는다 — **새 관례는 앞으로만** 요구한다(과거 줄은 고치지 않는다).
    const no = Number((/^- \[x\] (\d+)[ —]/.exec(line) || [])[1] ?? 0);
    if (at < 0) {
      if (no >= floorNo) {
        out.reported += 1; // 436: 신고한 줄도 셈에 들어간다(넷의 합이 "전부 반영" 줄이어야 한다)
        const last = decls[decls.length - 1];
        out.push(`${rel}: ${last[1]}~${last[2]} 리뷰를 "전부 반영" 이라고 적었는데 **항목 열거가 없다** — "항목: H-1·H-2 · M-1~M-3 · L-1" 꼴로 모든 항목 이름을 적으세요(421)`);
      } else {
        out.skipped += 1;
      }
      continue;
    }
    // `항목:` 앞에 가장 가까운 선언이 그 열거의 임자다
    const owner = [...decls].reverse().find(d => d.index < at);
    if (!owner) { out.skipped += 1; continue; }
    const key = `${Number(owner[1])}~${Number(owner[2])}`;
    const inline = /\(\s*HIGH (\d+)[·,]\s*MED (\d+)[·,]\s*LOW (\d+)\s*\)/.exec(line.slice(owner.index, at));
    const want = inline
      ? { H: Number(inline[1]), M: Number(inline[2]), L: Number(inline[3]) }
      : counts.get(key);
    if (!want) {
      if (no >= floorNo) {
        out.reported += 1;
        out.push(`${rel}: ${key} 리뷰를 "전부 반영" 이라고 적었는데 **몇 건이었는지 셀 수가 없다** — 그 줄에 (HIGH h·MED m·LOW l) 을 적거나 그 리뷰의 기록 파일 머리말에 그 수를 적으세요(428)`);
      } else {
        out.skipped += 1;
      }
      continue;
    }
    const list = /항목:\s*([^)]+)\)/.exec(line.slice(at));
    if (!list) { out.skipped += 1; continue; }
    out.checked += 1; // 436: **실제로 열거를 대조한 줄**만 센다(로그가 그 수를 찍는다)
    const got = { H: new Set(), M: new Set(), L: new Set() };
    for (const tok of list[1].matchAll(/([HML])-(\d+)(?:\s*~\s*(?:([HML])-)?(\d+))?/g)) {
      const grade = tok[1];
      const from = Number(tok[2]);
      const to = tok[4] === undefined ? from : Number(tok[4]);
      if (tok[3] !== undefined && tok[3] !== grade) continue; // 등급이 섞인 범위는 읽지 않는다
      if (to - from > 200) continue; // 427 리뷰 L-7: 자릿수가 큰 범위로 반복을 늘리지 않는다
      for (let i = from; i <= to; i += 1) got[grade].add(i);
    }
    // 450(440~447 리뷰 H-1): 개수만 맞추면 **빠진 항목이 숨는다** — 447 이 `L-1~L-14`(14개)를 적어
    //      선언과 수가 맞았지만 L-14 는 어느 묶음도 닫지 않았다(반영 지도에 21개만 있었다).
    //      그래서 **이름 하나하나가 그 리뷰 기록의 반영 지도에 있는지** 본다.
    const map = maps.get(key);
    if (map && map.size > 0) {
      const names = ['H', 'M', 'L'].flatMap(g => [...got[g]].sort((a, b) => a - b).map(n => `${g}-${n}`));
      out.mapChecked = (out.mapChecked || 0) + 1;
      const missing = names.filter(code => !map.has(code));
      if (missing.length > 0) {
        out.push(`${rel}: ${key} 리뷰를 "전부 반영" 이라고 적었는데 **그 리뷰 기록의 반영 지도에 없는 항목**이 있다 — ${missing.join("·")}(어느 묶음이 닫았는지 지도에 적거나 "전부 반영" 을 내리세요, 450)`);
      }
    }
    for (const g of ['H', 'M', 'L']) {
      if (got[g].size !== want[g]) {
        out.push(`${rel}: ${key} 리뷰의 ${g} 가 ${want[g]}건인데 열거한 이름은 ${got[g].size}개다(${[...got[g]].sort((a, b) => a - b).map(n => g + "-" + n).join("·") || "없음"}) — 빠진 항목을 적거나 "전부 반영" 을 고치세요(421)`);
      }
    }
  }
  return out;
}
/**
 * ㉙ **게시 자산 뒤의 앱 소스 커밋 수** (429, 420~425 리뷰 H-4)
 *
 * 왜: 아침 문서(`RELEASE-v1.0.64-PUBLISH-PREFLIGHT.md` 3-2)가 "자산 빌드 뒤 앱 소스를 고친 커밋은
 * **둘**" 이라고 적어 두었는데 **424 가 같은 파일을 또 고치고 그 문단을 고치지 않아** 거짓이 됐다.
 * 오너가 **게시할지 다시 빌드할지 고르는 자리**라, 그 수가 틀리면 결정의 전제가 틀어진다.
 * 사람이 세는 대신 git 이 센다 — 문서가 적은 **빌드 시각**과 **묶음 번호 목록**을 그대로 겨룬다.
 *
 * 보는 것: ⓐ 문서가 적은 `N개` 가 그 시각 뒤 `src`·`electron`·`server` 를 고친 커밋 수와 같은가
 * ⓑ 문서가 열거한 묶음 번호가 그 커밋들의 묶음 번호와 같은가(커밋 제목의 `NNN` 으로 읽는다).
 * 한계: 커밋 제목에 묶음 번호가 없으면 번호 대조는 건너뛴다(수 대조만 한다).
 */
/**
 * ㉚ **리뷰 기록 머리말의 "열린 항목" ↔ 묶음 줄이 닫았다고 적는 항목** (434, 420~425 리뷰 L-9)
 *
 * 왜: ㉔ 는 `미반영 — **NNN**` 꼴만 보아 **"아무것도 보고 있지 않다"를 찍으며 통과**하고 있었다
 * (리뷰 L-9). 그 사각이 바로 드러났다 — 432 가 `REVIEW-420-425` 머리말에 "아직 열려 있는 일곱"
 * 을 적었는데 **그 묶음 자신이 L-10·L-11 을 닫고 있었고**, 다음 묶음(433)이 L-3·L-4 를 닫자 또
 * 틀렸다. 사람이 손으로 지켜야 하는 칸은 반드시 낡는다(이 저장소가 ㉗·㉙ 에서 배운 것과 같다).
 *
 * 보는 것: 머리말의 열린 항목이 **같은 범위를 가리키는 묶음 줄**의 반영 목록에 있으면 신고한다.
 * 한계: ㉠ 묶음 줄이 `A~B 리뷰 X·Y` 꼴로 **범위와 함께** 적어야 짝짓는다(범위 없는 "리뷰 L-3" 은
 * 보지 않는다 — 어느 리뷰인지 알 수 없다) ㉡ 머리말에 열린 항목이 하나도 없으면 겨룰 것이 없고,
 * 그 사실을 **찍는다**(신고가 아니다 — 전부 닫힌 상태도 정상이다) ㉢ `아직 열려 있는` 이라는 글이
 * 있어야 그 토막을 읽는다 — 옛 기록들이 쓰는 `아직 열려 있다`(서술) 꼴은 **목록이 아니라서** 보지
 * 않는다. 그래서 지금 이 검사가 겨루는 자리는 **열린 항목을 목록으로 적은 기록**뿐이고, 그 수를
 * 로그에 찍는다(0이면 "겨룰 것이 없다" 고 말한다 — 조용히 통과하지 않는다, 389 의 교훈).
 * ㉣ **인용과 닫음을 가리지 못한다**(442 에서 겪었다): 과거 묶음 줄에 `[442 정정]` 을 달면서 출처를
 * "427~430 리뷰 L-1" 로 적었더니 **그 묶음(421)이 L-1 을 닫았다**고 읽어 신고했다. 꼴을 바꿔
 * 적는 쪽("427~430 리뷰가 **L-1** 로 짚었다")으로 피했다 — 인용 가리기를 넣으면 이번엔 **진짜
 * 닫음**을 놓칠 수 있어, **적는 쪽의 규약**으로 둔다(421(b)·428(f) 가 따옴표·백틱에서 배운 선과 같다).
 */
function openItemProblems(rel, text, roadmap) {
  const out = [];
  const head = /^#[^\n]*?(\d{3,4})~(\d{3,4})/.exec(text);
  const at = text.indexOf('아직 열려 있는');
  if (!head || at < 0) { out.open = []; return out; }
  const range = `${head[1]}~${head[2]}`;
  // 열린 항목 목록은 **그 인용 블록 한 토막**이다 — 빈 인용줄(`>` 만) 또는 빈 줄에서 끊는다.
  const tail = text.slice(at);
  const cut = Math.min(...[/\n>\s*\n/.exec(tail)?.index, /\n\s*\n/.exec(tail)?.index, 800].filter(v => v !== undefined));
  const block = tail.slice(0, cut);
  const open = [...new Set([...block.matchAll(/\b([HML])-(\d{1,2})\b/g)].map(m => `${m[1]}-${m[2]}`))];
  out.open = open;
  if (open.length === 0) return out;
  // 묶음 줄이 "이 범위의 리뷰 X·Y 를 반영했다" 고 적는 자리만 모은다(머리의 괄호 꼴).
  //
  // 458(440~447 리뷰 **M-5**): 전에는 **출처 인용**도 "닫았다" 로 읽었다. 리뷰가 전수로 재니
  //   같은 항목을 두 묶음 이상이 닫았다고 읽히는 자리가 **6건**이었고, 그중 408 줄의 원문은
  //   "414~416 리뷰 H-2 가 찾았다" 는 **인용**이다. 기계 규칙은 명확하다 — 리뷰 범위가 A~B 면
  //   **B 보다 큰 묶음만** 그 리뷰를 닫을 수 있다(그 리뷰는 B 가 끝난 뒤에 나왔으니까).
  //   B 이하의 언급은 인용으로 보고 **수를 세어 찍는다**(조용히 버리지 않는다).
  const closed = new Map();
  const rangeEnd = Number(head[2]);
  let cited = 0;
  for (const line of String(roadmap).split('\n')) {
    const b = /^- \[x\] (\d{3,4}) —/.exec(line);
    if (!b) continue;
    const re = new RegExp(range.replace('~', '~') + ' 리뷰 ((?:[HML]-\\d{1,2}(?:·|, )?)+)', 'g');
    const isCitation = Number(b[1]) <= rangeEnd; // 458: 리뷰보다 먼저 끝난 묶음 → 인용이다
    for (const m of line.matchAll(re)) {
      for (const c of m[1].matchAll(/([HML])-(\d{1,2})/g)) {
        const code = `${c[1]}-${c[2]}`;
        if (isCitation) { cited += 1; continue; }
        if (!closed.has(code)) closed.set(code, b[1]);
      }
    }
  }
  out.cited = cited;
  for (const code of open) {
    if (closed.has(code)) {
      out.push(`${rel}: 머리말이 ${code} 를 **아직 열려 있다**고 적었는데 묶음 **${closed.get(code)}** 줄이 그것을 반영했다고 적는다 — 둘 중 하나가 거짓이다(434)`);
    }
  }
  return out;
}

/**
 * ㉙ 의 `--since` 값 — **시간대를 적는다** (431, CI 가 두 번 빨개져서 드러났다)
 *
 * 왜: 429 는 `--since=2026-11-30 15:25:44` 처럼 **오프셋 없이** 넘겼다. git 은 그런 값을
 * **자기 프로세스의 지역 시간**으로 읽으므로 개발 PC(KST)와 머지 관문 러너(UTC)가 **서로 다른
 * 창**을 본다 — 404(11-30 15:33:53+09:00)가 KST 창에는 들고 UTC 창에는 들지 않아, CI 에서만
 * "커밋이 3개인데 4개라고 적혀 있다" 는 **거짓 신고**가 났다(client-ci 46504637285·46509712130).
 * 문서의 시각은 **한국 시간**이므로 `+09:00` 을 박아 두면 어느 기계에서도 같은 창을 본다.
 * 집안 규칙: **환경 차이는 찍고, 기록 문제만 신고한다** — 429 는 그 선을 넘었다.
 *
 * **437(427~430 리뷰 M-3): 날짜도 문서에서 읽는다.** 431 은 시간대만 박고 날짜는 `2026-11-30` 으로
 * **상수로 두었다** — 오너가 3-2 의 선택 ㉡("다시 빌드한 뒤 게시")을 고르면 빌드 시각이 **다른 날**이
 * 되고, 그때 창이 11-30 에 묶여 수가 완전히 틀어진다(리뷰가 변이로 재니 신고 198건). 그래서 문서가
 * **`YYYY-MM-DD HH:MM:SS` 로 적게** 하고, 날짜 없는 옛 꼴은 **신고**한다(조용히 추측하지 않는다).
 */
/**
 * ㉙ 이 보는 **앱 소스 경로** (441, 427~430 리뷰 L-9)
 *
 * 왜: 목록이 호출부에 글자로 박혀 있어 `src` 하나로 줄여도 selftest·본검사가 **둘 다 조용**했다
 * (리뷰가 변이로 실측). 지점 앱은 `electron`(업데이트·창)과 `server`(NAS API)도 함께 쓰므로 그 둘이
 * 빠지면 "자산 뒤에 고친 것이 없다" 는 거짓이 조용히 통과한다. 상수로 꺼내 **셋이 다 있는지** 본다.
 */
/**
 * 459(440~447 리뷰 **L-4**): 전에는 이 안에 **같은 리터럴이 한 벌 더** 있었다 — 한쪽만 늘리면
 * "빠진 경로" 검사가 **늘어난 경로를 모르는 채** 통과한다(검사가 자기 기준을 두 벌 들고 있던 셈).
 * 기준은 `ASSET_PATHS` 하나다.
 */
function assetPathProblems(paths, want = ASSET_PATHS) {
  const missing = want.filter(p => !paths.includes(p));
  if (missing.length === 0) return [];
  return [`㉙ 이 보는 경로에서 ${missing.join('·')} 가 빠졌다 — 지점 앱은 그 폴더도 함께 쓴다(441)`];
}
function assetSinceIso(date, hh, mm, ss) {
  return `${date}T${hh}:${mm}:${ss}+09:00`;
}
function assetSinceProblems(since) {
  if (/[+-]\d{2}:\d{2}$/.test(String(since))) return [];
  return [`㉙ 의 --since 값(${since})에 시간대가 없다 — git 이 기계의 지역 시간으로 읽어 CI 와 개발 PC 가 다른 창을 본다(431)`];
}
/** 같은 `--since` 로 두 시간대에서 센 수가 다르면 **내 코드의 결함**이다(431) */
function assetTzProblems(utcRows, kstRows) {
  if (utcRows === null || kstRows === null) return [];
  if (utcRows.length === kstRows.length) return [];
  return [`㉙ 의 창이 시간대에 따라 다르다 — UTC ${utcRows.length}개 · KST ${kstRows.length}개. --since 에 오프셋이 빠졌다(431)`];
}
/**
 * 그 자리가 든 **문단** — 빈 줄 사이의 토막. 빈 줄은 `\n\n` 과 `\r\n\r\n` 둘 다이고, 공백만 있는
 * 줄도 빈 줄로 본다.
 *
 * 453(440~447 리뷰 **M-1**): 전에는 `"\n\n"` 만 찾아서 **CRLF 문서에서는 두 찾기가 모두 -1** 이 되고
 * 문단이 **문서 전체**로 넓어졌다 — 441 이 넣은 좁히기가 새로 복제한 사본(`core.autocrlf=true`)에서는
 * 통째로 꺼져 있었다는 뜻이다(실물 771자 · 사본 4,786자). 덫도 LF 로만 만들어 그 차이를 재현하지
 * 못했다. 이제 덫이 **같은 글을 CRLF 로 한 번 더** 돌린다.
 */
export function paragraphAround(text, index) {
  const s = String(text);
  const blank = /\r?\n[ \t]*\r?\n/g;
  const last = [...s.slice(0, index).matchAll(blank)].pop();
  const from = last ? last.index + last[0].length : 0;
  const next = /\r?\n[ \t]*\r?\n/.exec(s.slice(index));
  const to = next ? index + next.index : s.length;
  return s.slice(from, to);
}

function assetSourceProblems(rel, text, gitLog) {
  const out = [];
  // 437(리뷰 M-3): **날짜까지** 요구한다 — 시각만 적힌 옛 꼴은 날짜를 추측하지 않고 신고한다.
  const m = /자산 빌드\(\*{0,2}(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})\*{0,2}\) 뒤 앱 소스를 고친 커밋은 \*{0,2}(\d+)개/.exec(text);
  if (!m) {
    const old = /자산 빌드\(\*{0,2}(\d{2}):(\d{2}):(\d{2})\*{0,2}\) 뒤 앱 소스를 고친 커밋은/.test(text);
    out.push(old
      ? `${rel}: "자산 빌드(…)" 에 **날짜가 없다** — "자산 빌드(**YYYY-MM-DD HH:MM:SS**) 뒤 앱 소스를 고친 커밋은 **N개**" 꼴로 적으세요(다시 빌드하면 날짜가 바뀐다, 437)`
      : `${rel}: "자산 빌드(YYYY-MM-DD HH:MM:SS) 뒤 앱 소스를 고친 커밋은 **N개**" 꼴을 읽지 못했다 — ㉙ 이 그 수를 대조하지 않는다(429)`);
    return out;
  }
  const said = Number(m[5]);
  const rows = gitLog();
  if (rows === null) { out.print = `㉙ 건너뜀 — git 을 돌릴 수 없다(적힌 수 ${said}개)`; return out; }
  const nos = new Set();
  for (const r of rows) {
    const b = /^[a-z]+:\s*(\d{3,4})\b/.exec(r.subject) || /\b(\d{3,4})\b/.exec(r.subject);
    if (b) nos.add(Number(b[1]));
  }
  out.print = `㉙ 자산 빌드 뒤 앱 소스 커밋 ${rows.length}개(적힘 ${said}개) · 묶음 ${[...nos].sort((a, b) => a - b).join("·") || "(읽지 못함)"}`;
  // 441(427~430 리뷰 L-8): "**그 문단에** 적혀 있지 않다" 고 말하면서 **문서 전체**를 보고 있었다 —
  //      404·417 처럼 다른 자리에도 나오는 번호는 그 문단에 없어도 통과했다. 문단으로 좁힌다
  //      (그 문장이 있는 문단 = 빈 줄 사이의 토막. 3-2 의 열거는 한 문단 안에 있다).
  const para = paragraphAround(text, m.index);
  out.print += ` · 문단 ${para.length}자`;
  if (rows.length !== said) {
    out.push(`${rel}: 자산 빌드 뒤 앱 소스를 고친 커밋이 **${rows.length}개**인데 **${said}개**라고 적혀 있다 — 오너가 게시 여부를 고르는 수다(429)`);
  }
  for (const n of nos) {
    if (!new RegExp(`\\b${n}\\b`).test(para)) {
      out.push(`${rel}: 자산 빌드 뒤 앱 소스를 고친 묶음 **${n}** 이 그 문단에 적혀 있지 않다(429, 문단으로 좁힘 441)`);
    }
  }
  return out;
}

/**
 * 셸 훅에서 **주석을 지운** 본문 (389, 384~387 리뷰 H-3)
 *
 * 왜: ㉓ 의 세 검사(가드 이름·`exit 1`·실재)가 **전부 주석으로 충족**됐다 — 본문을 `exit 0`
 * 한 줄로 바꾸고 이름을 주석에 남기면 통과했고, `exit 1` 검사는 **386 이 더한 주석 31줄**이
 * 떠받치고 있었다. 386 이 YAML 쪽에서 닫은 그 결함을 같은 커밋에서 셸 쪽에 새로 연 것이다.
 * 소스 가드가 쓰는 `blankComments` 와 같은 사상 — 셸은 `#` 한 줄 주석뿐이라 간단하다.
 */
function shellCode(text) {
  return String(text).split('\n').map(l => (/^\s*#/.test(l) ? '' : l)).join('\n');
}
/**
 * 푸시 관문 훅이 **실제로 막는 모양인가** (389, 384~387 리뷰 H-3)
 *
 * 보는 것: ⓐ 가드 셋을 **코드에서** 부르는가 ⓑ 실패 때 `exit 1` 이 **코드에** 있는가
 * ⓒ 가드를 부르기 **전에** 들여쓰지 않은 `exit 0` 으로 빠져나가지 않는가(리뷰가 심은 변이가
 * 정확히 그 모양이었다 — 조건 없이 그 줄만 넣으면 훅이 아무것도 하지 않는다).
 * 조건 안의 빠져나감(`… && exit 0`)은 정상이다(건너뛸 푸시가 있다).
 *
 * **한계**(397, 393~396 리뷰 L-3): `{ exit 0; }` 그룹·`true && exit 0`·`false || exit 0`·
 * `exit $((0))`·`trap bye EXIT`(bye 가 종료) 는 보지 못한다 — 목록은 끝이 없다(378 의 교훈).
 * 이 검사가 막는 것은 **실수와 가장 흔한 끄기**이고, 작정한 우회는 머지 관문이 본다.
 *
 * **한계**(395, 388~392 리뷰 H-2 ⓓ): 가드를 **부르면서 인수로 무력화**하는 변이
 * (`node "$script" --help`)는 이 검사가 보지 못한다 — 이름이 그대로 있기 때문이다. 인수의 뜻을
 * 알아야 하는 판정이라 사람이 본다(㉒·게이트 쪽에 적어 둔 것과 같은 경계선, 352).
 */
function hookProblems(rel, text, guards) {
  const out = [];
  const code = shellCode(text);
  const lines = code.split('\n');
  const missing = guards.filter(g => !code.includes(g));
  if (missing.length > 0) out.push(`${rel}: 문서가 약속한 기록 가드를 **코드에서** 부르지 않는다 — 빠진 것: ${missing.join(" · ")}(주석은 도는 것이 아니다, 389)`);
  if (!/^[^#\n]*\bexit 1\b/m.test(code)) out.push(`${rel}: 실패할 때 \`exit 1\` 하는 자리가 **코드에** 없다 — "푸시가 막힌다" 는 약속이 거짓이 된다(389)`);
  // 395(388~392 리뷰 H-2): 389 는 `/^exit 0\s*$/` **줄 전체 일치**만 봤다. 그래서 `exit 0 # 급해서 잠깐`,
  //      `exit 0;`, 들여쓴 `  exit 0`(함수 몸) 이 전부 통과했다 — 386 이 YAML 쪽에서 닫은
  //      "끄면서 이유를 적는" 모양의 **셸 쌍둥이**다. 주석을 떼고 `exit 0` 을 낱말로 본다.
  // 397(리뷰 M-1): `exec /usr/bin/true` 처럼 **경로가 다른** 것도 같은 뜻이다 — 낱말 목록이 아니라
  //      "exec + true/: 로 끝남" 으로 본다. `true && exit 0` 류는 머리말의 한계에 적는다(L-3).
  const EARLY_OFF = /^\s*(?:exit\s+0\s*;?|exec\s+\S*(?:true|:)\s*|return\s+0)\s*$/;
  // 395: 줄 **끝** 주석을 떼고 본다 — `shellCode` 는 줄이 `#` 로 시작할 때만 비우므로
  //      `exit 0  # 급해서 잠깐` 이 그대로 남아 낱말 검사가 막혔다(덫이 그 자리에서 실패해 알았다).
  const bare = l => l.replace(/\s+#.*$/, '');
  // 395: **블록 깊이**를 센다 — `if … then / exit 0 / fi` 안의 빠져나감은 정상이다(건너뛸 푸시가
  //      있다). 넓히기만 했을 때 389 의 덫("도는 훅은 조용하다")이 실패해 알았다.
  // 397(393~396 리뷰 H-1): 전에는 **줄 머리만** 봤다 — `if [ -n "$X" ]; then :; fi` 한 줄이면
  //      `opens` 만 참이어서 깊이가 1 에서 **영원히 내려오지 않고**, 그 뒤의 맨 왼쪽 `exit 0` 이
  //      전부 "조건 안" 으로 분류돼 **조용히 통과**했다(실물 훅에 두 줄만 넣으면 검사가 죽었다).
  //      이제 **한 줄 안에서 열고 닫은 수의 차**로 센다. 그리고 파일이 끝났는데 깊이가 0 으로
  //      돌아오지 않으면 **그 사실을 신고**한다 — 깊이를 잃은 검사는 조용히 꺼진 검사다.
  const depths = [];
  let depth = 0;
  // 400(397~399 리뷰 M-1): 397 은 "한 줄 안에서 상계한다" 고 적었지만 셈이 **닫기를 먼저 빼고 0 으로
  //      자른 뒤 열기를 더해서**, 한 줄 블록(`if …; then :; fi`)이 깊이를 **+1 남겼다**. 조용히 꺼지는
  //      대신 "깊이를 잃었다" 로 실패하게 돼 있어 **정당한 한 줄 블록만 있어도 가드가 멈추는** 자리였다.
  //      이제 그 줄의 깊이를 **먼저 적고**, 다음 줄로 넘길 때 **열기와 닫기를 함께** 적용한다.
  // 400(리뷰 M-2): 따옴표 안의 낱말을 여닫기로 세어 거짓 경보가 났다
  //      (`echo "주의: for 루프를 확인하세요"` → "1겹 열린 채 끝났다"). 셈 전에 따옴표 안을 비운다.
  const unquoted = l => l.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '');
  for (const line of lines) {
    const bareLine = unquoted(bare(line));
    const opens = (bareLine.match(/(?:^|[;&|]\s*|\s)(?:if|while|until|for|case)\b/g) || []).length;
    const closes = (bareLine.match(/(?:^|[;&|]\s*|\s)(?:fi|done|esac)\b/g) || []).length;
    depths.push(depth);
    depth = Math.max(0, depth + opens - closes);
  }
  if (depth !== 0) out.push(`${rel}: 셸 블록이 ${depth}겹 열린 채 끝났다 — 이 검사가 "조건 안/밖" 을 가릴 수 없다(깊이를 잃으면 조용히 꺼진다, 397)`);
  const firstGuard = lines.findIndex(l => guards.some(g => l.includes(g)));
  if (firstGuard > 0) {
    const early = lines.slice(0, firstGuard).findIndex((l, i) => depths[i] === 0 && EARLY_OFF.test(bare(l)));
    if (early >= 0) out.push(`${rel}: 가드를 부르기 전 ${early + 1}번째 줄에서 **조건 없이 빠져나간다**(\`${lines[early].trim()}\`) — 훅이 아무것도 막지 않는다(389·395)`);
  }
  // 395: `trap "exit 0" EXIT` 은 **끝에서 종료 코드를 덮어쓴다** — 가드가 실패해도 0 으로 나간다.
  if (/^\s*trap\b[^\n]*\bexit\s+0/m.test(code)) out.push(`${rel}: \`trap … exit 0\` 이 있다 — 가드가 실패해도 종료 코드를 0 으로 덮어쓴다(395)`);
  // 395: 가드 호출이 **함수 몸 안**에만 있으면 그 함수를 부르지 않는 한 돌지 않는다(리뷰가 심은 변이).
  //      이 훅의 실행 줄은 모두 맨 왼쪽 열이거나 for/if 블록 안이므로, **중괄호 함수 정의 안**만 본다.
  // 397(리뷰 M-1): 함수 모양은 **둘**이다 — `name() {` 과 `function name {`(괄호 없는 bash 문법).
  //      그리고 "부르는 곳" 은 **불리는 함수 안**이어야 한다 — 리뷰가 `never() { run_guards; }` 로
  //      간접 호출만 두는 변이를 보였다(그 함수를 아무도 부르지 않으면 가드도 돌지 않는다).
  // 400(397~399 리뷰 H-3 의 뒷면): 397 은 "부르는 자리가 다른 함수 안이면 그 함수도 불려야 한다 —
  //      **한 단계만** 본다" 는 한계를 두었다. H-3 를 고쳐 한 줄 함수를 알아보게 하자, 그 한계가
  //      `wrap() { run_guards; }` + 맨 바깥 `wrap` 이라는 **정당한 두 단계**를 거짓 경보로 만들었다
  //      (새 덫이 그 자리에서 잡았다). 이제 **닿을 수 있는가**를 고정점으로 세어 한계를 없앴다.
  const funcs = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*(?:function\s+)?[A-Za-z_][\w-]*\s*(?:\(\))?\s*\{/.test(lines[i])) continue;
    if (!/\(\)|^\s*function\b/.test(lines[i])) continue; // `{` 그룹만 있는 줄은 함수가 아니다
    let d = 0, end = -1;
    for (let j = i; j < lines.length; j += 1) {
      d += (lines[j].match(/\{/g) || []).length;
      d -= (lines[j].match(/\}/g) || []).length;
      if (d <= 0) { end = j; break; }
    }
    if (end < 0) continue; // 닫히지 않은 함수는 판정하지 않는다
    funcs.push({ name: lines[i].trim().replace(/^function\s+/, '').split(/\s*[({]/)[0], start: i, end });
  }
  const ownersOf = k => funcs.filter(f => k >= f.start && k <= f.end);
  const callSites = f => lines
    .map((l, k) => ({ l, k }))
    .filter(({ l, k }) => (k < f.start || k > f.end) && new RegExp(`(^|[;&|\\s])${f.name}\\b`).test(l));
  const reachable = new Set();
  for (let changed = true; changed;) {
    changed = false;
    for (const f of funcs) {
      if (reachable.has(f.name)) continue;
      // 맨 바깥(어느 함수에도 안 든 줄)에서 불리거나, **이미 닿은 함수** 안에서 불리면 닿는다
      const hit = callSites(f).some(({ k }) => {
        const owners = ownersOf(k);
        return owners.length === 0 || owners.some(o => reachable.has(o.name));
      });
      if (hit) { reachable.add(f.name); changed = true; }
    }
  }
  for (const f of funcs) {
    const guardInside = lines.slice(f.start, f.end + 1).some(l => guards.some(g => l.includes(g)));
    if (guardInside && !reachable.has(f.name)) out.push(`${rel}: 가드 호출이 함수 \`${f.name}\` 안에만 있고 **그 함수에 닿는 길이 없다** — 훅이 가드를 돌리지 않는다(395·400)`);
  }
  return out;
}
/**
 * ㉔ **리뷰 기록의 반영 칸이 가리키는 묶음**(387, 381~383 리뷰 M-5)
 *
 * 왜: ④ 는 칸이 **비어 있지 않은지**만 본다. 그래서 383 이 세션 시작 문서에 "남은 10가지는
 * **383·384** 에서 닫는다" 를 남겼는데 383 은 그중 **0건**을 닫았다 — **끝난 묶음을 "앞으로
 * 닫을 묶음" 으로** 가리키는 거짓 미완 표시다. 378 의 H-1("반영했다고 적었는데 안 했다")과
 * 378~380 리뷰 M-4(반영 칸 ↔ 실제 커밋)의 **같은 자리 세 번째 재발**이고 하필 세션 시작 문서였다.
 *
 * 규칙(기계가 셀 수 있는 것만): **미반영** 뒤 40자 안에 묶음 번호가 있으면 그 번호는 **아직
 * 오지 않은 묶음**이어야 한다(가장 새 묶음보다 커야 한다). 끝난 묶음을 가리키면 그 항목은
 * 영원히 열린 채 남는다 — 383 이 남긴 자리가 정확히 그 모양이었다.
 *
 * 첫 판은 **"반영" 이라는 낱말**에 기대 반영된 칸의 번호 실재까지 보려 했는데, 실제 표의 반영
 * 칸은 그 낱말을 쓰지 않는다(`| **382** — 고쳤다 |`) — 아무것도 보지 않는 가지였고 **내 덫이
 * 그 자리에서 실패했다**(지그부터 재라는 교훈을 또 받았다). 반영된 칸의 번호 실재는 ①·⑱ 이
 * 묶음 줄에서 이미 보므로 여기서는 **미반영만** 본다. 칸의 말이 맞는지는 사람이 본다(352).
 */
/** 그 자리가 **인용 안**인가 — 백틱 코드 조각·따옴표(389) */
function insideQuote(line, at) {
  const head = line.slice(0, at);
  if ((head.match(/`/g) || []).length % 2 === 1) return true;
  if ((head.match(/"/g) || []).length % 2 === 1) return true;
  const openK = head.lastIndexOf('\u201c');
  const closeK = head.lastIndexOf('\u201d');
  return openK >= 0 && openK > closeK;
}
function reflectBatchProblems(rel, text, newest, seen = new Set()) {
  const out = [];
  // 387: 기준선에서 재니 **거짓 경보 둘**이 났다 — `미반영분 마무리(259, …)` 의 "미반영분" 과,
  //      괄호 안 산문의 수(`미반영 — **387**(그 줄은 384 에서 다시 써서…)`). 그래서 좁힌다:
  //      ⓐ `미반영` 은 **단독 낱말**(뒤에 한글이 붙으면 다른 말이다) ⓑ 번호는 **굵게 적힌 것**
  //      이거나 `383·384 에서` 꼴만 본다(둘 다 "어느 묶음에서 닫는다" 를 적는 자리다).
  // 389(384~387 리뷰 H-2): 387 의 첫 판은 `미반영` 이라는 **낱말 하나**에만 걸렸다. 그런데
  //      이 저장소가 실제로 쓴 문장은 "남은 10가지는 **383·384** 에서 닫는다" — 그 낱말이 없고,
  //      굵게가 **숫자만** 감싸서 두 정규식 모두 막혔다(리뷰가 심어 보였다: 0건). 즉 ㉔ 는
  //      **자신이 막겠다고 한 그 문장**을 못 잡았다. 열린 상태를 뜻하는 말을 모아 보고,
  //      번호는 `**386·387** 에서`·`386·387 에서` 꼴까지 읽는다.
  // 396(388~392 리뷰 M-1): 같은 뜻을 다른 낱말로 적으면 전부 통과했다 — `나머지 10가지는 …`,
  //      `보류한 3건은 …`, `미처리 2건은 …`, `못 닫은 1건은 …`. 낱말 목록은 끝이 없다는 것을
  //      378 의 금지 목록에서 배웠으므로, **반대 방향**(반영 칸 ↔ 끝난 묶음)은 ㉔ 가 이미 본다.
  //      목록은 리뷰가 실제로 심어 보인 네 낱말까지 넓히고, 그 한계를 여기 적어 둔다.
  // 396 고침: `보류한`·`미처리된` 은 어간에 어미가 붙는다 — `(?![가-힣])` 를 전체에 걸면 그 말들을
  //      놓친다(덫이 그 자리에서 실패했다). `미반영` 만 단독을 요구하고(`미반영분` 은 다른 말이다)
  //      나머지는 뒤에 한두 음절이 붙어도 읽는다.
  const OPEN = '미반영(?![가-힣])|(?:남은|나머지|보류|미처리|못 닫은|못 고친|아직|예정|앞으로|다음 묶음|TODO)[가-힣]{0,2}';
  const BOLD = new RegExp(`(?:${OPEN})[^(\\n]{0,24}?\\*\\*(\\d{3,4})\\*\\*`, 'g');
  const PLAIN = new RegExp(`(?:${OPEN})[^(\\n]{0,28}?\\*{0,2}(\\d{3,4})(?:\\s*[·,]\\s*\\*{0,2}(\\d{3,4})\\*{0,2}){0,3}\\*{0,2}\\s*(?:에서|부터|에)(?![가-힣])`, 'g');
  // 389: 방향 표지 뒤에 **닫는다는 뜻의 말**이 와야 "어느 묶음에서 닫는다" 는 주장이다 —
  //      그러지 않으면 "남은 1개는 … 322~325 에서 흉내 서버 빌드로" 같은 평범한 글이 걸린다
  //      (기준선에서 재며 내가 만든 거짓 경보다). `미반영` 칸(`미반영 — **387**`)은 그 자체가
  //      상태 표시라 말이 더 필요 없다. 범위(`322~325`)는 묶음 하나를 가리키는 것이 아니다.
  // 397(393~396 리뷰 M-4): CLOSE 가 `반영했다` 의 `반영` 을 삼켜 **완료된 과거 서술**("나머지
  //      절반은 390 에서 반영했다")이 열린 항목으로 신고됐다(거짓 경보 3종 실측). 과거 시제가
  //      붙은 자리는 주장이 아니다 — 그 일은 이미 끝났다고 적은 글이다.
  // 397: 어미가 붙은 꼴도 닫는 뜻이다(`고친다`·`메울`) — 덫이 그 자리에서 알려 줬다.
  const CLOSE = /닫|반영|처리|고치|고친|고칠|메우|메울|예정|할 것|남겼/;
  const DONE_TENSE = /했|됐|완료|끝났|마쳤/;
  for (const line of text.split('\n')) {
    const nums = [];
    for (const re of [BOLD, PLAIN]) {
      for (const m of line.matchAll(re)) {
        const tail = line.slice(m.index + m[0].length, m.index + m[0].length + 16);
        // 397(리뷰 M-4): `보류·미처리·못 닫은·못 고친` 은 **strong 에서 뺀다** — 그 말들도 닫는
        //      뜻을 요구해야 과거 서술과 갈린다. `미반영`·`TODO`·`다음 묶음` 은 그 자체가 상태다.
        const strong = /미반영|TODO|다음 묶음/.test(m[0]);
        if (!strong && !CLOSE.test(tail)) continue;
        if (DONE_TENSE.test(tail)) continue; // 이미 끝났다고 적은 글은 주장이 아니다
        // 389: 인용은 **시작과 끝 양쪽**을 본다 — 리뷰 기록은 "아직·예정·… 을 모아 보고 `**386·387** 에서`"
        //      처럼 **트리거는 밖, 수는 백틱 안**에 두고 인용한다(내가 그 글을 쓰자마자 거짓 경보가 났다).
        if (insideQuote(line, m.index) || insideQuote(line, m.index + m[0].length - 1)) continue;
        for (const g of m.slice(1)) {
          if (!g) continue;
          if (new RegExp(`\\d\\s*~\\s*${g}|${g}\\s*~\\s*\\d`).test(line)) continue; // 범위는 묶음 하나가 아니다
          nums.push(Number(g));
        }
      }
    }
    for (const n of new Set(nums)) {
      if (n < 100 || n >= 2000) continue;
      seen.add(n);
      if (n <= newest) out.push(`${rel}: "미반영 … ${n}" 이 **이미 끝난 묶음**을 가리킨다(가장 새 묶음 ${newest}) — 그 묶음에서 닫았으면 반영으로 적고, 아직이면 앞으로 올 번호를 적으세요(387)`);
    }
  }
  return out;
}
/**
 * 묶음 게이트에서 **실제로 도는 단계의 줄만** (386, 381~383 리뷰 M-4)
 *
 * 382 는 워크플로를 "실행되는 단계" 로 고치면서 게이트 쪽은 `blankComments` 로 **주석만**
 * 비웠다 — 그래서 `if (false) flags.W = step(…)` 이나 그 줄을 안 도는 가지로 감싸는 변이가
 * 전부 통과했다(리뷰가 셋을 재 보였다). 이 파일의 27칸은 모두 **맨 왼쪽 열의 대입**이므로
 * 그 모양만 모은다 — 조건 안으로 들어가거나 들여써지면 그것은 "도는 것" 이 아니다.
 *
 * 남는 한계(적어 둔다): 호출은 그대로 두고 **인수로 무력화**하는 변이(`['scripts/check-x.mjs', '--help']`)는
 * 이 검사가 보지 못한다. 가드 이름은 그대로 있기 때문이다 — 그것은 "부르지만 아무것도 안 하게
 * 만드는" 다른 종류이고, 그 판정은 인수의 뜻을 알아야 하므로 사람이 본다(352 의 경계선).
 */
function gateStepText(src) {
  return blankComments(src).split('\n').filter(l => /^flags\.[A-Za-z0-9]+\s*=\s*/.test(l)).join('\n');
}
/** YAML 의 참·거짓 — `${{ false }}`·`'false'`·줄 끝 주석까지 본다 (386, 381~383 리뷰 H-2) */
function yamlBool(raw) {
  let t = String(raw).replace(/#.*$/, '').trim();
  // 386: **식을 먼저** 벗긴다 — 꼬리 괄호를 먼저 떼면 `${{ false }}` 가 `${{ false` 로 깨져
  //      382 가 박아 둔 덫이 실패했다(덫이 그 자리에서 일했다). 식이 아닐 때만 플로우 매핑의
  //      꼬리(`,`·`}`)를 떼고 다시 본다.
  const exp = /^\$\{\{\s*(.*?)\s*\}\}$/.exec(t);
  if (exp) t = exp[1].trim();
  else {
    t = t.replace(/[,}\]]+$/, '').trim();
    const again = /^\$\{\{\s*(.*?)\s*\}\}$/.exec(t);
    if (again) t = again[1].trim();
  }
  t = t.replace(/^['"]|['"]$/g, '').trim().toLowerCase();
  if (t === 'false') return false;
  if (t === 'true') return true;
  return null; // `failure()` 같은 평범한 조건 — 끈 것이 아니다
}
/**
 * 이 블록(단계 하나, 또는 job 자신의 열)이 **꺼져 있는가** (386, 381~383 리뷰 H-2)
 *
 * 382 의 첫 판은 `if:\s*false\s*$` 였다 — 현장에서 단계를 끌 때 가장 자연스러운 모양이
 * **왜 껐는지 주석을 붙이는 것**인데(`if: false # 11-29 임시로 끔`) 그 모양이 전부 통과했다
 * (리뷰가 함수 단위 22모양 중 10모양 오판을 재 보였다). 블록 스칼라(`if: >-` 다음 줄에 `false`)와
 * 한 줄 플로우 매핑(`- { run: …, if: false }`), 따옴표 친 식 `${{ 'false' }}` 도 본다.
 */
function blockIsOff(lines) {
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const m of line.matchAll(/[,{]\s*(if|continue-on-error)\s*:\s*([^,}]*)/g)) {
      const v = yamlBool(m[2]);
      if (m[1] === 'if' && v === false) return true;
      if (m[1] === 'continue-on-error' && v === true) return true;
    }
    const km = /^(\s*)(?:-\s+)?(if|continue-on-error)\s*:\s*(.*)$/.exec(line);
    if (!km) continue;
    let raw = km[3].replace(/#.*$/, '').trim();
    if (raw === '' || /^[|>][-+]?$/.test(raw)) {
      const base = line.search(/\S/);
      const parts = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        const ind = lines[j].search(/\S/);
        if (ind === -1) continue;
        if (ind <= base) break;
        parts.push(lines[j].trim());
      }
      raw = parts.join(' ').trim();
    }
    const v = yamlBool(raw);
    if (km[2] === 'if' && v === false) return true;
    if (km[2] === 'continue-on-error' && v === true) return true;
  }
  return false;
}
/** 한 job 블록에서 **실행되는 단계들의 줄**만 (386) */
/**
 * 단계의 **표시 이름**은 도는 것이 아니다 (390, 384~387 리뷰 M-2)
 *
 * `- name: 기록 검증(npm run check:docs)` 처럼 사람이 읽는 이름에 가드 이름이 들어 있으면
 * 386 의 판은 그것을 "돈다" 로 읽었다(H-1 이 닫은 경로 필터 누출의 형제다). 지금 이 저장소의
 * 단계 이름은 전부 한국어 산문이라 피해는 없었다. `name:` 줄과 플로우 매핑의 `name:` 토막을 뺀다.
 */
function dropStepNames(lines) {
  return lines
    .filter(l => !/^\s*-?\s*name\s*:/.test(l))
    .map(l => l.replace(/([,{])\s*name\s*:[^,}]*/g, '$1'));
}
function enabledStepLines(block) {
  const out = [];
  let step = null;
  const flush = () => {
    if (step !== null && !blockIsOff(step.lines)) out.push(...dropStepNames(step.lines));
    step = null;
  };
  for (const line of block) {
    const m = /^(\s*)-\s/.exec(line);
    if (m) { flush(); step = { indent: m[1].length, lines: [line] }; continue; }
    if (step !== null) {
      const ind = line.search(/\S/);
      if (ind === -1 || ind > step.indent) { step.lines.push(line); continue; }
      flush();
    }
  }
  flush();
  return out;
}
/**
 * 워크플로에서 **실제로 실행되는 단계의 줄만** 돌려준다 (386, 381~383 리뷰 H-1·H-2)
 *
 * 382 는 "꺼진 것을 덜어 낸 원문" 을 돌려줬다 — 그래서 `jobs:` **밖**의 `on: … paths:` 목록이
 * 그대로 남았고, 그 목록에 `scripts/check-routes.mjs` 가 적혀 있어 **그 단계를 통째로 지워도**
 * 브리핑의 `check:routes` 행은 "돈다" 로 판정됐다. 리뷰가 변이 둘로 보였고, job 전체를 끄는
 * 대조군에서 17행 중 **16행만** 신고된 것이 그 지문이었다 — 그 한 행에서 ㉒ 는 **만든 날부터
 * 작동한 적이 없다**. 이제 **단계의 줄만** 모은다: 경로 필터·환경 변수·job 이름에 가드 이름이
 * 적혀 있어도 그것은 "도는 것" 이 아니다.
 *
 * job 이름 줄은 줄 끝 주석을 허용하고(`build: # 주 작업`) 들여쓰기는 두 칸이든 네 칸이든,
 * 따옴표를 쳤든(`"build":`) 본다(390, 384~387 리뷰 M-1).
 *
 * **한계**(390, 리뷰 L-8): 재사용 워크플로 job(`uses:` 만 있는 job)과 플로우 시퀀스
 * `steps: [ … ]` 는 **단계 0개**로 읽는다 — 그 모양을 쓰면 ㉒ 는 "적었는데 실물에 없다" 쪽으로
 * 요란하게 틀리므로 조용히 통과하지는 않는다. 이 저장소는 두 모양을 쓰지 않는다.
 * 입력에 `jobs:` 가 없으면 **빈 글**이다 — 도는 단계가 없다는 뜻이고, 호출부의 바닥이 그것을 신고한다.
 */
function enabledWorkflowText(yaml) {
  const lines = String(yaml).split(/\r?\n/).filter(l => !/^\s*#/.test(l));
  let i = lines.findIndex(l => /^jobs\s*:\s*(?:#.*)?$/.test(l));
  if (i < 0) return '';
  i += 1;
  const out = [];
  while (i < lines.length) {
    if (/^\S/.test(lines[i])) break; // jobs 블록이 끝났다
    // 390(384~387 리뷰 M-1): 따옴표 친 이름(`"build":`)·숫자로 시작하는 이름도 job 이다.
    //      못 읽으면 `steps:` 줄이 job 이름으로 잡혀 **단계 전체가 job 자신의 열**로 들어가고,
    //      한 단계의 `if: false` 가 job 을 끈 것으로 읽힌다(382 가 겪은 그 메커니즘).
    const jm = /^(\s+)["\']?[A-Za-z_0-9][\w-]*["\']?\s*:\s*(?:#.*)?$/.exec(lines[i]);
    if (!jm) { i += 1; continue; }
    const jobIndent = jm[1].length;
    i += 1;
    const block = [];
    while (i < lines.length) {
      const ind = lines[i].search(/\S/);
      if (ind >= 0 && ind <= jobIndent) break;
      block.push(lines[i]);
      i += 1;
    }
    const indents = block.map(l => l.search(/\S/)).filter(n => n >= 0);
    if (indents.length === 0) continue;
    const keyIndent = Math.min(...indents);
    const jobOwn = [];
    for (let k = 0; k < block.length; k += 1) {
      if (block[k].search(/\S/) !== keyIndent) continue;
      if (/^\s*steps\s*:/.test(block[k])) continue;
      // 390(리뷰 M-1): **단계 줄은 job 자신의 열이 아니다** — 들여쓰기가 같아도(깃허브 기본
      //      모양에서 `steps:` 와 같은 열의 `- run:`) 단계는 단계다. 이 한 줄이 job 이름을
      //      잘못 읽은 경우에도 "한 단계가 job 전체를 끈다" 를 막는다.
      if (/^\s*-\s/.test(block[k])) continue;
      jobOwn.push(block[k]);
      for (let j = k + 1; j < block.length; j += 1) {
        const d = block[j].search(/\S/);
        if (d >= 0 && d <= keyIndent) break;
        jobOwn.push(block[j]);
      }
    }
    if (blockIsOff(jobOwn)) continue; // job 을 끄면 그 단계 전부가 꺼진다
    out.push(...enabledStepLines(block));
  }
  return out.join('\n');
}
/**
 * `release:all` 과 `release:checks` 는 **두 사실**이다 (382, 리뷰 M-2)
 *
 * 379 는 둘을 이어 붙여 한 사실로 봤다 — 칸은 둘을 따로 적는데 한쪽에서만 빠져도 통과했다.
 */
function gateFacts(npmName, pkgScripts, ciText, gateText, relAllText, relChecksText) {
  const script = (String(pkgScripts[npmName] || '').match(/scripts\/([a-z0-9-]+)\.mjs/) || [])[1] || null;
  const hit = text => text.includes(npmName) || (script !== null && text.includes('scripts/' + script + '.mjs'));
  return { ci: hit(ciText), gate: hit(gateText), relAll: hit(relAllText), relChecks: hit(relChecksText) };
}
/** 덫이 쓰는 한 줄 지그 — 선언 순서에 걸리지 않게 함수로 둔다(382) */
function gRowFixture(name, cell, facts) { return { name, cell, facts }; }
/** 칸이 적은 곳들 — "같음" 은 물려받는다 */
function gateCellTokens(cell, inherited) {
  const text = cell.trim() === '같음' ? inherited : cell;
  return {
    text,
    ci: /client-ci/.test(text),
    relAll: /release:all/.test(text),
    relChecks: /release:checks/.test(text),
    gate: /묶음 게이트/.test(text),
  };
}
/** 칸 ↔ 실물 비교 — 양쪽 다 본다(적고 안 도는 것·돌고 안 적은 것) */
/**
 * ㉘ **§5 가드 표에 빠진 가드가 없는지** (399)
 *
 * 왜: ㉒ 는 **표에 있는 행**의 게이트 칸을 실물과 대조한다. 그래서 행이 **아예 없는** 가드는
 *     ㉒ 에게 보이지 않는다 — 새 가드를 만들고 행을 잊으면 오너가 읽는 품질 장치 표가
 *     **조용히** 그 가드를 모른 채 남는다(⑨ 의 바닥·㉔ 의 "주장 0개" 와 같은 모양이다).
 *     `check:*` 전수를 표와 맞춰 보고, 표에 둘 것이 아니면 **사유를 적어** 면제한다.
 *     면제는 낡을 수 있으므로 **없는 스크립트를 가리키는 면제**와 **행이 생겼는데 남은 면제**를
 *     둘 다 신고한다(320 에서 면제 사유 30건을 전수 검증해 거짓 셋을 찾은 교훈).
 */
/**
 * ㉘ 의 면제 — **표의 행이 아닌 `check:*`** 와 그 사유. 사유 없이 늘리지 말 것.
 * 낡으면 ㉘ 가 신고한다(없는 스크립트를 가리키거나, 행이 생겼는데도 남아 있으면).
 */
// 400(397~399 리뷰 M-3): 399 는 `check:e2e-types` 를 면제하면서 **없는 문서 자리**를 사유로 적었다
//      (§5 에 `release:checks` 라는 행은 없다 — 그 글자는 다른 행의 "어디서 돌아가는가" 칸에만 있다).
//      거짓 신고를 피하려다 **사유 쪽에 거짓**을 넣은 것이라, 면제를 지우고 **§5 에 행을 더했다**.
//      그래서 지금 이 목록은 비어 있는 것이 맞다 — 늘릴 때는 **문서에서 확인한 사유**만 적는다.
const TABLE_EXEMPT = {};

function tableCoverageProblems(names, body, exempt) {
  const out = [];
  const lines = body.split(/\r?\n/);
  // 400(397~399 리뷰 L-1): 닫는 백틱 자리에 `.`(아무 글자)를 써서 **다른 가드 이름의 접두사**인
  //      이름이 "덮였다" 로 세어졌다(`check:e2e` 가 `check:e2e-conv` 행에 가려졌다 — 리뷰 실측).
  //      이름 뒤에는 **백틱이나 칸 구분**이 와야 한다.
  const hasRow = n => lines.some(l => new RegExp(`^\\s*\\|\\s*\\**\`?npm run ${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\`?(?![\\w:-])`).test(l));
  let covered = 0;
  for (const n of names) {
    if (hasRow(n)) {
      covered += 1;
      if (exempt[n]) out.push(`§5 에 \`npm run ${n}\` 행이 있는데 ㉘ 의 면제 목록에도 있다 — 그 면제를 지우세요(399)`);
      continue;
    }
    if (exempt[n]) continue;
    out.push(`§5 가드 표에 \`npm run ${n}\` 행이 없다 — 오너가 읽는 품질 장치 표가 그 가드를 모른다. 행을 더하거나 ㉘ 의 면제에 사유를 적으세요(399)`);
  }
  for (const n of Object.keys(exempt)) {
    if (!names.includes(n)) out.push(`㉘ 의 면제가 가리키는 \`${n}\` 가 package.json 의 check:* 에 없다 — 낡은 면제다(399)`);
  }
  return { out, covered };
}

function gateCellProblems(rows) {
  const out = [];
  let inherited = '';
  for (const r of rows) {
    const claimed = gateCellTokens(r.cell, inherited);
    inherited = claimed.text;
    for (const [key, label] of [['ci', 'client-ci(머지 관문)'], ['relAll', 'release:all'], ['relChecks', 'release:checks'], ['gate', '묶음 게이트']]) {
      if (claimed[key] && !r.facts[key]) out.push(`${r.name} 행이 "${label}" 에서 돈다고 적었는데 실물에 없다 — 게이트 칸을 사실대로 적으세요(379)`);
      if (!claimed[key] && r.facts[key]) out.push(`${r.name} 는 "${label}" 에서 도는데 게이트 칸에 적혀 있지 않다 — 오너가 읽는 자리다(379)`);
    }
  }
  return out;
}

function guardScriptsFromPkg(pkgText) {
  let scripts = {};
  try { scripts = JSON.parse(pkgText).scripts || {}; } catch { return []; }
  const out = new Set();
  for (const [name, cmd] of Object.entries(scripts)) {
    // 452: 정본은 "이름이 `check:` 로 시작" 이 아니라 **`--selftest` 를 돌리는 스크립트**다 —
    //      `prune:builds`·`morning` 의 덫 수도 기계가 세어 기록과 겨루게 한다.
    if (!name.startsWith('check:') && !String(cmd).includes('--selftest')) continue;
    for (const m of String(cmd).matchAll(/scripts\/([a-z0-9-]+)\.mjs/g)) out.add(m[1]);
  }
  return [...out].sort();
}

/** `check:docs` 같은 npm 이름 → 스크립트 파일. package.json 이 정본이다(표를 두지 않는다) */
function guardScriptOf(pkgText, npmName) {
  let scripts = {};
  try { scripts = JSON.parse(pkgText).scripts || {}; } catch { return null; }
  const cmd = scripts[npmName];
  if (!cmd) return null;
  const m = /scripts\/([a-z0-9-]+)\.mjs/.exec(cmd);
  return m ? m[1] : null;
}

/**
 * 덫 수 주장을 **그 줄에 적힌 가드 이름과 짝지어** 돌려준다 (370).
 * `덫 85종(\`check:docs\`)` → { n: 85, npm: 'check:docs' }. 짝이 없으면 npm: null.
 */
function pairTrapClaims(line) {
  const out = [];
  for (const m of line.matchAll(/덫 \*{0,2}(\d+)종/g)) {
    const before = line.slice(0, m.index);
    const ascii = (before.match(/"/g) || []).length;
    const open = (before.match(/[“‘]/g) || []).length;
    const close = (before.match(/[”’]/g) || []).length;
    if (ascii % 2 === 1 || open > close) continue;
    const after = line.slice(m.index + m[0].length, m.index + m[0].length + 30);
    // 370: 굵게 닫는 `**` 가 `종` 과 가드 이름 **사이**에 온다(`덫 **85종**(check:docs)`) —
    //      이 두 글자를 건너뛰지 않으면 짝짓기가 조용히 실패한다(덫을 쓰면서 그 자리를 봤다).
    // 374: 괄호 안에 설명이 이어지는 자연스러운 글도 읽는다(`덫 8종(`check:notes`: 있는 이름…)`).
    //      전에는 괄호가 **가드 이름 바로 뒤에서 닫혀야** 했고, 넓힌 판도 괄호 안 설명이 40자를 넘으면
    //      못 읽었다 — **내 덫 입력이 실제 글보다 짧아** 그 한계를 보여 주지 못했다(374 에서 겪었다).
    //      이제 닫는 괄호를 요구하지 않고 **여는 괄호 바로 뒤의 이름**만 본다.
    // 452: 덫을 세어 찍는 스크립트는 `check:*` 만이 아니다 — `prune:builds`·`morning` 처럼
    //      가드가 아닌 것도 `--selftest` 로 수를 찍는다. 이름 꼴을 넓혀 그 수도 짝짓는다.
    const g = /^\*{0,2}\s*\(`?([a-z][a-z0-9-]*(?::[a-z0-9-]+)?)`?/.exec(after);
    out.push({ n: Number(m[1]), npm: g ? g[1] : null });
  }
  return out;
}

/** 짝지은 주장을 그 가드의 수와만 겨룬다. 짝이 없으면 합집합과 겨루고 그 사실을 함께 돌려준다 */
function trapClaimProblems(pairs, printed, scriptOf) {
  const out = [];
  let unpaired = 0;
  for (const c of pairs) {
    const script = c.npm ? scriptOf(c.npm) : null;
    const mine = script ? printed.byGuard.get(script) : null;
    if (mine) {
      if (!mine.has(c.n)) out.push(`묶음 줄이 "덫 ${c.n}종(${c.npm})" 이라고 적었는데 그 가드가 찍는 수는 ${[...mine].join("·") || "(없음)"} 다 — 가드의 \`--selftest\` 출력을 그대로 옮기세요`);
      continue;
    }
    unpaired += 1;
    if (!printed.seen.has(c.n)) out.push(`묶음 줄이 "덫 ${c.n}종" 이라고 적었는데 **어느 가드도 그 수를 찍지 않는다** — 가드의 \`--selftest\` 출력을 그대로 옮기세요(지금 찍히는 수: ${[...printed.seen].sort((a, b) => a - b).join("·")})`);
  }
  return { problems: out, unpaired };
}
/**
 * 370(366~368 리뷰 L-3): **새로 적는 재검증 차수가 직전+1 인가.** 번호는 370 까지 올라갔는데
 * 엄격 형식 줄은 **270개**이고 246·298·299·301·302·311·312·325 가 없고 326 이 두 번 있다 —
 * (376 정정: 370 이 적은 "360개" 는 틀렸다 — `차 재검증` 이 들어간 모든 줄 372곳과 섞어 센 수였다.
 *  372~374 리뷰 L-3 이 세어 보였고 나도 셌다. 주석의 수도 기록이라 틀리면 다음 사람을 잘못된
 *  전제로 보낸다.)
 * 어느 가드도 이 번호를 보지 않았다. 과거 줄은 고치지 않는 규칙이므로 **맨 위 두 줄만** 본다.
 */
function recheckSequenceProblems(numbers) {
  if (numbers.length === 0) return ['재검증 줄을 한 개도 읽지 못했다 — ⑳-2 가 아무것도 보지 않는다(372)'];
  if (numbers.length < 2) return [];
  const max = Math.max(...numbers);
  const at = numbers.indexOf(max);
  if (numbers.lastIndexOf(max) !== at) return [`재검증 차수 ${max} 가 두 번 적혀 있다 — 새 줄의 차수는 직전+1 이어야 한다(370)`];
  const below = numbers[at + 1];
  // 372(369~371 리뷰 M-1): 전에는 `below === undefined` 면 **조용히 통과**했다 — 그래서 새 줄을
  //      **문서 맨 끝**에 붙이면 차수가 399 여도 아무 말이 없었다(리뷰가 심어 보였고 나도 재현했다).
  //      가장 큰 차수가 마지막 줄에 있다는 것은 **내림 블록 맨 위가 아니라는 뜻**이므로 신고한다.
  if (below === undefined) return [`가장 새 재검증 줄(${max}차)이 문서의 **마지막 재검증 줄**이다 — 새 줄은 내림 블록 **맨 위**에 와야 한다(372)`];
  if (below !== max - 1) return [`가장 새 재검증 줄이 ${max}차인데 그 아래 줄은 ${below}차다 — 새 줄은 직전+1(${below + 1}차)로 **내림 블록 맨 위**에 와야 한다(370)`];
  // 373(369~371 리뷰 L-1): 370·372 는 **최댓값과 그 아래 한 줄**만 봤다. 그래서 최댓값이 아닌 자리에
  //      같은 차수를 한 번 더 적어도 조용했다(리뷰가 심어 보였다). 전수 중복 검사는 **역사 줄의**
  //      **326 중복**을 건드리게 되므로(과거는 고치지 않는다) **최댓값 아래 창**만 본다 —
  //      지금 1씩 줄어드는 구간은 **48줄**(373→326)이라 창 10줄은 그 안에 넉넉히 들어간다.
  //      한계: 창보다 깊은 불규칙(326 중복·빠진 246·298~302·311·312·325)은 설계상 보지 않는다.
  const WINDOW = 10;
  for (let i = at; i < Math.min(at + WINDOW, numbers.length) - 1; i += 1) {
    const a = numbers[i];
    const b = numbers[i + 1];
    if (b === a) return [`재검증 차수 ${a} 가 잇따라 두 번 적혀 있다 — 새 줄의 차수는 직전+1 이어야 한다(373)`];
    if (b !== a - 1) return [`재검증 차수가 ${a} 다음에 ${b} 다 — 맨 위 ${WINDOW}줄은 1씩 줄어들어야 한다(373, 창보다 깊은 역사 줄은 보지 않는다)`];
  }
  return [];
}

/** 재검증 줄의 차수를 **적힌 순서대로**(새 것이 위) 모은다 */
function recheckNumbers(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} (\d{3,4})차 재검증\(/.exec(line);
    if (m) out.push(Number(m[1]));
  }
  return out;
}

/**
 * 가장 새 묶음 줄 (366). 372(369~371 리뷰 M-6): 전에는 이 안에서 `덫 N종` 을 긁고 따옴표 홀짝까지
 * 판정했는데, 370 이 짝짓기를 `pairTrapClaims` 로 옮긴 뒤로 **프로덕션은 그 결과를 쓰지 않았다** —
 * 남은 사용처가 셀프테스트 두 덫뿐이라, 그 덫들은 **프로덕션이 보지 않는 코드**를 지키고 있었다.
 * 줄만 돌려주고 판정은 `pairTrapClaims` 한 곳에서 한다(같은 논리가 두 군데 있던 것도 정리).
 */
function newestTrapClaims(text) {
  const lines = batchLines(text);
  if (lines.length === 0) return { no: null, line: '' };
  const newest = lines.reduce((a, b) => (b.no > a.no ? b : a), lines[0]);
  return { no: newest.no, line: newest.line };
}

/** 이 브랜치의 커밋 시각 표 — git 을 한 번만 부른다 */
function commitTimes() {
  // 356(352~354 리뷰 H-2): 전에는 `format-local` 이라 **돌리는 PC 의 시간대**로 읽었다 —
  // 기록의 시각은 KST 고정이므로 UTC 러너(client-ci 가 ubuntu-latest 다)에서 **194건 거짓 경보**가 났다.
  // `format` 은 커밋 자신이 들고 있는 오프셋(+0900)으로 찍으므로 어디서 돌려도 같은 값이 나온다.
  const r = spawnSync('git', ['log', '--format=%H %ad', '--date=format:%Y-%m-%d %H:%M'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) return null;
  const out = [];
  for (const line of (r.stdout || '').split('\n')) {
    const m = /^([0-9a-f]{40}) (\d{4})-(\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(line.trim());
    if (m) out.push({ h: m[1], y: Number(m[2]), md: m[3], hm: m[4] });
  }
  return out.length === 0 ? null : out;
}

/** 가장 최근 오너 브리핑 — 없으면 null (344 리뷰 H-1: 파일 이름을 박으면 다음 브리핑이 검사 밖이 된다) */
function newestBriefing() {
  const briefs = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^OWNER-BRIEFING-.*\.md$/.test(f)).sort();
  return briefs.length === 0 ? null : `docs/${briefs[briefs.length - 1]}`;
}

/**
 * 356(352~354 리뷰 L-3): 렌더되지 않는 곳의 표 행을 "있다" 고 세면 안 된다 —
 * `<!-- -->` 로 감싼 줄이나 코드 펜스 안의 예시를 세면, 문서에서 사라진 행이 가드를 통과한다.
 * 줄 수를 지키려 공백으로 바꾼다(소스 가드의 `scripts/lib/blank-comments.mjs` 와 같은 원칙).
 */
function hiddenBlanked(md) {
  // 361(리뷰 L-3): 세 구멍을 메웠다 — (가) 여는 펜스보다 **짧은** 줄로는 닫히지 않는다(네 겹 펜스 안의
  // 세 겹 줄이 토글을 뒤집어 예시 행이 살아남았다), (나) `~~~` 펜스도 본다, (다) HTML 주석은
  // **인라인 코드 바깥**에서만 짝짓는다(전에는 코드 조각 안의 `<!--` 가 뒤의 진짜 `-->` 와 짝지어
  // 가운데의 진짜 표 행을 지웠다). 닫히지 않은 주석은 **그대로 둔다** — 조용히 지우는 쪽이 더 위험하다.
  const out = [];
  let fence = null; // { ch, len }
  for (const line of md.split('\n')) {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (m) {
      const ch = m[1][0], len = m[1].length;
      if (fence === null) fence = { ch, len };
      else if (ch === fence.ch && len >= fence.len) fence = null;
      out.push('');
      continue;
    }
    out.push(fence === null ? line : '');
  }
  return blankHtmlComments(out.join('\n'));
}
/** 인라인 코드 바깥의 `<!-- … -->` 만 공백으로 (361) */
function blankHtmlComments(text) {
  const res = text.split('');
  let i = 0, codeLen = 0, start = -1;
  while (i < text.length) {
    const c = text[i];
    if (c === '\n') { codeLen = 0; i += 1; continue; } // 인라인 코드는 줄을 넘지 않는다
    // 363(360~362 리뷰 L-3): **주석 안에서는** 인라인 코드를 따라가지 않는다 — 주석 안에 백틱이
    // 홀수로 있으면 `codeLen` 이 열린 채 남아 뒤의 진짜 `-->` 를 못 알아봤다(머리말은 "닫히지 않은
    // 주석만 그대로 둔다" 고 적었는데 **닫힌 주석도** 안 지워졌다 — 설명과 동작이 달랐다).
    if (c === '`' && start < 0) {
      let n = 0;
      while (text[i + n] === '`') n += 1;
      if (codeLen === 0) codeLen = n;
      else if (n === codeLen) codeLen = 0;
      i += n;
      continue;
    }
    if (codeLen === 0 && start < 0 && text.startsWith('<!--', i)) { start = i; i += 4; continue; }
    if (codeLen === 0 && start >= 0 && text.startsWith('-->', i)) {
      for (let k = start; k < i + 3; k += 1) if (res[k] !== '\n') res[k] = ' ';
      start = -1;
      i += 3;
      continue;
    }
    i += 1;
  }
  return res.join('');
}

/** 표 첫 칸만 돌려준다 — 구분 줄·머리 줄은 건너뛴다 */
function firstCells(body) {
  const out = [];
  for (const line of body.split('\n')) {
    if (!/^\|/.test(line)) continue;
    const cells = line.split('|');
    if (cells.length < 3) continue;
    const first = cells[1];
    if (/^\s*:?-+:?\s*$/.test(first)) continue;
    out.push(first);
  }
  return out;
}

/** ⑯ 코어 잠금 문서 표의 경로 집합 — 절이 없으면 null (353) */
function lockDocPaths(text) {
  const sec = hiddenBlanked(text).split(/^## 보호 대상/m)[1];
  if (sec === undefined) return null;
  const out = new Set();
  for (const first of firstCells(sec.split(/^## /m)[0])) {
    // 표는 디렉터리를 `supabase/**` 로 적고 정본은 `supabase/` 로 적는다 — 꼬리 별표만 떼고 비교한다.
    for (const m of first.matchAll(/`([^`]+)`/g)) out.add(m[1].replace(/\*+$/, ''));
  }
  return out;
}

/** ⑯ 양방향 어긋남 (353) */
function lockDocProblems(text, real) {
  const listed = lockDocPaths(text);
  if (listed === null) return ['"## 보호 대상" 절이 없다 — 잠금 목록을 찾을 수 없다(검사 ⑯)'];
  const out = [];
  for (const p of real) {
    if (!listed.has(p)) out.push(`잠금 파일 \`${p}\` 가 표에 없다 — 이 문서만 본 세션은 "잠금이 아니다" 라고 믿는다(정본: scripts/core-lock.mjs)`);
  }
  for (const p of listed) {
    if (!real.includes(p)) out.push(`표의 \`${p}\` 는 정본(scripts/core-lock.mjs)에 없다 — 잠기지 않은 파일을 잠금으로 적었다`);
  }
  return out;
}

/** ⑰ 브리핑 §4 — 머리말 범위·열거된 묶음·한 줄로 덮는 행 (353) */
function section4Scope(briefText) {
  const sec = hiddenBlanked(briefText).split(/^## 4\./m)[1];
  if (sec === undefined) return null;
  const head = sec.split('\n')[0];
  // 356(리뷰 L-4): 세 자리만 보면 네 자리 묶음(1000~)의 앞 세 자리를 번호로 읽어 **거짓 경보**가 난다
  // (`| 1000·1001 |` → "묶음 100 이 범위 밖"). 같은 파일의 allBatchNos 는 347 리뷰 L-1 로 이미 고쳤다.
  const hm = head.match(/\((\d{3,4})~(\d{3,4})/);
  const listed = new Set();
  const catchAlls = [];
  const skippedCells = [];
  for (const first of firstCells(sec.split(/^## /m)[0])) {
    if (/나머지 전부/.test(first)) {
      // 356(리뷰 L-2): 전에는 마지막 것만 남겨 **앞쪽의 거짓 덮개가 조용히 묻혔다**
      const r = first.match(/(\d{3,4})~(\d{3,4})/);
      catchAlls.push(r ? { start: Number(r[1]), end: Number(r[2]) } : { start: null, end: null });
      continue;
    }
    // 361(리뷰 L-4): 전에는 첫 칸의 **모든** 3~4자리를 번호로 읽어 `1455분`·`412px`·`run 46083001984`
    // 같은 글에서 거짓 경보를 냈다. §4 의 첫 칸은 **묶음 번호 목록**(숫자와 ·~, 그리고 굵게 표시)이
    // 아니면 묶음을 적는 칸이 아니므로, 그 모양일 때만 센다. 모양이 아니면 그 칸은 건너뛴다(사람이 읽는다).
    const bare = first.replace(/\*\*/g, '').trim();
    // 363(리뷰 L-5): 붙임표 범위(`218-222`)도 묶음 목록이다 — 전에는 그 칸을 통째로 건너뛰어
    // 그 번호들이 **검사 밖**이 됐다(조용한 거짓 통과). 건너뛴 칸 수는 호출부가 찍는다.
    if (!/^[\d·~,\-\s]+$/.test(bare)) { skippedCells.push(bare.slice(0, 20)); continue; }
    let rest = bare;
    for (const m of bare.matchAll(/(\d{3,4})[~\-](\d{3,4})/g)) {
      const a = Number(m[1]), b = Number(m[2]);
      if (a < 2000 && b < 2000) for (let i = a; i <= b; i++) listed.add(i);
    }
    rest = rest.replace(/(\d{3,4})[~\-](\d{3,4})/g, ' ');
    for (const m of rest.matchAll(/\d{3,4}/g)) {
      const n = Number(m[0]);
      if (n < 2000) listed.add(n); // 2000 이상은 묶음이 아니라 연도다(allBatchNos 와 같은 경계)
    }
  }
  return { head: hm ? { start: Number(hm[1]), end: Number(hm[2]) } : null, listed, catchAll: catchAlls[0] ?? null, catchAlls, skippedCells };
}

/**
 * ⑰ 어긋남 — batchNos 는 로드맵의 실제 묶음 번호 (353)
 *
 * **보지 않는 것**(356, 352~354 리뷰 M-5): 덮개 행이 있는 동안 이 검사는 완전성을 재지 않는다 —
 * 하는 일은 (가) 덮개 범위 == 머리말 범위, (나) **명시로 적힌** 번호가 범위 안이고 로드맵에 있는가,
 * 둘뿐이다. 그래서 "§4 가 덮지 않는 묶음 0" 은 참이지만 **동어반복**이다. 349 가 331·332·334 를
 * "내부" 로 잘못 분류한 종류(≈100개가 한 줄 아래로 들어가는 것)는 **사람만 잡는다** — 분류의
 * 참거짓은 기계가 셀 수 있는 집합이 아니기 때문이다(352 가 받아들인 경계선).
 */
function section4Problems(briefText, batchNos) {
  const sc = section4Scope(briefText);
  if (sc === null) return ['"## 4." 절이 없다 — 지점이 보는 변화 표를 찾을 수 없다(검사 ⑰)'];
  if (sc.head === null) return ['§4 머리말에 "(NNN~MMM" 범위가 없다 — 범위를 적지 않으면 표의 완전함을 셀 수 없다(검사 ⑰)'];
  const out = [];
  const { start, end } = sc.head;
  const real = new Set(batchNos);
  for (const n of [...sc.listed].sort((a, b) => a - b)) {
    if (n < start || n > end) out.push(`§4 표에 묶음 ${n} 이 적혀 있는데 머리말 범위(${start}~${end}) 밖이다`);
    else if (!real.has(n)) out.push(`§4 표의 묶음 ${n} 은 로드맵에 없다 — 없는 묶음의 변화를 적었다`);
  }
  if (sc.catchAlls.length > 1) {
    out.push(`§4 에 "나머지 전부" 행이 ${sc.catchAlls.length}개다 — 어느 것이 덮는지 알 수 없다(하나만 두세요)`);
  }
  if (sc.catchAll !== null) {
    if (sc.catchAll.start !== start || sc.catchAll.end !== end) {
      const r = sc.catchAll.start === null ? '범위 없음' : `${sc.catchAll.start}~${sc.catchAll.end}`;
      out.push(`§4 의 "나머지 전부" 행이 적은 범위(${r})가 머리말(${start}~${end})과 다르다 — 머리말만 올리면 그 행이 덮는 범위가 조용히 뒤처진다`);
    }
  } else {
    const miss = [...real].filter(n => n >= start && n <= end && !sc.listed.has(n)).sort((a, b) => a - b);
    if (miss.length > 0) {
      out.push(`§4 머리말은 ${start}~${end} 인데 표가 덮지 않는 묶음이 ${miss.length}개다(${miss.slice(0, 8).join('·')}${miss.length > 8 ? '…' : ''}) — 한 줄로 덮는 행("위 행에 없는 나머지 전부")을 두거나 열거를 채우세요`);
    }
  }
  return out;
}

/** gate-light 가 돌리는 가드의 npm 이름 — 스크립트 파일 이름으로 package.json 을 거슬러 찾는다 */
function gateGuardNames(gateSrc, scripts) {
  const files = [...new Set([...gateSrc.matchAll(/(check-[a-z0-9-]+)\.mjs/g)].map(m => m[1]))];
  const out = [];
  for (const f of files) {
    const name = Object.keys(scripts).find(k => k.startsWith('check:') && scripts[k].includes(`${f}.mjs`));
    if (name) out.push(name);
  }
  return out.sort();
}
/** 브리핑 §5 에 빠진 가드 이름 */
function missingGuardRows(briefText, gateSrc, scripts) {
  // 384(378~380 리뷰 L-1): 주석으로 감싼 행은 **오너에게 보이지 않는다** — 숨긴 표를 "있다" 고
  //      읽으면 §5 전체를 주석으로 덮어도 ⑭ 가 조용하다(리뷰가 변이로 재현). 코드 펜스의 예시
  //      행도 같은 이유로 비운다. ⑰ 이 356 리뷰 L-3 에서 이미 그렇게 한다.
  const sec = hiddenBlanked(briefText).split(/^## 5\./m)[1];
  // 347(리뷰 L-5): 전에는 이 문장을 **가드 이름 자리**에 끼워 넣어 "npm run 브리핑에 …" 로 깨졌다.
  // 호출부가 구분할 수 있게 표시를 붙여 돌려준다.
  if (sec === undefined) return ['!없는 절'];
  const body = sec.split(/^## /m)[0];
  const listed = new Set([...body.matchAll(/npm run (check:[a-z0-9-]+)/g)].map(m => m[1]));
  return gateGuardNames(gateSrc, scripts).filter(g => !listed.has(g));
}

/** 글에서 "테스트 exe … MM-DD HH:MM/HH:MM" 주장을 모은다 (341) */
function exeTimeClaims(text) {
  const out = [];
  // 344(리뷰 M-1): 날짜를 **필수**로 요구해 `테스트 exe 19:56/19:57` 꼴을 놓쳤다(세션 시작 문서에 낡은 자리 1건).
  // 날짜는 있으면 보고, 없으면 시각만 본다. "당시" 가 끼어 날짜와 시각이 떨어진 꼴도 같은 길로 들어온다.
  for (const m of text.matchAll(/테스트 exe[^\n,]{0,60}?(?:(\d{2})-(\d{2})[^\n]{0,8}?)?\*{0,2}(\d{2}):(\d{2})\*{0,2}\s*\/\s*\*{0,2}(\d{2}):(\d{2})/g)) {
    // 347(리뷰 H-1): 344 가 "적중 글귀 안의 당시" 를, 이어서 내가 "시각 앞 24자의 당시" 를 면제로 넣었는데
    // 둘 다 구분력이 없었다 — 복제 실험에서 "11-25 당시 것이 아니라 지금 01:06/01:07" 같은 줄이 통과했다.
    // 과거 표시는 294 가 검증한 `markedPast` 하나만 쓴다: **"테스트 exe" 앞**에 "당시" 가 있을 때만 과거다.
    // 문서가 과거임을 먼저 밝히게 하는 쪽이 가드가 지킬 수 있는 모양이다.
    if (markedPast(text, m.index)) continue;
    // 347(리뷰 L-6): 다른 수집기에는 다 있는 인용 면제가 ⑮ 에만 없었다 — 가드가 찾아낸 옛 문구를
    // 그대로 적은 자리를 낡은 주장으로 읽지 않는다(309 가 서버 테스트 수에서 겪은 것과 같다).
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    if ((text.slice(lineStart, m.index).match(/"/g) || []).length % 2 === 1) continue;
    out.push({ md: m[1] ? `${m[1]}-${m[2]}` : null, branch: `${m[3]}:${m[4]}`, admin: `${m[5]}:${m[6]}`, raw: m[0].slice(-28) });
  }
  return out;
}
/** 어떤 시각을 **서울 기준** MM-DD/HH:MM 으로 (356) */
function seoulStamp(date) {
  // 356(352~354 리뷰 H-2 와 같은 결함): 전에는 `getHours()` 로 **돌리는 PC 의 지역시각**을 읽었다.
  // 기록의 시각은 KST 고정이라 UTC 러너·다른 시간대 PC 에서 9시간 어긋난 거짓 경보가 났다
  // (TZ=UTC 로 재현: exe 시각 주장 2건이 "낡았다" 로 신고됐다). 시간대를 못 박는다.
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const g = t => parts.find(x => x.type === t).value;
  return { md: `${g('month')}-${g('day')}`, hm: `${g('hour')}:${g('minute')}` };
}
/** 실제 asar 수정 시각 — 없으면 null */
function asarStamp(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  return seoulStamp(fs.statSync(full).mtime);
}

// ⑨ **"서버 테스트 N개" 는 러너가 세는 수와 같아야 한다** (309)
//
// 왜: 복귀 안내·GAP 표가 이 수를 적는데 302·305 에서 25 → 35 → 45 로 늘었고 안내는 25 에 멈춰 있었다.
//     `test(` 를 세는 방식으로는 맞출 수 없다(반복으로 만드는 덫 테스트가 있다) — **러너를 실제로 돌려** 센다.
//     주장이 없는 저장소에서는 돌리지 않는다(검사가 느려질 이유가 없다).
function serverTestClaims(text, rel) {
  const out = [];
  // 340: 324 가 넓힌 뒤에도 "node 내장 러너 **35건**"(테스트라는 말이 없는 모양)이 남아 GAP 0절이
  //      실측 47 과 어긋난 채 **같은 문서의 Q-3 칸과 모순**이었다. 이제 '러너' 뒤에 바로 수가 와도 센다.
  // 324(321~323 리뷰 M-2): 붙어 있는 "서버 테스트 N개" 만 보던 탓에 "node 내장 러너 테스트 **45개**"·
  // "서버 테스트 도입(당시 25개, **지금은 45개**)" 두 줄이 실측 47 과 어긋난 채 남아 있었다.
  for (const m of text.matchAll(/서버(?: 자동)? 테스트 (\d+)(?:개|건)|러너(?: 테스트)? \*{0,2}(\d+)\*{0,2}\s*(?:개|건)|지금은 \*{0,2}(\d+)\*{0,2}개\)/g)) {
    if (markedPast(text, m.index)) continue;
    // 309: **인용문은 주장이 아니다** — "첫 실행에서 \"서버 자동 테스트 0건\" 을 잡았다" 처럼
    // 가드가 찾아낸 옛 문구를 그대로 적은 자리를 처음엔 낡은 주장으로 읽었다(거짓 경보 2건).
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    const before = text.slice(lineStart, m.index);
    if ((before.match(/"/g) || []).length % 2 === 1) continue;
    out.push({ rel, raw: m[0], n: Number(m[1] ?? m[2] ?? m[3]) });
  }
  return out;
}
{
  const claims = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    claims.push(...serverTestClaims(read(rel), rel));
  }
  // 372(리뷰 L-7): 전에는 **루프 안 대입**이었다 — 문서별로 claims 를 초기화하는 리팩터 한 번에
  //      조용히 틀려지는 모양이다. 루프 **뒤에 한 번** 센다.
  familyCounts.서버테스트 = claims.length;
  if (claims.length > 0) {
    const r = spawnSync(process.execPath, ['scripts/run-server-tests.mjs'], { cwd: ROOT, encoding: 'utf8' });
    const m = `${r.stdout || ''}${r.stderr || ''}`.match(/^# pass (\d+)/m) || `${r.stdout || ''}`.match(/pass (\d+)/);
    if (!m) {
      problems.push('서버 테스트 수를 세지 못했다 — scripts/run-server-tests.mjs 출력에서 pass 수를 찾을 수 없다');
    } else {
      const live = Number(m[1]);
      for (const c of claims) {
        if (c.n !== live) problems.push(`${c.rel}: "${c.raw}" 가 낡았다 — 지금은 ${live}개(npm run test:server)`);
      }
    }
  }
}

// ⑩ **"단추 N개·입력칸 M개" 는 장식 UI 가드가 세는 수와 같아야 한다** (317, 312~315 리뷰 L-9)
//
// 왜: 314 가 적은 `단추 721개·입력칸 239개` 는 **주석 안의 태그를 세고 있었다**(316 에서 717·238 로,
//     317 에서 태그 탐색을 고쳐 717·235 로 바뀌었다). 어떤 가드도 이 수를 보지 않아 두 묶음을 지나 틀린
//     채였다 — 이제 가드를 돌려 센 수와 맞춘다(주장이 없으면 돌리지 않는다).
{
  const claims = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = read(rel);
    familyCounts.장식UI += [...text.matchAll(/단추 (\d+)개·입력칸 (\d+)개/g)].length;
    for (const m of text.matchAll(/단추 (\d+)개·입력칸 (\d+)개/g)) {
      if (markedPast(text, m.index)) continue;
      claims.push({ rel, raw: m[0], buttons: Number(m[1]), inputs: Number(m[2]) });
    }
  }
  if (claims.length > 0) {
    const r = spawnSync(process.execPath, ['scripts/check-decorative.mjs'], { cwd: ROOT, encoding: 'utf8' });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const m = out.match(/단추 (\d+)개·입력칸 (\d+)개/);
    if (!m) {
      problems.push('장식 UI 가드의 출력에서 단추·입력칸 수를 찾지 못했다 — npm run check:decorative 를 먼저 보세요');
    } else {
      const [, b, i] = m;
      for (const c of claims) {
        if (c.buttons !== Number(b) || c.inputs !== Number(i)) {
          problems.push(`${c.rel}: "${c.raw}" 가 낡았다 — 지금은 단추 ${b}개·입력칸 ${i}개(npm run check:decorative)`);
        }
      }
    }
  }
}

// ⑪ **"면제 N개"·"남은 N칸/자리" 는 그 가드가 세는 수와 같아야 한다** (321, 318~320 리뷰 H-2)
//
// 왜: ② 는 `N칸 중 M칸` **두 수만** 봤다. 그래서 거기서 파생되는 "남은 K칸" 은 검사 밖이었고,
//     319·320 이 네 칸을 덮은 뒤에도 오너가 읽는 문서 셋이 **"남은 5칸은 승인·서버 선행"** 이라고
//     적고 있었다 — 승인 결정 문서가 이미 끝난 일을 기다리라고 말한 셈이다. 같은 가드 구멍으로
//     지난 두 리뷰의 HIGH 와 같은 종류가 또 통과했다. 파생 수도 함께 센다.
//     주의 둘: ① 같은 말이 **다른 가드**에도 쓰인다(화면 칸 / 창 자리) — 앞 글을 보고 가드를 고른다.
//     ② 파생 수는 **기준 문구("N칸 중 M칸")의 '당시' 표시를 물려받는다** — 그 기준이 과거로 표시돼
//     있으면 파생 수도 과거다(아니면 276~277 당시 기록이 거짓 실패가 된다).
{
  const claims = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    claims.push(...exemptionClaims(read(rel), rel));
  }
  familyCounts.면제 = claims.length;
  // 372(리뷰 H-2): ⑪ 은 주장 수를 **찍지도 않았다** — 무엇을 봤는지 말하지 않으면 조용히 잠든다(364)
  if (!process.argv.includes('--selftest')) {
    const byGuard = claims.reduce((acc, c) => { acc[c.guard.key] = (acc[c.guard.key] || 0) + 1; return acc; }, {});
    console.log(`[check-docs-claims] ⑪ 면제·남은 수 주장 ${claims.length}개 — ${Object.entries(byGuard).map(([k, v]) => `${k} ${v}`).join(' · ') || '(없음)'}`);
  }
  const counted = new Map();
  for (const c of claims) {
    if (!counted.has(c.guard.key)) {
      const r = spawnSync(process.execPath, [c.guard.script], { cwd: ROOT, encoding: 'utf8' });
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      const m = out.match(/사유를 적어 둔 (\d+)개/);
      counted.set(c.guard.key, m ? Number(m[1]) : null);
    }
    const now = counted.get(c.guard.key);
    if (now === null) {
      problems.push(`${c.guard.label} 출력에서 면제 수를 찾지 못했다 — 그 명령을 먼저 보세요`);
    } else if (c.n !== now) {
      problems.push(`${c.rel}: "${c.raw}" 가 낡았다 — 지금 면제는 ${now}개(${c.guard.label})`);
    }
  }
}

// ⑪-2 **"창 자리 N개 중 M자리" 도 창 가드가 세는 수와 같아야 한다** (324, 321~323 리뷰 M-5)
//
// 왜: H-2 가 세운 문제는 "파생 수를 아무 가드도 보지 않는다" 였는데 321 이 막은 것은 `남은 N개` 뿐이었다.
//     ② 는 `N칸 중 M칸` 모양만 보므로 `56개 중 53자리` 는 그대로 검사 밖이었고(리뷰가 51자리로
//     바꿔 심어도 통과하는 것을 확인했다), 그 수는 오너 브리핑 가드 표와 상태 문서 양쪽에 적혀 있다.
{
  const docs = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = read(rel);
    docs.push({ rel, text, claims: modalSlotClaims(text, rel) });
  }
  // 369(리뷰 M-12): 전에는 주장을 **따로 쌓았다** — 그 한 줄을 지우면 대조가 0개가 되고 조용했다.
  //      docs 에서 파생시키면 지울 줄이 없다(변이 표적을 가드로 막기보다 **구조로 없앤다**).
  const claims = docs.flatMap(d => d.claims);
  // 369(리뷰 H-1·M-3): 주장이 0개면 통과가 아니다 — 모양을 바꿔 가드를 끄는 길을 닫는다
  problems.push(...slotFloorProblems(docs));
  // 368: 과거 서술은 대조하지 않지만 **몇 개인지 찍는다**. 369: 주제 밖·인용도 종류별로 찍는다
  const now = nowSlotClaims(claims);
  const past = pastSlotClaims(claims);
  const skipped = skippedSlotClaims(claims);
  let compared = 0;
  if (!process.argv.includes("--selftest")) {
    console.log(`[check-docs-claims] ⑪-2 창 자리 주장 ${now.length}개 대조 · 과거 서술 ${past.length}개 · 주제 밖/인용 ${skipped.length}개 지나침${past.concat(skipped).length > 0 ? ` (${past.concat(skipped).map(c => `${c.rel}: ${c.raw}[${c.kind}]`).join(", ")})` : ""}`);
  }
  if (now.length > 0) {
    const r = spawnSync(process.execPath, ['scripts/check-modal-a11y.mjs'], { cwd: ROOT, encoding: 'utf8' });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const m = out.match(/창 자리 (\d+)개 중 게이트가 여는 것 (\d+)자리/);
    if (!m) {
      problems.push('창 접근성 가드의 출력에서 창 자리 수를 찾지 못했다 — npm run check:modal-a11y 를 먼저 보세요');
    } else {
      for (const c of now) {
        compared += 1;
        if (c.total !== Number(m[1]) || c.covered !== Number(m[2])) {
          problems.push(`${c.rel}: "${c.raw}" 가 낡았다 — 지금은 ${m[1]}개 중 ${m[2]}자리(npm run check:modal-a11y)`);
        }
      }
    }
  }
  // 369(리뷰 M-10): 이 줄이 `if (now.length > 0)` **안**에 있을 때는 블록째 끄면 조용했다 —
  //      바닥 검사가 "지금 주장 1개 이상" 을 보장하므로 **밖에서** 센 수를 대조한다.
  problems.push(...comparedCountProblems(now.length, compared));
}

// ⑫ **"outbox N/N" 은 그 테스트가 세는 수와 같아야 한다** (321, 318~320 리뷰 M-6)
//
// 왜: 재개 절차 문서가 `npm run test:outbox  # 9/9` 라고 적고 있었는데 실측은 **12/12** 였다.
//     다음 세션이 처음 읽는 문서라 "뭔가 바뀌었나" 로 오해할 자리고, 어떤 가드도 이 수를 보지 않았다.
{
  const claims = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    claims.push(...outboxClaims(read(rel), rel));
  }
  familyCounts.outbox = claims.length; // 372(리뷰 L-7): 루프 뒤에 한 번
  if (claims.length > 0) {
    const r = spawnSync(process.execPath, ['scripts/test-nas-outbox.mjs'], { cwd: ROOT, encoding: 'utf8' });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const m = out.match(/(\d+)\/(\d+)/);
    if (!m) {
      problems.push('NAS 아웃박스 테스트 출력에서 개수를 찾지 못했다 — npm run test:outbox 를 먼저 보세요');
    } else {
      for (const c of claims) {
        if (c.n !== Number(m[2])) {
          problems.push(`${c.rel}: "${c.raw}" 가 낡았다 — 지금은 ${m[1]}/${m[2]}(npm run test:outbox)`);
        }
      }
    }
  }
}

// ⑤-2 "지금 상태" 문서에 버전 마커가 하나도 없으면 ⑤ 의 버전 검사가 비어 있다 (291, 리뷰 M-5)
{
  const STATUS = 'docs/MASTER-DEVELOPMENT-STATUS.md';
  if (fs.existsSync(path.join(ROOT, STATUS)) && !/\(package\.json\)/.test(read(STATUS))) {
    problems.push(`${STATUS}: 코드 버전을 "vX.Y.Z(package.json)" 형태로 적은 자리가 없다 — 그러면 버전 검사가 아무것도 보지 않는다`);
  }
}

// ㉗ 리뷰 반영 수의 합 (389, 384~387 리뷰 M-4)
{
  let claims389 = 0;
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const found = reviewSumProblems(rel, hiddenBlanked(read(rel)), read(ROADMAP));
    claims389 += found.length;
    for (const p of found) problems.push(p);
  }
  // 421(리뷰 H-4): 세는 정규식도 " 분" 만 보고 있었다 — 지금 꼴("A~B 리뷰(HIGH …)")을 함께 센다.
  //      그리고 **로드맵에서** 읽은 선언 수를 따로 찍는다: 전에는 다른 문서에서 온 26개에 가려
  //      "로드맵 선언 1개" 라는 사실이 보이지 않았다(조용한 잠을 드러내는 규칙, 414 ⑩).
  const DECL_COUNT = /(?:분|리뷰)\*{0,2}\s*\(\s*HIGH \d+/g;
  const totals389 = CURRENT_DOCS.filter(r => fs.existsSync(path.join(ROOT, r))).reduce((n, r) => n + (read(r).match(DECL_COUNT) || []).length, 0);
  const declRoadmap = (read(ROADMAP).match(DECL_COUNT) || []).length;
  // 428(420~425 리뷰 M-4): ㉗-2 가 **로드맵만** 보고 있었다 — 자기 머리말이 동기로 든 브리핑 §1
  //      주장이 사정거리 밖이었다. 지금 상태 문서까지 본다. 수는 리뷰 기록 머리말에서 모은다.
  const reviewCounts = new Map();
  const reviewMaps = new Map(); // 450: 범위 → 반영 지도의 항목 이름
  for (const f of fs.readdirSync(path.join(ROOT, 'docs')).filter(x => /^REVIEW-.*\.md$/.test(x))) {
    const head = read(`docs/${f}`).split(/\r?\n/)[0];
    const r = /^#\s*(\d{2,4})\s*[~-]\s*(\d{2,4})/.exec(head);
    const c = /\(\s*HIGH (\d+)[·,]\s*MED (\d+)[·,]\s*LOW (\d+)\s*\)/.exec(head);
    if (r && c) reviewCounts.set(`${Number(r[1])}~${Number(r[2])}`, { H: Number(c[1]), M: Number(c[2]), L: Number(c[3]) });
    if (r) {
      const codes = reviewMapCodes(read(`docs/${f}`).slice(0, 4000));
      if (codes) reviewMaps.set(`${Number(r[1])}~${Number(r[2])}`, codes);
    }
  }
  const items27 = [];
  let seen27 = 0, skip27 = 0, docs27 = 0, lines27 = 0, noDecl27 = 0, checked27 = 0, reported27 = 0, mapChecked27 = 0;
  // 436(리뷰 H-1): 문서마다 쓸 바닥을 **한 벌로 먼저 만든다** — 아래 loop 와 그 뒤의 배선 확인이
  //      **같은 값**을 보므로, 바닥을 되돌리는 변이가 조용히 지나가지 못한다.
  const floors27 = [ROADMAP, ...CURRENT_DOCS].map(rel => [rel, reviewFloorFor(rel)]);
  for (const [rel, floor27] of floors27) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = read(rel);
    docs27 += 1;
    seen27 += (text.match(/전부 반영/g) || []).length;
    // 436(리뷰 H-1): 바닥은 **로드맵 줄에만** — 상태 문서는 번호가 없어 전부 면제되고 있었다.
    const found = reviewItemListProblems(rel, text, reviewCounts, floor27, reviewMaps);
    skip27 += found.skipped ?? 0;
    lines27 += found.lines ?? 0;
    noDecl27 += found.noDecl ?? 0;
    checked27 += found.checked ?? 0;
    reported27 += found.reported ?? 0;
    mapChecked27 += found.mapChecked ?? 0;
    items27.push(...found);
  }
  for (const p of items27) problems.push(p);
  // 428(리뷰 M-5): ㉗-2 가 **무엇을 보았는지** 찍지 않았다 — 읽은 "전부 반영" 자리와 **건너뛴**
  //      자리(과거 줄·수를 셀 수 없는 자리)를 함께 찍어, 조용한 구간이 로그에 드러나게 한다.
  // 436(리뷰 M-1): 출현 횟수와 줄 사건 수를 섞어 찍어 "122 중 32" 로 읽혔다 — **같은 단위(줄)**로
  //      넷을 찍는다(대조한 줄 + 선언 없는 줄 + 건너뛴 줄 = 전부 반영 줄). 출현 수는 따로 적는다.
  console.log(`[check-docs-claims] ㉗ 리뷰 반영 수 선언 ${totals389}개(그중 로드맵 ${declRoadmap}개) — 부분의 합 대조(어긋남 ${claims389}건) · ㉗-2 문서 ${docs27}개: "전부 반영" 줄 ${lines27}개 = **대조 ${checked27}** + 신고 ${reported27} + 선언 없음 ${noDecl27} + 건너뜀 ${skip27}(출현 ${seen27}회) · 리뷰 기록에서 모은 수 ${reviewCounts.size}개 · 반영 지도 ${reviewMaps.size}개(겨룬 줄 ${mapChecked27}) · 열거 대조(어긋남 ${items27.length}건)`);
  if (lines27 !== checked27 + reported27 + noDecl27 + skip27) problems.push(`㉗-2 의 줄 셈이 맞지 않는다 — 줄 ${lines27} ≠ 대조 ${checked27} + 신고 ${reported27} + 선언 없음 ${noDecl27} + 건너뜀 ${skip27}(436)`);
  // 450(변이 M2): 호출부가 지도를 넘기지 않아도 로그는 "지도 3개" 를 찍어 조용했다 —
  //      **대조한 줄 수**를 세어, 지도가 있는데 한 줄도 겨루지 않았으면 신고한다(389 의 선).
  // 450(변이 M3): 수집을 끄면 "지도 0개" 만 찍고 조용했다 — **문서에 지도가 몇 개 적혀 있는지**
  //      따로 세어 맞춘다(세는 쪽과 읽는 쪽이 어긋나면 그것이 결함이다).
  const mapDocs27 = fs.readdirSync(path.join(ROOT, "docs")).filter(x => /^REVIEW-.*\.md$/.test(x))
    .filter(x => read(`docs/${x}`).slice(0, 4000).includes("**반영 지도**")).length;
  if (mapDocs27 !== reviewMaps.size) problems.push(`㉗-2 가 반영 지도를 적은 리뷰 기록 ${mapDocs27}개 중 ${reviewMaps.size}개만 읽었다 — 지도 수집이 끊겼다(450)`);
  if (reviewMaps.size > 0 && mapChecked27 === 0) problems.push(`㉗-2 가 반영 지도 ${reviewMaps.size}개를 모았는데 **한 줄도 겨루지 않았다** — 배선이 끊겼다(450, 변이 M2 가 조용했던 자리)`);
  if (checked27 === 0) problems.push(`㉗-2 가 열거를 대조한 줄이 **0개**다 — 읽기만 하고 아무것도 겨루지 않는다(436, 리뷰 M-1)`);
  // 436(리뷰 H-1): **배선 확인** — 상태 문서에 바닥이 남아 있으면 그 문서의 "전부 반영" 이 전부
  //      조용해진다(428 이 "문서 6개를 본다" 고 적고도 집행되지 않던 그 자리). 값으로 확인한다.
  for (const [rel, floor27] of floors27) {
    if (rel !== ROADMAP && floor27 !== 0) problems.push(`㉗-2 가 상태 문서 ${rel} 에 바닥 ${floor27} 을 쓰고 있다 — 그 문서의 "전부 반영" 은 번호가 없어 전부 면제된다(436, 427~430 리뷰 H-1)`);
  }
  if (seen27 === 0) problems.push(`지금 상태 문서·로드맵에 "전부 반영" 자리가 없다 — ㉗-2 가 아무것도 보지 않는다(428)`);
  // 428(d): 배선을 **로드맵 하나로 줄여도** 조용했다(리뷰 M-5 와 같은 부류) — 본 문서 수를 지킨다.
  if (docs27 < 2) problems.push(`㉗-2 가 문서 ${docs27}개만 보았다 — 로드맵과 지금 상태 문서를 함께 보아야 한다(브리핑 §1 의 "전부 반영" 이 이 검사의 동기다, 428)`);
  if (reviewCounts.size === 0) problems.push(`docs/REVIEW-*.md 머리말에서 (HIGH h·MED m·LOW l) 을 한 개도 읽지 못했다 — ㉗-2 가 괄호 없는 "전부 반영" 을 셀 수 없다(428)`);
  if (totals389 === 0) problems.push(`지금 상태 문서에 "A~B 분(HIGH h·MED m·LOW l)" 선언이 없다 — ㉗ 가 아무것도 대조하지 않는다(389)`);
}

// ㉙ 게시 자산 뒤의 앱 소스 커밋 수 (429, 420~425 리뷰 H-4)
{
  const PRE = 'docs/RELEASE-v1.0.64-PUBLISH-PREFLIGHT.md';
  if (fs.existsSync(path.join(ROOT, PRE))) {
    const text = read(PRE);
    // 437(리뷰 M-3): **날짜와 시각을 둘 다 문서에서** 읽는다(다시 빌드하면 날짜가 바뀐다 —
    //      431 은 날짜를 상수로 두어, 그날 게이트가 영문 모를 신고로 멈출 자리였다).
    const when = /자산 빌드\(\*{0,2}(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(text);
    const since = when ? assetSinceIso(when[1], when[2], when[3], when[4]) : null;
    const logAt = tz => {
      if (!since) return null;
      const r = spawnSync('git', ['log', `--since=${since}`, '--format=%H%x09%s', '--', ...ASSET_PATHS],
        { cwd: ROOT, encoding: 'utf8', env: { ...process.env, TZ: tz } });
      if (r.status !== 0) return null;
      return r.stdout.split('\n').filter(Boolean).map(l => { const [hash, ...rest] = l.split('\t'); return { hash, subject: rest.join('\t') }; });
    };
    // 431: 같은 값을 **두 시간대에서** 돌려 창이 기계에 따라 흔들리지 않음을 확인한다(CI 거짓 신고의 원인).
    const kst = logAt('Asia/Seoul');
    const utc = logAt('UTC');
    for (const p of assetPathProblems(ASSET_PATHS)) problems.push(p);
    if (since) for (const p of assetSinceProblems(since)) problems.push(p);
    // 437(리뷰 M-3): **배선도 값으로** — 호출부가 문서의 날짜를 쓰지 않으면(상수로 굳히면) 창이
    //      조용히 다른 날을 본다. 변이 M3 에서 실제로 조용했던 자리다.
    if (when && since && !String(since).startsWith(when[1])) {
      problems.push(`㉙ 의 창이 문서가 적은 날짜(${when[1]})를 쓰지 않는다 — 지금 --since 는 ${since} 다(437)`);
    }
    for (const p of assetTzProblems(utc, kst)) problems.push(p);
    console.log(`[check-docs-claims] ㉙-2 시간대 교차 — UTC ${utc === null ? '건너뜀' : utc.length + '개'} · KST ${kst === null ? '건너뜀' : kst.length + '개'}(--since ${since ?? '읽지 못함'}, 431)`);
    const found = assetSourceProblems(PRE, text, () => kst);
    for (const p of found) problems.push(p);
    if (found.print) console.log(`[check-docs-claims] ${found.print}`);
  }
}

// ㉔ 리뷰 기록·지금 상태 문서의 반영 칸이 가리키는 묶음 (387, 381~383 리뷰 M-5)
{
  const road387 = read(ROADMAP);
  const newest387 = Math.max(...allBatchNos(road387));
  const docs387 = [...CURRENT_DOCS, ...fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^REVIEW-.*\.md$/.test(f)).sort().slice(-3).map(f => `docs/${f}`)];
  let seen387 = 0;
  const claimed387 = new Set();
  for (const rel of docs387) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const found = reflectBatchProblems(rel, hiddenBlanked(read(rel)), newest387, claimed387);
    seen387 += 1;
    for (const p of found) problems.push(p);
  }
  console.log(`[check-docs-claims] ㉔ 열린 상태가 가리키는 묶음 — 문서 ${seen387}개 · 주장 ${claimed387.size}개(가장 새 묶음 ${newest387})`);
  if (seen387 === 0) problems.push(`㉔ 가 반영 칸을 읽을 문서를 하나도 찾지 못했다 — 배선이 끊겼다(387)`);
  // 389(리뷰 H-2): **주장 0개**는 통과가 아니다 — 387 당시 실제로 0개였는데 로그가 "문서 8개" 만
  //      찍어 그 사실이 보이지 않았다. 리뷰 기록이 하나라도 있으면 열린 항목이 있거나 "전부 반영" 이
  //      적혀 있어야 하고, 둘 다 아니면 ㉔ 가 아무것도 대조하지 않는다는 뜻이다.
  if (claimed387.size === 0) {
    const anyDone = docs387.some(rel => fs.existsSync(path.join(ROOT, rel)) && /반영 완료|전부 반영/.test(read(rel)));
    if (!anyDone) problems.push(`㉔ 가 열린 상태 주장을 한 개도 찾지 못했다 — 리뷰 기록에 "반영 완료" 도 열린 항목도 없다(389)`);
    // 396(리뷰 M-1): 바닥이 **글자 하나**("반영 완료")로 충족되는 것을 숨기지 않는다 — 그때
    //      이 검사는 아무것도 대조하지 않고 있다는 사실을 눈에 띄게 찍는다.
    else console.log('[check-docs-claims] ㉔ 대조한 주장 0개 — 지금 이 검사는 아무것도 보고 있지 않다(리뷰 기록이 "반영 완료" 로 적혀 있어 통과)');
  }
}

// ㉚ 리뷰 기록 머리말의 열린 항목 ↔ 묶음 줄의 반영 목록 (434, 420~425 리뷰 L-9)
{
  const road434 = read(ROADMAP);
  const files434 = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /^REVIEW-\d+-\d+.*\.md$/.test(f)).sort();
  let docs434 = 0, openAll = 0, citedAll = 0;
  for (const f of files434) {
    const rel = `docs/${f}`;
    const found = openItemProblems(rel, hiddenBlanked(read(rel)), road434);
    docs434 += 1;
    openAll += found.open.length;
    citedAll += found.cited ?? 0;
    for (const p of found) problems.push(p);
  }
  console.log(`[check-docs-claims] ㉚ 리뷰 기록 ${docs434}개의 머리말 — 열린 항목 ${openAll}개를 묶음 줄의 반영 목록과 대조 · 인용으로 본 언급 ${citedAll}자리(리뷰 범위 끝보다 앞선 묶음 — 458)${openAll === 0 ? ' (열린 항목이 없어 지금은 겨룰 것이 없다 — 찍기)' : ''}`);
  if (docs434 === 0) problems.push(`㉚ 가 리뷰 기록을 하나도 찾지 못했다 — 배선이 끊겼다(434)`);
}

// ㉕ `재검증 N차` 주장 ↔ 로드맵의 실제 차수 (387, 381~383 리뷰 M-6)
//
// 왜: 383 이 **같은 문장의 누계**는 보게 고쳤는데 **옆 숫자**(`재검증 384차까지`)는 그대로였다 —
//     `999차` 로 바꿔도 조용했다. 가드는 그 수를 이미 **찍고 있다**(⑳-2) — 대조만 안 했다.
{
  const rn387 = recheckNumbers(read(ROADMAP));
  const live387 = rn387.length > 0 ? Math.max(...rn387) : null;
  let claims387 = 0;
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = hiddenBlanked(read(rel));
    // 390(384~387 리뷰 L-4): `388차 재검증(387)` 처럼 **수가 앞**에 오는 모양과 `226~388차` 의
    //      **시작 수**는 보지 않았다. 두 모양을 함께 읽고, 범위면 끝 수만 실측과 겨룬다.
    for (const m of text.matchAll(/재검증(?: 기록)? \*{0,2}(?:\d{3,4}~)?(\d{3,4})차\*{0,2}(?:까지)?|\*{0,2}(\d{3,4})차\*{0,2} 재검증/g)) {
      if (markedPast(text, m.index, m[0].length)) continue;
      claims387 += 1;
      const claimed = Number(m[1] ?? m[2]);
      if (live387 !== null && claimed !== live387) problems.push(`${rel}: 적힌 "${m[0]}" 가 낡았다 — 로드맵의 가장 새 재검증 차수는 ${live387}차다(387)`);
    }
  }
  console.log(`[check-docs-claims] ㉕ 재검증 차수 주장 ${claims387}개 대조(지금 ${live387 === null ? '(없음)' : live387 + '차'})`);
  if (live387 === null) problems.push(`${ROADMAP}: 재검증 줄을 한 개도 읽지 못했다 — ㉕ 가 대조할 기준이 없다(387)`);
  if (claims387 === 0) problems.push(`지금 상태 문서에 재검증 차수를 적은 자리가 없다 — ㉕ 가 아무것도 대조하지 않는다(387)`);
}

// ㉖ E2E 스펙 수 주장 ↔ `playwright test --list` (387, 381~383 리뷰 L-7)
//
// 왜: 오너 보고서의 `257 통과·2 건너뜀` 은 **아무도 보지 않는 수**였다(리뷰가 변이로 확인).
//     실측 비용은 3초다 — `--list` 는 브라우저도 서버도 띄우지 않고 스펙만 모은다.
//     합(통과+건너뜀)이 전체 수와 같아야 한다 — 자정 근처의 `238 통과·21 건너뜀` 도 같은 합이다.
{
  const pairs387 = [];
  const skipped389 = [];
  for (const rel of CURRENT_DOCS) {
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    const text = hiddenBlanked(read(rel));
    // 456: 주장 모으기는 순수 함수 `specCountClaims()` 가 한다 — 덫이 그 함수를 직접 잰다
    const got = specCountClaims(text);
    for (const c of got.claims) pairs387.push({ rel, raw: c.raw, sum: c.sum });
    skipped389.push(...got.skipped);
  }
  if (pairs387.length > 0) {
    // 389(384~387 리뷰 L-2): `shell: true` 에 **인자 배열**을 함께 주면 Node 가 DEP0190 경고를 띄운다
    //      (gate-light.mjs 가 바로 그 이유로 "명령을 한 문자열로 합쳐 넘긴다" 를 적어 뒀는데 387 이
    //      그 선례를 되돌렸다 — 모든 Windows 실행에 경고가 찍혔다). 한 문자열로 넘긴다.
    //      이 명령에는 바깥 입력이 섞이지 않는다(고정 문자열).
    const listed = spawnSync('npx playwright test --list', { cwd: ROOT, encoding: 'utf8', shell: true });
    // 389(리뷰 L-1): `Total: 1 test` 는 **단수**다 — `tests` 만 보면 한 건만 남긴 설정에서 침묵한다.
    const total = (String(listed.stdout || '').match(/Total: (\d+) tests?\b/) || [])[1];
    if (!total) {
      // 389(384~387 리뷰 H-1): 전에는 **로그 한 줄만 찍고 통과**했다 — 이 시리즈가 계속 쫓아온
      //      "조용히 꺼지는 검사" 가 가장 새 검사 자신에게 있었다. 이제 **환경과 고장을 가린다**:
      //      Playwright 가 아예 없으면(새 클론·설치 전) 건너뛴 사실을 **찍고**(⑮ 와 같은 규약),
      //      **있는데 실패하면** 그것은 측정이 깨진 것이므로 그 자리에서 신고한다.
      const installed = fs.existsSync(path.join(ROOT, 'node_modules', '@playwright', 'test'));
      if (!installed) {
        console.log(`[check-docs-claims] ㉖ 건너뜀 — @playwright/test 가 설치돼 있지 않습니다(스펙 수 주장 ${pairs387.length}개를 대조하지 않았습니다)`);
      } else {
        problems.push(`㉖ 가 \`npx playwright test --list\` 를 읽지 못해 스펙 수 주장 ${pairs387.length}개를 대조하지 않았다(종료 ${listed.status}, ${String(listed.error || '출력 없음').slice(0, 60)}) — Playwright 는 설치돼 있으니 명령이나 출력 모양이 깨진 것이다(389)`);
      }
    } else {
      console.log(`[check-docs-claims] ㉖ E2E 스펙 수 주장 ${pairs387.length}개 대조(실측 ${total}개)${skipped389.length > 0 ? ' · 건너뜀 ' + skipped389.length + '개: ' + skipped389.join(' · ') : ''}`);
      for (const p of pairs387) {
        if (p.sum !== Number(total)) problems.push(`${p.rel}: 적힌 "${p.raw.trim()}" 의 합이 ${p.sum} 인데 실측 스펙 수는 ${total}개다 — \`npx playwright test --list\` 로 세어 적으세요(387)`);
      }
    }
  } else {
    problems.push(`지금 상태 문서에 E2E 통과·건너뜀 수를 적은 자리가 없다 — ㉖ 가 아무것도 대조하지 않는다(387)`);
  }
}

// ㉓ 푸시 관문(`.githooks/pre-push`) ↔ 문서의 약속 (386, 381~383 리뷰 M-3)
//
// 왜: 383 이 만든 그 훅은 **자신이 무보호**였다 — 파일을 지우거나 본문을 `exit 0` 으로 바꿔도
//     가드가 한 건도 말하지 않았다(리뷰가 둘 다 재 보였다). 그런데 세 문서가 "실패하면 푸시가
//     막힌다" 고 **단정**한다. 이 저장소가 반복해 닫아 온 종류(문서가 약속한 것이 실물에 있는가 —
//     ⑦ 노트↔앱, ㉒ 칸↔실물)가 **새로 만든 장치에서 다시 열린** 자리다.
{
  const hookPath = '.githooks/pre-push';
  // 386(리뷰 L-6): 훅은 스크립트 경로를 직접 부른다 — 이름을 여기 박아 두면 `package.json` 의
  //      정의가 바뀔 때 훅과 머지 관문이 **조용히 갈라진다**. 정본에서 뽑는다.
  const hookPkg = JSON.parse(read('package.json')).scripts || {};
  const guards = ['check:docs', 'check:gap', 'check:notes'].map(n => (String(hookPkg[n] || '').match(/scripts\/([a-z0-9-]+)\.mjs/) || [])[1]).filter(Boolean);
  const promised = CURRENT_DOCS.filter(d => fs.existsSync(path.join(ROOT, d)) && /pre-push/.test(read(d)));
  const lockDoc = 'docs/CORE-LOCK.md';
  if (fs.existsSync(path.join(ROOT, lockDoc)) && /pre-push/.test(read(lockDoc))) promised.push(lockDoc);
  const hookThere = fs.existsSync(path.join(ROOT, hookPath));
  console.log(`[check-docs-claims] ㉓ 푸시 관문 — 약속한 문서 ${promised.length}개 · 훅 ${hookThere ? '있음' : '없음'}`);
  if (promised.length > 0 && !hookThere) {
    problems.push(`${promised.join(" · ")}: 푸시 관문(${hookPath})을 약속했는데 **그 파일이 없다** — 약속을 지우거나 훅을 되살리세요(386)`);
  } else if (promised.length > 0) {
    const text = read(hookPath);
    if (guards.length < 3) problems.push(`package.json: check:docs·check:gap·check:notes 중 스크립트 경로를 읽지 못한 것이 있다 — ㉓ 가 훅을 제대로 대조할 수 없다(386)`);
    // 389(384~387 리뷰 H-3): **주석을 지운 본문**으로 본다 — 전에는 세 검사가 전부 주석으로 충족됐다.
    for (const p of hookProblems(hookPath, text, guards)) problems.push(p);
    // 389: 훅은 `core.hooksPath` 가 가리켜야 돈다 — 새 클론은 비어 있어 **처음부터 안 돈다**.
    //      문서 넷이 "푸시가 막힌다" 고 단정하므로 그 전제도 본다(읽기만 한다 — 바꾸지 않는다).
    // 391 고침: 이 확인은 **개발자 PC 의 훅 배선**에 관한 것이다. CI 러너는 새 클론이라 값이 비어
    //      있고 **CI 에서는 훅이 필요 없다**(머지 관문이 곧 CI 다). 389 는 그 자리를 "기록 문제"로
    //      신고해 `0c109fb` 의 client-ci 를 빨갛게 만들었다 — 내가 만든 검사가 관문을 멈춘 것이다.
    //      CI·`.git` 없는 환경에서는 **건너뛴 사실을 찍고** 넘어간다(⑮·㉖ 와 같은 규약).
    // 396(리뷰 L-4): `Boolean(process.env.CI)` 는 `CI=false`·`CI=0` 에서도 참이다 — 끄려고 적은
    //      값 때문에 검사가 꺼지면 안 된다(건너뜀 줄은 찍히지만 뜻이 거꾸로다).
    const ciEnv = String(process.env.CI || '').trim().toLowerCase();
    // 397(리뷰 L-7): `CI=false` 를 러너에서 주면 391 의 실사고가 되돌아온다(새 클론은 hooksPath 가
    //      비어 있다). 러너 표시는 `GITHUB_ACTIONS` 로도 본다 — 둘 중 하나면 러너다.
    const onCi = (ciEnv !== '' && ciEnv !== 'false' && ciEnv !== '0') || Boolean(process.env.GITHUB_ACTIONS);
    const hasGit = fs.existsSync(path.join(ROOT, '.git'));
    if (onCi || !hasGit) {
      console.log(`[check-docs-claims] ㉓ 건너뜀 — ${onCi ? 'CI 러너' : 'git 없는 사본'}에서는 훅 배선을 보지 않습니다(개발자 PC 전용 확인)`);
    } else {
      const hp = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: ROOT, encoding: 'utf8' });
      const hooksPath = String(hp.stdout || '').trim();
      if (hp.status !== 0 && hp.status !== 1) console.log('[check-docs-claims] ㉓ `git config core.hooksPath` 를 읽을 수 없습니다 — 훅 활성 여부는 대조하지 않았습니다');
      else if (hooksPath !== '.githooks') problems.push(`core.hooksPath 가 "${hooksPath || '(비어 있음)'}" 이다 — 그러면 이 PC 에서 이 저장소의 훅(코어 잠금 pre-commit·기록 관문 pre-push)이 **하나도 돌지 않는다**. \`git config core.hooksPath .githooks\`(docs/CORE-LOCK.md 최초 설정) (389·391)`);
    }
  } else if (hookThere) {
    problems.push(`${hookPath} 가 있는데 **지금 상태 문서 어디에도 적혀 있지 않다** — 아무도 모르는 장치는 다음 세션이 지운다(386)`);
  }
}

// ㉒ 브리핑 §5 의 게이트 칸 ↔ 실물 (379)
{
  const briefForGate = newestBriefing();
  if (briefForGate === null) problems.push('OWNER-BRIEFING-*.md 를 찾지 못했다 — ㉒ 가 게이트 칸을 한 개도 대조하지 않는다(382)');
  if (briefForGate !== null) {
    const pkgScripts = JSON.parse(read('package.json')).scripts || {};
    const ciPath = '.github/workflows/client-ci.yml';
    const gatePath = 'scripts/gate-light.mjs';
    // 382(리뷰 H-1): **실행되는 것**만 읽는다 — 워크플로는 꺼진 job·단계를 덜어 내고,
    //      게이트는 주석을 비운다(소스 가드가 쓰는 하나뿐인 구현을 그대로 쓴다).
    const ciText = fs.existsSync(path.join(ROOT, ciPath)) ? enabledWorkflowText(read(ciPath)) : '';
    let gateText = '';
    if (fs.existsSync(path.join(ROOT, gatePath))) {
      try { gateText = gateStepText(read(gatePath)); } // 386(리뷰 M-4): 실제 호출 줄만
      catch (e) { problems.push(`${gatePath}: 주석을 비우다 멈췄다(${e.message}) — ㉒ 가 묶음 게이트를 확인할 수 없다(382)`); }
    }
    const relAllText = String(pkgScripts['release:all'] || '');
    const relChecksText = String(pkgScripts['release:checks'] || '');
    const rows = [];
    // 384(378~380 리뷰 L-1): 메시지는 "§5 가드 행" 이라고 말하는데 **문서 전체**를 읽고 있었다 —
    //      코드 펜스의 예시 행을 세어 거짓 경보를 내고, §6 의 행까지 §5 의 것으로 신고했다.
    //      숨은 행(주석·펜스)을 비운 뒤 §5 본문만 읽는다. 절이 사라지면 아래 바닥이 운다.
    const gateSec = hiddenBlanked(read(briefForGate)).split(/^## 5\./m)[1];
    const gateBody = gateSec === undefined ? '' : gateSec.split(/^## /m)[0];
    for (const line of gateBody.split(/\r?\n/)) {
      const m = /^\| .npm run (check:[a-z0-9-]+)./.exec(line);
      if (!m) continue;
      const cells = line.split('|');
      rows.push({ name: m[1], cell: cells[cells.length - 2], facts: gateFacts(m[1], pkgScripts, ciText, gateText, relAllText, relChecksText) });
    }
    console.log(`[check-docs-claims] ㉒ §5 가드 행 ${rows.length}개의 게이트 칸을 실물과 대조(client-ci·릴리스·묶음 게이트)`);
    if (gateSec === undefined) problems.push(`${briefForGate}: §5 절을 찾지 못했다 — ㉒ 가 게이트 칸을 한 개도 대조하지 않는다(384)`);
    if (rows.length === 0) problems.push(`${briefForGate}: §5 에서 가드 행을 한 개도 읽지 못했다 — ㉒ 가 아무것도 대조하지 않는다(379)`);
    if (ciText === '') problems.push(`${ciPath} 를 읽을 수 없다 — ㉒ 가 머지 관문을 확인할 수 없다(379)`);
    // 382(리뷰 L-2): 바닥은 **세 경로 전부**에 둔다 — 379 는 머지 관문만 봤다.
    if (gateText === '') problems.push(`${gatePath} 를 읽을 수 없다 — ㉒ 가 묶음 게이트를 확인할 수 없다(382)`);
    if (relAllText === '' || relChecksText === '') problems.push('package.json: release:all·release:checks 를 읽을 수 없다 — ㉒ 가 릴리스 경로를 확인할 수 없다(382)');
    for (const p of gateCellProblems(rows)) problems.push(`${briefForGate}: ${p}`);

    // ㉘ 표에 **빠진 가드**가 없는지 (399) — ㉒ 는 있는 행만 본다
    const checkNames = Object.keys(pkgScripts).filter(n => /^check:/.test(n));
    const { out: missing, covered } = tableCoverageProblems(checkNames, gateBody, TABLE_EXEMPT);
    console.log(`[check-docs-claims] ㉘ check:* ${checkNames.length}종 중 §5 표에 ${covered}행 · 사유 적은 면제 ${Object.keys(TABLE_EXEMPT).length}종`);
    for (const p of missing) problems.push(`${briefForGate}: ${p}`);
    // 400(397~399 리뷰 M-4): ㉘ 에 **바닥이 없었다** — ㉒ 에는 `rows.length === 0` 이 있는데
    //      ㉘ 는 한 행도 못 읽어도 조용했다(표 모양이 바뀌면 ㉘ 가 전부 "행이 없다" 로 울거나,
    //      이름 읽기가 깨지면 아무것도 대조하지 않는다). 덮은 행이 0 이면 그 사실을 신고한다.
    if (covered === 0) problems.push(`${briefForGate}: §5 표에서 가드 행을 한 개도 알아보지 못했다 — ㉘ 가 아무것도 대조하지 않는다(표기가 바뀌었는가?, 400)`);
  }
}

// ㉑ 수 계열마다 바닥 — 주장이 0개인 계열은 아무것도 대조하지 않는다 (371)
{
  // 371: `누계 155~N 묶음 M개` 는 **로드맵 묶음 줄**에 적힌다(liveNumbers 가 거기서 읽어 대조한다).
  //      ② 의 문서들에서 세면 0 이 되어 첫 실행부터 거짓 경보였다 — 만든 자리에서 바로 보였다.
  // 372(369~371 리뷰 M-8): 전문에서 세면 **역사 줄 183개** 때문에 0 이 될 수 없어 바닥이 무의미했다.
  //      실제 대조는 **마지막 누계 하나**만 보므로, 세는 것도 **가장 새 묶음 줄**에서만 센다.
  familyCounts.누계 = (newestTrapClaims(read(ROADMAP)).line.match(/누계 155~\d+ 묶음 \d+개/g) || []).length;
  // 376(372~374 리뷰 H-3): 전에는 **한 줄**이 12계열 바닥을 모두 들고 있어, 그 줄을 지우면
  //      바닥이 동시에 꺼졌다. 계열마다 찍고 계열마다 신고해 한 줄의 무게를 나눈다.
  //      그래도 "신고하는 줄을 지우면 막을 수 없다" 는 한계는 남는다(366 부터 적어 온 그 종류).
  const shown = [];
  for (const [name, n] of Object.entries(familyCounts)) {
    shown.push(`${name} ${n}`);
    for (const p of familyFloorProblems({ [name]: n })) problems.push(p);
  }
  if (!process.argv.includes('--selftest')) console.log(`[check-docs-claims] ㉑ 계열별 주장 수(${shown.length}계열) — ${shown.join(' · ')}`);
}
if (problems.length > 0) {
  console.error(`[check-docs-claims] 확인할 수 없는 기록 ${problems.length}건:`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('  → 기록을 사실로 고치세요(과거 날짜 기록은 그대로 두고, "지금 상태" 문서만 갱신합니다).');
  process.exit(1);
}
console.log('[check-docs-claims] OK — 묶음 해시 실재·지금 상태 숫자·문서 포인터·리뷰 반영 표시·버전/브랜치·자기 범위 표시·코어 잠금 표·§4 묶음 집합·기록 시각 전부 확인');
