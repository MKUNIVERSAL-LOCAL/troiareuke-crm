#!/usr/bin/env node
/**
 * 릴리스 경로 검증 가드 (407) — `npm run check:release-path`
 *
 * 왜: 2026-11-30 에 릴리스를 처음으로 이 PC 에서 끝까지 돌려 보려다 **두 번 멈췄다**.
 *   ① `release-run.mjs` 가 `npm.cmd` 를 셸 없이 띄워 Node 24 에서 `spawnSync npm.cmd EINVAL` —
 *      **첫 검사 단계에서 0초에 죽었다**. 몇 달 동안 아무도 몰랐다(릴리스는 드물게 돌린다).
 *   ② 배포 불변 가드가 CRLF 작업 트리에서 영구 실패 — **리눅스 CI 는 LF 라 녹색**이어서 가려졌다.
 *   두 결함의 공통점은 "**릴리스 날에만** 드러난다" 는 것이다. 릴리스는 전 지점 자동 업데이트를
 *   거는 자리라(정책 §6) 그날 멈추면 가장 비싸다. 그래서 **매 묶음** 이 경로를 기계가 확인한다.
 *
 * 검사:
 *   ① 단계 목록이 실제로 나온다 — `--dry-run` 이 exit 0 이고 단계 수를 찍는다(아무것도 바꾸지 않는다)
 *   ② 단계가 부르는 **npm 스크립트가 package.json 에 실재**한다(유령 단계 금지)
 *   ③ 단계가 부르는 **scripts/*.mjs 가 실재**한다
 *   ④ **이 Node 에서 셸 경유 npm 이 된다** — 값싼 명령(`npm --version`)을 한 번 띄워 본다.
 *      **이것은 하드코딩한 스모크다**(러너의 모양을 읽지 않는다 — 406~408 리뷰 H-1 이 그 한계를 찾았다).
 *   ⑥ **러너가 npm 을 셸을 거쳐 띄운다** — 러너의 npm 헬퍼 줄을 **읽어서** `shell: true` 를 요구한다.
 *      ④ 만 있던 407 에서는 `.cmd` 글자를 쓰지 않는 회귀(`run('npm', ['run', script])`)가 전부
 *      빠져나갔다 — 그 모양은 윈도우에서 ENOENT 로 **릴리스를 403 과 똑같이 0초에 죽인다**.
 *   ⑤ 러너가 `.cmd` 를 **직접** 띄우지 않는다(`npm.cmd`·`npx.cmd` 리터럴 금지 — ①의 원인 모양)
 *
 * 하지 않는 것: 실제 릴리스 단계 실행(빌드·게시·NAS)·네트워크. `--dry-run` 과 존재 확인뿐이다.
 *
 * 한계(415): 주석 지우기는 **정규식 리터럴을 앞 글자로 짐작**한다 — `return /…/` 처럼 **낱말 뒤의**
 *   정규식은 나누기로 본다(그 안에 `//` 가 있으면 그 줄의 나머지를 주석으로 읽는다). **`)` 뒤의 정규식**
 *   도 같고(418, 414~416 리뷰 L-1), **닫히지 않은 문자열** 뒤에서는 반대로 주석이 지워지지 않는다. 러너에는 그런
 *   자리가 없다. 일부러 쪼개 숨기는 꼴(`'npm' + '.cmd'`)도 그대로 한계다.
 *
 * `--selftest` 는 아래 덫으로 검사가 정말 무는지 본다.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER = 'scripts/release-run.mjs';

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/**
 * 주석을 지운다 — 410(406~408 리뷰 L-1): 407 은 **줄 머리만** 봐서 별표 없는 블록 주석 줄과
 * 템플릿 리터럴 데이터에서 거짓 경보를 냈다(리뷰가 둘 다 재현). 블록 주석을 짝지어 지운다.
 */
const REGEX_AFTER = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);

function stripComments(src) {
  // 410 에서 한 번 틀렸다: `/\/\/.*$/` 는 **CRLF 에서 안 맞는다** — `.` 가 `\r` 을 넘지 못하고 `$` 는
  //      `\r` 앞에서 끝이 아니다. 그래서 `//` 주석이 그대로 남아 실물 러너의 403 주석("`.cmd` 를 …")에
  //      거짓 경보가 났다. **403 ②(CRLF 로 가드가 영구 실패)와 같은 부류를 내가 또 만든 것**이다.
  //      줄끝을 먼저 떼고, `$` 없이 줄 끝까지 지운다.
  // 415(410~413 리뷰 M-1): 그 두 정규식은 **문자열 안의 `//`·`/*` 도 주석으로 보았다** — 러너에
  //      URL 한 줄(`'https://crm-update…'`)이 생기는 날 **그 줄의 나머지 코드가 지워져** ⑤ 와 M-1
  //      대조가 함께 눈이 멀었다(리뷰가 변이로 실측: `npm.cmd` 를 직접 띄우는 자리가 조용히 통과).
  //      양쪽이 같은 결과를 세므로 대조로도 드러나지 않았다. 글자 단위로 읽어 **문자열·템플릿·
  //      정규식 리터럴은 그대로 두고 주석만** 지운다.
  const s = src.replace(/\r\n/g, String.fromCharCode(10));
  let out = '';
  let i = 0;
  let prev = ''; // 마지막 의미 있는 글자 — 나누기와 정규식 리터럴을 가른다
  while (i < s.length) {
    const c = s[i], d = s[i + 1];
    if (c === '/' && d === '/') { while (i < s.length && s[i] !== String.fromCharCode(10)) i += 1; continue; }
    if (c === '/' && d === '*') {
      i += 2;
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (c === String.fromCharCode(34) || c === String.fromCharCode(39) || c === String.fromCharCode(96)) {
      out += c; i += 1;
      while (i < s.length) {
        if (s[i] === String.fromCharCode(92)) { out += s.slice(i, i + 2); i += 2; continue; }
        out += s[i];
        const end = s[i] === c;
        i += 1;
        if (end) break;
      }
      prev = c;
      continue;
    }
    if (c === '/' && REGEX_AFTER.has(prev)) {
      out += c; i += 1;
      let inClass = false;
      while (i < s.length) {
        if (s[i] === String.fromCharCode(92)) { out += s.slice(i, i + 2); i += 2; continue; }
        if (s[i] === '[') inClass = true;
        else if (s[i] === ']') inClass = false;
        const done = (s[i] === "/" && !inClass) || s[i] === String.fromCharCode(10);
        out += s[i];
        i += 1;
        if (done) break;
      }
      prev = '/';
      continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i += 1;
  }
  return out;
}

/**
 * 러너가 부르는 대상을 뽑는다 — npm 스크립트 이름과 scripts/*.mjs 파일 이름.
 * 410(리뷰 M-1): 407 은 **홑따옴표만** 읽어서 `npm("x")`·`` npm(`x`) ``·`npm(변수)` 로 쓴 단계가
 * 조용히 검사 밖이었다(리뷰가 네 모양을 재현). 세 인용부호를 다 읽고, **호출 수와 뽑은 수를 대조**해
 * 변수 인자처럼 읽을 수 없는 자리도 드러낸다.
 */
function targetsOf(src) {
  const code = stripComments(src);
  // 415(리뷰 L-1): 410 이 넣은 첫 인자(`fn`)는 **어디에도 쓰이지 않았다** — 호출부가 죽은 글자를
  //      넘기고 있었다(§2 쓰레기코드 방지). 뗐다.
  const pick = re => [...code.matchAll(re)].map(m => m[1]);
  const npmNames = pick(/npm\(\s*['"`]([^'"`]+)['"`]\s*\)/g);
  const nodeFiles = pick(/node\(\s*['"`]([^'"`]+)['"`]/g);
  // 호출 자리 수 — 인용부호가 없는(변수) 인자도 세진다
  const npmCalls = (code.match(/\bnpm\(/g) || []).length;
  const nodeCalls = (code.match(/\bnode\(/g) || []).length;
  return { npmNames, nodeFiles, npmCalls, nodeCalls };
}

/**
 * `.cmd` 를 직접 띄우는 모양이 남아 있는가 (⑤)
 * 410(리뷰 L-2): 407 의 정규식은 인용부호가 **바로 붙은** 소문자 덩어리만 봐서 `'./npm.cmd'`·
 * `path.join(dir, 'npm.cmd')` 처럼 **경로가 붙은 자연스러운 꼴**을 놓쳤다. `.cmd` 로 끝나는 문자열을
 * 기준으로 잡는다(대소문자 무시). 일부러 쪼개 숨기는 꼴(`'npm' + '.cmd'`)은 한계로 적는다.
 */
function cmdLiterals(src) {
  const code = stripComments(src);
  return [...code.matchAll(/['"`]([^'"`\n]*\.cmd)['"`]/gi)].map(m => m[1]);
}

/**
 * 러너가 npm 을 **셸을 거쳐** 띄우는가 (⑥, 410, 406~408 리뷰 H-1)
 *
 * 407 의 ④ 는 `npm --version` 을 **하드코딩**해 띄워 보고 "러너와 같은 모양으로 띄울 수 있다" 고
 * 적었다. 그래서 `.cmd` 글자를 쓰지 않는 회귀(`run('npm', ['run', script])`)는 전부 빠져나갔다 —
 * 그 모양은 이 PC 에서 `ENOENT` 로 **릴리스를 403 과 똑같이 0초에 죽인다**(리뷰가 실측). 이제
 * 러너의 npm 헬퍼 줄을 **읽어서** 셸 경유인지 글자로 요구한다.
 */
function npmHelperShape(src) {
  const code = stripComments(src);
  const m = /const\s+npm\s*=\s*[^\n]*\n?/.exec(code);
  if (!m) return { found: false, shell: false, line: '' };
  const line = m[0].trim();
  return { found: true, shell: /shell\s*:\s*true/.test(line), line };
}

function pathProblems({ src, scriptExists, fileExists, steps, spawnWorks, ranDryRun }) {
  const out = [];
  const { npmNames, nodeFiles, npmCalls, nodeCalls } = targetsOf(src);
  if (npmNames.length === 0 && nodeFiles.length === 0) {
    out.push(`${RUNNER}: 단계가 부르는 대상을 한 개도 읽지 못했다 — 이 검사가 아무것도 보지 않는다(407)`);
  }
  // 410(리뷰 M-1): 호출 수와 뽑은 수가 다르면 **읽지 못한 단계**가 있다는 뜻이다
  if (npmCalls !== npmNames.length) {
    out.push(`${RUNNER}: \`npm(\` 호출이 ${npmCalls}곳인데 이름을 읽은 것은 ${npmNames.length}개다 — 읽지 못한 단계가 검사 밖에 있다(변수 인자를 썼는가?, 410)`);
  }
  if (nodeCalls !== nodeFiles.length) {
    out.push(`${RUNNER}: \`node(\` 호출이 ${nodeCalls}곳인데 파일을 읽은 것은 ${nodeFiles.length}개다 — 읽지 못한 단계가 검사 밖에 있다(410)`);
  }
  // ⑥ 410(리뷰 H-1): 셸 경유를 **러너에서 읽어** 요구한다 — 하드코딩한 스모크만으로는 회귀를 놓친다
  const shape = npmHelperShape(src);
  if (!shape.found) {
    out.push(`${RUNNER}: npm 헬퍼(\`const npm = …\`)를 찾지 못했다 — ⑥ 이 띄우는 방식을 확인할 수 없다(410)`);
  } else if (!shape.shell) {
    out.push(`${RUNNER}: npm 을 **셸 없이** 띄운다(\`${shape.line.slice(0, 70)}\`) — 윈도우에서 \`npm\` 은 ENOENT, \`npm.cmd\` 는 EINVAL 로 죽어 **릴리스가 첫 단계 0초에 끝난다**(403 실사고와 같은 결과). 명령 전체를 셸에 넘기세요(410)`);
  }
  for (const n of npmNames) {
    if (!scriptExists(n)) out.push(`${RUNNER}: 단계가 \`npm run ${n}\` 을 부르는데 package.json 에 그 스크립트가 없다 — 릴리스 날에야 드러난다(407)`);
  }
  for (const f of nodeFiles) {
    if (!fileExists(`scripts/${f}`)) out.push(`${RUNNER}: 단계가 \`scripts/${f}\` 를 부르는데 그 파일이 없다 — 릴리스 날에야 드러난다(407)`);
  }
  for (const c of cmdLiterals(src)) {
    out.push(`${RUNNER}: \`${c}\` 를 직접 띄우는 자리가 있다 — Node 20.12+ 는 셸 없이 \`.cmd\` 를 띄우지 못한다(2026-11-30 실사고: 릴리스가 0초에 죽었다). 명령 전체를 셸에 넘기세요(403)`);
  }
  // 413(406~408 리뷰 L-4): 407 은 **돌지 않는 것**과 **문구가 바뀐 것**을 같은 말로 신고해,
  //      exit 0 인데 출력 문구만 바뀐 경우에도 "아예 돌지 않는 상태" 라고 적어 고치는 사람을
  //      엉뚱한 곳으로 보냈다. 두 경우를 나눠 적는다.
  // 415(리뷰 L-6): 413 은 `ranDryRun = true`(= "성공했다")를 기본값으로 두어, 넘기기를 빠뜨린
  //      호출부가 생기면 **실패를 "성공했지만 문구가 바뀌었다" 로** 신고하게 되어 있었다. 기본값을
  //      떼고 모르면 모른다고 적는다.
  if (steps === null && ranDryRun === false) out.push(`${RUNNER} --dry-run 이 **실패했다** — 릴리스 러너가 아예 돌지 않는 상태다(407)`);
  else if (steps === null && ranDryRun === true) out.push(`${RUNNER} --dry-run 은 **성공했지만** 단계 수를 읽지 못했다 — 출력 문구가 바뀌었는가?(가드의 \`단계 N개\` 읽기를 맞추세요, 413)`);
  else if (steps === null) out.push(`${RUNNER} --dry-run 을 **돌렸는지조차 알 수 없다** — 호출부가 \`ranDryRun\` 을 넘기지 않았다(415)`);
  else if (steps < 1) out.push(`${RUNNER} --dry-run 이 단계 0개를 냈다 — 0개 완료를 성공처럼 보이지 않게 하려면 이 자리에서 멈춘다(407)`);
  if (spawnWorks === false) {
    out.push(`이 Node(${process.version})에서 **러너가 쓰는 방식으로 npm 을 띄울 수 없다** — 릴리스가 첫 단계에서 죽는다. 2026-11-30 실사고와 같은 모양이다(407)`);
  }
  return out;
}

function runDryRun() {
  return execFileSync('node', [path.join('scripts', 'release-run.mjs'), '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
}
// 418(414~416 리뷰 L-4): `ranDryRun = false` 를 catch 에서 지워도 **덫이 하나도 울지 않았다** —
//      415 가 L-6 으로 고친 바로 그 오진(실패를 "성공했지만 문구가 바뀌었다" 로 신고)이 한 단 위에서
//      그대로 가능했다. 실행을 주입할 수 있게 떼어내 selftest 가 **실패하는 러너**를 흉내 낸다.
function liveInputs(dryRun = runDryRun) {
  const pkg = JSON.parse(read('package.json'));
  let steps = null;
  let ranDryRun = true;
  try {
    const out = dryRun();
    const m = /단계 (\d+)개/.exec(out);
    steps = m ? Number(m[1]) : null;
  } catch { steps = null; ranDryRun = false; }
  // ④ 러너와 **같은 모양**으로 값싼 명령을 띄워 본다(네트워크·빌드 없음)
  let spawnWorks = true;
  try { execFileSync('npm --version', undefined, { cwd: ROOT, encoding: 'utf8', shell: true }); }
  catch { spawnWorks = false; }
  return {
    src: read(RUNNER),
    scriptExists: n => Boolean(pkg.scripts?.[n]),
    fileExists: rel => fs.existsSync(path.join(ROOT, rel)),
    steps,
    spawnWorks,
    ranDryRun,
  };
}

function selftest() {
  const base = liveInputs();
  let traps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  const with_ = over => pathProblems({ ...base, ...over });
  const bite = (name, over, re) => ok(name, with_(over).some(p => re.test(p)));

  bite('없는 npm 스크립트를 부르면 잡는다', { scriptExists: n => n !== 'verify:nas' }, /npm run verify:nas` 을 부르는데/);
  bite('없는 파일을 부르면 잡는다', { fileExists: rel => !rel.endsWith('publish-nas-channel.mjs') }, /publish-nas-channel\.mjs` 를 부르는데/);
  bite('.cmd 를 직접 띄우면 잡는다', { src: base.src.replace('const npm = script => run(', "const npm = script => run('npm.cmd', ['run', script]); const unused = (") }, /직접 띄우는 자리가 있다/);
  bite('러너가 실패하면 그렇게 말한다', { steps: null, ranDryRun: false }, /--dry-run 이 \*\*실패했다\*\*/);
  bite('문구만 바뀌면 그렇게 말한다', { steps: null, ranDryRun: true }, /성공했지만\*\* 단계 수를 읽지 못했다/);
  bite('단계 0개도 잡는다', { steps: 0 }, /단계 0개를 냈다/);
  bite('npm 을 띄울 수 없으면 잡는다', { spawnWorks: false }, /npm 을 띄울 수 없다/);
  bite('대상을 한 개도 못 읽으면 잡는다', { src: '// 아무 호출도 없다' }, /한 개도 읽지 못했다/);
  // 410(406~408 리뷰 H-1): **셸 없이 띄우는 회귀**가 407 을 전부 빠져나갔다 — 리뷰가 실측으로
  //      그 모양이 이 PC 에서 ENOENT 로 죽는 것을 보였다. 이제 러너 줄을 읽어 요구한다.
  bite('셸 없이 npm 을 띄우면 잡는다', { src: base.src.replace(/const npm = script => run\([^\n]*\n/, "const npm = script => run('npm', ['run', script]);\n") }, /셸 없이\*\* 띄운다/);
  bite('npm.cmd 를 배열 인자로 띄워도 잡는다', { src: base.src.replace(/const npm = script => run\([^\n]*\n/, "const npm = script => run('npm.cmd', ['run', script]);\n") }, /셸 없이\*\* 띄운다|직접 띄우는 자리가 있다/);
  bite('npm 헬퍼가 사라지면 잡는다', { src: base.src.replace(/const npm = script => run\([^\n]*\n/, '') }, /npm 헬퍼\(.*\)를 찾지 못했다/);
  // 410(리뷰 M-1): 쌍따옴표·백틱·변수 인자로 쓴 단계가 조용히 검사 밖이었다
  bite('쌍따옴표로 쓴 유령 단계를 잡는다', { src: base.src.replace("npm('verify:nas')", 'npm("verify:nope")') }, /npm run verify:nope` 을 부르는데/);
  bite('백틱으로 쓴 유령 단계를 잡는다', { src: base.src.replace("npm('verify:nas')", 'npm(`verify:nope`)') }, /npm run verify:nope` 을 부르는데/);
  bite('변수 인자는 호출 수로 드러난다', { src: base.src.replace("npm('verify:nas')", 'npm(GHOST)') }, /호출이 \d+곳인데 이름을 읽은 것은/);
  bite('node 쌍따옴표 유령 파일도 잡는다', { src: base.src.replace("node('publish-nas-channel.mjs')", 'node("publish-nope.mjs")') }, /publish-nope\.mjs` 를 부르는데/);
  // 410(리뷰 L-1·L-2): 블록 주석·템플릿 데이터의 거짓 경보와 경로가 붙은 `.cmd`
  ok('별표 없는 블록 주석 줄은 잡지 않는다', cmdLiterals("/*\n전에는 'npm.cmd' 를 띄웠다\n*/\nconst x = 1;").length === 0);
  bite('경로가 붙은 .cmd 도 잡는다', { src: base.src + "\nconst p = './npm.cmd';\n" }, /직접 띄우는 자리가 있다/);
  ok('주석 안의 npm.cmd 는 잡지 않는다', cmdLiterals("// 전에는 'npm.cmd' 를 띄웠다\nconst x = 1;").length === 0);
  // 415(410~413 리뷰 M-1): **문자열 안의** 주석 기호가 그 줄의 코드를 지우던 자리 — 리뷰가 세 모양으로 실측했다
  {
    const q = String.fromCharCode(39);
    const url = `const u = ${q}https://crm-update.mkcorp.familyds.com${q}; const p = ${q}./npm.cmd${q};`;
    ok('URL 과 같은 줄의 .cmd 도 본다', cmdLiterals(url).length === 1);
    const blockish = `const a = ${q}/*${q}; const p = ${q}./npm.cmd${q}; const b = ${q}*/${q};`;
    ok('문자열 안의 블록 주석 기호에 속지 않는다', cmdLiterals(blockish).length === 1);
    const ghost = `const u = ${q}see https://x${q}; const dead = () => npm(GHOST);`;
    bite('URL 과 같은 줄의 변수 인자도 드러난다', { src: base.src + String.fromCharCode(10) + ghost }, /호출이 \d+곳인데 이름을 읽은 것은/);
    // 418(414~416 리뷰 H-1): 415 가 센 다섯 덫 중 이 자리는 **헛돌았다** — 입력이
    //      `/a\/\/b/` 로 슬래시가 escape 되어 **`//` 가 한 번도 나오지 않아**, 정규식 가지를 통째로
    //      지워도(또는 `REGEX_AFTER` 를 비워도) 결과가 글자까지 같았다(리뷰가 변이로 실측).
    //      이 저장소가 **다섯 번째로** 반복한 "절대 실패할 수 없는 덫" 이다. **진짜로 `//` 가 들어간**
    //      정규식 두 모양으로 바꾼다 — 둘 다 정규식 가지를 지우면 그 줄의 뒤가 주석으로 먹힌다.
    ok('정규식 안의 // 에 속지 않는다(글자 모둠)', cmdLiterals(`const re = /[//]/; const p = ${q}./npm.cmd${q};`).length === 1);
    ok('정규식 안의 /* 에 속지 않는다', cmdLiterals(`const re = /[/*]/; const p = ${q}./npm.cmd${q};`).length === 1);
    // 422(417~419 리뷰 M-6): 위 둘은 `[`·`]` 추적(`inClass`)을 **지워도 통과**했다 — 그 입력들은
    //      문자모둠이 없어도 같은 결과를 낸다. **모둠을 세지 않으면 정규식이 첫 `/` 에서 끊기고**
    //      남은 `//` 가 주석이 되어 그 줄의 `.cmd` 를 먹는 입력을 둔다 — 모둠 안에 슬래시 셋.
    ok('문자모둠 안의 슬래시로 정규식이 끊기지 않는다', cmdLiterals(`const re = /[///]/; const p = ${q}./npm.cmd${q};`).length === 1);
    // 433(420~425 리뷰 L-4): 위 셋은 `[` 로 **여는** 쪽만 박았다 — `]` 로 **닫는** 가지를 지워도
    //      전부 통과했다(리뷰가 변이로 실측). 닫지 않으면 정규식이 줄 끝까지 이어져 **그 줄의 주석이
    //      지워지지 않는다**. 주석 지우기는 글자를 *없애는* 쪽이라, 남는 쪽은 "주석 안의 가짜 호출이
    //      살아남는가" 로만 드러난다 — `.cmd` 셈으로는 보이지 않는다(그래서 눈에 띄지 않았다).
    ok('문자모둠을 닫으면 그 줄의 주석이 지워진다', !targetsOf(`const re = /[/]/; // npm(${q}ghost${q})`).npmNames.includes('ghost'));
    ok('모둠이 없을 때도 그 줄의 주석은 지워진다', !targetsOf(`const n = 1; // npm(${q}ghost${q})`).npmNames.includes('ghost'));
  }
  // 415(리뷰 L-6): 호출부가 `ranDryRun` 을 빠뜨리면 **모른다고** 말한다(전에는 "성공했다" 로 보았다)
  bite('돌렸는지 모르면 그렇게 말한다', { steps: null, ranDryRun: undefined }, /돌렸는지조차 알 수 없다/);
  // 418(리뷰 L-4): 러너가 **실패하면** liveInputs 가 그 사실을 들고 와야 한다(그래야 ① 이 두 말을 가른다)
  const failed = liveInputs(() => { throw new Error('러너가 죽었다'); });
  ok('러너가 죽으면 ranDryRun 이 false 다', failed.ranDryRun === false && failed.steps === null);
  ok('그 입력으로 ① 이 "실패했다" 를 말한다', pathProblems(failed).some(p => /--dry-run 이 \*\*실패했다\*\*/.test(p)));
  // 418(리뷰 L-5): ⑥ 은 **주석을 지운 글**에서 헬퍼 줄을 읽어야 한다 — 주석 처리된 옛 줄이 먼저 걸리면
  //      셸 없이 띄우는 지금 줄을 "셸 경유" 로 읽고 통과시킨다(그 자리에 덫이 없었다).
  ok('주석 처리된 헬퍼 줄에 속지 않는다', npmHelperShape('// const npm = s => run(`npm run ${s}`, undefined, { shell: true });' + String.fromCharCode(10) + 'const npm = s => run([s]);' + String.fromCharCode(10)).shell === false);
  ok('지금 릴리스 경로는 통과', with_({}).length === 0 || (console.error(with_({}).join('\n')), false));

  console.log(`[check-release-path] selftest OK — 덫 ${traps}종(**이 수는 세어서 찍는다** — 손으로 적지 말 것, 366 리뷰 H-3)`);
}

const problems = (() => {
  if (process.argv.includes('--selftest')) { selftest(); return []; }
  const live = liveInputs();
  console.log(`[check-release-path] 단계 ${live.steps}개 · npm 대상 ${targetsOf(live.src).npmNames.length}개 · 파일 대상 ${targetsOf(live.src).nodeFiles.length}개 · npm 띄우기 ${live.spawnWorks ? 'ok' : '실패'}(Node ${process.version})`);
  return pathProblems(live);
})();

if (problems.length > 0) {
  console.error(`[check-release-path] 릴리스 경로에 막힌 곳 ${problems.length}건:`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\n릴리스는 전 지점 자동 업데이트를 거는 자리다 — 그날 멈추면 가장 비싸다(정책 §6).');
  process.exit(1);
}
if (!process.argv.includes('--selftest')) {
  console.log('[check-release-path] OK — 단계 목록·npm 대상·파일 대상·띄우는 방식 전부 확인');
}
