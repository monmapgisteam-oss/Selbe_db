/**
 * САНХҮҮЖИЛТИЙН ХҮСНЭГТ — 0–1 бутархай хувийн ХАДГАЛАХ зам (`parseFinanceShare`) (2026-10-21).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/finExcelLayout.check.mjs
 */
import assert from 'node:assert/strict';
import { parseFinanceShare } from '@/lib/finEdit';

let ok = 0;
const check = (label, cond) => { assert.ok(cond, '✗ ' + label); ok += 1; console.log('  ✓ ' + label); };

console.log('\n1. АМЬД УТГААР — 0–1 бутархай');
{
  check('хадгалах ÷100: «20» → 0.2 (амьд max 0.2-той нэг хэмжээс)', parseFinanceShare('20', 'esriFieldTypeDouble', 'Хувь') === 0.2);
  let rejected = false;
  try { parseFinanceShare('120', 'esriFieldTypeDouble', 'Хувь'); } catch { rejected = true; }
  check('хадгалах: 0–100-аас гадуур («120») татгалзана — 0.2 ба 20 холилдохгүй', rejected);
}

console.log(`\n✅ finExcelLayout.check: ${ok} шалгуур давлаа`);
