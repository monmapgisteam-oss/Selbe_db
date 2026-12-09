/**
 * ХҮСНЭГТ РҮҮ БИЧИХ (`tableWrite.applyAll`) — ЗАН ТӨЛВИЙН ШАЛГУУР, хиймэл `fetch`-тэй.
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/tableWrite.check.mjs
 *
 * Хамгаалж буй алдаа:
 *   1. «Хадгалагдлаа» гэж ХУДЛАА хэлэх — ArcGIS мөр бүрийн үр дүнг тусад нь буцаадаг;
 *      HTTP 200 дотор `success:false` мөр, эсвэл ДУТУУ/хоосон массив ирж болно.
 *   2. Тоолуур буруу — `n` нь нэмсэн + зассан + устгасан, `oids` нь ЗӨВХӨН нэмсэн.
 *   3. Серверийн талбар (`OBJECTID` · `GlobalID` · `Shape__*`) нэмэх мөрөөр явж хүсэлт бүхэлдээ унах.
 *   4. `geometry` АТРИБУТ болж явах (ArcGIS татгалзана).
 *   5. Атомын бус илгээлт — гурван төрөл НЭГ `applyEdits`, `rollbackOnFailure=true`.
 *   6. 200-аар ирдэг `{error}` биеийг амжилт гэж үзэх (ArcGIS REST-ийн занга).
 */
import assert from 'node:assert/strict';
import { applyAll } from '@/lib/tableWrite';

/* 2026-12-09 (01-7): `applyAll`-ийн эрхийн аргумент заавал */
const SYS = { system: 'test' };
const URL0 = 'https://example.invalid/arcgis/rest/services/Fin/FeatureServer/3';

let pass = 0;
const ok = (name, cond, detail = '') => {
  assert.ok(cond, `✗ ${name}${detail ? ' · ' + detail : ''}`);
  console.log('  ✓', name);
  pass += 1;
};

/** `fetch`-ийг түр сольж `fn`-ийг ажиллуулна; явсан хүсэлтүүдийг буцаана */
const realFetch = globalThis.fetch;
async function withFetch(reply, fn) {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? '')) });
    return { ok: true, status: 200, json: async () => structuredClone(reply) };
  };
  try {
    return { sent, out: await fn() };
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.log('\n1. Хоосон засвар — сүлжээнд залгахгүй');
{
  const { sent, out } = await withFetch({}, () => applyAll(URL0, 'objectid', {}, SYS));
  ok('{ n: 0, oids: [] }', out.n === 0 && out.oids.length === 0);
  ok('хүсэлт явсангүй', sent.length === 0);
}

console.log('\n2. Нэмэх · засах · устгах — НЭГ хүсэлт, тоолуур зөв');
{
  const GEOM = { x: 1, y: 2, spatialReference: { wkid: 102100 } };
  const { sent, out } = await withFetch(
    {
      addResults: [{ success: true, objectId: 101 }, { success: true, objectId: 102 }],
      updateResults: [{ success: true, objectId: 7 }],
      deleteResults: [{ success: true, objectId: 9 }, { success: true, objectId: 10 }],
    },
    () => applyAll(URL0, 'objectid', {
      adds: [
        { objectid: 55, globalid: '{x}', SHAPE__Area: 3, ner: 'А', dun: 10, geometry: GEOM },
        { ner: 'Б', dun: 20 },
      ],
      updates: [{ objectid: 7, dun: 30, last_edited_date: 123 }],
      deletes: [9, 10],
    }, SYS),
  );
  ok('нэг л хүсэлт (атом)', sent.length === 1, `${sent.length}`);
  const b = sent[0].body;
  ok('`/applyEdits` руу', sent[0].url.endsWith('/applyEdits'), sent[0].url);
  ok('rollbackOnFailure=true', b.get('rollbackOnFailure') === 'true');
  const adds = JSON.parse(b.get('adds'));
  ok('нэмэх мөрөөс серверийн талбар хасагдав', !('objectid' in adds[0].attributes)
    && !('globalid' in adds[0].attributes) && !('SHAPE__Area' in adds[0].attributes));
  ok('геометр АТРИБУТ биш, тусдаа түлхүүр', adds[0].geometry?.spatialReference?.wkid === 102100
    && !('geometry' in adds[0].attributes));
  ok('геометргүй мөрөнд `geometry` түлхүүр алга', !('geometry' in adds[1]));
  const upd = JSON.parse(b.get('updates'));
  ok('засах мөр OID-оо хадгална, серверийн EditDate хасагдав',
    upd[0].attributes.objectid === 7 && upd[0].attributes.dun === 30 && !('last_edited_date' in upd[0].attributes));
  ok('устгах нь таслалаар', b.get('deletes') === '9,10');
  ok('n = 2 нэмсэн + 1 зассан + 2 устгасан = 5', out.n === 5, `${out.n}`);
  ok('oids = ЗӨВХӨН нэмсэн мөрүүд', out.oids.join(',') === '101,102', out.oids.join(','));
}

console.log('\n3. `success:false` мөр — HTTP 200 байсан ч АЛДАА');
{
  await assert.rejects(
    () => withFetch(
      { updateResults: [{ success: true, objectId: 1 }, { success: false, error: { description: 'Field dun invalid' } }] },
      () => applyAll(URL0, 'objectid', { updates: [{ objectid: 1, dun: 1 }, { objectid: 2, dun: 2 }] }, SYS),
    ),
    /Field dun invalid/,
  );
  ok('засах мөрийн бүтэлгүйтэл серверийн тайлбартайгаа шидэгдэнэ', true);
  await assert.rejects(
    () => withFetch(
      { addResults: [{ success: false }] },
      () => applyAll(URL0, 'objectid', { adds: [{ ner: 'А' }] }, SYS),
    ),
  );
  ok('тайлбаргүй `success:false` ч шидэгдэнэ', true);
}

console.log('\n4. Дутуу/хоосон хариу — «бичигдээгүй» гэж үзнэ');
{
  await assert.rejects(
    () => withFetch(
      { addResults: [{ success: true, objectId: 1 }] },
      () => applyAll(URL0, 'objectid', { adds: [{ ner: 'А' }, { ner: 'Б' }] }, SYS),
    ),
    /1\/2/,
  );
  ok('2 мөр илгээгээд 1 хариу → алдаа (1/2)', true);
  await assert.rejects(
    () => withFetch({}, () => applyAll(URL0, 'objectid', { deletes: [5] }, SYS)),
    /0\/1/,
  );
  ok('хоосон бие (`deleteResults` алга) → алдаа (0/1)', true);
}

console.log('\n5. 200-аар ирдэг `{error}` бие — амжилт БИШ');
{
  await assert.rejects(
    () => withFetch(
      { error: { code: 400, message: 'Unable to complete operation.' } },
      () => applyAll(URL0, 'objectid', { adds: [{ ner: 'А' }] }, SYS),
    ),
  );
  ok('`{ error }` нь шидэгдэнэ', true);
}

console.log('\n6. OID-гүй засах мөр — сүлжээнд залгахаас ӨМНӨ татгалзана');
{
  let sentN = -1;
  await assert.rejects(async () => {
    const r = await withFetch({}, () => applyAll(URL0, 'objectid', { updates: [{ dun: 1 }] }, SYS));
    sentN = r.sent.length;
  });
  ok('шидэв, хүсэлт явсангүй', sentN === -1);
}

console.log('\n7. 2026-12-09 (01-7): эрхийн аргументгүй бичилт — сүлжээнд залгахаас ӨМНӨ татгалзана');
{
  let sentN = -1;
  await assert.rejects(async () => {
    const r = await withFetch({}, () => applyAll(URL0, 'objectid', { adds: [{ ner: 'А' }] }, { system: ' ' }));
    sentN = r.sent.length;
  }, /эрхийн шалгалт/);
  ok('хоосон «system» — шидэв, хүсэлт явсангүй', sentN === -1);
}

console.log(`\n✅ tableWrite.applyAll — ${pass} шалгуур давлаа`);
