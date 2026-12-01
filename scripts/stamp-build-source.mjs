#!/usr/bin/env node
/**
 * 빌드 지문 도장 — **이 exe 가 어느 커밋에서 나왔는지**를 자산 옆에 적어 둔다 (454)
 *
 * 왜: "자산이 지금 코드에서 나온 것인가" 를 그동안 **시각**으로 재 왔고, 그 방법은 번번이 틀렸다.
 *   - ㉙ 은 커밋 시각으로 세는데, 커밋을 고쳐 쓰면(amend) 빌드보다 뒤가 된다(451·452 에서 겪음).
 *   - `npm run morning` 의 지문 대조는 `dist/` 와 exe 안의 묶음 이름을 겨루는데, `npm run build`
 *     (웹 타깃)와 `electron:build:release`(일렉트론 타깃)의 묶음이 **경로 기준이 달라**(`assets/…`
 *      대 `./…`) 이름이 바뀐다 — 게이트가 빌드를 한 번 돌리면 멀쩡한 자산도 "다시 빌드" 가 됐다.
 *
 * 그래서 빌드 끝에 **커밋 해시**를 적는다. 그 뒤로는 "스탬프 커밋 → HEAD 사이에 `src`·`electron`·
 * `server` 가 바뀌었는가" 라는 **정확한 질문**을 git 에게 할 수 있다(시각이 아니라 내용).
 *
 * 쓰는 곳: `electron:build:release` 끝(자동) · `npm run morning` 이 읽는다.
 * 적는 파일: `release/build-stamp.json`(게시 자산이 아니다 — 올리지 않는다)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STAMP_REL = path.join('release', 'build-stamp.json');

/** asar 안의 `dist/index.html` 이 가리키는 묶음 이름(없으면 null) */
export function entryName(html) {
  const m = /assets\/index-[A-Za-z0-9_-]+\.js|\.\/index-[A-Za-z0-9_-]+\.js/.exec(String(html ?? ''));
  return m ? m[0] : null;
}

/**
 * 스탬프 판정 — 자산이 **지금 코드**에서 나온 것인지.
 * `changed` 는 스탬프 커밋과 HEAD 사이에 바뀐 앱 소스 파일 목록(git 이 준다).
 */
export function stampVerdict({ stamp, head, changed, dirty }) {
  // 도장이 없는 자산(454 앞에 만든 것)은 **거짓이 아니라 모름**이다 — "다시 빌드" 라고 몰아붙이지 않고
  //   모른다고 적는다(가짜 성공 금지의 반대쪽: 가짜 실패도 적지 않는다).
  if (!stamp) return { ok: false, unknown: true, why: '빌드 도장이 없다 — 이 자산이 어느 커밋에서 나왔는지 기계가 말할 수 없다(454 앞의 빌드)' };
  if (!stamp.commit) return { ok: false, unknown: true, why: '빌드 도장에 커밋이 없다 — 출처를 말할 수 없다' };
  if (stamp.dirty) return { ok: false, why: `빌드할 때 작업 트리가 깨끗하지 않았다(도장 커밋 ${stamp.commit.slice(0, 7)}) — 자산이 어떤 코드인지 말할 수 없다` };
  if (changed.length > 0) {
    const head7 = String(head).slice(0, 7);
    return { ok: false, why: `도장 커밋 ${stamp.commit.slice(0, 7)} 뒤로 앱 소스 ${changed.length}개가 바뀌었다(지금 ${head7}): ${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ' …' : ''}` };
  }
  if (dirty) return { ok: false, why: '지금 작업 트리에 커밋하지 않은 앱 소스 고침이 있다 — 자산에는 없는 고침이다' };
  return { ok: true, why: `자산은 ${stamp.commit.slice(0, 7)} 에서 나왔고 그 뒤 앱 소스 고침이 없다` };
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function asarEntryOf(file) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const head = Buffer.alloc(16);
      fs.readSync(fd, head, 0, 16, 0);
      const size = head.readUInt32LE(12);
      const json = Buffer.alloc(size);
      fs.readSync(fd, json, 0, size, 16);
      let node = JSON.parse(json.toString('utf8'));
      for (const seg of ['dist', 'index.html']) node = node.files[seg];
      const body = Buffer.alloc(Number(node.size));
      fs.readSync(fd, body, 0, Number(node.size), 16 + size + Number(node.offset));
      return entryName(body.toString('utf8'));
    } finally { fs.closeSync(fd); }
  } catch { return null; }
}

function main() {
  // 손으로 찍으면 **지금 HEAD** 를 적게 되는데 자산은 그 전 트리에서 나왔을 수 있다 — 그러면 도장이
  //   거짓이 된다(454 에서 실제로 한 번 그랬다). 그래서 빌드 체인에서만 찍는다.
  if (!process.argv.includes('--from-build')) {
    console.error('[stamp-build-source] 이 도장은 빌드가 찍는다 — `npm run electron:build:release` 끝에서 자동으로 돈다.');
    console.error('  (손으로 찍으면 자산이 나온 커밋이 아니라 지금 커밋이 적혀 거짓이 된다. 정말 필요하면 --from-build)');
    process.exit(2);
  }
  const asar = path.join(ROOT, 'release', 'win-unpacked', 'resources', 'app.asar');
  const stamp = {
    commit: git(['rev-parse', 'HEAD']),
    // 앱 소스만 본다 — 문서·스크립트 고침은 exe 안에 들어가지 않는다
    dirty: git(['status', '--porcelain', '--', 'src', 'electron', 'server']).length > 0,
    version: JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version,
    builtAt: new Date().toISOString(),
    asarEntry: asarEntryOf(asar),
    asarMtime: fs.existsSync(asar) ? fs.statSync(asar).mtime.toISOString() : null,
  };
  fs.mkdirSync(path.join(ROOT, 'release'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, STAMP_REL), `${JSON.stringify(stamp, null, 2)}\n`, 'utf8');
  console.log(`[stamp-build-source] ${stamp.version} ← 커밋 ${stamp.commit.slice(0, 7)}${stamp.dirty ? ' (작업 트리 더러움!)' : ''} · 묶음 ${stamp.asarEntry ?? '(asar 없음)'}`);
}

function selftest() {
  let traps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  const clean = { commit: 'abcdef1234', dirty: false };

  ok('도장이 없으면 모른다고 말한다', (() => { const v = stampVerdict({ stamp: null, head: 'x', changed: [], dirty: false }); return !v.ok && v.unknown === true && v.why.includes('도장이 없다'); })());
  ok('도장 뒤 고침은 모름이 아니라 거부다', (() => { const v = stampVerdict({ stamp: { commit: 'abcdef1234', dirty: false }, head: 'f', changed: ['src/a.tsx'], dirty: false }); return !v.ok && !v.unknown; })());
  ok('커밋이 빠진 도장도 거부한다', !stampVerdict({ stamp: { dirty: false }, head: 'x', changed: [], dirty: false }).ok);
  ok('깨끗한 도장 + 고침 없음 = 통과', (() => { const v = stampVerdict({ stamp: clean, head: 'abcdef1234', changed: [], dirty: false }); return v.ok && v.why.includes('abcdef1'); })());
  ok('도장 뒤 앱 소스가 바뀌면 거부', (() => {
    const v = stampVerdict({ stamp: clean, head: 'ffff000', changed: ['src/pages/Auth/Login.tsx'], dirty: false });
    return !v.ok && v.why.includes('1개') && v.why.includes('Login.tsx');
  })());
  ok('바뀐 파일이 많으면 넷만 보여 주고 …', (() => {
    const v = stampVerdict({ stamp: clean, head: 'ffff000', changed: ['a', 'b', 'c', 'd', 'e'], dirty: false });
    return !v.ok && v.why.includes('5개') && v.why.includes('…');
  })());
  ok('빌드할 때 더러웠으면 거부', (() => { const v = stampVerdict({ stamp: { commit: 'abcdef1234', dirty: true }, head: 'abcdef1234', changed: [], dirty: false }); return !v.ok && v.why.includes('깨끗하지 않았다'); })());
  ok('지금 더러우면 거부', (() => { const v = stampVerdict({ stamp: clean, head: 'abcdef1234', changed: [], dirty: true }); return !v.ok && v.why.includes('커밋하지 않은'); })());
  ok('빌드 때 더러움이 지금 더러움보다 먼저 걸린다', stampVerdict({ stamp: { commit: 'abcdef1234', dirty: true }, head: 'abcdef1234', changed: [], dirty: true }).why.includes('깨끗하지 않았다'));

  // 묶음 이름 — 웹 타깃(`assets/…`)과 일렉트론 타깃(`./…`) 두 꼴을 모두 읽는다
  ok('웹 타깃 이름을 읽는다', entryName('<script src="/assets/index-AbC1_2-x.js">') === 'assets/index-AbC1_2-x.js');
  ok('일렉트론 타깃 이름을 읽는다', entryName('<script src="./index-AbC1_2-x.js">') === './index-AbC1_2-x.js');
  ok('없으면 null', entryName('<html></html>') === null && entryName(null) === null);
  console.log(`[stamp-build-source] selftest OK — 덫 ${traps}종 통과(**이 수는 세어서 찍는다**)`);
}

// 이 파일은 `morning-prepare.mjs` 가 **불러 쓴다**(stampVerdict) — 불러올 때 main() 이 돌면
// 그쪽이 죽는다(454 에서 겪음). 그래서 **직접 실행했을 때만** 찍는다.
const runDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (process.argv.includes('--selftest')) selftest();
else if (runDirectly) main();
