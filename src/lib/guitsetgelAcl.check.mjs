/**
 * УРСГАЛЫН ЭРХИЙН ЛОГИК ШАЛГУУР — offline (ArcGIS-гүй орчинд ажиллана).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/guitsetgelAcl.check.mjs
 *
 * Хамгаалж буй алдаанууд (2026-08-29-ний аудитаар илэрсэн):
 *   1. Шатыг үүргээс (`ROLE_STAGE[role]`) гаргадаг байсан тул `beginner`/`tolovlolt`
 *      томилогдсон хүн (selbe_et, панелаас нэмсэн бүх аккаунт) хуудсаа хардаггүй байв.
 *   2. Хоосон `bagts` «бүх багц» болдог (fail-open) байв.
 *   3. Давхар `__flow__:` мөрд эхнийх нь уншигдаж, бичилттэй зөрдөг байв.
 *   4. Урсгалын бус хатуу үүрэгтэй хүнийг хасахад админы нэмсэн харагдац устдаг байв.
 *   5. Устгагдсан аккаунтын хуучин томилгоог хасахад tombstone арилж, дахин нэвтэрдэг байв.
 *   6. Хасаад шууд дахин нэмэхэд хойшилсон revoke шинэ grant-ыг дардаг байв.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

/* ── window/localStorage shim — permissions.ts 'use client' ── */
const mem = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = () => true;

mem.set('selbe-guitsetgel-acl-v1', JSON.stringify([
  { user: 'offline_hack', stage: 'director', bagts: ['*'] },
  { user: 'inj_offline', stage: 'director', bagts: ['*'] },
]));

const {
  ALL_BAGTS, bagtsFor, bagtsScope, _syncRemoteAssigns, resolveFlowStage,
  setAssign, removeAssign, stageOfUser, stagesOfUser, listAssigns, isViewOnly, setViewOnly,
} = await import('@/lib/guitsetgelAcl.ts');
const P = await import('@/lib/permissions.ts');
const { ROLE_BY_USER } = await import('@/lib/services.ts');
const { roleAccess } = await import('@/lib/roleTypes.ts');
const superName = Object.entries(ROLE_BY_USER).find(([, x]) => x === 'super')[0];

/* ══════════ 0. REMOTE АЧААЛАГДААГҮЙ → localStorage ҮЛ ТООЦНО (2026-09-21) ══════════
 */
assert.equal(stageOfUser('offline_hack'), null, 'remote-гүй сешнд локал томилгоо ХҮЧИНГҮЙ');
assert.deepEqual(bagtsFor('offline_hack', 'director'), []);
assert.deepEqual(bagtsScope('inj_offline'), []);
assert.equal(listAssigns().length, 0, 'жагсаалт ч хоосон');
{
  const f = resolveFlowStage('inj_offline', 'injener');
  assert.equal(f.stage, 'engineer', 'хатуу үүргийн default шат');
  assert.equal(f.canReview, false, 'локал «director» мөрөөр шийдвэрлэх эрх авч болохгүй');
  assert.deepEqual(f.scope, []);
}
/* remote ачаалагдмагц — урьдын зан төлөв (remote = үнэн, локал мөр дарагдана) */
_syncRemoteAssigns([{ user: 'inj_offline', stage: 'engineer', bagts: ['Багц 1'] }]);
assert.equal(stageOfUser('inj_offline'), 'engineer');
assert.equal(stageOfUser('offline_hack'), null, 'remote-д байхгүй локал мөр амилахгүй');
console.log('✅ remote-гүй сешнд localStorage-ийн томилгоо үл тооцно');

/* ── 1. Томилгоогүй → ЮУ Ч ХАРАХГҮЙ (fail-closed) ── */
_syncRemoteAssigns([]);
assert.deepEqual(bagtsFor('injener_a', 'engineer'), [], 'томилгоогүй = хоосон');
assert.deepEqual(bagtsScope('injener_a'), [], 'бүх шатанд ч хоосон');
assert.deepEqual(bagtsFor(null, 'engineer'), [], 'нэргүй = хоосон');
console.log('✅ томилгоогүй → нэг ч багц нээгдэхгүй');

/* ── 2. Тодорхой багц → зөвхөн тэр ── */
_syncRemoteAssigns([{ user: 'injener_a', stage: 'engineer', bagts: ['Багц 2'] }]);
assert.deepEqual(bagtsFor('injener_a', 'engineer'), ['Багц 2']);
assert.deepEqual(bagtsFor('injener_a', 'manager'), [], 'өөр шат хоосон');
assert.deepEqual(bagtsScope('injener_a'), ['Багц 2'], 'нэгдсэн хүрээ');
console.log('✅ заасан багц → зөвхөн тэр');

/* ── 3. «Бүх багц» → хязгааргүй ── */
_syncRemoteAssigns([{ user: 'menejer_b', stage: 'manager', bagts: [ALL_BAGTS] }]);
assert.equal(bagtsFor('menejer_b', 'manager'), null, 'ALL = хязгааргүй');
assert.equal(bagtsScope('menejer_b'), null, 'нэгдсэн хүрээ ч хязгааргүй');
console.log('✅ «Бүх багц» → хязгааргүй');

/* ── 4. Хоосон bagts → fail-closed (урьд нь «бүх багц» байв) ── */
_syncRemoteAssigns([{ user: 'x', stage: 'engineer', bagts: [] }]);
assert.deepEqual(bagtsFor('x', 'engineer'), [], 'хоосон = нэг ч багц биш');
assert.deepEqual(bagtsScope('x'), []);
assert.equal(stageOfUser('x'), 'engineer', 'томилгоо нь панелд харагдана (админ засна)');
console.log('✅ хоосон багц → fail-closed');

/* ── 5. Давхар мөр: ИЖИЛ (аккаунт, шат) → СҮҮЛИЙНХ ялна; ӨӨР шат → хоёулаа үлдэнэ (2026-11-30: нэг аккаунт олон шатанд) ── */
_syncRemoteAssigns([
  { user: 'hosloson', stage: 'director', bagts: ['Багц 1'] },
  { user: 'hosloson', stage: 'director', bagts: ['Багц 3.3'] },
]);
assert.equal(stageOfUser('hosloson'), 'director');
assert.deepEqual(bagtsScope('hosloson'), ['Багц 3.3'], 'ижил шатны давхар мөрд сүүлийнх (их OID) ялна');
assert.equal(listAssigns().filter((a) => a.user === 'hosloson').length, 1, 'ижил шатанд нэг л мөр үлдэнэ');
_syncRemoteAssigns([
  { user: 'hosloson', stage: 'director', bagts: ['Багц 3.3'] },
  { user: ' HOSLOSON ', stage: 'company', bagts: ['Багц 1'] },
  { user: 'hosloson', stage: 'company', bagts: ['Багц 2'] },
]);
assert.deepEqual(stagesOfUser('hosloson'), ['company', 'director'], 'өөр шатны мөрүүд хоёулаа үлдэнэ (STAGE_ORDER дарааллаар)');
assert.equal(stageOfUser('hosloson'), 'company', 'stageOfUser = эхний шат (STAGE_ORDER)');
assert.deepEqual(bagtsFor('hosloson', 'company'), ['Багц 2'], 'ижил (аккаунт, шат) давхар — сүүлийнх, нэр жижиг үсгээр');
assert.deepEqual(bagtsFor('hosloson', 'director'), ['Багц 3.3']);
assert.equal(listAssigns().filter((a) => a.user === 'hosloson').length, 2, 'шат бүрд нэг мөр');
console.log('✅ давхар мөр → ижил шатанд сүүлийнх, өөр шат хоёулаа');

/* ── 6. resolveFlowStage — ШАТ = ТОМИЛГОО, үүрэг биш ── */
_syncRemoteAssigns([
  { user: 'selbe_et', stage: 'company', bagts: [ALL_BAGTS] },
  { user: 'x', stage: 'engineer', bagts: ['Багц 2'] },
]);
let r = resolveFlowStage('selbe_et', 'beginner');
assert.equal(r.stage, 'company', 'beginner ч томилогдсон шатаа авна (2026-08-29 алдаа)');
assert.equal(r.canReview, true);
assert.equal(r.canPick, false);
assert.equal(r.scope, null);
r = resolveFlowStage('x', 'tolovlolt'); // панелаас нэмсэн аккаунт — tolovlolt
assert.equal(r.stage, 'engineer');
assert.deepEqual(r.scope, ['Багц 2']);
assert.equal(r.canReview, true);
assert.equal(resolveFlowStage('x', 'menejer').stage, 'engineer', 'үүрэг зөрсөн ч томилгоо ялна');
r = resolveFlowStage('x', 'super'); // панелийн «Супер» preset — хатуу биш → томилгоо
assert.equal(r.canPick, false, 'override-super сонгогчгүй');
assert.equal(r.stage, 'engineer');
r = resolveFlowStage('inj_offline', 'injener'); // урсгалын үүрэг, томилгоогүй
assert.equal(r.stage, 'engineer');
assert.equal(r.canReview, false, 'томилгоогүй → зөвхөн харна');
assert.deepEqual(r.scope, []);
r = resolveFlowStage('huniigui', null);
assert.equal(r.stage, null);
assert.equal(r.canReview, false);
assert.deepEqual(r.scope, []);
/* 2026-11-20 (хэрэглэгчийн шийдвэр «админ зөвхөн эрх удирдана»): томилгоогүй super — шийдвэр гаргахгүй, сонгогчгүй */
r = resolveFlowStage(superName, 'super');
assert.equal(r.canPick, false, 'хатуу super сонгогчгүй');
assert.equal(r.canReview, false, 'томилгоогүй super шийдвэр гаргахгүй');
assert.deepEqual(r.scope, []);
assert.equal(r.stage, null);
assert.equal(resolveFlowStage(superName, 'super', 'director').stage, null, 'super шат сонгож тойрохгүй');
r = resolveFlowStage(null, null, null, true); // дев — нэвтрэлт унтраалттай
assert.equal(r.canPick, true);
assert.equal(r.scope, null);
{
  const RL = await import('./services/roles.ts');
  RL._setTableSupers(['tsup_flow']);
  _syncRemoteAssigns([{ user: 'tsup_flow', stage: 'director', bagts: ['Багц 2'] }]);
  r = resolveFlowStage('tsup_flow', 'super');
  assert.equal(r.stage, 'director', 'super — өөрийн томилгооны шат');
  assert.equal(r.canReview, true, 'томилогдсон super тэр шатанд шийдвэр гаргана');
  assert.equal(r.canPick, false);
  assert.deepEqual(r.scope, ['Багц 2'], 'super — өөрийн багц л (аврах эрхгүй)');
  assert.equal(resolveFlowStage('tsup_flow', 'super', 'manager').stage, 'director', 'super өөр шат сонгож чадахгүй');
  RL._setTableSupers(null);
  _syncRemoteAssigns([{ user: 'zah_flow', stage: 'engineer', bagts: ['Багц 2'] }]);
  r = resolveFlowStage('zah_flow', 'zahiral');
  assert.equal(r.canReview, false, 'захирал шийдвэр гаргахгүй (санамсаргүй томилгоотой ч)');
  assert.equal(r.canPick, false, 'захиралд super-ийн сонгогч (bypass) олгохгүй');
  assert.equal(r.viewAll, true);
  assert.equal(r.scope, null, 'бүх багцыг харна');
  assert.equal(r.stage, 'chief');
  assert.equal(resolveFlowStage('zah_flow', 'zahiral', 'manager').stage, 'manager', 'шат сонгож харна');
  assert.equal(resolveFlowStage('zah_none', 'zahiral').canReview, false);
}
/* дараа ирсэн томилгоо шууд үйлчилнэ — кэшлэхгүй */
_syncRemoteAssigns([]);
assert.equal(resolveFlowStage('late', 'beginner').stage, null);
_syncRemoteAssigns([{ user: 'late', stage: 'director', bagts: [ALL_BAGTS] }]);
assert.equal(resolveFlowStage('late', 'beginner').stage, 'director');
console.log('✅ resolveFlowStage — шат томилгооноос');

/* ── 7. setAssign → grant: урсгалын бус үүрэг ХЭВЭЭР, guitsetgel НЭМЭГДЭНЭ ── */
P._markRemoteLoaded();
_syncRemoteAssigns([]);
let w = setAssign('selbe_redesign', 'company', [ALL_BAGTS]); // хатуу tolovlolt: views ['plan']
assert.equal(w.ok, true);
assert.equal(await w.sync, false, 'ArcGIS-гүй орчинд remote бичилт унана (алдаа биш)');
assert.equal(await w.granted, false, 'эрхийн remote бичилт ч унана — локал хүчинтэй');
assert.equal(stageOfUser('selbe_redesign'), 'company');
assert.equal(P.roleOf('selbe_redesign'), 'tolovlolt', '⚠️ урсгалын бус үүрэг хадгалагдана');
assert.deepEqual(P.resolveBaseAccess('selbe_redesign').views, ['plan', 'guitsetgel']);
assert.equal(resolveFlowStage('selbe_redesign', P.roleOf('selbe_redesign')).stage, 'company');
console.log('✅ томилохдоо үүрэг хэвээр, харагдац нэмэгдэнэ');

/* ── 8. Нэг аккаунт ОЛОН шат (2026-11-30): engineer + manager — шилжихгүй, хоёулаа үлдэнэ ── */
w = setAssign('inj_move', 'engineer', ['Багц 1']); await w.sync;
w = setAssign('inj_move', 'manager', ['Багц 2']); await w.sync;
assert.deepEqual(listAssigns().filter((a) => a.user === 'inj_move').map((a) => a.stage).sort(), ['engineer', 'manager'],
  'өөр шатанд нэмэхэд хуучин шат хэвээр (шилжүүлэхгүй)');
assert.deepEqual(stagesOfUser('inj_move'), ['engineer', 'manager']);
assert.equal(stageOfUser('inj_move'), 'engineer', 'stageOfUser = эхний шат');
assert.deepEqual(bagtsFor('inj_move', 'engineer'), ['Багц 1'], 'шат бүр өөрийн багцтай');
assert.deepEqual(bagtsFor('inj_move', 'manager'), ['Багц 2']);
assert.deepEqual(new Set(bagtsScope('inj_move')), new Set(['Багц 1', 'Багц 2']), 'нэгдсэн хүрээ');
assert.equal(P.roleOf('inj_move'), 'injener', 'урсгалын үүрэг ЭХНИЙ шатаа дагана');
assert.ok(P.resolveBaseAccess('inj_move').views.includes('guitsetgel'));
/* ижил шатанд дахин томилох — багц солигдоно, бусад шат хэвээр */
w = setAssign('inj_move', 'manager', ['Багц 3.1'], false); await w.sync;
assert.deepEqual(bagtsFor('inj_move', 'manager'), ['Багц 3.1']);
assert.deepEqual(bagtsFor('inj_move', 'engineer'), ['Багц 1'], 'ижил шатны багц солиход өөр шат хөндөгдөв');
assert.equal(listAssigns().filter((a) => a.user === 'inj_move').length, 2, 'давхар мөр үүсэхгүй');
/* нэг шатнаас хасах — нөгөө нь ҮЛДЭНЭ, эрх буцаагдахгүй */
let rm0 = removeAssign('inj_move', 'engineer'); await rm0.sync;
assert.deepEqual(stagesOfUser('inj_move'), ['manager'], 'нэг шатнаас хасахад нөгөө шат алга болов');
assert.deepEqual(bagtsFor('inj_move', 'manager'), ['Багц 3.1']);
assert.deepEqual(bagtsFor('inj_move', 'engineer'), []);
assert.ok(P.resolveBaseAccess('inj_move').views.includes('guitsetgel'), 'шат үлдсэн ч «Гүйцэтгэл» харагдац буцаагдав');
assert.equal(P.roleOf('inj_move'), 'menejer', 'автомат үүрэг үлдсэн шатаа дагана');
/* сүүлийн шатнаас хасах — эрх буцаагдана */
rm0 = removeAssign('inj_move', 'manager'); await rm0.sync;
assert.deepEqual(stagesOfUser('inj_move'), []);
assert.equal(stageOfUser('inj_move'), null);
assert.ok(!(P.resolveBaseAccess('inj_move')?.views ?? []).includes('guitsetgel'), 'сүүлийн шатнаас хасахад эрх буцаагдах ёстой');
console.log('✅ нэг аккаунт олон шат — нэмэх · багц шат бүрд · нэг шатнаас хасах');

/* ── 9. Хатуу super томилогдохгүй; хоосон багц татгалзана ── */
assert.equal(setAssign(superName, 'company', [ALL_BAGTS]).ok, false, 'super томилгооноос үл хамаарна');
assert.equal(setAssign('x', 'company', []).ok, false, 'хоосон багц');
console.log('✅ super / хоосон багц татгалзана');

/* ── 10. Хасах: урсгалын бус хатуу үүрэг — админы нэмсэн харагдац ХЭВЭЭР ── */
await P.setUser('selbe_et', { views: ['plan', 'finance', 'guitsetgel'], docs: true }, 'beginner');
w = setAssign('selbe_et', 'company', [ALL_BAGTS]); await w.sync;
let rm = removeAssign('selbe_et', 'company'); await rm.sync;
assert.equal(stageOfUser('selbe_et'), null);
assert.ok(P.resolveBaseAccess('selbe_et').views.includes('finance'), 'админы нэмсэн харагдац алга болохгүй');
assert.ok(!P.resolveBaseAccess('selbe_et').views.includes('guitsetgel'), 'томилгоогоор олгосон «Гүйцэтгэл» хасагдах ёстой');
assert.equal(P.roleOf('selbe_et'), 'beginner');
console.log('✅ хасахад grant-тай тэгш хэмтэй');

/* ── 11. Хасах: хатуу tolovlolt — олгосон guitsetgel хасагдаж, суурьтай ижил бол override арилна ── */
rm = removeAssign('selbe_redesign', 'company'); await rm.sync;
assert.deepEqual(P.resolveBaseAccess('selbe_redesign').views, ['plan']);
assert.equal(P.listUsers().find((u) => u.username === 'selbe_redesign').overridden, false, 'суурьтай ижил → override хэрэггүй');
console.log('✅ олгосныг л хасна');

/* ── 12. Tombstone: устгагдсан аккаунтын хуучин томилгоог хасахад амилахгүй ── */
await P.setUser('men_gone', { views: ['guitsetgel'], docs: false }, 'menejer');
assert.equal(P.hasAccess('men_gone'), true);
await P.removeUser('men_gone');
assert.equal(P.hasAccess('men_gone'), false);
_syncRemoteAssigns([{ user: 'men_gone', stage: 'manager', bagts: [ALL_BAGTS] }]);
rm = removeAssign('men_gone', 'manager'); await rm.sync;
assert.equal(P.hasAccess('men_gone'), false, '⚠️ revoke нь tombstone-ыг арчихгүй');
console.log('✅ tombstone халдашгүй');

/* ── 13. Хасаад шууд дахин нэмэх — дараалал: сүүлийн үйлдэл ялна ── */
w = setAssign('comp_a', 'company', [ALL_BAGTS]); await w.sync; // панелаас нэмсэн (үүрэггүй)
assert.equal(P.roleOf('comp_a'), 'guitsetgegch');
rm = removeAssign('comp_a', 'company');
w = setAssign('comp_a', 'manager', ['Багц 2']);
await Promise.all([rm.sync, w.sync]);
assert.equal(stageOfUser('comp_a'), 'manager');
assert.equal(P.roleOf('comp_a'), 'menejer', 'хойшилсон revoke шинэ grant-ыг дарахгүй');
assert.deepEqual(new Set(P.resolveBaseAccess('comp_a').views),
  new Set([...roleAccess('guitsetgegch').views, 'guitsetgel', ...roleAccess('menejer').views]));
console.log('✅ хас→нэм дараалал');

/* ── 13б. Томилох/шилжүүлэх нь ХУВИЙН тохиргоог (харагдац · docs · урсгалын бус төрөл) дарахгүй (2026-10-19, аудит №8) ── */
{
  await P.setUser('cust_a', { views: ['plan', 'finance'], docs: true }, null);
  w = setAssign('cust_a', 'engineer', ['Багц 1']); await w.sync;
  let a = P.resolveBaseAccess('cust_a');
  assert.ok(a.views.includes('finance') && a.views.includes('plan'), `админы нэмсэн харагдац арилав: ${a.views}`);
  assert.ok(a.views.includes('guitsetgel'));
  assert.equal(a.docs, true, 'хадгалсан ТЭЗҮ-БОНУ загвараар дарагдав');
  assert.equal(P.roleOf('cust_a'), 'injener', 'үүрэггүй хүн шатны үүрэг авна');
  /* 2026-11-30: өөр шат НЭМЭГДЭНЭ (шилжихгүй) — үүрэг эхний шатных хэвээр */
  w = setAssign('cust_a', 'director', ['Багц 1']); await w.sync;
  assert.deepEqual(stagesOfUser('cust_a'), ['engineer', 'director']);
  a = P.resolveBaseAccess('cust_a');
  assert.ok(a.views.includes('finance'), 'шат нэмэхэд хувийн харагдац арилав');
  assert.equal(a.docs, true);
  assert.equal(P.roleOf('cust_a'), 'injener', 'олон шаттай аккаунтын урсгалын үүрэг = эхний шатных');
  /* эхний шатнаас хасахад — үлдсэн шатаа дагана, хувийн тохиргоо хэвээр */
  const rmE = removeAssign('cust_a', 'engineer'); await rmE.sync;
  assert.deepEqual(stagesOfUser('cust_a'), ['director']);
  a = P.resolveBaseAccess('cust_a');
  assert.ok(a.views.includes('finance') && a.views.includes('guitsetgel'), 'нэг шатнаас хасахад хувийн/«Гүйцэтгэл» харагдац арилав');
  assert.equal(a.docs, true);
  assert.equal(P.roleOf('cust_a'), 'eronhii', 'урсгалын үүрэг үлдсэн шатаа дагана');
  /* урсгалын БУС ил төрөл — солигдохгүй */
  await P.setUser('cust_b', { views: ['gdash'], docs: false }, 'taniltsah');
  w = setAssign('cust_b', 'manager', ['Багц 2']); await w.sync;
  assert.equal(P.roleOf('cust_b'), 'taniltsah', 'ил сонгосон урсгалын бус төрөл солигдов');
  assert.deepEqual(new Set(P.resolveBaseAccess('cust_b').views), new Set(['gdash', 'guitsetgel']));
}
console.log('✅ томилгоо хувийн харагдац/docs/төрлийг дарахгүй (нэгтгэнэ)');

/* ══════════════════════════════════════════════════════════════════════
 * 14. ХӨНДЛӨНГИЙН ХЯНАЛТ — ХАРНА, ШИЙДВЭРЛЭХГҮЙ (2026-09-09)
 * ══════════════════════════════════════════════════════════════════════
 */
_syncRemoteAssigns([{ user: 'audit', stage: 'engineer', bagts: ['Багц 1'], viewOnly: true }]);
{
  const f = resolveFlowStage('audit', null);
  assert.equal(f.stage, 'engineer', 'харагчийн ШАТ алдагдав — нүдээ сонгож чадахгүй болно');
  assert.equal(f.canReview, false, 'ХАРАГЧ шийдвэрлэх эрхтэй үлдэв');
  assert.deepEqual(f.scope, ['Багц 1'], 'харагчийн БАГЦЫН хүрээ алдагдав — жагсаалт хоосон болно');
  assert.equal(isViewOnly('audit'), true);
  assert.equal(isViewOnly('  AUDIT  '), true, 'үсгийн хэлбэр/зайд тэсвэргүй');
}

/* Жирийн томилгоо (туггүй) нь ХЭВЭЭР шийдвэрлэнэ — fail-safe анхдагч */
_syncRemoteAssigns([{ user: 'inj', stage: 'engineer', bagts: ['Багц 1'] }]);
assert.equal(resolveFlowStage('inj', null).canReview, true, 'туггүй томилгоо шийдвэрлэх эрхээ алдав');
assert.equal(isViewOnly('inj'), false);

_syncRemoteAssigns([{ user: 'muu', stage: 'engineer', bagts: ['Багц 1'], viewOnly: 'yes' }]);
assert.equal(isViewOnly('muu'), false, '«yes» гэсэн утга тугийг асаав');
assert.equal(resolveFlowStage('muu', null).canReview, true);

/* Тугийг асаах / унтраах — багц ба шат ХЭВЭЭР */
_syncRemoteAssigns([{ user: 'sw', stage: 'manager', bagts: ['Багц 2'] }]);
{
  const on = setViewOnly('sw', true);
  assert.equal(on.ok, true);
  await on.sync;
  assert.equal(isViewOnly('sw'), true);
  assert.equal(stageOfUser('sw'), 'manager', 'туг асаахад ШАТ алдагдав');
  assert.deepEqual(bagtsFor('sw', 'manager'), ['Багц 2'], 'туг асаахад БАГЦ алдагдав');

  const off = setViewOnly('sw', false);
  await off.sync;
  assert.equal(isViewOnly('sw'), false);
  assert.equal(resolveFlowStage('sw', null).canReview, true, 'туг унтраахад эрх сэргэсэнгүй');
}

_syncRemoteAssigns([]);
assert.equal(setViewOnly('hen_ch', true).ok, false, 'томилгоогүй хүнд туг тавигдав');

/* Багц СОЛИХОД туг ҮЛДЭНЭ — админ багц нэмэхэд эрх чимээгүй сэргэх ёсгүй */
_syncRemoteAssigns([{ user: 'keep', stage: 'engineer', bagts: ['Багц 1'], viewOnly: true }]);
{
  const w2 = setAssign('keep', 'engineer', ['Багц 1', 'Багц 2'], false);
  await w2.sync;
  assert.equal(isViewOnly('keep'), true, 'багц солиход ХӨНДЛӨНГИЙН ХЯНАЛТ чимээгүй арилав');
  assert.equal(resolveFlowStage('keep', null).canReview, false);
}
console.log('✅ ХӨНДЛӨНГИЙН ХЯНАЛТ — харна, шийдвэрлэхгүй; багц·шат хэвээр');

/* ══════════ 15. НЭГ АККАУНТ ОЛОН ШАТАНД (2026-11-30, хэрэглэгч: «нэг аккаунтыг бүх шатанд тохируулах») ══════════ */
/* remote: нэг аккаунт хоёр шатанд — хоёулаа үлдэнэ, шат бүр өөрийн багц ба тугтай */
_syncRemoteAssigns([
  { user: 'olon', stage: 'manager', bagts: ['Багц 2'], viewOnly: true },
  { user: 'Olon', stage: 'engineer', bagts: ['Багц 1'] },
  { user: 'busad', stage: 'engineer', bagts: [ALL_BAGTS] },
]);
assert.deepEqual(stagesOfUser('olon'), ['engineer', 'manager'], 'хоёр шат хоёулаа (STAGE_ORDER дарааллаар)');
assert.deepEqual(stagesOfUser('  OLON '), ['engineer', 'manager'], 'үсгийн хэлбэр/зайд тэсвэртэй');
assert.deepEqual(stagesOfUser('hen_ch'), []);
assert.deepEqual(stagesOfUser(null), []);
assert.equal(stageOfUser('olon'), 'engineer', 'stageOfUser = ЭХНИЙ шат');
assert.equal(listAssigns().filter((a) => a.user === 'olon').length, 2, 'шат бүрд нэг мөр');
/* багц шат бүрд тусдаа */
assert.deepEqual(bagtsFor('olon', 'engineer'), ['Багц 1']);
assert.deepEqual(bagtsFor('olon', 'manager'), ['Багц 2']);
assert.deepEqual(bagtsFor('olon', 'director'), [], 'томилогдоогүй шат — хоосон');
assert.deepEqual(new Set(bagtsScope('olon')), new Set(['Багц 1', 'Багц 2']));
/* «Зөвхөн харна» шат бүрд тусдаа; шатгүй асуулт — БҮХ мөр тугтай үед л үнэн */
assert.equal(isViewOnly('olon', 'manager'), true);
assert.equal(isViewOnly('olon', 'engineer'), false);
assert.equal(isViewOnly('olon'), false, 'нэг шатанд шийдвэрлэдэг хүн «зөвхөн харна» биш');
assert.equal(isViewOnly('olon', 'director'), false, 'томилогдоогүй шатанд туг үнэн биш');
/* resolveFlowStage — өөрийн шатуудаас сонгоно, бусдыг үл тооно */
{
  let f = resolveFlowStage('olon', 'injener');
  assert.equal(f.stage, 'engineer', 'сонголтгүй → эхний шат');
  assert.equal(f.canReview, true);
  assert.equal(f.canPick, false);
  assert.deepEqual(f.scope, ['Багц 1']);
  assert.deepEqual(f.stages, ['engineer', 'manager'], 'олон шаттай → шатуудын жагсаалт');
  f = resolveFlowStage('olon', 'injener', 'manager');
  assert.equal(f.stage, 'manager', 'өөрийн шатыг сонговол тэр шат');
  assert.equal(f.canReview, false, 'тэр шатны «Зөвхөн харна» туг үйлчилнэ');
  assert.deepEqual(f.scope, ['Багц 2'], 'тэр шатны багц');
  f = resolveFlowStage('olon', 'injener', 'director');
  assert.equal(f.stage, 'engineer', 'томилогдоогүй шат сонгож тойрохгүй — эхний шат');
  assert.deepEqual(f.scope, ['Багц 1']);
  assert.equal(f.canReview, true);
  f = resolveFlowStage('busad', 'injener', 'manager');
  assert.equal(f.stage, 'engineer', 'нэг шаттай аккаунт өөр шат сонгож чадахгүй');
  assert.equal(f.stages, undefined, 'нэг шаттай → жагсаалтгүй');
}
/* setViewOnly: шат өгвөл тэр мөр, өгөхгүй бол бүх мөр — шат/багц хэвээр */
{
  let v = setViewOnly('olon', true, 'engineer'); assert.equal(v.ok, true); await v.sync;
  assert.equal(isViewOnly('olon', 'engineer'), true);
  assert.equal(isViewOnly('olon', 'manager'), true);
  assert.equal(isViewOnly('olon'), true, 'бүх мөр тугтай → шатгүй асуултад үнэн');
  v = setViewOnly('olon', false, 'manager'); await v.sync;
  assert.equal(isViewOnly('olon', 'manager'), false);
  assert.equal(isViewOnly('olon', 'engineer'), true, 'нэг шатны тугийг солиход нөгөө шат хөндөгдөв');
  v = setViewOnly('olon', false); await v.sync;
  assert.equal(isViewOnly('olon', 'engineer'), false, 'шатгүй дуудлага БҮХ мөрийн тугийг солино');
  assert.equal(isViewOnly('olon', 'manager'), false);
  assert.deepEqual(stagesOfUser('olon'), ['engineer', 'manager'], 'туг солиход шат алдагдав');
  assert.deepEqual(bagtsFor('olon', 'manager'), ['Багц 2'], 'туг солиход багц алдагдав');
  assert.equal(setViewOnly('olon', true, 'director').ok, false, 'томилогдоогүй шатанд туг тавигдав');
}
/* бичилт унасан (remote-гүй) аккаунт — remote синк түүний БҮХ шатны локал мөрийг хадгална */
{
  const ws = setAssign('olon_loc', 'engineer', ['Багц 1']); assert.equal(await ws.sync, false);
  const ws2 = setAssign('olon_loc', 'director', ['Багц 3.1']); assert.equal(await ws2.sync, false);
  assert.deepEqual(stagesOfUser('olon_loc'), ['engineer', 'director']);
  _syncRemoteAssigns([{ user: 'olon_loc', stage: 'engineer', bagts: ['Багц 2'] }]);
  assert.deepEqual(stagesOfUser('olon_loc'), ['engineer', 'director'], 'унасан бичилттэй аккаунтын нэг шат remote синкээр алга болов');
  assert.deepEqual(bagtsFor('olon_loc', 'engineer'), ['Багц 1'], 'локал мөр (бичилт хүлээгдэж буй) ялна');
  assert.deepEqual(bagtsFor('olon_loc', 'director'), ['Багц 3.1']);
  /* нэг шатнаас хасах — нөгөө нь үлдэнэ */
  const r1 = removeAssign('olon_loc', 'director'); await r1.sync;
  assert.deepEqual(stagesOfUser('olon_loc'), ['engineer'], 'нэг шатнаас хасахад нөгөө шат алга болов');
  assert.deepEqual(bagtsFor('olon_loc', 'engineer'), ['Багц 1']);
  const r2 = removeAssign('olon_loc', 'engineer'); await r2.sync;
  assert.deepEqual(stagesOfUser('olon_loc'), []);
}
console.log('✅ нэг аккаунт олон шат — stagesOfUser · багц/туг шат бүрд · resolveFlowStage сонголт · синк');


/* ══════════ ШИЙДВЭР ГАРГАХ ЗАМ — ДОМЭЙН ТҮВШИНД ХАМГААЛАГДСАН ══════════ */
/**
 *    НӨЛӨӨ: «Гүйцэтгэл» харагдац руу орох эрхтэй ямар ч аккаунт консолоос
 *    `apply({ oid, stage: 'director', decision: approve, who })` дуудаж,
 *    `archiveSubmission` → `applyAdds` гэсэн БУЦААШГҮЙ архивын бичилтийг
 *    өдөөж чаддаг байв — өөрийн багцаас гадуур ч, `viewOnly` тэмдэгтэй ч.
 */
{
  const S = fs.readFileSync('src/lib/hyanaltStore.ts', 'utf8');

  assert.ok(/function authz\(/.test(S),
    'hyanaltStore: домэйн эрхийн хамгаалагч (authz) АЛГА — UI л барина');
  assert.ok(/from '\.\/guitsetgelAcl'/.test(S),
    'hyanaltStore: ACL импортлоогүй — эрхийг хаанаас ч шалгаж чадахгүй');
  for (const n of ['stagesOfUser', 'isViewOnly', 'bagtsFor']) {
    assert.ok(S.includes(n + '('),
      'hyanaltStore.authz: ' + n + ' шалгагдаагүй');
  }
  /* 2026-11-30: олон шаттай аккаунт — шат нь өөрийн шатуудын НЭГ бол хангалттай; харагч туг ТЭР шатных */
  const az = S.slice(S.indexOf('function authz('), S.indexOf('const SAME_ROUND_MSG'));
  assert.ok(az.includes('if (isViewOnly(u, stage)) return tr('), 'hyanaltStore.authz: «Зөвхөн харна» тугийг тэр шатаар шалгаагүй');
  assert.ok(az.includes('if (!stagesOfUser(u).includes(stage)) {'), 'hyanaltStore.authz: олон шатны томилгоог шалгаагүй');
  assert.ok(!az.includes('stageOfUser(u) !== stage'), 'hyanaltStore.authz: нэг шатны хуучин шалгалт буцаж ирэв — 2 дахь шатанд шийдвэр гаргаж чадахгүй');

  const ia = S.indexOf('const deny = authz(a.stage');
  const iar = S.indexOf('archiveSubmission(cur, a.subAt, a.stage)');
  assert.ok(ia > 0, 'apply-д authz дуудагдаагүй');
  assert.ok(iar > ia,
    'hyanaltStore: authz нь archiveSubmission-оос ХОЙШ — архивын бичилт таслагдахгүй');

  assert.ok(S.includes('const deny = authz(by, me'),
    'hyanaltStore.recheck: authz алга — дахин шалгалтаар тойрч гарна');

  assert.ok(/bypass\?: boolean;/.test(S) && /a\.bypass === true/.test(S),
    'hyanaltStore: bypass нь fail-closed биш — шалгуур анхдагчаар тойрогдоно');

  const G = fs.readFileSync('src/modules/Guitsetgel.tsx', 'utf8');
  assert.ok(/me=\{user\?\.username\}/.test(G),
    'Guitsetgel: me (username) дамжуулагдаагүй — authz хэнийг ч танихгүй');
  assert.ok(!/me=\{who\}/.test(G),
    'Guitsetgel: me нь who (дэлгэцийн нэр)-гоор дамжсан — ACL нэрээр гоожно');
}
console.log('✅ ШИЙДВЭР — домэйн түвшинд шалгагдана, архивлалтаас ӨМНӨ, fail-closed');

/* ══════════ purgeAssign · retryFlow · setViewOnly — ЗӨВХӨН СИСТЕМИЙН АДМИН (2026-11-23, засвар) ══════════
 * Урьд нь эдгээр гурав админы шалгуургүй байсан (`scopedAcl`-ийн ижил үйлдэл шалгадаг) — нэвтэрсэн хэн ч шууд дуудаж чаддаг байв. */
{
  const who = await import('@/lib/who.ts');
  const { purgeAssign, retryFlow } = await import('@/lib/guitsetgelAcl.ts');
  const { AUTH } = await import('@/lib/services.ts');
  assert.ok(AUTH.appId, 'шалгуурт нэвтрэлт асаалттай байх ёстой');
  const NO = /зөвхөн системийн админ/;
  const victim = listAssigns()[0]?.user;
  assert.ok(victim, 'шалгах томилгоо байх ёстой');
  const before = JSON.stringify(listAssigns());
  who._setWriteGuards(true);
  try {
    for (const me of ['selbe_et', null]) {
      who.setCurrentUser(me);
      assert.equal(await purgeAssign(victim), false, `purgeAssign: админ биш (${me}) хүн бусдын томилгоог арилгах ёсгүй`);
      assert.throws(() => retryFlow(victim), NO, `retryFlow: админ биш (${me}) хүн дахин илгээх ёсгүй`);
      const v = setViewOnly(victim, !isViewOnly(victim));
      assert.equal(v.ok, false, `setViewOnly: админ биш (${me}) хүн туг солих ёсгүй`);
      assert.match(v.error ?? '', NO);
      assert.equal(JSON.stringify(listAssigns()), before, 'татгалзсан үйлдэл локал томилгоог хөндөх ёсгүй');
    }
    /* админд саад болохгүй — шалгуурыг давж, жирийн шалгалтад хүрнэ */
    who.setCurrentUser(superName);
    assert.doesNotMatch(setViewOnly('hen_ch_2', true).error ?? '', NO, 'админ: шалгуур саад болохгүй');
    assert.doesNotThrow(() => retryFlow(''), 'админ: retryFlow шидэхгүй');
    assert.equal(await purgeAssign(''), true, 'админ: purgeAssign ажиллана');
  } finally {
    who._setWriteGuards(false);
    who.setCurrentUser(null);
  }
}
console.log('✅ purgeAssign · retryFlow · setViewOnly — зөвхөн системийн админ');

console.log('\nacl: ok — fail-closed · шат=томилгоо · нэг аккаунт олон шат · tombstone · дараалал · харагч');
