/**
 * ХОЖУУ ЖААЗНУУДЫН ХАДГАЛСАН ХУВИЙГ ШИНЭЧЛЭХ (2026-11-11, хэрэглэгч: «анх бөглөснөөр бичих нь зөв»).
 *
 * Буцаагдаад хожим батлагдсан бөглөлт одоо БӨГЛӨСӨН өдрөөрөө архивлагдана (`hyanaltStore.archiveSubmission`). Тэр жаазны
 * дараах огноотой жаазнууд аль хэдийн байгаа тул тэдгээрийн мөрд хадгалсан ХУРИМТЛАГДСАН гүйцэтгэлийн хувь (блок бүрийн
 * `…_гүйцэтгэл`, мөрийн `гүйцэтгэл`, «одоо байгаа») шинэ ажлыг агуулаагүй үлдэнэ — газрын зураг, явцын тооцоо хамгийн сүүлийн
 * огнооны хадгалсан хувийг уншдаг (`blockProgress.winnerCells`). Энд `fromDay`-ээс ХОЙШХИ жааз бүрт дахин бодож, зөрсөн
 * хувийг бичнэ. Обьём, төлөвлөгөөт хувийг хөндөхгүй; 2026-11-24: БОДИТ эхэлсэн/дууссан огноог мөн засна (`laterDates`).
 *
 * ХҮРЭЭ (2026-11-11, амьд туршилт): ЗӨВХӨН `fromDay`-ийн жаазанд обьём бичигдсэн мөр (ажлын кодоор) ба тэдгээрийн ӨВӨГ
 * бүлгүүд. Жаазыг бүхэлд нь дахин бодож бичвэл огт хамаагүй нүднүүд (хуучин жаазны бутархайн зөрүү, обьёмгүйгээр хувиар
 * бөглөсөн нүд) мянга мянгаараа дарагдана — 13 багцын 96 жаазанд 33,553 мөр зөрж байв. Бусад мөр хэвээр.
 */
import { agsFetch } from '@/modules/sheet/ags';
import type { Pkg, Schema } from '@/modules/sheet/bagts.pkg';
import { applyUpdates, computeAll, dayToMs, loadRows, msToDay, type SheetRow } from '@/modules/sheet/bagtsSheet';
import { invalidate } from '@/lib/dataBus';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/* Хадгалсан хувь 8 оронгоор тоймлогддог (`0.92820295`) — түүнээс бага зөрүүг бичихгүй */
const off = (a: number | null, b: number | null): boolean => (a == null || b == null ? a !== b : Math.abs(a - b) > 1e-6);
/**
 * «Төлөвлөгөө_биелэлт» (K) = гүйцэтгэл / төлөвлөгөө — `computeAll`-ын K-тай ЯГ ижил дүрэм (төлөвлөгөө 0 бол 0).
 * 2026-11-30 (аудит): хадгалсан гүйцэтгэлийг (J) засах бүрд K-г мөн засна — эс бөгөөс нэг мөрийн хоёр тоо зөрнө.
 */
export const ratioOf = (act: number | null, plan: number | null): number | null =>
  (plan == null || act == null ? null : (plan === 0 ? 0 : act / plan));

/** `fromDay` (YYYY-MM-DD)-ээс ХОЙШХИ жаазны өдрүүд, өсөх дарааллаар */
async function frameDaysAfter(pkg: Pkg, sc: Schema, fromDay: string): Promise<string[]> {
  const fd = sc.f.fillDate;
  if (!fd) return [];
  const j = await agsFetch(`${pkg.url}/query`, {
    where: `${fd} >= timestamp '${fromDay} 00:00:00'`,
    groupByFieldsForStatistics: fd,
    outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: fd, outStatisticFieldName: 'n' }]),
    returnGeometry: 'false',
  });
  const days = new Set<string>();
  for (const f of ((j?.features ?? []) as { attributes: Record<string, unknown> }[])) {
    const d = msToDay(num(f.attributes[fd]));
    if (d && d > fromDay) days.add(d);
  }
  return [...days].sort();
}

/** `day`-ээс ӨМНӨХ хамгийн сүүлийн жаазны өдөр (алга бол `null`) */
export async function frameDayBefore(pkg: Pkg, sc: Schema, day: string): Promise<string | null> {
  const fd = sc.f.fillDate;
  if (!fd) return null;
  const j = await agsFetch(`${pkg.url}/query`, {
    where: `${fd} < timestamp '${day} 00:00:00'`,
    outStatistics: JSON.stringify([{ statisticType: 'max', onStatisticField: fd, outStatisticFieldName: 'mx' }]),
    returnGeometry: 'false',
  });
  const mx = num((j?.features?.[0]?.attributes as Record<string, unknown> | undefined)?.mx);
  return mx == null ? null : msToDay(mx);
}

/**
 * БӨГЛӨСӨН ӨДРИЙН ЖААЗНЫ ХАДГАЛАХ ХУВЬ (2026-11-16, аудит №8). Хожуу жаазтай үед бөглөсөн өдрийн (D) жааз хамгийн сүүлийн
 * жаазны (L) мөрүүд + илгээлтээр угсрагддаг тул хадгалах хувь нь «L-ийн хуримтлал + нэмэлт» болж, D-ээс ХОЙШ хийгдсэн бусад
 * ажил D-ийн хувьд шингэдэг байв (амьд: 10-30-ны жаазанд 43.278%, зөв нь 43.076%). Энд нүд бүрийг
 *     D = ӨМНӨХ жаазны (P) хадгалсан утга + (угсарсан утга − L-ийн хадгалсан утга)
 * болгоно — нэмэлт нь л P дээр нэмэгдэнэ; хөндөгдөөгүй нүд P-ийн утгаараа. Хадгалсан утгуудтай (түүхэн цуваа) залгаа үлдэхийн
 * тулд обьёмоос дахин бодохгүй. Мөрийг ажлын кодоор (`des`) тулгана; P-д байхгүй мөрийн суурь 0. Блокийн гүйцэтгэл, мөрийн
 * гүйцэтгэл, «одоо байгаа»-г л хөндөнө — обьём, огноо, төлөвлөгөөт хувь хэвээр. `frame[i]` ↔ `loaded[i]` (мөрийн тоо ижил).
 * @returns өөрчилсөн нүдний тоо
 */
export function rebaseBackdated(
  frame: Record<string, unknown>[],
  loaded: readonly Pick<SheetRow, 'des' | 'raw'>[],
  prev: readonly Pick<SheetRow, 'des' | 'raw'>[],
  sc: Pick<Schema, 'act' | 'f'>,
): number {
  const desF = sc.f.des;
  if (!desF || frame.length !== loaded.length) return 0;
  const fields = [...sc.act, sc.f.act, sc.f.wE].filter((f): f is string => !!f);
  const prevOf = new Map<number, Record<string, unknown>>();
  for (const r of prev) if (r.des != null && !prevOf.has(r.des)) prevOf.set(r.des, r.raw ?? {});
  let n = 0;
  frame.forEach((a, i) => {
    const des = loaded[i].des;
    if (des == null || num(a[desF]) !== des) return;
    const p = prevOf.get(des);
    const l = loaded[i].raw ?? {};
    for (const f of fields) {
      const built = num(a[f]);
      if (built == null) continue;
      const base = p ? num(p[f]) : null;
      const delta = built - (num(l[f]) ?? 0);
      const want = base == null && Math.abs(delta) < 1e-9 ? null : Math.max(0, Math.round(((base ?? 0) + delta) * 1e8) / 1e8);
      if (off(built, want)) {
        a[f] = want;
        n += 1;
        /* 2026-11-30 (аудит): мөрийн гүйцэтгэл (J) өөрчлөгдвөл «төлөвлөгөө_биелэлт» (K) мөн — жаазны өөрийн төлөвлөгөөт хувиар */
        if (f === sc.f.act && sc.f.ratio && sc.f.plan) a[sc.f.ratio] = ratioOf(want, num(a[sc.f.plan]));
      }
    }
  });
  return n;
}

/** Мөрд тэр өдрийн обьём (тэгээс ялгаатай) бичигдсэн үү */
const hasDayWork = (r: Pick<SheetRow, 'obyemDay'>): boolean => (r.obyemDay ?? []).some((v) => v != null && v !== 0);

/**
 * БӨГЛӨСӨН ӨДӨР (D) АЛЬ ХЭДИЙН ЖААЗТАЙ ҮЕД ТУЛГАЖ БОЛОХ УУ (2026-11-27, аудит №22) — D-ийн жаазны (E) өдрийн обьёмтой мөр бүр
 * ажлын кодтой, ачаалсан (L) мөрүүдэд яг нэг удаа олддог байх ёстой; эс бөгөөс E-ийн тэр өдрийн ажил шинэ жаазнаас гээгдэнэ
 * (`loadRows` өдөрт СҮҮЛИЙН жаазыг л тоолдог) → дуудагч батлах өдрийн дүрмээр бичнэ. Цэвэр.
 */
export function canCarrySameDay(
  loaded: readonly Pick<SheetRow, 'des'>[],
  same: readonly Pick<SheetRow, 'des' | 'obyemDay'>[],
): boolean {
  const cnt = new Map<number, number>();
  for (const r of loaded) if (r.des != null) cnt.set(r.des, (cnt.get(r.des) ?? 0) + 1);
  const seen = new Set<number>();
  for (const r of same) {
    if (!hasDayWork(r)) continue;
    if (r.des == null || cnt.get(r.des) !== 1 || seen.has(r.des)) return false;
    seen.add(r.des);
  }
  return true;
}

/**
 * D-ИЙН ЖААЗНЫ (E) ӨДРИЙН ОБЬЁМЫГ ШИНЭ ЖААЗАНД НЭМНЭ (2026-11-27, аудит №22). Хожуу жаазтай үед D-ийн жааз L-ийн мөрөөр
 * угсрагдаж зөвхөн НЭМЭЛТИЙГ өдрийн обьёмд агуулдаг; E байвал D-ийн сүүлийн жааз нь өдрийн БҮХ ажлыг (E + нэмэлт) авч явах
 * ёстой (`buildFrame`-ийн ижил өдрийн `obyemPrior` дүрэмтэй ижил санаа). Мөрийг ажлын кодоор тулгана; обьёмын нийлбэрийг
 * (`obyemSum`) дахин бодно. Тулгаж чадахгүй бол (`canCarrySameDay` = false) юу ч өөрчлөхгүй, `false`. `frame[i]` ↔ `loaded[i]`.
 */
export function carrySameDay(
  frame: Record<string, unknown>[],
  loaded: readonly Pick<SheetRow, 'des'>[],
  same: readonly Pick<SheetRow, 'des' | 'obyemDay'>[],
  sc: Pick<Schema, 'obyem' | 'f'>,
): boolean {
  const desF = sc.f.des;
  if (!desF || frame.length !== loaded.length || !canCarrySameDay(loaded, same)) return false;
  const idx = new Map<number, number>();
  loaded.forEach((r, i) => { if (r.des != null) idx.set(r.des, i); });
  for (const r of same) {
    if (!hasDayWork(r) || r.des == null) continue;
    const i = idx.get(r.des)!;
    if (num(frame[i][desF]) !== r.des) return false;
  }
  const sumF = sc.f.obyemSum && !sc.obyem.includes(sc.f.obyemSum) ? sc.f.obyemSum : null;
  for (const r of same) {
    if (!hasDayWork(r) || r.des == null) continue;
    const a = frame[idx.get(r.des)!];
    sc.obyem.forEach((col, b) => {
      const v = r.obyemDay?.[b];
      if (!col || v == null || v === 0) return;
      a[col] = Math.round(((num(a[col]) ?? 0) + v) * 1e6) / 1e6;
    });
    if (sumF) {
      let s: number | null = null;
      for (const col of sc.obyem) { const v = col ? num(a[col]) : null; if (v != null) s = (s ?? 0) + v; }
      a[sumF] = s;
    }
  }
  return true;
}

/** Навч мөрийн бүрэн обьёмын босго (`buildFrame`-тэй ижил) */
const fullOf = (vol: number | null | undefined): number | null => (vol != null && vol > 0 ? vol * (1 - 1e-9) : null);

/**
 * БӨГЛӨСӨН ӨДРИЙН ЖААЗНЫ БОДИТ ЭХЭЛСЭН/ДУУССАН ОГНОО (2026-11-24). Жааз хамгийн сүүлийн жаазны (L) мөрөөр угсрагддаг тул
 * `buildFrame`-ийн «өмнөх хуримтлал» нь L-ийнх (D-ээс хойших ажилтай) — эхэлсэн огноо алга болж, L-ийн хожуу огноо D-ийн
 * жаазанд ордог байв. Энд өмнөх жаазаар (P) дахин бодно: эхлэх = P-ийн огноо › L-ийн огноо (≤ D бол) › D (P-д хуримтлал
 * 0, D-д ажил > 0); дуусах = P-ийн огноо › L-ийн огноо (≤ D бол) › D (D-д хуримтлал ≥ обьём, P-д дутуу). Бүлгийн мөр хөндөхгүй.
 * @returns өөрчилсөн нүдний тоо
 */
export function rebaseBackdatedDates(
  frame: Record<string, unknown>[],
  loaded: readonly Pick<SheetRow, 'des' | 'group' | 'vol' | 'aStart' | 'aEnd'>[],
  prev: readonly Pick<SheetRow, 'des' | 'obyem' | 'aStart' | 'aEnd'>[],
  sc: Pick<Schema, 'aStart' | 'aEnd' | 'obyem' | 'f'>,
  fillMs: number,
): number {
  const desF = sc.f.des;
  const D = dayToMs(msToDay(fillMs));
  if (!desF || D == null || frame.length !== loaded.length) return 0;
  const prevOf = new Map<number, Pick<SheetRow, 'obyem' | 'aStart' | 'aEnd'>>();
  for (const r of prev) if (r.des != null && !prevOf.has(r.des)) prevOf.set(r.des, r);
  const upTo = (v: number | null | undefined): number | null => (v != null && v <= D ? v : null);
  let n = 0;
  frame.forEach((a, i) => {
    const r = loaded[i];
    if (r.group || r.des == null || num(a[desF]) !== r.des) return;
    const p = prevOf.get(r.des);
    const full = fullOf(r.vol);
    const nB = Math.max(sc.aStart.length, sc.aEnd.length);
    for (let b = 0; b < nB; b += 1) {
      const of = sc.obyem[b];
      const day = of ? num(a[of]) ?? 0 : 0;
      const pCum = p?.obyem[b] ?? 0;
      const cum = pCum + day;
      const fs = sc.aStart[b];
      if (fs) {
        const want = p?.aStart[b] ?? upTo(r.aStart[b]) ?? (day > 0 && !(pCum > 0) ? D : null);
        if (num(a[fs]) !== want) { a[fs] = want; n += 1; }
      }
      const fe = sc.aEnd[b];
      if (fe) {
        const want = p?.aEnd[b] ?? upTo(r.aEnd[b]) ?? (full != null && cum >= full && pCum < full ? D : null);
        if (num(a[fe]) !== want) { a[fe] = want; n += 1; }
      }
    }
  });
  return n;
}

/**
 * ХОЖУУ ЖААЗНЫ БОДИТ ОГНОО (цэвэр, 2026-11-24) — `track` нь өмнөх өдрүүдийн хамгийн эрт эхэлсэн/дууссан огноо (энэ
 * дуудлагаар шинэчлэгдэнэ). Эхлэх = анх хуримтлал > 0 болсон өдөр, дуусах = анх ≥ обьём болсон өдөр; хадгалсан огноо
 * түүнээс эрт бол хэвээр.
 */
export function laterDates(
  stored: { start: number | null; end: number | null },
  cum: number | null,
  vol: number | null,
  dayMs: number,
  track: { start: number | null; end: number | null },
): { start: number | null; end: number | null } {
  const full = fullOf(vol);
  const tS = track.start ?? (cum != null && cum > 0 ? dayMs : null);
  const tE = track.end ?? (full != null && cum != null && cum >= full ? dayMs : null);
  const start = tS != null && (stored.start == null || tS < stored.start) ? tS : stored.start;
  const end = tE != null && (stored.end == null || tE < stored.end) ? tE : stored.end;
  track.start = start;
  track.end = end;
  return { start, end };
}

/**
 * ИЛГЭЭЛТ ЗӨВХӨН ОБЬЁМЫН ЗАМААР ӨӨРЧИЛСӨН ҮҮ (2026-11-23, аудит) — бөглөсөн өдрөөр (хожуу жаазны өмнө) бичих нөхцөл.
 * Хожуу жаазнуудын хадгалсан хувийг `refreshStoredProgress` зөвхөн обьёмоос (`obyemDay`) дахин боддог тул обьёмгүй мөрд
 * ХУВИАР нэмсэн ахиц (`act` өөрчлөгдсөн, `obyem` хэвээр) хожуу жаазанд хэзээ ч хүрдэггүй байв — батлалт «амжилттай» боловч
 * дашбоард тэр ахицыг хардаггүй. Ийм нүд нэг ч байвал `false` → дуудагч батлах өдрийн (хуучин) дүрмээр бичнэ.
 * `before[i]` ↔ `after[i]` (мөрийн тоо ижил); бүлгийн мөр тооцохгүй.
 */
export function volumeOnlyChange(
  before: readonly Pick<SheetRow, 'group' | 'act' | 'obyem'>[],
  after: readonly Pick<SheetRow, 'group' | 'act' | 'obyem'>[],
): boolean {
  if (before.length !== after.length) return false;
  const diff = (a: number | null | undefined, b: number | null | undefined): boolean =>
    (a == null) !== (b == null) || (a != null && b != null && Math.abs(a - b) > 1e-9);
  for (let i = 0; i < after.length; i += 1) {
    if (after[i].group) continue;
    const n = Math.max(after[i].act.length, before[i].act.length);
    for (let b = 0; b < n; b += 1) {
      if (diff(before[i].act[b], after[i].act[b]) && !diff(before[i].obyem[b], after[i].obyem[b])) return false;
    }
  }
  return true;
}

/** Тэр өдрийн жаазанд обьём бичигдсэн НАВЧ мөр: ажлын код → обьём бичигдсэн БЛОКИЙН индексүүд (цэвэр — тест) */
export function touchedCodes(rows: readonly Pick<SheetRow, 'group' | 'des' | 'obyemDay'>[]): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  for (const r of rows) {
    if (r.group || r.des == null) continue;
    (r.obyemDay ?? []).forEach((v, b) => {
      if (v == null || v === 0) return;
      const set = out.get(r.des!);
      if (set) set.add(b); else out.set(r.des!, new Set([b]));
    });
  }
  return out;
}

/**
 * Шинэчлэх хүрээ: мөрийн индекс → блокийн индексүүд. Хөндөгдсөн кодтой мөр өөрийн хөндөгдсөн блокоор; өвөг бүлэг бүр
 * удмынхаа хөндөгдсөн блокуудын нэгдлээр (цэвэр — тест). Бусад мөр, бусад блок орохгүй.
 */
export function scopeIdx(rows: readonly Pick<SheetRow, 'depth' | 'des'>[], codes: ReadonlyMap<number, ReadonlySet<number>>): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  const add = (i: number, bs: ReadonlySet<number>) => {
    const set = out.get(i) ?? new Set<number>();
    for (const b of bs) set.add(b);
    out.set(i, set);
  };
  const stack: number[] = []; // гүн бүрийн сүүлийн мөрийн индекс
  rows.forEach((r, i) => {
    stack.length = Math.max(0, r.depth);
    const bs = r.des != null ? codes.get(r.des) : undefined;
    if (bs?.size) {
      add(i, bs);
      for (const k of stack) if (k != null) add(k, bs);
    }
    stack[r.depth] = i;
  });
  return out;
}

/** @returns шинэчилсэн мөрийн тоо */
export async function refreshStoredProgress(pkg: Pkg, sc: Schema, fromDay: string): Promise<number> {
  const days = await frameDaysAfter(pkg, sc, fromDay);
  if (!days.length) return 0;
  const base = await loadRows(pkg, sc, fromDay, undefined, { strict: true });
  const codes = touchedCodes(base.rows);
  if (!codes.size) return 0;
  /* 2026-11-24: бодит огноо — бөглөсөн өдрийн (D) жаазны огнооноос эхлэн өдөр бүрд дамжуулна (`laterDates`) */
  const track = new Map<string, { start: number | null; end: number | null }>();
  for (const r of base.rows) {
    if (r.group || r.des == null) continue;
    for (const b of codes.get(r.des) ?? []) {
      const k = `${String(r.des)}|${String(b)}`;
      if (!track.has(k)) track.set(k, { start: r.aStart[b] ?? null, end: r.aEnd[b] ?? null });
    }
  }
  let n = 0;
  for (const day of days) {
    const { rows, asOf } = await loadRows(pkg, sc, day, undefined, { strict: true });
    if (!rows.length || msToDay(num(rows[0].raw?.[sc.f.fillDate ?? ''])) !== day) continue;
    const scope = scopeIdx(rows, codes);
    if (!scope.size) continue;
    const c = computeAll(rows, sc.bld.length, asOf, {}, {}, sc.obyem.map((f) => !!f), undefined, 'abs', sc.synthetic);
    const updates: Record<string, unknown>[] = [];
    rows.forEach((r, i) => {
      const blocks = scope.get(i);
      if (!blocks) return;
      const u: Record<string, unknown> = {};
      sc.act.forEach((f, b) => {
        if (!f || !blocks.has(b)) return;
        const want = c[i].actAgg[b] ?? null;
        if (want != null && off(num(r.raw?.[f]), want)) u[f] = want;
      });
      const dayMs = dayToMs(day);
      if (!r.group && r.des != null && dayMs != null) {
        for (const b of blocks) {
          const fs = sc.aStart[b];
          const fe = sc.aEnd[b];
          if (!fs && !fe) continue;
          const k = `${String(r.des)}|${String(b)}`;
          const t = track.get(k) ?? { start: null, end: null };
          track.set(k, t);
          const want = laterDates({ start: r.aStart[b] ?? null, end: r.aEnd[b] ?? null }, r.obyem[b] ?? null, r.vol, dayMs, t);
          if (fs && want.start !== (r.aStart[b] ?? null)) u[fs] = want.start;
          if (fe && want.end !== (r.aEnd[b] ?? null)) u[fe] = want.end;
        }
      }
      if (sc.f.act && c[i].J != null && off(num(r.raw?.[sc.f.act]), c[i].J)) u[sc.f.act] = c[i].J;
      /* 2026-11-30 (аудит): «төлөвлөгөө_биелэлт» (K) — J-г засахад хоцордог байв; жаазанд ХАДГАЛСАН төлөвлөгөөт хувиар дахин бодно */
      if (sc.f.ratio && sc.f.plan && c[i].J != null) {
        const wantK = ratioOf(c[i].J, num(r.raw?.[sc.f.plan]));
        if (wantK != null && off(num(r.raw?.[sc.f.ratio]), wantK)) u[sc.f.ratio] = wantK;
      }
      if (sc.f.wE && c[i].E != null && off(num(r.raw?.[sc.f.wE]), c[i].E)) u[sc.f.wE] = c[i].E;
      if (Object.keys(u).length) updates.push({ [sc.f.oid]: r.oid, ...u });
    });
    if (updates.length) { await applyUpdates(pkg, updates); n += updates.length; }
  }
  if (n) invalidate('BAGTS_SHEET');
  return n;
}
