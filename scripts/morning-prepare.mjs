#!/usr/bin/env node
/**
 * 아침 준비 한 줄 — 지점에 오늘 낼 것이 준비됐는지 재고, **오너가 누를 한 줄만** 남긴다 (452)
 *
 * 오너 말(12-01): "지점에 매일매일 개발함과 동시에 업데이트를 할수 있도록 매일 오전 09시에 신호를
 * 쏴주면 좋겠어." 고른 방식은 **"매일 9시에 준비해 내고 한 줄은 오너가 누른다"** 다. 지점 앱은
 * **이미 10분마다** 채널을 보고 받아 두고 종료 때 적용하므로(코어 `electron/portable-updater.cjs`),
 * 고칠 것은 지점 쪽이 아니라 **내가 아침마다 같은 순서로 재는 일**이다. 그 순서를 손으로 하면
 * 빠뜨린다 — 그래서 이 스크립트가 센다.
 *
 * 하는 일(**읽기만 한다** — 아무것도 올리지 않고 아무것도 지우지 않는다):
 *  ① 브랜치·작업 트리·`.env.local` 확인 (§5 오염 exe 실사고 방지)
 *  ② 버전 셋 대조 — `package.json`(코드) · `release/portable-update/latest.json`(게시 대기 자산) ·
 *     **라이브 채널**(지점이 실제로 받는 곳)
 *  ③ **수정 시각 사슬** — src·electron → dist → `app.asar` → 게시 대기 exe 가 순서대로 새로운지.
 *     뒤집혀 있으면 "검증한 자산" 이 지금 소스에서 나온 것이 아니다.
 *  ④ 판정과 **다음 한 줄**을 찍는다. 게시 한 줄은 전 지점에 자동으로 퍼지므로 **오너가 누른다**(정책 §6).
 *
 * 사용: `npm run morning` · `--no-net`(채널 확인 생략) · `--selftest`(판정 함수 덫)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { stampVerdict } from './stamp-build-source.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHANNEL = 'https://crm-update.mkcorp.familyds.com/portable/latest.json';
const PUBLISH_LINE = 'node scripts/release-run.mjs --from=github';

/**
 * 시각 사슬 — `steps` 는 **낡은 것부터 새 것 순서**로 와야 한다. 뒤집힌 자리를 말로 돌려준다.
 * (시각을 모르는 칸(null)은 "없다" 로 따로 신고한다 — 모르면서 통과시키지 않는다)
 */
export function chainProblems(steps) {
  const out = [];
  for (const s of steps) if (s.mtime === null || s.mtime === undefined) out.push(`${s.name} 이 없다 — 빌드가 필요하다`);
  const known = steps.filter(s => typeof s.mtime === 'number');
  for (let i = 1; i < known.length; i += 1) {
    const prev = known[i - 1], cur = known[i];
    if (cur.mtime < prev.mtime) out.push(`${cur.name} 이 ${prev.name} 보다 낡았다 — 자산이 지금 소스에서 나온 것이 아니다`);
  }
  return out;
}

/**
 * 454: 지문 대조를 **빌드 도장**으로 바꿨다 — `dist/` 는 `npm run build`(웹 타깃, `assets/…`)와
 * `electron:build:release`(일렉트론 타깃, `./…`)가 **서로 다른 묶음 이름**을 만든다. 게이트가 빌드를
 * 한 번 돌리면 멀쩡한 자산도 "다시 빌드" 로 보였다(453 뒤에 실제로 그랬다). 아래 두 함수는 도장이
 * 없는 옛 자산을 위해 남겨 두고, 판정은 `stampVerdict()` 가 한다.
 */
/** `dist/index.html` 이 가리키는 묶음 파일 이름 — 빌드마다 내용에 따라 바뀌는 지문이다 */
export function entryName(html) {
  const m = /assets\/index-[A-Za-z0-9_-]+\.js/.exec(String(html ?? ''));
  return m ? m[0] : null;
}

/**
 * exe 안의 앱이 **지금 dist 와 같은 것인지** — 시각이 아니라 **내용**으로 본다(452).
 * 왜 시각으로 보지 않는가: 어드민 빌드가 끝에 `dist` 를 한 번 더 만들어서, 같은 소스에서 나온
 * 자산도 "dist 가 asar 보다 새롭다" 가 된다. 지문이 같으면 같은 앱이다.
 */
export function fingerprintProblems(distEntry, asarEntry) {
  if (!distEntry) return ['dist/index.html 에서 묶음 이름을 읽지 못했다 — 빌드가 필요하다'];
  if (!asarEntry) return ['app.asar 안의 dist/index.html 을 읽지 못했다 — 빌드가 필요하다'];
  if (distEntry !== asarEntry) return [`exe 안의 앱(${asarEntry})이 지금 dist(${distEntry})와 다르다 — 자산이 지금 소스에서 나온 것이 아니다`];
  return [];
}

/**
 * 아침 판정 — **상태 하나**와 **다음 한 줄**로 줄인다.
 *  hold    : 재기 전에 내가 치울 것이 있다(오염·브랜치·작업 트리)
 *  rebuild : 자산이 지금 코드가 아니다 — 내가 다시 빌드한다
 *  unknown : 다 맞는데 **라이브 채널을 확인하지 못했다**(가짜 성공 금지)
 *  publish : 낼 것이 있다 — 오너가 한 줄을 누른다
 *  done    : 라이브가 이미 지금 버전이다 — 오늘 낼 것이 없다
 */
export function morningPlan(f) {
  const r = [];
  const unknowns = f.unknowns ?? [];
  if (f.envLocal) {
    r.push('`.env.local` 이 있다 — 이대로 빌드하면 서버 연결이 빠진 오염 exe 가 나간다(v1.0.34 실사고)');
    return { status: 'hold', reasons: r, ownerLine: null, mine: '.env.local 을 지우고 다시 빌드한다' };
  }
  if (f.branch !== 'main') {
    r.push(`지금 브랜치가 \`${f.branch}\` 다 — 게시는 main 에서만 한다`);
    return { status: 'hold', reasons: r, ownerLine: null, mine: 'main 으로 옮긴 뒤 다시 잰다' };
  }
  if (f.dirty) {
    r.push('작업 트리에 커밋하지 않은 고침이 있다 — 자산과 기록이 어긋난다');
    return { status: 'hold', reasons: r, ownerLine: null, mine: '커밋하거나 되돌린 뒤 다시 잰다' };
  }
  if (f.chain.length > 0) {
    r.push(...f.chain);
    return { status: 'rebuild', reasons: r, ownerLine: null, mine: 'npm run electron:build:release && npm run electron:portable:prepare' };
  }
  if (f.codeVersion !== f.stagedVersion) {
    r.push(`코드는 ${f.codeVersion} 인데 게시 대기 자산은 ${f.stagedVersion} 다`);
    return { status: 'rebuild', reasons: r, ownerLine: null, mine: 'npm run electron:build:release && npm run electron:portable:prepare' };
  }
  if (f.liveVersion === null) {
    r.push('라이브 채널을 읽지 못했다 — 지점이 지금 무엇을 받는지 확인하지 못했다');
    r.push(...unknowns);
    return { status: 'unknown', reasons: r, ownerLine: PUBLISH_LINE, mine: '채널을 다시 확인한다(NAS 가 깨어 있는지)' };
  }
  // 454: **모르는 것**(자산 출처를 말해 줄 도장이 없다)은 막지도, 됐다고도 하지 않는다
  if (unknowns.length > 0 && f.liveVersion !== f.codeVersion) {
    r.push(...unknowns);
    r.push(`지점은 ${f.liveVersion} 를 받고 있고 검증이 끝난 ${f.codeVersion} 가 올라갈 차례다 — 다만 위의 것은 기계가 확인하지 못했다`);
    return { status: 'unknown', reasons: r, ownerLine: PUBLISH_LINE, mine: null };
  }
  if (f.liveVersion === f.codeVersion) {
    r.push(`라이브 채널도 ${f.liveVersion} 다 — 지점은 이미 오늘 것을 받고 있다`);
    return { status: 'done', reasons: r, ownerLine: null, mine: null };
  }
  r.push(`지점은 ${f.liveVersion} 를 받고 있고, 검증이 끝난 ${f.codeVersion} 가 올라갈 차례다`);
  return { status: 'publish', reasons: r, ownerLine: PUBLISH_LINE, mine: null };
}

function newestUnder(dir, exts) {
  if (!fs.existsSync(dir)) return null;
  let best = null;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (exts && !exts.some(x => e.name.endsWith(x))) continue;
      const t = fs.statSync(p).mtimeMs;
      if (best === null || t > best) best = t;
    }
  };
  walk(dir);
  return best;
}

function mtimeOf(rel) {
  const p = path.join(ROOT, rel);
  return fs.existsSync(p) ? fs.statSync(p).mtimeMs : null;
}

/** asar 안의 한 파일을 읽는다 — 헤더(JSON)만 파싱한다. 못 읽으면 null */
function asarRead(file, rel) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const head = Buffer.alloc(16);
      fs.readSync(fd, head, 0, 16, 0);
      const size = head.readUInt32LE(12);
      const json = Buffer.alloc(size);
      fs.readSync(fd, json, 0, size, 16);
      let node = JSON.parse(json.toString('utf8'));
      for (const seg of rel.split('/')) node = node.files[seg];
      const body = Buffer.alloc(Number(node.size));
      fs.readSync(fd, body, 0, Number(node.size), 16 + size + Number(node.offset));
      return body.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch { return null; }
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function jsonVersion(rel) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')).version ?? null; } catch { return null; }
}

async function liveVersion() {
  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(CHANNEL, { signal: ac.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!r.ok) return null;
    return (await r.json()).version ?? null;
  } catch { return null; }
}

const STAMP = t => (t === null ? '없음' : new Date(t).toLocaleString('ko-KR', { hour12: false }));

async function main() {
  const noNet = process.argv.includes('--no-net');
  const now = new Date();
  const srcT = newestUnder(path.join(ROOT, 'src'), ['.ts', '.tsx', '.css']);
  const elecT = newestUnder(path.join(ROOT, 'electron'), ['.cjs', '.js']);
  const asarPath = path.join(ROOT, 'release', 'win-unpacked', 'resources', 'app.asar');
  const steps = [
    { name: 'src/electron 의 가장 새 파일', mtime: Math.max(srcT ?? 0, elecT ?? 0) || null },
    { name: 'dist (웹 번들)', mtime: newestUnder(path.join(ROOT, 'dist', 'assets'), null) },
  ];
  const tail = [
    { name: 'app.asar (exe 안의 앱)', mtime: mtimeOf(path.join('release', 'win-unpacked', 'resources', 'app.asar')) },
    { name: '게시 대기 포터블 exe', mtime: mtimeOf(path.join('release', 'portable-update', 'TroiareukeCRM-portable.exe')) },
  ];
  const distEntry = entryName(fs.existsSync(path.join(ROOT, 'dist', 'index.html')) ? fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8') : null);
  const asarEntry = entryName(asarRead(asarPath, 'dist/index.html'));
  // 454: 자산이 어느 커밋에서 나왔는지는 **도장**이 말한다(시각·웹타깃 지문에 속지 않는다)
  const stampPath = path.join(ROOT, 'release', 'build-stamp.json');
  let stamp = null;
  try { stamp = JSON.parse(fs.readFileSync(stampPath, 'utf8')); } catch { stamp = null; }
  const head = git(['rev-parse', 'HEAD']);
  const changed = stamp?.commit
    ? git(['diff', '--name-only', `${stamp.commit}..HEAD`, '--', 'src', 'electron', 'server']).split('\n').filter(Boolean)
    : [];
  const verdict = stampVerdict({ stamp, head, changed, dirty: git(['status', '--porcelain', '--', 'src', 'electron', 'server']).length > 0 });
  const unknowns = verdict.ok || !verdict.unknown ? [] : [verdict.why];
  const facts = {
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
    dirty: git(['status', '--porcelain', '--', 'src', 'electron', 'server', 'package.json']).length > 0,
    envLocal: fs.existsSync(path.join(ROOT, '.env.local')),
    codeVersion: jsonVersion('package.json'),
    stagedVersion: jsonVersion(path.join('release', 'portable-update', 'latest.json')),
    liveVersion: noNet ? null : await liveVersion(),
    chain: [...(verdict.ok || verdict.unknown ? [] : [verdict.why]), ...chainProblems(tail)],
    unknowns,
  };
  const plan = morningPlan(facts);

  console.log(`\n■ 아침 준비 — ${now.toLocaleString('ko-KR', { hour12: false })}`);
  console.log(`  브랜치 ${facts.branch} · 앱 소스 커밋 대기 ${facts.dirty ? '있음' : '없음'} · .env.local ${facts.envLocal ? '있음(위험)' : '없음'}`);
  console.log(`  버전 — 코드 ${facts.codeVersion} · 게시 대기 자산 ${facts.stagedVersion ?? '없음'} · 라이브 ${facts.liveVersion ?? (noNet ? '건너뜀' : '확인 못 함')}`);
  for (const s of [...steps, ...tail]) console.log(`  시각 — ${s.name}: ${STAMP(s.mtime)}`);
  console.log(`  지문 — dist ${distEntry ?? '없음'} · exe 안 ${asarEntry ?? '없음'}`);
  console.log(`  도장 — ${verdict.why}`);
  console.log(`\n  판정: ${plan.status}`);
  for (const line of plan.reasons) console.log(`   - ${line}`);
  if (plan.mine) console.log(`\n  내가 할 일: ${plan.mine}`);
  if (plan.ownerLine) {
    console.log('\n  ┌─ 오너가 누를 한 줄 (전 지점에 자동으로 퍼진다 — 정책 §6) ─┐');
    console.log(`  │  ! ${plan.ownerLine}`);
    console.log('  └──────────────────────────────────────────────────────────┘');
  }
  console.log('');
  // 상태는 종료 코드로도 알린다 — 다른 명령에 이어 붙여도 "준비됨" 이 조용히 지나가지 않게.
  if (plan.status === 'hold' || plan.status === 'rebuild') process.exit(2);
}

function selftest() {
  let traps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  const base = { branch: 'main', dirty: false, envLocal: false, codeVersion: '1.0.65', stagedVersion: '1.0.65', liveVersion: '1.0.64', chain: [] };

  ok('낼 것이 있으면 게시 한 줄을 준다', (() => { const p = morningPlan(base); return p.status === 'publish' && p.ownerLine === PUBLISH_LINE && p.mine === null; })());
  ok('라이브가 같으면 낼 것이 없다', (() => { const p = morningPlan({ ...base, liveVersion: '1.0.65' }); return p.status === 'done' && p.ownerLine === null; })());
  ok('채널을 못 읽으면 unknown — 성공으로 적지 않는다', (() => { const p = morningPlan({ ...base, liveVersion: null }); return p.status === 'unknown' && /읽지 못했다/.test(p.reasons.join('')); })());
  // 454: 도장이 없어 **모르는** 것은 막지도 않고 됐다고도 하지 않는다
  ok('모르는 것이 있으면 unknown 이지만 한 줄은 준다', (() => { const p = morningPlan({ ...base, unknowns: ['도장이 없다'] }); return p.status === 'unknown' && p.ownerLine === PUBLISH_LINE && p.reasons.includes('도장이 없다'); })());
  ok('모름은 확실한 어긋남보다 약하다', morningPlan({ ...base, unknowns: ['도장이 없다'], chain: ['자산이 다르다'] }).status === 'rebuild');
  ok('이미 같은 버전이면 모름이 있어도 done', morningPlan({ ...base, liveVersion: '1.0.65', unknowns: ['도장이 없다'] }).status === 'done');
  ok('채널도 못 읽고 모름도 있으면 둘 다 적는다', (() => { const p = morningPlan({ ...base, liveVersion: null, unknowns: ['도장이 없다'] }); return p.reasons.length === 2; })());
  ok('.env.local 이 있으면 멈춘다', (() => { const p = morningPlan({ ...base, envLocal: true }); return p.status === 'hold' && p.ownerLine === null; })());
  ok('오염이 브랜치보다 먼저 걸린다', morningPlan({ ...base, envLocal: true, branch: 'wip' }).reasons.join('').includes('.env.local'));
  ok('main 이 아니면 멈춘다', morningPlan({ ...base, branch: 'wip' }).status === 'hold');
  ok('커밋 대기가 있으면 멈춘다', morningPlan({ ...base, dirty: true }).status === 'hold');
  ok('버전이 어긋나면 다시 빌드', (() => { const p = morningPlan({ ...base, stagedVersion: '1.0.64' }); return p.status === 'rebuild' && p.ownerLine === null && p.mine.includes('electron:build:release'); })());
  ok('사슬이 뒤집히면 버전이 같아도 다시 빌드', (() => { const p = morningPlan({ ...base, chain: ['dist 가 낡았다'] }); return p.status === 'rebuild' && p.reasons.includes('dist 가 낡았다'); })());
  ok('게시 한 줄은 오너 것이다 — 자동으로 돌리는 꼴을 주지 않는다', !/npm run|release:all/.test(PUBLISH_LINE) && PUBLISH_LINE.includes('--from=github'));

  // 사슬 함수
  ok('순서가 맞으면 조용하다', chainProblems([{ name: 'a', mtime: 1 }, { name: 'b', mtime: 2 }, { name: 'c', mtime: 3 }]).length === 0);
  ok('같은 시각은 통과한다', chainProblems([{ name: 'a', mtime: 5 }, { name: 'b', mtime: 5 }]).length === 0);
  ok('뒤집힌 자리를 이름으로 말한다', (() => { const p = chainProblems([{ name: 'src', mtime: 9 }, { name: 'dist', mtime: 2 }]); return p.length === 1 && p[0].startsWith('dist 이 src 보다'); })());
  ok('뒤집힌 자리가 둘이면 둘을 말한다', chainProblems([{ name: 'a', mtime: 9 }, { name: 'b', mtime: 2 }, { name: 'c', mtime: 1 }]).length === 2);
  ok('없는 칸은 "없다" 로 신고한다', (() => { const p = chainProblems([{ name: 'a', mtime: 1 }, { name: 'asar', mtime: null }]); return p.length === 1 && p[0].includes('asar 이 없다'); })());
  ok('없는 칸은 건너뛰고 나머지 순서를 본다', chainProblems([{ name: 'a', mtime: 9 }, { name: 'b', mtime: null }, { name: 'c', mtime: 1 }]).length === 2);

  // 지문(452) — 어드민 빌드가 dist 를 다시 만들어도 **내용이 같으면** 통과해야 한다
  ok('묶음 이름을 읽는다', entryName('<script src="/assets/index-AbC1_2-x.js"></script>') === 'assets/index-AbC1_2-x.js');
  ok('없는 글에서는 null', entryName('<html></html>') === null && entryName(null) === null);
  ok('지문이 같으면 조용하다', fingerprintProblems('assets/index-A.js', 'assets/index-A.js').length === 0);
  ok('지문이 다르면 이름 둘을 보여 준다', (() => {
    const p = fingerprintProblems('assets/index-NEW.js', 'assets/index-OLD.js');
    return p.length === 1 && p[0].includes('index-OLD.js') && p[0].includes('index-NEW.js');
  })());
  ok('dist 를 못 읽으면 그 말로 신고한다', (() => { const p = fingerprintProblems(null, 'assets/index-A.js'); return p.length === 1 && p[0].includes('dist/index.html'); })());
  ok('asar 을 못 읽으면 그 말로 신고한다', (() => { const p = fingerprintProblems('assets/index-A.js', null); return p.length === 1 && p[0].includes('app.asar'); })());
  console.log(`[morning-prepare] selftest OK — 덫 ${traps}종 통과(**이 수는 세어서 찍는다**)`);
}

if (process.argv.includes('--selftest')) selftest();
else await main();
