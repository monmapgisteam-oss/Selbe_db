/**
 * НЭМЭЛТ АЖЛЫН БУУЛГАЛТЫН ЦЭВЭР ХЭСГИЙН ШАЛГУУР — сүлжээгүй.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/ajilApply.check.mjs
 *
 * Хамгаалж буй дүрмүүд (2026-09-24):
 *   1. Давхардал: эцгийг `insertAdds.parentOf`-той ИЖИЛ (нэр + `parentIdx`-д
 *      хамгийн ойрхон) олж, ЗӨВХӨН тэр эцгийн дэд модны АЖЛЫН мөрөөс хайна —
 *      ижил нэртэй ӨӨР блокийн бүлэг дор байгаа мөр давхардал БИШ; дэд бүлэг
 *      (group) мөр давхардалд тоологдохгүй. Нэг илгээлт доторх давхар мөр хаягдана.
 *   2. Өдөр: `max(өнөөдөр ЛОКАЛ өдөр (Date.UTC(y,m,d)), сүүлийн жаазны өдөр)` —
 *      `hyanaltStore.archiveSubmission`/`FillNew.todayFillMs`-тэй ижил томъёо;
 *      хуучин өдрөөр бичвэл жааз булагдана.
 */
import assert from 'node:assert/strict';
import { addPresent, dedupeAdds, fillMsFor, dayStartUtc, missingParents, parentIdxOf, sameFrame, todayLocalMs } from './ajilApply.ts';

const row = (no, work, group, depth) => ({ no, work, group, depth });
const add = (parentNo, parentWork, no, work, oid = -1, parentIdx = 0) => ({
  oid, parentNo, parentWork, parentIdx, no, work, vol: null, unit: null,
});

/* ── 1. Давхардал ── */
const rows = [
  row('1', 'СУУРЬ', true, 0),          // 0
  row('1', 'Ухах', false, 1),          // 1
  row('2', 'Цутгах', false, 1),        // 2
  row('10', 'БУСАД АЖИЛ', true, 0),    // 3 — ижил нэртэй эхний эцэг
  row('1', 'Хог зайлуулах', false, 1), // 4
  row('10', 'БУСАД АЖИЛ', true, 0),    // 5 — ижил нэртэй ХОЁР ДАХЬ эцэг (Багц 1-ийн жишээ)
  row('2', 'Хашаа', false, 1),         // 6
  row('3', 'ДЭД БҮЛЭГ', true, 1),      // 7 — дэд бүлэг (group)
  row('1', 'Дэд ажил', false, 2),      // 8
];
assert.equal(parentIdxOf(rows, add('10', 'БУСАД АЖИЛ', 'x', 'y', -1, 5)), 5, 'ойрхон эцэг — байрлалаар');
assert.equal(parentIdxOf(rows, add('10', 'БУСАД АЖИЛ', 'x', 'y', -1, 2)), 3, 'ойрхон эцэг — 2 → 3');
assert.equal(parentIdxOf(rows, add('99', 'АЛГА', 'x', 'y')), -1, 'эцэг алга');

assert.equal(addPresent(rows, add('1', 'СУУРЬ', '2', 'Цутгах')), true, 'байгаа мөр — байна');
assert.equal(addPresent(rows, add('1', 'СУУРЬ', '3', 'Хучих')), false, 'шинэ мөр — байхгүй');
assert.equal(addPresent(rows, add('10', 'БУСАД АЖИЛ', '2', 'Хашаа', -1, 5)), true, 'хоёр дахь эцгийн доор — тэр эцгээр олдоно');
assert.equal(addPresent(rows, add('10', 'БУСАД АЖИЛ', '2', 'Хашаа', -1, 3)), false, 'эхний эцгийг заасан бол хоёр дахийн мөр давхардал БИШ');
assert.equal(addPresent(rows, add('10', 'БУСАД АЖИЛ', '1', 'Ухах', -1, 3)), false, 'өөр эцгийн доорх ижил нэр давхардал БИШ');
assert.equal(addPresent(rows, add('10', 'БУСАД АЖИЛ', '3', 'ДЭД БҮЛЭГ', -1, 5)), false, 'бүлгийн мөр давхардалд тоологдохгүй');
assert.equal(addPresent(rows, add('10', 'БУСАД АЖИЛ', '1', 'Дэд ажил', -1, 5)), true, 'дам хүүхэд (дэд бүлгийн доорх) олдоно');
assert.equal(addPresent(rows, add('99', 'БАЙХГҮЙ', '1', 'Ухах')), false, 'эцэг алга — байхгүй');
assert.equal(addPresent(rows, add(' 1 ', 'СУУРЬ ', '2', ' Цутгах')), true, 'хоосон зай үл харгалзана');

const d = dedupeAdds(rows, [
  add('1', 'СУУРЬ', '2', 'Цутгах', -1),          // байна → хаяна
  add('1', 'СУУРЬ', '3', 'Хучих', -2),           // шинэ
  add('1', 'СУУРЬ', '3', 'Хучих', -3),           // илгээлт доторх давхар → хаяна
  add('10', 'БУСАД АЖИЛ', '5', 'Шинэ', -4, 5),   // шинэ
  add('10', 'БУСАД АЖИЛ', '2', 'Хашаа', -5, 3),  // эхний эцэгт «Хашаа» алга → шинэ
]);
assert.deepEqual(d.fresh.map((a) => a.oid), [-2, -4, -5], 'зөвхөн шинэ мөр үлдэнэ, дараалал хадгалагдана');
assert.deepEqual(d.dropped.map((a) => a.oid), [-1, -3], 'байгаа ба давхар мөр хаягдана');
assert.deepEqual(dedupeAdds(rows, []).fresh, [], 'хоосон — хоосон');
const rows2 = rows.map((r, i) => (i === 6 ? row('2', 'Хаалга', false, 1) : r));
assert.deepEqual(
  dedupeAdds(rows2, [
    add('10', 'БУСАД АЖИЛ', '2', 'Хашаа', -6, 3),
    add('10', 'БУСАД АЖИЛ', '2', 'Хашаа', -7, 5),
  ]).fresh.map((a) => a.oid),
  [-6, -7],
  'өөр эцгийн (3 · 5) дорх ижил нэрт мөр хоёулаа шинэ',
);
console.log('✅ давхардал хасах');

/* ── 1b. sameFrame — мөр бүрийн OID + түүхий атрибут (2026-09-25) ── */
const fr = (raw2) => ({
  asOf: 100, snapshot: 200,
  rows: [{ oid: 1, raw: { a: 1, b: 'x' } }, { oid: 2, raw: { a: 2, b: raw2 } }],
});
assert.equal(sameFrame(fr('y'), fr('y')), true, 'ижил жааз — true');
assert.equal(sameFrame(fr('y'), fr('z')), false, 'нэг түүхий атрибут зөрвөл — false (Хуваарийн applyUpdates)');
console.log('✅ жааз тулгах');

/* ── 2. Өдөр — Улаанбаатарын өдөр, хөтчийн ямар ч цагийн бүсэд ── */
const T = Date.UTC(2026, 8, 24, 5, 45);   // Улаанбаатар 2026-09-24 13:45
const today = Date.UTC(2026, 8, 24);
assert.equal(todayLocalMs(T), today, 'Улаанбаатарын өдөр → Date.UTC(y,m,d)');
assert.equal(todayLocalMs(Date.UTC(2026, 8, 23, 16, 30)), today, 'Улаанбаатар 00:30 ч мөн өнөөдөр (UTC-ээр өчигдөр)');
assert.equal(todayLocalMs(Date.UTC(2026, 8, 23, 15, 59)), Date.UTC(2026, 8, 23), 'Улаанбаатар 23:59 — өчигдөр (хөтчийн цагийн бүсээс үл хамаарна)');
assert.equal(fillMsFor(T, null), today, 'жаазгүй — өнөөдөр');
assert.equal(fillMsFor(T, Date.UTC(2026, 8, 20, 9)), today, 'хуучин жааз — өнөөдөр');
assert.equal(fillMsFor(T, Date.UTC(2026, 8, 24, 3)), today, 'өнөөдрийн жааз — өнөөдөр (нэг өдрийн 2 дахь жааз, lastFrame ялгана)');
assert.equal(fillMsFor(T, Date.UTC(2026, 8, 26, 1)), Date.UTC(2026, 8, 26), 'ирээдүйн жааз — тэр өдөр (булагдахгүй)');
assert.equal(fillMsFor(T, NaN), today, 'эвдэрсэн агшин — өнөөдөр');
assert.equal(dayStartUtc(Date.UTC(2026, 8, 24, 13, 45)), today);
assert.ok(fillMsFor(T, Date.UTC(2020, 0, 1)) >= today, 'өнөөдрөөс хуучин өдөр хэзээ ч буцаахгүй');
console.log('✅ бөглөсөн өдрийн дүрэм');

/* ── 2026-10-21 (аудит): хариу алдагдсан бичилт — огнооны талбаргүй багцад ч `OID > maxOid0` мөрийг жаазтай тулгана ── */
{
  const { readFileSync } = await import('node:fs');
  const L = readFileSync(new URL('./ajilApply.ts', import.meta.url), 'utf8');
  const w = L.slice(L.indexOf('async function writeFrameLive('));
  assert.ok(w.includes('if (lost) {') && !w.includes('if (lost && sc.f.fillDate) {'), 'огнооны талбаргүй багцад цэвэрлэгээ алгасагдаж байна');
  assert.ok(w.includes("where: sc.f.fillDate ? `${sc.f.oid} > ${maxOid0} AND ${dayFilter(sc.f.fillDate, msToDay(fillMs))}` : `${sc.f.oid} > ${maxOid0}`"), 'огноогүй үед OID > maxOid0-оор хайхгүй байна');
  assert.ok(/const ours = found\.length > 0 && found\.length <= frame\.length && found\.every/.test(w), 'жаазтай дарааллын тулгалт алга');
}
console.log('✅ хариу алдагдсан — огноогүй багцад ч жаазаар таньж цэвэрлэнэ');

/* ── 2026-10-22 (аудит №3): ЭЦЭГГҮЙ нэмэлт мөр — эцэг бүлэг нэр солигдсон («5 · Тохижилт» → «5 · Тохижилтын ажил»)
   үед `insertAdds` алгасах мөрийг `missingParents` яг таньна (батлагчийн `parentsCheck` ба зохиогчийн хаалт үүгээр). ── */
{
  const rows = [row('1', 'БАРИЛГА', true, 0), row('5', 'Тохижилтын ажил', true, 1), row('1', 'Хашаа', false, 2)];
  const orphan = add('5', 'Тохижилт', '2', 'Зам', -7, 1);
  const ok = add('5', 'Тохижилтын ажил', '3', 'Гэрэлтүүлэг', -8, 1);
  assert.deepEqual(missingParents(rows, [orphan, ok]).map((a) => a.oid), [-7], 'нэр солигдсон эцэгтэй мөр л эцэггүй');
  assert.equal(parentIdxOf(rows, orphan), -1);
  /* Бүлэг сонгож харьяалуулсны дараа (`useAjil.setAddParent`: № · нэр · СЕРВЕРИЙН индекс) эцэгтэй болно */
  const fixed = { ...orphan, parentNo: rows[1].no, parentWork: rows[1].work, parentIdx: 1 };
  assert.deepEqual(missingParents(rows, [fixed]), [], 'харьяалуулсан мөр эцэгтэй');
  /* Бүлэг БИШ мөр (ижил № · нэртэй ажил) эцэг болохгүй */
  assert.deepEqual(missingParents([row('5', 'Тохижилт', false, 1)], [orphan]).length, 1, 'ажлын мөр эцэг биш');
  assert.deepEqual(missingParents([], [orphan, ok]).length, 2, 'хоосон хуудсанд бүгд эцэггүй (дуудагч мөргүй үед тооцохгүй)');
}
console.log('✅ эцэггүй нэмэлт мөр таньна (missingParents)');

/* ── 2026-11-27 (аудит №21): «ажил нэмэх» батлалтын жаазны төлөвлөгөөт хувь — 2000–2100-гийн гаднах огноо → бүтэн сараар
   (гүйцэтгэлийн батлалт `hyanaltStore` · бөглөх хуудас `FillNew`-тэй нэг дүрэм). ── */
{
  const { readFileSync } = await import('node:fs');
  const L = readFileSync(new URL('./ajilApply.ts', import.meta.url), 'utf8');
  /* 2026-12-01 (C26): 4-р аргумент = ажлын одоогийн обьём */
  const want = 'planPctFromMonths(m, asOf, saneDate(s) != null && saneDate(e) != null ? { start: s, end: e } : null, row.vol)';
  assert.ok(L.includes(want), 'ajilApply: saneDate шүүлт алга');
  /* 2026-12-01 (C27): задаргаа уншигдаагүй бол чимээгүй шугаман дүрмээр бичихгүй */
  assert.ok(!/catch\s*\{\s*obPlan = null;?\s*\}/.test(L) && !L.includes('loadPkgPlan(pkg.key)'), 'ajilApply: задаргааны алдааг залгисан хэвээр');
  assert.ok(L.includes("obPlan = await (await import('./obPlanStrict')).loadPlanStrict(pkg.key);"), 'ajilApply: loadPlanStrict');
  assert.ok(!L.includes('planPctFromMonths(m, asOf, { start: row.start[b] ?? null, end: row.end[b] ?? null })'), 'ajilApply: шүүлтгүй дуудлага үлдсэн');
  const { planPctFromMonths } = await import('./huvaariObyem.ts');
  const { saneDate } = await import('./projectPlan.ts');
  const m = new Map([['2026-10', 10], ['2026-11', 10]]);
  const asOf = Date.UTC(2026, 10, 15);
  const s = Date.UTC(2026, 9, 1);
  const e = Date.UTC(1899, 11, 30); // Excel-ийн 0 сериал
  assert.equal(planPctFromMonths(m, asOf, { start: s, end: e }), null, 'шүүлтгүй — эхлэх > дуусах тул null (урьдын алдаа)');
  const got = planPctFromMonths(m, asOf, saneDate(s) != null && saneDate(e) != null ? { start: s, end: e } : null);
  assert.ok(got != null && Math.abs(got - 0.75) < 1e-9, `эвдэрсэн дуусах огноо → бүтэн сараар 0.75 (гарсан ${got})`);
}
console.log('✅ төлөвлөгөөт хувь — эвдэрсэн огноо бүтэн сараар (saneDate)');

console.log('ajilApply.check: OK');
