/**
 * «ХУВААРЬ» ДЭЛГЭЦИЙН ХАРАГДАЦЫН ЗАСВАР (2026-12-01, V8–V15) — offline эх кодын гэрээ.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/modules/huvaari/ganttVisual.ui.check.mjs
 *
 * Эдгээр нь ЗӨВХӨН зураглалын засвар — тооцоо · хадгалалт · эрх · баганын дараалал хөндөгдөөгүй. Хөтөчгүй тул
 * энд зөвхөн эх кодын бүтэц (класс · текст · тогтмол хоорондын нийцэл) шалгагдана; өнгө · зай нүдээр шалгагдаагүй.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(p, 'utf8');
/** ТАЙЛБАРГҮЙ эх код — тайлбарт бичсэн нэр худал таарахаас. */
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const HV = strip(read('src/modules/Huvaari.tsx'));
const ROW = strip(read('src/modules/huvaari/TaskRow.tsx'));
const TYPES = strip(read('src/modules/huvaari/types.ts'));
const COLW = strip(read('src/modules/huvaari/useColWidths.ts'));
const CSS = strip(read('src/modules/huvaari.module.css'));

let n = 0;
const ok = (m) => { n += 1; console.log('  ✓', m); };
/** CSS дүрмийн бие — `sel {` -ээс эхний `}` хүртэл */
const rule = (sel) => {
  const i = CSS.indexOf(`${sel} {`);
  assert.ok(i >= 0, `CSS дүрэм алга: ${sel}`);
  return CSS.slice(i, CSS.indexOf('}', i));
};

/* ── V8. Зурвасны өнгөний тайлбар ── */
const li = HV.indexOf('className={h.barLeg}');
assert.ok(li > 0, 'зурвасны өнгөний тайлбар (`barLeg`) байх ёстой');
const LEG = HV.slice(li, HV.indexOf('{review && (', li));
for (const st of ['done', 'run', 'todo', 'late', 'none']) {
  assert.ok(LEG.includes(`['${st}',`), `тайлбарт «${st}» төлөв байх ёстой`);
  assert.match(HV, new RegExp(`${st}: h\\.tl[A-Z]`), `«${st}» төлөв ST_CLASS-д байх ёстой — тайлбар зөвхөн БАЙГАА төлөвийг жагсаана`);
}
assert.ok(LEG.includes('ST_CLASS[st]') && LEG.includes('stText(st)'), 'тайлбарын өнгө · нэр нь зурвастай ИЖИЛ эх сурвалжаас (ST_CLASS · stText)');
for (const c of ['h.plBarG', 'h.plBarAll', 'h.plBarViol', 'h.plBarCrit', 'h.legNow']) {
  assert.ok(LEG.includes(c), `тайлбарт ${c} байх ёстой`);
  assert.ok(CSS.includes(`.${c.slice(2)} {`), `${c} класс CSS-д байх ёстой`);
}
assert.ok(!/title=\{[^}]*\}\s*hidden/.test(LEG) && !LEG.includes('<details'), 'тайлбар хулгана аваачихгүйгээр харагдана (нуугдмал биш)');
assert.ok(!/border\s*:/.test(rule('.barLegSw')), '.barLegSw нь хүрээ тавихгүй — бүлгийн зурвасны (`plBarG`) хүрээг дарахгүй');
ok('V8: зурвасны таван төлөв + бүлэг · нийт муж · зөрчил · эгзэгтэй зам · өнөөдөр тайлбарлагдсан');

/* ── V9. Ажлын нэр ── */
assert.match(ROW, /className=\{h\.rowMain\} onClick=\{onPick\}\s*title=\{`\$\{fixCyr\(r\.work\)\}/, 'ажлын нэрийн товчны title бүтэн нэрээр эхэлнэ');
assert.match(ROW, /<span className=\{h\.rowMain\} title=\{`\$\{fixCyr\(r\.work\)\}/, 'нэмэлт мөрийн title ч бүтэн нэрээр эхэлнэ');
assert.ok(HV.includes("['clamp(320px, 22vw, 420px)', 'var(--side-extra, 0px)']"), '«Ажил» баганын суурь өргөн өргөн дэлгэцэд тэлнэ (320 → 420px)');
assert.match(TYPES, /export const PL_ROW = 30;/, 'мөрийн өндөр ХЭВЭЭР — зүүн мөр ба баруун зурвас нэг тогтмолоос');
ok('V9: бүтэн нэр title-д · «Ажил» багана өргөн дэлгэцэд тэлнэ · мөрийн өндөр хөндөгдөөгүй');

/* ── V10. Нэрийн нүд хажуугийн баганыг дарахгүй ── */
assert.match(CSS, /\.rowTree \{ overflow: hidden; \}/, '.rowTree нь дотроо таслана');
ok('V10: «Ажил» нүднээс хэтэрсэн текст дотроо таслагдана');

/* ── V11. Хоногийн хоёр баганын гарчиг ── */
assert.ok(HV.includes("{tr('Гэрээний хоног')}") && HV.includes("{tr('Төлөвлөгөөт хоног')}"), 'хоёр багана өөр гарчигтай');
assert.ok(!/gHeadDays[^\n]*\{tr\('Хоног'\)\}/.test(HV), 'толгойд нүцгэн «Хоног» үлдээгүй');
/* Анхдагч өргөн гурван газар ИЖИЛ: CSS · useColWidths (`--col-extra`-ийн суурь) · sideBasis */
for (const [k, w] of [['gd', 62], ['pd', 80]]) {
  assert.ok(CSS.includes(`--days-w: var(--w-${k}, ${w}px);`), `CSS: --w-${k} анхдагч ${w}px`);
  assert.match(COLW, new RegExp(`${k}: \\{ v: '--w-${k}', \\.\\.\\.DAYS, def: ${w} \\}`), `useColWidths: ${k} анхдагч ${w}`);
  assert.ok(HV.includes(`'var(--w-${k}, ${w}px)'`), `sideBasis: --w-${k} анхдагч ${w}px`);
}
const dMax = Number(/const DAYS = \{ def: \d+, min: \d+, max: (\d+) \}/.exec(COLW)?.[1]);
assert.ok(dMax >= 80, 'хоногийн баганын дээд хязгаар анхдагчаас багагүй');
assert.match(rule('.gHeadTxt'), /overflow: hidden;/, 'гарчгийн текст нүднээсээ гарахгүй');
ok('V11: «Гэрээний хоног» · «Төлөвлөгөөт хоног» — анхдагч өргөн CSS · useColWidths · sideBasis-д ижил');

/* ── V12. Нарийн зурвас ── */
const barMin = Number(/export const BAR_MIN = (\d+);/.exec(TYPES)?.[1]);
const labIn = Number(/export const BAR_LAB_IN = (\d+);/.exec(TYPES)?.[1]);
assert.ok(barMin >= 12 && barMin < labIn, `BAR_MIN (${barMin}) нь харагдахуйц, шошгын босгоос (${labIn}) бага`);
assert.equal((HV.match(/Math\.max\(BAR_MIN, spanDays\(sp\) \* px - 1\)/g) ?? []).length, 2, 'ажлын зурвас хоёр газар (энгийн · «Бүх блок») BAR_MIN-ээр');
assert.ok(!/Math\.max\(10, spanDays\(sp\)/.test(HV), 'хуучин 10px доод өргөн үлдээгүй');
assert.equal((HV.match(/className=\{[^}]*h\.plBarOut\b/g) ?? []).length, 2, 'гадна шошго хоёр газар');
assert.match(HV, /BAR_LAB_IN \? \(\s*<span className=\{h\.plBarLab\}>\{spanDays\(sp\)\}\{tr\('х'\)\}<\/span>\s*\) : !showOld/, 'гадна шошго зөвхөн дотор багтахгүй үед; шилжилтийн тэмдэгтэй (showOld) давхцахгүй');
assert.match(rule('.plBarOut'), /left: calc\(100% \+ 5px\);/, 'гадна шошго зурвасны баруун талд');
assert.match(rule('.plBarOut'), /pointer-events: none;/, 'гадна шошго чирэлтэд саад болохгүй');
ok('V12: зурвасны доод өргөн BAR_MIN · нарийн зурвасны хоног гадна талд');

/* ── V13. Өнөөдөр ── */
assert.match(HV, /<span className=\{h\.tlNow\} style=\{\{ left: xOf\(now\) \}\}/, 'өнөөдрийн шугам зурагдана');
assert.match(HV, /<span className=\{h\.plNowMark\} style=\{\{ left: xOf\(now\) \}\}/, 'толгойд өнөөдрийн тэмдэг');
assert.match(rule('.plNowMark'), /z-index: -1;/, 'толгойн тэмдэг огнооны шошгын ДООР — өнөөдрийн тоог дарахгүй');
assert.match(rule('.plHead'), /z-index: 3;/, '.plHead өөрийн давхаргатай — тэмдгийн −1 дэвсгэрийн доор орохгүй');
const bi = HV.indexOf('${h.tlZoomB} ${h.nowBtn}');
assert.ok(bi > 0, '«Өнөөдөр» товч байх ёстой');
const BTN = HV.slice(bi, HV.indexOf('</button>', bi));
assert.match(BTN, /disabled=\{!\(now >= from && now <= to\)\}/, 'өнөөдөр зурагдсан хүрээнээс гадуур бол идэвхгүй');
assert.match(BTN, /el\.scrollLeft = Math\.max\(0, xOf\(now\) - /, 'товч ЗӨВХӨН хэвтээ гүйлгэнэ');
assert.ok(!BTN.includes('scrollTop') && !BTN.includes('jumpedRef'), 'босоо гүйлгээ · эхний гүйлгээний тугийг хөндөхгүй');
assert.match(strip(read('src/modules/huvaari/useCalendar.ts')), /scrollRef\.current\.scrollLeft = Math\.max\(0, xOf\(now\) - 120\);/, 'эхний гүйлгээний байрлал ХЭВЭЭР');
ok('V13: «Өнөөдөр» товч хэвтээ гүйлгэнэ · шугам + толгойн тэмдэг · эхний гүйлгээ хэвээр');

/* ── V14. Хоосон «—» бүдэг ── */
assert.match(CSS, /\.row \.rowNil:not\(:hover\):not\(:focus-visible\) \{ color: [^;]+; font-weight: 400; \}/, '.rowNil нь зөвхөн өнгө · жин');
assert.ok((ROW.match(/h\.rowNil/g) ?? []).length >= 7, 'огноо · хоног · бодит · нөөц · блокийн дэд мөрийн хоосон нүд бүгд тэмдэглэгдсэн');
assert.match(ROW, /const nil = v == null \? ` \$\{h\.rowNil\}` : '';/, 'огнооны нүд: зөвхөн утгагүй үед');
ok('V14: «—» нь бодит утгаас бүдэг (утга · байрлал хэвээр)');

/* ── V15. «Хамаарал» гарчгийн жишээ ── */
assert.ok(HV.includes("<i className={h.gHeadHint}>{tr('жишээ: {0}', '11FS14')}</i>"), 'жишээ нь «жишээ:» угтвартай');
assert.ok(!HV.includes('<i className={h.gHeadHint}>11FS14</i>'), 'нүцгэн «11FS14» үлдээгүй');
const fs0 = Number(/font-size: ([\d.]+)px;/.exec(rule('.gHeadHint'))?.[1]);
assert.ok(fs0 < 11, `жишээ гарчгаас (11px) жижиг: ${fs0}px`);
assert.match(rule('.gHeadStack'), /overflow: hidden;/, 'гарчиг + жишээ баганаасаа гарахгүй');
ok('V15: «жишээ: 11FS14» — жижиг, бүдэг, гарчгийн доор');

console.log(`\n✓ Хуваарийн харагдацын засвар — ${n} шалгуур\n`);
