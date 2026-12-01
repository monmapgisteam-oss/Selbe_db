/**
 * БАГЦ ХООРОНД ХУУЛАХ — УРЬДЧИЛСАН ТООЛОЛ (2026-12-01, U8), цэвэр логикийн шалгуур.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/modules/huvaari/copyPkg.check.mjs
 *
 *   1. `copyUnitItems` таарсан бүлгийн тоо, дарагдах ажлын тоо, таараагүй бүлгийн НЭРСИЙГ буцаана (`miss` = нэрсийн тоо).
 *   2. Нэрээр таарсан ч сонгосон блокт эх бүлэг огноогүй бол `noDate`-д — «таарна» тоонд орохгүй.
 *   3. `shiftOk` — −9999…9999 бүхэл тоо.
 *   4. Цонх: `onCheck` өгсөн үед урьдчилсан тоололгүйгээр «Хуулах» идэвхжихгүй; буруу хоногийн шалтгаан бичигдэнэ.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { copyUnitItems, shiftOk } = await import('./copyPkg.ts');

const row = (i, depth, group, o = {}) => ({
  i, oid: 100 + i, no: String(i), des: i + 1, deps: [], work: `w${i}`, depth, group, vol: null, spans: [null, null], ...o,
});
const D = (s) => Date.parse(`${s}T00:00:00Z`);
const sp = (a, z) => ({ start: D(a), end: D(z) });

/* Эх: Суурь (5/1 ба 5/2-т огноотой), Рам (зөвхөн 5/1-д огноотой) */
const src = [
  row(0, 0, true, { work: 'Б' }), row(1, 1, true, { work: 'Б1' }),
  row(2, 2, true, { work: 'Суурь' }),
  row(3, 3, false, { spans: [sp('2026-04-01', '2026-04-30'), sp('2026-05-01', '2026-05-31')] }),
  row(4, 2, true, { work: 'Рам' }),
  row(5, 3, false, { spans: [sp('2026-06-01', '2026-06-30'), null] }),
];
/* Зорилт: Суурь (2 ажил), Рам (1 ажил), Дээвэр (эх багцад алга), Шал (эх багцад алга) */
const tgt = [
  row(0, 0, true, { work: 'Б' }), row(1, 1, true, { work: 'Б1' }),
  row(2, 2, true, { work: 'Суурь' }), row(3, 3, false), row(4, 3, false),
  row(5, 2, true, { work: 'Рам' }), row(6, 3, false),
  row(7, 2, true, { work: 'Дээвэр' }), row(8, 3, false),
  row(9, 2, true, { work: 'Шал' }),
];
const money = () => 1;

/* ── 1. бүх блок ── */
{
  const r = copyUnitItems(tgt, ['5/1', '5/2'], [0, 1], src, ['5/1', '5/2'], money, 0);
  assert.equal(r.groups, 2, 'Суурь ба Рам таарна');
  assert.equal(r.works, 3, 'Суурь 2 + Рам 1 ажил дарагдана');
  assert.deepEqual(r.missNames, ['7 Дээвэр', '9 Шал'], 'таараагүй бүлгийн нэрс');
  assert.equal(r.miss, 2, '`miss` = нэрсийн тоо (урьдын гэрээ хэвээр)');
  assert.deepEqual(r.noDate, []);
  assert.equal(new Set(r.items.map((x) => x.oid)).size, r.groups, '`groups` = `items`-ийн ялгаатай бүлгийн тоо');
}
/* ── 2. зөвхөн 5/2: Рам эх багцад 5/2-т огноогүй → хөндөгдөхгүй ── */
{
  const r = copyUnitItems(tgt, ['5/1', '5/2'], [1], src, ['5/1', '5/2'], money, 0);
  assert.equal(r.groups, 1);
  assert.equal(r.works, 2);
  assert.deepEqual(r.noDate, ['5 Рам'], 'нэрээр таарсан ч блокт огноогүй');
  assert.deepEqual(r.missNames, ['7 Дээвэр', '9 Шал']);
  assert.ok(r.items.every((x) => x.oid === 102), 'зөвхөн Суурь');
}
/* ── нэг ч бүлэг таараагүй ── */
{
  const r = copyUnitItems([row(0, 2, true, { work: 'өөр' })], ['5/1'], [0], src, ['5/1', '5/2'], money);
  assert.deepEqual([r.groups, r.works, r.items.length, r.miss], [0, 0, 0, 1]);
}
console.log('✅ урьдчилсан тоолол — таарах бүлэг · дарагдах ажил · таараагүй нэрс');

/* ── 3. шилжүүлэх хоног ── */
for (const s of ['0', '-30', ' 9999 ', '-9999']) assert.ok(shiftOk(s), `«${s}» зөв`);
for (const s of ['', '-', '1.5', '10000', '1e3', 'abc', '--1']) assert.ok(!shiftOk(s), `«${s}» буруу`);
console.log('✅ шилжүүлэх хоног — −9999…9999 бүхэл тоо');

/* ── 4. цонхны эх код ── */
{
  const ui = readFileSync(new URL('./CopyFromPkg.tsx', import.meta.url), 'utf8');
  assert.match(ui, /onCheck\?:/, '`onCheck` — сонголттой (дуудагч холбогдоогүй үед ч эмхэтгэгдэнэ)');
  assert.match(ui, /!onCheck \|\| \(!!pv && pv\.groups > 0\)/, 'тоолол гараагүй / 0 бүлэг таарсан үед «Хуулах» идэвхгүй');
  assert.match(ui, /pv\.missNames/, 'таараагүй бүлгийн нэрс үзүүлнэ');
  assert.match(ui, /−9999…9999/, 'буруу хоногийн шалтгаан бичигдэнэ');
  assert.ok(!/askConfirm|window\.confirm/.test(ui), 'тусдаа баталгаажуулах цонхгүй — тоолол цонхон дотроо');
}
console.log('✅ цонх — урьдчилсан тоололгүйгээр хуулахгүй');
