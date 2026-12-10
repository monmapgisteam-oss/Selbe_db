'use client';

/**
 * ХЭРЭГЛЭГЧИЙН ЭРХИЙН RUNTIME STORE.
 *
 * Суурь эрх нь `services.ts`-ийн хатуу тохиргоо (`ROLE_BY_USER` + `ROLE_ACCESS`).
 * Super admin панелаас хийсэн өөрчлөлт нь ArcGIS дээрх ХУВААЛЦСАН хүснэгтэд
 * (`permsRemote.ts`) хадгалагдаж, бүх хэрэглэгчид (өөр төхөөрөмжөөс ч) үйлчилнэ.
 *
 * Урсгал: нэвтрэнгүүт `initRemote` хүснэгтээс cache-д татна → sync `resolveAccess`
 * cache-аас уншина → засвар нь cache + `localStorage` + хүснэгт рүү бичнэ.
 * ArcGIS байхгүй/алдаа бол `localStorage` cache-аар offline ажиллана.
 */

import {
  ROLE_ACCESS,
  ROLE_BY_USER,
  VIEWS,
  roleForUser,
  isCodeSuper,
  BOOTSTRAP_SUPER,
  tableSuperUsers,
  _markTableSuper,
  _setTableSupers,
  type Role,
  type ViewKey,
} from './services';
import { capViewsOf, isWorkflowView, UNSAFE_KEY } from './caps';
import { LEGACY_VIEW_KEYS, NEW_ACCOUNT_ROLE, _typesMark, roleAccess } from './roleTypes';
import { currentUser, requireSuper, writeGuardsOn, _setWhoRoleReader } from './who';
import { AUTH } from './services';
import { t as tr } from './i18nCore';
import { _beginRemoteFetch, _newerThanSnapshot, _setAdminRoleReader, _touchSeq, isRootAdminName } from './scopedAcl';
import { _setRoleReader, stageOfUser } from './guitsetgelAcl';

/** Нэг хэрэглэгчийн эрх — харагдацууд ('all' = бүгд) ба ТЭЗҮ-БОНУ баримт */
export type Access = { views: ViewKey[] | 'all'; docs: boolean };

/* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах — тусдаа «эрх удирдлагын
   харагдац» (`ADMIN_VIEWS`, 2026-11-20) хэрэггүй болж хасагдсан: super нь `resolveBaseAccess`-ээс «бүх харагдац» авна */

/** Панелд харуулах нэг мөр — суурь эсвэл override хэрэглэгч */
export type UserPerm = {
  username: string;
  /** Суурь үүрэг (байвал) — зөвхөн лавлагаа/preset-д */
  role: Role | null;
  views: ViewKey[] | 'all';
  docs: boolean;
  /** localStorage-д override-той юу (суурь бус) */
  overridden: boolean;
};

const KEY = 'selbe-perms-v1';
const DIRTY_KEY = 'selbe-perms-dirty-v1';
const EVENT = 'selbe-perms-change';

type Entry = {
  views: ViewKey[] | 'all'; docs: boolean; role: Role | null; removed?: boolean;
  /** 2026-11-24: итгэмжлэгдээгүй super мөрийн орлох мөр (`permsRemote.RemoteRow.untrusted`) — самбарт л, нэвтрэлтгүй */
  untrusted?: boolean;
};
type Store = Record<string, Entry>;

/**
 * ArcGIS-д хүрч ЧАДААГҮЙ локал өөрчлөлтүүд: түлхүүр → зорьсон мөр
 * (`e`, `null` = мөрийг устгах гэсэн) + бичсэн хүн (`by`). localStorage-д
 * хадгалагдана — refresh даваад ч «Дахин синк»-ээр retry хийгдэнэ.
 */
type DirtyItem = { by: string; e: Entry | null; revive?: boolean };
type DirtyMap = Record<string, DirtyItem>;

/**
 * ЭНЭ СЕШНД (JS runtime) бичилт нь унаж dirty-д орсон түлхүүрүүд → зорьсон
 * утгын JSON.
 */
const mine = new Map<string, string>();
const ser = (e: Entry | null): string => JSON.stringify(e);

/**
 * НЭГ ТҮЛХҮҮРИЙН remote бичилтүүд ДАРААЛНА (2026-09-25, аудитын засвар).
 */
const chain = new Map<string, Promise<unknown>>();
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = chain.get(key) ?? Promise.resolve();
  const p = prev.then(fn, fn);
  const tail = p.then(() => undefined, () => undefined);
  chain.set(key, tail);
  void tail.then(() => { if (chain.get(key) === tail) chain.delete(key); });
  return p;
}

const touched = new Map<string, number>();
/** Дуусаагүй хэрэглэгчийн бичилтийн тоо (түлхүүрээр) — snapshot-оос ӨМНӨ эхэлсэн ч дуусаагүйг хамгаална */
const writing = new Map<string, number>();
function serialWrite<T>(key: string, fn: () => Promise<T>): Promise<T> {
  touched.set(key, _touchSeq());
  writing.set(key, (writing.get(key) ?? 0) + 1);
  const p = serial(key, fn);
  const done = (): void => {
    touched.set(key, _touchSeq());
    const n = (writing.get(key) ?? 1) - 1;
    if (n > 0) writing.set(key, n); else writing.delete(key);
  };
  void p.then(done, done);
  return p;
}

/** ЗӨВ харагдацын түлхүүрүүд — бүртгэлээс автоматаар */
const VALID_VIEWS = new Set<string>(VIEWS.map((v) => v.key));

/**
 * Хадгалагдсан views-ийг ЦЭВЭРЛЭНЭ — бүртгэлээс хасагдсан түлхүүр
 * (жиш. 2026-08-27-нд хасагдсан `bagts`, `monitor`) үлдсэн бол шүүнэ.
 */
/**
 * ХОЦРОГСДЫН ЗУРАГЛАЛ — устгагдсан харагдацын түлхүүрийг залгамжлагч руу.
 */
/* sheet → guitsetgel · tsogts → pkgProg · 2026-11-27: bagtsHamaaral → tuvshin6 («Багцын хамаарал» хуудас хасагдсан — холбоо
   «6 түвшний хуваарь» дээр). Зөвхөн ХАРАГДАЦ шилжинэ; засах эрх (`hamaaral`) автоматаар олгогдохгүй. Эх нь `roleTypes`
   (загварын шүүлт ч мөн хэрэглэнэ). */
const LEGACY_VIEW: Readonly<Record<string, ViewKey>> = LEGACY_VIEW_KEYS;

/**
 * Хуучин харагдацын түлхүүрийг (хадгалсан мөр · загвар · `?v=` холбоос) залгамжлагч руу; танигдахгүй бол хэвээр.
 */
export const canonicalViewKey = (k: string): string =>
  Object.hasOwn(LEGACY_VIEW, k) ? LEGACY_VIEW[k] : k;

const sanitizeViews = (v: ViewKey[] | 'all'): ViewKey[] | 'all' => {
  if (v === 'all') return 'all';
  if (!Array.isArray(v)) return [];
  const out: ViewKey[] = [];
  for (const k of v) {
    const m = canonicalViewKey(k as string) as ViewKey;
    if (VALID_VIEWS.has(m) && !out.includes(m)) out.push(m);
  }
  return out;
};

const VALID_ROLES = new Set<string>(Object.keys(ROLE_ACCESS));
const unknownRole = (raw: string | null): Role | null =>
  raw && raw.trim() && raw.length <= 32 && !VALID_ROLES.has(raw) && !UNSAFE_KEY.has(raw) ? (raw as Role) : null;
const sanitizeEntry = (e: Entry): Entry => ({
  ...e,
  views: sanitizeViews(e.views),
  role: e.role && VALID_ROLES.has(e.role) ? e.role : null,
});

/**
 * Санах ойн CACHE — sync унших цорын ганц эх сурвалж. Эхэндээ `localStorage`-оос
 * (offline/хурдан), нэвтэрсний дараа `initRemote()`-оор ArcGIS хүснэгтээс шинэчлэгдэнэ.
 */
let cache: Store = loadLocal();

/**
 * Энэ сешнд remote хүснэгт НЭГ Ч УДАА амжилттай уншигдсан уу.
 */
let remoteLoaded = false;

function loadLocal(): Store {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Store;
    const out: Store = {};
    for (const [k, e] of Object.entries(raw)) if (!UNSAFE_KEY.has(k)) out[k] = sanitizeEntry(e);
    return out;
  } catch {
    return {};
  }
}

function saveLocal(s: Store): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* хувийн горим / квот дүүрсэн — алсын эх сурвалж хэвээр */ }
}

function loadDirty(): DirtyMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(localStorage.getItem(DIRTY_KEY) || '{}') as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') return {};
    const out: DirtyMap = {};
    for (const [k, v] of Object.entries(raw)) {
      if (UNSAFE_KEY.has(k)) continue;
      const item = v && typeof v === 'object' && 'e' in v && 'by' in v
        ? (v as DirtyItem)
        : { by: '', e: (v ?? null) as Entry | null };
      out[k] = {
        by: typeof item.by === 'string' ? item.by : '',
        e: item.e ?? null,
        ...(item.revive === true ? { revive: true } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}

function saveDirty(d: DirtyMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DIRTY_KEY, JSON.stringify(d));
  } catch { /* хувийн горим / квот дүүрсэн */ }
}

/** Бичилтийн үр дүнг dirty-set-д тусгана (ok → цэвэрлэ, унав → тэмдэглэ) */
function trackWrite(key: string, intended: Entry | null, ok: boolean, revive = false): void {
  const d = loadDirty();
  if (ok) {
    mine.delete(key);
    if (!(key in d)) return;
    delete d[key];
  } else {
    d[key] = { by: currentUser() ?? '', e: intended, ...(revive ? { revive: true } : {}) };
    mine.set(key, ser(intended));
  }
  saveDirty(d);
  notify();
}

/** ArcGIS-т хүрээгүй өөрчлөлттэй түлхүүрүүд — UserAdmin-ы тэмдэгт */
export function dirtyKeys(): string[] {
  return Object.keys(loadDirty());
}

/**
 * ЭНЭ СЕШНД ҮҮСЭЭГҮЙ dirty мөрүүд (2026-09-25) — «Дахин синк» бичихээс өмнө
 * ИЛ баталгаажуулахад. `by` нь localStorage-оос — баталгаагүй лавлагаа.
 */
export function foreignDirty(): {
  key: string; by: string; role: Role | null;
  /** 2026-11-30 (аудит): ЮУГ бичих гэж буйг баталгаажуулах асуултад харуулна — `removed` = мөрийг хасах / устгах */
  removed: boolean; views: ViewKey[] | 'all'; docs: boolean;
}[] {
  return Object.entries(loadDirty())
    .filter(([k, v]) => mine.get(k) !== ser(v.e))
    .map(([key, v]) => {
      /* 2026-11-30 (хяналт): `e` нь хөтчийн хадгалалтаас ТҮҮХИЙГЭЭР ирдэг (`loadDirty` цэвэрлэдэггүй) — тарьсан / гэмтсэн мөр
         (`views` алга, `e` объект биш) асуултыг унагаж «Дахин илгээх» товчийг дуугүй болгодог байв. Харуулах утгыг энд цэвэрлэнэ;
         үүргийг шүүхгүй (тарьсан `super` · танигдаагүй үүрэг асуултад ИЛ харагдах ёстой). */
      const raw: unknown = v.e;
      const obj = raw && typeof raw === 'object' ? (raw as Partial<Entry>) : null;
      const live = raw != null && !obj?.removed;
      return {
        key, by: v.by, role: live && typeof obj?.role === 'string' ? obj.role : null,
        removed: !live, views: live ? sanitizeViews(obj?.views as ViewKey[] | 'all') : [], docs: live && obj?.docs === true,
      };
    });
}

function notify(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

function loadStore(): Store {
  return cache;
}

/** Кэшийн super мөрүүд (устгагдаагүй `role:'super'`) — `roles._setTableSupers`-д (2026-10-21) */
const supersIn = (s: Store): string[] =>
  Object.entries(s).filter(([, r]) => r && !r.removed && r.role === 'super').map(([u]) => u);

function saveStore(s: Store): void {
  cache = s;
  saveLocal(s);
  notify();
}

/**
 * SUPER эсэх — tombstone-д автдаггүй (доорх тайлбар).
 */
const isHardSuper = (username: string): boolean => roleForUser(username) === 'super';

/**
 * Нэвтэрсэн хэрэглэгч ЗӨВХӨН АНХНЫ АДМИНААР super (`roles.BOOTSTRAP_SUPER` — хүснэгт уншигдсан, super мөргүй) бол
 * түүний түлхүүр, үгүй бол `null` — `setUser`-ийн «өөрийн мөрөө эхэлж бич» дүрэмд (2026-10-21).
 */
const bootstrapOnlySuper = (): string | null => {
  const me = (currentUser() ?? '').trim().toLowerCase();
  if (!me || me !== BOOTSTRAP_SUPER.toLowerCase()) return null;
  const sup = tableSuperUsers();
  return sup && sup.length === 0 ? me : null;
};

/**
 * Dirty тэмдгийг арилгана — ЗӨВХӨН утга нь хэвээр (`want`) бол (хооронд нь шинэ бичилт орсон бол
 * тэр нь өөрөө тэмдэглэгдэнэ). 2026-10-09 (аудит №6): remote-д tombstone олдоход retry ба
 * `setUser` хоёулаа энэ замаар хаяна — `mine`-ээс ч хасна, эс бөгөөс `mineDirty` давхарлана.
 */
function dropDirty(key: string, want: string): void {
  const now = loadDirty();
  if (now[key] && ser(now[key].e) === want) {
    delete now[key];
    saveDirty(now);
  }
  if (mine.get(key) === want) mine.delete(key);
}

/**
 * DIRTY мөрүүдийг remote руу ДАХИН бичиж үзнэ.
 * Буцаана: энэ удаад АМЖИЛТТАЙ бичигдсэн түлхүүр → утга (cache-д тусгахад).
 *
 * @param onlyMine `true` бол ЗӨВХӨН энэ runtime-д үүссэн, өөрчлөгдөөгүй мөр
 *   (`mine`-ийн тайлбар) — автомат зам (`initRemote`). `false` — бүгд, зөвхөн
 *   админы ИЛ «Дахин синк»-ээс.
 */
async function retryDirtyOnce(onlyMine: boolean): Promise<Record<string, Entry | null>> {
  const done: Record<string, Entry | null> = {};
  const keys = Object.keys(loadDirty());
  if (!keys.length) return done;
  let m: typeof import('./permsRemote');
  try {
    m = await import('./permsRemote');
  } catch {
    return done; // модуль ачаалагдсангүй — бүгд dirty хэвээр
  }
  for (const key of keys) {
    await serial(key, async () => {
      const item = loadDirty()[key];
      if (!item) return; // хооронд нь амжилттай хадгалагдсан
      const want = ser(item.e);
      if (onlyMine && mine.get(key) !== want) return;
      const e = item.e;
      if (e && e.role === 'super' && !e.removed && mine.get(key) !== want) {
        dropDirty(key, want);
        console.warn(`[selbe] «${key}»: өмнөх сешний super олголтыг илгээсэнгүй — шаардлагатай бол самбараас дахин олгоно уу`);
        return;
      }
      const revive = item.revive === true && !e?.removed;
      let rawRole: string | null = null;
      if (!e?.removed && !revive && !isCodeSuper(key)) {
        let fresh: Awaited<ReturnType<typeof m.userRead>> = null;
        try { fresh = await m.userRead(key); } catch { fresh = null; }
        if (!fresh) return; // уншиж чадсангүй — dirty хэвээр, дараагийн retry
        rawRole = typeof fresh.row?.role === 'string' ? fresh.row.role : null;
        if (fresh.row?.removed) {
          dropDirty(key, want);
          done[key] = sanitizeEntry({ views: [], docs: false, role: null, removed: true });
          console.warn(`[selbe] «${key}» remote-д устгагдсан — хүлээгдэж буй локал засварыг хаяв (tombstone хэвээр)`);
          return;
        }
      }
      let ok = false;
      try {
        ok = e === null
          ? await m.remove(key)
          : await m.upsert({ username: key, role: e.role ?? (e.removed ? null : unknownRole(rawRole)), views: e.views, docs: e.docs, removed: e.removed });
      } catch {
        ok = false;
      }
      if (!ok) return;
      const now = loadDirty();
      if (now[key] && ser(now[key].e) === want) {
        delete now[key];
        saveDirty(now);
      }
      if (mine.get(key) === want) mine.delete(key);
      done[key] = e;
      _markTableSuper(key, !!e && e.role === 'super' && !e.removed);
    });
  }
  return done;
}

/** Remote руу бичигдсэн утгуудыг cache дээр тусгана (дараалалд бичилт хүлээж буйг алгасна) */
function applyDone(s: Store, done: Record<string, Entry | null>): void {
  for (const [k, e] of Object.entries(done)) {
    if (chain.has(k)) continue; // шинэ бичилт хүлээгдэж байна — локал утга нь илүү шинэ
    if (e === null) delete s[k];
    else s[k] = sanitizeEntry(e);
  }
}

/** ЭНЭ runtime-д үүссэн, одоо ч dirty мөрүүд — snapshot дээр давхарлана */
function mineDirty(): Record<string, Entry | null> {
  const out: Record<string, Entry | null> = {};
  for (const [k, v] of Object.entries(loadDirty())) {
    if (mine.get(k) === ser(v.e)) out[k] = v.e;
  }
  return out;
}

/**
 * Гараар «дахин синк» — UserAdmin-ы товчноос. Үлдсэн dirty тоог буцаана.
 * @param onlyMine `true` — админ өмнөх сешний мөрийг бичихийг ЗӨВШӨӨРӨӨГҮЙ үед
 */
export async function retryDirty(onlyMine = false): Promise<number> {
  /* 2026-11-30 (аудит): өмнөх сешний мөрийг ч бичдэг ИЛ зам — зөвхөн админ (урьд нь зөвхөн самбарын товч нуугдсан байв) */
  if (!onlyMine) requireSuper();
  const done = await retryDirtyOnce(onlyMine);
  if (Object.keys(done).length) {
    const s = { ...loadStore() };
    applyDone(s, done);
    cache = s;
    saveLocal(s);
  }
  notify();
  return Object.keys(loadDirty()).length;
}

/**
 * ArcGIS хүснэгтээс (`SYS_Selbe_Permissions/230`) эрхийг татаж cache-д хийнэ. Нэвтэрсний дараа дуудна.
 * ArcGIS байхгүй/алдаа бол `localStorage`-ийн cache хэвээр (offline) — гэхдээ super-ийн эх (`_setTableSupers`) тавигдахгүй
 * тул ХЭН Ч нэвтрэхгүй (fail-closed, `roles.ts`); `AuthGate` шалтгааныг (`permsRemote.remoteFetchError`) харуулна.
 *
 * 2026-11-05 (аудит №2): ХҮСНЭГТИЙГ ЭНЭ КОД ҮҮСГЭДЭГГҮЙ — урьд нь «super анх дуудахад автоматаар үүсгэнэ» гэж бичсэн ч
 * тийм зам байгаагүй. Хүснэгт алга бол админ Enterprise-д гараар үүсгэнэ (талбар: username · role · views · docs).
 *
 * Буцаана: remote амжилттай уншигдсан эсэх (админ панел offline тэмдэг харуулна).
 */
/**
 * @param canCreate ХЭРЭГЛЭГДЭХГҮЙ (түүхэн нэр — `trusted`-ийн анхдагч утга л); хүснэгт үүсгэхгүй
 * @param trusted  dirty-set-ийг дахин илгээж, давхарлах эрх (хатуу super-ийн сешн).
 */
export async function initRemote(canCreate: boolean, trusted: boolean = canCreate): Promise<boolean> {
  const fetched = _beginRemoteFetch();
  try {
    return await initRemoteInner(trusted);
  } finally {
    fetched();
  }
}

async function initRemoteInner(trusted: boolean): Promise<boolean> {
  const { fetchAll } = await import('./permsRemote');
  const typesMark = _typesMark();
  const remote = await fetchAll();
  if (!remote) return false; // ArcGIS алга — cache хэвээр
  malformedRows = remote.malformed ?? [];

  // 1) Унасан локал бичилтүүдийг эхлээд дахин тулгана — «локал үүрд ялна»
  //    биш, retry-then-clear: өөр админы засварыг мөнхөд дарахгүй.
  const done = trusted ? await retryDirtyOnce(true) : {};

  // 2) Remote snapshot + дөнгөж бичигдсэн + үлдсэн (энэ runtime-ийн) dirty давхарга
  const s: Store = {};
  for (const [k, r] of Object.entries(remote.perms)) {
    s[k] = sanitizeEntry({
      views: r.views, docs: r.docs, role: r.role, ...(r.removed ? { removed: true } : {}), ...(r.untrusted ? { untrusted: true } : {}),
    });
  }
  applyDone(s, done);
  const conf: Store = { ...s };
  const dirtyNow = trusted ? mineDirty() : {};
  if (trusted) {
    for (const [k, intended] of Object.entries(dirtyNow)) {
      if (intended === null) delete s[k];
      else s[k] = sanitizeEntry(intended);
    }
  }
  const keep = new Set<string>(writing.keys());
  for (const [k, t] of touched) if (_newerThanSnapshot(t)) keep.add(k);
  for (const k of keep) {
    const loc = cache[k];
    if (loc) s[k] = loc; else delete s[k];
  }
  cache = s;
  remoteLoaded = true;
  const prevSup = tableSuperUsers();
  const sup = new Set(supersIn(conf));
  for (const [k, intended] of Object.entries(dirtyNow)) {
    if (!intended || intended.role !== 'super' || intended.removed) sup.delete(k);
  }
  if (prevSup) {
    /* явж буй / snapshot-ын дараах түлхүүр — `setUser` · retry-гийн тавьсан тэмдгийг хадгална */
    const prev = new Set(prevSup);
    for (const k of keep) { if (prev.has(k)) sup.add(k); else sup.delete(k); }
  }
  _setTableSupers(sup);
  saveLocal(s);

  // 3) Урсгалын томилгоо → guitsetgelAcl (динамик — SSR/гогцооноос сэргийлнэ)
  try {
    const acl = await import('./guitsetgelAcl');
    acl._syncRemoteAssigns(remote.flow);
  } catch (e) {
    console.error('[selbe] урсгалын томилгооны синк амжилтгүй:', e);
  }

  // 4) Нэмэлт эрхүүд (`__cap__:`) → caps.ts
  try {
    const caps = await import('./caps');
    caps._syncRemoteCaps(remote.caps, trusted);
  } catch (e) {
    console.error('[selbe] нэмэлт эрхийн (caps) синк амжилтгүй:', e);
  }

  // 5) 2026-10-23: Чанарын (QAQC) хуваарилалт (`__qaqc__:`) ХАСАГДСАН — «Чанар (QAQC)» системээс устсан.

  // 6) Хуваарийн хуваарилалт (`__huvaari__:`) → huvaariAcl.ts
  try {
    const hv = await import('./huvaariAcl');
    hv._syncRemoteHuvaari(remote.huvaari);
  } catch (e) {
    console.error('[selbe] хуваарийн хуваарилалтын синк амжилтгүй:', e);
  }

  // 7) Инженерийн төлөвлөсөн обьёмын хуваарилалт (`__obyem__:`) → obyemAcl.ts
  try {
    const ob = await import('./obyemAcl');
    ob._syncRemoteObyem(remote.obyem);
  } catch (e) {
    console.error('[selbe] обьёмын хуваарилалтын синк амжилтгүй:', e);
  }

  // 8) Чанарын баримтын хуваарилалт (`__chanar__:`) → chanarAcl.ts
  try {
    const ch = await import('./chanarAcl');
    ch._syncRemoteChanar(remote.chanar ?? []);
  } catch (e) {
    console.error('[selbe] чанарын баримтын хуваарилалтын синк амжилтгүй:', e);
  }

  // 9) Нэмэлт ажлын хуваарилалт (`__ajil__:`) → ajilAcl.ts
  try {
    const aj = await import('./ajilAcl');
    aj._syncRemoteAjil(remote.ajil ?? []);
  } catch (e) {
    console.error('[selbe] нэмэлт ажлын хуваарилалтын синк амжилтгүй:', e);
  }

  // 10) Дэд бүтцийн засварын хуваарилалт (`__butets__:`) → butetsAcl.ts
  try {
    const bt = await import('./butetsAcl');
    bt._syncRemoteButets(remote.butets ?? []);
  } catch (e) {
    console.error('[selbe] дэд бүтцийн засварын хуваарилалтын синк амжилтгүй:', e);
  }

  // 11) ХАБЭА харах багцын хуваарилалт (`__habea__:`) → habeaAcl.ts
  try {
    const hb = await import('./habeaAcl');
    hb._syncRemoteHabea(remote.habea ?? []);
  } catch (e) {
    console.error('[selbe] ХАБЭА харах хуваарилалтын синк амжилтгүй:', e);
  }

  // 11) Эрхийн төрлийн загвар (`__type__:`) → roleTypes.ts (2026-09-25)
  try {
    const rt = await import('./roleTypes');
    rt._syncRemoteTypes(remote.types ?? [], typesMark);
  } catch (e) {
    console.error('[selbe] эрхийн төрлийн загварын синк амжилтгүй:', e);
  }

  // 11б) 2026-10-26: «Хуваарь харах» хүрээний уншигч (`_setHuvaariViewReader`) — модуль ачаалагдахдаа бүртгэнэ.
  //      ACL-ууд (6–10) ба загвар (11) синклэгдсэний ДАРАА — эс бөгөөс хоосон хүрээгээр «Хуваарь» хаалттай үлдэнэ (fail-closed).
  try {
    await import('./huvaariView');
  } catch (e) {
    console.error('[selbe] хуваарь харах хүрээний модуль ачаалагдсангүй:', e);
  }

  notify();
  return true;
}

/** Энэ сешнд remote эрх амжилттай уншигдсан уу — админ панелийн offline тэмдэг */
export const remoteReady = (): boolean => remoteLoaded;

/**
 * ЭРХИЙН ХҮСНЭГТИЙН ЗАДЛАГДААГҮЙ МӨРҮҮД (2026-10-19, аудит) — сүүлийн амжилттай `initRemote`-ийн.
 */
let malformedRows: import('./permsRemote').MalformedRow[] = [];
export const remoteMalformed = (): readonly import('./permsRemote').MalformedRow[] => malformedRows;

export function _markRemoteLoaded(v = true): void {
  remoteLoaded = v;
}

/** Хатуу тохиргооноос суурь эрх — override байхгүй хэрэглэгчид */
function baseline(username: string): Access | null {
  const role = roleForUser(username);
  if (!role) return null;
  const a = roleAccess(role);
  return { views: a.views, docs: a.docs };
}

/**
 * НЭВТРЭХ ЭРХ (admission) — хэрэглэгч порталд орж чадах уу.
 */
export function hasAccess(username?: string | null): boolean {
  if (!username) return false;
  if (isHardSuper(username)) return true;
  /* Энгийн объектын түлхүүр: `constructor` · `__proto__` нэр удамшсан утгаар эрх авах ёсгүй */
  const store = loadStore();
  const uKey = username.trim().toLowerCase();
  const ov = Object.hasOwn(store, uKey) ? store[uKey] : undefined;
  /* 2026-11-24 (засвар): итгэмжлэгдээгүй super мөрийн орлох мөр нэвтрэлт өгөхгүй — бүртгэлгүй гишүүн баримтын сан авдаг байв */
  if (ov?.removed || ov?.untrusted) return false;
  if (roleForUser(username)) return true;
  return remoteLoaded && !!ov;
}

const VIEW_ORDER = new Map<string, number>(VIEWS.map((v, i) => [v.key, i]));

/**
 * ХУВААРИЛАЛТААР БАТАЛГААЖСАН УРСГАЛТАЙ ХАРАГДАЦУУД (2026-10-01, «хэрэглэгч: бүгдийг зас»).
 *   · засах эрхийн гэр харагдац (`CAP_HOST_VIEW` ∩ `WORKFLOW_VIEWS`) — эрх нь хуваарилалтаас
 *   · урсгалын шатанд томилогдсон (`stageOfUser`, «Зөвхөн харна» ч) → «Гүйцэтгэл»
 */
/**
 * «ХУВААРЬ ХАРАХ» УНШИГЧ (2026-10-26) — `huvaariView.ts` ачаалагдахдаа бүртгэнэ (`_setRoleReader`-ийн загвар).
 */
let hvViewReader: ((user: string) => boolean) | null = null;
export function _setHuvaariViewReader(f: (user: string) => boolean): void { hvViewReader = f; }

export function workflowViewsOf(username?: string | null): ViewKey[] {
  if (!username) return [];
  const out = new Set<ViewKey>(capViewsOf(username).filter(isWorkflowView));
  if (stageOfUser(username)) out.add('guitsetgel');
  if (roleOf(username) === 'zahiral') out.add('guitsetgel');
  if (hvViewReader?.(username)) out.add('huvaari');
  return [...out];
}

/**
 * Нэвтэрсэн хэрэглэгчийн эцсийн эрх: override байвал түүнийг, эс бөгөөс хатуу
 * суурийг. Аль нь ч байхгүй бол `null` (нэвтрэх эрхгүй).
 */
export function resolveAccess(username?: string | null): Access | null {
  const a = resolveAccessRaw(username);
  if (!a || a.views === 'all') return a;
  const add = autoViewsFor(a.views);
  if (!add.length) return a;
  return { ...a, views: [...a.views, ...add].sort((x, y) => (VIEW_ORDER.get(x) ?? 0) - (VIEW_ORDER.get(y) ?? 0)) };
}

/**
 * АВТОМАТААР НЭЭГДДЭГ ХАРАГДАЦ — аль харагдац алинаас (эх → автомат). НЭГ газар: ажиллах үе (`resolveAccess`) ба эрхийн хоёр
 * самбар («Хэрэглэгчдийн эрх удирдах» · «Шинэ эрх») бүгд `autoViewsFor`-оор бодно (2026-11-27 — урьд самбарууд зөвхөн
 * «Хяналтын хугацаа»-г тооцож, «Төлбөрийн акт (IPC)»-г «хаалттай» гэж харуулдаг байв).
 *
 * `open` — автомат нэмэлтээс ӨМНӨ нээлттэй харагдацууд (шууд · засах эрхийн гэр харагдац `CAP_HOST_VIEW` · урсгалын шат).
 * Буцаах нь — нэмэгдэх (одоо нээлттэй бишээс) харагдацууд.
 *   · «Гүйцэтгэл» хардаг хэн ч «Хяналтын хугацаа»-г харна — тусад нь эрх олгох шаардлагагүй
 *   · 2026-11-23: «Санхүүжилт» хоёр цэс болсон — урьд түүнийг хардаг хүн «Төлбөрийн акт (IPC)»-г ч харна. «Санхүүжилт» нь
 *     засах эрхээр (finEdit · finRow · ttbSwitch) нээгдсэн ч мөн адил (2026-11-27: ажиллах үеийн дүрэм хэвээр)
 */
export function autoViewsFor(open: readonly ViewKey[]): ViewKey[] {
  const add: ViewKey[] = [];
  if (open.includes('guitsetgel') && !open.includes('hyanaltHugatsaa')) add.push('hyanaltHugatsaa');
  if (open.includes('finance') && !open.includes('ipc')) add.push('ipc');
  return add;
}

function resolveAccessRaw(username?: string | null): Access | null {
  const base = resolveBaseAccess(username);
  if (!base || !username) return base;
  /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах — «бүх харагдац» */
  if (isHardSuper(username)) return { views: 'all', docs: true };
  const stored: ViewKey[] = base.views === 'all' ? VIEWS.map((v) => v.key) : base.views;
  const set = new Set<ViewKey>(stored.filter((v) => !isWorkflowView(v)));
  for (const v of capViewsOf(username)) set.add(v);
  for (const v of workflowViewsOf(username)) set.add(v);
  const views = [...set].sort((a, b) => (VIEW_ORDER.get(a) ?? 999) - (VIEW_ORDER.get(b) ?? 999));
  return { ...base, views };
}

/**
 * СУУРЬ эрх — нэмэлт эрхийн (`CAP_HOST_VIEW`) харагдацгүйгээр.
 */
export function resolveBaseAccess(username?: string | null): Access | null {
  if (!username) return null;
  const ov = loadStore()[username.trim().toLowerCase()];
  // Устгагдсан аккаунт — эрх өгөхгүй. Хатуу super халдашгүй.
  if (ov?.removed || ov?.untrusted) return isHardSuper(username) ? baseline(username) : null;
  /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах — хүснэгтийн ба кодын
     super хоёулаа суурь «бүгд» (`roleAccess('super')`); хадгалсан мөрийн харагдац super-т үл тооцогдоно */
  if (isHardSuper(username)) return baseline(username);
  if (ov && remoteLoaded) return { views: ov.views, docs: ov.docs };
  const base = baseline(username);
  if (!ov || !base) return base;
  const views: Access['views'] = ov.views === 'all'
    ? base.views
    : base.views === 'all' ? ov.views : base.views.filter((v) => (ov.views as ViewKey[]).includes(v));
  return { views, docs: base.docs && ov.docs };
}

/**
 * ХЭРЭГЛЭГЧИЙН ИДЭВХТЭЙ ҮҮРЭГ — override-ын role, эс бөгөөс хатуу тохиргоо.
 */
export function roleOf(username?: string | null): Role | null {
  if (!username) return null;
  if (isHardSuper(username)) return 'super';
  const ov = loadStore()[username.trim().toLowerCase()];
  if (ov?.removed) return null;
  return (remoteLoaded ? ov?.role : null) ?? roleForUser(username);
}
_setRoleReader(roleOf);
_setWhoRoleReader(roleOf);
_setAdminRoleReader(roleOf);

/** Панелийн жагсаалт — хатуу тохиргооны бүх хэрэглэгч + override-той шинэ хэрэглэгч */
export function listUsers(): UserPerm[] {
  const store = loadStore();
  const rows = new Map<string, UserPerm>();

  // 1) Хатуу тохиргооны хэрэглэгчид
  for (const [uname, role] of Object.entries(ROLE_BY_USER)) {
    const a = roleAccess(role);
    rows.set(uname.toLowerCase(), {
      username: uname,
      role,
      views: a.views,
      docs: a.docs,
      overridden: false,
    });
  }
  // 2) Override — суурийг дарж бичих, шинэ хэрэглэгч нэмэх; устгагдсан нь нуугдана
  //    (халдашгүй super-ээс бусад нь — түүнд tombstone үйлчлэхгүй тул суурь нь үлдэнэ)
  for (const [uname, ov] of Object.entries(store)) {
    if (ov.removed) {
      if (!isHardSuper(uname)) rows.delete(uname.toLowerCase());
      continue;
    }
    if (isCodeSuper(uname)) continue;
    if (roleForUser(uname) === 'super') {
      /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах — «бүгд» */
      rows.set(uname.toLowerCase(), { username: uname, role: 'super', views: 'all', docs: true, overridden: false });
      continue;
    }
    const existing = rows.get(uname.toLowerCase());
    rows.set(uname.toLowerCase(), {
      username: existing?.username ?? uname,
      role: ov.role ?? existing?.role ?? null,
      views: ov.views,
      docs: ov.docs,
      overridden: true,
    });
  }
  const boot = BOOTSTRAP_SUPER.toLowerCase();
  if (!rows.has(boot) && roleForUser(boot) === 'super') {
    const a = roleAccess('super');
    rows.set(boot, { username: boot, role: 'super', views: a.views, docs: a.docs, overridden: false });
  }
  return [...rows.values()].sort((a, b) => a.username.localeCompare(b.username));
}

/** УСТГАГДСАН аккаунтууд — панелийн «Буцаах» жагсаалтад (халдашгүй super орохгүй) */
export function listRemoved(): string[] {
  return Object.entries(loadStore())
    .filter(([k, v]) => v.removed && !isHardSuper(k))
    .map(([k]) => k)
    .sort();
}

/**
 * Аккаунтыг УСТГАХ — tombstone бичнэ (жагсаалтаас нуугдаж, нэвтрэлт нь татгалзагдана; «Буцаах»-аар
 * сэргээгдэнэ — `restoreUser`). 2026-10-23: панелаас нэмсэн ба хүснэгтийн super-т ч tombstone (доорх).
 * · Кодын (тестийн) SUPER — ТАТГАЛЗАНА; өөрийн super-ийг өөрөө устгахгүй.
 */
/**
 * АДМИНЫ МӨРИЙГ ЗӨВХӨН ҮНДСЭН АДМИН БИЧНЭ (2026-11-23, засвар). Админы мөр «итгэмжлэгдсэн админ сүүлд бичсэн» бол л хүчинтэй
 * (`permsRemote.trustedSupers`). Үндсэн биш админ ӨӨРИЙН мөрөө хадгалбал сүүлд зассан хүн нь өөрөө болж итгэмжлэлээ алддаг,
 * хоёр админ бие биеийн мөрийг засвал хоёулаа алддаг байв — тэдний хадгалсан бусад хүний мөр ч хүчингүй болж, хүмүүс нэвтэрч
 * чадахгүй болно. Иймээс админ болгох · админы мөр засах · админаас хасахыг зөвхөн үндсэн админ хийнэ; бусад админ энгийн
 * хэрэглэгчдийн эрхийг урьдын адил удирдана.
 * 2026-11-23: зөвхөн уншихад экспортлов — «Шинэ эрх» самбар админы мөрийг үндсэн бус админд зөвхөн харуулна.
 */
export const isRootAdmin = isRootAdminName;
/**
 * 2026-12-10 (хэрэглэгч: «нэг л төрлийн админ — системийн бүх зүйлийг хийж чаддаг»): админ болгох · админы мөр засах · админаас
 * хасахыг АЛЬ Ч АДМИН хийнэ (2026-11-23-аас 2026-12-10 хүртэл зөвхөн кодонд бүртгэлтэй админ). Итгэмжлэл гинжээр дамжина
 * (`permsRemote.trustRules`): кодын админ → түүний томилсон админ → тэдний томилсон админ.
 * Үлдсэн хамгаалалт (систем админгүй үлдэхээс):
 *   · кодонд бүртгэлтэй админы (`BOOTSTRAP_SUPER`) мөрийг зөвхөн өөрөө нь бичнэ;
 *   · админ өөрийн админ эрхийн улбаа болсон админыг хасахгүй (`restampBefore` → `adminSurvivesWithout`).
 */
function requireAdminRowWrite(username: string, _nextRole: Role | null): void {
  if (!writeGuardsOn() || typeof window === 'undefined' || !AUTH.appId) return;
  if (isRootAdmin(username) && !isRootAdmin(currentUser())) {
    throw new Error(tr('Кодонд бүртгэлтэй админы ({0}) эрхийг зөвхөн өөрөө нь засна.', BOOTSTRAP_SUPER));
  }
}
const guardsActive = (): boolean => writeGuardsOn() && typeof window !== 'undefined' && !!AUTH.appId;
/**
 * Админ эрхээ алдахын өмнө түүний хадгалсан мөрүүдийг одоогийн (үндсэн) админы нэрээр дахин хадгална — `restampRowsOf`.
 * 2026-11-24 (засвар): алдааг залгидаг байв — дахин хадгалалт унасан ч хасалт үргэлжилж, тэр админы бичсэн хүмүүс эрхээ чимээгүй
 * алддаг байв. Одоо унавал (`null` эсвэл алдаа) шиднэ — хасалт/устгал юу ч бичихгүй зогсоно.
 */
const restampBefore = (username: string): Promise<void> => {
  if (!(writeGuardsOn() && typeof window !== 'undefined' && AUTH.appId)) return Promise.resolve();
  const fail = (): never => {
    throw new Error(tr('«{0}»-ийн хадгалсан эрхийн мөрүүдийг дахин баталгаажуулж чадсангүй — админ эрхийг нь хасаагүй, юу ч бичигдээгүй. Дахин оролдоно уу.', username));
  };
  /* 2026-12-10: хасах гэж буй админаас миний админ эрх улбаатай бол (тэр намайг томилсон, эсвэл намайг томилсон хүнийг томилсон)
     хасалтын дараа миний бичсэн мөрүүд хүчингүй болно — тиймээс хасахгүй, юу ч бичихгүй. */
  const me = currentUser() ?? '';
  return import('./permsRemote').then(async (m) => {
    const keeps = await m.adminSurvivesWithout(me, username);
    if (keeps == null) fail();
    if (keeps === false) {
      throw new Error(tr('«{0}»-ийг админаас хасах боломжгүй — таны админ эрх түүнээс улбаатай. Өөр админаар хасуулна уу.', username));
    }
    const n = await m.restampRowsOf(username);
    if (n == null) fail();
  }, fail);
};

export function removeUser(username: string): Promise<boolean> {
  requireSuper();
  requireAdminRowWrite(username, null);
  if (roleOf(username) === 'super' && !isCodeSuper(username)) return restampBefore(username).then(() => removeUserNow(username));
  return removeUserNow(username);
}
function removeUserNow(username: string): Promise<boolean> {
  if (isCodeSuper(username)) return Promise.resolve(false);
  const key = username.trim().toLowerCase();
  const role = roleForUser(username);
  if (role === 'super' && key === (currentUser() ?? '').trim().toLowerCase()) return Promise.resolve(false);
  const prevRole = roleOf(username);
  const keepRole: Role | null = prevRole && prevRole !== 'super' ? prevRole : null;
  const entry: Entry = { views: [], docs: false, role: keepRole, removed: true };
  const store = { ...loadStore() };
  store[key] = entry;
  saveStore(store);
  _markTableSuper(key, false);
  return serialWrite(key, () => import('./permsRemote')
    .then((m) => m.upsert({ username, role: keepRole, views: [], docs: false, removed: true }))
    .catch(() => false)
    .then((ok) => { trackWrite(key, entry, ok); return ok; }));
}

/**
 * УСТГАГДСАН АККАУНТЫГ СЭРГЭЭХ — «Устгагдсан аккаунтууд / Буцаах» (2026-10-23).
 * · Кодын суурьтай (`ROLE_BY_USER`, зөвхөн тест) — tombstone-ыг арилгана (`clearOverride(revive)`), суурь эрх буцна.
 * · Бусад (панелаас нэмсэн · хуучин хүснэгтийн super) — tombstone-ын оронд ЖИРИЙН мөр бичнэ: tombstone-д хадгалсан
 *   төрөл (байхгүй бол шинэ аккаунтын төрөл `NEW_ACCOUNT_ROLE`) ба тэр төрлийн загварын (урсгалгүй) харагдац.
 */
export async function restoreUser(username: string): Promise<boolean> {
  const key = username.trim().toLowerCase();
  if (!key || isCodeSuper(key)) return false;
  const tomb = loadStore()[key];
  if (Object.hasOwn(ROLE_BY_USER, key)) return clearOverride(username, { revive: true });
  const kept = tomb?.removed && tomb.role && tomb.role !== 'super' && VALID_ROLES.has(tomb.role) ? tomb.role : null;
  const role: Role = kept ?? NEW_ACCOUNT_ROLE;
  const a = roleAccess(role);
  const views: ViewKey[] = (a.views === 'all' ? VIEWS.map((v) => v.key) : a.views).filter((v) => !isWorkflowView(v));
  return setUser(username, { views, docs: a.docs }, role, undefined, { revive: true });
}

/**
 * Хэрэглэгчийн эрхийг хадгалах (override) — cache + localStorage + ArcGIS хүснэгт.
 */
export function setUser(
  username: string, access: Access, role: Role | null = null, baseOf?: UserBase,
  opts: { revive?: boolean; restamped?: boolean } = {},
): Promise<boolean> {
  requireSuper();
  requireAdminRowWrite(username, role);
  const key = username.trim().toLowerCase();
  if (isCodeSuper(username)) return Promise.resolve(true);
  /* 2026-12-10: админ хэвээр үлдэх мөрийг (super → super) кодын бус админ ДАХИН БИЧИХГҮЙ — админ бүх харагдац, бүх эрхтэй тул
     мөрийн агуулга өөрчлөгдөхгүй, харин сүүлд зассан хүн солигдвол итгэмжлэлийн гинж тасарч болно (өөрийн мөр · харилцан засвар). */
  if (role === 'super' && roleOf(username) === 'super' && guardsActive() && !isRootAdmin(currentUser())) return Promise.resolve(true);
  /* Админаас хасах — түүний хадгалсан мөрүүдийг эхлээд дахин хадгална (эс бөгөөс тэдгээр хүчингүй болно) */
  if (role !== 'super' && roleOf(username) === 'super' && !opts.restamped) {
    return restampBefore(username).then(() => setUser(username, access, role, baseOf, { ...opts, restamped: true }));
  }
  const boot = role === 'super' ? bootstrapOnlySuper() : null;
  if (boot && boot !== key) {
    /* Анхны админ өөрийн мөрийг эхэлж бичнэ. 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац — суурь нь «бүгд» */
    const own = resolveBaseAccess(boot) ?? roleAccess('super');
    return setUser(boot, { views: own.views, docs: own.docs }, 'super')
      .then((own) => (own ? setUser(username, access, role, baseOf, opts) : false));
  }
  const entry: Entry = { views: sanitizeViews(access.views), docs: access.docs, role };
  const prev = loadStore()[key];
  const bl = baseline(username);
  const base: Entry | null = baseOf
    ? { views: sanitizeViews(baseOf.views), docs: baseOf.docs, role: baseOf.role }
    : prev ?? (bl ? { views: bl.views, docs: bl.docs, role: roleForUser(username) } : null);
  const store = { ...loadStore() };
  store[key] = entry;
  saveStore(store);
  if (role !== 'super') _markTableSuper(key, false);
  return serialWrite(key, async () => {
    let out = entry;
    let ok = false;
    let revive = opts.revive === true;
    /* remote мөрийн ТҮҮХИЙ үүрэг (шүүгээгүй) — доорх `unknownRole` */
    let rawRole: string | null = null;
    try {
      const m = await import('./permsRemote');
      const wasDirty = key in loadDirty();
      revive = opts.revive === true || loadDirty()[key]?.revive === true;
      const hard = isCodeSuper(username);
      if (!wasDirty || !hard) {
        const fresh = await m.userRead(username);
        if (!fresh) { trackWrite(key, entry, false, revive); return false; }
        rawRole = typeof fresh.row?.role === 'string' ? fresh.row.role : null;
        const fr = fresh.row
          ? sanitizeEntry({
            views: fresh.row.views, docs: fresh.row.docs, role: fresh.row.role,
            ...(fresh.row.removed ? { removed: true } : {}),
          })
          : null;
        if (fr?.removed && !base?.removed && !hard && !revive) {
          dropDirty(key, ser(loadDirty()[key]?.e ?? null));
          const s = { ...loadStore() };
          s[key] = fr;
          saveStore(s);
          _markTableSuper(key, false);
          return false;
        }
        if (!wasDirty) out = mergeUserDelta(base, entry, fr);
        /* Нөгөө админы өөрчлөлтийг локал кэшид ч тусгана — дараагийн засвар түүн дээрээс */
        if (ser(out) !== ser(entry)) {
          const s = { ...loadStore() };
          s[key] = out;
          saveStore(s);
        }
      }
      ok = await m.upsert({ username, role: out.role ?? unknownRole(rawRole), views: out.views, docs: out.docs });
    } catch {
      ok = false;
    }
    if (ok) _markTableSuper(key, out.role === 'super');
    trackWrite(key, out, ok, revive);
    return ok;
  });
}

/** `setUser`-ийн ялгаа бодох суурь — ноорог үүсэх агшны харагдац · баримт · үүрэг */
export type UserBase = { views: ViewKey[] | 'all'; docs: boolean; role: Role | null };

/**
 * ХЭРЭГЛЭГЧИЙН МӨРИЙН ӨӨРЧЛӨЛТИЙГ ШИНЭ УТГА ДЭЭР ДАВХАРЛАНА — цэвэр (2026-10-05).
 * `base` → `next` нь ЭНЭ админы өөрчлөлт; `fresh` нь remote-оос дөнгөж уншсан мөр (`null` = алга).
 *   · Харагдац: `next − base` = нээсэн, `base − next` = хаасан → `fresh` дээр. Гурвын аль нэг нь
 *     `'all'` бол ялгаа тодорхойгүй — `next`-ийг бүтнээр нь (урьдын зан).
 *   · Баримт (`docs`) ба үүрэг (`role`): энэ админ ӨӨРЧИЛСӨН бол `next`-ийнх, үгүй бол `fresh`-ийнх.
 *   · `fresh` алга, эсвэл суурь мэдэгдэхгүй (`base === null`, шинэ аккаунт) бол `next`.
 */
export function mergeUserDelta(base: UserBase | null, next: UserBase, fresh: UserBase | null): UserBase {
  if (!fresh || !base) return next;
  let views: ViewKey[] | 'all' = next.views;
  if (next.views !== 'all' && base.views !== 'all' && fresh.views !== 'all') {
    const b = new Set<ViewKey>(base.views);
    const n = new Set<ViewKey>(next.views);
    const out = fresh.views.filter((v) => !(b.has(v) && !n.has(v)));
    for (const v of next.views) if (!b.has(v) && !out.includes(v)) out.push(v);
    views = out;
  }
  return {
    views,
    docs: base.docs === next.docs ? fresh.docs : next.docs,
    role: base.role === next.role ? fresh.role : next.role,
  };
}

/**
 * Override-ыг устгах — cache + localStorage + ArcGIS хүснэгтээс. Үр дүн: setUser-тэй адил.
 */
export function clearOverride(username: string, opts: { revive?: boolean } = {}): Promise<boolean> {
  requireSuper();
  requireAdminRowWrite(username, null);
  const key = username.trim().toLowerCase();
  const revive = opts.revive === true;
  return serialWrite(key, async () => {
    let ok = false;
    try {
      const m = await import('./permsRemote');
      if (!revive && !isCodeSuper(key)) {
        const fresh = await m.userRead(username);
        if (!fresh) {
          if (!loadStore()[key]?.removed) { const s0 = { ...loadStore() }; delete s0[key]; saveStore(s0); _markTableSuper(key, false); }
          trackWrite(key, null, false);
          return false;
        }
        if (fresh.row?.removed) {
          dropDirty(key, ser(loadDirty()[key]?.e ?? null));
          const s = { ...loadStore() };
          s[key] = sanitizeEntry({ views: [], docs: false, role: null, removed: true });
          saveStore(s);
          _markTableSuper(key, false);
          return false;
        }
      }
      ok = await m.remove(username);
    } catch {
      ok = false;
    }
    if (ok) {
      const store = { ...loadStore() };
      delete store[key];
      saveStore(store);
      _markTableSuper(key, false);
    }
    trackWrite(key, null, ok, revive);
    return ok;
  });
}

function narrowOnly(cur: Store, loc: Store): Store {
  const out: Store = { ...cur };
  for (const [k, l] of Object.entries(loc)) {
    const c = cur[k];
    if (!c) continue; // шинэ мөр — нэмэхгүй (remote-оос л)
    if (l.removed) {
      if (k === (currentUser() ?? '').toLowerCase()) out[k] = l;
      continue;
    }
    if (c.removed) continue; // локал нь tombstone-ыг арилгах гэсэн — үл тооцно
    const views: Entry['views'] = l.views === 'all'
      ? c.views
      : c.views === 'all' ? l.views : c.views.filter((v) => (l.views as ViewKey[]).includes(v));
    out[k] = { views, docs: c.docs && l.docs, role: c.role, ...(c.untrusted ? { untrusted: true } : {}) };
  }
  return out;
}

/** Өөр табын өөрчлөлтийн дараах remote дахин уншилт — 30 сек-д ДЭЭД ТАЛ нь нэг (табууд хооронд ping-pong-гүй) */
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let lastRefresh = 0;
function scheduleRemoteRefresh(): void {
  if (refreshTimer) return;
  const wait = Math.max(2_000, lastRefresh + 30_000 - Date.now());
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    lastRefresh = Date.now();
    const u = currentUser();
    initRemote(false, !!u && isHardSuper(u)).catch(() => { /* дараагийн poll дахин уншина */ });
  }, wait);
}

/** localStorage/өөр таб дахь өөрчлөлтөд захиалах — цэвэрлэх функц буцаана */
export function subscribe(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== DIRTY_KEY) return;
    if (!remoteLoaded) {
      cache = loadLocal();
    } else {
      const loc = loadLocal();
      if (JSON.stringify(loc) !== JSON.stringify(cache)) {
        cache = narrowOnly(cache, loc);
        scheduleRemoteRefresh();
      }
    }
    fn();
  };
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}
