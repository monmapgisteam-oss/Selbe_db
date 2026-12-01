import assert from 'node:assert/strict';
const g = globalThis;
const noop = () => {};
const listeners = { addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true };
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } }; };
Object.assign(g, { window: g, document: { documentElement: { lang: 'mn' }, body: {}, activeElement: null, hidden: false, ...listeners }, localStorage: store(), sessionStorage: store(), matchMedia: () => ({ matches: false, ...listeners }), confirm: () => false, ...listeners });
if (!g.navigator) g.navigator = {};

const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { PlanModal } = await import('@/modules/huvaari/PlanModal');

const d = (iso) => Date.parse(`${iso}T00:00:00Z`);
const span = (a, b) => ({ start: d(a), end: d(b) });
const row = (spans, vol = 900) => ({ i: 0, oid: 7, no: '1.1', des: 11, deps: [], work: 'Ажил', depth: 1, group: false, vol, spans, act: [null], aStart: [null], aEnd: [null], hun: null, mashin: null });
const M = (o) => new Map(Object.entries(o));

function render(r, months, extra = {}) {
  const html = renderToStaticMarkup(React.createElement(PlanModal, {
    r, par: null, blocks: ['B1'], blk: 0, takt: 0, canEdit: true, onBlk: noop, onTakt: noop, cands: [],
    hasHam: false, hasActual: false, hasRes: false, obyem: true, months, res: new Map(),
    resFields: { hun: true, mashin: true }, onClose: noop, onApply: noop, ...extra,
  }));
  const btn = /<button[^>]*class="save"[^>]*>Тавих<\/button>/.exec(html)?.[0] ?? '';
  return { html, btn, disabled: /\bdisabled=""/.test(btn), title: /title="([^"]*)"/.exec(btn)?.[1] ?? '' };
}

// 1. total 900, Oct–Dec, {10:300,11:300,12:300} → OK
let o = render(row([span('2026-10-01', '2026-12-31')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }));
assert.equal(o.disabled, false, `зөв хуваасан → Тавих идэвхтэй: ${o.btn}`);
assert.ok(o.html.includes('нийт обьёмтой тэнцэв'), 'тэнцэв гэж харагдана');
// 2. range shortened Oct–Nov, stored months include Dec → filtered 600 → disabled, "300 дутуу"
o = render(row([span('2026-10-01', '2026-11-30')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }));
assert.equal(o.disabled, true, 'богиносгосон муж → 600 ≠ 900 → хаалттай');
assert.ok(o.html.includes('дутуу'), 'дутуу гэж харагдана');
// 3. range extended Oct–Jan → Jan empty → disabled
o = render(row([span('2026-10-01', '2027-01-31')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }));
assert.equal(o.disabled, true, 'сунгасан муж → 1-р сар хоосон → хаалттай');
// 4. no volume → no month section, enabled
o = render(row([span('2026-10-01', '2026-12-31')], null), new Map());
assert.equal(o.disabled, false, 'обьёмгүй → Тавих идэвхтэй');
// 5. fractional total 900.35 split exact → OK
o = render(row([span('2026-10-01', '2026-12-31')], 900.35), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300.35 }));
assert.equal(o.disabled, false, 'бутархай нийт → яг хуваасан → идэвхтэй');
// 6. months prop has extra out-of-range month but visible sum correct → OK
o = render(row([span('2026-10-01', '2026-12-31')]), M({ '2026-09': 50, '2026-10': 300, '2026-11': 300, '2026-12': 300 }));
assert.equal(o.disabled, false, `мужаас гадуурх сар тоологдохгүй → идэвхтэй: ${o.btn}`);
// 7. geree tab (obyem=false) → no month gate
o = render(row([span('2026-10-01', '2026-12-31')]), M({ '2026-10': 1 }), { obyem: false });
assert.equal(o.disabled, false, 'гэрээ таб → сарын дүрэмгүй');
// 8. no own span, parent span prefill; months empty → disabled (needs fill), but no crash
o = render(row([null]), new Map(), { par: { ...row([span('2026-10-01', '2026-12-31')]), oid: 1, group: true, depth: 0 } });
assert.equal(o.disabled, true, 'урьдчилан бөглөсөн муж, сар хоосон → хаалттай');

/* ── 2026-09-30 РЕГРЕСС: «обьём зөв хуваасан ч болохгүй» ── */
// 9. Нийлбэр ТЭНЦСЭН, нэг сар ХООСОН (10-01 → 2027-01-05 = 4 сар) → хаалттай, ГЭХДЭЭ шалтгаан нь
//    хоосон сар; «-0.00 дутуу» / «нийлбэр тэнцээгүй» гэж ХУДАЛ хэлэхгүй.
o = render(row([span('2026-10-01', '2027-01-05')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }));
assert.equal(o.disabled, true, 'хоосон сартай → хаалттай (дүрэм хэвээр)');
assert.ok(o.html.includes('хоосон сар: 2027-01'), `хоосон сарыг нэрлэнэ: ${o.html.slice(o.html.indexOf('Нийлбэр'), o.html.indexOf('Нийлбэр') + 300)}`);
assert.ok(!o.html.includes('дутуу') && !o.html.includes('-аар илүү'), 'тэнцсэн нийлбэрт «дутуу/илүү» гэж бичихгүй');
assert.ok(o.html.includes('нийт обьёмтой тэнцэв'), 'нийлбэр тэнцсэнийг үнэнээр хэлнэ');
assert.ok(/Хоосон сар бий/.test(o.title) && !/тэнцээгүй/.test(o.title), `товчны тайлбар жинхэнэ шалтгаан: ${o.title}`);
// 9б. Тэр сард 0 бичвэл нээгдэнэ
o = render(row([span('2026-10-01', '2027-01-05')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300, '2027-01': 0 }));
assert.equal(o.disabled, false, '0 бичсэн → идэвхтэй');
// 9в. Нийлбэр тэнцээгүй бол хуучин мессеж хэвээр
o = render(row([span('2026-10-01', '2026-12-31')]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 200 }));
assert.ok(o.html.includes('дутуу') && /тэнцээгүй/.test(o.title), 'дутуу нийлбэр → «дутуу» + «тэнцээгүй»');
// 10. 3 оронтой x.xx5 нийт — харагдах бөөрөнхийлсөн утгаар бөглөхөд нээгдэнэ (balanced-ийн тэвчээр)
o = render(row([span('2026-10-01', '2026-10-31')], 0.125), M({ '2026-10': 0.13 }));
assert.equal(o.disabled, false, `0.125 → 0.13 идэвхтэй: ${o.btn}`);
o = render(row([span('2026-10-01', '2026-11-30')], 1234.875), M({ '2026-10': 600, '2026-11': 634.88 }));
assert.equal(o.disabled, false, '1234.875 → 600 + 634.88 идэвхтэй');
// 11. ОБЬЁМТОЙ БҮЛЭГ — сарын нүд ГАРАХГҮЙ (бүлгийн «Тавих» сарыг бичдэггүй), шалтгаан харагдана
o = render({ ...row([span('2026-10-01', '2026-12-31')]), group: true, depth: 0 }, M({}));
assert.ok(!o.html.includes('mdMonthGrid') && !o.html.includes('mdMonthIn'), 'бүлэгт сарын нүд алга');
assert.ok(o.html.includes('доторх ажил тус бүрийн цонхонд'), 'бүлэгт шалтгаан харагдана');
console.log('✓ PlanModal SSR: 11 тохиолдол');

/* ── 12. (2026-10-01, хэрэглэгч: бүгдийг зас) ТЭНЦЭЭГҮЙ БЛОКИЙН ЧИП УЛААН ──
   Асуудалтай блок шууд олдоно: идэвхгүй блок — дуудагчийн `badBlks`; идэвхтэй блок —
   цонхны одоогийн оролтоор (нийлбэр тэнцээгүй бол). Өнгө ганцаараа биш — « » ба title. */
{
  const two = (spans, vol = 900) => ({ ...row(spans, vol), act: [null, null], aStart: [null, null], aEnd: [null, null] });
  const chips = (html) => [...html.matchAll(/<button[^>]*class="mdChip[^"]*"[^>]*>([^<]*)<\/button>/g)].map((m) => ({ cls: /class="([^"]*)"/.exec(m[0])[1], txt: m[1] }));
  const sp = span('2026-10-01', '2026-12-31');
  // идэвхтэй B1 тэнцсэн, B2 (идэвхгүй) дуудагчийн хэлснээр тэнцээгүй
  let h2 = render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }), { blocks: ['B1', 'B2'], badBlks: new Set([1]) }).html;
  let c = chips(h2);
  assert.equal(c.length, 2, `2 чип: ${JSON.stringify(c)}`);
  assert.ok(!/mdChipBad/.test(c[0].cls) && c[0].txt === 'B1', 'тэнцсэн идэвхтэй блок улаан биш');
  assert.ok(/mdChipBad/.test(c[1].cls) && c[1].txt.includes('⚠') && c[1].txt.includes('B2'), `тэнцээгүй B2 улаан + ⚠: ${JSON.stringify(c[1])}`);
  assert.ok(h2.includes('сарын задаргааны нийлбэр обьёмтой тэнцэхгүй'), 'улаан чипийн тайлбар');
  // идэвхтэй блокийн ОДООГИЙН оролт тэнцээгүй → улаан (badBlks-ээс үл хамааран)
  h2 = render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 200 }), { blocks: ['B1', 'B2'], badBlks: new Set() }).html;
  c = chips(h2);
  assert.ok(/mdChipBad/.test(c[0].cls), 'идэвхтэй блокийн тэнцээгүй нийлбэр улаан');
  assert.ok(!/mdChipBad/.test(c[1].cls), 'B2 улаан биш');
  // утга огт бичээгүй идэвхтэй блок — дуудагчийн дүгнэлтээр (хоосон = асуудалгүй)
  h2 = render(two([sp, sp]), new Map(), { blocks: ['B1', 'B2'] }).html;
  assert.ok(chips(h2).every((x) => !/mdChipBad/.test(x.cls)), 'задаргаагүй блок улаан биш');
  // бүлэгт хэзээ ч улаан биш
  h2 = render({ ...two([sp, sp]), group: true, depth: 0 }, M({ '2026-10': 1 }), { blocks: ['B1', 'B2'], badBlks: new Set() }).html;
  assert.ok(chips(h2).every((x) => !/mdChipBad/.test(x.cls)), 'бүлгийн чип улаан биш');
}
console.log('✓ PlanModal SSR: тэнцээгүй блокийн улаан чип');

/* 2026-10-04 (шүүлт): олон блокт `@N` хуулахад `Hamaaral` (255) хэтэрвэл «Тавих» хаагдана */
{
  const B = Array.from({ length: 22 }, (_, i) => `B${i + 1}`);
  const sel = new Set(Array.from({ length: 21 }, (_, i) => i)); // 22-оос 21 — блокгүй болгохгүй
  const deps = [{ code: 5, type: 'FS', lag: 13, blk: 0 }, { code: 6, type: 'SS', lag: -12, blk: 0 }, { code: 8, type: 'FS', lag: 0, blk: 0 }];
  const cands = [5, 6, 8].map((c) => ({ code: c, label: `w${c}` }));
  const base = { ...row([span('2026-10-01', '2026-12-31')], null), deps };
  let o = render(base, new Map(), { blocks: B, initSel: sel, hasHam: true, cands });
  assert.equal(o.disabled, true, `хэт урт уялдаа → Тавих хаалттай: ${o.btn}`);
  assert.ok(/талбарт багтахгүй/.test(o.title), `шалтгаан title-д: ${o.title}`);
  // цөөн блок → багтана → идэвхтэй
  o = render(base, new Map(), { blocks: B, initSel: new Set([0, 1, 2]), hasHam: true, cands });
  assert.equal(o.disabled, false, `багтах уялдаа → Тавих идэвхтэй: ${o.btn}`);
  // танигдаагүй токен (hamKeep) ч тоологдоно
  o = render(base, new Map(), { blocks: B, initSel: new Set([0, 1, 2]), hasHam: true, cands, hamKeep: ['X'.repeat(240)] });
  assert.equal(o.disabled, true, 'hamKeep + уялдаа > 255 → хаалттай');
}
console.log('✓ PlanModal SSR: Hamaaral 255 хамгаалалт');
{
  const fs = await import('node:fs');
  const SP = fs.readFileSync('src/modules/huvaari/savePrep.ts', 'utf8');
  assert.ok(/export const HAM_MAX = 255;/.test(SP), 'HAM_MAX алга');
  assert.ok(/text\.trim\(\)\.length > HAM_MAX/.test(SP) && /return \{ ok: false, stale: 0, hamLong \}/.test(SP), 'savePrep урт уялдааг татгалзахгүй');
  assert.ok(SP.indexOf('hamLong') < SP.indexOf('for (const [oid, text] of ham) {'), 'savePrep шалгалт бичилтийн бэлтгэлээс хойно');
}
console.log('✓ savePrep: урт уялдаа тайрахгүй, татгалзана');

/* ── 2026-10-08: I3 урьдчилагчийн combobox · I1 алхмаар хуулах товч · B5 эхлэх огнооны дүрэм ── */
{
  const cands = [5, 6, 8].map((c) => ({ code: c, label: `${c} · w${c}` }));
  const base = { ...row([span('2026-10-01', '2026-12-31')], null), deps: [{ code: 5, type: 'FS', lag: 0 }] };
  // I3: `<select>` биш, role="combobox" оролт; сонгосон кодын нэр харагдана
  let o = render(base, new Map(), { hasHam: true, cands });
  assert.ok(/role="combobox"/.test(o.html), 'урьдчилагч нь combobox');
  assert.ok(!/<select class="select mdDepWork"/.test(o.html), 'хуучин 1,400 сонголттой select алга');
  assert.ok(o.html.includes('value="5 · w5"'), `сонгосон кодын нэр оролтод: ${o.html.slice(o.html.indexOf('combobox') - 200, o.html.indexOf('combobox') + 200)}`);
  // жагсаалтад алга код — тусдаа ил бичигдэнэ
  o = render({ ...base, deps: [{ code: 99, type: 'FS', lag: 0 }] }, new Map(), { hasHam: true, cands });
  assert.ok(o.html.includes('99 · (жагсаалтад алга)'), 'жагсаалтад алга код ил');

  // I1: алхам > 0, 2 блок сонгосон, идэвхтэй тэнцсэн → товч идэвхтэй; алхам 0 → товч алга; тэнцээгүй → хаалттай
  const two = (spans, vol = 900) => ({ ...row(spans, vol), act: [null, null], aStart: [null, null], aEnd: [null, null] });
  const sp = span('2026-10-01', '2026-12-31');
  const copyBtn = (html) => /<button[^>]*>Идэвхтэй блокийн задаргааг сонгосон блокуудад алхмаар шилжүүлж хуулах<\/button>/.exec(html)?.[0] ?? '';
  let b = copyBtn(render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }), { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 30 }).html);
  assert.ok(b && !/\bdisabled=""/.test(b), `алхам 30 · 2 блок · тэнцсэн → хуулах товч идэвхтэй: ${b}`);
  b = copyBtn(render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 200 }), { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 30 }).html);
  assert.ok(b && /\bdisabled=""/.test(b), 'тэнцээгүй → хуулах товч хаалттай (зөрүүг олон блокт үржүүлэхгүй)');
  b = copyBtn(render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }), { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 0 }).html);
  assert.equal(b, '', 'алхам 0 → товч алга («Тавих» өөрөө бүх блокт хуулна)');
  b = copyBtn(render(two([sp, sp]), M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 }), { blocks: ['B1', 'B2'], takt: 30 }).html);
  assert.equal(b, '', 'ганц блок сонгосон → товч алга');

  // B5 (эх код): шинэ эхлэх ≤ одоогийн дуусах бол дуусах хэвээр (`applyDate`-тэй нэг дүрэм)
  const fs = await import('node:fs');
  const PM = fs.readFileSync('src/modules/huvaari/PlanModal.tsx', 'utf8');
  const oi = PM.indexOf('const onStart = (v: string) => {');
  assert.ok(oi > 0 && PM.slice(oi, oi + 400).includes('if (ms2 != null && s <= ms2) return;'), 'onStart: эхлэх ≤ дуусах → дуусах хэвээр');
  assert.ok(PM.indexOf('copyShifted') > 0 && /askConfirm\(/.test(PM.slice(PM.indexOf('const copyShifted'), PM.indexOf('const copyShifted') + 600)), 'хуулах нь баталгаажуулалттай ил үйлдэл');
}
console.log('✓ PlanModal SSR: combobox · алхмаар хуулах товч · onStart дүрэм');

/* ── 2026-10-08: TaskRow — data-col · нөгөө табын товч · блокийн чип · хамтран засагчийн цэг ── */
{
  const { TaskRow } = await import('@/modules/huvaari/TaskRow');
  const sp = span('2026-10-01', '2026-12-31');
  const r = row([sp]);
  const base = {
    r, on: false, dirty: false, collapsed: false, onToggle: noop, onPick: noop, geree: sp, tolov: sp, canEdit: true, onHamText: noop,
    hasActual: false, hasRes: false, aStart: null, aEnd: null, hun: null, mashin: null, edKind: 'plan', onDate: noop, onDays: noop,
  };
  const rend = (extra = {}) => renderToStaticMarkup(React.createElement(TaskRow, { ...base, ...extra }));
  let html = rend({ onOtherTab: noop, onNextRow: noop });
  assert.ok(/data-oid="7"/.test(html), 'мөрийн үндэс data-oid');
  assert.equal((html.match(/data-col="start"/g) ?? []).length, 1, 'data-col="start" зөвхөн идэвхтэй табын нүдэнд');
  assert.equal((html.match(/data-col="end"/g) ?? []).length, 1, 'data-col="end" нэг');
  assert.equal((html.match(/data-col="days"/g) ?? []).length, 1, 'data-col="days" нэг');
  assert.equal((html.match(/data-col="ham"/g) ?? []).length, 1, 'data-col="ham" нэг');
  assert.equal((html.match(/rowDateOther/g) ?? []).length, 3, `нөгөө (гэрээ) табын 3 нүд товч: ${(html.match(/rowDateOther/g) ?? []).length}`);
  assert.ok(html.includes('Гэрээ табд засна — дарж шилжинэ'), 'нөгөө табын title');
  // гэрээ табд: эсрэгээр
  html = rend({ onOtherTab: noop, edKind: 'geree' });
  assert.ok(html.includes('Төлөвлөгөө табд засна — дарж шилжинэ'), 'төлөвлөгөө руу шилжих title');
  // onOtherTab өгөөгүй → энгийн span
  html = rend();
  assert.ok(!/rowDateOther/.test(html), 'onOtherTab-гүй бол нөгөө таб товч биш');
  html = rend({ onOtherTab: noop, onDate: undefined, onDays: undefined });
  assert.equal((html.match(/rowDateOther/g) ?? []).length, 3, 'идэвхтэй таб түгжээтэй үед ч нөгөө табын 3 нүд товч');
  assert.ok(!/data-col=/.test(html.replace(/data-col="ham"/g, '')), 'түгжээтэй идэвхтэй табын огнооны нүд засагдахгүй');
  // өөрчлөгдсөн блокийн чип + идэвхтэй; хамтран засагчийн цэг
  html = rend({ changedBlks: [1, 4, 6], onPickBlk: noop, blkOn: 4, editedBy: { user: 'Бат', at: Date.UTC(2026, 9, 8, 6, 2) } });
  const chips = [...html.matchAll(/<button[^>]*class="blkChip[^"]*"[^>]*>(\d+)<\/button>/g)];
  assert.deepEqual(chips.map((m) => m[1]), ['2', '5', '7'], `чип 2·5·7: ${chips.map((m) => m[1])}`);
  assert.ok(/class="blkChip blkChipOn"[^>]*>5</.test(html), 'идэвхтэй блокийн чип тодорсон');
  assert.ok(html.includes('Өөрчлөгдсөн блок: 2·5·7'), 'чипийн нэгдсэн title');
  assert.ok(/class="coDot"[^>]*title="Бат · \d{2}:\d{2}"/.test(html), `хамтран засагчийн цэг + «Нэр · цаг»: ${/class="coDot"[^>]*/.exec(html)?.[0]}`);
  html = rend();
  assert.ok(!/blkChip|coDot/.test(html), 'чип/цэг өгөөгүй бол алга');
}
console.log('✓ TaskRow SSR: data-col · нөгөө таб · блокийн чип · хамтран засагч');

/* Бүлгийн цонх — төлөвлөгдсөн бүлгийг нээгээд юу ч засаагүй бол «хадгалаагүй» гэж асуухгүй */
{
  const { readFileSync } = await import('node:fs');
  const SRC = readFileSync(new URL('./PlanModal.tsx', import.meta.url), 'utf8');
  assert.match(SRC, /\(gEdit && \(\(spanDirty && !prefilled\) \|\| gpDirty\)\)/, 'mdDirty нээгдэх үеийн хувьтай тулгана; эцгийн мужаар урьдчилан дүүргэсэн огноо өөрчлөлт биш');
  assert.ok(!/gEdit && \(spanDirty \|\| gp\.size > 0\)/.test(SRC), 'урьдчилан дүүргэсэн хувь «өөрчлөлт» биш');
}
console.log('✓ PlanModal: төлөвлөгдсөн бүлгийн хоосон нээлт — өөрчлөлтгүй');

/* Холбох цонх — блок тус бүрийн өөр уялдаа дарагдах гэж байвал ил хэлж, устгах товчтой */
{
  const { LinkModal, linksReplaced } = await import('@/modules/huvaari/LinkModal');
  const deps = [{ code: 5, type: 'FS', lag: 3, blk: 0 }, { code: 5, type: 'SS', lag: 7, blk: 1 }, { code: 9, type: 'FS', lag: 0 }];
  assert.deepEqual(linksReplaced(deps, 5, null, true).length, 2, 'бүх блок — энэ урд ажлын бүх уялдаа');
  assert.deepEqual(linksReplaced(deps, 5, null).length, 0, 'collapse-гүй null — блокгүй уялдаа л');
  assert.deepEqual(linksReplaced(deps, 5, [0, 3]), [deps[0]], 'сонгосон блокийнх л');
  const src = { ...row([null]), oid: 8, des: 5, work: 'Урд' };
  const dst = { ...row([null]), oid: 9, des: 6, work: 'Хойд', deps };
  const rend = (blks, collapse) => renderToStaticMarkup(React.createElement(LinkModal, { src, dst, blks, collapse, blocks: ['B1', 'B2', 'B3'], onClose: noop, onApply: noop, onRemove: noop }));
  let html = rend(null, true);
  assert.ok(html.includes('Одоогийн уялдаа') && html.includes('B1 — FS 3') && html.includes('B2 — SS 7'), 'бүх блок: хоёр уялдаа ил');
  assert.ok(html.includes('Уялдаа устгах'), 'бүх блок: устгах товч');
  html = rend([0, 1]);
  assert.ok(html.includes('B2 — SS 7'), '2 блок: урьдчилан дүүргээгүй утга ил');
  html = rend([0]);
  assert.ok(!html.includes('Одоогийн уялдаа') && html.includes('Уялдаа устгах'), 'нэг блок: дүүргэсэн утга өөрөө — анхааруулгагүй');
  html = rend([2]);
  assert.ok(!html.includes('Одоогийн уялдаа') && !html.includes('Уялдаа устгах'), 'уялдаагүй блок — шинэ холбоос');
}
console.log('✓ LinkModal: дарагдах уялдаа ил, устгах товч');

/* ── 2026-12-01: сарын обьёмын цонхны засварууд (U1–U7 · F17–F24 · C29) ── */
{
  const { stepSplits, pctVols, pasteNum, pasteCells } = await import('@/modules/huvaari/util');
  const { balanced, sumMonths, monthsOf } = await import('@/lib/huvaariObyem');
  const near = (a, b, eps = 0.011) => Math.abs(a - b) <= eps;

  /* C29: алхмаар хуулахад сар БАЙРЛАЛААР биш ӨДРИЙН ХУВИАР — 01-16…02-15 (50/50), алхам 15 → 01-31…03-02 */
  const from = span('2026-01-16', '2026-02-15');
  let st = stepSplits(from, 15, 0, [0, 1, 2], M({ '2026-01': 50, '2026-02': 50 }), M({ '2026-01': { hun: 4, mashin: 1 }, '2026-02': { hun: 6, mashin: null } }));
  assert.deepEqual([...st.byBlk.keys()], [1, 2], 'идэвхтэй блок өөрөө жагсаалтад орохгүй');
  assert.deepEqual(st.spans.get(1), span('2026-01-31', '2026-03-02'), 'B2 муж 15 хоногоор шилжсэн, урт хэвээр');
  const b1 = st.byBlk.get(1);
  assert.deepEqual([...b1.keys()].sort(), ['2026-01', '2026-02', '2026-03'], `шинэ мужийн САР БҮР утгатай (хоосон сар алга): ${[...b1]}`);
  assert.ok(near(sumMonths(b1), 100, 1e-9) && balanced(b1, 100), 'нийлбэр хадгалагдана');
  assert.ok(b1.get('2026-01') < 10 && b1.get('2026-02') > 85 && b1.get('2026-03') > 0, `өдрийн хувиар (≈3.1 / 90.2 / 6.7): ${[...b1]}`);
  for (const [b, sp] of st.spans) assert.deepEqual([...st.byBlk.get(b).keys()].sort(), monthsOf(sp), `блок ${b}: задаргаа өөрийн мужийн саруудтай таарна`);
  /* F18: хүн хүч / машин механизм блок бүрд шилжиж хамт явна, нийлбэр хадгалагдана */
  const r2 = st.resByBlk.get(2); // +30 хоног → 02-15…03-17
  assert.ok(r2 && [...r2.values()].reduce((a, v) => a + (v.hun ?? 0), 0) === 10, `хүн хүчний нийлбэр 10 хэвээр: ${JSON.stringify([...(r2 ?? [])])}`);
  assert.ok([...r2.keys()].every((k) => monthsOf(st.spans.get(2)).includes(k)), 'нөөц шинэ мужийн саруудад');
  st = stepSplits(from, 15, 0, [1], M({ '2026-01': 50, '2026-02': 50 }), null);
  assert.equal(st.resByBlk.size, 0, 'нөөц null → resByBlk хоосон (хөндөхгүй)');

  /* F21: хувиас обьём — 1,234.56-г 20/30/30/15/5 → нийлбэр ЯГ тэнцэнэ */
  let v = pctVols(1234.56, M({ a: 20, b: 30, c: 30, d: 15, e: 5 }), new Map());
  assert.ok(balanced(v, 1234.56) && near(v.get('a'), 246.91) && near(v.get('e'), 61.73), `20/30/30/15/5: ${[...v]}`);
  v = pctVols(900, M({ a: 20 }), new Map());
  assert.equal(v.get('a'), 180, 'ганц хувь → нийтийн тэр хувь (бусад сар руу тараахгүй)');
  assert.equal(v.size, 1, 'хувь бичээгүй сар хөндөгдөхгүй');
  v = pctVols(900, M({ b: 33.33, c: 33.34 }), M({ a: 300 }));
  assert.ok(near(v.get('b') + v.get('c'), 600, 1e-9), `шууд бичсэн 300 + хувьтай сарууд = 900: ${[...v]}`);
  v = pctVols(1000, M({ a: 33.33, b: 33.33, c: 33.34 }), new Map());
  assert.ok(near([...v.values()].reduce((x, y) => x + y, 0), 1000, 1e-9), '100% хүрэхэд нийлбэр яг нийт обьём');

  /* U1: буулгах — мөр/таб, мянгатын таслал, мужаас илүү ба тоо биш утга */
  assert.equal(pasteNum('1,234.56'), 1234.56);
  assert.equal(pasteNum('1 234,5'), 1234.5);
  assert.equal(pasteNum('12,345'), 12345, 'мянгатын таслал');
  assert.equal(pasteNum(' '), undefined, 'хоосон нүд');
  assert.equal(pasteNum('abc'), null);
  assert.equal(pasteNum('-5'), null, 'сөрөг → буруу');
  const keys = ['2026-10', '2026-11', '2026-12'];
  let p = pasteCells('100\t5\t2\r\n200\t6\t\r\n300\r\n400\r\n', keys, 0, ['v', 'h', 'm']);
  assert.deepEqual(p.set.filter((x) => x.col === 'v').map((x) => [x.k, x.v]), [['2026-10', 100], ['2026-11', 200], ['2026-12', 300]], 'обьёмын багана доош');
  assert.deepEqual(p.set.filter((x) => x.col !== 'v').map((x) => [x.k, x.col, x.v]), [['2026-10', 'h', 5], ['2026-10', 'm', 2], ['2026-11', 'h', 6]], 'таб → хүн хүч → машин механизм');
  assert.equal(p.dropped, 1, '4 дэх мөр мужид багтсангүй');
  p = pasteCells('1\n2\nx', keys, 1, ['h', 'm']);
  assert.deepEqual(p.set.map((x) => [x.k, x.col, x.v]), [['2026-11', 'h', 1], ['2026-12', 'h', 2]], 'фокустай сараас эхэлнэ');
  assert.equal(p.dropped, 1, 'мужаас гарсан 3 дахь утга');
  p = pasteCells('1\tz\t3', keys, 0, ['v', null, 'm']);
  assert.deepEqual([p.set.length, p.dropped, p.bad], [2, 1, 0], 'түгжээтэй баганын утга хаягдана');
  p = pasteCells('abc\n5', keys, 0, ['v']);
  assert.deepEqual([p.set.length, p.bad], [1, 1], 'тоо биш утга алгасагдана');
  console.log('✓ util: stepSplits (өдрийн хувиар + нөөц) · pctVols · pasteCells');

  const sp = span('2026-10-01', '2026-12-31');
  const ok3 = M({ '2026-10': 300, '2026-11': 300, '2026-12': 300 });
  const two = (spans, vol = 900) => ({ ...row(spans, vol), act: [null, null], aStart: [null, null], aEnd: [null, null] });
  /* F21 · U1 · U2: сар бүрд хувийн нүд; нүд бүр data-mc/data-mk-тэй (фокус шилжүүлэх, буулгах) */
  let o2 = render(row([sp]), ok3);
  assert.equal((o2.html.match(/data-mc="p"/g) ?? []).length, 3, 'сар бүрд хувийн нүд');
  assert.equal((o2.html.match(/data-mc="v"/g) ?? []).length, 3, 'обьёмын нүд тэмдэглэгдсэн');
  assert.ok(/data-mc="p" data-mk="2026-10"/.test(o2.html) && /value="33.33"/.test(o2.html), 'хувь обьёмоос бодогдож харагдана');
  /* F19 · F22 · F24: проп өгөөгүй бол юу ч нэмэгдэхгүй */
  assert.ok(!o2.html.includes('гүйцэтгэсэн') && !o2.html.includes('Мөнгөн дүн') && !o2.html.includes('Обьём ('), 'сонголтот проп-гүй → гүйцэтгэл/мөнгө/нэгж алга');
  o2 = render(row([sp]), ok3, { negj: 'м³', unitCost: 1000, actPct: 0.25 });
  assert.ok(o2.html.includes('Обьём (м³)') && / м³/.test(o2.html), 'F24: нэгж баганын нэр ба нийт дүнд');
  assert.ok(o2.html.includes('Мөнгөн дүн') && o2.html.includes('900,000.00') && o2.html.includes('300,000.00'), `F22: сарын ба нийт мөнгөн дүн: ${/мөнгөн дүн[^<]*/.exec(o2.html)?.[0]}`);
  assert.ok(o2.html.includes('гүйцэтгэсэн') && o2.html.includes('өнөөдрийг хүртэл төлөвлөсөн') && o2.html.replaceAll('<!-- -->', '').includes('(25.00%)') && o2.html.includes('225.00 м³'), `F19: гүйцэтгэсэн ба төлөвлөсөн: ${o2.html.slice(o2.html.indexOf('гүйцэтгэсэн'), o2.html.indexOf('гүйцэтгэсэн') + 300)}`);
  o2 = render(row([sp]), ok3, { actPct: null });
  assert.ok(o2.html.includes('гүйцэтгэсэн') && o2.html.replaceAll('<!-- -->', '').includes('(0.00%)'), 'F19: хэмжигдээгүй гүйцэтгэл = 0%');
  /* U7: нийлбэр тэнцсэн + хоосон сар → «0 тавих» товч; тэнцээгүй үед алга */
  o2 = render(row([span('2026-10-01', '2027-01-05')]), ok3);
  assert.ok(o2.html.includes('Хоосон 1 сард 0 тавих'), 'U7: товч гарна');
  o2 = render(row([sp]), M({ '2026-10': 300, '2026-11': 300 }));
  assert.ok(!o2.html.includes('сард 0 тавих'), 'U7: нийлбэр тэнцээгүй үед товч алга');
  /* U5: идэвхтэй блок солих тусдаа жагсаалт; «Цэвэрлэх» → «Зөвхөн идэвхтэй блок» */
  o2 = render(two([sp, sp]), ok3, { blocks: ['B1', 'B2'], badBlks: new Set([1]) });
  assert.ok(/<select[^>]*class="select mdBlkSel"/.test(o2.html) && o2.html.includes('⚠ B2</option>'), 'U5: «Идэвхтэй блок» жагсаалт, ⚠ тэмдэгтэй');
  assert.ok(o2.html.includes('Зөвхөн идэвхтэй блок') && !o2.html.includes('>Цэвэрлэх<'), 'U5: товчны нэр');
  assert.ok(o2.html.includes('Дарвал сонголтод нэмнэ (нээхгүй)'), 'U5: чипийн title даралтын үр дүнг хэлнэ');
  /* U4: алхамтай үед «Тавих» юуг хэдэн блокт тавихыг яг хэлнэ */
  o2 = render(two([sp, sp]), ok3, { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 30 });
  assert.ok(o2.html.includes('огноо, сарын обьём, хүн хүч, машин механизм 2 блокт алхмаар шилжиж тавигдана'), 'U4: алхамтай — бүгд шилжиж тавигдана');
  o2 = render(two([sp, sp], null), new Map(), { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 30 });
  assert.ok(o2.html.includes('огноо 2 блокт алхмаар шилжиж тавигдана'), 'U4: обьёмгүй ажил — зөвхөн огноо');
  o2 = render(two([sp, sp]), ok3, { blocks: ['B1', 'B2'], initSel: new Set([0, 1]), takt: 0 });
  assert.ok(o2.html.includes('2 блокт тавина'), 'алхам 0 — урьдын бичвэр');
  /* F17: эх муж одоогийн огнооноос өөр → товч гарна (автомат биш); ижил бол алга */
  o2 = render(row([span('2026-11-01', '2027-01-31')]), M({ '2026-11': 300, '2026-12': 300 }), { shiftFrom: { span: sp, months: ok3 } });
  assert.ok(o2.html.includes('Задаргааг огноотой хамт шилжүүлэх'), 'F17: товч гарна');
  assert.equal(o2.disabled, true, 'F17: товч дараагүй бол задаргаа өөрөө шилжихгүй («Тавих» хаалттай хэвээр)');
  o2 = render(row([sp]), ok3);
  assert.ok(!o2.html.includes('Задаргааг огноотой хамт шилжүүлэх'), 'F17: огноо хөдлөөгүй бол товч алга');

  const fs = await import('node:fs');
  const PM = fs.readFileSync('src/modules/huvaari/PlanModal.tsx', 'utf8');
  const ai = PM.indexOf('const apply = () => {');
  const ap = PM.slice(ai, PM.indexOf('const copyTargets'));
  assert.ok(/stepAll \? stepSplits\(/.test(ap) && /byBlk: st\.byBlk/.test(ap) && /resByBlk: st\.resByBlk/.test(ap), 'U4 · F18: «Тавих» алхамтай үед блок бүрийн шилжсэн задаргаа, нөөцийг нэг onApply-д явуулна');
  const ci = PM.indexOf('const copyShifted');
  const cp = PM.slice(ci, PM.indexOf('const gpSum'));
  assert.ok(/stepSplits\(/.test(cp) && !/keys\[Math\.min\(i, keys\.length - 1\)\]/.test(PM), 'C29: байрлалаар хуулах код алга');
  assert.ok(/onWheel: \(e: \{ currentTarget: HTMLInputElement \}\) => e\.currentTarget\.blur\(\)/.test(PM), 'U2: дугуй утгыг өөрчлөхгүй');
  assert.ok(/e\.key === 'ArrowDown' \|\| e\.key === 'ArrowUp'\) \{ e\.preventDefault\(\); moveCell/.test(PM), 'U2: ↑/↓ фокус шилжүүлнэ');
  assert.ok(!/num\(mFocus != null \? mvSum - /.test(PM) && !/\(mFocus == null \|\| mRest == null\) && \(/.test(PM), 'U3: нийлбэр ба төлөвийн мөр фокустай үед ч бүтэн');
  assert.ok(/onPaste: onCellPaste\(col, k\)/.test(PM), 'U1: нүд бүр буулгалттай');
}
console.log('✓ PlanModal: буулгах · хувь · алхамтай «Тавих» · идэвхтэй блок · нэгж/мөнгө/гүйцэтгэл');

/* 2026-11-09: «Бүлгийг шилжүүлэх» дараа модал хаагдахад (`undoDragOnClose`) чирэлт ба шилжүүлэлт буцаагдахгүй —
   хуулах, «Доторх ажилд тараах»-тай адил `forgetDrag()` дуудна */
{
  const { readFileSync } = await import('node:fs');
  const H = readFileSync('src/modules/Huvaari.tsx', 'utf8');
  assert.ok(H.includes('(d, bs) => { forgetDrag(); shiftGroup(modalRow.oid, d, bs); }'), 'onShiftGroup forgetDrag дуудна');
}
console.log('✓ PlanModal: бүлэг шилжүүлэхэд чирэлт мартагдана');
