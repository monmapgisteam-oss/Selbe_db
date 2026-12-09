import type { NewRow } from "@/lib/submission";
import { fmtInc, parseInc } from "../bagtsSheet";
import { unionBld } from "../sheetFrame";
import { serverNow } from "@/lib/serverClock";
import { currentUser } from "@/lib/who";

// ── Нийтлээгүй засварын НООРОГ (localStorage) ──
// «Гүйцэтгэл бөглөх» (Pivot)-ын хамгаалалттай ижил зорилго: таб санамсаргүй
// хаагдах / сүлжээ тасрахад бөглөсөн нүд алдагдахаас сэргийлнэ. Слот нь БАГЦ
// бүрд ТУСДАА (Pivot-ын ганц слотын хөндлөн-багц алдагдлыг давтахгүй); нүдний
// түлхүүр `${oid}:${b}` — oid нь үйлчилгээний ObjectID тул дараагийн
// ачаалалтад тогтвортой. Огнооны (asOf) өөрчлөлт ноорогт ХАДГАЛАГДАХГҮЙ.
/**
 * НООРОГ — нийтлэхээс ӨМНӨХ бүх засвар.
 */
export type Draft = {
  t: number;
  /**
   * НҮДНИЙ УТГЫН ДҮРЭМ (2026-09-25, `bagtsSheet.CellMode`). Шинэ ноорог
   * ҮРГЭЛЖ `'inc'` — `cells` нь ӨМНӨХ бөглөлтөөс хойшх НЭМЭЛТ.
   */
  mode?: 'inc';
  /** Гүйцэтгэлийн нүд — `${oid}:${блокийн индекс}` */
  cells: [string, string][];
  /** Хуваарийн огноо — `${oid}:${блокийн индекс}:s|e` */
  dates?: [string, string][];
  docs?: unknown;
  /** «Шинэчлэгдсэн огноо» (ms) — зөвхөн өөрчлөгдсөн бол */
  asOf?: number | null;
  /**
   * `asOf`-ын ӨӨРИЙН логик агшин (2026-10-05) — нүдний `byAt`-тай ижил зорилго. Урьд нь
   * `mergeDrafts` огноог НООРОГИЙН `t`-ээр шийддэг тул хамтран бөглөгчийн ХУУЧИН хуулбар (өөр
   * нүд засаад `t` нь шинэ болсон) хожуу тавьсан огноог буцаадаг байв. Хоёр талд ХОЁУЛАНД нь
   * байвал их нь ялна; аль нэгэнд БАЙХГҮЙ (хуучин ноорог) бол урьдын дүрэм (шинэ `t` ялна).
   */
  asOfAt?: number;
  /**
   * ХУУЧИН ноорогийн нэмсэн мөрүүд (`NewRow`). 2026-09-24-өөс ЭНЭ ХУУДАС мөр
   * нэмэхгүй (Хуваарь руу шилжсэн) тул ШИНЭЭР БИЧИГДЭХГҮЙ, сэргээгдэхгүй.
   */
  adds?: NewRow[];
  /**
   * МӨРИЙН ТАНИГЧ — `oid → "№ ¦ Ажлын нэр"` (2026-09-03-ны аудитын олдвор).
   */
  rowKeys?: [number, string][];
  /**
   * ХЭН ЯМАР НҮДИЙГ СҮҮЛД БИЧСЭН — `${oid}:${блок}` → хэрэглэгчийн нэр
   * (2026-09-08, «нэг багц дээр олон аккаунт зэрэг бөглөнө»).
   */
  by?: [string, string][];
  /**
   * ЭЗЭН НЬ ТААМАГ НҮДҮҮД — мөрийн горимд нэг мөрийн утга ба огноо ганц `usr`-тай тул өөрийн зураггүй хөтөч `by`-г
   * таамагладаг (`draftRows.stampRow`). Эдгээрийг «минийх» гэж тоолж ноорогоос устгахгүй (`storedMine`).
   */
  byGuess?: string[];
  /**
   * «ДУУСГАСАН» ГЭЖ ТЭМДЭГЛЭСЭН ХҮМҮҮС — нэр → дарсан агшин (ms).
   */
  done?: [string, number][];
  /**
   * «ДУУСГАСАН» / «ДАХИН ЗАСАХ»-ЫН ИЛ ТЭМДЭГ — `[нэр, төлөв (1 = дуусгасан · 0 = дахин
   * засах), дараалал (seq), агшин ms]` (2026-10-01, хэрэглэгч: бүгдийг зас — ШИЙДВЭР).
   */
  marks?: [string, 0 | 1, number, number][];
  /**
   * НҮД БҮРИЙГ СҮҮЛД ХӨНДСӨН АГШИН — `${oid}:${блок}[:s|e]` → ms (2026-09-21).
   */
  byAt?: [string, number][];
  /**
   * TOMBSTONE — буцаасан нүд/огноо ба хассан нэмэлт мөр (`a:${oid}`) → хассан
   * агшин ms (2026-09-21). `mergeDrafts` нь del-ийн агшин нүдний `byAt`-аас
   * хожуу (эсвэл `byAt` байхгүй) бол тэр нүдийг ХАСНА; `a:` бол мөр `adds`-д
   * байгаа БӨГӨӨД нэмсэн агшин (`byAt`-ийн `a:` түлхүүр; байхгүй бол хасна)
   * tombstone-оос ӨМНӨ бол мөрийг БҮХ нүдтэй нь хасна (2026-09-21-ний дахин
   * аудит: урьд нь болзолгүй байсан нь дахин ачаалсан хуудасны шинэ мөрийг
   * устгадаг байв). Урьд нь нийлүүлэлт зөвхөн нэмдэг тул буцаалт нөгөө талын
   * хуулбараас эргэж сэргэдэг байв.
   */
  del?: [string, number][];
  /**
   * ХУУЧИН «батлуулахаар илгээсэн» тэмдэг — `oid → илгээсэн агшин ms`.
   */
  sent?: [number, number][];
  /**
   * МӨРИЙН ДАВТАМЖИЙН ДУГААР — `[oid, k, n]` (2026-10-04 аудит, #2; `sheetFrame.RowOcc`).
   */
  rowOcc?: [number, number, number][];
  /**
   * ИЛГЭЭЛТИЙН БАРИМТ (receipt) — `[түлхүүр, илгээсэн агшин a, илгээсэн утга sv,
   * илгээсэн хуулбарын сүүлд хөндсөн агшин sa]` (2026-10-04 аудит, #4 · #1 · #3).
   */
  rcpt?: RcptWire;
  /**
   * ТЭМДЭГЛЭСЭН (буулгаагүй) НҮД — `[түлхүүр, тэмдэглэсэн агшин, албадах 0|1]` (2026-10-04
   * дахин аудит, #7 · #3).
   */
  hold?: [string, number, 0 | 1][];
  /**
   * ХУУЛБАРЫН СУУРЬ БАРИМТ — `түлхүүр → тэр хуулбарыг бичихэд бичигчийн ХАРСАН хамгийн
   * сүүлийн баримтын агшин` (2026-10-04, `rcpt`). `bt ≥ a` = баримтаас ХОЙШ бичсэн.
   */
  bt?: [string, number][];
  /** Баримтаар ЗӨРҮҮ болгосон нүд — `[түлхүүр, баримтын агшин]` (зөвхөн анхааруулахад, `rcpt`) */
  conv?: [string, number][];
  /**
   * ЗАСВАРЫН ЗОРИЛТОТ ИЛГЭЭЛТ — `[буцаагдсан илгээлтийн OBJECTID, түүний fillMs]` эсвэл
   * `null` (= өнөөдрийн илгээлт), 2026-10-04 аудит (#6).
   */
  tgt?: [string, number, number, number][];
  /**
   * «ШИНЭЧЛЭГДСЭН ОГНОО»-НЫ СУУРЬ — `asOf`-ыг анх өөрчлөх үеийн СЕРВЕРИЙН утга
   * (2026-10-04 аудит, #8). Сэргээхэд серверийн утга ӨӨР болсон бол (хооронд нь өөр хүн
   * илгээж батлуулсан) ноорогийн хуучин ҮНЭМЛЭХҮЙ утгаар ДАРАХГҮЙ — анхааруулна.
   */
  asOfB?: number | null;
  /** Хуваарийн огнооны СУУРЬ — `түлхүүр → анх засах үеийн серверийн 'YYYY-MM-DD'` (`asOfB`-тэй ижил, #8) */
  datesB?: [string, string][];
  /**
   * ОДООГИЙН ЖААЗЫГ АНХ ХАРСАН АГШИН — `[жаазны хамгийн бага oid, ms]` (2026-10-11, аудит №7).
   */
  frameSeenAt?: [number, number];
  /** Блокийн нэрс — түлхүүрийн `b` нь ЭНЭ жагсаалтын индекс (блок нуугдах/эрэмбэ солигдоход нэрээр буулгана); алга = хуучин ноорог */
  bld?: string[];
};

/** `Draft.bld`-ийн дээд урт */
const DRAFT_BLD_MAX = 64;
const sameBld = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((n, i) => n === b[i]);
/**
 * НООРОГИЙН БЛОКИЙГ НЭРЭЭР БУУЛГАНА — бүх түлхүүрийн `b`-г `d.bld[b]` нэрийн `unionBld(cur, d.bld)` дахь индекс болгоно.
 * `cur`-д алга (нуугдсан) блокийн нүд `cur`-ийн ард үлдэнэ (хуудасны баганад буухгүй, устахгүй). `bld`-гүй ноорог хэвээр.
 */
export function alignDraftBld(d: Draft, cur: readonly string[]): Draft {
  const from = d.bld;
  if (!from || !cur.length) return d;
  const target = unionBld(cur, from);
  if (sameBld(from, target)) return d;
  const to = from.map((n) => target.indexOf(n));
  const mk = (k: string): string => {
    const m = /^(-?\d+):(\d+)((?::[se])?)$/.exec(k);
    const b = m ? Number(m[2]) : -1;
    return m && b < from.length ? `${m[1]}:${to[b]}${m[3]}` : k;
  };
  const mv = <T extends unknown[]>(l: T[] | undefined): T[] | undefined => l?.map((e) => [mk(String(e[0])), ...e.slice(1)] as T);
  return {
    ...d,
    cells: d.cells.map(([k, v]): [string, string] => [mk(k), v]),
    dates: mv(d.dates), by: mv(d.by), byAt: mv(d.byAt), del: mv(d.del), bt: mv(d.bt), conv: mv(d.conv), hold: mv(d.hold), datesB: mv(d.datesB),
    byGuess: d.byGuess?.map(mk),
    rcpt: d.rcpt ? packRcpt(unpackRcpt(d.rcpt).map((r): Rcpt => [mk(r[0]), r[1], r[2], r[3]])) : undefined,
    bld: target,
  };
}

/**
 * БАРИМТЫН ДҮРЭМ — нэг хуулбар (`v` утга, `w` агшин, `bt` суурь баримт) ба илгээлтийн
 * баримт `r` (`Draft.rcpt`). Буцаана: `null` = хасах; мөр = үлдэх утга (хөрвүүлсэн
 * байж болно). 2026-10-04 аудит (#4).
 *   · `bt ≥ a` — баримтыг харсны дараа бичсэн → ХЭВЭЭР;
 *   · агшингүй, `w ≤ sa` (илгээсэн хувилбар/өвөг) эсвэл `v === sv` → ХАСНА;
 *   · огноо (ҮНЭМЛЭХҮЙ) — хожуу засвар нь хүчинтэй утга → ХЭВЭЭР;
 *   · нэмэлт — `v − sv` (тэг бол хасна); `=` угтвартай (хуучин НИЙТ) утга нь `pickDraft`-д
 *     ОДООГИЙН суурьтай (илгээлт давхарласан) жишигдэх тул ХЭВЭЭР; задрахгүй бол ХЭВЭЭР.
 */
/** Илгээлтийн баримт — `[түлхүүр, a, sv, sa]` (`Draft.rcpt`) */
export type Rcpt = [string, number, string, number];
export function rcptApply(
  v: string, w: number | undefined, bt: number, r: Rcpt, isDate: boolean,
): string | null {
  const [, a, sv, sa] = r;
  if (bt >= a) return v;
  if (w == null || w <= sa || v === sv) return null;
  if (isDate) return v;
  if (v.startsWith('=')) return v;
  const x = parseInc(v);
  const y = parseInc(sv);
  if (!x || !y) return v;
  const s = fmtInc({ n: x.n - y.n, p: x.p - y.p });
  return s === '' ? null : s;
}
/**
 * ИЛГЭЭГДСЭН нүдийг ЭНЭ ТАБЫН төлөвөөс хасна (2026-10-04 аудит, #3 · #4) — `rcptApply`-ийн
 * «баримтаас өмнөх мөчир» дүрэм: утга нь илгээснээс ялгаагүй → хасна; ялгаатай → ЗӨРҮҮ
 * (`v − sv`, тэг бол хасна; огноо — хэвээр). `conv` — зөрүү болгосон түлхүүрүүд (анхааруулахад).
 */
export function rebaseSent(
  cur: Record<string, string>, sent: readonly [string, string][],
): { next: Record<string, string>; conv: string[] } {
  const next = { ...cur };
  const conv: string[] = [];
  for (const [k, sv] of sent) {
    const v = next[k];
    if (v == null) continue;
    const r = rcptApply(v, Number.POSITIVE_INFINITY, 0, [k, 1, sv, 0], isDateKey(k));
    if (r == null) delete next[k];
    else if (r !== v || !isDateKey(k)) { next[k] = r; conv.push(k); }
  }
  return { next, conv };
}
/** Түлхүүр огнооных уу (`${oid}:${b}:s|e`) */
const isDateKey = (k: string) => /:[se]$/.test(k);
/**
 * БАРИМТЫН «ЧИМЭЭГҮЙ ХАСАЛТ» мөн үү (2026-10-04 дахин аудит, #6) — `rcptApply` `null` буцаасан
 * атлаа хуулбар нь илгээсэн хувилбараас ХОЖУУ (`w > sa`) бөгөөд баримтыг ХАРААГҮЙ (`bt < a`)
 * бичигчийнх, утга нь илгээсэнтэй ИЖИЛ. Хөрвүүлэх дүрэм хэвээр (зөрүү 0 → хасна), гэвч энэ нь
 * «өөр хүн яг ижил тоо нэмж бичсэн» байж болох тул ИЛ анхааруулна (`conv`) — урьд нь
 * `v2 !== v` үед л анхааруулдаг тул чимээгүй алга болдог байв.
 */
export const rcptSilentDrop = (v: string, w: number | undefined, bt: number, r: Rcpt): boolean =>
  bt < r[1] && w != null && w > r[3] && v === r[2];

/**
 * ИЛГЭЭЛТИЙН БАРИМТЫН ШАХСАН БҮЛЭГ (дамжуулах хэлбэр, `Draft.rcpt` #2):
 * `[a, [[oid, [нэрлэлт oid…], [[дагавар, sv, a − sa]…]]…]]`. Дагавар = түлхүүрийн `:`-ийн
 * дараах хэсэг (`"3"`, `"3:s"`). Нэрлэлт oid — ИЖИЛ агуулгатай өөр мөр (жааз солигдоход
 * хуучин + шинэ түлхүүр — урьд нь бүтэн давхар бичигддэг байв).
 */
export type RcptGroup = [number, [number, number[], [string, string, number][]][]];
/** `Draft.rcpt`-ийн элемент — шахсан бүлэг эсвэл хуучин хавтгай `Rcpt` */
export type RcptWire = (RcptGroup | Rcpt)[];
/**
 * Дамжуулах хэлбэр → хавтгай баримтууд. ТЭСВЭРТЭЙ: эвдэрсэн элементийг л хаяна (`parseDraft`-ийн
 * дүрэм); хуучин хавтгай `[түлхүүр, a, sv, sa]` ч хүлээж авна.
 */
export function unpackRcpt(w: unknown): Rcpt[] {
  const out: Rcpt[] = [];
  if (!Array.isArray(w)) return out;
  for (const e of w) {
    if (!Array.isArray(e)) continue;
    if (typeof e[0] === 'string') {
      if (Number.isFinite(e[1]) && typeof e[2] === 'string' && Number.isFinite(e[3])) out.push([e[0], e[1], e[2], e[3]]);
      continue;
    }
    const a = e[0];
    if (!Number.isFinite(a) || !Array.isArray(e[1])) continue;
    for (const g of e[1] as unknown[]) {
      if (!Array.isArray(g) || !Number.isInteger(g[0]) || !Array.isArray(g[1]) || !Array.isArray(g[2])) continue;
      const oids = [g[0] as number, ...(g[1] as unknown[]).filter((x): x is number => Number.isInteger(x))];
      for (const it of g[2] as unknown[]) {
        if (!Array.isArray(it) || typeof it[0] !== 'string' || typeof it[1] !== 'string' || !Number.isFinite(it[2])) continue;
        for (const o of oids) out.push([`${o}:${it[0]}`, a, it[1], a - (it[2] as number)]);
      }
    }
  }
  return out;
}
/**
 * Хавтгай баримтууд → дамжуулах хэлбэр (`RcptGroup`). АЛДАГДАЛГҮЙ: ижил илгээлтийн (`a`)
 * доторх ЯГ ижил агуулгатай мөрүүдийг нэрлэлт болгон нэгтгэнэ — задлахад тэр хэвээр ижил
 * баримтууд гарна (санамсаргүй давхцал ч ялгаагүй). `${oid}:`-гүй түлхүүр хавтгайгаараа үлдэнэ.
 */
export function packRcpt(list: Iterable<Rcpt>): RcptWire {
  const byA = new Map<number, Map<number, [string, string, number][]>>();
  const flat: Rcpt[] = [];
  for (const r of list) {
    const c = r[0].indexOf(':');
    const o = c > 0 ? Number(r[0].slice(0, c)) : NaN;
    if (!Number.isInteger(o)) { flat.push(r); continue; }
    let m = byA.get(r[1]);
    if (!m) { m = new Map(); byA.set(r[1], m); }
    const items = m.get(o) ?? [];
    items.push([r[0].slice(c + 1), r[2], r[1] - r[3]]);
    m.set(o, items);
  }
  const out: RcptWire = [];
  for (const a of [...byA.keys()].sort((x, y) => x - y)) {
    const m = byA.get(a) ?? new Map<number, [string, string, number][]>();
    const sig = new Map<string, [number, number[], [string, string, number][]]>();
    const groups: [number, number[], [string, string, number][]][] = [];
    for (const o of [...m.keys()].sort((x, y) => x - y)) {
      const items = (m.get(o) ?? []).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
      const s = JSON.stringify(items);
      const hit = sig.get(s);
      if (hit) { hit[1].push(o); continue; }
      const g: [number, number[], [string, string, number][]] = [o, [], items];
      sig.set(s, g);
      groups.push(g);
    }
    out.push([a, groups]);
  }
  out.push(...flat);
  return out;
}
/** Хуучин жаазны баримтын хугацаа — шинэ жааз гарснаас хойш 1 хоног (`compactDraft`) */
export const OLD_FRAME_RCPT_TTL_MS = 24 * 3600 * 1000;
/**
 * Баримт АМЬД уу — `DEL_TTL_MS`-ээс хуучин бол үгүй; ХУУЧИН ЖААЗНЫ (oid < `minOid`) баримт нь
 * `OLD_FRAME_RCPT_TTL_MS`-ээс хуучин бол үгүй (`compactDraft` 2). `minOid` = `null` — шалгахгүй.
 */
export function rcptAlive(r: Rcpt, now: number, minOid?: number | null, frameSeenAt?: number | null): boolean {
  if (now - r[1] > DEL_TTL_MS) return false;
  const since = frameSeenAt != null && Number.isFinite(frameSeenAt) ? Math.max(frameSeenAt, r[1]) : r[1];
  if (minOid != null && now - since > OLD_FRAME_RCPT_TTL_MS) {
    const c = r[0].indexOf(':');
    const o = c > 0 ? Number(r[0].slice(0, c)) : NaN;
    if (Number.isInteger(o) && o >= 0 && o < minOid) return false;
  }
  return true;
}
/**
 * АЛСАД БИЧИХИЙН ӨМНӨХ ШАХАЛТ (2026-10-04 дахин аудит, #2, HIGH) — ЦЭВЭР.
 *   1) хуучирсан баримт (`DEL_TTL_MS`) хаягдана;
 *   2) ХУУЧИН ЖААЗНЫ баримт (oid < одоогийн жаазны хамгийн бага oid — жааз бүр өсөх oid-той
 *      хуулагддаг) `OLD_FRAME_RCPT_TTL_MS`-ээс хуучин бол хаягдана: тэр жааз дээрх хуулбарыг
 *      `pickDraft` шинэ түлхүүр рүү зөөж, шинэ түлхүүрийн баримтаар шийднэ (`landMoved`);
 *      1 хоног нь хуучин жааз дээр нээлттэй үлдсэн табын хамгаалалт;
 *   3) БАРИМТААР ДАРАГДСАН `del` (ижил түлхүүр, баримтын `a` ≥ del-ийн агшин — шинэ клиентэд
 *      баримт өөрөө tombstone) нь ЗӨВХӨН зай байвал (`max`-ын тал хүртэл, ШИНЭ нь эхэлж)
 *      үлдэнэ — хуучин (баримт мэдэхгүй) клиентийн шилжилтийн хамгаалалт; том илгээлтийн
 *      дараа хаягдана (урьд нь энэ давхардал ноорогийг `REMOTE_MAX`-аас хэтрүүлдэг байв).
 */
export function compactDraft(d: Draft, opt: { max: number; minOid?: number | null; now?: number; frameSeenAt?: number | null; rows?: boolean }): Draft {
  const now = opt.now ?? serverNow();
  const fs = opt.frameSeenAt ?? (d.frameSeenAt && opt.minOid != null && d.frameSeenAt[0] === opt.minOid ? d.frameSeenAt[1] : null);
  const rc = unpackRcpt(d.rcpt).filter((r) => rcptAlive(r, now, opt.minOid, fs));
  const rcAt = new Map<string, number>();
  for (const r of rc) if ((rcAt.get(r[0]) ?? 0) < r[1]) rcAt.set(r[0], r[1]);
  const keep: [string, number][] = [];
  const sup: [string, number][] = [];
  for (const e of d.del ?? []) {
    const a = rcAt.get(e[0]);
    if (a != null && a >= e[1]) sup.push(e); else keep.push(e);
  }
  const base: Draft = { ...d, rcpt: rc.length ? packRcpt(rc) : undefined, del: keep.length ? keep : undefined };
  /* Мөрийн горимд хуучин клиент байхгүй — баримтаар дарагдсан tombstone-ийг огт үлдээхгүй (191-ийн мөр өсөхгүй) */
  if (!sup.length || opt.rows) return base;
  let size = JSON.stringify(base).length + (keep.length ? 0 : 8);
  const budget = Math.floor(opt.max / 2);
  const add: [string, number][] = [];
  for (const e of sup.sort((x, y) => y[1] - x[1])) {
    const c = JSON.stringify(e).length + 1;
    if (size + c > budget) break;
    size += c;
    add.push(e);
  }
  return add.length ? { ...base, del: [...keep, ...add] } : base;
}
/**
 * 7 ХОНОГООС ХУУЧИН ЛОКАЛ НҮДИЙГ «АЛБАДАН ТЭМДЭГЛЭНЭ» (2026-10-04 дахин аудит, #3, HIGH/MED) — ЦЭВЭР.
 */
export function holdStaleLocal(d: Draft, now: number = serverNow()): Draft {
  const at = new Map<string, number>(d.byAt ?? []);
  const hold = new Map<string, [string, number, 0 | 1]>((d.hold ?? []).map((h): [string, [string, number, 0 | 1]] => [h[0], h]));
  let n = 0;
  for (const [k] of [...d.cells, ...(d.dates ?? [])]) {
    const w = at.get(k) ?? d.t;
    if (now - w <= DEL_TTL_MS) continue;
    const h = hold.get(k);
    if (h && h[2] === 1) continue;
    hold.set(k, [k, now, 1]);
    n += 1;
  }
  return n ? { ...d, hold: [...hold.values()] } : d;
}
/*
 * `NewRow` — нэмсэн мөрийн ГАНЦ хэлбэр `@/lib/submission`-д (2026-09-04): илгээлтийн
 * payload, `sheetFrame.insertAdds`, хянагчийн overlay бүгд түүнээс уншина. Энд
 * зөвхөн хуучин ноорогийн `Draft.adds`-ыг тэсвэртэй уншихад хэрэгтэй.
 */

const DRAFT_PREFIX = "selbe-fillnew-draft:";
/**
 * ЛОКАЛ НООРОГИЙН ТҮЛХҮҮР — ХЭРЭГЛЭГЧТЭЙ (2026-12-09, 06-8): `selbe-fillnew-draft:<хэрэглэгч>:<багц>`. Урьд нь зөвхөн багцаар тул нэг
 * компьютер дээр өөр аккаунтаар нэвтэрвэл өмнөх хэрэглэгчийн ноорог шинэ хэрэглэгчийнхтэй нийлдэг байв. Хэрэглэгч тодорхойгүй
 * (Node · нэвтрэлт унтраалттай) бол хуучин хэлбэр.
 */
const draftKey = (pkgKey: string): string => {
  const u = (currentUser() ?? '').trim().toLowerCase();
  return u ? `${DRAFT_PREFIX}${u}:${pkgKey}` : DRAFT_PREFIX + pkgKey;
};
/**
 * Хуучин (хэрэглэгчгүй) түлхүүрийн ноорог — алсад хадгалагдаагүй засвартай (`isUnsynced`) бол одоогийн хэрэглэгчийн түлхүүр рүү
 * НЭГ удаа шилжүүлнэ (шинэчлэлтийн өмнө бичсэн өөрийн засвар алдагдахгүй); алсад бүрэн хуулбартай бол зүгээр устгана.
 */
function migrateDraftKey(pkgKey: string): void {
  const k = draftKey(pkgKey);
  const old = DRAFT_PREFIX + pkgKey;
  if (k === old) return;
  const raw = localStorage.getItem(old);
  if (raw == null) return;
  if (localStorage.getItem(k) == null && isUnsynced(pkgKey)) localStorage.setItem(k, raw);
  localStorage.removeItem(old);
}
/**
 * НООРОГИЙН АМЬДРАХ ХУГАЦАА — ЭХ СУРВАЛЖААР ЯЛГААТАЙ (2026-09-08, хэрэглэгчийн
 * шууд заавар: «локалыг 3 хоног, ArcGIS-ийг хэзээ ч устахгүй болгоё»).
 *
 *   · ЛОКАЛ (`localStorage`) — 3 хоног. Хөтчийн сан нь хэдэн зуун KB-ийн
 *     ноорог хуримтлуулах газар биш; 3 хоногоос хуучин локал хуулбар устсан ч
 *     АЛСАД (ArcGIS) бүрэн хуулбар байгаа тул ажил алдагдахгүй — дараагийн
 *     нээлтэд алсаас сэргэнэ. Локал нь зөвхөн «шууд, сүлжээгүй» зам.
 *   · АЛСЫН (ArcGIS) — ХЯЗГААРГҮЙ. Гүйцэтгэгч нэг сар талбайд ажиллаад буцаж
 *     ирэхэд ноорог хэвээр байх ёстой. Устах хоёр зам л бий, хоёулаа
 *     хэрэглэгчийн ИЛ үйлдэл: «Илгээх» · «Ноорог устгах».
 *
 * ТҮҮХ: 3 хоног (хоёуланд) → 14 хоног (2026-09-06) → хязгааргүй (2026-09-08
 * өглөө) → локал 3 / алсын ∞ (2026-09-08). `DRAFT_FRESH_START` (2026-09-03-ны
 * нэг удаагийн цэвэрлэлт) хасагдсан — түүнээс өмнөх ноорог аль хэдийн хаягдсан.
 */
export const LOCAL_DRAFT_TTL_MS = 3 * 24 * 3600 * 1000;
/**
 * АЛСЫН ХУУЛБАРЫН ЦАГИЙН ТОГТМОЛУУД (2026-09-08, хэрэглэгч: «локал 0 сек,
 * ArcGIS 3 сек болго»). Локал хадгалалт нь угаас засвар бүрд ШУУД (0 сек) —
 * `saveDraftLS` хадгалах эффектийн дотор синхрон ажилладаг.
 *
 * · REMOTE_DEBOUNCE_MS — бичихээ зогсоод хэдэн мс-ийн дараа ArcGIS руу
 *   илгээх. Хоёр компьютер хооронд шилжихэд хамгийн муудаа 3 секундын ажил л
 *   хоцорно (unmount/таб хаахад шууд явдаг тул тэр ч ховор).
 * · REMOTE_CAP_MS — тасралтгүй бичиж байхад ч ЭНЭ хугацаа тутам заавал
 *   илгээнэ (debounce хэзээ ч дуусахгүй тохиолдлын хамгаалалт).
 * · REMOTE_RETRY_MS — илгээлт унавал дахин оролдох хугацаа.
 */
export const REMOTE_DEBOUNCE_MS = 3_000;
export const REMOTE_CAP_MS = 3_000;
export const REMOTE_RETRY_MS = 3_000;
/**
 * TOMBSTONE-ийн амьдрах хугацаа — 7 хоног (2026-09-21). Локал ноорог 3 хоног
 * амьдардаг тул түүнээс хуучин хуулбар нийлэх нь бараг үгүй; `mergeDrafts` ба
 * хадгалах эффектийн «хоосон + del» зам хоёулаа ЭНЭ тогтмолоор хасна.
 */
export const DEL_TTL_MS = 7 * 24 * 3600 * 1000;
/**
 * Түүхий JSON → шалгагдсан `Draft`.
 */
export const parseDraft = (raw: string, source: 'local' | 'remote'): Draft | null => {
  try {
    const d = JSON.parse(raw) as Draft;
    /* Бүтцийн шалгалт: агшингүй эсвэл нүдгүй бичлэг нь ноорог биш. */
    if (!d.t || !Array.isArray(d.cells)) return null;
    if (source === 'local' && serverNow() - d.t > LOCAL_DRAFT_TTL_MS) return null;
    if (d.adds != null && !Array.isArray(d.adds)) return null;
    if (d.adds) {
      const seen = new Set<number>();
      d.adds = d.adds.filter((a) => {
        const o = Number(a?.oid);
        if (!Number.isInteger(o) || o >= 0 || seen.has(o)) return false;
        seen.add(o);
        return true;
      });
    }
    if (d.dates != null && !Array.isArray(d.dates)) d.dates = undefined;
    if (d.by != null && !Array.isArray(d.by)) d.by = undefined;
    if (d.byGuess != null && !Array.isArray(d.byGuess)) d.byGuess = undefined;
    if (d.done != null && !Array.isArray(d.done)) d.done = undefined;
    /* 2026-10-01: «дуусгасан/дахин засах» тэмдэг — эвдэрсэн элементийг л хаяна */
    if (d.marks != null) {
      d.marks = Array.isArray(d.marks)
        ? d.marks.filter((m) => Array.isArray(m) && typeof m[0] === 'string' && (m[1] === 0 || m[1] === 1)
          && Number.isFinite(m[2]) && Number.isFinite(m[3]))
        : undefined;
    }
    /* 2026-09-21: агшин ба tombstone — эвдэрсэн бол мөн тэр хэсгийг л орхино. */
    if (d.byAt != null && !Array.isArray(d.byAt)) d.byAt = undefined;
    if (d.del != null && !Array.isArray(d.del)) d.del = undefined;
    /* 2026-09-24: илгээсэн тэмдэг — мөн адил, эвдэрсэн бол тэр хэсгийг л орхино. */
    if (d.sent != null && !Array.isArray(d.sent)) d.sent = undefined;
    /* 2026-10-04 аудит: давтамж · баримт · суурь · зорилт — эвдэрсэн ЭЛЕМЕНТИЙГ л хаяна */
    if (d.rowOcc != null) {
      d.rowOcc = Array.isArray(d.rowOcc)
        ? d.rowOcc.filter((e) => Array.isArray(e) && Number.isInteger(e[0]) && Number.isInteger(e[1]) && Number.isInteger(e[2]) && e[1] >= 0 && e[2] > e[1])
        : undefined;
    }
    if (d.rcpt != null && !Array.isArray(d.rcpt)) d.rcpt = undefined;
    if (d.hold != null) {
      d.hold = Array.isArray(d.hold)
        ? d.hold.filter((h) => Array.isArray(h) && typeof h[0] === 'string' && Number.isFinite(h[1]) && (h[2] === 0 || h[2] === 1))
        : undefined;
    }
    if (d.bt != null && !Array.isArray(d.bt)) d.bt = undefined;
    if (d.conv != null && !Array.isArray(d.conv)) d.conv = undefined;
    if (d.datesB != null && !Array.isArray(d.datesB)) d.datesB = undefined;
    if (d.asOfB != null && !Number.isFinite(d.asOfB)) d.asOfB = undefined;
    if (d.frameSeenAt != null && !(Array.isArray(d.frameSeenAt) && Number.isInteger(d.frameSeenAt[0]) && Number.isFinite(d.frameSeenAt[1]))) d.frameSeenAt = undefined;
    if (d.bld != null && !(Array.isArray(d.bld) && d.bld.length <= DRAFT_BLD_MAX && d.bld.every((x) => typeof x === 'string' && x !== '') && new Set(d.bld).size === d.bld.length)) d.bld = undefined;
    if (d.tgt != null) {
      d.tgt = Array.isArray(d.tgt)
        ? (d.tgt as unknown[]).filter((e): e is [string, number, number, number] => Array.isArray(e) && typeof e[0] === 'string'
          && Number.isInteger(e[1]) && e[1] >= 0 && Number.isFinite(e[2]) && Number.isFinite(e[3]))
        : undefined;
    }
    d.docs = undefined;
    if (d.asOf != null && !Number.isFinite(d.asOf)) d.asOf = undefined;
    if (d.asOfAt != null && !Number.isFinite(d.asOfAt)) d.asOfAt = undefined;
    if (d.mode !== 'inc') {
      d.cells = d.cells.map((c): [string, string] =>
        Array.isArray(c) && typeof c[1] === 'string' && !c[1].startsWith('=')
          ? [String(c[0]), '=' + c[1]]
          : c);
      d.mode = 'inc';
    }
    return d;
  } catch {
    return null;
  }
};

/**
 * ЛОКАЛ ба АЛСЫН ноорогийг НИЙЛҮҮЛНЭ — нэгийг нь сонгохгүй (2026-09-08).
 *
 * ДҮРЭМ: нүд бүрд (`${oid}:${b}` түлхүүрээр) ШИНЭ ноорогийн утга ялна, зөвхөн
 * нэг талд байгаа нүд ХЭВЭЭР үлдэнэ. `dates` ижил. `adds` нь сөрөг oid-оор —
 * ижил oid бол шинэ талынх. `asOf` нь шинэ талынх (нэг л утга). `rowKeys` нь
 * хоёр талын нэгдэл (oid → танигч, шинэ тал ялна) — зөөлтөд хоёр талын мөр
 * ХОЁУЛАА танигчтай байх ёстой.
 */
export const mergeDrafts = (a: Draft | null, b: Draft | null): Draft | null => {
  if (!a) return b;
  if (!b) return a;
  if ((a.mode === 'inc') !== (b.mode === 'inc')) {
    const leg = a.mode === 'inc' ? b : a;
    const marked = new Map<string, string>();
    for (const [k, v] of leg.cells) marked.set(k, String(v).startsWith('=') ? String(v) : '=' + String(v));
    /* (TS тэмдэглэгээгүй — `draft.check` 4d энэ функцийг JS болгож ажиллуулдаг) */
    if (leg === a) a = { ...leg, mode: 'inc', cells: [...marked] };
    else b = { ...leg, mode: 'inc', cells: [...marked] };
  }
  if (a.bld && b.bld) {
    /* Хоёр талын блокийг НЭРЭЭР нэг жагсаалтад (шинэ талын эрэмбэ эхэлнэ) */
    const u = a.t <= b.t ? unionBld(b.bld, a.bld) : unionBld(a.bld, b.bld);
    a = alignDraftBld(a, u);
    b = alignDraftBld(b, u);
  }
  const [older, newer] = a.t <= b.t ? [a, b] : [b, a];
  const atOld = new Map<string, number>(older.byAt ?? []);
  const atNew = new Map<string, number>(newer.byAt ?? []);
  /** Хуучин тал ХОЖУУ хөндсөн тул ялсан түлхүүрүүд (нүд ба огноо) */
  const keepOld = new Map<string, boolean>();
  const cells = new Map<string, string>(older.cells);
  for (const [k, v] of newer.cells) {
    const o = atOld.get(k);
    const w = atNew.get(k);
    if (cells.has(k) && o != null && w != null && o > w) { keepOld.set(k, true); continue; }
    cells.set(k, v);
  }
  const dates = new Map<string, string>(older.dates ?? []);
  for (const [k, v] of newer.dates ?? []) {
    const o = atOld.get(k);
    const w = atNew.get(k);
    if (dates.has(k) && o != null && w != null && o > w) { keepOld.set(k, true); continue; }
    dates.set(k, v);
  }
  const adds = new Map<number, NewRow>();
  for (const x of older.adds ?? []) adds.set(x.oid, x);
  for (const x of newer.adds ?? []) adds.set(x.oid, x);
  const rowKeys = new Map<number, string>(older.rowKeys ?? []);
  for (const [o, k] of newer.rowKeys ?? []) rowKeys.set(o, k);
  const by = new Map<string, string>(older.by ?? []);
  for (const [k, u] of newer.by ?? []) if (!keepOld.has(k) || !by.has(k)) by.set(k, u);
  const marks = new Map<string, [string, 0 | 1, number, number]>();
  for (const side of [older, newer]) {
    for (const m of side.marks ?? []) {
      const cur = marks.get(m[0]);
      if (!cur || m[2] > cur[2] || (m[2] === cur[2] && (m[3] > cur[3] || (m[3] === cur[3] && m[1] < cur[1])))) marks.set(m[0], m);
    }
    if (side.marks == null) {
      for (const [u, at] of side.done ?? []) {
        const cur = marks.get(u);
        if (!cur) marks.set(u, [u, 1, 0, at]);
        else if (cur[2] === 0 && cur[1] === 1 && at > cur[3]) marks.set(u, [u, 1, 0, at]);
      }
    }
  }
  const done = new Map<string, number>();
  for (const m of marks.values()) if (m[1] === 1) done.set(m[0], m[3]);
  const byAt = new Map<string, number>(older.byAt ?? []);
  for (const [k, a] of newer.byAt ?? []) if ((byAt.get(k) ?? 0) < a) byAt.set(k, a);
  const del = new Map<string, number>(older.del ?? []);
  for (const [k, a] of newer.del ?? []) if ((del.get(k) ?? 0) < a) del.set(k, a);
  const now = serverNow();
  const rcpt = new Map<string, [string, number, string, number]>();
  for (const side of [older, newer]) {
    for (const r of side.rcpt ? unpackRcpt(side.rcpt) : []) {
      const c = rcpt.get(r[0]);
      if (!c || ((c[2] === '') === (r[2] === '') ? r[1] > c[1] : c[2] === '')) rcpt.set(r[0], r);
    }
  }
  for (const [k, a] of del) {
    if (now - a > 7 * 24 * 3600 * 1000) { del.delete(k); continue; }
    const rc = rcpt.get(k);
    if (rc && rc[1] >= a) continue;
    if (k.startsWith('a:')) {
      const o = Number(k.slice(2));
      if (!adds.has(o)) continue;
      const added = byAt.get(k);
      /* Хассаны ДАРАА нэмэгдсэн (ижил дугаартай) мөр — tombstone хуучирсан. */
      if (added != null && added > a) { del.delete(k); continue; }
      adds.delete(o);
      const pre = `${o}:`;
      for (const m of [cells, dates, by, byAt]) for (const kk of [...m.keys()]) if (kk.startsWith(pre)) m.delete(kk);
      byAt.delete(k);
      continue;
    }
    const wrote = byAt.get(k);
    if (wrote != null && wrote > a) { del.delete(k); continue; }
    cells.delete(k);
    dates.delete(k);
    by.delete(k);
    byAt.delete(k);
  }
  const sent = new Map<number, number>(older.sent ?? []);
  for (const [o, a] of newer.sent ?? []) if ((sent.get(o) ?? 0) < a) sent.set(o, a);
  for (const [o, a] of sent) {
    if (now - a > 7 * 24 * 3600 * 1000) { sent.delete(o); continue; }
    /* (`in`-ээр нарийсгана — TS cast бичихгүй: draft.check 4d энэ функцийг JS болгож ажиллуулдаг) */
    const row = adds.get(o);
    if (!row || ('ajilOid' in row && row.ajilOid)) continue;
    const added = byAt.get(`a:${o}`);
    if (added != null && added > a) continue;
    adds.delete(o);
    const pre = `${o}:`;
    for (const m of [cells, dates, by, byAt]) for (const kk of [...m.keys()]) if (kk.startsWith(pre)) m.delete(kk);
    byAt.delete(`a:${o}`);
  }
  const newHas = new Set([...newer.cells.map(([k]) => k), ...(newer.dates ?? []).map(([k]) => k)]);
  const btO = new Map<string, number>(older.bt ?? []);
  const btN = new Map<string, number>(newer.bt ?? []);
  const bt = new Map<string, number>();
  for (const k of [...cells.keys(), ...dates.keys()]) {
    const x = newHas.has(k) && !keepOld.has(k) ? btN.get(k) : btO.get(k);
    if (x) bt.set(k, x);
  }
  const conv = new Map([...(older.conv ?? []), ...(newer.conv ?? [])]);
  for (const [k, r] of rcpt) {
    if (now - r[1] > 7 * 24 * 3600 * 1000) { rcpt.delete(k); continue; }
    const dk = isDateKey(k);
    const m = dk ? dates : cells;
    const v0 = m.get(k);
    if (v0 == null) continue;
    const v = rcptApply(v0, byAt.get(k), bt.get(k) ?? 0, r, dk);
    if (v == null) {
      if (rcptSilentDrop(v0, byAt.get(k), bt.get(k) ?? 0, r)) conv.set(k, r[1]);
      m.delete(k); by.delete(k); byAt.delete(k); bt.delete(k); continue;
    }
    if (v !== v0) { m.set(k, v); conv.set(k, r[1]); }
    if ((bt.get(k) ?? 0) < r[1]) bt.set(k, r[1]);
  }
  for (const [k, a] of conv) {
    const r = rcpt.get(k);
    if (!r || r[1] !== a) conv.delete(k);
  }
  const hold = new Map<string, [string, number, 0 | 1]>();
  for (const side of [older, newer]) {
    for (const h of side.hold ?? []) {
      const c = hold.get(h[0]);
      hold.set(h[0], c ? [h[0], Math.min(c[1], h[1]), c[2] === 1 || h[2] === 1 ? 1 : 0] : h);
    }
  }
  for (const [k, h] of [...hold]) {
    const w = byAt.get(k);
    if (!(cells.has(k) || dates.has(k)) || (w != null && w > h[1])) hold.delete(k);
  }
  const tgt = new Map<string, [string, number, number, number]>();
  for (const side of [older, newer]) {
    for (const e of side.tgt ?? []) {
      const c = tgt.get(e[0]);
      if (!c || e[3] > c[3]) tgt.set(e[0], e);
    }
  }
  const dbO = new Map<string, string>(older.datesB ?? []);
  const dbN = new Map<string, string>(newer.datesB ?? []);
  const datesB = new Map<string, string>();
  for (const k of dates.keys()) {
    const x = newHas.has(k) && !keepOld.has(k) ? dbN.get(k) : dbO.get(k);
    if (x != null) datesB.set(k, x);
  }
  const occ = new Map<number, [number, number, number]>();
  for (const e of older.rowOcc ?? []) occ.set(e[0], e);
  for (const e of newer.rowOcc ?? []) occ.set(e[0], e);
  const asOfOld = older.asOf !== undefined
    && (newer.asOf === undefined || (older.asOfAt != null && newer.asOfAt != null && older.asOfAt > newer.asOfAt));
  /* (Map — `draft.check` 4d нь зөвхөн `new Map<…>`-ийн төрлийг хасдаг) */
  const liveOid = new Map<number, boolean>();
  for (const k of [...cells.keys(), ...dates.keys()]) {
    const o = Number(k.slice(0, k.indexOf(':')));
    if (Number.isFinite(o)) liveOid.set(o, true);
  }
  for (const o of [...rowKeys.keys()]) if (!liveOid.has(o)) rowKeys.delete(o);
  for (const o of [...occ.keys()]) if (!rowKeys.has(o)) occ.delete(o);
  const fsO = older.frameSeenAt;
  const fsN = newer.frameSeenAt;
  const frameSeenAt = !fsO ? fsN : !fsN ? fsO : fsN[0] !== fsO[0] ? (fsN[0] > fsO[0] ? fsN : fsO) : (fsN[1] < fsO[1] ? fsN : fsO);
  return {
    t: newer.t,
    mode: newer.mode === 'inc' ? 'inc' : undefined,
    cells: [...cells],
    dates: dates.size ? [...dates] : undefined,
    adds: adds.size ? [...adds.values()] : undefined,
    asOf: asOfOld ? older.asOf : newer.asOf,
    asOfAt: asOfOld ? older.asOfAt : newer.asOfAt,
    rowKeys: [...rowKeys].sort((x, y) => x[0] - y[0]),
    by: by.size ? [...by] : undefined,
    byGuess: older.byGuess?.length || newer.byGuess?.length ? [...new Set([...(older.byGuess ?? []), ...(newer.byGuess ?? [])])] : undefined,
    done: newer.done != null || older.done != null || newer.marks != null || older.marks != null ? [...done] : undefined,
    marks: marks.size || newer.marks != null || older.marks != null ? [...marks.values()] : undefined,
    byAt: byAt.size ? [...byAt] : undefined,
    del: del.size ? [...del] : undefined,
    sent: sent.size ? [...sent] : undefined,
    /* 2026-10-04 аудит — давтамж · баримт · суурь · зорилт (тайлбар нь `Draft`-д) */
    rowOcc: occ.size ? [...occ.values()].sort((x, y) => x[0] - y[0]) : undefined,
    rcpt: rcpt.size ? packRcpt(rcpt.values()) : undefined,
    bt: bt.size ? [...bt] : undefined,
    conv: conv.size ? [...conv] : undefined,
    hold: hold.size ? [...hold.values()] : undefined,
    tgt: tgt.size ? [...tgt.values()] : undefined,
    asOfB: newer.asOf !== undefined && !asOfOld ? newer.asOfB : older.asOfB,
    datesB: datesB.size ? [...datesB] : undefined,
    ...(frameSeenAt ? { frameSeenAt } : {}),
    ...(newer.bld ?? older.bld ? { bld: newer.bld ?? older.bld } : {}),
  };
};

/*
 * ══════════ ХОЁР ХҮН НЭГ БАГЦЫГ ЗЭРЭГ БӨГЛӨХ (2026-10-09) — ЦЭВЭР туслахууд ══════════
 */
export function newReceipts(known: ReadonlyMap<string, Rcpt>, d: Draft): Rcpt[] {
  const out: Rcpt[] = [];
  for (const r of d.rcpt ? unpackRcpt(d.rcpt) : []) {
    const c = known.get(r[0]);
    if (!c || c[1] < r[1]) out.push(r);
  }
  return out;
}
/** Ирээдүйн агшныг логик цагт хүлээн авах дээд зөрүү — буруу цагтай нэг клиент бүгдийн цагийг урагш чирэхгүй */
export const FUTURE_SKEW_MS = 5 * 60_000;
/** Алсын уншилтын дээд хүлээлт — хэтэрвэл локал хуулбараар хүснэгтийг нээнэ */
export const REMOTE_READ_TIMEOUT_MS = 15_000;
/** Дараалсан ийм олон алдаа/зөрчлийн дараа «ArcGIS-д хадгалагдсангүй» төлөв */
export const REMOTE_FAIL_MAX = 5;
/**
 * СЭРГЭЭЛТИЙН ШИЙДВЭР (цэвэр) — алсын уншилтын үр дүнгээр: хүснэгт ямагт нээгдэнэ; `fail` → локалаар, дахин оролдоно;
 * `timeout` → локалаар, уншилт ард үргэлжилнэ (дахин эхлүүлэхгүй).
 */
export function restorePlan(read: 'ok' | 'fail' | 'timeout'): { open: true; useRemote: boolean; retry: boolean; background: boolean } {
  return { open: true, useRemote: read === 'ok', retry: read === 'fail', background: read === 'timeout' };
}
/** `p`-г `ms` хүртэл хүлээнэ — хэтэрвэл `{ late: true }` (`p` өөрөө үргэлжилнэ) */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<{ late: false; v: T } | { late: true }> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve({ late: true }), ms);
    p.then((v) => { clearTimeout(t); resolve({ late: false, v }); }, (e) => { clearTimeout(t); reject(e); });
  });
}
/**
 * «НООРОГ УСТГАХ»-ЫН ХҮРЭЭ (цэвэр) — `all` (super) биш бол зөвхөн ӨӨРИЙН нүд: `mine`-д байгаа эсвэл сүүлд бичсэн нь `me`.
 * Эзэн нь мэдэгдэхгүй (хуучин ноорог) нүд бусдынх гэж тооцогдоно — хөндөхгүй.
 */
export function ownKeys(keys: Iterable<string>, by: ReadonlyMap<string, string>, mine: ReadonlySet<string>, me: string, all: boolean): string[] {
  const out: string[] = [];
  for (const k of new Set(keys)) if (all || mine.has(k) || (!!me && by.get(k) === me)) out.push(k);
  return out;
}
const LEGACY_OK_PREFIX = "selbe-fillnew-legacy-none:";
const LEGACY_OK_TTL_MS = 7 * 24 * 3600 * 1000;
/** Хуучин (`хэрэглэгч|багц`) ноорогийн хайлт саяхан хоосон гарсан уу — тийм бол `LIKE '%|багц'` хайлтыг алгасна */
export const legacyChecked = (pkgKey: string): boolean => {
  try { const t = Number(localStorage.getItem(LEGACY_OK_PREFIX + pkgKey) ?? 0); return t > 0 && Date.now() - t < LEGACY_OK_TTL_MS; } catch { return false; }
};
export const markLegacyChecked = (pkgKey: string) => {
  try { localStorage.setItem(LEGACY_OK_PREFIX + pkgKey, String(Date.now())); } catch { /* хаалттай сан — дараа дахин хайна */ }
};
export const claimMine = (mineAt: number | undefined, at: number | undefined, by: string | undefined, me: string): boolean =>
  at == null || !by || by === me || (mineAt ?? 0) >= at;
export const editStamp = (clock: number, seen: number | undefined): number =>
  Math.max(clock, seen != null && Number.isFinite(seen) ? seen + 1 : 0);
export function offTarget(
  tgtNow: number,
  owner: string | undefined,
  me: string,
  tgts: ReadonlyMap<string, readonly [string, number, number, number]>,
): boolean {
  if (!(tgtNow > 0)) return false;
  const e = owner ? tgts.get(owner) : undefined;
  const o = e && e[1] > 0 ? e[1] : 0;
  const own = owner && owner === me && !o ? tgtNow : o;
  return own !== tgtNow;
}
export function lostMine(o: {
  prev: string | undefined; next: string | undefined; mineAt: number;
  at: number | undefined; by: string | undefined; del: number | undefined; rcptA: number | undefined; me: string;
}): 'over' | 'del' | null {
  if (o.prev === undefined || o.prev === o.next) return null;
  if (o.next !== undefined) return o.at != null && o.at > o.mineAt && !!o.by && o.by !== o.me ? 'over' : null;
  if (o.del == null || o.del <= o.mineAt) return null;
  if (o.rcptA != null && o.rcptA >= o.del) return null;
  return 'del';
}
/** «Дуусгасан/дахин засах» тэмдэг — `[нэр, 1|0, seq, агшин]` (`Draft.marks`) */
export type Mark = [string, 0 | 1, number, number];

/**
 * Ноорогоос тэмдгүүдийг нэрээр (жижиг үсэг) уншина (2026-10-01).
 */
export function marksOf(d: Draft): Map<string, Mark> {
  const m = new Map<string, Mark>();
  if (d.marks) {
    for (const x of d.marks) {
      const u = String(x[0]).trim().toLowerCase();
      const cur = m.get(u);
      if (!cur || x[2] > cur[2] || (x[2] === cur[2] && x[3] > cur[3])) m.set(u, [u, x[1], x[2], x[3]]);
    }
  } else {
    for (const x of d.done ?? []) {
      if (Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])) {
        const u = x[0].trim().toLowerCase();
        m.set(u, [u, 1, 0, x[1]]);
      }
    }
  }
  return m;
}

/** Тэмдгүүдээс «дуусгасан» жагсаалт (хуучин `done` талбарын хэлбэр) */
export const doneOfMarks = (m: Map<string, Mark>): [string, number][] =>
  [...m.values()].filter((x) => x[1] === 1).map((x): [string, number] => [x[0], x[3]]);

/**
 * «АЛСАД ХАРААХАН ХУУЛАГДААГҮЙ» ТЭМДЭГ — багц → локал ноорогийн `t` (2026-10-04 аудит, #5 · #9).
 */
const UNSYNC_PREFIX = "selbe-fillnew-unsynced:";
export const markUnsynced = (pkgKey: string, t: number) => {
  try {
    const cur = Number(localStorage.getItem(UNSYNC_PREFIX + pkgKey) ?? 0);
    if (!(cur >= t)) localStorage.setItem(UNSYNC_PREFIX + pkgKey, String(t));
  } catch { /* хаалттай сан — тэмдэггүй (хуучин зан) */ }
};
export const clearUnsynced = (pkgKey: string, upTo: number) => {
  try {
    const cur = Number(localStorage.getItem(UNSYNC_PREFIX + pkgKey) ?? 0);
    if (cur && cur <= upTo) localStorage.removeItem(UNSYNC_PREFIX + pkgKey);
  } catch { /* хаалттай сан */ }
};
export const isUnsynced = (pkgKey: string): boolean => {
  try { return !!localStorage.getItem(UNSYNC_PREFIX + pkgKey); } catch { return false; }
};

export const readDraft = (pkgKey: string): Draft | null => {
  try {
    migrateDraftKey(pkgKey);
    const raw = localStorage.getItem(draftKey(pkgKey));
    if (!raw) return null;
    const dl = parseDraft(raw, 'local');
    const dr = !dl && isUnsynced(pkgKey) ? parseDraft(raw, 'remote') : null;
    const d = dl ?? (dr ? holdStaleLocal(dr) : null);
    if (!d) localStorage.removeItem(draftKey(pkgKey));
    return d;
  } catch {
    return null;
  }
};
/**
 * Локалд бичнэ — АМЖИЛТЫГ буцаана (2026-10-04 аудит, #9).
 */
export const saveDraftLS = (pkgKey: string, d: Draft): boolean => {
  try {
    localStorage.setItem(draftKey(pkgKey), JSON.stringify(d));
    return true;
  } catch {
    /* дүүрсэн/private горим — зөвхөн энэ сешнд үйлчилнэ */
    return false;
  }
};
/**
 * ЛОКАЛЫГ НИЙЛҮҮЛЖ БИЧНЭ — хоёр табын хамгаалалт (2026-10-04 аудит, #9).
 */
export const writeDraftLS = (pkgKey: string, d: Draft): { draft: Draft; ok: boolean } => {
  const cur = readDraft(pkgKey);
  const mine: Draft = cur ? { ...d, t: Math.max(d.t, cur.t + 1) } : d;
  const out = mergeDrafts(cur, mine) ?? mine;
  return { draft: out, ok: saveDraftLS(pkgKey, out) };
};
/**
 * ЯВЖ БУЙ ИЛГЭЭЛТИЙН ТЭМДЭГ (in-flight) — 2026-10-04 аудит (#3).
 */
export type Inflight = {
  v: 1; nonce: string; fillMs: number; at: number; asOf: number | null; sent: [string, string, number][];
  /**
   * Илгээх нүдний мөрийн танигч ба давтамж (2026-10-04 дахин аудит, #5) — хариу тасарсны дараа жааз
   * солигдсон бол `sent`-ийн түлхүүрийг ОДООГИЙН жаазад зөөж баримт тавина (`FillNew.inflightKeys`).
   */
  rk?: [number, string][];
  occ?: [number, number, number][];
};
const INFLIGHT_PREFIX = "selbe-fillnew-inflight:";
export const readInflight = (pkgKey: string): Inflight | null => {
  try {
    const raw = localStorage.getItem(INFLIGHT_PREFIX + pkgKey);
    if (!raw) return null;
    const o = JSON.parse(raw) as Inflight;
    if (!o || o.v !== 1 || typeof o.nonce !== 'string' || !Number.isFinite(o.fillMs) || !Array.isArray(o.sent)) return null;
    if (serverNow() - Number(o.at) > DEL_TTL_MS) { localStorage.removeItem(INFLIGHT_PREFIX + pkgKey); return null; }
    o.sent = o.sent.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string' && Number.isFinite(e[2]));
    o.rk = Array.isArray(o.rk) ? o.rk.filter((e) => Array.isArray(e) && Number.isInteger(e[0]) && typeof e[1] === 'string') : undefined;
    o.occ = Array.isArray(o.occ) ? o.occ.filter((e) => Array.isArray(e) && Number.isInteger(e[0]) && Number.isInteger(e[1]) && Number.isInteger(e[2])) : undefined;
    return o;
  } catch {
    return null;
  }
};
export const saveInflight = (pkgKey: string, o: Inflight): boolean => {
  try { localStorage.setItem(INFLIGHT_PREFIX + pkgKey, JSON.stringify(o)); return true; } catch { return false; }
};
export const clearInflight = (pkgKey: string) => {
  try { localStorage.removeItem(INFLIGHT_PREFIX + pkgKey); } catch { /* хаалттай сан */ }
};
/** Илгээх оролдлогын санамсаргүй танигч (`SubmissionPayload.nonces`) */
export const newNonce = (): string => {
  try {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
};
export const clearDraftLS = (pkgKey: string) => {
  try {
    localStorage.removeItem(draftKey(pkgKey));
    localStorage.removeItem(DRAFT_PREFIX + pkgKey);
  } catch {
    /* байхгүй */
  }
};
