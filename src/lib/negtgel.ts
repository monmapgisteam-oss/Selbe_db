/**
 * ТӨСЛИЙН НЭГТГЭЛ ГҮЙЦЭТГЭЛ — ажлын задаргааны (WBS) мод ба түүний бөглөлт.
 */
import { queryFeatures, queryStats, count } from '@/lib/query';
import type { LiveProgress } from '@/lib/projectPlanInputs';

/* 2026-11-30 (хяналт): `loadLiveProgress` гүйцэтгэлийн эх унасан үед ТАТГАЛЗДАГ — урьд энд `.catch(() => null)`-оор залгиж,
   `loadCfStages` үе шат бүрийг ЧИМЭЭГҮЙ хоосон (хэмжилтгүй мэт) буцаадаг байв. Одоо алдаа дуудагчид хүрнэ («уншигдсангүй»). */
const loadLiveProgressLazy = (): Promise<ReadonlyMap<number, LiveProgress>> =>
  import('@/lib/projectPlanInputs').then((m) => m.loadLiveProgress());
import {
  CF_MONTH, TUSUL_NEGTGEL, CASHFLOW_NEW, PARCEL_LEFT, parcelClearedWhere,
  CF_WORK_WHERE,
} from '@/lib/services';
import { t as tr } from '@/lib/i18nCore';
import { register } from '@/lib/dataBus';
import type { NegRaw, NegSources, NegSyncState, NegVals } from '@/lib/negtgelAuto';

const F = TUSUL_NEGTGEL.fields;
const CF = CASHFLOW_NEW.fields;
const ST = CASHFLOW_NEW.stages;

/* ═══════════════ МОДНЫ МӨР ═══════════════ */

export type NegtgelRow = {
  oid: number;
  /** Ажлын задаргааны код — «1.2.1.1»; дээд мөрд хоосон */
  code: string;
  name: string;
  /** Кодын цэгээр тодорхойлогдох ГҮН (0 = төслийн нийт мөр) */
  depth: number;
  /** Багцын дугаар («Багц-1») — зөвхөн шинэ эхэд, навч мөрд */
  bagts?: string;
};

const numOrNull = (v: unknown): number | null => (
  v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)
);

/** Кодын гүн — «1» = 1, «1.2» = 2, «1.2.1.1» = 4; кодгүй мөр = 0 */
export const negtgelDepth = (code: string): number => {
  const c = code.trim();
  return c === '' ? 0 : c.split('.').filter((x) => x !== '').length;
};

/**
 * ЭЦЭГ МӨРИЙН ИНДЕКС — БАЙРЛАЛ ба ГҮНЭЭР, кодоор БИШ.
 */
export function negtgelTree(rows: NegtgelRow[]): { parent: number[]; kids: number[][] } {
  const parent = new Array<number>(rows.length).fill(-1);
  const stack: number[] = [];
  rows.forEach((r, i) => {
    while (stack.length > 0 && rows[stack[stack.length - 1]].depth >= r.depth) stack.pop();
    parent[i] = stack.length > 0 ? stack[stack.length - 1] : -1;
    stack.push(i);
  });
  const kids: number[][] = rows.map(() => []);
  parent.forEach((p, i) => { if (p >= 0) kids[p].push(i); });
  return { parent, kids };
}

/** Модны бүх мөрийг үйлчилгээний мөрийн дарааллаар */
export async function loadNegtgel(): Promise<NegtgelRow[]> {
  const rows = await queryFeatures(TUSUL_NEGTGEL.url, {
    outFields: [TUSUL_NEGTGEL.oid, F.code, F.name],
    orderBy: TUSUL_NEGTGEL.oid,
  });
  return rows.map((r) => {
    const code = String(r[F.code] ?? '').trim();
    return {
      oid: Number(r[TUSUL_NEGTGEL.oid] ?? 0),
      code,
      name: String(r[F.name] ?? '').replace(/\s+/g, ' ').trim(),
      depth: negtgelDepth(code),
    };
  });
}

/* ═══════════════ БӨГЛӨЛТИЙН ЭХ — ГЭРЭЭНҮҮД ═══════════════ */

export type CfStageRow = {
  turul: string;
  pkg2: string;
  detail: string;
  budget: number;
  /** Шат бүрийн гүйцэтгэл (0–100) — хэмжилтгүй бол `null` */
  pct: Record<string, number | null>;
};

export async function loadCfStages(): Promise<CfStageRow[]> {
  const [rows, live] = await Promise.all([queryFeatures(CASHFLOW_NEW.url, {
    where: CF_WORK_WHERE,
    outFields: [CF.type, CF.project, CF.pkg2, CF.detail, CF.budget, CF_MONTH.id],
    orderBy: CASHFLOW_NEW.oid,
  }), loadLiveProgressLazy()]);
  const FIELDS = [ST.tezu, ST.design, ST.land, ST.permit, ST.tender, ST.build];
  return rows.map((r) => {
    const id = numOrNull(r[CF_MONTH.id]);
    const lp = id != null ? live.get(id) ?? null : null;
    return {
      turul: String(r[CF.type] ?? '') || String(r[CF.project] ?? ''),
      pkg2: String(r[CF.pkg2] ?? ''),
      detail: String(r[CF.detail] ?? ''),
      budget: Number(r[CF.budget] ?? 0) || 0,
      pct: Object.fromEntries(FIELDS.map((f) => [f, lp ? lp.stages[f] ?? null : null])),
    };
  });
}

/** ГАЗАР ЧӨЛӨӨЛӨЛТИЙН ЯВЦ — «Газар чөлөөлөлт» хэсэгтэй ЯГ ижил тоо.
 */
export async function loadLandPct(): Promise<number | null> {
  const [all, cleared] = await Promise.all([
    queryStats(PARCEL_LEFT.url, [count(PARCEL_LEFT.oid, 'n')], '1=1'),
    queryStats(PARCEL_LEFT.url, [count(PARCEL_LEFT.oid, 'n')], parcelClearedWhere()),
  ]);
  const n = Number(all.n ?? 0);
  if (!n) return null;
  return (Number(cleared.n ?? 0) / n) * 100;
}

/* ═══════════════ ЗУРАГЛАЛ ═══════════════ */

/** Харьцуулалтад — зай, цэг, хаалт, зураасны ялгааг үл тоомсорлоно */
const key = (v: unknown): string => String(v ?? '')
  .replace(/[–—−]/g, '-')
  .toLowerCase()
  .replace(/[\s.,()/"'«»-]/g, '');

/**
 * ХЭСЭГ (depth 1) → гэрээний ШАТНЫ ТАЛБАР.
 */
const SECTION_FIELD: Record<string, string> = {
  [key('ТЭЗҮ')]: ST.tezu,
  [key('Ажлын зураг төсөл')]: ST.design,
  [key('Газар чөлөөлөлт')]: ST.land,
  [key('Зөвшөөрөл')]: ST.permit,
  [key('Сонгон шалгаруулалт')]: ST.tender,
  [key('Барилга угсралт')]: ST.build,
};

/**
 * ХЭСГИЙН ЖИН — «Төсөлд эзлэх хувь» (2026-09-08, ХЭРЭГЛЭГЧИЙН өгсөн хуваарилалт).
 */
export const SECTION_WEIGHT: Record<string, number> = {
  [key('ТЭЗҮ')]: 5,
  [key('Ажлын зураг төсөл')]: 10,
  [key('Газар чөлөөлөлт')]: 3,
  [key('Зөвшөөрөл')]: 1,
  [key('Сонгон шалгаруулалт')]: 1,
  [key('Барилга угсралт')]: 79,
  [key('Улсын комисс, хүлээлгэн өгөх')]: 1,
};

/**
 * МОДНЫ БҮЛГИЙН НЭР → гэрээний ТӨРӨЛ (`Turul`).
 */
const TURUL_OF: Record<string, string> = {
  [key('Орон сууцны хороолол барилга угсралт')]: 'ОРОН СУУЦНЫ ХОРООЛОЛ - Барилга угсралт',
  [key('Цэцэрлэг, сургууль')]: 'НИЙГМИЙН ДЭД БҮТЭЦ',
  [key('Гадна зам талбай, тохижилт')]: 'ГАДНА ТОХИЖИЛТ, ӨНДӨРЖИЛТ - Барилга угсралт',
};

/**
 * «Багц N …» → гэрээний ДЭД БАГЦ.
 */
const PKG_RULES: Array<[RegExp, (n: string) => string]> = [
  [/^багц\s*[-–]?\s*([\d.]+)\s*орон сууцны/i, (n) => `БАГЦ-${n}`],
  [/^багц\s*[-–]?\s*(\d)\s*гадна дулаан/i, (n) => `БАГЦ-5.${n}`],
  [/^багц\s*[-–]?\s*(\d)\s*гадна цахилгаан/i, (n) => `БАГЦ-6.${n}`],
];

/** Нэг мөрд тохирсон гэрээнүүд ба «яаж таарсан» */
type Hit = { idx: number[]; how: string } | null;

function ownMatch(row: NegtgelRow, cf: CfStageRow[], all: number[]): Hit {
  if (row.depth <= 1) {
    return SECTION_FIELD[key(row.name)] ? { idx: all, how: tr('бүх гэрээ') } : null;
  }
  const k = key(row.name);

  const t = TURUL_OF[k];
  if (t) {
    const idx = all.filter((j) => key(cf[j].turul) === key(t));
    if (idx.length > 0) return { idx, how: tr('төрөл: {0}', t) };
  }

  for (const [re, to] of PKG_RULES) {
    const m = row.name.match(re);
    if (m) {
      const want = key(to(m[1]));
      const idx = all.filter((j) => key(cf[j].pkg2) === want);
      if (idx.length > 0) return { idx, how: tr('дэд багц: {0}', to(m[1])) };
    }
  }

  const idx = all.filter((j) => key(cf[j].detail).startsWith(k));
  if (idx.length > 0) return { idx, how: tr('нэрээр') };
  return null;
}

/** Мөр бүрийн бодогдсон утга */
export type NegtgelCalc = {
  /** Хамрагдсан гэрээний тоо — 0 бол мөр тааралгүй үлдсэн */
  n: number;
  /** Эцэг мөрийнхөө төсөвт эзлэх хувь */
  inSection: number | null;
  /** Төслийн НИЙТ төсөвт эзлэх хувь */
  inProject: number | null;
  /**
   * ТӨЛӨВЛӨГӨӨТ ХУВЬ — одоогоор ҮРГЭЛЖ `null`.
   */
  planPct: number | null;
  /** Тухайн шатны гүйцэтгэл — төсвөөр ЖИГНЭСЭН дундаж */
  actPct: number | null;
  /**
   * НИЙТ ТӨСӨЛД ОРУУЛЖ БУЙ ХУВЬ = `inProject × actPct ÷ 100`.
   */
  share: number | null;
  /**
   * ТӨЛӨВЛӨГӨӨНИЙ БИЕЛЭЛТ = гүйцэтгэл ÷ төлөвлөгөө.
   */
  perf: number | null;
  /**
   * ТӨЛӨВЛӨГӨӨ ба БИЕЛЭЛТИЙН ГУРВАН ХУВИЛБАР (шинэ эх, 2026-09-25).
   * `planPct`/`perf` нь «гэрээгээр» хувилбар; эдгээр нь үлдсэн хоёр.
   */
  planGch?: number | null;
  planGuits?: number | null;
  perfGch?: number | null;
  perfGuits?: number | null;
  /** Навч нь СИСТЕМЭЭС бодогдсон (эсвэл доод мөрүүд нь) — `negtgelAuto` */
  auto?: boolean;
  /** Эцгийнхээ нийлбэрт ОРОХГҮЙ мөр — Excel-ийн томьёонд ороогүй (`negtgelTree.NEG_TREE.outside`) */
  outside?: boolean;
  /** Төслийн нийтэд тооцох — өөрийн утга (0 · 1 · хоосон) ба өвгөөс өвлөсөн «Тооцохгүй» (2026-11-16) */
  inTotal?: number | null;
  noTotal?: boolean;
  /** Урьдчилсан төсөвт өртөг, ₮ (эх хүснэгтийнх) */
  budget?: number | null;
  planNextWk?: number | null;
  planPrevWk?: number | null;
  perfWk?: number | null;
  /** 2026-11-11: өмнөх 7 хоногийн гүйцэтгэл (бөглөлтийн архиваас) ба 7 хоногийн өсөлт, 0–100 */
  actPrevWk?: number | null;
  gainWk?: number | null;
  /** Гэрээ/Хавсралт 5 — төлөвлөгөөт эхлэх/дуусах (ms) */
  ctStart?: number | null;
  ctEnd?: number | null;
  /** Гүйцэтгэгч — төлөвлөгөөт эхлэх/дуусах («YYYY-MM-DD») */
  exStart?: string;
  exEnd?: string;
  /** Бодит эхлэх/дуусах («YYYY-MM-DD») */
  actStart?: string;
  actEnd?: string;
  /** Яаж бодогдсоныг хүнд ойлгуулах тайлбар */
  how: string;
};

/**
 * МОДНЫ БҮХ МӨРИЙГ БОДНО.
 *
 * @param landPct «Газар чөлөөлөлт» мөрд хэрэглэх ГАЗРЫН МОДУЛИЙН хувь. Гэрээний
 *   `Gazar_chuluulult` талбар ч ойролцоо утга өгдөг ч хэрэглэгч «Газар
 *   чөлөөлөлт хэсгээс авна» гэж ТУСГАЙЛАН зааварласан тул тэр давамгайлна.
 */
export function computeNegtgel(
  rows: NegtgelRow[],
  cf: CfStageRow[],
  landPct: number | null,
): Map<number, NegtgelCalc> {
  const { parent, kids } = negtgelTree(rows);
  const all = cf.map((_, j) => j);
  const hits = rows.map((r) => ownMatch(r, cf, all));

  /**
   * ХАМРАГДАХ ГЭРЭЭНҮҮД — өөрийн зураглал БАЙХГҮЙ бол ХҮҮХДҮҮДЭЭСЭЭ.
   */
  const idxOf = (i: number): number[] => {
    const h = hits[i];
    if (h) return h.idx;
    const set = new Set<number>();
    for (const c of kids[i]) for (const j of idxOf(c)) set.add(j);
    return [...set];
  };
  const idx = rows.map((_, i) => idxOf(i));
  const bud = idx.map((list) => list.reduce((a, j) => a + cf[j].budget, 0));

  /**
   * ДЭД МОДНЫ ТӨСӨВ — ЗӨВХӨН НАВЧ мөрүүдийн нийлбэр.
   */
  const isLeaf = (i: number) => kids[i].length === 0;
  const sub = new Array<number>(rows.length).fill(0);
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    sub[i] = isLeaf(i) ? bud[i] : 0;
    for (const c of kids[i]) sub[i] += sub[c];
    if (sub[i] === 0 && !isLeaf(i) && hits[i] && rows[i].depth >= 2) sub[i] = bud[i];
  }

  /** Тухайн мөр аль ХЭСЭГТ (depth 1) харьяалагдах вэ */
  const sectionOf = (i: number): number => {
    let k = i;
    while (parent[k] >= 0 && rows[parent[k]].depth >= 1) k = parent[k];
    return k;
  };

  const out = new Map<number, NegtgelCalc>();
  rows.forEach((r, i) => {
    const list = idx[i];
    const sec = sectionOf(i);
    const field = r.depth === 0 ? null : SECTION_FIELD[key(rows[sec].name)] ?? null;

    let actPct: number | null = null;
    let how = hits[i] ? hits[i]!.how : (list.length > 0 ? tr('хүүхдээс') : tr('эх сурвалж тодорхойгүй'));

    if (field === ST.land && landPct != null) {
      actPct = landPct;
      how = tr('Газар чөлөөлөлт хэсгээс');
    } else if (field && list.length > 0) {
      let w = 0;
      let s = 0;
      for (const j of list) {
        const p = cf[j].pct[field];
        if (p == null) continue;
        const b = cf[j].budget || 1;
        w += b;
        s += b * p;
      }
      actPct = w > 0 ? s / w : null;
    }

    const p = parent[i];

    /*
     * ТӨСӨЛД ЭЗЛЭХ ХУВЬ — хэсгийн ТОГТООСОН жинг доош нь ТӨСВӨӨР тараана.
     */
    const secW = SECTION_WEIGHT[key(rows[sec].name)] ?? null;
    let inProject: number | null = null;
    if (r.depth === 0) inProject = 100;
    else if (r.depth === 1) inProject = secW;
    else if (secW != null && sub[sec] > 0 && sub[i] > 0) inProject = (secW * sub[i]) / sub[sec];

    /*
     * НИЙТ ТӨСӨЛД ОРУУЛЖ БУЙ ХУВЬ = жин × гүйцэтгэл.
     */
    const share = inProject != null && actPct != null ? (inProject * actPct) / 100 : null;

    out.set(r.oid, {
      n: list.length,
      inSection: sub[i] > 0 && p >= 0 && sub[p] > 0 ? (sub[i] / sub[p]) * 100 : null,
      inProject,
      planPct: null,
      actPct,
      share,
      perf: null,
      how,
    });
  });

  /*
   * ТӨСЛИЙН НИЙТ ГҮЙЦЭТГЭЛ = SUMPRODUCT(Төсөлд эзлэх хувь, Гүйцэтгэлийн хувь).
   */
  let sumProduct = 0;
  rows.forEach((r) => {
    if (r.depth === 1) sumProduct += out.get(r.oid)?.share ?? 0;
  });
  const root = rows.findIndex((r) => r.depth === 0);
  if (root >= 0) {
    const c = out.get(rows[root].oid);
    if (c) {
      c.actPct = sumProduct;
      c.share = sumProduct;
      c.how = tr('Σ (төсөлд эзлэх хувь × гүйцэтгэл)');
    }
  }
  return out;
}

/**
 * ХУУЧИН ЗАМ — мод + гэрээ + газрын явцыг зэрэг татаж, БОДНО.
 */
export async function loadNegtgelComputed(): Promise<{
  rows: NegtgelRow[];
  calc: Map<number, NegtgelCalc>;
}> {
  const [rows, cf, landPct] = await Promise.all([
    loadNegtgel(),
    loadCfStages(),
    loadLandPct().catch(() => null),
  ]);
  return { rows, calc: computeNegtgel(rows, cf, landPct) };
}

/** Нэгтгэл гүйцэтгэл — харагдацад */
export type NegtgelFull = {
  rows: NegtgelRow[];
  calc: Map<number, NegtgelCalc>;
  /** `true` = системээс БОДСОН; `false` = эх унасан тул хүснэгтийн хадгалсан утга */
  live: boolean;
  /**
   * Хүснэгт рүү бичих синкийн үр дүн (2026-09-25) — таб «синк хийгдсэнгүй»
   * мэдэгдлийг эндээс харуулна. `null` = эх унасан тул синк оролдоогүй.
   */
  sync: Promise<NegSyncState> | null;
  /**
   * УНАСАН эсвэл ХЭСЭГЧЛЭН уншигдсан эх сурвалжийн нэрс (2026-10-01, «хэрэглэгч:
   * бүгдийг зас»). Хоосон = бүрэн. Хоосон биш үр дүнг КЭШЛЭХГҮЙ (`loadNegtgelFull`) —
   * таб нэрийг нь харуулж, дараагийн дуудалт дахин уншина.
   */
  failed: string[];
  tree?: 'excel' | 'code';
  stored: NegRaw[];
  src: NegSources | null;
  /** `negtgel` = 182 уншигдаагүй/хоосон тул 187-ийн нөөц; `failed`-д үндсэн эхийг заавал тэмдэглэнэ. */
  source?: 'plan' | 'negtgel';
  /** Төслийн нийт мөрийн хувиуд (0–100) — ТТБ-ийн үндэс мөр («Төслийн нийтэд тооцохгүй» хасагдсан) */
  root?: {
    act: number | null; actPw: number | null;
    planG: number | null; planGch: number | null; planGu: number | null; planNw: number | null; planPw: number | null;
  };
};

/**
 * «Төсөл төлөвлөгөө биелэлт» → Нэгтгэл гүйцэтгэлийн мөр (цэвэр — тестлэгдэнэ).
 */
/** Нэгтгэлийн мөр — 2026-11-11: `actPw` өмнөх 7 хоногийн гүйцэтгэл (архиваас), `gainWk` = act − actPw (0–1) */
export type NegPlanRow = NegRaw & { auto: boolean; how: string; actPw?: number | null; gainWk?: number | null };

export function negRowsFromPlan(plan: import('@/lib/projectPlanInputs').ProjectPlan): NegPlanRow[] {
  const fr = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v / 100);
  const ymd = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '' : new Date(v).toISOString().slice(0, 10));
  const out: NegPlanRow[] = [];
  /* Өмнөх 7 хоног (архиваас) ба 7 хоногийн өсөлт — `prevWeek` алга бол хоосон */
  const weekOf = (n: import('@/lib/projectPlan').PlanNode, s: number | null | undefined): { actPw: number | null; gainWk: number | null } => {
    const pw = plan.prevWeek?.get(n);
    const a = fr(pw), b = fr(s);
    return { actPw: a, gainWk: a != null && b != null ? b - a : null };
  };
  /* Зохиомол мөр (Зургийн бүртгэлийн бүлэг — хүснэгтэд байхгүй) сөрөг дугаараар харагдана; засагдахгүй */
  let vOid = 0;
  for (const n of plan.tree.nodes) {
    const r = n.row;
    if (!r || (r.objectid == null && !r.virtual)) continue;
    const v = plan.result.values.get(n);
    /* 2026-11-23 (аудит №5): үе шатын (1-р түвшин) мөрийн гүйцэтгэл, төлөвлөгөө, биелэлт, 7 хоногийн ахиц — БҮГД Төслийн
       нийтэд ОРСОН дамжуулалтаас (`result.total`); урьд нь зөвхөн гүйцэтгэл нь тэндээс тул нэг мөрөнд хоёр суурь холилддог байв */
    const vt = n.parent === plan.tree.root ? plan.result.total?.values.get(n) ?? v : v;
    const live = !n.children.length && (n.phase === 'barilga' && n.sub === 'barilga' || n.phase === 'gazar');
    out.push({
      oid: r.objectid ?? (vOid -= 1),
      code: r.dd_kod ?? '',
      name: r.ajil_uilchilgee ?? '',
      bagts: r.bagts ?? '',
      depth: n.depth,
      /* «Хэсэгт эзлэх» — ТТБ-ийн нүдтэй ижил (`FT ?? F`, 2026-11-23) */
      w: fr(v?.FT !== undefined ? v.FT : v?.F),
      p: fr(v?.G),
      budget: v?.E ?? null,
      outside: n.outside,
      inTotal: r.niit_tootsoh ?? null,
      ...(v?.noTotal ? { noTotal: true } : {}),
      /* Үе шатын мөр — Төслийн нийтэд ОРСОН хувь (`result.total`), ингэснээр Σ(G·S) = Төслийн нийт (2026-11-23, аудит) */
      act: fr(vt?.S), planG: fr(vt?.N), planGch: null, planGu: fr(vt?.P), planNw: fr(vt?.Q), planPw: fr(vt?.R),
      perfG: fr(vt?.T), perfGch: null, perfGu: fr(vt?.V), perfWk: fr(vt?.W),
      ctStart: v?.H ?? null, ctEnd: v?.I ?? null,
      exStart: ymd(v?.L), exEnd: ymd(v?.M),
      auto: live,
      how: live ? tr('Төсөл төлөвлөгөө биелэлт — системээс') : tr('Төсөл төлөвлөгөө биелэлт'),
      ...weekOf(n, vt?.S),
    });
  }
  return out;
}

/**
 * Бодсон мөрүүд → табын мөр ба тооцоо (0–100). 2026-10-15: `loadNegtgelFullRaw`-оос гаргав — засварын
 * загварыг (`TusulNegtgel`) ижил замаар зурна.
 */
export function negDisplay(use: ReadonlyArray<NegRaw & { auto?: boolean; how?: string; actPw?: number | null; gainWk?: number | null }>): { rows: NegtgelRow[]; calc: Map<number, NegtgelCalc> } {
  const pc = (v: number | null) => (v == null ? null : v * 100);
  const rows: NegtgelRow[] = [];
  const calc = new Map<number, NegtgelCalc>();
  for (const r of use) {
    rows.push({ oid: r.oid, code: r.code, name: r.name, depth: r.depth, ...(r.bagts ? { bagts: r.bagts } : {}) });
    const inProject = pc(r.p);
    const actPct = pc(r.act);
    calc.set(r.oid, {
      n: actPct == null ? 0 : 1,
      inSection: pc(r.w),
      inProject,
      planPct: pc(r.planG),
      actPct,
      /* 2026-11-27: «Төслийн нийтэд тооцохгүй» мөр (үр удамтайгаа) Төслийн нийтэд 0 оруулна — G×S биш */
      share: r.noTotal ? 0 : inProject != null && actPct != null ? (inProject * actPct) / 100 : null,
      perf: pc(r.perfG),
      planGch: pc(r.planGch),
      planGuits: pc(r.planGu),
      perfGch: pc(r.perfGch),
      perfGuits: pc(r.perfGu),
      auto: r.auto ?? false,
      outside: r.outside,
      inTotal: r.inTotal,
      noTotal: r.noTotal,
      budget: r.budget,
      planNextWk: pc(r.planNw),
      planPrevWk: pc(r.planPw),
      perfWk: pc(r.perfWk),
      actPrevWk: pc(r.actPw ?? null),
      gainWk: pc(r.gainWk ?? null),
      ctStart: r.ctStart ?? null,
      ctEnd: r.ctEnd ?? null,
      exStart: r.exStart ?? '',
      exEnd: r.exEnd ?? '',
      actStart: r.actStart ?? '',
      actEnd: r.actEnd ?? '',
      how: r.how ?? tr('Нэгтгэл гүйцэтгэл (Excel)'),
    });
  }
  return { rows, calc };
}

/**
 * НЭГТГЭЛ ГҮЙЦЭТГЭЛ — СИСТЕМЭЭС БОДОЖ харуулна, хүснэгтийг ч шинэчилнэ
 * (2026-09-25, `negtgelAuto.ts`-ийн толгойг үз).
 */
async function loadNegtgelFullRaw(): Promise<NegtgelFull> {
  try {
    const { loadProjectPlan } = await import('@/lib/projectPlanInputs');
    const plan = await loadProjectPlan();
    if (!plan.empty) {
      const use = negRowsFromPlan(plan);
      const { rows, calc } = negDisplay(use);
      const rv = plan.result.values.get(plan.tree.root);
      const root = {
        act: rv?.S ?? null, actPw: plan.prevWeek?.get(plan.tree.root) ?? null,
        planG: rv?.N ?? null, planGch: null, planGu: rv?.P ?? null, planNw: rv?.Q ?? null, planPw: rv?.R ?? null,
      };
      return { rows, calc, live: true, sync: null, failed: plan.failed, tree: 'excel', stored: use, src: null, source: 'plan', root };
    }
  } catch (e) {
    console.warn('[negtgel] «Төсөл төлөвлөгөө биелэлт» уншигдсангүй — 187-ийн тооцоогоор', e);
  }
  const A = await import('@/lib/negtgelAuto');
  const stored = await A.loadNegRaw();
  let calcRows: Awaited<ReturnType<typeof A.computeNegAuto>> | null = null;
  let sync: Promise<NegSyncState> | null = null;
  // 187 бүрэн уншигдсан ч 182-ын уналт арилахгүй: UI мэдэгдэнэ, нөөц үр дүн кэшлэгдэхгүй.
  const failed: string[] = [tr('Төсөл төлөвлөгөө биелэлт')];
  let src: NegSources | null = null;
  /* 2026-11-23: 187 нь ТТБ-ийн толь болсон (кодын мод) — Excel-ийн бүтцээр дахин бодох нь буруу; сүүлд толилсон утгаар харуулна */
  if (A.negTreeSource() === 'excel') try {
    src = await A.loadNegSources();
    failed.push(...(src.partial ?? []));
    calcRows = A.computeNegAuto(stored, src);
    sync = A.syncNegtgel();
  } catch (e) {
    console.warn('[negtgel] системийн эх уншигдсангүй — хүснэгтийн утгаар', e);
    failed.push(...(e instanceof A.NegSourceError ? e.failed : [tr('Системийн эх')]));
  }
  const use = calcRows ?? stored.map((r) => ({
    ...r, auto: false, how: A.negTreeSource() === 'excel' ? tr('Нэгтгэл гүйцэтгэл (Excel)') : tr('Төсөл төлөвлөгөө биелэлт — сүүлд хадгалсан'),
  }));
  const { rows, calc } = negDisplay(use);
  /* 2026-11-30 (аудит): нөөц горимд ч Төслийн нийт мөр = СҮҮЛД ТОЛИЛСОН ТТБ-ийн үндэс мөр (187-ийн «0» мөр, `negtgelMirror`) —
     урьд нь тэр мөр уншигдаад хаягдаж, 1-р түвшний мөрүүдийг дахин нэмдэг байсан тул «Төслийн нийтэд тооцохгүй» үе шат,
     тогтмол жингийн нийлбэр 100% биш үед хэвийн горимын тооноос зөрдөг байв */
  const root = !calcRows && A.negTreeSource() === 'code' ? mirroredRoot(A.negRootOf(stored)) : undefined;
  return { rows, calc, live: calcRows != null, sync, failed, tree: A.negTreeSource(), stored, src: calcRows ? src : null, source: 'negtgel', ...(root ? { root } : {}) };
}

/** 187-ийн толилсон «Төслийн нийт» мөр (0–1) → `NegtgelFull.root` (0–100); ганц, гүйцэтгэлтэй мөр байвал л. Цэвэр (тестлэгдэнэ) */
export function mirroredRoot(roots: readonly NegVals[] | undefined): NegtgelFull['root'] | undefined {
  if (roots?.length !== 1 || roots[0].act == null) return undefined;
  const r = roots[0];
  const pc = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v * 100);
  return { act: pc(r.act), actPw: null, planG: pc(r.planG), planGch: pc(r.planGch), planGu: pc(r.planGu), planNw: pc(r.planNw), planPw: pc(r.planPw) };
}

let fullP: Promise<NegtgelFull> | null = null;
let fullAt = 0;
register(() => { fullP = null; }, ['BAGTS_SHEET', 'HUVAARI_OBYEM', 'BUILDING', 'PARCEL_LEFT', 'TUSUL_NEGTGEL', 'CASHFLOW_NEW']);

export function dropNegtgelFull(): void {
  fullP = null;
}

/**
 * БҮРЭН үр дүн мөн эсэх — `loadNegtgelFull` ЗӨВХӨН үүнийг кэшлэнэ (2026-10-01, «хэрэглэгч:
 * бүгдийг зас»): системээс бодсон (`live`) ба хэсэгчлэн уншигдсан эхгүй (`failed` хоосон).
 */
export const negtgelComplete = (v: Pick<NegtgelFull, 'live' | 'failed'>): boolean => v.live && v.failed.length === 0;

export function loadNegtgelFull(): Promise<NegtgelFull> {
  if (!fullP || Date.now() - fullAt > 5 * 60_000) {
    fullAt = Date.now();
    const mine = loadNegtgelFullRaw();
    fullP = mine;
    mine.catch(() => { if (fullP === mine) fullP = null; });
    void mine.then((v) => { if (!negtgelComplete(v) && fullP === mine) fullP = null; }, () => {});
  }
  return fullP;
}

/**
 * ТӨСЛИЙН НИЙТ ГҮЙЦЭТГЭЛ = Σ (1-р түвшний төсөлд эзлэх × гүйцэтгэл) ÷ 100.
 */
export function negtgelProjectPct(
  rows: NegtgelRow[],
  calc: Map<number, NegtgelCalc>,
): number | null {
  let w = 0;
  let sum = 0;
  for (const r of rows) {
    if (r.depth !== 1) continue;
    const c = calc.get(r.oid);
    if (!c || c.inProject == null) continue;
    if (c.actPct == null) {
      if (c.inProject > 0) return null;
      continue;
    }
    w += c.inProject;
    sum += (c.inProject * c.actPct) / 100;
  }
  return w > 0 ? sum : null;
}

/**
 * Гүйцэтгэлд нөлөөлөх эх унасан уу — унасан хуудсын блокууд 0 мэт тооцогдож төслийн хувь БАГА гардаг (32.44 → 17.48);
 * Хуваарийн уналт (`schedule:…`) зөвхөн төлөвлөгөөт хувьд нөлөөлнө.
 */
export const negtgelActualFailed = (failed: readonly string[]): boolean => failed.some((x) => !x.startsWith('schedule'));

/** Төслийн нийт гүйцэтгэл — шууд ачаалж бодно (индикаторуудад). Эх унасан бол `null` — дутуу тоо харуулахгүй */
export async function loadNegtgelPct(): Promise<number | null> {
  const { rows, calc, failed, root } = await loadNegtgelFull();
  if (negtgelActualFailed(failed)) return null;
  /* 2026-11-17: «Төсөл төлөвлөгөө биелэлт»-ийн Төслийн нийт мөрийн S (унтраалга, тогтмол жин тооцсон) — нэг тоо.
     1-р түвшний нийлбэр (`negtgelProjectPct`) «Төслийн нийтэд тооцохгүй» мөрийг хасдаггүй тул зөрдөг байв */
  return root?.act ?? negtgelProjectPct(rows, calc);
}
