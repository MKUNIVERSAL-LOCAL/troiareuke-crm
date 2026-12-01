#!/usr/bin/env node
/**
 * 구버전 빌드 산출물 정리 — **최신만 남긴다** (445, 오너 상시 지시 2026-12-01)
 *
 * 오너 말: "최신을 만들때 구버전은 항상 그냥 지워줘 … 항상 이렇게 진행해서 구파일들이 남아있지
 * 않게 해줘." 손으로 하면 잊는다(11-30 에 `release\` 에 1.0.50~1.0.63 **14종 1.50GB** 가 쌓여
 * 있었고, 오너 바탕화면의 아이콘 하나는 **이틀 전 빌드**를 가리키고 있었다). 그래서 빌드 뒤에
 * 자동으로 돈다.
 *
 * 지우는 것: `release/`·`release-admin/` 의 `TroiareukeCRM-Setup-<버전>.exe`(+`.blockmap`) 중
 *            **지금 `package.json` 버전이 아닌 것** 전부.
 * **건드리지 않는 것**(게시 자산·데이터):
 *   - `win-unpacked/`·`portable-update/`·`latest.yml`·`builder-debug.yml`
 *   - 포터블 exe(`트로이아르케 CRM.exe` 등 버전이 이름에 없는 것)
 *   - 그 두 폴더(`release`·`release-admin`) 밖의 어떤 것도 — 경로를 벗어나면 멈춘다.
 *
 * `--dry-run` 으로 지우지 않고 목록만 찍는다. `--selftest` 는 아래 덫으로 판정 함수를 시험한다.
 */
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['release', 'release-admin'];

/** 설치본 파일 이름에서 버전을 읽는다 — 버전이 없는 이름(포터블 등)은 null */
export function setupVersionOf(name) {
  const m = /^TroiareukeCRM-Setup-(\d+\.\d+\.\d+)\.exe(\.blockmap)?$/.exec(name);
  return m ? m[1] : null;
}

/**
 * 지울 목록 — **지금 버전이 아닌 설치본만**. 그 밖의 이름은 한 개도 고르지 않는다.
 * (덫: 포터블·매니페스트·폴더 이름을 넣어도 비어 있어야 한다)
 */
export function pruneList(names, current) {
  return names.filter(n => {
    const v = setupVersionOf(n);
    return v !== null && v !== current;
  });
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const current = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  let removed = 0, bytes = 0;
  for (const d of DIRS) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) continue;
    const names = fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile());
    const kill = pruneList(names, current);
    for (const n of kill) {
      const p = path.join(dir, n);
      // 경로 안전 — ROOT/release* 밖이면 멈춘다(실수로 다른 폴더를 지우지 않게)
      if (!p.startsWith(path.join(ROOT, d) + path.sep)) throw new Error(`경로가 ${d} 를 벗어났다: ${p}`);
      bytes += fs.statSync(p).size;
      if (!dry) fs.rmSync(p);
      removed += 1;
      console.log(`  ${dry ? '[dry] ' : ''}지움 ${d}/${n}`);
    }
  }
  console.log(`[prune-old-builds] 지금 버전 ${current} 만 남긴다 — ${dry ? '지울 것' : '지운 것'} ${removed}개 · ${(bytes / 1024 / 1024 / 1024).toFixed(2)}GB`);
}

function selftest() {
  let traps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  ok('구버전 설치본을 고른다', pruneList(['TroiareukeCRM-Setup-1.0.63.exe'], '1.0.64').length === 1);
  ok('지금 버전은 남긴다', pruneList(['TroiareukeCRM-Setup-1.0.64.exe'], '1.0.64').length === 0);
  ok('blockmap 도 같이 고른다', pruneList(['TroiareukeCRM-Setup-1.0.63.exe.blockmap'], '1.0.64').length === 1);
  ok('지금 버전의 blockmap 은 남긴다', pruneList(['TroiareukeCRM-Setup-1.0.64.exe.blockmap'], '1.0.64').length === 0);
  ok('포터블 exe 는 건드리지 않는다', pruneList(['트로이아르케 CRM.exe', '트로이아르케 CRM 어드민.exe'], '1.0.64').length === 0);
  ok('매니페스트는 건드리지 않는다', pruneList(['latest.yml', 'builder-debug.yml', 'mobile-latest.json'], '1.0.64').length === 0);
  ok('비슷한 이름에 속지 않는다', pruneList(['TroiareukeCRM-Setup-1.0.64.exe.bak', 'TroiareukeCRM-Setup.exe', 'Setup-1.0.63.exe'], '1.0.64').length === 0);
  ok('버전을 읽는다', setupVersionOf('TroiareukeCRM-Setup-1.0.59.exe') === '1.0.59' && setupVersionOf('트로이아르케 CRM.exe') === null);
  ok('여럿이면 여럿을 고른다', pruneList(['TroiareukeCRM-Setup-1.0.62.exe', 'TroiareukeCRM-Setup-1.0.63.exe', 'TroiareukeCRM-Setup-1.0.64.exe'], '1.0.64').length === 2);
  console.log(`[prune-old-builds] selftest OK — 덫 ${traps}종 통과(**이 수는 세어서 찍는다**)`);
}

if (process.argv.includes('--selftest')) selftest();
else main();
