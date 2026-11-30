/**
 * ХАБЭА — ОСОЛ, ЗӨРЧЛИЙН БҮРТГЭЛ (Survey123, `HABEA.incident`) — нэг мөрийн загвар.
 *
 * 2026-11-30: `Habea.tsx`-аас энд — хуудасны чарт/газрын зураг ба «Тайлан татах»-ын ослын тайлан (`incidentReport`)
 * ЯГ нэг дүрмээр (кодлогдсон домэйн нэр, «Бусад» → `<field>_other`, багцын түлхүүр, «Осол / зөрчил» ангилал) уншина.
 * JSX-гүй тул Node шалгуурт шууд ачаалагдана.
 */
import { HABEA } from '@/lib/services';
import { queryFeatures, type Row } from '@/lib/query';
import { loadCodedMaps, codedName, type CodedMaps } from '@/lib/codedDomain';
import { isBlankIncident } from '@/lib/ceo/safety';
import { text } from '@/lib/format';
import { habeaPkgKey } from '@/modules/habeaUzleg';

const I = HABEA.incident.fields;

export type Inc = {
  oid: number; d: number; bagtsRaw: string; bagtsK: string; company: string;
  type: string; cause: string; info: string; reason: string; action: string;
  /** «Осол / зөрчил» (`field_12`, 2026-11-30); хоосон бол '—' */
  kind: string;
};

/**
 * «Осол / зөрчил» (`field_12`) — донат, газрын зургийн PIN, KPI ба тайлан нэг өнгөөр (2026-11-30, хэрэглэгч: «осол улаан,
 * зөрчил шар pin — энэ чартын төлөвөөр»). ArcGIS тэмдэг ба PDF CSS хувьсагч уншдаггүй тул hex.
 */
export const INC_KIND_HUE = { osol: '#dc2626', near: '#f97316', zurchil: '#eab308', none: '#94a3b8' } as const;
export type IncKindClass = keyof typeof INC_KIND_HUE;
/** Домэйн нэр эсвэл код (`osol` / `zurchil`) → ангилал. 2026-11-30 (хэрэглэгч: «тусдаа»): «Осол дөхсөн» нь осол БИШ —
 *  тусдаа ангилал (`near`), «Осол»-ын тоо, ослын давтамжид орохгүй. */
const NEAR_RE = /(осол\s*д[өо]хс[өо]н|д[өо]хс[өо]н\s*осол|near\s*-?\s*miss|osol\s*d[oö]hs[oö]n)/i;
export const incKindClass = (kind: string): IncKindClass =>
  NEAR_RE.test(kind) ? 'near' : /^(осол|osol)/i.test(kind) ? 'osol' : /(зөрчил|zurchil|zorchil)/i.test(kind) ? 'zurchil' : 'none';

const nn = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
/**
 * Survey123-ийн бичвэрт ирдэг хашилтыг цэвэрлэнэ. Domain-ий утга 30 тэмдэгтэд ТАСАРСАН байдаг (`"Нутгын буян` …) тул
 * зах гэлтгүй БҮХ хашилтыг авна — эс бөгөөс хагас хашилт үлдэнэ.
 */
const clean = (v: unknown): string => text(v, '—').replace(/["“”]/g, '').trim() || '—';

/** Кодлогдсон талбарын нэр — Survey123-ийн «Бусад» (`other`) сонголтод жинхэнэ бичвэр `<field>_other`-д. */
export const incRaw = (r: Row, field: string): unknown => {
  const v = r[field];
  const o = r[`${field}_other`];
  return String(v ?? '').trim().toLowerCase() === 'other' && o != null && String(o).trim() ? String(o).trim() : v;
};
export const incNamed = (dom: CodedMaps, r: Row, field: string): string => {
  const v = incRaw(r, field);
  return v === r[field] ? codedName(dom[field], v) : String(v);
};

export const normIncident = (r: Row, dom: CodedMaps): Inc => ({
  oid: nn(r['objectid']),
  d: nn(r[I.ognoo]),
  bagtsRaw: text(incRaw(r, I.bagts), '—'),
  bagtsK: habeaPkgKey(incRaw(r, I.bagts)),
  company: clean(codedName(dom[I.company], r[I.company])),
  type: incNamed(dom, r, I.turul) || '—',
  cause: incNamed(dom, r, I.shaltgaanTurul) || '—',
  info: text(r[I.medeelel], '—'),
  reason: text(r[I.shaltgaan], '—'),
  action: text(r[I.argaHemjee], '—'),
  kind: incNamed(dom, r, I.osolZurchil).trim() || '—',
});

/** Кодлогдсон домэйнтэй талбарууд — хуудас ба тайлан нэг жагсаалтаар */
export const INC_CODED_FIELDS = [I.turul, I.shaltgaanTurul, I.company, I.osolZurchil];

/**
 * Тайланд — бүх бүртгэл (хоосон ноорог хасна), шинэ нь эхэнд. Домэйн уншигдахгүй бол код хэвээр (`loadCodedMaps` → `{}`).
 * Хуудас өөрийн 5 минутын кэштэй ачаалалтаа (`loadHabea`) хэрэглэнэ.
 */
export async function loadIncidents(signal?: AbortSignal): Promise<Inc[]> {
  const [rows, dom] = await Promise.all([
    queryFeatures(HABEA.incident.url, { outFields: ['*'], orderBy: 'objectid ASC', signal }),
    loadCodedMaps(HABEA.incident.url, INC_CODED_FIELDS),
  ]);
  return rows.filter((r) => !isBlankIncident(r)).map((r) => normIncident(r, dom)).sort((a, b) => b.d - a.d || b.oid - a.oid);
}
