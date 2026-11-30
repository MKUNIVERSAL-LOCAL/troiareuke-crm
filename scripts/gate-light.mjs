#!/usr/bin/env node
/**
 * 경량 게이트 — 묶음 하나를 끝낼 때 돌리는 검사 묶음 (274).
 *
 * 왜 스크립트로 두는가: 로드맵의 묶음 기록마다 "경량 게이트 T=0 T2=0 …" 한 줄을 적어 왔지만
 * 그 게이트는 세션 임시 폴더의 셸 스크립트였다 — 저장소에 없으니 아무도 같은 검사를 다시 돌릴 수 없고,
 * 플래그 줄이 무엇을 뜻하는지도 기록에 없었다. 화면이든 문서든 **확인할 수 없는 말은 적지 않는다**
 * 는 규칙(CLAUDE.md §3)을 문서에도 적용한 것이다.
 *
 * 전체 Playwright 는 일부러 돌리지 않는다 — 메모리 부족으로 중단된 이력이 있어 오너 지시 뒤에만 돌린다.
 * 대신 핵심 흐름 하나(e2e/smoke.spec.ts)만 넣는다(272: 묶음 대상 스펙이 놓친 흐름 변화를 smoke 가 잡았다).
 *
 * 사용:
 *   node scripts/gate-light.mjs 274            # 묶음 번호(로그·플래그 파일 이름에 쓰인다)
 *   node scripts/gate-light.mjs 274 --no-smoke # smoke 생략(코드를 안 건드린 문서 묶음)
 *   node scripts/gate-light.mjs 277 --base <sha>  # 코어 잠금 검사의 기준점(기본: origin/main 과의 merge-base)
 *   node scripts/gate-light.mjs --out <dir>    # 로그를 둘 폴더(기본: .gate/)
 *
 * 끝에 한 줄로 결과를 적는다: `T=0 T2=0 B=0 E=0 P=SKIP D=0 X2=0 R=0 C=0 V=0 W=0 G=0 J=0 Y=0 X=0 A=0 N=0 I=0 Z=0 S=0 H=0 F=0 Q=0 K=0 U=0 O=0 M=0 L=0`
 * (378, 375~377 리뷰 L-5: 이 예시가 G·J·Y·X·N·I·Z·S·F·Q·H 가 빠진 채 낡아 있었다 —
 *  지금은 코드의 `flags.X` 순서를 그대로 옮겼다. 플래그를 더하면 이 줄도 함께 고칠 것.)
 * 0 이 아닌 칸이 하나라도 있으면 exit 1 — 그 칸의 이름으로 로그를 찾아 보면 된다.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCore } from './core-lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
// 396(388~392 리뷰 L-3): **위치 인자를 한 곳에서만 센다**. 390 은 라벨 경고를 argv 전체로
//      판정해, `--out 3` 처럼 **옵션 값이 숫자**면 경고가 묻히고 라벨은 날짜로 갔다(두 곳에서
//      따로 세는 것은 이 저장소가 반복해 고쳐 온 모양이다).
const positional = (() => {
  const out = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--base' || argv[i] === '--out') { i += 1; continue; }
    if (argv[i].startsWith('-')) continue;
    out.push(argv[i]);
  }
  return out;
})();
// 라벨은 플래그 **값이 아닌** 첫 숫자 위치 인자 — `--base 1234567 281` 에서 sha 를 라벨로 집던 것 (281, 리뷰 L-5)
const label = positional.find(a => /^\d+$/.test(a)) || new Date().toISOString().slice(0, 10);
const noSmoke = argv.includes('--no-smoke');
// 모르는 인자를 받으면 **그냥 전체 게이트를 시작하지 않는다** — 리뷰어가 `--help` 를 줬다가
// 앱·e2e 빌드가 돌았다(메모리 규칙상 돌리지 말아야 할 단계다) (281, 리뷰 L-5)
const USAGE = `사용: node scripts/gate-light.mjs <묶음번호> [--no-smoke] [--base <sha>] [--out <dir>]
  <묶음번호>   로그·플래그 파일 이름 (예: 281 → .gate/gate281.log)
  --no-smoke   스모크 생략(코드를 안 건드린 문서 묶음)
  --base <sha> 코어 잠금 검사의 기준점 (기본: origin/main 과의 merge-base)
  --out <dir>  로그를 둘 폴더 (기본: .gate/)`;
if (argv.includes('--help') || argv.includes('-h')) { process.stdout.write(USAGE + '\n'); process.exit(0); }
{
  const known = new Set(['--no-smoke', '--base', '--out']);
  const bad = argv.filter(a => a.startsWith('-') && !known.has(a));
  if (bad.length > 0) { process.stderr.write(`모르는 인자: ${bad.join(', ')}\n${USAGE}\n`); process.exit(2); }
  // 385(378~380 리뷰 L-6): 숫자가 아닌 라벨을 주면 전에는 **조용히 날짜 로그**로 흘러갔다.
  //      380 에서 그 때문에 `gate380.log` 가 `--no-smoke` 실행이 되고 전체 실행은 날짜 로그로
  //      갔다("380 의 로그" 를 찾는 다음 세션이 다른 실행을 본다). 384 에서 또 겪었다 —
  //      `384b` 를 주고 돌렸더니 날짜 로그로 갔다. 이제 **그 자리에서 거절**한다.
  const badLabel = positional.filter(a => !/^\d+$/.test(a));
  if (badLabel.length > 0) { process.stderr.write(`묶음 번호는 숫자여야 합니다(받은 값: ${badLabel.join(', ')}) — 숫자가 아니면 로그가 날짜 이름으로 흘러가 어느 실행인지 알 수 없습니다(385)\n${USAGE}\n`); process.exit(2); }
  if (positional.length > 1) { process.stderr.write(`묶음 번호는 하나만 주세요(받은 값: ${positional.join(', ')})\n${USAGE}\n`); process.exit(2); }
}
const baseAt = argv.indexOf('--base');
const baseArg = baseAt >= 0 ? argv[baseAt + 1] : null;
const outAt = argv.indexOf('--out');
const outDir = path.resolve(ROOT, outAt >= 0 && argv[outAt + 1] ? argv[outAt + 1] : '.gate');

// 390(384~387 리뷰 L-3): 385 는 **숫자 아닌 라벨**을 거절했지만 **라벨을 아예 안 주면**
//      여전히 날짜 이름으로 간다 — 380 사고의 실제 원인이 그것이었다(전체 실행이 날짜 로그로
//      가고 `gate380.log` 는 `--no-smoke` 실행이 됐다). `npm run gate:light` 가 라벨 없이
//      부르므로 거절하지는 않고, **어느 파일에 적히는지 눈에 띄게 알린다**.
fs.mkdirSync(outDir, { recursive: true });
const logPath = path.join(outDir, `gate${label}.log`);
const flagPath = path.join(outDir, `gate${label}.flags`);
// 398(393~396 리뷰 L-1): 이 경고에 `.gate/` 를 **박아 두었다** — `--out` 을 주면 있지도 않은 경로를
//      알려 준다. 기록에 그대로 옮겨 적는 자리이므로 **실제 로그 자리**를 적는다.
if (positional.length === 0) {
  // 400(397~399 리뷰 L-3): `|| logPath` 는 도달할 수 없었다(logPath 에 늘 파일 이름이 있다) — 지웠다
  process.stdout.write(`⚠ 묶음 번호를 주지 않았습니다 — 로그가 ${path.relative(ROOT, logPath)}(날짜 이름)로 갑니다. 기록에는 이 파일 이름을 적으세요(390).\n`);
}
fs.writeFileSync(logPath, `# 경량 게이트 ${label} — ${new Date().toISOString()}\n`);

function log(text) {
  fs.appendFileSync(logPath, text.endsWith('\n') ? text : text + '\n');
}

/**
 * 한 단계 실행 — 출력은 로그 파일로, 돌려주는 값은 종료 코드.
 * 명령을 **한 문자열**로 합쳐 넘긴다: `shell: true` 에 인자 배열을 함께 주면 Node 가 DEP0190 경고를 띄운다
 * (셸이 인자를 다시 해석하므로). 여기 인자는 모두 이 파일에 적힌 고정 값이고 바깥 입력이 섞이지 않는다.
 */
function step(flag, title, cmd, args) {
  log(`\n===== [${flag}] ${title} :: ${cmd} ${args.join(' ')} =====`);
  const line = [cmd, ...args].join(' ');
  const r = spawnSync(line, { cwd: ROOT, shell: true, encoding: 'utf8' });
  log((r.stdout || '') + (r.stderr || ''));
  const code = r.status === null ? 1 : r.status; // 신호로 죽은 경우(메모리 등)도 실패다 — 조용히 0 으로 만들지 않는다
  process.stdout.write(`${flag} ${title}: ${code === 0 ? 'ok' : 'FAIL(' + code + ')'}\n`);
  return code;
}

/**
 * 이 **묶음**이 코어 잠금 파일을 건드렸는지 — 건드렸으면 게이트가 막는다(CORE_EDIT 은 사람이 쓰는 것).
 * 작업 트리만 보면 커밋한 뒤에는 변경 파일이 0개여서 `L=0` 이 아무 뜻이 없고, 한 묶음을 두 커밋으로
 * 나누면 먼저 커밋한 쪽이 검사에서 빠진다 (277, 리뷰 M-3). 그래서 **기준점부터 HEAD 까지 + 작업 트리**를 본다.
 */
function coreLockViolations() {
  const git = args => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  let base = baseArg;
  if (!base) {
    const mb = git(['merge-base', 'HEAD', 'origin/main']);
    base = mb.status === 0 ? (mb.stdout || '').trim() : null;
  }
  const names = new Set();
  const collect = args => {
    const before = names.size;
    for (const line of (git(args).stdout || '').split('\n')) if (line.trim()) names.add(line.trim());
    return names.size - before;
  };
  const branchCount = base ? collect(['diff', '--name-only', `${base}...HEAD`]) : 0;
  const treeBefore = names.size;
  collect(['diff', '--name-only', 'HEAD']);
  collect(['ls-files', '--others', '--exclude-standard']);
  const treeCount = names.size - treeBefore;
  const hits = [...names].filter(isCore);
  // 범위를 **나눠 적는다** — merge-base..HEAD 는 브랜치 누적(지금 커밋 100개대)이라 한 숫자로 적으면
  // "이 묶음이 몇 개를 건드렸나" 로 읽혀 틀린다 (281, 리뷰 L-11)
  const scope = base ? `브랜치 누적 ${branchCount}개(${base.slice(0, 7)}..HEAD) + 작업 트리 ${treeCount}개` : `작업 트리 ${treeCount}개만(기준점을 찾지 못했다 — origin/main 없음)`;
  log(`\n===== [L] 코어 잠금 =====\n범위: ${scope}\n코어 위반 ${hits.length}개\n${hits.join('\n')}`);
  if (hits.length === 0) { process.stdout.write(`L 코어 잠금: ok (${scope})\n`); return 0; }
  // 오너 승인으로 코어를 고친 묶음이 있으면 그 뒤 모든 묶음이 영구히 빨개진다 — 숨기지도, 막지도 않고 적는다
  if (process.env.CORE_EDIT === '1') {
    log(`CORE_EDIT=1 — 승인된 코어 편집으로 보고 통과시킨다(파일 목록은 위)`);
    process.stdout.write(`L 코어 잠금: WARN(승인됨, CORE_EDIT=1) — ${hits.join(', ')}\n`);
    return 0;
  }
  process.stdout.write(`L 코어 잠금: FAIL — ${hits.join(', ')}\n`);
  return 1;
}

if (fs.existsSync(path.join(ROOT, '.env.local'))) {
  // 빌드 오염 실사고(v1.0.34) — 게이트가 가장 먼저 말한다
  log('\n!!! .env.local 이 있습니다 — 빌드 전에 삭제해야 합니다 (docs/DISTRIBUTION-POLICY.md)');
  process.stdout.write('!! .env.local 이 있습니다 — 빌드 오염 위험(v1.0.34 실사고)\n');
}

const flags = {};
flags.T = step('T', '앱 타입', 'npx', ['tsc', '--noEmit']);
flags.T2 = step('T2', 'e2e 타입', 'npx', ['tsc', '-p', 'e2e', '--noEmit']);
flags.B = step('B', '앱 빌드', 'npm', ['run', 'build']);
flags.E = step('E', 'e2e 빌드', 'npm', ['run', 'build:e2e']);
flags.P = 'SKIP'; // 전체 Playwright — 메모리 부족 중단 이력, 오너 지시 뒤에만
process.stdout.write('P 전체 Playwright: SKIP (메모리 규칙)\n');
flags.D = step('D', '배포 불변', 'node', ['scripts/check-distribution-invariants.mjs']);
// 407: 릴리스 경로가 **돌 수 있는 상태인가** — 11-30 에 두 결함이 릴리스 날에야 드러났다
flags.X2 = step('X2', '릴리스 경로', 'node', ['scripts/check-release-path.mjs']);
flags.R = step('R', '라우트', 'node', ['scripts/check-routes.mjs']);
flags.C = step('C', '규칙 커버리지', 'node', ['scripts/check-rule-coverage.mjs']);
flags.V = step('V', '화면 칸 커버리지', 'node', ['scripts/check-testid-coverage.mjs']); // 276
flags.W = step('W', '기록 검증', 'node', ['scripts/check-docs-claims.mjs']); // 283
flags.G = step('G', 'GAP 표 검증', 'node', ['scripts/check-gap-claims.mjs']); // 303
flags.J = step('J', '저장 판정', 'node', ['scripts/check-save-judgment.mjs']); // 304
flags.Y = step('Y', '장식 UI', 'node', ['scripts/check-decorative.mjs']); // 314
flags.X = step('X', '미사용 export', 'node', ['scripts/check-dead-export.mjs']); // 315
flags.A = step('A', '창 접근성 커버리지', 'node', ['scripts/check-modal-a11y.mjs']); // 289
flags.N = step('N', '키보드 경로', 'node', ['scripts/check-keyboard-path.mjs']); // 318
flags.I = step('I', '보이지 않는 글자', 'node', ['scripts/check-invisible-chars.mjs']); // 332
flags.Z = step('Z', '입력칸 가로 넘침', 'node', ['scripts/check-flex-inputs.mjs']); // 362
flags.S = step('S', '스펙 관례', 'node', ['scripts/check-e2e-conventions.mjs']); // 338
// 375(372~374 리뷰 L-7): 노트 가드는 머지(client-ci)·릴리스에만 있었다 — 묶음마다 노트를 고치는데
//      경량 게이트에서는 빠져 있었다. 374 가 더한 **화면 이름 실재** 검사도 여기서 함께 돈다.
flags.H = step('H', '릴리스 노트', 'node', ['scripts/check-release-notes.mjs']); // 375
// F 는 **빌드된 CSS 의 순서**를 보므로 B(앱 빌드) 뒤여야 한다 (333)
flags.F = step('F', '초점 표시', 'node', ['scripts/check-focus-visible.mjs']); // 333
flags.Q = step('Q', '글자 대비', 'node', ['scripts/check-contrast-classes.mjs']); // 326
flags.K = noSmoke ? 'SKIP' : step('K', '스모크', 'npx', ['playwright', 'test', 'e2e/smoke.spec.ts', '--project=chromium', '--workers=1', '--reporter=line']);
if (noSmoke) process.stdout.write('K 스모크: SKIP (--no-smoke)\n');
flags.U = step('U', '업데이터 헬퍼', 'npm', ['run', 'test:updater']);
flags.O = step('O', 'NAS 아웃박스', 'npm', ['run', 'test:outbox']);
flags.M = step('M', '모바일 준비', 'npm', ['run', 'mobile:prepare']);
flags.L = coreLockViolations();

const line = Object.entries(flags).map(([k, v]) => `${k}=${v}`).join(' ');
fs.writeFileSync(flagPath, line + '\n');
process.stdout.write(`\n${line}\n로그: ${path.relative(ROOT, logPath)}\n`);
const failed = Object.entries(flags).filter(([, v]) => v !== 0 && v !== 'SKIP').map(([k]) => k);
if (failed.length > 0) {
  process.stdout.write(`실패한 칸: ${failed.join(', ')} — 로그에서 "===== [칸]" 을 찾아 보세요\n`);
  process.exit(1);
}
