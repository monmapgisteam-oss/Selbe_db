/**
 * «ТӨСӨЛ ТӨЛӨВЛӨГӨӨ БИЕЛЭЛТ»-ИЙН ТЭЗҮ · ЗУРАГ ТӨСЛИЙН ХЭСЭГ — ЖИНХЭНЭ «ЗУРГИЙН БҮРТГЭЛ»-ЭЭР (2026-11-17).
 *
 * Хэрэглэгч: «ТТБ-ийн зургийн хэсгийг жинхэнэ зургийн бүртгэл хэсгээр засна · зургийн бүртгэлд байхгүй юм бол ТТБ-д
 * оруулахгүй». А хувилбар — төрлөөр (эх Excel-ийн бүтэц), баримт бүр ЯГ НЭГ бүлэгт тул хувь давхардахгүй:
 *
 *   1 ТЭЗҮ                    ← бүртгэлийн «001. …» бүлгийн ДЭД БҮЛГҮҮД (100. ТЭЗҮ · 200. Барилгажилтын төсөл)
 *   2 Ажлын зураг төсөл       ← бусад БҮЛЭГ (002 · 003 · 004 · 005) → тэдгээрийн дэд бүлгүүд
 *
 *   · Үе шатын доод мөрүүд = бүртгэлээс ҮҮСГЭСЭН мөрүүд (`registry`). Хүснэгтэд ижил Д/Д-тэй мөр байвал түүний
 *     `objectid`-ийг авна; байхгүй бол ЗОХИОМОЛ (`virtual`, `objectid` = null). Хүснэгтэд бичих — `registryPlanEdits`
 *     (хэрэглэгч 2026-11-17: «хуучнуудыг устгаад шинийг оруул · бүртгэлд байхгүй утгыг хоосон үлдээ»).
 *   · Дэд бүлгийн доор БАРИМТ БҮР нэг мөр (хэрэглэгч: «зургууд нь байхгүй?») — хувь нь өөрийн төлөвийн хувь, жин тэнцүү.
 *   · МӨНГӨ (2026-11-18): үе шатанд «Ажлын үнэ»-тэй (> 0) баримт НЭГ Ч байвал үнэтэй баримтын мөрийн төсөвт өртөг = тэр
 *     үнэ, дээд мөрүүд нийлбэрээр, жин мөнгөөр (`computePlan`-ийн ердийн дүрэм); үнэгүй баримт төсөвгүй (жин 0) — бусдын
 *     төсөв хөндөгдөхгүй. Нэг ч баримт үнэгүй үед хуучнаараа — баримтын тоогоор жигнэж, үе шатын хуучин нийт дүнг хадгална.
 *   · Зохиомол мөрийн гүйцэтгэл = баримтуудын ТӨЛӨВИЙН хувийн дундаж (`tolovAvg`); жин = баримтын тооны хувь. Мөнгө
 *     ашиглахгүй. Үе шатын хувь = тэр үе шатны бүх баримтын дундаж.
 *   · Үе шатын мөрийн МӨНГӨН ДҮН ба ОГНОО хэвээр: хуучин доод мөрүүдийн нийлбэр / хамгийн эрт эхлэх – хамгийн орой дуусах
 *     нь үе шатын мөрд (санах ойд) бичигдэнэ — төслийн нийт төсөв, үе шатын жин, төлөвлөгөөт хувь өөрчлөгдөхгүй.
 *   · «Ажлын үнэ» бүрэн бөглөгдсөн бол баримтын мөрийн ГЭРЭЭНИЙ ДҮН ч тэр үнэ (нийлбэр нь үе шатын гэрээний дүн).
 *   · ОЛГОСОН ДҮН · УРЬДЧИЛГАА (IPC-ээс бичигддэг) ба бөглөгдөөгүй үеийн ГЭРЭЭНИЙ ДҮН хуучин гэрээний мөрүүд дээр хадгалагддаг. Тэд модноос
 *     хасагдахад төслийн нийт олгосон дүн буурахаас сэргийлж (хэрэглэгч 2026-11-17: «нийт төслийн олгосон дүн буруу бодогдох
 *     эрсдэлтэй») нийлбэрийг нь үе шатын мөрд (санах ойд) шилжүүлнэ — IPC хуучин мөрүүдтэйгээ хэвээр ажиллана.
 *   · Тэр үе шатанд бүртгэлийн баримт нэг ч байхгүй бол үе шат ХӨНДӨГДӨХГҮЙ (бүртгэл уншигдаагүй үед хуучнаараа).
 *
 * Цэвэр — `zuragPlan.check.mjs`.
 */
import { buildTree, moneySums, noMoney, type PlanNode, type PlanStoredRow } from './projectPlan';
import { bulegLabel, groupZ, subLabel, tolovAvg, tolovPct, type ZRow } from './zuragBurtgel';
import { pkgCodeOf } from './hoSync/compute';

/** ТЭЗҮ-ийн бүлэг — эх Excel-ийн «001. ТЭЗҮ, БАРИЛГАЖИЛТЫН ТӨСӨЛ» */
export const isTezuBuleg = (buleg: string): boolean => buleg.trim().startsWith('001');

/**
 * БАРИМТЫН ГУРВАН ХЭСЭГ (2026-12-07, хэрэглэгч: «ТЭЗҮ · зураг · төсөв тусдаа»): ТЭЗҮ = бүлэг «001», ТӨСӨВ = `turul` «tosov»
 * (бүлэг «005»), ЗУРАГ = бусад. «Зургийн бүртгэл»-ийн 3 таб ба «Төсөл төлөвлөгөө биелэлт»-ийн 3 үе шат НЭГ дүрмээр.
 */
export type ZKind = 'tezu' | 'zurag' | 'tosov';
export const zKindOf = (r: Pick<ZRow, 'buleg' | 'turul'>): ZKind => (isTezuBuleg(r.buleg) ? 'tezu' : r.turul === 'tosov' ? 'tosov' : 'zurag');
/** Шинэ мөрийн бүлгийн нэрээр — `toZRow`-ийн дүрэмтэй ижил («005…» = төсөв) */
export const zKindOfBuleg = (buleg: string): ZKind => (isTezuBuleg(buleg) ? 'tezu' : buleg.trim().startsWith('005') ? 'tosov' : 'zurag');

const fin = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Мөнгөн дүн — өөрийнх › (нийлбэрт орох) хүүхдүүдийн нийлбэр (`computePlan`-ийн E-тэй ижил дүрэм) */
function budgetOf(n: PlanNode): number | null {
  const own = fin(n.row?.ho_dun_geree);
  if (own != null) return own;
  let s = 0, any = false;
  for (const c of n.children) {
    if (c.outside) continue;
    const v = budgetOf(c);
    if (v != null) { s += v; any = true; }
  }
  return any ? s : null;
}

/** Үр удмын (өөрийг оролцуулан) хамгийн эрт эхлэх / хамгийн орой дуусах */
function spanOf(n: PlanNode, a: 'guits'): [number | null, number | null] {
  let lo: number | null = null, hi: number | null = null;
  const walk = (x: PlanNode) => {
    const s = fin(x.row?.[`${a}_ehleh`]), e = fin(x.row?.[`${a}_duusah`]);
    if (s != null) lo = lo == null ? s : Math.min(lo, s);
    if (e != null) hi = hi == null ? e : Math.max(hi, e);
    x.children.forEach(walk);
  };
  walk(n);
  return [lo, hi];
}

/** Баримтын 5 шатны огнооны (батлагдсан · магадлал · давтан магадлал · хүлээж авсан · гүйцэтгэгчид өгсөн) хамгийн эрт ба хамгийн орой */
export function stageSpan(d: Pick<ZRow, 'dates'>): { guits_ehleh: number | null; guits_duusah: number | null } {
  const v = Object.values(d.dates).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length ? { guits_ehleh: Math.min(...v), guits_duusah: Math.max(...v) } : { guits_ehleh: null, guits_duusah: null };
}

const virt = (code: string, parent: string, name: string, w: number, docs: readonly ZRow[], leaf: boolean): PlanStoredRow => ({
  objectid: null,
  registry: true,
  dd_kod: code,
  etseg_kod: parent,
  ajil_uilchilgee: name,
  heseg_ezleh_huvi: w,
  ...(leaf ? { guitsetgel_huvi: tolovAvg(docs) } : {}),
});

/**
 * ТТБ-ийн мөрүүд + бүртгэл → модонд орох мөрүүд. Бүртгэл хоосон бол оролт хэвээр.
 */
export function withRegistryRows(rows: readonly PlanStoredRow[], z: readonly ZRow[]): PlanStoredRow[] {
  return build(rows, z).out;
}

/** Бүртгэлээс гардаггүй утгатай мөр (Cashflow-ийн гэрээ, захирамж) — бүртгэлийн мөр биш */
const foreign = (r: PlanStoredRow) => r.cashflow_id != null || r.ho_dun_zahiramj != null || r.zahiramj_dugaar != null;
/** Гэрээ, төлбөрийн мэдээлэлтэй мөр — хэзээ ч устгахгүй (баримт бүртгэлээс хасагдсан ч) */
const isProtected = (r: PlanStoredRow) => foreign(r) || String(r.geree_dugaar ?? '').trim() !== ''
  || String(r.guitsetgegch ?? '').trim() !== '' || (Number(r.urdchilgaa_dun) || 0) > 0;

/**
 * Модонд орох мөрүүд (`out`), бүртгэлээс үүсгэсэн мөрүүд (`gen`), тэдгээрийн үе шатын хадгалсан доод мөрүүд (`old`),
 * гэрээ/төлбөртэй тул ҮЛДЭЭСЭН мөрүүд (`held`, Д/Д давхцвал шинэ дугаартай).
 */
function build(rows: readonly PlanStoredRow[], z: readonly ZRow[]): { out: PlanStoredRow[]; gen: PlanStoredRow[]; old: PlanStoredRow[]; held: PlanStoredRow[] } {
  const same = { out: [...rows], gen: [], old: [], held: [] };
  if (!z.length) return same;
  const tree = buildTree(rows);
  /* 2026-12-07: «Төсөв» үе шатын мөр хүснэгтэд байвал төсвийн баримт (005) ТЭНД; байхгүй бол хуучнаараа «Ажлын зураг төсөл»-д
     (мөр нэмэгдэхээс өмнө төсвийн мөнгө модноос алга болохгүй) */
  const hasTosov = tree.root.children.some((n) => n.phase === 'tosov' && n.row);
  const tezu = z.filter((r) => zKindOf(r) === 'tezu');
  const tosov = hasTosov ? z.filter((r) => zKindOf(r) === 'tosov') : [];
  const zurag = z.filter((r) => zKindOf(r) === 'zurag' || (!hasTosov && zKindOf(r) === 'tosov'));
  const money = moneySums(tree);
  const drop = new Set<PlanStoredRow>();
  const swap = new Map<PlanStoredRow, PlanStoredRow>();
  const add: PlanStoredRow[] = [];
  /* 2026-11-24: хасагдсан мөр бүрийн үе шат ба зангилаа — үлдээсэн мөрийн байр, мөнгө */
  const phaseOf = new Map<PlanStoredRow, PlanNode>();
  const nodeOf = new Map<PlanStoredRow, PlanNode>();
  const dropAll = (x: PlanNode, ph: PlanNode) => {
    for (const c of x.children) { if (c.row) { drop.add(c.row); phaseOf.set(c.row, ph); nodeOf.set(c.row, c); } dropAll(c, ph); }
  };
  const phases: { n: PlanNode; priced: boolean }[] = [];
  for (const n of tree.root.children) {
    const docs = n.phase === 'tezu' ? tezu : n.phase === 'zurag' ? zurag : n.phase === 'tosov' ? tosov : [];
    if (!docs.length || !n.row) continue;
    /* 2026-11-18 (хэрэглэгч: «1-ийг зас»): урьд нь БҮХ баримт үнэтэй үед л мөнгө ордог байсан — үнэгүй ганц баримт нэмэхэд
       үе шатын бүх баримтын төсөв хүснэгтээс арилж нийт төсөв буурдаг байв. Одоо НЭГ Ч баримт үнэтэй бол үнэтэй нь
       өөрийн үнээр, үнэгүй нь төсөвгүй (жин 0) — бусдынх хөндөгдөхгүй. Нэг ч үнэгүй үед л хуучин горим. */
    const priceOf = (d: ZRow): number | null => (d.ajliinUne != null && d.ajliinUne > 0 ? d.ajliinUne : null);
    const priced = docs.some((d) => priceOf(d) != null);
    phases.push({ n, priced });
    dropAll(n, n);
    const groups = groupZ(docs);
    /* ТЭЗҮ — ганц бүлэг («001»): бүлгийн давхаргыг алгасаж дэд бүлгүүд шууд үе шатын доор */
    const flat = (n.phase === 'tezu' || n.phase === 'tosov') && groups.length === 1 && groups[0].subs.some((s) => s.ded);
    /* Баримт бүр — навч мөр: нэр, өөрийн төлөвийн хувь, тэнцүү жин */
    const leaves = (parent: string, ds: readonly ZRow[]) => {
      ds.forEach((d, k) => add.push({
        objectid: null, registry: true, dd_kod: `${parent}.${k + 1}`, etseg_kod: parent,
        ajil_uilchilgee: d.ner, bagts: d.bagts || null, heseg_ezleh_huvi: 1 / ds.length, guitsetgel_huvi: tolovPct(d.tolov),
        /* 2026-11-19 (хэрэглэгч: «5 үе шат дууссан бол дууссан»): эхлэх = эхний шатны огноо, дуусах = сүүлийн шатны огноо */
        ...stageSpan(d),
        /* 2026-11-19 (аудит): тогтвортой холбоос — бүртгэлийн мөр ба багцын код */
        zurag_oid: d.oid, bagts_kod: pkgCodeOf(d.bagts),
        /* Хэрэглэгч 2026-11-17: гараар оруулсан дүн «урьдчилсан төсөвт өртөг болон IPC рүү хоёуланд нь» — төсөвт өртөг ба
           гэрээний дүн (IPC-ийн олгосон хувийн суурь). Олгосон дүн нь IPC-ээс хэвээр (үе шатын мөрд) */
        /* 2026-11-19 (хэрэглэгч): зургийн мөнгө гэрээний дагуу НЭГ удаа олгогдоно, төлбөрийн актаар дахин олгохгүй — тиймээс
           «Ажлын үнэ» нь ОЛГОСОН ДҮН ч мөн (`hoSync.isRegisterRow`: энэ мөрд төлбөрийн акт гэрээ үүсгэхгүй, дарж бичихгүй) */
        ...(priceOf(d) != null ? { ho_dun_geree: priceOf(d), geree_dun: priceOf(d), ho_dungiin_tailbar: 'Гэрээлсэн дүн', olgoson_dun: priceOf(d) } : {}),
      }));
    };
    const put = (parent: string, subs: { ded: string; rows: ZRow[] }[], total: number, fallback: string) => {
      subs.forEach((s, j) => {
        const sc = `${parent}.${j + 1}`;
        add.push(virt(sc, parent, subLabel(s, j) || fallback, s.rows.length / total, s.rows, false));
        leaves(sc, s.rows);
      });
    };
    if (flat) { put(n.code, groups[0].subs, docs.length, groups[0].buleg); continue; }
    /* Төсөв — ганц бүлэг («005»), дэд бүлэггүй: баримтууд шууд үе шатын доор (бүлгийн давхар мөргүй) */
    if (n.phase === 'tosov' && groups.length === 1) { leaves(n.code, docs); continue; }
    groups.forEach((g, i) => {
      const gd = g.subs.flatMap((s) => s.rows);
      const gc = `${n.code}.${i + 1}`;
      const named = g.subs.some((s) => s.ded);
      const gl = bulegLabel(g.buleg, i);
      add.push(virt(gc, n.code, gl, gd.length / docs.length, gd, false));
      if (named) put(gc, g.subs, gd.length, gl); else leaves(gc, gd);
    });
  }
  if (!add.length) return same;
  const ids = matchStored(add, [...drop]);
  /* Гэрээний дугаартай мөр (гараар байгуулсан гэрээ) төлбөрийн актаар явна — олгосон дүн нь хүснэгтэд байгаа хэвээр,
     бүртгэлийн «Ажлын үнэ»-ээр дарагдахгүй (`hoSync.isRegisterRow`-ийн нөгөө тал — хоосон/зайтай дугаар = дугааргүй) */
  const storedBy = new Map<number, PlanStoredRow>();
  for (const r of drop) if (typeof r.objectid === 'number') storedBy.set(r.objectid, r);
  /* 2026-11-24 (аудит): үе шатын мөрд шилжүүлэх мөнгөнөөс хасна — модонд өөрийн мөрөөрөө үлдсэн олгосон дүн · урьдчилгаа */
  const keptPaid = new Map<PlanNode, number>(), keptAdv = new Map<PlanNode, number>();
  const counts = (r: PlanStoredRow): boolean => {
    const ph = phaseOf.get(r);
    for (let x = nodeOf.get(r) ?? null; x && x !== ph; x = x.parent) if (noMoney(x)) return false;
    return true;
  };
  const keep = (r: PlanStoredRow, paid: unknown, adv: unknown) => {
    const ph = phaseOf.get(r);
    if (!ph || !counts(r)) return;
    keptPaid.set(ph, (keptPaid.get(ph) ?? 0) + (fin(paid) ?? 0));
    keptAdv.set(ph, (keptAdv.get(ph) ?? 0) + (fin(adv) ?? 0));
  };
  /* 2026-11-27: 4 унтраалга хүснэгтийн мөрөөс (бүртгэлээс гардаггүй, `REGISTRY_PLAN_KEYS`-д ороогүй) — урьд нь зөвхөн
     objectid хуулдаг тул эдгээр мөрд унтраалга сольсон ч бодолтод нөлөөлдөггүй байв. Жин (`heseg_ezleh_huvi`) — бүртгэлийн
     өөрийн дүрмээр (баримтын тоо), хадгалсан утга нь бүртгэлийн хадгалалтаас тул хуулахгүй */
  const SWITCHES = ['niit_tootsoh', 'uy_shat_tootsoh', 'mongo_tootsoh', 'hugatsaa_tootsoh'] as const;
  const switchesOf = (st: PlanStoredRow): Partial<PlanStoredRow> =>
    Object.fromEntries(SWITCHES.filter((k) => typeof st[k] === 'number').map((k) => [k, st[k]]));
  const gen = add.map((r, i): PlanStoredRow => {
    const id = ids[i];
    const st = id == null ? undefined : storedBy.get(id);
    /* 2026-11-24: гадны (Cashflow гэрээ, захирамжтай) мөр бүртгэлийн мөр болохгүй — тэр нь үлдээсэн мөр, баримт нь шинэ мөр */
    if (id == null || !st || foreign(st)) return { ...r, objectid: null, virtual: true };
    /* 2026-11-20 (засвар): «Төлбөрийн акт»-аар гэрээ байгуулсан (дугаартай) мөрийн гэрээний дүн ба «Гэрээлсэн дүн» тэмдэглэгээ
       ч хэвээр — урьд нь үнэгүй зурагт бүртгэлийн хадгалалт тэдгээрийг хоосолж, гэрээ төлбөрөөсөө тасардаг байв */
    if (String(st.geree_dugaar ?? '').trim() !== '' && r.guitsetgel_huvi !== undefined) {
      keep(st, st.olgoson_dun, null);
      return { ...r, objectid: id, ...switchesOf(st), olgoson_dun: st.olgoson_dun ?? null, geree_dun: st.geree_dun ?? r.geree_dun ?? null, ho_dungiin_tailbar: st.ho_dungiin_tailbar ?? r.ho_dungiin_tailbar ?? null };
    }
    /* 2026-11-27 (аудит): бүлгийн мөр зөвхөн Д/Д-ээр (нэр өөр) оногдсон бол унтраалга хуулахгүй — өөр бүлгийнх */
    const sameGroup = r.guitsetgel_huvi !== undefined || groupName(r.ajil_uilchilgee) === groupName(st.ajil_uilchilgee);
    return { ...r, objectid: id, ...(sameGroup ? switchesOf(st) : {}) };
  });
  /* 2026-11-24 (аудит): гэрээ/төлбөртэй, бүртгэлд эзэнгүй мөр модонд ҮЛДЭНЭ (хүснэгтэд ч үлддэг) — урьд нь хуудаснаас хасагдаж
     төсөв · олгосон дүн нь алга болдог байв (1030 ↔ 1010). Хувь нь бүртгэлээс тул гүйцэтгэлд тооцохгүй, мөнгөнд тооцно */
  const claimed = new Set(gen.map((g) => g.objectid).filter((x): x is number => typeof x === 'number'));
  const used = new Set<string>(gen.map((g) => String(g.dd_kod)));
  const ren = new Map<string, string>();
  const held: PlanStoredRow[] = [];
  for (const r of drop) {
    if (typeof r.objectid !== 'number' || claimed.has(r.objectid) || !isProtected(r)) continue;
    const ph = phaseOf.get(r)!;
    const code = String(r.dd_kod ?? '');
    const cut = code.lastIndexOf('.');
    const was = cut > 0 ? code.slice(0, cut) : ph.code;
    let parent = ren.get(was) ?? was;
    /* Эцэг нь модонд алга бол үе шатын шууд доор */
    if (parent !== ph.code && !used.has(parent)) parent = ph.code;
    const cand = parent === was ? code : `${parent}.${code.slice(cut + 1)}`;
    /* Д/Д бүртгэлийн мөртэй давхцвал тэр бүлгийн төгсгөлд шинэ дугаар — мод эвдрэхгүй */
    const nc = cut > 0 && !used.has(cand) ? cand : nextIn(used, parent);
    used.add(nc);
    if (nc !== code) ren.set(code, nc);
    keep(r, r.olgoson_dun, r.urdchilgaa_dun);
    held.push({ ...r, dd_kod: nc, etseg_kod: parent, registry: true, noProgress: true });
  }
  const rest = (v: number | null | undefined, k: number | undefined): number | null => {
    if (v == null) return null;
    const x = v - (k ?? 0);
    return Math.abs(x) < 0.005 ? null : x;
  };
  for (const { n, priced } of phases) {
    const row = n.row!;
    const [gs, ge] = spanOf(n, 'guits');
    const ms = money.get(n);
    swap.set(row, {
      ...row,
      /* 2026-11-19 (хэрэглэгч: «олгосон дүнд давхар орно»): үнэтэй баримттай үе шатанд олгосон дүн баримтын мөрүүдээс
         нийлнэ (доор) — үе шатын мөрд өөрийн дүн тавьбал хоёр тоологдоно. 2026-11-24: үнэгүй үед ч өөрийн мөрдөө үлдсэн
         дүн (гэрээтэй баримт, үлдээсэн мөр) үе шатад давхар орохгүй (20 ↔ 10) */
      olgoson_dun: priced ? null : rest(ms?.paid, keptPaid.get(n)),
      urdchilgaa_dun: rest(ms?.advance, keptAdv.get(n)),
      /* Гэрээний дүн: бүртгэлд «Ажлын үнэ»-тэй баримт байвал баримтуудаас (доор), эс бөгөөс хуучин мөрүүдийн нийлбэр */
      ...(!priced && ms?.contract != null ? { geree_dun: ms.contract, ho_dungiin_tailbar: 'Гэрээлсэн дүн' } : {}),
      ho_dun_geree: priced ? null : budgetOf(n),
      /* 2026-11-19 (хэрэглэгч: «бүрэн data source»): гүйцэтгэгчийн огноо — үе шатын хуучин хадгалсан огноо БИШ, баримтуудын
         5 шатны огнооноос (доод мөрүүд → computePlan MIN/MAX). Баримтад огноо огт алга бол хоосон */
      guits_ehleh: null, guits_duusah: null, geree_ehleh: gs, geree_duusah: ge,
    });
  }
  return { out: [...rows.filter((r) => !drop.has(r)).map((r) => swap.get(r) ?? r), ...gen, ...held], gen, old: [...drop], held };
}

/** `parent`-ийн доорх дараагийн чөлөөт дугаар. 2026-11-24 (засвар): `/^d+$/` цифр биш «d» хайдаг байсан тул үргэлж «.1» өгч Д/Д давхардаж байв */
function nextIn(used: ReadonlySet<string>, parent: string): string {
  let mx = 0;
  for (const c of used) {
    if (!c.startsWith(`${parent}.`)) continue;
    const r = c.slice(parent.length + 1);
    if (/^\d+$/.test(r)) mx = Math.max(mx, Number(r));
  }
  return `${parent}.${mx + 1}`;
}

const docKey = (r: PlanStoredRow): string => `${String(r.ajil_uilchilgee ?? '').replace(/\s+/g, ' ').trim().toLowerCase()}|${String(r.bagts ?? '').trim().toLowerCase()}`;

/**
 * БҮРТГЭЛИЙН МӨР ↔ ХҮСНЭГТИЙН МӨР (2026-11-18). Урьд нь зөвхөн Д/Д-ээр тулгадаг байсан тул бүртгэлийн дунд баримт нэмэх /
 * устгахад дараагийн баримтууд нэг мөрөөр шилжиж, мөр дээрх гэрээний дугаар · гүйцэтгэгч · олгосон дүн ӨӨР баримтынх
 * болдог байв. Одоо мөр БАРИМТАА дагана:
 *   1) Д/Д ба нэр хоёулаа ижил мөр — хэвээр;
 *   2) баримтын мөр — нэр · багц ижил, эзэнгүй үлдсэн мөр (Д/Д нь шинэчлэгдэнэ);
 *   3) ижил Д/Д-тэй, эзэнгүй үлдсэн мөр (нэр өөрчлөгдсөн баримт, бүлгийн мөр);
 *   эс бөгөөс шинэ мөр. Буцаах: `add`-тай ижил дараалалтай objectid (`null` = хүснэгтэд алга).
 */
function matchStored(add: readonly PlanStoredRow[], stored: readonly PlanStoredRow[]): (number | null)[] {
  const real = stored.filter((r) => r.dd_kod && typeof r.objectid === 'number');
  const byDd = new Map<string, PlanStoredRow>();
  for (const r of real) if (!byDd.has(r.dd_kod as string)) byDd.set(r.dd_kod as string, r);
  const out: (number | null)[] = add.map(() => null);
  const used = new Set<number>();
  const claim = (i: number, r: PlanStoredRow | undefined) => {
    if (!r || out[i] != null || used.has(r.objectid as number)) return;
    used.add(r.objectid as number);
    out[i] = r.objectid as number;
  };
  /* 0) 2026-11-19: бүртгэлийн мөрийн ID (`zurag_oid`) — нэр, Д/Д өөрчлөгдсөн ч баримтаа дагана */
  const byZ = new Map<number, PlanStoredRow>();
  for (const r of real) if (typeof r.zurag_oid === 'number' && !byZ.has(r.zurag_oid)) byZ.set(r.zurag_oid, r);
  add.forEach((g, i) => { if (typeof g.zurag_oid === 'number') claim(i, byZ.get(g.zurag_oid)); });
  /* 2026-11-24 (засвар): ӨӨР баримтын ID-тай (`zurag_oid`) мөрийг нэр/Д/Д-ээр шинэ баримтад шилжүүлэхгүй — урьд нь хасагдсан
     баримтын мөр (гэрээ «З/5», олгосон дүнтэйгээ) тэр Д/Д-д орсон шинэ баримтынх болдог байв */
  const mine = (g: PlanStoredRow, r: PlanStoredRow | undefined): PlanStoredRow | undefined =>
    r && (typeof r.zurag_oid !== 'number' || r.zurag_oid === g.zurag_oid) ? r : undefined;
  add.forEach((g, i) => { const r = mine(g, byDd.get(g.dd_kod ?? '')); if (r && docKey(r) === docKey(g)) claim(i, r); });
  const byDoc = new Map<string, PlanStoredRow[]>();
  for (const r of real) { const k = docKey(r); byDoc.set(k, [...(byDoc.get(k) ?? []), r]); }
  add.forEach((g, i) => {
    if (out[i] != null || g.guitsetgel_huvi === undefined) return;
    claim(i, (byDoc.get(docKey(g)) ?? []).find((r) => !used.has(r.objectid as number) && mine(g, r)));
  });
  /* 2026-11-27 (аудит): БҮЛЭГ / ДЭД БҮЛГИЙН мөр — нэр нь байрлалын дугаартай («2. Дэд бүтэц»), урд нь бүлэг нэмэх/хасахад
     Д/Д ба дугаар шилжиж, зөвхөн Д/Д-ээр өөр бүлгийн мөр (4 унтраалгатайгаа) оногддог байв. Дугааргүй нэрийн замаар (үе шат /
     эцэг бүлэг / бүлэг) тулгана; баримтын ID-тай (`zurag_oid`) хадгалсан мөр бүлэг биш */
  const addPath = pathKeys(add), realPath = pathKeys(real);
  const byPath = new Map<string, PlanStoredRow[]>();
  for (const r of real) {
    if (typeof r.zurag_oid === 'number') continue;
    const k = realPath.get(r)!;
    byPath.set(k, [...(byPath.get(k) ?? []), r]);
  }
  add.forEach((g, i) => {
    if (out[i] != null || g.guitsetgel_huvi !== undefined) return;
    claim(i, (byPath.get(addPath.get(g)!) ?? []).find((r) => !used.has(r.objectid as number)));
  });
  add.forEach((g, i) => claim(i, mine(g, byDd.get(g.dd_kod ?? ''))));
  return out;
}

/** Бүлгийн нэрийн байрлалын дугаар («2. », `bulegLabel` · `subLabel`) хассан, жижиг үсгээр */
export const groupName = (s: unknown): string => String(s ?? '').replace(/^\s*\d+\.\s+/, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Мөр бүрийн дугааргүй нэрийн зам — `эцгүүдийн нэр / өөрийн нэр`, багтаамжаас гадуурх эцэг (үе шат) нь Д/Д-ээрээ */
function pathKeys(rows: readonly PlanStoredRow[]): Map<PlanStoredRow, string> {
  const byDd = new Map<string, PlanStoredRow>();
  for (const r of rows) if (r.dd_kod && !byDd.has(r.dd_kod)) byDd.set(r.dd_kod, r);
  const out = new Map<PlanStoredRow, string>();
  for (const r of rows) {
    const parts = [groupName(r.ajil_uilchilgee)];
    const seen = new Set<string>([String(r.dd_kod ?? '')]);
    let up = String(r.etseg_kod ?? '');
    for (let p = byDd.get(up); p && !seen.has(up); p = byDd.get(up)) {
      seen.add(up);
      parts.unshift(groupName(p.ajil_uilchilgee));
      up = String(p.etseg_kod ?? '');
    }
    parts.unshift(up);
    out.set(r, parts.join('/'));
  }
  return out;
}

/** Хүснэгтэд бичигддэг талбарууд — бүртгэлээс гардаг нь л; бусад нь хоосон */
export const REGISTRY_PLAN_KEYS = ['ajil_uilchilgee', 'bagts', 'heseg_ezleh_huvi', 'guitsetgel_huvi', 'ho_dun_geree', 'geree_dun', 'ho_dungiin_tailbar', 'olgoson_dun', 'guits_ehleh', 'guits_duusah', 'zurag_oid', 'bagts_kod'] as const;
/* 2026-11-20 (засвар): `geree_ehleh` · `geree_duusah` нь 182-т БАГАНА БИШ (`toStoredRow` guits_*-ээс хуулдаг) — жагсаалтад
   орж байсан тул бичилт хүснэгтэд байхгүй талбартай болж, бүртгэлийн синк бүтэлгүйтэх эрсдэлтэй байв */
type RKey = (typeof REGISTRY_PLAN_KEYS)[number];
export type RegistryPlanEdits = {
  adds: ({ dd_kod: string } & Record<RKey, string | number | null>)[];
  updates: ({ objectid: number; dd_kod?: string } & Partial<Record<RKey, string | number | null>>)[];
  deletes: number[];
  /** Гэрээ/төлбөртэй тул устгаагүй мөрүүд (бүртгэлээс хасагдсан эсвэл гадны утгатай) — гараар шийдвэрлэнэ */
  held: number[];
};

const eq = (a: unknown, b: unknown): boolean => {
  const x = a ?? null, y = b ?? null;
  /* Хүснэгт жинг 8 оронгоор хадгална (0.33333333) — түүнээс нарийн зөрүү зөрүү биш */
  if (typeof x === 'number' && typeof y === 'number') return Math.abs(x - y) <= 1e-7 * Math.max(1, Math.abs(x), Math.abs(y));
  return x === y;
};

/**
 * ТТБ-ийн хүснэгтийг бүртгэлтэй ТААРУУЛАХ засвар — Д/Д-ээр тулгана: байхгүйг нэмнэ, зөрснийг засна, бүртгэлд байхгүйг
 * (ба Д/Д давхардсаныг) устгана. Бүртгэлээс гардаггүй утгатай мөр (гэрээ, захирамж, мөнгө — `foreign`) нь бүртгэлийн мөр
 * биш тул засахгүй — устгаад цэвэр мөр нэмнэ. Бүртгэл хоосон / уншигдаагүй бол засваргүй (юу ч устгахгүй).
 */
export function registryPlanEdits(rows: readonly PlanStoredRow[], z: readonly ZRow[]): RegistryPlanEdits {
  const { gen, old, held } = build(rows, z);
  const out: RegistryPlanEdits = { adds: [], updates: [], deletes: [], held: [] };
  /* 2026-11-18: гэрээний дугаар · гүйцэтгэгч · олгосон дүн · урьдчилгаа нь «гадны» шинж БИШ — зургийн гэрээ байгуулах,
     төлбөр олгоход систем өөрөө баримтын мөрд бичдэг. Урьд нь ийм мөрийг дараагийн бүртгэлийн хадгалалт устгаад хоосон
     мөр нэмдэг байсан тул гэрээний дугаар арилж, төлбөр гэрээнээсээ тасардаг байв. */
  /* 2026-11-19: гүйцэтгэгчийн огноо бүртгэлээс бичигддэг болсон тул «гадны» шинж биш */
  /* 2026-11-24: үлдээх мөр, түүний шинэ Д/Д — `build`-д (хуудасны модтой НЭГ шийдвэр) */
  const byOid = new Map<number, PlanStoredRow>();
  for (const r of old) if (typeof r.objectid === 'number') byOid.set(r.objectid, r);
  const kept = new Set<number>();
  /* 2026-11-18: БҮЛГИЙН мөрийн хадгалах хувь = доод баримтуудын төлөвийн хувийн дундаж (урьд нь хоосолдог байсан тул
     гүйцэтгэл хадгалагч буцааж бичиж, хоёр бичилт ээлжилдэг байв). Модны бодолтод оролцохгүй — бүлгийн хувь хүүхдээс. */
  const leafPct = gen.filter((x) => typeof x.guitsetgel_huvi === 'number').map((x) => [String(x.dd_kod), x.guitsetgel_huvi as number] as const);
  const groupPct = (code: string): number | null => {
    let s = 0, n = 0;
    for (const [c, v] of leafPct) if (c.startsWith(`${code}.`)) { s += v; n += 1; }
    return n ? Math.round((s / n) * 1e6) / 1e6 : null;
  };
  for (const g of gen) {
    const want = Object.fromEntries(REGISTRY_PLAN_KEYS.map((k) => [k, (g[k] as string | number | null | undefined) ?? null])) as Record<RKey, string | number | null>;
    if (g.guitsetgel_huvi === undefined) want.guitsetgel_huvi = groupPct(String(g.dd_kod));
    const s = typeof g.objectid === 'number' ? byOid.get(g.objectid) : undefined;
    if (!s) { out.adds.push({ dd_kod: g.dd_kod as string, ...want }); continue; }
    kept.add(g.objectid as number);
    const diff = REGISTRY_PLAN_KEYS.filter((k) => !eq(s[k], want[k]));
    const moved = s.dd_kod !== g.dd_kod;
    if (diff.length || moved) {
      out.updates.push({ objectid: g.objectid as number, ...(moved ? { dd_kod: g.dd_kod as string } : {}), ...Object.fromEntries(diff.map((k) => [k, want[k]])) });
    }
  }
  const heldBy = new Map(held.map((h) => [h.objectid as number, h]));
  for (const o of byOid.keys()) {
    if (kept.has(o)) continue;
    if (heldBy.has(o)) out.held.push(o);
    else out.deletes.push(o);
  }
  /* Үлдээсэн мөрийн Д/Д бүртгэлийн мөртэй давхцсан бол `build`-ийн өгсөн шинэ дугаар */
  for (const o of out.held) {
    const code = heldBy.get(o)!.dd_kod as string;
    if (byOid.get(o)!.dd_kod !== code) out.updates.push({ objectid: o, dd_kod: code });
  }
  return out;
}

/**
 * ЗЭРЭГ НЭМЭЛТИЙН ДАВХАРДАЛ (2026-11-24, аудит): таб хоорондын түгжээ (`withTabLock`) нэг хөтчид л — хоёр засварлагч эсвэл
 * CI-ийн синк ижил бүртгэлийн мөрийг зэрэг нэмж болно. Нэмсний дараа дахин уншсан мөрүүдээс ЭНЭ удаа нэмсэн (`mine`) мөр
 * бүрийг шалгана: ижил Д/Д · бүртгэлийн ID · нэртэй, objectid нь бага ӨӨР мөр байвал өөрийнхөө мөрийг устгана (хамгийн бага
 * objectid үлдэнэ, `hoSync.dupAddsToDelete`-тэй нэг дүрэм). Гэрээ/IPC/төлбөртэй (`isProtected`) мөрийг хэзээ ч устгахгүй.
 */
export function registryDupDeletes(rows: readonly PlanStoredRow[], mine: readonly number[]): number[] {
  const my = new Set(mine);
  const keyOf = (r: PlanStoredRow) => `${String(r.dd_kod ?? '').trim()}|${typeof r.zurag_oid === 'number' ? r.zurag_oid : ''}|${String(r.ajil_uilchilgee ?? '').replace(/\s+/g, ' ').trim().toLowerCase()}`;
  const low = new Map<string, number>();
  for (const r of rows) {
    if (typeof r.objectid !== 'number' || my.has(r.objectid) || !String(r.dd_kod ?? '').trim()) continue;
    const k = keyOf(r);
    low.set(k, Math.min(low.get(k) ?? Infinity, r.objectid));
  }
  const out: number[] = [];
  for (const r of rows) {
    if (typeof r.objectid !== 'number' || !my.has(r.objectid) || isProtected(r)) continue;
    const o = low.get(keyOf(r));
    if (o != null && o < r.objectid) out.push(r.objectid);
  }
  return out;
}
