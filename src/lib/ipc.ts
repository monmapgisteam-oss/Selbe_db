/**
 * ХӨРӨНГӨ ОРУУЛАЛТЫН ГҮЙЦЭТГЭЛ — ХОЁР ТҮВШНИЙ ачаалагч ба цэвэр тооцоо.
 * Эх сурвалж: `HO_IPC` (`HO_guitsetgel_arcgis_csv/196`, амьдаар 52 мөр).
 */
import { HO_IPC, hoAmount, num, pkgKeyOf } from '@/lib/services';
import { queryFeatures } from '@/lib/query';
import { cached } from '@/lib/live';

export type Row = Record<string, unknown>;

const C = HO_IPC.contractFields;
const P = HO_IPC.payFields;

/* ─────────────────────────── АЧААЛАГЧ ─────────────────────────── */

/** Кэшийн ТТЛ — Finance.tsx-ийн `LIVE_TTL`-тэй ижил */
const HO_TTL = 60_000;

/**
 * 45 мөрийг БҮТНЭЭР татна.
 */
export const loadHoRows = cached(
  () => queryFeatures(HO_IPC.url, {
    outFields: ['*'],
    orderBy: `${HO_IPC.oid} ASC`,
  }) as Promise<Row[]>,
  HO_TTL,
  ['HO_IPC'],
);

/* ─────────────────────────── НИЙЛБЭР ─────────────────────────── */

/**
 * Мөрүүдийн төлбөрийн нийлбэр — БҮГД хоосон бол `null`, `0` БИШ.
 */
export function sumPaid(rows: readonly Row[]): number | null {
  let acc: number | null = null;
  for (const r of rows) {
    const v = hoAmount(r);
    if (v == null) continue;
    acc = (acc ?? 0) + v;
  }
  return acc;
}

/** Тухайн ТӨРЛИЙН (урьдчилгаа/гүйцэтгэл) төлбөрийн нийлбэр */
export function sumPaidByKind(rows: readonly Row[], kind: string): number | null {
  return sumPaid(rows.filter((r) => r[P.kind] === kind));
}

/* ─────────────────────── ГЭРЭЭНИЙ ТҮВШИН ─────────────────────── */

/**
 * НЭГ ГЭРЭЭ — 45 төлбөрийн мөрөөс нурааж хураасан 22-ийн нэг.
 */
export type HoContract = {
  /** `geree_kod` «Багц-1». Кодгүй мөрд `''` (амьдаар ХО-0045 нэг ширхэг; 2026-10-21: кодгүй мөр БҮР тусдаа гэрээ) */
  code: string;
  /** `pkgKeyOf(bagts)` — багц↔гэрээ холбоосын түлхүүр. ДИАПАЗОН мөрд `''` */
  key: string;
  /**
   * 2026-11-30 (засвар): мөрүүдийн ЖИНХЭНЭ `geree_kod`. Ердийн гэрээнд `code`-той ижил. Холимог кодоос салгасан зургийн
   * гэрээнд `code` = '' (IPC-ийн урсгал · 238-ийн баримт кодоор барилгын гэрээнд харьяалагдана) боловч энд код нь хэвээр —
   * «код бүртгэгдээгүй» гэж тоолох · харуулахад ҮҮНИЙГ (`hoCodeOf`) хэрэглэнэ. Үнэхээр кодгүй гэрээнд ''.
   */
  srcCode: string;
  /** Холимог кодоос салгасан зургийн (ТЭЗҮ · судалгаа) гэрээ — `code` = '', `srcCode` = жинхэнэ код */
  designSplit: boolean;
  /** Гэрээ бүхлээрээ цуцлагдсан — нийт дүнд орохгүй */
  cancelled: boolean;
  /** `bagts` түүхий утга — ХАРАГДАХ нэр */
  pkg: string;
  project: string;
  contractor: string;
  workType: string;
  contractNo: string;
  /** Нийт төсөвт өртөг /Захирамж/ — ГЭРЭЭНД НЭГ УДАА */
  budgetTotal: number | null;
  /** Гэрээ байгуулагдсан төсөв — ГЭРЭЭНД НЭГ УДАА */
  contractTotal: number | null;
  saving: number | null;
  /** Тухайн гэрээний төлбөрийн мөрүүд, OID дарааллаар */
  pays: Row[];
  /** Σ `dun`, `tulult_turul` = урьдчилгаа */
  advanceTotal: number | null;
  /** Σ `dun`, `tulult_turul` = гүйцэтгэл */
  workTotal: number | null;
  /** Σ `dun` БҮХ төлбөр — «ОЛГОСОН» (хэрэглэгчийн шийдвэр: урьдчилгаа ОРНО) */
  paidTotal: number | null;
  /** `paidTotal / contractTotal` × 100 — 0–100. `pct` 100-аар үржүүлдэггүй */
  paidPct: number | null;
};

const str = (v: unknown): string => (v == null ? '' : String(v));

/** Утга «байгаа» эсэх — `null`, `undefined`, хоосон мөр гурав нь БАЙХГҮЙ. */
const has = (v: unknown): boolean => v != null && v !== '';

/**
 * НЭГ ГЭРЭЭНИЙ бүх мөрөөс тухайн гэрээний талбарын утгыг сонгоно.
 */
function pickField(pays: readonly Row[], field: string, warn: boolean): unknown {
  let out: unknown = null;
  let found = false;
  for (const r of pays) {
    const v = r[field];
    if (!has(v)) continue;
    if (!found) { out = v; found = true; continue; }
    if (warn && v !== out) {
      console.warn(
        `[ipc.groupHo] «${str(r[C.code])}» гэрээний «${field}» талбарт ХОЁР өөр утга: `
        + `${JSON.stringify(out)} ба ${JSON.stringify(v)}. Эхнийхийг авав — AGOL дээр залруул.`,
      );
    }
  }
  return out;
}

/**
 * Мөрүүдийг ГЭРЭЭ болгон нурааж хураана.
 */
/** Кодгүй бүлгийн дотоод түлхүүрийн угтвар — `geree_kod`-д хэзээ ч гарахгүй тэмдэгт */
const NO_CODE_KEY = '\u0000';
/** Холимог кодоос салгасан зургийн гэрээний түлхүүрийн угтвар — араас нь жинхэнэ `geree_kod` */
const DESIGN_KEY = `${NO_CODE_KEY}d:`;

/**
 * ГЭРЭЭ ЦУЦЛАГДСАН УУ — гараар оруулсан (AUTO биш) мөрүүд бүгд «Цуцлагдсан». AUTO мөр нь гэрээг сэргээхгүй.
 * Зөвхөн AUTO мөртэй бол тэдгээрээр шийднэ.
 */
export function contractCancelled(pays: readonly Row[]): boolean {
  const heads = pays.filter((r) => !str(r[P.id]).startsWith('AUTO|'));
  const set = heads.length ? heads : pays;
  return set.length > 0 && set.every((r) => str(r[HO_IPC.status.field]).trim() === HO_IPC.status.cancelled);
}

/** Ажлын төрөл ТЭЗҮ · судалгааных уу — `hoSync/compute.phasesOf`-той нэг дүрэм (тэндээс импортлохгүй: тойрог хамаарал) */
const isDesignType = (v: unknown): boolean => /тэзү|судалгаа/i.test(str(v));

/**
 * IPC-ИЙН БАРИМТЫН МӨР (2026-11-30, засвар) — батлагдсан IPC-ийн төлбөрийн мөр (`PAY|код|дугаар`, `ipcDocTable.PAY_PREFIX`) ба
 * хуучин IPC баримт (`IPC|код|дугаар`, `ipcFlow.DOC_PREFIX`). Холимог кодоос салгасан зургийн гэрээ IPC баримт эзэмшдэггүй
 * (`code` = ''), тиймээс ийм мөр `ajliin_turul`-аас үл хамааран БАРИЛГЫН гэрээнийх: хуучин `headOf` зургийн толгой мөрөөс
 * «ТЭЗҮ,Судалгаа» хуулсан `PAY|…` мөр зургийн гэрээнд бүлэглэгдэж, барилгын картаас төлбөр алга болж, `approveDoc` дахин
 * оролдлогод бичигдсэн мөрөө олохгүй хоёр дахь төлбөр бичих эрсдэлтэй байв. Угтварыг энд давтсан — тэр модулиуд энэ файлыг
 * импортолдог (тойрог хамаарал); `hoSync/compute.isIpcDocRow`-той НЭГ дүрэм.
 */
export const isIpcDocRow = (r: Row): boolean => /^(PAY|IPC)\|/.test(str(r[P.id]));
/** Мөр ЗУРГИЙН гэрээнийх үү — ажлын төрөл зургийнх БА IPC-ийн баримтын мөр биш */
const isDesignRow = (r: Row): boolean => !isIpcDocRow(r) && isDesignType(r[C.workType]);

/**
 * Гэрээний БҮРТГЭГДСЭН код — харуулах · «кодгүй гэрээ» тоолоход. Холимог кодоос салгасан зургийн гэрээ кодтой (`srcCode`),
 * «кодгүй» биш. `srcCode`-гүй (гараар угсарсан) объектод `code`.
 */
export const hoCodeOf = (c: Pick<HoContract, 'code'> & { srcCode?: string }): string => c.code || c.srcCode || '';

/**
 * Нэг `geree_kod`-оор сервероос ШИНЭЭР уншсан мөрүүдээс (`fresh`) КАРТЫН гэрээнийхийг л үлдээнэ — `groupHo`-той НЭГ хуваалт
 * (2026-11-30, засвар). Код холимог бол барилгын карт (`pays`-д зургийн биш мөр бий) зургийн мөрүүдийг авахгүй, зургийн
 * карт (бүх мөр нь зургийн төрөл) зөвхөн зургийнхыг авна. Холимог биш кодонд `fresh` хэвээр.
 * Урьд нь дэлгэцийн шалгалт картын мөрөөр, бичилт кодын БҮХ мөрөөр явж: зургийн гэрээний олголт барилгын гэрээг цуцлуулахгүй,
 * эсвэл цуцлалт зургийн гэрээг хамт «Цуцлагдсан» болгодог байв.
 */
export function sameContractRows(fresh: readonly Row[], pays: readonly Row[]): readonly Row[] {
  const kinds = new Set<boolean>();
  for (const r of fresh) {
    const wt = str(r[C.workType]).trim();
    if (wt && !isIpcDocRow(r)) kinds.add(isDesignType(wt));
  }
  if (kinds.size < 2) return fresh;
  /* `PAY|…` · `IPC|…` мөр үргэлж барилгын тал (`isDesignRow`) */
  const design = pays.length > 0 && pays.every(isDesignRow);
  return fresh.filter((r) => isDesignRow(r) === design);
}

export function groupHo(rows: readonly Row[]): HoContract[] {
  /* 2026-11-30 (аудит): синк (`hoSync/compute.contractKeyer`) нэг кодонд зургийн ба барилгын ажлын төрөл ХОЛИЛДСОН бол зургийн
     мөрүүдийг тусдаа гэрээ гэж үзээд өөр гэрээт дүн · дугаар · гүйцэтгэгч бичдэг (ХО-0075…0081, ХО-0380…0384). Энд зөвхөн
     кодоор бүлэглэдэг байсан тул нэг карт дээр эхний мөрийн гэрээт дүн гарч, нөгөө гэрээний дүн нийлбэрээс алга болдог байв.
     Одоо ижил дүрэм: холимог кодын зургийн мөрүүд тусдаа гэрээ; төрөлгүй мөр (AUTO гүйцэтгэл) барилгынхтай.
     Салгасан зургийн гэрээний `code` = '' (IPC үүсгэх · цуцлах · 238-ийн баримт кодоор барилгын гэрээнийх), жинхэнэ код нь
     `srcCode`-д — «код бүртгэгдээгүй» БИШ.
     2026-11-30 (засвар): `PAY|…` · `IPC|…` мөр (`isIpcDocRow`) төрлийг шийдэхэд орохгүй, хэзээ ч салгагдахгүй — барилгын гэрээнд. */
  const kinds = new Map<string, Set<boolean>>();
  for (const r of rows) {
    const code = str(r[C.code]).trim();
    const wt = str(r[C.workType]).trim();
    if (!code || !wt || isIpcDocRow(r)) continue;
    const k = kinds.get(code) ?? new Set<boolean>();
    k.add(isDesignType(wt));
    kinds.set(code, k);
  }
  const byCode = new Map<string, Row[]>();
  rows.forEach((r, i) => {
    const code = str(r[C.code]).trim();
    const cno = code ? '' : str(r[C.contractNo]).trim();
    const split = !!code && (kinds.get(code)?.size ?? 0) > 1 && isDesignRow(r);
    const key = split
      ? `${DESIGN_KEY}${code}`
      : code || (cno ? `${NO_CODE_KEY}n:${cno}` : `${NO_CODE_KEY}${num(r[HO_IPC.oid]) ?? `i${i}`}`);
    const g = byCode.get(key);
    if (g) g.push(r); else byCode.set(key, [r]);
  });

  const out: HoContract[] = [];
  for (const [key, pays] of byCode) {
    const code = key.startsWith(NO_CODE_KEY) ? '' : key;
    const designSplit = key.startsWith(DESIGN_KEY);
    const pick = (f: string, warn = true) => pickField(pays, f, warn);
    const pkg = pick(C.pkg, false);
    /* Цуцлагдсан гэрээ нийт дүнд орохгүй — мөрүүд нь карт дээр харагдсаар */
    const cancelled = contractCancelled(pays);
    const budgetTotal = cancelled ? null : num(pick(C.budgetTotal));
    const contractTotal = cancelled ? null : num(pick(C.contractTotal));
    const paidTotal = sumPaid(pays);
    out.push({
      code,
      srcCode: designSplit ? key.slice(DESIGN_KEY.length) : code,
      designSplit,
      cancelled,
      key: pkgKeyOf(pkg),
      pkg: str(pkg),
      project: str(pick(C.project)),
      contractor: str(pick(C.contractor)),
      /* 2026-11-30 (засвар): ажлын төрөл гэрээний мөрөөс — `PAY|…` · `IPC|…` мөр хуучин (зургийн) төрөл тээж болно; зөвхөн тэд л бол тэднээс */
      workType: str(pickField(pays.filter((r) => !isIpcDocRow(r)), C.workType, true) ?? pick(C.workType, false)),
      contractNo: str(pick(C.contractNo)),
      budgetTotal,
      contractTotal,
      saving: budgetTotal == null || contractTotal == null
        ? null
        : budgetTotal - contractTotal,
      pays,
      advanceTotal: sumPaidByKind(pays, HO_IPC.kinds.advance),
      workTotal: sumPaidByKind(pays, HO_IPC.kinds.work),
      paidTotal,
      paidPct: paidTotal == null || contractTotal == null || contractTotal === 0
        ? null
        : (paidTotal / contractTotal) * 100,
    });
  }
  return out;
}

/* ─────────────────────── БАГЦААР ЗАДЛАХ ─────────────────────── */

/**
 * БАГЦЫН ТҮЛХҮҮР → олгосон нийт ₮.
 */
export function paidByPkg(rows: readonly Row[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = hoAmount(r);
    if (v == null) continue;
    const k = pkgKeyOf(r[C.pkg]);
    if (!k) continue;
    m.set(k, (m.get(k) ?? 0) + v);
  }
  return m;
}

/**
 * Багцад ХОЛБОГДООГҮЙ төлбөрийн мөрүүд — диапазон/хоосон `bagts`.
 */
export function unlinkedPays(rows: readonly Row[]): Row[] {
  return rows.filter((r) => hoAmount(r) != null && !pkgKeyOf(r[C.pkg]));
}

/* ─────────────────────── СУУРЬ ХЭМЖИЛТ ─────────────────────── */

export type HoTotals = {
  /** Гэрээний тоо (dedup хийсэн) */
  contracts: number;
  /**
   * Төлбөрийн тоо — ЗӨВХӨН `dun`-тай мөр (`ipcTable.payCount`-тай нэг дүрэм).
   */
  pays: number;
  /** Σ `tosov_niit` — ГЭРЭЭ БҮРД НЭГ УДАА */
  budget: number | null;
  /** Σ `gereet_tosov_niit` — ГЭРЭЭ БҮРД НЭГ УДАА */
  contract: number | null;
  /** Σ (төсөв − гэрээт) — БОДОГДСОН */
  saving: number | null;
  /** Σ `dun` БҮХ төлбөр — «олгосон нийт» */
  paid: number | null;
  advance: number | null;
  work: number | null;
  /**
   * (гэрээт дүн тодорхой гэрээнүүдийн олголт) / `contract` × 100 — 0–100.
   */
  paidPct: number | null;
};

/**
 * Төслийн НИЙТ хэмжилт.
 */
export function hoTotals(rows: readonly Row[]): HoTotals {
  const cs = groupHo(rows);
  const acc = (pick: (c: HoContract) => number | null): number | null => {
    let a: number | null = null;
    for (const c of cs) { const v = pick(c); if (v != null) a = (a ?? 0) + v; }
    return a;
  };
  const contract = acc((c) => c.contractTotal);
  const paid = sumPaid(rows);
  const paidC = acc((c) => (c.contractTotal != null ? c.paidTotal : null));
  return {
    contracts: cs.filter((c) => !c.cancelled).length,
    pays: rows.filter((r) => hoAmount(r) != null).length,
    budget: acc((c) => c.budgetTotal),
    contract,
    saving: acc((c) => c.saving),
    paid,
    advance: sumPaidByKind(rows, HO_IPC.kinds.advance),
    work: sumPaidByKind(rows, HO_IPC.kinds.work),
    paidPct: paidC == null || contract == null || contract === 0
      ? null
      : (paidC / contract) * 100,
  };
}

/* ─────────────────────── IPC ДУГААРЫН ЦУВАА ─────────────────────── */

/**
 * Гэрээний IPC дугаарууд — ӨСӨХ дарааллаар, давхардалгүй.
 */
export function ipcNumbers(pays: readonly Row[]): number[] {
  const s = new Set<number>();
  for (const r of pays) {
    const n = num(r[P.ipcNo]);
    if (n != null) s.add(n);
  }
  return [...s].sort((a, b) => a - b);
}

/**
 * IPC дугаар 1-ээс эхэлж ЦООРХОЙГҮЙ үргэлжилж байна уу?
 */
export function ipcSeqOk(pays: readonly Row[]): boolean {
  const ns = ipcNumbers(pays);
  return ns.every((n, i) => n === i + 1);
}

/** Дугаарын цоорхой — «1,2,4» → `[3]`. Цоорхойгүй бол хоосон массив. */
export function ipcGaps(pays: readonly Row[]): number[] {
  const ns = ipcNumbers(pays);
  if (!ns.length) return [];
  const have = new Set(ns);
  const gaps: number[] = [];
  for (let i = 1; i <= ns[ns.length - 1]; i++) if (!have.has(i)) gaps.push(i);
  return gaps;
}
