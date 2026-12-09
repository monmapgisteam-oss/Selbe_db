/**
 * ТАЙЛАНГИЙН ӨРГӨТГӨСӨН ӨГӨГДӨЛ — 8–11-р хэсгийн БҮХ тоо ЭНД нэгтгэгдэнэ.
 */

import { useAsync, type Async } from '@/lib/useAsync';
import { t as tr } from '@/lib/i18nCore';
import { money2, num, pct } from '@/lib/format';
import { queryFeatures } from '@/lib/query';
import { cached, loadClearance } from '@/lib/live';
import { loadDesignMoney, loadPlanPkgProgress, loadProjectBudgetTotal, loadProjectContractTotal, loadProjectLandComp } from '@/lib/projectPlanInputs';
import { packagesAverage, type PlanPkgProgress } from '@/lib/projectPlan';
import { layerTotals } from '@/lib/totals';
import {
  BUILDING, CASHFLOW_NEW, HABEA, HO_IPC, LAYER_GROUPS, GROUP_LAYERS, LAYER_BY_ID,
  bagtsKey, pkgKeyOf, laborCompanyFields, CF_WORK_WHERE,
  orderTotalOf,
} from '@/lib/services';
import { housingPct, pkgCostWeight, pkgCostTotal, cfWeightRow } from '@/lib/gdash';
import { paidShareOf, paidPctOf, withProjectContract } from '@/lib/paidShare';
import { finPkgKey } from '@/lib/pkgAlias';
import { loadNegtgelPct } from '@/lib/negtgel';
import { latestLaborRow, laborHeadOf, pastLaborRows, EDIT_DATE_FIELD, OID_FIELD, ubDayKey } from '@/lib/ceo/workforce';
import { isBlankIncident } from '@/lib/ceo/safety';
import { isClearedStatus, loadLandStatus } from '@/lib/land';
import {
  finXlInTotal, FIN_XL_WORK_SKIP, FIN_XL_TOTAL_CODE_FIELD, FIN_XL_LAND_CODE, FIN_XL_ROW_HIDE,
} from '@/lib/finExcelLayout';

/* ═══════════════ Төрөл ═══════════════ */

export type BlockRow = { block: string; bagts: string; pct: number };

export type ReportExtra = {
  /**
   * Төслийн НИЙТ гүйцэтгэл — БАГЦААР, төсвийн жингээр.
   */
  overall: {
    /**
     * Жингээр нормчилсон нийт гүйцэтгэл, 0–100.
     */
    pct: number | null;
    /**
     * Жингийн нийлбэр, 0–100 — гүйцэтгэл бүртгэгдсэн багцуудын эзлэх төсвийн
     * хувь. 100-аас бага бол зарим багц хараахан бөглөгдөөгүй гэсэн үг.
     */
    weightSum: number;
    /** Тооцоонд орсон БЛОКИЙН тоо */
    rows: number;
    /** Хуваарийн төлөвлөгөөт хувь, 0–100 — хамрах хүрээ хангалттай (`coverageOk`) үед л; эс бөгөөс `null` (`withPlans`) */
    plannedTotal?: number | null;
    /** Төлөвлөгөөнөөс хоцорсон нэгж хувь — дүгнэж болох бөгөөд `LATE_GAP`-аас багагүй үед л */
    lag?: number | null;
    /**
     * 2026-11-27: ХҮСНЭГТЭД ЖАГССАН (орон сууцны) багцуудын «Багцын гүйцэтгэл»-ийн дундаж — `pkgAvgOf` (`packagesAverage`-ийг
     * жагссан багцын түлхүүрээр хязгаарласан) S/P, 0–100. §2 · §3 · §6.1-ийн «Нийт» мөр ЭНЭ (дэлгэц, PDF, мэйл НЭГ; Удирдлагын
     * тайлангийн `pkgAvg.build`, Дашбоардын «Багц» карттай нэг хүрээ). Инженерийн дэд бүтцийн багц ОРОХГҮЙ. Алга бол «—».
     */
    pkgAvg?: { S: number | null; P: number | null };
    stages: {
      /** Багцын түлхүүр (`bagtsKey`) — төлөвлөгөөг тааруулахад */
      key?: string;
      label: string;
      /** Тухайн багцын блокийн тоо */
      rows: number;
      /** Төслийн төсөвт эзлэх хувь, 0–100 */
      weight: number;
      /** 2026-11-24: «Багцын гүйцэтгэл» (S), 0–100 — `planPkgOf` */
      actual: number;
      /** 2026-11-24: «Багцын гүйцэтгэл»-ийн төлөвлөгөөт (P); алга бол null («—») — хуваарийн муруйгаар нөхөхгүй (2026-11-27) */
      planned: number | null;
    }[];
  };
  /** Газар чөлөөлөлт — `land:left` давхарга */
  land: {
    parcels: number | null;
    areaM2: number | null;
    /** Шийдвэрлэгдсэн нэгж талбарын эзлэх хувь, 0–100 */
    pct: number | null;
    byStatus: { label: string; n: number }[];
    /** Үлдсэн нэгж талбарын шалтгаан — хоосон нүд орохгүй */
    byReason: { label: string; n: number }[];
  };
  /** Нийгмийн үйлчилгээний барилга — «Нийгмийн дэд бүтэц» багцын давхаргууд */
  social: {
    rows: { title: string; n: number; areaM2: number }[];
    n: number;
    areaM2: number | null;
  };
  progress: {
    blocks: number;
    /** Гүйцэтгэл нь тайлагнасан блок (2026-10-04) */
    reported: number;
    /**
     * Блокуудын гүйцэтгэлийн дундаж, % — дашбоардын толгойн тоотой нэг загвар.
     */
    overall: number | null;
    /** Хамгийн сүүлийн тайлагнасан огноо */
    date: string;
    /** Үе шат тус бүрийн дундаж гүйцэтгэл */
    phases: { no: string; name: string; pct: number }[];
    byBagts: { bagts: string; blocks: number; pct: number }[];
    /** Хамгийн бага гүйцэтгэлтэй 10 блок */
    slowest: BlockRow[];
    /**
     * 1%-иас доош гүйцэтгэлтэй БҮХ блокийн тоо.
     */
    stalled: number;
  };
  finance: {
    /** Багц ажлын тоо — 74 (газар чөлөөлөлтийн 4 мөр тоологдохгүй) */
    rows: number;
    /** Нийт төсөв — Excel-ийн НИЙТ хамрах хүрээгээр (2,493,041,880,532 ₮) */
    budget: number;
    /** 2026-12-07 (12.8): албан ёсны нийт төсөв («Төсөл төлөвлөгөө биелэлт»-ийн «Төслийн нийт») уншигдаагүй — `budget` нь мөрийн нийлбэр (нөөц); тайлан ил анхааруулна */
    budgetFallback?: boolean;
    orderTotal: number;
    /** Гэрээлсэн дүн — зөвхөн `note === CONTRACTED` мөр, `inTotal` хүрээ (2026-09-21) */
    contractAmount: number;
    /**
     * 2026-11-24 (аудит): `orderTotal`-тай ИЖИЛ хүрээний гэрээлсэн дүн (Cashflow-ийн ажлын мөр, `inTotal` ∧ CONTRACTED) — ТЭЗҮ/зургийн
     * гэрээ (захирамжгүй) ОРОХГҮЙ. «Захирамжийн хэдэн % гэрээлсэн» = энэ ÷ `orderTotal`.
     */
    orderContract?: number;
    paidContracted: number;
    /** `paid − paidContracted` — гэрээлсэн багцад холбогдоогүй (диапазон мөр, гэрээгүй багц) төлбөр, ₮ */
    paidOther: number;
    /** Газар чөлөөлөлт, буулгалт цэвэрлэгээ — НИЙТ дүнгээс ГАДУУР, ₮ */
    landBudget: number;
    /**
     * Бодитоор олгосон санхүүжилт — `HO_IPC`-ийн БҮХ ТӨЛБӨРИЙН нийлбэр, ₮.
     */
    paid: number | null;
    /**
     * «Олгосон ÷ гэрээлсэн» хувь, 0–100 — `paidShare.pct` ЯГ (дахин бодохгүй).
     */
    paidPct: number | null;
    byType: { type: string; n: number; budget: number; contract: number }[];
    /** «Ажлын төрлөөр» хүснэгтийн НИЙТ мөр — БҮХ мөрөөр (задаргаатай нийцнэ); `contract` CONTRACTED шүүлттэй */
    byTypeTotal: { budget: number; contract: number; outside?: number };
    /** Багцын түлхүүр (`BagtsRow.key`) → урьдчилсан төсөвт өртөг, ₮ */
    byBagts: Record<string, number>;
  };
  infra: {
    groups: {
      key: string; title: string; layers: number;
      n: number; len: number; area: number;
    }[];
    totals: { layers: number; n: number; len: number | null; area: number | null };
  };
  habea: {
    date: string;
    workers: number; mongol: number | null; gadaad: number | null; tehnik: number;
    byCompany: {
      label: string; bagts: string | null;
      workers: number; mongol: number | null; gadaad: number | null; tehnik: number;
    }[];
    incidents: number;
  };
  /** Өгөгдөл ХЭЗЭЭ татагдсан (epoch мс) — 5 мин кэш тул толгойд харуулна (2026-09-23) */
  fetchedAt: number;
  /**
   * ТӨСЛИЙН НИЙТ ГҮЙЦЭТГЭЛ, 0–100 — «Нэгтгэл гүйцэтгэл»-ийн 1-р түвшний жигнэсэн
   * дүн (`negtgel.loadNegtgelPct`), ерөнхий дашбоардын «Гүйцэтгэлийн хувь» ба
   * удирдлагын тайлантай ЯГ НЭГ эх.
   */
  projectPct: number | null;
};

/* ═══════════════ Туслах ═══════════════ */

const nn = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

const sumOrNull = (xs: readonly (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};

const str = (v: unknown): string => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

/** `БАГЦ1|5/1` → `{ bagts: 'БАГЦ1', block: '5/1' }` */
function splitKey(key: string): { bagts: string; block: string } {
  const i = key.indexOf('|');
  return i < 0 ? { bagts: '', block: key } : { bagts: key.slice(0, i), block: key.slice(i + 1) };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0);

/**
 * «БАРИЛГЫН АЖИЛ» → «Барилгын ажил».
 */
const sentenceCase = (s: string) => {
  const t = s.trim();
  if (!t) return t;
  // Зөвхөн ТОМ үсгээр бичигдсэн үед л хөрвүүлнэ — зөв бичсэнийг эвдэхгүй
  return t === t.toLocaleUpperCase('mn-MN') && t !== t.toLocaleLowerCase('mn-MN')
    ? t.charAt(0) + t.slice(1).toLocaleLowerCase('mn-MN')
    : t;
};

/* ═══════════════ Багцын нэр ═══════════════ */

/**
 * `bagtsKey` → УНШИГДАХ нэр («БАГЦ32» → «Багц 3.2»).
 */
const loadPkgLabels = cached(async (): Promise<Map<string, string>> => {
  const rows = await queryFeatures(BUILDING.url, { outFields: [BUILDING.fields.bagts] });
  const m = new Map<string, string>();
  rows.forEach((b) => {
    const name = str(b[BUILDING.fields.bagts]);
    if (name) m.set(bagtsKey(name), name);
  });
  return m;
}, 5 * 60_000, ['BUILDING']);

/* ═══════════════ Төслийн нийт гүйцэтгэл ═══════════════ */

/**
 * ТӨСЛИЙН НИЙТ ГҮЙЦЭТГЭЛ — багц бүрийн блокийн дундажийг ТӨСВИЙН ЖИНГЭЭР.
 */
/**
 * Урьд нь эдгээр нь модулийн дотоод, кэшгүй байсан бөгөөд гадагш зөвхөн
 * `loadReportExtra` гарч байв. Тиймээс энэ дүнгийн ЖИЖИГ хэсэг хэрэгтэй
 * хэрэглэгч (ж: «Үйл ажиллагааны схем») бүтэн тайланг татах шаардлагатай
 * болж, дагаад `loadInfra`-ийн ~88 stat хүсэлт явдаг байлаа.
 */
/**
 * §2-ын «Багц хоорондын гүйцэтгэлийн зөрүү их байна» өгүүлбэрийн босго, нэгж хувь — дэлгэц (`Tailan`) ба PDF/мэйл (`reportPdf`) НЭГ.
 */
export const BAGTS_GAP_PTS = 20;

/**
 * «Ажлын төрлөөр» хүснэгтийн нийлбэр ↔ төслийн нийт төсвийн зөрүүний ТАЙЛБАР (2026-11-19, аудит: зөрүүг бүхэлд нь «нийгмийн дэд
 * бүтэц» гэдэг байв — нөгөө хэсэг нь ажлын мөргүй үе шат: ТЭЗҮ, зураг төсөл, газар чөлөөлөлтийн нөхөх олговор). `bn` — дүнгийн формат.
 * Зөрүүгүй бол null.
 */
export function byTypeGapNote(f: Pick<ReportExtra['finance'], 'budget' | 'byTypeTotal' | 'budgetFallback'>, bn: (v: number) => string): string | null {
  /* 2026-12-07 (12.8, CLAUDE.md 9 · 12): албан ёсны нийт уншигдаагүй бол мөрийн нийлбэрийг тэмдэглэлгүй харуулахгүй */
  if (f.budgetFallback) return tr('Анхаар: «Төсөл төлөвлөгөө биелэлт»-ийн «Төслийн нийт» уншигдсангүй — нийт төсөв мөрийн нийлбэрээр гарсан, албан ёсны тоо биш.');
  if (!(f.budget > 0)) return null;
  /* Хуучин өгөгдөлд (`outside` алга) — бүх зөрүүг нийт төсөвт ордоггүй мөр гэж үзнэ */
  const outside = f.byTypeTotal.outside ?? Math.max(0, f.byTypeTotal.budget - f.budget);
  const missing = f.budget - (f.byTypeTotal.budget - outside);
  const parts: string[] = [];
  if (outside > 0.5) parts.push(tr('нийт төсөвт ордоггүй мөрүүд {0} ₮ (нийгмийн дэд бүтэц) энэ хүснэгтэд орсон', bn(outside)));
  if (missing > 0.5) parts.push(tr('ажлын мөргүй үе шатууд {0} ₮ (газар чөлөөлөлт г.м.) орхигдсон', bn(missing)));
  return parts.length ? tr('Хүснэгтийн нийлбэр төслийн нийт төсвөөс ялгаатай: {0}.', parts.join('; ')) : null;
}

/* 2026-11-24: «Багцын гүйцэтгэл» (`loadProjectPlan`) зургийн бүртгэлийг уншдаг — ZURAG_BURTGEL */
/* 2026-11-27: мөн зөвшөөрлийн бүртгэл (ZOVSHOOROL), газар чөлөөлөлтийн хувь (PARCEL_LEFT), хуваарь (HUVAARI_OBYEM) — багцын S/P-д нөлөөлнө */
export const loadOverall = cached(loadOverallRaw, 5 * 60_000, ['BAGTS_SHEET', 'CASHFLOW_NEW', 'BUILDING', 'ZURAG_BURTGEL', 'ZOVSHOOROL', 'PARCEL_LEFT', 'HUVAARI_OBYEM']);

async function loadOverallRaw(): Promise<ReportExtra['overall']> {
  const F = CASHFLOW_NEW.fields;
  const { loadPkgProgress } = await import('@/lib/blockProgress');
  const [byPkg, labels, cf, projBudget, pkgPlan] = await Promise.all([
    loadPkgProgress(),
    loadPkgLabels(),
    /* Зөвхөн 3 талбар — `loadFinance` нь «*»-оор бүтнээр татдаг ч энэ нь
       тусдаа кэштэй дуудалт тул хөнгөн байлгав. */
    queryFeatures(CASHFLOW_NEW.url, {
      where: CF_WORK_WHERE,
      outFields: [F.pkg2, F.pkg, F.budget, FIN_XL_TOTAL_CODE_FIELD],
    }),
    /* 2026-11-23 (аудит №7): ТТБ-ийн НИЙТ төсөв (E) — ажлын мөрийн нийлбэр ТЭЗҮ/зураг төслийн мөнгийг орхидог байв */
    loadProjectBudgetTotal().catch(() => null),
    /* 2026-11-24 (хэрэглэгч: 2-р унтраалга): багц бүрийн хувь — «Багцын гүйцэтгэл»; уншигдаагүй бол тайлан гаргахгүй */
    loadPlanPkgProgress(),
  ]);

  /** багцын түлхүүр → урьдчилсан төсөвт өртөг, ₮ */
  const weightRows = cf.map(cfWeightRow);
  const budget = pkgCostWeight(weightRows);

  /* багц → БҮХ блокийн дундаж (0–100, тайлагнаагүй блок 0%) ба блокийн тоо (`byPkg` дээр). */

  /* Төслийн НИЙТ төсөв — жингийн хуваарь. 2026-11-04: диапазон/багцгүй мөр орсон (`pkgCostTotal`) —
     урьд нь Σ `budget` (багцтай мөр л) тул орон сууцны жин 79.4% гарч байв, үнэн нь 74.43%. */
  const budgetAll = projBudget != null && projBudget > 0 ? projBudget : pkgCostTotal(weightRows);

  const raw = [...byPkg.entries()].map(([pkg, m]) => ({
    key: pkg,
    label: labels.get(pkg) ?? pkg,
    rows: m.total,
    money: budget.get(pkg) ?? 0,
    // `cell.overall` нь аль хэдийн 0–100 — хөрвүүлэлт ХЭРЭГГҮЙ
    phys: m.pct,
  }));

  const useMoney = budgetAll > 0 && raw.some((s) => s.money > 0);
  const denom = useMoney ? budgetAll : raw.reduce((a, s) => a + s.rows, 0);

  const stages = raw
    .map(({ money, phys: _phys, ...s }) => ({
      ...s,
      weight: denom ? ((useMoney ? money : s.rows) / denom) * 100 : 0,
      /* 2026-11-24: багцын мөрийн «Гүйцэтгэл» ба «Төлөвлөгөө» — «Багцын гүйцэтгэл»-ийн S/P (хэмжилтгүй = 0%) */
      ...planPkgOf(pkgPlan, s.key),
    }))
    .sort((x, y) => y.weight - x.weight || x.label.localeCompare(y.label, 'mn', { numeric: true }));

  const weightSum = stages.reduce((a, s) => a + s.weight, 0);
  /* «Барилгын явц» (`pct`) — орон сууцны блокийн БИЕТ явц хэвээр (тайланд өөрийн нэрээр) */
  const housing = housingPct(raw.map((s) => ({ pct: s.phys, cost: s.money, blocks: s.rows })));

  return {
    pct: housing,
    weightSum,
    rows: stages.reduce((a, s) => a + s.rows, 0),
    stages,
    /* 2026-11-27: §2 · §3 · §6.1-ийн «Нийт» мөр — ЖАГССАН (орон сууцны) багцуудын дундаж (`pkgAvgOf`), дэлгэц ба PDF НЭГ.
       Урьд нь бүх багцын (дэд бүтэц орсон) дундаж байсан тул «Нийт» нь дээрх мөрүүдийн хүрээнээс гадуур гарч байв. */
    pkgAvg: pkgAvgOf(pkgPlan, byPkg.keys()),
  };
}

/**
 * ЖАГССАН БАГЦУУДЫН «Багцын гүйцэтгэл»-ийн ДУНДАЖ (2026-11-27) — `packagesAverage`-ийг `keys`-ийн багцаар хязгаарлана (багцын
 * жин = «Төсөл төлөвлөгөө биелэлт»-ийн жин). Хүснэгтийн «Нийт» мөр мөрүүдтэйгээ НЭГ хүрээтэй. Тохирох багц алга бол null. Цэвэр.
 */
export function pkgAvgOf(pp: ReadonlyMap<string, PlanPkgProgress>, keys: Iterable<string>): { S: number | null; P: number | null } {
  const want = new Set(keys);
  return packagesAverage(new Map([...pp].filter(([k]) => want.has(k))));
}

/**
 * БАГЦЫН ГҮЙЦЭТГЭЛ (2026-11-24, хэрэглэгч: 2-р унтраалга) — багцын мөрийн `actual` (S) ба `planned` (P), «Төсөл төлөвлөгөө
 * биелэлт»-ийн 2-р унтраалгатай БҮХ мөрөөс (`loadPlanPkgProgress`). Багц 2-р унтраалгатай мөргүй бол 0% (хэмжилтгүй = 0%). Цэвэр.
 */
export function planPkgOf(pp: ReadonlyMap<string, { S: number | null; P: number | null }>, key: string): { actual: number; planned: number | null } {
  const v = pp.get(key);
  /* 2026-11-27: төлөвлөгөөт хувь алга бол null («—») — тодорхойгүйг 0% гэж харуулахгүй; өөр эхээр нөхөхгүй (`withPlans`) */
  return { actual: v?.S ?? 0, planned: v?.P ?? null };
}

/** Хуваарийн төлөвлөгөө — төслийн нийт (`total`, `lag`) */
export type OverallPlans = { total: number | null; lag: number | null };

/**
 * Хуваарийн төслийн нийт төлөвлөгөө/хоцрогдлыг §3-д суулгана (цэвэр). Багцын мөрийн төлөвлөгөө нь ЗӨВХӨН «Багцын гүйцэтгэл»-ийн P
 * (`planPkgOf`) — 2026-11-27 (аудит): мөргүй багцад Finance-ийн хуваарийн муруйгаар НӨХӨХГҮЙ (нэг мөрөнд хоёр эх холилдож,
 * «Нийт» P-д ороогүй утга гарч байв); тэр нь «—» (тайлбарын бичвэртэй нийцнэ).
 */
export function withPlans(overall: ReportExtra['overall'], plans: OverallPlans | null): ReportExtra['overall'] {
  if (!plans) return overall;
  return { ...overall, plannedTotal: plans.total, lag: plans.lag };
}

/** `Finance.lagOf`/`projectLagNow` — хүлээн авагчийн тайлантай НЭГ эх, НЭГ хамрах хүрээний дүрэм (`coverageOk`) */
async function loadOverallPlans(): Promise<OverallPlans> {
  const [{ loadFinData, projectLagNow }, { loadPlanCurveCached, coverageOk }, { LATE_GAP }] = await Promise.all([
    import('@/modules/Finance'), import('@/lib/planProgress'), import('@/lib/execReport'),
  ]);
  const [plan, fin] = await Promise.all([loadPlanCurveCached(), loadFinData()]);
  const now = projectLagNow(fin, plan);
  /* Хуваарьгүй багц хасагдсан бол төлөвлөгөө нь орон сууцны бүх багцын гүйцэтгэлтэй (`overall.pct`) нэг хүрээнд биш */
  const ok = coverageOk(now.coverage) && !now.excluded.length;
  return {
    total: ok ? now.planned : null,
    lag: ok && now.gap != null && now.gap >= LATE_GAP ? now.gap : null,
  };
}

/* ═══════════════ Газар чөлөөлөлт ═══════════════ */

/**
 * ШИЙДВЭРЛЭГДЭЭГҮЙГ таних ЦОРЫН ГАНЦ дүрэм.
 */
const isLeftParcel = (label: string) => !isClearedStatus(label);

/**
 * ГАЗАР ЧӨЛӨӨЛӨЛТ.
 */
export const loadLand = cached(loadLandRaw, 5 * 60_000, ['PARCEL_LEFT']);

async function loadLandRaw(): Promise<ReportExtra['land']> {
  const d = LAYER_BY_ID['land:left'];
  if (!d?.url) return { parcels: null, areaM2: null, pct: null, byStatus: [], byReason: [] };
  /* Зөвхөн тоолдог 2 талбар (2026-08-21 гүйцэтгэлийн аудит): «*» нь 2,119
     парселийн БҮХ баганыг (эзний нэр, хаяг зэрэг хувийн мэдээллийг оролцуулаад)
     ~2-4МБ-аар татдаг байв — тайланд огт хэрэггүй. */
  const st = await loadLandStatus();
  const byStatus = st.byStatus
    .map(({ label, n }) => ({ label, n }))
    .filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n);
  const clearance = await loadClearance();

  return {
    parcels: st.total,
    areaM2: st.areaM2,
    pct: clearance.pct,
    byStatus,
    byReason: byStatus.filter((s) => isLeftParcel(s.label)),
  };
}

/* ═══════════════ Нийгмийн үйлчилгээний барилга ═══════════════ */

async function loadSocial(): Promise<ReportExtra['social']> {
  const ids = GROUP_LAYERS.pkgSoc ?? [];
  const rows = (await Promise.all(ids.map(async (id) => {
    const d = LAYER_BY_ID[id];
    if (!d) return null;
    try {
      const t = await layerTotals(d, '1=1');
      const isM2 = d.qty?.unit === 'м²';
      return { title: d.title, n: t.n, areaM2: isM2 ? (t.q ?? 0) : 0, missing: isM2 && t.q == null };
    } catch (e) { throw new Error(tr('{0}: давхарга уншигдсангүй ({1})', d.title, String((e as Error)?.message ?? e))); }
  }))).filter((r): r is NonNullable<typeof r> => !!r);

  return {
    rows: rows.map(({ missing: _m, ...r }) => r),
    n: rows.reduce((a, r) => a + r.n, 0),
    areaM2: rows.some((r) => r.missing) ? null : rows.reduce((a, r) => a + r.areaM2, 0),
  };
}

/* ═══════════════ Барилга угсралтын гүйцэтгэл ═══════════════ */

/* 2026-11-24: багцын хувь «Багцын гүйцэтгэл»-ээс (`loadProjectPlan`) — CASHFLOW_NEW · ZURAG_BURTGEL-ээр ч шинэчлэгдэнэ */
export const loadProgress = cached(loadProgressRaw, 5 * 60_000, ['BAGTS_SHEET', 'BUILDING', 'CASHFLOW_NEW', 'ZURAG_BURTGEL', 'ZOVSHOOROL', 'PARCEL_LEFT', 'HUVAARI_OBYEM']);

async function loadProgressRaw(): Promise<ReportExtra['progress']> {
  const { loadBlockProgress, loadBlockUniverse, pkgProgressOf, universeKeys, latestMean } = await import('@/lib/blockProgress');
  const [map, uni, labelOf, pkgPlan] = await Promise.all([
    loadBlockProgress(),
    loadBlockUniverse(),
    loadPkgLabels(),
    loadPlanPkgProgress(),
  ]);

  const label = (k: string) => labelOf.get(k) ?? (k || '—');

  type Phase = { no: string; name: string; pct: number | null };
  const keys = universeKeys(map, uni);
  const rows: (BlockRow & { date: string; phases: readonly Phase[]; reported: boolean })[] =
    keys.map((key) => {
      const v = map.get(key);
      return {
        ...splitKey(key),
        pct: v ? nn(v.overall) : 0,
        date: v?.date ?? '',
        phases: v?.phases ?? [],
        reported: !!v,
      };
    });
  /* багц бүрийн хувь — `pkgProgressOf` (§2 `joinBagts` · §3 `loadOverall` · Дашбоардтай НЭГ функц) */
  const byPkg = pkgProgressOf(map, uni);
  /* нийт — блокийн төсвөөр жигнэсэн дундаж, тайлангүй 0% (`latestMean` — Дашбоардын бөгжтэй НЭГ) */
  const mean0 = latestMean(map, keys);

  /*
   * Үе шатны дундаж — үе шатны дугаараар нэгтгэнэ (блок бүрт ижил 5 үе шат).
   */
  const phaseMap = new Map<string, { no: string; name: string; xs: number[] }>();
  rows.forEach((r) => r.phases.forEach((p) => {
    const e = phaseMap.get(p.no) ?? { no: p.no, name: p.name, xs: [] };
    if (p.pct != null && Number.isFinite(p.pct)) e.xs.push(p.pct);
    phaseMap.set(p.no, e);
  }));

  return {
    blocks: rows.length,
    reported: rows.filter((r) => r.reported).length,
    overall: mean0.pct,
    date: rows.map((r) => r.date).filter(Boolean).sort().pop() ?? '',
    /**
     * `mean([])` нь 0 буцаадаг тул нэг ч блокт хувь бүртгэгдээгүй үе шат
     * «0.00%» гэж хэвлэгдэж, улмаар тайлангийн дүгнэлтэд «N үе шат
     * хараахан ЭХЛЭЭГҮЙ байна» гэсэн ХУДАЛ өгүүлбэр болдог байв —
     * «хэмжигдээгүй» ба «эхлээгүй» хоёр огт өөр утга. Хэмжилттэй үе шат
     * л жагсаалтад орно.
     */
    phases: [...phaseMap.values()]
      .filter((p) => p.xs.length > 0)
      .sort((a, b) => a.no.localeCompare(b.no, 'mn'))
      .map((p) => ({ no: p.no, name: sentenceCase(p.name), pct: mean(p.xs) })),
    /* 2026-11-24 (хэрэглэгч: 2-р унтраалга): багц бүрийн хувь — «Багцын гүйцэтгэл» (S); багцын олонлог, блокийн тоо нь бөглөх
       хуудаснаас (`pkgProgressOf`). Нийт (`overall`), үе шат, блокийн жагсаалт биет хэвээр. */
    byBagts: [...byPkg.entries()]
      .map(([k, m]) => ({ bagts: label(k), blocks: m.total, pct: planPkgOf(pkgPlan, k).actual }))
      .sort((a, b) => b.pct - a.pct),
    slowest: rows
      .slice()
      .sort((a, b) => a.pct - b.pct || a.block.localeCompare(b.block, 'mn'))
      .slice(0, 10)
      .map((r) => ({ block: r.block, bagts: label(r.bagts), pct: r.pct })),
    stalled: rows.filter((r) => r.pct < 1).length,
  };
}

/* ═══════════════ 9 · Санхүүжилтийн явц ═══════════════ */


/* 2026-11-27: төсөв · гэрээ · ТЭЗҮ/зургийн мөнгө нь модноос (`loadTreeRows`: «Зургийн бүртгэл» + газрын нөхөх олговор) — ZURAG_BURTGEL · PARCEL_LEFT */
export const loadFinance = cached(loadFinanceRaw, 5 * 60_000, ['CASHFLOW_NEW', 'HO_IPC', 'ZURAG_BURTGEL', 'PARCEL_LEFT']);

async function loadFinanceRaw(): Promise<ReportExtra['finance']> {
  const F = CASHFLOW_NEW.fields;
  const [rows, ho, official, officialContract, design, landComp] = await Promise.all([
    queryFeatures(CASHFLOW_NEW.url, { where: CF_WORK_WHERE, outFields: ['*'] }),
    queryFeatures(HO_IPC.url, { outFields: [HO_IPC.payFields.amount, HO_IPC.contractFields.pkg, HO_IPC.contractFields.workType] }),
    /* 2026-12-09 (08.4): уншигдаагүй бол `budgetFallback` ⚠ — хэсэг бүхэлдээ унахгүй */
    loadProjectBudgetTotal().catch(() => null),
    /* 2026-11-19 (аудит): ТТБ-ийн Төслийн нийт «Гэрээний дүн» — ТЭЗҮ · зураг төслийн гэрээ орно */
    loadProjectContractTotal().catch(() => null),
    loadDesignMoney().catch(() => null),
    /* 2026-11-27 (аудит): гэрээлсэн нийтэд орсон газрын нөхөх олговор — «олгосон хувь»-ийн тоологчид */
    loadProjectLandComp().catch(() => 0),
  ]);


  /** Гэрээний мөрүүд (78) — шүүлт хэрэггүй, мөр бүр нэг гэрээ */
  const master = rows;
  const { CONTRACTED } = await import('@/lib/gdash');

  /**
   * Урьд нь `sum` нь 78 мөр БҮГДИЙГ нэмдэг байсан тул тайлан «нийт төсөв
   * 3,167,606,958,415 ₮» гэж бичдэг байв — эх Excel-д ч, дашбоард дээр ч
   * БАЙХГҮЙ тоо. Excel-ийн НИЙТ томьёо (`=+I8+I21`) нь 5·6·7-р хэсгийг
   * (ГИШС-ээс гадуурх, газар чөлөөлөлт, бондын хүү) хасдаг — `finXlInTotal`
   * яг тэр дүрэм. Амьд хэмжилт (2026-09-15, Cashflow_0909/0, 78 мөр):
   *     шүүлтгүй      3,167,606,958,415 ₮
   *     finXlInTotal  2,493,041,880,532 ₮  ← дашбоард ба S-муруйнхтай ИЖИЛ
   */
  const inTotal = master.filter(finXlInTotal);
  const sum = (f: string) => inTotal.reduce((a, r) => a + nn(r[f]), 0);
  const secOf = (r: Record<string, unknown>) =>
    String(r[FIN_XL_TOTAL_CODE_FIELD] ?? '').trim();
  /** Хамрах хүрээнээс гадуурх мөр ч орно — «Ажлын төрлөөр» задаргаа ба түүний НИЙТ мөр */
  const shownRows = master.filter((r) => !FIN_XL_ROW_HIDE.includes(secOf(r)));


  /*
   * «Бодитоор олгосон» — HO төлбөрийн бүртгэлийн `dun` нийлбэр.
   */
  /* 2026-11-23 (аудит №3): ТТБ-ийн нийт гэрээлсэн дүнгээр хуваах тул ТЭЗҮ/судалгааны олголт тоологчид орно */
  const share0 = paidShareOf(master, ho);
  const share = withProjectContract(share0, officialContract, landComp);
  const { paid, paidContracted } = share;

  /*
   * Төрлөөр — ЗӨВХӨН мастер мөрөөс (эс тэгвээс нэг гэрээ 14 удаа тоологдоно).
   */
  const UNTYPED = tr('Төрөл тодорхойлоогүй');
  const typeMap = new Map<string, { n: number; budget: number; contract: number }>();
  master.forEach((r) => {
    if (FIN_XL_ROW_HIDE.includes(secOf(r))) return;
    const ty = str(r[F.type]);
    const t0 = ty && ty !== '0' ? ty : str(r[F.project]);
    const t = !t0 || t0 === '0' ? UNTYPED : t0;
    const e = typeMap.get(t) ?? { n: 0, budget: 0, contract: 0 };
    e.n += 1;
    e.budget += nn(r[F.budget]);
    if (str(r[F.amountNote]) === CONTRACTED) e.contract += nn(r[F.contractAmount]);
    typeMap.set(t, e);
  });

  /* 2026-11-23 (хэрэглэгч): ТЭЗҮ · ажлын зураг төслийн гэрээ ажлын мөрд байхгүй тул тусдаа мөр — задаргааны нийт ТТБ-тэй таарна */
  const DESIGN = tr('ТЭЗҮ, зураг төсөл');
  if (design && (design.budget > 0 || design.contract > 0)) {
    const e = typeMap.get(DESIGN) ?? { n: 0, budget: 0, contract: 0 };
    typeMap.set(DESIGN, { n: e.n + design.n, budget: e.budget + design.budget, contract: e.contract + design.contract });
  }

  /**
   * БАГЦ БҮРИЙН урьдчилсан төсөвт өртөг — `BagtsRow.key`-ээр хайхад бэлэн.
   */
  const byBagts: Record<string, number> = {};
  master.forEach((r) => {
    const k0 = pkgKeyOf(r[F.pkg2]) || pkgKeyOf(r[F.pkg]);
    if (!k0 || k0 === '0') return;
    const k = finPkgKey(k0);
    byBagts[k] = (byBagts[k] ?? 0) + nn(r[F.budget]);
  });

  return {
    /**
     * БАГЦ АЖЛЫН ТОО = 74 (2026-09-15-ны залруулга).
     */
    rows: master.filter((r) => !FIN_XL_WORK_SKIP.includes(secOf(r))).length,
    /* 2026-11-04: «Төсөл төлөвлөгөө биелэлт»-ийн Төслийн нийт E (бүхэл ₮) — дашбоард · удирдлагын тайлантай ИЖИЛ */
    budget: official ?? Math.round(sum(F.budget)),
    budgetFallback: official == null,
    orderTotal: inTotal.reduce((a, r) => a + nn(orderTotalOf(r)), 0),
    /**
     * ГЭРЭЭЛСЭН ДҮН — ЗӨВХӨН «Гэрээлсэн дүн» (`note === CONTRACTED`) мөрөөр
     * (2026-09-21; `gdash.kpisOf`-ийн `contract`-тай ИЖИЛ дүрэм, 2026-09-08-ны
     * хэрэглэгчийн шийдвэр). `ho_dun_geree` нь гэрээлэгдээгүй мөрд ч бөглөгдсөн
     * байдаг тул шүүлтгүй `sum` ~33 тэрбумаар их гаргаж, `contractRate` /
     * `paidRate` (`buildFindings`) хоёулаа тэр суурин дээр худал байв.
     */
    contractAmount: officialContract ?? share.contract,
    /* 2026-11-24 (аудит): захирамжтай ИЖИЛ хүрээний (Cashflow-ийн ажлын мөр) гэрээлсэн дүн — `contractRate`-ийн тоологч */
    orderContract: share0.contract,
    /**
     * ГАЗАР ЧӨЛӨӨЛӨЛТ, БУУЛГАЛТ ЦЭВЭРЛЭГЭЭ (6-р хэсэг) — НИЙТ дүнгээс
     * ГАДУУР тул тусад нь. Тайлангийн 4-р хэсэг үүнийг уншина: мөнгө
     * «алга болсон» биш, өөрийн хэсэгтээ тайлагнагдана.
     */
    landBudget: master
      .filter((r) => secOf(r) === FIN_XL_LAND_CODE)
      .reduce((a, r) => a + nn(r[F.budget]), 0),
    /* 2026-11-20 (засвар): олгосон дүн, гэрээлсэн багцын олголт, гадуурх олголт гурвуулаа НЭГ эхээс («Төлбөрийн акт (IPC)») —
       өмнөх засварт олгосон дүн ТТБ-ээс, задаргаа нь IPC-ээс авагдаж нэг өгүүлбэрт зөрдөг байв */
    paid: share.paidKnown ? paid : null,
    paidPct: share.pct,
    paidContracted,
    paidOther: share.paidOther,
    byType: [...typeMap.entries()]
      .map(([type, v]) => ({ type, ...v }))
      .sort((a, b) => Number(a.type === UNTYPED) - Number(b.type === UNTYPED) || b.budget - a.budget),
    /**
     * «Ажлын төрлөөр» хүснэгтийн НИЙТ мөр — задаргаа нь БҮХ мөрөөр явдаг
     * тул НИЙТ нь ч бүх мөрөөр (2026-09-15).
     */
    byTypeTotal: {
      /* Мөрүүдтэй ижил хүрээ: нуугдсан (`FIN_XL_ROW_HIDE`) хэсэг нийт дүнд орохгүй */
      budget: shownRows.reduce((a, r) => a + nn(r[F.budget]), 0) + (design?.budget ?? 0),
      /** Нийт төсөвт ордоггүй ажлын мөрүүд (нийгмийн дэд бүтэц г.м.) — зөрүүний тайлбарт */
      outside: shownRows.filter((r) => !finXlInTotal(r)).reduce((a, r) => a + nn(r[F.budget]), 0),
      contract: shownRows
        .filter((r) => str(r[F.amountNote]) === CONTRACTED)
        .reduce((a, r) => a + nn(r[F.contractAmount]), 0) + (design?.contract ?? 0),
    },
    byBagts,
  };
}

/* ═══════════════ 10 · Дэд бүтцийн хэрэгжилт ═══════════════ */

async function loadInfra(): Promise<ReportExtra['infra']> {
  const groups = await Promise.all(LAYER_GROUPS.map(async (g) => {
    const ids = GROUP_LAYERS[g.key] ?? [];
    const parts = await Promise.all(ids.map(async (id) => {
      const d = LAYER_BY_ID[id];
      if (!d) return null;
      try {
        const t = await layerTotals(d, '1=1');
        /* Газар чөлөөлөлтийн талбай — §4-тэй НЭГ дүрэм (полигоны нөхөлт, хуваагдсан талбар нэг удаа) */
        if (id === 'land:left') return { unit: d.qty?.unit ?? '', ...t, q: (await loadLandStatus()).areaM2 };
        return { unit: d.qty?.unit ?? '', ...t };
      } catch (e) {
        throw new Error(tr('{0}: давхарга уншигдсангүй ({1})', d.title, String((e as Error)?.message ?? e)));
      }
    }));
    const ok = parts.filter((p): p is NonNullable<typeof p> => !!p);
    return {
      key: g.key,
      title: g.title,
      layers: ids.length,
      lenMissing: ok.some((p) => p.unit === 'м' && p.q == null),
      areaMissing: ok.some((p) => p.unit === 'м²' && p.q == null),
      n: ok.reduce((a, p) => a + p.n, 0),
      len: ok.filter((p) => p.unit === 'м').reduce((a, p) => a + (p.q ?? 0), 0),
      area: ok.filter((p) => p.unit === 'м²').reduce((a, p) => a + (p.q ?? 0), 0),
    };
  }));

  return {
    groups: groups.map(({ lenMissing: _l, areaMissing: _a, ...g }) => g),
    totals: {
      layers: groups.reduce((a, g) => a + g.layers, 0),
      n: groups.reduce((a, g) => a + g.n, 0),
      len: groups.some((g) => g.lenMissing) ? null : groups.reduce((a, g) => a + g.len, 0),
      area: groups.some((g) => g.areaMissing) ? null : groups.reduce((a, g) => a + g.area, 0),
    },
  };
}

/* ═══════════════ 11 · ХАБЭА ═══════════════ */

export const loadHabeaSummary = cached(loadHabeaSummaryRaw, 5 * 60_000, ['HABEA']);

async function loadHabeaSummaryRaw(): Promise<ReportExtra['habea']> {
  const L = HABEA.labor.fields;
  const [labor0, incident] = await Promise.all([
    /* Огноо + компани тус бүрийн тоон талбарууд — «*» бүх баганыг татдаг байв
       (2026-08-21 гүйцэтгэлийн аудит) */
    queryFeatures(HABEA.labor.url, {
      outFields: [
        L.ognoo,
        OID_FIELD,
        EDIT_DATE_FIELD,
        ...HABEA.labor.companies.flatMap((c) => {
          const f = laborCompanyFields(c.sfx);
          return [f.mongol, f.gadaad, f.niitAjiltan, f.niitTehnik];
        }),
      ],
    }),
    queryFeatures(HABEA.incident.url, {
      outFields: [HABEA.incident.fields.ognoo, HABEA.incident.fields.turul, HABEA.incident.fields.bagts],
    }),
  ]);

  /* Хамгийн сүүлийн бүртгэл — маягт нэг мөрөөр «өнөөдрийн байдал»-ыг илэрхийлнэ */
  /* 2026-11-30 (аудит): ирээдүйн огноотой (буруу шивсэн) маягт «сүүлийн бүртгэл» болохгүй */
  const labor = pastLaborRows(labor0, Date.now());
  const last = latestLaborRow(labor);
  const head = last ? laborHeadOf(last) : null;

  const byCompany = HABEA.labor.companies.map((c) => {
    const d = head?.comp[c.sfx];
    return {
      label: c.label,
      bagts: c.bagts,
      workers: d?.workers ?? 0,
      mongol: d?.mongol ?? null,
      gadaad: d?.gadaad ?? null,
      tehnik: d?.technik ?? 0,
    };
  }).filter((c) => c.workers > 0 || c.tehnik > 0)
    .sort((a, b) => b.workers - a.workers);

  const ts = last ? nn(last[L.ognoo]) : 0;
  return {
    date: ts ? ubDayKey(ts) : '',
    workers: byCompany.reduce((a, c) => a + c.workers, 0),
    mongol: sumOrNull(byCompany.map((c) => c.mongol)),
    gadaad: sumOrNull(byCompany.map((c) => c.gadaad)),
    tehnik: byCompany.reduce((a, c) => a + c.tehnik, 0),
    byCompany,
    incidents: incident.filter((r) => !isBlankIncident(r)).length,
  };
}

/* ═══════════════ Нэгтгэл ═══════════════ */

/**
 * Дөрвөн хэсгийг ЗЭРЭГ татна. Нэг нь унавал бүхэл тайлан унахгүй байх нь
 * чухал тул `allSettled` — амжилтгүй хэсэг нь хоосон утгаараа гарна.
 */
export const loadReportExtra = cached(loadReportExtraRaw, 5 * 60_000,
  ['BAGTS_SHEET', 'CASHFLOW_NEW', 'HO_IPC', 'PARCEL_LEFT', 'HABEA', 'BAGTS_NEGTGEL', 'BUILDING', 'HUVAARI_OBYEM', 'TUSUL_NEGTGEL', 'ZURAG_BURTGEL', 'ZOVSHOOROL']);

async function loadReportExtraRaw(): Promise<ReportExtra> {
  const [o, p, f, i, h, l, s, w, pl] = await Promise.allSettled([
    loadOverall(), loadProgress(), loadFinance(), loadInfra(), loadHabeaSummary(),
    loadLand(), loadSocial(),
    loadNegtgelPct(),
    loadOverallPlans(),
  ]);
  /**
   * Урьд нь унасан эх сурвалж бүр `{ pct: 0, paid: 0, blocks: 0, … }` болж,
   * алдаа нь ЗӨВХӨН `console.error`-т үлддэг байв. Үр дүнд «Бодитоор
   * олгосон 0 ₮», «нийт гүйцэтгэл 0.00%» гэсэн тоонууд АЛБАН ЁСНЫ PDF ба
   * мэйлд хэмжилт мэт хэвлэгдэнэ — `Tailan.tsx`-ийн `ready` шалгуур ч тэг
   * объектыг «бэлэн» гэж үзэж товчийг идэвхжүүлдэг байлаа. Энэ нь
   * төслийн хамгийн чанга дүрэм (`null ≠ 0`)-ийн хамгийн өндөр эрсдэлтэй
   * гаралт дээрх зөрчил байв.
   */
  const parts: [string, PromiseSettledResult<unknown>][] = [
    [tr('нийт гүйцэтгэл'), o], [tr('гүйцэтгэл'), p], [tr('санхүү'), f],
    [tr('дэд бүтэц'), i], [tr('ХАБЭА'), h], [tr('газар'), l],
    [tr('нийгмийн барилга'), s],
  ];
  const down = parts.filter(([, r]) => r.status === 'rejected');
  if (down.length) {
    for (const [name, r] of down) {
      console.error(`[selbe] тайлан · ${name}:`, (r as PromiseRejectedResult).reason);
    }
    throw new Error(
      tr('Тайлангийн {0} эх сурвалж татагдсангүй: {1}. Дутуу тоогоор тайлан гаргахгүй — сүлжээгээ шалгаад дахин оролдоно уу.',
        down.length, down.map(([n]) => n).join(', ')),
    );
  }

  return {
    /* Төлөвлөгөө заавал биш — уншигдаагүй бол багцын төлөвлөгөөт хувь «—» хэвээр */
    overall: withPlans((o as PromiseFulfilledResult<Awaited<ReturnType<typeof loadOverall>>>).value, pl.status === 'fulfilled' ? pl.value : null),
    land: (l as PromiseFulfilledResult<Awaited<ReturnType<typeof loadLand>>>).value,
    social: (s as PromiseFulfilledResult<Awaited<ReturnType<typeof loadSocial>>>).value,
    progress: (p as PromiseFulfilledResult<Awaited<ReturnType<typeof loadProgress>>>).value,
    finance: (f as PromiseFulfilledResult<Awaited<ReturnType<typeof loadFinance>>>).value,
    infra: (i as PromiseFulfilledResult<Awaited<ReturnType<typeof loadInfra>>>).value,
    habea: (h as PromiseFulfilledResult<Awaited<ReturnType<typeof loadHabeaSummary>>>).value,
    fetchedAt: Date.now(),
    projectPct: w.status === 'fulfilled' ? w.value : null,
  };
}

export function useReportExtra(): Async<ReportExtra> {
  return useAsync(loadReportExtra, []);
}

/* ═══════════════ Шинжилгээ — товч танилцуулга ба дүгнэлт ═══════════════ */

export type Findings = {
  buildWeight: number; buildActual: number | null; buildLag: number | null;
  landLeft: number | null; topReason: { label: string; n: number } | null;
  contractRate: number | null; paidRate: number | null;
  peakMonth: { label: string; amount: number } | null;
  bestBagts: { bagts: string; pct: number } | null;
  worstBagts: { bagts: string; pct: number } | null;
  mongolShare: number | null;
  /** Хамгийн их жинтэй үе шат — 3-р хэсгийн тайлбарт */
  heavyStage: { label: string; weight: number; actual: number } | null;
  /** Эхэлсэн ба эхлээгүй ажлын үе шатны нэрс — 6-р хэсгийн тайлбарт */
  startedPhases: string[];
  notStartedPhases: string[];
  /** Дэлгэц ба PDF-д ижилхэн гарах дүгнэлтийн өгүүлбэрүүд */
  findings: string[];
};

/**
 * Тайлангийн ТАЙЛБАР ТЕКСТИЙГ амьд тооноос үүсгэнэ.
 */
/** Багцын хүснэгтийн мөр — `BagtsRow`-ийн хэрэгтэй хэсэг (Dashboard-оос импортлохгүй, цикл үүсгэхгүй) */
export type BagtsLike = { key: string; label: string; progress: number | null };

export function bagtsExtremes(rows: readonly BagtsLike[]): {
  best: { bagts: string; pct: number } | null; worst: { bagts: string; pct: number } | null;
} {
  const ranked = rows
    .filter((b): b is BagtsLike & { progress: number } => b.progress != null)
    .sort((a, b) => b.progress - a.progress);
  const best = ranked[0] ?? null;
  const worst = ranked.length ? ranked[ranked.length - 1] : null;
  return {
    best: best ? { bagts: best.label, pct: best.progress } : null,
    worst: worst ? { bagts: worst.label, pct: worst.progress } : null,
  };
}

/**
 * @param bagtsRows 2026-09-21: багцын хүснэгтийн мөрүүд — өгвөл `bestBagts`/
 *   `worstBagts` ХҮСНЭГТИЙН дүрмээр (`bagtsExtremes`); дэлгэц ба PDF хоёулаа
 *   дамжуулна. Өгөөгүй бол `progress.byBagts` — 2026-10-04-нөөс `pkgProgressOf`
 *   (БҮХ блокоор, тайлангүй блок 0% — `joinBagts`-тай ЯГ нэг функц; урьд нь энэ нь
 *   «тайлантай блокийн дундаж» байсан).
 */
export function buildFindings(x: ReportExtra, bagtsRows?: readonly BagtsLike[]): Findings {
  /*
   * БАРИЛГА УГСРАЛТ.
   *
   * Одоо: жин нь тэдгээр багцын эзлэх төсвийн хувь (3-р хэсгийн жингийн нийлбэр).
   */
  const buildWeight = x.overall.weightSum;
  const buildActual = x.overall.pct;
  const buildLag = x.overall.lag ?? null;

  const byBagts = x.progress.byBagts;
  const ext = bagtsRows ? bagtsExtremes(bagtsRows) : null;
  const bestBagts = ext ? ext.best : byBagts[0] ?? null;
  const worstBagts = ext ? ext.worst : byBagts.length ? byBagts[byBagts.length - 1] : null;
  const stalled = x.progress.stalled;

  const landLeft = x.land.parcels == null
    ? null
    : x.land.byStatus
      .filter((s) => isLeftParcel(s.label))
      .reduce((a, s) => a + s.n, 0);
  const topReason = x.land.byReason[0] ?? null;

  /* 2026-11-24 (аудит): хоёр тал ИЖИЛ хүрээ (Cashflow-ийн ажлын мөр) — урьд нь ТТБ-ийн нийт гэрээ (ТЭЗҮ/зураг 11.8 тэрбум орсон) ÷ захирамж */
  const oc = x.finance.orderContract;
  const contractRate = x.finance.orderTotal && oc != null
    ? (oc / x.finance.orderTotal) * 100 : null;
  const paidRate = x.finance.paid == null ? null : x.finance.paidPct ?? paidPctOf(x.finance.paidContracted, x.finance.contractAmount);

  const peakMonth = null;

  /* Гадаадын тоо хоосон — дотоодын тоо нийт ажилтантай тэнцэх бол 0 (маягт 0-г хоосон үлдээдэг); §9-ийн нийлбэрүүдтэй НЭГ олонлог */
  const split = x.habea.byCompany.filter((c) => c.mongol != null && (c.gadaad != null || c.mongol === c.workers));
  const splitWorkers = split.reduce((a, c) => a + (c.mongol ?? 0) + (c.gadaad ?? 0), 0);
  const mongolShare = splitWorkers > 0
    ? (split.reduce((a, c) => a + (c.mongol ?? 0), 0) / splitWorkers) * 100
    : null;

  const topStage = x.overall.stages.length
    ? x.overall.stages.reduce((a, s) => (s.weight > a.weight ? s : a))
    : null;
  /* «голчлон түүнээс хамаарна» — зөвхөн орон сууцны жингийн дийлэнхийг (>50%) эзэлсэн багцад */
  const heavyStage = topStage && topStage.weight > x.overall.weightSum / 2 ? topStage : null;
  const startedPhases = x.progress.phases.filter((p) => p.pct > 0).map((p) => p.name);
  const notStartedPhases = x.progress.phases.filter((p) => p.pct <= 0).map((p) => p.name);

  const f: string[] = [];

  if (x.progress.blocks > 0) {
    f.push(tr('Барилга угсралтын ажлын төсвөөр жигнэсэн гүйцэтгэл {0} байна ({1} блокийн хэмжилтийг багцаар нь төсвийн жингээр нэгтгэсэн). Эдгээр багц төслийн төсвийн {2}-ийг эзэлдэг тул нийт гүйцэтгэлд шууд нөлөөлнө.', pct(buildActual, 2), num(x.overall.rows), pct(buildWeight, 1)));
  }

  if (bestBagts && worstBagts && bestBagts.bagts !== worstBagts.bagts) {
    f.push(tr('Багц хоорондын гүйцэтгэлийн зөрүү {0} нэгж хувь байна: {1} — {2}, {3} — {4}. Хоцорсон багцад нөөц дахин хуваарилах асуудлыг авч үзэх шаардлагатай.', num(bestBagts.pct - worstBagts.pct, 2), tr(bestBagts.bagts), pct(bestBagts.pct, 2), tr(worstBagts.bagts), pct(worstBagts.pct, 2)));
  }

  if (stalled > 0) {
    f.push(tr('{0} блокийн гүйцэтгэл 1 хувиас доогуур буюу ажил бодитоор эхлээгүй байна.', num(stalled)));
  }

  if (landLeft != null && landLeft > 0) {
    f.push(tr('Газар чөлөөлөлтөд {0} нэгж талбар шийдвэрлэгдээгүй үлдсэн{1}. Эдгээр нь холбогдох блокийн ажлыг саатуулах эрсдэлтэй тул шуурхай шийдвэрлэх шаардлагатай.', num(landLeft), topReason ? tr('; тэргүүлэх шалтгаан нь «{0}» ({1} нэгж талбар)', tr(topReason.label), num(topReason.n)) : ''));
  }

  if (contractRate != null && paidRate != null) {
    f.push(tr('Захирамжаар батлагдсан дүнгийн {0} нь гэрээгээр баталгаажсан бөгөөд гэрээлсэн дүнгийн {1} нь бодитоор олгогдсон байна. Олгогдоогүй үлдэгдэл {2} ₮ байна.', pct(contractRate, 2), pct(paidRate, 2), money2(Math.max(0, x.finance.contractAmount - x.finance.paidContracted))));
    if (x.finance.paidOther > 0) {
      f.push(tr('Нийт олгосон {0} ₮-ийн {1} ₮ нь гэрээлсэн багцад холбогдоогүй (олон багц хамарсан эсвэл гэрээ баталгаажаагүй багцын) төлбөр тул дээрх хувь, үлдэгдэлд ороогүй.', money2(x.finance.paid), money2(x.finance.paidOther)));
    }
  }

  if (x.habea.incidents > 0) {
    f.push(tr('Бүртгэлийн хугацаанд {0} осол, зөрчил бүртгэгдсэн байна. Хөдөлмөрийн аюулгүй байдлын хяналтыг эрчимжүүлэх шаардлагатай.', num(x.habea.incidents)));
  }

  return {
    buildWeight, buildActual, buildLag,
    landLeft, topReason,
    contractRate, paidRate, peakMonth,
    bestBagts, worstBagts, mongolShare,
    heavyStage, startedPhases, notStartedPhases,
    findings: f,
  };
}
