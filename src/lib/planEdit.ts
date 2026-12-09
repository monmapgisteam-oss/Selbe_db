/**
 * «ТӨСӨЛ ТӨЛӨВЛӨГӨӨ БИЕЛЭЛТ» — ГАРААР ОРУУЛАХ УТГА, МӨР НЭМЭХ/УСТГАХ (2026-10-30).
 */
import { t as tr } from './i18nCore';
import { applyAll } from './tableWrite';
import { queryFeatures } from './query';
import { hasCap, type CapKey } from './caps';
import { currentUser } from './who';
import { invalidate } from './dataBus';
import { CASHFLOW_NEW, canonPkg, pkgKeyOf } from './services';
import { STORED_WEIGHT, isAddedWork, isSplitParent, registerLockWhy, tenderLockWhy, ubToday, type PhaseKind, type PlanNode, type PlanStoredRow, type PlanTree } from './projectPlan';

const F = CASHFLOW_NEW.fields;
const DAY = 86_400_000;

/** Гүйцэтгэлийг хүн оруулдаг үе шатууд */
export const MANUAL_PHASES: ReadonlySet<PhaseKind> = new Set<PhaseKind>([
  'tezu', 'zurag', 'tosov', 'zovshoorol', 'songon', 'huleelgeh', 'zugshruulelt',
]);

/** Засагдах утга — `PlanStoredRow`-ийн түлхүүр, хүснэгтийн талбар, төрөл */
export type PlanEditKey = 'budget'
  | 'pct' | 'contractDate' | 'orderDate' | 'orderNo' | 'handoverDate';
export const PLAN_EDIT: Record<PlanEditKey, { key: keyof PlanStoredRow; field: string; kind: 'pct' | 'date' | 'text' | 'money' }> = {
  /* 2026-11-03 (хэрэглэгч): урьдчилсан төсөвт өртөг ба 4 эх үүсвэр засагдана — эцэг мөр хүүхдүүдээс нийлж бодогдоно */
  budget: { key: 'ho_dun_geree', field: F.budget, kind: 'money' },
  pct: { key: 'guitsetgel_huvi', field: F.progressPct, kind: 'pct' },
  contractDate: { key: 'geree_ognoo', field: F.contractDate, kind: 'date' },
  orderDate: { key: 'zahiramj_ognoo', field: F.orderDate, kind: 'date' },
  orderNo: { key: 'zahiramj_dugaar', field: F.orderNo, kind: 'text' },
  handoverDate: { key: 'ashiglalt_ognoo', field: F.handoverDate, kind: 'date' },
};
export const PLAN_EDIT_KEYS = Object.keys(PLAN_EDIT) as PlanEditKey[];

/** Зургийн бүртгэлээс үүсгэсэн мөр (ба тэдгээрийн эцэг) — ТТБ-д гараар засахгүй, нэмэхгүй, устгахгүй */
const ZREG = (): string => tr('Зургийн бүртгэлээс бичигдэнэ — «Зургийн бүртгэл» хуудсанд засна');
const oidOf = (n: PlanNode): number | null => {
  const v = n.row?.objectid;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Засах боломжгүй шалтгаан; `null` = засаж болно */
export function editWhy(n: PlanNode, k: PlanEditKey, today: number = ubToday()): string | null {
  if (n.row?.registry) return ZREG();
  if (oidOf(n) == null) return tr('Мөр хүснэгтэд хадгалагдаагүй');
  if (PLAN_EDIT[k].kind === 'money') {
    if (n.row?.landComp) return tr('Нэгж талбаруудын нөхөх олговрын нийлбэрээс бодогдоно — «Газар чөлөөлөлт» өгөгдөлд засна');
    /* 2026-11-03: нэмсэн ажлын мөнгө — эцгийн төсвөөс жингээр оноогдоно (энд бичвэл бүлгийн жингийн дүрэм эвдэрнэ) */
    if (isAddedWork(n)) return tr('Эцэг мөрийн төсвөөс жингээр оноогдоно — «ТЭЗҮ · Ажлын зураг төсөл» хуудсанд хувь эсвэл дүнгээр өөрчилнө');
    const key = PLAN_EDIT[k].key;
    /* 2026-11-04: багцын гэрээний дүн энэ мөрөнд засагдана, дэд мөрүүд нь хувиар дагана, IPC автоматаар шинэчлэгдэнэ */
    if (k === 'budget' && isSplitParent(n)) return null;
    if (k === 'budget' && n.parent && isSplitParent(n.parent)) return tr('Багцын гэрээний дүнгээс хувиар бодогдоно');
    /* 2026-11-16 (хэрэглэгч): 4 эх үүсвэр ДЭЭД мөрөнд бичигдэнэ — доод мөр утгатай ч засагдана (дээш нийлүүлэхгүй) */
    if (k !== 'budget') return null;
    /* Доод мөрүүдэд мөнгөн дүн бичигдсэн бол энэ мөрийн мөнгөн дүн нийлбэр — засагдахгүй */
    const below = (x: PlanNode): boolean => x.children.some((c) => !c.outside && (c.row?.[key] != null || below(c)));
    return below(n) ? tr('Дэд мөрүүдээс бодогдоно') : null;
  }
  if (k !== 'pct') return null;
  if (!MANUAL_PHASES.has(n.phase)) return tr('Энэ үе шатын гүйцэтгэл системээс бодогдоно');
  /* 2026-11-30 (аудит): бүртгэлээр дарагддаг мөр («Зөвшөөрөл» бүртгэлд мөртэй багцын зөвшөөрлийн мөр, «Зургийн бүртгэл»-д
     зурагтай багцын зураг төслийн навч) — оруулсан хувь тооцоонд орохгүй, синкээр дарагддаг тул засахгүй */
  const reg = registerLockWhy(n);
  if (reg) return reg;
  if (n.children.length) return tr('Дэд мөрүүдээс бодогдоно');
  return tenderLockWhy(n, today);
}

/**
 * ИМПОРТЫН ХИЛ — импортын мөрүүд нэг багцаар (ижил агшинд) үүссэн: хамгийн эрт `created_date` + 1 өдөр.
 * Түүнээс хойш үүссэн мөр = гараар нэмсэн. Агшин алга бол `null` (устгах боломжгүй).
 */
export function importCutoff(rows: readonly PlanStoredRow[]): number | null {
  let lo = Infinity;
  for (const r of rows) if (typeof r.created_date === 'number' && r.created_date < lo) lo = r.created_date;
  return Number.isFinite(lo) ? lo + DAY : null;
}
export const isManualRow = (r: PlanStoredRow | null | undefined, cutoff: number | null): boolean =>
  !!r && cutoff != null && typeof r.created_date === 'number' && r.created_date > cutoff;

/**
 * ДАВХАРДСАН Д/Д-ТАЙ ЭЦЭГ — шинэ мөр ЗӨВ эцэгтээ залгагдах эсэх. `buildTree` олон нэр дэвшигчээс түвшин (`tuvshin`)
 * нэгээр бага, ӨМНӨХ мөрүүдээс хамгийн сүүлийнхийг сонгодог; Д/Д давхардсан үед мөрүүд `objectid`-оор эрэмбэлэгдэх
 * тул шинэ мөр (хамгийн их `objectid`) ижил кодтой мөрүүдээс хамгийн их `objectid`-тайд залгагдана.
 * Тэр нь энэ мөр биш бол нэмэх боломжгүй.
 */
function dupBlocked(tree: PlanTree, n: PlanNode): boolean {
  const tv = n.row?.tuvshin;
  const same = tree.nodes.filter((x) => x.code === n.code && (typeof tv !== 'number' || x.row?.tuvshin === tv));
  if (same.length < 2) return false;
  const top = same.reduce((a, b) => ((b.row?.objectid ?? -1) > (a.row?.objectid ?? -1) ? b : a));
  return top !== n;
}

/** Дэд мөр нэмэх боломжгүй шалтгаан; `null` = болно */
export function addWhy(tree: PlanTree, n: PlanNode): string | null {
  if (n.row?.registry || n.children.some((c) => c.row?.registry)) return ZREG();
  if (oidOf(n) == null) return tr('Мөр хүснэгтэд хадгалагдаагүй');
  if (!MANUAL_PHASES.has(n.phase)) return tr('Энэ үе шатад мөр нэмэхгүй — утга нь системээс бодогдоно');
  if (dupBlocked(tree, n)) return tr('Д/Д давхардсан мөрийн доор нэмэх боломжгүй ({0})', n.code);
  return null;
}

/** Устгах боломжгүй шалтгаан; `null` = болно */
export function deleteWhy(n: PlanNode, cutoff: number | null): string | null {
  if (n.row?.registry || n.children.some((c) => c.row?.registry)) return ZREG();
  if (oidOf(n) == null) return tr('Мөр хүснэгтэд хадгалагдаагүй');
  if (n.row?.cashflow_id != null) return tr('Сарын мөнгөтэй мөрийг устгахгүй');
  if (n.children.length) return tr('Дэд мөртэй мөрийг устгахгүй');
  if (!isManualRow(n.row, cutoff)) return tr('Зөвхөн гараар нэмсэн мөрийг устгана');
  return null;
}

/** Шинэ бүлэг эсэх — дэд мөргүй мөрийн доор (жин оруулна, нийлбэр 100%) */
export const isNewGroup = (n: PlanNode): boolean => n.children.length === 0;

/** Дараагийн Д/Д — `эцэг.N`, бүх мөрийн дундаас хамгийн их N + 1 (давхардахгүй) */
export function nextCodes(tree: PlanTree, parent: PlanNode, count: number, taken: readonly string[] = []): string[] {
  const pre = `${parent.code}.`;
  let max = 0;
  /* `taken` — хүснэгтээс САЯ уншсан Д/Д (2026-11-23, аудит): санах ойн мод хуучирсан байж болно */
  for (const code of [...tree.nodes.map((x) => x.code), ...taken]) {
    if (!code.startsWith(pre)) continue;
    const rest = code.slice(pre.length);
    if (/^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return Array.from({ length: count }, (_, i) => `${pre}${max + 1 + i}`);
}

/** Шинэ мөрийн оролт — жин ба хувь 0–100 */
export type NewPlanRow = { name: string; weight: number | null; pct: number | null };

const SUM_EPS = 0.01;

/** Оролтын алдаа; `null` = зөв */
export function newRowsWhy(parent: PlanNode, items: readonly NewPlanRow[]): string | null {
  if (!items.length) return tr('Нэмэх мөр алга');
  if (items.some((x) => !x.name.trim())) return tr('Ажлын нэр хоосон байна');
  if (items.some((x) => x.pct != null && (!Number.isFinite(x.pct) || x.pct < 0 || x.pct > 100))) {
    return tr('Гүйцэтгэлийн хувь 0–100 хооронд байх ёстой');
  }
  if (!isNewGroup(parent)) return null;
  if (items.some((x) => x.weight == null || !Number.isFinite(x.weight) || x.weight < 0)) {
    return tr('Мөр бүрийн жинг оруулна уу');
  }
  const sum = items.reduce((s, x) => s + (x.weight ?? 0), 0);
  if (Math.abs(sum - 100) > SUM_EPS) return tr('Жингийн нийлбэр 100% байх ёстой (одоо {0}%)', (Math.round(sum * 100) / 100).toFixed(2));
  return null;
}

/** Хүснэгтэд нэмэх атрибутууд (цэвэр) */
export function newRowAttrs(tree: PlanTree, parent: PlanNode, items: readonly NewPlanRow[], taken: readonly string[] = []): Record<string, unknown>[] {
  const codes = nextCodes(tree, parent, items.length, taken);
  const r = parent.row!;
  const lvl = typeof r.tuvshin === 'number' ? r.tuvshin + 1 : parent.depth;
  const group = isNewGroup(parent);
  return items.map((x, i) => ({
    [F.ddKod]: codes[i],
    [F.parentKod]: parent.code,
    [F.level]: lvl,
    [F.phase]: r.uy_shat ?? null,
    [F.pkg]: canonPkg(r.bagts ?? parent.pkg ?? null),
    [F.detail]: x.name.trim(),
    /* Хадгалсан жин 0–1 (`projectPlan.STORED_WEIGHT`). 2026-11-27: жин оруулаагүй (байгаа мөрүүдийн дунд) мөр — null (тогтмол
       0 биш; ах дүүгийн үлдэгдлийг дүрмээр хуваана). Урьд нь 0 бичдэг тул гараар тавьсан 0% жин болдог байв */
    [F.wSection]: group && x.weight != null ? x.weight / 100 : null,
    [F.progressPct]: x.pct,
  }));
}

/* ══════════════════ Шүүлт ══════════════════ */

/** Багцын сонголт — `pkgKeyOf`-оор нэгтгэсэн, анх таарсан бичиглэлээр */
export function pkgOptions(tree: PlanTree): { key: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const n of tree.nodes) {
    const raw = String(n.row?.bagts ?? '').trim();
    if (!raw) continue;
    const k = pkgKeyOf(raw);
    if (k && !seen.has(k)) seen.set(k, raw);
  }
  return [...seen].map(([key, label]) => ({ key, label }));
}

/** Хоосон/утгатай шүүлт */
export type FillFilter = 'all' | 'empty' | 'filled';

/** Утга хоосон эсэх — гүйцэтгэлд 0 ч «бөглөөгүй» */
export function isEmptyVal(k: PlanEditKey, v: unknown): boolean {
  if (v == null || String(v).trim() === '') return true;
  return k === 'pct' && Number(v) === 0;
}

export type PlanFilter = { pkg: string; name: string; fill: Partial<Record<PlanEditKey, FillFilter>> };
export const NO_FILTER: PlanFilter = { pkg: '', name: '', fill: {} };
export const filterActive = (f: PlanFilter): boolean =>
  !!f.pkg || !!f.name.trim() || Object.values(f.fill).some((x) => x && x !== 'all');

/**
 * Шүүлтэд тохирох мөрүүд + тэдгээрийн ӨВӨГ (бүтэц алдагдахгүй). Утгын шүүлт тухайн утгыг ЗАСАЖ болох мөрд л тохирно.
 */
export function filterPlan(tree: PlanTree, f: PlanFilter): Set<PlanNode> {
  const needle = f.name.trim().toLowerCase();
  const fills = (Object.entries(f.fill) as [PlanEditKey, FillFilter][]).filter(([, v]) => v !== 'all');
  const keep = new Set<PlanNode>();
  for (const n of tree.nodes) {
    if (f.pkg && pkgKeyOf(n.pkg ?? '') !== f.pkg) continue;
    if (needle && !String(n.row?.ajil_uilchilgee ?? '').toLowerCase().includes(needle) && !n.code.includes(needle)) continue;
    let ok = true;
    for (const [k, v] of fills) {
      if (editWhy(n, k) != null) { ok = false; break; }
      const empty = isEmptyVal(k, n.row?.[PLAN_EDIT[k].key]);
      if ((v === 'empty') !== empty) { ok = false; break; }
    }
    if (!ok) continue;
    for (let x: PlanNode | null = n; x && x.row; x = x.parent) keep.add(x);
  }
  return keep;
}

/* ══════════════════ Хүснэгтэд бичих ══════════════════ */

const write = async (edit: Parameters<typeof applyAll>[2], cap: CapKey = 'finEdit') => {
  const r = await applyAll(CASHFLOW_NEW.url, CASHFLOW_NEW.oid, edit, { cap });
  invalidate('CASHFLOW_NEW');
  return r;
};

/** 2026-11-24: 4 унтраалга — тусдаа «ТТБ-ийн 4 унтраалга» эрх (`ttbSwitch`), эсвэл хуучнаараа `finEdit` */
export const switchCap = (): CapKey => (hasCap(currentUser(), 'ttbSwitch') ? 'ttbSwitch' : 'finEdit');
export const canSwitch = (user: string | null | undefined): boolean => hasCap(user, 'ttbSwitch') || hasCap(user, 'finEdit');

/**
 * «Төслийн нийтэд тооцох» (2026-11-16, хэрэглэгч) — 1 Тооцно · 0 Тооцохгүй. Зөвхөн Төслийн нийт гүйцэтгэлийн хувьд
 * нөлөөлнө (`computePlan`); бусад бодолт хэвээр.
 */
export function saveInTotal(oid: number, v: 0 | 1) {
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oid, [F.inTotal]: v }] }, switchCap());
}

/**
 * «Дээд мөрийн гүйцэтгэлд тооцох» (2026-11-17, хэрэглэгч; нэр 2026-11-23) — 1 Тооцно · 0 Тооцохгүй.
 * 2026-11-30 (аудит, тайлбарыг кодтой тааруулав): 2026-11-24-өөс энэ унтраалга зөвхөн БАГЦЫН ГҮЙЦЭТГЭЛИЙГ тодорхойлно
 * (`projectPlan.packageProgress`) — модны (бүлэг · үе шат · Төслийн нийт) нийлбэр, жинд НӨЛӨӨЛӨХГҮЙ (`projectPlan.computePlan`).
 */
export function saveInPhase(oid: number, v: 0 | 1) {
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oid, [F.inPhase]: v }] }, switchCap());
}

/** «Мөнгөний нийлбэрт тооцох» (2026-11-19, хэрэглэгч) — 1 Тооцно · 0 Тооцохгүй */
export function saveInMoney(oid: number, v: 0 | 1) {
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oid, [F.inMoney]: v }] }, switchCap());
}

/** «Хугацааны нийтэд тооцох» (2026-11-19, хэрэглэгч) — 1 Тооцно · 0 Тооцохгүй */
export function saveInTime(oid: number, v: 0 | 1) {
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oid, [F.inTime]: v }] }, switchCap());
}

/**
 * ТОГТМОЛ ЖИНГИЙН НИЙЛБЭР (2026-11-27, цэвэр) — `pct` (0–100) тавихад ах дүүгийн гараар тавьсан жингийн нийлбэр 100%-аас
 * хэтрэх бол шалтгаан, эс бөгөөс null. Ах дүү — `projectPlan.budgetShare`-ийн тогтмол жингийн дүрмээр (тооцоонд орох, үе шатнаас
 * доош бүртгэлийн мөр биш). Нийлбэр аль хэдийн 100%-аас их бол бууруулахыг зөвшөөрнө (зөвхөн өсгөхийг хориглоно).
 * @param skipped 2026-11-27 (аудит): тооцооноос хасагдсан мөр (`computePlan`-ийн `skip` — бөглөх хуудасгүй бэлтгэл ажил,
 *   `noProgress`) — `budgetShare`-ийн `counted`-тэй ижил, хадгалсан жин нь нийлбэрт орохгүй. Урьд нь тоологдож зөв жинг
 *   татгалздаг байв (60% хасагдсан + 40% → 80% тавихад «140%»). Дуудагч `PlanResult.values.get(c)?.skip`-ийг өгнө.
 */
export function phaseWeightWhy(n: PlanNode, pct: number | null, skipped?: (c: PlanNode) => boolean): string | null {
  const p = n.parent;
  if (pct == null || !p || skipped?.(n)) return null;
  const top = p.parent == null;
  const w = (c: PlanNode): number | null => {
    if (c.outside || skipped?.(c) || (c.row?.registry && !top)) return null;
    const v = c.row?.heseg_ezleh_huvi;
    return typeof v === 'number' && Number.isFinite(v) ? v / STORED_WEIGHT : null;
  };
  let others = 0;
  for (const c of p.children) if (c !== n) others += w(c) ?? 0;
  const next = others + pct / 100;
  const was = others + (w(n) ?? 0);
  if (next <= 1 + 1e-9 || next <= was + 1e-9) return null;
  const r2 = (x: number) => (Math.round(x * 1e4) / 100).toFixed(2);
  return tr('Ах дүү мөрүүдийн гараар тавьсан жингийн нийлбэр 100%-аас хэтэрнэ ({0}%) — энэ мөрд хамгийн ихдээ {1}% тавина.', r2(next), r2(Math.max(0, 1 - others)));
}

/**
 * ҮЕ ШАТНЫ ТОГТМОЛ ЖИН (2026-11-17, хэрэглэгч) — үе шатын мөрийн «Хэсэгт эзлэх»-ийг хувиар (0–100) хадгална; `null` =
 * тогтмол жингүй (үлдэгдлийг төсвөөрөө хуваана). Тооцоо — `projectPlan.budgetShare`. `n` өгвөл ах дүүгийн тогтмол жингийн
 * нийлбэр 100%-аас хэтрэхийг хориглоно (`phaseWeightWhy`, 2026-11-27); `skipped` — тооцооноос хасагдсан ах дүү.
 */
export function savePhaseWeight(oid: number, pct: number | null, n?: PlanNode, skipped?: (c: PlanNode) => boolean) {
  if (pct != null && !(pct >= 0 && pct <= 100)) throw new Error(tr('Жин 0–100 хооронд байх ёстой'));
  const why = n ? phaseWeightWhy(n, pct, skipped) : null;
  if (why) throw new Error(why);
  /* 2026-11-24: жин засах — «ТТБ-ийн 4 унтраалга» эрх (эсвэл санхүү засах) */
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oid, [F.wSection]: pct == null ? null : pct / 100 }] }, switchCap());
}

/**
 * МӨРИЙН БИЧИХ ЭРХ (2026-11-19): «Зөвшөөрөл» хэсгийн мөрийг «Зөвшөөрөл» хуудаснаас «Зөвшөөрөл (төлөвлөгөө) оруулах»
 * эрхээр ч бичнэ — «Зөвшөөрөл (төлөвлөгөө)» оруулах хуудастай (`uyShat.PAGES.zovshoorolTtb`) НЭГ эрх. Мөнгөн дүн ба бусад
 * хэсэг — «Санхүү засах» хэвээр.
 */
export const planRowCap = (n: PlanNode, k?: PlanEditKey): CapKey => (
  n.phase === 'zovshoorol' && (k == null || PLAN_EDIT[k].kind !== 'money') && !hasCap(currentUser(), 'finEdit') ? 'zovshoorolTtbEdit' : 'finEdit'
);

/** Нэг утга засна */
export function savePlanValue(n: PlanNode, k: PlanEditKey, value: unknown) {
  const why = editWhy(n, k);
  if (why) throw new Error(why);
  return write({ updates: [{ [CASHFLOW_NEW.oid]: oidOf(n), [PLAN_EDIT[k].field]: value }] }, planRowCap(n, k));
}

/**
 * ХҮСНЭГТЭД САЯ НЭМЭГДСЭН МӨРТЭЙ ДАВХЦАХ УУ (цэвэр; 2026-11-23, аудит). `live` — эцгийн доорх мөрүүдийг бичихийн өмнө шинээр
 * уншсан нь. Санах ойн модонд БАЙХГҮЙ (өөр хэрэглэгч эсвэл хариу нь алдагдсан өмнөх «Хадгалах» нэмсэн) шууд дэд мөр ижил нэртэй
 * бол дахин нэмэхгүй — урьд нь ижил Д/Д-тэй хоёр мөр үүсдэг байв (шинэ бүлэгт жин 200%). Давхцалгүй бол null.
 */
export function addDupWhy(
  tree: PlanTree, parent: PlanNode, items: readonly NewPlanRow[], live: readonly { code: string; name: string }[],
): string | null {
  const pre = `${parent.code}.`;
  const known = new Set(tree.nodes.map((x) => x.code));
  const key = (v: string) => v.replace(/\s+/g, ' ').trim().toLowerCase();
  const fresh = live.filter((r) => r.code.startsWith(pre) && /^\d+$/.test(r.code.slice(pre.length)) && !known.has(r.code));
  const names = new Set(fresh.map((r) => key(r.name)));
  const hit = items.find((x) => names.has(key(x.name)));
  return hit ? tr('«{0}» мөр энэ хооронд аль хэдийн нэмэгдсэн байна — хуудсаа шинэчилж шалгана уу.', hit.name.trim()) : null;
}

/**
 * ШИНЭ БҮЛЭГ ГЭЖ ҮЗСЭН ЭЦЭГТ энэ хооронд өөр хүн дэд мөр нэмсэн үү (2026-11-23, аудит №17). Санах ойн мод «дэд мөргүй» гэвэл
 * шинэ мөрүүд 100% жинтэй бичигддэг — хоёр хүн зэрэг нэмбэл нийлбэр 200% болно. Хүснэгтэд модонд үл мэдэгдэх ШУУД дэд мөр
 * байвал татгалзана (цэвэр).
 */
export function staleGroupWhy(
  tree: PlanTree, parent: PlanNode, live: readonly { code: string }[],
): string | null {
  if (!isNewGroup(parent)) return null;
  const pre = `${parent.code}.`;
  const known = new Set(tree.nodes.map((x) => x.code));
  const fresh = live.some((r) => r.code.startsWith(pre) && /^\d+$/.test(r.code.slice(pre.length)) && !known.has(r.code));
  return fresh ? tr('Энэ мөрийн доор энэ хооронд өөр дэд мөр нэмэгдсэн байна — хуудсаа шинэчилж жинг дахин оруулна уу.') : null;
}

/** Дэд мөрүүд нэмнэ (нэг хүсэлтээр — атомаар). Бичихийн өмнө эцгийн доорх Д/Д-г хүснэгтээс шинээр уншина (`addDupWhy`). */
export async function addPlanRows(tree: PlanTree, parent: PlanNode, items: readonly NewPlanRow[]) {
  const why = addWhy(tree, parent) ?? newRowsWhy(parent, items);
  if (why) throw new Error(why);
  const rows = await queryFeatures(CASHFLOW_NEW.url, {
    where: `${F.ddKod} LIKE '${parent.code.replace(/'/g, "''")}.%'`, outFields: [F.ddKod, F.detail],
  });
  const live = rows.map((r) => ({ code: String(r[F.ddKod] ?? '').trim(), name: String(r[F.detail] ?? '') }));
  const dup = addDupWhy(tree, parent, items, live) ?? staleGroupWhy(tree, parent, live);
  if (dup) throw new Error(dup);
  return write({ adds: newRowAttrs(tree, parent, items, live.map((r) => r.code)) }, planRowCap(parent));
}

/**
 * Гараар нэмсэн мөрийг устгана. 2026-11-23 (аудит №18): санах ойн мод хуучирсан байж болох тул устгахын өмнө дэд мөрийг
 * хүснэгтээс ШИНЭЭР асууна — энэ хооронд өөр хүний нэмсэн дэд мөр эзэнгүй үлдэхгүй.
 */
export async function deletePlanRow(n: PlanNode, cutoff: number | null) {
  const why = deleteWhy(n, cutoff);
  if (why) throw new Error(why);
  const kids = await queryFeatures(CASHFLOW_NEW.url, {
    where: `${F.ddKod} LIKE '${n.code.replace(/'/g, "''")}.%'`, outFields: [F.ddKod],
  });
  if (kids.length) throw new Error(tr('Энэ мөрийн доор энэ хооронд дэд мөр нэмэгдсэн байна — устгахгүй. Хуудсаа шинэчилнэ үү.'));
  return write({ deletes: [oidOf(n)!] }, planRowCap(n));
}
