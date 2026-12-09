/**
 * MILESTONE — ЦЭВЭР ТООЦОО (2026-12-08). React, сүлжээгүй — `milestone.check.mjs` тулгана.
 *
 * Хэрэглэгчийн дүрэм:
 *   · milestone автоматаар ҮҮСЭХГҮЙ — аль ажил / багц дээр тавихыг хүн сонгоно; нэр, хяналтын огноо, төрөл (FS / SS),
 *     хоног (0 ба түүнээс их) гараар.
 *   · ТААМАГ огноог систем бодож өгөгдөлд бичнэ: FS = ажлын дуусах огноо + хоног, SS = ажлын эхлэх огноо + хоног.
 *   · ХОЦРОЛТ (хоног) = таамаг − хяналтын огноо; эерэг = хоцорсон, сөрөг = эрт, 0 = хугацаандаа.
 *   · Багц хоорондын milestone: хүлээгдэх огноо = MAX(өөрийн таамаг, өмнөх багцын milestone-ийн огноо + хоног);
 *     хоёр багцын хүснэгтэд хоёуланд нь хадгалагдана.
 * Баганууд: `bagts.pkg.Schema.f.ms` (ажлын) ба `f.bms` (багцын).
 */
import { DAY } from './plan';

export type MsType = 'FS' | 'SS';
export const MS_TYPES: readonly MsType[] = ['FS', 'SS'];
/** Хоногийн дээд хязгаар (10 жил) — гар алдааны хамгаалалт */
export const MS_LAG_MAX = 3650;
/** Нэрийн урт — өгөгдлийн баганын урт (String 255) */
export const MS_NAME_MAX = 255;

/** Өгөгдлийн утга → төрөл; танигдаагүй / хоосон бол `null` */
export function msTypeOf(v: unknown): MsType | null {
  const s = String(v ?? '').trim().toUpperCase();
  return s === 'FS' || s === 'SS' ? s : null;
}

/** Хоног — бүхэл, 0 ≤ n ≤ `MS_LAG_MAX`; хоосон бол 0; буруу бол `null` */
export function msLagOf(v: unknown): number | null {
  if (v == null || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isInteger(n) && n >= 0 && n <= MS_LAG_MAX ? n : null;
}

/** Өдрийн эхэнд тэгшилнэ (UTC шөнө дунд — порталын огнооны хадгалалттай нэг) */
const dayFloor = (ms: number): number => Math.floor(ms / DAY) * DAY;

/**
 * ТААМАГ ОГНОО — FS: `end + lag`, SS: `start + lag` (хоног). Суурь огноо хоосон бол `null` (0 БИШ — «бодогдох боломжгүй»).
 */
export function msForecast(start: number | null | undefined, end: number | null | undefined, type: MsType, lag: number): number | null {
  const base = type === 'SS' ? start : end;
  if (base == null || !Number.isFinite(base)) return null;
  return dayFloor(base) + lag * DAY;
}

/** ХОЦРОЛТ (хоног) = таамаг − хяналт. Аль нэг нь хоосон бол `null`. */
export function msDelay(forecast: number | null | undefined, control: number | null | undefined): number | null {
  if (forecast == null || control == null || !Number.isFinite(forecast) || !Number.isFinite(control)) return null;
  return Math.round((dayFloor(forecast) - dayFloor(control)) / DAY);
}

/**
 * БАГЦ ХООРОНДЫН ХҮЛЭЭГДЭХ ОГНОО = MAX(өөрийн таамаг, өмнөх milestone + хоног). Өмнөх нь хоосон бол өөрийнх; өөрийнх нь
 * хоосон бол өмнөхөөс; хоёул хоосон бол `null`.
 */
export function msExpected(own: number | null | undefined, pred: number | null | undefined, lag: number): number | null {
  const a = own != null && Number.isFinite(own) ? dayFloor(own) : null;
  const b = pred != null && Number.isFinite(pred) ? dayFloor(pred) + lag * DAY : null;
  if (a == null) return b;
  if (b == null) return a;
  return Math.max(a, b);
}

/** Бусад багцаас үүссэн хоцролт (хоног) = MAX(0, өмнөх milestone + хоног − өөрийн таамаг); тооцох боломжгүй бол `null` */
export function msFromOthers(own: number | null | undefined, pred: number | null | undefined, lag: number): number | null {
  if (own == null || pred == null || !Number.isFinite(own) || !Number.isFinite(pred)) return null;
  return Math.max(0, Math.round((dayFloor(pred) + lag * DAY - dayFloor(own)) / DAY));
}

/** Хоцролтын төлөв — дэлгэцийн өнгөнд: хоцорсон / эрт / хугацаандаа / тодорхойгүй */
export type MsState = 'late' | 'early' | 'ontime' | 'unknown';
export const msState = (delay: number | null | undefined): MsState =>
  (delay == null ? 'unknown' : delay > 0 ? 'late' : delay < 0 ? 'early' : 'ontime');

/** Нэг milestone-ийн оролт (хүний бичсэн хэсэг) */
export type MsInput = { name: string; control: number | null; type: MsType; lag: number };

/** Оролтын алдаа — хоосон бол зөв. Бичвэрийг дуудагч орчуулна (түлхүүрээр). */
export type MsIssue = 'name-empty' | 'name-long' | 'lag-bad' | 'type-bad';
export function msCheck(x: { name: unknown; type: unknown; lag: unknown }): MsIssue[] {
  const out: MsIssue[] = [];
  const name = String(x.name ?? '').trim();
  if (!name) out.push('name-empty');
  else if (name.length > MS_NAME_MAX) out.push('name-long');
  if (!msTypeOf(x.type)) out.push('type-bad');
  if (msLagOf(x.lag) == null) out.push('lag-bad');
  return out;
}

/**
 * ӨГӨГДӨЛД БИЧИХ УТГУУД — ажлын мөрийн эхлэх / дуусах огнооноос. Нэр хоосон бол milestone-гүй (бүх нүд `null`).
 */
export function msValues(
  inp: MsInput | null,
  start: number | null | undefined,
  end: number | null | undefined,
): { name: string | null; ctl: number | null; type: MsType | null; lag: number | null; date: number | null; delay: number | null } {
  if (!inp || !inp.name.trim()) return { name: null, ctl: null, type: null, lag: null, date: null, delay: null };
  const date = msForecast(start, end, inp.type, inp.lag);
  return { name: inp.name.trim(), ctl: inp.control, type: inp.type, lag: inp.lag, date, delay: msDelay(date, inp.control) };
}

/** Мөрийн хугацаа тооцоход хэрэгтэй хэсэг (`bagtsSheet.SheetRow`-ийн дэд олонлог) */
export type MsSpanRow = { depth: number; group: boolean; start: readonly (number | null)[]; end: readonly (number | null)[] };

/**
 * АЖЛЫН ХУГАЦАА — бүх блокийн төлөвлөгөөт эхлэх огнооны хамгийн эрт, дуусах огнооны хамгийн хожуу. Бүлгийн мөрд
 * доторх бүх ажлаар (дараагийн ижил эсвэл дээд түвшний мөр хүртэл). Огноогүй бол `null`.
 */
export function msSpan(rows: readonly MsSpanRow[], i: number): { start: number | null; end: number | null } {
  let s: number | null = null;
  let e: number | null = null;
  const take = (r: MsSpanRow) => {
    for (const v of r.start) if (v != null && Number.isFinite(v) && (s == null || v < s)) s = v;
    for (const v of r.end) if (v != null && Number.isFinite(v) && (e == null || v > e)) e = v;
  };
  const me = rows[i];
  if (!me) return { start: null, end: null };
  if (!me.group) take(me);
  else for (let j = i + 1; j < rows.length && rows[j].depth > me.depth; j += 1) if (!rows[j].group) take(rows[j]);
  return { start: s, end: e };
}

/**
 * БАГЦ ХООРОНДЫН MILESTONE-ИЙН НЭГДСЭН ТААМАГ ОГНОО — хоёр (эсвэл олон) багцын ажил бүрийн өөрийн таамгийн ХАМГИЙН ХОЖУУ.
 * «Багцын хамаарал»-ын холбоо чиглэлгүй тул аль нь урд гэж ялгахгүй: хоёр тал бэлэн болсон өдөр. Бүгд хоосон бол `null`.
 */
export function msJoint(dates: readonly (number | null | undefined)[]): number | null {
  let out: number | null = null;
  for (const d of dates) out = msExpected(out, d, 0);
  return out;
}

/** Хадгалсан бичлэг (өгөгдлийн 6 нүд) */
export type MsRec = { name: string; ctl: number | null; type: MsType | null; lag: number | null; date: number | null; delay: number | null };

/** Өгөгдлийн 6 нүд → бичлэг; нэр хоосон бол milestone-гүй (`null`) */
export function msRecOf(v: { name: unknown; ctl: unknown; type: unknown; lag: unknown; date: unknown; delay: unknown }): MsRec | null {
  const name = String(v.name ?? '').trim();
  if (!name) return null;
  const n = (x: unknown): number | null => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
  return { name, ctl: n(v.ctl), type: msTypeOf(v.type), lag: n(v.lag), date: n(v.date), delay: n(v.delay) };
}

/** Бичлэгээс оролт — төрөл / хоног буруу хадгалагдсан бол FS / 0 гэж уншина */
export const msInputOf = (r: MsRec): MsInput => ({ name: r.name, control: r.ctl, type: r.type ?? 'FS', lag: msLagOf(r.lag) ?? 0 });

/** Хадгалсан таамаг / хоцролт одоогийн тооцоотой зөрсөн үү (хуваарь өөрчлөгдсөн) */
export const msStale = (r: MsRec, date: number | null, delay: number | null): boolean => (r.date ?? null) !== date || (r.delay ?? null) !== delay;
