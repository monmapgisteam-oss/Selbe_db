/**
 * Сарын задаргааг бичигч замд унших — чимээгүй уналтгүй (2026-12-01, C27).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/obPlanStrict.check.mjs
 */
import assert from 'node:assert/strict';
import { PlanReadError, loadPlanSoft, loadPlanStrict, planReadErrorText } from './obPlanStrict.ts';

const plan = new Map([[7, new Map([['A', new Map([['2026-01', 100]])]])]]);
const warn = console.warn;
console.warn = () => {};

/* 1. эхний оролдлогоор уншигдвал — тоолохгүй, дахин оролдохгүй */
{
  let loads = 0, counts = 0;
  const got = await loadPlanStrict('b1', { load: async () => { loads += 1; return { plan }; }, count: async () => { counts += 1; return 5; }, waitMs: 0 });
  assert.equal(got, plan);
  assert.equal(loads, 1);
  assert.equal(counts, 0);
}
/* 2. нэг удаа унаад хоёр дахьд уншигдвал — задаргаа буцна */
{
  let loads = 0;
  const got = await loadPlanStrict('b1', { load: async () => { loads += 1; if (loads === 1) throw new Error('timeout'); return { plan }; }, count: async () => 5, waitMs: 0 });
  assert.equal(got, plan);
  assert.equal(loads, 2);
}
/* 3. хоёр удаа унасан, хүснэгт хоосон БИШ → зогсоно (хэрэглэгчийн үг үсгээр) */
{
  let loads = 0;
  await assert.rejects(
    loadPlanStrict('b1', { load: async () => { loads += 1; throw new Error('timeout'); }, count: async () => 12, waitMs: 0 }),
    (e) => e instanceof PlanReadError && e.message === planReadErrorText(),
  );
  assert.equal(loads, 2, 'яг нэг дахин оролдоно');
  assert.ok(planReadErrorText().includes('Сарын задаргаа уншигдсангүй — юу ч бичсэнгүй. Дахин оролдоно уу.'));
}
/* 4. хоёр удаа унасан, мөрийн тоо мэдэгдэхгүй (null / алдаа) → «хоосон» гэж ҮЗЭХГҮЙ, зогсоно */
await assert.rejects(loadPlanStrict('b1', { load: async () => { throw new Error('x'); }, count: async () => null, waitMs: 0 }), PlanReadError);
await assert.rejects(loadPlanStrict('b1', { load: async () => { throw new Error('x'); }, count: async () => { throw new Error('y'); }, waitMs: 0 }), PlanReadError);
/* 5. хоёр удаа унасан ч хүснэгт хоосон нь МЭДЭГДСЭН → задаргаагүй (null), шугаман дүрэм зөв */
assert.equal(await loadPlanStrict('b1', { load: async () => { throw new Error('x'); }, count: async () => 0, waitMs: 0 }), null);
console.log('✅ loadPlanStrict — нэг дахин оролдоно · уншигдахгүй бол зогсоно · хоосон хүснэгтэд л алгасна');

/* 6. харах зам — шидэхгүй, `failed` тэмдэглэнэ */
assert.deepEqual(await loadPlanSoft('b1', { load: async () => { throw new Error('x'); }, count: async () => 3, waitMs: 0 }), { plan: null, failed: true });
assert.deepEqual(await loadPlanSoft('b1', { load: async () => ({ plan }), count: async () => 3, waitMs: 0 }), { plan, failed: false });
assert.deepEqual(await loadPlanSoft('b1', { load: async () => { throw new Error('x'); }, count: async () => 0, waitMs: 0 }), { plan: null, failed: false });
console.log('✅ loadPlanSoft — уншигдаагүйг ил тэмдэглэнэ');

console.warn = warn;
console.log('obPlanStrict.check: OK');
