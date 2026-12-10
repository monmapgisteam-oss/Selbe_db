'use client';

/**
 * ГҮЙЦЭТГЭЛИЙН УРСГАЛЫН ЭРХ — ХЭН, АЛЬ ШАТАНД, АЛЬ БАГЦАД.
 */

import { requireSuper } from './who';
import { STAGE_ORDER, type Stage } from './hyanalt';
import { t as tr } from './i18nCore';
import {
  ROLE_STAGE, STAGE_ROLE, isCodeSuper, roleForUser, type Role, type ViewKey,
} from './services';
import { _newerThanSnapshot, _touchSeq, requireAdminForAdmin } from './scopedAcl';
import { roleAccess } from './roleTypes';


/** Урсгалын долоон шатны үүрэг (2026-10-23: 7 шат) — «энэ хүний ажил зөвхөн урсгал» гэж таних олонлог */
const FLOW_ROLES = new Set<Role>(Object.values(STAGE_ROLE));

/** «Бүх багц» — тодорхой багц сонгоогүй гэсэн утга */
export const ALL_BAGTS = '*';

let roleReader: ((u: string) => Role | null) | null = null;
export function _setRoleReader(fn: (u: string) => Role | null): void { roleReader = fn; }
/** «Ерөнхий захирал» урсгалд томилогдохгүй (зөвхөн харна) — `setAssign`-ийн татгалзлын мессеж */
const ZAHIRAL_NO_FLOW = () => tr('Ерөнхий захирал урсгалын шатанд томилогдохгүй — бүх багцыг зөвхөн ХАРНА. Эхлээд эрхийн төрлийг солино уу.');
async function isZahiralNow(u: string): Promise<boolean> {
  try {
    const { roleOf } = await import('./permissions');
    return roleOf(u) === 'zahiral';
  } catch {
    return false;
  }
}

/**
 * Нэг томилгоо: нэг аккаунт, нэг шат, багцуудын жагсаалт. 2026-11-30 (хэрэглэгч: «нэг аккаунтыг бүх шатанд тохируулах»):
 * нэг аккаунт ОЛОН шатанд томилогдож болно — мөр бүр нэг (аккаунт, шат) хос, шат бүр өөрийн багц ба «Зөвхөн харна»-тай.
 * «Өөрийн илгээснийг хянахгүй», «нэг илгээлтийг хоёр шатанд батлахгүй» дүрэм (`hyanaltStore.selfApprovalDeny`) хэвээр —
 * админд (super) үйлчлэхгүй (2026-12-09).
 */
export type Assign = {
  /** ArcGIS-ийн хэрэглэгчийн нэр (ЖИЖИГ үсгээр хадгална) */
  user: string;
  stage: Stage;
  /** Багцын нэрс (`PKG_GROUPS`). `[ALL_BAGTS]` = бүх багц. */
  bagts: string[];
  /**
   * ХӨНДЛӨНГИЙН ХЯНАЛТ — ХАРНА, ШИЙДВЭРЛЭХГҮЙ (2026-09-09).
   */
  viewOnly?: boolean;
  /**
   * ЭРХИЙН ТӨРЛИЙГ ЭНЭ ТОМИЛГОО АВТОМАТААР ТАВЬСАН (2026-10-23, хэрэглэгч: «бүгдийг зас»).
   */
  autoRole?: boolean;
};

const KEY = 'selbe-guitsetgel-acl-v1';
const EVENT = 'selbe-guitsetgel-acl-change';

let cache: Assign[] | null = null;

/**
 * Энэ сешнд remote томилгоо НЭГ Ч УДАА уншигдсан уу (2026-09-21).
 */
let remoteSynced = false;
/** Уншилтад ХҮЧИНТЭЙ жагсаалт — remote ачаалагдаагүй бол хоосон */
const effective = (): Assign[] => (remoteSynced ? load() : []);
/** Remote уншигдсан уу — панелийн түгжээнд (2026-09-24) */
export const flowAclReady = (): boolean => remoteSynced;

function load(): Assign[] {
  if (cache) return cache;
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown;
    cache = Array.isArray(raw) ? uniqRows(raw.flatMap((a): Assign[] => {
      if (!a || typeof a !== 'object') return [];
      const r = a as { user?: unknown; stage?: unknown; bagts?: unknown; viewOnly?: unknown; autoRole?: unknown };
      if (typeof r.user !== 'string' || !r.user.trim() || typeof r.stage !== 'string' || !STAGES.has(r.stage)) return [];
      if (!Array.isArray(r.bagts)) return [];
      return [{
        user: r.user.trim().toLowerCase(),
        stage: r.stage as Stage,
        bagts: r.bagts.filter((b): b is string => typeof b === 'string'),
        ...(r.viewOnly === true ? { viewOnly: true as const } : {}),
        ...(r.autoRole === true ? { autoRole: true as const } : {}),
      }];
    })) : [];
  } catch {
    cache = [];
  }
  return cache;
}

/** (аккаунт, шат) хос давхардвал сүүлийнх үлдэнэ */
function uniqRows(list: Assign[]): Assign[] {
  const m = new Map<string, Assign>();
  for (const a of list) m.set(`${a.user}#${a.stage}`, a);
  return [...m.values()];
}

/** Аккаунтын тэр шатны мөр (байхгүй бол `null`) */
const rowIn = (list: readonly Assign[], u: string, st: Stage): Assign | null =>
  list.find((a) => a.user === u && a.stage === st) ?? null;

/** Аккаунтын шатууд — `STAGE_ORDER`-ийн дарааллаар */
const stagesIn = (list: readonly Assign[], u: string): Stage[] =>
  STAGE_ORDER.filter((st) => list.some((a) => a.user === u && a.stage === st));

/** Remote мөр → томилгоо (шат танигдахгүй бол `null`) */
function toAssign(user: string, r: { stage: string; bagts: string[]; viewOnly?: boolean; autoRole?: boolean }): Assign | null {
  if (!STAGES.has(r.stage)) return null;
  return {
    user,
    stage: r.stage as Stage,
    bagts: (Array.isArray(r.bagts) ? r.bagts : []).filter((b) => typeof b === 'string'),
    ...(r.viewOnly === true ? { viewOnly: true as const } : {}),
    ...(r.autoRole === true ? { autoRole: true as const } : {}),
  };
}

function notify(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

function save(list: Assign[]): void {
  cache = list;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch { /* хувийн горим / квот дүүрсэн — санах ойд хэвээр ажиллана */ }
  }
  notify();
}

const STAGES = new Set<string>(STAGE_ORDER);

/**
 * REMOTE-ООС ИРСЭН томилгоог cache-д буулгана — `permissions.initRemote` дуудна.
 */
export function _syncRemoteAssigns(
  rows: { user: string; stage: string; bagts: string[]; viewOnly?: boolean; autoRole?: boolean }[],
): void {
  let out: Assign[] = [];
  for (const r of rows) {
    if (!r.user) continue;
    const a = toAssign(r.user.trim().toLowerCase(), r);
    if (a) out.push(a);
  }
  out = uniqRows(out);
  const keep = new Set<string>(failed);
  for (const u of chain.keys()) keep.add(u);
  for (const [u, t] of touched) if (_newerThanSnapshot(t)) keep.add(u);
  if (keep.size) {
    /* Бичилт явагдаж буй / унасан аккаунтын БҮХ шатны мөр локалаас */
    const local = load();
    out = [...out.filter((a) => !keep.has(a.user)), ...local.filter((a) => keep.has(a.user))];
  }
  remoteSynced = true;
  save(out);
}

export const listAssigns = (): Assign[] => effective();

/** Нэг шатны томилгоонууд — панелийн багана */
export const assignsOf = (stage: Stage): Assign[] =>
  effective().filter((a) => a.stage === stage);

/* ══════════════ Remote бичилтийн дараалал ба үр дүн ══════════════ */

/**
 * ArcGIS бичилт нь СҮҮЛД унасан хэрэглэгчид (энэ сешн). Панел мөр бүрд тэмдэг
 * тавина — урьд нь баганад нэг boolean байсан тул өөр мөрийн дараагийн амжилт
 * өмнөх мөрийн алдааг чимээгүй арчдаг байв.
 */
const failed = new Set<string>();

function markResult(u: string, ok: boolean): void {
  const before = failed.has(u);
  if (ok) failed.delete(u); else failed.add(u);
  if (before !== failed.has(u)) notify();
}

/** Remote бичилт нь унасан хэрэглэгчид — панелийн тэмдэг */
export const flowFailedUsers = (): string[] => [...failed];

/** Нэг хэрэглэгчийн remote үйлдлүүд ДАРААЛНА — remove/add/chip уралдахгүй */
const chain = new Map<string, Promise<unknown>>();
/** Хэрэглэгч бүрийн СҮҮЛИЙН локал бичилтийн агшин (`_touchSeq`) — `_syncRemoteAssigns`-д */
const touched = new Map<string, number>();

function enqueue<T>(u: string, fn: () => Promise<T>): Promise<T> {
  touched.set(u, _touchSeq());
  const prev = chain.get(u) ?? Promise.resolve();
  const p = prev.then(fn, fn);
  const tail = p.then(() => undefined, () => undefined);
  chain.set(u, tail);
  void tail.then(() => {
    touched.set(u, _touchSeq());
    if (chain.get(u) === tail) chain.delete(u);
  });
  return p;
}

/**
 * Томилгоог remote руу бичих — унавал `false` (панел анхааруулга харуулна).
 */
async function pushFlow(user: string, stage?: Stage, delta?: FlowDelta): Promise<boolean> {
  try {
    const m = await import('./permsRemote');
    const write = (a: Assign) => m.flowUpsert(a.user, a.stage, a.bagts, a.viewOnly === true, a.autoRole === true);
    /** Нэг шатны мөрийг локалын дагуу бичнэ / арилгана */
    const syncStage = (st: Stage): Promise<boolean> => {
      const a = rowIn(load(), user, st);
      return a ? write(a) : m.flowRemove(user, st);
    };
    /* ХУУЧИН шатгүй мөр (`__flow__:<нэр>`, 2026-11-30-аас өмнөх) — энэ бичилтээр шинэ хэлбэрт шилжүүлж устгана */
    const leg = await m.flowRead(user);
    if (!leg) return false;
    const legStage = leg.row && STAGES.has(leg.row.stage) ? leg.row.stage as Stage : null;
    /* Танигдахгүй шаттай хуучин мөрийг (шинэ хувилбарын) шилжүүлж чадахгүй тул устгахгүй — бүрэн хасалтаас бусад үед */
    const dropLegacy = (): Promise<boolean> => (leg.row && legStage ? m.flowRemove(user) : Promise.resolve(true));

    if (!stage) {
      for (const st of STAGE_ORDER) if (!(await syncStage(st))) return false;
      const purge = !load().some((a) => a.user === user);
      return await (purge && leg.row ? m.flowRemove(user) : dropLegacy());
    }
    /* Хуучин мөр ӨӨР шатных бол түүний локал мөрийг шинэ хэлбэрээр бичнэ — хуучныг устгахад алдагдахгүй */
    if (legStage && legStage !== stage) {
      const lr = rowIn(load(), user, legStage);
      if (lr && !(await write(lr))) return false;
    }
    if (delta && !failed.has(user)) {
      const fresh = await m.flowRead(user, stage);
      if (!fresh) return false;
      const src = fresh.row ?? (legStage === stage ? leg.row : null);
      const fr = src ? toAssign(user, src) : null;
      const merged = mergeFlowDelta(delta.base, delta.next, fr);
      const cur = load();
      const had = rowIn(cur, user, stage);
      /* Байрлалыг хадгална — нэгтгэсэн мөр жагсаалтын төгсгөл рүү үсрэхгүй */
      save(merged
        ? (had ? cur.map((x) => (x === had ? merged : x)) : [...cur, merged])
        : cur.filter((x) => x !== had));
    }
    if (!(await syncStage(stage))) return false;
    return await dropLegacy();
  } catch {
    return false;
  }
}

/** Нэг дуудлагын өмнөх/дараах локал мөр (`null` = мөр алга) — `pushFlow`-ийн нэгтгэлд */
type FlowDelta = { base: Assign | null; next: Assign | null };

/**
 * УРСГАЛЫН ТОМИЛГООНЫ ӨӨРЧЛӨЛТИЙГ ШИНЭ МӨР ДЭЭР ДАВХАРЛАНА — цэвэр (2026-10-05).
 * `base` → `next` нь ЭНЭ админы ганц өөрчлөлт; `fresh` нь remote-оос дөнгөж уншсан мөр.
 * 2026-11-30: мөр бүр нэг (аккаунт, шат) — гурвуулаа ИЖИЛ шатных тул доорх «өөр шат» салбарууд зөвхөн хуучин дуудлагад.
 *
 *   · Хасалт (`next === null`): `fresh` ӨӨР шатанд байвал (нөгөө админ дөнгөж шилжүүлсэн)
 *     түүнийг ХЭВЭЭР үлдээнэ — `removeAssign(u, stage)` зөвхөн ТЭР шатнаас хасдаг дүрэмтэй ижил.
 *   · Шинэ томилгоо (`base === null`), эсвэл `fresh` өөр шатанд: `next`-ийг БҮТНЭЭР нь.
 *   · Ижил шатанд багц солих: `next − base` = нэмсэн, `base − next` = хассан → `fresh` дээр.
 *     «Бүх багц» байвал зөвхөн `[ALL_BAGTS]`. Үр дүн ХООСОН гарвал (`fresh`-д өөр багц
 *     үлдээгүй) `next`-ийн багц — хоосон мөр бичихгүй.
 *   · `viewOnly`: энэ админ ӨӨРЧИЛСӨН бол `next`-ийнх, үгүй бол `fresh`-ийнх (эрх нэмэхгүй тал).
 */
export function mergeFlowDelta(base: Assign | null, next: Assign | null, fresh: Assign | null): Assign | null {
  if (!next) return fresh && base && fresh.stage !== base.stage ? fresh : null;
  if (!fresh || fresh.stage !== next.stage || (base !== null && base.stage !== next.stage)) return next;
  const b = new Set(base?.bagts ?? []);
  const n = new Set(next.bagts);
  const out = new Set(fresh.bagts.filter((x) => !(b.has(x) && !n.has(x))));
  for (const x of next.bagts) if (!b.has(x)) out.add(x);
  const bagts = out.has(ALL_BAGTS) ? [ALL_BAGTS] : [...out];
  const voChanged = base !== null && (base.viewOnly === true) !== (next.viewOnly === true);
  const viewOnly = voChanged ? next.viewOnly === true : fresh.viewOnly === true;
  return {
    user: next.user,
    stage: next.stage,
    bagts: bagts.length ? bagts : next.bagts,
    ...(viewOnly ? { viewOnly: true as const } : {}),
    ...(next.autoRole === true ? { autoRole: true as const } : {}),
  };
}

/**
 * Аккаунт нэмэх/шинэчлэх (шатанд томилох).
 *
 * @param grant `false` бол порталын эрхийг (`grantFlowAccess`) ЭНД олгохгүй —
 *   багц солиход эрх аль хэдийн олгогдсон тул дахин бичих нь дэмий.
 * @param viewOnly `true` бол ШИНЭ мөрийг «зөвхөн харна» тэмдэгтэй үүсгэнэ (байгаа мөрд нөлөөгүй).
 * @returns `ok` — локал бичилт; `sync` — remote томилгооны амлалт (панел
 *   `false` үед «ArcGIS-т хадгалагдсангүй» анхааруулга харуулна); `granted` —
 *   эрх олголтын амлалт (тестэд хүлээнэ).
 */
export function setAssign(
  user: string, stage: Stage, bagts: string[], grant = true, viewOnly = false,
): { ok: boolean; error?: string; sync?: Promise<boolean>; granted?: Promise<boolean> } {
  /* 2026-12-09 (02-2): `scopedAcl.setGrants`-ийн адил — шидэхгүй, `{ ok: false, error }` */
  try { requireSuper(); requireAdminForAdmin(user); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const u = user.trim().toLowerCase();
  if (!u) return { ok: false, error: tr('Аккаунтын нэрээ бичнэ үү') };
  if (isCodeSuper(u)) {
    return { ok: false, error: tr('Кодонд бүртгэлтэй админы (super) эрх самбараас тохируулагдахгүй.') };
  }
  if (!bagts.length) return { ok: false, error: tr('Багц сонгоно уу') };
  if (roleReader?.(u) === 'zahiral') return { ok: false, error: ZAHIRAL_NO_FLOW() };

  const list = load();
  /* 2026-11-30: бусад шатны мөр ХЭВЭЭР — нэг аккаунт олон шатанд */
  const base = rowIn(list, u, stage);
  const prevAuto = list.some((a) => a.user === u && a.autoRole === true);
  const next = base
    ? list.map((a) => (a === base ? { ...a, bagts } : a))
    /* 2026-11-30 (аудит): ШИНЭ мөрийг «зөвхөн харна» тэмдэгтэй нь НЭГ бичилтээр — урьд нь эхлээд шийдвэрийн эрхтэй мөр,
       дараа нь тэмдэг гэж хоёр бичдэг байсан тул хоёр дахь нь унавал ажиглагч шийдвэр гаргах эрхтэй үлддэг байв.
       Байгаа мөрийн тэмдгийг ЭНД хөндөхгүй (`setViewOnly`). */
    : [...list, { user: u, stage, bagts, ...(viewOnly ? { viewOnly: true as const } : {}) }];
  save(next);

  /*
   * ЭРХИЙГ ДАГУУЛЖ ӨГНӨ — томилгоо нь ажиллах чадвартай байх ёстой.
   * Remote бичилт (`pushFlow`) ба эрх олголт нэг хэрэглэгчийн дараалалд
   * (`enqueue`) явна — өмнөх хасалтын revoke-той уралдахгүй.
   */
  const run = enqueue(u, async () => {
    if (grant && (await isTombstoned(u))) {
      save(load().filter((a) => a.user !== u));
      await pushFlow(u);
      return { ok: false, g: false };
    }
    if (!roleReader && (await isZahiralNow(u))) {
      const rest = load().filter((a) => !(a.user === u && a.stage === stage));
      save(base ? [...rest, base] : rest);
      return { ok: false, g: false };
    }
    let mine = rowIn(next, u, stage);
    if (grant && mine) {
      const auto = await autoRoleFor(u, prevAuto);
      if ((mine.autoRole === true) !== auto) {
        const row: Assign = { ...mine };
        if (auto) row.autoRole = true; else delete row.autoRole;
        save(load().map((a) => (a.user === u && a.stage === stage ? row : a)));
        mine = row;
      }
    }
    const ok = await pushFlow(u, stage, { base, next: mine });
    const g = grant ? await grantFlowAccess(u, stage) : true;
    return { ok, g };
  });
  const sync = run.then((r) => { markResult(u, r.ok && r.g); return r.ok && r.g; });
  const granted = run.then((r) => r.g);
  return { ok: true, sync, granted };
}

/**
 * Томилгоог хасах + олгосон эрхийг БУЦААХ.
 *
 * @param revoke `false` бол олгосон эрхийг БУЦААХГҮЙ — аккаунт бүхэлдээ
 *   устгагдах гэж байгаа үед (UserAdmin-ы устгах зам) хэрэглэнэ. Эс бөгөөс
 *   энд бичих `clearOverride`/`setUser` нь дараагийн tombstone бичилттэй
 *   УРАЛДАЖ, устгагдсан хэрэглэгчийг remote дээр амилуулж болно.
 */
export function removeAssign(user: string, stage: Stage, revoke = true): { sync: Promise<boolean> } {
  requireSuper();
  requireAdminForAdmin(user);
  const u = user.trim().toLowerCase();
  if (!u) return { sync: Promise.resolve(false) };
  const before = load();
  const base = rowIn(before, u, stage);
  const after = before.filter((a) => !(a.stage === stage && a.user === u));
  save(after);
  const sync = enqueue(u, async () => {
    // Жагсаалтад байхгүй → flowRemove; хооронд нь дахин нэмэгдсэн бол upsert
    const ok = await pushFlow(u, stage, { base, next: rowIn(after, u, stage) });
    /*
     *    `enqueue` нь ЗӨВХӨН энэ хөтчийн дуудлагуудыг цувуулдаг. Гэтэл шатын
     *    өөрчлөлт АЛСААС ч ирдэг: өөр админ, эсвэл `permissions.initRemote`
     *    → `_syncRemoteAssigns` (нэвтрэх үед + 5 мин тутам + visibilitychange).
     *    Тэр үед `stage` нь ЗАХИАЛСАН агшных хэвээр хөлдсөн байх тул шинэ
     *    томилгоотой болсон хүний `role`-ыг `null` болгож, `guitsetgel`
     *    харагдацыг хасдаг байв — хүн `manager` шатанд ЖИНХЭНЭ томилогдсон
     *    (`resolveFlowStage.canReview = true`) атлаа хуудсаа огт нээж чаддаггүй,
     *    панел дээр «томилогдсон» гэж харагдсаар байдаг тул админ шалтгааныг
     *    олохгүй.
     *
     *    Шийдэл: `pushFlow`-тэй ИЖИЛ дүрэм — гүйцэтгэх агшиндаа жагсаалтыг
     *    ДАХИН уншина. Хэрэглэгч ямар нэг шатанд байвал (өөр шат ч бай)
     *    түүний эрхийг нь тэр томилгоо хариуцна, энд буцааж авахгүй.
     */
    const g = revoke && !stageOfUser(u) ? await revokeFlowAccess(u, stage, base?.autoRole === true).catch(() => false)
      : revoke && base?.autoRole === true ? await regrantAfterDrop(u, stage) : true;
    markResult(u, ok && g);
    return ok && g;
  });
  return { sync };
}

/**
 * Нэг шатнаас хасагдсан ч ӨӨР шатанд үлдсэн аккаунт (2026-11-30): АВТОМАТААР тавигдсан (`autoRole`) эрхийн төрөл нь хасагдсан
 * шатных байсан бол үлдсэн эхний шатных болгоно (`grantFlowAccess` дахин бодно). Админы ил сонгосон төрөлд хүрэхгүй.
 */
async function regrantAfterDrop(user: string, stage: Stage): Promise<boolean> {
  try {
    const { roleOf } = await import('./permissions');
    if (roleOf(user) !== STAGE_ROLE[stage]) return true;
    const rest = stagesIn(load(), user);
    return rest.length ? await grantFlowAccess(user, rest[0]) : true;
  } catch {
    return false;
  }
}

/**
 * Аккаунтын томилгоог БҮХ шатнаас (локал + remote) арилгана — эрх буцаахгүй.
 */
export function purgeAssign(user: string): Promise<boolean> {
  /* 2026-11-23 (засвар): админы шалгуур ОГТ байгаагүй — нэвтэрсэн хэн ч энэ функцийг шууд дуудаж чаддаг байв (`scopedAcl`-ийн ижил үйлдэл шалгадаг) */
  try { requireSuper(); requireAdminForAdmin(user); } catch { return Promise.resolve(false); }
  const u = user.trim().toLowerCase();
  if (!u) return Promise.resolve(true);
  save(load().filter((a) => a.user !== u));
  return enqueue(u, async () => {
    const ok = await pushFlow(u);
    markResult(u, ok);
    return ok;
  });
}

/**
 * БИЧИЛТ УНАСАН ТОМИЛГООГ ДАХИН ИЛГЭЭХ (2026-10-01, «хэрэглэгч: бүгдийг зас»).
 */
export function retryFlow(user: string, grant = true): { sync: Promise<boolean> } {
  /* 2026-11-23 (засвар): админы шалгуур ОГТ байгаагүй — нэвтэрсэн хэн ч энэ функцийг шууд дуудаж чаддаг байв (`scopedAcl`-ийн ижил үйлдэл шалгадаг) */
  requireSuper();
  requireAdminForAdmin(user);
  const u = user.trim().toLowerCase();
  if (!u) return { sync: Promise.resolve(false) };
  const sync = enqueue(u, async () => {
    const ok = await pushFlow(u);
    const st = stagesIn(load(), u)[0];
    const g = grant && st ? await grantFlowAccess(u, st) : true;
    markResult(u, ok && g);
    return ok && g;
  });
  return { sync };
}

/**
 * ХӨНДЛӨНГИЙН ХЯНАЛТЫН тугийг асаах / унтраах (2026-09-09).
 */
export function setViewOnly(
  user: string, viewOnly: boolean, stage?: Stage,
): { ok: boolean; error?: string; sync?: Promise<boolean> } {
  /* 2026-11-23 (засвар): админы шалгуур ОГТ байгаагүй — нэвтэрсэн хэн ч энэ функцийг шууд дуудаж чаддаг байв (`scopedAcl`-ийн ижил үйлдэл шалгадаг) */
  try { requireSuper(); requireAdminForAdmin(user); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const u = user.trim().toLowerCase();
  if (!u) return { ok: false, error: tr('Аккаунтын нэрээ бичнэ үү') };
  const list = load();
  /* 2026-11-30: `stage` өгвөл тэр шатны мөр, өгөхгүй бол аккаунтын БҮХ шатны мөр */
  const curs = list.filter((a) => a.user === u && (!stage || a.stage === stage));
  if (!curs.length) {
    return { ok: false, error: tr('Эхлээд шатанд томилно уу — хөндлөнгийн хяналт нь томилгоон дээр тавигдана') };
  }
  const pairs = curs.map((cur) => ({
    cur,
    nextRow: viewOnly
      ? { ...cur, viewOnly: true as const }
      : { user: cur.user, stage: cur.stage, bagts: cur.bagts, ...(cur.autoRole === true ? { autoRole: true as const } : {}) } as Assign,
  }));
  save(list.map((a) => pairs.find((p) => p.cur === a)?.nextRow ?? a));
  const sync = enqueue(u, async () => {
    let ok = true;
    for (const p of pairs) ok = (await pushFlow(u, p.cur.stage, { base: p.cur, next: p.nextRow })) && ok;
    markResult(u, ok);
    return ok;
  });
  return { ok: true, sync };
}

const viewsEqual = (a: ViewKey[] | 'all', b: ViewKey[] | 'all'): boolean =>
  a === 'all' || b === 'all' ? a === b : a.length === b.length && a.every((v) => b.includes(v));

/**
 * Урсгалын эрхийг олгоно: үүргийг тавьж, харагдацыг тохируулна.
 */
/** Аккаунт УСТГАГДСАН (tombstone) эсэх — `permissions.listRemoved` (хатуу super орохгүй). */
async function isTombstoned(user: string): Promise<boolean> {
  try {
    const { listRemoved } = await import('./permissions');
    return listRemoved().includes(user.trim().toLowerCase());
  } catch {
    return false;
  }
}

/**
 * `grantFlowAccess` эрхийн төрлийг АВТОМАТААР тавих/солих уу (2026-10-23, `Assign.autoRole`).
 * · super · урсгалын БУС төрөл (админы ил сонголт — хэзээ ч солигдохгүй) → `false`;
 * · төрөлгүй, эсвэл ӨӨР урсгалын төрөлтэй (шилжилтэд дагаж солигдоно) → `true`;
 * · аль хэдийн тэр шатны төрөлтэй: өмнөх мөр (ижил хүн) тугтай байсан бол `true` (өмнө нь автоматаар тавигдсан),
 *   эс бөгөөс `false` — админ төрлийг ӨМНӨ нь ил сонгосон.
 */
async function autoRoleFor(user: string, prevAuto: boolean): Promise<boolean> {
  try {
    if (roleForUser(user) === 'super') return false;
    const { roleOf } = await import('./permissions');
    const cur = roleOf(user);
    if (cur == null) return true;
    if (!FLOW_ROLES.has(cur)) return false;
    /* 2026-11-30: олон шаттай аккаунтын төрөл = эхний шатных (`grantFlowAccess`) */
    const first = stagesIn(load(), user.trim().toLowerCase())[0];
    if (!first || cur !== STAGE_ROLE[first]) return true;
    return prevAuto;
  } catch {
    return false;
  }
}

/**
 * Урсгалын эрхийг олгоно. 2026-11-30: аккаунт олон шатанд байж болох тул эрхийн төрөл = ЭХНИЙ шатных (`STAGE_ORDER`),
 * харагдац = БҮХ шатны загварын нэгдэл. `stage` нь локалд мөр байхгүй үеийн нөөц.
 */
async function grantFlowAccess(user: string, stage: Stage): Promise<boolean> {
  try {
    if (await isTombstoned(user)) return false;
    if (roleForUser(user) === 'super') return true;
    const { resolveBaseAccess, roleOf, setUser } = await import('./permissions');
    const mineSt = stagesIn(load(), user.trim().toLowerCase());
    const sts = mineSt.length ? mineSt : [stage];
    const role = STAGE_ROLE[sts[0]];
    const curRole = roleOf(user);
    const cur = resolveBaseAccess(user);
    const pureFlow = curRole == null || FLOW_ROLES.has(curRole);
    const tpl = roleAccess(role);
    const tplAll = sts.map((st) => roleAccess(STAGE_ROLE[st]).views);
    /* Урсгалын БУС төрөлтэй хүнд загвар НЭМЭХГҮЙ (урьдын дүрэм) — зөвхөн «Гүйцэтгэл» */
    const tplViews: ViewKey[] | 'all' = !pureFlow ? []
      : tplAll.some((v) => v === 'all') ? 'all' : [...new Set(tplAll.flatMap((v) => (v === 'all' ? [] : v)))];
    const views: ViewKey[] | 'all' = tplViews === 'all' || cur?.views === 'all'
      ? 'all'
      : [...new Set<ViewKey>([...(cur?.views ?? []), ...tplViews, 'guitsetgel'])];
    const docs = cur ? cur.docs : tpl.docs;
    // Урсгалын бус үүрэгтэй хүний ҮНДСЭН үүргийг нь хадгална (супер хэвээр)
    const keepRole = pureFlow ? role : curRole;
    return setUser(user, { views, docs }, keepRole);
  } catch {
    return false;
  }
}

/**
 * Урсгалын эрхийг БУЦААНА — томилгооноос хасагдсан хүнд.
 * · Устгагдсан (tombstone) аккаунт → ЮУ Ч ХИЙХГҮЙ.
 * · Хатуу УРСГАЛЫН үүрэгтэй хэрэглэгч → override-ыг арилгаж СУУРЬ эрх рүү нь буцаана.
 * · Хатуу урсгалын БУС үүрэгтэй (super/beginner/tolovlolt) → grant-тай тэгш хэмтэй:
 *   зөвхөн олгосныг (`guitsetgel`, суурьд нь байхгүй бол) хасна; админы бусад
 *   тохиргоо (нэмэлт харагдац, баримт) хэвээр. Үр дүн суурьтай ижил бол override
 *   хэрэггүй тул арилгана.
 * · Панелаас нэмсэн, зөвхөн урсгалын хүн → `guitsetgel` харагдацыг хасна
 *   (үлдсэн харагдац нь хэвээр — админ хүсвэл панелаас бүрмөсөн устгана).
 */
async function revokeFlowAccess(user: string, stage: Stage, autoRole = false): Promise<boolean> {
  const { resolveBaseAccess, roleOf, setUser, clearOverride } = await import('./permissions');
  const cur = resolveBaseAccess(user);
  if (!cur) return true;
  if (roleForUser(user) === 'super') return true;
  const base = roleForUser(user);
  if (base && FLOW_ROLES.has(base)) {
    return await clearOverride(user);
  }
  const curRole = roleOf(user);
  const keepBase: Role | null = base ?? (curRole && !FLOW_ROLES.has(curRole) ? curRole : null);
  const baseViews = keepBase ? roleAccess(keepBase).views : null;
  const keepGuits = baseViews === 'all' || (Array.isArray(baseViews) && baseViews.includes('guitsetgel'));
  const views = cur.views === 'all' || keepGuits ? cur.views : cur.views.filter((v) => v !== 'guitsetgel');
  const role = curRole === STAGE_ROLE[stage] && autoRole ? null : curRole;
  if (base) {
    const b = roleAccess(base);
    if (role === base && cur.docs === b.docs && viewsEqual(views, b.views)) {
      return await clearOverride(user);
    }
  }
  return await setUser(user, { views, docs: cur.docs }, role);
}

/**
 * «Сэргээх»-ийн ДАРАА томилгоотой хүний урсгалын эрхийг дахин олгоно (UserAdmin).
 */
export function regrantFlowAccess(user: string): Promise<boolean> {
  const u = user.trim().toLowerCase();
  if (!remoteSynced) return Promise.resolve(false);
  const st = stageOfUser(u);
  return st ? grantFlowAccess(u, st) : Promise.resolve(true);
}

/**
 * Аккаунтын ЭХНИЙ шат (`STAGE_ORDER`-оор; томилогдоогүй бол `null`). 2026-11-30: олон шаттай аккаунтад бүх шатыг
 * `stagesOfUser` өгнө — «томилогдсон уу» гэсэн шалгалтад энэ хангалттай.
 */
export function stageOfUser(user?: string | null): Stage | null {
  return stagesOfUser(user)[0] ?? null;
}

/** Аккаунтын БҮХ шат — `STAGE_ORDER`-ийн дарааллаар (2026-11-30) */
export function stagesOfUser(user?: string | null): Stage[] {
  if (!user) return [];
  return stagesIn(effective(), user.trim().toLowerCase());
}

/**
 * ХӨНДЛӨНГИЙН ХЯНАЛТ уу — ХАРНА, ШИЙДВЭРЛЭХГҮЙ (2026-09-09).
 * 2026-11-30: `stage` өгвөл тэр шатны мөрийн туг; өгөхгүй бол аккаунт АЛЬ Ч шатанд шийдвэрлэхгүй (бүх мөр нь тугтай) үед үнэн.
 */
export function isViewOnly(user?: string | null, stage?: Stage | null): boolean {
  if (!user) return false;
  const k = user.trim().toLowerCase();
  const rows = effective().filter((x) => x.user === k && (!stage || x.stage === stage));
  return rows.length > 0 && rows.every((x) => x.viewOnly === true);
}

/**
 * Тухайн ШАТАНД хэрэглэгчийн харах/бөглөх БАГЦУУД.
 *
 * Буцаах утга:
 *   · `null`   — ХЯЗГААРГҮЙ. Зөвхөн `ALL_BAGTS` («Бүх багц») ил томилсон үед.
 *   · `[]`     — ТОМИЛОГДООГҮЙ, эсвэл багц заагаагүй. Юу ч харахгүй.
 *   · `[...]`  — заасан багцууд.
 */
export function bagtsFor(user: string | null | undefined, stage: Stage): string[] | null {
  if (!user) return [];
  const key = user.trim().toLowerCase();
  const a = effective().find((x) => x.stage === stage && x.user === key);
  if (!a) return [];
  if (a.bagts.includes(ALL_BAGTS)) return null;
  return a.bagts;
}

/**
 * БҮХ ШАТ дундах нэгдсэн багцын хамрах хүрээ.
 */
export function bagtsScope(user: string | null | undefined): string[] | null {
  if (!user) return [];
  const out = new Set<string>();
  for (const st of STAGE_ORDER) {
    const b = bagtsFor(user, st);
    if (b === null) return null; // аль нэг шатанд «бүх багц» — хязгааргүй
    b.forEach((x) => out.add(x));
  }
  return [...out];
}

/** «Гүйцэтгэлийн хяналт» хуудасны шийдвэр — хэн, аль шатанд, аль багцад */
export type FlowStage = {
  /** Идэвхтэй шат (`null` = томилогдоогүй, урсгалын үүрэггүй) */
  stage: Stage | null;
  /** Зөвшөөрөх/буцаах эрхтэй юу */
  canReview: boolean;
  /** Шатыг гараар солих сонгогч нээлттэй юу (зөвхөн админ / дев) */
  canPick: boolean;
  /** Багцын хүрээ: `null` = хязгааргүй, `[]` = нэг ч багц */
  scope: string[] | null;
  viewAll?: boolean;
  /** Олон шатанд томилогдсон аккаунтын шатууд — хуудсанд зөвхөн эдгээрийн хооронд сонгоно (2026-11-30) */
  stages?: Stage[];
};

/**
 * ХЭРЭГЛЭГЧИЙН УРСГАЛЫН ШАТ — ГАНЦ ЭХ СУРВАЛЖ (2026-08-29).
 *
 * Дүрэм:
 *   1. `super` (эрхийн хүснэгтийн итгэмжлэгдсэн `role:'super'` мөр · кодын тестийн super — `roleForUser`) эсвэл нэвтрэлт
 *      унтраалттай дев орчин → сонгогчоор дурын шат, БҮХ багц (бусдын оронд шийдвэр гаргана). Анхдагч шат = өөрийн
 *      томилгоо (`stageOfUser`), үгүй бол инженер; өөрийгөө батлах дүрэм super-т үйлчлэхгүй (`hyanaltStore.authz`).
 *      2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах.
 *   2. Томилогдсон → тэр шат, тэр багцууд. Үүрэг нь юу ч байсан (beginner,
 *      tolovlolt, урсгалын үүрэг) — томилгоо ДАВАМГАЙЛНА.
 *   3. Томилогдоогүй → зөвхөн харна (fail-closed): урсгалын үүрэгтэй бол
 *      үүргийнхээ шатыг харуулна (толгойн нэр), багц `[]`.
 */
export function resolveFlowStage(
  user: string | null | undefined,
  role: Role | null,
  picked?: Stage | null,
  authOff = false,
): FlowStage {
  if (authOff || roleForUser(user) === 'super') {
    return { stage: picked ?? stageOfUser(user) ?? 'engineer', canReview: true, canPick: true, scope: null };
  }
  if (role === 'zahiral') {
    return { stage: picked ?? 'chief', canReview: false, canPick: false, scope: null, viewAll: true };
  }
  /* 2026-11-30: олон шаттай бол сонгосон шат (өөрийнх бол), эс бөгөөс эхнийх */
  const sts = stagesOfUser(user);
  if (sts.length) {
    const st = picked && sts.includes(picked) ? picked : sts[0];
    return {
      stage: st,
      canReview: !isViewOnly(user, st),
      canPick: false,
      scope: bagtsFor(user, st),
      ...(sts.length > 1 ? { stages: sts } : {}),
    };
  }
  const byRole = role ? ROLE_STAGE[role] ?? null : null;
  return { stage: byRole, canReview: false, canPick: false, scope: [] };
}

/** Өөрчлөлтөд захиалах — цэвэрлэх функц буцаана */
export function subscribeAcl(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    if (!remoteSynced) cache = null;
    fn();
  };
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}
