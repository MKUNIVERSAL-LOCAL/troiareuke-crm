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
 *   ④ **npm 을 띄우는 방식이 이 Node 에서 실제로 된다** — 러너가 쓰는 것과 같은 모양으로
 *      값싼 명령(`npm --version`)을 한 번 띄워 본다. ①의 재발을 그 자리에서 잡는다.
 *   ⑤ 러너가 `.cmd` 를 **직접** 띄우지 않는다(`npm.cmd`·`npx.cmd` 리터럴 금지 — ①의 원인 모양)
 *
 * 하지 않는 것: 실제 릴리스 단계 실행(빌드·게시·NAS)·네트워크. `--dry-run` 과 존재 확인뿐이다.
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

/** 러너가 부르는 대상을 뽑는다 — npm 스크립트 이름과 scripts/*.mjs 파일 이름 */
export function targetsOf(src) {
  const npmNames = [...src.matchAll(/npm\('([^']+)'\)/g)].map(m => m[1]);
  const nodeFiles = [...src.matchAll(/node\('([^']+)'/g)].map(m => m[1]);
  return { npmNames, nodeFiles };
}

/** `.cmd` 를 직접 띄우는 모양이 남아 있는가 (⑤) — 주석은 빼고 코드만 본다 */
export function cmdLiterals(src) {
  const code = src.split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  return [...code.matchAll(/['"`]([a-z]+\.cmd)['"`]/g)].map(m => m[1]);
}

export function pathProblems({ src, scriptExists, fileExists, steps, spawnWorks }) {
  const out = [];
  const { npmNames, nodeFiles } = targetsOf(src);
  if (npmNames.length === 0 && nodeFiles.length === 0) {
    out.push(`${RUNNER}: 단계가 부르는 대상을 한 개도 읽지 못했다 — 이 검사가 아무것도 보지 않는다(407)`);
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
  if (steps === null) out.push(`${RUNNER} --dry-run 이 단계 목록을 내지 못했다 — 릴리스 러너가 아예 돌지 않는 상태다(407)`);
  else if (steps < 1) out.push(`${RUNNER} --dry-run 이 단계 0개를 냈다 — 0개 완료를 성공처럼 보이지 않게 하려면 이 자리에서 멈춘다(407)`);
  if (spawnWorks === false) {
    out.push(`이 Node(${process.version})에서 **러너가 쓰는 방식으로 npm 을 띄울 수 없다** — 릴리스가 첫 단계에서 죽는다. 2026-11-30 실사고와 같은 모양이다(407)`);
  }
  return out;
}

function liveInputs() {
  const pkg = JSON.parse(read('package.json'));
  // ① 단계 목록 — `--dry-run` 은 아무것도 바꾸지 않는다(러너 머리말에 그렇게 적혀 있고 실측으로 확인했다)
  let steps = null;
  try {
    const out = execFileSync('node', [path.join('scripts', 'release-run.mjs'), '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
    const m = /단계 (\d+)개/.exec(out);
    steps = m ? Number(m[1]) : null;
  } catch { steps = null; }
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
  bite('단계 목록을 못 내면 잡는다', { steps: null }, /단계 목록을 내지 못했다/);
  bite('단계 0개도 잡는다', { steps: 0 }, /단계 0개를 냈다/);
  bite('npm 을 띄울 수 없으면 잡는다', { spawnWorks: false }, /npm 을 띄울 수 없다/);
  bite('대상을 한 개도 못 읽으면 잡는다', { src: '// 아무 호출도 없다' }, /한 개도 읽지 못했다/);
  ok('주석 안의 npm.cmd 는 잡지 않는다', cmdLiterals("// 전에는 'npm.cmd' 를 띄웠다\nconst x = 1;").length === 0);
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
