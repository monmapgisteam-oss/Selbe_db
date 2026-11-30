/**
 * AI туслах — «ХАБЭА — багцаар харах» хүрээ (`agent/habeaScope`, 2026-11-30 аудит). Сүлжээгүй (ачаалагчийг солино).
 * Ажиллуулах: node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/agent/habeaScope.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { habeaRestriction, isHabeaSource, HABEA_INC_BASE_WHERE, unknownUserScope } = await import('./habeaScope.ts');

const src = (id, url = 'https://x/FeatureServer/0', oidField = 'objectid') => ({ id, url, oidField });
const rows = async (id) => (id === 'habea:osol'
  ? [{ oid: 1, pkgK: 'багц1' }, { oid: 2, pkgK: 'багц2' }, { oid: 3, pkgK: 'багц1' }, { oid: 0, pkgK: 'багц1' }]
  : id === 'habea:crane' ? [{ oid: 7, pkgK: 'багц2' }] : null);
const cranes = async () => [
  { oid: 3, origOid: 12, pkgK: 'багц1' },
  { oid: 12, origOid: 0, pkgK: 'багц2' }, // нөөц 12 нь өөр краны orig_oid — холбоосгүй
  { oid: 20, origOid: 0, pkgK: 'багц1' },
];
const deps = (scope) => ({ scope: async () => scope, rows, cranes });

assert.ok(isHabeaSource('habea:osol') && isHabeaSource('ds:habea') && !isHabeaSource('ds:ipc') && !isHabeaSource('gazar:parcel'));

/* ХАБЭА биш эх — хөндөхгүй (хүрээг ч уншихгүй) */
assert.equal(await habeaRestriction(src('ds:ipc'), { scope: async () => { throw new Error('уншихгүй'); } }), null);
/* Хязгааргүй */
assert.equal(await habeaRestriction(src('habea:osol'), deps(null)), null);
/* Хүрээ хоосон / тодорхойгүй — татгалзана (fail-closed) */
assert.ok('deny' in await habeaRestriction(src('habea:osol'), deps([])));
/* 2026-11-30 (аудит): хэрэглэгч тодорхойгүй — браузерт татгалзана; Node-д (Telegram бот, live-ask) порталын хэрэглэгч гэж байхгүй тул
   хязгааргүй (урьд нь ботод ХАБЭА-ийн эх бүр хүн бүрд татгалзагддаг байв); нэвтрэлт унтраалттай бол хуудасны дүрэм шийднэ */
assert.deepEqual(unknownUserScope(true, true), []);
assert.equal(unknownUserScope(true, false), null);
assert.equal(unknownUserScope(false, true), undefined);
{
  const { setCurrentUser } = await import('@/lib/who.ts');
  setCurrentUser(null);
  assert.equal(await habeaRestriction(src('habea:osol')), null, 'Node, хэрэглэгчгүй — анхдагч ачаалагчаар татгалзахгүй');
}
/* Багцтай — зөвхөн тэр багцын objectid */
assert.deepEqual(await habeaRestriction(src('habea:osol'), deps(['багц1'])), { where: 'objectid IN (1,3)' });
assert.deepEqual(await habeaRestriction(src('habea:crane', undefined, 'OBJECTID'), deps(['багц1'])), { where: '1=0' }, 'тохирох мөргүй — хоосон');
/* Аюултай бүс — краны холбоосоор, давхцсан нөөц ороогүй */
assert.deepEqual(await habeaRestriction(src('habea:buffer'), deps(['багц1'])), { where: 'orig_fid IN (12,20)' });
assert.deepEqual(await habeaRestriction(src('habea:buffer'), deps(['багц2'])), { where: '1=0' }, 'давхцсан нөөцтэй кран бүсгүй');
/* Мөрөөр багцад хуваагдахгүй эх (өдрийн нэгдсэн тайлан) — татгалзана */
assert.ok('deny' in await habeaRestriction(src('ds:habea'), deps(['багц1'])));
/* Ачаалал унавал шиднэ — хязгааргүй болж унахгүй */
await assert.rejects(habeaRestriction(src('habea:osol'), { scope: async () => ['багц1'], rows: async () => { throw new Error('ArcGIS'); } }));

/* Хоосон ноорог — хуудасны `isBlankIncident`-ийн эсрэг нөхцөл */
assert.equal(HABEA_INC_BASE_WHERE, "(field_7 IS NOT NULL AND field_7 <> '') OR (field_6 IS NOT NULL AND field_6 <> '') OR field_22 IS NOT NULL");

/* Холболт */
const tools = readFileSync(new URL('./tools.ts', import.meta.url), 'utf8');
assert.ok(tools.includes('const hab = await abortable(habeaRestriction(src), signal);') && tools.includes("if (hab && 'deny' in hab) return fail(hab.deny);"), 'query_feature хүрээгээр');
const reg = readFileSync(new URL('./registry.ts', import.meta.url), 'utf8');
assert.ok(reg.includes("...(l.id === 'habea:osol' ? { baseWhere: HABEA_INC_BASE_WHERE } : {})"), 'ослын давхаргад хатуу шүүлт');
const { resolveSource } = await import('./registry.ts');
assert.equal(resolveSource('habea:osol', 'all')?.baseWhere, HABEA_INC_BASE_WHERE);
const links = readFileSync(new URL('./links.ts', import.meta.url), 'utf8');
assert.ok(links.includes('`field_12` («Осол / зөрчил») талбараар `groupBy`'), 'жор — осол, зөрчлийг тусад нь');

console.log('✅ agent/habeaScope.check: OK');
