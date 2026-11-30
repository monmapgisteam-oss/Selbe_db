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

/* 4. Төлөв — анхдагч нь хаалтгүй */
assert.equal(B.isStaleBuild(), false);
B._setStale(true);
assert.equal(B.isStaleBuild(), true);
B._setStale(false);

/* 5. Deploy нь `out/version.json`-ийг бичдэг (эх нь энэ файл) */
const fs = await import('node:fs');
const wf = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
assert.match(wf, /out\/version\.json/, 'deploy.yml: version.json бичигдэх ёстой');
assert.ok(wf.indexOf('out/version.json') > wf.indexOf('npm run build'), 'version.json нь build-ийн ДАРАА');

console.log('✅ buildCheck — хуучин хувилбараас бичихгүй');
