/**
 * ХУВААРИЙН САРЫН ОБЬЁМ — цэвэр функцийн шалгуур, сүлжээгүй.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/huvaariObyem.check.mjs
 *
 * Хамгаалж буй алдаанууд:
 *   1. АВТОМАТ ТАРААЛТ (2026-09-06-нд ХОРИГЛОСОН). Апп нь обьёмыг өөрөө
 *      сарууд руу хуваарилж БОЛОХГҮЙ — бүх сар ХООСОН гарч, хүн өөрөө
 *      бөглөнө. Тараасан тоо нь төлөвлөгөө мэт харагдах ч таамаг.
 *   2. ЗАХЫН ХАГАС САР ХАЯГДАХ. 10-15 → 12-10 нь ГУРВАН сар. «Бүтэн сар л
 *      тооцно» гэвэл эхний ба сүүлийн сарын обьём алга болно.
 *   3. ЦАГИЙН БҮС. Сарын түлхүүр UTC-ээр бодогдох ёстой — орон нутгийн цагаар
 *      бодвол сарын 1-ний өдөр өмнөх сар руу гулсана.
 *   4. ШУЛУУН ШУГАМ. Төлөвлөгөөт хувь нь сарын БОДИТ хуваарилалтаас гарах
 *      ёстой: 6 сарын ажлын 80% сүүлийн сард төлөвлөгдсөн байхад шугаман
 *      интерполяци дунд нь 50% гэж ХУДАЛ хэлнэ.
 *   5. `null` ≠ 0. Задаргаагүй ажлын хувь нь «мэдэгдэхгүй», «тэг» БИШ.
 */
import assert from 'node:assert/strict';
import {
  monthKey, monthStart, monthsOf, keepMonths, sumMonths, balanced,
  planPctFromMonths, dkeyOf, toPkgPlan, TURUL_PLAN, buildEdits, indexOids,
  toPkgRes, keepRes, sumRes, sarDateOnly, sarKeyOf, splitByPct, scheduleByMoney, remapMonths, orderByDeps,
} from './huvaariObyem.ts';

const d = (iso) => Date.parse(`${iso}T00:00:00Z`);
const span = (a, b) => ({ start: d(a), end: d(b) });

/* ── 1. Сарын түлхүүр — UTC ── */
assert.equal(monthKey(d('2025-10-01')), '2025-10');
assert.equal(monthKey(d('2025-10-31')), '2025-10');
assert.equal(monthKey(d('2026-01-01')), '2026-01', 'жилийн халилт');
assert.equal(monthStart('2025-10'), d('2025-10-01'));
assert.equal(monthStart('2025-13'), null, '13-р сар байхгүй');
assert.equal(monthStart('муу'), null);

/* ── 2. Муж хамарсан сарууд — ЗАХЫН ХАГАС САР ОРНО ── */
assert.deepEqual(monthsOf(span('2025-10-15', '2025-12-10')), ['2025-10', '2025-11', '2025-12']);
assert.deepEqual(monthsOf(span('2025-10-05', '2025-10-20')), ['2025-10'], 'нэг сар дотор');
assert.deepEqual(monthsOf(span('2025-12-20', '2026-01-05')), ['2025-12', '2026-01'], 'жил дамжина');
assert.deepEqual(monthsOf(span('2025-10-10', '2025-10-01')), [], 'урвуу муж → хоосон');
assert.equal(monthsOf(span('2025-06-01', '2028-01-01')).length, 32, 'төслийн бүтэн хүрээ');

const s1 = span('2025-10-15', '2025-12-10');

/* ── 3. САРЫН БҮРДЭЛ — УТГАГҮЙ (автомат тараалт БАЙХГҮЙ) ── */
{
  /* Шинэ муж: утга алга — Map ХООСОН */
  assert.equal(keepMonths(s1).size, 0, 'шинэ мужид ямар ч утга үүсэхгүй');

  /* Байгаа утга ХАДГАЛАГДАНА, мужаас гарсан нь хасагдана */
  const prev = new Map([['2025-10', 100], ['2025-11', 200], ['2025-09', 50]]);
  const keep = keepMonths(s1, prev);
  assert.deepEqual([...keep.entries()], [['2025-10', 100], ['2025-11', 200]],
    'мужид байгаа сар үлдэж, гадуурх нь хасагдана');
  assert.equal(keep.has('2025-12'), false, 'бөглөөгүй сар Map-д ОРОХГҮЙ (0 биш)');
  assert.equal(sumMonths(keep), 300);

  /* Тэг нь ХҮЧИНТЭЙ утга — «тэр сард ажил хийхгүй» */
  const zero = keepMonths(s1, new Map([['2025-10', 0]]));
  assert.equal(zero.get('2025-10'), 0, '0 нь хоосон БИШ — хадгалагдана');

  /* Урвуу муж → хоосон */
  assert.equal(keepMonths(span('2025-10-10', '2025-10-01'), prev).size, 0);
}

/* ── 4. Нийлбэрийн шалгуур ── */
{
  const m = new Map([['2025-10', 400], ['2025-11', 600]]);
  assert.ok(balanced(m, 1000), 'тэнцсэн');
  assert.ok(!balanced(m, 1001), 'дутуу бол няцаана');
  assert.ok(balanced(new Map([['2026-01', 0.1], ['2026-02', 0.2]]), 0.3));
  const one = (v) => new Map([['2026-01', v]]);
  assert.ok(balanced(one(0.13), 0.125), '0.125 → 0.13 тэнцэнэ');
  assert.ok(balanced(one(0.12), 0.125), '0.125 → 0.12 тэнцэнэ');
  assert.ok(balanced(one(1234.88), 1234.875), '1234.875 → 1234.88');
  assert.ok(balanced(new Map([['2026-01', 600], ['2026-02', 634.87]]), 1234.875), 'хоёр сар → 1234.87');
  assert.ok(!balanced(one(0.11), 0.125), '0.015 зөрүү няцаагдана');
  /* 2026-11-18: 0.01-ээс бага нийт обьём — өөрийн нарийвчлалаар шалгана (урьд нь 0…0.009 бүгд «тэнцсэн» байв) */
  assert.ok(!balanced(new Map(), 0.004), 'хоосон сар 0.004-тэй тэнцэхгүй');
  assert.ok(!balanced(one(0.009), 0.004), '0.009 ≠ 0.004');
  assert.ok(balanced(one(0.004), 0.004), '0.004 = 0.004');
  assert.ok(balanced(new Map([['2026-01', 0.003], ['2026-02', 0.00224474]]), 0.00524474), 'арматур 0.00524474 т хоёр сард');
  assert.ok(balanced(new Map(), 0), 'нийт 0 — хоосон тэнцэнэ');
  assert.ok(!balanced(one(1234.86), 1234.875), '0.015 зөрүү няцаагдана (том тоо)');
  /* Цонхонд харагдах бөөрөнхийлсөн нийт (`num(total, 2)`) ҮРГЭЛЖ тэнцэнэ —
     3 оронтой, 5-аар төгссөн 20,000 нийт дээр (0.005…199.995; урьд нь ~31% нь унадаг байв) */
  const fmt = (v) => Number(v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }));
  let failDisp = 0;
  for (let k = 5; k < 200_000; k += 10) {
    const t = k / 1000;
    if (!balanced(one(fmt(t)), t)) failDisp += 1;
  }
  assert.equal(failDisp, 0, `харагдах нийт тэнцээгүй: ${failDisp}`);
}
/* ── 5. Төлөвлөгөөт хувь — БОДИТ хуваарилалтаас ── */
{
  /* 80% нь СҮҮЛИЙН сард. Шугаман интерполяци дунд нь ~50% гэх байсан. */
  const m = new Map([['2026-01', 10], ['2026-02', 10], ['2026-03', 80]]);
  assert.equal(planPctFromMonths(m, d('2025-12-31')), 0, 'эхлэхээс өмнө 0');
  assert.equal(planPctFromMonths(m, d('2026-01-31')), 0.1, '1-р сар дуусахад 10%');
  assert.equal(planPctFromMonths(m, d('2026-02-28')), 0.2, '2-р сар дуусахад 20%');
  assert.equal(planPctFromMonths(m, d('2026-03-31')), 1, 'дуусахад 100%');
  const mid = planPctFromMonths(m, d('2026-02-14'));
  assert.ok(mid > 0.1 && mid < 0.2, `сар дотор шугаман: ${mid}`);
  assert.ok(planPctFromMonths(m, d('2026-02-28')) < 0.5, 'бодит муруй шугамаас ЭРС өөр');
}
/* Задаргаагүй → `null` («мэдэгдэхгүй»), 0 БИШ */
assert.equal(planPctFromMonths(new Map(), d('2026-02-01')), null);
assert.equal(planPctFromMonths(new Map([['2026-01', 0]]), d('2026-02-01')), null, 'нийт 0 → null');

/* ── 6. Түлхүүр ба задлалт ── */
assert.equal(dkeyOf('b1_9f', 412, '5/1', '2025-10'), `b1_9f|${TURUL_PLAN}|412|5/1|2025-10`);
{
  const at = (o) => ({ attributes: o });
  const p = toPkgPlan([
    at({ des_dugaar: 412, blok: '5/1', sar_txt: '2025-10', obyem: 420 }),
    at({ des_dugaar: 412, blok: '5/1', sar_txt: '2025-11', obyem: 880 }),
    at({ des_dugaar: 412, blok: '5/2', sar_txt: '2025-10', obyem: 420 }),
    at({ des_dugaar: null, blok: '5/1', sar_txt: '2025-10', obyem: 5 }),   // кодгүй
    at({ des_dugaar: 9, blok: '', sar_txt: '2025-10', obyem: 5 }),          // блокгүй
    at({ des_dugaar: 9, blok: '5/1', sar_txt: 'муу', obyem: 5 }),           // сар буруу
    at({ des_dugaar: 9, blok: '5/1', sar_txt: '2025-10', obyem: null }),    // утга алга
  ]);
  assert.equal(p.size, 1, 'гэмтэлтэй мөр алгасагдсангүй');
  assert.equal(p.get(412).size, 2, 'хоёр блок');
  assert.equal(p.get(412).get('5/1').get('2025-11'), 880);
  assert.equal(sumMonths(p.get(412).get('5/1')), 1300);
}
/* ── 6б. 2026-10-22 (аудит №2): `sar` (DateOnly) — бичих «YYYY-MM-01» мөр; уншихад мөр ч, хуучин мс ч ── */
{
  const at = (o) => ({ attributes: o });
  assert.equal(sarDateOnly('2026-03'), '2026-03-01');
  assert.equal(sarDateOnly('муу'), null, 'буруу сар → null');
  assert.equal(sarKeyOf({ sar_txt: '2025-10', sar: '2024-01-01' }), '2025-10', '`sar_txt` давамгайлна');
  assert.equal(sarKeyOf({ sar_txt: '', sar: '2025-11-01' }), '2025-11', 'DateOnly мөр');
  assert.equal(sarKeyOf({ sar_txt: null, sar: Date.UTC(2025, 11, 1) }), '2025-12', 'хуучин epoch мс (UTC)');
  assert.equal(sarKeyOf({ sar: Date.UTC(2025, 9, 31, 16) }), '2025-11', 'УБ-ын шөнө дунд (16:00Z) → дараагийн өдрийн сар');
  assert.equal(sarKeyOf({ sar_txt: 'муу', sar: null }), 'муу', 'аль нь ч биш → түүхий (дуудагч хаяна)');
  const p = toPkgPlan([
    at({ des_dugaar: 5, blok: 'A', sar_txt: null, sar: '2026-02-01', obyem: 7 }),
    at({ des_dugaar: 5, blok: 'A', sar: Date.UTC(2026, 2, 1), obyem: 8 }),
  ]);
  assert.deepEqual([...p.get(5).get('A')], [['2026-02', 7], ['2026-03', 8]], 'sar_txt-гүй мөр ч уншигдана');
  const r = toPkgRes([at({ des_dugaar: 5, blok: 'A', sar: '2026-02-01', obyem: 7, hun_huch: 3, mashin_mehanizm: null })]);
  assert.deepEqual(r.get(5).get('A').get('2026-02'), { hun: 3, mashin: null });
}

console.log('huvaariObyem.check: ok — сар ✓ хоосон бүрдэл ✓ нийлбэр ✓ S-муруй ✓ задлалт ✓');

/* ── 7. БИЧИЛТИЙН БАГЦ — орлуулах ёстой, нэмэх БИШ ── */
{
  const meta = {
    bagts: 'b1_9f', bagtsNer: 'Багц 1 · 9 давхар', des: 412,
    ajilNo: '3.1', ajilNer: 'Суурийн цутгалт', negj: 'м³', niit: 1300,
  };
  const prev = new Map([['2025-10', 420], ['2025-11', 880], ['2025-12', 100]]);
  const oids = new Map([
    [dkeyOf('b1_9f', 412, '5/1', '2025-10'), 11],
    [dkeyOf('b1_9f', 412, '5/1', '2025-11'), 12],
    [dkeyOf('b1_9f', 412, '5/1', '2025-12'), 13],
  ]);
  /* Шинэ: 10-р сар ХЭВЭЭР · 11-р сар ӨӨРЧЛӨГДСӨН · 12-р сар АЛГА · 2026-01 ШИНЭ */
  const next = new Map([['2025-10', 420], ['2025-11', 500], ['2026-01', 380]]);
  const e = buildEdits(meta, '5/1', next, prev, oids);

  assert.equal(e.adds.length, 1, 'шинэ сар нэмэгдэх ёстой');
  assert.equal(e.adds[0].attributes.sar_txt, '2026-01');
  assert.equal(e.adds[0].attributes.sar, '2026-01-01', 'sar нь DateOnly МӨР, сарын 1-ний өдөр');
  assert.equal(typeof e.updates[0]?.attributes.sar, 'string', 'шинэчлэлд ч мөр');
  assert.equal(e.adds[0].attributes.turul, TURUL_PLAN);
  assert.equal(e.adds[0].attributes.niit_obyem, 1300, 'нийт обьём мөр бүрд');
  assert.equal(e.adds[0].attributes.negj, 'м³');

  assert.equal(e.updates.length, 1, 'ЗӨВХӨН өөрчлөгдсөн сар шинэчлэгдэнэ');
  assert.equal(e.updates[0].attributes.objectid, 12);
  assert.equal(e.updates[0].attributes.obyem, 500);

  assert.deepEqual(e.deletes, [13], 'хуваариас гарсан сар УСТАНА');

  /* Өөрчлөлтгүй бол багц ХООСОН — 700 мөр дэмий бичихгүй */
  const same = buildEdits(meta, '5/1', prev, prev, oids);
  assert.equal(same.adds.length + same.updates.length + same.deletes.length, 0,
    'өөрчлөлтгүй үед юу ч илгээгдэх ёсгүй');

  /* Бүх сарыг арилгах — бүгд устана */
  const wipe = buildEdits(meta, '5/1', new Map(), prev, oids);
  assert.deepEqual(wipe.deletes.sort(), [11, 12, 13]);
  assert.equal(wipe.adds.length + wipe.updates.length, 0);
}

console.log('huvaariObyem.check: ok — бичилтийн багц ✓');

/* ── 8. ДАВХАРДСАН `dkey` — сангийн unique индекс БАЙХГҮЙ (2026-09-08) ──
   Зэрэг хадгалалт ижил түлхүүртэй хоёр мөр үүсгэж чадна. Апп дотор нь
   сүүлийнх нь дардаг тул НҮДЭЭР ИЛРЭХГҮЙ, гэтэл Excel/ArcGIS Pro-д обьём
   давхар тоологдоно. Илүүдлийг барьж, дараагийн бичилтэд устгуулна. */
{
  const k1 = dkeyOf('b1_9f', 412, '5/1', '2025-10');
  const k2 = dkeyOf('b1_9f', 412, '5/1', '2025-11');
  const feats = [
    { attributes: { objectid: 11, dkey: k1, des_dugaar: 412, blok: '5/1', sar_txt: '2025-10', obyem: 100 } },
    { attributes: { objectid: 12, dkey: k2, des_dugaar: 412, blok: '5/1', sar_txt: '2025-11', obyem: 200 } },
    /* давхардсан — ХОЁР ДАХЬ бичилтээс үүссэн */
    { attributes: { objectid: 13, dkey: k1, des_dugaar: 412, blok: '5/1', sar_txt: '2025-10', obyem: 150 } },
  ];
  const { oids, dups } = indexOids(feats);
  assert.equal(oids.size, 2, 'ижил dkey нэг л оролт эзэлнэ');
  assert.equal(oids.get(k1), 13, 'СҮҮЛИЙН мөр үлдэнэ');
  assert.deepEqual(dups, [11], 'өмнөх мөр илүүдэлд ялгарна');

  const plan = toPkgPlan(feats);
  assert.equal(plan.get(412).get('5/1').get('2025-10'), 150,
    'харагдах утга ба шинэчлэгдэх OID нэг мөрийнх');

  /* Давхардалгүй бол илүүдэл ГАРАХГҮЙ */
  assert.deepEqual(indexOids(feats.slice(0, 2)).dups, []);
}

console.log('huvaariObyem.check: ok — давхардсан dkey ✓');

/* ── 9. САРЫН НӨӨЦ — хүн хүч · машин механизм (2026-09-24) ── */
{
  const at = (o) => ({ attributes: o });
  /* toPkgRes: талбартай/талбаргүй/хагас */
  const res = toPkgRes([
    at({ des_dugaar: 412, blok: '5/1', sar_txt: '2025-10', obyem: 420, hun_huch: 12, mashin_mehanizm: 2 }),
    at({ des_dugaar: 412, blok: '5/1', sar_txt: '2025-11', obyem: 880, hun_huch: 8, mashin_mehanizm: null }),
    at({ des_dugaar: 412, blok: '5/2', sar_txt: '2025-10', obyem: 420 }),                         // талбаргүй → алгасна
    at({ des_dugaar: 412, blok: '5/2', sar_txt: '2025-11', obyem: 10, hun_huch: null, mashin_mehanizm: null }), // хоёулаа null → алгасна
    at({ des_dugaar: 9, blok: '5/1', sar_txt: '2025-10', obyem: null, hun_huch: 5 }),             // обьёмгүй → алгасна
  ]);
  assert.equal(res.size, 1);
  assert.deepEqual(res.get(412).get('5/1').get('2025-10'), { hun: 12, mashin: 2 });
  assert.deepEqual(res.get(412).get('5/1').get('2025-11'), { hun: 8, mashin: null }, 'хагас нөөц хадгалагдана');
  assert.equal(res.get(412).has('5/2'), false, 'талбаргүй/хоосон мөр орохгүй');
  assert.deepEqual(toPkgRes([at({ des_dugaar: 1, blok: 'x', sar_txt: '2025-10', obyem: 1 })]).size, 0, 'талбаргүй үйлчилгээ → хоосон, унахгүй');

  /* keepRes — keepMonths-ийн адил */
  const prevR = new Map([['2025-10', { hun: 3, mashin: null }], ['2025-11', { hun: null, mashin: null }], ['2025-09', { hun: 1, mashin: 1 }]]);
  const kept = keepRes(s1, prevR);
  assert.deepEqual([...kept.keys()], ['2025-10'], 'мужид үлдсэн + утгатай сар л');
  assert.equal(keepRes(s1).size, 0, 'автомат тараалт үгүй');

  /* sumRes — null ≠ 0 */
  assert.deepEqual(sumRes(new Map([['a', { hun: 3, mashin: null }], ['b', { hun: 4, mashin: 2 }]])), { hun: 7, mashin: 2 });
  assert.deepEqual(sumRes(new Map()), { hun: null, mashin: null }, 'утгагүй бол null');
  /* Бүхэл тоо (2026-09-24): Integer мөрийн талбар — утга бүр floor */
  assert.deepEqual(sumRes(new Map([['a', { hun: 2.7, mashin: 1.2 }], ['b', { hun: 1.9, mashin: null }]])), { hun: 3, mashin: 1 }, 'бутархай → floor');

  /* buildEdits + res */
  const meta = { bagts: 'b1_9f', bagtsNer: 'Багц 1', des: 412, ajilNo: '3.1', ajilNer: 'Суурь', negj: '', niit: 1300 };
  const prev = new Map([['2025-10', 420], ['2025-11', 880]]);
  const oids = new Map([
    [dkeyOf('b1_9f', 412, '5/1', '2025-10'), 11],
    [dkeyOf('b1_9f', 412, '5/1', '2025-11'), 12],
  ]);
  const fields = { hun: true, mashin: true };
  /* Обьём ижил, зөвхөн 10-р сарын хүн өөрчлөгдсөн → 1 update */
  const e1 = buildEdits(meta, '5/1', prev, prev, oids, {
    cur: new Map([['2025-10', { hun: 15, mashin: 2 }]]),
    prev: new Map([['2025-10', { hun: 12, mashin: 2 }]]),
    fields,
  });
  assert.equal(e1.updates.length, 1, 'зөвхөн нөөц өөрчлөгдөхөд ч update');
  assert.equal(e1.updates[0].attributes.objectid, 11);
  assert.equal(e1.updates[0].attributes.hun_huch, 15);
  assert.equal(e1.updates[0].attributes.mashin_mehanizm, 2);
  assert.equal(e1.updates[0].attributes.obyem, 420);
  assert.equal(e1.adds.length + e1.deletes.length, 0);
  /* Талбар байхгүй (`fields.hun=false`) — тэр талбар attrs-д ОРОХГҮЙ, өөрчлөлт ч тоологдохгүй */
  const e2 = buildEdits(meta, '5/1', prev, prev, oids, {
    cur: new Map([['2025-10', { hun: 15, mashin: 2 }]]),
    prev: new Map([['2025-10', { hun: 12, mashin: 2 }]]),
    fields: { hun: false, mashin: true },
  });
  assert.equal(e2.updates.length, 0, 'байхгүй талбарын өөрчлөлт бичигдэхгүй');
  const e3 = buildEdits(meta, '5/1', new Map([['2025-10', 420], ['2025-11', 900]]), prev, oids, {
    cur: new Map([['2025-11', { hun: 4, mashin: null }]]), prev: new Map(), fields: { hun: false, mashin: true },
  });
  assert.equal(e3.updates.length, 1);
  assert.equal('hun_huch' in e3.updates[0].attributes, false, 'байхгүй талбар attrs-д алга');
  assert.equal(e3.updates[0].attributes.mashin_mehanizm, null, 'байгаа талбар (null ч) бичигдэнэ');
  /* Шинэ сар — нөөц нь adds-д хамт */
  const e4 = buildEdits(meta, '5/1', new Map([...prev, ['2026-01', 5]]), prev, oids, {
    cur: new Map([['2026-01', { hun: 2, mashin: 1 }]]), prev: new Map(), fields,
  });
  assert.equal(e4.adds.length, 1);
  assert.equal(e4.adds[0].attributes.hun_huch, 2);
  /* Хуучин 5-аргумент дуудлага ХЭВЭЭР — нөөцийн талбар attrs-д огт орохгүй */
  const e5 = buildEdits(meta, '5/1', new Map([['2025-10', 421], ['2025-11', 880]]), prev, oids);
  assert.equal(e5.updates.length, 1);
  assert.equal('hun_huch' in e5.updates[0].attributes, false);
}

console.log('huvaariObyem.check: ok — сарын нөөц ✓');

/* ══════════ САР ДОТОРХ ХУВЬ — АЖЛЫН ЭХЛЭХ–ДУУСАХ ӨДРӨӨР (2026-10-01, хэрэглэгчийн шийдвэр) ══════════
 */
{
  const m = new Map([['2026-03', 100]]);
  const sp = span('2026-03-20', '2026-03-29');   // 10 хоног
  /* Сарын 1 — ажил эхлээгүй → 0 (хуучнаар 1/31 ≈ 3.2%) */
  assert.equal(planPctFromMonths(m, d('2026-03-01'), sp), 0, 'сарын 1-нд эхлээгүй ажил 0 байх ёстой');
  assert.ok(planPctFromMonths(m, d('2026-03-01')) > 0, 'span-гүй (хуучин) дуудлага бүтэн сараар хэвээр');
  assert.equal(planPctFromMonths(m, d('2026-03-19'), sp), 0, 'эхлэхийн өмнөх өдөр 0');
  assert.equal(planPctFromMonths(m, d('2026-03-20'), sp), 0.1, 'эхлэх өдрийн төгсгөлд 1/10');
  assert.equal(planPctFromMonths(m, d('2026-03-24'), sp), 0.5, '5 дахь өдөр 50%');
  assert.equal(planPctFromMonths(m, d('2026-03-29'), sp), 1, 'дуусах өдөр 100% (сарын эцэс хүлээхгүй)');
  assert.equal(planPctFromMonths(m, d('2026-03-31'), sp), 1, 'сарын эцэс 100% — муруйн цэг өөрчлөгдөхгүй');
  assert.equal(planPctFromMonths(m, d('2026-03-25'), span('2026-03-29', '2026-03-20')), null,
    'урвуу муж → null (бүтэн сарын хувь БИШ)');
  assert.equal(planPctFromMonths(m, d('2026-03-31'), span('2026-03-29', '2026-03-20')), null,
    'урвуу муж сарын эцэст ч null');
  assert.equal(planPctFromMonths(m, d('2026-03-25'), { start: null, end: d('2026-03-20') }), planPctFromMonths(m, d('2026-03-25')),
    'хагас муж (эхлэхгүй) → бүтэн сараар хэвээр (урвуу биш)');
  /* Олон сар: 1-р сар 20-ноос, 3-р сар 10 хүртэл */
  const m3 = new Map([['2026-01', 10], ['2026-02', 30], ['2026-03', 60]]);
  const sp3 = span('2026-01-20', '2026-03-10');
  assert.equal(planPctFromMonths(m3, d('2026-01-10'), sp3), 0, '1-р сарын эхэнд 0');
  assert.equal(planPctFromMonths(m3, d('2026-01-31'), sp3), 0.1, '1-р сарын эцэс = 10%');
  assert.equal(planPctFromMonths(m3, d('2026-02-28'), sp3), 0.4, '2-р сарын эцэс = 40% (бүтэн сар)');
  assert.ok(Math.abs(planPctFromMonths(m3, d('2026-03-05'), sp3) - (40 + 60 * 0.5) / 100) < 1e-12, '3-р сар 1–10 доторх 5 дахь өдөр = хагас');
  assert.equal(planPctFromMonths(m3, d('2026-03-10'), sp3), 1, 'дуусах өдөр 100%');
  /* Сарын эцсийн цэгүүд span-тай/гүй ИЖИЛ (planProgress-ийн муруй хөдлөхгүй) */
  for (const at of ['2026-01-31', '2026-02-28', '2026-03-31']) {
    assert.equal(planPctFromMonths(m3, d(at), sp3), planPctFromMonths(m3, d(at)), `сарын эцэс ${at} зөрөв`);
  }
  /* Мужтай огт давхцахгүй сар (хуучирсан задаргаа) — хэрэглэгч 2026-12-01: шугаман дүрэм рүү шилжих. Задаргааг үл тооно
     (null → дуудагч огнооны шугаман дүрмээр). Урьдын «бүтэн сараар» дүрмийг ОРЛОСОН: эхлээгүй ажил 100% гардаг байв. */
  assert.equal(planPctFromMonths(new Map([['2026-05', 10]]), d('2026-05-16'), sp3), null, 'мужаас гадуур сар → null');
  {
    const H = await import('./huvaariObyem.ts');
    /* Жишээ: 03: 400 / 04: 600, огноо 06-01..07-31 болж солигдсон — 05-31-нд 100% БИШ, null (шугаман дүрэм 0% өгнө) */
    const old = new Map([['2026-03', 400], ['2026-04', 600]]);
    const moved = span('2026-06-01', '2026-07-31');
    assert.equal(H.monthsOutsideSpan(old, moved), true);
    assert.equal(planPctFromMonths(old, d('2026-05-31'), moved), null, 'огноо шилжсэн ажил эхлэхийн өмнө 100% болохгүй');
    assert.equal(H.monthsOutsideSpan(old, span('2026-03-10', '2026-04-20')), false, 'хоёр сар мужтай давхцана');
    assert.equal(H.monthsOutsideSpan(old, span('2026-03-10', '2026-03-31')), true, '4-р сар мужаас гадуур');
    assert.equal(H.monthsOutsideSpan(new Map([['2026-03', 400], ['2026-04', 0]]), span('2026-03-10', '2026-03-31')), false, 'обьёмгүй (0) сар тоогдохгүй');
    assert.equal(H.monthsOutsideSpan(old, null), false, 'мужгүй → шалгах зүйлгүй');
    assert.equal(H.monthsOutsideSpan(old, { start: null, end: d('2026-07-31') }), false, 'хагас муж → false');
    assert.equal(H.monthsOutsideSpan(old, span('2026-07-31', '2026-06-01')), false, 'урвуу муж → false (planPctFromMonths өөрөө null өгнө)');
    /* Обьёмгүй сар мужаас гадуур байсан ч задаргаа хэвээр хэрэглэгдэнэ */
    assert.equal(planPctFromMonths(new Map([['2026-03', 100], ['2026-05', 0]]), d('2026-03-29'), sp), 1);
  }
  /* ── 2026-12-01 (хэрэглэгчийн шийдвэр): хуваагч = ажлын ОДООГИЙН обьём (4 дэх аргумент) ── */
  {
    const m2 = new Map([['2026-03', 400], ['2026-04', 600]]);
    assert.equal(planPctFromMonths(m2, d('2026-03-31'), null, 1200), 400 / 1200, 'обьём 1,200 болсон → 3-р сарын эцэс 33.3%');
    assert.equal(planPctFromMonths(m2, d('2026-04-30'), null, 1200), 1000 / 1200, 'төлөвлөгдөөгүй 200 үлдэнэ — 100% болохгүй');
    assert.equal(planPctFromMonths(new Map([['2026-03', 80]]), d('2026-03-31'), null, 100), 0.8, 'нийлбэр 80, обьём 100 → дээд тал нь 80%');
    assert.equal(planPctFromMonths(m2, d('2026-04-30'), null, 900), 1, 'нийлбэр обьёмоос их → 1-ээр хязгаарлана');
    assert.equal(planPctFromMonths(m2, d('2026-03-31'), null, 900), 400 / 900);
    for (const t of [null, undefined, 0, -5, NaN]) {
      assert.equal(planPctFromMonths(m2, d('2026-03-31'), null, t), 0.4, `обьём мэдэгдэхгүй/0 (${t}) → сарын нийлбэрээр`);
    }
    assert.equal(planPctFromMonths(m2, d('2026-03-31'), null, 1000), planPctFromMonths(m2, d('2026-03-31')), 'нийлбэр = обьём бол өөрчлөлтгүй');
  }
  /* Хагас span (null) → хуучин зам; 2026-10-08: УРВУУ span → null (хуваарьгүй, `planAt`-тай нэг) */
  assert.equal(planPctFromMonths(m, d('2026-03-10'), { start: null, end: d('2026-03-29') }), planPctFromMonths(m, d('2026-03-10')));
  assert.equal(planPctFromMonths(m, d('2026-03-10'), { start: d('2026-03-29'), end: d('2026-03-20') }), null, 'урвуу муж → null');
  /* `bagtsSheet.planAt` ба `plan.spanFrac` НЭГ томъёо */
  const { spanFrac } = await import('./plan.ts');
  const { planAt } = await import('@/modules/sheet/bagtsSheet.ts');
  for (const at of ['2026-03-19', '2026-03-20', '2026-03-24', '2026-03-29', '2026-04-02']) {
    assert.equal(planAt(d(at), sp.start, sp.end), spanFrac(sp, d(at)), `planAt ≠ spanFrac (${at})`);
  }
  /* Цагтай `asOf` (Date.now) — өдрийн төгсгөлөөр (цаг нөлөөгүй) */
  assert.equal(planPctFromMonths(m, d('2026-03-24') + 13 * 3_600_000, sp), 0.5, 'цагтай asOf өдрөөрөө');
}
console.log('huvaariObyem.check: ok — сар доторх хувь ажлын өдрөөр ✓');

/* ══════════ САРЫН ОБЬЁМ БИЧСЭНИЙ ДАРАА КЭШ ХҮЧИНГҮЙ (2026-10-01) ══════════
 */
{
  const bus = await import('./dataBus.ts');
  let dropped = 0;
  bus.register(() => { dropped += 1; }, ['HUVAARI_OBYEM']);
  const v0 = bus.dataVersion();
  bus.invalidate('HUVAARI_OBYEM');
  assert.equal(dropped, 1, 'HUVAARI_OBYEM-ээр бүртгэсэн кэш хаягдсангүй');
  assert.ok(bus.dataVersion() > v0, 'хувилбар өссөнгүй — useAsync дахин татахгүй');
  const fs = await import('node:fs');
  const SRC = fs.readFileSync('src/lib/huvaariObyem.ts', 'utf8');
  const i = SRC.indexOf('export async function applyPlanEdits(');
  const body = SRC.slice(i);
  assert.ok(/if \(isLostWrite\(err\)\) lost = true;/.test(body), 'applyPlanEdits: хариу алдагдсан үед HUVAARI_OBYEM хүчингүй болгохгүй');
  assert.ok(/finally \{\s*if \(a \+ u \+ dl > 0 \|\| lost\) invalidate\('HUVAARI_OBYEM'\);\s*\}/.test(body),'applyPlanEdits: бичсэний дараа HUVAARI_OBYEM хүчингүй болгохгүй байна');
  assert.ok(/if \(res\.length !== want\[n\] \|\| unsure\) \{\s*throw new ArcGISError\(/.test(body), 'applyPlanEdits: дутуу хариу ArcGISError биш — isLostWrite худал');
  assert.ok(/const bad = res\.find\(\(r\) => r\.success === false\);/.test(body), 'applyPlanEdits: тодорхой татгалзал зөвхөн success === false биш');
  assert.ok(/const unsure = res\.some\(\(r\) => r\.success !== true\);/.test(body), 'applyPlanEdits: success-гүй үр дүн тодорхойгүй (lost) биш');
  assert.ok(!/r\.success !== true\)\);\s*if \(bad\)/.test(body), 'applyPlanEdits: success-гүй үр дүн татгалзал гэж шидэгдэж байна');
  const { ArcGISError } = await import('./query.ts');
  const { isLostWrite } = await import('./lostWrite.ts');
  assert.equal(isLostWrite(new ArcGISError('x', 'u')), true, 'кодгүй ArcGISError → хариу алдагдсан');
}
console.log('huvaariObyem.check: ok — HUVAARI_OBYEM кэш хүчингүй ✓');

/* ══════════ 2026-10-08: 500-ААС ИХ МӨРИЙН ДАРААЛАЛ — давхардлын устгал → нэмэх → шинэчлэх → бусад устгал
 * Өдрийн эхэнд БҮХ устгал эхэлж явдаг байсан нь шууд хадгалах замд алдагдалтай (устгал орсон, нэмэлт
 * унасан → сарын обьём алга). Зөвхөн `dups` (давхардсан dkey-ийн илүүдэл) эхэлнэ; `deletes`-д давхар
 * орсон бол нэг л удаа. Сүлжээгүй — эх код. */
{
  const fs = await import('node:fs');
  const SRC = fs.readFileSync('src/lib/huvaariObyem.ts', 'utf8');
  assert.ok(/dups\?: number\[\];/.test(SRC), 'PlanEdits.dups алга');
  const body = SRC.slice(SRC.indexOf('export async function applyPlanEdits('));
  const at = (s) => { const i = body.indexOf(s); assert.ok(i > 0, `${s} олдсонгүй`); return i; };
  assert.ok(at('chunk(dups)') < at('chunk(e.adds)') && at('chunk(e.adds)') < at('chunk(e.updates)') && at('chunk(e.updates)') < at('chunk(rest)'),
    'applyPlanEdits: дараалал dups → adds → updates → rest биш');
  assert.ok(/const rest = e\.deletes\.filter\(\(x\) => !dupSet\.has\(x\)\);/.test(body), 'applyPlanEdits: dups давхар устгагдана');
}
console.log('huvaariObyem.check: ok — 500+ дараалал dups → adds → updates → deletes ✓');

/* ── Бүлгээр төлөвлөх: хэрэглэгчийн сарын хувиар хуваах ── */
{
  const out = splitByPct(100, new Map([['2026-10', 30], ['2026-11', 30], ['2026-12', 40]]));
  assert.deepEqual([...out], [['2026-10', 30], ['2026-11', 30], ['2026-12', 40]], 'splitByPct: энгийн хуваалт');
  const odd = splitByPct(10, new Map([['2026-01', 33.33], ['2026-02', 33.33], ['2026-03', 33.34]]));
  assert.ok(balanced(odd, 10), 'splitByPct: бөөрөнхийллийн үлдэгдэл сүүлийн сард — нийлбэр тэнцэнэ');
  const zeroTail = splitByPct(7, new Map([['2026-01', 50], ['2026-02', 50], ['2026-03', 0]]));
  assert.equal(zeroTail.get('2026-03'), 0, 'splitByPct: 0% сар 0 хэвээр (үлдэгдэл эерэг сард)');
  assert.ok(balanced(zeroTail, 7), 'splitByPct: 0% сартай ч тэнцэнэ');
}
console.log('huvaariObyem.check: ok — splitByPct ✓');

/* ── Бүлгийн сарын мөнгөөр дараалуулах (хэрэглэгчийн жишээ) ── */
{
  const sp = span('2026-10-01', '2026-12-31');
  const pct = new Map([['2026-10', 30], ['2026-11', 30], ['2026-12', 40]]);
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  /* Бүлэг 1000: 10-р сар 300 — 120 + 150 + 3-р ажлын 30 (80-аас); үлдсэн 50 нь 11-р сард */
  const r = scheduleByMoney(sp, pct, [{ money: 120, vol: 12 }, { money: 150, vol: 15 }, { money: 80, vol: 800 }, { money: 650, vol: 65 }]);
  assert.equal(day(r[0].span.start), '2026-10-01');
  assert.equal(day(r[0].span.end), '2026-10-31', '1-р ажил 10-р сард');
  assert.equal(day(r[1].span.end), '2026-10-31', '2-р ажил 10-р сард');
  assert.equal(day(r[2].span.start), '2026-10-01', '3-р ажил 10-р сард эхэлнэ');
  assert.equal(day(r[2].span.end), '2026-11-30', '3-р ажлын үлдэгдэл 11-р сард');
  assert.deepEqual([...r[2].months], [['2026-10', 300], ['2026-11', 500]], 'обьём = мөнгө ÷ нэгж үнэ (30 сая → 300, 50 сая → 500)');
  assert.equal(day(r[3].span.start), '2026-11-01', '4-р ажил 11-р сараас');
  assert.equal(day(r[3].span.end), '2026-12-31', '4-р ажил 12-р сар хүртэл');
  assert.ok(balanced(r[3].months, 65), '4-р ажлын сарын нийлбэр тэнцэнэ');
  const z = scheduleByMoney(sp, pct, [{ money: 10, vol: 5 }, { money: null, vol: 7 }, { money: 10, vol: null }]);
  assert.equal(z[2].months, null, 'обьёмгүй ажилд сар бичихгүй');
  assert.ok(balanced(z[1].months, 7), 'мөнгөгүй ажлын обьём бүтнээрээ');
  const zero = scheduleByMoney(sp, new Map([['2026-10', 0], ['2026-11', 100], ['2026-12', 0]]), [{ money: 1, vol: 10 }]);
  assert.equal(day(zero[0].span.start), '2026-11-01', '0% сар алгасагдана');
  assert.equal(day(zero[0].span.end), '2026-11-30', '0% сар алгасагдана');
  const clip = scheduleByMoney(span('2026-10-15', '2026-11-10'), new Map([['2026-10', 50], ['2026-11', 50]]), [{ money: 1, vol: 2 }, { money: 1, vol: 2 }]);
  assert.equal(day(clip[0].span.start), '2026-10-15', 'бүлгийн эхлэлээр хавчина');
  assert.equal(day(clip[1].span.end), '2026-11-10', 'бүлгийн төгсгөлөөр хавчина');
  /* Нийтдээ хэт бага мөнгөтэй ажил (eps-ээс бага) — алдаа шидэхгүй, обьём бүтэн (Багц 4-2 · 12F «Б.») */
  const tiny = scheduleByMoney(sp, pct, [{ money: 1e12, vol: 10 }, { money: 1e-6, vol: 3 }]);
  assert.ok(tiny[1].span.start <= tiny[1].span.end, 'хэт бага мөнгөтэй ажилд муж гарна');
  assert.ok(balanced(tiny[1].months, 3), 'хэт бага мөнгөтэй ажлын обьём бүтнээрээ');
}

/* ── Уялдаагаар дараалуулах ── */
{
  assert.deepEqual(orderByDeps([{ code: 1, deps: [] }, { code: 2, deps: [] }, { code: 3, deps: [] }]), [0, 1, 2], 'уялдаагүй — мөрийн дараалал');
  assert.deepEqual(orderByDeps([{ code: 1, deps: [3] }, { code: 2, deps: [] }, { code: 3, deps: [] }]), [1, 2, 0], 'урдах ажил эхэнд');
  assert.deepEqual(orderByDeps([{ code: 1, deps: [99] }, { code: 2, deps: [] }]), [0, 1], 'жагсаалтаас гадуурх код үл тоогдоно');
  assert.deepEqual(orderByDeps([{ code: 1, deps: [2] }, { code: 2, deps: [1] }, { code: 3, deps: [] }]), [2, 0, 1], 'дугуй хамаарал — мөрийн дарааллаар');
}

/* ── Чирэхэд сарын обьём шинэ муж руу ── */
{
  const m = new Map([['2026-10', 31], ['2026-11', 30]]);
  const moved = remapMonths(m, span('2026-10-01', '2026-11-30'), span('2026-11-01', '2026-12-30'));
  assert.ok(balanced(moved, 61), 'зөөхөд нийлбэр хадгалагдана');
  assert.ok(!moved.has('2026-10'), 'шинэ мужаас гадуурх сар алга');
  const grown = remapMonths(m, span('2026-10-01', '2026-11-30'), span('2026-10-01', '2027-01-31'));
  assert.ok(balanced(grown, 61), 'сунгахад нийлбэр хадгалагдана');
  assert.equal(grown.size, 4, 'сунгасан мужийн бүх сар');
}
/* ── Регресс (2026-10-29 хяналт): splitByPct СӨРӨГ утга бичихгүй, нийлбэр тэнцэнэ (санамсаргүй 3000 тохиолдол) ── */
{
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let t = 0; t < 3000; t++) {
    const n = 1 + Math.floor(rnd() * 12);
    const vol = Math.round(rnd() * 100000) / 100;
    const pct = new Map(Array.from({ length: n }, (_, i) => [`2026-${String(i + 1).padStart(2, '0')}`, rnd() < 0.3 ? 0 : rnd() * 50]));
    if (![...pct.values()].some((v) => v > 0)) continue;
    const out = splitByPct(vol, pct);
    for (const v of out.values()) assert.ok(v >= 0, `сөрөг утга: ${vol} ${JSON.stringify([...pct])} → ${JSON.stringify([...out])}`);
    assert.ok(balanced(out, vol), `тэнцээгүй: ${vol} → ${JSON.stringify([...out])}`);
    for (const [k, p] of pct) if (!(p > 0)) assert.equal(out.get(k), 0, '0% сар 0');
  }
}
console.log('huvaariObyem.check: ok — scheduleByMoney · orderByDeps · remapMonths ✓');

/* ── (2026-11-05) Багцын сарын хувь — `turul = 'sar_huvi'` мөрүүд ── */
{
  const H = await import('./huvaariObyem.ts');
  assert.equal(H.TURUL_PCT, 'sar_huvi');
  assert.equal(H.pctDkeyOf('БАГЦ1', '2026-10'), 'БАГЦ1|sar_huvi|2026-10');
  const feats = [
    { attributes: { objectid: 1, bagts: 'БАГЦ1', sar_txt: '2026-10', obyem: 30 } },
    { attributes: { objectid: 2, bagts: 'БАГЦ1', sar: '2026-11-01', obyem: 70 } },
    { attributes: { objectid: 3, bagts: 'БАГЦ2', sar_txt: '2026-10', obyem: 0 } },
    { attributes: { objectid: 4, bagts: '', sar_txt: '2026-10', obyem: 5 } },
    { attributes: { objectid: 5, bagts: 'БАГЦ1', sar_txt: 'муу', obyem: 5 } },
    { attributes: { objectid: 6, bagts: 'БАГЦ1', sar_txt: '2026-12', obyem: null } },
  ];
  const pp = H.toPkgPct(feats);
  assert.deepEqual([...pp.get('БАГЦ1')], [['2026-10', 30], ['2026-11', 70]], 'гэмтэлтэй мөр алгасагдана, DateOnly сар уншигдана');
  assert.deepEqual([...pp.get('БАГЦ2')], [['2026-10', 0]], 'ил 0 хадгалагдана');
  const oids = new Map([['БАГЦ1|sar_huvi|2026-10', 1], ['БАГЦ1|sar_huvi|2026-11', 2]]);
  const e = H.pctEdits('БАГЦ1', 'Багц 1', pp.get('БАГЦ1'), oids, new Map([['2026-10', 30], ['2026-11', 60], ['2026-12', 10], ['2027-01', null]]));
  assert.deepEqual(e.updates, [{ attributes: { objectid: 2, obyem: 60 } }], 'өөрчлөгдсөн сар л');
  assert.equal(e.adds.length, 1);
  assert.deepEqual(e.adds[0].attributes, { dkey: 'БАГЦ1|sar_huvi|2026-12', turul: 'sar_huvi', bagts: 'БАГЦ1', bagts_ner: 'Багц-1', sar: '2026-12-01', sar_txt: '2026-12', obyem: 10, negj: '%' });
  assert.deepEqual(e.deletes, [], 'хоосон шинэ сар — нэмэхгүй, устгах зүйлгүй');
  const e2 = H.pctEdits('БАГЦ1', 'Багц 1', pp.get('БАГЦ1'), oids, new Map([['2026-10', null]]));
  assert.deepEqual(e2.deletes.sort(), [1, 2], 'хоосолсон сар ба жагсаалтад үгүй хуучин сар устна');
  assert.deepEqual([e2.adds.length, e2.updates.length], [0, 0]);
  /* Зассан сарууд л — өөр хүний шинэ утгыг дарахгүй, засаагүй сар устахгүй */
  const fresh = new Map([['2026-10', 25], ['2026-11', 70], ['2026-12', 5]]);
  const patched = H.pctPatched(fresh, new Map([['2026-11', 60], ['2026-12', null], ['2027-01', 15]]));
  assert.deepEqual([...patched], [['2026-10', 25], ['2026-11', 60], ['2026-12', null], ['2027-01', 15]]);
  console.log('huvaariObyem.check: ok — багцын сарын хувь (toPkgPct · pctEdits · pctPatched) ✓');
}

/* ── 2026-11-23: applyPlanEdits — устгалтын багц тодорхойгүй, эсвэл өөр багц бол сүлжээнд бичихээс ӨМНӨ татгалзана ── */
{
  const hadWindow = 'window' in globalThis;
  if (!hadWindow) globalThis.window = globalThis;
  const mem = new Map();
  const shim = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true };
  const added = Object.keys(shim).filter((k) => !(k in globalThis));
  for (const k of added) globalThis[k] = shim[k];
  const H = await import('./huvaariObyem.ts');
  const who = await import('./who.ts');
  const { AUTH } = await import('./services.ts');
  const { _syncRemoteHuvaari } = await import('./huvaariAcl.ts');
  assert.ok(AUTH.appId, 'шалгуурт нэвтрэлт асаалттай байх ёстой');
  const realFetch = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async () => { posts += 1; return new Response(JSON.stringify({ deleteResults: [{ success: true }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  _syncRemoteHuvaari([{ user: 'zohiogch_b1', grants: [{ role: 'author', bagts: ['Багц-1'] }] }]);
  who.setCurrentUser('zohiogch_b1');
  who._setWriteGuards(true);
  try {
    const NO = /бичих эрхгүй|Багц тодорхойгүй/;
    await assert.rejects(() => H.applyPlanEdits({ adds: [], updates: [], deletes: [7] }), /Багц тодорхойгүй/, 'багцгүй устгалт өнгөрөв');
    await assert.rejects(() => H.applyPlanEdits({ adds: [], updates: [], deletes: [], dups: [7] }), /Багц тодорхойгүй/, 'багцгүй давхардлын устгалт өнгөрөв');
    await assert.rejects(() => H.applyPlanEdits({ adds: [], updates: [], deletes: [7], pkgKey: 'b2_9f' }), /бичих эрхгүй/, 'өөр багцын мөр устгав');
    await assert.rejects(() => H.applyPlanEdits({ adds: [], updates: [], deletes: [7], pkgKey: 'ugui_bagts' }), NO, 'үл мэдэгдэх багц өнгөрөв');
    await assert.rejects(() => H.applyPlanEdits({ adds: [], updates: [{ attributes: { objectid: 7, obyem: 1 } }], deletes: [] }), /Багц тодорхойгүй/, 'bagts-гүй шинэчлэлт өнгөрөв');
    await assert.rejects(() => H.applyPlanEdits({ adds: [{ attributes: { bagts: 'b2_9f' } }], updates: [], deletes: [], pkgKey: 'b1_9f' }), /бичих эрхгүй/, 'өөр багцын мөр нэмэв');
    assert.equal(posts, 0, 'татгалзсан дуудлага сүлжээнд бичив');
    /* өөрийн багц — урьдын адил бичнэ */
    assert.deepEqual(await H.applyPlanEdits({ adds: [], updates: [], deletes: [7], pkgKey: 'b1_9f' }), [0, 0, 1]);
    assert.equal(posts, 1);
  } finally {
    who._setWriteGuards(false);
    who.setCurrentUser(null);
    _syncRemoteHuvaari([]);
    globalThis.fetch = realFetch;
    for (const k of added) delete globalThis[k];
    if (!hadWindow) delete globalThis.window;
  }
  console.log('huvaariObyem.check: ok — applyPlanEdits багцын эрх (устгалт · үл мэдэгдэх багц) ✓');
}

/* 2026-11-23 (аудит №19): сарын хувийг хадгалахад ЗӨВХӨН тэр багцын давхар мөрийг устгана */
{
  const { readFileSync } = await import('node:fs');
  const L = readFileSync(new URL('./huvaariObyem.ts', import.meta.url), 'utf8');
  assert.equal((L.match(/const dups = dupsByPkg\.get\(pkg\) \?\? \[\];/g) ?? []).length, 2, 'patchPkgPct ба savePkgPct хоёулаа багцаар');
  assert.ok(!/const \{ pct, oids, dups \} = await loadPkgPct\(\)/.test(L), 'бүх багцын давхар жагсаалт ашиглагдахгүй');
  console.log('huvaariObyem.check: давхар мөр багцаар ✓');
  /* 2026-12-01: нэг гэрээг хадгалахад ЗӨВХӨН тэр түлхүүрийн мөрийг уншина (бүх гэрээнийхийг биш) */
  assert.equal((L.match(/await loadPkgPct\(pkg\);/g) ?? []).length, 2, 'patchPkgPct ба savePkgPct багцын шүүлттэй уншина');
  assert.ok(L.includes("const only = pkg == null ? '' : ` AND bagts = '${pkg.replace(/'/g, \"''\")}'`;"), 'шүүлт: bagts = түлхүүр (хашилт давхарлана)');
}

/* ══════════════ 2026-12-01: бүх багцын төлөвлөгөө НЭГ уншилтаар (`loadAllPkgPlans` · `loadPkgPlanCached`) ══════════════ */
{
  const H = await import('./huvaariObyem.ts');
  const bus = await import('./dataBus.ts');
  const row = (oid, bagts, des, blok, sar, obyem, extra = {}) => ({ attributes: {
    objectid: oid, dkey: H.dkeyOf(bagts, des, blok, sar), bagts, des_dugaar: des, blok, sar: `${sar}-01`, sar_txt: sar, obyem, ...extra } });
  const feats = [
    row(1, 'b1_9f', 7, '5/1', '2026-03', 400), row(2, 'b1_9f', 7, '5/1', '2026-04', 600, { hun_huch: 12 }),
    row(3, 'b2_12f', 7, '6/1', '2026-03', 5), row(4, 'b2_12f', 7, '6/1', '2026-03', 9),   // давхар dkey
    { attributes: { objectid: 5, bagts: '', des_dugaar: 1, blok: 'x', sar_txt: '2026-03', obyem: 1 } },   // багцгүй — алгасна
  ];
  /* Цэвэр бүлэглэлт — багц бүр `loadPkgPlan`-тай ижил хэлбэр */
  const g = H.groupPkgPlans(feats);
  assert.deepEqual([...g.keys()], ['b1_9f', 'b2_12f']);
  assert.deepEqual([...g.get('b1_9f').plan.get(7).get('5/1')], [['2026-03', 400], ['2026-04', 600]]);
  assert.equal(g.get('b1_9f').res.get(7).get('5/1').get('2026-04').hun, 12);
  assert.equal(g.get('b1_9f').oids.get(H.dkeyOf('b1_9f', 7, '5/1', '2026-03')), 1);
  assert.deepEqual(g.get('b2_12f').dups, [3], 'давхар мөр ТЭР багцдаа');
  assert.equal(g.get('b2_12f').plan.get(7).get('6/1').get('2026-03'), 9, 'сүүлийн OID давамгайлна');

  /* Сүлжээ: 3 багц асуухад хүснэгтийн мөр НЭГ л удаа татагдана; бичилтийн дохиогоор кэш унана; уналт кэшлэгдэхгүй */
  const realFetch = globalThis.fetch;
  let queries = 0;
  let fail = false;
  const wheres = [];
  globalThis.fetch = async (u, init) => {
    const url = String(u);
    const body = `${url} ${init?.body == null ? '' : String(init.body)}`;
    if (!/\/query/.test(url)) return new Response(JSON.stringify({ fields: [{ name: 'hun_huch' }, { name: 'mashin_mehanizm' }] }));
    queries += 1;
    wheres.push(decodeURIComponent(body.replace(/\+/g, ' ')));
    if (fail) return new Response(JSON.stringify({ error: { code: 500, message: 'x' } }));
    return new Response(JSON.stringify({ features: feats }));
  };
  try {
    bus.invalidate('HUVAARI_OBYEM');
    const [a, b, c] = await Promise.all([H.loadPkgPlanCached('b1_9f'), H.loadPkgPlanCached('b2_12f'), H.loadPkgPlanCached('b9_none')]);
    assert.equal(queries, 1, `3 багц → 1 асуулга (${queries})`);
    assert.ok(/turul = 'tolovlolt'/.test(wheres[0]) && !/bagts = /.test(wheres[0]), 'хүснэгтийг бүхэлд нь, багцын шүүлтгүй');
    assert.equal(a.plan.get(7).get('5/1').get('2026-03'), 400);
    assert.equal(b.plan.get(7).get('6/1').get('2026-03'), 9);
    assert.equal(c.plan.size, 0, 'мөргүй багц → хоосон (унахгүй)');
    assert.deepEqual([c.res.size, c.oids.size, c.dups.length], [0, 0, 0]);
    await H.loadPkgPlanCached('b1_9f');
    assert.equal(queries, 1, 'дахин асуухад кэшээс');
    bus.invalidate('HUVAARI_OBYEM');
    await H.loadPkgPlanCached('b1_9f');
    assert.equal(queries, 2, 'HUVAARI_OBYEM бичилтийн дараа дахин татна');
    /* Уналт: шидэгдэнэ (хоосон гэж худал хэлэхгүй), кэшлэгдэхгүй */
    bus.invalidate('HUVAARI_OBYEM');
    fail = true;
    await assert.rejects(H.loadPkgPlanCached('b1_9f'));
    fail = false;
    const again = await H.loadPkgPlanCached('b1_9f');
    assert.equal(again.plan.get(7).get('5/1').get('2026-04'), 600, 'уналтын дараа шинээр татна');
    /* `loadPkgPlan` (хадгалах зам) кэшгүй, багцаар шүүж уншсаар */
    const q0 = queries;
    await H.loadPkgPlan('b1_9f');
    await H.loadPkgPlan('b1_9f');
    assert.equal(queries, q0 + 2, 'loadPkgPlan кэшлэгдэхгүй');
    assert.ok(/bagts = 'b1_9f'/.test(wheres[wheres.length - 1]));
  } finally {
    globalThis.fetch = realFetch;
    bus.invalidate('HUVAARI_OBYEM');
  }
  console.log('huvaariObyem.check: ok — бүх багцын төлөвлөгөө нэг уншилтаар (кэш · уналт · бичилтийн дохио) ✓');
}

/* ══════════════ 2026-11-24: долоо хоногийн обьём батлалтаар — хүлээгдэж буй нь хувьд нөлөөлөхгүй ══════════════ */
{
  const H = await import('./huvaariObyem.ts');
  const meta = { bagts: 'b1_9f', bagtsNer: 'Багц 1', des: 7, ajilNo: '3', ajilNer: 'w', negj: '', niit: 100 };
  const wk = Date.parse('2026-11-30T00:00:00Z');
  /* хадгалалт → хүлээгдэж буй төрөл */
  const ed = H.weekEdits(meta, '5/1', wk, 30, null, H.TURUL_WEEK_PEND);
  assert.equal(ed.adds[0].attributes.turul, H.TURUL_WEEK_PEND);
  assert.ok(ed.adds[0].attributes.dkey.includes(`|${H.TURUL_WEEK_PEND}|`), 'dkey нь батлагдсанаас тусдаа');
  assert.notEqual(H.weekDkeyOf('b1_9f', 7, '5/1', wk, H.TURUL_WEEK_PEND), H.weekDkeyOf('b1_9f', 7, '5/1', wk));
  /* saveWeek нь батлагдсан төрөлд бичихгүй (эх кодын тулгалт — сүлжээгүй) */
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('./huvaariObyem.ts', import.meta.url), 'utf8');
  const sw = src.slice(src.indexOf('export async function saveWeek'), src.indexOf('async function weekRows'));
  assert.ok(/TURUL_WEEK_PEND\)/.test(sw) && !/TURUL_WEEK\)/.test(sw), 'saveWeek зөвхөн хүлээгдэж буй мөрөнд');
  assert.ok(/turul: WeekTurul = TURUL_WEEK\): Promise<PkgWeek>/.test(src), 'loadPkgWeek анхдагч — батлагдсан л (182-ын хувь)');
  /* батлах — харсан утгатай тэнцүү бол батлагдсан мөрийг шинэчилж, хүлээгдэж буйг устгана */
  const ap = H.weekApproveEdits(meta, '5/1', wk, [{ oid: 11, obyem: 30 }, { oid: 12, obyem: 30 }], [{ oid: 5 }], 30);
  assert.equal(ap.updates[0].attributes.objectid, 5);
  assert.equal(ap.updates[0].attributes.turul, H.TURUL_WEEK);
  assert.equal(ap.updates[0].attributes.obyem, 30);
  assert.deepEqual(ap.deletes.sort((a, b) => a - b), [11, 12]);
  const ap2 = H.weekApproveEdits(meta, '5/1', wk, [{ oid: 11, obyem: 30 }], [], 30);
  assert.equal(ap2.adds[0].attributes.turul, H.TURUL_WEEK, 'батлагдсан мөргүй бол нэмнэ');
  assert.equal(H.weekApproveEdits(meta, '5/1', wk, [{ oid: 11, obyem: 40 }], [], 30), null, 'хооронд нь өөрчлөгдсөн → батлахгүй');
  assert.equal(H.weekApproveEdits(meta, '5/1', wk, [], [{ oid: 5 }], 30), null, 'хүлээгдэж буй алга → батлахгүй');
  /* 2026-11-27: өөрөө батлах шалгалт — СҮҮЛИЙН засварлагчаар (saveWeek мөрийг шинэчилдэг) */
  assert.equal(H.weekAuthorOf({ created_user: 'Author', last_edited_user: 'Approver ' }), 'approver', 'утгыг сольсон хүн = сүүлийн засварлагч');
  assert.equal(H.weekAuthorOf({ created_user: 'Author' }), 'author', 'засварлагчгүй бол үүсгэгч');
  assert.equal(H.weekAuthorOf({}), '', 'editor tracking алга');
  assert.equal(H.weekSelfApproved([{ by: H.weekAuthorOf({ created_user: 'a1', last_edited_user: 'boss' }) }], 'Boss'), true,
    'батлагч бусдын мөрийн утгыг сольсон бол өөрөө батлахгүй');
  assert.equal(H.weekSelfApproved([{ by: 'a1' }], 'boss'), false, 'өөр хүний утга — батална');
  assert.equal(H.weekSelfApproved([{ by: '' }], ''), false, 'нэвтрэлтгүй — шалгахгүй');
  /* 2026-11-30: оруулсан хүн МЭДЭГДЭХГҮЙ мөр батлалтыг хаахгүй (editor tracking талбар хүснэгтэд байхгүй байж болно — хаавал
     тэр мөр хэзээ ч батлагдахгүй); өөрөө батлахгүй дүрэм зөвхөн оруулсан хүн мэдэгдэж буй мөрөнд */
  assert.equal(H.weekSelfApproved([{ by: H.weekAuthorOf({}) }], 'boss'), false, 'оруулсан хүн тодорхойгүй — өөрийнх гэж үзэхгүй, батална');
  assert.equal(H.weekSelfApproved([{ by: H.weekAuthorOf({ created_user: null, last_edited_user: '' }) }], 'boss'), false, 'талбар байгаа ч хоосон — батална');
  assert.equal(H.weekSelfApproved([{ by: '' }, { by: 'boss' }], 'Boss'), true, 'тодорхойгүй мөртэй хамт өөрийн мөр байвал — батлахгүй');
  assert.equal(H.weekSelfApproved([{ by: '' }, { by: 'a1' }], 'boss'), false, 'тодорхойгүй + бусдын мөр — батална');
  assert.equal(H.weekAuthorUnknown, undefined, 'тодорхойгүй зохиогчоор хаадаг туслах байхгүй');
  {
    const S = (await import('node:fs')).readFileSync(new URL('./huvaariObyem.ts', import.meta.url), 'utf8');
    const aw = S.slice(S.indexOf('export async function approveWeek('), S.indexOf('export function weekExpiredEdits('));
    assert.equal((aw.match(/throw new Error/g) ?? []).length, 2, 'approveWeek: зөвхөн «өөрийн оруулга» ба «өөрчлөгдсөн/алга» гэсэн 2 татгалзал');
    assert.ok(aw.indexOf('weekSelfApproved(pend') > 0 && aw.indexOf('weekSelfApproved(pend') < aw.indexOf('weekApproveEdits('), 'approveWeek: өөрийн оруулгыг бичихээс өмнө шалгана');
    assert.ok(!/тодорхойгүй тул батлах боломжгүй/.test(S), 'шинэчлээд ч арилдаггүй «оруулсан хүн тодорхойгүй» татгалзал байхгүй');
    /* батлагчийн цонх ба approveWeek ижил шийднэ: тодорхойгүй мөр → live («Батлах уу?») → батлагдана */
    const t0 = Date.UTC(2026, 10, 30), w0 = H.weekStart(t0);
    const sp0 = H.weekPendSplit([{ week: w0 }, { week: w0, by: '' }, { week: w0, by: 'boss' }], t0, 'boss');
    assert.equal(sp0.live.length, 2, 'оруулсан хүн тодорхойгүй 2 мөр — асууна');
    assert.equal(sp0.self.length, 1, 'өөрийн мөр — асуухгүй');
    assert.ok(sp0.live.every((x) => !H.weekSelfApproved([{ by: x.by ?? '' }], 'boss')), 'асуусан мөр бүрийг approveWeek батална');
    assert.ok(sp0.self.every((x) => H.weekSelfApproved([{ by: x.by ?? '' }], 'boss')), 'асуугаагүй мөрийг approveWeek татгалзана');
  }
  console.log('huvaariObyem.check: долоо хоногийн обьём батлалтаар ✓');
}

/* ══════════════ 2026-11-27: гинжээр шилжсэн ажлын сарын обьём — шилжинэ, нийлбэр хадгалагдана ══════════════ */
{
  const { shiftMonths } = await import('./huvaariObyem.ts');
  const D = (s) => Date.parse(`${s}T00:00:00Z`);
  const was = { start: D('2026-03-01'), end: D('2026-04-30') };
  const m = new Map([['2026-03', 400], ['2026-04', 600]]);
  /* 2 сараар хойш (урт хэвээр) — keepMonths 3,4-р сарыг хаяж нийлбэр 0 болдог байв */
  const to = { start: was.start + 61 * 86400000, end: was.end + 61 * 86400000 };
  const s = shiftMonths(to, was, m);
  assert.equal(sumMonths(s), 1000, 'нийлбэр хадгалагдана');
  assert.ok(!s.has('2026-03'), 'хуучин сар үлдэхгүй');
  assert.ok(Math.abs((s.get('2026-05') ?? 0) - 400) < 10 && Math.abs((s.get('2026-06') ?? 0) - 600) < 10, 'хэлбэр дагаж шилжинэ');
  /* урт өөрчлөгдсөн — урьдын адил keepMonths */
  const k = shiftMonths({ start: was.start, end: D('2026-03-31') }, was, m);
  assert.deepEqual([...k], [['2026-03', 400]], 'урт өөрчлөгдвөл keepMonths');
  assert.deepEqual([...shiftMonths(to, null, m)], [...keepMonths(to, m)], 'хуучин муж алга — keepMonths');
  console.log('huvaariObyem.check: гинжээр шилжсэн сарын обьём ✓');
}

/* ══════════════ 2026-11-27 (засвар №4): шилжүүлэлтийн зангуу — түлхээд буцаахад задаргаа яг сэргэнэ, хуримтлагдахгүй ══════════════ */
{
  const { shiftMonths, shiftAnchored } = await import('./huvaariObyem.ts');
  const DAY = 86400000;
  const eq = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  const move = (m, f, t) => shiftMonths(t, f, m);
  const home = span('2026-03-01', '2026-04-30');
  const m0 = new Map([['2026-03', 400], ['2026-04', 600]]);
  const by = (s, n) => ({ start: s.start + n * DAY, end: s.end + n * DAY });
  /* +1 өдөр → буцаах: урьд нь 406.86 / 593.14 болдог байв */
  let a = shiftAnchored(by(home, 1), home, m0, null, eq, move, { span: home, months: m0 });
  assert.equal(sumMonths(a.val), 1000);
  let b = shiftAnchored(home, by(home, 1), a.val, a.anchor, eq, move, { span: home, months: m0 });
  assert.deepEqual([...b.val], [...m0], 'буцаахад хадгалагдсан 400 / 600 яг сэргэнэ');
  /* 5 удаа +1 / −1 — тархалт хуримтлагдахгүй */
  let cur = m0, anc = null;
  for (let k = 0; k < 5; k += 1) {
    const p = shiftAnchored(by(home, 1), home, cur, anc, eq, move, { span: home, months: m0 });
    const q = shiftAnchored(home, by(home, 1), p.val, p.anchor, eq, move, { span: home, months: m0 });
    cur = q.val; anc = q.anchor;
  }
  assert.deepEqual([...cur], [...m0], '5 давталтын дараа ч 400 / 600');
  /* +1 дээр дахин +1 — зангуунаас шууд (+2), өмнөх ноорогоос биш */
  const c = shiftAnchored(by(home, 2), by(home, 1), a.val, a.anchor, eq, move, { span: home, months: m0 });
  assert.deepEqual([...c.val], [...shiftMonths(by(home, 2), home, m0)], 'дараалсан шилжүүлэлт зангуунаас');
  /* зангуугүй ч хадгалагдсан муж руу буцвал хадгалагдсан утга */
  const d0 = shiftAnchored(home, by(home, 1), a.val, null, eq, move, { span: home, months: m0 });
  assert.deepEqual([...d0.val], [...m0], 'суурь муж руу буцвал srv');
  /* хооронд нь гараар зассан бол зангуу хүчингүй — шинэ утгаас бодно */
  const hand = new Map([['2026-03', 100], ['2026-04', 900]]);
  const e0 = shiftAnchored(by(home, 2), by(home, 1), hand, a.anchor, eq, move);
  assert.deepEqual([...e0.val], [...shiftMonths(by(home, 2), by(home, 1), hand)], 'гар засвар → шинэ зангуу');
  /* 2026-11-27: +1 → гараар засах → суурь муж руу буцаах (home өгсөн) — гар засвар шилжиж үлдэнэ, srv (m0) биш */
  const hand1 = new Map([['2026-03', 100], ['2026-04', 880], ['2026-05', 20]]);
  const f0 = shiftAnchored(home, by(home, 1), hand1, a.anchor, eq, move, { span: home, months: m0 });
  assert.deepEqual([...f0.val], [...shiftMonths(home, by(home, 1), hand1)], 'гар засвар суурь муж руу буцахад хаягдахгүй');
  assert.notDeepEqual([...f0.val], [...m0], 'гар засвар → m0 биш');
  /* гар засварын дараах зангуу дахин +1 / −1 хийхэд ч гар засвар (шилжсэн) хэвээр */
  const f1 = shiftAnchored(by(home, 1), home, f0.val, f0.anchor, eq, move, { span: home, months: m0 });
  const f2 = shiftAnchored(home, by(home, 1), f1.val, f1.anchor, eq, move, { span: home, months: m0 });
  assert.deepEqual([...f2.val], [...f0.val], 'гар засвараас эхэлсэн зангуу — буцахад гар засвар яг сэргэнэ');
  console.log('huvaariObyem.check: шилжүүлэлтийн зангуу ✓');
}

/* ══════════════ 2026-11-27 (засвар №5): гинжээр шилжсэн ажлын НӨӨЦ обьёмтойгоо хамт шилжинэ ══════════════ */
{
  const { shiftRes } = await import('./huvaariObyem.ts');
  const DAY = 86400000;
  const was = span('2026-03-01', '2026-04-30');
  const r = new Map([['2026-03', { hun: 10, mashin: null }], ['2026-04', { hun: 20, mashin: 2 }]]);
  /* +61 өдөр (5–6-р сар): урьд нь keepRes хоосон болгодог байв (хүн хүч 30 → хоосон) */
  const s = shiftRes({ start: was.start + 61 * DAY, end: was.end + 61 * DAY }, was, r);
  assert.deepEqual([...s], [['2026-05', { hun: 10, mashin: null }], ['2026-06', { hun: 20, mashin: 2 }]], 'сараар шилжинэ');
  assert.equal(sumRes(s).hun, 30, 'хүн хүчний нийлбэр хадгалагдана');
  /* мужаас гарсан сар ойрын захын сарт нэмэгдэнэ */
  const w2 = span('2026-03-20', '2026-04-10');
  const t2 = { start: w2.start + 16 * DAY, end: w2.end + 16 * DAY }; // 04-05..04-26 — зөвхөн 4-р сар
  assert.deepEqual([...shiftRes(t2, w2, r)], [['2026-04', { hun: 30, mashin: 2 }]], 'захын сард нэгтгэнэ');
  /* урт өөрчлөгдсөн / хуучин муж алга — урьдын адил keepRes */
  const shorter = span('2026-03-01', '2026-03-31');
  assert.deepEqual([...shiftRes(shorter, was, r)], [...keepRes(shorter, r)], 'урт өөрчлөгдвөл keepRes');
  assert.deepEqual([...shiftRes(was, null, r)], [...keepRes(was, r)], 'хуучин муж алга — keepRes');
  /* Huvaari.tsx — нөөцийн блок ч обьёмын адил shifted нөхцөлөөр shiftRes-ийг дууддаг (эх кодын тулгалт) */
  const { readFileSync } = await import('node:fs');
  const hv = readFileSync(new URL('../modules/Huvaari.tsx', import.meta.url), 'utf8');
  assert.ok(/obResShiftRef\.current\.get\(key\), sameRes,\s*\(m, f, t\) => shiftRes\(t, f, m\)/.test(hv), 'нөөц shiftRes-ээр шилжинэ');
  assert.ok(/obShiftRef\.current\.get\(key\), sameMonths,\s*\(m, f, t\) => shiftMonths\(t, f, m\)/.test(hv), 'обьём зангуугаар');
  console.log('huvaariObyem.check: гинжээр шилжсэн сарын нөөц ✓');
}

/* ══════════════ 2026-11-27 (засвар №22, №23): долоо хоногийн хүлээгдэж буй мөрийн ангилал ба цэвэрлэгээ ══════════════ */
{
  const H = await import('./huvaariObyem.ts');
  const W = (s) => Date.parse(`${s}T00:00:00Z`);
  const today = W('2026-11-25'); // Лхагва: энэ 11-23, ирэх 11-30
  const all = [
    { week: W('2026-11-16'), obyem: 5, by: 'a' },
    { week: W('2026-11-23'), obyem: 10, by: 'me' },
    { week: W('2026-11-30'), obyem: 20, by: 'a' },
    { week: W('2026-11-30'), obyem: 21 },
    { week: W('2026-12-07'), obyem: 30, by: 'a' },
  ];
  const sp = H.weekPendSplit(all, today, ' Me ');
  assert.deepEqual(sp.old.map((x) => x.obyem), [5], 'өнгөрсөн долоо хоног → цэвэрлэх');
  assert.deepEqual(sp.self.map((x) => x.obyem), [10], 'өөрийн оруулга → асуухгүй');
  assert.deepEqual(sp.live.map((x) => x.obyem), [20, 21], 'бусдын / мэдэгдэхгүй → асууна');
  assert.deepEqual(H.weekPendSplit(all, today, '').self, [], 'нэвтрэлтгүй — өөрийнх гэж үзэхгүй');
  /* оруулсан хүн хүлээгдэж буй ачаалалд хадгалагдана */
  const { readFileSync } = await import('node:fs');
  const pw = H.toPkgWeek([{ attributes: { objectid: 1, des_dugaar: 7, blok: '5/1', sar: '2026-11-30', obyem: 30, created_user: 'X', last_edited_user: 'Y' } }]);
  assert.equal(pw.get(7).get('5/1')[0].by, 'y', 'toPkgWeek — сүүлийн засварлагч');
  const src = readFileSync(new URL('./huvaariObyem.ts', import.meta.url), 'utf8');
  assert.ok(/outFields: turul === TURUL_WEEK_PEND \? '\*'/.test(src), 'хүлээгдэж буй мөрийг editor tracking-тэй уншина');
  /* хугацаа нь өнгөрсөн мөрийн устгалт — зөвхөн энэ долоо хоногоос өмнөх, багцын түлхүүртэй (эрхийн шалгалт) */
  const ex = H.weekExpiredEdits('b1_9f', [{ week: W('2026-11-16'), oids: [1, 2] }, { week: W('2026-11-23'), oids: [3] }, { week: W('2026-11-30'), oids: [4] }], today);
  assert.deepEqual(ex.deletes, [1, 2], 'энэ / ирэх долоо хоногийнх устгагдахгүй');
  assert.equal(ex.pkgKey, 'b1_9f');
  assert.deepEqual([ex.adds.length, ex.updates.length], [0, 0]);
  assert.equal(H.weekExpiredEdits('b1_9f', [{ week: W('2026-11-23'), oids: [3] }], today), null, 'устгах мөргүй → null');
  /* clearWeekPend — батлагчийн хамгаалалт эхэлж, дараа нь шинээр уншиж устгана (эх кодын тулгалт) */
  const cw = src.slice(src.indexOf('export async function clearWeekPend'));
  assert.ok(cw.indexOf('requirePlanApproveOf(meta.bagts)') > 0 && cw.indexOf('requirePlanApproveOf') < cw.indexOf('weekRows('), 'эрх → уншилт → устгалт');
  /* Huvaari.tsx — өөрийн оруулгыг асуухгүй, өнгөрсөн мөрийг «Цэвэрлэх» асуулгаар л устгана */
  const hv = readFileSync(new URL('../modules/Huvaari.tsx', import.meta.url), 'utf8');
  const eff = hv.slice(hv.indexOf('const { live, self, old } = weekPendSplit('), hv.indexOf('БҮЛГИЙН ЦОНХНЫ МӨНГӨ'));
  assert.ok(eff.length > 0 && /canApprove/.test(hv.slice(hv.indexOf('const { live, self, old }') - 900, hv.indexOf('const { live, self, old }'))), 'зөвхөн батлагчид');
  assert.ok(/for \(const pend of live\)/.test(eff) && !/for \(const pend of (?:self|old)\)/.test(eff), 'зөвхөн live асуугдана');
  assert.ok(eff.indexOf("ok: tr('Цэвэрлэх')") > 0 && eff.indexOf("ok: tr('Цэвэрлэх')") < eff.indexOf('clearWeekPend('), 'цэвэрлэх өмнө асууна');
  console.log('huvaariObyem.check: долоо хоногийн хүлээгдэж буй мөр — өөрийн / хугацаа өнгөрсөн ✓');
}
