/**
 * MILESTONE-ИЙН ЦЭВЭР ТООЦОО (2026-12-08): таамаг огноо (FS / SS + хоног), хоцролт, багц хоорондын хүлээгдэх огноо.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/milestone.check.mjs
 */
import assert from 'node:assert/strict';
import { msCheck, msDelay, msExpected, msForecast, msFromOthers, msLagOf, msState, msTypeOf, msValues } from './milestone.ts';

const D = (s) => Date.parse(`${s}T00:00:00Z`);

assert.equal(msTypeOf('fs'), 'FS');
assert.equal(msTypeOf(' SS '), 'SS');
assert.equal(msTypeOf('FF'), null, 'зөвхөн FS, SS');
assert.equal(msTypeOf(null), null);
assert.equal(msLagOf(null), 0, 'хоосон хоног = 0');
assert.equal(msLagOf('10'), 10);
assert.equal(msLagOf(-3), null, 'хасах хоног хориотой');
assert.equal(msLagOf(1.5), null);
assert.equal(msLagOf(99999), null);

/* Таамаг огноо */
assert.equal(msForecast(D('2026-01-10'), D('2026-03-31'), 'FS', 0), D('2026-03-31'), 'FS = дуусах огноо');
assert.equal(msForecast(D('2026-01-10'), D('2026-03-31'), 'FS', 10), D('2026-04-10'), 'FS + 10 хоног');
assert.equal(msForecast(D('2026-01-10'), D('2026-03-31'), 'SS', 5), D('2026-01-15'), 'SS = эхлэх огноо + 5');
assert.equal(msForecast(null, D('2026-03-31'), 'SS', 0), null, 'суурь огноо хоосон бол бодогдохгүй');
assert.equal(msForecast(D('2026-01-10'), null, 'FS', 0), null);
assert.equal(msForecast(0, D('2026-03-31') + 15 * 3600_000, 'FS', 0), D('2026-03-31'), 'цагийн хэсэг тасарна');

/* Хоцролт — PPT-ийн жишээ: таамаг 04-20, хяналт 03-31 → +20; таамаг 06-20, хяналт 06-30 → −10 */
assert.equal(msDelay(D('2027-04-20'), D('2027-03-31')), 20);
assert.equal(msDelay(D('2027-06-20'), D('2027-06-30')), -10);
assert.equal(msDelay(D('2027-08-25'), D('2027-08-25')), 0);
assert.equal(msDelay(null, D('2027-08-25')), null, 'хоосон бол 0 биш');
assert.equal(msDelay(D('2027-08-25'), null), null);
assert.equal(msState(20), 'late');
assert.equal(msState(-10), 'early');
assert.equal(msState(0), 'ontime');
assert.equal(msState(null), 'unknown');

/* Багц хооронд — PPT-ийн жишээ: Багц 1 таамаг 05-20; Багц 2 өөрийн 05-10, FS +10 → хүлээгдэх 05-30, хяналт 05-15 → +15 */
const exp = msExpected(D('2027-05-10'), D('2027-05-20'), 10);
assert.equal(exp, D('2027-05-30'));
assert.equal(msDelay(exp, D('2027-05-15')), 15);
assert.equal(msFromOthers(D('2027-05-10'), D('2027-05-20'), 10), 20, 'өөрөө 05-10-нд амжих байсан — 20 хоног нь өмнөх багцаас');
assert.equal(msExpected(D('2027-06-30'), D('2027-05-20'), 10), D('2027-06-30'), 'өөрийн таамаг хожуу бол өөрийнх');
assert.equal(msFromOthers(D('2027-06-30'), D('2027-05-20'), 10), 0);
assert.equal(msExpected(null, D('2027-05-20'), 10), D('2027-05-30'));
assert.equal(msExpected(D('2027-05-10'), null, 10), D('2027-05-10'));
assert.equal(msExpected(null, null, 10), null);
assert.equal(msFromOthers(null, D('2027-05-20'), 10), null);

/* Оролтын шалгалт */
assert.deepEqual(msCheck({ name: 'Каркас дууссан', type: 'FS', lag: 0 }), []);
assert.deepEqual(msCheck({ name: '  ', type: 'FF', lag: -1 }), ['name-empty', 'type-bad', 'lag-bad']);
assert.deepEqual(msCheck({ name: 'x'.repeat(256), type: 'SS', lag: 3 }), ['name-long']);

/* Өгөгдөлд бичих утгууд */
assert.deepEqual(
  msValues({ name: ' Каркас дууссан ', control: D('2027-03-31'), type: 'FS', lag: 0 }, D('2027-02-22'), D('2027-04-20')),
  { name: 'Каркас дууссан', ctl: D('2027-03-31'), type: 'FS', lag: 0, date: D('2027-04-20'), delay: 20 },
);
assert.deepEqual(
  msValues({ name: 'Эхлэл', control: null, type: 'SS', lag: 2 }, D('2027-02-22'), null),
  { name: 'Эхлэл', ctl: null, type: 'SS', lag: 2, date: D('2027-02-24'), delay: null },
  'хяналтын огноогүй бол хоцролт хоосон',
);
assert.deepEqual(msValues(null, 1, 2), { name: null, ctl: null, type: null, lag: null, date: null, delay: null }, 'milestone-гүй — бүх нүд хоосон');
assert.deepEqual(msValues({ name: '', control: 5, type: 'FS', lag: 1 }, 1, 2).name, null);

console.log('milestone.check: OK');
