/**
 * «ДҮҮЖИНТ ӨРГҮҮРИЙН АСУУМЖ» (2026-12-03, хэрэглэгч: «ХАБЭА хуудасны Мэдээлэл хэсэгт шинээр нэмээд, тайлан нь татагддаг»).
 *
 * Эх: `service_1654c6b3be4f4f16b09713227fca1741` (`hse_gondola_hoist`, layer 0). Бусад үзлэгийн маягттай нэг механизм —
 * `UzlegKind` 'hoist': «Мэдээлэл» цэс, үзлэгийн самбар, газрын зургийн давхарга, «Тайлан татах»-ын асуумжийн жагсаалт.
 *
 * Ажиллуулах: node --experimental-transform-types --import ./tools/ts-alias.mjs src/modules/habeaHoist.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HABEA, HABEA_UZLEG_LAYER_ID, LAYER_BY_ID } from '../lib/services.ts';

const SVC = 'service_1654c6b3be4f4f16b09713227fca1741';
const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

/* Эх үйлчилгээ ба гарчиг — ArcGIS-ийн маягтын нэр */
assert.ok(HABEA.uzleg.hoist.url.endsWith(`/${SVC}/FeatureServer/0`), `хаяг: ${HABEA.uzleg.hoist.url}`);
assert.equal(HABEA.uzleg.hoist.title, 'Дүүжинт өргүүрийн асуумж');
assert.notEqual(HABEA.uzleg.hoist.url, HABEA.uzleg.gondola.url, 'хуучин люльк шалгалтаас тусдаа эх');

/* Газрын зургийн давхарга — бусад үзлэгийн давхаргатай ижил хэв */
const id = HABEA_UZLEG_LAYER_ID.hoist;
assert.equal(id, 'habea:uzHoist');
const L = LAYER_BY_ID[id];
assert.ok(L, 'давхарга алга');
assert.equal(L.url, HABEA.uzleg.hoist.url, 'давхарга ба самбар нэг эх');
assert.ok(L.auth && L.noZone && L.geom === 'point', 'нэвтэрсэн хэрэглэгчид, бүсгүй цэг');
const hues = Object.values(HABEA_UZLEG_LAYER_ID).filter((x) => x !== id).map((x) => LAYER_BY_ID[x]?.hue);
assert.ok(!hues.includes(L.hue), `өнгө бусад үзлэгээс ялгаатай: ${L.hue}`);

/* Самбар: төрөл, богино нэр, ачаалагч */
const uz = src('./habeaUzleg.tsx');
assert.match(uz, /\| 'gondola' \| 'hoist' \| 'tower'/, 'UzlegKind-д hoist');
assert.match(uz, /hoist: \(\) => tr\('Дүүжинт өргүүрийн асуумж'\)/, 'богино нэр');
assert.match(uz, /hoist: cached\(\(\) => loadPrivate\(HABEA\.uzleg\.hoist\.url\)/, 'ачаалагч');

/* «Мэдээлэл» цэс — люльк шалгалтын дараа */
const hab = src('./Habea.tsx');
const gi = hab.indexOf("{ key: 'gondola', label: UZLEG_SHORT.gondola");
const hi = hab.indexOf("{ key: 'hoist', label: UZLEG_SHORT.hoist");
assert.ok(gi > 0 && hi > gi && hi < hab.indexOf("{ key: 'tower', label: UZLEG_SHORT.tower"), '«Мэдээлэл»-ийн мөр');

/* «Тайлан татах» — асуумжийн жагсаалт ба файлын нэр */
const ex = src('./UzlegExport.tsx');
assert.match(ex, /'gondola', 'hoist', 'tower',\s*\];/, 'тайлангийн асуумжид');
assert.match(ex, /hoist: 'Дүүжинт өргүүрийн асуумж',/, 'файлын нэр');

console.log('✓ habeaHoist: эх, давхарга, «Мэдээлэл», тайлан');
