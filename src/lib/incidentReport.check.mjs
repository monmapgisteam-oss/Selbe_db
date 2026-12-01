/**
 * ОСОЛ, ЗӨРЧЛИЙН ТАЙЛАН (2026-11-30, хэрэглэгч: «осол зөрчлийн мэдээллийг тайлан татах хэсэгт оруулмаар, тайлан нь
 * татагддаг байх») — мөрийн загвар (`habeaIncident`), нэгтгэл, PDF, Excel, цонхны холболт.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs src/lib/incidentReport.check.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installDom } from './audienceReport.fixture.mjs';

installDom();
const { normIncident, incKindClass, INC_KIND_HUE } = await import('./habeaIncident.ts');
const { summarizeIncidents, byKind, byMonth, buildIncidentPdf, buildIncidentXlsx } = await import('./incidentReport.ts');

/* Мөрийн загвар — кодлогдсон домэйн нэр, «Бусад» → `<field>_other`, хоосон төрөл */
const dom = {
  field_12: new Map([['osol', 'Осол'], ['zurchil', 'Зөрчил']]),
  field_7: new Map([['t1', 'Эмнэлгийн тусламж авсан гэмтэл']]),
};
const D = Date.UTC(2026, 10, 20, 2);
const r = (o) => normIncident({ objectid: 1, field_22: D, field_6: 'Багц 2.1', ...o }, dom);
assert.equal(r({ field_12: 'osol' }).kind, 'Осол', 'домэйн нэрээр');
assert.equal(r({ field_12: 'zurchil' }).kind, 'Зөрчил');
assert.equal(r({ field_12: null }).kind, '—', 'хоосон');
assert.equal(r({ field_12: 'other', field_12_other: 'Осол дөхсөн' }).kind, 'Осол дөхсөн', '«Бусад» → _other');
assert.equal(r({ field_7: 't1' }).type, 'Эмнэлгийн тусламж авсан гэмтэл');
/* 2026-11-30 (хэрэглэгч: «тусдаа»): «Осол дөхсөн» нь осол биш — тусдаа ангилал */
assert.deepEqual(['Осол', 'osol', 'Зөрчил', 'zurchil', '—', 'Осол дөхсөн', 'осол дөхсөн', 'Дөхсөн осол', 'near miss'].map(incKindClass),
  ['osol', 'osol', 'zurchil', 'zurchil', 'none', 'near', 'near', 'near', 'near']);

/* Нэгтгэл */
const items = [
  { ...r({ field_12: 'osol', field_7: 't1' }), oid: 3, d: D, company: 'Монкон', cause: 'Хамгаалах хэрэгсэл', info: 'Гараа гэмтээсэн', reason: '—', action: 'Сургалт' },
  { ...r({ field_12: 'zurchil' }), oid: 2, d: Date.UTC(2026, 9, 5), company: 'Монкон' },
  { ...r({ field_12: 'zurchil' }), oid: 4, d: Date.UTC(2026, 9, 6), company: '—' },
  { ...r({ field_12: null }), oid: 5, d: 0 },
];
assert.deepEqual(summarizeIncidents(items), { total: 4, osol: 1, near: 0, zurchil: 2, none: 1 });
/* «Осол дөхсөн» тусдаа тоологдоно — «Осол»-ын тоонд орохгүй */
assert.deepEqual(summarizeIncidents([...items, { ...r({ field_12: 'other', field_12_other: 'Осол дөхсөн' }), oid: 9, d: 0 }]),
  { total: 5, osol: 1, near: 1, zurchil: 2, none: 1 });
assert.deepEqual(byKind(items).map((b) => [b.label, b.value, b.color]),
  [['Осол', 1, INC_KIND_HUE.osol], ['Зөрчил', 2, INC_KIND_HUE.zurchil], ['Төрөл заагаагүй', 1, INC_KIND_HUE.none]]);
assert.deepEqual(byKind(items.slice(0, 2)).map((b) => b.label), ['Осол', 'Зөрчил'], 'заагаагүй 0 бол харагдахгүй');
assert.deepEqual(byMonth(items).map((b) => [b.label, b.value]), [['2026-10', 2], ['2026-11', 1], ['Огноогүй', 1]], 'он-сарын дарааллаар');

/* PDF */
const meta = { period: '2026-10-01 – 2026-11-30', pkgs: ['Багц 2.1'], kinds: [], now: Date.UTC(2026, 10, 30, 4) };
const pdf = JSON.stringify(buildIncidentPdf(items, meta, null));
for (const s of ['HSE Incident Report', 'Осол, зөрчлийн тайлан', 'Багц: Багц 2.1', 'Нийт бүртгэл', '"1 (25.00%)"', '"2 (50.00%)"',
  'Төрөл (осол / зөрчил) заагаагүй бүртгэл: 1', 'Осол / зөрчил', 'Шалтгааны төрөл', 'Компаниар', 'Сараар',
  'Дэлгэрэнгүй жагсаалт (4)', 'Эмнэлгийн тусламж авсан гэмтэл', 'Гараа гэмтээсэн', 'Авсан арга хэмжээ', 'огноогүй']) {
  assert.ok(pdf.includes(s), `PDF: ${s}`);
}
assert.ok(JSON.stringify(buildIncidentPdf([], meta, null)).includes('Сонгосон шүүлтэд бүртгэл алга'), 'хоосон тайлан');
/* 2026-11-30 (хэрэглэгч): PDF-д зураг — бүртгэлийн доор, мөрөнд 4, татагдаагүй нь алгасагдана */
{
  const { incidentPdfRefs } = await import('./incidentReport.ts');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
  const refs = Array.from({ length: 6 }, (_, k) => ({ url: `u${k}`, png: true }));
  const photos = new Map([[3, refs], [2, [{ url: 'u0', png: true }, { url: 'gone', png: true }]]]);
  const img = new Map(refs.map((p) => [p.url, { data: png, bytes: null, w: 1, h: 1, png: true }]));
  assert.equal(incidentPdfRefs(photos).length, 7, 'давхардалгүй лавлагаа (u0 хоёр бүртгэлд)');
  assert.ok(incidentPdfRefs(photos).every((x) => x.max === 900), 'үзлэгийн PDF-тэй ижил хэмжээ');
  const doc = buildIncidentPdf(items, meta, null, photos, img);
  const js = JSON.stringify(doc);
  assert.equal(js.split('"image":"data:image/png').length - 1, 7, '6 + 1 зураг (татагдаагүй «gone» алгасав)');
  assert.ok(js.includes('Зураг 6'), 'дугаартай');
  const blocks = doc.content.filter((c) => c && typeof c === 'object' && 'unbreakable' in c && Array.isArray(c.stack));
  const six = blocks.find((b) => JSON.stringify(b).includes('Зураг 6'));
  assert.equal(six.unbreakable, false, '4-өөс олон зурагтай блок хуудсаар хуваагдаж болно');
  assert.ok(blocks.filter((b) => b !== six).every((b) => b.unbreakable === true), 'бусад нь бүтнээрээ');
  assert.ok(!JSON.stringify(buildIncidentPdf(items, meta, null)).includes('"image"'), 'зураг өгөөгүй бол зураггүй');
}
assert.ok(JSON.stringify(buildIncidentPdf(items, { ...meta, kinds: ['osol'] }, null)).includes('·   Осол"'), 'сонгосон осол/зөрчил толгойд');

/* Excel — хүчинтэй zip (PK), «Осол, зөрчил» хуудас */
const xl = buildIncidentXlsx(items, meta);
assert.ok(xl instanceof Uint8Array && xl[0] === 0x50 && xl[1] === 0x4b, 'xlsx (zip)');
const xs = Buffer.from(xl).toString('latin1');
assert.ok(xs.includes('xl/worksheets/sheet1.xml'), 'нэг хуудас');

/* 2026-11-30 (аудит): хавсралтын жагсаалтын алдаа чимээгүй биш — унасан багцын бүртгэлийн тоо, бусад нь зурагтай */
{
  const { loadIncidentPhotos } = await import('./incidentReport.ts');
  const many = Array.from({ length: 150 }, (_, k) => ({ ...items[0], oid: k + 1 }));
  const calls = [];
  const load = async (_url, oids) => {
    calls.push(oids.length);
    if (oids[0] > 100) throw new Error('rate limit');
    return new Map(oids.map((o) => [o, [{ id: 7, keywords: '', contentType: 'image/jpeg' }, { id: 8, keywords: '', contentType: 'application/pdf' }]]));
  };
  const { photos, failedRecords } = await loadIncidentPhotos(many, load);
  assert.deepEqual(calls, [100, 50], '100-гаар багцлана');
  assert.equal(failedRecords, 50, '2-р багц унасан — 50 бүртгэл');
  assert.equal(photos.size, 100, '1-р багцын зураг үлдэнэ');
  assert.equal(photos.get(1).length, 1, 'зөвхөн image/*');
  const none = await loadIncidentPhotos([], load);
  assert.equal(none.failedRecords, 0, 'хоосон');
}

/* Цонх ба холболт */
const dlg = readFileSync(new URL('../modules/IncidentExport.tsx', import.meta.url), 'utf8');
assert.ok(dlg.includes('loadIncidents()') && dlg.includes('scope.includes(r.bagtsK)'), 'бүх бүртгэл · эрхийн хүрээгээр');
assert.ok(dlg.includes('label: pkgLabel.get(k) ?? k, n: 0'), 'хугацаанд бүртгэлгүй болсон сонгосон багц — түлхүүр биш нэрээр');
assert.ok(dlg.includes('buildIncidentPdf(chosen, meta, logo, photos, images)') && dlg.includes('buildIncidentXlsx(chosen, meta, photos, images)'), 'PDF · Excel — хоёулаа зурагтай');
assert.match(dlg, /loadPhotoImages\(incidentPdfRefs\(photos\), \{\s*mode: 'pdf',/, 'PDF-д data URL');
/* 2026-11-30 (аудит): HEIC ба хавсралтын жагсаалтын алдаа — PDF, Excel хоёуланд анхааруулна (`UzlegExport`-ийн адил) */
assert.equal(dlg.split('const { images, failed, heic } = await loadPhotoImages(').length - 1, 2, 'HEIC-ийг хоёр форматад уншина');
assert.equal(dlg.split('warnPhotos(failedRecords, failed.length, heic.length);').length - 1, 2, 'анхааруулга хоёр форматад');
assert.ok(dlg.includes("tr('{0} зураг HEIC — хөрвүүлэх боломжгүй', num(heicN))"), 'HEIC анхааруулга');
assert.ok(dlg.includes("tr('{0} бүртгэлийн зураг татагдсангүй', num(records))"), 'жагсаалт нь татагдаагүй бүртгэл');
const uz = readFileSync(new URL('../modules/UzlegExport.tsx', import.meta.url), 'utf8');
/* 2026-11-30 (хэрэглэгч): «зөвхөн захиалагч л татна» — «ХАБЭА-ийн бүртгэл оруулах» (`habeaData`) эрхтэйд; товч ба цонх хоёуланд */
assert.ok(uz.includes("onIncident={canIncident ? () => setOpen('inc') : undefined}"), 'эрхгүйд «Осол, зөрчил» товч харагдахгүй');
assert.ok(uz.includes("{open === 'inc' && canIncident && <IncidentExportDialog scope={scope}"), 'эрхгүйд цонх нээгдэхгүй, хүрээ дамжина');
assert.ok(uz.includes('canIncident = false'), 'анхдагч — хаалттай');
const habea = readFileSync(new URL('../modules/Habea.tsx', import.meta.url), 'utf8');
assert.ok(habea.includes("hasCap(user?.username, 'habeaData')") && habea.includes('canIncident={canEnter}'), 'эрх = «ХАБЭА-ийн бүртгэл оруулах»');
assert.ok(habea.includes("from '@/lib/habeaIncident'"), 'хуудас ба тайлан нэг мөрийн загвар');

/* 2026-12-01: PDF-ийн «Нийт» — «Осол дөхсөн» байвал тусдаа нүд (нийтэд ордог ч «Осол»/«Зөрчил»-д ордоггүй — чимээгүй алга болохгүй) */
{
  const nearItem = { ...r({ field_12: 'other', field_12_other: 'Осол дөхсөн' }), oid: 9, d: D };
  const withNear = buildIncidentPdf([...items, nearItem], meta, null);
  const nijt = JSON.stringify(withNear.content.find((c) => c && c.table && JSON.stringify(c).includes('Нийт бүртгэл')));
  assert.ok(nijt.includes('"Осол дөхсөн"') && nijt.includes('"1 (20.00%)"'), '«Осол дөхсөн» нүд хувьтайгаа');
  assert.ok(nijt.includes('"widths":["*","*","*","*"]'), '4 нүд');
  const noNear = JSON.stringify(buildIncidentPdf(items, meta, null).content.find((c) => c && c.table && JSON.stringify(c).includes('Нийт бүртгэл')));
  assert.ok(!noNear.includes('Осол дөхсөн') && noNear.includes('"widths":["*","*","*"]'), 'осол дөхсөнгүй бол 3 нүд');
}

console.log('✅ incidentReport.check: OK');
