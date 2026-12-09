/**
 * НЭГТГЭЛИЙН ХҮСНЭГТИЙГ (187) ТОЛИЛОХ (2026-11-11) — цэвэр дүрмүүд.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/negtgelMirror.check.mjs
 *
 * Хамгаалж буй алдаа: 187 зөвхөн «Төсөл төлөвлөгөө биелэлт» уншигдаагүй үед бичигддэг байсан тул хоцордог байв. Толилохдоо
 * мөрийг objectid-аар биш код + нэрээр (давхардвал багц/дарааллаар) тааруулна; хоосноор дарж бичихгүй; хосгүй мөрийг хөндөхгүй.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mirrorUpdates, pairRows } from './negtgelMirror.ts';

const V = { act: null, planG: null, planGch: null, planGu: null, planNw: null, planPw: null, perfG: null, perfGch: null, perfGu: null, perfWk: null };
const row = (code, name, bagts, o = {}) => ({ ...V, code, name, bagts, w: null, p: null, budget: null, ...o });
const st = (oid, code, name, bagts, o = {}) => ({ ...V, oid, code, name, bagts, depth: 2, w: null, p: null, budget: null, ...o });

/* 1. код + нэр; давхардсан түлхүүрт дараалал хадгална; код солигдсон мөр нэр + багцаар */
{
  const rows = [row('1', 'ТЭЗҮ', ''), row('5.1', 'Барилга', 'Багц-1'), row('5.1', 'Барилга', 'Багц-2'), row('2.3.5.1', 'Дэд станц', 'Багц-9')];
  const stored = [st(10, '1', 'ТЭЗҮ', ''), st(11, '5.1', 'Барилга', '5/1'), st(12, '5.1', 'Барилга', '5/1'), st(13, '2.3.3.1', 'Дэд  станц', 'БАГЦ - 9'), st(14, '9.9', 'Хосгүй', '')];
  assert.deepEqual(pairRows(rows, stored), [0, 1, 2, 3]);
  const m = mirrorUpdates(rows, stored, null, 5);
  assert.deepEqual(m.only182, []);
  assert.deepEqual(m.only187, ['9.9 · Хосгүй']);
  assert.deepEqual(m.updates, [], '187-ийн кодыг хөндөхгүй (нөөц модны таарц)');
}

/* 2. давхардсан түлхүүрт багц таарвал багцаар (дараалал биш) */
{
  const rows = [row('5', 'Ажил', 'Багц-2'), row('5', 'Ажил', 'Багц-1')];
  const stored = [st(1, '5', 'Ажил', 'БАГЦ-1'), st(2, '5', 'Ажил', 'БАГЦ-2')];
  assert.deepEqual(pairRows(rows, stored), [1, 0]);
}

/* 3. зөвхөн зөрсөн талбар; 0–100 масштаб; хоосноор дарж бичихгүй; sys талбар */
{
  const rows = [row('1', 'А', '', { act: 0.5, planG: 0.25, w: 0.1, budget: 100, exStart: '2026-01-01', ctStart: null })];
  const stored = [st(7, '1', 'А', '', { act: 0.5, planG: 0.2, perfG: 0.9, w: 0.1, budget: 100, exStart: '', exEnd: '2026-02-02', ctStart: 123, sysAct: 0.4 })];
  const m = mirrorUpdates(rows, stored, null, 9);
  assert.deepEqual(m.updates, [{ objectid: 7, pln_ct: 25, ex_start: '2026-01-01', sys_guitsetgel: 50, sys_shinechilsen: 9 }]);
}

/* 4. зөрөөгүй бол бичихгүй; нийт мөр */
{
  const rows = [row('1', 'А', '', { act: 0.5 })];
  const stored = [st(7, '1', 'А', '', { act: 0.5, sysAct: 0.5 })];
  assert.deepEqual(mirrorUpdates(rows, stored, null, 1).updates, []);
  const root = { vals: { act: 0.3 }, stored: { ...V, oid: 1, code: '0', act: 0.4 } };
  assert.deepEqual(mirrorUpdates(rows, stored, root, 1).updates, [{ objectid: 1, act_pct: 30, sys_shinechilsen: 1 }]);
}

/* 5. холболт: зөвхөн БҮРЭН уншигдсан төлөвлөгөөгөөр, шидэхгүй */
{
  const src = readFileSync(new URL('./projectPlanSync.ts', import.meta.url), 'utf8');
  assert.match(src, /if \(!plan\.failed\.length\) await mirrorToNegtgel\(plan\);/);
  assert.match(src, /async function mirrorToNegtgel[\s\S]{0,700}catch \(err\)/);
}
console.log('negtgelMirror.check: OK');

/* 2026-11-23: бүтцийн толь — хосгүй ТТБ мөр нэмэгдэнэ, хосгүй 187 мөр устана; хэт олон хосгүй бол хөндөхгүй */
{
  const { mirrorStructure } = await import('./negtgelMirror.ts');
  const rows = Array.from({ length: 20 }, (_, i) => row(String(i + 1), `Ажил ${i + 1}`, ''));
  const stored = rows.slice(0, 19).map((r, i) => st(100 + i, r.code, r.name, '')).concat([st(200, '99', 'Хуучин', '')]);
  const s1 = mirrorStructure(rows, stored, 7);
  assert.equal(s1.blocked, false);
  assert.deepEqual(s1.adds.map((a) => a.wbs_id), ['20'], 'хосгүй ТТБ мөр нэмэгдэнэ');
  assert.equal(s1.adds[0].sys_shinechilsen, 7);
  assert.deepEqual(s1.deletes, [200], 'хосгүй 187 мөр устана');
  const s2 = mirrorStructure(rows, [st(1, 'x', 'y', ''), st(2, 'z', 'w', '')], 7);
  assert.equal(s2.blocked, true, 'бүтэц эвдэрсэн — хөндөхгүй');
  assert.deepEqual([s2.adds.length, s2.deletes.length], [0, 0]);
  console.log('✅ бүтцийн толь — нэмэх · устгах · хамгаалалт');
}

/* 2026-12-09 (08-7): автомат устгал — зөвхөн «Санхүүгийн бүртгэл засах» эрхтэй, цөөн мөр */
{
  const { autoDeletesAllowed, AUTO_DELETE_MAX } = await import('./negtgelMirror.ts');
  assert.equal(autoDeletesAllowed(0, false), true, 'устгах мөргүй — саадгүй');
  assert.equal(autoDeletesAllowed(1, false), false, 'эрхгүй сешн устгахгүй');
  assert.equal(autoDeletesAllowed(AUTO_DELETE_MAX, true), true);
  assert.equal(autoDeletesAllowed(AUTO_DELETE_MAX + 1, true), false, 'олон мөрийг автоматаар устгахгүй');
  console.log('✅ автомат устгалын хязгаар');
}
