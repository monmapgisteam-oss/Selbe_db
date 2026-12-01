/**
 * «EXCEL ТАТАХ»-ЫН ХҮСНЭГТ — `obyemExport.obyemExportRows` (2026-12-01).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/modules/huvaari/obyemExport.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { obyemExportRows, resHead } = await import('./obyemExport.ts');

const MK = ['2026-04', '2026-05', '2026-06'];
const item = {
  no: '1.1', des: 101, work: 'Суурь', blok: '5/1', start: '2026-04-10', end: '2026-06-20', days: 72, vol: 100,
  months: new Map([['2026-04', 30], ['2026-05', 50], ['2026-06', 20]]),
  res: new Map([['2026-04', { hun: 12, mashin: 2 }], ['2026-06', { hun: 8, mashin: null }]]),
};

assert.equal(resHead('hun', '2026-04'), 'Хүн хүч 2026-04');
assert.equal(resHead('mashin', '2026-04'), 'Машин механизм 2026-04');

/* Төлөвлөгөөний хуваарь — сар бүрд обьём, хүн хүч, машин механизмын тусдаа багана (нэг нүдэнд нэг утга) */
const a = obyemExportRows([item], MK, true, 'Ноорог');
assert.equal(a.headRows, 2, 'тэмдэглэлийн мөр + толгой');
assert.equal(a.rows[0][0].v, 'Ноорог');
assert.deepEqual(a.rows[1].map((c) => c.v), ['№', 'Код', 'Ажил', 'Блок', 'Эхлэх', 'Дуусах', 'Хоног', 'Обьём', ...MK,
  ...MK.map((k) => `Хүн хүч ${k}`), ...MK.map((k) => `Машин механизм ${k}`)]);
assert.deepEqual(a.rows[2], ['1.1', 101, 'Суурь', '5/1', '2026-04-10', '2026-06-20', 72, 100, 30, 50, 20, 12, null, 8, 2, null, null]);

/* Гэрээний хуваарь — нөөцийн багана гарахгүй; тэмдэглэлгүй бол нэг толгойн мөр */
const b = obyemExportRows([], MK, false);
assert.equal(b.headRows, 1);
assert.equal(b.rows[0].length, 11);

/* 2026-12-01 (хэрэглэгч: «зөвхөн оруулахыг авах»): Excel-ээс оруулах товч, уншигч байхгүй */
const H = readFileSync(new URL('../Huvaari.tsx', import.meta.url), 'utf8');
assert.ok(!H.includes('Excel-ээс оруулах') && !H.includes('importObyem') && !H.includes('type="file"'), 'Excel-ээс оруулах товч авагдсан');
assert.ok(H.includes("{tr('Excel татах')}"), '«Excel татах» товч хэвээр');

console.log('✅ obyemExport.check: OK');
