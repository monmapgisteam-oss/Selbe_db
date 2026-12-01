/**
 * ТӨЛӨВЛӨГӨӨТ ГҮЙЦЭТГЭЛИЙН МУРУЙ — «Гүйцэтгэл бөглөх» хуудасны ХУВААРЬТ
 * үндэслэсэн, сар тутмын өссөн хувь.
 *
 *     cumPct = (тухайн сар хүртэлх мөнгө) / (12 сарын ЦОНХНЫ нийлбэр)
 *
 * Хуваагч нь ТОГТМОЛ 12 сарын цонхны нийлбэр тул муруй нь цонх дуусахад ҮРГЭЛЖ
 * 100% болно. Дэлгэц дээр «2026-09-д төсөл 100% дуусна» гэж гарч байсан нь
 * ЯГ ЭНЭ: төсөл бодитоор 2027-12 хүртэл үргэлжилдэг.
 *
 * Улмаас Багц 1-ийн «Б.» мөрийн өөрийн огноо 2027-04-20-нд дуусдаг ч дэд
 * ажлууд нь 2028-01-01 хүртэл үргэлжилдэг байв: муруй 2027-08-д 100%
 * хүрч, «Хуваарь» дээр ажил үргэлжилсээр байхад «төлөвлөгөө дууссан» гэж
 * ХУДАЛ хэлж байлаа.
 *
 * Тиймээс `planCurve`-д өгөхөөс ӨМНӨ бүлгийн мөрүүдийн огноог цэвэрлэдэг БАЙВ.
 */
import { PKGS, loadSchema, type Schema } from '@/modules/sheet/bagts.pkg';
import { loadRows, planCurve, msToDay } from '@/modules/sheet/bagtsSheet';
import { t as tr } from './i18nCore';
import { pct } from './format';
import { bagtsKey, blockKey, isConstructionNo } from './services';
import { loadBlockWeights, uniqueBlockCounts, weightOf } from './blockProgress';
import { countPlanRows, loadPkgPlanCached, planPctFromMonths, type PkgPlan } from './huvaariObyem';
import { register } from './dataBus';
import { negjOf } from '@/modules/sheet/negj';

/** Нэг сарын цэг */
export type PlanPoint = {
  /** «2026-09» */
  label: string;
  /** Төлөвлөгөөт хувь 0–100 */
  pct: number;
  /**
   * ТУХАЙН САРД төлөвлөсөн обьём (хуваарийн сарын задаргаанаас).
   * 2026-12-01: ЗӨВХӨН тэр сарын бүх ажил НЭГ хэмжих нэгжтэй үед (`monthVolOf`) — өөр нэгжүүд (м³ + т + ш) холилдсон
   * сард `null` (нэмж болохгүй тоо харуулахгүй); багц/төслийн нийлбэрт давхардсан блок нэг л удаа.
   */
  vol: number | null;
};

/** Нэг ажил × блок × сарын төлөвлөсөн обьём, нэгжтэйгээ (`volCells`) */
export type VolCell = { blok: string; sar: string; unit: string; v: number };

/**
 * ХУУДАСНЫ сарын обьёмын нүднүүд (цэвэр — тестлэгдэнэ, 2026-12-01). Хуудсанд ОДОО байгаа навч ажил (`des`) ба блок
 * (`bld`)-ынх л — устсан ажил / блокийн үлдэгдэл мөр орохгүй. Нэгж: ажлын нэрнээс (`negjOf`); тодорхойгүй бол ажил
 * бүр өөрийн нэгжтэй гэж үзнэ (`des:<код>`) — хоёр тодорхойгүй ажил «нэг нэгж» болж нийлэхгүй.
 */
export function volCells(
  rows: readonly { des: number | null; work?: string | null; group?: boolean }[],
  plan: PkgPlan,
  bld: readonly string[],
): VolCell[] {
  const unitOf = new Map<number, string>();
  for (const r of rows) if (!r.group && r.des != null) unitOf.set(r.des, negjOf(r.work) ?? `des:${r.des}`);
  const has = new Set(bld);
  const out: VolCell[] = [];
  for (const [des, byBlok] of plan) {
    const unit = unitOf.get(des);
    if (unit == null) continue;
    for (const [blok, m] of byBlok) {
      if (!has.has(blok)) continue;
      for (const [sar, v] of m) if (v != null && Number.isFinite(v)) out.push({ blok, sar, unit, v });
    }
  }
  return out;
}

/**
 * Сар → обьёмын нийлбэр; сард ХОЁР БА ТҮҮНЭЭС ДЭЭШ нэгж байвал `null` (цэвэр, 2026-12-01). `skipBlok` — аль хэдийн
 * тоологдсон блок (багцын өмнөх хуудсанд байсан) — `monthlyMoney.loadSheetMoney`-тэй ижил дүрэм.
 */
export function monthVolOf(cells: readonly VolCell[], skipBlok: (blok: string) => boolean = () => false): Map<string, number | null> {
  const acc = new Map<string, { s: number; units: Set<string> }>();
  for (const c of cells) {
    if (skipBlok(c.blok)) continue;
    const a = acc.get(c.sar) ?? acc.set(c.sar, { s: 0, units: new Set() }).get(c.sar)!;
    a.s += c.v;
    a.units.add(c.unit);
  }
  const out = new Map<string, number | null>();
  for (const [sar, a] of acc) out.set(sar, a.units.size > 1 ? null : a.s);
  return out;
}

export type PlanCurve = {
  months: PlanPoint[];
  /** Хуудас бүрийн муруй — `Pkg.key`-ээр («b1_9f») түлхүүрлэсэн */
  bySheet: Map<string, PlanPoint[]>;
  /** Багц бүрийн муруй — `bagtsKey(Pkg.group)`-оор; `Pack.key`-тэй ТААРНА */
  byBagts: Map<string, PlanPoint[]>;
  /** Хуваарийн муж (ms) — тэнхлэгийг эндээс тогтооно */
  from: number | null;
  to: number | null;
  /**
   * УНШИГДААГҮЙ хуудсууд (`Pkg.key`) — бүдүүвч эсвэл мөр нь (дахин
   * оролдлогын дараа ч) татагдаагүй.
   */
  failed: string[];
};

const OK_LO = Date.UTC(2000, 0, 1);
const OK_HI = Date.UTC(2100, 0, 1);
const sane = (ms: unknown): ms is number => typeof ms === 'number'
  && Number.isFinite(ms) && ms >= OK_LO && ms <= OK_HI;

/** Сарын СҮҮЛИЙН өдөр — тухайн сарын эцсийн байдлаар үнэлнэ */
const monthEnd = (y: number, m: number) => Date.UTC(y, m + 1, 0);
const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;

/** Тэнхлэгийн дээд хязгаар (сар) — гажигтай огнооноос сэргийлнэ */
export const AXIS_MAX_MONTHS = 120;

/**
 * САРЫН ТЭНХЛЭГ — `from`-ын сараас `to`-гийн сар хүртэл (цэвэр функц, тестлэгдэнэ).
 */
export function monthAxis(from: number, to: number): { axis: { label: string; asOf: number }[]; capped: boolean } {
  const d0 = new Date(from);
  const d1 = new Date(to);
  const axis: { label: string; asOf: number }[] = [];
  let capped = false;
  for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth(); ;) {
    axis.push({ label: ym(y, m), asOf: monthEnd(y, m) });
    if (y === d1.getUTCFullYear() && m === d1.getUTCMonth()) break;
    m += 1; if (m > 11) { m = 0; y += 1; }
    /* Гажигтай өгөгдлөөс сэргийлэх дээд хязгаар */
    if (axis.length > AXIS_MAX_MONTHS) { capped = true; break; }
  }
  return { axis, capped };
}

/** Нэг хуудасны бэлтгэсэн төлөв */
type Sheet = {
  key: string;
  group: string;
  rows: Awaited<ReturnType<typeof loadRows>>['rows'];
  /** Хуудасны ӨӨРИЙН блокийн тоо — `planCurve`-ийн дундаж үүгээр */
  nBld: number;
  /** Блокийн шошгууд (`Schema.bld`) — багц доторх давхардлыг ялгахад */
  bld: readonly string[];
  nUniq: number;
  /** Блокгүй (синтетик нэг блок) хуудас — багцын муруйд орно, ТӨСЛИЙН нийт (орон сууцны блокийн) муруйд орохгүй */
  synthetic?: boolean;
  /** «Б. БАРИЛГА УГСРАЛТЫН АЖИЛ» мөрийн индекс; олдоогүй бол `-1` */
  bi: number;
  /** Сарын задаргааны хувь бодогч (задаргаагүй бол `undefined`) */
  planPct?: (row: { des: number | null; vol?: number | null; start: (number | null)[]; end: (number | null)[] }, b: number, asOf: number) => number | null;
  /** Сар → тухайн сард төлөвлөсөн обьёмын нийлбэр (нэгж холилдсон сар `null` — `monthVolOf`) */
  volByMonth: Map<string, number | null>;
  /** Сарын обьёмын нүднүүд — багц/төслийн нийлбэрт (давхардсан блокийг алгасаж, нэгжийг шалгаж) */
  cells: VolCell[];
  from: number;
  to: number;
};

/**
 * Хуваариас төлөвлөгөөт муруйг бодно.
 */
/**
 * МУРУЙД ХЭРЭГТЭЙ БАГАНУУД — `loadRows`-ийн `fields` (2026-10-04, гүйцэтгэлийн аудит).
 */
export const planFields = (sc: Schema): string[] => [...new Set([
  sc.f.oid, sc.f.no, sc.f.work, sc.f.gun, sc.f.fillDate, sc.f.asOf, sc.f.des,
  sc.f.wD, sc.f.vol, sc.f.unit, sc.f.money,
  ...sc.start, ...sc.end,
].filter((x): x is string => !!x))];

/**
 * ЗАДАРГААНЫ ХҮСНЭГТ ХООСОН УУ — `countPlanRows`-ийн 5 минутын кэш.
 */
let planEmptyP: Promise<boolean> | null = null;
let planEmptyAt = 0;
register(() => { planEmptyP = null; }, ['HUVAARI_OBYEM']);
function planTableEmpty(): Promise<boolean> {
  if (!planEmptyP || Date.now() - planEmptyAt > 5 * 60_000) {
    planEmptyAt = Date.now();
    const raw = countPlanRows();
    const mine = raw.then((c) => c === 0);
    planEmptyP = mine;
    void raw.then((c) => { if (c == null && planEmptyP === mine) planEmptyP = null; });
  }
  return planEmptyP;
}

export async function loadPlanCurve(): Promise<PlanCurve> {
  const sheets: Sheet[] = [];
  /** Уншигдаагүй хуудсууд — `PlanCurve.failed` */
  const failed: { key: string; group: string }[] = [];
  const retry = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch {
      await new Promise((res) => setTimeout(res, 800));
      return fn();
    }
  };
  const emptyP = planTableEmpty();

  await Promise.all(PKGS.map(async (pkg) => {
    let sc: Awaited<ReturnType<typeof loadSchema>>;
    let r: Awaited<ReturnType<typeof loadRows>>;
    /** Сарын обьёмын задаргаа — мөрийн уншилттай ЗЭРЭГ (доорх 2026-10-04) */
    let obP: Promise<PkgPlan | null> = Promise.resolve(null);
    let obFailed = false;
    try {
      /* 2026-11-20 (аудит): блокгүй багц (суурийн холболт, зам сүвлэх, Багц-11 …) — СИНТЕТИК нэг блокоор (`projectPlanInputs`-тэй
         ижил); урьд нь блок 0 тул дуугүй алгасагдаж багцын муруй (`byBagts`) гардаггүй байв */
      sc = await retry(() => loadSchema(pkg, pkg.floors != null ? {} : { synthetic: true }));
      if (!sc.bld.length) return;
      const s = sc;
      /* 2026-11-30 (аудит): сарын задаргаа уншигдаагүй бол урьд нь ЧИМЭЭГҮЙ огнооны шугаман муруй руу унаж, тэр нь эцсийн
         утга мэт 5 минут кэшлэгддэг байв — нэг дахин оролдоод, болохгүй бол хуудас уншигдаагүйтэй адил `failed`
         (`projectPlanInputs`-тэй ижил дүрэм).
         2026-12-01: `loadPkgPlanCached` — хүснэгтийн НЭГ уншилтыг бүх хуудас хуваалцана (урьд нь хуудас бүрд 1 хүсэлт);
         уналт кэшлэгдэхгүй тул дахин оролдлого шинээр татна. */
      obP = emptyP.then((empty) => (empty ? null : retry(() => loadPkgPlanCached(pkg.key)).then((x) => x.plan))).catch((e: unknown) => {
        obFailed = true;
        console.warn(`[selbe] төлөвлөгөөт муруй: ${pkg.key} сарын задаргаа уншигдсангүй — багц/төслийн муруй гаргахгүй`, e);
        return null;
      });
      r = await retry(() => loadRows(pkg, s, undefined, planFields(s), { persist: true }));
    } catch (e) {
      failed.push({ key: pkg.key, group: bagtsKey(pkg.group) });
      console.warn(`[selbe] төлөвлөгөөт муруй: ${pkg.key} уншигдсангүй — багц/төслийн муруй гаргахгүй`, e);
      return;
    }
    if (!r.rows.length) return;

    const rows = r.rows;

    /* Хуваарийн муж — АЖЛЫН мөрүүдийн огноогоор */
    let from: number | null = null;
    let to: number | null = null;
    for (const row of rows) {
      for (let b = 0; b < sc.bld.length; b += 1) {
        const s = row.start[b];
        const e = row.end[b];
        if (!sane(s) || !sane(e) || e < s) continue;
        if (from == null || s < from) from = s;
        if (to == null || e > to) to = e;
      }
    }
    if (from == null || to == null) return;

    /*
     * САРЫН ОБЬЁМЫН ЗАДАРГАА — байвал төлөвлөгөөт хувь ТҮҮГЭЭР (S-муруй).
     */
    const obPlan = await obP;
    if (obFailed) {
      failed.push({ key: pkg.key, group: bagtsKey(pkg.group) });
      return;
    }
    const planPct = obPlan && obPlan.size
      ? (row: { des: number | null; vol?: number | null; start: (number | null)[]; end: (number | null)[] }, b: number, asOf: number): number | null => {
        if (row.des == null) return null;
        const blok = sc.bld[b];
        const m = blok ? obPlan.get(row.des)?.get(blok) : undefined;
        const s = row.start[b];
        const e = row.end[b];
        /* 2026-12-01: 4 дэх аргумент — ажлын ОДООГИЙН обьём (хуваагч) */
        return m ? planPctFromMonths(m, asOf, sane(s) && sane(e) ? { start: s, end: e } : null, row.vol) : null;
      }
      : undefined;

    /*
     * САРЫН ОБЬЁМЫН НИЙЛБЭР — зөвхөн ХАРУУЛАХ зорилгоор.
     * 2026-12-01: нэгж бүрээр (`volCells` → `monthVolOf`) — урьд нь м³ + т + ш-ийг нэг тоо болгон нэмж, хуудсанд байхгүй
     * болсон ажлын мөрийг ч оруулдаг байв.
     */
    const cells = obPlan ? volCells(rows, obPlan, sc.bld) : [];
    const volByMonth = monthVolOf(cells);

    const bi = rows.findIndex((x) => isConstructionNo(x.no));
    if (bi < 0) {
      failed.push({ key: pkg.key, group: bagtsKey(pkg.group) });
      console.warn(`[selbe] төлөвлөгөөт муруй: ${pkg.key} — «Б.» мөр олдсонгүй, багц/төслийн муруй гаргахгүй`);
      return;
    }

    sheets.push({
      key: pkg.key,
      volByMonth,
      cells,
      group: bagtsKey(pkg.group),
      rows,
      nBld: sc.bld.length,
      bld: sc.bld,
      nUniq: sc.bld.length,
      synthetic: pkg.floors == null,
      bi,
      planPct,
      from,
      to,
    });
  }));

  const failedKeys = failed.map((x) => x.key);
  if (!sheets.length) {
    return { months: [], bySheet: new Map(), byBagts: new Map(), from: null, to: null, failed: failedKeys };
  }
  /** Хуудас нь унасан багцууд — тэдний нэгтгэсэн муруй ГАРАХГҮЙ */
  const failedGroups = new Set(failed.map((x) => x.group));

  const pkgOrder = new Map(PKGS.map((p, i) => [p.key, i]));
  sheets.sort((a, b) => (pkgOrder.get(a.key) ?? 0) - (pkgOrder.get(b.key) ?? 0));
  const byGroup = new Map<string, Sheet[]>();
  for (const sh of sheets) byGroup.set(sh.group, [...(byGroup.get(sh.group) ?? []), sh]);
  for (const g of byGroup.values()) {
    uniqueBlockCounts(g.map((x) => x.bld)).forEach((n, i) => { g[i].nUniq = n; });
  }

  const from = Math.min(...sheets.map((x) => x.from));
  const to = Math.max(...sheets.map((x) => x.to));

  /* Сарын тэнхлэг — хуваарийн ЭХНЭЭС ТӨГСГӨЛ хүртэл */
  const { axis, capped } = monthAxis(from, to);
  if (capped) {
    const last = axis[axis.length - 1].asOf;
    for (const sh of sheets) {
      if (sh.to > last) failedKeys.push(`${sh.key}: ${tr('хуваарийн огноо тэнхлэгийн хязгаараас ({0} сар) гадуур — {1}', String(AXIS_MAX_MONTHS), msToDay(sh.to))}`);
    }
  }
  const asOfs = axis.map((a) => a.asOf);

  const bySheet = new Map<string, PlanPoint[]>();
  /** багц → сар бүрийн (нийлбэр, блокийн тоо) */
  const gAcc = new Map<string, { s: number; n: number }[]>();
  const tAcc: { s: number; n: number }[] = axis.map(() => ({ s: 0, n: 0 }));

  /*
   * ХУУДАСНЫ ЖИН — блокуудынх нь ТӨСВИЙН нийлбэр (`loadBlockWeights`): бодит гүйцэтгэл (`pkgProgressOf`) ба ТТБ-ийн
   * төлөвлөгөөт хувьтай ИЖИЛ жин. Багцын муруйд жингүй блок — тухайн БАГЦЫН мэдэгдэж буй жингийн дундаж, төслийн
   * муруйд — БҮХ блокийн дундаж; жин огт алга (уншигдаагүй) бол блокийн тоо (урьдын зан).
   */
  const weights = await loadBlockWeights().catch(() => null);
  const keysOf = (sh: Sheet) => sh.bld.map((b) => `${sh.group}|${blockKey(b)}`);
  const allW = weightOf(sheets.flatMap(keysOf), weights);
  const gW = new Map<string, number>();
  const tW = new Map<string, number>();
  for (const g of byGroup.values()) {
    const wOf = weightOf(g.flatMap(keysOf), weights);
    for (const sh of g) {
      gW.set(sh.key, keysOf(sh).reduce((s, k) => s + wOf(k), 0));
      tW.set(sh.key, keysOf(sh).reduce((s, k) => s + allW(k), 0));
    }
  }

  /*
   * ЯГ ӨДРИЙН төлөвлөгөөт хувь (2026-12-01) — `planPctAt` сарын эцсийн хоёр цэгийн хооронд календарийн өдрөөр шугаман
   * таамагладаг байсан нь «ажлын жинхэнэ өдрүүдээр» дүрэмтэй (`planPctFromMonths` · `spanFrac`) зөрдөг байв: сарын 20-нд
   * эхлэх ганц ажилтай блок 14-нд 50% гэж гарна (зөв нь 0%). Одоо муруйн цэгүүдтэй ИЖИЛ томъёогоор (`planCurve` + ижил
   * жин) хүссэн өдрөөр нь бодож, цуваа бүрд хавсаргана (`setExactDay`); өдөр бүр нэг л удаа бодогдоно.
   */
  const dayMemo = new Map<string, Map<number, number | null>>();
  const sheetAt = (sh: Sheet, asOf: number): number | null => {
    const memo = dayMemo.get(sh.key) ?? dayMemo.set(sh.key, new Map()).get(sh.key)!;
    const d = Math.floor(asOf / 86_400_000);
    if (!memo.has(d)) {
      const v = planCurve(sh.rows, sh.nBld, [asOf], sh.planPct)[0]?.[sh.bi];
      memo.set(d, v == null || !Number.isFinite(v) ? null : v);
    }
    return memo.get(d) ?? null;
  };
  /** Хуудсуудын жигнэсэн дундаж (0–100) — доорх тэнхлэгийн давталттай ижил жин, ижил `nUniq` шүүлт */
  const aggAt = (list: readonly Sheet[], w: ReadonlyMap<string, number>, asOf: number): number | null => {
    let s = 0;
    let n = 0;
    for (const sh of list) {
      if (!sh.nUniq) continue;
      const p = sheetAt(sh, asOf);
      if (p == null) continue;
      const x = w.get(sh.key) ?? sh.nBld;
      s += p * x;
      n += x;
    }
    return n > 0 ? (s / n) * 100 : null;
  };

  for (const sh of sheets) {
    const wg = gW.get(sh.key) ?? sh.nBld;
    const wt = tW.get(sh.key) ?? sh.nBld;
    const curves = planCurve(sh.rows, sh.nBld, asOfs, sh.planPct);
    const pts: PlanPoint[] = [];
    const gArr = gAcc.get(sh.group) ?? axis.map(() => ({ s: 0, n: 0 }));
    /* Хуваарь ЭХЛЭХЭЭС ӨМНӨХ сарууд — тухайн хуудсанд төлөвлөгөө байхгүй */
    const startYm = ym(new Date(sh.from).getUTCFullYear(), new Date(sh.from).getUTCMonth());
    /* Хуваарь ДУУСАХ сар — түүнээс хойш цэг ГАРАХГҮЙ */
    const endYm = ym(new Date(sh.to).getUTCFullYear(), new Date(sh.to).getUTCMonth());
    axis.forEach((a, i) => {
      const plan = curves[i]?.[sh.bi];
      if (plan == null || !Number.isFinite(plan)) return;
      if (a.label < startYm || a.label > endYm) {
        if (!sh.nUniq) return;
        gArr[i].s += plan * wg;
        gArr[i].n += wg;
        if (!sh.synthetic) { tAcc[i].s += plan * wt; tAcc[i].n += wt; }
        return;
      }
      pts.push({ label: a.label, pct: plan * 100, vol: sh.volByMonth.get(a.label) ?? null });
      if (!sh.nUniq) return;
      /* Багц/төслийн нэгтгэлд блокийн ТӨСВӨӨР жигнэнэ. */
      gArr[i].s += plan * wg;
      gArr[i].n += wg;
      if (!sh.synthetic) { tAcc[i].s += plan * wt; tAcc[i].n += wt; }
    });
    if (pts.length) {
      bySheet.set(sh.key, pts);
      setExactDay(pts, (t) => { const p = sheetAt(sh, t); return p == null ? null : p * 100; });
    }
    gAcc.set(sh.group, gArr);
  }

  /**
   * Багц бүрийн ХУВААРИЙН МУЖ — доторх хуудсуудынхаа нэгдэл.
   */
  /** багц → сар → обьёмын нийлбэр (нэгж холилдсон сар `null`) */
  const gVol = new Map<string, Map<string, number | null>>();
  /* 2026-12-01: блокоор — багцын өмнөх хуудсанд аль хэдийн тоологдсон блокийг АЛГАСНА (`monthlyMoney.loadSheetMoney`-тэй
     ижил). Урьд нь блокуудынхаа ЗАРИМЫГ л хуваалцсан хуудас бүтнээрээ дахин нэмэгддэг байв. */
  const tCells: VolCell[] = [];
  for (const [g, list] of byGroup) {
    const seen = new Set<string>();
    const gCells: VolCell[] = [];
    for (const sh of list) {
      const before = new Set(seen);
      const fresh = sh.cells.filter((c) => { const k = blockKey(c.blok); return !k || !before.has(k); });
      for (const b of sh.bld) { const k = blockKey(b); if (k) seen.add(k); }
      gCells.push(...fresh);
      if (!sh.synthetic) tCells.push(...fresh);
    }
    gVol.set(g, monthVolOf(gCells));
  }
  /** төсөл → сар → обьёмын нийлбэр */
  const tVol = monthVolOf(tCells);

  const gRange = new Map<string, { a: string; z: string }>();
  for (const sh of sheets) {
    const a = ym(new Date(sh.from).getUTCFullYear(), new Date(sh.from).getUTCMonth());
    const z = ym(new Date(sh.to).getUTCFullYear(), new Date(sh.to).getUTCMonth());
    const cur = gRange.get(sh.group);
    gRange.set(sh.group, {
      a: cur && cur.a < a ? cur.a : a,
      z: cur && cur.z > z ? cur.z : z,
    });
  }

  const byBagts = new Map<string, PlanPoint[]>();
  for (const [g, arr] of gAcc) {
    if (failedGroups.has(g)) continue;
    const rg = gRange.get(g);
    const pts: PlanPoint[] = [];
    axis.forEach((a, i) => {
      if (rg && (a.label < rg.a || a.label > rg.z)) return;
      if (arr[i].n > 0) {
        pts.push({
          label: a.label,
          pct: (arr[i].s / arr[i].n) * 100,
          vol: gVol.get(g)?.get(a.label) ?? null,
        });
      }
    });
    if (pts.length) {
      byBagts.set(g, pts);
      const list = byGroup.get(g) ?? [];
      setExactDay(pts, (t) => aggAt(list, gW, t));
    }
  }

  const months: PlanPoint[] = [];
  axis.forEach((a, i) => {
    if (failed.length) return;
    if (tAcc[i].n > 0) {
      months.push({
        label: a.label,
        pct: (tAcc[i].s / tAcc[i].n) * 100,
        vol: tVol.get(a.label) ?? null,
      });
    }
  });
  if (months.length) {
    const real = sheets.filter((sh) => !sh.synthetic);
    setExactDay(months, (t) => aggAt(real, tW, t));
  }

  return { months, bySheet, byBagts, from, to, failed: failedKeys };
}

/**
 * ЦУВААНЫ ЯГ ӨДРИЙН бодогч (2026-12-01) — `loadPlanCurve` цуваа (массив) бүрдээ хавсаргана; `planPctAt` тэр массивыг
 * шууд авбал сар доторх өдрийг таамаглахын оронд үүгээр бодно. Хуулсан / шүүсэн массивт бодогч байхгүй — урьдын
 * шугаман таамаглал хэвээр. `asOf` — UTC шөнө дунд (мс); буцаах нь 0–100 эсвэл `null` (бодох боломжгүй → таамаглал).
 */
const exactDay = new WeakMap<object, (asOf: number) => number | null>();
export function setExactDay<T extends ReadonlyArray<{ label: string; pct: number }>>(series: T, at: (asOf: number) => number | null): T {
  exactDay.set(series, at);
  return series;
}

/**
 * ТӨЛӨВЛӨГӨӨТ ХУВЬ — ТОДОРХОЙ ӨДРИЙН байдлаар (цэвэр функц).
 * Сарын эцэс = тэр сарын цэг. Сар дотор: цуваанд яг өдрийн бодогч (`setExactDay`) байвал түүгээр, эс бөгөөс өмнөх сарын
 * эцэс → энэ сарын эцэс шугаман (урьдын зан төлөв).
 */
export function planPctAt(
  series: ReadonlyArray<{ label: string; pct: number }>,
  at: string,
): number | null {
  const y = Number(at.slice(0, 4));
  const mo = Number(at.slice(5, 7));
  const day = Number(at.slice(8, 10));
  if (!Number.isFinite(y) || !Number.isFinite(mo) || mo < 1 || mo > 12) return null;
  const cur = at.slice(0, 7);
  const prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const frac = Number.isFinite(day) ? Math.max(0, Math.min(1, day / days)) : 1;
  let p1: number | null = null;
  let p0: number | null = null;
  let past: { label: string; pct: number } | null = null;
  for (const pt of series) {
    if (pt.label === cur) p1 = pt.pct;
    else if (pt.label === prev) p0 = pt.pct;
    if (pt.label < cur && (!past || pt.label > past.label)) past = pt;
  }
  if (p1 != null) {
    const exact = exactDay.get(series);
    if (exact && Number.isFinite(day) && day >= 1 && day < days) {
      const v = exact(Date.UTC(y, mo - 1, day));
      if (v != null && Number.isFinite(v)) return v;
    }
    return (p0 ?? 0) + (p1 - (p0 ?? 0)) * frac;
  }
  return past ? past.pct : null;
}

/**
 * ХУВААРИЙН ХАМРАЛТ (%) — төлөвлөгөөт муруйн ТӨГСГӨЛИЙН утга, 0–100 (цэвэр функц).
 */
export function planCoverage(series: ReadonlyArray<{ label: string; pct: number }> | null | undefined): number | null {
  if (!series?.length) return null;
  let last = series[0];
  for (const p of series) if (p.label > last.label) last = p;
  return Number.isFinite(last.pct) ? Math.max(0, Math.min(100, last.pct)) : null;
}

export const PLAN_COVERAGE_MIN = 95;

/** Хуваарь дүгнэхэд хангалттай хамарсан уу — мэдэгдэхгүй (`null`) бол ҮГҮЙ (2026-10-22) */
export const coverageOk = (c: number | null | undefined): boolean => c != null && c >= PLAN_COVERAGE_MIN;

/**
 * «хуваарь X% хамарсан» — «Төлөвлөсөн %»-ийн хажууд (2026-10-22, аудит). Бүрэн (≥ 99.95) эсвэл
 * мэдэгдэхгүй бол '' — бүрэн хуваарьт дуу чимээ нэмэхгүй.
 */
export const coverageNote = (c: number | null | undefined): string =>
  (c == null || c >= 99.95 ? '' : tr('хуваарь {0} хамарсан', pct(c, 1)));

/**
 * ХЭМЖИЛТИЙН ӨДӨР — төлөвлөгөөг (`planPctAt`) ЯМАР өдрөөр жишихийг сонгоно.
 *   · `physAt` хүчинтэй ба тухайн сард багтана → тэр өдөр;
 *   · `physAt` алга ба сар нь ОДООГИЙН сар → ӨНӨӨДӨР;
 *   · бусад үед → сарын эцэс (`-31`, хуучин зан төлөв).
 */
export function measureDayOf(label: string, physAt: string | null | undefined, today: string): string {
  if (physAt && /^\d{4}-\d{2}-\d{2}$/.test(physAt) && physAt.slice(0, 7) === label) return physAt;
  if (label === today.slice(0, 7)) return today;
  return `${label}-31`;
}

/**
 * КЭШТЭЙ МУРУЙ (5 мин) — «Нэгтгэл гүйцэтгэл»-ийн дэлгэц ба удирдлагын тайлан
 * НЭГ хуулбарыг хуваалцана (2026-09-25).
 */
let curveP: Promise<PlanCurve> | null = null;
let curveAt = 0;
register(() => { curveP = null; }, ['BAGTS_SHEET', 'HUVAARI_OBYEM']);

export function loadPlanCurveCached(): Promise<PlanCurve> {
  if (!curveP || Date.now() - curveAt > 5 * 60_000) {
    curveAt = Date.now();
    const mine = loadPlanCurve();
    curveP = mine;
    mine.catch(() => { if (curveP === mine) curveP = null; });
    mine.then((pc) => { if (pc.failed.length && curveP === mine) curveP = null; }, () => {});
  }
  return curveP;
}
