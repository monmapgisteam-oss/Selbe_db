/**
 * ХАБЭА — ОСОЛ, ЗӨРЧЛИЙН ТАЙЛАН ТАТАХ (2026-11-30, хэрэглэгч: «осол зөрчлийн мэдээллийг тайлан татах хэсэгт оруулмаар,
 * тайлан нь татагддаг байх»). «Үл нийцлийн мэдээлэл»-ийн тайлантай (`actionReport`) ижил загвар, өнгө:
 *
 *   PDF   — 1) Нийт: бүх бүртгэл · осол · зөрчил (+ төрөл заагаагүй)
 *           2) Төрлөөр (хэвтээ баганан чарт): осол / зөрчил · төрөл · шалтгааны төрөл · багц · компани · сар
 *           3) Дэлгэрэнгүй — бүртгэл бүр нэг блок (огноо · осол/зөрчил · төрөл · багц · компани · шалтгааны төрөл ·
 *              мэдээлэл · шалтгаан · авсан арга хэмжээ · хавсаргасан зураг)
 *   Excel — «Осол, зөрчил» хуудас: бүх мөр, зураг нь мөрийнхөө баруун талд
 *
 * Мөрийн загвар, «Осол / зөрчил» ангилал — хуудастай НЭГ (`habeaIncident`). PDF ба Excel нь Монгол хэлээр.
 */
import type { TDocumentDefinitions, Content } from 'pdfmake/interfaces';
import { HABEA } from '@/lib/services';
import { fmtDateTime, loadUzAttachments, attUrl, uzPhotoRef, type UzAttachment, type UzPhotoRef, type UzImg } from '@/lib/uzlegReport';
import { buildXlsx, type XlsxCell, type XlsxPic, type XlsxSheet } from '@/lib/xlsx';
import { INK, MUTED, BAND, LINE, barChart, badge, countBy, pctTxt, type Bucket, type Obj } from '@/lib/actionReport';
import { INC_KIND_HUE, incKindClass, type Inc, type IncKindClass } from '@/lib/habeaIncident';
import { ubDayKey } from '@/lib/ceo/workforce';

export const INC_KIND_LABEL: Record<IncKindClass, string> = { osol: 'Осол', near: 'Осол дөхсөн', zurchil: 'Зөрчил', none: 'Төрөл заагаагүй' };
/** Цайвар дэвсгэр дээрх тоо — шар (`#eab308`) уншигдахгүй тул бараан шар */
const KIND_INK: Record<IncKindClass, string> = { osol: INC_KIND_HUE.osol, near: '#c2410c', zurchil: '#a16207', none: MUTED };

export type IncidentSummary = { total: number; osol: number; near: number; zurchil: number; none: number };
export function summarizeIncidents(items: readonly Inc[]): IncidentSummary {
  const s: IncidentSummary = { total: items.length, osol: 0, near: 0, zurchil: 0, none: 0 };
  for (const x of items) s[incKindClass(x.kind)] += 1;
  return s;
}

/** «Осол / зөрчил» — осол · зөрчил үргэлж, заагаагүй нь байвал л */
export function byKind(items: readonly Inc[]): Bucket[] {
  const s = summarizeIncidents(items);
  return (['osol', 'near', 'zurchil', 'none'] as const)
    .filter((k) => (k !== 'none' && k !== 'near') || s[k] > 0)
    .map((k) => ({ label: INC_KIND_LABEL[k], value: s[k], color: INC_KIND_HUE[k] }));
}

/** Сараар — он-сарын дарааллаар (ихээс бага руу биш), огноогүй нь төгсгөлд */
export function byMonth(items: readonly Inc[]): Bucket[] {
  const m = new Map<string, number>();
  for (const x of items) { const k = x.d > 0 ? ubDayKey(x.d).slice(0, 7) : 'Огноогүй'; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()]
    .sort((a, b) => (a[0] === 'Огноогүй' ? 1 : b[0] === 'Огноогүй' ? -1 : a[0].localeCompare(b[0])))
    .map(([label, value]) => ({ label, value }));
}

export type IncidentReportMeta = {
  /** «2026-10-31 – 2026-11-30» эсвэл «Бүх хугацаа» */
  period: string;
  /** Сонгосон (эсвэл хязгаартай аккаунтын) багцууд — хоосон = бүгд */
  pkgs: string[];
  /** Сонгосон «Осол / зөрчил» — хоосон = бүгд */
  kinds: IncKindClass[];
  now: number;
};

const val = (v: string) => (v && v !== '—' ? v : '');
const kindsText = (k: readonly IncKindClass[]) => (k.length ? k.map((x) => INC_KIND_LABEL[x]).join(', ') : 'Осол, зөрчил');

/** PDF-ийн зураг — үзлэгийн тайлантай ижил (`uzlegReport.reportContent`): мөрөнд 4, 118pt, дугаартай */
const PDF_PHOTO_MAX = 900;
const PDF_PHOTO_FIT = 118;
const PDF_PHOTOS_PER_ROW = 4;

function photoRows(data: readonly string[]): Obj | null {
  if (!data.length) return null;
  const cells: Obj[] = data.map((d, k) => ({
    stack: [{ image: d, fit: [PDF_PHOTO_FIT, PDF_PHOTO_FIT] }, { text: `Зураг ${k + 1}`, fontSize: 7, color: MUTED, margin: [0, 2, 0, 0] }],
    width: 'auto',
  }));
  const rows: Obj[] = [];
  for (let j = 0; j < cells.length; j += PDF_PHOTOS_PER_ROW) {
    rows.push({ columns: cells.slice(j, j + PDF_PHOTOS_PER_ROW), columnGap: 8, margin: [0, 4, 0, 0] });
  }
  return { stack: rows, margin: [0, 3, 0, 0] };
}

function incBlock(x: Inc, i: number, photoData: readonly string[] = []): Obj {
  const k = incKindClass(x.kind);
  const kv = (key: string, v: string): Obj | null => (val(v) ? { text: [{ text: `${key}: `, color: MUTED }, v], fontSize: 8.5, margin: [0, 1, 0, 1] } : null);
  const left = [kv('Багц', x.bagtsRaw), kv('Компани', x.company)].filter(Boolean) as Obj[];
  const right = [kv('Шалтгааны төрөл', x.cause), kv('Бүртгэлийн №', x.oid > 0 ? String(x.oid) : '')].filter(Boolean) as Obj[];
  const notes = [
    kv('Ослын мэдээлэл', x.info),
    kv('Шалтгаан', x.reason),
    kv('Авсан арга хэмжээ', x.action),
  ].filter(Boolean) as Obj[];
  const pics = photoRows(photoData);
  return {
    /* Нэг мөр зурагтай бол бүтнээр нь дараагийн хуудас руу; олон мөр бол хуудас дундуур хуваагдаж болно (хоосон хуудас үүсгэхгүй) */
    unbreakable: photoData.length <= PDF_PHOTOS_PER_ROW,
    stack: [
      {
        columns: [
          { text: [{ text: `${i}. `, color: MUTED }, { text: x.d > 0 ? fmtDateTime(x.d) : 'огноогүй', bold: true }], fontSize: 9, width: '*', margin: [0, 3, 0, 0] },
          { width: 'auto', ...badge(val(x.kind) || INC_KIND_LABEL.none, INC_KIND_HUE[k], k === 'zurchil' ? INK : '#ffffff') },
        ],
        columnGap: 6,
      },
      { text: val(x.type) || '—', bold: true, fontSize: 9.5, color: INK, margin: [0, 4, 0, 4] },
      { columns: [{ stack: left, width: '*' }, { stack: right, width: '*' }], columnGap: 12 },
      ...(notes.length ? [{ stack: notes, margin: [0, 3, 0, 0] }] : []),
      ...(pics ? [pics] : []),
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.6, lineColor: LINE }], margin: [0, 7, 0, 7] },
    ],
  };
}

/** PDF-д татах зургийн лавлагаа (давхардалгүй) — `loadPhotoImages(…, { mode: 'pdf' })`-д */
export const incidentPdfRefs = (photos: ReadonlyMap<number, UzPhotoRef[]>): { ref: UzPhotoRef; max: number }[] =>
  [...new Map([...photos.values()].flat().map((p) => [p.url, p])).values()].map((ref) => ({ ref, max: PDF_PHOTO_MAX }));

/**
 * @param photos — `loadIncidentPhotos` (2026-11-30, хэрэглэгч: «PDF дээрээ зураг нь ормоор»); @param img — `loadPhotoImages(…,
 *   { mode: 'pdf' })`. Өгөөгүй эсвэл татагдаагүй зураг алгасагдана — тайлан зураггүйгээр ч гарна.
 */
export function buildIncidentPdf(
  items: readonly Inc[],
  meta: IncidentReportMeta,
  logo: string | null,
  photos: ReadonlyMap<number, UzPhotoRef[]> = new Map(),
  img: ReadonlyMap<string, UzImg> = new Map(),
): TDocumentDefinitions {
  const s = summarizeIncidents(items);
  const dataOf = (x: Inc): string[] =>
    (photos.get(x.oid) ?? []).map((p) => img.get(p.url)?.data).filter((d): d is string => !!d);
  const tile = (label: string, value: string, color = INK): Obj => ({
    stack: [
      { text: value, fontSize: 16, bold: true, color, alignment: 'center' },
      { text: label, fontSize: 8, color: MUTED, alignment: 'center', margin: [0, 2, 0, 0] },
    ],
    fillColor: BAND,
    margin: [4, 8, 4, 8],
  });
  const title = 'HSE Incident Report';
  const content: Obj[] = [
    ...(logo ? [{ svg: logo, width: 150, margin: [0, 0, 0, 10] }] : []),
    { text: title, fontSize: 18, bold: true, color: INK, margin: [0, 4, 0, 2] },
    { text: 'Осол, зөрчлийн тайлан', fontSize: 11, color: INK, margin: [0, 0, 0, 4] },
    {
      text: `Хугацаа: ${meta.period}   ·   Багц: ${meta.pkgs.length ? meta.pkgs.join(', ') : 'Бүх багц'}   ·   ${kindsText(meta.kinds)}`,
      fontSize: 9.5, color: MUTED, margin: [0, 0, 0, 2],
    },
    { text: `Татсан: ${fmtDateTime(meta.now)}`, fontSize: 8.5, color: MUTED, margin: [0, 0, 0, 10] },
    /* 1. НИЙТ */
    { text: 'Нийт', bold: true, fontSize: 12, color: INK, margin: [0, 0, 0, 6] },
    {
      /* 2026-12-01: «Осол дөхсөн» (`near`) нийтэд ордог ч «Осол»/«Зөрчил»-д ордоггүй — байвал тусдаа нүд (чимээгүй алга болохгүй) */
      table: {
        widths: s.near ? ['*', '*', '*', '*'] : ['*', '*', '*'],
        body: [[
          tile('Нийт бүртгэл', String(s.total)),
          tile('Осол', `${s.osol} (${pctTxt(s.osol, s.total)})`, KIND_INK.osol),
          ...(s.near ? [tile('Осол дөхсөн', `${s.near} (${pctTxt(s.near, s.total)})`, KIND_INK.near)] : []),
          tile('Зөрчил', `${s.zurchil} (${pctTxt(s.zurchil, s.total)})`, KIND_INK.zurchil),
        ]],
      },
      layout: { hLineWidth: () => 3, vLineWidth: () => 3, hLineColor: () => '#ffffff', vLineColor: () => '#ffffff' },
    },
    ...(s.none ? [{ text: `Төрөл (осол / зөрчил) заагаагүй бүртгэл: ${s.none}`, fontSize: 8.5, color: MUTED, margin: [0, 4, 0, 0] }] : []),
    /* 2. ТӨРЛӨӨР — чарт */
    { text: 'Төрлөөр', bold: true, fontSize: 12, color: INK, margin: [0, 14, 0, 0] },
    barChart('Осол / зөрчил', byKind(items), s.total),
    barChart('Төрөл', countBy(items, (x) => val(x.type), 'Төрөл заагаагүй'), s.total, '#dc2626'),
    barChart('Шалтгааны төрөл', countBy(items, (x) => val(x.cause), 'Шалтгаан заагаагүй'), s.total, '#7c3aed'),
    barChart('Багцаар', countBy(items, (x) => val(x.bagtsRaw), 'Багц заагаагүй'), s.total, '#2563eb'),
    barChart('Компаниар', countBy(items, (x) => val(x.company), 'Компани заагаагүй'), s.total, '#64748b'),
    barChart('Сараар', byMonth(items), s.total, '#0d9488'),
    /* 3. ДЭЛГЭРЭНГҮЙ */
    { text: `Дэлгэрэнгүй жагсаалт (${items.length})`, bold: true, fontSize: 12, color: INK, pageBreak: 'before', margin: [0, 0, 0, 8] },
    ...(items.length ? items.map((x, i) => incBlock(x, i + 1, dataOf(x))) : [{ text: 'Сонгосон шүүлтэд бүртгэл алга', fontSize: 9.5, color: MUTED }]),
  ];
  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 50],
    defaultStyle: { font: 'Roboto', fontSize: 10, color: INK },
    info: { title: `${title} — ${meta.period}` },
    footer: (page: number, pages: number) => ({
      text: `${title}  |  ${meta.period}  |  Хуудас ${page} / ${pages}`,
      alignment: 'right', fontSize: 7, color: MUTED, margin: [40, 18, 40, 0],
    }),
    content: content as unknown as Content[],
  };
}

/* ═════════════════ Excel ═════════════════ */

const PHOTO_ROW_PT = 120;
const PHOTO_COL_W = 30;

/** Хавсралтын жагсаалтын нэг хүсэлтэд орох бүртгэлийн тоо (`loadUzAttachments`-ийн багцтай ижил) */
const ATT_CHUNK = 100;

/**
 * Бүртгэл бүрийн хавсаргасан зураг (Survey123 маягтын хавсралт) — `objectid` → зургууд.
 * 2026-11-30 (аудит): алдааг ЧИМЭЭГҮЙ залгидаг байв — 2-р багц унахад сүүлийн бүртгэлүүд зураггүй гарч «Татагдлаа» гэдэг
 * байв. Одоо багц бүрийг тусад нь уншиж, жагсаалт нь татагдаагүй бүртгэлийн тоог (`failedRecords`) буцаана — цонх
 * анхааруулна (`UzlegExport`-ийн адил ил); тайлан бусад зурагтайгаа гарна.
 */
export async function loadIncidentPhotos(
  items: readonly Inc[],
  load: (url: string, oids: number[]) => Promise<Map<number, UzAttachment[]>> = loadUzAttachments,
): Promise<{ photos: Map<number, UzPhotoRef[]>; failedRecords: number }> {
  const url = HABEA.incident.url;
  const photos = new Map<number, UzPhotoRef[]>();
  const oids = items.map((x) => x.oid).filter((o) => o > 0);
  let failedRecords = 0;
  for (let i = 0; i < oids.length; i += ATT_CHUNK) {
    const chunk = oids.slice(i, i + ATT_CHUNK);
    let atts: Map<number, UzAttachment[]>;
    try { atts = await load(url, chunk); } catch { failedRecords += chunk.length; continue; }
    for (const [oid, list] of atts) {
      const refs = list.filter((a) => a.contentType.startsWith('image/')).map((a) => uzPhotoRef(a, attUrl(url, oid, a.id)));
      if (refs.length) photos.set(oid, refs);
    }
  }
  return { photos, failedRecords };
}

/**
 * Excel — «Осол, зөрчил» хуудас. Бүртгэл бүрийн зургийг мөрийнх нь баруун талд («Зураг 1», «Зураг 2» …) шигтгэнэ.
 * @param photos — `loadIncidentPhotos`; @param img — `loadPhotoImages(…, { mode: 'xlsx' })`
 */
export function buildIncidentXlsx(
  items: readonly Inc[],
  _meta: IncidentReportMeta,
  photos: ReadonlyMap<number, UzPhotoRef[]> = new Map(),
  img: ReadonlyMap<string, UzImg> = new Map(),
): Uint8Array {
  const H = { bold: true, fill: 'E8EDF5', border: true } as const;
  const COLS = ['№', 'Огноо', 'Осол / зөрчил', 'Төрөл', 'Багц', 'Компани', 'Шалтгааны төрөл', 'Ослын мэдээлэл', 'Шалтгаан',
    'Авсан арга хэмжээ', 'Бүртгэлийн №', 'Зураг'];
  const pics: XlsxPic[] = [];
  const heights: Record<number, number> = {};
  const got = items.map((x) => (photos.get(x.oid) ?? [])
    .map((p) => img.get(p.url))
    .filter((m): m is UzImg & { bytes: Uint8Array } => !!m?.bytes));
  const maxPh = Math.max(0, ...got.map((g) => g.length));
  const list: XlsxCell[][] = [[...COLS, ...Array.from({ length: maxPh }, (_, k) => `Зураг ${k + 1}`)]
    .map((c) => ({ v: c, s: { ...H, wrap: true, valign: 'center' } }))];
  const wrap = (v: string): XlsxCell => ({ v: val(v) || null, s: { wrap: true, valign: 'top' } });
  items.forEach((x, i) => {
    const k = incKindClass(x.kind);
    const row = list.length;
    got[i].forEach((m, j) => pics.push({ row, col: COLS.length + j, bytes: m.bytes, png: m.png, w: m.w, h: m.h, hPt: PHOTO_ROW_PT - 6 }));
    if (got[i].length) heights[row] = PHOTO_ROW_PT;
    list.push([
      i + 1, x.d > 0 ? fmtDateTime(x.d) : null,
      { v: val(x.kind) || INC_KIND_LABEL.none, s: { color: KIND_INK[k].slice(1).toUpperCase(), bold: k !== 'none' } },
      wrap(x.type), val(x.bagtsRaw) || null, val(x.company) || null, wrap(x.cause),
      wrap(x.info), wrap(x.reason), wrap(x.action),
      x.oid > 0 ? x.oid : null, got[i].length || null,
    ]);
  });
  const sheet: XlsxSheet = {
    name: 'Осол, зөрчил',
    rows: list,
    cols: [5, 17, 13, 30, 12, 28, 26, 50, 40, 40, 12, 7, ...Array.from({ length: maxPh }, () => PHOTO_COL_W)],
    frozen: { rows: 1, cols: 0 },
    heights,
    pics,
  };
  return buildXlsx([sheet]);
}
