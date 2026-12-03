/**
 * «ТУХ» ЗАГВАРЫН (`buildModel`) ХОЛБОЛТЫН ШАЛГУУР — сүлжээгүй, хуурамч өгөгдлөөр.
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/modules/tuh/model.ui.check.mjs
 *
 * Хамгаалж буй алдаанууд (2026-09-30):
 *   1. Барилгын давхарга ирээгүй/унасан үед «0 айл · 0 блок» (null ≠ 0).
 *   2. Нэг HO гэрээ зураг төслийн мөр ба барилгын мөрд ХОЁУЛАНД наалдах (мөнгө холилдох).
 *   3. Нийт олголтын хувь дүнгүй гэрээний олголтоор хөөрөгдөх (`ipcTotals`-аас өөр тоо).
 *   4. Тайлангүй компани «0 хүн», хоосон өдөр 0 багана.
 *   5. 7 хоногийн ахиц хувьсах хуваагчтай (шинэ блок → сөрөг).
 *   6. Гэрээний төлөвлөгөө ЭНЭ сарын бүтэн дүнгээр (хэмжилтийн өдрөөр биш).
 *   7. Гүйцэтгэгчийн төслийн төлөвлөгөө ӨНӨӨДРӨӨР («Гүйцэтгэл»-ийн хэмжилтийн өдрөөс өөр).
 * 2026-10-01 (хэрэглэгч: бүгдийг зас):
 *   9–14. Зураг төсөл «Мэдээлэлгүй», карт бүрийн сүүлийн тайлан (14+ хоног тодорно),
 *         хувьд ороогүй олголт, хянагдаж буй AUTO IPC, ачаалж байхад «…», хоосон хэсэг хураагдсан.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.TZ = 'Asia/Ulaanbaatar';

/* ══ Хөтөчийн глобалууд (импортоос ӨМНӨ) — smoke.ui.check.mjs-ийн дэд олонлог ══ */
const g = globalThis;
const noop = () => {};
const listeners = { addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true };
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(String(k), String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } }; };
class RO { observe() {} unobserve() {} disconnect() {} }
const elem = () => ({ style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, getAttribute: () => null, appendChild: (c) => c, removeChild: (c) => c, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0 }), ...listeners });
Object.assign(g, {
  window: g,
  document: { documentElement: { ...elem(), lang: 'mn' }, body: elem(), head: elem(), createElement: elem, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], activeElement: null, hidden: false, visibilityState: 'visible', cookie: '', ...listeners },
  localStorage: store(), sessionStorage: store(),
  matchMedia: (q) => ({ matches: false, media: q, addListener: noop, removeListener: noop, ...listeners }),
  ResizeObserver: RO, IntersectionObserver: RO, MutationObserver: RO,
  requestAnimationFrame: (cb) => setTimeout(cb, 0), cancelAnimationFrame: (id) => clearTimeout(id),
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  scrollTo: noop, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  location: Object.assign(new URL('http://localhost/'), { assign: noop, replace: noop, reload: noop }),
  history: { pushState: noop, replaceState: noop, back: noop, length: 1, state: null },
  HTMLElement: function HTMLElement() {}, Element: function Element() {}, Node: function Node() {},
  ...listeners,
});
if (!g.navigator) g.navigator = {};
g.fetch = () => Promise.reject(new Error('model.ui.check: сүлжээгүй'));
process.on('unhandledRejection', noop);
for (const fn of ['setInterval', 'setTimeout']) {
  const orig = g[fn];
  g[fn] = (...a) => { const t = orig(...a); t?.unref?.(); return t; };
}

const { buildModel } = await import('./model.ts');
const { monthKey } = await import('@/lib/format');

let n = 0;
const ok = (name, fn) => { fn(); n += 1; console.log('  ✓', name); };
const near = (a, b, msg) => assert.ok(a != null && Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} ≉ ${b}`);

/* ══ Хуурамч өгөгдөл ══ */
const CR = (o) => ({
  objectid: o.oid, bagts: o.pkg, bagts_tuvshin1: o.code ?? '2',
  ajil_tuvshin1: '', ajil_tuvshin2: o.t2 ?? '', ajil_tuvshin3: o.t3 ?? '',
  ajil_uilchilgee: o.name ?? '', geree_dun: o.contract ?? null, ho_dun_geree: o.cost ?? null, ho_dungiin_tailbar: o.note ?? '', olgoson_dun: o.paid ?? null,
  guitsetgegch: '', guitsetgel_huvi: o.prog ?? null, guits_ehleh: null, guits_duusah: null, cashflow_id: o.cf ?? null,
});
const HOUSING = 'ОРОН СУУЦНЫ ХОРООЛОЛ - Барилга угсралт';
const INFRA = 'ИНЖЕНЕРИЙН ДЭД БҮТЭЦ - Барилга угсралт';
const contracts = [
  CR({ oid: 11, pkg: 'БАГЦ-1', t2: HOUSING, cost: 1000, note: 'Гэрээлсэн дүн', cf: 7, contract: 800, paid: 300 }),
  CR({ oid: 1, pkg: 'Багц 7.1', code: '1', cost: 50, note: 'Гэрээлсэн дүн' }),
  CR({ oid: 56, pkg: 'БАГЦ-7.1', t2: INFRA, t3: 'Инженерийн бэлтгэл ажил', cost: 500, note: 'Гэрээлсэн дүн', prog: 10, contract: 400 }),
];
const PAY = (code, pkg, dun, date, no = null) => ({ geree_kod: code, bagts: pkg, dun, guilgee_ognoo: date, ipc_dugaar: no, tulult_turul: 'Гүйцэтгэл' });
const HC = (o) => ({
  code: o.code, key: o.key, pkg: o.pkg, project: '', contractor: '', workType: o.workType ?? 'Барилга угсралт',
  contractNo: '', budgetTotal: null, contractTotal: o.total, saving: null, pays: o.pays,
  advanceTotal: null, workTotal: null, paidTotal: o.paid, paidPct: null,
});
const AUTO1 = { murun_id: 'AUTO|БАГЦ1|2026-09-09', geree_kod: 'Багц-1', bagts: 'Багц-1', dun: null, guits_une: 500, guilgee_ognoo: '2026-09-09', ipc_dugaar: null, tulult_turul: 'Гүйцэтгэл' };
const p1 = [PAY('Багц-1', 'Багц-1', 200, '2026-08-10', 1), AUTO1];
const p71 = [PAY('Багц-7.1', 'Багц-7.1', 100, '2026-08-01', 1)];
const p45 = [PAY('', '', 300, '2026-07-01')];
const contractsHo = [
  HC({ code: 'Багц-1', key: 'БАГЦ1', pkg: 'Багц-1', total: 800, paid: 200, pays: p1 }),
  HC({ code: 'Багц-7.1', key: 'БАГЦ71', pkg: 'Багц-7.1', total: 400, paid: 100, pays: p71 }),
  /* гэрээт дүн ТОДОРХОЙГҮЙ гэрээ — хувьд орохгүй */
  HC({ code: '', key: '', pkg: '', total: null, paid: 300, pays: p45 }),
];
const M = (o) => new Map(Object.entries(o).map(([k, v]) => [k, new Map(Object.entries(v))]));
const fin = {
  contracts,
  planTotal: new Map(),
  given: new Map(),
  givenTotal: new Map(),
  phys: M({ БАГЦ1: { '2026-08': 20 } }),
  physCnt: M({ БАГЦ1: { '2026-08': 2 } }),
  physAt: M({ БАГЦ1: { '2026-08': '2026-08-05' } }),
  pays: [...p1, ...p71, ...p45],
  contractsHo,
};
const series = [{ label: '2026-07', pct: 10, vol: null }, { label: '2026-08', pct: 41, vol: null }, { label: '2026-09', pct: 70, vol: null }];
const plan = { months: series, bySheet: new Map(), byBagts: new Map([['БАГЦ1', series]]), from: null, to: null, failed: [] };
const cfPlan = [
  { id: 7, start: Date.UTC(2026, 6, 1), pct: 30, amount: null },
  { id: 7, start: Date.UTC(2026, 7, 1), pct: 31, amount: null },
  { id: 7, start: Date.UTC(2026, 8, 1), pct: 39, amount: null },
];
/* 7 хоногийн ахиц — ӨНӨӨДРИЙН өдөртэй харьцангуй (тест хэзээ ч ажилласан) */
const dd = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hist = new Map([
  ['Багц 1|5/1', [{ date: dd(-10), pct: 50 }]],
  ['Багц 1|5/2', [{ date: dd(-2), pct: 10 }]],
]);
const comp = (w, t, mo, ga) => ({ workers: w, technik: t, mongol: mo, gadaad: ga, bagts: 'Багц -1' });
const workforce = {
  latestKey: dd(-1), prevKey: dd(-2), workersLatest: 0, workersPrev: 120, delta: -120, deltaPct: -100,
  manHours: null, technik: 0, headerWorkers: null, staleDays: 1, unreported: ['HHDMGK'],
  companies: [{ sfx: 'HHDMGK', label: 'x', bagts: 'Багц -1', workers: 0, technik: 0, mongol: null, gadaad: null, prev: 120, delta: -120, deltaPct: -100, unreported: true }],
  days: [
    { key: dd(-1), at: 2, oid: 2, rowsInDay: 1, header: { workers: null, manHours: null, technik: null }, comp: { HHDMGK: comp(0, 0, null, null) }, workers: null, technik: null },
    { key: dd(-2), at: 1, oid: 1, rowsInDay: 1, header: { workers: null, manHours: null, technik: null }, comp: { HHDMGK: comp(120, 5, 100, 20) }, workers: 120, technik: 5 },
  ],
};
const docs = [
  { oid: 1, kind: 'MA', docNo: 'x', org: '', bagts: 'Багц 7.1', seq: 1, rev: 0, title: 'a', status: 'Батлагдсан', author: '', sentAt: null, reviews: {}, decidedAt: null, rep: null },
];
const input = (over = {}) => ({
  fin, plan, cfPlan, packs: null, hist, commission: new Map(), workforce, docs,
  contractedNote: 'Гэрээлсэн дүн', failed: [], ...over,
});

const m = buildModel(input());
const h1 = m.rows.find((r) => r.p.key === 'БАГЦ1');
const d71 = m.rows.find((r) => r.p.key === 'd:1');
const b71 = m.rows.find((r) => r.p.pkgKey === 'БАГЦ71' && r.p.group !== 'design');

console.log('\n1. Блок, айл — давхарга ирээгүй бол «—»');
ok('packs null → blocks/households null (0 биш)', () => {
  assert.equal(h1.blocks, null);
  assert.equal(h1.households, null);
});
ok('давхарга ирсэн — тоо', () => {
  const pk = [{ key: 'БАГЦ1', name: 'Багц 1', kind: 'build', layerIds: [], where: null, blocks: [{}, {}], households: 96, progress: null }];
  const r = buildModel(input({ packs: pk })).rows.find((x) => x.p.key === 'БАГЦ1');
  assert.equal(r.blocks, 2);
  assert.equal(r.households, 96);
  assert.equal(buildModel(input({ packs: [] })).rows.find((x) => x.p.key === 'БАГЦ1').blocks, 0, 'ирсэн ч блокгүй — жинхэнэ 0');
});

console.log('\n2. Нэг гэрээ — нэг мөр');
ok('зураг төслийн мөр барилгын HO гэрээ/сарын цэг/MA/ХАБЭА-г авахгүй', () => {
  assert.ok(d71 && b71);
  assert.equal(d71.own, false, 'хуваарь ч эзэн мөрд л (PkgDetail.hasSheets)');
  assert.equal(b71.own, true);
  assert.equal(h1.own, true);
  assert.equal(d71.ipc, null);
  assert.equal(d71.months, null);
  assert.equal(d71.ma, null);
  assert.equal(b71.ipc?.contracts.length, 1);
  assert.equal(b71.ma?.approved, 1);
});
ok('IPC-ийн хүснэгтэд гэрээ бүр ЯГ НЭГ удаа', () => {
  const codes = m.rows.filter((r) => r.ipc).flatMap((r) => r.ipc.contracts.map((c) => c.code));
  assert.deepEqual(codes.sort(), ['Багц-1', 'Багц-7.1']);
});

console.log('\n3. Нийт олголтын хувь — paidShareOf (Тайлан/CEO-тэй нэг, 2026-10-01)');
ok('(200 + 100) ÷ Cashflow гэрээлсэн (800 + 400) = 25% — гэрээлсэн багцаас гадуурх 300 хувьд орохгүй', () => {
  assert.equal(m.paid.total, 600, 'нийт олгосон — БҮХ гэрээ');
  near(m.paid.pct, 25, 'гэрээлсэн мөрийн geree_dun (800 + 400)');
});

ok('2026-11-30: газрын нөхөх олговор хувийн тоологчид орсон бол ДҮНД ч орно (дүн ба хувь нэг хүрээ)', () => {
  const mc = buildModel(input({ projContract: 2000, landComp: 100 }));
  assert.equal(mc.paid.total, 700, '600 + нөхөх олговор 100 («Багцын санхүү»-ийн share.paid-тай ижил)');
  near(mc.paid.pct, 20, '(200 + 100 + 100) ÷ 2000');
  assert.equal(buildModel(input({ projContract: 2000, landComp: 0 })).paid.total, 600, 'унтраалга унтраалттай — хэвээр');
});
ok('2026-11-30: хувийн эх ачаалж буй / унасан — нөөц хувийг эцсийн мэт өгөхгүй (null)', () => {
  const ml = buildModel(input({ projContract: null, loading: new Set(['budget']) }));
  assert.equal(ml.paid.pct, null, 'ачаалж байхад «…»');
  /* 2026-11-30 (засвар): дүн ч «…» — эх уншигдмагц нөхөх олговор нэмэгдэж 600 → 700 гэж үсэрдэг байв */
  assert.equal(ml.paid.total, null, 'ачаалж байхад дүн эцсийн мэт харагдахгүй');
  assert.equal(buildModel(input({ projContract: 2000, landComp: 0, loading: new Set(['budget']) })).paid.total, null, 'нөхөх олговрын эх ачаалж буй');
  const mf = buildModel(input({ projContract: null, paidPctFailed: true }));
  assert.equal(mf.paid.pct, null, 'эх унасан — «—»');
  assert.equal(mf.paid.total, 600, 'эх унасан — олговоргүй дүн («Багцын санхүү»-ийн унасан үеийн дүнтэй ижил)');
  /* гэрээлсэн нийт унасан, олговор уншигдсан · эсрэгээр — хоёуланд нь ижил 600, хувь «—» */
  assert.equal(buildModel(input({ projContract: null, landComp: 100, paidPctFailed: true })).paid.total, 600);
  const mf2 = buildModel(input({ projContract: 2000, landComp: 0, paidPctFailed: true }));
  assert.equal(mf2.paid.total, 600);
  assert.equal(mf2.paid.pct, null);
});

console.log('\n4. ХАБЭА — тайлангүй компани');
ok('тайлангүй → «—» (0 хүн биш); хоосон өдөр null', () => {
  assert.equal(h1.workers, null);
  assert.equal(h1.technik, null);
  assert.deepEqual(h1.workerDays.map((d) => d.value), [120, null]);
});

console.log('\n5. 7 хоногийн ахиц — тогтмол хуваагч');
ok('шинэ блок анх тайлагнасан ч СӨРӨГ биш: (50+10)/2 − 50/2 = +5', () => near(h1.week, 5));

console.log('\n6. Гэрээний төлөвлөгөө — хэмжилтийн өдрөөр (2026-08-05)');
ok('30 + 31 × 5/31 = 35 (урьд нь энэ сарын бүтэн 100)', () => {
  assert.equal(h1.progress, 20);
  near(h1.planContract, 35);
  near(h1.gapContract, -15);
});

console.log('\n7. Төслийн гүйцэтгэгчийн төлөвлөгөө — «Гүйцэтгэл»-ийн хэмжилтийн өдрөөр');
ok('planPctAt(months, 2026-08-05) = 10 + 31 × 5/31 = 15 (өнөөдрөөр биш)', () => {
  /* 2026-11-24: орон сууцны блокийн явц тусдаа талбарт (`hero.housing`) */
  assert.equal(m.hero.housing, 20);
  near(m.hero.planContractor, 15);
});

console.log('\n7б. 2026-11-24 (аудит): «Төслийн бодит гүйцэтгэл» = Төслийн нийт мөрийн S, төлөвлөгөө нь P');
ok('project өгвөл hero.actual/plan = S/P; өгөөгүй бол «—» (орон сууцны тоо биш)', () => {
  const mp = buildModel(input({ project: { S: 37.256, P: 41.5 } }));
  assert.equal(mp.hero.actual, 37.256);
  assert.equal(mp.hero.plan, 41.5);
  assert.equal(mp.hero.housing, 20, 'орон сууц хэвээр');
  assert.equal(m.hero.actual, null, 'мөр уншигдаагүй — орон сууцаар орлуулахгүй');
});
ok('model.todayIso — Улаанбаатарын өдөр (format.dayKey)', () => {
  const SRC = readFileSync(new URL('./model.ts', import.meta.url), 'utf8');
  assert.match(SRC, /const todayIso = \(\) => dayKey\(Date\.now\(\)\);/);
});

console.log('\n8. Зурагдах (SSR)');
{
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  /* 2026-11-23: ТУХ шинэ самбар — нийт хяналт (`Portfolio`) · багцын самбар (`PkgBoard`) */
  const { Portfolio: Overview, PkgBoard: PkgDetail } = await import('./Board.tsx');
  ok('Тойм шидэхгүй; самбар: айлын тоо «—» (давхарга ирээгүй)', () => {
    renderToStaticMarkup(React.createElement(Overview, { m, onOpen: noop }));
    const hd = renderToStaticMarkup(React.createElement(PkgDetail, { r: h1, m, onBack: noop, onOpen: noop }));
    assert.ok(hd.includes('<dt>Айл</dt><dd>—</dd>'), 'айл «—»');
    assert.ok(!hd.includes('<dt>Айл</dt><dd>0</dd>'));
  });
  ok('Дэлгэрэнгүй: хүн хүч «—» (тайлангүй), шидэхгүй', () => {
    const html = renderToStaticMarkup(React.createElement(PkgDetail, { r: h1, m, onBack: noop, onOpen: noop }));
    assert.ok(html.includes('<dt>Ажилтан</dt><dd>—</dd>'), 'хүн «—»');
  });
  ok('2026-11-24: hero — Төслийн нийт S/P 2 орон; орон сууцны блокийн явц тусдаа нэртэй, хасагдсан багц нэрлэгдэнэ', () => {
    const mp = buildModel(input({ project: { S: 37.256, P: 41.5 } }));
    mp.hero.planExcluded = ['Багц-3.3'];
    const hp = renderToStaticMarkup(React.createElement(Overview, { m: mp, onOpen: noop }));
    assert.ok(hp.includes('37.26%'), 'S 2 орон');
    assert.ok(hp.includes('төлөвлөгөө 41.50%'), 'P нь S-ийн доор');
    assert.ok(hp.includes('Орон сууцны блокийн явц') && hp.includes('20.00%'), 'орон сууц тусдаа нэртэй');
    assert.ok(hp.includes('хасагдсан: Багц-3.3'), 'planExcluded харагдана');
  });
  ok('0 багц — шидэхгүй', () => {
    const empty = buildModel(input({ fin: { ...fin, contracts: [], contractsHo: [], pays: [] } }));
    assert.equal(empty.rows.length, 0);
    renderToStaticMarkup(React.createElement(Overview, { m: empty, onOpen: noop }));
  });

  /* ═══════════════ 2026-10-01 (хэрэглэгч: бүгдийг зас) ═══════════════ */
  console.log('\n9. Гүйцэтгэл null = эх уншигдаагүй → «Уншигдсангүй» (тайлагнаагүй нь 0%, CLAUDE.md 7)');
  ok('d:1 — гүйцэтгэл null, төлөв unknown; гэрээлсэн null мөр бүр unknown', () => {
    assert.equal(d71.progress, null);
    assert.equal(d71.status, 'unknown');
    const nulls = m.rows.filter((r) => r.p.contracted && r.progress == null).length;
    assert.ok(nulls >= 1);
    assert.equal(m.statusCount.get('unknown'), nulls);
  });

  console.log('\n10. Сүүлд тайлагнасан — карт бүрд, 14+ хоног тодорно');
  /* Нийт хяналт + БАГЦ1-ийн самбар — нэг мөрөнд шалгана */
  const html = renderToStaticMarkup(React.createElement(Overview, { m, onOpen: noop }))
    + renderToStaticMarkup(React.createElement(PkgDetail, { r: h1, m, onBack: noop, onOpen: noop }));
  ok('БАГЦ1 — 2026-08-05, хоцорсон тайлан data-stale', () => {
    assert.equal(h1.lastReport, '2026-08-05');
    assert.ok(h1.reportAge >= 14);
    assert.ok(html.includes('data-stale="true"'));
    assert.ok(html.includes('2026-08-05'));
    assert.equal(b71.lastReport, null, 'сарын цэггүй мөр — «—»');
  });

  console.log('\n11. Хувьд ороогүй олголт — тусад нь нэрлэнэ');
  ok('m.paid.other = 300; KPI-д бичигдэнэ', () => {
    assert.equal(m.paid.other, 300);
    assert.ok(html.includes('гэрээлсэн багцаас гадуур олгосон 300.00 ₮ (хувьд ороогүй)'));
  });

  console.log('\n12. Хянагдаж буй IPC — AUTO, олгоогүй');
  ok('БАГЦ1: 1 акт · 500.00 ₮ · 2026-09-09; олголтын тоо, огноо хөдлөхгүй', () => {
    assert.deepEqual(h1.ipc.review, { count: 1, une: 500, oldest: '2026-09-09', latest: '2026-09-09' });
    assert.equal(h1.ipc.lastPaidDate, '2026-08-10');
    assert.equal(m.paid.ipcCount, 2);
    assert.ok(html.includes('1 акт · 500.00 ₮'));
  });

  console.log('\n13. Ачаалж байхад «…», дууссан бол «—»');
  ok('барилга, гэрээний төлөвлөгөө, комисс ачаалж байна → «…»', () => {
    const ml = buildModel(input({ cfPlan: null, loading: new Set(['packs', 'cfPlan', 'commission', 'budget']) }));
    renderToStaticMarkup(React.createElement(Overview, { m: ml, onOpen: noop }));
    const hl = renderToStaticMarkup(React.createElement(PkgDetail, { r: ml.rows.find((x) => x.p.key === 'БАГЦ1'), m: ml, onBack: noop, onOpen: noop }));
    assert.ok(hl.includes('<dt>Айл</dt><dd>…</dd>'), 'айл «…»');
    assert.ok(!hl.includes('<dt>Айл</dt><dd>—</dd>'));
  });

  console.log('\n14. Хоосон хэсэг хураагдсан, төлвийн тоо товч');
  ok('төлвийн шүүлтийн товчнууд', () => {
    assert.ok(html.includes('aria-pressed="false"'));
  });

  console.log('\n15. Хуваарь < 95% хамарсан — гүйцэтгэгчийн хуваариар ДҮГНЭХГҮЙ');
  ok('БАГЦ1: хамралт 70 → төлөв гэрээний төлөвлөгөөгөөр, SPI (гүйцэтгэгч) «—», hero-д «хуваарь 70.00% хамарсан»', () => {
    assert.equal(h1.planCoverage, 70);
    assert.notEqual(h1.statusBasis, 'contractor', 'дутуу хуваарьтай гүйцэтгэгчийн зөрүүгөөр төлөв тогтоохгүй');
    assert.equal(h1.ev.spiContractor, null, 'хэт бага төлөвлөгөөнд хуваасан SPI «түрүүлсэн» мэт гарахгүй');
    near(h1.planContractor, 15, 'төлөвлөгөөний ТОО хэвээр харагдана');
    assert.equal(m.hero.planCoverage, 70);
    assert.ok(html.includes('хуваарь 70.00% хамарсан'), 'hero — гүйцэтгэгчийн төлөвлөгөөний хажууд хамралт');
    const hd = renderToStaticMarkup(React.createElement(PkgDetail, { r: h1, m, onBack: noop, onOpen: noop }));
    /* 2026-11-23: «… — хуваарь дутуу — дүгнэхгүй» давхар, бас гэрээний төлөвлөгөөгөөр дүгнэсэн үед худал байв */
    const basis = h1.planContract != null ? 'гэрээний төлөвлөгөөгөөр дүгнэв' : 'дүгнэхгүй';
    assert.ok(hd.includes(`хуваарь 70.00% хамарсан · ${basis}`), `дэлгэрэнгүй — «${basis}» гэж ил`);
    assert.ok(!hd.includes('хуваарь дутуу — дүгнэхгүй'), 'давхар тайлбаргүй');
  });
  ok('хамралт 100% — SPI (гүйцэтгэгч) бодогдоно, hero-д тэмдэглэлгүй', () => {
    const full = [{ label: '2026-07', pct: 10, vol: null }, { label: '2026-08', pct: 41, vol: null }, { label: '2026-12', pct: 100, vol: null }];
    const mf = buildModel(input({ plan: { ...plan, months: full, byBagts: new Map([['БАГЦ1', full]]) } }));
    const r = mf.rows.find((x) => x.p.key === 'БАГЦ1');
    assert.equal(r.planCoverage, 100);
    assert.ok(r.ev.spiContractor != null, 'бүрэн хуваарьт SPI');
    assert.equal(mf.hero.planCoverage, 100);
    const hf = renderToStaticMarkup(React.createElement(Overview, { m: mf, onOpen: noop }));
    assert.ok(!hf.includes('хамарсан'), 'бүрэн хуваарьт хамралтын тэмдэглэл нэмэхгүй');
  });
}

console.log('\n17. Гэрээгүй мөр — EV/PV бодохгүй; нэгдсэн гэрээ; ашиглалтын огноо хоцролтод орохгүй');
{
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  /* 2026-11-23: ТУХ шинэ самбар — нийт хяналт (`Portfolio`) · багцын самбар (`PkgBoard`) */
  const { Portfolio: Overview, PkgBoard: PkgDetail } = await import('./Board.tsx');
  const { commissionText, usesHandover } = await import('./model.ts');
  const extra = CR({ oid: 70, pkg: 'БАГЦ-14', t2: INFRA, t3: 'Инженерийн бэлтгэл ажил', cost: 900, note: 'Урьдчилсан дүн', prog: 100 });
  const mx = buildModel(input({ fin: { ...fin, contracts: [...fin.contracts, extra] } }));
  const un = mx.rows.find((x) => x.p.pkgKey === 'БАГЦ14');
  ok('гэрээгүй — EV/PV null, шошго «Төсөвт дүн»', () => {
    assert.equal(un.p.contracted, false);
    assert.equal(un.ev.ev, null);
    const hd = renderToStaticMarkup(React.createElement(PkgDetail, { r: un, m: mx, onBack: noop, onOpen: noop }));
    assert.ok(hd.includes('<dt>Урьдчилсан төсөвт өртөг</dt>') && hd.includes('<dt>Гэрээний дүн</dt><dd>Гэрээгүй</dd>'));
  });
  ok('KPI тайлбар — гэрээлсэн / нийт', () => {
    const hv = renderToStaticMarkup(React.createElement(Overview, { m: mx, onOpen: noop }));
    const n = mx.rows.filter((x) => x.p.contracted).length;
    assert.ok(hv.includes(`${n} / ${mx.rows.length} багц гэрээлсэн`));
  });
  ok('муруйгүй ч хэмжигдсэн багц — «өгөгдөл алга» гэхгүй', () => {
    const measured = { ...b71, progress: 36.27, prog: null, planFailed: 0 };
    const hd = renderToStaticMarkup(React.createElement(PkgDetail, { r: measured, m, onBack: noop, onOpen: noop }));
    assert.ok(hd.includes('хуваарийн муруй алга') && !hd.includes('Гүйцэтгэлийн өгөгдөл алга'));
    const none = renderToStaticMarkup(React.createElement(PkgDetail, { r: { ...measured, progress: null }, m, onBack: noop, onOpen: noop }));
    assert.ok(!none.includes('хуваарийн муруй алга'), 'хэмжигдээгүй — хэвийн график/тайлбар');
  });
  const JP = [PAY('Ж', 'Багц-7.1', 40, '2026-08-01', 1), PAY('Ж', 'БАГЦ-1', 60, '2026-08-02', 1)];
  const joint = { ...HC({ code: 'БАГЦ-1,7.1', key: 'БАГЦ1', pkg: 'БАГЦ-1', total: 1500, paid: 100, pays: JP }), cancelled: false };
  const mj = buildModel(input({ fin: { ...fin, contractsHo: [joint] } }));
  ok('нэгдсэн гэрээ — гишүүн бүр өөрийн хэсэг, нийт олголт хөдлөхгүй', () => {
    const a = mj.rows.find((x) => x.p.key === 'БАГЦ1');
    const b = mj.rows.find((x) => x.p.pkgKey === 'БАГЦ71' && x.p.group !== 'design');
    assert.deepEqual([a.ipc.contractTotal, a.ipc.paid, b.ipc.contractTotal, b.ipc.paid], [1000, 60, 500, 40]);
    const hd = renderToStaticMarkup(React.createElement(PkgDetail, { r: a, m: mj, onBack: noop, onOpen: noop }));
    assert.ok(hd.includes('Нэгдсэн гэрээ БАГЦ-1,7.1 — нийт 1,500.00 ₮'), 'нэгдсэн гэрээ ил');
  });
  const when = Date.UTC(2027, 8, 30);
  const hc = fin.contracts.map((c) => (c.objectid === 11 ? { ...c, ashiglalt_ognoo: when, guits_duusah: Date.UTC(2027, 3, 24) } : c));
  ok('хуваарийн мөр огноогүй — 182-ын төлөвлөсөн огноо харагдана, хоцролт хоосон', () => {
    const mh = buildModel(input({ fin: { ...fin, contracts: hc } }));
    const r = mh.rows.find((x) => x.p.key === 'БАГЦ1');
    assert.equal(r.handover, when);
    assert.equal(r.delay, null, 'төлөвлөсөн огноо хоцролт биш');
    assert.ok(usesHandover(mh, r));
    assert.notEqual(commissionText(mh, r), '—');
    const hv = renderToStaticMarkup(React.createElement(PkgDetail, { r, m: mh, onBack: noop, onOpen: noop }));
    assert.ok(hv.includes('Төсөл төлөвлөгөө биелэлт — төлөвлөсөн огноо'));
    assert.ok(hv.includes('<dt>Төлөвлөсөн ашиглалтад оруулах огноо</dt>'), 'самбар дээр төлөвлөсөн огноо гэж нэрлэнэ');
  });
  ok('хуваарийн огноотой — тэр огноо давамгай, хоцролт бодогдоно', () => {
    const at = Date.UTC(2027, 5, 1);
    const mh = buildModel(input({ fin: { ...fin, contracts: hc }, commission: new Map([['БАГЦ1', at]]) }));
    const r = mh.rows.find((x) => x.p.key === 'БАГЦ1');
    assert.equal(usesHandover(mh, r), false);
    assert.ok(r.delay > 0);
  });
}

console.log('\n18. 2026-11-24: БАГЦЫН ГҮЙЦЭТГЭЛ — багцын мөр нэг эхээс («Төсөл төлөвлөгөө биелэлт», 2-р унтраалга)');
{
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PkgBoard: PkgDetail, PkgList } = await import('./Board.tsx');
  const PK = new Map([['БАГЦ1', { S: 31.5, P: 40, rows: 12, w: 8 }], ['БАГЦ71', { S: 55, P: 50, rows: 4, w: 2 }]]);
  const mk = buildModel(input({ pkgProg: PK }));
  const h = mk.rows.find((r) => r.p.key === 'БАГЦ1');
  const b = mk.rows.find((r) => r.p.pkgKey === 'БАГЦ71' && r.p.group !== 'design');
  const d = mk.rows.find((r) => r.p.key === 'd:1');
  ok('орон сууцны багц — S/P багцын эхээс, төлөв S − P-ээр (хоцорсон); биет ба гэрээний төлөвлөгөө тусдаа хэвээр', () => {
    assert.equal(h.byPackage, true);
    assert.equal(h.progress, 31.5, 'бөглөх хуудасны биет 20 БИШ');
    assert.equal(h.phys, 20);
    assert.equal(h.planPackage, 40);
    near(h.gapPackage, -8.5);
    assert.equal(h.statusBasis, 'package');
    assert.equal(h.status, 'late');
    near(h.planContract, 35);
  });
  ok('дэд бүтцийн багц — S/P багцын эхээс; зураг төслийн мөр — гэрээний мөрийн S (багцынх биш)', () => {
    assert.equal(b.progress, 55);
    assert.equal(b.status, 'run');
    assert.equal(d.byPackage, false);
    assert.equal(d.progress, null);
  });
  ok('самбар: «Багцын гүйцэтгэл» S 2 орон, төлөвлөгөө P, зөрүү S − P; жагсаалтад S', () => {
    const html = renderToStaticMarkup(React.createElement(PkgDetail, { r: h, m: mk, onBack: noop, onOpen: noop }));
    assert.match(html, /<span[^>]*>Багцын гүйцэтгэл<\/span><b[^>]*>31\.50%<\/b>/);
    assert.match(html, /<span[^>]*>Төлөвлөгөө<\/span><b[^>]*>40\.00%<\/b>/);
    assert.ok(html.includes('багцын төлөвлөгөө'));
    assert.ok(html.includes('−8.5'), 'зөрүү');
    assert.ok(html.includes('биет гүйцэтгэл 7 хоногт +5.0'), '7 хоногийн ахиц биет гэж нэрлэгдэнэ');
    const list = renderToStaticMarkup(React.createElement(PkgList, { m: mk, sel: null, onOpen: noop }));
    assert.ok(list.includes('31.50%'));
  });
  ok('эх ачаалж буй — багцын мөр «…» (биет рүү буцахгүй)', () => {
    const ml = buildModel(input({ pkgProg: null, loading: new Set(['pkg']) }));
    const r = ml.rows.find((x) => x.p.key === 'БАГЦ1');
    assert.equal(r.progress, null);
    assert.equal(r.byPackage, true);
    const html = renderToStaticMarkup(React.createElement(PkgDetail, { r, m: ml, onBack: noop, onOpen: noop }));
    assert.match(html, /<span[^>]*>Багцын гүйцэтгэл<\/span><b[^>]*>…<\/b>/);
  });
  ok('эх өгөөгүй (хуучин дуудагч) — биет хэвээр', () => {
    assert.equal(h1.byPackage, false);
    assert.equal(h1.progress, 20);
  });
}

ok('газрын зураг — өөр багц руу шилжихэд сонгосон блокийн тодруулга цэвэрлэгдэнэ (эх код)', () => {
  const SRC = readFileSync(new URL('./TuhMap.tsx', import.meta.url), 'utf8');
  assert.match(SRC, /if \(selPkg === pickedPkg\.current\) return;\s+pickedPkg\.current = null;\s+setHighlight\(null\);/);
  assert.match(SRC, /pickedPkg\.current = bagtsKey\(b\.bagts\) \|\| null;\s+onPickPkg\(pickedPkg\.current\);/, 'газрын зургийн сонголт өөрийн тодруулгаа цэвэрлэхгүй');
});

assert.equal(monthKey(Date.UTC(2026, 4, 31, 16)), '2026-06', 'TZ = УБ');
console.log(`\nmodel.ui.check: ${n} шалгуур ✅`);
