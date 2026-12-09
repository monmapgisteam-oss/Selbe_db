/**
 * ХУУЧИН ХУВИЛБАРААС БИЧИХИЙГ ХААХ (2026-11-30) — `buildCheck`-ийн цэвэр хэсэг ба бичилтийн хариу.
 */
import assert from 'node:assert/strict';

const B = await import('./buildCheck.ts');
const { isWriteEndpoint } = await import('./authToken.ts');

/* 1. Хувилбарын харьцуулалт — хоёулаа зөв SHA, ялгаатай үед л хоцорсон */
const A = 'a'.repeat(40);
const C = 'c'.repeat(40);
assert.equal(B.isOutdated(A, C), true, 'өөр SHA → хоцорсон');
assert.equal(B.isOutdated(A, A), false, 'ижил SHA → шинэ');
assert.equal(B.isOutdated(A, A.toUpperCase()), false, 'том/жижиг үсэг хамаарахгүй');
assert.equal(B.isOutdated(A, ` ${A} `), false, 'зай хамаарахгүй');
assert.equal(B.isOutdated('', C), false, 'dev (SHA алга) → хэзээ ч хаахгүй');
assert.equal(B.isOutdated('dev', C), false);
assert.equal(B.isOutdated(A, ''), false, 'version.json хоосон → хаахгүй');
assert.equal(B.isOutdated(A, null), false);
assert.equal(B.isOutdated(A, 'not-a-sha'), false, 'эвдэрсэн утга → хаахгүй');
assert.equal(B.isOutdated(A, 123), false);
assert.equal(B.isOutdated(A.slice(0, 7), C.slice(0, 7)), true, 'товч SHA ч болно');

/* 2. Хаах хариу — ArcGIS-ийн алдааны хэлбэр (дуудагч `error.message`-ийг харуулна) */
const r = B.staleWriteResponse();
assert.equal(r.status, 200);
const j = await r.json();
assert.equal(j.error.code, 409);
assert.match(j.error.message, /шинэчлэгдсэн/);

/* 3. Бичих endpoint-ийг таних — хаалт зөвхөн эдгээрт */
for (const u of [
  'https://gis.selbecity.mn/map/rest/services/Hosted/Guitsetgel_talbe/FeatureServer/187/applyEdits',
  'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/addFeatures?f=json',
  'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/12/addAttachment',
]) assert.equal(isWriteEndpoint(u), true, u);
for (const u of [
  'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/query',
  '/version.json?t=1',
]) assert.equal(isWriteEndpoint(u), false, u);

/* 3б. 2026-12-09 (01-14): dev токены унших төгсгөлийн зөвшөөрөгдсөн жагсаалт — жагсаалтад ороогүй шинэ бичих төгсгөл хаалттай */
{
  const { isDevReadEndpoint } = await import('./authToken.ts');
  for (const u of [
    'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/query',
    'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0',
    'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/12/attachments/3',
    'https://gis.selbecity.mn/portal/sharing/rest/content/items/abc/data?f=json',
    'https://gis.selbecity.mn/portal/sharing/rest/search',
  ]) assert.equal(isDevReadEndpoint(u), true, u);
  for (const u of [
    'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/applyEdits',
    'https://gis.selbecity.mn/map/rest/services/Hosted/X/FeatureServer/0/newWriteOp',
    'https://gis.selbecity.mn/portal/sharing/rest/content/users/u/items/abc/updateThumbnail',
  ]) assert.equal(isDevReadEndpoint(u), false, u);
}

/* 4. Төлөв — анхдагч нь хаалтгүй */
assert.equal(B.isStaleBuild(), false);
B._setStale(true);
assert.equal(B.isStaleBuild(), true);
B._setStale(false);

/* 4б. Эхэлсэн үйлдлийг дуусгах хугацаа (2026-11-30, аудит) — хаалт олон алхамт үйлдлийн дунд асахад буцаах алхам хаагдахгүй */
{
  const T = 1_000_000;
  assert.equal(B.graceEnd(T, 0, 0), 0, 'бичилт огт яваагүй → шууд хаана');
  assert.equal(B.graceEnd(T, T - 60_000, 0), 0, 'сүүлийн бичилт хуучин → шууд хаана');
  assert.equal(B.graceEnd(T, T - 5_000, 0), T + 20_000, 'дөнгөж бичсэн → 20 сек');
  assert.equal(B.graceEnd(T, 0, 1), T + 20_000, 'бичилт явж байна → 20 сек');
  assert.equal(B.blocksWrite(false, T, 0), false, 'хоцроогүй → хаахгүй');
  assert.equal(B.blocksWrite(true, T, 0), true, 'хоцорсон, хугацаагүй → хаана');
  assert.equal(B.blocksWrite(true, T + 19_999, T + 20_000), false, 'хугацааны дотор → нэвтрүүлнэ');
  assert.equal(B.blocksWrite(true, T + 20_000, T + 20_000), true, 'хугацаа дууссан → хаана (сунгагдахгүй)');
}

/* 5. Deploy нь `out/version.json`-ийг бичдэг (эх нь энэ файл) */
const fs = await import('node:fs');
const wf = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
assert.match(wf, /out\/version\.json/, 'deploy.yml: version.json бичигдэх ёстой');
assert.ok(wf.indexOf('out/version.json') > wf.indexOf('npm run build'), 'version.json нь build-ийн ДАРАА');

console.log('✅ buildCheck — хуучин хувилбараас бичихгүй');
