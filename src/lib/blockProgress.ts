/**
 * Барилгын блок бүрийн БАРИЛГА УГСРАЛТЫН АЖЛЫН гүйцэтгэл — газрын зургийн
 * өнгө, tooltip болон баруун самбарын аль алинд ижил эх сурвалж.
 *
 * № баганын Б-ийн МӨРҮҮДИЙГ авна:
 *   «Б.»       → нийт гүйцэтгэл (Бэлтгэл ажил ОРОХГҮЙ)
 *   «Б1»…«Б5»  → дэд үе шатууд (барилгын · халаалт · ус · цахилгаан · холбоо)
 *   «А.»       → Бэлтгэл ажлын гүйцэтгэл (`prep`, 2026-11-05) — ТТБ 5.1.3.1.x блокийн мөрийн S энэ нүднээс
 *                (`projectPlanInputs.prepActualOf`); латин «A.» бичигдсэн хуудсыг ч кирилл «А.» түлхүүрт нэгтгэнэ
 * Эх excel өөрөө дэд үе шатын жингээр бодсон дүн тул энд дахин жигнэхгүй.
 *
 * Нүд бүрээр ХАМГИЙН СҮҮЛИЙН огноог авна: бөглөх хуудас нь өөрчилсөн нүдээ
 * л шинэ огноогоор нэмдэг тул нэг барилгын нүднүүд өөр өөр огноотой байж болно.
 */
import { TASK_SHEET, PROGRESS_LEVELS, buildingKey, blockKey, normalizeTaskNo, isConstructionNo, isPrepNo } from './services';
import { loadSheetRows, sheetBlockKeys, sheetBlocklessKeys } from '@/modules/sheet/sheetRows';
import { childIndexes, type SheetRow } from '@/modules/sheet/bagtsSheet';
import type { Schema } from '@/modules/sheet/bagts.pkg';
import { register, type DataKey } from './dataBus';
import { dayKey } from './format';

const TS = TASK_SHEET.fields;

const t = (v: unknown) => (v == null ? '' : String(v));
const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * ИРЭЭДҮЙН ОГНООНЫ ТАСЛАЛТ — «өнөөдөр» (ОРОН НУТГИЙН «YYYY-MM-DD»).
 */
export const progressCutoff = (ms: number = Date.now()): string => dayKey(ms);
/** Хэмжилтийн огноо таслалтаас хойш уу (ирээдүйн) */
export const isFutureDay = (d: string, today: string): boolean => d > today;

/**
 * Бөглөх хуудсуудаас Б-ийн мөрүүдийг татаж УРТ хэлбэрт задална.
 */
async function fetchConstruction(blockless = false): Promise<Record<string, unknown>[]> {
  const rows = await loadSheetRows({ constructionOnly: true, blockless });
  return rows.map((r) => ({
    [TS.bagts]: r.bagts,
    [TS.no]: r.no,
    [TS.work]: r.work,
    [TS.date]: r.date,
    [TS.block]: r.block,
    [TS.progress]: r.progress,
    sheet: r.sheet,
  }));
}

/**
 * ХУУДСУУДЫН ДАВХАРДАЛГҮЙ БЛОКИЙН ТОО — багцын хуудас бүрд ӨМНӨХ хуудсуудад байхгүй блокийн
 * шошгын тоо (`blockKey`-ээр нормчилж жишнэ).
 */
export function uniqueBlockCounts(blds: readonly (readonly string[])[]): number[] {
  const seen = new Set<string>();
  return blds.map((bld) => {
    let n = 0;
    for (const b of bld) {
      const k = blockKey(b);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      n += 1;
    }
    return n;
  });
}

/** Багцын/хуудасны обьёмын хос — бодит (хуримтлагдсан) ба төлөвлөгөөт. `null` = мэдээлэлгүй (0 БИШ). */
export type ObyemPair = { volume: number | null; volumePlan: number | null };

/**
 * Обьёмын тооцоонд хэрэгтэй баганууд (`loadRows`-ийн `fields`) — `sheetShared.sharedFields(sc, 'variance')`-ийн дэд олонлог.
 */
export const obyemFields = (sc: Schema): string[] => [...new Set([
  sc.f.oid, sc.f.no, sc.f.work, sc.f.gun, sc.f.fillDate, sc.f.vol, ...sc.obyem,
].filter((x): x is string => !!x))];

/**
 * ХУУДАСНЫ ОБЬЁМ — «Б.» (барилга угсралт) мөрийн доорх НАВЧ ажлуудаас (цэвэр функц, `negtgel.check` тулгана).
 */
export function constructionObyem(rows: readonly SheetRow[], hasObyem: readonly unknown[]): ObyemPair {
  const bi = rows.findIndex((r) => isConstructionNo(r.no));
  if (bi < 0) return { volume: null, volumePlan: null };
  const kids = childIndexes(rows as SheetRow[]);
  let volume: number | null = null;
  let volumePlan: number | null = null;
  const stack = [...kids[bi]];
  while (stack.length) {
    const i = stack.pop()!;
    if (kids[i].length) { stack.push(...kids[i]); continue; }
    const r = rows[i];
    if (r.group) continue;
    for (let b = 0; b < hasObyem.length; b += 1) {
      if (!hasObyem[b]) continue;
      const o = r.obyem[b];
      if (o != null && Number.isFinite(o)) volume = (volume ?? 0) + o;
      if (r.vol != null && r.vol > 0) volumePlan = (volumePlan ?? 0) + r.vol;
    }
  }
  return { volume, volumePlan };
}

/**
 * БАГЦЫН ОБЬЁМ — хуудсуудын нийлбэр (цэвэр). `n` = `uniqueBlockCounts`-ийн жин (PKGS-ийн дарааллаар).
 */
export function sumObyemParts(parts: readonly ({ n: number } & ObyemPair)[]): ObyemPair {
  const use = parts.some((x) => x.n > 0) ? parts.filter((x) => x.n > 0) : parts.slice(0, 1);
  const add = (pick: (x: ObyemPair) => number | null): number | null => {
    let s: number | null = null;
    for (const x of use) {
      const v = pick(x);
      if (v != null) s = (s ?? 0) + v;
    }
    return s;
  };
  return { volume: add((x) => x.volume), volumePlan: add((x) => x.volumePlan) };
}

/** Дэд үе шат — «Б1 · Барилгын ажил · 24%» */
export type SubPhase = { no: string; name: string; pct: number | null };
export type BlockProgress = {
  /** «Б.» мөрийн гүйцэтгэл, 0–100 */
  overall: number;
  /** Тухайн нүдний хамгийн сүүлийн огноо */
  date: string;
  /** Б1…Б5 — № дарааллаар. Бөглөгдөөгүй бол `pct: null`. */
  phases: SubPhase[];
};
/**
 * `${БАГЦ}|${блок}` → «А. Бэлтгэл ажил» мөрийн ялагч нүд 0–100 (бөглөөгүй `null`). `BlockProgressMap`-аас ТУСДАА:
 * «Б.» хоосон блок (Багц-4.2 6/6, 2026-11-05) `compute`-д орохгүй ч бэлтгэл ажлын утгаа алдах ёсгүй.
 */
export type PrepMap = Map<string, number | null>;
/** `${БАГЦ}|${блок}` → гүйцэтгэл. (`MapCanvas`-д ArcGIS-ийн `Map`-ыг дарсан тул alias.) */
export type BlockProgressMap = Map<string, BlockProgress>;

/**
 * БАГЦ БҮРИЙН БЛОКИЙН ХУВААРЬ — `bagtsKey` («БАГЦ1») → `buildingKey`[] («БАГЦ1|29/1»).
 */
export type BlockUniverse = ReadonlyMap<string, readonly string[]>;

/* ─────────────────────── Нүдний ялагч — ГАНЦ дүрэм ─────────────────────── */

/** Нэг нүдний (барилга × №) НЭГ хуудасны сүүлийн мөр; `seq` — мөрийн дараалал (OID-ийн орлуулагч, ижил огноонд) */
type Cell = { pct: number | null; name: string; date: string; sheet: string; seq: number };
/** Хуудас (`''` = хуудасны түлхүүргүй, хуучин кэш) → тэр хуудасны сүүлийн нүд */
type CellState = Map<string, Cell>;

function pushCell(st: CellState, c: Cell): void {
  const later = (p: Cell | undefined): boolean => !p || p.date <= c.date;
  if (c.sheet === '') {
    for (const [s, p] of st) if (later(p)) st.set(s, c);
    if (!st.has('')) st.set('', c);
    return;
  }
  const p = st.get(c.sheet) ?? st.get('');
  if (later(p)) st.set(c.sheet, c);
  else if (p && !st.has(c.sheet)) st.set(c.sheet, p);
}

/** Хуудас хоорондын ялагч (дээрх 2-р дүрэм); нүдгүй бол `null` */
function winnerOf(st: CellState): Cell | null {
  const named: Cell[] = [];
  for (const [s, c] of st) if (s !== '') named.push(c);
  const cands = named.length ? named : [...st.values()];
  if (!cands.length) return null;
  const valued = cands.filter((c) => c.pct != null);
  const pool = valued.length ? valued : cands;
  let w = pool[0];
  for (const c of pool) if (c.date > w.date || (c.date === w.date && c.seq > w.seq)) w = c;
  return w;
}

/** Мөр → нүд; огноо хүчингүй/ирээдүйн (`progressCutoff` 2026-10-01) бол `null` */
function cellOf(r: Record<string, unknown>, seq: number, today: string): Cell | null {
  const d = t(r[TS.date]);
  if (!isValidDate(d) || isFutureDay(d, today)) return null;
  return {
    pct: r[TS.progress] == null ? null : Number(r[TS.progress]) * 100,
    name: t(r[TS.work]),
    date: d,
    sheet: typeof r.sheet === 'string' ? r.sheet : '',
    seq,
  };
}

/** Ялагч нүд — дуудагчид (`seq`-гүй) */
export type WinnerCell = { pct: number | null; name: string; date: string; sheet: string };

/**
 * Барилга → № → ялагч нүд (`compute`-ийн цөм; `history`-тэй НЭГ дүрэм — дээрх). Мөрийн ДАРААЛЛААС ХАМААРАХГҮЙ.
 */
export function winnerCells(
  rows: Record<string, unknown>[], today: string = progressCutoff(),
): Map<string, Map<string, WinnerCell>> {
  /** барилга → (№ → хуудас → сүүлийн нүд) */
  const st = new Map<string, Map<string, CellState>>();
  rows.forEach((r, seq) => {
    const c = cellOf(r, seq, today);
    if (!c) return;
    /* латин «A.» (b2_12f · b32_9f) → кирилл «А.» — нэг түлхүүр, нэг ялагч */
    const no = isPrepNo(r[TS.no]) ? TASK_SHEET.prepNo : normalizeTaskNo(r[TS.no]);
    const k = buildingKey(r[TS.bagts], r[TS.block]);
    const cells = st.get(k) ?? new Map<string, CellState>();
    const s = cells.get(no) ?? new Map<string, Cell>();
    pushCell(s, c);
    cells.set(no, s);
    st.set(k, cells);
  });
  const out = new Map<string, Map<string, WinnerCell>>();
  for (const [k, cells] of st) {
    const m = new Map<string, WinnerCell>();
    for (const [no, s] of cells) {
      const w = winnerOf(s);
      if (w) m.set(no, { pct: w.pct, name: w.name, date: w.date, sheet: w.sheet });
    }
    out.set(k, m);
  }
  return out;
}

/**
 * Блок бүрийн «Б.» мөрийн СҮҮЛИЙН утга — ЗӨВХӨН бөглөх хуудсаас. «Б.» хоосон блок орохгүй (урьдын дүрэм);
 * `prep` — «А. Бэлтгэл ажил» мөрийн ялагч нүд (бөглөөгүй бол `null`).
 */
export function compute(rows: Record<string, unknown>[], today: string = progressCutoff()): BlockProgressMap {
  const out: BlockProgressMap = new Map();
  for (const [k, cells] of winnerCells(rows, today)) {
    const total = cells.get(TASK_SHEET.constructionNo);
    if (!total || total.pct == null) continue;
    out.set(k, {
      overall: total.pct,
      date: total.date,
      phases: TASK_SHEET.subPhaseNos.map((no) => ({
        no,
        name: cells.get(no)?.name ?? '',
        pct: cells.get(no)?.pct ?? null,
      })).filter((p) => p.name),
    });
  }
  return out;
}

/**
 * Блок бүрийн «А. Бэлтгэл ажил» мөрийн СҮҮЛИЙН утга (`winnerCells` — «Б.»-тэй нэг дүрэм). Ямар нэг нүдтэй блок бүр орно,
 * «Б.» хоосон ч; А мөргүй/нүд хоосон → `null` (`projectPlanInputs.prepActualOf` → 0).
 */
export function computePrep(rows: Record<string, unknown>[], today: string = progressCutoff()): PrepMap {
  const out: PrepMap = new Map();
  for (const [k, cells] of winnerCells(rows, today)) out.set(k, cells.get(TASK_SHEET.prepNo)?.pct ?? null);
  return out;
}

/* ─────────────────────── Цаг хугацааны цуваа ─────────────────────── */

/** Нэг блокийн «Б.» мөрийн бүртгэл — огноо ӨСӨХ дарааллаар */
export type HistoryPoint = { date: string; pct: number | null; /** Ялагч нүдний хуудас (`Pkg.key`; `''` = мэдэгдэхгүй) — `histGain` */ sheet?: string };
/** `${БАГЦ}|блок` → бүртгэлийн түүх */
export type BlockHistory = Map<string, HistoryPoint[]>;

/**
 * Блок бүрийн «Б.» мөрийн бүх огноо.
 */
export function history(rows: Record<string, unknown>[], today: string = progressCutoff()): BlockHistory {
  /* барилга → нүднүүд (дараа нь огноо/дарааллаар эрэмбэлнэ) */
  const byKey = new Map<string, Cell[]>();
  rows.forEach((r, seq) => {
    if (!isConstructionNo(r[TS.no])) return;
    const c = cellOf(r, seq, today);
    if (!c) return;
    const k = buildingKey(r[TS.bagts], r[TS.block]);
    const arr = byKey.get(k) ?? [];
    arr.push(c);
    byKey.set(k, arr);
  });
  const out: BlockHistory = new Map();
  for (const [k, cells] of byKey) {
    cells.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
    const st: CellState = new Map();
    const pts: HistoryPoint[] = [];
    let prev: Cell | null = null;
    cells.forEach((c, i) => {
      pushCell(st, c);
      /* нэг өдрийн бүх мөрийг оруулсны ДАРАА л ялагчийг авна — «нэг өдөрт хоёр бичлэг — сүүлийнх ялна» */
      if (i + 1 < cells.length && cells[i + 1].date === c.date) return;
      const w = winnerOf(st);
      if (!w || w === prev) return;
      prev = w;
      pts.push({ date: c.date, pct: w.pct, sheet: w.sheet });
    });
    out.set(k, pts);
  }
  return out;
}

export type SeriesPoint = {
  /** Шошго — «2026-07-20» эсвэл «2026-07» */
  label: string;
  /** Тухайн үеийн бодит агшин (as-of огноо) */
  date: string;
  /**
   * Дундаж гүйцэтгэл, 0–100. Хуваарь нь ХОЁР горимд хамрах хүрээний БҮХ блок
   * (бөглөгдөөгүй = 0%).
   */
  overall: number;
  /** Тухайн үед бөглөгдсөн байсан блокийн тоо (хуваарь БИШ — хуваарь нь `keys`-ийн тоо) */
  blocks: number;
};

/**
 * Цувааны утгын тодорхойлолт.
 *   · `'peak'`   — блок бүрийн ӨССӨН дүн (running max), хуваарь ТОГТМОЛ (`keys`)
 *   · `'latest'` — блок бүрийн ТУХАЙН АГШИН ДАХЬ СҮҮЛИЙН бичлэг (`compute`-тэй
 *                  ижил дүрэм), хуваарь ТОГТМОЛ (`keys`, 2026-10-01-ээс — тайлагнаагүй = 0%)
 */
export type SeriesMode = 'peak' | 'latest';

/**
 * Түлхүүрүүдийн жин (2026-11-04): төсөв; жингүй блок — мэдэгдэж буй жингийн дундаж; жин огт алга бол тэнцүү (`pkgProgressOf`-ийн дүрэм).
 */
export function weightOf(keys: readonly string[], weights: ReadonlyMap<string, number> | null): (k: string) => number {
  let known = 0, kn = 0;
  if (weights) for (const k of keys) { const w = weights.get(k); if (w != null && w > 0) { known += w; kn += 1; } }
  const fill = kn ? known / kn : 1;
  return (k) => { const w = kn ? weights?.get(k) : null; return w != null && w > 0 ? w : fill; };
}

/**
 * Блокуудын СҮҮЛИЙН хэмжигдсэн гүйцэтгэлийн ТӨСВӨӨР ЖИГНЭСЭН дундаж — `progressSeries(…, 'latest')`-ийн
 * СҮҮЛИЙН цэгтэй ЯГ таарах «одоо»-гийн тоо.
 */
export function latestMean(
  pm: BlockProgressMap,
  keys: Iterable<string>,
  weights: ReadonlyMap<string, number> | null = blockWeights,
): { pct: number | null; blocks: number; total: number } {
  const list = [...new Set(keys)];
  const wOf = weightOf(list, weights);
  let sum = 0, wsum = 0, n = 0;
  for (const k of list) {
    const w = wOf(k);
    wsum += w;
    const c = pm.get(k);
    if (c == null || !Number.isFinite(c.overall)) continue;
    sum += w * c.overall;
    n += 1;
  }
  return { pct: list.length ? sum / wsum : null, blocks: n, total: list.length };
}

/**
 * БЛОКУУДЫН ТӨСВӨӨР ЖИГНЭСЭН ДУНДАЖ (2026-11-27, аудит №23) — `pkgProgressOf`/`latestMean`-ийн НЭГ дүрэм (`weightOf`)
 * дуудагчийн өөрийн утгууд дээр: бөглөх хуудасны «Багцын гүйцэтгэл» (илгээх цонх · хэрэгслийн мөр) ба нэгтгэлийн (190) муруй.
 * `vals` — `buildingKey` → утга (`null`/NaN = тайлагнаагүй = 0, хуваарьт орно). Түлхүүргүй бол `null`. Нэгж нь оролтынх.
 */
export function weightedBlockMean(
  vals: ReadonlyMap<string, number | null>,
  weights: ReadonlyMap<string, number> | null = blockWeights,
): number | null {
  const keys = [...vals.keys()];
  if (!keys.length) return null;
  const wOf = weightOf(keys, weights);
  let sum = 0, wsum = 0;
  for (const k of keys) {
    const w = wOf(k);
    wsum += w;
    const v = vals.get(k);
    if (v != null && Number.isFinite(v)) sum += w * v;
  }
  return wsum > 0 ? sum / wsum : null;
}

/** Багцын гүйцэтгэл — `pkgProgressOf`-ийн мөр */
export type PkgProgress = {
  /** 0–100 — Σ хэмжигдсэн блок ÷ `total` (тайлагнаагүй блок 0%) */
  pct: number;
  /** Хэмжигдсэн (тайлагнасан) блокийн тоо */
  blocks: number;
  /** Хуваарь — багцын БҮХ блок (бөглөх хуудасны хуваарь ∪ хэмжигдсэн түлхүүр) */
  total: number;
};

/**
 * БЛОКИЙН ЖИН — `buildingKey` → блокийн төсөв (`ho_dun_geree`) — CASHFLOW_NEW-ийн блокийн мөрөөс (2026-11-04: хадгалсан
 * `heseg_ezleh_huvi` блокийн мөрүүдэд хоосон болсон тул жин ачаалагдахгүй байв; ТТБ ч мөн төсвөөр жигнэдэг: `budgetShare`).
 * `pkgProgressOf`, `buildPhys` энэ жингээр нэгтгэнэ → блокийн жин ТТБ = самбар = тайлан.
 * Уншигдаагүй / жингүй бол энгийн дундаж (урьдын зан).
 */
let blockWeights: ReadonlyMap<string, number> | null = null;
/** Сүүлд уншсан жин — `pkgProgressOf`-ийн анхдагч (уншаагүй бол `null` → энгийн дундаж); ачаалагч нь `loadBlockWeights` */
export const cachedBlockWeights = (): ReadonlyMap<string, number> | null => blockWeights;

/**
 * БАГЦ БҮРИЙН ГҮЙЦЭТГЭЛ — тухайн багцын БҮХ блокийн ЖИНЛЭСЭН дундаж (`weights`: блокийн төсөв; жингүй блок —
 * мэдэгдэж буй жингийн дундаж; жин огт байхгүй бол энгийн дундаж), 0–100; тайлагнаагүй блок 0%.
 * Түлхүүр нь `bagtsKey` («БАГЦ1», «БАГЦ41»). ТТБ-ийн багцын S-тэй ИЖИЛ байх ёстой (`loadBlockWeights`).
 */
export function pkgProgressOf(
  pm: BlockProgressMap, universe: BlockUniverse, weights: ReadonlyMap<string, number> | null = blockWeights,
): Map<string, PkgProgress> {
  const pkgOf = (key: string) => { const cut = key.indexOf('|'); return cut < 0 ? key : key.slice(0, cut); };
  /* багц → хуваарийн түлхүүрүүд (давхардалгүй) */
  const keysOf = new Map<string, Set<string>>();
  const add = (pk: string, key: string) => {
    if (!pk) return;
    const s = keysOf.get(pk) ?? new Set<string>();
    s.add(key);
    keysOf.set(pk, s);
  };
  for (const [pk, keys] of universe) for (const key of keys) add(pk, key);
  for (const [key, cell] of pm) {
    if (cell != null && Number.isFinite(cell.overall)) add(pkgOf(key), key);
  }
  const out = new Map<string, PkgProgress>();
  for (const [pk, keys] of keysOf) {
    if (!keys.size) continue;
    /* жин: мэдэгдэж буй блокуудын жин; жингүй блок — тэдгээрийн дундаж (эсвэл 1) */
    let known = 0, kn = 0;
    if (weights) for (const key of keys) { const w = weights.get(key); if (w != null && w > 0) { known += w; kn += 1; } }
    const fill = kn ? known / kn : 1;
    let sum = 0, wsum = 0, n = 0;
    for (const key of keys) {
      /* 2026-12-09 (07-8): 0 эсвэл сөрөг жин — дундаж жин (`weightOf`-ийн дүрэм) */
      const w0 = weights && kn ? weights.get(key) : null;
      const w = w0 != null && w0 > 0 ? w0 : fill;
      wsum += w;
      const c = pm.get(key);
      if (c == null || !Number.isFinite(c.overall)) continue; // тайлагнаагүй — 0%
      sum += w * c.overall;
      n += 1;
    }
    out.set(pk, { pct: wsum > 0 ? sum / wsum : 0, blocks: n, total: keys.size });
  }
  return out;
}

/**
 * БАГЦЫН ХУВААРИЙН ТҮЛХҮҮРҮҮД — `universe` ∪ хэмжигдсэн түлхүүр, багцаар шүүсэн.
 */
export function universeKeys(
  pm: BlockProgressMap | null,
  universe: BlockUniverse,
  only?: Iterable<string>,
): string[] {
  const want = only ? new Set(only) : null;
  const out = new Set<string>();
  for (const [pk, keys] of universe) if (!want || want.has(pk)) keys.forEach((k) => out.add(k));
  if (pm) {
    for (const key of pm.keys()) {
      const cut = key.indexOf('|');
      const pk = cut < 0 ? key : key.slice(0, cut);
      if (!want || want.has(pk)) out.add(key);
    }
  }
  return [...out];
}

/**
 * БЛОКИЙН ТҮВШНИЙ ТООЛОЛ (`PROGRESS_LEVELS`: 0–25 · 25–50 · …) — хуваарь нь `keys`
 * (бөглөх хуудасны блок) ∪ хэмжигдсэн түлхүүр; тайлагнаагүй блок 0%-ийн түвшинд.
 */
export function levelCounts(pm: BlockProgressMap, keys: Iterable<string>): number[] {
  const counts = PROGRESS_LEVELS.map(() => 0);
  const all = new Set<string>(keys);
  pm.forEach((_, k) => all.add(k));
  all.forEach((k) => {
    const v = pm.get(k)?.overall;
    const x = v != null && Number.isFinite(v) ? v : 0;
    counts[Math.max(0, Math.min(PROGRESS_LEVELS.length - 1, Math.floor(x / 25)))] += 1;
  });
  return counts;
}

/**
 * ГАЗРЫН ЗУРГИЙН БЛОКИЙН ТҮЛХҮҮРИЙН ЗӨРҮҮ — админд засуулах жагсаалт (2026-10-01,
 * «хэрэглэгч: бүгдийг зас»). ӨГӨГДЛИЙГ ЗАСАХГҮЙ, зөвхөн илрүүлнэ.
 *   · `dup`     — давхаргад ХОЁР+ feature-тэй түлхүүр (БАГЦ1|29/1, БАГЦ2|5/6)
 *   · `orphan`  — бөглөх хуудсанд хэмжилттэй атлаа давхаргад footprint-гүй (БАГЦ2|5/8)
 *   · `relabel` — footprint-гүй хэмжилтийн БЛОКИЙН нэр өөр багцын feature-т байгаа
 *                 (БАГЦ1|29/3 ↔ давхаргад «Багц 2» гэж бичигдсэн 29/3) — багцын нэр буруу
 */
export function mapKeyIssues(
  featureKeys: readonly string[],
  measured: Iterable<string>,
): { dup: string[]; orphan: string[]; relabel: { measured: string; feature: string }[] } {
  const count = new Map<string, number>();
  for (const k of featureKeys) count.set(k, (count.get(k) ?? 0) + 1);
  const dup = [...count].filter(([, n]) => n > 1).map(([k]) => k).sort();
  const orphan = [...new Set(measured)].filter((k) => !count.has(k)).sort();
  const blockOf = (k: string) => k.slice(k.indexOf('|') + 1);
  const relabel: { measured: string; feature: string }[] = [];
  for (const m of orphan) {
    for (const f of count.keys()) {
      if (f !== m && blockOf(f) === blockOf(m)) relabel.push({ measured: m, feature: f });
    }
  }
  return { dup, orphan, relabel };
}

/** «YYYY-MM-DD» → «YYYY-MM» */
const monthOf = (d: string) => d.slice(0, 7);

/**
 * As-of цуваа: огноо бүрд хамрах хүрээний БҮХ блокийн төсвөөр жигнэсэн дундаж.
 *
 * `keys` — зөвхөн эдгээр блокоор (газрын зургийн давхаргад БАЙГАА блокууд).
 */
export function progressSeries(
  hist: BlockHistory,
  keys: Iterable<string>,
  grain: 'day' | 'month',
  mode: SeriesMode = 'peak',
  weights: ReadonlyMap<string, number> | null = blockWeights,
): SeriesPoint[] {
  const keyList = [...new Set(keys)];
  const wOf = weightOf(keyList, weights);
  const wsum = keyList.reduce((a, k) => a + wOf(k), 0);
  const weighted = keyList.flatMap((k) => { const h = hist.get(k); return h ? [{ h, w: wOf(k) }] : []; });
  const mine = keyList.map((k) => hist.get(k)).filter((h): h is HistoryPoint[] => h != null);
  const dates = [...new Set(mine.flatMap((h) => h.map((p) => p.date)))].sort();
  if (!dates.length) return [];

  /**
   * Нэг блокийн тухайн агшны гүйцэтгэл — бүртгэсэн утгуудын ХАМГИЙН ИХ нь.
   */
  const peak = (h: HistoryPoint[], asOf: string) => {
    let v: number | null = null;
    for (const p of h) {
      if (p.date > asOf) break;
      if (p.pct != null && (v == null || p.pct > v)) v = p.pct;
    }
    return v;
  };

  /**
   * Тухайн агшин дахь СҮҮЛИЙН бичлэг (`'latest'`). `pct: null` (нүд
   * цэвэрлэгдсэн) бол тэр блок «бөглөгдөөгүй» — `compute`-ийн дүрэм.
   */
  const latest = (h: HistoryPoint[], asOf: string) => {
    let v: number | null = null;
    for (const p of h) {
      if (p.date > asOf) break;
      v = p.pct;
    }
    return v;
  };

  const at = (asOf: string) => {
    let sum = 0, n = 0;
    for (const { h, w } of weighted) {
      const v = mode === 'latest' ? latest(h, asOf) : peak(h, asOf);
      if (v != null && Number.isFinite(v)) { sum += w * v; n += 1; }
    }
    return { date: asOf, overall: wsum ? sum / wsum : 0, blocks: n };
  };

  // Keep explicit clearing after measured history in latest mode (same as finPhys).
  // Null-only history stays unmeasured; peak mode remains unchanged.
  let firstMeasured: string | undefined;
  for (const h of mine) for (const p of h) {
    if (p.pct != null && Number.isFinite(p.pct) && (firstMeasured == null || p.date < firstMeasured)) firstMeasured = p.date;
  }
  const measured = (p: SeriesPoint) => p.blocks > 0 || (mode === 'latest' && firstMeasured != null && p.date >= firstMeasured);

  if (grain === 'day') return dates.map((d) => ({ label: d, ...at(d) })).filter(measured);

  /**
   * Сар бүрийн ЭЦСИЙН байдал — ГЭХДЭЭ бүртгэлгүй сарыг АЛГАСНА.
   */
  const out: SeriesPoint[] = [];
  const last = dates[dates.length - 1];
  let prevSnap = '';
  for (let m = monthOf(dates[0]); m <= monthOf(last); m = nextMonth(m)) {
    // Мөрийн харьцуулалт: «2026-03-99» нь тухайн сарын ямар ч өдрөөс их.
    const snap = [...dates].reverse().find((d) => d <= `${m}-99`);
    if (!snap || snap === prevSnap) continue;
    prevSnap = snap;
    const pt = { label: m, ...at(snap) };
    if (measured(pt)) out.push(pt);
  }
  return out;
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};

/* ─────────────────────────── Cache ─────────────────────────── */

/**
 * Нэг удаа тооцоод хадгална; алдаа гарвал дараагийн дуудалт ДАХИН оролдоно.
 */
const MEMO_TTL_MS = 5 * 60_000;

function memo<T>(
  fn: () => Promise<T>, reads: readonly DataKey[] = [], ttlMs: number = MEMO_TTL_MS,
  /** 2026-11-27 (аудит №8): `false` бол үр дүнг буцаана, гэхдээ КЭШЛЭХГҮЙ — дараагийн дуудалт дахин уншина (дутуу үр дүн) */
  keep?: (v: T) => boolean,
): () => Promise<T> {
  let p: Promise<T> | null = null;
  /** Хүсэлт ЭХЭЛСЭН агшин — явж буй хүсэлтийг TTL дуусахаас өмнө давхар татахгүй */
  let at = 0;
  if (reads.length) register(() => { p = null; }, reads);
  return () => {
    if (p && Date.now() - at < ttlMs) return p;
    at = Date.now();
    const mine: Promise<T> = fn().then(
      (v) => { if (keep && !keep(v) && p === mine) p = null; return v; },
      (e) => { if (p === mine) p = null; throw e; },
    );
    p = mine;
    return mine;
  };
}

/* ── localStorage кэш (stale-while-revalidate) ── */

/**
 * Амьд татаж дуустал (~7с, 2000+ мөр хуудаслана) газрын зургийн 113 блок
 * СААРАЛ харагддаг байв. Сүүлийн амжилттай ТООЦООЛСОН дүнг (113 бичлэг —
 * түүхий мөр биш, жижиг) localStorage-д хадгалж, дараагийн нээлтэд шууд будна;
 * амьд дүн ирмэгц дарж шинэчилнэ.
 */
const CACHE_KEY = 'selbe-blockprog-v2';
/** Кэшийн хүчинтэй хугацаа — долоо хоногоос хуучин бол огт хэрэглэхгүй */
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000;

function saveCache(m: BlockProgressMap): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), entries: [...m] }));
  } catch { /* private mode / дүүрсэн — кэшгүй ажиллана */ }
}

/** Сүүлийн амжилттай дүн — СИНХРОН уншина (амьд татаж дуустал түр будна) */
export function cachedBlockProgress(): BlockProgressMap | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const j = JSON.parse(raw) as { t?: number; entries?: [string, BlockProgress][] };
    if (!j.t || !Array.isArray(j.entries) || Date.now() - j.t > CACHE_TTL_MS) return null;
    return new Map(j.entries);
  } catch {
    return null;
  }
}

/** Түүхий мөрүүд — `loadBlockProgress` ба `loadBlockHistory` ХОЁУЛАА үүнээс. */
const loadRows = memo(fetchConstruction, ['BAGTS_SHEET']);

/**
 * Блок бүрийн барилга угсралтын гүйцэтгэл (0–100) — ЗӨВХӨН бөглөх хуудсаас.
 */
export const loadBlockProgress: () => Promise<BlockProgressMap> = memo(
  async () => {
    const m = compute(await loadRows());
    saveCache(m);
    return m;
  },
  ['BAGTS_SHEET'],
);

/**
 * Блок бүрийн «А. Бэлтгэл ажил» гүйцэтгэл — `loadBlockProgress`-тэй НЭГ мөрүүдээс (`loadRows`), тусдаа map (`computePrep`).
 */
export const loadPrepProgress: () => Promise<PrepMap> = memo(
  async () => computePrep(await loadRows()),
  ['BAGTS_SHEET'],
);

/**
 * КЭШГҮЙ хувилбар — ЗӨВХӨН хүснэгт рүү БИЧИХ зам (`negtgelAuto.syncNegtgel`).
 */
export async function loadBlockProgressFresh(): Promise<BlockProgressMap> {
  return compute(await fetchConstruction());
}

/**
 * БАГЦ БҮРИЙН БЛОКИЙН ХУВААРЬ (`BlockUniverse`) — бөглөх хуудсуудын бүдүүвчээс.
 */
/** Блокийн жин (төсөв) — CASHFLOW_NEW-ийн блокийн мөрөөс; `cachedBlockWeights`-ийг дүүргэнэ */
export const loadBlockWeights: () => Promise<ReadonlyMap<string, number>> = memo(async () => {
  const { CASHFLOW_NEW, bagtsKey: bk } = await import('./services');
  const { queryFeatures } = await import('./query');
  const CF = CASHFLOW_NEW.fields;
  const rows = await queryFeatures(CASHFLOW_NEW.url, {
    where: `${CF.block} IS NOT NULL AND ${CF.budget} > 0`,
    outFields: [CF.pkg, CF.block, CF.budget],
  });
  const out = new Map<string, number>();
  for (const r of rows) {
    const w = Number(r[CF.budget]);
    const bl = t(r[CF.block]).trim();
    if (!bk(r[CF.pkg]) || !bl || !Number.isFinite(w) || w <= 0) continue;
    const k = buildingKey(r[CF.pkg], bl);
    out.set(k, (out.get(k) ?? 0) + w);
  }
  blockWeights = out;
  return out;
}, ['CASHFLOW_NEW']);

/**
 * Жин уншигдаагүй (`loadBlockWeights` унасан, урьд нь ч уншигдаагүй) үеийн хуваарь — энгийн дундажтай ДУТУУ үр дүн тул
 * кэшлэхгүй (2026-11-27, аудит №8: урьд нь 5 минут кэшлэгдэж багцын % «Төсөл төлөвлөгөө биелэлт»-ийн жинтэй S-ээс чимээгүй зөрдөг байв).
 */
const degradedUniverse = new WeakSet<object>();
/** Блокийн жин уншигдаагүй (энгийн дундаж) эсэх — кэшийн `keep`-д (`Finance.loadFinData`) */
export const blockWeightsMissing = (): boolean => blockWeights == null;

export const loadBlockUniverse: () => Promise<BlockUniverse> = memo(async () => {
  /* Жинг хамт халаана — `pkgProgressOf`-ийн анхдагч жин (`cachedBlockWeights`) хуваарьтай хамт бэлэн байх ёстой;
     унавал энгийн дундаж (урьдын зан), хуваарь өөрөө унахгүй — гэхдээ ийм үр дүн кэшлэгдэхгүй */
  const [u] = await Promise.all([sheetBlockKeys(), loadBlockWeights().catch(() => null)]);
  if (blockWeights == null) degradedUniverse.add(u); else degradedUniverse.delete(u);
  return u;
}, ['BAGTS_SHEET', 'CASHFLOW_NEW'], MEMO_TTL_MS, (u) => !degradedUniverse.has(u));

/**
 * Багц бүрийн гүйцэтгэл (`pkgProgressOf`) — хэмжилт + хуваарийг хамт ачаална.
 */
export async function loadPkgProgress(fresh = false): Promise<Map<string, PkgProgress>> {
  const [pm, uni] = await Promise.all([
    fresh ? loadBlockProgressFresh() : loadBlockProgress(),
    loadBlockUniverse(),
  ]);
  return pkgProgressOf(pm, uni);
}

/* ═══════════════ БЛОКГҮЙ БАГЦУУД (5.x · 6.x · 7.1 · 10) ═══════════════
 */
const loadInfraRows = memo(() => fetchConstruction(true), ['BAGTS_SHEET']);

/** Блокгүй багцын «Б.» мөрийн бүх огноо — `loadBlockHistory`-той ижил хэлбэр, тусдаа Map */
export const loadInfraHistory: () => Promise<BlockHistory> = memo(
  async () => history(await loadInfraRows()),
  ['BAGTS_SHEET'],
);

/** Блокгүй багцын хуваарь (`sheetBlocklessKeys`) — `loadBlockUniverse`-тэй ижил хэлбэр */
export const loadInfraUniverse: () => Promise<BlockUniverse> = memo(sheetBlocklessKeys, ['BAGTS_SHEET']);

/**
 * Блокгүй багц бүрийн гүйцэтгэл (0–100) — `loadPkgProgress`-тэй ижил хэлбэр (`bagtsKey` → `PkgProgress`).
 * @param fresh `true` = КЭШГҮЙ (зөвхөн хүснэгт рүү БИЧИХ зам — `loadBlockProgressFresh`)
 */
export async function loadInfraProgress(fresh = false): Promise<Map<string, PkgProgress>> {
  const [rows, uni] = await Promise.all([
    fresh ? fetchConstruction(true) : loadInfraRows(),
    loadInfraUniverse(),
  ]);
  return pkgProgressOf(compute(rows), uni);
}

/**
 * ТУХАЙН ӨДРИЙН БАЙДЛААРХ гүйцэтгэл (2026-11-11, хэрэглэгч: «архивт өмнөх долоо хоногийн гүйцэтгэл») — бөглөх хуудасны
 * архиваас (ижил мөрүүд, огнооны таслалтаар): блокийн «Б.», бэлтгэлийн «А.», блокгүй багц. Шинэ хүснэгт хэрэггүй.
 */
export async function loadProgressAt(day: string): Promise<{ blocks: BlockProgressMap; prep: PrepMap; infra: Map<string, PkgProgress> }> {
  const [rows, infraRows, uni] = await Promise.all([loadRows(), loadInfraRows(), loadInfraUniverse()]);
  return { blocks: compute(rows, day), prep: computePrep(rows, day), infra: pkgProgressOf(compute(infraRows, day), uni) };
}

/** Блок бүрийн «Б.» мөрийн бүх огноо — цаг хугацааны цувааны эх. */
export const loadBlockHistory: () => Promise<BlockHistory> = memo(
  async () => history(await loadRows()),
  ['BAGTS_SHEET'],
);
