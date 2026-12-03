/**
 * ӨГӨГДЛИЙН КАТАЛОГИЙН ШАЛГУУР.
 *
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/dataCatalog.check.mjs
 *
 * Ямар БОДИТ алдаанаас хамгаалж байгаа вэ (2026-09-25):
 *
 *  1. ШИНЭ ДАВХАРГА КАТАЛОГООС ДУТАХ. `LAYERS`-д нэмэгдсэн давхарга каталогт
 *     ороогүй бол «Системийн баримт» нь эх сурвалжийн бүрэн жагсаалт биш болно.
 *  2. ДАВХАРДСАН id. Шатлалын холбоос (`ref`) аль мөр рүү үсрэхээ id-аар олдог.
 *  3. ҮХСЭН ХОЛБООС. `ref` нь байхгүй id руу заавал дархад юу ч болохгүй.
 *  4. ХААЛТТАЙ ҮЙЛЧИЛГЭЭ (499) тугаа алдах — «хаалттай 2
 *     үйлчилгээ»: `Selbe_guitsetgel_consolidated`, `Selbe_ET_20260721`.
 *  5. `Bagts_*` хуудас бүр мөртэй эсэх (2026-10-23: QAQC хасагдсан).
 */

import assert from 'node:assert/strict';
import { dataCatalog, CAT_GROUPS, CLOSED_SERVICES, CLOSED_WITH_ROWS, searchText } from './dataCatalog.ts';
import { LAYERS, VIEWS } from './services.ts';
import { PKGS } from '../modules/sheet/bagts.pkg.ts';

const cat = dataCatalog();
assert.ok(cat.length > 50, `каталог хэт цөөн: ${cat.length}`);

/* ── 2. id давтагдашгүй ── */
const ids = cat.map((e) => e.id);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
assert.deepEqual(dup, [], `давхардсан id: ${dup.join(', ')}`);
const byId = new Set(ids);

/* ── 1. LAYERS бүр каталогт ── */
const covered = new Set(cat.flatMap((e) => e.aliases));
const missing = LAYERS.map((l) => l.id).filter((id) => !covered.has(id));
assert.deepEqual(missing, [], `каталогт ороогүй LAYERS id: ${missing.join(', ')}`);

/* ── 5. Bagts_* ── */
for (const p of PKGS) assert.ok(byId.has(`bagts:${p.key}`), `Bagts хуудас дутуу: ${p.key}`);
assert.equal(PKGS.length, 64, `Bagts_* хуудасны тоо өөрчлөгдсөн: ${PKGS.length}`);
assert.ok(![...byId.keys()].some((id) => id.startsWith('qaqc')), 'QAQC мөр каталогт үлдсэн');

/* ── 3. шатлалын холбоос ── */
const groups = new Set(CAT_GROUPS.map((g) => g.key));
const viewKeys = new Set(VIEWS.map((v) => v.key));
for (const e of cat) {
  assert.ok(groups.has(e.group), `${e.id}: танигдаагүй бүлэг ${e.group}`);
  assert.ok(e.name && e.name.trim(), `${e.id}: нэргүй`);
  assert.ok(e.service && e.service.trim(), `${e.id}: үйлчилгээний нэргүй`);
  assert.ok(e.purpose().trim().length > 5, `${e.id}: зориулалт хоосон`);
  const chain = e.chain();
  assert.ok(chain.length >= 2, `${e.id}: шатлал 2-оос цөөн алхамтай`);
  for (const s of chain) {
    assert.ok(s.label && s.label.trim(), `${e.id}: хоосон алхам`);
    for (const part of [s, ...(s.with ?? [])]) {
      if (part.ref) {
        assert.ok(byId.has(part.ref), `${e.id}: «${part.label}» → байхгүй мөр ${part.ref}`);
        assert.notEqual(part.ref, e.id, `${e.id}: өөр рүүгээ заасан алхам`);
      }
    }
  }
  for (const v of e.views) assert.ok(viewKeys.has(v), `${e.id}: танигдаагүй харагдац ${v}`);
  assert.equal(typeof searchText(e), 'string');
}

/* ── 4. хаалттай үйлчилгээ ── */
for (const svc of CLOSED_WITH_ROWS) assert.ok(CLOSED_SERVICES.includes(svc), `CLOSED_WITH_ROWS ⊄ CLOSED_SERVICES: ${svc}`);
for (const svc of CLOSED_SERVICES) {
  const hit = cat.filter((e) => e.service === svc || (e.url ?? '').includes(`/${svc}/`));
  if (CLOSED_WITH_ROWS.includes(svc)) assert.ok(hit.length > 0, `хаалттай үйлчилгээ каталогт алга: ${svc}`);
  for (const e of hit) assert.equal(e.closed, true, `${e.id}: ${svc} устгагдсан (400) тугагүй`);
}
for (const e of cat.filter((x) => x.closed)) {
  assert.ok(
    CLOSED_SERVICES.some((svc) => e.service === svc),
    `${e.id}: хаалттай гэж тэмдэглэсэн ч CLOSED_SERVICES-д байхгүй (${e.service})`,
  );
}

/* ── 6. 2026-10-20: «Чанарын баримт» каталогийн мөр системээс ХАСАГДСАН — шалгуур хасагдав. */
{
  assert.ok(!cat.some((x) => x.id === 'chanar'), 'chanar мөр хасагдсан байх ёстой');
}

/* ── Нэг физик давхарга = нэг мөр ── */
const urls = cat.map((e) => e.url).filter(Boolean).map((u) => decodeURIComponent(u).toLowerCase().replace(/\/+$/, ''));
const dupUrl = urls.filter((x, i) => urls.indexOf(x) !== i);
assert.deepEqual(dupUrl, [], `нэг хаяг хоёр мөрөнд: ${dupUrl.join(', ')}`);

/* 2026-11-06: батлах урсгалын хүснэгтүүд — кодын бодит хаяг; «код өөрөө үүсгэнэ» гэсэн худал тэмдэглэлгүй */
for (const [id, layer] of [['ajil-batlah', '189'], ['huvaari-batlah', '192'], ['obyem-batlah', '193']]) {
  const e = cat.find((x) => x.id === id);
  assert.ok(e, `${id} алга`);
  assert.equal(e.service, 'Guitsetgel_talbe', `${id}: хуучин үйлчилгээний нэр`);
  assert.equal(e.layer, layer, `${id}: давхарга`);
  assert.ok(e.url?.endsWith(`/Guitsetgel_talbe/FeatureServer/${layer}`), `${id}: хаяг ${e.url}`);
  assert.ok(!/createService|хайж олно/.test(e.note ?? ''), `${id}: хуучин тэмдэглэл`);
}
/* 2026-11-06: ХАБЭА-ын 10 эх — «Хяналт» уншдаг; «ерөнхий төлөвлөгөөний давхарга» биш */
for (const id of ['habea:action', 'habea:uzGmn', 'habea:uzEnv', 'habea:uzCold', 'habea:uzFire', 'habea:uzHazard', 'habea:uzAutocrane', 'habea:uzPump', 'habea:uzHoist', 'habea:uzBuildHoist', 'habea:uzTower']) {
  const e = cat.find((x) => x.id === `lyr:${id}`);
  assert.ok(e, `${id} каталогт алга`);
  assert.ok(e.views.includes('habea'), `${id}: ХАБЭА харагдац алга`);
  assert.ok(!/Ерөнхий төлөвлөгөөний давхарга/.test(e.purpose()), `${id}: ${e.purpose()}`);
}

console.log(`✓ dataCatalog: ${cat.length} мөр · LAYERS ${LAYERS.length}/${LAYERS.length} · хаалттай ${cat.filter((e) => e.closed).length}`);
