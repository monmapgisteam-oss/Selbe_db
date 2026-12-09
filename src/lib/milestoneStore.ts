/**
 * MILESTONE — УНШИХ / ХАДГАЛАХ (2026-12-08). Цэвэр тооцоо нь `milestone.ts`, эрх нь `milestoneAcl.ts`.
 *
 * Хадгалах газар — «Гүйцэтгэл бөглөх»-ийн багц бүрийн хүснэгтийн (Guitsetgel_talbe/153…233) АЖЛЫН МӨР:
 *   · ажлын milestone   — `milestone_ner`, `hyazgaar_ognoo`, `hamaaral_turul`, `hamaaral_honog` (хүн бичнэ);
 *                          `milestone_ognoo` (таамаг), `milestone_hotsrolt` (хоцролт) — систем бодож бичнэ.
 *   · багцын milestone  — `bagts_…` угтвартай ижил 6 багана. «6 түвшний хуваарь»-ийн багцын хамаарлаар холбогдсон өөр
 *                          багцын ажилд МӨН хадгалж болно (хоёр багцын хүснэгтэд хоёуланд нь, ижил нэрээр) — тэр үед
 *                          таамаг огноо = хоёр талын таамгийн хожуу нь (`msJoint`).
 * Нэг мөрөнд төрөл бүрээс НЭГ milestone; багцад хэдэн ч мөрөнд тавьж болно. Автоматаар үүсэхгүй.
 * Өдөр бүрийн шинэ жааз мөрийн БҮХ баганыг хуулдаг (`sheetFrame.buildFrame`) тул milestone дараагийн жаазад дамжина.
 */
import { t as tr } from '@/lib/i18nCore';
import { PKGS, fillSchema, type MsCols, type Pkg, type Schema } from '@/modules/sheet/bagts.pkg';
import { applyUpdates, loadRows } from '@/modules/sheet/bagtsSheet';
import { rowKeyOf, rowOccOf } from '@/modules/sheet/sheetFrame';
import { invalidate } from './dataBus';
import { isLostWrite } from './lostWrite';
import {
  msCheck, msDelay, msForecast, msInputOf, msJoint, msRecOf, msSpan, msStale, msValues,
  type MsInput, type MsIssue, type MsRec,
} from './milestone';
import { requireMilestone } from './milestoneAcl';
import { nodeId, type NodeId } from './workDeps';
import { bagtsKey } from './services';
import type { UserMs } from './levelPlan';

export type MsKind = 'work' | 'pkg';

/** Хуудасны нэг мөр — хугацаа ба хоёр төрлийн milestone */
export type MsRow = {
  id: NodeId;
  oid: number;
  no: string;
  work: string;
  depth: number;
  group: boolean;
  des: number | null;
  /** Бүх блокийн төлөвлөгөөт эхлэх / дуусах (бүлэгт — доторх ажлуудаар) */
  start: number | null;
  end: number | null;
  ms: MsRec | null;
  bms: MsRec | null;
  /** «Багцын хамаарал»-ын түүхий утга (холбоо тооцоход) */
  bham: unknown;
};

export type MsSheet = {
  pkg: Pkg;
  sc: Schema;
  rows: MsRow[];
  /** Баганууд бүрэн үү — дутуу бол тэр төрлийг хадгалах боломжгүй */
  cols: { work: boolean; pkg: boolean };
};

const full = (m?: MsCols): m is { [K in keyof MsCols]: string } => !!m && !!m.name && !!m.ctl && !!m.date && !!m.type && !!m.lag && !!m.delay;
const colList = (m?: MsCols): string[] => (m ? [m.name, m.ctl, m.date, m.type, m.lag, m.delay].filter((x): x is string => !!x) : []);

const recOf = (raw: Record<string, unknown>, m?: MsCols): MsRec | null => (m?.name
  ? msRecOf({
    name: raw[m.name], ctl: m.ctl ? raw[m.ctl] : null, type: m.type ? raw[m.type] : null,
    lag: m.lag ? raw[m.lag] : null, date: m.date ? raw[m.date] : null, delay: m.delay ? raw[m.delay] : null,
  })
  : null);

/**
 * Нэг хуудсыг уншина. `strict` — кэшгүй (бичихийн өмнө); `dates: false` — огнооны багана татахгүй (зөвхөн хадгалсан
 * milestone харуулах дэлгэцэд — хугацаа `null`).
 */
export async function readMsSheet(pkg: Pkg, opts: { strict?: boolean; dates?: boolean } = {}): Promise<MsSheet> {
  const sc = await fillSchema(pkg);
  const dates = opts.dates !== false;
  const fields = [...new Set([
    sc.f.oid, sc.f.no, sc.f.work, sc.f.gun, sc.f.des, sc.f.bham,
    ...(dates ? [...sc.start, ...sc.end] : []),
    ...colList(sc.f.ms), ...colList(sc.f.bms),
  ].filter((x): x is string => !!x))];
  /* Бичихийн өмнөх уншилт (`strict`) кэшгүй; зөвхөн харуулах уншилт хөтчийн кэштэй — хоёрыг хэзээ ч хамт өгөхгүй */
  const { rows } = opts.strict
    ? await loadRows(pkg, sc, undefined, fields, { strict: true })
    : await loadRows(pkg, sc, undefined, fields, { persist: true });
  const occ = new Map(rowOccOf(rows).map(([oid, o]) => [oid, o] as const));
  return {
    pkg, sc,
    cols: { work: full(sc.f.ms), pkg: full(sc.f.bms) },
    rows: rows.map((r, i) => {
      const sp = dates ? msSpan(rows, i) : { start: null, end: null };
      return {
        id: nodeId(pkg.key, rowKeyOf(r), occ.get(r.oid) ?? 0),
        oid: r.oid, no: r.no, work: r.work, depth: r.depth, group: r.group, des: r.des,
        start: sp.start, end: sp.end,
        ms: recOf(r.raw, sc.f.ms), bms: recOf(r.raw, sc.f.bms),
        bham: sc.f.bham ? r.raw[sc.f.bham] ?? null : null,
      };
    }),
  };
}

/** Хуудасны түлхүүр (`NodeId`-ийн эхний хэсэг) */
export const sheetOf = (id: NodeId): string => id.slice(0, id.indexOf('\u0001'));
const pkgOf = (key: string): Pkg | undefined => PKGS.find((p) => p.key === key);

/**
 * МӨРИЙН ХОЛБООТОЙ АЖЛУУД ӨӨР ХУУДСАНД — «6 түвшний хуваарь»-ийн багцын хамаарлаас (чиглэлгүй: энэ мөрийн заасан ба
 * энэ мөрийг заасан хоёулаа). Граф нь `workDepsRemote.loadWorkData` (кэштэй).
 */
export async function linkedIds(pkgKey: string): Promise<Map<NodeId, NodeId[]>> {
  const { loadWorkData } = await import('./workDepsRemote');
  const { graph: g } = await loadWorkData();
  const out = new Map<NodeId, NodeId[]>();
  for (const id of g.bySheet.get(pkgKey) ?? []) {
    const l = new Set<NodeId>();
    for (const e of g.pre.get(id) ?? []) if (e.to) l.add(e.to);
    for (const x of g.post.get(id) ?? []) l.add(x);
    const other = [...l].filter((x) => sheetOf(x) !== pkgKey);
    if (other.length) out.set(id, other);
  }
  return out;
}

/** Дэлгэцийн нэг мөр — холбоотой ажлуудтайгаа */
export type MsPeer = { id: NodeId; pkg: Pkg; row: MsRow };
export type MsView = {
  sheet: MsSheet;
  /** Мөр → өөр багцын холбоотой ажлууд (уншигдсан хуудсынх) */
  peers: Map<NodeId, MsPeer[]>;
  /** Холбоо эсвэл холбоотой хуудас уншигдаагүй бол шалтгаан — багцын milestone-ийг хос болгож хадгалах боломжгүй */
  linkError: string | null;
};

async function peersFor(pkg: Pkg, strict: boolean): Promise<{ peers: Map<NodeId, MsPeer[]>; error: string | null }> {
  let links: Map<NodeId, NodeId[]>;
  try {
    links = await linkedIds(pkg.key);
  } catch (e) {
    return { peers: new Map(), error: String((e as Error)?.message ?? e) };
  }
  const keys = [...new Set([...links.values()].flat().map(sheetOf))];
  const sheets = new Map<string, MsSheet>();
  const bad: string[] = [];
  await Promise.all(keys.map(async (k) => {
    const p = pkgOf(k);
    if (!p) return;
    try { sheets.set(k, await readMsSheet(p, { strict })); } catch { bad.push(p.label); }
  }));
  const peers = new Map<NodeId, MsPeer[]>();
  for (const [id, ids] of links) {
    const l: MsPeer[] = [];
    for (const x of ids) {
      const sh = sheets.get(sheetOf(x));
      const row = sh?.rows.find((r) => r.id === x);
      if (sh && row) l.push({ id: x, pkg: sh.pkg, row });
    }
    if (l.length) peers.set(id, l);
  }
  return { peers, error: bad.length ? tr('Холбоотой багцын хуудас уншигдсангүй: {0}', bad.join(', ')) : null };
}

/** «Milestone» хэсгийн өгөгдөл — багцын хуудас + холбоотой ажлууд */
export async function loadMsView(pkg: Pkg, fresh = false): Promise<MsView> {
  const sheet = await readMsSheet(pkg, { strict: fresh });
  const { peers, error } = await peersFor(pkg, fresh);
  return { sheet, peers, linkError: error };
}

/** Мөрийн одоогийн тооцоо — ажлын milestone */
export const workNow = (r: MsRow): { date: number | null; delay: number | null } => {
  if (!r.ms) return { date: null, delay: null };
  const v = msValues(msInputOf(r.ms), r.start, r.end);
  return { date: v.date, delay: v.delay };
};

/** Багцын milestone-ийн хос — холбоотой ажлуудаас ИЖИЛ нэртэй нь */
export const pairOf = (r: MsRow, peers: readonly MsPeer[] | undefined): MsPeer[] =>
  (r.bms ? (peers ?? []).filter((p) => p.row.bms?.name === r.bms!.name) : []);

/** Мөрийн одоогийн тооцоо — багцын milestone (хостойгоо) */
export const pkgNow = (r: MsRow, pair: readonly MsPeer[]): { date: number | null; delay: number | null } => {
  if (!r.bms) return { date: null, delay: null };
  const inp = msInputOf(r.bms);
  const date = msJoint([msForecast(r.start, r.end, inp.type, inp.lag), ...pair.map((p) => msForecast(p.row.start, p.row.end, inp.type, inp.lag))]);
  return { date, delay: msDelay(date, inp.control) };
};

const ISSUE: Record<MsIssue, () => string> = {
  'name-empty': () => tr('Milestone-ийн нэр хоосон байна.'),
  'name-long': () => tr('Milestone-ийн нэр 255 тэмдэгтээс урт байна.'),
  'type-bad': () => tr('Төрөл нь FS эсвэл SS байна.'),
  'lag-bad': () => tr('Хоног нь 0-ээс 3650 хүртэлх бүхэл тоо байна.'),
};

const attrs = (sc: Schema, m: { [K in keyof MsCols]: string }, oid: number, v: Omit<MsRec, 'name'> & { name: string | null }): Record<string, unknown> => ({
  [sc.f.oid]: oid, [m.name]: v.name, [m.ctl]: v.ctl, [m.type]: v.type, [m.lag]: v.lag, [m.date]: v.date, [m.delay]: v.delay,
});

const EMPTY = { name: null, ctl: null, type: null, lag: null, date: null, delay: null } as const;

/** Архивлалт явж буй эсэхийн шалгалт — ЗӨВХӨН нэгж шалгуур орлуулна (`milestoneStore.check.mjs`) */
let busyCheck: ((pkg: Pkg) => Promise<string | null>) | null = null;
export const _setMsBusyCheck = (fn: ((pkg: Pkg) => Promise<string | null>) | null): void => { busyCheck = fn; };

async function write(pkg: Pkg, ups: Record<string, unknown>[]): Promise<string | null> {
  if (!ups.length) return null;
  const busy = await (busyCheck ?? (await import('./workDepsRemote')).busyWhy)(pkg);
  if (busy) return busy;
  try {
    await applyUpdates(pkg, ups);
    return null;
  } catch (e) {
    return isLostWrite(e)
      ? tr('Хадгалагдсан эсэх тодорхойгүй (хариу алдагдсан) — дахин ачаалж шалгана уу')
      : String((e as Error)?.message ?? e);
  }
}

export type MsSaveRes = { ok: true } | { ok: false; error: string };

/**
 * MILESTONE ХАДГАЛАХ / УСТГАХ (`inp: null`). `rowId` — мөр (`MsRow.id`); бичихийн өмнө хуудсыг ДАХИН уншиж мөрийг олно
 * (шинэ жааз орсон бол шинэ мөрд бичнэ). `peerIds` — зөвхөн багцын milestone-д: хамт хадгалах өөр багцын холбоотой ажлууд;
 * урьд хос байгаад одоо сонгогдоогүй ажлаас milestone арилна.
 */
export async function saveMilestone(pkg: Pkg, rowId: NodeId, kind: MsKind, inp: MsInput | null, peerIds: readonly NodeId[] = []): Promise<MsSaveRes> {
  try { requireMilestone(pkg.group); } catch (e) { return { ok: false, error: (e as Error).message }; }
  if (inp) {
    const bad = msCheck(inp);
    if (bad.length) return { ok: false, error: bad.map((k) => ISSUE[k]()).join(' ') };
  }
  let sheet: MsSheet;
  try { sheet = await readMsSheet(pkg, { strict: true }); } catch (e) { return { ok: false, error: String((e as Error)?.message ?? e) }; }
  const row = sheet.rows.find((r) => r.id === rowId);
  if (!row) return { ok: false, error: tr('Ажил хуудасны сүүлийн хувилбарт олдсонгүй (хуудас шинэчлэгдсэн) — дахин ачаална уу') };
  const { sc } = sheet;

  if (kind === 'work') {
    if (!full(sc.f.ms)) return { ok: false, error: tr('«{0}» хүснэгтэд ажлын milestone-ийн багана дутуу — админ нэмэх хүртэл хадгалах боломжгүй', pkg.label) };
    const err = await write(pkg, [attrs(sc, sc.f.ms, row.oid, msValues(inp, row.start, row.end))]);
    invalidate('BAGTS_SHEET');
    return err ? { ok: false, error: err } : { ok: true };
  }

  if (!full(sc.f.bms)) return { ok: false, error: tr('«{0}» хүснэгтэд багцын milestone-ийн багана дутуу — админ нэмэх хүртэл хадгалах боломжгүй', pkg.label) };
  const { peers, error } = await peersFor(pkg, true);
  const linked = peers.get(row.id) ?? [];
  const want = linked.filter((p) => peerIds.includes(p.id));
  if (inp && want.length !== peerIds.length)
    return { ok: false, error: error ?? tr('Сонгосон холбоотой ажил олдсонгүй (багцын хамаарал өөрчлөгдсөн) — дахин ачаална уу') };
  const old = row.bms?.name ?? null;
  for (const p of want) {
    if (!full((await fillSchema(p.pkg)).f.bms))
      return { ok: false, error: tr('«{0}» хүснэгтэд багцын milestone-ийн багана дутуу — админ нэмэх хүртэл хадгалах боломжгүй', p.pkg.label) };
    if (inp && p.row.bms && p.row.bms.name !== old && p.row.bms.name !== inp.name)
      return { ok: false, error: tr('«{0}»-ийн «{1}» ажилд өөр багцын milestone («{2}») байна — эхлээд түүнийг устгана уу.', p.pkg.label, p.row.work || p.row.no, p.row.bms.name) };
  }
  const date = inp ? msJoint([msForecast(row.start, row.end, inp.type, inp.lag), ...want.map((p) => msForecast(p.row.start, p.row.end, inp.type, inp.lag))]) : null;
  const val = inp
    ? { name: inp.name.trim(), ctl: inp.control, type: inp.type, lag: inp.lag, date, delay: msDelay(date, inp.control) }
    : EMPTY;
  const err = await write(pkg, [attrs(sc, sc.f.bms, row.oid, val)]);
  if (err) { invalidate('BAGTS_SHEET'); return { ok: false, error: err }; }
  /* Нөгөө багц: сонгогдсонд ижил утга; урьд хос байгаад одоо сонгогдоогүйгээс арилгана */
  const failed: string[] = [];
  const todo = new Map<string, { pkg: Pkg; ups: Record<string, unknown>[] }>();
  for (const p of linked) {
    const sel = !!inp && want.includes(p);
    const wasPair = !!old && p.row.bms?.name === old;
    if (!sel && !wasPair) continue;
    const psc = await fillSchema(p.pkg);
    if (!full(psc.f.bms)) continue;
    const t = todo.get(p.pkg.key) ?? { pkg: p.pkg, ups: [] };
    t.ups.push(attrs(psc, psc.f.bms, p.row.oid, sel ? val : EMPTY));
    todo.set(p.pkg.key, t);
  }
  for (const t of todo.values()) {
    const e = await write(t.pkg, t.ups);
    if (e) failed.push(`${t.pkg.label}: ${e}`);
  }
  invalidate('BAGTS_SHEET');
  return failed.length
    ? { ok: false, error: tr('«{0}»-д хадгалагдсан. Нөгөө багцад хадгалагдсангүй — {1}', pkg.label, failed.join('; ')) }
    : { ok: true };
}

/**
 * ТААМАГ ОГНОО, ХОЦРОЛТЫГ ДАХИН БОДОЖ БИЧНЭ — хуваарь өөрчлөгдсөний дараа («Хуваарь батлах») ба «Milestone» хэсэг
 * нээгдэхэд. Зөвхөн зөрсөн мөрийг бичнэ. Багцын milestone-ийн хосын нөгөө талыг мөн шинэчилнэ. Эрхийн шалгалт нь
 * `applyUpdates`-ийн ерөнхий бичих эрх — энэ нь хүний оруулсан утгыг өөрчлөхгүй.
 */
export async function refreshMilestones(pkg: Pkg): Promise<{ changed: number; errors: string[] }> {
  const sheet = await readMsSheet(pkg, { strict: true });
  const { sc } = sheet;
  const ups: Record<string, unknown>[] = [];
  const other = new Map<string, { pkg: Pkg; ups: Record<string, unknown>[] }>();
  const errors: string[] = [];
  const any = sheet.rows.some((r) => r.ms || r.bms);
  if (!any) return { changed: 0, errors };
  const needPeers = sheet.rows.some((r) => r.bms);
  const { peers, error } = needPeers ? await peersFor(pkg, true) : { peers: new Map<NodeId, MsPeer[]>(), error: null };
  if (error) errors.push(error);
  for (const r of sheet.rows) {
    const a: Record<string, unknown> = { [sc.f.oid]: r.oid };
    let dirty = false;
    if (r.ms && full(sc.f.ms)) {
      const n = workNow(r);
      if (msStale(r.ms, n.date, n.delay)) { a[sc.f.ms.date] = n.date; a[sc.f.ms.delay] = n.delay; dirty = true; }
    }
    if (r.bms && full(sc.f.bms) && !error) {
      const pair = pairOf(r, peers.get(r.id));
      const n = pkgNow(r, pair);
      if (msStale(r.bms, n.date, n.delay)) { a[sc.f.bms.date] = n.date; a[sc.f.bms.delay] = n.delay; dirty = true; }
      for (const p of pair) {
        if (!p.row.bms || !msStale(p.row.bms, n.date, n.delay)) continue;
        const psc = await fillSchema(p.pkg);
        if (!full(psc.f.bms)) continue;
        const t = other.get(p.pkg.key) ?? { pkg: p.pkg, ups: [] };
        t.ups.push({ [psc.f.oid]: p.row.oid, [psc.f.bms.date]: n.date, [psc.f.bms.delay]: n.delay });
        other.set(p.pkg.key, t);
      }
    }
    if (dirty) ups.push(a);
  }
  let changed = 0;
  const e0 = await write(pkg, ups);
  if (e0) errors.push(`${pkg.label}: ${e0}`); else changed += ups.length;
  for (const t of other.values()) {
    const e = await write(t.pkg, t.ups);
    if (e) errors.push(`${t.pkg.label}: ${e}`); else changed += t.ups.length;
  }
  if (changed) invalidate('BAGTS_SHEET');
  return { changed, errors };
}

/* ══════════════ Харуулах (хадгалсан утгаар) ══════════════ */

/** Дэлгэц, тайланд гарах нэг milestone — өгөгдөлд ХАДГАЛСАН утгаар (дэлгэцэнд дахин бодохгүй) */
export type MsItem = {
  kind: MsKind;
  pkg: Pkg;
  rowId: NodeId;
  no: string;
  work: string;
  des: number | null;
  rec: MsRec;
};

export const itemsOf = (sheet: MsSheet): MsItem[] => sheet.rows.flatMap((r) => {
  const base = { pkg: sheet.pkg, rowId: r.id, no: r.no, work: r.work, des: r.des };
  return [
    ...(r.ms ? [{ ...base, kind: 'work' as const, rec: r.ms }] : []),
    ...(r.bms ? [{ ...base, kind: 'pkg' as const, rec: r.bms }] : []),
  ];
});

/** Нэг багцын хуудсын milestone-ууд (кэштэй уншилт) */
export async function loadMilestones(pkg: Pkg): Promise<MsItem[]> {
  return itemsOf(await readMsSheet(pkg, { dates: false }));
}

/**
 * БҮХ ХУУДАСНЫ MILESTONE — самбар, тайлан, «6 түвшний хуваарь». Уншигдаагүй хуудсыг `failed`-д (хоосон гэж худал
 * харуулахгүй).
 */
export async function loadAllMilestones(pkgs: readonly Pkg[] = PKGS): Promise<{ items: MsItem[]; failed: string[] }> {
  const res = await Promise.allSettled(pkgs.map((p) => loadMilestones(p)));
  const items: MsItem[] = [];
  const failed: string[] = [];
  res.forEach((r, i) => { if (r.status === 'fulfilled') items.push(...r.value); else failed.push(pkgs[i].label); });
  return { items, failed };
}

/**
 * «6 ТҮВШНИЙ ХУВААРЬ»-ИЙН 2-Р ТҮВШИНД — багцын түлхүүр (`bagtsKey`) → milestone-ууд. Нэг багцын 9 / 12 давхрын хуудсууд
 * нэг багцад нийлнэ. Нэр: «milestone-ийн нэр (ажил)».
 */
export function levelMs(items: readonly MsItem[]): Map<string, UserMs[]> {
  const out = new Map<string, UserMs[]>();
  for (const i of items) {
    const k = bagtsKey(i.pkg.group);
    const l = out.get(k) ?? [];
    const where = [i.pkg.floors ? tr('{0} давхар', String(i.pkg.floors)) : '', i.work || i.no].filter(Boolean).join(' · ');
    /* Нэрийн ард хоцролтыг үгээр — зураас дээрх өнгө ганцаараа мэдээлэл зөөхгүй */
    const d = i.rec.delay;
    const tail = d == null ? '' : d > 0 ? ` — ${tr('{0} хоног хоцорно', String(d))}` : d < 0 ? ` — ${tr('{0} хоног эрт', String(-d))}` : ` — ${tr('хугацаандаа')}`;
    l.push({ name: `◆ ${where ? `${i.rec.name} (${where})` : i.rec.name}${tail}`, at: i.rec.date ?? i.rec.ctl, late: (d ?? 0) > 0 });
    out.set(k, l);
  }
  return out;
}

/**
 * САМБАРЫН ЖАГСААЛТ — эхлээд хоцорч буй (их хоцролтоос), дараа нь таамаг огноо ойр байгаагаас. Огноогүй нь төгсгөлд.
 */
export function msTop(items: readonly MsItem[], n: number): MsItem[] {
  const late = (i: MsItem) => ((i.rec.delay ?? 0) > 0 ? i.rec.delay! : 0);
  const at = (i: MsItem) => i.rec.date ?? i.rec.ctl ?? Number.POSITIVE_INFINITY;
  return [...items].sort((a, b) => late(b) - late(a) || at(a) - at(b) || a.rec.name.localeCompare(b.rec.name)).slice(0, n);
}

/** Тайлангийн мөр — «Хуваарь»-ийн Word тайлан ба самбарт нэг хэлбэр */
export const msLateCount = (items: readonly MsItem[]): number => items.filter((i) => (i.rec.delay ?? 0) > 0).length;
