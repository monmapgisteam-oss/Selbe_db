/**
 * Цамхагт кран ↔ аюултай бүсийн холбоос (`habeaCrane`, 2026-11-30 аудит).
 * Ажиллуулах: node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/habeaCrane.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { craneLinks, craneByLink } = await import('./habeaCrane.ts');

/* Амьд өгөгдөлд илэрсэн давхцал: A — `orig_oid` хоосон, objectid 12; B — orig_oid 12 */
const links = craneLinks([
  { oid: 3, origOid: 12 }, // B
  { oid: 12, origOid: 0 }, // A — нөөц 12 нь B-гийн orig_oid-той давхцана
  { oid: 20, origOid: 0 }, // C — давхцалгүй нөөц
  { oid: 21, origOid: 5 },
  { oid: 0, origOid: 9 }, // objectid-гүй — алгасна
]);
assert.equal(links.get(3), 12, 'orig_oid байвал түүгээр');
assert.equal(links.get(12), 0, 'нөөц objectid өөр краны orig_oid-той давхцвал холбоосгүй');
assert.equal(links.get(20), 20, 'давхцалгүй бол objectid нөөц хэвээр');
assert.equal(links.get(21), 5);
assert.ok(!links.has(0), 'objectid-гүй мөр');

/* Бүс дарах — тогтвортой: ижил түлхүүртэй олон кран бол хамгийн бага objectid, дарааллаас үл хамаарна */
const cr = [{ oid: 9, link: 4 }, { oid: 2, link: 4 }, { oid: 5, link: 7 }];
assert.equal(craneByLink(cr, 4), 2);
assert.equal(craneByLink([...cr].reverse(), 4), 2, 'дарааллаас үл хамаарна');
assert.equal(craneByLink(cr, 7), 5);
assert.equal(craneByLink(cr, 99), 0, 'олдсонгүй');
assert.equal(craneByLink([{ oid: 1, link: 0 }], 0), 0, 'хоосон orig_fid ямар ч кранд таарахгүй');

/* Хуудас энэ дүрмээр */
const habea = readFileSync(new URL('../modules/Habea.tsx', import.meta.url), 'utf8');
assert.ok(habea.includes('craneLinks(all.crane.map('), 'холбоосыг бүх кранаар (хүрээнээс өмнө)');
assert.ok(habea.includes('craneByLink(cranes, nn(picked.attrs[C.bufferLink]))'), 'бүс дарахад тогтвортой сонголт');
assert.ok(!habea.includes('nn(r[C.link]) || nn(r[C.oid])'), 'хуучин нөхцөлгүй нөөц алга');

console.log('✅ habeaCrane.check: OK');
