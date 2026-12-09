/**
 * ТУХ — АЧААЛСАН ӨГӨГДЛИЙГ НЭГ ЗАГВАР БОЛГОХ (харагдац зөвхөн үүнийг уншина).
 */
import { monthKey, date, dayKey, mnt } from '@/lib/format';
import { CASHFLOW_NEW, hoAmount } from '@/lib/services';
import { t as tr } from '@/lib/i18nCore';
import { housingPct, pkgCostWeight, cfWeightRow, type CfPlanRow } from '@/lib/gdash';
import { ipcNumbers } from '@/lib/ipc';
import { contractBlocks, ipcTotals } from '@/lib/ipcTable';
import { paidShareOf, withProjectContract } from '@/lib/paidShare';
import { planPctAt, planCoverage, coverageOk, type PlanCurve } from '@/lib/planProgress';
import type { BlockHistory } from '@/lib/blockProgress';
import type { CompanyDay, WorkforceDetail } from '@/lib/ceo/workforce';
import { MS_STATUS } from '@/lib/chanarMs';
import type { TuhDoc } from './tuhDocs';
import { lagOf, pkgMonthsMap, physLatest, projectLagNow, type FinData, type MonthPt } from '@/modules/Finance';
import { physNow, progMonthsOf } from '@/modules/pkgShared';
import type { ProgPt } from '@/modules/PkgProg';
import type { Pack } from '@/modules/Bagts';
import { upstreamOf, downstreamOf, type PkgDep } from '@/lib/workDeps';
import { sheetsOf } from './tuhSchedule';
import {
  buildTuhPkgs, progressOf, statusOf, contractorGapCounts, type LiveMap, type PkgProgMap, tuhPkgKey, weekDelta, cfPlanPctAt, cfItemsOf,
  ipcOf, earned, calDaysBetween, bagtsKey, keyOwners, assignHo, measDayOf,
  lastReportOf, reportAge,
  type TuhPkg, type TuhStatus, type TuhIpc, type CommissionPartial,
} from '@/lib/tuhData';

export type DocCount = { total: number; approved: number; review: number; returned: number; draft: number };

/**
 * ТУХ-ын эх сурвалжууд — `Tuh.tsx`-ийн ачаалагч бүр. Санхүү (`loadFinData`) энд ОРОХГҮЙ:
 * түүнгүйгээр загвар огт бүрдэхгүй.
 */
export type TuhSrc = 'plan' | 'cfPlan' | 'hist' | 'commission' | 'workforce' | 'docs' | 'packs' | 'budget' | 'deps' | 'live' | 'project' | 'pkg';

/**
 * «—» → «…» — тухайн эх сурвалж ХАРААХАН АЧААЛАГДАЖ БАЙГАА бол.
 */
export const lz = (m: Pick<TuhModel, 'loading'>, ...src: TuhSrc[]) =>
  (txt: string): string => (txt === '—' && src.some((k) => m.loading.has(k)) ? '…' : txt);

export type TuhRow = {
  p: TuhPkg;
  /** Багцын түлхүүрийн өгөгдлийн (HO, сарын цэг, MA/MIR, ХАБЭА, хуваарь) ЭЗЭН мөр — `tuhData.keyOwners` */
  own: boolean;
  /**
   * Гүйцэтгэл 0–100. 2026-11-24: багцын мөрд (`byPackage`) — БАГЦЫН ГҮЙЦЭТГЭЛ («Төсөл төлөвлөгөө биелэлт», 2-р унтраалга,
   * систем даяар нэг эх); бусад мөрд `phys`-тэй ижил.
   */
  progress: number | null;
  /** 2026-11-24: `progress` нь багцын гүйцэтгэлийн эхээс (`tuhData.tuhPkgKey` бий, эх өгөгдсөн) */
  byPackage: boolean;
  /**
   * 2026-11-24: ХУУЧИН эх — орон сууц = бөглөх хуудасны биет, бусад = гэрээний мөрийн S. Гүйцэтгэгчийн хуваарь/гэрээний
   * төлөвлөгөөний зөрүү, EV, 7 хоногийн ахицаар дуусах таамаг ҮҮГЭЭР (тэдгээр нь биет хэмжилттэй жишдэг).
   */
  phys: number | null;
  /** 2026-11-24: багцын төлөвлөгөө — багцын гүйцэтгэлийн эхийн P (багцын мөрд л) */
  planPackage: number | null;
  /** 2026-11-24: багцын гүйцэтгэл − багцын төлөвлөгөө (pp) */
  gapPackage: number | null;
  /** Гүйцэтгэгчийн төлөвлөгөө (хуваарь) 0–100 — хэмжилтийн өдрөөр (`lagOf`), эс бөгөөс өнөөдрөөр */
  planContractor: number | null;
  /** Гүйцэтгэл − гүйцэтгэгчийн төлөвлөгөө (pp) */
  gapContractor: number | null;
  planCoverage: number | null;
  /**
   * Гэрээний төлөвлөгөө (CASHFLOW сарын мөр) 0–100 — биет гүйцэтгэлийн ХЭМЖИЛТИЙН
   * өдрөөр (`measDayOf`), хэмжилтгүй бол өнөөдрөөр (`cfPlanPctAt` 2026-09-30).
   */
  planContract: number | null;
  gapContract: number | null;
  status: TuhStatus;
  /**
   * «Хоцорсон» төлвийг аль зөрүүгээр тогтоосон — `contractor` = гүйцэтгэгчийн хуваарь
   * (`lag.gap`), `contract` = гэрээний төлөвлөгөө (`gapContract`), `package` = багцын төлөвлөгөө (`gapPackage`, 2026-11-24),
   * `null` = зөрүүгүй.
   */
  statusBasis: 'contractor' | 'contract' | 'package' | null;
  /** Өнгөрсөн 7 хоногийн ахиц (pp) */
  week: number | null;
  ipc: TuhIpc | null;
  /** Улсын комиссын огноо («Хуваарь») */
  commission: number | null;
  /**
   * Олон хуудастай багцын ЗАРИМ хуудас л огноотой — `commission` нь `null` (`tuhData.mergeCommission`).
   * Дэлгэцэд «— (1/2 хуудас)» (`commissionText`). `null` = дутуу биш.
   */
  commissionPartial: CommissionPartial | null;
  /**
   * «Төсөл төлөвлөгөө биелэлт»-ийн «Ашиглалтад оруулах огноо» (хүснэгт 182) — ТӨЛӨВЛӨСӨН огноо: хуваарийн мөр огноогүй үед
   * харагдана; хоцролтод (`delay`) ОРОХГҮЙ.
   */
  handover: number | null;
  /** Улсын комисс − гэрээт дуусах (хоног; эерэг = хоцорно) */
  delay: number | null;
  blocks: number | null;
  households: number | null;
  workers: number | null;
  technik: number | null;
  /** Өдөр бүрийн ажилтан (ХАБЭА) — багцын компаниудаар */
  workerDays: { key: string; value: number | null }[];
  ma: DocCount | null;
  mir: DocCount | null;
  docs: TuhDoc[];
  ev: ReturnType<typeof earned>;
  /**
   * «Гүйцэтгэлийн явц» графикийн цэгүүд — PkgProg-ийн ЯГ ижил (`progMonthsOf`):
   * гүйцэтгэгчийн төлөвлөгөө (хуваарь) ба биет гүйцэтгэл. Хуваарьгүй багцад `null`.
   */
  prog: ProgPt[] | null;
  /** «Санхүүжилтийн явц» (`Finance.ComboChart`)-ийн сарын цэгүүд — `contractMonths` */
  months: MonthPt[] | null;
  /** Хоцрогдол хэмжсэн сар (`lagOf`) — ComboChart-ийн тэмдэглэгээнд */
  lag: ReturnType<typeof lagOf>;
  /** Энэ багцын сүүлд тайлагнасан өдөр (`lastReportOf`) — эзэн мөрд л; алга бол `null` */
  lastReport: string | null;
  /** Сүүлийн тайлангаас хойш хоног (`reportAge`) — `TUH_STALE_DAYS`-ээс удвал тодруулна */
  reportAge: number | null;
  /**
   * ЭНЭ багцын төлөвлөгөөт муруйн уналт — `ProgChart.planFailed`-ийн утга: `-1` = муруй бүхэлдээ
   * унасан, `> 0` = энэ багцад (`sheetsOf(pkgKey)`) хамаарах `PlanCurve.failed` хуудасны тоо, `0` = бүрэн.
   */
  planFailed: number;
};

export type TuhModel = {
  rows: TuhRow[];
  /** Загвар бүрдсэн агшин (мс) — дэлгэц «өнөөдөр»-ийг ЭНДЭЭС авна (render доторх `Date.now()` цэвэр биш) */
  now: number;
  today: string;
  nowYm: string;
  /** Хамгийн сүүлд тайлагнасан биет гүйцэтгэлийн огноо */
  lastReport: string | null;
  hero: {
    /** 2026-11-24 (аудит): ТӨСЛИЙН бодит гүйцэтгэл = «Төсөл төлөвлөгөө биелэлт»-ийн Төслийн нийт мөрийн S (удирдлагын тайлантай нэг) */
    actual: number | null;
    /** Тэр мөрийн төлөвлөгөө P */
    plan: number | null;
    /** Орон сууцны блокийн явц (`physNow`) — доорх төлөвлөгөө, хамралт, хасагдсан багц ҮҮНИЙХ */
    housing: number | null;
    planContract: number | null;
    planContractor: number | null;
    planExcluded: string[];
    planCoverage: number | null;
  };
  /**
   * `pct` — `paidShare.paidShareOf` (порталын нэг тодорхойлолт, 2026-10-01).
   * `other` — гэрээлсэн багцаас гадуур олгосон (`PaidShare.paidOther`) — хувьд ОРООГҮЙ.
   */
  paid: { total: number | null; pct: number | null; ipcCount: number; pays: number; other: number | null };
  statusCount: Map<TuhStatus, number>;
  /** Уншигдаагүй эх сурвалжууд — дэлгэц дээр ил хэлнэ */
  failed: string[];
  /**
   * Гэрээний сарын төлөвлөгөөний ЦООРХОЙ (`gdash.cfGapsText`) — 'huvaari' эхтэй гэрээ тооцоологдоогүй тул «Гэрээний
   * төлөвлөгөө» ДУТУУ. null = цоорхойгүй. 2026-10-26 (хяналт №2): урьд нь чимээгүй (null ≠ 0).
   */
  cfGaps: string | null;
  /** Ачаалж буй эх сурвалжууд — `lz` «…» харуулна */
  loading: ReadonlySet<TuhSrc>;
  /**
   * Хуваарийн төлөвлөгөөт муруйн уналт — `PkgProg.ProgChart.planFailed`-ийн ЯГ утга:
   * `0` = бүрэн/ачаалж буй, `> 0` = уншигдаагүй хуудасны тоо (`PlanCurve.failed`), `-1` = бүхэлдээ унасан.
   */
  planFailed: number;
  /**
   * Багц хоорондын хамаарал («Багцын хамаарал») — `null` = ирээгүй/унасан.
   */
  deps: readonly PkgDep[] | null;
  live: LiveMap | null;
};

/**
 * Багцын урд (`up` — энэ багц ХАМААРДАГ) эсвэл ард (`down` — энэ багцаас хамаардаг) талын мөрүүд.
 */
export function depRows(m: Pick<TuhModel, 'rows' | 'deps'>, key: string, dir: 'up' | 'down'): TuhRow[] | null {
  if (!m.deps) return null;
  const me = m.rows.find((x) => x.p.key === key);
  if (!me?.own || !me.p.pkgKey) return [];
  const keys = dir === 'up' ? upstreamOf(m.deps, me.p.pkgKey) : downstreamOf(m.deps, me.p.pkgKey);
  const out: TuhRow[] = [];
  for (const k of keys) {
    const r = m.rows.find((x) => x.own && x.p.pkgKey === k);
    if (r) out.push(r);
  }
  return out;
}

/**
 * Холбоотой багцууд — ЧИГЛЭЛГҮЙ (2026-11-23: «Багцын хамаарал» зөвхөн «холбоотой» гэж бүртгэнэ, дараалал «Хуваарь»-аас):
 * урд ба ард талынхыг нэгтгэж, давхардалгүй.
 */
export function linkedRows(m: Pick<TuhModel, 'rows' | 'deps'>, key: string): TuhRow[] | null {
  const up = depRows(m, key, 'up');
  const down = depRows(m, key, 'down');
  if (up == null || down == null) return null;
  return [...new Set([...up, ...down])];
}

/**
 * Улсын комиссын огнооны ДЭЛГЭЦИЙН текст.
 */
export function commissionText(m: Pick<TuhModel, 'loading'>, r: Pick<TuhRow, 'commission' | 'commissionPartial' | 'handover'>): string {
  if (r.commissionPartial) {
    return `— ${tr('({0}/{1} хуудас)', r.commissionPartial.dated, r.commissionPartial.sheets)}`;
  }
  return lz(m, 'commission')(date(usesHandover(m, r) ? r.handover : r.commission));
}

/** Нэгдсэн гэрээний тайлбар (`splitJointHo`) — энгийн гэрээнд '' */
export const jointNote = (ipc: Pick<TuhIpc, 'contracts'>): string => {
  const c = ipc.contracts.find((x) => x.jointTotal != null);
  return c ? tr('Нэгдсэн гэрээ {0} — нийт {1}', c.code || c.contractNo || '—', mnt(c.jointTotal)) : '';
};

/** Хуваарийн мөр огноогүй (ачаалж дууссан), «Төсөл төлөвлөгөө биелэлт»-д төлөвлөсөн огноо бий */
export const usesHandover = (m: Pick<TuhModel, 'loading'>, r: Pick<TuhRow, 'commission' | 'commissionPartial' | 'handover'>): boolean =>
  r.commission == null && !r.commissionPartial && r.handover != null && !m.loading.has('commission');

/** Мөрүүдийн хамгийн хожуу «Ашиглалтад оруулах огноо» (мс) */
const handoverOf = (rows: readonly Record<string, unknown>[]): number | null => {
  let out: number | null = null;
  for (const c of rows) {
    const v = c[CASHFLOW_NEW.fields.handoverDate];
    const x = typeof v === 'number' ? v : v ? Date.parse(String(v)) : NaN;
    if (Number.isFinite(x) && x > 0 && (out == null || x > out)) out = x;
  }
  return out;
};

const countDocs = (docs: TuhDoc[]): DocCount | null => {
  if (!docs.length) return null;
  const c: DocCount = { total: docs.length, approved: 0, review: 0, returned: 0, draft: 0 };
  for (const d of docs) {
    if (d.status === MS_STATUS.approved) c.approved += 1;
    else if (d.status === MS_STATUS.review) c.review += 1;
    else if (d.status === MS_STATUS.returned) c.returned += 1;
    else c.draft += 1;
  }
  return c;
};

/* 2026-11-24 (аудит): Улаанбаатарын хуанлийн өдөр — хөтчийн бүсээс үл хамаарна */
const todayIso = () => dayKey(Date.now());

export function buildModel(input: {
  fin: FinData;
  plan: PlanCurve | null;
  cfPlan: CfPlanRow[] | null;
  /** `null` = барилгын давхарга ирээгүй/унасан (блок, айлын тоо «—») */
  packs: Pack[] | null;
  hist: BlockHistory | null;
  commission: ReadonlyMap<string, number | null> | null;
  /** Хагас огноотой багцууд (`CommissionDates.partial`) — `null`/өгөөгүй = мэдэгдэхгүй */
  commissionPartial?: ReadonlyMap<string, CommissionPartial> | null;
  workforce: WorkforceDetail | null;
  /** Survey123 MA · MIR (`tuhDocs.loadTuhDocs`) — `null` = ирээгүй/унасан */
  docs: TuhDoc[] | null;
  /** «Багцын хамаарал»-ын холбоосууд (багцын түлхүүрээр) — `null` = ирээгүй/унасан */
  deps?: readonly PkgDep[] | null;
  contractedNote: string;
  failed: string[];
  /** `TuhModel.cfGaps` (байхгүй бол null) */
  cfGaps?: string | null;
  /** Ачаалж буй эх сурвалжууд (байхгүй бол хоосон) */
  loading?: ReadonlySet<TuhSrc>;
  /** Хуваарийн муруй бүхэлдээ УНАСАН (`planQ.state === 'error'`) — `TuhModel.planFailed` = -1 */
  planError?: boolean;
  live?: LiveMap | null;
  /** Төслийн нийт ГЭРЭЭЛСЭН дүн (`loadProjectContractTotal`) — өгвөл «олгосон хувь»-ийн хуваарь нь тэр (портал даяар нэг тоо, 2026-11-23) */
  projContract?: number | null;
  /** 2026-11-27: `projContract`-д орсон газрын нөхөх олговор (`loadProjectLandComp`) — «олгосон хувь»-ийн тоологчид */
  landComp?: number | null;
  /** 2026-11-30 (аудит): гэрээлсэн нийт дүн эсвэл нөхөх олговрын эх УНАСАН — «олгосон хувь» «—» («Багцын санхүү»-тэй нэг дүрэм) */
  paidPctFailed?: boolean;
  /** «Төсөл төлөвлөгөө биелэлт»-ийн Төслийн нийт мөр (S/P) — `null`/өгөөгүй = уншигдаагүй (`Tuh.loadProjectRoot`) */
  project?: { S: number | null; P: number | null } | null;
  /**
   * 2026-11-24: БАГЦЫН ГҮЙЦЭТГЭЛ (`projectPlanInputs.loadPlanPkgProgress`) — `null` = ачаалж буй/унасан (багцын мөр «…»/«—»),
   * өгөөгүй (`undefined`) = хуучин эх (тест нийцэл).
   */
  pkgProg?: PkgProgMap | null;
}): TuhModel {
  const { fin, plan, cfPlan, packs, hist, commission, workforce, docs } = input;
  const today = todayIso();
  const nowYm = monthKey();
  const pkgs = buildTuhPkgs(fin.contracts, input.contractedNote);
  const live = input.live ?? null;

  /*
   * Гэрээний мөр → сарын цэгүүд (`lagOf`-ийн оролт) — багцын түлхүүрээр.
   */
  const monthsBy = pkgMonthsMap(fin);
  /*
   * ОРОН СУУЦНЫ БАГЦЫН БОДИТ ГҮЙЦЭТГЭЛ — `physLatest` (`lagOf`-ийн «бодит» цэг).
   */
  const actual = new Map<string, number>();
  monthsBy.forEach((m, k) => {
    const v = physLatest(m);
    if (v != null) actual.set(k, v);
  });
  const { owner } = keyOwners(pkgs);
  const hoBy = assignHo(pkgs, fin.contractsHo);
  /* ХАБЭА-гийн өдрийн нүд ХООСОН (нийт · монгол · гадаад бүгд бөглөөгүй) — компани тэр
     өдрийн тайланд ороогүй; `ceo/workforce` үүнийг 0 болгодог тул энд ялгана (null ≠ 0) */
  const blankDay = (v: CompanyDay) => v.workers === 0 && v.mongol == null && v.gadaad == null;
  const failedSheets = new Map<string, number>();
  for (const f of plan?.failed ?? []) {
    const k = f.split(': ')[0];
    failedSheets.set(k, (failedSheets.get(k) ?? 0) + 1);
  }
  const planFailedOf = (pkgKey: string): number => {
    if (input.planError) return -1;
    if (!pkgKey || !failedSheets.size) return 0;
    return sheetsOf(pkgKey).reduce((a, sh) => a + (failedSheets.get(sh.key) ?? 0), 0);
  };

  const pkgProg = input.pkgProg;
  const rows: TuhRow[] = pkgs.map((p) => {
    const phys = progressOf(p, actual, live);
    /* 2026-11-24 (хэрэглэгч): багцын мөрийн гүйцэтгэл/төлөвлөгөө — «Төсөл төлөвлөгөө биелэлт»-ийн багцын гүйцэтгэл (S/P) */
    const byPackage = pkgProg !== undefined && !!tuhPkgKey(p);
    const progress = byPackage ? progressOf(p, actual, live, pkgProg) : phys;
    const planPackage = byPackage ? pkgProg?.get(tuhPkgKey(p))?.P ?? null : null;
    const gapPackage = progress != null && planPackage != null ? progress - planPackage : null;
    const housing = p.group === 'housing';
    /** Энэ мөр түлхүүрийнхээ өгөгдлийн ЭЗЭН мөн эсэх (`keyOwners`) */
    const own = !!p.pkgKey && owner.get(p.pkgKey) === p.key;
    const months = housing || (own && p.group !== 'design') ? monthsBy.get(p.pkgKey) : undefined;
    const lag = months ? lagOf(months) : null;
    const series = housing ? plan?.byBagts.get(p.pkgKey) : undefined;
    const planContractor = lag?.planned
      ?? (series?.length ? planPctAt(series, measDayOf(months, nowYm, today)) : null);
    const gapContractor = lag ? lag.actual - lag.planned
      : phys != null && planContractor != null ? phys - planContractor : null;
    const planCov = series?.length ? planCoverage(series) : null;
    const covOk = coverageOk(planCov);
    const useLag = lag != null && !!series?.length && contractorGapCounts({
      gap: lag.gap,
      planned: lag.planned,
      covOk,
      planAtStart: p.start != null ? planPctAt(series, dayKey(p.start)) : null,
    });
    const items = cfItemsOf(p);
    const planContract = cfPlan ? cfPlanPctAt(cfPlan, items, measDayOf(months, nowYm, today)) : null;
    const gapContract = phys != null && planContract != null ? phys - planContract : null;
    /* 2026-11-24: багцын мөрийн төлөв — багцын гүйцэтгэл ба төлөвлөгөөний зөрүүгээр (нэг эх) */
    const basis = gapPackage != null ? 'package' as const : useLag ? 'contractor' as const : gapContract != null ? 'contract' as const : null;

    const pack = housing && packs ? packs.find((x) => x.kind === 'build' && x.key === p.pkgKey) : undefined;
    const week = housing && hist ? weekDelta(hist, p.pkgKey, today, fin.physN?.get(p.pkgKey)) : null;

    const comm = housing ? (commission?.get(p.pkgKey) ?? null) : null;
    const commPartial = housing ? (input.commissionPartial?.get(p.pkgKey) ?? null) : null;
    const ipc = ipcOf(null, hoBy.get(p.key) ?? [], ipcNumbers);

    /*
     * ХАБЭА — багцын компаниуд (`Bagts_<SFX>`).
     */
    const comps = own && workforce ? workforce.companies.filter((c) => c.bagts && bagtsKey(c.bagts) === p.pkgKey) : [];
    const rep = comps.filter((c) => !c.unreported);
    const workers = rep.length ? rep.reduce((a, c) => a + c.workers, 0) : null;
    const technik = rep.length ? rep.reduce((a, c) => a + c.technik, 0) : null;
    const sfx = new Set(comps.map((c) => c.sfx));
    const workerDays = sfx.size && workforce
      ? [...workforce.days].sort((a, b) => a.key.localeCompare(b.key)).slice(-30).map((d) => {
        let sum: number | null = null;
        for (const k of sfx) {
          const v = d.comp[k];
          if (!v || blankDay(v)) continue;
          sum = (sum ?? 0) + v.workers;
        }
        return { key: d.key, value: sum };
      })
      : [];

    const mine = own ? (docs ?? []).filter((d) => bagtsKey(d.bagts) === p.pkgKey) : [];
    const ma = countDocs(mine.filter((d) => d.kind === 'MA'));
    const mir = countDocs(mine.filter((d) => d.kind === 'MIR'));

    const prog = progMonthsOf(months ?? null, series);
    const allMonths = own ? (monthsBy.get(p.pkgKey) ?? null) : null;
    const lastReport = lastReportOf(allMonths);

    return {
      p,
      own,
      progress,
      byPackage,
      phys,
      planPackage,
      gapPackage,
      planContractor,
      gapContractor,
      planCoverage: planCov,
      planContract,
      gapContract,
      status: statusOf({
        contracted: p.contracted,
        progress,
        gap: gapPackage != null ? -gapPackage : useLag ? lag.gap : gapContract != null ? -gapContract : null,
        /* гүйцэтгэл `null` = эх уншигдаагүй (тайлагнаагүй нь 0%) — «Уншигдсангүй» */
        nullAs: 'unknown',
      }),
      statusBasis: basis,
      week,
      ipc,
      commission: comm,
      commissionPartial: commPartial,
      handover: housing ? handoverOf(p.rows) : null,
      delay: calDaysBetween(p.end, comm),
      blocks: packs ? (pack?.blocks.length ?? 0) : null,
      households: packs ? (pack?.households ?? 0) : null,
      workers,
      technik,
      workerDays,
      ma,
      mir,
      docs: mine,
      /* Гэрээгүй мөрийн дүн нь урьдчилсан төсөв — түүгээр EV/PV/SPI бодохгүй */
      ev: earned(p.contracted ? p.contractAmount : null, phys, planContract, covOk ? planContractor : null),
      prog,
      months: allMonths,
      lag,
      lastReport,
      reportAge: reportAge(lastReport, today),
      planFailed: planFailedOf(p.pkgKey),
    };
  });

  const housing = rows.filter((r) => r.p.group === 'housing');
  const statusCount = new Map<TuhStatus, number>();
  for (const r of rows) statusCount.set(r.status, (statusCount.get(r.status) ?? 0) + 1);

  const tot = ipcTotals(contractBlocks(fin.contractsHo));
  const share0 = paidShareOf(fin.contracts, fin.pays);
  const pc = input.projContract;
  /* 2026-11-23 (аудит №3): ТТБ-ийн нийт гэрээлсэн дүнгээр хуваахад ТЭЗҮ/судалгааны олголт тоологчид орно */
  const share = withProjectContract(share0, pc, input.landComp);
  /* 2026-11-09: зөвхөн олгосон (`dun` бичигдсэн) IPC — `ipcOf`-той нэг дүрэм, батлаагүй баримт тоологдохгүй */
  const ipcCount = fin.contractsHo.reduce((a, c) => a + ipcNumbers(c.pays.filter((r) => hoAmount(r) != null)).length, 0);

  /* Hero-гийн төлөвлөгөөний жин ба багцын олонлог — `physNow`-тэй нэг (доорх 2026-10-06) */
  const costW = pkgCostWeight(fin.contracts.map(cfWeightRow));
  const physKeys = new Set<string>([...fin.phys.keys(), ...(fin.physN?.keys() ?? [])]);

  let lastReport: string | null = null;
  fin.physAt.forEach((byMon) => byMon.forEach((d) => { if (d && (!lastReport || d > lastReport)) lastReport = d; }));

  return {
    rows,
    now: Date.now(),
    today,
    nowYm,
    lastReport,
    hero: {
      actual: input.project?.S ?? null,
      plan: input.project?.P ?? null,
      housing: physNow(fin, nowYm),
      planContract: housingPct(housing
        .filter((r) => physKeys.has(r.p.pkgKey))
        .map((r) => ({ pct: r.planContract, cost: costW.get(r.p.pkgKey) ?? 0, blocks: r.blocks ?? 0 }))),
      ...(() => {
        const ln = plan?.months.length ? projectLagNow(fin, plan, nowYm) : null;
        return { planContractor: ln ? ln.planned : null, planExcluded: ln ? ln.excluded : [], planCoverage: ln ? ln.coverage : null };
      })(),
    },
    /* 2026-11-30 (аудит): (1) хувийн эх (гэрээлсэн нийт · нөхөх олговор) ачаалж буй / унасан үед ажлын мөрийн хуваарьтай НӨӨЦ
       хувийг эцсийн мэт харуулахгүй — `null` («…» / «—»; урьд нь 33.08% → 33.3% гэж үсэрдэг байв). (2) Дүн ба хувь НЭГ хүрээтэй:
       хувийн тоологчид нэмэгдсэн газрын нөхөх олговор дүнд ч нэмэгдэнэ («Багцын санхүү»-ийн `share.paid`-тай ижил). */
    paid: {
      /* 2026-11-30 (засвар): нөхөх олговор нэмэгдэх эсэх нь гэрээлсэн нийт · олговрын эх ХОЁУЛАА уншигдсаны дараа л мэдэгдэнэ —
         ачаалж байхад `null` («…»), 600 → 700 гэж үсрэхгүй («Багцын санхүү» мөн «…»). Аль нэг эх унасан бол олговоргүй дүн
         («Багцын санхүү»-ийн унасан үеийн `hoTotals.paid`-тай ижил), хувь «—». */
      total: tot.paid == null || input.loading?.has('budget') ? null
        : Math.round((tot.paid + (input.paidPctFailed ? 0 : share.paid - share0.paid)) * 100) / 100,
      pct: input.paidPctFailed || input.loading?.has('budget') ? null : share.pct,
      ipcCount,
      pays: tot.pays,
      other: fin.pays.length ? share.paidOther : null,
    },
    statusCount,
    failed: input.failed,
    cfGaps: input.cfGaps ?? null,
    loading: input.loading ?? new Set<TuhSrc>(),
    live,
    planFailed: input.planError ? -1 : plan ? plan.failed.length : 0,
    deps: input.deps ?? null,
  };
}
