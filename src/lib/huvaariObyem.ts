/**
 * ХУВААРИЙН САРЫН ОБЬЁМ — төлөвлөсөн тоо хэмжээг САР ТУТМААР.
 */
import { currentUser, requireCap, superSelfOk } from './who';
import { agsFetch } from '@/modules/sheet/ags';
import { t as tr } from '@/lib/i18nCore';
import { AUTH, GUITS, canonPkg } from '@/lib/services';
import { DAY, spanFrac, type Span } from './plan';
import { invalidate, register } from './dataBus';
import { isLostWrite } from './lostWrite';
import { ArcGISError } from './query';

/**
 * Үйлчилгээ — ГАНЦ хүснэгт, геометргүй.
 */
export const HUVAARI_OBYEM = `${GUITS}/186`;

/** Мөрийн төрөл — одоо зөвхөн төлөвлөгөө; хожим бодит гүйцэтгэл нэмэгдэж болно. */
export const TURUL_PLAN = 'tolovlolt';

/* ══════════════════ Сарын тооцоо ══════════════════ */

/** `2025-10` — UTC-ээр, цагийн бүсээс хамаарахгүй */
export const monthKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** `2025-10` → тэр сарын 1-ний өдөр (UTC шөнө дунд). Буруу бол `null`. */
export const monthStart = (key: string): number | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(key.trim());
  if (!m) return null;
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  return Date.UTC(Number(m[1]), mo - 1, 1);
};

/** Тухайн сарын СҮҮЛЧИЙН өдөр (UTC шөнө дунд) */
const monthEnd = (key: string): number => {
  const s = monthStart(key)!;
  const d = new Date(s);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
};

/**
 * Муж хамарч буй БҮХ сар, дарааллаар. Хоёр захын ХАГАС сар ч ОРНО.
 */
export function monthsOf(s: Span): string[] {
  if (s.end < s.start) return [];
  const out: string[] = [];
  const a = new Date(s.start);
  let y = a.getUTCFullYear();
  let m = a.getUTCMonth();
  const last = monthKey(s.end);
  for (let guard = 0; guard < 600; guard += 1) {
    const k = `${y}-${String(m + 1).padStart(2, '0')}`;
    out.push(k);
    if (k === last) break;
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  return out;
}

/* ══════════════════ Сарын БҮРДЭЛ ══════════════════ */

/**
 * ХУВААРЬ ХӨДӨЛСНИЙ ДАРААХ САРУУДЫГ БЭЛТГЭНЭ — УТГАГҮЙГЭЭР.
 */
export function keepMonths(
  s: Span,
  prev: ReadonlyMap<string, number> = new Map(),
): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of monthsOf(s)) {
    const v = prev.get(k);
    if (v != null) out.set(k, v);
  }
  return out;
}
/* ══════════════════ САРЫН НӨӨЦ — хүн хүч · машин механизм ══════════════════ */

/**
 * НЭГ САРЫН НӨӨЦ (2026-09-24, хэрэглэгчийн шаардлага: «сар бүрд обьём · хүн
 * хүч · машин механизм»). `null` = бөглөөгүй (0 БИШ).
 */
export type MonthRes = { hun: number | null; mashin: number | null };
/** Багц → ажлын код → блок → сар → нөөц */
export type PkgRes = Map<number, Map<string, Map<string, MonthRes>>>;

/**
 * Хуваарь хөдөлсний дараах саруудын НӨӨЦИЙГ бэлтгэнэ — `keepMonths`-ийн адил:
 * хэвээр үлдсэн сарын утга хадгалагдана, мужаас гарсан нь хасагдана, шинэ
 * сар ХООСОН (Map-д байхгүй). Автомат тараалт БАЙХГҮЙ.
 */
export function keepRes(
  s: Span,
  prev: ReadonlyMap<string, MonthRes> = new Map(),
): Map<string, MonthRes> {
  const out = new Map<string, MonthRes>();
  for (const k of monthsOf(s)) {
    const v = prev.get(k);
    if (v && (v.hun != null || v.mashin != null)) out.set(k, { hun: v.hun, mashin: v.mashin });
  }
  return out;
}

/**
 * Саруудын нөөцийн НИЙЛБЭР — мөрийн `hun_huch`/`mashin_mehanizm` болно.
 */
export function sumRes(m: ReadonlyMap<string, MonthRes>): MonthRes {
  let hun: number | null = null;
  let mashin: number | null = null;
  for (const v of m.values()) {
    if (v.hun != null) hun = (hun ?? 0) + Math.floor(v.hun);
    if (v.mashin != null) mashin = (mashin ?? 0) + Math.floor(v.mashin);
  }
  return { hun, mashin };
}

/* ══════════════════ Нийлбэрийн шалгуур ══════════════════ */

/** Сарын утгуудын нийлбэр */
export const sumMonths = (m: ReadonlyMap<string, number>): number => {
  let s = 0;
  for (const v of m.values()) s += v;
  return s;
};

/**
 * Нийлбэр нь нийт обьёмтой тэнцэж байна уу.
 */
export const balanced = (
  m: ReadonlyMap<string, number>,
  total: number,
  step = 0.01,
): boolean => {
  /* 2026-11-18: нийт обьём центийн торонд багтахгүй (0.004 т) бол алхам нь обьёмын өөрийн нарийвчлал (`splitByPct`-тэй
     ижил, ≤ 8 орон) — урьд нь 0.01-ийн хагас хүлцлээр 0-ээс 0.009 хүртэлх БҮХ нийлбэр «тэнцсэн» гэж өнгөрдөг байв */
  let unit = step;
  const a = Math.abs(total);
  if (a > 0 && a < step) {
    let scale = Math.round(1 / step);
    while (scale < 1e8 && Math.abs(a * scale - Math.round(a * scale)) > 1e-6 * Math.max(1, a * scale)) scale *= 10;
    unit = 1 / scale;
  }
  const s = sumMonths(m);
  if (Math.abs(s - total) <= unit / 2 + 1e-9 * Math.max(1, a)) return true;
  /* Цонхонд харагдах 2 оронгоор бөөрөнхийлсөн нийтийг (0.005 → «0.01») оруулсан бол тэнцсэнд тооцно — 0 биш үед л */
  return unit < step && s > 0 && Math.abs(s - Math.round(total / step) * step) <= 1e-9;
};

/**
 * БҮЛГЭЭР ТӨЛӨВЛӨХ — хэрэглэгчийн өгсөн сарын хувиар (нийлбэрээрээ хэвийн болгоно) нийт обьёмыг сарууд руу хуваана.
 * 0.01-ээр (центээр) ХАМГИЙН ИХ ҮЛДЭГДЛИЙН аргаар: сар бүр доош бөөрөнхийлөгдөж, дутуу центүүд бутархай нь хамгийн том
 * эерэг саруудад нэг нэгээр очно — нийлбэр нь `total`-тай яг тэнцэж (`balanced`), СӨРӨГ утга хэзээ ч гарахгүй
 * (2026-10-29 хяналт: «сүүлийн сард үлдэгдэл» арга 0.00 сард −0.01 бичдэг байв). Хувь нь хэрэглэгчийнх тул доорх
 * шалгуурын №1 «автомат тараалт»-ын хоригт хамаарахгүй.
 */
export function splitByPct(total: number, pct: ReadonlyMap<string, number>): Map<string, number> {
  const keys = [...pct.keys()].sort();
  const out = new Map<string, number>(keys.map((k) => [k, 0]));
  const w = keys.map((k) => Math.max(0, pct.get(k) ?? 0));
  const wsum = w.reduce((a, b) => a + b, 0);
  /* Нэгж: 0.01; обьём нь центийн торонд БАГТАХГҮЙ (0.00524474 т арматур) бол өөрийнх нь нарийвчлалаар (≤ 8 орон) —
     эс бөгөөс 0.0052 → 0.01 + 0 (191%) эсвэл бүгд 0 болдог байв (2026-11-16) */
  let scale = 100;
  while (scale < 1e8 && Math.abs(total * scale - Math.round(total * scale)) > 1e-6 * Math.max(1, total * scale)) scale *= 10;
  const cents = Math.round(total * scale);
  if (!(wsum > 0) || !(cents > 0)) return out;
  const exact = w.map((x) => (cents * x) / wsum);
  const base = exact.map((x) => Math.floor(x + 1e-9));
  let rest = cents - base.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, f: x - base[i] })).filter((o) => w[o.i] > 0).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let j = 0; rest > 0 && order.length; j = (j + 1) % order.length, rest--) base[order[j].i] += 1;
  keys.forEach((k, i) => out.set(k, base[i] / scale));
  return out;
}

/** Мужийн өдөр бүрийн сарын түлхүүр (UTC шөнө дунд) */
const dayKeys = (s: Span): string[] => {
  const n = Math.max(0, Math.round((s.end - s.start) / DAY) + 1);
  return Array.from({ length: n }, (_, k) => monthKey(s.start + k * DAY));
};

export type MoneyWork = { money: number | null; vol: number | null };

/**
 * БҮЛГИЙН САРЫН МӨНГӨӨР ДАРААЛУУЛАХ (2026-10-29, хэрэглэгч: «бүлгийн ажлын 30%-ийг хийхэд хэдэн төгрөг гэж тооцоод
 * ажлуудыг дарааллаар нь тэр мөнгөнд багтаана; үлдсэн 30 саяд 3-р ажлын 30 саяын хэсэг тэр сард, үлдсэн нь дараагийн сард;
 * обьём = мөнгө ÷ нэгж үнэ»). Сар бүрийн багтаамж = Σмөнгө × сарын хувь / Σхувь. Ажлууд (`works` — дарааллаар нь) сарын
 * багтаамжийг дүүргэнэ; багтаагүй хэсэг дараагийн сард. Огноо: эхний мөнгө орсон сарын 1 — сүүлийн мөнгө орсон сарын сүүл
 * (бүлгийн мужаар хавчина). Сарын обьём = обьём × (тэр сарын мөнгө / ажлын мөнгө) — мөнгө = обьём × нэгж үнэ тул
 * «мөнгө ÷ нэгж үнэ»-тэй ижил, нийлбэр нь обьёмтой яг тэнцэнэ (`splitByPct`). 0% сар алгасагдана. Мөнгөгүй ажил тухайн
 * сардаа (обьём бүхэлдээ); нийт мөнгө 0 бол ажлууд тэнцүү мөнгөтэй гэж үзнэ. Хувь бүгд 0 бол сарууд тэнцүү.
 */
export function scheduleByMoney(
  sp: Span,
  pct: ReadonlyMap<string, number>,
  works: readonly MoneyWork[],
): { span: Span; months: Map<string, number> | null }[] {
  const keys = monthsOf(sp);
  if (!keys.length || sp.end < sp.start) return works.map(() => ({ span: { ...sp }, months: null }));
  const raw = works.map((w) => (w.money != null && w.money > 0 ? w.money : 0));
  const anyMoney = raw.some((x) => x > 0);
  const m = anyMoney ? raw : works.map(() => 1);
  const total = m.reduce((x, y) => x + y, 0);
  let ptot = 0;
  for (const k of keys) ptot += Math.max(0, pct.get(k) ?? 0);
  const cap = keys.map((k) => (ptot > 0 ? (total * Math.max(0, pct.get(k) ?? 0)) / ptot : total / keys.length));
  const eps = 1e-9 * Math.max(1, total);
  let mi = 0;
  let left = cap[0];
  /* Багтаамжгүй (0%) сарыг алгасна */
  const skip = () => { while (left <= eps && mi < keys.length - 1) { mi += 1; left = cap[mi]; } };
  skip();
  return works.map((w, i) => {
    const alloc = new Map<string, number>();
    let rest = m[i];
    if (rest > 0) {
      while (rest > eps) {
        const take = mi === keys.length - 1 ? rest : Math.min(rest, left);
        if (take > 0) alloc.set(keys[mi], (alloc.get(keys[mi]) ?? 0) + take);
        rest -= take;
        left -= take;
        skip();
      }
      /* Нийтдээ хэт бага мөнгөтэй ажил (`rest ≤ eps`) давталтанд орохгүй — одоогийн сард */
      if (!alloc.size) alloc.set(keys[mi], rest);
    } else alloc.set(keys[mi], 0);
    const used = [...alloc.keys()];
    const first = monthStart(used[0])!;
    const last = monthEnd(used[used.length - 1]);
    const span = { start: Math.max(sp.start, first), end: Math.min(sp.end, last) };
    if (w.vol == null || !(w.vol > 0)) return { span, months: null };
    const frac = new Map<string, number>(monthsOf(span).map((k) => [k, 0]));
    if (m[i] > 0) for (const [k, v] of alloc) frac.set(k, (v / m[i]) * 100);
    else frac.set(used[0], 100);
    return { span, months: splitByPct(w.vol, frac) };
  });
}

/**
 * АЖЛЫН ДАРААЛАЛ УЯЛДААГААР (2026-10-29, бүлгээр төлөвлөх — `Hamaaral`): урдах ажил (энэ жагсаалтад байгаа код) нь
 * хойдохоосоо өмнө. Тогтвортой топологийн эрэмбэ — боломжтой ажлуудаас хамгийн бага мөрийн индексийг эхэлж авна, тиймээс
 * уялдаагүй ажил мөрийн дарааллаар үлдэнэ. Жагсаалтаас гадуурх код үл тоогдоно; дугуй хамааралтай үлдэгдэл мөрийн дарааллаар.
 * Буцаах утга — индексүүд.
 */
export function orderByDeps(items: readonly { code: number | null; deps: readonly number[] }[]): number[] {
  const at = new Map<number, number>();
  items.forEach((x, i) => { if (x.code != null && !at.has(x.code)) at.set(x.code, i); });
  const need = items.map((x, i) => new Set(x.deps.map((c) => at.get(c)).filter((j): j is number => j != null && j !== i)));
  const done = new Set<number>();
  const out: number[] = [];
  while (out.length < items.length) {
    let pick = -1;
    for (let i = 0; i < items.length; i++) {
      if (done.has(i)) continue;
      if ([...need[i]].every((j) => done.has(j))) { pick = i; break; }
    }
    if (pick < 0) pick = items.findIndex((_, i) => !done.has(i));
    done.add(pick);
    out.push(pick);
  }
  return out;
}

/**
 * САРЫН ОБЬЁМЫГ ШИНЭ МУЖ РУУ БУУЛГАХ (2026-10-29 — бүлгийг чирэхэд доторх ажлын задаргааг дагуулна). Хуучин сар бүрийн
 * обьёмыг өдрүүддээ жигд тарааж, өдрүүдийг шинэ муж руу шугаманаар буулгаад сараар нийлүүлнэ; нийлбэр хадгалагдана
 * (`splitByPct`). Шинэ мужийн хоосон сар 0.
 */
export function remapMonths(months: ReadonlyMap<string, number>, from: Span, to: Span): Map<string, number> {
  const total = sumMonths(months);
  const out = new Map<string, number>(monthsOf(to).map((k) => [k, 0]));
  if (!(total > 0)) return out;
  const oldK = dayKeys(from);
  const newK = dayKeys(to);
  if (!oldK.length || !newK.length) return out;
  const cnt = new Map<string, number>();
  for (const k of oldK) cnt.set(k, (cnt.get(k) ?? 0) + 1);
  const accm = new Map<string, number>();
  let got = 0;
  /* 2026-11-20 (аудит): хуучин өдөр бүрийн обьём шинэ мужийн ХАРГАЛЗАХ ХЭСЭГТ [d·L'/L, (d+1)·L'/L) өдрүүдийн давхцлаар
     тарна — урьд нь нэг л шинэ өдөрт буудаг байсан тул сунгахад бүтэн сар 0 болдог байв (1–2 сарын 50/50 → 4 сар: 50/0/0/50) */
  const L = oldK.length;
  const Ln = newK.length;
  oldK.forEach((k, d) => {
    const v = months.get(k);
    if (v == null || !(v > 0)) return;
    const add = v / cnt.get(k)!;
    const a0 = (d * Ln) / L;
    const a1 = ((d + 1) * Ln) / L;
    for (let j = Math.floor(a0); j < Math.min(Ln, Math.ceil(a1)); j++) {
      const w = Math.min(a1, j + 1) - Math.max(a0, j);
      if (!(w > 0)) continue;
      const part = (add * w) / (a1 - a0);
      accm.set(newK[j], (accm.get(newK[j]) ?? 0) + part);
      got += part;
    }
  });
  if (!(got > 0)) return out;
  for (const k of out.keys()) out.set(k, ((accm.get(k) ?? 0) / got) * 100);
  return splitByPct(total, out);
}

/**
 * ГИНЖЭЭР ШИЛЖСЭН мужийн сарын обьём (2026-11-27): муж нь урт хэвээр ЗӨВХӨН шилжсэн бол (уялдааны гинж бүлэг/ажлыг
 * түлхсэн, бүлгийг шилжүүлсэн) задаргааг мөн тэр хэмжээгээр шилжүүлнэ (`remapMonths`, нийлбэр хадгалагдана) — урьд нь
 * `keepMonths` шинэ мужаас гарсан сарыг хаяж нийлбэр чимээгүй задардаг байв. Урт өөрчлөгдсөн / хуучин муж алга /
 * задаргаа хоосон бол урьдын адил `keepMonths`.
 */
export function shiftMonths(to: Span, from: Span | null | undefined, months: ReadonlyMap<string, number>): Map<string, number> {
  if (from && to.end - to.start === from.end - from.start && to.start !== from.start && sumMonths(months) > 0) {
    return remapMonths(months, from, to);
  }
  return keepMonths(to, months);
}

/**
 * ГИНЖЭЭР ШИЛЖСЭН мужийн сарын НӨӨЦ (2026-11-27): обьём шилждэг болсон атал нөөц `keepRes`-ээр хуучин сардаа үлдэж,
 * мужаас гарсан нь чимээгүй хаягддаг байв (3–4-р сарын 10 · 20 хүн 5–6-р сар руу түлхэгдэхэд хоосон болно). Одоо урт
 * хэвээр шилжсэн бол сар бүрийн нөөц ЭХЛЭХ САРЫН ЗӨРҮҮГЭЭР (бүхэл сараар) шилжинэ; шинэ мужаас гарсан сар хамгийн ойрын
 * захын сарт НЭМЭГДЭНЭ — нийлбэр (мөрийн `hun_huch` / `mashin_mehanizm`) ба бүхэл тоо хадгалагдана. Урт өөрчлөгдсөн /
 * хуучин муж алга бол урьдын адил `keepRes`.
 */
export function shiftRes(to: Span, from: Span | null | undefined, prev: ReadonlyMap<string, MonthRes>): Map<string, MonthRes> {
  if (!from || to.end - to.start !== from.end - from.start || to.start === from.start) return keepRes(to, prev);
  const idx = (k: string): number => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const keys = monthsOf(to);
  if (!keys.length) return new Map();
  const off = idx(monthKey(to.start)) - idx(monthKey(from.start));
  const lo = idx(keys[0]);
  const add = (a: number | null, b: number | null): number | null => (a == null ? b : b == null ? a : a + b);
  const out = new Map<string, MonthRes>();
  for (const k of [...prev.keys()].sort()) {
    const v = prev.get(k)!;
    if (v.hun == null && v.mashin == null) continue;
    const at = keys[Math.min(keys.length - 1, Math.max(0, idx(k) + off - lo))];
    const was = out.get(at);
    out.set(at, { hun: add(was?.hun ?? null, v.hun), mashin: add(was?.mashin ?? null, v.mashin) });
  }
  return out;
}

/**
 * ШИЛЖҮҮЛЭЛТИЙН ЗАНГУУ (2026-11-27): `remapMonths` өдрөөр жигд тараадаг тул алдагдалтай — ажлыг +1 өдөр түлхээд буцаахад
 * 400 / 600 нь 406.86 / 593.14 болж, давтах тусам улам тардаг байв (огноо хадгалагдсантай тэнцүү атал сарын обьём өөр
 * ноорог хадгалагдана). Иймд ЭХНИЙ шилжүүлэлтийн өмнөх муж ба задаргааг (`span` · `months`) зангуу болгон хадгалж, дараагийн
 * шилжүүлэлт бүрийг ЗАНГУУНААС шууд бодно: зангууны муж руу буцвал задаргаа яг сэргэнэ, хуримтлагдах алдаа үгүй.
 * Зангуу хүчинтэй байх нөхцөл — оролт нь зангууны сүүлийн гаралт (`at` · `last`) эсвэл сүүлийн оролттой (`inAt` · `inVal`:
 * чирэлтийн алхам бүр, React-ийн давхар дуудлага) таарах; хооронд нь гараар зассан / буцаасан (Ctrl+Z) бол шинэ зангуу.
 */
export type ShiftAnchor<T> = {
  span: Span; months: ReadonlyMap<string, T>;
  inAt: Span; inVal: ReadonlyMap<string, T>;
  at: Span; last: ReadonlyMap<string, T>;
};
/**
 * @param home хадгалагдсан (суурь) муж ба задаргаа — зангуу нь өөр мужаас эхэлсэн (эсвэл алга) үед суурь муж руу буцвал
 *   хадгалагдсан утга яг сэргэнэ
 * @param move `(задаргаа, хуучин муж, шинэ муж)` → шинэ задаргаа (`shiftMonths` / `shiftRes`)
 */
export function shiftAnchored<T>(
  to: Span, was: Span, cur: ReadonlyMap<string, T>, anchor: ShiftAnchor<T> | null | undefined,
  eq: (a: ReadonlyMap<string, T>, b: ReadonlyMap<string, T>) => boolean,
  move: (months: ReadonlyMap<string, T>, from: Span, to: Span) => Map<string, T>,
  home?: { span: Span | null | undefined; months: ReadonlyMap<string, T> | null | undefined },
): { val: Map<string, T>; anchor: ShiftAnchor<T> } {
  const sameSp = (a: Span, b: Span): boolean => a.start === b.start && a.end === b.end;
  const len = (s: Span): number => s.end - s.start;
  const ok = !!anchor && len(anchor.span) === len(to)
    && ((sameSp(anchor.at, was) && eq(anchor.last, cur)) || (sameSp(anchor.inAt, was) && eq(anchor.inVal, cur)));
  const span = ok ? anchor!.span : was;
  const months = ok ? anchor!.months : cur;
  /* 2026-11-27 (засвар): суурь утгыг зөвхөн задаргаа нь суурийн ГАР ЗАСВАРГҮЙ шилжүүлэлт байвал сэргээнэ — хооронд нь
     гараар зассан (Мар 100 / Апр 880 / May 20) бол суурь муж руу буцахад ч гар засвар шилжиж үлдэнэ, хаягдахгүй. */
  const hs = home?.span, hm = home?.months;
  const fromHome = (m: ReadonlyMap<string, T>, s: Span): boolean =>
    !!hs && !!hm && (sameSp(s, hs) ? eq(m, hm) : len(s) === len(hs) && eq(m, move(hm, hs, s)));
  const val = sameSp(span, to) ? new Map(months)
    : hs && hm && sameSp(hs, to) && (fromHome(cur, was) || (ok && fromHome(months, span))) ? new Map(hm)
    : move(months, span, to);
  return { val, anchor: { span, months: ok ? months : new Map(months), inAt: was, inVal: new Map(cur), at: to, last: val } };
}

/* ══════════════════ Төлөвлөгөөт хувь (S-муруй) ══════════════════ */

/**
 * САРЫН ЗАДАРГАА АЖЛЫН МУЖААС ГАДУУР УУ (2026-12-01, хэрэглэгч: «шугаман дүрэм рүү шилжих») — муж хүчинтэй (хоёр огноо
 * төгсгөлөг, эхлэх ≤ дуусах) БА обьёмтой (> 0) аль нэг сар тэр мужтай огт давхцахгүй бол `true`. Ийм задаргаа хуучирсан
 * (огноо «Гүйцэтгэл бөглөх»-д солигдсон ч 186-ын сарууд хуучин сардаа үлдсэн) — `planPctFromMonths` түүнийг үл тооно,
 * «Хуваарь» / «Гүйцэтгэл бөглөх» мөрийг тэмдэглэнэ. Муж алга / хагас / урвуу бол `false` (шалгах зүйлгүй).
 */
export function monthsOutsideSpan(
  m: ReadonlyMap<string, number>,
  span: { start: number | null; end: number | null } | null | undefined,
): boolean {
  const s0 = span?.start ?? null;
  const e0 = span?.end ?? null;
  if (s0 == null || e0 == null || !Number.isFinite(s0) || !Number.isFinite(e0) || s0 > e0) return false;
  for (const [k, v] of m) {
    if (!(v > 0)) continue;
    const ms = monthStart(k);
    if (ms == null) continue;
    if (Math.max(ms, s0) > Math.min(monthEnd(k), e0)) return true;
  }
  return false;
}

/**
 * САРЫН ОБЬЁМООС төлөвлөгөөт гүйцэтгэлийн хувь (0–1) — хэрэглэгчийн шийдвэр №5а.
 *
 * 2026-12-01 (хэрэглэгчийн шийдвэр):
 *   · `total` — ажлын ОДООГИЙН обьём (тэр блокийнх). > 0 бол хуваагч нь ТЭР (сарын нийлбэр 80, обьём 100 → дээд тал нь
 *     80%); сарын нийлбэр обьёмоос их бол үр дүн 1-ээр хязгаарлагдана. Мэдэгдэхгүй / 0 бол урьдын адил сарын нийлбэрээр.
 *     Урьд нь үргэлж сарын нийлбэрээр хуваадаг байсан тул батлагдсаны дараа обьём өөрчлөгдөхөд (1,000 → 1,200) задаргаа
 *     өөрийгөө 100% болгож, долоо хоногийн нэмэгдэл (`weekPct`, ÷ обьём) өөр хуваагчтай нийлдэг байв.
 *   · Обьёмтой сар ажлын өөрийн хүчинтэй мужтай давхцахгүй бол (`monthsOutsideSpan`) задаргааг ҮЛ ТООНО — `null`, дуудагч
 *     огнооны шугаман дүрэм рүү шилжинэ. Урьдын «давхцахгүй бол бүтэн сар» дүрмийг ОРЛОНО (эхлээгүй ажил 100% гардаг байв).
 */
export function planPctFromMonths(
  m: ReadonlyMap<string, number>,
  asOf: number,
  span?: { start: number | null; end: number | null } | null,
  total?: number | null,
): number | null {
  const sum = sumMonths(m);
  if (!(sum > 0)) return null;
  const s0 = span?.start ?? null;
  const e0 = span?.end ?? null;
  if (s0 != null && e0 != null && Number.isFinite(s0) && Number.isFinite(e0) && s0 > e0) return null;
  const own = s0 != null && e0 != null && Number.isFinite(s0) && Number.isFinite(e0)
    ? { start: s0, end: e0 } : null;
  if (own && monthsOutsideSpan(m, own)) return null;
  const denom = total != null && Number.isFinite(total) && total > 0 ? total : sum;
  const keys = [...m.keys()].sort();
  let done = 0;
  for (const k of keys) {
    const ms = monthStart(k);
    if (ms == null) continue;
    const me = monthEnd(k);
    const v = m.get(k) ?? 0;
    /* Сарын цонх — ажлын мужтай огтлолцол (обьёмгүй сар давхцахгүй байж болно — бүтэн сараар, нөлөөгүй) */
    let w: Span = { start: ms, end: me };
    if (own) {
      const a = Math.max(ms, own.start);
      const z = Math.min(me, own.end);
      if (a <= z) w = { start: a, end: z };
    }
    const f = spanFrac(w, asOf);
    done += v * f;
    if (f < 1) break;
  }
  return Math.max(0, Math.min(1, done / denom));
}

/* ══════════════════ Хүснэгтийн мөр ══════════════════ */

/** Нэг мөр — багц · ажил · блок · сар */
export type ObyemRow = {
  oid: number | null;
  bagts: string;
  bagtsNer: string;
  des: number;
  ajilNo: string;
  ajilNer: string;
  blok: string;
  sar: string;
  obyem: number;
  negj: string;
  niit: number | null;
  /** Сарын нөөц (2026-09-24) — талбар байхгүй/бөглөөгүй бол `null` */
  hun: number | null;
  mashin: number | null;
};

/**
 * `dkey` — мөрийг ДАВТАГДАШГҮЙ болгох зорилготой түлхүүр.
 */
export const dkeyOf = (bagts: string, des: number, blok: string, sar: string): string =>
  `${bagts}|${TURUL_PLAN}|${des}|${blok}|${sar}`;

/** Багц → ажлын код → блок → сар → обьём */
export type PkgPlan = Map<number, Map<string, Map<string, number>>>;

/** Мөрийг тодорхойлох хамтын мэдээлэл — бичихэд ЗААВАЛ дагалдана */
export type WorkMeta = {
  bagts: string;
  bagtsNer: string;
  des: number;
  ajilNo: string;
  ajilNer: string;
  /** Хэмжих нэгж («м³») — тоо өөрөө утгатай байхын тулд мөр бүрд */
  negj: string;
  /** Мөрийн нийт Обьём — нийлбэр таарсныг аппгүйгээр шалгах боломж */
  niit: number | null;
};

/**
 * `sar` (DateOnly) талбарт БИЧИХ утга — «YYYY-MM-01» МӨР; буруу сар бол `null`.
 */
export const sarDateOnly = (key: string): string | null => (monthStart(key) == null ? null : `${key.trim()}-01`);

/**
 * Мөрийн САРЫН ТҮЛХҮҮР («YYYY-MM») — `sar_txt`-ээс, хоосон/эвдэрсэн бол `sar` (DateOnly)-аас.
 */
export function sarKeyOf(a: Record<string, unknown>): string {
  const t = String(a.sar_txt ?? '').trim();
  if (monthStart(t) != null) return t;
  const v = a.sar;
  if (typeof v === 'number' && Number.isFinite(v)) return monthKey(Math.round(v / 86_400_000) * 86_400_000);
  if (typeof v === 'string') {
    const m = /^(\d{4})-(\d{2})/.exec(v.trim());
    if (m && monthStart(`${m[1]}-${m[2]}`) != null) return `${m[1]}-${m[2]}`;
  }
  return t;
}

/** Түүхий `features` → бүтэц. Гэмтэлтэй мөрийг АЛГАСНА, унагахгүй. */
export function toPkgPlan(
  feats: readonly { attributes: Record<string, unknown> }[],
): PkgPlan {
  const out: PkgPlan = new Map();
  for (const f of feats) {
    const a = f.attributes;
    if (a.des_dugaar == null || a.obyem == null) continue;
    const des = Number(a.des_dugaar);
    const blok = String(a.blok ?? '').trim();
    const sar = sarKeyOf(a);
    const v = Number(a.obyem);
    if (!Number.isInteger(des) || !blok || !monthStart(sar) || !Number.isFinite(v)) continue;
    let byBlok = out.get(des);
    if (!byBlok) { byBlok = new Map(); out.set(des, byBlok); }
    let byMonth = byBlok.get(blok);
    if (!byMonth) { byMonth = new Map(); byBlok.set(blok, byMonth); }
    byMonth.set(sar, v);
  }
  return out;
}

/**
 * Түүхий `features` → сарын НӨӨЦ (2026-09-24). `toPkgPlan`-ын хажууд:
 * ОБЬЁМТОЙ (хүчинтэй) мөрөөс л, хүн/машин ХОЁУЛАА `null` бол алгасна —
 * талбаргүй үйлчилгээнд хоосон Map буцна, унахгүй.
 */
export function toPkgRes(
  feats: readonly { attributes: Record<string, unknown> }[],
): PkgRes {
  const out: PkgRes = new Map();
  const numOrNull = (x: unknown): number | null => {
    if (x == null || x === '') return null;
    const v = Number(x);
    return Number.isFinite(v) ? v : null;
  };
  for (const f of feats) {
    const a = f.attributes;
    if (a.des_dugaar == null || a.obyem == null) continue;
    const des = Number(a.des_dugaar);
    const blok = String(a.blok ?? '').trim();
    const sar = sarKeyOf(a);
    if (!Number.isInteger(des) || !blok || !monthStart(sar) || !Number.isFinite(Number(a.obyem))) continue;
    const hun = numOrNull(a.hun_huch);
    const mashin = numOrNull(a.mashin_mehanizm);
    if (hun == null && mashin == null) continue;
    let byBlok = out.get(des);
    if (!byBlok) { byBlok = new Map(); out.set(des, byBlok); }
    let byMonth = byBlok.get(blok);
    if (!byMonth) { byMonth = new Map(); byBlok.set(blok, byMonth); }
    byMonth.set(sar, { hun, mashin });
  }
  return out;
}

/**
 * `dkey → ObjectID` индекс, ДАВХАРДЛЫГ ялган.
 */
export function indexOids(
  feats: readonly { attributes: Record<string, unknown> }[],
): { oids: Map<string, number>; dups: number[] } {
  const oids = new Map<string, number>();
  const dups: number[] = [];
  for (const f of feats) {
    const k = String(f.attributes.dkey ?? '');
    const o = f.attributes.objectid;
    if (!k || o == null) continue;
    const was = oids.get(k);
    if (was != null) dups.push(was);
    oids.set(k, Number(o));
  }
  return { oids, dups };
}

/* ══════════════════ Бичилтийн багц ══════════════════ */

/** `applyEdits`-д бэлэн багц */
export type PlanEdits = {
  adds: Record<string, unknown>[];
  updates: Record<string, unknown>[];
  deletes: number[];
  dups?: number[];
  /**
   * Эдгээр мөрийн БАГЦЫН түлхүүр («b1_9f») — эрхийн шалгалтад (2026-11-23). Устгах мөр (`deletes`/`dups`) зөвхөн
   * objectid тул багцыг нь аргументаас тодорхойлох боломжгүй — дуудагч энд заавал өгнө (`applyPlanEdits`).
   */
  pkgKey?: string;
};

/**
 * НЭГ БЛОКИЙН сарын задаргааг ОРЛУУЛАХ багц — цэвэр функц, тестлэгдэнэ.
 *
 * @param oids `dkey → ObjectID` (аль хэдийн байгаа мөрүүд)
 */
/**
 * Сарын НӨӨЦИЙН бичилт (2026-09-24) — `buildEdits`-ийн 6 дахь, СОНГОМОЛ аргумент.
 */
export type ResEdits = {
  cur: ReadonlyMap<string, MonthRes>;
  prev: ReadonlyMap<string, MonthRes>;
  fields: { hun: boolean; mashin: boolean };
};

export function buildEdits(
  meta: WorkMeta,
  blok: string,
  months: ReadonlyMap<string, number>,
  prev: ReadonlyMap<string, number>,
  oids: ReadonlyMap<string, number>,
  res?: ResEdits,
): PlanEdits {
  const out: PlanEdits = { adds: [], updates: [], deletes: [] };
  const resAttrs = (sar: string): Record<string, unknown> => {
    if (!res) return {};
    const v = res.cur.get(sar);
    const o: Record<string, unknown> = {};
    if (res.fields.hun) o.hun_huch = v?.hun ?? null;
    if (res.fields.mashin) o.mashin_mehanizm = v?.mashin ?? null;
    return o;
  };
  /** Нөөц (бичигдэх талбаруудаар) өөрчлөгдсөн үү */
  const resChanged = (sar: string): boolean => {
    if (!res) return false;
    const a = res.cur.get(sar);
    const b = res.prev.get(sar);
    return (res.fields.hun && (a?.hun ?? null) !== (b?.hun ?? null))
      || (res.fields.mashin && (a?.mashin ?? null) !== (b?.mashin ?? null));
  };
  const attrs = (sar: string, v: number) => ({
    dkey: dkeyOf(meta.bagts, meta.des, blok, sar),
    turul: TURUL_PLAN,
    bagts: meta.bagts,
    bagts_ner: canonPkg(meta.bagtsNer),
    des_dugaar: meta.des,
    ajil_no: meta.ajilNo,
    ajil_ner: meta.ajilNer,
    blok,
    sar: sarDateOnly(sar),
    sar_txt: sar,
    obyem: v,
    negj: meta.negj,
    niit_obyem: meta.niit,
    ...resAttrs(sar),
  });

  for (const [sar, v] of months) {
    const key = dkeyOf(meta.bagts, meta.des, blok, sar);
    const oid = oids.get(key);
    if (oid == null) { out.adds.push({ attributes: attrs(sar, v) }); continue; }
    if (prev.get(sar) === v && !resChanged(sar)) continue;   // өөрчлөгдөөгүй (обьём ∧ нөөц)
    out.updates.push({ attributes: { objectid: oid, ...attrs(sar, v) } });
  }
  for (const sar of prev.keys()) {
    if (months.has(sar)) continue;
    const oid = oids.get(dkeyOf(meta.bagts, meta.des, blok, sar));
    if (oid != null) { out.deletes.push(oid); continue; }
    console.warn(
      `[selbe] сарын обьём: ${meta.des} · ${blok} · ${sar} — OID олдсонгүй, устгагдсангүй.`,
      'Хуудсаа дахин ачаалж хадгална уу.',
    );
  }
  return out;
}

/* ══════════════════ Сүлжээ ══════════════════ */

/** 186-ийн кодод нэрлэсэн талбарууд — `tools/data-audit.mjs` схемийн тулгалтад ч (2026-11-04) */
export const OBYEM_FIELDS = [
  'objectid', 'dkey', 'des_dugaar', 'blok', 'sar', 'sar_txt', 'obyem', 'niit_obyem',
];
const FIELDS = OBYEM_FIELDS;

/**
 * САРЫН НӨӨЦИЙН ТАЛБАР үйлчилгээнд БАЙНА УУ (2026-09-24) — `hyanalt.ts`-ийн
 * `serviceFieldNames` загвар: `?f=json`-ийг нэг удаа уншиж кэшилнэ.
 *   · `true`/`false` — байна/алга;
 *   · `null` — шалгаж чадсангүй (сүлжээ, 200-алдаа): дуудагч «мэдэхгүй».
 */
let resFieldsCache: { hun: boolean; mashin: boolean } | null = null;
let resFieldsFlight: Promise<{ hun: boolean | null; mashin: boolean | null }> | null = null;
export async function obyemResFields(): Promise<{ hun: boolean | null; mashin: boolean | null }> {
  if (resFieldsCache) return resFieldsCache;
  if (resFieldsFlight) return resFieldsFlight;
  const p = (async () => {
    try {
      const j = await agsFetch(HUVAARI_OBYEM, {}) as { fields?: { name: string }[] };
      if (!Array.isArray(j.fields)) return { hun: null, mashin: null };
      const names = new Set(j.fields.map((x) => x.name));
      resFieldsCache = { hun: names.has('hun_huch'), mashin: names.has('mashin_mehanizm') };
      return resFieldsCache;
    } catch {
      return { hun: null, mashin: null };
    } finally {
      resFieldsFlight = null;
    }
  })();
  resFieldsFlight = p;
  return p;
}

/**
 * Багцын БҮХ төлөвлөгөөг татна.
 */
export async function loadPkgPlan(
  bagts: string,
): Promise<{ plan: PkgPlan; res: PkgRes; oids: Map<string, number>; dups: number[] }> {
  const rf = await obyemResFields();
  const outFields = rf.hun == null || rf.mashin == null
    ? '*'
    : [...FIELDS, ...(rf.hun ? ['hun_huch'] : []), ...(rf.mashin ? ['mashin_mehanizm'] : [])].join(',');
  const feats: { attributes: Record<string, unknown> }[] = [];
  for (let off = 0; ; ) {
    const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
      where: `bagts = '${bagts.replace(/'/g, "''")}' AND turul = '${TURUL_PLAN}'`,
      outFields,
      orderByFields: 'objectid ASC',
      resultOffset: String(off),
      resultRecordCount: '2000',
      returnGeometry: 'false',
    });
    const f = (j.features ?? []) as { attributes: Record<string, unknown> }[];
    feats.push(...f);
    if (!f.length || (!j.exceededTransferLimit && f.length < 2000)) break;
    off += f.length;
  }
  const { oids, dups } = indexOids(feats);
  return { plan: toPkgPlan(feats), res: toPkgRes(feats), oids, dups };
}

/** `loadPkgPlan`-ийн буцаах хэлбэр */
export type PkgPlanData = Awaited<ReturnType<typeof loadPkgPlan>>;

/** Түүхий мөрүүдийг `bagts`-аар бүлэглэж багц бүрийн `loadPkgPlan`-тай ИЖИЛ бүтэц болгоно (цэвэр — тестлэгдэнэ) */
export function groupPkgPlans(feats: readonly { attributes: Record<string, unknown> }[]): Map<string, PkgPlanData> {
  const by = new Map<string, { attributes: Record<string, unknown> }[]>();
  for (const f of feats) {
    const k = String(f.attributes.bagts ?? '').trim();
    if (!k) continue;
    const list = by.get(k);
    if (list) list.push(f); else by.set(k, [f]);
  }
  const out = new Map<string, PkgPlanData>();
  for (const [k, list] of by) {
    const { oids, dups } = indexOids(list);
    out.set(k, { plan: toPkgPlan(list), res: toPkgRes(list), oids, dups });
  }
  return out;
}

/**
 * БҮХ БАГЦЫН төлөвлөгөө — хүснэгтийг НЭГ удаа (`turul = 'tolovlolt'`, 2000-аар хуудаслаж) уншиж `bagts`-аар бүлэглэнэ
 * (2026-12-01, хурдны аудит). Урьд нь төлөвлөгөөт муруй · «Төсөл төлөвлөгөө биелэлт» · сарын мөнгө гурвуулаа `PKGS`-ийн
 * хуудас бүрээр тус тусдаа `loadPkgPlan` дууддаг байв (хэрэглэгч бүрд 64 хүсэлт). Модулийн кэш: 5 минут, 186-д бичихэд
 * (`HUVAARI_OBYEM`) болон толгойн «Шинэчлэх»-ээр унана; уналт кэшлэгдэхгүй (дуудагч дахин оролдоход шинээр татна).
 */
let allPlansCache: { at: number; p: Promise<Map<string, PkgPlanData>> } | null = null;
register(() => { allPlansCache = null; }, ['HUVAARI_OBYEM']);
const ALL_PLANS_TTL_MS = 5 * 60_000;
export function loadAllPkgPlans(): Promise<Map<string, PkgPlanData>> {
  if (allPlansCache && Date.now() - allPlansCache.at <= ALL_PLANS_TTL_MS) return allPlansCache.p;
  const p = (async () => {
    const rf = await obyemResFields();
    const outFields = rf.hun == null || rf.mashin == null
      ? '*'
      : [...FIELDS, 'bagts', ...(rf.hun ? ['hun_huch'] : []), ...(rf.mashin ? ['mashin_mehanizm'] : [])].join(',');
    const feats: { attributes: Record<string, unknown> }[] = [];
    for (let off = 0; ; ) {
      const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
        where: `turul = '${TURUL_PLAN}'`,
        outFields,
        orderByFields: 'objectid ASC',
        resultOffset: String(off),
        resultRecordCount: '2000',
        returnGeometry: 'false',
      });
      const f = (j.features ?? []) as { attributes: Record<string, unknown> }[];
      feats.push(...f);
      if (!f.length || (!j.exceededTransferLimit && f.length < 2000)) break;
      off += f.length;
    }
    return groupPkgPlans(feats);
  })();
  const slot = { at: Date.now(), p };
  allPlansCache = slot;
  p.catch(() => { if (allPlansCache === slot) allPlansCache = null; });
  return p;
}

/**
 * Багцын төлөвлөгөө — `loadAllPkgPlans`-ын НЭГ уншилтаас (кэштэй). `loadPkgPlan`-тай ижил хэлбэр; мөргүй багц → хоосон.
 * ЗӨВХӨН УНШИГЧИД: буцаасан Map-ууд бусад дуудагчтай ХУВААЛЦАГДАНА — өөрчилж болохгүй. «Хуваарь»-ийн хадгалах зам
 * `loadPkgPlan`-аа хэрэглэнэ (шинэ ObjectID хэрэгтэй).
 */
export async function loadPkgPlanCached(pkgKey: string): Promise<PkgPlanData> {
  const all = await loadAllPkgPlans();
  return all.get(pkgKey) ?? { plan: new Map(), res: new Map(), oids: new Map(), dups: [] };
}

/**
 * ТӨЛӨВЛӨГӨӨНИЙ МӨРИЙН ТОО — хүснэгт бүхэлдээ (`turul = 'tolovlolt'`), нэг `returnCountOnly` асуулга.
 */
export async function countPlanRows(): Promise<number | null> {
  try {
    const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
      where: `turul = '${TURUL_PLAN}'`,
      returnCountOnly: 'true',
    }) as { count?: unknown };
    const c = Number(j.count);
    return Number.isFinite(c) ? c : null;
  } catch {
    return null;
  }
}

/** Багцын түлхүүр («b1_9f») → багцын нэр → `huvaariAcl.requirePlanWrite` (тойрог импортоос сэргийлж хойшлуулан ачаална) */
async function requirePlanWriteOf(pkgKey: string | null): Promise<void> {
  if (typeof window === 'undefined') return;
  const [{ requirePlanWrite }, { PKGS }, { writeGuardsOn }] = await Promise.all([import('./huvaariAcl'), import('@/modules/sheet/bagts.pkg'), import('./who')]);
  const group = pkgKey == null ? null : PKGS.find((p) => p.key === pkgKey)?.group ?? null;
  /* 2026-11-23 (засвар): багц тодорхойгүй (түлхүүр өгөгдөөгүй / `PKGS`-д алга) үед урьд нь «АЛЬ НЭГ багцын зохиогч эсвэл
     батлагч» гэж зөөлөрдөг байв — «Багц 1»-ийн зохиогч өөр багцын мөрийг устгах боломжтой. Одоо татгалзана. */
  if (group == null) {
    if (!writeGuardsOn() || !AUTH.appId) return;
    throw new Error(tr('Багц тодорхойгүй тул хуваарийн обьёмд бичих боломжгүй — хуудсаа шинэчилнэ үү.'));
  }
  requirePlanWrite(group);
}

/**
 * Багц засварыг хадгална. Буцаах нь (нэмсэн, шинэчилсэн, устгасан) тоо.
 */
/** `applyPlanEdits`-ийн тасарсан шат (2026-10-12) — `all` = ≤500 мөрийн нэг хүсэлт */
export type PlanWritePhase = 'all' | 'dups' | 'adds' | 'updates' | 'deletes';
/**
 * `applyPlanEdits`-ийн шидсэн алдааны нэмэлт талбарууд (2026-10-12): `written` — тасрахаас ӨМНӨ
 * баталгаатай бичигдсэн мөр; `total` — нийт илгээх мөр; `phase` — тасарсан шат.
 */
export type PlanWriteErr = Error & { written?: number; total?: number; phase?: PlanWritePhase };
export async function applyPlanEdits(e: PlanEdits, opts: { checked?: boolean } = {}): Promise<[number, number, number]> {
  /* 2026-11-20 (засвар): «Үндсэн хугацаа»-ын сарын хувийн мөр (`bagts` = «CF:<id>») багцын түлхүүр биш — дуудагч
     (`patchPkgPct` · `savePkgPct`) эрхээ өөрөө шалгасан тул энд хуваарийн эрх шаардахгүй */
  if (!opts.checked) {
    /* 2026-11-23 (засвар): багцыг зөвхөн нэмэх/шинэчлэх мөрийн `bagts`-аас уншдаг байсан — зөвхөн устгалттай багц засвар
       (эсвэл `bagts`-гүй мөр) «аль нэг багцын эрх»-ээр нэвтэрдэг байв. Одоо: устгалт / `bagts`-гүй мөр байвал дуудагч
       `e.pkgKey` заавал өгнө; өгөгдсөн ба мөрүүдээс олдсон БҮХ багцад эрх шаардана. */
    const keys = new Set<string>();
    let unknown = e.deletes.length > 0 || (e.dups?.length ?? 0) > 0;
    for (const x of [...e.adds, ...e.updates]) {
      const b = (x.attributes as Record<string, unknown> | undefined)?.bagts ?? x.bagts;
      if (typeof b === 'string' && b) keys.add(b); else unknown = true;
    }
    if (e.pkgKey) keys.add(e.pkgKey);
    else if (unknown) await requirePlanWriteOf(null);
    for (const k of keys) await requirePlanWriteOf(k);
  }
  const chunk = <T>(a: T[]) => {
    const out: T[][] = [];
    for (let i = 0; i < a.length; i += 500) out.push(a.slice(i, i + 500));
    return out;
  };
  let a = 0; let u = 0; let dl = 0;
  let lost = false;
  type Res = { success?: boolean; error?: { description?: string } };
  let total = 0;
  const run = async (body: Record<string, string>, want: [number, number, number], phase: PlanWritePhase) => {
    try {
      const j = await agsFetch(`${HUVAARI_OBYEM}/applyEdits`, {
        ...body, rollbackOnFailure: 'true',
      });
      const keys = ['addResults', 'updateResults', 'deleteResults'] as const;
      for (let n = 0; n < keys.length; n += 1) {
        const res = (j[keys[n]] ?? []) as Res[];
        const bad = res.find((r) => r.success === false);
        if (bad) {
          throw new Error(
            `${bad.error?.description || tr('Хуваарийн обьём хадгалагдсангүй')}`
            + ` ${tr('({0} нэмсэн · {1} шинэчилсэн · {2} устгасан)', String(a), String(u), String(dl))}`,
          );
        }
        const unsure = res.some((r) => r.success !== true);
        if (res.length !== want[n] || unsure) {
          throw new ArcGISError(
            `${res.length !== want[n]
              ? tr('Серверээс {0} мөрийн хариу ирэх ёстой, {1} ирлээ', want[n], res.length)
              : tr('Серверийн хариунд мөрийн үр дүн алга — бичигдсэн эсэх тодорхойгүй')}`
            + ` ${tr('({0} нэмсэн · {1} шинэчилсэн · {2} устгасан)', String(a), String(u), String(dl))}`,
            `${HUVAARI_OBYEM}/applyEdits`,
          );
        }
      }
      a += want[0]; u += want[1]; dl += want[2];
    } catch (err) {
      if (err && typeof err === 'object') {
        const x = err as PlanWriteErr;
        x.written = a + u + dl;
        x.total = total;
        x.phase = phase;
      }
      throw err;
    }
  };
  try {
    const dupSet = new Set((e.dups ?? []).filter((x) => Number.isFinite(x)));
    const dups = [...dupSet];
    const rest = e.deletes.filter((x) => !dupSet.has(x));
    const deletes = [...dups, ...rest];
    total = e.adds.length + e.updates.length + deletes.length;
    if (total > 0 && total <= 500) {
      const body: Record<string, string> = {};
      if (e.adds.length) body.adds = JSON.stringify(e.adds);
      if (e.updates.length) body.updates = JSON.stringify(e.updates);
      if (deletes.length) body.deletes = deletes.join(',');
      await run(body, [e.adds.length, e.updates.length, deletes.length], 'all');
    } else {
      for (const c of chunk(dups)) await run({ deletes: c.join(',') }, [0, 0, c.length], 'dups');
      for (const c of chunk(e.adds)) await run({ adds: JSON.stringify(c) }, [c.length, 0, 0], 'adds');
      for (const c of chunk(e.updates)) await run({ updates: JSON.stringify(c) }, [0, c.length, 0], 'updates');
      for (const c of chunk(rest)) await run({ deletes: c.join(',') }, [0, 0, c.length], 'deletes');
    }
  } catch (err) {
    if (isLostWrite(err)) lost = true;
    throw err;
  } finally {
    if (a + u + dl > 0 || lost) invalidate('HUVAARI_OBYEM');
  }
  return [a, u, dl];
}

/* ══════════════════ Багцын сарын хувь (2026-11-05) ══════════════════ */

/**
 * БАГЦЫН САРЫН ХУВЬ — гүйцэтгэлийн хүснэгттэй багцын САНХҮҮЖИЛТИЙН сарын төлөвлөгөө (0–100, нийлбэр 100) Хуваарьт
 * хадгалагдана (хэрэглэгч 2026-11-05: «гараар бичсэн датаг Хуваарь руу оруулаад солих» — «Cashflow хуваарилах»-аас хасав).
 * Ижил 186 хүснэгтэд ТУСДАА төрлөөр (`turul = 'sar_huvi'`): `bagts` = багцын түлхүүр (`bagtsKey`, «БАГЦ1»),
 * `des_dugaar`/`blok` хоосон, `obyem` = тэр сарын хувь. Сарын мөнгө = хувь × ХО дүн (`monthlyMoney`).
 * Ажил бүрийн огноо/сарын обьёмын мөрүүд (`turul = 'tolovlolt'`) үүнд ХОЛБОГДОХГҮЙ — хөндөгдөхгүй.
 */
export const TURUL_PCT = 'sar_huvi';

/** `dkey` — багц · сар бүрд ганц мөр */
export const pctDkeyOf = (pkg: string, sar: string): string => `${pkg}|${TURUL_PCT}|${sar}`;

/** Багцын түлхүүр → «YYYY-MM» → хувь (0–100) */
export type PkgPct = Map<string, Map<string, number>>;

/** Түүхий `features` → бүтэц. Гэмтэлтэй мөрийг алгасна; давхар `dkey` бол СҮҮЛИЙНХ (OID өсөхөөр) */
export function toPkgPct(feats: readonly { attributes: Record<string, unknown> }[]): PkgPct {
  const out: PkgPct = new Map();
  for (const f of feats) {
    const a = f.attributes;
    const pkg = String(a.bagts ?? '').trim();
    const sar = sarKeyOf(a);
    const v = a.obyem == null ? NaN : Number(a.obyem);
    if (!pkg || monthStart(sar) == null || !Number.isFinite(v)) continue;
    let m = out.get(pkg);
    if (!m) { m = new Map(); out.set(pkg, m); }
    m.set(sar, v);
  }
  return out;
}

const PCT_FIELDS = ['objectid', 'dkey', 'bagts', 'sar', 'sar_txt', 'obyem'];

/**
 * Бүх багцын сарын хувь + `dkey → ObjectID` (бичилтэд). Алдаа шидэгдэнэ — дуудагч «уншигдсангүй» гэж үзнэ (хоосон БИШ).
 * @param pkg (2026-12-01) өгвөл ЗӨВХӨН тэр түлхүүрийн (`bagts` — «БАГЦ1» / «CF:<id>») мөрүүд: нэг гэрээг хадгалахад бүх
 *   гэрээний хувийг татахгүй (`patchPkgPct` · `savePkgPct`)
 */
export async function loadPkgPct(pkg?: string): Promise<{ pct: PkgPct; oids: Map<string, number>; dups: number[]; dupsByPkg: Map<string, number[]> }> {
  const only = pkg == null ? '' : ` AND bagts = '${pkg.replace(/'/g, "''")}'`;
  const feats: { attributes: Record<string, unknown> }[] = [];
  for (let off = 0; ; ) {
    const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
      where: `turul = '${TURUL_PCT}'${only}`,
      outFields: PCT_FIELDS.join(','),
      orderByFields: 'objectid ASC',
      resultOffset: String(off),
      resultRecordCount: '2000',
      returnGeometry: 'false',
    });
    const f = (j.features ?? []) as { attributes: Record<string, unknown> }[];
    feats.push(...f);
    if (!f.length || (!j.exceededTransferLimit && f.length < 2000)) break;
    off += f.length;
  }
  const oids = new Map<string, number>();
  const dups: number[] = [];
  /* 2026-11-23 (аудит №19): давхар мөрийг БАГЦААР — нэг багцыг хадгалахад бусад багцын мөрийг (тэдний эрхгүйгээр) устгахгүй */
  const dupsByPkg = new Map<string, number[]>();
  for (const f of feats) {
    const a = f.attributes;
    const oid = Number(a.objectid);
    const pkg = String(a.bagts ?? '').trim();
    const sar = sarKeyOf(a);
    if (!Number.isInteger(oid) || !pkg || monthStart(sar) == null) continue;
    const k = pctDkeyOf(pkg, sar);
    const old = oids.get(k);
    if (old != null) {
      dups.push(old);
      (dupsByPkg.get(pkg) ?? dupsByPkg.set(pkg, []).get(pkg)!).push(old);
    }
    oids.set(k, oid);
  }
  return { pct: toPkgPct(feats), oids, dups, dupsByPkg };
}

/**
 * Нэг багцын сарын хувийг ОРЛУУЛАХ багц (цэвэр — тестлэгдэнэ). `next`-д `null`/NaN утгатай сар УСТАНА (хоосон сар
 * хадгалагдахгүй); `next`-д байхгүй хуучин сар мөн устна. Утга өөрчлөгдөөгүй сар илгээгдэхгүй.
 */
export function pctEdits(
  pkg: string,
  name: string,
  cur: ReadonlyMap<string, number>,
  oids: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, number | null>,
): PlanEdits {
  const out: PlanEdits = { adds: [], updates: [], deletes: [] };
  const seen = new Set<string>();
  for (const [sar, v] of next) {
    if (monthStart(sar) == null) continue;
    seen.add(sar);
    const k = pctDkeyOf(pkg, sar);
    const oid = oids.get(k);
    if (v == null || !Number.isFinite(v)) {
      if (oid != null) out.deletes.push(oid);
      continue;
    }
    if (oid == null) {
      out.adds.push({ attributes: {
        dkey: k, turul: TURUL_PCT, bagts: pkg, bagts_ner: canonPkg(name), sar: sarDateOnly(sar), sar_txt: sar, obyem: v, negj: '%',
      } });
    } else if (!(Math.abs((cur.get(sar) ?? NaN) - v) < 1e-9)) {
      out.updates.push({ attributes: { objectid: oid, obyem: v } });
    }
  }
  for (const sar of cur.keys()) {
    if (seen.has(sar)) continue;
    const oid = oids.get(pctDkeyOf(pkg, sar));
    if (oid != null) out.deletes.push(oid);
  }
  return out;
}

/**
 * Шинээр уншсан сарын хувь + ЗӨВХӨН хэрэглэгчийн зассан сарууд → орлуулах багц (цэвэр). Цонх нээлттэй үед өөр хүний
 * бичсэн, засаагүй сар хуучин утгаараа дарагдахгүй. `null` = тэр сарыг устгана.
 */
export function pctPatched(fresh: ReadonlyMap<string, number>, patch: ReadonlyMap<string, number | null>): Map<string, number | null> {
  const out = new Map<string, number | null>(fresh);
  for (const [k, v] of patch) out.set(k, v);
  return out;
}

/** Зассан саруудыг шинээр уншсан утгын дээр бичнэ. Буцаах нь — хадгалсны дараах бүтэн сарын хувь. */
export async function patchPkgPct(pkg: string, name: string, patch: ReadonlyMap<string, number | null>): Promise<Map<string, number>> {
  /* 2026-11-19: «Санхүү засах» эсвэл тэр багцын хуваарийн зохиогч (`huvaariAcl.canEditMainSpan`) */
  {
    const { canEditMainSpan } = await import('./huvaariAcl');
    const { currentUser } = await import('./who');
    if (!canEditMainSpan(currentUser(), name)) throw new Error(tr('Энэ багцын «Үндсэн хугацаа»-г засах эрхгүй — «Санхүү засах» эрх эсвэл тэр багцын хуваарийн зохиогч байх ёстой.'));
  }
  const { pct, oids, dupsByPkg } = await loadPkgPct(pkg);
  const dups = dupsByPkg.get(pkg) ?? [];
  const cur = pct.get(pkg) ?? new Map<string, number>();
  const next = pctPatched(cur, patch);
  const e = pctEdits(pkg, name, cur, oids, next);
  e.dups = dups;
  if (e.adds.length || e.updates.length || e.deletes.length || dups.length) await applyPlanEdits(e, { checked: true });
  const out = new Map<string, number>();
  for (const [k, v] of next) if (v != null) out.set(k, v);
  return out;
}

/** Нэг багцын сарын хувийг хадгална — ШИНЭЭР уншиж зөрүүг л бичнэ. Буцаах нь (нэмсэн, шинэчилсэн, устгасан). */
export async function savePkgPct(pkg: string, name: string, next: ReadonlyMap<string, number | null>): Promise<[number, number, number]> {
  requireCap('finEdit');
  const { pct, oids, dupsByPkg } = await loadPkgPct(pkg);
  const dups = dupsByPkg.get(pkg) ?? [];
  const e = pctEdits(pkg, name, pct.get(pkg) ?? new Map(), oids, next);
  e.dups = dups;
  if (!e.adds.length && !e.updates.length && !e.deletes.length && !dups.length) return [0, 0, 0];
  return applyPlanEdits(e, { checked: true });
}

/**
 * ГЭРЭЭНИЙ сарын хувийн түлхүүр (`bagts` талбарт) — «CF:<Cashflow_ID>» (2026-11-05, «Үндсэн хугацаа»): гүйцэтгэлийн
 * хүснэгтгүй багц, ТЭЗҮ/зураг төслийн гэрээ, олон багц хамарсан ажил бүгд ГЭРЭЭГЭЭРЭЭ түлхүүрлэгдэнэ (багцын нэр
 * давхцдаг: «Багц 18»-ын зураг төсөл ба барилга угсралт). Эхний 21 гэрээ багцын түлхүүрээр («БАГЦ1») хадгалагдсан — хэвээр.
 */
export const cfPctKey = (cashflowId: number): string => `CF:${cashflowId}`;
/** «CF:<id>» → id; өөр хэлбэр бол null */
export const cfIdOfPctKey = (key: string): number | null => {
  const m = /^CF:(\d+)$/.exec(key.trim());
  return m ? Number(m[1]) : null;
};

/* ══════════════════ ДОЛОО ХОНОГИЙН ОБЬЁМ (2026-11-11) ══════════════════
 * Хэрэглэгч: «Төлөвлөгөөт хувь next week-ийг сарын төлөвлөгөөнөөс тулгуурлан, хэд хэмжээний ажил хийгдэхийг оруулдаг байх».
 * Ажил × блок бүрд «ирэх 7 хоногт хийх обьём» — 186-д `turul = 'doloo_hon'`, `sar` = долоо хоногийн Даваа гараг.
 * Тооцоо (`weekPct`, 2026-11-11 аудитын дараа): зөвхөн ӨНӨӨДРӨӨС ХОЙШХИ 7 ХОНОГИЙН асуултад (ТТБ-ийн «Ирэх долоо хоног»)
 * нөлөөлнө — өнөөдрийн суурь төлөвлөгөө (сарын обьём › огноо) + (өнөөдөр, өнөөдөр + 7 хоног] мужийн ӨДӨР БҮР өөрийн
 * календарийн долоо хоногийн батлагдсан оруулгын 1/7 ÷ нийт обьём (2026-11-27-ноос; урьд нь ирэх долоо хоногийнхыг бүтнээр
 * нэмдэг байв). Иймд ирэх долоо хоногийн оруулга тэр долоо хоногийн Даваа гарагаас эхлэн өдөр өдрөөр тооцогдоно. Өнөөдөр ба
 * өнгөрсөн өдрийн төлөвлөгөөт хувийг ХӨНДӨХГҮЙ: долоо хоног солигдоход хувь буурахгүй, өнгөрсөн оруулга үлдэгдэл нөлөөгүй. */

export const TURUL_WEEK = 'doloo_hon';
/**
 * БАТЛУУЛАХААР ХҮЛЭЭГДЭЖ БУЙ долоо хоногийн обьём (2026-11-24) — сарын обьёмын адил батлагч баталтал төлөвлөгөөт хувьд
 * (182) нөлөөлөхгүй: `loadPkgWeek` анхдагчаар зөвхөн `TURUL_WEEK`-ийг уншина. Батлахад `approveWeek` → `TURUL_WEEK`.
 */
export const TURUL_WEEK_PEND = 'doloo_sanal';
export type WeekTurul = typeof TURUL_WEEK | typeof TURUL_WEEK_PEND;

/** Долоо хоногийн эхлэл — Даваа гараг, UTC шөнө дунд */
export const weekStart = (ms: number): number => {
  const d = new Date(ms);
  const back = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back);
};
/** Ирэх долоо хоногийн Даваа гараг (өнөөдрөөс хойш) */
export const nextWeekStart = (today: number): number => weekStart(today) + 7 * DAY;
const ymd = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const weekDkeyOf = (bagts: string, des: number, blok: string, week: number, turul: WeekTurul = TURUL_WEEK): string =>
  `${bagts}|${turul}|${des}|${blok}|${ymd(week)}`;

/** Нэг долоо хоногийн оруулга; `by` — утгыг оруулсан хүн (`weekAuthorOf`; зөвхөн хүлээгдэж буй мөрийн ачаалалд, мэдэгдэхгүй бол алга) */
export type WeekPlan = { week: number; obyem: number; oid: number | null; by?: string };
/** Багц → ажлын код → блок → оруулгууд (долоо хоногоор өсөх) */
export type PkgWeek = Map<number, Map<string, WeekPlan[]>>;

export function toPkgWeek(feats: readonly { attributes: Record<string, unknown> }[]): PkgWeek {
  const out: PkgWeek = new Map();
  for (const f of feats) {
    const a = f.attributes;
    const des = Number(a.des_dugaar);
    const blok = String(a.blok ?? '').trim();
    const v = Number(a.obyem);
    const w = /^\d{4}-\d{2}-\d{2}$/.test(String(a.sar ?? '')) ? Date.parse(`${a.sar}T00:00:00Z`) : typeof a.sar === 'number' ? weekStart(a.sar) : NaN;
    if (!Number.isInteger(des) || !blok || !Number.isFinite(v) || !Number.isFinite(w)) continue;
    const byB = out.get(des) ?? out.set(des, new Map()).get(des)!;
    const list = byB.get(blok) ?? byB.set(blok, []).get(blok)!;
    const by = weekAuthorOf(a);
    list.push({ week: w, obyem: v, oid: a.objectid == null ? null : Number(a.objectid), ...(by ? { by } : {}) });
  }
  for (const byB of out.values()) for (const list of byB.values()) list.sort((x, y) => x.week - y.week);
  return out;
}

/**
 * Ирэх 7 хоногийн оруулгатай ажлын төлөвлөгөөт хувь (0–1). `asOf` нь (өнөөдөр, өнөөдөр + 7 хоног] мужид биш, эсвэл
 * энэ ба ирэх долоо хоногийн аль алинд оруулга алга бол `undefined` — дуудагч суурь төлөвлөгөөгөө хэрэглэнэ.
 * 2026-11-27: (өнөөдөр, asOf] мужийн ЭНЭ долоо хоногт орох өдрүүд энэ долоо хоногийн оруулгаар, ИРЭХ долоо хоногт орох
 * өдрүүд ирэх долоо хоногийн оруулгаар бодогдоно (долоо хоног бүрийн дотор шугаман, өдөрт оруулга ÷ 7). Урьд нь ирэх долоо
 * хоногийнхыг бүтнээр авдаг байсан тул Даваа гарагт (муж бүхэлдээ энэ долоо хоногт) буруу долоо хоногийн утга орж байв.
 * Тухайн хэсгийн оруулга алга бол тэр өдрүүд нэмэгдэлгүй (суурь `base(asOf)`-аас доош орохгүй).
 * @param base суурь төлөвлөгөө (сарын обьём › огноо) 0–1, `null` = мэдэгдэхгүй (0 гэж үзнэ)
 */
export function weekPct(
  entries: readonly WeekPlan[] | undefined, vol: number | null, asOf: number, base: (t: number) => number | null, today: number,
): number | undefined {
  if (!entries?.length || !(vol != null && vol > 0)) return undefined;
  if (!(asOf > today && asOf <= today + 7 * DAY)) return undefined;
  const pick = (w: number) => { let hit: WeekPlan | undefined; for (const e of entries) if (e.week === w) hit = e; return hit; };
  const ns = nextWeekStart(today);
  const cur = pick(weekStart(today));
  const nxt = pick(ns);
  if (!cur && !nxt) return undefined;
  /* 2026-11-18: 7 хоногийн ДОТОРХ өдрүүдэд шугаман — урьд нь маргаашаас эхлэн бүтэн обьём нэмэгдэж, төлөвлөгөөт муруй
     нэг өдөрт огцом үсэрдэг байв. */
  const rate = (e: WeekPlan | undefined): number => (e ? Math.max(0, e.obyem) / vol / (7 * DAY) : 0);
  /* 2026-11-30 (аудит): суурь төлөвлөгөө (`spanFrac`) өдрийг ӨДРИЙН ТӨГСГӨЛӨӨР тооцдог — `base(today)` өнөөдрийг аль хэдийн
     дууссанд тооцсон. Урьд нь нэмэгдлийг шөнө дундаас хэмжиж, муж нэг өдрөөр энэ долоо хоног руу хазайдаг байв (Ням гарагт
     ирэх долоо хоногийн бүтэн оруулгын 6/7 л, Даваа гарагт ирэх Даваа гарагийн өдөр тооцогдохгүй). Одоо (өнөөдөр, asOf]-ийн
     ӨДӨР бүр өөрийн долоо хоногийн оруулгаар: мужийг нэг өдрөөр хойшлуулж хэмжинэ. */
  const from = today + DAY, to = asOf + DAY;
  const add = rate(cur) * Math.max(0, Math.min(to, ns) - from) + rate(nxt) * Math.max(0, to - ns);
  const v = (base(today) ?? 0) + add;
  return Math.min(1, Math.max(base(asOf) ?? 0, v));
}

/**
 * Багцын долоо хоногийн бүх оруулга. `turul` — анхдагч нь БАТЛАГДСАН (`TURUL_WEEK`, төлөвлөгөөт хувьд нөлөөлдөг цорын
 * ганц); 2026-11-24: `TURUL_WEEK_PEND` — батлуулахаар хүлээгдэж буй (зөвхөн дэлгэцэд).
 */
export async function loadPkgWeek(bagts: string, turul: WeekTurul = TURUL_WEEK): Promise<PkgWeek> {
  const feats: { attributes: Record<string, unknown> }[] = [];
  for (let off = 0; ; ) {
    const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
      where: `bagts = '${bagts.replace(/'/g, "''")}' AND turul = '${turul}'`,
      /* 2026-11-27: хүлээгдэж буй мөрийн ОРУУЛСАН ХҮН хэрэгтэй (өөрийн оруулгыг өөрөөс нь «Батлах уу?» гэж асуудаг байв).
         Editor tracking талбар хүснэгтэд байхгүй байж болох тул нэрлэж асуухгүй — `weekRows`-ийн адил `*` */
      outFields: turul === TURUL_WEEK_PEND ? '*' : 'objectid,des_dugaar,blok,sar,obyem',
      orderByFields: 'objectid ASC',
      resultOffset: String(off),
      resultRecordCount: '2000',
      returnGeometry: 'false',
    });
    const f = (j.features ?? []) as { attributes: Record<string, unknown> }[];
    feats.push(...f);
    if (!f.length || (!j.exceededTransferLimit && f.length < 2000)) break;
    off += f.length;
  }
  return toPkgWeek(feats);
}

/** Долоо хоногийн мөрийн тоо — 0 бол багц бүрээр асуухгүй (`countPlanRows`-тэй ижил загвар) */
export async function countWeekRows(): Promise<number | null> {
  try {
    const j = await agsFetch(`${HUVAARI_OBYEM}/query`, { where: `turul = '${TURUL_WEEK}'`, returnCountOnly: 'true' }) as { count?: unknown };
    const c = Number(j.count);
    return Number.isFinite(c) ? c : null;
  } catch {
    return null;
  }
}

/** Нэг ажил × блок × долоо хоногийн оруулгыг хадгална (`obyem` null = устгана) — цэвэр ачаа (`weekEdits`) ба бичилт */
export function weekEdits(
  meta: WorkMeta, blok: string, week: number, obyem: number | null, oid: number | null, turul: WeekTurul = TURUL_WEEK,
): PlanEdits {
  const out: PlanEdits = { adds: [], updates: [], deletes: [] };
  if (obyem == null) { if (oid != null) out.deletes.push(oid); return out; }
  const attributes = {
    dkey: weekDkeyOf(meta.bagts, meta.des, blok, week, turul),
    turul,
    bagts: meta.bagts,
    bagts_ner: canonPkg(meta.bagtsNer),
    des_dugaar: meta.des,
    ajil_no: meta.ajilNo,
    ajil_ner: meta.ajilNer,
    blok,
    sar: ymd(week),
    sar_txt: ymd(week),
    obyem,
    negj: meta.negj,
    niit_obyem: meta.niit,
  };
  if (oid == null) out.adds.push({ attributes });
  else out.updates.push({ attributes: { objectid: oid, ...attributes } });
  return out;
}

/**
 * Хадгална — бичихийн өмнө тэр түлхүүрийн мөрүүдийг ШИНЭЭР уншина (2026-11-11 аудит): дэлгэцийн хуучин төлөвөөр давхар мөр
 * нэмэгддэг байв. Эхний (бага objectid) мөрийг шинэчилж, илүү мөрийг устгана. Обьём нийт обьёмоос их байж болохгүй.
 */
export async function saveWeek(meta: WorkMeta, blok: string, week: number, obyem: number | null): Promise<void> {
  await requirePlanWriteOf(meta.bagts);
  if (obyem != null && (!Number.isFinite(obyem) || obyem < 0)) throw new Error(tr('Обьём 0 буюу түүнээс их тоо байх ёстой.'));
  if (obyem != null && meta.niit != null && meta.niit > 0 && obyem > meta.niit) throw new Error(tr('Обьём ажлын нийт обьёмоос ({0}) их байж болохгүй.', meta.niit));
  /* 2026-11-24: шууд 182-ын төлөвлөгөөт хувьд нөлөөлдөг байв (сарын обьём батлалт шаарддаг атал) — одоо ХҮЛЭЭГДЭЖ БУЙ
     мөрөнд бичнэ; батлагч `approveWeek`-ээр баталтал хувьд орохгүй */
  const pend = await weekRows(meta, blok, week, TURUL_WEEK_PEND);
  const e = weekEdits(meta, blok, week, obyem, pend[0]?.oid ?? null, TURUL_WEEK_PEND);
  e.deletes.push(...pend.slice(1).map((x) => x.oid));
  e.pkgKey = meta.bagts; // 2026-11-23: устгалтын багцыг ил зааж өгнө (`applyPlanEdits`-ийн эрхийн шалгалт)
  if (e.adds.length || e.updates.length || e.deletes.length) await applyPlanEdits(e);
}

/** Долоо хоногийн мөрийн ОДООГИЙН утгыг оруулсан хүн — сүүлийн засварлагч, эс бөгөөс үүсгэгч (жижиг үсгээр; алга бол '') */
export const weekAuthorOf = (a: Record<string, unknown>): string => {
  const s = (v: unknown): string => (v == null ? '' : String(v).trim().toLowerCase());
  return s(a.last_edited_user) || s(a.created_user);
};
/** Хүлээгдэж буй мөрүүдийн аль нэгийг `me` хамгийн сүүлд засаж/оруулсан уу — тийм бол өөрөө батлахгүй */
export const weekSelfApproved = (pend: readonly { by: string }[], me: string): boolean => {
  const m = me.trim().toLowerCase();
  return !!m && pend.some((r) => r.by === m);
};
/* 2026-11-30: оруулсан хүн МЭДЭГДЭХГҮЙ (`by` хоосон) мөр батлалтыг ХААХГҮЙ. Editor tracking талбар энэ хүснэгтэд байхгүй
   байж болно (`loadPkgWeek`, `weekRows`-ийн тайлбар), нэргүй бичигдсэн мөрөнд ч хоосон — ийм мөрийг хаавал хуудсаа
   шинэчлээд ч өөрчлөгдөхгүй, тэр обьём хэзээ ч батлагдахгүй (төлөвлөгөөт хувьд орохгүй) болно. Өөрөө батлахгүй дүрэм
   зөвхөн оруулсан хүн МЭДЭГДЭЖ буй мөрөнд үйлчилнэ; `weekPendSplit` мөн ийм мөрийг `live` («Батлах уу?») гэж ангилдаг —
   асуугаад дараа нь үргэлж татгалздаг зөрүү гарахгүй. */
/**
 * Хүлээгдэж буй долоо хоногийн оруулгыг батлагчийн цонхонд ангилна (цэвэр, 2026-11-27):
 *   `live` — энэ / ирэх долоо хоногийнх, БУСДЫН оруулсан → «Батлах уу?»;
 *   `self` — энэ / ирэх долоо хоногийнх, `me` өөрөө оруулсан → асуухгүй (`approveWeek` татгалздаг), өөр батлагч шийдвэрлэнэ;
 *   `old` — энэ долоо хоногоос өмнөх (хугацаа нь өнгөрсөн) → «Цэвэрлэх» (`clearWeekPend`).
 * Оруулсан хүн мэдэгдэхгүй (`by` алга) бол `live` — `approveWeek` ийм мөрийг мөн батална (өөрийнх гэж үзэхгүй).
 */
export function weekPendSplit<T extends { week: number; by?: string }>(
  all: readonly T[], today: number, me: string,
): { live: T[]; self: T[]; old: T[] } {
  const cur = weekStart(today), nxt = nextWeekStart(today);
  const out = { live: [] as T[], self: [] as T[], old: [] as T[] };
  for (const x of all) {
    if (x.week < cur) out.old.push(x);
    else if (x.week === cur || x.week === nxt) (x.by && weekSelfApproved([{ by: x.by }], me) ? out.self : out.live).push(x);
  }
  return out;
}

/** Тэр түлхүүрийн (ажил × блок × долоо хоног × төрөл) мөрүүд — objectid өсөхөөр */
async function weekRows(meta: WorkMeta, blok: string, week: number, turul: WeekTurul): Promise<{ oid: number; obyem: number | null; by: string }[]> {
  const dkey = weekDkeyOf(meta.bagts, meta.des, blok, week, turul);
  const j = await agsFetch(`${HUVAARI_OBYEM}/query`, {
    where: `dkey = '${dkey.replace(/'/g, "''")}' AND turul = '${turul}'`, outFields: '*', orderByFields: 'objectid ASC', returnGeometry: 'false',
  });
  /* 2026-11-24: оруулсан хүн — editor tracking; 2026-11-27: `saveWeek` хүлээгдэж буй мөрийг ШИНЭЧИЛДЭГ тул одоогийн утгыг
     оруулсан СҮҮЛИЙН засварлагч (`last_edited_user`, эс бөгөөс `created_user`) — урьд нь үүсгэгчийг харж, утгыг сольсон
     батлагч өөрийнхөө утгыг баталж чаддаг байв; хүснэгтэд алга бол хоосон */
  const byOf = (a: Record<string, unknown>): string => weekAuthorOf(a);
  return ((j.features ?? []) as { attributes: Record<string, unknown> }[])
    .map((f) => ({ oid: Number(f.attributes.objectid), obyem: f.attributes.obyem == null ? null : Number(f.attributes.obyem), by: byOf(f.attributes) }))
    .filter((x) => Number.isFinite(x.oid));
}

/**
 * БАТЛАХ ачаа (цэвэр, 2026-11-24): хүлээгдэж буй утга `expect`-тэй тэнцүү байх ёстой (батлагчийн харсан утга) —
 * батлагдсан мөрийг шинэчилж/нэмж, хүлээгдэж буй бүх мөрийг устгана. Тэнцэхгүй бол null.
 */
export function weekApproveEdits(
  meta: WorkMeta, blok: string, week: number,
  pend: readonly { oid: number; obyem: number | null }[], appr: readonly { oid: number }[], expect: number,
): PlanEdits | null {
  const v = pend[0]?.obyem;
  if (v == null || !Number.isFinite(v) || v !== expect) return null;
  const e = weekEdits(meta, blok, week, v, appr[0]?.oid ?? null, TURUL_WEEK);
  e.deletes.push(...appr.slice(1).map((x) => x.oid), ...pend.map((x) => x.oid));
  e.pkgKey = meta.bagts;
  return e;
}

/** Батлах эрх — тэр багцын ХУВААРИЙН БАТЛАГЧ (сарын обьёмын адил); нэвтрэлт унтраалттай / Node орчинд шалгахгүй */
async function requirePlanApproveOf(pkgKey: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const [{ huvaariScope }, { PKGS }, { writeGuardsOn, currentUser }, { scopeHas }] = await Promise.all([
    import('./huvaariAcl'), import('@/modules/sheet/bagts.pkg'), import('./who'), import('./scopedAcl'),
  ]);
  if (!writeGuardsOn() || !AUTH.appId) return;
  const group = PKGS.find((p) => p.key === pkgKey)?.group ?? null;
  if (group == null || !scopeHas(huvaariScope(currentUser(), 'approver'), group)) {
    throw new Error(tr('Ирэх 7 хоногийн обьёмыг батлах эрхгүй — энэ багцын хуваарийн батлагч батална.'));
  }
}

/**
 * Хүлээгдэж буй долоо хоногийн обьёмыг БАТЛАНА (2026-11-24) — зөвхөн тэр багцын батлагч. `expect` — батлагчийн харсан
 * утга; хооронд нь өөрчлөгдсөн бол шиднэ (зэрэгцээ өөрчлөлт).
 */
export async function approveWeek(meta: WorkMeta, blok: string, week: number, expect: number): Promise<void> {
  await requirePlanApproveOf(meta.bagts);
  const [pend, appr] = await Promise.all([weekRows(meta, blok, week, TURUL_WEEK_PEND), weekRows(meta, blok, week, TURUL_WEEK)]);
  /* 2026-11-24: өөрийн оруулсан обьёмыг өөрөө батлахгүй (сарын хуваарьтай ижил дүрэм) */
  if (!superSelfOk() && weekSelfApproved(pend, currentUser() ?? '')) throw new Error(tr('Өөрийн оруулсан обьёмыг өөрөө батлах боломжгүй — өөр батлагч шийдвэрлэнэ.'));
  /* 2026-11-30: оруулсан хүн тодорхойгүй мөр батлалтыг хаахгүй (дээрх `weekSelfApproved`-ын тайлбар) — урьдын адил батална */
  const e = weekApproveEdits(meta, blok, week, pend, appr, expect);
  if (!e) throw new Error(tr('Хүлээгдэж буй обьём өөрчлөгдсөн эсвэл алга — хуудсаа шинэчилнэ үү.'));
  await applyPlanEdits(e);
}

/**
 * ХУГАЦАА НЬ ӨНГӨРСӨН хүлээгдэж буй мөрийг устгах ачаа (цэвэр, 2026-11-27): долоо хоног нь `today`-н долоо хоногоос ӨМНӨХ
 * бол л — энэ ба ирэх долоо хоногийнх батлагдах боломжтой тул хэзээ ч устгагдахгүй. Устгах мөр алга бол null.
 */
export function weekExpiredEdits(
  bagts: string, rows: readonly { week: number; oids: readonly number[] }[], today: number,
): PlanEdits | null {
  const cur = weekStart(today);
  const e: PlanEdits = { adds: [], updates: [], deletes: [] };
  for (const r of rows) if (r.week < cur) e.deletes.push(...r.oids.filter((o) => Number.isFinite(o)));
  if (!e.deletes.length) return null;
  e.pkgKey = bagts;
  return e;
}

/**
 * Хугацаа нь өнгөрсөн долоо хоногийн БАТЛАГДААГҮЙ обьёмыг ЦЭВЭРЛЭНЭ (2026-11-27) — зөвхөн тэр багцын батлагч, `approveWeek`-
 * ийн ижил хамгаалалттай замаар (`requirePlanApproveOf` → `applyPlanEdits` + `pkgKey`). Урьд нь ийм мөрийг устгах зам огт
 * байгаагүй тул батлагч бүрд ажлын цонх нээх бүрд санамж гарч, жагсаалт долоо хоног бүр уртасдаг байв. Мөрийг бичихийн
 * өмнө ШИНЭЭР уншина (дэлгэцийн хуучин төлөвөөр биш). Буцаах нь устгасан мөрийн тоо.
 */
export async function clearWeekPend(meta: WorkMeta, blok: string, weeks: readonly number[], today: number): Promise<number> {
  await requirePlanApproveOf(meta.bagts);
  const cur = weekStart(today);
  const rows: { week: number; oids: number[] }[] = [];
  for (const week of new Set(weeks)) {
    if (!(week < cur)) continue;
    rows.push({ week, oids: (await weekRows(meta, blok, week, TURUL_WEEK_PEND)).map((x) => x.oid) });
  }
  const e = weekExpiredEdits(meta.bagts, rows, today);
  if (!e) return 0;
  const [, , dl] = await applyPlanEdits(e);
  return dl;
}
