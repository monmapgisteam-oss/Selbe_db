/**
 * ХЯНАЛТЫН ЭЦСИЙН БАТЛАЛТ — 182 синк ба «харсан» тэмдэг (2026-11-24), эх кодын шалгуур (сүлжээгүй).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/hyanaltStore.check.mjs
 *
 *   1. Эцсийн батлалтын дараа 182 — `runPlanSync({ fresh: true, force: true })` (явж буй автомат синкийн ард гинжилнэ);
 *      `syncPlanProgress()`-ийг шууд дуудахгүй.
 *   2. `retryPendingRegistrations` — бүртгэл нөхсөний дараа мөн 182 синк.
 *   3. `SEEN_DONE.add` — шийдвэр амжилттай бичигдсэний ДАРАА (бичилт унавал бусдын батлалтыг анзаарна).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./hyanaltStore.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/* 1 */
assert.ok(!/await syncPlanProgress\(\)/.test(src), 'syncPlanProgress шууд дуудагдав');
const apply = src.slice(src.indexOf('ЭЦСИЙН БАТАЛГАА'), src.indexOf('export async function retryPendingRegistrations'));
assert.match(apply, /runPlanSync\(\{ fresh: true, force: true \}\)/, 'эцсийн батлалт → гинжилсэн синк');

/* 2 */
const retry = src.slice(src.indexOf('export async function retryPendingRegistrations'), src.indexOf('export async function recheck'));
assert.match(retry, /repaired \+= 1;[\s\S]*if \(repaired > 0\) \{[\s\S]{0,200}runPlanSync\(\{ fresh: true, force: true \}\)/, 'нөхөлтийн дараа 182 синк');

/* 3 */
const iWrite = apply.indexOf('await updateDecision(writeBase, attrs)');
const iSeen = apply.indexOf('SEEN_DONE.add(a.oid)');
assert.ok(iWrite > 0 && iSeen > iWrite, 'эцсийн батлалт: SEEN_DONE бичилтийн дараа');
assert.equal((apply.match(/SEEN_DONE\.add\(/g) ?? []).length, 1, 'бичилтээс өмнө нэмэгдэх өөр зам алга');
const rWrite = retry.indexOf('await updateDecision(live, fix)');
const rSeen = retry.indexOf('SEEN_DONE.add(cur.__oid)');
assert.ok(rWrite > 0 && rSeen > rWrite, 'нөхөлт: SEEN_DONE бичилтийн дараа');
assert.equal((retry.match(/SEEN_DONE\.add\(/g) ?? []).length, 1);

/* 4 · 2026-11-27 (аудит №17): эцсийн батлалт — архивт бичихийн ЯГ өмнө хяналтын мөрийн төлөвийг дахин уншина; буцаагдсан бол бичихгүй */
{
  const ar = src.slice(src.indexOf('async function archiveSubmission('), src.indexOf('async function closeAfterArchive('));
  const iChk = ar.indexOf('if (stage) {');
  const iAdds = ar.indexOf('await applyAdds(pkg, frame, written)');
  const iMark = ar.indexOf('await markArchiving(staged.oid, staged.at, {');
  assert.ok(iChk > 0 && iAdds > iChk && iChk > iMark, 'төлөвийн шалгалт тэмдгийн ДАРАА, applyAdds-ийн ӨМНӨ');
  const chk = ar.slice(iChk, iAdds);
  assert.match(chk, /live = await liveRow\(cur\.__oid\)/, 'мөрийг шинээр уншина');
  assert.match(chk, /st !== REVIEW_STATUS\[stage\] && st !== STATUS\.transferred/, 'хүлээгдэх шатных биш (шилжүүлсэн бус) бол');
  assert.match(chk, /stale: true,[\s\S]{0,300}\+ \(await clearMark\(\)\)/, 'юу ч бичихгүй, тэмдгийг арилгана');
  assert.match(apply, /archiveSubmission\(cur, a\.subAt, a\.stage\)/, 'apply шатаа дамжуулна');
  assert.match(apply, /if \(ar\.stale\) \{ emit\(\); return \{ ok: false, error: ar\.error \}; \}/, 'батлагчид алдаа буцаана');
  assert.match(retry, /archiveSubmission\(cur\)/, 'нөхөлтийн зам (алдагдсан хариу) хэвээр — шат дамжуулахгүй');
  /* алдагдсан хариуны «аль хэдийн архивлагдсан» замууд шалгалтаас ӨМНӨ — хэвээр */
  assert.ok(ar.indexOf('again.sub.done || again.sub.payload.archiveOid != null') < iChk, 'давталтын (аль хэдийн архивлагдсан) зам хөндөгдөөгүй');
}

/* 5 · 2026-11-30 (аудит F3): илгээлтийн мөр алга үед «хуучин мөр» гэж шууд итгэхгүй — архивын жаазаар баталсан үед л */
{
  const { legacyArchiveDeny } = await import('./hyanaltStore.ts');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.11.10 · Багц 3.2', null), 'missing', 'архивт тэр дугаартай мөр алга → татгалзана');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.11.10 · Багц 3.2', '2026-10-02'), 'day', 'өөр өдрийн жааз (дугаар санамсаргүй таарсан) → татгалзана');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.11.10', '2026-11-10'), null, 'ижил өдрийн жааз → хуучин мөр');
  assert.equal(legacyArchiveDeny('Хуучин нэртэй ажил', '2026-08-25'), null, 'өдөргүй нэртэй хуучин мөр — жааз байвал хэвээр');
  const ar = src.slice(src.indexOf('async function archiveSubmission('), src.indexOf('async function closeAfterArchive('));
  assert.ok(!ar.includes('if (!staged) return { ok: true, archiveOid: subOid };'), 'шалгалтгүй хуучин зам үлдээгүй');
  assert.match(ar, /if \(!staged\) \{[\s\S]{0,900}legacyFrameDays\([\s\S]{0,400}legacyArchiveDeny\(/, 'илгээлтгүй мөр архивын жаазаар шалгагдана');
  /* 2026-11-30 (засварын хяналт): нэг багц хоёр архивын хуудастай (OBJECTID тус тусдаа) — АЛЬ НЭГ хуудасны өдөр таарвал хуучин мөр */
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.08.25', ['2026-08-10', '2026-08-25']), null, 'эхний хуудас өөр өдөр, хоёр дахь нь таарсан → зөвшөөрнө');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.08.25', ['2026-08-25', '2026-08-10']), null, 'дараалал хамаагүй');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.08.25', ['2026-08-10', '2026-09-01']), 'day', 'аль ч хуудсанд тэр өдрийн жааз алга → татгалзана');
  assert.equal(legacyArchiveDeny('Гүйцэтгэл · 2026.08.25', []), 'missing', 'нэг ч хуудсанд мөр алга → татгалзана');
  assert.equal(legacyArchiveDeny('Хуучин нэртэй ажил', ['2026-08-10']), null, 'өдөргүй нэр — аль нэг хуудсанд жааз байвал хэвээр');
  {
    const fn = src.slice(src.indexOf('async function legacyFrameDays('));
    const body = fn.slice(0, fn.indexOf('\n}'));
    assert.ok(body.length > 100, 'legacyFrameDays олдсон');
    assert.ok(!/\breturn m2d\(/.test(body), 'эхний таарсан хуудсаар зогсохгүй — багцын бүх архивын хуудсыг шалгана');
    assert.match(body, /days\.push\(/, 'хуудас бүрийн өдрийг цуглуулна');
    assert.match(ar, /legacyArchiveDeny\(String\(cur\[F\.ajil\] \?\? ''\), fd\)/, 'бүх хуудасны өдрийн жагсаалтаар шийднэ');
  }
  /* нөхөлт: гацсан мөрд нэр бичихийн өмнө өөрийгөө батлах дүрэм (аудит F4) */
  assert.match(retry, /if \(!logged\) \{[\s\S]{0,700}authz\(final, me, bagts, bypass, live\[F\.history\] \?\? '', \{ row: live, who: name \}, subr\.list\)\) continue;/, 'нөхөлт: өмнөх шатыг зөвшөөрсөн/бөглөсөн хүн эцсийн батлагчаар бичигдэхгүй');
}

console.log('hyanaltStore.check: OK');
