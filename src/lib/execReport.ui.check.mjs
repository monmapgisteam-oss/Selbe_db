/**
 * УДИРДЛАГЫН ТАЙЛАН — хуваарийн хамралт · нэгтгэлийн өөрийн төлөвлөгөө · блокийн тоо (2026-10-22, аудит).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/execReport.ui.check.mjs
 *
 * Хамгаалж буй алдаанууд:
 *   1. Хуваарь < 95% хамарсан үед «Орон сууцны барилга угсралт хуваариас N нэгж хувиар хоцорч/түрүүлж байна» гэж
 *      ДҮГНЭХ (огноогүй ажлын жин төлөвлөгөөнд 0-ээр орж «төлөвлөсөн» хэт бага гардаг).
 *   2. «Төслийн гүйцэтгэл» (нэгтгэл, 38.9%) нь орон сууцны «Төлөвлөсөн 34.2%»-ийн хажууд зогсож, түүний төлөвлөгөө мэт
 *      уншигдах — нэгтгэлийн ӨӨРИЙН төлөвлөгөө (`negtgelProjectPlan`, 71.9%) хамт харагдах ёстой.
 *   3. §3 «111 блок» (газрын зургийн полигон) — өөрийн хүснэгт/Дашбоардын 113-тай зөрөх.
 *   4. Нэг эгнээ: бодит 23.1% · төлөвлөсөн 34.2% · зөрүү −9.6 (харагдахгүй 24.55%-иас) — зөрүү нь харагдаж буй тооноос.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const g = globalThis;
const noop = () => {};
const listeners = { addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true };
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(String(k), String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } }; };
const elem = () => ({ style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, getAttribute: () => null, appendChild: (c) => c, removeChild: (c) => c, querySelector: () => null, querySelectorAll: () => [], ...listeners });
Object.assign(g, {
  window: g,
  document: { documentElement: { ...elem(), lang: 'mn' }, body: elem(), head: elem(), createElement: elem, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], ...listeners },
  localStorage: store(), sessionStorage: store(),
  matchMedia: (q) => ({ matches: false, media: q, addListener: noop, removeListener: noop, ...listeners }),
  location: Object.assign(new URL('http://localhost/'), { assign: noop, replace: noop, reload: noop }),
  history: { pushState: noop, replaceState: noop, back: noop, length: 1, state: null },
  ...listeners,
});
if (!g.navigator) g.navigator = {};
g.fetch = () => Promise.reject(new Error('execReport.ui.check: сүлжээгүй'));
process.on('unhandledRejection', noop);

const mod = await import('./execReport.ts');
const fmt = await import('./format.ts');
const { negtgelProjectPlan, execFindings, execFacts, householdsMissingOf, execFinRanges, execNoneUnlisted, execAppendix, measuredLabel } = mod;

let n = 0;
const ok = (name, fn) => { fn(); n += 1; console.log('  ✓', name); };

/* ── 1. Нэгтгэлийн ӨӨРИЙН төлөвлөгөө — `negtgelProjectPct`-ийн ижил томьёо, `planPct`-аар ── */
ok('negtgelProjectPlan = Σ 1-р түвшний (төсөлд эзлэх × төлөвлөгөө) ÷ 100 (амьдаар 71.9%)', () => {
  const rows = [
    { oid: 0, code: '', name: 'Нийт', depth: 0 },
    { oid: 1, code: '1', name: 'ТЭЗҮ', depth: 1 },
    { oid: 2, code: '2', name: 'Зураг', depth: 1 },
    { oid: 3, code: '5', name: 'Барилга', depth: 1 },
    { oid: 4, code: '6', name: 'Хүлээлгэх', depth: 1 },
    { oid: 5, code: '5.1', name: 'Бэлтгэл', depth: 2 },
  ];
  const calc = new Map([
    [0, { inProject: 100, planPct: 1 }],
    [1, { inProject: 5, planPct: 100 }],
    [2, { inProject: 10, planPct: 98.78 }],
    [3, { inProject: 79, planPct: 65.85 }],
    [4, { inProject: 0, planPct: null }],
    [5, { inProject: 3.95, planPct: 99.6 }],
  ]);
  const v = negtgelProjectPlan(rows, calc);
  assert.ok(Math.abs(v - (5 + 9.878 + 52.0215)) < 1e-9, String(v));
  /* жинтэй мөрийн төлөвлөгөө алга → null (0 гэж тооцохгүй) */
  calc.set(3, { inProject: 79, planPct: null });
  assert.equal(negtgelProjectPlan(rows, calc), null);
  assert.equal(negtgelProjectPlan([], new Map()), null, 'мөргүй → null');
});

/* ── 2. Дүгнэлт — хуваарийн хамралт < 95% бол хоцрогдол/түрүүлэлт ДҮГНЭХГҮЙ ── */
const base = (prog) => ({
  gdash: {
    budget: 100, contract: 95, progress: 38.9, progressPlan: 71.85, packages: 74, types: 7, landPct: null,
    land: { total: 0, cleared: 0, remaining: 0, areaM2: 0, byStatus: [], reasons: [] },
    hse: { date: '2026-10-20', workers: 10, equipment: 2, manHours: 80 }, byType: [], bySource: [],
  },
  prog: {
    blocks: 113, households: 8387, householdsMissing: 0, noData: 0, asOf: '2026-10-19',
    actual: 24.55, planned: 34.19, gap: 9.64, actualLag: 24.55, planExcluded: [], planCoverage: 59.08, planFailed: 0,
    packs: [], levels: [], ...prog,
  },
  fin: { planTotal: 0, given: null, givenContracted: 0, givenOther: 0, share: null, remain: null, rows: [], ranges: [], givenUnlisted: 0, planUnlisted: 0 },
  zov: { total: 0, ok: 0, wait: 0, no: 0, unknown: 0, byBagts: [], issues: [] },
  fetchedAt: 0,
});
ok('хамралт 59.1% — «хоцорч байна» БИШ, хамралтын шалтгаантай мөр', () => {
  const f = execFindings(base({})).filter((x) => x.area === 'Гүйцэтгэл');
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.ok(f[0].text.includes('59.08%') && f[0].text.includes('дүгнэсэнгүй'), f[0].text);
  assert.ok(!f.some((x) => /хоцорч байна|түрүүлж байна/.test(x.text)));
});
ok('хамралт мэдэгдэхгүй (null) — мөн дүгнэхгүй', () => {
  const f = execFindings(base({ planCoverage: null })).filter((x) => x.area === 'Гүйцэтгэл');
  assert.ok(f[0].text.includes('—') && !/хоцорч байна/.test(f[0].text), f[0].text);
});
ok('хамралт 100% — урьдын адил «хоцорч байна» (төлөвлөгөө, бодит нь харагдаж буй тоо)', () => {
  const f = execFindings(base({ planCoverage: 100 })).filter((x) => x.area === 'Гүйцэтгэл');
  assert.equal(f.length, 1);
  assert.ok(f[0].text.startsWith('Орон сууцны барилга угсралт хуваариас 9.64 нэгж хувиар хоцорч байна (төлөвлөгөө 34.19%, бодит 24.55%)'), f[0].text);
  const a = execFindings(base({ planCoverage: 100, gap: -2 })).filter((x) => x.area === 'Гүйцэтгэл');
  assert.ok(a[0].text.includes('түрүүлж байна'), a[0].text);
});
ok('AI баримт — орон сууцны багцаар, хамралт ба нэгтгэлийн төлөвлөгөөтэй', () => {
  const t = execFacts(base({}));
  assert.ok(t.includes('Бодит (орон сууцны багцууд): 24.55%'), 'бүх багц биш — орон сууц');
  assert.ok(t.includes('Хуваарийн хамралт (төлөвлөгөөнд огноотой ажлын жин): 59.08% — 95%-иас бага'), t);
  /* 2026-11-23 (аудит): төлөвлөгөөт хувь суурийн нэртэй */
  assert.ok(t.includes('Төлөвлөгөөт хувь — гэрээгээр (нэгтгэл гүйцэтгэл): 71.85%'), t);
  assert.ok(!execFacts(base({ planCoverage: 100 })).includes('95%-иас бага'));
});

/* ── 3. Эх кодын тулгалт — дэлгэц (React/ArcGIS Node-д рендерлэхгүй) ── */
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const ER = strip(readFileSync(new URL('./execReport.ts', import.meta.url), 'utf8'));
const UI = strip(readFileSync(new URL('../modules/ExecReport.tsx', import.meta.url), 'utf8'));
ok('§3 блокийн тоо — түвшний хүснэгтийн олонлог (113), газрын зургийн полигон (111) биш', () => {
  assert.match(ER, /blocks: lvKeys\.size/);
  assert.ok(!/blocks: bld\.blocks/.test(ER), 'хуучин `bld.blocks` (полигон) буцав');
  assert.match(ER, /noData: lvNoData/, '«бөглөгдөөгүй» ч ТЭР олонлогоор');
  assert.match(ER, /blocks: lv \? lv\.size : blockCount\(p\)/, 'багцын блок — түвшний олонлогоос (полигон биш)');
  assert.match(ER, /householdsMissing: lv \? householdsMissingOf\(lv, /, 'багцын «дутуу» өрх полигонгүй блокийг тоолно');
});
ok('толгой: «Төслийн гүйцэтгэл» өөрийн төлөвлөгөөтэй, «Төлөвлөсөн» хамралттай', () => {
  assert.ok(UI.includes("tr('гэрээгээр {0}', pct(x.gdash.progressPlan, 1))") && UI.includes("tr('гүйцэтгэгчийн төлөвлөгөөгөөр {0}', pct(x.gdash.progressPlanP, 1))"), 'төлөвлөгөөт хувь хоёр суурийн нэртэй');
  assert.match(UI, /coverageNote\(x\.prog\.planCoverage\)/);
});
ok('§3 эгнээ: бодит нь зөрүүний тал, дутуу хамралтад «хоцрогдол/түрүүлэлт» биш', () => {
  assert.match(UI, /x\.prog\.planExcluded\.length \? x\.prog\.actualLag : x\.prog\.actual/);
  assert.match(UI, /!coverageOk\(x\.prog\.planCoverage\)\s*\? \{ label: tr\('Зөрүү \(нэгж хувь\)'\), value: '—', sub: coverageNote\(x\.prog\.planCoverage\) \|\| tr\('хуваарь дутуу — дүгнэхгүй'\) \}/);
  assert.match(UI, /plan=\{coverageOk\(x\.prog\.planCoverage\) \? x\.prog\.planned : null\}/, 'дутуу хамралтад PlanMeter «хоцрогдол» өнгөөр будахгүй');
});
ok('ангилал: «Инженерийн дэд бүтэц» өөрийн биет хувьтай (`typePhysNow`)', () => {
  assert.match(ER, /const infra = typePhysNow\(fin, cf, INFRA_TYPE, nowYm\);/);
  assert.match(ER, /if \(infra\) catPct\.set\(INFRA_TYPE, infra\.pct\);/);
});

/* ── 2026-10-23: полигонгүй блок ч өрхийн мэдээлэлгүйд тоологдоно ── */
ok('householdsMissingOf: AIL_TOO хоосон полигон + полигонгүй блок, дээд хязгаар нь блокийн тоо', () => {
  const keys = new Set(['Б1|1', 'Б1|2', 'Б1|3', 'Б2|1']);
  assert.equal(householdsMissingOf(keys, ['Б1|1', 'Б1|2', 'Б1|3', 'Б2|1'], 0), 0, 'бүгд полигонтой, өрхтэй');
  assert.equal(householdsMissingOf(keys, ['Б1|1', 'Б1|2'], 0), 2, 'полигонгүй 2 блок');
  assert.equal(householdsMissingOf(keys, ['Б1|1', 'Б1|2'], 1), 3, 'хоосон 1 + полигонгүй 2');
  assert.equal(householdsMissingOf(keys, [], 9), 4, 'дээд хязгаар — блокийн тоо');
  assert.ok(ER.includes('householdsMissingOf(lvKeys, uniqueBlocks(bld.rows).map((b) => b.key), bld.householdsMissing)'), 'prog.householdsMissing полигонгүй блокийг тоолно');
});

/* ── 2026-11-04: 04-ийн хүснэгт толгойтойгоо тэнцүү — олон багц хамарсан олголт тусдаа мөр ── */
const { HO_IPC } = await import('./services.ts');
const { hoTotals } = await import('./ipc.ts');
ok('execFinRanges: Σ мөр + Σ диапазон + givenUnlisted = hoTotals(pays).paid («Багц-1-4» 876,465,164)', () => {
  const HC = HO_IPC.contractFields, P = HO_IPC.payFields;
  const pay = (pkg, dun) => ({ [HC.pkg]: pkg, [P.amount]: dun });
  const pays = [pay('Багц-1', 70_000), pay('Багц-2', 143_000), pay('Багц-7.1', 1_868), pay('Багц-1-4', 876_465_164), pay('Багц-1-4', null)];
  const rows = [{ given: 70_000 }, { given: 143_000 }, { given: 1_868 }];
  const paid = hoTotals(pays).paid;
  const r = execFinRanges(rows, pays, paid);
  assert.equal(r.ranges.length, 1);
  assert.equal(r.ranges[0].label, 'Багц-1-4');
  assert.deepEqual(r.ranges[0].members, ['БАГЦ1', 'БАГЦ2', 'БАГЦ3', 'БАГЦ4']);
  assert.equal(rows.reduce((s, x) => s + x.given, 0) + r.ranges.reduce((s, x) => s + x.given, 0) + r.givenUnlisted, paid, 'Σ мөр + диапазон = толгойн «Олгосон»');
  assert.equal(r.givenUnlisted, 0);
  /* багц жагсаалтад алга түлхүүрийн олголт → givenUnlisted (хүснэгт толгойтойгоо тэнцүү хэвээр) */
  const r2 = execFinRanges(rows.slice(0, 2), pays, paid);
  assert.equal(r2.givenUnlisted, 1_868);
  assert.equal(execFinRanges(rows, pays, null).givenUnlisted, 0, 'олголт уншигдаагүй → 0');
});
ok('дэлгэц · PDF · AI баримт — диапазон мөр ба мөргүй олголт гардаг', () => {
  assert.match(UI, /x\.fin\.ranges\.map\(\(g\) => \(/);
  /* 2026-11-05 (аудит): жагсаалтад ороогүй ГЭРЭЭЛСЭН дүн ч тэр мөрөнд — Σ мөр = толгойн «Гэрээлсэн» */
  assert.match(UI, /\(x\.fin\.givenUnlisted > 0 \|\| x\.fin\.planUnlisted > 0\) &&/);
  assert.match(UI, /x\.fin\.planUnlisted > 0 \? money2\(x\.fin\.planUnlisted\) : '—'/);
  const PDF = strip(readFileSync(new URL('./execPdf.ts', import.meta.url), 'utf8'));
  assert.match(PDF, /\.\.\.f\.ranges\.map\(\(g\): TableCell\[\] => \[/);
  assert.match(PDF, /f\.givenUnlisted > 0 \|\| f\.planUnlisted > 0 \?/);
  const t = execFacts({ ...base({}), fin: { ...base({}).fin, ranges: [{ label: 'Багц-1-4', given: 876465164, members: ['БАГЦ1'] }], givenUnlisted: 5 } });
  assert.ok(t.includes('- Багц-1-4 (хэд хэдэн багц хамарсан олголт): олгосон 876,465,164 ₮'), t);
  assert.ok(t.includes('- Багцын мөрд ороогүй олголт: 5 ₮'), t);
});

ok('2026-11-06: хэмжигдээгүй явц AI баримтад 0% («мэдээлэлгүй» биш)', () => {
  const x = { ...base({ packs: [{ key: 'БАГЦ5', name: 'Багц 5', kind: 'infra', blocks: 0, households: 0, householdsMissing: 0, progress: null }] }) };
  x.gdash = { ...x.gdash, byType: [{ label: 'Төрөл', cost: 1, contract: 0, perf: null, n: 1, contracted: 0 }] };
  const t = execFacts(x);
  assert.ok(t.includes('- Багц 5: 0.00%'), t);
  assert.ok(t.includes('- Төрөл: 1 / 0 / 0.00%'), t);
});
ok('2026-11-06: сүүлийн 30 хоногийн осол дүгнэлтэд — амь насанд ноцтой бол улаан, нэрсээр; хуучин осол тоологдохгүй', () => {
  const at = Date.UTC(2026, 10, 5);
  const x = { ...base({}), fetchedAt: at, incidents: [
    { ognoo: at - 5 * 86400000, bagts: 'Багц-1', turul: 'Эд хөрөнгийн хохирол' },
    { ognoo: at - 24 * 86400000, bagts: 'Багц-2', turul: 'Амь нас эрсдэж болзошгүй байсан осол' },
    { ognoo: at - 90 * 86400000, bagts: 'Багц-4.1', turul: 'Ноцтой осол' },
  ] };
  const f = execFindings(x).find((y) => y.area === 'Хөдөлмөрийн аюулгүй байдал');
  assert.equal(f.sev, 'bad');
  assert.ok(f.text.includes('2 осол, зөрчил') && f.text.includes('Багц-2 · Амь нас'), f.text);
  assert.equal(f.items.length, 2);
  assert.ok(!execFindings({ ...x, incidents: [x.incidents[2]] }).some((y) => y.area === 'Хөдөлмөрийн аюулгүй байдал'), 'хуучин осол');
  assert.ok(!execFindings(base({})).some((y) => y.area === 'Хөдөлмөрийн аюулгүй байдал'), 'бүртгэлгүй оролт');
});
ok('2026-11-06: багцын мөрд ороогүй гэрээгүй ажил хавсралтад нэрээрээ', () => {
  const row = (o) => ({ isWork: true, note: 'Урьдчилсан дүн', cost: 10, pkg: '', pkg2: '', name: '', ...o });
  const cf = [
    row({ pkg2: 'БАГЦ 1- 4', name: 'Суурийн холболтын ажил', cost: 82596282000 }),
    row({ pkg2: 'Багц-16.1', name: 'Өндөржилт' }),
    row({ pkg2: 'Багц-8', name: '110кВ', cost: 55392097774 }),
    row({ pkg2: 'Багц-9', cost: 0 }),
    row({ pkg2: 'Багц-3.2', note: 'Гэрээлсэн дүн', cost: 5 }),
    row({ pkg2: 'Газар', isWork: false, cost: 5 }),
    row({ pkg2: '', name: 'Төслийн түвшний ажил', cost: 65081070000 }),
  ];
  const un = execNoneUnlisted(cf, new Set(['БАГЦ161']));
  assert.deepEqual(un.map((u) => u.budget), [82596282000, 65081070000, 55392097774], 'мөнгөтэй, гэрээгүй, жагсаалтад ороогүй л');
  assert.equal(un[0].label, 'БАГЦ 1- 4 · Суурийн холболтын ажил');
  const app = execAppendix({ ...base({}), fin: { ...base({}).fin, noneUnlisted: un } }, []);
  assert.equal(app[0].kind, 'finNone');
  assert.ok(app[0].title.includes('3 багц, ажил') && app[0].items[0].includes('82,596,282,000'), JSON.stringify(app[0]));
});

ok('2026-11-09: хэмжилтийн огноо — хамгийн хуучин нь өөр бол хамт (удирдлагын тайлан · PDF · инфографик нэг функц)', () => {
  assert.equal(measuredLabel({ asOf: '2026-10-28', asOfOldest: '2026-09-29' }), 'хэмжилт 2026-10-28, хамгийн хуучин 2026-09-29');
  assert.equal(measuredLabel({ asOf: '2026-10-28', asOfOldest: '2026-10-28' }), 'хэмжилт 2026-10-28');
  assert.equal(measuredLabel({ asOf: '2026-10-28' }), 'хэмжилт 2026-10-28');
  assert.equal(measuredLabel({ asOf: '' }), '');
  for (const f of ['../modules/ExecReport.tsx', './execPdf.ts', './execInfographic.ts', './audienceReport.ts']) {
    assert.ok(readFileSync(new URL(f, import.meta.url), 'utf8').includes('measuredLabel('), `${f}: measuredLabel алга`);
  }
});

ok('2026-11-09: хэмжигдээгүй багцын явц 0% («—» биш); UI-д товчлол («ГИШС», «HO хүснэгт», «н.х») ба Excel алга', () => {
  const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.ok(src('../modules/ExecReport.tsx').includes('pct(p.progress ?? 0, 1)'));
  assert.ok(src('../modules/Tailan.tsx').includes('text: pct(b.progress ?? 0, 2)') && src('../modules/Tailan.tsx').includes('{pct(b.progress ?? 0, 2)}'));
  assert.equal(src('../modules/Dashboard.tsx').split('display: pct(r.progress ?? 0, 1)').length - 1, 2);
  const trs = (f) => [...src(f).matchAll(/tr\('([^']*)'/g)].map((m) => m[1]);
  for (const f of ['../modules/HeadKpi.tsx', '../modules/Dashboard.tsx', '../modules/ExecReport.tsx', './ceo/ipc.ts', './audienceReport.ts']) {
    for (const t of trs(f)) assert.ok(!/ГИШС|HO хүснэгт|н\.х(?![а-яөү])|Excel/.test(t), `${f}: ${t}`);
  }
});

ok('2026-11-30: «Багцын гүйцэтгэл» уншигдаагүй бол багцын хувь «уншигдсангүй» (0% биш) — дэлгэц · PDF · PNG · текст', () => {
  const { execPkgText } = mod;
  const { pct } = fmt;
  assert.equal(execPkgText({ pkgUnread: true }, null, 2), 'уншигдсангүй');
  assert.equal(execPkgText({ pkgUnread: false }, null, 1), pct(0, 1), 'уншигдсан үед хэмжилтгүй = 0%');
  assert.equal(execPkgText({}, 42.1, 2), pct(42.1, 2));
  const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(src('./execReport.ts'), /pkgUnread: !pkgPlan,/, 'pkgUnread тавигдахгүй байна');
  assert.match(src('../modules/ExecReport.tsx'), /x\.prog\.pkgUnread \?/, 'дэлгэц уншигдаагүйг шалгахгүй');
  assert.match(src('./execPdf.ts'), /p\.pkgUnread \?/, 'PDF уншигдаагүйг шалгахгүй');
  assert.match(src('./execInfographic.ts'), /if \(p\.pkgUnread\)/, 'PNG уншигдаагүйг шалгахгүй');
  /* Хугацааны сум (бөглөх хуудасны биет) ТТБ-ийн S-ийн хажууд зурагдахгүй */
  assert.ok(!src('../modules/ExecReport.tsx').includes('packTrendOf('), 'дэлгэцэнд биет сум S-ийн хажууд');
  assert.ok(!src('./execPdf.ts').includes('packTrendOf('), 'PDF-д биет сум S-ийн хажууд');
});

ok('2026-11-30 (аудит): «Олгосон» = finance.paid (нөхөх олговортой) — толгой, хувь, үлдэгдэл, гадуурх олголт НЭГ суурь', () => {
  assert.ok(ER.includes('const finGivenAll = finGiven == null ? null : finance.paid ?? finGiven;'), 'нийт олгосон finance.paid-аас биш');
  assert.ok(ER.includes('given: finGivenAll, givenIpc: finGiven,'), 'fin.given / fin.givenIpc');
  assert.ok(ER.includes('finGivenAll - finGivenContracted < 0.5 ? 0 : finGivenAll - finGivenContracted'), 'гадуурх олголт нийт олгосноос');
  assert.ok(ER.includes('unsplitPays(fin.pays, fin.contracts), finGivenAll)'), 'хүснэгтийн «Нийт»-тэй тэнцэх мөр');
  /* IPC 800, гэрээлсэн багцад 790 + ТЭЗҮ 5 + олговор 100 → нийт 900, гэрээлсэнд 895, гадуурх 5 (урьд нь 800 < 895 → 0) */
  const all = 800 + 100, contracted = 790 + 5 + 100;
  assert.equal(all - contracted, 5);
  assert.equal(execFinRanges([{ given: 790 }], [], all).givenUnlisted, 110, 'мөрд ороогүй олголт (ТЭЗҮ · гадуурх · олговор) нийттэй тэнцэнэ');
});

ok('2026-11-30 (аудит): «Ажлын төрлөөр» — эх уншигдаагүй гүйцэтгэл «уншигдсангүй», 0.0% биш', () => {
  assert.equal(mod.execTypePerfText({ perf: null, perfUnread: true }), 'уншигдсангүй');
  assert.equal(mod.execTypePerfText({ perf: null }), fmt.pct(0, 1), 'хэмжилтгүй = 0% (хэрэглэгчийн дүрэм)');
  assert.equal(mod.execTypePerfText({ perf: 12.34 }), fmt.pct(12.34, 1));
  assert.ok(ER.includes('...(wbs == null ? { perfUnread: true } : {}),'), 'ТЭЗҮ мөрд унасан эхийн тэмдэг');
  for (const f of ['../modules/ExecReport.tsx', './execPdf.ts', './execInfographic.ts']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(s.includes('execTypePerfText(t)') && !s.includes('pct(t.perf ?? 0, 1)'), `${f}: гүйцэтгэл execTypePerfText-ээр биш`);
  }
});

ok('2026-11-30 (аудит): биет гүйцэтгэлийн шугам «Бодит» хавтантай нэг хүрээ; өдөр солигдоход хугацаа шинэчлэгдэнэ', () => {
  const s = readFileSync(new URL('../modules/ExecReport.tsx', import.meta.url), 'utf8');
  assert.ok(s.includes('<PlanMeter value={x.prog.planExcluded.length ? x.prog.actualLag : x.prog.actual}'), 'PlanMeter хүрээ');
  assert.ok(s.includes('ubDayKey(prev) !== ubDayKey(now) ? now : prev'), 'өдөр солигдоход periodNow');
});

console.log(`execReport.ui.check: ${n} шалгуур ✅`);
process.exit(0);
