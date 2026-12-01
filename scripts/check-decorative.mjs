#!/usr/bin/env node
/**
 * 장식 UI 가드 (314) — `npm run check:decorative`
 *
 * 왜: CLAUDE.md 2절이 금지하는 것 중 하나가 **"동작하는 척" 하는 요소**다 — onClick 없는 단추,
 *     저장되지 않는 입력칸, 상태와 무관한 배지. 지점 직원은 눌러 보고 "아무 일도 안 일어났다" 를
 *     고장으로 읽거나, 더 나쁘게는 **눌렀으니 됐다고 믿는다**.
 *     **316(312~315 리뷰 M-1) 정정**: 314 는 이 자리에 "117~119 리뷰 #H4 가 실제로 그 길이었다" 고
 *     적었는데 **이 가드가 잡을 수 있는 종류가 아니다** — #H4 의 단추들은 onClick 이 **있었고**
 *     이동한 경로가 권한 밖이라 막다른 길이었다. 그 종류는 역할 게이트와 스펙이 본다.
 *     이 가드의 동기는 CLAUDE.md 2절 자체로 충분하다.
 *     284~312 는 "화면이 사실이 아닌 말을 하는 것" 을 저장 판정·기록·배너 쪽에서 기계에 맡겼다.
 *     이 가드는 같은 원칙을 **입력 요소**에 적용한다.
 *
 * 하는 일: src 의 .tsx 파일에서 `<button`·`<input` 여는 태그를 모아
 *   - 단추: `onClick`·`onPointerDown`·`onMouseDown`·`onKeyDown`·`type="submit"`·`disabled`·`{...props}` 중 하나가 있어야 한다.
 *   - 입력칸: `onChange`·`readOnly`·`disabled`·`ref=`·`defaultValue`·`type="file"`·`type="hidden"`·`{...` 중 하나가 있어야 한다.
 *   주석은 먼저 지운다 — 설명문에 적힌 `<input type="date">` 를 코드로 세면 거짓 경보가 된다
 *   (305·306·311 에서 같은 함정을 세 번 만났다).
 *
 * 한계(정직하게): **있는지**만 본다. `onClick={() => {}}` 처럼 빈 함수를 넣으면 통과한다 —
 *   그 종류는 스펙(화면 칸 커버리지 `check:testids`)과 리뷰가 본다. 또 `<div onClick>` 같은
 *   단추 아닌 요소는 보지 않는다 — **318 까지 그쪽을 보는 가드가 없었다**(창만 보는 `check:modal-a11y`
 *   뿐이었는데 이 줄은 "접근성 가드가 그쪽을 본다" 고 적고 있었다). 지금은 `check:keyboard`(318)가 본다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blankComments } from './lib/blank-comments.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');

/** 동작이 없어도 되는 자리 — 이유가 사실이어야 하고, 자리가 사라지면 이 목록도 지워야 한다 */
const ALLOWED = [];

// 321: 중괄호는 escape 한다 — `{0}` 같은 모양이면 **수량자**로 읽혀 엉뚱한 것을 찾는다
// (키보드 경로 가드에서 실제로 그 버그가 있었다). `{'submit'}` 는 지금도 리터럴로 읽히지만 같은 함정의 이웃이다.
const BUTTON_OK = /onClick|onPointerDown|onMouseDown|onKeyDown|type="submit"|type=\{'submit'\}|disabled|\{\.\.\./;
const INPUT_OK = /onChange|onInput|readOnly|disabled|ref=|defaultValue|type="file"|type="hidden"|\{\.\.\./;

// 331(328~330 리뷰 H-2): 이 파일에 있던 `blankComments` 사본은 **문자열 상태를 보지 않아**
// `accept="image/*"` 의 `/*` 를 주석 시작으로 보고 파일 뒷부분을 통째로 지웠다. 검증된 구현을
// `./lib/blank-comments.mjs` 로 모았다 — 사본을 다시 만들지 말 것.
/** 여는 태그 하나를 꺼낸다 — 중괄호 안의 `>`(화살표 함수)는 끝이 아니다 */
function openTags(text, tag) {
  const out = [];
  let at = text.indexOf(`<${tag}`);
  while (at >= 0) {
    // `<buttonish` 같은 다른 이름은 건너뛴다
    const after = text[at + tag.length + 1];
    if (after && /[A-Za-z0-9_]/.test(after)) { at = text.indexOf(`<${tag}`, at + 1); continue; }
    // 317(312~315 리뷰 L-8): 속성 **문자열 안의 중괄호**(`<button title="}">`)에 중괄호 깊이가 음수로
    // 내려가 여는 태그가 다음 요소까지 삼켜졌다 — 그러면 그 안의 다른 핸들러를 보고 **장식 단추를
    // 통과시킨다**. 문자열 안은 세지 않는다.
    let depth = 0;
    let quote = '';
    let end = text.length - 1;
    for (let i = at; i < text.length; i += 1) {
      const c = text[i];
      if (quote) { if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
      if (c === '{') depth += 1;
      else if (c === '}') depth = Math.max(0, depth - 1);
      else if (c === '>' && depth === 0) { end = i; break; }
    }
    out.push({ line: text.slice(0, at).split('\n').length, src: text.slice(at, end + 1) });
    at = text.indexOf(`<${tag}`, end + 1);
  }
  return out;
}

/**
 * **빈 칸** — 배열만 담은 꾸민 상자가 길이 게이트 없이 그려지는 모양 (447, 427~430 리뷰 L-13)
 *
 * 왜: 430 이 예약 요약 줄을 배열로 바꿀 때 `{cancelLines.pc.length > 0 && …}` 게이트가 그 칸을
 * 지키고 있었는데, 리뷰가 그 게이트를 떼는 변이를 심자 **빈 상자(배경·테두리·여백만 있는 칸)가
 * 그려지는데도 가드 다섯이 모두 조용**했다. 지점 화면에 이유 없이 뜬 빈 상자는 "뭔가 로딩에
 * 실패했다" 로 읽힌다 — CLAUDE.md 2절의 장식 UI 와 같은 부류다.
 *
 * 보는 것: 여는 태그의 `className` 에 **보이는 꾸밈**(bg-·border·rounded·shadow·여백)이 있고,
 * 그 안의 자식이 **`X.map(` 하나뿐**인데, 그 자리 위 **네 줄**(`GATE_WINDOW`) 안에
 * `X.length`·`X?.length`·`X.size`(또는 부모 객체의 같은 것)가 없으면 신고한다.
 *
 * 455(440~447 리뷰 **M-3**): 전에는 게이트 판정에 `|\?` 가 붙어 있어서 **그 네 줄 안의 물음표
 * 아무것이나**(삼항·옵셔널 체이닝) 규칙을 껐다. 리뷰가 변이 12종을 심어 보니 **셋이 조용**했고 셋 다
 * "규칙이 더 적게 보게" 만드는 방향이었다. 지금은 길이·크기만 게이트로 인정하고, 대신 **비어도 글자가
 * 남는 모양**을 따로 통과시킨다 — `.join(…)` 으로 글자를 만드는 자리와 `|| '대체값'` 이 붙은 자리다
 * (실물에서 그 둘을 쓰는 표 칸 하나가 새 판정에 걸려, 규칙이 아니라 **모양**으로 걸러냈다).
 * **459(440~447 리뷰 L-1) 실측**: 상수 제외 두 갈래(대문자 이름 · 같은 파일의 `const X = [` 선언)는
 * **지금 실물에서 0자리를 억제한다** — 둘을 각각 꺼서 돌려 보니 깔때기(221 → 98 → 9 → 1 → 0)가
 * 꼼짝도 하지 않았다. 455 가 넣은 "글자가 남는 모양" 제외가 그보다 먼저 걸러내기 때문이다. 그래도
 * 남긴다: 상수 배열을 꾸민 칸에 바로 그리는 코드가 생기면 그때 거짓 경보를 막는다(방어적 깊이,
 * L-3 의 `throw` 와 같은 자리). **살아 있는 운동은 덫뿐이라는 사실을 여기 적는다.**
 * (447 은 그때 "거짓 경보 다섯" 이라고 적었는데 리뷰 실측은 **7자리**였다 —
 *  `CAMPAIGN_PRESETS`·`copySources` 는 이름이 없고 `BUFFER_OPTIONS` 는 두 자리. 그 수는 리뷰의
 *  측정이고 나는 그 상태를 다시 재지 않았다.)
 * 한계(정직하게): ㉠ 자식이 둘 이상이면 보지 않는다(비어도 다른 글이 남아 상자가 비지 않는다)
 * ㉡ 게이트를 **더 멀리**(`GATE_WINDOW` 밖) 둔 모양은 놓친다 — 그런 코드는 읽기도 어려우니
 * 가까이 두는 쪽을 규약으로 삼는다. **그 창 크기는 덫이 지킨다**(네 줄 위는 통과, 다섯 줄 위는 신고 —
 * 창을 넓히는 변이가 조용하던 자리다, M-3) ㉢ 길이 게이트가 **거짓으로** 늘 참인 경우는 보지 못한다
 * (430 의 L-5 처럼 죽은 조건은 리뷰가 본다).
 */
const DECOR = /className="[^"]*(bg-|border|rounded|shadow|\bp[xy]?-|\bgap-)/;
/** 길이 게이트를 찾는 창(줄 수) — 덫이 이 값을 지킨다(455) */
export const GATE_WINDOW = 4;
/** 비어도 **글자가 남는** 모양: `.join(…)` 으로 글을 만들거나 `|| '대체값'` 이 붙은 자리 */
export function keepsTextWhenEmpty(line) {
  return /\.join\(/.test(line) || /\|\|\s*['"`]/.test(line);
}
export function emptyBoxProblems(files, stats) {
  const out = [];
  for (const { file, text } of files) {
    const lines = blankComments(text).split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const m = /^\s*\{\s*([A-Za-z_$][\w$.?]*)\.map\(/.exec(lines[i]);
      if (!m) continue;
      if (stats) stats.mapLines += 1;
      const arr = m[1].replace(/\?$/, '');
      // 여는 태그는 바로 위 줄(또는 그 위)에서 찾는다 — 꾸밈이 없으면 빈 칸이 보이지 않는다
      const openLine = [lines[i - 1], lines[i - 2]].find(l => l && /<[a-z]/.test(l) && DECOR.test(l));
      if (!openLine) continue;
      if (stats) stats.decorated += 1;
      // 자식이 이것 하나뿐인가 — 다음 줄이 닫는 태그여야 한다
      const next = (lines[i + 1] || '').trim();
      if (!/^<\//.test(next)) continue;
      if (stats) stats.soleChild += 1;
      // 455(리뷰 M-3): 비어도 **글자가 남는** 모양은 빈 상자가 아니다 — 표 칸의
      //   `{xs.map(…).join(' · ') || '—'}` 가 그렇다(실물 한 자리).
      if (keepsTextWhenEmpty(lines[i])) continue;
      // 447: **상수 배열**은 빌 수 없다 — 대문자 상수이거나 같은 파일에 리터럴 선언이 있으면 건너뛴다
      //      (처음 판이 TRIGGERS·KINDS·methods·BUFFER_OPTIONS 다섯 자리에서 거짓 경보를 냈다)
      if (/^[A-Z][A-Z0-9_]*$/.test(arr)) continue;
      if (text.includes(`const ${arr} = [`)) continue;
      // 447: `<select>` 안의 `<option>` 목록은 이 규칙의 대상이 아니다 — 빈 선택칸은 "빈 상자" 가
      //      아니라 **입력칸 문제**이고 위의 입력 규칙이 본다(StockAdjustModal 에서 거짓 경보 하나).
      if (/<select\b/.test(openLine)) continue;
      if (stats) stats.inspected += 1;
      const near = lines.slice(Math.max(0, i - GATE_WINDOW), i).join(' ');
      const base = arr.split('.').slice(0, -1).join('.') || arr;
      // 455(리뷰 M-3): 길이·크기만 게이트로 본다 — 전에는 `|\\?` 가 붙어 창 안의 물음표 아무것이나 껐다
      const esc = s => s.replace(/[.$]/g, m2 => '\\' + m2);
      const gated = new RegExp(`${esc(arr)}(\\?)?\\.(length|size)`).test(near)
        || new RegExp(`${esc(base)}(\\?)?\\.(length|size)`).test(near);
      if (gated) continue;
      if (stats) stats.reported += 1;
      out.push({ kind: '빈 칸', file, line: i + 1, src: `${arr}.map(...) 만 담은 꾸민 칸에 길이 게이트가 없다` });
    }
  }
  return out;
}
function decorativeProblems(files) {
  const problems = [];
  for (const { file, text } of files) {
    const code = blankComments(text);
    for (const t of openTags(code, 'button')) {
      if (BUTTON_OK.test(t.src)) continue;
      problems.push({ kind: '단추', file, line: t.line, src: t.src.replace(/\s+/g, ' ').slice(0, 80) });
    }
    // 317(리뷰 L-8): `select`·`textarea` 도 "써도 저장되지 않는" 자리가 될 수 있는데 가드 밖이었다
    for (const tag of ['input', 'select', 'textarea']) {
      for (const t of openTags(code, tag)) {
        if (INPUT_OK.test(t.src)) continue;
        problems.push({ kind: tag === 'input' ? '입력칸' : tag, file, line: t.line, src: t.src.replace(/\s+/g, ' ').slice(0, 80) });
      }
    }
  }
  return problems;
}

function listFiles(dir) {
  return fs.readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    return fs.statSync(full).isDirectory() ? listFiles(full) : (name.endsWith('.tsx') ? [full] : []);
  });
}

function selftest() {
  // 455(리뷰 M-3): 전에는 로그가 **이름 목록**뿐이라 빈 칸 덫이 몇 개인지, 늘었는지 줄었는지
  //   아무도 몰랐다. 다른 가드처럼 **세어서 찍는다**.
  let traps = 0;
  const ok = (name, cond) => { traps += 1; if (!cond) { console.error(`[selftest] ${name} 덫 실패`); process.exit(1); } };
  const run = text => decorativeProblems([{ file: 'x.tsx', text }]);
  const box = text => emptyBoxProblems([{ file: 'x.tsx', text }]);

  // 447(427~430 리뷰 L-13): 배열만 담은 **꾸민 칸**이 길이 게이트 없이 그려지는 모양
  const gated = '{lines.length > 0 && (\n  <p className="bg-gray-50 border rounded-xl">\n    {lines.map(v => <span key={v.month}>{v.text}</span>)}\n  </p>\n)}';
  const plain = gated.replace('{lines.length > 0 && (', '{(');
  ok('길이 게이트가 없으면 잡는다', box(plain).length === 1);
  ok('길이 게이트가 있으면 조용하다', box(gated).length === 0);
  ok('꾸밈이 없는 래퍼는 보지 않는다', box(plain.replace('className="bg-gray-50 border rounded-xl"', '')).length === 0);
  ok('자식이 둘이면 보지 않는다(빈 칸이 아니다)', box(plain.replace('  </p>', '    <span>남는 글</span>\n  </p>')).length === 0);
  ok('대문자 상수 배열은 빌 수 없다', box(plain.replace(/lines/g, 'TRIGGERS')).length === 0);
  ok('같은 파일의 리터럴 선언도 상수로 본다', box('const rows = [1, 2];\n' + plain.replace(/lines/g, 'rows')).length === 0);
  ok('select 안의 option 목록은 대상이 아니다', box('{(\n  <select className="border rounded">\n    {opts.map(o => <option key={o}>{o}</option>)}\n  </select>\n)}').length === 0);

  // ── 455(440~447 리뷰 M-3): 리뷰가 심어 **조용했던** 셋을 덫으로 박는다 ──────────────
  // ㉠ 물음표 하나로 규칙이 꺼지던 것 — 이제 길이·크기만 게이트다
  ok('창 안의 삼항은 게이트가 아니다', box(plain.replace('{(', '{flag ? 1 : 2}\n{(')).length === 1);
  ok('옵셔널 체이닝도 게이트가 아니다', box(plain.replace('{(', '{obj?.name}\n{(')).length === 1);
  ok('길이 게이트는 여전히 통과', box(gated).length === 0);
  ok('?.length 도 게이트로 본다', box(gated.replace('lines.length', 'lines?.length')).length === 0);
  ok('.size 도 게이트로 본다', box(gated.replace('lines.length > 0', 'lines.size > 0')).length === 0);
  // ㉡ 창 크기 — 네 줄 위는 보고, 다섯 줄 위는 못 본다(창을 넓히는 변이가 조용하던 자리)
  const far = n => {
    const pad = Array.from({ length: n }, () => '{/* 빈 줄 */}').join('\n');
    return '{lines.length > 0 && (' + '\n' + pad + '\n' + plain.replace('{(', '').replace(/\)\}$/, '') + '\n)}';
  };
  ok('게이트가 창 안(세 줄 위)이면 조용하다', box(far(1)).length === 0);
  ok('게이트가 창 밖(다섯 줄 위)이면 신고한다', box(far(4)).length === 1);
  ok('창 크기는 네 줄로 박혀 있다', GATE_WINDOW === 4);
  // ㉢ 여는 태그를 **두 줄 위**에서도 찾는다(부모 갈래를 지우는 변이가 조용하던 자리)
  ok('꾸민 여는 태그가 두 줄 위에 있어도 본다', box('{(\n  <p className="bg-gray-50 border rounded-xl">\n    {/* 설명 */}\n    {lines.map(v => <span>{v.text}</span>)}\n  </p>\n)}').length === 1);
  // ㉣ 비어도 글자가 남는 모양은 빈 상자가 아니다(실물 표 칸 하나)
  ok('join 으로 글을 만드는 자리는 대상이 아니다', keepsTextWhenEmpty("{xs.map(c => L[c]).join(' · ')}") === true);
  ok('|| 대체값이 있으면 대상이 아니다', keepsTextWhenEmpty("{xs.map(c => c).join(' · ') || '—'}") === true);
  ok('그냥 map 만 있으면 대상이다', keepsTextWhenEmpty('{xs.map(v => <span>{v}</span>)}') === false);
  ok('실물 모양(join + 대체값)을 통과시킨다', box('{(\n  <td className="px-4 py-2.5 text-xs">\n    {b.collections.map(c => L[c] || c).join(" · ") || "—"}\n  </td>\n)}').length === 0);
  // ㉤ 계수를 정말 센다(로그가 "아무것도 보지 않았다" 를 숨기지 못하게)
  ok('계수를 센다', (() => {
    const s = { mapLines: 0, decorated: 0, soleChild: 0, inspected: 0, reported: 0 };
    emptyBoxProblems([{ file: 'x.tsx', text: plain }], s);
    return s.mapLines === 1 && s.decorated === 1 && s.soleChild === 1 && s.inspected === 1 && s.reported === 1;
  })());
  ok('게이트가 있으면 신고 계수는 0', (() => {
    const s = { mapLines: 0, decorated: 0, soleChild: 0, inspected: 0, reported: 0 };
    emptyBoxProblems([{ file: 'x.tsx', text: gated }], s);
    return s.inspected === 1 && s.reported === 0;
  })());

  ok('동작 없는 단추를 잡는다', run('<button className="x">저장</button>').length === 1);
  ok('onClick 이 있으면 통과', run('<button onClick={save}>저장</button>').length === 0);
  ok('화살표 함수의 > 에 속지 않는다', run('<button onClick={() => save(1)} className="x">저장</button>').length === 0);
  ok('submit 단추는 통과', run('<button type="submit">저장</button>').length === 0);
  ok('spread 로 받은 동작도 통과', run('<button {...props}>저장</button>').length === 0);
  ok('주석 속 단추는 코드가 아니다', run('// 예전에는 <button>저장</button> 이었다\n<button onClick={x}>저장</button>').length === 0);
  ok('onChange 없는 입력칸을 잡는다', run('<input value={v} />').length === 1);
  ok('onChange 가 있으면 통과', run('<input value={v} onChange={e => set(e.target.value)} />').length === 0);
  ok('읽기 전용·파일 입력은 통과', run('<input value={v} readOnly />\n<input type="file" />').length === 0);
  ok('주석 속 입력칸은 코드가 아니다', run('/* 네이티브 <input type="date"> 를 보조한다 */\n<input value={v} onChange={x} />').length === 0);
  ok('다른 이름 태그는 세지 않는다', run('<inputish value={v} />\n<buttonGroup />').length === 0);
  // 316(리뷰 M-4): 정규식 안의 따옴표 뒤에 오는 **같은 줄 주석**도 주석이다(전에는 거짓 경보였다)
  ok('정규식 뒤 같은 줄 주석', run("const re = /['\"]/g; // <button>장식</button>\n<button onClick={x}>저장</button>").length === 0);
  ok('JSX 아포스트로피 뒤 주석', run("<p>Let's go</p> // <button>장식</button>\n<button onClick={x}>저장</button>").length === 0);
  ok('URL 의 // 는 주석이 아니다', run('<button onClick={x} data-url="https://a/b">저장</button>').length === 0);
  // 317(리뷰 L-8): 속성 문자열 안의 중괄호에 속아 다음 요소까지 삼키면 **장식 단추를 통과**시킨다
  ok('속성 문자열 안의 중괄호', run('<button title="}">장식</button>\n<button onClick={x}>저장</button>').length === 1);
  ok('select·textarea 도 본다', run('<select value={v} />\n<textarea value={v} />').length === 2);
  ok('select·textarea 에 onChange 가 있으면 통과', run('<select value={v} onChange={x} />\n<textarea value={v} onChange={x} />').length === 0);

  console.log(`[check-decorative] selftest OK — 덫 ${traps}종 통과(**이 수는 세어서 찍는다**): 단추·입력칸 계열(onClick·화살표 함수·submit·spread·주석 속 요소·읽기 전용·정규식/아포스트로피 뒤 주석·URL·속성 속 중괄호·select/textarea) + **빈 칸 계열**(길이 게이트·꾸밈 없는 래퍼·자식 둘·상수 배열·리터럴 선언·option 목록·삼항·옵셔널 체이닝·?.length·.size·창 안/밖·창 크기·두 줄 위 여는 태그·join·대체값·실물 모양·계수 2종)`);
}

if (process.argv.includes('--selftest')) { selftest(); process.exit(0); }

const files = listFiles(SRC).map(full => ({
  file: path.relative(ROOT, full).replace(/\\/g, '/'),
  text: fs.readFileSync(full, 'utf8'),
}));
// 455(리뷰 M-3): **몇 자리를 보았는지** 찍는다 — 전에는 신고 0 과 "아무것도 보지 않았다" 가 구분되지 않았다
const boxStats = { mapLines: 0, decorated: 0, soleChild: 0, inspected: 0, reported: 0 };
const found = [...decorativeProblems(files), ...emptyBoxProblems(files, boxStats)];
const key = p => `${p.file}:${p.line}`;
const unexpected = found.filter(p => !ALLOWED.some(a => a.file === p.file && a.line === p.line));
const stale = ALLOWED.filter(a => !found.some(p => p.file === a.file && p.line === a.line));

if (unexpected.length > 0 || stale.length > 0) {
  if (unexpected.length > 0) {
    console.error(`[check-decorative] 동작이 없는 요소 ${unexpected.length}개:`);
    for (const p of unexpected) console.error(`  - ${p.kind} ${key(p)}  ${p.src}`);
    console.error('  → 동작을 붙이거나(onClick·onChange), 그 요소를 지우세요. 정말 동작이 없어야 하면 ALLOWED 에 이유를 적으세요.');
  }
  if (stale.length > 0) {
    console.error(`[check-decorative] ALLOWED 가 낡았다 — 이미 고쳐졌거나 사라진 자리 ${stale.length}개: ${stale.map(a => `${a.file}:${a.line}`).join(', ')}`);
  }
  process.exit(1);
}
const counts = files.reduce((acc, f) => {
  const code = blankComments(f.text);
  acc.b += openTags(code, 'button').length;
  acc.i += openTags(code, 'input').length;
  acc.s += openTags(code, 'select').length;
  acc.t += openTags(code, 'textarea').length;
  return acc;
}, { b: 0, i: 0, s: 0, t: 0 });
console.log(`[check-decorative] 빈 칸 규칙이 본 자리 — map 줄 ${boxStats.mapLines}개 → 꾸민 칸 ${boxStats.decorated}개 → 자식 하나 ${boxStats.soleChild}개 → 들여다본 자리 ${boxStats.inspected}개 → 신고 ${boxStats.reported}개(창 ${GATE_WINDOW}줄)`);
console.log(`[check-decorative] OK — 단추 ${counts.b}개·입력칸 ${counts.i}개·선택 ${counts.s}개·여러줄 ${counts.t}개 전부 동작이 붙어 있다(사유를 적어 둔 자리 ${ALLOWED.length}개)`);
