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
import os from 'node:os';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['release', 'release-admin'];

/**
 * 설치본 파일 이름에서 버전을 읽는다 — 버전이 없는 이름(포터블 등)은 null.
 *
 * 459(440~447 리뷰 **L-2**): 정규식의 **앵커**(`^…$`)에 덫이 없었다 — 앵커를 떼도 덫 일곱이
 * 전부 통과했다(즉 "이름 앞뒤에 뭐가 붙어도 지운다" 로 바뀌어도 조용했다). 아래 덫에
 * `복사본-TroiareukeCRM-Setup-1.0.63.exe`·`TroiareukeCRM-Setup-1.0.63.exe.bak2` 를 넣었다.
 */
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

/**
 * 한 폴더를 정리한다 — **지우는 쪽**까지 덫으로 잴 수 있게 꺼냈다
 * (452, 440~447 리뷰 **M-2**: "판정 함수에만 덫이 있고 정작 지우는 `main()` 은 아무도 보지 않는다").
 * 돌려주는 것: 지운(또는 지울) 이름과 바이트. `dry` 면 **아무것도 지우지 않는다**.
 */
export function pruneDir(dir, current, { dry = false, log = () => {} } = {}) {
  const out = { names: [], bytes: 0 };
  if (!fs.existsSync(dir)) return out;
  const names = fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile());
  for (const n of pruneList(names, current)) {
    const p = path.join(dir, n);
    // 경로 안전 — 그 폴더 밖이면 멈춘다(실수로 다른 폴더를 지우지 않게).
    // 459(리뷰 **L-3**): 이 `throw` 는 **지금 구조에서는 도달 불가**다 — 이름은 `readdirSync` 가
    //   준 한 토막이라 `path.join` 이 폴더를 벗어나게 만들 수 없다. 그래도 남긴다: 나중에 누군가
    //   `pruneList` 에 하위 경로를 넘기게 바꾸면 **그때 이 줄이 막는다**(방어적 깊이). 덫으로는
    //   재현할 수 없으므로 덫을 만들지 않고 **도달 불가라는 사실을 여기 적는다**(헛도는 덫 금지).
    if (!p.startsWith(dir + path.sep)) throw new Error(`경로가 ${dir} 를 벗어났다: ${p}`);
    out.bytes += fs.statSync(p).size;
    if (!dry) fs.rmSync(p);
    out.names.push(n);
    log(`  ${dry ? '[dry] ' : ''}지움 ${path.basename(dir)}/${n}`);
  }
  return out;
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const current = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  let removed = 0, bytes = 0;
  for (const d of DIRS) {
    const r = pruneDir(path.join(ROOT, d), current, { dry, log: m => console.log(m) });
    removed += r.names.length;
    bytes += r.bytes;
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
  // 459(리뷰 L-2): **앵커**를 지키는 덫 — 앞이나 뒤에 뭐가 붙은 이름은 설치본이 아니다
  ok('이름 앞에 뭐가 붙으면 고르지 않는다', pruneList(['복사본-TroiareukeCRM-Setup-1.0.63.exe'], '1.0.64').length === 0);
  ok('이름 뒤에 뭐가 붙으면 고르지 않는다', pruneList(['TroiareukeCRM-Setup-1.0.63.exe.bak2', 'TroiareukeCRM-Setup-1.0.63.exe.blockmap.old'], '1.0.64').length === 0);
  ok('버전 자리에 네 토막은 고르지 않는다', pruneList(['TroiareukeCRM-Setup-1.0.63.1.exe'], '1.0.64').length === 0);
  ok('버전을 읽는다', setupVersionOf('TroiareukeCRM-Setup-1.0.59.exe') === '1.0.59' && setupVersionOf('트로이아르케 CRM.exe') === null);
  ok('여럿이면 여럿을 고른다', pruneList(['TroiareukeCRM-Setup-1.0.62.exe', 'TroiareukeCRM-Setup-1.0.63.exe', 'TroiareukeCRM-Setup-1.0.64.exe'], '1.0.64').length === 2);

  // ── 여기서부터는 **정말 지우는 쪽**을 잰다(452, 리뷰 M-2) — 임시 폴더에 가짜 빌드를 만들어 본다
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prune-selftest-'));
  const put = (n, bytes = 3) => { fs.writeFileSync(path.join(tmp, n), 'x'.repeat(bytes)); return n; };
  const alive = n => fs.existsSync(path.join(tmp, n));
  try {
    put('TroiareukeCRM-Setup-1.0.63.exe', 10);
    put('TroiareukeCRM-Setup-1.0.63.exe.blockmap', 5);
    put('TroiareukeCRM-Setup-1.0.64.exe', 10);
    put('트로이아르케 CRM.exe', 7);
    put('latest.yml');
    fs.mkdirSync(path.join(tmp, 'win-unpacked'));
    put(path.join('win-unpacked', 'app.asar'), 4);

    const dry = pruneDir(tmp, '1.0.64', { dry: true });
    ok('dry-run 은 이름을 고르고도 지우지 않는다', dry.names.length === 2 && alive('TroiareukeCRM-Setup-1.0.63.exe'));
    ok('dry-run 이 바이트를 센다', dry.bytes === 15);

    const real = pruneDir(tmp, '1.0.64', { log: () => {} });
    ok('구버전 설치본과 blockmap 을 정말 지운다', !alive('TroiareukeCRM-Setup-1.0.63.exe') && !alive('TroiareukeCRM-Setup-1.0.63.exe.blockmap'));
    ok('지금 버전 설치본은 살아 있다', alive('TroiareukeCRM-Setup-1.0.64.exe'));
    ok('포터블 exe 와 매니페스트는 살아 있다', alive('트로이아르케 CRM.exe') && alive('latest.yml'));
    ok('폴더(win-unpacked)와 그 안은 건드리지 않는다', fs.existsSync(path.join(tmp, 'win-unpacked', 'app.asar')));
    ok('지운 수와 바이트를 돌려준다', real.names.length === 2 && real.bytes === 15);
    ok('두 번 돌려도 지울 것이 없다', pruneDir(tmp, '1.0.64').names.length === 0);
    ok('없는 폴더는 조용히 0', pruneDir(path.join(tmp, '없는폴더'), '1.0.64').names.length === 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`[prune-old-builds] selftest OK — 덫 ${traps}종 통과(**이 수는 세어서 찍는다**)`);
}

if (process.argv.includes('--selftest')) selftest();
else main();
