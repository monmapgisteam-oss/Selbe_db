/**
 * БАГЦЫН ГҮЙЦЭТГЭЛ — НЭГ ТОО БҮХ ДЭЛГЭЦЭД (2026-09-30).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/modules/pkgProgress.ui.check.mjs
 *
 * Шалгана:
 *   1. `pkgProgressOf` ≡ `physLatest(buildPhys(...))` — жагсаалтын тоо ба бусад
 *      дэлгэцийн тоо нэг өгөгдлөөс ЯГ таарна.
 *   2. `buildPacks(rows, pkgPct)` — барилгын багцын `progress` нь Map-аас; Map-д
 *      байхгүй бол `null` (feature-ийн дундаж руу буцаж унахгүй); Map-гүй бол хуучин.
 *   3. `PackKpi` — сонгосон багцын «гүйцэтгэл» хавтан `active.progress`-ийг зурна
 *      (давхардсан feature-ээр дахин дундажлахгүй).
 */
import assert from 'node:assert/strict';

/* ── Хөтөчийн хамгийн бага глобалууд (модулийн дээд түвшний шалгалтад) ── */
const g = globalThis;
const noop = () => {};
const mem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: () => null, get length() { return m.size; },
  };
};
const elem = () => ({
  style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  setAttribute: noop, getAttribute: () => null, appendChild: (c) => c, removeChild: (c) => c,
  querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop,
});
Object.assign(g, {
  window: g,
  document: { documentElement: { ...elem(), lang: 'mn' }, body: elem(), head: elem(), createElement: elem,
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener: noop, removeEventListener: noop },
  localStorage: mem(), sessionStorage: mem(),
  matchMedia: (q) => ({ matches: false, media: q, addListener: noop, removeListener: noop, addEventListener: noop, removeEventListener: noop }),
  addEventListener: noop, removeEventListener: noop,
  location: Object.assign(new URL('http://localhost/'), { assign: noop, replace: noop, reload: noop }),
  history: { pushState: noop, replaceState: noop, state: null },
});
g.fetch = () => Promise.reject(new Error('pkgProgress.ui.check: сүлжээгүй'));
for (const fn of ['setInterval', 'setTimeout']) {
  const orig = g[fn];
  g[fn] = (...a) => { const t = orig(...a); t?.unref?.(); return t; };
}

const { pkgProgressOf } = await import('@/lib/blockProgress.ts');
const { buildPhys } = await import('@/lib/finPhys.ts');
const { buildingKey } = await import('@/lib/services.ts');
const { monthKey } = await import('@/lib/format.ts');
const {
  physLatest, projectPlanOf, physNow, contractMonths, projectLagNow, projectPlanScope, aggregateMonths,
  physNowOf, typePhysNow, infraPhysNow, INFRA_TYPE, lagLevelOf, lagJudged,
} = await import('@/modules/Finance.tsx');
const { planCoverage, coverageOk, coverageNote, PLAN_COVERAGE_MIN } = await import('@/lib/planProgress.ts');
const { buildPacks, PackKpi, blockCount } = await import('@/modules/Bagts.tsx');
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');

/* ── 1. pkgProgressOf ≡ physLatest ── */
const now = monthKey();
const [ny, nm] = now.split('-').map(Number);
const ym = (back) => {
  const d = new Date(ny, nm - 1 - back, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const m2 = ym(2); const m1 = ym(1);
/* Бөглөх хуудасны түүх (`loadBlockHistory`-ийн хэлбэр): БАГЦ1 — 3 блок (29/3 нь
   давхаргад footprint-гүй ч хуудсанд бий), нэг блок нүд нь ЦЭВЭРЛЭГДСЭН (null). */
const hist = new Map([
  [buildingKey('Багц 1', '29/1'), [{ date: `${m2}-05`, pct: 40 }, { date: `${m1}-10`, pct: 90 }]],
  [buildingKey('Багц 1', '29/2'), [{ date: `${m2}-05`, pct: 30 }]],
  [buildingKey('Багц 1', '29/3'), [{ date: `${m1}-12`, pct: 60 }]],
  [buildingKey('Багц 1', '29/4'), [{ date: `${m2}-05`, pct: 20 }, { date: `${m1}-01`, pct: null }]],
  [buildingKey('Багц 2', '5/1'), [{ date: `${m2}-20`, pct: 12.5 }]],
]);
/* `blockProgress.compute`-ийн дүрэм: блок бүрийн СҮҮЛИЙН бичлэг, null бол хасна */
const pm = new Map();
for (const [k, pts] of hist) {
  const last = pts[pts.length - 1];
  if (last.pct != null) pm.set(k, { overall: last.pct, date: last.date, phases: [] });
}
const uni = new Map([
  ['БАГЦ1', ['29/1', '29/2', '29/3', '29/4'].map((b) => buildingKey('Багц 1', b))],
  ['БАГЦ2', ['5/1', '5/2'].map((b) => buildingKey('Багц 2', b))],
  ['БАГЦ31', [buildingKey('Багц 3.1', '5/1')]],
]);
const means = pkgProgressOf(pm, uni);
assert.equal(means.get('БАГЦ1').pct, 45, '(90 + 30 + 60 + 0) / 4 — цэвэрлэгдсэн 29/4 0%-иар хуваарьт (урьд нь /3 = 60)');
assert.equal(means.get('БАГЦ1').blocks, 3);
assert.equal(means.get('БАГЦ1').total, 4);
assert.equal(means.get('БАГЦ2').pct, 6.25, '(12.5 + 0) / 2 — тайлагнаагүй 5/2 0% (урьд нь 12.5)');
assert.equal(means.get('БАГЦ31').pct, 0, 'огт тайлагнаагүй багц 0% (урьд нь Map-д ордоггүй)');
assert.equal(means.has('БАГЦ3'), false, 'хуваарьгүй багц Map-д орохгүй (null ≠ 0)');

const axis = [ym(3), m2, m1, now];
const { phys, physN, physAt } = buildPhys(hist, axis, now, uni);
const monthsOf = (k) => axis.map((label) => ({ label, given: 0, phys: phys.get(k)?.get(label) ?? null }));
for (const k of ['БАГЦ1', 'БАГЦ2']) {
  assert.equal(physLatest(monthsOf(k)), means.get(k).pct,
    `${k}: жагсаалтын «бодит гүйцэтгэл» (physLatest) ≠ pkgProgressOf — дэлгэцүүд зөрнө`);
}
{
  const fin0 = { given: new Map(), phys, physAt, physN };
  const ms = contractMonths({ bagts: 'Багц 3.1' }, fin0);
  assert.equal(physLatest(ms), means.get('БАГЦ31').pct, 'БАГЦ31: жагсаалт 0% биш (pkgProgressOf-оос зөрөв)');
  assert.equal(ms.filter((m) => m.phys != null).length, 1, 'тайлагнаагүй багцад ганц (энэ сарын) 0 цэг');
  /* Хуваарьгүй багц — «—» хэвээр */
  assert.equal(physLatest(contractMonths({ bagts: 'Багц 3.3' }, fin0)), null);
}

/* ── 2. buildPacks(rows, pkgPct) ── */
const blk = (oid, bagts, blok, progress) => ({
  oid, key: buildingKey(bagts, blok), bagts, blok, contractor: 'X', ail: 10, floors: 9, progress, phases: new Map(),
});
/* Давхаргын feature: 29/1 ХОЁР удаа, 29/3 алга (Багц 2 гэж бичигдсэн) */
const rows = [
  blk(1, 'Багц 1', '29/1', 90), blk(2, 'Багц 1', '29/1', 90), blk(3, 'Багц 1', '29/2', 30),
  blk(4, 'Багц 2', '29/3', null), blk(5, 'Багц 2', '5/1', 12.5),
  blk(6, 'Багц 3.1', '5/1', null),
];
const pkgPct = new Map([...means].map(([k, v]) => [k, v.pct]));
const packs = buildPacks(rows, pkgPct);
const pk = (key) => packs.find((p) => p.key === key);
assert.equal(pk('БАГЦ1').progress, 45, 'buildPacks: pkgPct-ийг дагасангүй (feature-ийн дундаж 70 гарах ёсгүй)');
assert.equal(pk('БАГЦ2').progress, 6.25);
assert.equal(pk('БАГЦ31').progress, 0, 'тайлагнаагүй багц 0% (урьд нь null)');
assert.equal(buildPacks(rows, new Map()).find((p) => p.key === 'БАГЦ31').progress, null,
  'pkgPct-д байхгүй (хуваарьгүй) багц null — feature-ийн дундаж руу унахгүй');
{
  /* 2026-11-23: газрын зургийн давхаргын код «Багц 7.1» = БАГЦ71 (гэрээтэй ижил) — хөрвүүлэлтгүйгээр таарна */
  const p7 = buildPacks(rows, new Map([['БАГЦ71', 31.76]])).find((p) => p.key === 'БАГЦ71');
  assert.equal(p7?.progress, 31.76, 'Багц 7.1: гүйцэтгэл газрын зургийн багцад хүрсэнгүй');
  assert.equal(buildPacks(rows, new Map()).find((p) => p.key === 'БАГЦ71').progress, null, 'Багц 7.1: хэмжилтгүй бол null');
  assert.ok(!buildPacks(rows, new Map()).some((p) => p.key === 'БАГЦ7'), 'хуучин код БАГЦ7 үлдээгүй');
}
assert.equal(pk('БАГЦ1').blocks.length, 3, 'блокийн жагсаалт (feature, OID-оор) хэвээр');
assert.equal(blockCount(pk('БАГЦ1')), 2, 'давхардсан полигон блокийн тоонд хоёр орсон');
assert.equal(pk('БАГЦ1').households, 20, 'давхардсан полигоны айл хоёр тоологдов');
/* pkgPct-гүй (хуучин дуудагч) → түлхүүрийн дундаж (90 + 30) / 2 = 60 (урьд нь feature-ээр 70) */
assert.equal(buildPacks(rows).find((p) => p.key === 'БАГЦ1').progress, 60);

/* ── 3. PackKpi — сонгосон багцын «гүйцэтгэл» хавтан ── */
const html = renderToStaticMarkup(React.createElement(PackKpi, { active: pk('БАГЦ1'), packs }));
assert.ok(html.includes('45.00%'), `PackKpi: сонгосон багцын хувь 45.00% биш — ${html.slice(0, 200)}`);
assert.ok(!html.includes('70.00%'), 'PackKpi: feature-ээр дахин дундажласан 70.00% гарав');

/* ── 3b. 2026-10-01 (ШИЙДВЭР): багц СОНГООГҮЙ үеийн «гүйцэтгэл» = төслийн нэгдсэн орон сууцны
      тоо (`physNow`, «Гүйцэтгэл»-ийн толгойтой нэг) — блокийн энгийн дундаж БИШ ── */
{
  const none = renderToStaticMarkup(React.createElement(PackKpi, { active: null, packs, project: { pct: 41.25, loading: false } }));
  assert.ok(none.includes('41.25%'), `сонголтгүй: төслийн тоо гарсангүй — ${none.slice(0, 300)}`);
  assert.ok(none.includes('бодит гүйцэтгэлийн хувь'), '«Гүйцэтгэл»-ийн толгойтой ижил нэр');
  const loading = renderToStaticMarkup(React.createElement(PackKpi, { active: null, packs, project: { pct: null, loading: true } }));
  assert.ok(loading.includes('…'), 'ачаалж байхад «…»');
  /* блокийн энгийн дундаж руу БУЦАЖ УНАХГҮЙ */
  const noProj = renderToStaticMarkup(React.createElement(PackKpi, { active: null, packs }));
  assert.ok(!/\d+\.\d%/.test(noProj.split('бодит гүйцэтгэлийн хувь')[0].slice(-80)), 'project-гүй үед блокийн дундаж гарав');
  /* сонголттой үед — багцын тоо, давхардсан полигон нэг блок */
  const act = renderToStaticMarkup(React.createElement(PackKpi, { active: pk('БАГЦ1'), packs }));
  assert.ok(act.includes('>2<'), `сонгосон багцын блок 2 биш — ${act.slice(0, 300)}`);
}
{
  /* physNow — pkgShared-ийн дахин экспорт ба Finance-ийн эх нэг функц */
  const shared = await import('@/modules/pkgShared.ts');
  assert.equal(shared.physNow, physNow, 'pkgShared.physNow ≠ Finance.physNow');
}

/* ── 4. ТӨСЛИЙН ТӨЛӨВЛӨГӨӨ — бодит (`physNow`)-той НЭГ (ХО) жин (`Finance.projectPlanOf`) ── */
{
  const fin = {
    phys: new Map([['БАГЦ1', new Map()], ['БАГЦ2', new Map()]]),
    contracts: [
      { bagts: 'Багц 1', ho_dun_geree: 400, bagts_tuvshin1: '1' },
      { bagts: 'Багц 2', ho_dun_geree: 600, bagts_tuvshin1: '1' },
      /* «Нийт»-ийн гадна (7-р хэсэг) — жинд орохгүй */
      { bagts: 'Багц 2', ho_dun_geree: 9999, bagts_tuvshin1: '7' },
    ],
  };
  const pc = {
    /* блокоор жигнэсэн хуучин төслийн муруй — тэнхлэг/vol эндээс */
    months: [{ label: m2, pct: 111, vol: 5 }, { label: m1, pct: 222, vol: null }],
    byBagts: new Map([
      ['БАГЦ1', [{ label: m2, pct: 10, vol: null }, { label: m1, pct: 20, vol: null }]],
      ['БАГЦ2', [{ label: m1, pct: 50, vol: null }]],
    ]),
    bySheet: new Map(), from: null, to: null, failed: [],
  };
  const s = projectPlanOf(fin, pc);
  /* m2: Б2 эхлээгүй → (400·10 + 600·0)/1000 = 4; m1: (400·20 + 600·50)/1000 = 38 */
  assert.deepEqual(s.map((p) => p.pct), [4, 38], 'projectPlanOf ХО дүнгээр жигнэсэнгүй');
  assert.equal(s[0].vol, 5, 'vol нь PlanCurve.months-оос');
  assert.deepEqual(projectPlanOf(fin, { ...pc, months: [] }), [], 'хуудас унасан (months хоосон) → хоосон');

  const fin3 = {
    phys: new Map([
      ['БАГЦ1', new Map([[m1, 20]])],
      ['БАГЦ2', new Map([[m1, 50]])],
      ['БАГЦ33', new Map([[m1, 0]])],
      ['БАГЦ51', new Map([[m1, 30]])],
    ]),
    physCnt: new Map(), physAt: new Map(), given: new Map(),
    contracts: [
      { bagts: 'Багц 1', ho_dun_geree: 400, bagts_tuvshin1: '1' },
      { bagts: 'Багц 2', ho_dun_geree: 600, bagts_tuvshin1: '1' },
      { bagts: 'Багц 3.3', ho_dun_geree: 1000, bagts_tuvshin1: '1' },
      { bagts: 'Багц 5.1', ho_dun_geree: 5000, bagts_tuvshin1: '2', ajil_tuvshin2: 'ИНЖЕНЕРИЙН ДЭД БҮТЭЦ - Барилга угсралт' },
    ],
  };
  assert.deepEqual(projectPlanOf(fin3, pc).map((p) => p.pct), [4, 38], 'хуваарьгүй багц төслийн шугамыг арилгав');
  assert.deepEqual(projectPlanScope(fin3, pc).excluded, ['Багц-3.3'], 'хасагдсан багц нэрээр — дэд бүтэц (5.1) орохгүй');
  const am = aggregateMonths(fin3, pc).find((m) => m.label === m1);
  assert.equal(am.phys, 19, 'толгойн бодит — орон сууцны бүх багцаар (400·20+600·50+1000·0)/2000; 5.1 (30%) орохгүй');
  assert.equal(am.physLag, 38, 'хоцрогдлын бодит — хуваарьтай Б1+Б2-оор');
  const ln = projectLagNow(fin3, pc, now, `${now}-15`);
  assert.equal(ln.actual, 38);
  assert.equal(ln.planned, 38, `${m1}-ийн эцсийн төлөвлөгөө`);
  assert.equal(ln.gap, 0, 'хуваарийн дагуу явж буй багцууд — хуваарьгүй багц хоцрогдлыг хэтрүүлэхгүй (хуучнаар 19)');
  assert.deepEqual(ln.excluded, ['Багц-3.3']);
  assert.equal(ln.planned - ln.actual, ln.gap);
  assert.equal(ln.coverage, 38);
  assert.equal(coverageOk(ln.coverage), false, '38% < 95% — дүгнэхгүй');
  /* physNow — орон сууцаар; дэд бүтэц өөрийн ангилалд (`physNowOf` / `typePhysNow`) */
  const fin3n = { ...fin3, physN: new Map() };
  assert.equal(physNow(fin3n, now), 19, 'physNow нь дэд бүтцийг агуулахгүй');
  assert.deepEqual(physNowOf(fin3n, new Set(['БАГЦ51']), now), { pct: 30, at: m1 });
  assert.equal(physNowOf(fin3n, new Set(), now), null, 'хоосон олонлог → null (0 биш)');
  assert.deepEqual(typePhysNow(fin3n, [{ type: INFRA_TYPE, pkg2: 'Багц 5.1' }, { type: 'ОРОН СУУЦНЫ ХОРООЛОЛ', pkg2: 'Багц 1' }], INFRA_TYPE, now),
    { pct: 30, at: m1 }, 'ангиллын мөрүүдийн багцаар л');
  assert.equal(typePhysNow(fin3n, [{ type: INFRA_TYPE, pkg2: 'Багц 8' }], INFRA_TYPE, now), null, 'бөглөх хуудасгүй багц → «хэмжигдээгүй» (null ≠ 0)');
  /* «Гүйцэтгэл»-ийн «Төслийн төрөл» — ТҮҮХИЙ Cashflow мөрийн ангиллаар (`finXlChartCat`), GeneralDash-тай нэг тоо */
  assert.deepEqual(infraPhysNow(fin3n, now), { pct: 30, at: m1 });
  /* Хасагдсан багц алга бол `physLag` огт тавигдахгүй (lagOf → `phys`) */
  assert.equal(aggregateMonths({ ...fin, physCnt: new Map(), physAt: new Map(), given: new Map() }, pc)
    .find((m) => m.label === m1)?.physLag, undefined);
}

/* ── 4б. 2026-10-22 (аудит): ХУВААРИЙН ХАМРАЛТ — муруйн төгсгөл; < 95% бол дүгнэхгүй ── */
{
  assert.equal(planCoverage([{ label: '2027-01', pct: 8.58 }, { label: '2026-12', pct: 5 }]), 8.58, 'шошгоор СҮҮЛИЙН цэг (эрэмбээс үл хамаарна)');
  assert.equal(planCoverage([]), null);
  assert.equal(planCoverage(null), null, 'муруй алга → null (0 биш)');
  assert.equal(planCoverage([{ label: '2027-01', pct: 100.0000001 }]), 100, '0–100-д хавчина');
  assert.equal(PLAN_COVERAGE_MIN, 95);
  assert.equal(coverageOk(95), true);
  assert.equal(coverageOk(94.99), false);
  assert.equal(coverageOk(null), false);
  assert.equal(coverageOk(undefined), false);
  assert.equal(coverageNote(59.08), 'хуваарь 59.08% хамарсан');
  assert.equal(coverageNote(99.99), '', 'бүрэн хуваарьт тэмдэглэл нэмэхгүй');
  assert.equal(coverageNote(null), '');
  /* `lagLevelOf` — хамралт бага бол улаан/шар ГАРАХГҮЙ (урьд нь хоцорсон багц «хэвийн» эсвэл худал улаан) */
  assert.equal(lagLevelOf({ gap: 25, coverage: 84.3 }), null, 'Багц 1 (84.3%) — дүгнэхгүй');
  assert.equal(lagLevelOf({ gap: 33.9, coverage: 100 }), 'red', 'Багц 3.2 (100%) — улаан');
  assert.equal(lagLevelOf({ gap: 6, coverage: 95 }), 'yellow');
  assert.equal(lagLevelOf(null), null);
  assert.equal(lagJudged({ coverage: 8.58 }), false);
  assert.equal(lagJudged({ coverage: 100 }), true);
}

/* ── 5. 2026-10-01 (ШИЙДВЭР): «Багцын санхүү»-гийн «олгосон хувь» = олгосон ÷ ГЭРЭЭЛСЭН ДҮН
      (`gdash.contractedScope`) — удирдлагын тайлантай нэг хуваарь, шошго «гэрээний дүнгийн %» ── */
{
  const { pkgFinRows } = await import('@/modules/PkgFin.tsx');
  const { paidPctOf } = await import('@/lib/paidShare.ts');
  assert.equal(paidPctOf(25, 100), 25);
  assert.equal(paidPctOf(25, 0), null, 'гэрээлсэн дүн 0 — хувь зохиохгүй');
  /* PkgFin-д тусдаа хуулбар байхгүй — удирдлагын тайлантай НЭГ томьёо (`paidShare.paidPctOf`) */
  const pkgFinSrc = (await import('node:fs')).readFileSync('src/modules/PkgFin.tsx', 'utf8');
  assert.ok(!/export const paidPctOf/.test(pkgFinSrc) && /import \{[^}]*\bpaidPctOf\b[^}]*\} from '@\/lib\/paidShare'/.test(pkgFinSrc), 'PkgFin: paidPctOf-ийг paidShare-аас импортолно');
  const fin = {
    contracts: [
      /* Багц 1: гэрээлсэн 400 + гэрээгүй мөрийн ХО 600 (төлөвлөгөөнд орно, хуваарьт ОРОХГҮЙ) */
      { bagts: 'Багц 1', geree_dun: 400, ho_dun_geree: 400, ho_dungiin_tailbar: 'Гэрээлсэн дүн', bagts_tuvshin1: '2' },
      { bagts: 'Багц 1', geree_dun: null, ho_dun_geree: 600, ho_dungiin_tailbar: '', bagts_tuvshin1: '2' },
      /* Багц 2: гэрээгүй */
      { bagts: 'Багц 2', geree_dun: null, ho_dun_geree: 500, ho_dungiin_tailbar: '', bagts_tuvshin1: '2' },
    ],
    planTotal: new Map([['БАГЦ1', 1000], ['БАГЦ2', 500]]),
    givenTotal: new Map([['БАГЦ1', 100], ['БАГЦ2', 50]]),
    given: new Map(), phys: new Map(), physCnt: new Map(), physAt: new Map(), pays: [],
  };
  const fr = pkgFinRows(packs, fin).rows;
  const r1 = fr.find((r) => r.key === 'БАГЦ1');
  const r2 = fr.find((r) => r.key === 'БАГЦ2');
  assert.equal(r1.contract, 400);
  assert.equal(r1.pct, 25, 'олгосон 100 ÷ гэрээлсэн 400 = 25% (урьд нь ÷ төлөвлөгөө 1000 = 10%)');
  assert.equal(r2.pct, null, 'гэрээгүй багц — «—»');

  /* ── 2026-11-04: «Багц 7.1» (Cashflow/HO түлхүүр БАГЦ71 → газрын зургийн багц БАГЦ7) мөр АЛГА болдог байв —
        aliasFin талбарт шошго «Багц 7.1» бичиж, pkgKeyOf → БАГЦ71 ≠ БАГЦ7. Одоо алиасын ТҮЛХҮҮРЭЭР. ── */
  const { HO_IPC, pkgKeyOf } = await import('@/lib/services.ts');
  const { hoTotals } = await import('@/lib/ipc.ts');
  const { FIN_PKG_ALIAS, rangePaysOf } = await import('@/lib/pkgAlias.ts');
  for (const [src, a] of Object.entries(FIN_PKG_ALIAS)) assert.equal(pkgKeyOf(a.key), a.key, `${src}: алиасын түлхүүр ${a.key} өөрөө түлхүүр биш`);
  const HC = HO_IPC.contractFields, P = HO_IPC.payFields;
  const pay = (pkg, dun) => ({ [HC.pkg]: pkg, [P.amount]: dun });
  const fin71 = {
    contracts: [
      { bagts: 'Багц-7.1', geree_dun: 23_373, ho_dun_geree: 23_373, ho_dungiin_tailbar: 'Гэрээлсэн дүн', bagts_tuvshin1: '7.1' },
      { bagts: 'Багц 1', geree_dun: 400, ho_dun_geree: 400, ho_dungiin_tailbar: 'Гэрээлсэн дүн', bagts_tuvshin1: '2' },
    ],
    planTotal: new Map([['БАГЦ71', 23_373], ['БАГЦ1', 400]]),
    givenTotal: new Map([['БАГЦ71', 1_868], ['БАГЦ1', 100]]),
    given: new Map([['БАГЦ71', new Map([['2026-10', 1_868]])]]), phys: new Map(), physCnt: new Map(), physAt: new Map(),
    pays: [pay('Багц-7.1', 1_868), pay('Багц-1', 100), pay('Багц-1-4', 876)],
  };
  const pf71 = pkgFinRows(packs, fin71);
  const r7 = pf71.rows.find((r) => r.key === 'БАГЦ71');
  assert.ok(r7, 'БАГЦ71 (Багц 7.1) мөр алга');
  assert.equal(r7.label, pk('БАГЦ71').name, 'нэр нь багцынх хэвээр');
  assert.equal(r7.contract, 23_373);
  assert.equal(r7.given, 1_868, 'Багц 7.1-ийн олголт өөрийн мөрд');
  assert.equal(r7.pct, (1_868 / 23_373) * 100);
  assert.ok(!pf71.rows.some((r) => r.key === 'БАГЦ7'), 'хуучин код БАГЦ7-оор мөр үүсэхгүй');
  /* Σ мөр + олон багц хамарсан олголт = hoTotals(pays).paid (удирдлагын тайлангийн 04 толгойтой тэнцүү) */
  const paid71 = hoTotals(fin71.pays).paid;
  assert.equal(pf71.rows.reduce((s, r) => s + r.given, 0) + rangePaysOf(fin71.pays).reduce((s, r) => s + r.amount, 0), paid71);
  assert.equal(paid71, 1_868 + 100 + 876);
  /* сарын цуваа ч ИЖИЛ түлхүүрээр (contractMonths → given.get) — Багц 7.1-ийн график 0 биш */
  const { aliasFin } = await import('@/modules/PkgFin.tsx');
  const a71 = aliasFin(fin71);
  const row71 = a71.contracts.find((r) => r.bagts === 'Багц-7.1'); // 2026-11-23: хөрвүүлэлтгүй — нэр нь өөрөө
  assert.ok(row71 && pkgKeyOf(row71.bagts) === 'БАГЦ71', 'aliasFin: талбар өөрийн түлхүүртэй');
  assert.equal(contractMonths(row71, a71).find((m) => m.label === '2026-10')?.given, 1_868, 'Багц 7.1 сарын олголт олдоно');
}

{
  const { readFileSync } = await import('node:fs');
  /* CRLF ажлын мод — LF болгож жишнэ */
  const src = readFileSync(new URL('./PkgProg.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes("setOvByPack(q.state === 'ready' && !builds.length ? new Map() : null);"), 'ovByPack: бэлэн биш → null');
  assert.ok(src.includes("if (q.state !== 'ready' || !builds.length) return;"), 'ovByPack: барилга иртэл татахгүй');
  assert.ok(src.includes("setOvByCat(null);\n    if (q.state !== 'ready' || !packs.length) return;"), 'ovByCat: эхэнд null, бэлэн биш бол татахгүй');
  assert.ok(!src.includes("if (!packs.length) return;\n    let alive = true;"), 'ovByCat: хуучин «packs ирмэгц тоолох» зам үлдсэн');
  /* 2026-11-27 (аудит №1): эх унасан (`plan.failed`) бол «уншигдсангүй» — Дашбоард · Тайлантай НЭГ ачаалагч */
  assert.ok(src.includes('useAsync(() => loadPlanPkgProgress(), [])') && !src.includes('planPkgProgress(projQ.data)'), 'PkgProg: loadPlanPkgProgress');
  /* 2026-11-27 (аудит №4): барилга ачаалж байхад «Төслийн төрөл» эцсийн мэт харагдахгүй */
  assert.ok(src.includes(") : !active && loading ? ("), 'PkgProg: баруун багана ачаалалтыг хүлээнэ');
  const fin = readFileSync(new URL('./PkgFin.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(fin.includes(") : !active && loading ? ("), 'PkgFin: баруун багана ачаалалтыг хүлээнэ');
  assert.ok(fin.includes("if (finOnly && !givenMap) return <Section tone=\"primary\" title={tr('Төслийн төрөл')}><Loading /></Section>;"), 'PkgFin CatChart: санхүү ачаалж байна');
  assert.ok(fin.includes("finOnly && r.n > 0 ? tr('гэрээгүй')"), 'PkgFin CatChart: «гэрээгүй»');
  assert.ok(fin.includes("useAsync(() => loadProjectContractTotal(), [])") && !fin.includes('loadProjectContractTotal().catch'), 'PkgFin: гэрээлсэн нийтийн уналтыг нуухгүй');
}

/* ── 2026-11-27 (аудит №5): олон багцын жагсаалттай олголт багц бүрд (`planPaidSync`-тэй нэг) — «Багцын санхүү» ── */
{
  const { pkgFinRows } = await import('@/modules/PkgFin.tsx');
  const { pkgGivenOf } = await import('@/modules/Finance.tsx');
  const { HO_IPC } = await import('@/lib/services.ts');
  const HC = HO_IPC.contractFields, P = HO_IPC.payFields;
  const contracts = [
    { bagts: 'Багц 1', uy_shat: 'Барилга угсралт', geree_dun: 300, ho_dun_geree: 300, ho_dungiin_tailbar: 'Гэрээлсэн дүн', bagts_tuvshin1: '2' },
    { bagts: 'Багц 2', uy_shat: 'Барилга угсралт', geree_dun: 100, ho_dun_geree: 100, ho_dungiin_tailbar: 'Гэрээлсэн дүн', bagts_tuvshin1: '2' },
  ];
  const pays = [
    { [HC.pkg]: 'Багц-1', [P.amount]: 10, [HC.workType]: 'Барилга угсралт' },
    { [HC.pkg]: 'БАГЦ-1, БАГЦ-2', [P.amount]: 40, [HC.workType]: 'Барилга угсралт' },
  ];
  const { given, givenTotal } = pkgGivenOf(pays, contracts);
  const fin = { contracts, planTotal: new Map([['БАГЦ1', 300], ['БАГЦ2', 100]]), givenTotal, given, phys: new Map(), physCnt: new Map(), physAt: new Map(), pays };
  const fr = pkgFinRows(packs, fin).rows;
  assert.equal(fr.find((r) => r.key === 'БАГЦ1')?.given, 40, 'Багц 1: өөрийн 10 + жагсаалтын 30');
  assert.equal(fr.find((r) => r.key === 'БАГЦ2')?.given, 10, 'Багц 2: жагсаалтын 10');
  assert.equal(fr.find((r) => r.key === 'БАГЦ2')?.rangePaid, undefined, 'хуваагдсан тул «хэд хэдэн багцад» биш');
}

console.log('pkgProgress.ui.check.mjs — БҮГД ТЭНЦЛЭЭ');
