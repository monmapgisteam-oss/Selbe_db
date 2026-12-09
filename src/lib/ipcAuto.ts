/**
 * ГҮЙЦЭТГЭЛЭЭС IPC МӨР ҮҮСГЭХ — цэвэр логик.
 *
 * ЗАРЧИМ (хэрэглэгчийн шийдвэр 2026-09-09): «ho гүйцэтгэлийн дата гүйцэтгэл
 * бөглөгдөхөд нэмэгдэх ёстой». Гүйцэтгэл 6 шатын (`REVIEW_STAGES`; 2026-10-09
 * аудит №6 — урьд «4 шат» гэж бичигдсэн байв) хяналт дамжиж архивт
 * ормогц «Гэрээний төлбөрийн бүртгэл» (Guitsetgel_talbe / 185)-д IPC мөр АВТОМАТААР нэмэгдэнэ.
 */
import { HO_IPC, num, pkgKeyOf } from '@/lib/services';
import { LINK_FIELDS } from '@/lib/ipcLink';
import { t as tr } from '@/lib/i18nCore';

type Row = Record<string, unknown>;

const C = HO_IPC.contractFields;
const P = HO_IPC.payFields;

/** `YYYY-MM-DD` хэлбэрийг баталгаажуулна. Танихгүй бол `null`. */
export function dayOf(day: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(day).trim());
  return m ? m[1] : null;
}

/**
 * ТУХАЙН БАГЦ · ТУХАЙН АГШНЫ автоматаар үүсгэсэн мөрийг олно.
 */
export function findAutoRow(
  rows: readonly Row[],
  pkgKey: string,
  day: string,
): Row | null {
  if (!pkgKey || !day) return null;
  return rows.find((r) => {
    if (!isAuto(r)) return false;
    if (pkgKeyOf(r[C.pkg]) !== pkgKey) return false;
    return autoDay(r) === day;
  }) ?? null;
}

/** Олон багцтай `bagts` («БАГЦ-10, БАГЦ-11») — мөр энэ багцынх мөн үү */
export const rowHasPkg = (r: Row, pkgKey: string): boolean =>
  String(r[C.pkg] ?? '').split(',').some((p) => pkgKeyOf(p) === pkgKey);

/** IPC-д орсон (түгжигдсэн) мөр — `dun`, `guits_une`, `guits_zoruu` дахин бодогдохгүй (2026-11-04) */
export const isLockedRow = (r: Row): boolean => {
  const s = String(r[HO_IPC.status.field] ?? '').trim();
  return s !== '' && s !== HO_IPC.status.work;
};

/** Цуцлагдсан мөр — шинэ гүйцэтгэл түүнд холбогдохгүй */
export const isCancelledRow = (r: Row): boolean =>
  String(r[HO_IPC.status.field] ?? '').trim() === HO_IPC.status.cancelled;

/** Мөрийн ID-гийн угтвар — автоматаар үүссэн мөрийг таних цорын ганц тэмдэг */
export const AUTO_PREFIX = 'AUTO|';

/** Автоматаар үүссэн мөр мөн үү */
export const isAuto = (r: Row): boolean =>
  String(r[P.id] ?? '').startsWith(AUTO_PREFIX);

/**
 * Автомат мөрийн АГШНЫ ОГНОО — `murun_id`-гаас (`AUTO|БАГЦ33|2026-09-09`).
 */
export function autoDay(r: Row): string | null {
  const parts = String(r[P.id] ?? '').split('|');
  return parts.length >= 3 ? parts[2] : null;
}

/** Барилга угсралтын гэрээний `ajliin_turul` (амьдаар «Барилга угсралт» 30 мөр) */
export const CONSTRUCTION_WORK = 'Барилга угсралт';

/** Гэрээ сонгох нэр дэвшигч — `geree_kod`, `ajliin_turul`, «Гүйцэтгэл» төлбөртэй эсэх */
export type ContractCand = { code: string; workType: string; hasWork: boolean };

const isDesignWork = (s: string): boolean => /тэзү|судалгаа/i.test(s);
const isBuildWork = (s: string): boolean =>
  s.replace(/\s+/g, ' ').trim().toLowerCase().includes(CONSTRUCTION_WORK.toLowerCase());

/**
 * НЭГ БАГЦАД ОЛОН ГЭРЭЭ таарвал AUTO гүйцэтгэлийг АЛЬ гэрээнд холбох вэ (2026-10-09).
 */
export function pickContract<T extends ContractCand>(
  cands: readonly T[],
  pkgKey: string,
): { pick: T | null; warn: string | null } {
  /* 2026-11-23 (засвар): гүйцэтгэл бол БАРИЛГЫН ажил — ТЭЗҮ · зургийн гэрээ нэр дэвшихгүй. Урьд нь багцад барилгын гэрээ
     хараахан байхгүй, зургийн гэрээ л байвал гүйцэтгэлийн автомат мөр зургийн гэрээн дор ордог байв. */
  cands = cands.filter((c) => !isDesignWork(c.workType));
  if (!cands.length) return { pick: null, warn: null };
  if (cands.length === 1) return { pick: cands[0], warn: null };
  let left = [...cands];
  const build = left.filter((c) => isBuildWork(c.workType));
  if (build.length) left = build;
  const work = left.filter((c) => c.hasWork);
  if (work.length) left = work;
  left.sort((a, b) => a.code.localeCompare(b.code, 'mn', { numeric: true }));
  const pick = left[0];
  return {
    pick,
    warn: left.length > 1
      ? tr('«{0}» багцад {1} гэрээ ялгагдахгүй таарсан ({2}) — гүйцэтгэлийг «{3}» гэрээнд холбов. HO хүснэгтийн гэрээний код/ажлын төрлийг шалгана уу.',
        pkgKey, left.length, left.map((c) => c.code || '—').join(', '), pick.code || '—')
      : null,
  };
}

/**
 * Багцын гэрээний код + анхааруулга — ГАРААР оруулсан, кодтой мөрүүдийг кодоор бүлэглэж
 * `pickContract`-аар сонгоно. Олдохгүй бол `code: ''`.
 */
export function contractFor(rows: readonly Row[], pkgKey: string): { code: string; warn: string | null } {
  if (!pkgKey) return { code: '', warn: null };
  const by = new Map<string, ContractCand>();
  for (const r of rows) {
    if (isAuto(r) || isCancelledRow(r)) continue;
    if (!rowHasPkg(r, pkgKey)) continue;
    const code = String(r[C.code] ?? '').trim();
    if (!code) continue;
    const c = by.get(code) ?? { code, workType: '', hasWork: false };
    if (!c.workType) c.workType = String(r[C.workType] ?? '').trim();
    if (String(r[P.kind] ?? '').trim() === HO_IPC.kinds.work) c.hasWork = true;
    by.set(code, c);
  }
  const { pick, warn } = pickContract([...by.values()], pkgKey);
  return { code: pick?.code ?? '', warn };
}

/**
 * AUTO МӨРИЙН ГЭРЭЭ — `syncIpcFromFill`-ийн эх (2026-10-09, F6).
 */
export function autoContractFor(rows: readonly Row[], pkgKey: string): { code: string; warn: string | null } {
  const base = contractFor(rows, pkgKey);
  if (!pkgKey) return base;
  let prev: { code: string; day: string } | null = null;
  for (const r of rows) {
    if (!isAuto(r) || isCancelledRow(r) || pkgKeyOf(r[C.pkg]) !== pkgKey) continue;
    const code = String(r[C.code] ?? '').trim();
    if (!code) continue;
    const day = autoDay(r) ?? '';
    if (!prev || day > prev.day) prev = { code, day };
  }
  if (!prev || prev.code === base.code) return base;
  const p = prev;
  const manual = rows.some((r) => !isAuto(r) && !isCancelledRow(r) && rowHasPkg(r, pkgKey) && String(r[C.code] ?? '').trim() === p.code);
  if (!manual) return base;
  return {
    code: p.code,
    warn: base.warn || base.code
      ? tr('«{0}» багцад гэрээний сонголт «{1}» болох байсан ч өмнөх AUTO мөрүүд «{2}» гэрээнд байгаа тул гүйцэтгэлийг тийш үргэлжлүүлэн холбов. HO хүснэгтийг шалгана уу.', pkgKey, base.code || '—', p.code)
      : null,
  };
}

/** Автомат мөрийн ID — багц ба АГШНААР ДАВТАГДАШГҮЙ */
export const autoId = (pkgKey: string, day: string): string =>
  `${AUTO_PREFIX}${pkgKey}|${day}`;

/* ─────────────────────── БИЧИХ ХЭЛБЭР ─────────────────────── */

export type AutoIpc = {
  /** Аль багц (харагдах нэр) */
  pkg: string;
  /** Бөглөлтийн агшны огноо `YYYY-MM-DD` */
  day: string;
  /**
   * `geree_kod` — тухайн багцын БАЙГАА гэрээний код.
   */
  code: string;
  /** Σ бөглөсөн обьём — нэгж холилдсон, лавлах */
  obyem: number | null;
  /** Σ (обьём × нэгж өртөг), ₮ */
  une: number | null;
};

/**
 * ArcGIS-д НЭМЭХ шинэ мөрийн талбарууд.
 */
export function autoInsert(a: AutoIpc, seq = 1): Record<string, unknown> {
  const key = pkgKeyOf(a.pkg);
  const year = Number(a.day.slice(0, 4));
  return {
    /* Ижил өдрийн мөр IPC-д орсон бол шинэ мөр — `AUTO|багц|өдөр|2` */
    [P.id]: seq > 1 ? `${autoId(key, a.day)}|${seq}` : autoId(key, a.day),
    [HO_IPC.status.field]: HO_IPC.status.work,
    [C.code]: a.code,
    [C.pkg]: a.pkg,
    [P.kind]: HO_IPC.kinds.work,
    [P.year]: Number.isFinite(year) ? year : null,
    [P.payDate]: a.day,
    [LINK_FIELDS.obyem]: a.obyem,
    [LINK_FIELDS.une]: a.une,
    [LINK_FIELDS.zoruu]: null,
  };
}

/** Мөрийн гэрээний код (`geree_kod`) — `ipc.groupHo`-гийн бүлэглэлтэй ИЖИЛ түлхүүр */
const codeOf = (r: Row): string => String(r[C.code] ?? '').trim();

/**
 * Төлбөрийн огноо → эрэмбийн ms. `DateOnly` (`YYYY-MM-DD` мөр) ба epoch тоо
 * хоёуланг таньна; танихгүй бол ∞ (хамгийн АРД).
 */
const payMs = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
  const d = v == null ? null : dayOf(String(v));
  const t = d ? Date.parse(d) : NaN;
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
};

/**
 * ГЭРЭЭНИЙ ГҮЙЦЭТГЭЛИЙН ТӨЛБӨРИЙН ХУРИМТЛАЛ — `cur` мөрийг ОРУУЛААД.
 */
export function cumPaidThrough(rows: readonly Row[], cur: Row): number | null {
  const code = codeOf(cur);
  const work = rows.filter((r) =>
    r === cur || (r[P.kind] === HO_IPC.kinds.work && codeOf(r) === code));
  if (!work.includes(cur)) work.push(cur);
  const ord = (r: Row): number => {
    const n = num(r[P.ipcNo]);
    return n == null ? Number.POSITIVE_INFINITY : n;
  };
  const sorted = work.slice().sort((a, b) => {
    const oa = ord(a);
    const ob = ord(b);
    if (oa !== ob) return oa < ob ? -1 : 1;
    const da = payMs(a[P.payDate]);
    const db = payMs(b[P.payDate]);
    if (da !== db) return da < db ? -1 : 1;
    return 0;
  });
  let acc: number | null = null;
  for (const r of sorted) {
    const v = num(r[P.amount]);
    if (v != null) acc = (acc ?? 0) + v;
    if (r === cur) return acc;
  }
  return null;
}

/**
 * AUTO МӨРИЙН ЗӨРҮҮ = олгосон ХУРИМТЛАЛ (энэ мөр хүртэл) − `une`.
 */
/**
 * ГЭРЭЭНИЙ ГҮЙЦЭТГЭЛИЙН (`guits_une`) ХУРИМТЛАЛ — `cur` мөрийг ОРУУЛААД, `cur`-ийн утгыг `une`-ээр (2026-11-04: AUTO мөр
 * тухайн өдрийн ажлыг хадгалдаг тул зөрүү хуримтлалаар жишигдэнэ).
 */
export function cumUneThrough(rows: readonly Row[], cur: Row, une: number | null): number | null {
  const code = codeOf(cur);
  const day = (r: Row): number => payMs(r[P.payDate]);
  let acc: number | null = une;
  for (const r of rows) {
    if (r === cur || !isAuto(r) || codeOf(r) !== code) continue;
    if (day(r) > day(cur) || (day(r) === day(cur) && (num(r[HO_IPC.oid]) ?? 0) > (num(cur[HO_IPC.oid]) ?? 0))) continue;
    const v = num(r[LINK_FIELDS.une]);
    if (v != null) acc = (acc ?? 0) + v;
  }
  return acc;
}

export function autoZoruu(rows: readonly Row[], cur: Row, une: number | null): number | null {
  if (une == null) return null;
  /* Хуучин урсгал: AUTO мөрд санхүү `dun` нөхсөн — IPC дугаарын дарааллаар (хэвээр). `dun` хоосон бол: гэрээнд `PAY|…` мөр
     байвал шинэ урсгал (`paidByDay`), эс бөгөөс хуучин урсгалын «хараахан төлөгдөөгүй» — null */
  const paid = num(cur[P.amount]) != null ? cumPaidThrough(rows, cur)
    : rows.some((r) => isPayRowId(r) && codeOf(r) === codeOf(cur)) ? paidByDay(rows, cur) : null;
  const cum = cumUneThrough(rows, cur, une);
  return paid == null || cum == null ? null : paid - cum;
}

/** 185-д IPC баталгаажуулалтын төлбөрийн мөр (`ipcDocTable.PAY_PREFIX` — тэр модуль энэ модулийг импортолдог тул энд давтав) */
const isPayRowId = (r: Row): boolean => String(r[P.id] ?? '').trim().startsWith('PAY|');

/**
 * 2026-12-09 (08.22): ШИНЭ УРСГАЛ — AUTO мөрд `dun` бичигддэггүй (баталгаажуулалт `PAY|код|дугаар` мөр нэмдэг), тул зөрүү
 * үргэлж null байв. Олгосон = тэр гэрээний (`geree_kod`) гүйцэтгэлийн төлбөрийн мөрүүдийн `dun` нийлбэр (`cumPaidThrough`-ийн олонлог), төлбөрийн
 * огноо нь AUTO мөрийн өдрөөс хойш биш (`PAY|…` ба өмнөх бүртгэлийн мөр). Ийм мөр огт алга бол null (төлөгдөөгүй — 0 биш).
 */
function paidByDay(rows: readonly Row[], cur: Row): number | null {
  const code = codeOf(cur);
  const day = payMs(cur[P.payDate]);
  let acc: number | null = null;
  for (const r of rows) {
    if (r === cur || r[P.kind] !== HO_IPC.kinds.work || codeOf(r) !== code) continue;
    if (payMs(r[P.payDate]) > day) continue;
    const v = num(r[P.amount]);
    if (v != null) acc = (acc ?? 0) + v;
  }
  return acc;
}

/**
 * `guits_zoruu`-г ДАХИН БОДОХОД өөрчлөгдөх AUTO мөрүүд (2026-11-04, `ipcAutoWrite.refreshAutoZoruu`-аас задлав — цэвэр,
 * `tools/data-audit.mjs` зөвхөн уншихдаа ч ашиглана). ЗӨВХӨН AUTO · түгжээгүй мөр; `code` өгвөл тэр гэрээ л.
 * `same`: хоёулаа тоо бол |Δ| < 0.5 ижил; аль нэг нь null бол яг тэнцүү байх ёстой.
 */
export function planAutoZoruu(rows: readonly Row[], code?: string): { oid: number; from: number | null; to: number | null }[] {
  const want = code === undefined ? null : String(code).trim();
  const Z = LINK_FIELDS.zoruu;
  const same = (x: number | null, y: number | null) =>
    x == null || y == null ? x === y : Math.abs(x - y) < 0.5;
  const out: { oid: number; from: number | null; to: number | null }[] = [];
  for (const r of rows) {
    if (!isAuto(r) || isLockedRow(r) || (want != null && String(r[C.code] ?? '').trim() !== want)) continue;
    const oid = num(r[HO_IPC.oid]);
    if (oid == null) continue;
    const z = autoZoruu(rows, r, num(r[LINK_FIELDS.une]));
    const stored = num(r[Z]);
    if (same(z, stored)) continue;
    out.push({ oid, from: stored, to: z });
  }
  return out;
}

/**
 * БАЙГАА автомат мөрийг ШИНЭЧЛЭХ талбарууд.
 */
export function autoUpdate(
  cur: Row,
  a: AutoIpc,
  rows: readonly Row[] = [cur],
): Record<string, unknown> {
  return {
    [HO_IPC.oid]: num(cur[HO_IPC.oid]),
    [LINK_FIELDS.obyem]: a.obyem,
    [LINK_FIELDS.une]: a.une,
    [LINK_FIELDS.zoruu]: autoZoruu(rows, cur, a.une),
  };
}

/**
 * ШИЙДВЭР: нэмэх үү, шинэчлэх үү, огт хийхгүй юу.
 */
export type AutoPlan =
  | { op: 'insert'; attrs: Record<string, unknown> }
  | { op: 'update'; attrs: Record<string, unknown> }
  | { op: 'skip'; why: 'no-data' | 'no-pkg' | 'bad-day' | 'no-code' };

export function planAuto(rows: readonly Row[], a: AutoIpc): AutoPlan {
  const key = pkgKeyOf(a.pkg);
  if (!key) return { op: 'skip', why: 'no-pkg' };
  /* Бичих дүнгүй бол гэрээгүй багц алдаа биш: хувиар л бөглөсөн блокгүй хуудас батлагдаж, бүртгэл хүлээгдэж үлдэхгүй */
  if (a.obyem == null && a.une == null) return { op: 'skip', why: 'no-data' };
  if (!a.code) return { op: 'skip', why: 'no-code' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.day)) return { op: 'skip', why: 'bad-day' };

  /* 2026-11-04: IPC-д орсон мөрийг шинэчлэхгүй; ижил өдөр дахин бөглөвөл шинэ «Гүйцэтгэл» мөр.
     2026-11-05: өдрийн сүүлийн жааз өдрийн БҮХ ажлыг хадгалдаг тул шинэ мөрд ижил өдрийн ТҮГЖИГДСЭН мөрүүдийн дүнг
     хасна — IPC-д орсон хэсэг давхар тоологдохгүй. */
  const same = rows.filter((r) => isAuto(r) && pkgKeyOf(r[C.pkg]) === key && autoDay(r) === a.day);
  const cur = same.find((r) => !isLockedRow(r));
  /* Жааз өдрийн НИЙТ ажлыг хадгалдаг — тэр өдрийн БУСАД (цуцлагдаагүй) мөрийн дүнг хасаж зөвхөн нэмэгдсэн ажлыг бичнэ
     (давхар төлбөргүй). 2026-11-09: зөвхөн түгжигдсэнийг биш — IPC устгагдаж сул болсон `|2` мөрийг ч хасна, эс бөгөөс
     эхний мөр өдрийн нийтийг авч `|2` өөрийн хэсгээ хадгалан давхар тоологдоно. */
  const others = same.filter((r) => r !== cur && !isCancelledRow(r));
  const less = (v: number | null, f: string): number | null =>
    (v == null ? null : Math.round((v - others.reduce((s, r) => s + (num(r[f]) ?? 0), 0)) * 1e6) / 1e6);
  const net: AutoIpc = others.length ? { ...a, obyem: less(a.obyem, LINK_FIELDS.obyem), une: less(a.une, LINK_FIELDS.une) } : a;
  if (cur) return { op: 'update', attrs: autoUpdate(cur, net, rows) };
  /* 2026-11-05 (аудит): түгжигдсэн мөр бүхэл тоогоор хадгалагдсан тул үлдэгдэл ±0.5 ₮ · ±0.001 дотор = шинэ ажилгүй
     (хоосон «Гүйцэтгэл» карт үүсгэхгүй) */
  if (others.length && Math.abs(net.obyem ?? 0) < 1e-3 && Math.abs(net.une ?? 0) < 0.5) return { op: 'skip', why: 'no-data' };
  /* 2026-12-07 (08.21): дагавар = одоо байгаа ХАМГИЙН ИХ дагавар + 1 — дунд мөр устсан үед байгаа дугаартай давхцахгүй */
  const maxSeq = same.reduce((m, r) => { const p = String(r[P.id] ?? '').split('|'); const q = p.length > 3 ? Number(p[p.length - 1]) : 1; return Number.isFinite(q) && q > m ? q : m; }, 0);
  return { op: 'insert', attrs: autoInsert(net, maxSeq + 1) };
}

/**
 * `syncIpcFromFill`-ийн хуудас бүрийн уншилтын төлөв:
 *   · `read`        — жааз уншигдаж обьём/үнэ нийлбэрт орсон
 *   · `missing`     — бүдүүвч уншигдаагүй / жааз олдсон ч мөргүй (түр алдаа байж болно → дахин оролдоно)
 *   · `no-obyem`    — обьёмын баганагүй хуудас (IPC-д оролцох тоо байхгүй)
 *   · `unpublished` — тэр өдөр хүртэл ОГТ нийтлэгдээгүй хуудас (жааз байхгүй)
 *   · `no-frame`    — өмнө нь нийтлэгдсэн ч ЯГ тэр өдөр жаазгүй хуудас (2026-11-04: жааз бүр тухайн өдрийн ажил тул
 *                     өмнөх өдрийн жаазыг дахин тоолохгүй — тэр өдөр 0 оролцоотой, уншигдсан гэж үзнэ)
 */
export type SheetRead = 'read' | 'missing' | 'no-obyem' | 'unpublished' | 'no-frame';

export type SheetsVerdict =
  | { go: true; warn: string | null }
  | { go: false; result: { ok: true; op: 'skip'; why: 'no-data'; warn: string } | { ok: false; error: string } };

/**
 * Хуудсуудын төлвөөс IPC бичих эсэхийг шийднэ — цэвэр функц (`ipcAuto.check.mjs`).
 */
export function sheetsVerdict(xs: readonly SheetRead[]): SheetsVerdict {
  const n = xs.length;
  const cnt = (k: SheetRead): number => xs.filter((x) => x === k).length;
  const read = cnt('read');
  const missing = cnt('missing');
  const noObyem = cnt('no-obyem');
  const unpub = cnt('unpublished');
  const noFrame = cnt('no-frame');
  if (!read && !missing && noObyem === n) return { go: false, result: { ok: true, op: 'skip', why: 'no-data', warn: tr('Гүйцэтгэлийн хүснэгтэд обьёмын багана олдсонгүй тул батлагдсан гүйцэтгэлээс IPC мөр үүссэнгүй.') } };
  if (!read) {
    /* Батлагдсан хуудас өөрийн жаазтай байх ёстой — нэг ч хуудас уншигдаагүй бол хаалттай (fail-closed) */
    return {
      go: false,
      result: {
        ok: false,
        error: unpub
          ? tr('«Гүйцэтгэл бөглөх» хуудаснаас батлагдсан гүйцэтгэл уншигдсангүй — {0} хуудаснаас {1} нь энэ өдөр хүртэл огт илгээгдээгүй.', n, unpub)
          : noFrame
            ? tr('«Гүйцэтгэл бөглөх» хуудаснаас батлагдсан гүйцэтгэл уншигдсангүй — {0} хуудаснаас {1} нь энэ өдөр жаазгүй.', n, noFrame)
            : tr('«Гүйцэтгэл бөглөх» хуудаснаас батлагдсан гүйцэтгэл уншигдсангүй'),
      },
    };
  }
  if (missing) {
    return {
      go: false,
      result: {
        ok: false,
        error: tr('Багцын {0} хуудаснаас {1} нь тэр өдөр бөглөгдөөгүй — дутуу дүнгээр гүйцэтгэл бичихгүй.', n, missing),
      },
    };
  }
  return {
    go: true,
    warn: unpub
      ? tr('Багцын {0} хуудаснаас {1} нь энэ өдөр хүртэл огт илгээгдээгүй — нэгтгэлтэй нэг дүрмээр 0 оролцоотой (IPC-ийн обьём/үнэ зөвхөн илгээгдсэн хуудаснаас).', n, unpub)
      : null,
  };
}
