/**
 * 6 ТҮВШНИЙ ХУВААРЬ (L1–L6) — `docs/Level planning_261021 1.pdf`-ийн бүтцийг ТӨСЛИЙН ТӨЛӨВЛӨГӨӨНИЙ модноос
 * (`projectPlan` · `projectPlanInputs.loadProjectPlan`) угсрах ЦЭВЭР туслахууд + ачаалагч. Харагдац:
 * `src/modules/LevelPlan.tsx`. Тест: `src/lib/levelPlan.check.mjs`.
 *
 *   L1 Мастер хуваарь     — төслийн нийт · үе шат · барилга угсралтын чиглэл; гэрээний дуусах milestone
 *   L2 Үе шат / milestone  — багц бүрийн зураг төсөл · газар · сонгон · зөвшөөрөл · барилга · гэрээ дуусах · ашиглалт
 *   L3 Хяналтын хуваарь    — багц бүрийн зураг төслийн дэд шат + барилга угсралтын дэд үе шат (бөглөх хуудасны Б1…Б5, жинтэй)
 *   L4 Сарын heatmap       — багц × блок, сар бүрт төлөвлөсөн гүйцэтгэл (хуримтлагдсан цувааны өсөлт)
 *   L5 7 хоногийн          — блокийн мөр = L4-ийн сарын хувийг өдөрт тэнцүү хувааж 7 хоногоор; 15 дэд бүлэг шугаман
 *   L6 Өдөр тутмын         — блокийн мөр = сарын хувь ÷ сарын өдрийн тоо; дэд бүлэг шугаман
 */
import {
  saneDate, ubToday, type PhaseKind, type PlanNode, type PlanTree, type PlanValues,
} from './projectPlan';
import { SHEET_PKGS, cfSheetKey, loadProjectPlan, type ProjectPlan } from './projectPlanInputs';
import { CASHFLOW_NEW, bagtsKey, blockKey, buildingKey, pkgKeyOf, isConstructionNo } from './services';
import { PKGS, SYNTHETIC_BLOCK, loadSchema } from '@/modules/sheet/bagts.pkg';
import { loadRows, computeAll, childIndexes, type Calc, type SheetRow } from '@/modules/sheet/bagtsSheet';
import { toPlanRows } from '@/modules/huvaari/util';
import { codeIndex, effSpan } from './deps';
import { buildGraph } from './workDeps';
import { planFields } from './planProgress';
import { queryFeatures } from './query';
import { cached, SESSION_TTL_MS } from './live';
import { register } from './dataBus';
import { t as tr } from './i18nCore';
import type { XlsxCell, XlsxSheet } from './xlsx';

/* ══════════════════ 1. Өдөр · сар ══════════════════ */

export const DAY = 86_400_000;

/** UTC сарын дугаар (жил×12 + сар) */
export const monthIdx = (ms: number): number => {
  const d = new Date(ms);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

/** Тухайн (UTC) сарын өдрийн тоо */
export const daysInMonth = (ms: number): number => {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
};


/** «2026.10.26» (UTC) — PDF-ийн бичиглэл; огноогүй бол «—» */
export function fmtDay(ms: number | null | undefined): string {
  const v = saneDate(ms);
  if (v == null) return '—';
  return new Date(v).toISOString().slice(0, 10).replace(/-/g, '.');
}

/** «26.10» — сарын баганын толгой */
export const fmtMonth = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getUTCFullYear() % 100).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** «10.26» — өдрийн баганын толгой */
export const fmtMD = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`;
};

/** Огнооны хос — хоёулаа зөв, эхлэх ≤ дуусах; эс бөгөөс хоёулаа null (ганц талтай муж хуваарь биш) */
export function cleanSpan(s: number | null | undefined, e: number | null | undefined): [number | null, number | null] {
  const a = saneDate(s), b = saneDate(e);
  return a == null || b == null || b < a ? [null, null] : [a, b];
}

/* ══════════════════ 2. Төлөв ══════════════════ */

/**
 * Зурвасын төлөв:
 *   done   — гүйцэтгэл 100% (✓, ногоон)
 *   late   — дуусах огноо өнгөрсөн атлаа дуусаагүй (улаан — «удирдлагын шийдвэр шаардлагатай»)
 *   behind — төлөвлөгөөт хувиас `BEHIND_PP`-ээс ИХ хоцорсон (улаан)
 *   run    — явж буй · todo — эхлээгүй
 *   none   — огноо алга эсвэл гүйцэтгэл мэдэгдэхгүй, хугацаа болоогүй (саарал; 2026-11-24: мэдэгдэхгүй = 0% — хугацаа
 *            өнгөрсөн бол late, хоцорсон бол behind)
 */
export type BarStatus = 'done' | 'late' | 'behind' | 'run' | 'todo' | 'none';

/** «Хоцорсон» гэх төлөвлөгөө − гүйцэтгэлийн зөрүү (хувийн пункт) */
export const BEHIND_PP = 10;

export function barStatus(
  start: number | null, end: number | null, actual: number | null, planned: number | null, today: number,
  lateOk = true,
): BarStatus {
  if (actual != null && actual >= 100 - 1e-9) return 'done';
  if (start == null || end == null) return 'none';
  /* 2026-11-24: хэмжигдээгүй (null) = 0% — эхэлсэн, хугацаа өнгөрсөн бол хоцорсон; төлөвлөгөөт хувиас хоцорсон бол
     behind (`plan.ts` statusOf-той ижил); бусад үед саарал хэвээр */
  if (actual == null) {
    if (start > today) return 'todo';
    if (lateOk && today > end) return 'late';
    return planned != null && planned > BEHIND_PP ? 'behind' : 'none';
  }
  if (lateOk && today > end) return 'late';
  if (planned != null && planned - actual > BEHIND_PP) return 'behind';
  return start > today ? 'todo' : 'run';
}

/**
 * ДУУСАХ ОГНООНЫ ТААМАГ (2026-10-30) — эхэлснээс хойших дундаж хурдаар (гүйцэтгэл ÷ өнгөрсөн өдөр) үргэлжилбэл
 * хэзээ 100% хүрэх вэ. Дууссан · эхлээгүй · гүйцэтгэл 0/мэдэгдэхгүй бол null (хурд тодорхойгүй).
 */
export function forecastEnd(start: number | null, actual: number | null, today: number): number | null {
  if (start == null || actual == null || actual >= 100 - 1e-9 || actual <= 1e-9 || today <= start) return null;
  const elapsed = Math.round((today - start) / DAY) + 1;
  const perDay = actual / elapsed;
  return saneDate(today + Math.ceil((100 - actual) / perDay) * DAY);
}

/**
 * Milestone-ийн төлөв: дууссан ✓ · хугацаа өнгөрсөн (улаан) · удахгүй · огноо АЛГА (улаан — PDF «дутуу») ·
 * 2026-11-24: гүйцэтгэл мэдэгдэхгүй = 0% — огноо өнгөрсөн бол «late» (`none` — зөвхөн дуудагч өгөгдөлгүй үед).
 */
export type MsStatus = 'done' | 'late' | 'upcoming' | 'missing' | 'none';

/**
 * @param done true/false — дууссан эсэх мэдэгдэж байна; null — гүйцэтгэл мэдэгдэхгүй.
 */
export function milestoneStatus(at: number | null, done: boolean | null, today: number): MsStatus {
  if (done === true) return 'done';
  if (at == null) return 'missing';
  if (today <= at) return 'upcoming';
  /* 2026-11-24: гүйцэтгэл мэдэгдэхгүй (null = 0%) — огноо өнгөрсөн бол хоцорсон */
  return 'late';
}

/** Дууссан эсэх — гүйцэтгэл мэдэгдэхгүй бол null (`milestoneStatus`) */
const doneOf = (v: number | null | undefined): boolean | null => (v == null ? null : v >= 100 - 1e-9);

/* ══════════════════ 3. Үе шатын огноо ба төлөвлөгөөт хувь ══════════════════ */

type SpanKey = 'contract' | 'contractor';
/**
 * `PlanValues`-ийн огнооны хос (`computePlan`-ийн `DF` дараалал): H/I = `geree_*` (гэрээ), L/M = `guits_*` (гүйцэтгэгч).
 * 2026-11-17 (хэрэглэгч): J/K = `gazar_*` (газар чөлөөлөлтийн хуваарь) бүр хасагдсан.
 */
const SPAN_COLS: Record<SpanKey, [keyof PlanValues, keyof PlanValues]> = {
  contract: ['H', 'I'],
  contractor: ['L', 'M'],
};
const SPAN_ORDER: Record<PhaseKind, SpanKey[]> = {
  barilga: ['contractor', 'contract'],
  other: ['contractor', 'contract'],
  gazar: ['contract', 'contractor'],
  tezu: ['contract', 'contractor'],
  zurag: ['contract', 'contractor'],
  tosov: ['contract', 'contractor'],
  zovshoorol: ['contract', 'contractor'],
  songon: ['contract', 'contractor'],
  huleelgeh: ['contract', 'contractor'],
  zugshruulelt: ['contract', 'contractor'],
};
/** Хадгалсан мөрийн баганын угтвар (`${col}_ehleh` / `${col}_duusah`) — `projectPlan.spanOf`-ийнх */
const STORED_COL: Record<SpanKey, 'geree' | 'guits'> = { contract: 'geree', contractor: 'guits' };

/** Мөрийн зурвасын огноо (`SPAN_ORDER`) — хос бүтэн байх ёстой; алга бол [null, null] */
export function spanOf(v: PlanValues | undefined, phase: PhaseKind): [number | null, number | null] {
  if (!v) return [null, null];
  for (const k of SPAN_ORDER[phase]) {
    const [a, b] = SPAN_COLS[k];
    const [s, e] = cleanSpan(v[a] as number | null, v[b] as number | null);
    if (s != null && e != null) return [s, e];
  }
  return [null, null];
}

/** Өнөөдрийн төлөвлөгөөт хувь (0–100): барилга/нийт → P (гүйцэтгэгч), бусад → N (гэрээ) */
export function plannedOf(v: PlanValues | undefined, phase: PhaseKind): number | null {
  if (!v) return null;
  if (phase === 'barilga' || phase === 'other') return v.P;
  return v.N;
}

/* ══════════════════ 4. Багц ══════════════════ */

/** Мөрийн ӨӨРИЙН багцын түлхүүр (блокийн мөр, олон багцын мөр → '') */
export function ownKey(n: PlanNode): string {
  if (n.blok) return '';
  const b = String(n.row?.bagts ?? '').trim();
  return b ? pkgKeyOf(b) : '';
}
const isPkgKey = (k: string): boolean => /^БАГЦ\d/.test(k);

/** «Барилга угсралт ажил» мөр (Барилга угсралт үе шатын `sub === 'barilga'` хэсэг) */
export function worksNode(tree: PlanTree): PlanNode | null {
  return tree.root.children.find((p) => p.phase === 'barilga')?.children.find((c) => c.sub === 'barilga') ?? null;
}

export type PkgInfo = {
  /** `bagtsKey` («БАГЦ1», «БАГЦ161») */
  key: string;
  /** Барилга угсралт ажлын багцын мөр */
  node: PlanNode;
  /** «Багц-1 — Орон сууцны хороолол барилга угсралт» (өгөгдлийн эх бичиглэл) */
  label: string;
  /** Блокийн мөрүүд (`blok`-той хүүхэд) */
  blocks: PlanNode[];
  /** Чиглэл — «Барилга угсралт ажил»-ын шууд хүүхэд */
  dir: PlanNode | null;
};

/**
 * Барилга угсралт ажлын БАГЦУУД (модны дараалал).
 */
export function packagesOf(tree: PlanTree): PkgInfo[] {
  const works = worksNode(tree);
  if (!works) return [];
  const out: PkgInfo[] = [];
  const seen = new Set<string>();
  const visit = (n: PlanNode, dir: PlanNode | null) => {
    for (const c of n.children) {
      const d = dir ?? c;
      /* Багцгүй/хүрээтэй гэрээ — хуваарийн хуудасны бүлгээр (`cfSheetKey`) */
      const sk = isPkgKey(ownKey(c)) ? '' : cfSheetKey(c.row?.cashflow_id);
      const k = sk || ownKey(c);
      const leafPkg = (isPkgKey(k) || !!sk) && c.children.every((x) => { const kx = ownKey(x); return !isPkgKey(kx) || kx === k; });
      if (leafPkg && !seen.has(k)) {
        seen.add(k);
        const raw = String(c.row?.bagts ?? '').trim();
        const name = String(c.row?.ajil_uilchilgee ?? '').trim();
        out.push({
          key: k, node: c, dir: d,
          label: name && name !== raw ? `${raw} — ${name}` : raw,
          blocks: c.children.filter((x) => !!x.blok),
        });
        continue;
      }
      visit(c, d);
    }
  };
  visit(works, null);
  return out;
}

/** Үе шат бүрийн багцын мөрийн индекс — үе шатын модонд тухайн түлхүүртэй ЭХНИЙ (хамгийн дээд) мөр */
export function phaseIndex(tree: PlanTree): Map<PhaseKind, Map<string, PlanNode>> {
  const out = new Map<PhaseKind, Map<string, PlanNode>>();
  for (const top of tree.root.children) {
    const m = out.get(top.phase) ?? new Map<string, PlanNode>();
    const walk = (n: PlanNode) => {
      for (const c of n.children) {
        const k = ownKey(c);
        if (isPkgKey(k) && !m.has(k)) m.set(k, c);
        walk(c);
      }
    };
    walk(top);
    out.set(top.phase, m);
  }
  return out;
}

/* ══════════════════ 5. Сарын · 7 хоногийн · өдрийн цуваа ══════════════════ */

/**
 * Хуримтлагдсан цуваа (0–100) → сар бүрийн ӨСӨЛТ. Эхний сар = өөрийн утга (тэнхлэг төслийн эхлэлээс эхэлдэг тул
 * өмнөх нь 0). Аль нэг тал нь null бол null (мэдэхгүй). Хөвөгч цэгийн ±1e-9 → 0.
 */
export function increments(cum: readonly (number | null)[]): (number | null)[] {
  return cum.map((v, i) => {
    if (v == null) return null;
    const p = i === 0 ? 0 : cum[i - 1];
    if (p == null) return null;
    const d = v - p;
    return Math.abs(d) < 1e-9 ? 0 : d;
  });
}

/**
 * Өдрийн төлөвлөгөөт хувь — тухайн сарын өсөлтийг сарын ӨДРИЙН ТООНД тэнцүү хуваана (PDF L6-ийн тайлбар).
 * `months` — сар бүрийн сүүлийн өдөр (`monthEnds`, дараалсан). Тэнхлэгээс гадуурх өдөр = 0 (төслийн өмнө/дараа ажилгүй).
 */
export function dailyRate(months: readonly number[], inc: readonly (number | null)[]): (day: number) => number | null {
  if (!months.length) return () => null;
  const first = monthIdx(months[0]);
  const last = first + months.length - 1;
  return (day) => {
    const m = monthIdx(day);
    if (m < first || m > last) return 0;
    const v = inc[m - first];
    return v == null ? null : v / daysInMonth(day);
  };
}

/** `from`-оос `days` өдрийн нийлбэр — аль нэг өдөр null бол null (мэдэхгүй хэсэгтэй дүн худал) */
export function sumDays(rate: (day: number) => number | null, from: number, days: number): number | null {
  let s = 0;
  for (let i = 0; i < days; i += 1) {
    const v = rate(from + i * DAY);
    if (v == null) return null;
    s += v;
  }
  return s;
}

/**
 * ДЭД БҮЛГИЙН ШУГАМАН ХУВЬ (0–100) — жин × (хугацааны давхцсан өдөр ÷ нийт өдөр). Хоёр захыг оруулна.
 * Жин эсвэл огноо алга → null; давхцалгүй → 0 (тэр хугацаанд ажилгүй).
 */
export function linearShare(
  weight: number | null, start: number | null, end: number | null, from: number, days: number,
): number | null {
  if (weight == null || start == null || end == null || end < start) return null;
  const dur = Math.round((end - start) / DAY) + 1;
  const lo = Math.max(from, start);
  const hi = Math.min(from + (days - 1) * DAY, end);
  if (hi < lo) return 0;
  const ov = Math.round((hi - lo) / DAY) + 1;
  return (weight * ov) / dur;
}

/** Нийлбэр — аль нэг нь null бол null */
export const sumAll = (xs: readonly (number | null)[]): number | null => {
  let s = 0;
  for (const x of xs) { if (x == null) return null; s += x; }
  return s;
};

/** Баганын хугацаа */
export type Col = { from: number; days: number };

const utcDay = (ms: number): number => Math.floor(ms / DAY) * DAY;

/** Өнөөдрийг агуулсан 7 хоногийн Даваа гарагаас `n` долоо хоног (Да–Ня). `today` — UTC шөнө дунд (`ubToday`, Улаанбаатарын өдөр) */
export function weekCols(today: number, n = 12): Col[] {
  const t = utcDay(today);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Даваа = 0
  const mon = t - dow * DAY;
  return Array.from({ length: n }, (_, i) => ({ from: mon + i * 7 * DAY, days: 7 }));
}

/** Өнөөдрөөс `n` өдөр. `today` — UTC шөнө дунд (`ubToday`, Улаанбаатарын өдөр) */
export function dayCols(today: number, n = 14): Col[] {
  const t = utcDay(today);
  return Array.from({ length: n }, (_, i) => ({ from: t + i * DAY, days: 1 }));
}

/* ══════════════════ 6. Гантын тэнхлэг ══════════════════ */

/** Сар-жигд тэнхлэг: `m0` — эхний сар (`monthIdx`), `n` — сарын тоо */
export type Axis = { m0: number; n: number };

/** Огноонуудын мужаас тэнхлэг (хоёр талд `pad` сар). Огноо алга бол null. */
export function axisOf(dates: readonly (number | null | undefined)[], pad = 1): Axis | null {
  let lo = Infinity, hi = -Infinity;
  for (const d of dates) {
    const v = saneDate(d);
    if (v == null) continue;
    const m = monthIdx(v);
    if (m < lo) lo = m;
    if (m > hi) hi = m;
  }
  if (!Number.isFinite(lo)) return null;
  return { m0: lo - pad, n: hi - lo + 1 + 2 * pad };
}

/** Огноо → тэнхлэгийн эхнээс хэдэн САР (бутархай) — сар бүр ижил өргөнтэй */
export function xMonths(ax: Axis, t: number): number {
  const d = new Date(t);
  return monthIdx(t) - ax.m0 + (d.getUTCDate() - 1) / daysInMonth(t);
}

/** Мөрийн хамгийн их утганд харьцуулсан өнгөний хүч (0–1); утгагүй/0 бол 0 */
export function heatLevel(v: number | null, max: number): number {
  if (v == null || !(max > 0) || !(v > 0)) return 0;
  return Math.min(1, v / max);
}

/** Мөрүүдийн утгатай (≠0) баганын муж [lo, hi] — хоосон бол null */
export function activeRange(rows: readonly (readonly (number | null)[])[]): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (const r of rows) r.forEach((v, i) => {
    if (v != null && Math.abs(v) > 1e-9) { if (i < lo) lo = i; if (i > hi) hi = i; }
  });
  return Number.isFinite(lo) ? [lo, hi] : null;
}

/* ══════════════════ 7. Бөглөх хуудасны дэд бүлэг ══════════════════ */

/** Дэд бүлэг (бөглөх хуудасны «Б.»-ийн доорх мөр) нэг блокт */
export type SubGroup = {
  no: string;
  name: string;
  /** «Б.»-д эзлэх жин 0–100 */
  weight: number | null;
  start: number | null;
  end: number | null;
  /** Бодит гүйцэтгэл 0–100 (`computeAll.actAgg`) */
  actual: number | null;
  /** Өнөөдрийн төлөвлөгөөт хувь 0–100 (`computeAll.plan`, Хуваарийн огноогоор) — «Хоцорсон»-ыг тодорхойлно */
  planned?: number | null;
};
export type BlockDetail = {
  /** «Б.»-ийн шууд хүүхдүүд (Б1…Б5) — L3 */
  phases: SubGroup[];
  /** Б1-ийн хүүхдүүд (газар шороо, суурь, …) + Б2…Б5 — L5/L6-ийн 15 дэд бүлэг */
  groups: SubGroup[];
};

const isB1 = (no: unknown): boolean => String(no ?? '').replace(/[.\s]/g, '').toUpperCase() === 'Б1';

/**
 * Нэг хуудасны `b`-р блокийн дэд бүлгүүд (цэвэр). «Б.» мөр алга бол null.
 */
export function blockDetail(rows: readonly SheetRow[], calc: readonly Calc[], b: number): BlockDetail | null {
  const bi = rows.findIndex((r) => isConstructionNo(r.no));
  if (bi < 0) return null;
  const kids = childIndexes(rows as SheetRow[]);
  const base = calc[bi]?.D ?? null;
  const mk = (i: number): SubGroup => {
    const c = calc[i];
    const d = c?.D ?? null;
    const [s, e] = cleanSpan(c?.start[b], c?.end[b]);
    const a = c?.actAgg[b];
    const p = c?.plan?.[b];
    return {
      no: String(rows[i].no ?? '').trim(),
      name: String(rows[i].work ?? '').trim(),
      weight: d == null ? null : base ? (d / base) * 100 : d * 100,
      start: s, end: e,
      actual: a == null || !Number.isFinite(a) ? null : a * 100,
      planned: p == null || !Number.isFinite(p) ? null : p * 100,
    };
  };
  const phases: SubGroup[] = [];
  const groups: SubGroup[] = [];
  for (const k of kids[bi]) {
    phases.push(mk(k));
    if (isB1(rows[k].no) && kids[k].length) for (const g of kids[k]) groups.push(mk(g));
    else groups.push(mk(k));
  }
  return { phases, groups };
}

/** Хуудасны оролт — `sheetDetails`-ийн */
export type DetailSheet = { group: string; bld: readonly string[]; rows: readonly SheetRow[]; calc: readonly Calc[] };

/**
 * Хуудсуудаас блок бүрийн дэд бүлэг — түлхүүр `buildingKey(group, блок)` (цэвэр).
 */
export function sheetDetails(sheets: readonly DetailSheet[]): Map<string, BlockDetail> {
  const out = new Map<string, BlockDetail>();
  const undated = new Map<string, BlockDetail>();
  const dated = (d: BlockDetail) => [...d.phases, ...d.groups].some((g) => g.start != null && g.end != null);
  for (const sh of sheets) {
    sh.bld.forEach((label, b) => {
      const k = buildingKey(sh.group, label);
      if (out.has(k)) return;
      const d = blockDetail(sh.rows, sh.calc, b);
      if (!d) return;
      if (dated(d)) out.set(k, d);
      else if (!undated.has(k)) undated.set(k, d);
    });
  }
  for (const [k, d] of undated) if (!out.has(k)) out.set(k, d);
  return out;
}

/** Блокийн дэд үе шатууд ба блокийн жин (`PlanValues.F`, 0–100; мэдэгдэхгүй бол null) — `mergePhases`-ийн оролт */
export type WeightedPhases = { gs: readonly SubGroup[]; w: number | null };

/**
 * Багцын дэд үе шат (L3) — блокуудынхыг НЭГТГЭНЭ (цэвэр): эхлэх = MIN, дуусах = MAX; жин, гүйцэтгэл, төлөвлөгөөт хувь
 * = БЛОКИЙН ЖИНГЭЭР (F) жигнэсэн дундаж. Нэрээр (№ + нэр) тааруулна.
 */
export function mergePhases(list: readonly (readonly SubGroup[] | WeightedPhases)[]): SubGroup[] {
  type Pair = { v: number; w: number };
  type Acc = { g: SubGroup; wt: Pair[]; a: Pair[]; p: Pair[]; s: number | null; e: number | null };
  const items: WeightedPhases[] = list.map((x) => ('gs' in x ? x : { gs: x as readonly SubGroup[], w: null }));
  const allW = items.every((x) => x.w != null && x.w > 0);
  const acc = new Map<string, Acc>();
  for (const it of items) for (const g of it.gs) {
    const k = `${g.no}|${g.name}`;
    const w = allW ? it.w! : 1;
    /* 2026-11-05: гүйцэтгэл/төлөвлөгөө — блокийн жин × дэд үе шатын жин. Жин ба гүйцэтгэлийг тус тусад нь
       дундажлахад Σ(жин × гүйцэтгэл) ≠ «Барилга угсралт — нийт» (9 багц бүгд зөрж байв) */
    const wa = w * (g.weight != null && g.weight > 0 ? g.weight : 1);
    const x = acc.get(k) ?? { g, wt: [], a: [], p: [], s: null, e: null };
    if (g.weight != null) x.wt.push({ v: g.weight, w });
    /* 2026-11-24: хэмжигдээгүй (null) = 0% — дунджаас хасвал 60% гэж гарна (зөв нь 30%); «нийт» мөртэй ижил */
    x.a.push({ v: g.actual ?? 0, w: wa });
    if (g.planned != null) x.p.push({ v: g.planned, w: wa });
    if (g.start != null && (x.s == null || g.start < x.s)) x.s = g.start;
    if (g.end != null && (x.e == null || g.end > x.e)) x.e = g.end;
    acc.set(k, x);
  }
  const avg = (xs: Pair[]) => {
    const den = xs.reduce((s, x) => s + x.w, 0);
    return xs.length && den > 0 ? xs.reduce((s, x) => s + x.v * x.w, 0) / den : null;
  };
  return [...acc.values()].map((x) => ({
    no: x.g.no, name: x.g.name, weight: avg(x.wt), start: x.s, end: x.e, actual: avg(x.a), planned: avg(x.p),
  }));
}

/* ══════════════════ 7б. Ажлын холбоос — 6 түвшин бүрт (2026-11-13) ══════════════════ */

/**
 * Ажлын холбоосын төгсгөл — хуудасны багц (`bagtsKey(PKGS.group)`), блок (`blockKey`; null — блокгүй, багц хоорондын
 * холбоос), дэд үе шат (Б1…Б5, `phaseKey`), дэд бүлэг (Б1-ийн хүүхэд эсвэл Б2…Б5). «Б.»-ээс гадуурх мөрд phase/group null.
 */
export type LinkEnd = { pkg: string; blok: string | null; phase: string | null; group: string | null };
/**
 * Ажлын нэг холбоос — Хуваарийн уялдаа (`hamaaral`, блок бүрээр) эсвэл багц хоорондын (`bagts_hamaaral`).
 * `id` — ажлын холбоосын ялгах тэмдэг (блокоор давтагдсаныг нэг тоолно).
 */
export type WorkLink = {
  id: string; a: LinkEnd; b: LinkEnd; ss: boolean; viol: boolean;
  /**
   * ЧИГЛЭЛГҮЙ (2026-11-23): «Багцын хамаарал»-ын холбоо — урьдчилагч/хамаарагч гэж ялгахгүй, «холбоотой» л (дараалал нь
   * Хуваарийн уялдаанаас). Сумгүй зурж, зөрчил тооцохгүй.
   */
  und?: boolean;
};
/**
 * Түвшний мөр хоорондын холбоос. `from`/`to` — мөрийн `lk`-ийн нэр дэвшигчид, нарийнаас бүдүүн рүү: харагдацад ЭХНИЙ
 * харагдаж буй мөр сонгогдоно (хураасан блокийн дэд бүлгийн холбоос блок дээр гарна). `ids`/`ss`/`viol` — ажлын холбоос.
 */
export type RowLink = { from: string[]; to: string[]; ids: Set<string>; ss: Set<string>; viol: Set<string>; und: Set<string> };

/** Дэд үе шат / бүлгийн түлхүүр — `mergePhases`-ийн (№ + нэр) тааруулалттай ижил */
export const phaseKey = (no: unknown, name: unknown): string => `${String(no ?? '').trim()}|${String(name ?? '').trim()}`;

/**
 * Мөр бүрийн дэд үе шат ба дэд бүлэг — `blockDetail`-ийн phases/groups-ийн задаргаатай ижил.
 * 2026-11-24: экспортлов — 6 түвшинд холбоос засахад мөр → ажил тааруулна (`levelLinkEdit`); дүрэм өөрчлөгдөөгүй.
 */
export function phaseGroupOf(rows: readonly Pick<SheetRow, 'no' | 'work' | 'depth'>[]): { phase: (string | null)[]; group: (string | null)[] } {
  const phase: (string | null)[] = rows.map(() => null);
  const group: (string | null)[] = rows.map(() => null);
  const bi = rows.findIndex((r) => isConstructionNo(r.no));
  if (bi < 0) return { phase, group };
  const kids = childIndexes(rows as SheetRow[]);
  const mark = (i: number, ph: string, gr: string) => {
    phase[i] = ph;
    group[i] = gr;
    for (const k of kids[i]) mark(k, ph, gr);
  };
  for (const k of kids[bi]) {
    const ph = phaseKey(rows[k].no, rows[k].work);
    if (isB1(rows[k].no) && kids[k].length) {
      phase[k] = ph;
      for (const g of kids[k]) mark(g, ph, phaseKey(rows[g].no, rows[g].work));
    } else mark(k, ph, ph);
  }
  return { phase, group };
}

/**
 * Нэг хуудасны Хуваарийн уялдаа (цэвэр) — блок бүрээр, «Хуваарь»-ын сумны дүрмээр: хамаарагчийн блок `b`, урьдчилагчийнх
 * `src ?? b`; зөрчил — FS: эхлэх < дуусах + 1 + lag, SS: эхлэх < эхлэх + lag.
 */
export function sheetLinks(rows: readonly SheetRow[], pkg: string, bld: readonly string[]): WorkLink[] {
  const { phase, group } = phaseGroupOf(rows);
  const n = bld.length;
  const pr = toPlanRows(rows as SheetRow[], n);
  const byCode = codeIndex(pr);
  const ends = new Map<string, LinkEnd>();
  const end = (i: number, b: number): LinkEnd => {
    const k = `${i}:${b}`;
    let e = ends.get(k);
    if (!e) { e = { pkg, blok: blockKey(bld[b]), phase: phase[i], group: group[i] }; ends.set(k, e); }
    return e;
  };
  const out: WorkLink[] = [];
  pr.forEach((r, i) => {
    r.deps.forEach((dep, j) => {
      const pi = byCode.get(dep.code);
      if (pi == null || pi === i) return;
      const id = `${pkg}:${r.oid}:${j}`;
      const bs = dep.blk != null ? [dep.blk] : Array.from({ length: n }, (_, b) => b);
      for (const b of bs) {
        const sb = dep.src ?? b;
        if (b < 0 || b >= n || sb < 0 || sb >= n) continue;
        const ts = effSpan(pr, i, b);
        const ps = effSpan(pr, pi, sb);
        const need = ps ? (dep.type === 'FS' ? ps.end + (1 + dep.lag) * DAY : ps.start + dep.lag * DAY) : null;
        out.push({ id, a: end(pi, sb), b: end(i, b), ss: dep.type === 'SS', viol: !!ts && need != null && ts.start < need });
      }
    });
  });
  return out;
}

/** Багц хоорондын холбоосын хуудас — `p` = `PKGS.key`, `bham` = `bagts_hamaaral` талбарын нэр (алга бол null) */
export type CrossSheet = { p: string; pkg: string; rows: readonly SheetRow[]; bld: readonly string[]; bham: string | null };

/**
 * Багц хоорондын ажлын холбоос (`bagts_hamaaral`, цэвэр) — блокгүй, ЧИГЛЭЛГҮЙ (2026-11-23: «Багцын хамаарал»-д зөвхөн
 * «холбоотой» гэж бүртгэнэ, урьд/хойд нь Хуваариас) — зөрчил тооцохгүй (`und`).
 */
export function crossLinks(sheets: readonly CrossSheet[]): WorkLink[] {
  const g = buildGraph(sheets.map((sh) => ({
    p: sh.p,
    field: !!sh.bham,
    rows: sh.rows.map((r) => ({
      oid: r.oid, no: r.no, work: r.work, depth: r.depth, group: r.group, des: r.des,
      val: sh.bham ? r.raw?.[sh.bham] ?? null : undefined,
    })),
  })));
  const info = new Map(sheets.map((sh) => {
    const n = sh.bld.length;
    const pr = toPlanRows(sh.rows as SheetRow[], n);
    const span = (i: number): [number | null, number | null] => {
      let lo: number | null = null, hi: number | null = null;
      for (let b = 0; b < n; b += 1) {
        const s = effSpan(pr, i, b);
        if (!s) continue;
        if (lo == null || s.start < lo) lo = s.start;
        if (hi == null || s.end > hi) hi = s.end;
      }
      return [lo, hi];
    };
    return [sh.p, { sh, pg: phaseGroupOf(sh.rows), span }] as const;
  }));
  const at = new Map<string, { p: string; i: number }>();
  for (const [p, ids] of g.bySheet) ids.forEach((id, i) => at.set(id, { p, i }));
  const endOf = (id: string): (LinkEnd & { s: number | null; e: number | null }) | null => {
    const x = at.get(id);
    const inf = x && info.get(x.p);
    if (!x || !inf) return null;
    const [s, e] = inf.span(x.i);
    return { pkg: inf.sh.pkg, blok: null, phase: inf.pg.phase[x.i], group: inf.pg.group[x.i], s, e };
  };
  const out: WorkLink[] = [];
  for (const [dep, edges] of g.pre) {
    const b = endOf(dep);
    if (!b) continue;
    for (const ed of edges) {
      const a = ed.to ? endOf(ed.to) : null;
      if (!a) continue;
      /* Хос нэг id (чиглэлгүй) — хоёр хүн хоёр талд зэрэг хадгалсан ч нэг холбоо гэж тоолно */
      out.push({ id: `x:${[dep, ed.to].sort().join('~')}`, a, b, ss: false, viol: false, und: true });
    }
  }
  return out;
}

/** Багцын хуудасны түлхүүр (`bagtsKey(PKGS.group)`) — блокийн мөрийн `pkg`-ээс, блокгүй бол багцын мөрийнхөөс */
export const sheetKeyOf = (pk: PkgInfo): string => bagtsKey((pk.blocks[0] ?? pk.node).pkg ?? '');

/** Түвшин бүрийн мөрийн `lk` — `buildL*`/`buildLook` эдгээрээр тэмдэглэнэ */
export const LK = {
  node: (n: PlanNode) => `n:${n.index}`,
  pkg: (pk: PkgInfo) => `p:${sheetKeyOf(pk)}`,
  phase: (pk: PkgInfo, ph: string) => `f:${sheetKeyOf(pk)}#${ph}`,
  block: (b: PlanNode) => `b:${blockKeyFor(b.pkg, b.blok ?? '')}`,
  group: (b: PlanNode, gr: string) => `g:${blockKeyFor(b.pkg, b.blok ?? '')}#${gr}`,
};

/** Төгсгөлийн мөрийн нэр дэвшигчид (нарийнаас бүдүүн) — `LK`-тай ижил хэлбэр */
function candidatesOf(e: LinkEnd, lvl: number, l1: ReadonlyMap<string, string[]>): string[] {
  const p = `p:${e.pkg}`;
  if (lvl === 1) return l1.get(e.pkg) ?? [];
  if (lvl === 2) return [p];
  if (lvl === 3) return e.phase ? [`f:${e.pkg}#${e.phase}`, p] : [p];
  const out: string[] = [];
  const bk = e.blok != null ? `${e.pkg}|${e.blok}` : null;
  if (lvl >= 5 && bk && e.group) out.push(`g:${bk}#${e.group}`);
  if (bk) out.push(`b:${bk}`);
  if (e.phase) out.push(`f:${e.pkg}#${e.phase}`);
  out.push(p);
  return out;
}

/**
 * Түвшний мөр хоорондын холбоос (цэвэр) — ажлын холбоосыг нэр дэвшигчийн хосоор нэгтгэнэ. L1-д багцын мөр байхгүй тул
 * багцын модны өвгүүдээр (чиглэл · дэд чиглэл).
 */
export function levelLinks(links: readonly WorkLink[], lvl: number, pkgs: readonly PkgInfo[]): RowLink[] {
  const l1 = new Map<string, string[]>();
  if (lvl === 1) {
    for (const pk of pkgs) {
      const chain: string[] = [];
      for (let x: PlanNode | null = pk.node; x; x = x.parent) chain.push(LK.node(x));
      l1.set(sheetKeyOf(pk), chain);
    }
  }
  const memo = new Map<LinkEnd, string[]>();
  const cand = (e: LinkEnd) => {
    let c = memo.get(e);
    if (!c) { c = candidatesOf(e, lvl, l1); memo.set(e, c); }
    return c;
  };
  const m = new Map<string, RowLink>();
  for (const w of links) {
    const from = cand(w.a);
    const to = cand(w.b);
    if (!from.length || !to.length) continue;
    /* Чиглэлгүй (Багцын хамаарал) ба Хуваарийн уялдааг тусад нь — нийлбэл сумтай болж, тоо холилдоно */
    const k = `${w.und ? 'u' : 'd'}|${from.join(',')}>${to.join(',')}`;
    let x = m.get(k);
    if (!x) { x = { from, to, ids: new Set(), ss: new Set(), viol: new Set(), und: new Set() }; m.set(k, x); }
    x.ids.add(w.id);
    if (w.ss) x.ss.add(w.id);
    if (w.viol) x.viol.add(w.id);
    if (w.und) x.und.add(w.id);
  }
  return [...m.values()];
}

/** Блокийн түлхүүр — Excel-ийн «Багц-4.2» + «6/1» → «БАГЦ42|6/1» (`projectPlanInputs.blockKeyOf`-тэй ижил) */
export const blockKeyFor = (pkg: string | null | undefined, blok: string): string => buildingKey(pkg ?? '', blok);

/**
 * БЛОКГҮЙ (шугам сүлжээ · дэд бүтэц) багцын дэд бүлэг — бөглөх хуудасны синтетик «Ажил» блокоос (2026-10-30,
 * «Хуваарь»-тай ижил). Блоктой багц эсвэл хуудасгүй бол null.
 */
export function infraDetail(detail: ReadonlyMap<string, BlockDetail> | null, pk: PkgInfo): BlockDetail | null {
  if (!detail || pk.blocks.length) return null;
  return detail.get(blockKeyFor(pk.node.pkg, SYNTHETIC_BLOCK)) ?? null;
}

/* ══════════════════ 8. Мөрийн загварууд ══════════════════ */

/** Гантын мөр */
export type GRow =
  | { t: 'section'; id: string; name: string; depth: number }
  | {
    t: 'bar'; id: string; name: string; depth: number;
    start: number | null; end: number | null;
    actual: number | null; planned: number | null; status: BarStatus;
    /** Жин (0–100) — нэрийн ард «(77.5%)» */
    w?: number | null;
    strong?: boolean;
    /** Огноо нь өвөг мөрийнх (өөрийн хуваарьгүй) */
    inh?: boolean;
    /** Огноо нь үе шатын ҮНДСЭН баганых биш (гэрээ/газар/гүйцэтгэгчийн өөр хос) — төлөвлөгөөт хувийн суурь биш */
    alt?: boolean;
    /** Дуусах огнооны таамаг (`forecastEnd`) */
    fc?: number | null;
    /** Холбоосын түлхүүр (`LK`, `levelLinks`) */
    lk?: string;
  }
  | { t: 'ms'; id: string; name: string; depth: number; at: number | null; status: MsStatus }
  | { t: 'note'; id: string; name: string; depth: number };

/** Тэнхлэгт багтах таамгийн дээд хязгаар — мөрийн дуусах огнооноос хойш 24 сар (2089 оны таамаг 65 жилийн тэнхлэг гаргадаг байв) */
const FC_AXIS_MAX_DAYS = 730;

/** Гантын мөрүүдийн тэнхлэг; хязгаараас хэтэрсэн таамаг баганад үлдэнэ, тэнхлэгийг сунгахгүй (тэмдэг нь зурагдахгүй) */
export function ganttAxis(rows: readonly GRow[], today: number): Axis | null {
  const ds: (number | null)[] = [today];
  for (const r of rows) {
    if (r.t === 'bar') ds.push(r.start, r.end, r.fc != null && r.end != null && r.fc <= r.end + FC_AXIS_MAX_DAYS * DAY ? r.fc : null);
    else if (r.t === 'ms') ds.push(r.at);
  }
  return axisOf(ds, 1);
}

/** Milestone-ийн огноо — мөрийн `objectid`-оор (2026-11-05: `dd_kod` 34 кодод давхардсан тул кодоор хайвал буруу мөр авна) */
export type Mark = {
  /** `ashiglalt_ognoo` */
  handover: number | null;
  /** `zahiramj_ognoo` (L2 «Захирамж») */
  order?: number | null;
  /** `zahiramj_dugaar` («А/736») */
  orderNo?: string | null;
};
/** `PlanStoredRow.objectid` → Mark */
export type Marks = ReadonlyMap<number, Mark>;

const nameOf = (n: PlanNode): string => String(n.row?.ajil_uilchilgee ?? '').trim();

function barRow(
  res: ProjectPlan['result'], n: PlanNode, id: string, name: string, depth: number, today: number,
  opts: { strong?: boolean; phase?: PhaseKind; noFc?: boolean; lk?: string } = {},
): GRow {
  const v = res.values.get(n);
  const phase = opts.phase ?? n.phase;
  const key = SPAN_ORDER[phase][0];
  const [ca, cb] = SPAN_COLS[key];
  let [s, e] = cleanSpan(v?.[ca] as number | null | undefined, v?.[cb] as number | null | undefined);
  let inh = false, alt = false;
  if (s == null) {
    const col = STORED_COL[key];
    for (let x = n.parent; x && x.row; x = x.parent) {
      [s, e] = cleanSpan(x.row[`${col}_ehleh`], x.row[`${col}_duusah`]);
      if (s != null) { inh = true; break; }
    }
  }
  if (s == null) {
    [s, e] = spanOf(v, phase);
    alt = s != null;
  }
  const actual = v?.S ?? null;
  const planned = plannedOf(v, phase);
  return {
    t: 'bar', id, name, depth, start: s, end: e, actual, planned,
    status: barStatus(s, e, actual, planned, today, !alt), strong: opts.strong, inh, alt,
    /* Нэгтгэл мөрд таамаг БАЙХГҮЙ: олон багц эхлээгүй тул хурд нь утгагүй, багцаасаа ч эрт дуусах огноо гардаг байв */
    fc: opts.noFc ? null : forecastEnd(s, actual, today),
    ...(opts.lk ? { lk: opts.lk } : {}),
  };
}

/**
 * Гэрээтэй (`geree_ognoo`/`geree_dugaar`) мөрийн 182-д хадгалсан дуусах огноо — `linkPlanDates` блокгүй навчны H/I-г хуудасны
 * хоосон гэрээний огноогоор дардаг тул milestone түүхий мөрөөс уншина. Төлөвлөгөөт хувь (N/O) үүнээс хамаарахгүй.
 * Гэрээгүй мөрийн огноо нь төлөвлөгөө тул «Гэрээний дуусах огноо» болохгүй.
 */
function signedEnds(plan: ProjectPlan): (n: PlanNode) => number | null {
  const byOid = new Map((plan.stored ?? []).map((r) => [r.objectid, r] as const));
  return (n) => {
    const r = n.row;
    if (!r || (r.geree_ognoo == null && !String(r.geree_dugaar ?? '').trim())) return null;
    return saneDate(byOid.get(r.objectid)?.guits_duusah);
  };
}

/**
 * L1 — МАСТЕР: төслийн нийт (+ гэрээний дуусах), барилга угсралтын чиглэл бүр (+ гэрээний дуусах).
 * Багцгүй бүлэг чиглэлийн (Инженерийн дэд бүтэц) дэд бүлгүүд нэг түвшин доош.
 */
export function buildL1(plan: ProjectPlan, today: number): GRow[] {
  const { tree, result: res } = plan;
  const rows: GRow[] = [];
  const rv = res.values.get(tree.root);
  const signedEnd = signedEnds(plan);
  /** Чиглэлийн хамгийн хожуу гэрээний дуусах огноо (`signedEnd`) */
  const latestSigned = (n: PlanNode): number | null => n.children.reduce<number | null>((hi, c) => {
    const v = latestSigned(c);
    return v != null && (hi == null || v > hi) ? v : hi;
  }, signedEnd(n));
  rows.push(barRow(res, tree.root, 'L1.1', tr('Төслийн нийт'), 0, today, { strong: true, phase: 'other', noFc: true }));
  rows.push({ t: 'ms', id: 'L1.1.1', name: tr('Гэрээний дуусах огноо'), depth: 1, at: rv?.I ?? null, status: milestoneStatus(rv?.I ?? null, doneOf(rv?.S), today) });
  const works = worksNode(tree);
  if (works) {
    rows.push({ t: 'section', id: 'L1.2', name: tr('Барилга угсралтын чиглэл'), depth: 0 });
    works.children.forEach((d, i) => {
      const id = `L1.2.${i + 1}`;
      const v = res.values.get(d);
      const ctEnd = v?.I ?? latestSigned(d);
      rows.push(barRow(res, d, id, nameOf(d), 1, today, { strong: true, noFc: true, lk: LK.node(d) }));
      rows.push({ t: 'ms', id: `${id}.0`, name: tr('Гэрээний дуусах огноо'), depth: 2, at: ctEnd, status: milestoneStatus(ctEnd, doneOf(v?.S), today) });
      if (!isPkgKey(ownKey(d))) {
        d.children
          .filter((c) => c.children.length && !isPkgKey(ownKey(c)))
          .forEach((c, j) => rows.push(barRow(res, c, `${id}.${j + 1}`, nameOf(c), 2, today, { noFc: true, lk: LK.node(c) })));
      }
    });
  }
  return rows;
}

/** Огноо өнгөрсөн бол биелсэн гэж үзэх milestone (захирамж · гэрээ байгуулсан) — огноо алга бол «мэдээлэлгүй» */
const pastMs = (id: string, name: string, at: number | null, today: number): GRow => ({
  t: 'ms', id, name, depth: 1, at, status: at == null ? 'none' : milestoneStatus(at, at <= today, today),
});

const ELEV_RX = /өндөржилт/i;
const ADDENDUM_RX = /нэмэлт\s*гэрээ/i;

/** Хэрэглэгчийн тавьсан milestone (L2-д) — `at`: таамаг огноо (байхгүй бол хяналтын огноо); `late`: хоцролт > 0 */
export type UserMs = { name: string; at: number | null; late: boolean };
/** Багцын түлхүүр (`sheetKeyOf`) → milestone-ууд */
export type UserMsMap = ReadonlyMap<string, readonly UserMs[]>;

/**
 * L2 — ҮЕ ШАТ / MILESTONE: төслийн ерөнхий + багц бүрийн 7 мөр
 * (захирамж · зураг төсөл · сонгон · зөвшөөрөл · барилга · гэрээ дуусах · ашиглалт).
 */
export function buildL2(plan: ProjectPlan, pkgs: readonly PkgInfo[], marks: Marks | null, today: number, userMs?: UserMsMap | null): GRow[] {
  const { tree, result: res } = plan;
  const rows: GRow[] = [];
  const idx = phaseIndex(tree);
  const signedEnd = signedEnds(plan);
  rows.push({ t: 'section', id: 'L2.1', name: tr('Төслийн ерөнхий'), depth: 0 });
  let i = 0;
  const tezu = tree.root.children.find((p) => p.phase === 'tezu');
  if (tezu) rows.push(barRow(res, tezu, `L2.1.${++i}`, nameOf(tezu), 1, today));
  const elev = tree.nodes.find((n) => ELEV_RX.test(nameOf(n)) && (n.row?.zahiramj_ognoo != null || !!n.row?.zahiramj_dugaar));
  const elevNo = String(elev?.row?.zahiramj_dugaar ?? '').trim();
  rows.push(pastMs(
    `L2.1.${++i}`, elevNo ? tr('Өндөржилтийн захирамж {0}', elevNo) : tr('Өндөржилтийн захирамж'),
    elev?.row?.zahiramj_ognoo ?? null, today,
  ));
  const add = tree.nodes.find((n) => ADDENDUM_RX.test(nameOf(n)));
  rows.push(pastMs(
    `L2.1.${++i}`, add ? nameOf(add) : tr('Өндөржилтийн нэмэлт гэрээ'),
    add?.row?.geree_ognoo ?? (add ? res.values.get(add)?.I ?? null : null), today,
  ));
  pkgs.forEach((pk, j) => {
    const id = `L2.${j + 2}`;
    rows.push({ t: 'section', id, name: pk.label, depth: 0 });
    let k = 0;
    const next = () => `${id}.${++k}`;
    const son = idx.get('songon')?.get(pk.key);
    /* мөрийн objectid-оор — `dd_kod` давхардсан (5.2.1.1.1 долоон багцад, «3» хоёр үе шатад) тул кодоор биш */
    const mk = (n: PlanNode | undefined) => (n?.row?.objectid != null ? marks?.get(n.row.objectid) : undefined);
    /* Захирамж — мөрийн өөрийн `zahiramj_*` (гараар засагдана) › тусдаа уншсан milestone */
    const own = [pk.node, son].find((n) => n?.row?.zahiramj_ognoo != null || !!n?.row?.zahiramj_dugaar)?.row;
    const ord = [mk(pk.node), mk(son)].find((m) => m?.order != null) ?? mk(pk.node) ?? mk(son);
    const ordAt = own?.zahiramj_ognoo ?? ord?.order ?? null;
    const ordNo = String(own?.zahiramj_dugaar ?? ord?.orderNo ?? '').trim();
    rows.push({
      t: 'ms', id: next(), name: ordNo ? `${tr('Захирамж')} ${ordNo}` : tr('Захирамж'), depth: 1, at: ordAt,
      status: marks == null && ordAt == null ? 'none' : milestoneStatus(ordAt, ordAt != null && ordAt <= today, today),
    });
    const zur = idx.get('zurag')?.get(pk.key);
    if (zur) rows.push(barRow(res, zur, next(), tr('Зураг төсөл'), 1, today));
    if (son) {
      const v = res.values.get(son);
      const signed = son.row?.geree_ognoo ?? pk.node.row?.geree_ognoo ?? null;
      const at = signed ?? v?.I ?? null;
      /* Гэрээ байгуулсан огноо өнгөрсөн = сонгон шалгаруулалт дууссан */
      const done = signed != null && signed <= today ? true : doneOf(v?.S);
      rows.push({
        t: 'ms', id: next(), name: tr('Сонгон шалгаруулалт (гэрээ байгуулсан)'), depth: 1, at,
        status: marks == null && at == null ? 'none' : milestoneStatus(at, done, today),
      });
    }
    const zov = idx.get('zovshoorol')?.get(pk.key);
    if (zov) {
      const v = res.values.get(zov);
      const at = v?.I ?? null;
      rows.push({ t: 'ms', id: next(), name: tr('Зөвшөөрөл (барилгын ажлын)'), depth: 1, at, status: milestoneStatus(at, doneOf(v?.S), today) });
    }
    const cv = res.values.get(pk.node);
    const built = doneOf(cv?.S);
    rows.push(barRow(res, pk.node, next(), tr('Барилга ажил'), 1, today, { strong: true, lk: LK.pkg(pk) }));
    const ctEnd = cv?.I ?? signedEnd(pk.node);
    rows.push({ t: 'ms', id: next(), name: tr('Гэрээний дуусах огноо'), depth: 1, at: ctEnd, status: milestoneStatus(ctEnd, built, today) });
    const ho = pk.node.row?.ashiglalt_ognoo ?? mk(pk.node)?.handover ?? null;
    rows.push({
      t: 'ms', id: next(), name: tr('Ашиглалтад оруулах'), depth: 1, at: ho,
      status: marks == null && ho == null ? 'none' : milestoneStatus(ho, built, today),
    });
    /* 2026-12-08: хэрэглэгчийн тавьсан milestone («Хуваарь» → «Milestone») — өгөгдөлд хадгалсан таамаг огноогоор */
    for (const u of userMs?.get(sheetKeyOf(pk)) ?? []) {
      rows.push({ t: 'ms', id: next(), name: u.name, depth: 1, at: u.at, status: u.late ? 'late' : milestoneStatus(u.at, null, today) });
    }
  });
  return rows;
}

/**
 * L3 — ХЯНАЛТЫН ХУВААРЬ: багц бүрд «Зураг төсөл» (дэд шатууд) ба «Барилга угсралт» (нийт + бөглөх хуудасны
 * Б1…Б5, жинтэй). `detail` = null → хуудас ачаалагдаж байна/унасан (дэд үе шатгүйгээр).
 */
export function buildL3(
  plan: ProjectPlan, pkgs: readonly PkgInfo[], detail: ReadonlyMap<string, BlockDetail> | null, today: number,
): GRow[] {
  const { tree, result: res } = plan;
  const idx = phaseIndex(tree);
  const rows: GRow[] = [];
  pkgs.forEach((pk, j) => {
    const id = `L3.${j + 1}`;
    rows.push({ t: 'section', id, name: pk.label, depth: 0 });
    const zur = idx.get('zurag')?.get(pk.key);
    rows.push({ t: 'section', id: `${id}.1`, name: tr('Зураг төсөл'), depth: 1 });
    if (!zur) rows.push({ t: 'note', id: `${id}.1.0`, name: tr('Зураг төслийн мөр алга'), depth: 2 });
    else if (!zur.children.length) rows.push(barRow(res, zur, `${id}.1.1`, tr('Зураг төсөл'), 2, today));
    else zur.children.forEach((c, k) => rows.push(barRow(res, c, `${id}.1.${k + 1}`, nameOf(c), 2, today)));
    rows.push({ t: 'section', id: `${id}.2`, name: tr('Барилга угсралт'), depth: 1 });
    rows.push(barRow(res, pk.node, `${id}.2.1`, tr('Барилга угсралт — нийт'), 2, today, { strong: true, lk: LK.pkg(pk) }));
    if (detail) {
      /* Блоктой — блок бүрийн «Б.»-ийн дэд үе шат, блокийн жингээр (F); блокгүй (шугам сүлжээ) — «Ажил» блокийнх */
      /* 2026-11-05: ТАЙЛАНГҮЙ блок (хуудсанд «Б.» алга) — «нийт» мөр түүнийг 0% гэж жигнэдэг тул дэд үе шатад ч 0%-аар
         (бүтэц нь тайлантай блокийнх) оруулна; урьд нь орхигдож Σ(жин × гүйцэтгэл) нийтээс их гарч байв (Багц 3.1 0.5↔0.05) */
      const got = pk.blocks.map((b) => ({ b, gs: detail.get(blockKeyFor(b.pkg, b.blok!))?.phases }));
      const tpl = got.find((x) => x.gs)?.gs;
      const list: WeightedPhases[] = pk.blocks.length
        ? got.flatMap(({ b, gs }) => {
          const bv = res.values.get(b);
          const w = bv?.F ?? null;
          /* хуудсанд мөр нь бий, гүйцэтгэл нь бөглөгдөөгүй блок — блокийн S (0) шиг 0%-аар */
          /* 2026-11-24: S мэдэгдэхгүй блок ч 0%-аар (null = 0%) — урьд нь null үлдэж дунджаас хасагддаг байв */
          if (gs) return [{ gs: gs.map((g) => (g.actual == null ? { ...g, actual: 0 } : g)), w }];
          if (!tpl) return [];
          return [{ gs: tpl.map((g) => ({ no: g.no, name: g.name, weight: g.weight, start: null, end: null, actual: 0, planned: null })), w }];
        })
        : [infraDetail(detail, pk)?.phases].filter((x): x is SubGroup[] => !!x).map((gs) => ({ gs, w: null }));
      if (!list.length && pk.blocks.length) rows.push({ t: 'note', id: `${id}.2.0`, name: tr('Бөглөх хуудасны дэд үе шат олдсонгүй'), depth: 2 });
      mergePhases(list).forEach((g, k) => rows.push({
        t: 'bar', id: `${id}.2.${k + 2}`, name: g.name || g.no, depth: 2, w: g.weight,
        start: g.start, end: g.end, actual: g.actual, planned: g.planned ?? null,
        status: barStatus(g.start, g.end, g.actual, g.planned ?? null, today),
        fc: forecastEnd(g.start, g.actual, today),
        lk: LK.phase(pk, phaseKey(g.no, g.name)),
      }));
    }
  });
  return rows;
}

/** Хүснэгтийн (heatmap) мөр */
export type HRow = {
  id: string;
  name: string;
  kind: 'total' | 'cum' | 'block' | 'group';
  /** Жин 0–100 */
  w: number | null;
  start: number | null;
  end: number | null;
  /** Бодит гүйцэтгэл 0–100 */
  actual: number | null;
  cells: (number | null)[];
  /** Харагдах багануудын нийлбэр (L5/L6) */
  sum?: number | null;
  /** Нүдний оронд харагдах тайлбар («Хуваарь хуваарилагдаагүй») — бүх нүд null үед */
  note?: string;
  /** Холбоосын түлхүүр (`LK`, `levelLinks`) */
  lk?: string;
};
/** `note` — багцын тооцооны арга (толгойд), `methodNote` */
export type HSection = { pkg: PkgInfo; rows: HRow[]; note?: string };

const hRowOf = (res: ProjectPlan['result'], n: PlanNode, id: string, name: string, kind: HRow['kind'], cells: (number | null)[]): HRow => {
  const v = res.values.get(n);
  const [s, e] = spanOf(v, 'barilga');
  return { id, name, kind, w: kind === 'block' ? v?.F ?? null : null, start: s, end: e, actual: v?.S ?? null, cells };
};

/**
 * БАГЦЫН ТООЦООНЫ АРГА (L4–L6 толгой, 2026-10-30 — `Level planning_261021` загвар): сарын төлөвлөгөө хаанаас бодогдсон.
 */
export function methodNote(plan: ProjectPlan, pk: PkgInfo): string {
  const hasPlan = !!plan.monthly.get(pk.node)?.some((v) => v != null && v > 0);
  if (pk.blocks.length) {
    return hasPlan ? tr('Хуваарийн сарын төлөвлөгөө — блокуудын жигнэсэн дүн') : tr('Блокуудын хуваарь хуваарилагдаагүй');
  }
  if (SHEET_PKGS.any.has(pkgKeyOf(pk.node.pkg ?? ''))) {
    return hasPlan ? tr('Хуваарийн төлөвлөгөө') : tr('Хуваарь хуваарилагдаагүй');
  }
  return hasPlan ? tr('Гэрээний огнооны хооронд шугаман тооцоо') : tr('Гүйцэтгэлийн хүснэгтгүй — хуваарь байхгүй');
}

/** Сарын эхний өдөр (UTC) — `months` нь сарын сүүлийн өдөр */
const monthStart = (ms: number): number => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };

/**
 * Шугам сүлжээ · дэд бүтцийн (блокгүй) багцын ДЭД АЖИЛ — «Ажил» блокийн дэд бүлэг, огнооны хооронд шугаман.
 * Огноогүй бол нүд null + «Хуваарь хуваарилагдаагүй».
 */
function infraRows(detail: ReadonlyMap<string, BlockDetail> | null, pk: PkgInfo, id: string, cols: readonly Col[], withSum: boolean): HRow[] {
  const d = infraDetail(detail, pk);
  /* «Б.»-ийн шууд хүүхдүүд (Дулааны шугам · Ариутгах татуурга …) — загварынх; Б1-ийн задаргаа (хэсэг тус бүр) хэт нарийн */
  return (d?.phases ?? []).map((g, gi) => {
    const dated = g.start != null && g.end != null;
    const cells = cols.map((c) => (dated ? linearShare(g.weight, g.start, g.end, c.from, c.days) : null));
    return {
      id: `${id}.g${gi + 1}`, name: g.name || g.no, kind: 'group', w: g.weight,
      start: g.start, end: g.end, actual: g.actual, cells, lk: LK.phase(pk, phaseKey(g.no, g.name)),
      ...(withSum ? { sum: sumAll(cells) } : {}),
      ...(dated ? {} : { note: tr('Хуваарь хуваарилагдаагүй') }),
    };
  });
}

/**
 * L4 — САРЫН HEATMAP: багц бүрд «Багцын нийт» (сар бүрийн өсөлт), «Өсөх дүн» (хуримтлагдсан), блок бүр; блокгүй
 * багцад дэд ажлууд (`detail` өгвөл). Багана = `plan.months` (бүтэн тэнхлэг) — харагдац `activeRange`-аар тайрна.
 */
export function buildL4(plan: ProjectPlan, pkgs: readonly PkgInfo[], detail: ReadonlyMap<string, BlockDetail> | null = null): HSection[] {
  const { result: res, monthly, months } = plan;
  const empty = months.map(() => null);
  const mcols: Col[] = months.map((m) => ({ from: monthStart(m), days: daysInMonth(m) }));
  return pkgs.map((pk, j) => {
    const id = `L4.${j + 1}`;
    const cum = monthly.get(pk.node) ?? empty;
    const rows: HRow[] = [
      { ...hRowOf(res, pk.node, `${id}.0`, tr('Багцын нийт'), 'total', increments(cum)), lk: LK.pkg(pk) },
      { ...hRowOf(res, pk.node, `${id}.c`, tr('Өсөх дүн'), 'cum', [...cum]), actual: null, start: null, end: null },
      ...pk.blocks.map((b, k) => ({ ...hRowOf(res, b, `${id}.${k + 1}`, b.blok!, 'block', increments(monthly.get(b) ?? empty)), lk: LK.block(b) })),
      ...infraRows(detail, pk, id, mcols, false),
    ];
    return { pkg: pk, rows, note: methodNote(plan, pk) };
  });
}

/**
 * L5/L6 — LOOK-AHEAD: багцын нийт · блок (сарын хувь өдөрт жигд) · дэд бүлэг (шугаман) — `cols` баганаар.
 * `detail` = null → дэд бүлэггүй (хуудас ачаалагдаж байна/унасан).
 */
export function buildLook(
  plan: ProjectPlan, pkgs: readonly PkgInfo[], detail: ReadonlyMap<string, BlockDetail> | null,
  cols: readonly Col[], withGroups = true,
): HSection[] {
  const { result: res, monthly, months } = plan;
  const empty = months.map(() => null);
  const seriesCells = (n: PlanNode) => {
    const rate = dailyRate(months, increments(monthly.get(n) ?? empty));
    return cols.map((c) => sumDays(rate, c.from, c.days));
  };
  return pkgs.map((pk, j) => {
    const id = `L${cols[0]?.days === 1 ? 6 : 5}.${j + 1}`;
    const tot = hRowOf(res, pk.node, `${id}.0`, tr('Багцын нийт'), 'total', seriesCells(pk.node));
    const rows: HRow[] = [{ ...tot, sum: sumAll(tot.cells), lk: LK.pkg(pk) }];
    pk.blocks.forEach((b, k) => {
      const br = hRowOf(res, b, `${id}.${k + 1}`, b.blok!, 'block', seriesCells(b));
      rows.push({ ...br, sum: sumAll(br.cells), lk: LK.block(b) });
      if (!withGroups || !detail) return;
      const d = detail.get(blockKeyFor(b.pkg, b.blok!));
      d?.groups.forEach((g, gi) => {
        const cells = cols.map((c) => linearShare(g.weight, g.start, g.end, c.from, c.days));
        rows.push({
          id: `${id}.${k + 1}.${gi + 1}`, name: g.name || g.no, kind: 'group', w: g.weight,
          start: g.start, end: g.end, actual: g.actual, cells, sum: sumAll(cells), lk: LK.group(b, phaseKey(g.no, g.name)),
        });
      });
    });
    if (withGroups) rows.push(...infraRows(detail, pk, id, cols, true));
    return { pkg: pk, rows, note: methodNote(plan, pk) };
  });
}

/* ══════════════════ 9. Ачаалагч ══════════════════ */

const F = CASHFLOW_NEW.fields;

/** Date (epoch ms) эсвэл DateOnly («2025-09-25») → UTC шөнө дунд; бусад → null */
export function dateIn(v: unknown): number | null {
  if (typeof v === 'number') return saneDate(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '').trim());
  return m ? saneDate(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}
const attr = (a: Record<string, unknown>, name: string): unknown => {
  if (name in a) return a[name];
  const lo = name.toLowerCase();
  for (const k of Object.keys(a)) if (k.toLowerCase() === lo) return a[k];
  return undefined;
};

/**
 * Milestone-ийн огноо — `ashiglalt_ognoo` (импортын шинэ талбар) ба захирамж (`zahiramj_ognoo` ·
 * `zahiramj_dugaar` — мөнгөний мөрд импорт ХАДГАЛДАГ). `loadProjectPlan` эдгээрийг уншдаггүй тул тусад нь НЭГ
 * асуулгаар (зөвхөн утгатай мөр). Түлхүүр — `objectid` (кодоор бол давхардсан кодын өөр мөрийн огноо ирнэ).
 */
async function fetchMarks(): Promise<Map<number, Mark>> {
  const rows = await queryFeatures(CASHFLOW_NEW.url, {
    where: `${F.ddKod} IS NOT NULL AND (${F.handoverDate} IS NOT NULL`
      + ` OR ${F.orderDate} IS NOT NULL OR ${F.orderNo} IS NOT NULL)`,
    outFields: [CASHFLOW_NEW.oid, F.ddKod, F.handoverDate, F.orderDate, F.orderNo],
  });
  const out = new Map<number, Mark>();
  for (const r of rows) {
    const a = r as Record<string, unknown>;
    const k = Number(attr(a, CASHFLOW_NEW.oid));
    if (!Number.isFinite(k) || out.has(k)) continue;
    const no = String(attr(a, F.orderNo) ?? '').trim();
    out.set(k, {
      handover: dateIn(attr(a, F.handoverDate)),
      order: dateIn(attr(a, F.orderDate)), orderNo: no || null,
    });
  }
  return out;
}
const loadMarks = cached(fetchMarks, SESSION_TTL_MS, ['CASHFLOW_NEW']);

export type LevelData = {
  plan: ProjectPlan;
  /** null = milestone-ийн огноо уншигдсангүй (`failed`-д) */
  marks: Marks | null;
  /** Ачаалсан агшин (ms) — «өнөөдөр» (render дотор `Date.now()` цэвэр бус) */
  at: number;
  failed: string[];
};

/** Харагдацын үндсэн өгөгдөл — төслийн төлөвлөгөө + milestone огноо */
export async function loadLevelData(): Promise<LevelData> {
  const at = Date.now();
  /* 2026-11-27 (засвар): «өнөөдөр» = Улаанбаатарын өдөр (`ubToday`) — бусад бүх дэлгэц ба энэ хуудасны `fetchSheetDetail`-тэй
     ижил; хөтчийн цагийн бүс БИШ (өөр бүсэд төлөвлөсөн % · төлөв нэг өдрөөр зөрдөг байв) */
  const plan = await loadProjectPlan(ubToday(at));
  if (plan.empty) return { plan, marks: null, at, failed: plan.failed };
  let marks: Marks | null = null;
  const failed = [...plan.failed];
  try { marks = await loadMarks(); } catch (e) {
    failed.push('milestones');
    console.warn('[selbe] 6 түвшний хуваарь: milestone огноо уншигдсангүй', e);
  }
  return { plan, marks, at, failed };
}

/**
 * Унасан эхийн ДОТООД КОД → хүнд ойлгогдох нэр (анхааруулгын мөрөнд).
 */
const FAIL_TEXT: Record<string, () => string> = {
  milestones: () => tr('Чухал үе шатын огноо'),
  actual: () => tr('Гүйцэтгэл'),
  blockProgress: () => tr('Блокийн гүйцэтгэл'),
  blockUniverse: () => tr('Блокийн жагсаалт'),
  infraProgress: () => tr('Дэд бүтцийн гүйцэтгэл'),
  schedule: () => tr('Хуваарь'),
  land: () => tr('Газар чөлөөлөлт'),
  parcels: () => tr('Нэгж талбар'),
  footprints: () => tr('Барилгын ул мөр'),
};
const pkgLabel = (k: string): string => PKGS.find((p) => p.key === k)?.label ?? k;
export function failLabel(code: string): string {
  const i = code.indexOf(':');
  if (i < 0) return FAIL_TEXT[code]?.() ?? code;
  const kind = code.slice(0, i);
  const k = code.slice(i + 1);
  if (kind === 'sheet') return tr('{0} бөглөх хуудас', pkgLabel(k));
  if (kind === 'schedule') return tr('{0} хуваарь', pkgLabel(k));
  if (kind === 'land') return tr('{0} газар чөлөөлөлт', k);
  return code;
}

export type SheetDetail = {
  blocks: Map<string, BlockDetail>;
  /** Уншигдаагүй хуудсууд (`sheet:b1_9f`) — тэр багцын блокууд дэд бүлэггүй */
  failed: string[];
  /** Ажлын холбоос — Хуваарийн уялдаа (`sheetLinks`) ба багц хоорондын (`crossLinks`); 6 түвшин бүрт `levelLinks`-ээр */
  links: WorkLink[];
};

/**
 * Бөглөх хуудсуудын дэд бүлэг (L3 · L5 · L6) ба ажлын холбоос (6 түвшин бүрт, 2026-11-13 — тиймээс L1/L2-т ч ачаална).
 */
async function fetchSheetDetail(): Promise<SheetDetail> {
  const today = ubToday();
  const failed: string[] = [];
  const got = await Promise.all(PKGS.map(async (pkg, order) => {
    try {
      const sc = await loadSchema(pkg, pkg.floors != null ? {} : { synthetic: true });
      if (!sc.bld.length) return null;
      const fields = [...new Set([...planFields(sc), ...sc.act, ...sc.obyem, sc.f.des, sc.f.ham, sc.f.bham].filter((x): x is string => !!x))];
      const r = await loadRows(pkg, sc, undefined, fields, { persist: true });
      const calc = computeAll(r.rows, sc.bld.length, today, {}, {}, sc.obyem.map((f) => !!f));
      return { p: pkg.key, group: pkg.group, bld: sc.bld, rows: r.rows, calc, order, bham: sc.f.bham ?? null };
    } catch (e) {
      failed.push(pkg.key);
      console.warn(`[selbe] 6 түвшний хуваарь: ${pkg.key} бөглөх хуудас уншигдсангүй`, e);
      return null;
    }
  }));
  const bad = new Set(PKGS.filter((p) => failed.includes(p.key)).map((p) => bagtsKey(p.group)));
  const ok = got
    .filter((x): x is NonNullable<typeof x> => !!x && !bad.has(bagtsKey(x.group)))
    .sort((a, b) => a.order - b.order);
  const links = [
    ...ok.flatMap((x) => sheetLinks(x.rows, bagtsKey(x.group), x.bld)),
    ...crossLinks(ok.map((x) => ({ p: x.p, pkg: bagtsKey(x.group), rows: x.rows, bld: x.bld, bham: x.bham }))),
  ];
  return { blocks: sheetDetails(ok), failed: failed.map((k) => `sheet:${k}`), links };
}
/* Кэш (5 мин, `live.cached`-ийн дүрэм: унасан · дутуу уншилт хадгалагдахгүй) + гараар хаях `dropSheetDetail` */
let sheetDetailP: Promise<SheetDetail> | null = null;
let sheetDetailAt = 0;
register(() => { sheetDetailP = null; }, ['BAGTS_SHEET']);
export function loadSheetDetail(): Promise<SheetDetail> {
  if (!sheetDetailP || Date.now() - sheetDetailAt > SESSION_TTL_MS) {
    sheetDetailAt = Date.now();
    const mine = fetchSheetDetail();
    sheetDetailP = mine;
    void mine.then((v) => { if (v.failed.length && sheetDetailP === mine) sheetDetailP = null; }, () => { if (sheetDetailP === mine) sheetDetailP = null; });
  }
  return sheetDetailP;
}
/**
 * 2026-11-27 (засвар): зурагдсан холбоос хуучирсан нь илэрвэл («Холбоос засах»-ын граф шинэ, зураас хуучин) санах ойн
 * кэшийг хаяна — дараагийн `loadSheetDetail` хуудсуудыг дахин уншина.
 */
export function dropSheetDetail(): void {
  sheetDetailP = null;
}

/* ══════════════════ Бүлгээр хураах · шүүх (2026-10-29) ══════════════════ */

/**
 * ГАНТЫН ШҮҮЛТҮҮР (L1–L3): `problem` — хоцорсон/хугацаа хэтэрсэн мөр ба хугацаа хэтэрсэн/огноогүй milestone
 * (шийдвэр шаардах); бусад нь `BarStatus`-ийн нэрээр. Хэсэг (`section`) · тайлбар (`note`) мөр өөрөө тохирохгүй —
 * тохирсон мөрийн ӨВӨГ болж л харагдана (бүтэц алдагдахгүй).
 */
export type GFilter = 'all' | 'problem' | 'run' | 'done' | 'todo' | 'none';

const gStatusOk = (r: GRow, f: GFilter): boolean => {
  if (f === 'all') return true;
  if (r.t === 'bar') return f === 'problem' ? r.status === 'late' || r.status === 'behind' : r.status === f;
  if (r.t === 'ms') {
    if (f === 'problem') return r.status === 'late' || r.status === 'missing';
    if (f === 'done') return r.status === 'done';
    if (f === 'todo') return r.status === 'upcoming';
    return f === 'none' && r.status === 'none';
  }
  return false;
};

/** Хүүхэдтэй мөрүүдийн id (дараагийн мөр илүү гүн) — хураах товч тэдэнд л гарна */
export function gParents(rows: readonly GRow[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 1 < rows.length; i += 1) if (rows[i + 1].depth > rows[i].depth) out.add(rows[i].id);
  return out;
}

/**
 * ХАРАГДАХ ГАНТЫН МӨРҮҮД.
 *   · Шүүлт (`q` — нэр/ID-д агуулагдах, том/жижиг үсэг ялгахгүй; `f` — төлөв) идэвхтэй бол тохирсон мөр ба түүний
 *     бүх ӨВӨГ харагдана; хураасныг үл тоомсорлоно — хайсан мөр хураагдсан бүлэг дотор нуугдахгүй.
 *   · Шүүлтгүй бол `collapsed` мөрийн дор (илүү гүн) мөрүүд нуугдана.
 */
export function visibleGantt(rows: readonly GRow[], collapsed: ReadonlySet<string>, q: string, f: GFilter): GRow[] {
  const needle = q.trim().toLowerCase();
  if (!needle && f === 'all') {
    const out: GRow[] = [];
    let hideBelow: number | null = null;
    for (const r of rows) {
      if (hideBelow != null && r.depth > hideBelow) continue;
      hideBelow = null;
      out.push(r);
      if (collapsed.has(r.id)) hideBelow = r.depth;
    }
    return out;
  }
  const keep = new Set<number>();
  const stack: number[] = [];
  rows.forEach((r, i) => {
    while (stack.length && rows[stack[stack.length - 1]].depth >= r.depth) stack.pop();
    const text = !needle || r.name.toLowerCase().includes(needle) || r.id.toLowerCase().includes(needle);
    const hit = text && gStatusOk(r, f);
    if (hit) { keep.add(i); for (const a of stack) keep.add(a); }
    stack.push(i);
  });
  return rows.filter((_, i) => keep.has(i));
}

/** Дэд бүлэгтэй блокийн мөрүүд (`kind: 'group'` дагалдсан) — хураах товч тэдэнд */
export function hBlockParents(sec: HSection): Set<string> {
  const out = new Set<string>();
  sec.rows.forEach((r, i) => { if (r.kind === 'block' && sec.rows[i + 1]?.kind === 'group') out.add(r.id); });
  return out;
}

/**
 * ХАРАГДАХ HEATMAP-ИЙН ХЭСГҮҮД (L4–L6).
 *   · `q` идэвхтэй: багцын нэр тохирвол бүх мөр; эс бөгөөс нэр тохирсон мөрүүд + дэд бүлэг тохирвол түүний блок +
 *     багцын нийт/өсөх дүн (харьцуулах суурь). Тохирох мөргүй багц хасагдана. Хураасныг үл тоомсорлоно.
 *   · `q` хоосон: хураасан багцын мөрүүд нуугдана (толгой үлдэнэ); хураасан блокийн дэд бүлгүүд нуугдана.
 */
export function visibleHeat(
  secs: readonly HSection[], collapsedPkg: ReadonlySet<string>, collapsedBlock: ReadonlySet<string>, q: string,
): HSection[] {
  const needle = q.trim().toLowerCase();
  if (!needle) {
    return secs.map((sec) => {
      if (collapsedPkg.has(sec.pkg.key)) return { ...sec, rows: sec.rows.filter((r) => r.kind === 'total' || r.kind === 'cum') };
      const rows: HRow[] = [];
      let hide = false;
      for (const r of sec.rows) {
        if (r.kind === 'group' && hide) continue;
        hide = r.kind === 'block' && collapsedBlock.has(r.id);
        rows.push(r);
      }
      return { ...sec, rows };
    });
  }
  const out: HSection[] = [];
  for (const sec of secs) {
    if (sec.pkg.label.toLowerCase().includes(needle)) { out.push(sec); continue; }
    const keep = new Set<number>();
    let block = -1;
    sec.rows.forEach((r, i) => {
      if (r.kind === 'block') block = i;
      else if (r.kind !== 'group') block = -1;
      if (!r.name.toLowerCase().includes(needle)) return;
      keep.add(i);
      if (r.kind === 'group' && block >= 0) keep.add(block);
    });
    if (!keep.size) continue;
    sec.rows.forEach((r, i) => { if (r.kind === 'total' || r.kind === 'cum') keep.add(i); });
    out.push({ ...sec, rows: sec.rows.filter((_, i) => keep.has(i)) });
  }
  return out;
}

/* ══════════════════ Тайлан — Excel (2026-10-30) ══════════════════ */

/** Төлвийн нэр — дэлгэц ба тайлан нэг эхээс */
export const BAR_TEXT: Record<BarStatus, () => string> = {
  done: () => tr('Дууссан'),
  late: () => tr('Хугацаа хэтэрсэн'),
  behind: () => tr('Хоцорсон'),
  run: () => tr('Явж байна'),
  todo: () => tr('Эхлээгүй'),
  none: () => tr('Мэдээлэл байхгүй'),
};
export const MS_TEXT: Record<MsStatus, () => string> = {
  done: () => tr('Биелсэн'),
  late: () => tr('Хугацаа хэтэрсэн'),
  upcoming: () => tr('Хүлээгдэж буй'),
  missing: () => tr('Хийгдээгүй'),
  none: () => tr('Мэдээлэл байхгүй'),
};
/** Хугацаа нь өнгөрсөн, гүйцэтгэл 0 — «хийгдээгүй» */
export const notDone = (r: { status: BarStatus; actual: number | null }): boolean =>
  r.status === 'late' && (r.actual ?? 0) <= 1e-9;

const HEAD: XlsxCell = { v: '', s: { bold: true, fill: 'E2E8F0', border: true } };
const hd = (v: string): XlsxCell => ({ ...(HEAD as object), v });
const num1 = (v: number | null | undefined): XlsxCell => (v == null ? null : { v: Math.round(v * 1000) / 1000, s: { numFmt: '0.0' } });

/** Гантын түвшин (L1–L3) → хуудас */
function ganttSheet(name: string, rows: readonly GRow[]): XlsxSheet {
  const out: XlsxCell[][] = [[
    hd(tr('ID')), hd(tr('Ажил, үе шат')), hd(tr('Эхлэх')), hd(tr('Дуусах')), hd(tr('Гүйцэтгэл %')),
    hd(tr('Төлөвлөгөө %')), hd(tr('Таамаг дуусах')), hd(tr('Төлөв')),
  ]];
  for (const r of rows) {
    const ind = { indent: r.depth };
    if (r.t === 'section' || r.t === 'note') {
      out.push([r.id, { v: r.name, s: { bold: r.t === 'section', indent: r.depth, fill: r.t === 'section' ? 'F1F5F9' : undefined } }]);
    } else if (r.t === 'ms') {
      out.push([r.id, { v: r.name, s: ind }, fmtDay(r.at), null, null, null, null, MS_TEXT[r.status]()]);
    } else {
      out.push([
        r.id, { v: r.name, s: { ...ind, bold: !!r.strong } }, fmtDay(r.start), fmtDay(r.end), num1(r.actual), num1(r.planned),
        r.fc == null ? null : fmtDay(r.fc), notDone(r) ? tr('хийгдээгүй') : BAR_TEXT[r.status](),
      ]);
    }
  }
  return { name, rows: out, cols: [10, 56, 12, 12, 12, 12, 14, 18], frozen: { rows: 1, cols: 2 } };
}

/** Heatmap түвшин (L4–L6) → хуудас; `labels` — баганын толгой */
function heatSheet(name: string, secs: readonly HSection[], labels: readonly string[], withSum: boolean): XlsxSheet {
  const out: XlsxCell[][] = [[
    hd(tr('Багц / блок / бүлэг')), hd(tr('Жин %')), hd(tr('Эхлэх')), hd(tr('Дуусах')), hd(tr('Бодит %')),
    ...(withSum ? [hd(tr('Нийлбэр'))] : []), ...labels.map(hd), hd(tr('Тайлбар')),
  ]];
  for (const sec of secs) {
    out.push([{ v: sec.pkg.label, s: { bold: true, fill: 'F1F5F9' } }, ...Array(4 + (withSum ? 1 : 0) + labels.length).fill(null), sec.note ?? null]);
    for (const r of sec.rows) {
      out.push([
        { v: r.name, s: { indent: r.kind === 'group' ? 2 : r.kind === 'block' ? 1 : 0, bold: r.kind === 'total' } },
        num1(r.w), r.start == null ? null : fmtDay(r.start), r.end == null ? null : fmtDay(r.end),
        r.kind === 'cum' ? null : num1(r.actual), ...(withSum ? [num1(r.sum)] : []),
        ...r.cells.map((v) => (v == null ? null : { v: Math.round(v * 10000) / 10000, s: { numFmt: '0.000' } })),
        r.note ?? null,
      ]);
    }
  }
  return { name, rows: out, cols: [44, 8, 12, 12, 9, ...(withSum ? [9] : []), ...labels.map(() => 9), 30], frozen: { rows: 1, cols: 1 } };
}

/**
 * 6 ТҮВШНИЙ ХУВААРЬ → Excel-ийн 6 хуудас (цэвэр). `detail` = null бол дэд бүлэггүй. L4 — ажилтай сарууд л.
 */
export function levelWorkbook(
  d: LevelData, pkgs: readonly PkgInfo[], detail: ReadonlyMap<string, BlockDetail> | null, userMs?: UserMsMap | null,
): XlsxSheet[] {
  const today = ubToday(d.at);
  const l4 = buildL4(d.plan, pkgs, detail);
  const rng = activeRange(l4.flatMap((x) => x.rows.filter((r) => r.kind !== 'cum').map((r) => r.cells)));
  const [lo, hi] = rng ?? [0, -1];
  const l4cut = l4.map((x) => ({ ...x, rows: x.rows.map((r) => ({ ...r, cells: r.cells.slice(lo, hi + 1) })) }));
  const wk = weekCols(today, 12);
  const dy = dayCols(today, 14);
  return [
    ganttSheet('L1', buildL1(d.plan, today)),
    ganttSheet('L2', buildL2(d.plan, pkgs, d.marks, today, userMs)),
    ganttSheet('L3', buildL3(d.plan, pkgs, detail, today)),
    heatSheet('L4', l4cut, d.plan.months.slice(lo, hi + 1).map(fmtMonth), false),
    heatSheet('L5', buildLook(d.plan, pkgs, detail, wk), wk.map((c) => `${fmtMD(c.from)}–${fmtMD(c.from + 6 * DAY)}`), true),
    heatSheet('L6', buildLook(d.plan, pkgs, detail, dy), dy.map((c) => fmtMD(c.from)), true),
  ];
}
