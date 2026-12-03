/**
 * ӨРГҮҮРИЙН ХОЁР АСУУМЖ (2026-12-03, хэрэглэгч: «ХАБЭА хуудасны Мэдээлэл хэсэгт шинээр нэмээд, тайлан нь татагддаг»).
 *
 *   'hoist'      — «Дүүжинт өргүүрийн асуумж»  `service_1654c6b3be4f4f16b09713227fca1741` (`hse_gondola_hoist`)
 *   'buildHoist' — «Барилгын өргүүрийн асуумж» `service_edb7417c4a72406893d6f81f6b22eaec` (`hse_construction_hoist`)
 *
 * Бусад үзлэгийн маягттай нэг механизм: «Мэдээлэл» цэс, үзлэгийн самбар, газрын зургийн давхарга, «Тайлан татах».
 *
 * Ажиллуулах: node --experimental-transform-types --import ./tools/ts-alias.mjs src/modules/habeaHoist.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HABEA, HABEA_UZLEG_LAYER_ID, LAYER_BY_ID } from '../lib/services.ts';

const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const uz = src('./habeaUzleg.tsx');
const hab = src('./Habea.tsx');
const ex = src('./UzlegExport.tsx');

const FORMS = [
  { kind: 'hoist', svc: 'service_1654c6b3be4f4f16b09713227fca1741', title: 'Дүүжинт өргүүрийн асуумж', layer: 'habea:uzHoist' },
  { kind: 'buildHoist', svc: 'service_edb7417c4a72406893d6f81f6b22eaec', title: 'Барилгын өргүүрийн асуумж', layer: 'habea:uzBuildHoist' },
];

for (const f of FORMS) {
  /* Эх үйлчилгээ ба гарчиг — ArcGIS-ийн маягтын нэр */
  const def = HABEA.uzleg[f.kind];
  assert.ok(def?.url.endsWith(`/${f.svc}/FeatureServer/0`), `${f.kind} хаяг: ${def?.url}`);
  assert.equal(def.title, f.title);

  /* Газрын зургийн давхарга — бусад үзлэгийн давхаргатай ижил хэв, өөр өнгө */
  assert.equal(HABEA_UZLEG_LAYER_ID[f.kind], f.layer);
  const L = LAYER_BY_ID[f.layer];
  assert.ok(L, `${f.layer} давхарга алга`);
  assert.equal(L.url, def.url, `${f.kind}: давхарга ба самбар нэг эх`);
  assert.ok(L.auth && L.noZone && L.geom === 'point', `${f.kind}: нэвтэрсэн хэрэглэгчид, бүсгүй цэг`);
  const hues = Object.values(HABEA_UZLEG_LAYER_ID).filter((x) => x !== f.layer).map((x) => LAYER_BY_ID[x]?.hue);
  assert.ok(!hues.includes(L.hue), `${f.kind}: өнгө бусад үзлэгээс ялгаатай (${L.hue})`);

  /* Самбар: богино нэр, ачаалагч */
  assert.ok(uz.includes(`${f.kind}: () => tr('${f.title}')`), `${f.kind}: богино нэр`);
  assert.ok(uz.includes(`${f.kind}: cached(() => loadPrivate(HABEA.uzleg.${f.kind}.url)`), `${f.kind}: ачаалагч`);

  /* «Тайлан татах» — файлын нэр */
  assert.ok(ex.includes(`${f.kind}: '${f.title}',`), `${f.kind}: файлын нэр`);
}

/* Төрөл ба жагсаалтууд — автопомпын дараа, цамхагт краны өмнө */
assert.match(uz, /\| 'pump' \| 'hoist' \| 'buildHoist' \| 'tower'/, 'UzlegKind');
assert.match(ex, /'pump', 'hoist', 'buildHoist', 'tower',\s*\];/, 'тайлангийн асуумжид');
const at = (k) => hab.indexOf(`{ key: '${k}', label: UZLEG_SHORT.${k}`);
assert.ok(at('pump') > 0 && at('pump') < at('hoist') && at('hoist') < at('buildHoist') && at('buildHoist') < at('tower'), '«Мэдээлэл»-ийн дараалал');

/* 2026-12-03 (хэрэглэгч): хуучин «Люльк (дүүжинт өргүүр) шалгалт» (`service_0cf2eaedd0374eca8cca2f59cb22b95e`)-ийн
   мэдээллийг бүрэн хассан — «Мэдээлэл», газрын зураг, тайлан, каталог */
assert.equal(HABEA.uzleg.gondola, undefined, 'хуучин люльк шалгалт хасагдсан');
assert.equal(HABEA_UZLEG_LAYER_ID.gondola, undefined, 'хуучин давхаргын холбоос хасагдсан');
assert.equal(LAYER_BY_ID['habea:uzGondola'], undefined, 'хуучин давхарга хасагдсан');
for (const p of ['./habeaUzleg.tsx', './Habea.tsx', './UzlegExport.tsx', '../lib/services/env.ts', '../lib/services/layers.ts', '../lib/dataCatalog.ts']) {
  assert.ok(!/\bgondola\b|uzGondola|0cf2eaedd0374eca8cca2f59cb22b95e|Люльк/i.test(src(p)), `${p}: хуучин люльк шалгалтын үлдэгдэл`);
}

console.log('✓ habeaHoist: өргүүрийн 2 асуумж — эх, давхарга, «Мэдээлэл», тайлан · люльк шалгалт хасагдсан');
