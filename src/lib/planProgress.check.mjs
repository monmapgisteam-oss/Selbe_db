/**
 * ТӨЛӨВЛӨГӨӨТ МУРУЙ ↔ ХУВААРИЙН ГЭРЭЭ — offline.
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/planProgress.check.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SRC = fs.readFileSync('src/lib/planProgress.ts', 'utf8');
const SHEET = fs.readFileSync('src/modules/sheet/bagtsSheet.ts', 'utf8');

/* ── 1. ХУУДАСНЫ ТООЦООЛЛЫГ ашиглана — өөрийн томъёо БИЧИХГҮЙ ── */
assert.match(SRC, /import\s*\{[^}]*loadRows[^}]*planCurve[^}]*\}\s*from\s*'@\/modules\/sheet\/bagtsSheet'/,
  '`loadRows` ба `planCurve`-ийг хуудасны модулиас авах ёстой');
assert.match(SRC, /planCurve\(sh\.rows,\s*sh\.nBld,\s*asOfs/,
  'муруйг `planCurve`-ээр бодох ёстой');
assert.ok(!/\bplanAt\s*\(/.test(SRC),
  '`planAt`-ыг ЭНД дуудаж болохгүй — жигнэлт нь `planCurve`-ийнх');
assert.ok(!/a\[sc\.f\.wD\]|a\[sc\.f\.wC\]|sc\.f\.wD\s*\?|Number\(a\[sc\.f\.w/.test(SRC),
  'жингийн талбарыг ЭНД уншиж болохгүй — жигнэлт нь `planCurve`-ийнх');

/* ── 2. БҮЛГИЙН ОГНОО ЦЭВЭРЛЭГДЭХГҮЙ (2026-10-01, хэрэглэгчийн шийдвэр) ── */
assert.doesNotMatch(SRC, /row\.group\s*\?\s*\{\s*\.\.\.row,\s*start:\s*row\.start\.map\(\(\)\s*=>\s*null\)/,
  'бүлгийн огноог муруйд зориулж цэвэрлэх ёсгүй — хуудастай зөрнө');
assert.match(SRC, /rows: rows,|rows,\s*$/m,
  'мөрүүд `planCurve`-д дамжина');

/* ── 3. ЗӨВХӨН барилга угсралтын мөр ── */
assert.match(SRC, /isConstructionNo/,
  'муруй нь «Б.» (барилга угсралт) мөрөөс гарна — бэлтгэл ажил ОРОХГҮЙ');

/* ── 4. САРЫН ЗАДАРГАА дамжина ── */
assert.match(SRC, /import\s*\{[^}]*loadPkgPlan[^}]*planPctFromMonths[^}]*\}\s*from\s*'\.\/huvaariObyem'/,
  'сарын задаргааны модулийг импортлох ёстой');
assert.match(SRC, /planCurve\([^)]*sh\.planPct\)/,
  'сарын задаргаа `planCurve`-д дамжих ёстой');
/* 2026-11-30 (аудит): урьд нь «уналт чимээгүй байх ёстой» гэж шаарддаг байсан нь шугаман муруйг эцсийн мэт харуулж
   кэшлэдэг байв — одоо уналт БАРИГДАНА (муруй бүхэлдээ унахгүй), гэхдээ багц `failed`-д орно (доорх шалгалт). */
/* 2026-12-01: уншигч нь `loadPkgPlanCached` (хүснэгтийн нэг уншилтыг бүх хуудас хуваалцана) */
assert.match(SRC, /loadPkgPlanCached\(pkg\.key\)[\s\S]{0,90}\.catch\(\(e: unknown\)\s*=>\s*\{\s*obFailed = true;/,
  '`loadPkgPlanCached`-ийн уналт баригдаж, багц уншигдаагүйд тооцогдох ёстой');
assert.ok(!/[^\w]loadPkgPlan\(/.test(SRC), 'муруй нь багц бүрээр тусдаа (`loadPkgPlan`) уншихгүй — кэштэй уншигчаар');

/* ── 5. `planCurve` ба `computeAll` ИЖИЛ чадвартай ── */
for (const fn of ['computeAll', 'planCurve']) {
  const i = SHEET.indexOf(`export function ${fn}(`);
  assert.ok(i > 0, `${fn} олдсонгүй`);
  assert.ok(SHEET.slice(i, i + 12000).includes('planPct'),
    `${fn} нь сарын задаргааг дэмжих ёстой`);
}

/* ── 6. ГУРВАН ГАДАРГУУ НЭГ ДҮРЭМ ── */
for (const [f, what] of [
  ['src/modules/sheet/FillNew.tsx', '«Гүйцэтгэл бөглөх»'],
  ['src/lib/hyanaltStore.ts', 'архивт бичих зам'],
]) {
  const t = fs.readFileSync(f, 'utf8');
  assert.ok(t.includes('planPctFromMonths'), `${what} нь задаргааг ашиглах ёстой (${f})`);
}

/* ── 7. ОБЬЁМООР ЖИГНЭХ ЗАМ ХААЛТТАЙ ── */
assert.ok(!/planCurve\([^)]*'obyem'\)/.test(SRC),
  'муруйг ТҮҮХИЙ обьёмоор жигнэж болохгүй — нэгж холилдоно');

/* ── 8. ХУВААРЬГҮЙ САРД ЦЭГ ГАРАХГҮЙ ── */
assert.ok(SRC.includes('a.label < startYm || a.label > endYm'),
  'хуудасны цэг нь хуваарийн мужаас гадуур гарах ёсгүй');
assert.match(SRC, /gRange/,
  'багцын муруй ч мөн мужаараа тасрах ёстой');
assert.match(SRC, /gArr\[i\]\.s \+= plan \* wg;[\s\S]{0,160}return;/,
  'мужаас гадуурх хуудас НЭГТГЭЛД тоологдсоор байх ёстой');
assert.match(SRC, /loadBlockWeights\(\)/,
  'багц/төслийн төлөвлөгөөт хувь блокийн ТӨСВӨӨР жигнэгдэх ёстой (бодит гүйцэтгэлтэй ижил жин)');

/* ── 9. Эвдэрсэн огноо мужаас хасагдана ── */
assert.match(SRC, /OK_LO|sane\(/, 'эвдэрсэн огнооны хамгаалалт үлдэх ёстой');

/* ── 10. `planPctAt` — ШУУД тест (2026-09-25, аудит 8) ── */
{
  const { planPctAt } = await import('./planProgress.ts');
  const S = [{ label: '2026-08', pct: 20 }, { label: '2026-09', pct: 50 }];
  assert.equal(planPctAt(S, '2026-09-15'), 35, 'сарын дундуур — өмнөх сарын эцэс → энэ сарын эцэс шугаман');
  assert.equal(planPctAt(S, '2026-09-30'), 50, 'сарын сүүлийн өдөр = сарын цэг');
  assert.equal(planPctAt(S, '2026-09-31'), 50, '`-31` сарын уртаас их → сарын эцэс');
  assert.equal(planPctAt(S, '2026-08-31'), 20, 'өмнөх сарын цэггүй = хуваарь энэ сард эхэлсэн → 0-ээс');
  assert.ok(Math.abs(planPctAt(S, '2026-08-15') - 20 * (15 / 31)) < 1e-9, 'эхний сар: 0 → 20 шугаман (15/31)');
  assert.equal(planPctAt(S, '2026-11-10'), 50, 'муж өнгөрсөн → сүүлийн өнгөрсөн цэг');
  assert.equal(planPctAt(S, '2026-07-10'), null, 'бүх цэг ирээдүйд → null (төлөвлөгөөгүй ≠ 0)');
  assert.equal(planPctAt(S, 'хог'), null, 'эвдэрсэн огноо → null');
  assert.equal(planPctAt([], '2026-09-15'), null, 'хоосон муруй → null');
  const G = [{ label: '2026-06', pct: 10 }, { label: '2026-07', pct: 20 }, { label: '2026-09', pct: 50 }];
  assert.equal(planPctAt(G, '2026-09-30'), 50, 'цоорхойн дараах сарын эцэс = тэр цэг');
  assert.equal(planPctAt(G, '2026-09-15'), 25, 'өмнөх сарын (08) цэггүй → 0-ээс 50 хүртэл шугаман (15/30)');
  assert.equal(planPctAt(G, '2026-08-15'), 20, 'цоорхой сар (08) дотор → хамгийн сүүлийн өнгөрсөн цэг (07 = 20)');
  assert.equal(planPctAt(G, '2026-08-31'), 20, 'цоорхой сарын эцэс = өмнөх цэг');
}

/* ── 10б. `monthAxis` — тэнхлэгийн 120 сарын ХЯЗГААР чимээгүй биш (2026-10-08) ── */
{
  const { monthAxis, AXIS_MAX_MONTHS } = await import('./planProgress.ts');
  const D = (iso) => Date.parse(`${iso}T00:00:00Z`);
  const ok = monthAxis(D('2026-01-15'), D('2026-03-02'));
  assert.deepEqual(ok.axis.map((a) => a.label), ['2026-01', '2026-02', '2026-03'], 'ердийн муж — сар бүр');
  assert.equal(ok.capped, false, 'ердийн муж таслагдахгүй');
  assert.equal(ok.axis[1].asOf, D('2026-02-28'), 'цэг = сарын эцэс');
  const one = monthAxis(D('2026-05-10'), D('2026-05-20'));
  assert.deepEqual(one.axis.map((a) => a.label), ['2026-05'], 'нэг сар');
  const big = monthAxis(D('2026-01-01'), D('2046-01-01'));
  assert.equal(big.capped, true, '20 жил → таслагдана');
  assert.equal(big.axis.length, AXIS_MAX_MONTHS + 1, 'тэнхлэг хязгаарт таслагдсан (хуучин урт хэвээр)');
  const edge = monthAxis(D('2026-01-01'), D('2036-01-01'));
  assert.equal(edge.axis.length, AXIS_MAX_MONTHS + 1, 'яг 121 сар — хязгаарын зааг');
  assert.equal(edge.capped, false, 'яг хязгаарт багтсан бол таслагдаагүй');
  /* Эх код: таслагдсан бол тэнхлэгээс гадуур дуусах хуудас `failed`-д нэрээр нь ордог */
  assert.match(SRC, /const \{ axis, capped \} = monthAxis\(from, to\);/, 'loadPlanCurve тэнхлэгийг monthAxis-аар');
  assert.match(SRC, /if \(capped\) \{[\s\S]*?if \(sh\.to > last\) failedKeys\.push\(`\$\{sh\.key\}: \$\{tr\(/, 'таслагдсан тэнхлэг → failed-д хуудасны нэр (tr)');
}

/* ── 11. (2026-10-01, хэрэглэгч: бүгдийг зас) САР ДОТОРХ ХУВЬ АЖЛЫН ӨДРӨӨР · КЭШ ── */
assert.ok(/register\(\(\) => \{ curveP = null; \}, \[[^\]]*'BAGTS_SHEET'[^\]]*'HUVAARI_OBYEM'[^\]]*\]\)/.test(SRC),
  'муруй BAGTS_SHEET ба HUVAARI_OBYEM хоёуланд бүртгэгдэх ёстой');

/* ── 2026-10-21 (гүйцэтгэлийн аудит): задаргааны хүснэгт ХООСОН бол багц бүрийн `loadPkgPlan` АЛГАСАГДАНА ──
   Хамгаалах алдаа: (а) тугийг `HUVAARI_OBYEM` бичилтээр хаяхгүй бол обьём батлагдсаны дараа муруй задаргаагүй хэвээр;
   (б) `countPlanRows` нь `null` (шалгаж чадаагүй) үед багцаар асуух зам алга болбол муруй ЧИМЭЭГҮЙ задаргаагүй. */
assert.match(SRC, /import\s*\{[^}]*countPlanRows[^}]*\}\s*from\s*'\.\/huvaariObyem'/,
  '`countPlanRows`-ийг huvaariObyem-оос авна');
assert.match(SRC, /register\(\(\) => \{ planEmptyP = null; \}, \['HUVAARI_OBYEM'\]\)/,
  'хоосон-тугийн кэш HUVAARI_OBYEM бичилтээр хаягдах ёстой');
assert.match(SRC, /emptyP\.then\(\(empty\) => \(empty \? null : retry\(\(\) => loadPkgPlanCached\(pkg\.key\)\)/,
  'хоосон бол задаргаа уншигдахгүй, бусад үед урьдын адил');
assert.match(SRC, /if \(c == null && planEmptyP === mine\) planEmptyP = null;/,
  'шалгаж чадаагүй (`null`) хариуг кэшлэхгүй');
assert.match(fs.readFileSync('src/lib/huvaariObyem.ts', 'utf8'), /returnCountOnly: 'true'/,
  'тоолох асуулга `returnCountOnly` — мөр татахгүй');
/* 2026-12-01: 4 дэх аргумент — ажлын одоогийн обьём (хуваагч) */
assert.ok(/planPctFromMonths\(m, asOf, sane\(s\) && sane\(e\) \? \{ start: s, end: e \} : null, row\.vol\)/.test(SRC),
  'сар доторх хувьд ажлын муж (эвдэрсэн огноо бол null) ба одоогийн обьём дамжих ёстой');
assert.ok(/return spanFrac\(\{ start: s, end: e \}, asOf\);/.test(SHEET),
  '`planAt` нь `plan.spanFrac`-ийг дуудах ёстой — нэг томъёо');

/* ── ТАЛБАРЫН ХЯЗГААРЛАЛТ (2026-10-04, гүйцэтгэлийн аудит) ──
   `loadPlanCurve` мөрийг `planFields`-ээр (`*` биш) уншина. `planCurve` ШИНЭ мөрийн талбар
   уншдаг болвол тэр нь `null` ирж муруй ЧИМЭЭГҮЙ өөрчлөгдөнө — энд барина. */
{
  const body = SHEET.slice(SHEET.indexOf('export function planCurve('), SHEET.indexOf('export function computeAll('));
  const used = new Set([...body.matchAll(/\b(?:r|rows\[i\])\.(\w+)/g)].map((m) => m[1]));
  assert.ok(used.has('money') && used.has('start'), 'planCurve-ийн биеийг олсон байх ёстой');
  /* мөрийн шинж → `planFields`-д байх ёстой бүдүүвчийн талбар (`depth` нь `gun`/TREES-ээс) */
  const covered = { vol: 'sc.f.vol', unit: 'sc.f.unit', money: 'sc.f.money', wD: 'sc.f.wD', start: '...sc.start', end: '...sc.end', depth: 'sc.f.gun', plannedVol: null };
  const pf = SRC.slice(SRC.indexOf('export const planFields'), SRC.indexOf('export async function loadPlanCurve'));
  for (const k of used) {
    assert.ok(k in covered, `planCurve мөрийн «${k}» талбарыг уншдаг болжээ — planFields-д нэмээд энд бүртгэ`);
    if (covered[k]) assert.ok(pf.includes(covered[k]), `planFields нь ${covered[k]}-ийг агуулах ёстой`);
  }
  for (const k of ['sc.f.des', 'sc.f.no', 'sc.f.work', 'sc.f.oid', 'sc.f.fillDate'])
    assert.ok(pf.includes(k), `planFields нь ${k}-ийг агуулах ёстой (planPct · loadRows)`);
  assert.match(SRC, /loadRows\(pkg, s, undefined, planFields\(s\), \{ persist: true \}\)/, 'муруй мөрийг planFields-ээр (persist) уншина');
}

/* ── 2026-10-22 (аудит): ХУВААРИЙН ХАМРАЛТ = муруйн ТӨГСГӨЛ ──
   Огноогүй ажил `planCurve`-д 0 гэж тоологдож жин нь хуваарьт үлддэг (`plan[k][b] ?? 0`) тул муруйн төгсгөл = огноотой
   жингийн хувь. Энэ таамаг эвдэрвэл (огноогүй ажлыг хуваариас хасвал) хамралт үргэлж 100% болж дүгнэлт буцаж худлаа. */
{
  const body = SHEET.slice(SHEET.indexOf('export function planCurve('), SHEET.indexOf('export function computeAll('));
  assert.match(body, /sp \+= w \* \(plan\[k\]\[b\] \?\? 0\);\s*cnt \+= w;/, 'огноогүй дэд ажил 0-ээр орж жин нь хуваарьт үлдэх ёстой (хамралтын үндэс)');
  const { planCoverage, coverageOk, coverageNote, PLAN_COVERAGE_MIN } = await import('./planProgress.ts');
  assert.equal(planCoverage([{ label: '2026-01', pct: 0 }, { label: '2027-03', pct: 8.58 }]), 8.58);
  assert.equal(planCoverage([{ label: '2027-03', pct: 44.1 }, { label: '2026-01', pct: 3 }]), 44.1, 'шошгоор сүүлийн цэг');
  assert.equal(planCoverage(undefined), null, 'муруй алга → null (0 биш)');
  assert.equal(PLAN_COVERAGE_MIN, 95);
  assert.ok(coverageOk(95) && !coverageOk(94.9) && !coverageOk(null));
  assert.equal(coverageNote(8.58), 'хуваарь 8.58% хамарсан');
  assert.equal(coverageNote(100), '');
}

/* ── 2026-11-06 (аудит): Хуудсын бүтэц өөрчлөгдөхөд хуваарийн кэш хаягдана ── */
{
  const BP = fs.readFileSync('src/lib/blockProgress.ts', 'utf8');
  assert.ok(BP.includes("memo(sheetBlocklessKeys, ['BAGTS_SHEET'])"), 'loadInfraUniverse кэш BAGTS_SHEET-ээр хаягдана');
  /* 2026-11-30: жин унасан үеийн доройтсон үр дүнг кэшлэхгүй — `memo`-д нэмэлт аргумент (TTL · `keep`) дагалдана */
  assert.ok(/return u;\s*\}, \['BAGTS_SHEET', 'CASHFLOW_NEW'\][,)]/.test(BP), 'loadBlockUniverse кэш BAGTS_SHEET · CASHFLOW_NEW-ээр хаягдана');
}

/* ── 2026-11-30 (аудит): сарын задаргаа (186) уншигдаагүй бол шугаман муруй руу чимээгүй унахгүй — `failed` ── */
{
  assert.ok(!SRC.includes('.then((x) => x.plan))).catch(() => null)'), 'сарын задаргааны алдааг чимээгүй залгихгүй');
  assert.ok(SRC.includes('obFailed = true;') && /if \(obFailed\) \{\s*failed\.push\(\{ key: pkg\.key, group: bagtsKey\(pkg\.group\) \}\);\s*return;/.test(SRC),
    'сарын задаргаа уншигдаагүй багц failed-д орно (кэшлэгдэхгүй, муруй гарахгүй)');
  assert.ok(SRC.includes('retry(() => loadPkgPlanCached(pkg.key))'),'сарын задаргааг нэг дахин оролдоно');
}

/* ── 2026-12-01: сарын «обьём» — нэгж холихгүй, устсан ажил/блок орохгүй, давхардсан блок нэг удаа ── */
{
  const { volCells, monthVolOf } = await import('./planProgress.ts');
  const rows = [
    { des: 1, work: 'Бетон цутгах', group: false },        // м³
    { des: 2, work: 'Шороо ухах', group: false },          // м³
    { des: 3, work: 'Арматур угсрах', group: false },
    { des: 4, work: 'zzz нэргүй ажил', group: false },     // нэгж тодорхойгүй
    { des: 5, work: 'qqq өөр нэргүй ажил', group: false }, // нэгж тодорхойгүй
    { des: 6, work: 'Бүлэг', group: true },
  ];
  const plan = new Map([
    [1, new Map([['5/1', new Map([['2026-03', 500], ['2026-04', 100]])], ['5/2', new Map([['2026-03', 50]])], ['9/9', new Map([['2026-03', 7000]])]])],
    [2, new Map([['5/1', new Map([['2026-04', 40]])]])],
    [3, new Map([['5/1', new Map([['2026-03', 20]])]])],
    [4, new Map([['5/1', new Map([['2026-05', 3]])]])],
    [5, new Map([['5/1', new Map([['2026-05', 4], ['2026-06', 9]])]])],
    [6, new Map([['5/1', new Map([['2026-03', 1]])]])],     // бүлгийн мөр — навч биш
    [99, new Map([['5/1', new Map([['2026-03', 3000]])]])], // хуудсанд байхгүй болсон ажил
  ]);
  const cells = volCells(rows, plan, ['5/1', '5/2']);
  assert.ok(!cells.some((c) => c.v === 3000 || c.v === 7000 || c.v === 1), 'устсан ажил · хуудсанд байхгүй блок · бүлгийн мөр орохгүй');
  const unitOf1 = cells.find((c) => c.v === 500).unit;
  const unitOf3 = cells.find((c) => c.v === 20).unit;
  const mv = monthVolOf(cells);
  if (unitOf1 !== unitOf3) assert.equal(mv.get('2026-03'), null, '3-р сар: өөр нэгжүүд (бетон + арматур) → тоо гаргахгүй («· 3,520» биш)');
  assert.equal(mv.get('2026-04'), cells.find((c) => c.v === 40).unit === unitOf1 ? 140 : null, '4-р сар: ижил нэгж бол нийлнэ');
  assert.equal(mv.get('2026-05'), null, 'хоёр нэгж тодорхойгүй ажил «нэг нэгж» болж нийлэхгүй');
  assert.equal(mv.get('2026-06'), 9, 'ганц ажлын сар — нэгж тодорхойгүй ч тоо нь утгатай');
  /* давхардсан блокийг алгасах */
  const only = monthVolOf(cells.filter((c) => c.unit === unitOf1 && c.sar === '2026-03'), (b) => b === '5/2');
  assert.equal(only.get('2026-03'), 500, 'аль хэдийн тоологдсон блок (5/2) нэмэгдэхгүй');
  assert.ok(/const fresh = sh\.cells\.filter\(\(c\) => \{ const k = blockKey\(c\.blok\); return !k \|\| !before\.has\(k\); \}\);/.test(SRC),
    'багц/төслийн нийлбэрт багцын өмнөх хуудсанд тоологдсон блок алгасагдана');
  assert.ok(!/volByMonth\.set\(sar, \(volByMonth\.get\(sar\) \?\? 0\) \+ v\)/.test(SRC), 'нэгж харгалзахгүй түүхий нийлбэр үлдээгүй');
}

/* ── 2026-12-01: `planPctAt` — цуваанд ЯГ ӨДРИЙН бодогч хавсаргасан бол сар дотор таамаглахгүй ── */
{
  const { planPctAt, setExactDay } = await import('./planProgress.ts');
  const day = (iso) => Date.parse(`${iso}T00:00:00Z`);
  /* Ганц ажил 02-20..02-28: муруйн цэг 1-р сар 0%, 2-р сар 100%. 02-14-нд зөв нь 0% (таамаглал 50% өгдөг байв) */
  const S = [{ label: '2026-01', pct: 0 }, { label: '2026-02', pct: 100 }];
  assert.equal(planPctAt(S, '2026-02-14'), 50, 'бодогчгүй цуваа — урьдын шугаман таамаглал хэвээр');
  const asked = [];
  const E = setExactDay(S.map((p) => ({ ...p })), (t) => { asked.push(t); return t < day('2026-02-20') ? 0 : ((t - day('2026-02-19')) / 86_400_000 / 9) * 100; });
  assert.equal(planPctAt(E, '2026-02-14'), 0, 'ажил эхлээгүй өдөр 0% (50% биш)');
  assert.deepEqual(asked, [day('2026-02-14')], 'бодогч яг тэр өдрөөр (UTC шөнө дунд) асуугдана');
  assert.ok(Math.abs(planPctAt(E, '2026-02-23') - (4 / 9) * 100) < 1e-9, 'ажлын 4 дэх өдөр = 4/9');
  asked.length = 0;
  assert.equal(planPctAt(E, '2026-02-28'), 100, 'сарын сүүлийн өдөр = сарын цэг');
  assert.equal(planPctAt(E, '2026-02-31'), 100, '`-31` → сарын эцэс');
  assert.equal(planPctAt(E, '2026-03-10'), 100, 'цэггүй сар → сүүлийн өнгөрсөн цэг');
  assert.equal(planPctAt(E, '2025-12-10'), null, 'бүх цэг ирээдүйд → null');
  assert.deepEqual(asked, [], 'сарын эцэс / цэггүй сард бодогч дуудагдахгүй (урьдын дүрэм)');
  const N = setExactDay(S.map((p) => ({ ...p })), () => null);
  assert.equal(planPctAt(N, '2026-02-14'), 50, 'бодогч бодож чадаагүй (null) → шугаман таамаглал');
  assert.equal(planPctAt([...E], '2026-02-14'), 50, 'хуулсан массивт бодогч байхгүй — таамаглал');
  /* `loadPlanCurve` гурван цуваандаа (хуудас · багц · төсөл) бодогч хавсаргана, муруйн цэгтэй ижил `planCurve`-ээр */
  assert.equal((SRC.match(/setExactDay\(/g) ?? []).length, 3, 'bySheet · byBagts · months гурвууланд');
  assert.ok(SRC.includes('planCurve(sh.rows, sh.nBld, [asOf], sh.planPct)'), 'яг өдрийн хувь муруйн цэгтэй нэг томъёогоор');
}

console.log('planProgress.check: ok — ажлын хуваарь ✓ бүлэг дэд ажлаасаа ✓ задаргаа ✓ нэгж холихгүй ✓ мужаар тасарна ✓ planPctAt ✓');
