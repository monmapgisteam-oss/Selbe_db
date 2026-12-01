/**
 * IPC БАРИМТ — `ipcDoc.ts`-ийн багцын код (2026-09-29).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/ipcDoc.check.mjs
 */
import assert from 'node:assert/strict';
import { pkgCodeOf } from './ipcDoc.ts';

assert.equal(pkgCodeOf('Багц 3.2'), 'P0302');
assert.equal(pkgCodeOf('Багц 1'), 'P0100');
assert.equal(pkgCodeOf('Багц 4-1'), 'P0401');
console.log('✅ туслахууд — багцын код');

console.log('\nipcDoc.check: ok');
