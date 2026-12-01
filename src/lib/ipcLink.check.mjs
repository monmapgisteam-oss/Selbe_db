/**
 * IPC ↔ ГҮЙЦЭТГЭЛИЙН ХОЛБООСЫН ШАЛГУУР — цэвэр функц, сүлжээгүй.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/ipcLink.check.mjs
 *
 * Хамгаалж буй БОДИТ алдаанууд:
 *   1. `null` → `0` ДАРАГДАХ. Түүхэн 22 IPC-д архив БАЙХГҮЙ (төлбөр
 *      2026-03…08, архив 2026-09-03-аас). Тэдгээрт `0` бичвэл «зөрүү 0 =
 *      төгс таарсан» гэсэн ХУДАЛ мэдэгдэл болно.
 *   2. БҮЛГИЙН МӨР ДАХИН ТООЛОГДОХ — хүүхдүүд нь хоёр дахин орно.
 */
import assert from 'node:assert/strict';
import { snapshotOf } from './ipcLink.ts';

/* ══ 1. snapshotOf — навч мөрөөр, нэгж өртөггүйг ялгаж ══ */
{
  const s = snapshotOf([
    { unit: 100, obyem: [2, 3] },        // 5 × 100 = 500
    { unit: 10, obyem: [1, null] },      // 1 × 10  =  10
  ], '2026-09-03');
  assert.equal(s.obyem, 6, 'обьём нийлбэр');
  assert.equal(s.une, 510, 'мөнгөн дүн');
  assert.equal(s.day, '2026-09-03');
}
{
  const leaves = [{ unit: 100, obyem: [2] }, { unit: 100, obyem: [3] }];
  const withGroup = [{ group: true, unit: 100, obyem: [5] }, ...leaves];
  assert.equal(snapshotOf(leaves, 'd').une, 500);
  assert.equal(snapshotOf(withGroup, 'd').une, 500, '⚠️ 1000 БИШ — бүлэг тоологдохгүй');
}
{
  const s = snapshotOf([{ unit: 100, obyem: [null, null] }], 'd');
  assert.equal(s.obyem, null, '⚠️ 0 БИШ — бөглөгдөөгүй');
  assert.equal(s.une, null, '⚠️ 0 БИШ');
  /* ЖИНХЭНЭ тэг бөглөлт нь `null` БИШ — `null ≠ 0` дүрмийн НӨГӨӨ ТАЛ */
  const z = snapshotOf([{ unit: 100, obyem: [0] }], 'd');
  assert.equal(z.obyem, 0, 'жинхэнэ 0 бөглөлт хадгалагдана');
  assert.equal(z.une, 0);
}
{
  /* Нэгж өртөггүй мөр — обьёмд ОРНО, мөнгөнд ОРОХГҮЙ */
  const s = snapshotOf([{ unit: null, obyem: [7] }, { unit: 2, obyem: [3] }], 'd');
  assert.equal(s.obyem, 10, 'обьёмд орсон');
  assert.equal(s.une, 6, '⚠️ нэгж өртөггүй мөр мөнгөнд ОРОХГҮЙ');
  /* БҮГД нэгж өртөггүй бол мөнгө `null` */
  assert.equal(snapshotOf([{ unit: null, obyem: [7] }], 'd').une, null);
}

console.log('ipcLink.check ✓');
