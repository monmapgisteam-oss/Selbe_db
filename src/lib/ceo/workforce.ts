/**
 * CEO САМБАР — «ХҮН · ЦАГ · ТЕХНИК»: талбай дээрх ажилтны тоо, өмнөх тайлангаас
 * хэдээр өөрчлөгдсөн, компани тус бүрээр.
 *
 * Эх сурвалж: ХАБЭА-гийн өдрийн хүн хүчний тайлан (`HABEA.labor`, Survey123).
 * НЭГ мөр = НЭГ өдрийн НЭГДСЭН тайлан; гүйцэтгэгч бүр өөрийн дагавартай
 * баганын бүлэгтэй (`laborCompanyFields(sfx)`), толгойд нь нийт дүн бий.
 */
import { t as tr } from '@/lib/i18nCore';
import { cached } from '@/lib/live';
import { queryFeatures, type Row } from '@/lib/query';
import { HABEA, laborCompanyFields } from '@/lib/services';
import { blank, num, pct } from '@/lib/format';
import {
  cell, table, worstOf, daysBetween, type KpiResult, type KpiIssue, type Level, type Cell,
} from './kpi';

/* ══════════════ Босго ══════════════ */

export const WORKFORCE_DROP_WARN = -10;
export const WORKFORCE_DROP_BAD = -25;
export const WORKFORCE_STALE_DAYS = 3;
/** «Тайлангүй» гэж тооцох ХАЙХ цонх — сүүлийн тайлангаас өмнөх 7 хоног */
export const WORKFORCE_LOOKBACK_DAYS = 7;
/** Хоёрдугаар хүснэгтийн цонх — сүүлийн тайлангаас өмнөх 14 хоног */
export const WORKFORCE_TREND_DAYS = 14;
export const WORKFORCE_COMPANY_MIN_PREV = 10;

/* ══════════════ Хэлбэрүүд ══════════════ */

export type CompanyDay = {
  /** Ажилтан — `Niit_ajiltan_<SFX>`, хоосон/0 бол монгол+гадаад (Habea.tsx-ийн дүрэм) */
  workers: number;
  technik: number;
  mongol: number | null;
  gadaad: number | null;
  bagts: string | null;
};

export type WorkforceDay = {
  /** YYYY-MM-DD, Улаанбаатарын хуанлиар */
  key: string;
  /** Сонгосон мөрийн `Ognoo`, epoch ms */
  at: number;
  /** Сонгосон мөрийн `objectid` — давхар өдөрт аль хувилбар үлдсэнийг мөшгөхөд */
  oid: number | null;
  /** Энэ өдөрт хэдэн мөр давхарласан (1 = хэвийн) */
  rowsInDay: number;
  /** Маягтын ТОЛГОЙН дүн — зөвхөн мэдээлэлд, албан ёсны тоо биш */
  header: { workers: number | null; manHours: number | null; technik: number | null };
  /** sfx → компанийн утга (12 компани бүгд, ороогүй нь 0/null) */
  comp: Record<string, CompanyDay>;
  /** Σ компани — нэг ч компанийн ажилтны талбар (нийт/монгол/гадаад) байхгүй бол null */
  workers: number | null;
  /** Σ компани — нэг ч `Tehnik_<SFX>` байхгүй бол null (ажилтнаас ХАМААРАХГҮЙ) */
  technik: number | null;
};

export type WorkforceCompanyRow = {
  sfx: string;
  label: string;
  bagts: string | null;
  workers: number;
  technik: number;
  mongol: number | null;
  gadaad: number | null;
  /** Өмнөх өдөр — өмнөх тайлан огт байхгүй бол null */
  prev: number | null;
  delta: number | null;
  /** 0–100 (сөрөг = бууралт); өмнөх 0 бол null */
  deltaPct: number | null;
  /** Сүүлийн тайланд 0 боловч өмнөх 7 хоногт тоотой байсан */
  unreported: boolean;
};

export type WorkforceDetail = {
  latestKey: string | null;
  prevKey: string | null;
  workersLatest: number | null;
  workersPrev: number | null;
  delta: number | null;
  deltaPct: number | null;
  manHours: number | null;
  technik: number | null;
  /** Толгойн `Niit_ajiltan` — компанийн нийлбэртэй зөрвөл хэрэглэгч мэдэх ёстой */
  headerWorkers: number | null;
  staleDays: number | null;
  /** Сүүлийн тайланд ороогүй компанийн `sfx`-үүд */
  unreported: string[];
  incomplete: boolean;
  companies: WorkforceCompanyRow[];
  days: WorkforceDay[];
};

export type WorkforceKpi = KpiResult & { detail: WorkforceDetail };

/* ══════════════ Туслахууд ══════════════ */

const UB_OFFSET_MS = 8 * 3_600_000;

/** epoch ms → «YYYY-MM-DD» Улаанбаатарын (+08:00) хуанлиар — `toISOString` UTC-ээр огтолдог */
export const ubDayKey = (ms: number): string => (
  new Date(ms + UB_OFFSET_MS).toISOString().slice(0, 10)
);

/** ArcGIS утга → тоо; null/''/тоо биш бол null (0 БИШ) */
const numOrNull = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

const F = HABEA.labor.fields;
const COMPANIES = HABEA.labor.companies;

function companyDay(r: Row, sfx: string, bagtsFixed: string | null): CompanyDay {
  const f = laborCompanyFields(sfx);
  const niit = numOrNull(r[f.niitAjiltan]);
  const mongol = numOrNull(r[f.mongol]);
  const gadaad = numOrNull(r[f.gadaad]);
  const technik = numOrNull(r[f.niitTehnik]);
  const split = mongol != null || gadaad != null ? (mongol ?? 0) + (gadaad ?? 0) : null;
  const workers = niit != null && niit > 0 ? niit : (split ?? 0);
  const bagtsRaw = r[f.bagts];
  return {
    workers, technik: technik ?? 0, mongol, gadaad,
    bagts: bagtsFixed ?? (blank(bagtsRaw) ? null : String(bagtsRaw).trim()),
  };
}

/**
 * ГҮЙЦЭТГЭГЧ ТУХАЙН ӨДӨР ТАЙЛАН ӨГСӨН ҮҮ — «ажилтан ЭСВЭЛ техник > 0».
 */
export const isReported = (d: Pick<CompanyDay, 'workers' | 'technik'>): boolean =>
  d.workers > 0 || d.technik > 0;

/** Түүхий мөрөөс — `isReported`-ийн ижил дүрэм (`companyDay`-ийн ажилтны нөхөлттэй) */
export const companyReported = (r: Row, sfx: string): boolean =>
  isReported(companyDay(r, sfx, null));

/**
 * ТАЙЛАНГИЙН ШИНЭЛЭГ БАЙДАЛ — сүүлийн тайлангаас хойш хэдэн хоног, хуучирсан эсэх.
 */
export function laborStaleness(asOf: number | null, now: number): { days: number | null; stale: boolean } {
  const days = asOf == null || asOf <= 0 ? null : daysBetween(asOf, now);
  return { days, stale: days != null && days > WORKFORCE_STALE_DAYS };
}

/** Нэг мөр → өдрийн бүртгэл (компанийн нийлбэрийг энд бодно) */
function dayOf(r: Row, at: number, oid: number | null, rowsInDay: number): WorkforceDay {
  const comp: Record<string, CompanyDay> = {};
  let anyWorkers = false;
  let anyTechnik = false;
  let workers = 0;
  let technik = 0;
  for (const c of COMPANIES) {
    const f = laborCompanyFields(c.sfx);
    if (!blank(r[f.niitAjiltan]) || !blank(r[f.mongol]) || !blank(r[f.gadaad])) anyWorkers = true;
    if (!blank(r[f.niitTehnik])) anyTechnik = true;
    const d = companyDay(r, c.sfx, c.bagts);
    comp[c.sfx] = d;
    workers += d.workers;
    technik += d.technik;
  }
  return {
    key: ubDayKey(at),
    at,
    oid,
    rowsInDay,
    header: {
      workers: numOrNull(r[F.niitAjiltan]),
      manHours: numOrNull(r[F.hunTsag]),
      technik: numOrNull(r[F.niitTehnik]),
    },
    comp,
    workers: anyWorkers ? workers : null,
    technik: anyTechnik ? technik : null,
  };
}

/**
 * ArcGIS-ийн системийн талбарууд — `outFields`-д ил нэрлэнэ (`*` биш).
 */
export const EDIT_DATE_FIELD = 'last_edited_date';
export const OID_FIELD = 'objectid';

type DayPick = { r: Row; at: number; edited: number; oid: number; n: number };

/**
 * `a` нь `b`-ээс «сүүлийнх» үү — max `Ognoo` → max `EditDate` → max `objectid`.
 */
const newer = (a: DayPick, b: DayPick): boolean => (
  a.at !== b.at ? a.at > b.at
    : a.edited !== b.edited ? a.edited > b.edited
      : a.oid > b.oid
);

/**
 * Түүхий мөрүүд → өдрийн бүртгэлүүд, ШИНЭЭС ХУУЧИН руу.
 * Огноогүй/0 огноотой мөр (дуусаагүй маягт) хасагдана; нэг өдөрт олон мөр
 * байвал `newer`-ийн дүрмээр сүүлийнх нь үлдэнэ (толгой).
 */
/**
 * НЭГ ӨДРИЙН ОЛОН МӨРИЙГ НЭГТГЭНЭ (2026-11-19, аудит): өөр компаниуд нэг өдөр ТУСДАА маягт бөглөсөн бол (08-21: HBZIT 247 ·
 * MK 389) сүүлийн мөр л үлддэг байсан тул 400 хүн-өдөр хаягдсан. Суурь нь сүүлийн мөр (`newer`); тэр мөрөнд хоосон КОМПАНИЙН
 * талбаруудыг тухайн компанийг бөглөсөн хамгийн сүүлийн бусад мөрөөс авна. Ижил компанийг хоёр мөр бөглөсөн бол сүүлийнх ялна.
 */
function mergeDayRows(main: Row, others: readonly Row[]): Row {
  if (!others.length) return main;
  const out: Row = { ...main };
  /* Нэгтгэлд компанийн тоо нь орсон маягтууд — толгойн нийлбэрт зөвхөн эдгээр (доор) */
  const used = new Set<Row>([main]);
  /* 2026-11-24: маягт бүрээс АВСАН компаниуд — үлдсэн (шинэ маягтаар солигдсон) компанийг толгойн дүнгээс хасна */
  const taken = new Map<Row, Set<string>>();
  const hasCo = (r: Row, sfx: string) => {
    const fl = laborCompanyFields(sfx);
    return [fl.mongol, fl.gadaad, fl.niitAjiltan, fl.niitTehnik].some((k) => !blank(r[k]) && Number(r[k]) !== 0);
  };
  for (const c of COMPANIES) {
    const fl = laborCompanyFields(c.sfx);
    const keys = [fl.mongol, fl.gadaad, fl.niitAjiltan, fl.niitTehnik];
    /* 0 нь «бөглөөгүй» маягтад ч бичигддэг — өөр мөр тэр компанийг 0-ээс их утгаар бөглөсөн бол түүнийг авна */
    const has = (r: Row) => hasCo(r, c.sfx);
    if (has(out)) continue;
    const src = others.find(has);
    if (src) {
      used.add(src);
      (taken.get(src) ?? taken.set(src, new Set()).get(src)!).add(c.sfx);
      for (const k of [...keys, fl.bagts]) out[k] = src[k];
    }
  }
  /* 2026-11-20 (засвар): маягтын НИЙТ талбар (ажилтан, хүн цаг, техник) — компани тус бүр өөр маягт илгээдэг тул нийлбэр.
     2026-11-23 (засвар): зөвхөн компанийн тоо нь нэгтгэлд ОРСОН маягтуудыг нэмнэ. Нэг компани залруулж дахин илгээсэн маягт
     компанийн тоонд ордоггүй (сүүлийнх нь үлдэнэ) тул нийт дүнд ч орохгүй — урьд нь ажилтан 389, хүн цаг 6,224 (хоёр дахин) гардаг байв.
     2026-11-24 (засвар): хуучин маягтын толгойгоос шинэ маягтаар СОЛИГДСОН компанийн хэсгийг хасна. Жишээ: X = ХБЗИТ 100 + МК 50
     (150 / 1,200 цаг), Y = ХБЗИТ 110 (110 / 880 цаг) → 160 / 1,280 (урьд 260 / 2,080). Ажилтан, техник — солигдсон компанийн тоог
     хасна; хүн цаг компаниар хадгалагддаггүй тул үлдсэн компанийн ажилтны хувиар. */
  const part = (r: Row): { w: number; t: number; h: number } => {
    if (r === main) return { w: 1, t: 1, h: 1 };
    const keep = taken.get(r) ?? new Set<string>();
    let keptW = 0; let lostW = 0; let lostT = 0; let keptN = 0; let lostN = 0;
    for (const c of COMPANIES) {
      if (!hasCo(r, c.sfx)) continue;
      const d = companyDay(r, c.sfx, null);
      if (keep.has(c.sfx)) { keptW += d.workers; keptN += 1; } else { lostW += d.workers; lostT += d.technik; lostN += 1; }
    }
    const shareH = keptW + lostW > 0 ? keptW / (keptW + lostW) : (keptN + lostN > 0 ? keptN / (keptN + lostN) : 1);
    return { w: lostW, t: lostT, h: shareH };
  };
  const adj = (r: Row, k: string, v: number): number => {
    if (r === main) return v;
    const p = part(r);
    if (k === F.hunTsag) return v * p.h;
    return Math.max(0, v - (k === F.niitAjiltan ? p.w : p.t));
  };
  for (const k of [F.niitAjiltan, F.hunTsag, F.niitTehnik]) {
    const vals = [main, ...others.filter((r) => used.has(r))]
      .map((r) => (blank(r[k]) || !Number.isFinite(Number(r[k])) ? null : adj(r, k, Number(r[k]))))
      .filter((v): v is number => v != null);
    if (vals.length) out[k] = vals.reduce((a, v) => a + v, 0);
  }
  return out;
}

/** ӨДӨР БҮРЭЭС НЭГ (НИЙЛҮҮЛСЭН) МӨР — `groupDays`-тэй ижил дүрэм; ХАБЭА хуудасны өдрийн цуваанд (2026-11-20) */
export function mergedRowPerDay(rows: readonly Row[], keyOf: (ms: number) => string = ubDayKey): Row[] {
  const by = new Map<string, Row[]>();
  for (const r of rows) {
    const at = numOrNull(r[F.ognoo]);
    if (at == null || at <= 0) continue;
    const k = keyOf(at);
    (by.get(k) ?? by.set(k, []).get(k)!).push(r);
  }
  const out: Row[] = [];
  for (const list of by.values()) {
    const picks = list.map((r): DayPick => ({ r, at: numOrNull(r[F.ognoo])!, edited: numOrNull(r[EDIT_DATE_FIELD]) ?? 0, oid: numOrNull(r[OID_FIELD]) ?? 0, n: 1 }))
      .sort((p, q) => (newer(p, q) ? -1 : 1));
    out.push(mergeDayRows(picks[0].r, picks.slice(1).map((p) => p.r)));
  }
  return out;
}

/**
 * 2026-11-30 (аудит): ИРЭЭДҮЙН огноотой маягтыг хасна (Улаанбаатарын өнөөдрөөс хойших өдөр) — огноо буруу шивсэн нэг маягт
 * (2026 → 2027) «хамгийн сүүлийн тайлан» болж, бодит өдрийн тайлангуудыг дарж, «шинэ» мэт харагддаг байв (`safety.ts`-ийн
 * `ognoo <= now` дүрэмтэй нэг санаа). Огноогүй мөр хэвээр (дуудагч нар өөрсдөө алгасна).
 */
export function pastLaborRows<R extends Row>(rows: readonly R[], now: number): R[] {
  const today = ubDayKey(now);
  return rows.filter((r) => {
    const at = numOrNull(r[F.ognoo]);
    return at == null || at <= 0 || ubDayKey(at) <= today;
  });
}

export function groupDays(rows: Row[]): WorkforceDay[] {
  const best = new Map<string, DayPick>();
  const all = new Map<string, DayPick[]>();
  for (const r of rows) {
    const at = numOrNull(r[F.ognoo]);
    if (at == null || at <= 0) continue;
    const cand: DayPick = {
      r, at, edited: numOrNull(r[EDIT_DATE_FIELD]) ?? 0, oid: numOrNull(r[OID_FIELD]) ?? 0, n: 1,
    };
    const key = ubDayKey(at);
    (all.get(key) ?? all.set(key, []).get(key)!).push(cand);
    const cur = best.get(key);
    if (!cur) best.set(key, cand);
    else {
      cand.n = cur.n + 1;
      if (newer(cand, cur)) best.set(key, cand);
      else cur.n = cand.n;
    }
  }
  return [...best.entries()]
    .sort((a, b) => b[1].at - a[1].at)
    .map(([key, x]) => {
      const rest = (all.get(key) ?? []).filter((p) => p !== x).sort((p, q) => (newer(p, q) ? -1 : 1)).map((p) => p.r);
      return dayOf(mergeDayRows(x.r, rest), x.at, numOrNull(x.r[OID_FIELD]), x.n);
    });
}

/**
 * ӨДӨР БҮРЭЭС НЭГ ТҮҮХИЙ МӨР — `groupDays`-ийн ЯГ ИЖИЛ дүрмээр (`newer`), мөрийг
 * өөрийг нь (`Row`) буцаана.
 */
export function latestRowPerDay(rows: readonly Row[], keyOf: (ms: number) => string = ubDayKey): Row[] {
  const best = new Map<string, DayPick>();
  for (const r of rows) {
    const at = numOrNull(r[F.ognoo]);
    if (at == null || at <= 0) continue;
    const cand: DayPick = {
      r, at, edited: numOrNull(r[EDIT_DATE_FIELD]) ?? 0, oid: numOrNull(r[OID_FIELD]) ?? 0, n: 1,
    };
    const key = keyOf(at);
    const cur = best.get(key);
    if (!cur || newer(cand, cur)) best.set(key, cand);
  }
  const keep = new Set<Row>([...best.values()].map((x) => x.r));
  return rows.filter((r) => {
    const at = numOrNull(r[F.ognoo]);
    return at == null || at <= 0 || keep.has(r);
  });
}

/**
 * ХАМГИЙН СҮҮЛИЙН НЭГ МӨР — `newer`-ийн ЯГ ИЖИЛ дүрмээр: max `Ognoo` → max `EditDate`
 * → max `objectid` (2026-10-01, «хэрэглэгч: бүгдийг зас»).
 */
export function latestLaborRow(rows: readonly Row[]): Row | null {
  let best: DayPick | null = null;
  for (const r of rows) {
    const at = numOrNull(r[F.ognoo]);
    if (at == null || at <= 0) continue;
    const cand: DayPick = {
      r, at, edited: numOrNull(r[EDIT_DATE_FIELD]) ?? 0, oid: numOrNull(r[OID_FIELD]) ?? 0, n: 1,
    };
    if (!best || newer(cand, best)) best = cand;
  }
  if (!best) return null;
  /* 2026-11-19 (аудит: «ажиллах хүчийг хоёр газар өөрөөр тоолдог»): тэр ӨДРИЙН өөр маягтуудыг `groupDays`-тэй ИЖИЛ
     дүрмээр нийлүүлнэ — нэг өдөр хоёр компани тус тусдаа маягт илгээвэл хоёулаа тоологдоно */
  const day = ubDayKey(best.at);
  const top = best;
  const rest = rows
    .filter((r) => r !== top.r && (() => { const at = numOrNull(r[F.ognoo]); return at != null && at > 0 && ubDayKey(at) === day; })())
    .map((r): DayPick => ({ r, at: numOrNull(r[F.ognoo])!, edited: numOrNull(r[EDIT_DATE_FIELD]) ?? 0, oid: numOrNull(r[OID_FIELD]) ?? 0, n: 1 }))
    .sort((p, q) => (newer(p, q) ? -1 : 1))
    .map((x) => x.r);
  return rest.length ? mergeDayRows(top.r, rest) : top.r;
}

/**
 * НЭГ МӨРИЙН ХҮН ХҮЧ — компани бүрийн нийлбэр (`companyDay`: нийт хоосон/0 бол монгол + гадаад).
 */
export function laborHeadOf(r: Row): WorkforceDay {
  return dayOf(r, numOrNull(r[F.ognoo]) ?? 0, numOrNull(r[OID_FIELD]), 1);
}

/** Бууралтын хувь ба тайлангийн шинэлэг байдлаас нэгдсэн түвшин */
export function workforceLevel(deltaPct: number | null, staleDays: number | null): Level {
  const drop: Level = deltaPct == null ? 'neutral'
    : deltaPct <= WORKFORCE_DROP_BAD ? 'bad'
      : deltaPct <= WORKFORCE_DROP_WARN ? 'warn' : 'good';
  const stale: Level = staleDays == null ? 'unknown'
    : staleDays > WORKFORCE_STALE_DAYS ? 'warn' : 'good';
  return worstOf([drop, stale]);
}

const UNIT = () => tr('хүн ажиллаж байна');

const EMPTY_DETAIL = (): WorkforceDetail => ({
  latestKey: null, prevKey: null, workersLatest: null, workersPrev: null,
  delta: null, deltaPct: null, manHours: null, technik: null, headerWorkers: null,
  staleDays: null, unreported: [], incomplete: false, companies: [], days: [],
});

/* ══════════════ Цэвэр тооцоо ══════════════ */

export function computeWorkforce(rows: Row[], now: number): WorkforceKpi {
  const days = groupDays(pastLaborRows(rows, now));
  const latest = days[0];
  if (!latest) {
    return {
      value: '—', unit: UNIT(), facts: [], level: 'unknown', tables: [], issues: [],
      asOf: null, failedSources: [], detail: EMPTY_DETAIL(),
    };
  }
  const prev = days[1] ?? null;

  /* ── Компани тус бүр ── */
  const lookbackFrom = latest.at - WORKFORCE_LOOKBACK_DAYS * 86_400_000;
  const lookback = days.filter((d) => d.at < latest.at && d.at >= lookbackFrom);
  const companies: WorkforceCompanyRow[] = COMPANIES.map((c) => {
    const cur = latest.comp[c.sfx];
    const p = prev?.comp[c.sfx] ?? null;
    const prevW = p ? p.workers : null;
    const delta = prevW == null ? null : cur.workers - prevW;
    const deltaPct = prevW == null || prevW === 0 || delta == null ? null : (delta / prevW) * 100;
    const activeBefore = lookback.some((d) => {
      const x = d.comp[c.sfx];
      return !!x && isReported(x);
    });
    const unreported = !isReported(cur) && activeBefore;
    return {
      sfx: c.sfx, label: c.label,
      bagts: cur.bagts ?? p?.bagts ?? null,
      workers: cur.workers, technik: cur.technik, mongol: cur.mongol, gadaad: cur.gadaad,
      prev: prevW, delta, deltaPct, unreported,
    };
  });
  const unreported = companies.filter((c) => c.unreported).map((c) => c.sfx);

  /* ── Нийт ── */
  const workersLatest = latest.workers;
  const workersPrev = prev ? prev.workers : null;
  let both = 0;
  let dCur = 0;
  let dPrev = 0;
  for (const c of COMPANIES) {
    const cur = latest.comp[c.sfx];
    const p = prev?.comp[c.sfx];
    if (!cur || !p || !isReported(cur) || !isReported(p)) continue;
    both += 1;
    dCur += cur.workers;
    dPrev += p.workers;
  }
  const delta = workersLatest == null || workersPrev == null || !both ? null : dCur - dPrev;
  const deltaPct = delta == null || !dPrev ? null : (delta / dPrev) * 100;
  const staleDays = daysBetween(latest.at, now);

  /* ── Баримтууд — зөвхөн тоо ── */
  const facts: string[] = [];
  if (delta != null) {
    const sgn = delta > 0 ? '+' : '';
    facts.push(deltaPct == null
      ? tr('{0} хүн өмнөх тайлангаас', `${sgn}${num(delta)}`)
      : tr('{0} хүн өмнөх тайлангаас ({1})', `${sgn}${num(delta)}`, `${sgn}${pct(deltaPct)}`));
  }
  if (latest.technik != null) facts.push(tr('техник {0}', num(latest.technik)));
  if (latest.header.manHours != null) facts.push(tr('хүн цаг {0} (ажилтан × 8 цаг, тооцоолсон)', num(latest.header.manHours)));
  facts.push(prev ? tr('{0} · өмнөх {1}', latest.key, prev.key) : latest.key);
  if (unreported.length) facts.push(tr('{0} компани тайлангүй — нийт дутуу', unreported.length));

  /* ── Хүснэгт 1: компаниар, хамгийн их бууралт эхэнд ── */
  const compRows = companies
    .filter((c) => c.unreported || c.workers > 0 || c.technik > 0 || (c.prev ?? 0) > 0
      || (prev?.comp[c.sfx]?.technik ?? 0) > 0)
    .sort((a, b) => {
      if (a.delta == null && b.delta == null) return b.workers - a.workers;
      if (a.delta == null) return 1;
      if (b.delta == null) return -1;
      return a.delta - b.delta || b.workers - a.workers;
    })
    .map((c): Cell[] => [
      cell(c.unreported ? `${c.label} (${tr('тайлангүй')})` : c.label),
      cell(c.bagts),
      cell(c.workers, 'count'),
      cell(c.prev, 'count'),
      cell(c.delta, 'count'),
      cell(c.technik, 'count'),
      cell(c.mongol, 'count'),
      cell(c.gadaad, 'count'),
    ]);
  const byCompany = table(
    tr('Компаниар — сүүлийн тайлан'),
    [tr('Компани'), tr('Багц'), tr('Ажилтан'), tr('Өмнөх'), tr('Зөрүү'), tr('Техник'), tr('Монгол'), tr('Гадаад')],
    compRows,
  );

  /* ── Хүснэгт 2: сүүлийн 14 хоног, нийт ── */
  const trendFrom = latest.at - WORKFORCE_TREND_DAYS * 86_400_000;
  const trend = table(
    tr('Сүүлийн 14 хоног — нийт'),
    [tr('Огноо'), tr('Ажилтан'), tr('Техник'), tr('Хүн-цаг')],
    days
      .filter((d) => d.at >= trendFrom)
      .map((d): Cell[] => [
        cell(d.key),
        cell(d.workers, 'count'),
        cell(d.technik, 'count'),
        cell(d.header.manHours, 'count'),
      ]),
  );

  /* ── Анхааруулга — нэрээр ── */
  const issues: KpiIssue[] = [];
  companies
    .filter((c) => !c.unreported && c.deltaPct != null && c.deltaPct <= WORKFORCE_DROP_BAD
      && (c.prev ?? 0) >= WORKFORCE_COMPANY_MIN_PREV)
    .sort((a, b) => (a.deltaPct ?? 0) - (b.deltaPct ?? 0))
    .forEach((c) => issues.push({
      tone: 'warn',
      text: tr('{0} — {1} → {2} хүн', c.label, num(c.prev), num(c.workers)),
    }));
  companies
    .filter((c) => c.unreported)
    .forEach((c) => issues.push({ tone: 'warn', text: tr('{0} — сүүлийн тайланд орсонгүй', c.label) }));

  const base: Level = workersLatest == null ? 'unknown' : workforceLevel(deltaPct, staleDays);
  const level: Level = unreported.length && base === 'good' ? 'warn' : base;

  return {
    value: num(workersLatest),
    unit: UNIT(),
    facts,
    level,
    tables: [byCompany, trend],
    issues,
    asOf: latest.at,
    failedSources: [],
    detail: {
      latestKey: latest.key,
      prevKey: prev?.key ?? null,
      workersLatest, workersPrev, delta, deltaPct,
      manHours: latest.header.manHours,
      technik: latest.technik,
      headerWorkers: latest.header.workers,
      staleDays,
      unreported,
      incomplete: unreported.length > 0,
      companies,
      days,
    },
  };
}

/* ══════════════ Ачаалагч ══════════════ */

function outFields(): string[] {
  const out: string[] = [OID_FIELD, EDIT_DATE_FIELD, F.ognoo, F.niitAjiltan, F.hunTsag, F.niitTehnik];
  for (const c of COMPANIES) {
    const f = laborCompanyFields(c.sfx);
    out.push(f.mongol, f.gadaad, f.niitAjiltan, f.niitTehnik);
    if (c.bagts) out.push(f.bagts);
  }
  return out;
}

/**
 * Ганц эх сурвалж — унавал ЮУ Ч ачаалагдаагүй тул шидэнэ (`cached` унасан
 * амлалтыг хадгалдаггүй, дараагийн дуудалт дахин оролдоно).
 */
const loadLaborRows = cached(() => queryFeatures(HABEA.labor.url, {
  outFields: outFields(),
  orderBy: `${F.ognoo} DESC, ${OID_FIELD} DESC`,
}), 5 * 60_000, ['HABEA']);

export const loadWorkforceKpi = cached(async (): Promise<KpiResult> => computeWorkforce(await loadLaborRows(), Date.now()), 5 * 60_000, ['HABEA']);

/** Өдрүүд — сүүлийнх эхэнд (`groupDays`); нийтийн вэбийн хүн хүч (`lib/publicSync`, 2026-11-03) */
export const loadWorkforceDays = cached(async (): Promise<WorkforceDay[]> => groupDays(pastLaborRows(await loadLaborRows(), Date.now())), 5 * 60_000, ['HABEA']);
