/**
 * ОБЬЁМЫН ИЛҮҮДЭЛ (2026-12-08, хэрэглэгч: «төлөвлөсөн 100, бөглөсөн 120 бол 100 + илүүдэл 20 хадгална»). Хамгаалж буй гэрээ:
 *   1. `resolveSchema` — `f<цуваа>_<блок>_obyem_iluu` (блокгүй хуудсанд `obyem_iluu`) баганыг `iluu`-д таньж, `obyem`-тэй андуурахгүй.
 *   2. `splitIluu` — өдрийн ажил = «Обьём»-д багтсан хэсэг + давсан хэсэг; нийлбэр нь ямагт өдрийн бүтэн ажил.
 *   3. `buildFrame` — жаазанд `obyem` (багтсан) ба `obyem_iluu` (давсан) тусдаа бичигдэнэ; баганагүй блокт хуучин ёсоор.
 *   4. `priorObyem` / `loadRows` — уншихдаа хоёрыг нэмж хуримтлал болгоно (хувь, IPC-ийн гүйцэтгэлийн үнэ бүх обьёмоор).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/modules/sheet/iluu.check.mjs
 */
import assert from 'node:assert/strict';
import { addTable } from '@/lib/arcgisFake.mjs';
import { resolveSchema } from './bagts.pkg.ts';
import { loadRows, priorObyem, obWithIluu, iluuCols } from './bagtsSheet.ts';
import { buildFrame, splitIluu, fillModeOf } from './sheetFrame.ts';
import { snapshotDayOf } from '@/lib/ipcLink';

const D = (s) => Date.parse(`${s}T00:00:00Z`);

/* ── 1. resolveSchema ── */
{
  const F = (name, type = 'esriFieldTypeDouble') => ({ name, type });
  const sc = resolveSchema([
    F('objectid', 'esriFieldTypeOID'), F('f5_1_9гүйцэтгэл'), F('f5_1_9төлөвлөгөөт'), F('f5_1_9obyem'), F('f5_1_obyem_iluu'),
    F('f5_2_9гүйцэтгэл'), F('f5_2_9төлөвлөгөөт'), F('f5_2_9obyem'),
    F('f5_1_anhnii_ehleh', 'esriFieldTypeDate'), F('f5_1_anhnii_duusah', 'esriFieldTypeDate'), F('f5_1_boglosn_gorim', 'esriFieldTypeString'),
    F('milestone_ognoo', 'esriFieldTypeDate'), F('hamaaral_turul', 'esriFieldTypeString'), F('bagts_hamaaral_turul', 'esriFieldTypeString'),
  ]);
  assert.deepEqual(sc.bld, ['5/1', '5/2']);
  assert.deepEqual(sc.obyem, ['f5_1_9obyem', 'f5_2_9obyem'], 'илүүдлийн багана обьёмын багана болохгүй');
  assert.deepEqual(sc.iluu, ['f5_1_obyem_iluu', null], 'баганатай блокт л илүүдэл');
  assert.deepEqual(sc.gorim, ['f5_1_boglosn_gorim', null], 'бөглөсөн горимын багана блокоор');
  assert.deepEqual(sc.start, [null, null], 'шинэ латин огнооны багана төлөвлөгөөт огноо болохгүй');
  assert.equal(sc.f.ham, null, '«hamaaral_turul» нь уялдааны багана биш');
  assert.equal(sc.f.bham, null, '«bagts_hamaaral_turul» нь багцын хамаарлын багана биш');
  const syn = resolveSchema([F('objectid', 'esriFieldTypeOID'), F('obyem_sum'), F('obyem_iluu'), F('ажил_гүйцэтгэл'), F('geree_ehleh', 'esriFieldTypeDate')], { fill: true });
  assert.deepEqual(syn.obyem, ['obyem_sum']);
  assert.deepEqual(syn.iluu, ['obyem_iluu'], 'блокгүй хуудсанд мөрийн `obyem_iluu`');
  assert.deepEqual(syn.gorim, [null], 'блокгүй хуудсанд `boglosn_gorim` багана алга бол горимгүй');
  const synNo = resolveSchema([F('objectid', 'esriFieldTypeOID'), F('obyem_sum'), F('ажил_гүйцэтгэл'), F('geree_ehleh', 'esriFieldTypeDate')], { fill: true });
  assert.deepEqual(synNo.iluu, [null], 'багана байхгүй бол салгахгүй');
  console.log('✅ resolveSchema — илүүдлийн багана тусдаа танигдана');
}

/* ── 2. splitIluu ── */
{
  assert.deepEqual(splitIluu(120, 0, 100), { day: 100, iluu: 20 }, 'төлөвлөсөн 100, бөглөсөн 120');
  assert.deepEqual(splitIluu(80, 50, 100), { day: 30, iluu: null }, 'хэтрээгүй бол илүүдэл хоосон');
  assert.deepEqual(splitIluu(110, 80, 100), { day: 20, iluu: 10 }, 'өдрийн 30-аас 20 нь багтаж, 10 нь давна');
  assert.deepEqual(splitIluu(125, 110, 100), { day: 0, iluu: 15 }, 'аль хэдийн дүүрсэн — бүгд илүүдэл');
  assert.deepEqual(splitIluu(105, 120, 100), { day: 0, iluu: -15 }, 'бууруулсан засвар эхлээд илүүдлээс хасна');
  assert.deepEqual(splitIluu(90, 120, 100), { day: -10, iluu: -20 }, 'илүүдэл дуусаад обьёмоос хасна');
  assert.deepEqual(splitIluu(null, 120, 100), { day: -100, iluu: -20 }, 'цэвэрлэсэн нүд — хоёуланг тэглэнэ');
  assert.deepEqual(splitIluu(null, null, 100), { day: null, iluu: null });
  assert.deepEqual(splitIluu(120, 0, null), { day: 120, iluu: null }, 'обьёмгүй мөрд салгахгүй');
  assert.deepEqual(splitIluu(100.0000002, 0, 100), { day: 100, iluu: null }, 'хөвөгч таслалын шуугиан илүүдэл биш');
  for (const [c, b] of [[120, 0], [110, 80], [125, 110], [105, 120], [90, 120], [33.333, 12.5]]) {
    const s = splitIluu(c, b, 100);
    assert.equal(Math.round(((s.day ?? 0) + (s.iluu ?? 0)) * 1e6) / 1e6, Math.round((c - b) * 1e6) / 1e6, 'хоёрын нийлбэр = өдрийн бүтэн ажил');
  }
  console.log('✅ splitIluu — багтсан + давсан = өдрийн ажил');
}

/* ── 2б. fillModeOf ── */
{
  assert.equal(fillModeOf(100, 80, 100), 'buren', 'хуримтлал = Обьём');
  assert.equal(fillModeOf(0.021867, 0, 0.021867), 'buren', 'жижиг обьём бүтэн нарийвчлалаар');
  assert.equal(fillModeOf(0.7 + 0.1 + 0.2, 0.8, 1), 'buren', 'хөвөгч таслалын шуугиан саад болохгүй');
  assert.equal(fillModeOf(90, 80, 100), 'garaar');
  assert.equal(fillModeOf(120, 80, 100), 'garaar', 'давсан бол бүрэн биш');
  assert.equal(fillModeOf(80, 80, 100), undefined, 'тэр өдөр бөглөөгүй');
  assert.equal(fillModeOf(null, null, 100), undefined);
  assert.equal(fillModeOf(5, 0, null), 'garaar', 'Обьёмгүй мөр');
  console.log('✅ fillModeOf — бүрэн / гараар');
}

/* ── 3–4. buildFrame бичнэ, priorObyem / loadRows буцааж нэмнэ ── */
{
  const URL = 'https://gis.selbecity.mn/map/rest/services/Hosted/Test_iluu/FeatureServer/9';
  const pkg = { key: 'tstIluu', url: URL, group: 'Багц И', label: 'Багц И', floors: 9 };
  const sc = {
    bld: ['5/1', '5/2'], act: ['a0', 'a1'], plan: ['p0', 'p1'], obyem: ['o0', 'o1'], iluu: ['i0', null],
    gorim: ['g0', null],
    start: [null, null], end: [null, null], gStart: [null, null], gEnd: [null, null], aStart: [null, null], aEnd: [null, null],
    f: {
      oid: 'objectid', no: 'no', work: 'work', gun: 'gun', wC: null, wD: null, wE: null, vol: 'vol', obyemSum: 'osum', unit: 'unit',
      money: null, plan: null, act: null, ratio: null, asOf: 'asof', fillDate: 'fill', des: null, ham: null, hunHuch: null, mashin: null,
      plannedVol: null,
    },
    synthetic: false,
  };
  assert.deepEqual(iluuCols(sc), ['i0']);
  assert.equal(obWithIluu({ o0: 100, i0: 20 }, sc, 0), 120);
  assert.equal(obWithIluu({ o0: 30, i0: null }, sc, 0), 30);
  assert.equal(obWithIluu({ o0: null, i0: null }, sc, 0), null);
  assert.equal(obWithIluu({ o1: 7, i0: 99 }, sc, 1), 7, 'илүүдлийн баганагүй блок');

  const T = addTable(URL, { oid: 'objectid' });
  const f0 = D('2026-01-01') + 12 * 3600_000;
  T.insert({ no: 'Б', work: 'БАРИЛГА', gun: 0, fill: f0, vol: null, unit: null, o0: null, o1: null, i0: null, osum: null });
  T.insert({ no: '1', work: 'Шороо', gun: 1, fill: f0, vol: 100, unit: 10, o0: 80, o1: 90, i0: null, osum: 170 });

  const r1 = await loadRows(pkg, sc, '2026-01-01');
  const rows1 = r1.rows.map((x) => ({ ...x, obyem: x.obyem.slice(), act: x.act.slice() }));
  rows1.find((x) => x.no === '1').obyem = [120, 130]; // блок 0: 80 → 120 (+40), блок 1: 90 → 130 (+40, илүүдлийн баганагүй)
  const fr = buildFrame(rows1, sc, 2, null, [true, true], D('2026-01-05'));
  const a = fr.find((x) => x.no === '1');
  assert.equal(a.o0, 20, 'обьёмд багтсан 20 (80 → 100)');
  assert.equal(a.i0, 20, 'давсан 20 илүүдлийн баганад');
  assert.equal(a.g0, 'garaar', 'Обьёмоос давсан бөглөлт — гараар');
  assert.equal(fr.find((x) => x.no === 'Б').g0, undefined, 'бүлгийн мөрд горим бичигдэхгүй');
  {
    /* «Үлдэгдлийг бүрэн бөглөх»: 80 → яг 100 → бүрэн; бөглөөгүй бол горим хөндөгдөхгүй (өмнөх утга хэвээр) */
    const rowsF = r1.rows.map((x) => ({ ...x, obyem: x.obyem.slice(), act: x.act.slice(), raw: { ...x.raw, g0: 'garaar' } }));
    rowsF.find((x) => x.no === '1').obyem = [80 + (100 - 80), 90];
    const fa = buildFrame(rowsF, sc, 2, null, [true, true], D('2026-01-05')).find((x) => x.no === '1');
    assert.equal(fa.g0, 'buren');
    assert.equal(fa.i0, null);
    rowsF.find((x) => x.no === '1').obyem = [80, 95];
    assert.equal(buildFrame(rowsF, sc, 2, null, [true, true], D('2026-01-05')).find((x) => x.no === '1').g0, 'garaar', 'тэр өдөр бөглөөгүй блок — өмнөх утга хэвээр');
  }
  assert.equal(a.o1, 40, 'илүүдлийн баганагүй блок хуучин ёсоор бүтнээрээ');
  assert.equal(a.osum, 60, 'нийлбэр = обьёмын баганад бичсэн утгуудын нийлбэр');
  assert.equal(a.a0, 1, 'хувь нэгтгэлд 100%');
  assert.equal(fr.find((x) => x.no === 'Б').i0, null, 'бүлгийн мөрд илүүдэл хоосон');
  for (const x of fr) T.insert({ ...x, objectid: undefined });

  const pr = await priorObyem(pkg, sc, '2026-01-06');
  assert.deepEqual(pr.get('1 ¦ Шороо #0'), [120, 130], 'өмнөх өдрүүдийн хуримтлал илүүдэлтэйгээ');
  const r2 = await loadRows(pkg, sc, '2026-01-05');
  const sh = r2.rows.find((x) => x.no === '1');
  assert.deepEqual(sh.obyemDay, [40, 40], 'тэр өдрийн бүтэн ажил (20 + илүүдэл 20)');
  assert.deepEqual(sh.obyem, [120, 130], 'хуримтлал бүх бөглөсөн обьёмоор');
  const lim = await loadRows(pkg, sc, '2026-01-05', ['objectid', 'no', 'work', 'gun', 'o0', 'o1']);
  assert.deepEqual(lim.rows.find((x) => x.no === '1').obyem, [120, 130], 'талбар хязгаарласан ч илүүдлийн багана автоматаар татагдана');
  assert.equal(snapshotDayOf(r2.rows, '2026-01-05').une, 800, 'IPC-ийн гүйцэтгэлийн үнэ илүүдэлтэйгээ: (40 + 40) × 10');

  /* Дараагийн өдөр: аль хэдийн дүүрсэн блокт нэмсэн бүхэн илүүдэл; бууруулбал илүүдлээс хасна */
  const rows2 = r2.rows.map((x) => ({ ...x, obyem: x.obyem.slice(), act: x.act.slice() }));
  rows2.find((x) => x.no === '1').obyem = [125, 130];
  const b = buildFrame(rows2, sc, 2, null, [true, true], D('2026-01-09')).find((x) => x.no === '1');
  assert.equal(b.o0, 0);
  assert.equal(b.i0, 5);
  rows2.find((x) => x.no === '1').obyem = [110, 130];
  const c = buildFrame(rows2, sc, 2, null, [true, true], D('2026-01-09')).find((x) => x.no === '1');
  assert.equal(c.o0, 0);
  assert.equal(c.i0, -10, '120 → 110: илүүдэл 20 → 10');
  console.log('✅ buildFrame салгаж бичнэ · priorObyem / loadRows буцааж нэмнэ · IPC бүх обьёмоор');
}

console.log('iluu.check: OK');
