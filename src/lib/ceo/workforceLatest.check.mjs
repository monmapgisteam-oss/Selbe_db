/**
 * ХАБЭА-гийн «ХАМГИЙН СҮҮЛИЙН МӨР» — огноо → EditDate → OID (сүлжээгүй).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/ceo/workforceLatest.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { latestLaborRow, groupDays, pastLaborRows, computeWorkforce, EDIT_DATE_FIELD, OID_FIELD } from './workforce.ts';
import { HABEA } from '../services.ts';

const F = HABEA.labor.fields;
const day = Date.UTC(2026, 8, 20, 4);
const r = (oid, at, edited, extra = {}) => ({ [OID_FIELD]: oid, [F.ognoo]: at, [EDIT_DATE_FIELD]: edited, ...extra });

{
  /* ижил өдөр: OID 255 нь ДАРАА нь засварлагдсан (EditDate их) — тэр ялна */
  const a = r(255, day, Date.UTC(2026, 8, 22));
  const b = r(256, day, Date.UTC(2026, 8, 21));
  assert.equal(latestLaborRow([b, a])?.[OID_FIELD], a[OID_FIELD], 'EditDate нь OID-оос ТҮРҮҮЛНЭ');
  assert.equal(latestLaborRow([a, b])?.[OID_FIELD], a[OID_FIELD], 'оролтын дарааллаас хамаарахгүй');
  /* EditDate тэнцүү/алга → OID */
  const c = r(300, day, null);
  const d = r(301, day, null);
  assert.equal(latestLaborRow([d, c])?.[OID_FIELD], d[OID_FIELD], 'EditDate алга бол OID их нь');
  /* огноо их нь бүхнээс түрүүлнэ */
  const e = r(10, day + 86_400_000, 1);
  assert.equal(latestLaborRow([a, b, e]), e);
  /* огноогүй (дуусаагүй маягт) сонгогдохгүй */
  assert.equal(latestLaborRow([r(999, null, Date.now())]), null);
  assert.equal(latestLaborRow([]), null);
  /* CEO самбарын өдрийн сонголттой ИЖИЛ мөр */
  const days = groupDays([b, a]);
  assert.equal(days[0].oid, 255, 'groupDays ба latestLaborRow нэг мөр сонгоно');
}

/* 2026-11-30 (аудит): ирээдүйн огноотой (буруу шивсэн) маягт «сүүлийн тайлан» болохгүй */
{
  const now = Date.UTC(2026, 8, 21, 4);
  const real = r(1, day, 1);
  const typo = r(2, Date.UTC(2027, 8, 20, 4), 2);
  const none = r(3, null, 3);
  assert.deepEqual(pastLaborRows([real, typo, none], now), [real, none], 'ирээдүйн өдөр хасагдана, огноогүй мөр хэвээр');
  assert.equal(latestLaborRow(pastLaborRows([real, typo], now)), real);
  assert.deepEqual(pastLaborRows([r(4, now + 3_600_000, 1)], now).length, 1, 'өнөөдрийн (УБ) хожуу цагийн маягт хасагдахгүй');
  assert.equal(computeWorkforce([real, typo], now).detail.latestKey, '2026-09-20', 'CEO карт бодит сүүлийн өдрөөр');
  const src = readFileSync(new URL('../reportData.ts', import.meta.url), 'utf8') + readFileSync(new URL('../gdash.ts', import.meta.url), 'utf8');
  assert.equal(src.split('pastLaborRows(').length - 1, 2, 'тайлан · дашбоардын ачаалагч хоёулаа ирээдүйн огноог шүүнэ');
}

/* reportData ЭНЭ туслахаар сонгодог ба EditDate-ийг татдаг (эх кодын тулгалт) */
{
  const src = readFileSync(new URL('../reportData.ts', import.meta.url), 'utf8');
  assert.ok(src.includes('const last = latestLaborRow(labor);'), 'reportData сүүлийн мөрийг latestLaborRow-оор сонгохгүй байна');
  assert.ok(/outFields: \[[\s\S]*?EDIT_DATE_FIELD,[\s\S]*?\]/.test(src), 'reportData EditDate татахгүй байна');
}

console.log('workforceLatest.check: OK');
