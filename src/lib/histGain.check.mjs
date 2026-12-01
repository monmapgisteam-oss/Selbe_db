/**
 * БАТЛАГДСАН ГҮЙЦЭТГЭЛИЙН ТҮҮХ — `histGain.archiveGains` (2026-12-01, «Хяналтын хугацаа»-ны «Өмнөх гүйцэтгэлүүд»).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/histGain.check.mjs
 */
import assert from 'node:assert/strict';
const { archiveGains, fillDayOf } = await import('./histGain.ts');

assert.equal(fillDayOf('Гүйцэтгэл · 2026.11.30 · Багц-1 · 9 давхар'), '2026-11-30');
assert.equal(fillDayOf('Гүйцэтгэл · 2026.09.06'), '2026-09-06');
assert.equal(fillDayOf('өөр ажил'), null);

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m}: ${a} ≠ ${b}`);
const eq = (g, b, i, a, m) => { near(g.before, b, `${m} бодит`); near(g.inc, i, `${m} нэмэгдсэн`); near(g.after, a, `${m} хүрсэн`); };

/* Багц A: 4 блок (тэнцүү жин) — a1, a2 нь 9 давхрын хуудас (s9), a3 нь 12 давхрын (s12), a4 тайлагнаагүй (0%) */
const uni = new Map([['A', ['A|a1', 'A|a2', 'A|a3', 'A|a4']], ['B', ['B|b1']]]);
const hist = new Map([
  ['A|a1', [{ date: '2026-10-01', pct: 20, sheet: 's9' }, { date: '2026-11-01', pct: 40, sheet: 's9' }]],
  ['A|a2', [{ date: '2026-10-01', pct: 40, sheet: 's9' }]],
  ['A|a3', [{ date: '2026-10-01', pct: 60, sheet: 's12' }, { date: '2026-10-15', pct: 80, sheet: 's12' }]],
  ['B|b1', [{ date: '2026-10-01', pct: 10, sheet: 'sb' }]],
]);
const works = [
  { key: 'w9a', pkg: 'A', day: '2026-10-01', sheet: 's9' },
  { key: 'w12a', pkg: 'A', day: '2026-10-01', sheet: 's12' },
  { key: 'w9b', pkg: 'A', day: '2026-11-01', sheet: 's9' },
  { key: 'wb', pkg: 'B', day: '2026-10-01', sheet: 'sb' },
  { key: 'bad', pkg: 'A', day: null, sheet: null },
  { key: 'empty', pkg: 'A', day: '2026-11-20', sheet: 's9' },
];
const g = archiveGains(works, hist, uni, null);
/* Нэг өдрийн хоёр хуудас — тус тусын өсөлт (давхар тоологдохгүй), гинж үргэлжилнэ */
eq(g.get('w9a'), 0, 15, 15, '9 давхар (20+40)/4');
eq(g.get('w12a'), 15, 15, 30, '12 давхар 60/4');
/* 10-15-ны цэг (a3 60→80) аль ч гүйцэтгэлд хамаарахгүй — дараагийн гүйцэтгэлийн «бодит»-д орсон, өсөлт нь биш */
eq(g.get('w9b'), 35, 5, 40, 'гадуурх засвар өсөлт болохгүй');
eq(g.get('wb'), 0, 10, 10, 'өөр багц тусдаа');
assert.equal(g.has('bad'), false, 'өдөргүй — тооцогдохгүй');
eq(g.get('empty'), 40, 0, 40, 'цэггүй өдөр — өсөлт 0');

/* Төсвийн жин: a1 нь 3, бусад нь 1. 12 давхрын цэг (a3 = 60) энд гүйцэтгэлгүй тул өдрийн эхэнд орж «бодит»-д тооцогдоно */
const wts = new Map([['A|a1', 3], ['A|a2', 1], ['A|a3', 1], ['A|a4', 1]]);
const gw = archiveGains(works.slice(0, 1), hist, uni, wts);
eq(gw.get('w9a'), 60 / 6, (3 * 20 + 40) / 6, (60 + 3 * 20 + 40) / 6, 'жинлэсэн дундаж');

/* Хуучин нэртэй (хуудасгүй) гүйцэтгэл — тэр өдрийн бүх цэг */
const gl = archiveGains([{ key: 'old', pkg: 'A', day: '2026-10-01', sheet: null }], hist, uni, null);
eq(gl.get('old'), 0, 30, 30, 'хуудасгүй — өдрийн бүх цэг');

/* Хуудасны түлхүүргүй цэг (хуучин кэш) — тэр өдрийн гүйцэтгэлд */
const h2 = new Map([['A|a1', [{ date: '2026-10-01', pct: 40 }]]]);
eq(archiveGains([works[0]], h2, uni, null).get('w9a'), 0, 10, 10, 'sheet-гүй цэг');

/* Хоосон (null) цэг — блок дахин «тайлагнаагүй» (0%) */
const h3 = new Map([['B|b1', [{ date: '2026-10-01', pct: 10, sheet: 'sb' }, { date: '2026-10-05', pct: null, sheet: 'sb' }]]]);
eq(archiveGains([{ key: 'x', pkg: 'B', day: '2026-10-05', sheet: 'sb' }], h3, uni, null).get('x'), 10, -10, 0, 'null цэг');

console.log('✅ histGain.check: OK');
