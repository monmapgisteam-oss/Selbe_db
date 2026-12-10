/**
 * НЭГ ТӨРЛИЙН АДМИН (2026-12-10; өмнө нь «админы мөрийг зөвхөн үндсэн админ», 2026-11-24) — хуурамч ArcGIS дээр, сүлжээгүй.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/permsRemoteTrust.check.mjs
 *
 *   §1 унших тал: админы бичсэн super мөр · админы мөр (эрх · `__cap__:` · `__flow__:` · хуваарилалт) хүчинтэй (гинжээр);
 *      админ биш хүний бичсэн нь хүчингүй; кодын админыг өөр хүн хасах/устгах боломжгүй
 *   §2 итгэмжлэгдээгүй super мөрийн орлох мөр — самбарт харагдана, нэвтрэлт · баримтын сан өгөхгүй
 *   §3 дахин хадгалалт (`restampRowsOf`) унавал админаас хасах/устгах зогсоно, юу ч бичигдэхгүй
 *   §4 lib түвшин: админ бүр өөр админы эрх · урсгал · хуваарилалтыг бичнэ, админ томилно, хасна; кодын админ ба өөрийн улбаа хамгаалагдсан
 */
import assert from 'node:assert/strict';
import { fake, settle } from './aclE2E.fake.mjs';

const SV = await import('@/lib/services.ts');
const { ROLE_BY_USER, BOOTSTRAP_SUPER, AUTH } = SV;
const SUPER = Object.entries(ROLE_BY_USER).find(([, r]) => r === 'super')[0];
fake.owner = SUPER;

const P = await import('@/lib/permissions.ts');
const CAPS = await import('@/lib/caps.ts');
const OPS = await import('@/lib/aclOps.ts');
const FL = await import('@/lib/guitsetgelAcl.ts');
const HV = await import('@/lib/huvaariAcl.ts');
const WHO = await import('@/lib/who.ts');
const { STAGE_ORDER } = await import('@/lib/hyanalt.ts');
const { PKG_GROUPS } = await import('@/modules/sheet/bagts.pkg.ts');

const ROOT = BOOTSTRAP_SUPER;
const ADM2 = 'trust_adm2';
const ADM3 = 'trust_adm3';
const NEWADM = 'trust_newadm';
const PLAIN = 'trust_plain';
const GHOST = 'trust_ghost';
const reload = async () => { await settle(); assert.ok(await P.initRemote(false, true), 'initRemote'); await settle(); };
const untrusted = () => P.remoteMalformed().filter((m) => m.reason === 'untrusted').map((m) => m.key);

/* ══════════ §1 ══════════ */
const DEEP = 'trust_deep';
const FORGE = 'trust_forge';
const SELF = 'trust_self';
fake.seed([
  { username: ROOT, role: 'super', views: JSON.stringify(['gdash']), last_edited_user: ROOT },
  { username: ADM2, role: 'super', views: JSON.stringify(['gdash']), last_edited_user: ROOT },
  { username: ADM3, role: 'super', views: JSON.stringify(['gdash']), last_edited_user: ROOT },
  { username: PLAIN, role: 'taniltsah', views: JSON.stringify(['gdash']), last_edited_user: ADM2 },
  /* админ (кодын биш) шинэ админ томилов — 2026-12-10-аас хүчинтэй; түүний томилсон админ ч мөн (гинж) */
  { username: NEWADM, role: 'super', views: JSON.stringify('all'), last_edited_user: ADM2 },
  { username: DEEP, role: 'super', views: JSON.stringify('all'), last_edited_user: NEWADM },
  /* админ БИШ хүн бичсэн super мөр · өөрөө өөртөө бичсэн super мөр — хүчингүй */
  { username: FORGE, role: 'super', views: JSON.stringify('all'), last_edited_user: PLAIN },
  { username: SELF, role: 'super', views: JSON.stringify('all'), last_edited_user: SELF },
  /* кодын админыг өөр админ устгах тэмдэг нэмэв — хүчингүй */
  { username: ROOT, role: null, views: 'removed', last_edited_user: ADM2 },
  /* админы нэмэлт эрх · урсгал · хуваарилалтыг өөр админ бичэв — 2026-12-10-аас хүчинтэй */
  { username: `__cap__:${ADM3}`, views: JSON.stringify(['finEdit']), last_edited_user: ADM2 },
  { username: `__flow__:${ADM3}`, views: JSON.stringify({ stage: STAGE_ORDER[0], bagts: ['*'] }), last_edited_user: ADM2 },
  { username: `__huvaari__:${ADM3}`, views: JSON.stringify({ grants: [{ role: 'author', bagts: ['*'] }] }), last_edited_user: ADM2 },
  /* админы нэмэлт эрхийг админ БИШ хүн бичэв — хүчингүй */
  { username: `__cap__:${NEWADM}`, views: JSON.stringify(['finEdit']), last_edited_user: PLAIN },
  { username: `__cap__:${ADM2}`, views: JSON.stringify(['finEdit']), last_edited_user: ROOT },
  { username: `__cap__:${PLAIN}`, views: JSON.stringify(['finEdit']), last_edited_user: ADM2 },
]);
await reload();
assert.equal(P.roleOf(NEWADM), 'super', '§1: админы томилсон админ хүчинтэй (нэг төрлийн админ)');
assert.equal(P.roleOf(DEEP), 'super', '§1: томилогдсон админы томилсон админ ч хүчинтэй (гинж)');
assert.notEqual(P.roleOf(FORGE), 'super', '§1: админ биш хүний бичсэн super мөр админ болгох ёсгүй');
assert.notEqual(P.roleOf(SELF), 'super', '§1: өөртөө бичсэн super мөр админ болгох ёсгүй');
assert.equal(P.hasAccess(SELF), false, '§1: өөртөө бичсэн super мөр нэвтрэлт өгөхгүй');
assert.equal(P.roleOf(ROOT), 'super', '§1: кодын админыг өөр хүн устгах ёсгүй');
assert.ok(P.hasAccess(ROOT) && !P.listRemoved().includes(ROOT), '§1: кодын админ нэвтэрнэ');
assert.equal(P.roleOf(ADM2), 'super', '§1: кодын админы томилсон админ хэвээр');
assert.ok(CAPS.capsOf(ADM3).includes('finEdit'), '§1: админ (super) бүх эрхтэй (2026-12-09)');
assert.ok(CAPS.capsStored(ADM3).includes('finEdit'), '§1: админы нэмэлт эрхийг өөр админ бичсэн — хүчинтэй');
assert.equal(FL.stageOfUser(ADM3), STAGE_ORDER[0], '§1: админы урсгалын томилгоог өөр админ бичсэн — хүчинтэй');
assert.ok(HV.listHuvaariAssigns().some((a) => a.user === ADM3), '§1: админы хуваарилалтыг өөр админ бичсэн — хүчинтэй');
assert.ok(!CAPS.capsStored(NEWADM).includes('finEdit'), '§1: админы нэмэлт эрхийг админ биш хүн бичих ёсгүй');
assert.ok(CAPS.capsStored(ADM2).includes('finEdit'), '§1: кодын админы бичсэн админы эрх хүчинтэй');
assert.ok(CAPS.capsOf(PLAIN).includes('finEdit'), '§1: админ энгийн хэрэглэгчийн эрхийг удирдана');
assert.equal(P.roleOf(PLAIN), 'taniltsah', '§1: энгийн хэрэглэгчийн мөр хүчинтэй');
for (const k of [FORGE, SELF, ROOT, `__cap__:${NEWADM}`]) {
  assert.ok(untrusted().includes(k), `§1: «${k}» итгэмжлэгдээгүй жагсаалтад`);
}
for (const k of [NEWADM, DEEP, `__cap__:${ADM3}`, `__flow__:${ADM3}`, `__huvaari__:${ADM3}`]) {
  assert.ok(!untrusted().includes(k), `§1: «${k}» итгэмжлэгдсэн`);
}
fake.rows = fake.rows.filter((r) => ![FORGE, SELF, DEEP, `__cap__:${NEWADM}`].includes(r.username));
/* кодын админы ганц мөрийг REST-ээр шууд дарав (update) — хүчингүй, кодын админ хэвээр */
fake.rows = fake.rows.filter((r) => !(r.username === ROOT && r.views === 'removed'));
Object.assign(fake.find(ROOT)[0], { role: 'taniltsah', views: JSON.stringify([]), last_edited_user: ADM2 });
await reload();
assert.equal(P.roleOf(ROOT), 'super', '§1: кодын админы мөрийг өөр хүн дарсан ч super хэвээр');
/* кодын админы мөрийг устгав (бусад админ байсаар) — super хэвээр */
fake.rows = fake.rows.filter((r) => r.username !== ROOT);
await reload();
assert.equal(P.roleOf(ROOT), 'super', '§1: кодын админы мөр устгагдсан ч super хэвээр');
fake.seed([{ username: ROOT, role: 'super', views: JSON.stringify(['gdash']), last_edited_user: ROOT }]);
console.log('✅ §1 админ бүр админ томилно (гинж) · админ биш хүний бичсэн super мөр хүчингүй · кодын админыг хасах боломжгүй');

/* ══════════ §2 ══════════ */
fake.seed([{ username: GHOST, role: 'super', views: JSON.stringify('all'), docs: 1, last_edited_user: PLAIN }]);
await reload();
assert.equal(P.hasAccess(GHOST), false, '§2: итгэмжлэгдээгүй super мөр нэвтрэлт өгөх ёсгүй');
assert.equal(P.resolveAccess(GHOST), null, '§2: эрхгүй (баримтын сан ч — `docsAllowed = !!access`)');
assert.ok(P.listUsers().some((u) => u.username.toLowerCase() === GHOST), '§2: самбарт харагдана (засахад)');
fake.rows = fake.rows.filter((r) => r.username !== GHOST);
await reload();
console.log('✅ §2 итгэмжлэгдээгүй super мөр — самбарт л, нэвтрэлт · баримтын сан өгөхгүй');

/* ══════════ §3 ══════════ */
assert.ok(AUTH.appId, 'шалгуурт нэвтрэлт асаалттай байх ёстой');
WHO._setWriteGuards(true);
WHO.setCurrentUser(SUPER);
fake.editor = SUPER;
{
  const before = fake.edits;
  const rowsBefore = JSON.stringify(fake.rows);
  fake.failReads = true;
  await assert.rejects(() => P.setUser(ADM2, { views: ['gdash'], docs: false }, 'taniltsah'), /дахин баталгаажуулж чадсангүй/, '§3: уншилт унавал хасалт зогсоно');
  await assert.rejects(() => P.removeUser(ADM2), /дахин баталгаажуулж чадсангүй/, '§3: уншилт унавал устгал зогсоно');
  fake.failReads = false;
  fake.failWrites = true;
  await assert.rejects(() => P.setUser(ADM2, { views: ['gdash'], docs: false }, 'taniltsah'), /дахин баталгаажуулж чадсангүй/, '§3: дахин хадгалалт унавал (null) хасалт зогсоно');
  fake.failWrites = false;
  await settle();
  assert.equal(P.roleOf(ADM2), 'super', '§3: админ хэвээр');
  assert.equal(JSON.stringify(fake.rows), rowsBefore, '§3: хүснэгтэд юу ч бичигдээгүй');
  assert.ok(fake.edits - before <= 1, '§3: зөвхөн унасан дахин хадгалалтын оролдлого');
  /* амжилттай — дахин хадгалаад хасна */
  assert.equal(await P.setUser(ADM2, { views: ['gdash'], docs: false }, 'taniltsah'), true, '§3: хэвийн үед хасалт явна');
  await settle();
  assert.equal(fake.find(`__cap__:${PLAIN}`)[0].last_edited_user, SUPER, '§3: админы бичсэн мөр үндсэн админы нэрээр дахин хадгалагдсан');
  /* 2026-12-10: хасагдсан админы бичсэн хүчинтэй мөрүүд (түүний томилсон админ · админы тухай мөр) мөн дахин хадгалагдана */
  for (const k of [NEWADM, `__cap__:${ADM3}`, `__flow__:${ADM3}`, `__huvaari__:${ADM3}`]) {
    assert.ok(fake.find(k).every((r) => r.last_edited_user === SUPER), `§3: «${k}» дахин хадгалагдсан`);
  }
  await reload();
  assert.ok(CAPS.capsOf(PLAIN).includes('finEdit'), '§3: хасагдсан админы бичсэн хүний эрх хэвээр');
  assert.equal(P.roleOf(NEWADM), 'super', '§3: хасагдсан админы томилсон админ хэвээр');
  assert.ok(CAPS.capsStored(ADM3).includes('finEdit'), '§3: хасагдсан админы бичсэн админы эрх хэвээр');
}
console.log('✅ §3 дахин хадгалалт унавал (алдаа · null) админаас хасах/устгах зогсоно, юу ч бичигдэхгүй');

/* 2026-11-30 (аудит): дахин хадгалахын өмнө мөр ХЭВЭЭР эсэхийг шалгана — хооронд нь зассан мөрийг үндсэн админы нэрээр бичихгүй */
{
  const { restampSame } = await import('@/lib/permsRemote.ts');
  const row = { objectid: 7, username: `__cap__:${PLAIN}`, role: null, views: '["finEdit"]', docs: 0, last_edited_user: ADM2 };
  assert.equal(restampSame(row, { ...row }), true, 'хэвээр мөр');
  assert.equal(restampSame(row, { ...row, last_edited_user: ADM2.toUpperCase() }), true, 'засагчийн нэрийн том/жижиг үсэг хамаарахгүй');
  assert.equal(restampSame(row, { ...row, last_edited_user: PLAIN }), false, 'өөр хүн зассан');
  assert.equal(restampSame(row, { ...row, views: '["finEdit","ipcApprove"]' }), false, 'эрх нь солигдсон');
  assert.equal(restampSame(row, { ...row, username: `__cap__:${GHOST}` }), false, 'түлхүүр солигдсон');
  assert.equal(restampSame(row, { ...row, role: 'super' }), false, 'үүрэг солигдсон');
  assert.equal(restampSame(row, undefined), false, 'устсан мөр');
}
console.log('✅ §3б дахин хадгалалт — өөрчлөгдсөн мөрийг алгасна');

/* ══════════ §4 ══════════ */
{
  /* ADM2-г дахин админ болгоод түүний нэрээр ажиллана (кодын биш админ) */
  assert.equal(await P.setUser(ADM2, { views: ['gdash'], docs: false }, 'super'), true);
  await reload();
  assert.equal(P.roleOf(ADM2), 'super');
  WHO.setCurrentUser(ADM2);
  fake.editor = ADM2;
  const BLOCK = /зөвхөн админ|Кодонд бүртгэлтэй админы|улбаатай/;
  const free = (e) => !BLOCK.test(e ?? '');
  /* 2026-12-10: админ бүр өөр админы нэмэлт эрх · урсгал · хуваарилалтыг бичнэ */
  await assert.doesNotReject(() => CAPS.setCaps(ADM3, ['finEdit']), '§4: setCaps — өөр админд');
  await settle();
  assert.doesNotThrow(() => CAPS.toggleCap(ADM3, 'docsUpload', true), '§4: toggleCap — өөр админд');
  assert.ok(free(OPS.capDirectOp(ADM3, 'finEdit', true)?.error), '§4: capDirectOp — өөр админд');
  assert.ok(free(FL.setAssign(ADM3, STAGE_ORDER[0], [PKG_GROUPS[0]]).error), '§4: setAssign — өөр админд');
  assert.ok(free(HV.setHuvaariGrants(ADM3, [{ role: 'author', bagts: [PKG_GROUPS[0]] }]).error), '§4: хуваарилалт — өөр админд');
  assert.doesNotThrow(() => CAPS.toggleCap(ADM2, 'finEdit', true), '§4: өөрийн (админы) эрхийг');
  await settle();
  /* кодонд бүртгэлтэй админы мөрийг зөвхөн өөрөө нь */
  const ROOTONLY = /Кодонд бүртгэлтэй админы/;
  assert.throws(() => CAPS.toggleCap(ROOT, 'finEdit', true), ROOTONLY, '§4: кодын админы эрхийг өөр админ бичихгүй');
  assert.throws(() => P.setUser(ROOT, { views: ['gdash'], docs: false }, 'taniltsah'), ROOTONLY, '§4: кодын админыг буулгахгүй');
  assert.throws(() => P.removeUser(ROOT), ROOTONLY, '§4: кодын админыг устгахгүй');
  /* админ хэвээр үлдэх мөрийг (super → super) кодын биш админ дахин бичихгүй — гинж тасрахгүй */
  {
    /* 2026-12-10: нийт бичилтийн тоог биш, хоёр админы ӨӨРИЙН мөрийг тулгана — дээрх эрхийн бичилтүүд удаан орчинд (CI) хожуу буудаг */
    const own = () => JSON.stringify([fake.find(ADM3), fake.find(ADM2)]);
    const before = own();
    assert.equal(await P.setUser(ADM3, { views: ['gdash'], docs: false }, 'super'), true, '§4: super → super амжилттай (бичилтгүй)');
    assert.equal(await P.setUser(ADM2, { views: ['gdash'], docs: false }, 'super'), true, '§4: өөрийн мөр (бичилтгүй)');
    await settle();
    assert.equal(own(), before, '§4: super → super мөр дахин бичигдээгүй');
  }
  /* админ шинэ админ томилно */
  const KID = 'trust_kid';
  assert.equal(await P.setUser(KID, { views: ['gdash'], docs: false }, 'super'), true, '§4: админ шинэ админ томилно');
  await reload();
  assert.equal(P.roleOf(KID), 'super', '§4: томилогдсон админы томилсон админ хүчинтэй');
  assert.equal(fake.find(KID)[0].last_edited_user, ADM2);
  /* өөрийн админ эрхийн улбаа болсон админыг хасахгүй */
  WHO.setCurrentUser(KID);
  fake.editor = KID;
  {
    const rowsBefore = JSON.stringify(fake.rows);
    await assert.rejects(() => P.setUser(ADM2, { views: ['gdash'], docs: false }, 'taniltsah'), /улбаатай/, '§4: өөрийг томилсон админыг буулгахгүй');
    await assert.rejects(() => P.removeUser(ADM2), /улбаатай/, '§4: өөрийг томилсон админыг устгахгүй');
    await settle();
    assert.equal(JSON.stringify(fake.rows), rowsBefore, '§4: юу ч бичигдээгүй');
  }
  /* хамааралгүй админыг (кодын админы томилсон ADM3) хасна — түүний бичсэн мөрүүд хасагчийн нэрээр дахин хадгалагдана */
  assert.equal(await P.setUser(ADM3, { views: ['gdash'], docs: false }, 'taniltsah'), true, '§4: админ өөр админыг буулгана');
  await reload();
  assert.equal(P.roleOf(ADM3), 'taniltsah', '§4: буулгагдсан');
  assert.equal(P.roleOf(KID), 'super', '§4: буулгасан админ хэвээр');
  assert.equal(P.roleOf(ADM2), 'super', '§4: бусад админ хэвээр');
  /* энгийн хэрэглэгчид — урьдын адил */
  assert.equal(OPS.capDirectOp(PLAIN, 'docsUpload', true)?.error, undefined, '§4: энгийн хэрэглэгчид саадгүй');
  await assert.doesNotReject(() => CAPS.setCaps(PLAIN, ['finEdit', 'docsUpload']), '§4: энгийн хэрэглэгчид setCaps');
  await settle();
  /* кодын админ — бүгдийг; ADM2-г хасахад түүний томилсон KID кодын админы нэрээр дахин хадгалагдаж админ хэвээр */
  WHO.setCurrentUser(SUPER);
  fake.editor = SUPER;
  assert.equal(await P.setUser(ADM2, { views: ['gdash'], docs: false }, 'taniltsah'), true, '§4: кодын админ ADM2-г буулгана');
  await reload();
  assert.equal(fake.find(KID)[0].last_edited_user, SUPER, '§4: хасагдсан админы томилсон админы мөр дахин хадгалагдсан');
  assert.equal(P.roleOf(KID), 'super', '§4: хасагдсан админы томилсон админ хэвээр');
}
WHO._setWriteGuards(false);
assert.deepEqual(fake.unexpected, [], 'хүлээгээгүй сүлжээний хүсэлт');
console.log('✅ §4 нэг төрлийн админ: өөр админы эрх · урсгал · хуваарилалт · админ томилох, хасах; кодын админ ба өөрийн улбаа хамгаалагдсан');
