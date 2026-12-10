'use client';

/**
 * ХЭРЭГЛЭГЧИЙН ЭРХ — ArcGIS ДЭЭРХ ХУВААЛЦСАН ХАДГАЛАЛТ.
 *
 * Эрхийн override-ыг байгууллагын ArcGIS дээрх нэг hosted хүснэгтэд хадгална.
 * Ингэснээр super admin ямар ч төхөөрөмжөөс өөрчилсөн эрх бүх хэрэглэгчид
 * (өөр газраас нэвтэрсэн ч) үйлчилнэ — `localStorage` шиг нэг browser-т хязгаарлагдахгүй.
 */

import { requireSuper } from './who';
import { SYS_PERMS } from '@/lib/services/env';
import { installEntInterceptor } from '@/lib/entInterceptor';
import { AUTH, BOOTSTRAP_SUPER, ROLE_BY_USER, type Role, type ViewKey } from './services';
import { arcgisPost } from '@/lib/query';
import { t as tr } from '@/lib/i18nCore';
import type { Grant } from './scopedAcl';
import { UNSAFE_KEY } from './caps';
import { logAudit, tableName } from './auditLog';

export type RemoteRow = {
  username: string;
  role: Role | null;
  views: ViewKey[] | 'all';
  docs: boolean;
  /**
   * Устгагдсан аккаунтын тэмдэглэгээ — `views` талбарт `removed` гэсэн
   * (JSON биш) шууд утгаар хадгална: хуучин хувилбарын parser JSON.parse-д
   * унаад fail-closed `views: []` болгодог тул хуучин клиент дээр ч эрсдэлгүй.
   */
  removed?: boolean;
  /** 2026-11-24: итгэмжлэгдээгүй super мөрийн оронд үлдээсэн эрхгүй мөр — самбарт л харагдана, нэвтрэлт өгөхгүй */
  untrusted?: boolean;
};

/**
 * Урсгалын нэг томилгоо — permsRemote нь `Stage` төрлөөс санаатай ХАРААТ БУС
 * (энд зөвхөн тээвэрлэнэ, утгыг нь `guitsetgelAcl` шалгана).
 */
export type FlowRow = {
  user: string; stage: string; bagts: string[];
  /** ХАРНА, ШИЙДВЭРЛЭХГҮЙ — хуучин мөрд `undefined` = жирийн томилгоо */
  viewOnly?: boolean;
  autoRole?: boolean;
};

/**
 * НЭМЭЛТ ЭРХИЙН нэг мөр — `__cap__:` угтвартай.
 */
export type CapRow = { user: string; caps: string[] };


/**
 * ХУВААРИЙН хуваарилалтын нэг мөр — `__huvaari__:` угтвартай.
 */
/**
 * ХУВААРИЛАЛТЫН `views` НҮДНИЙ JSON — гурван үүрэгтэй систем (Хуваарь · Обьём ·
 * Чанарын баримт) ижил хэлбэрээр бичдэг.
 */
type ViewsJson = { roles?: string[]; bagts?: string[]; grants?: Grant[] };

export type HuvaariRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

/**
 * ИНЖЕНЕРИЙН ТӨЛӨВЛӨСӨН ОБЬЁМЫН хуваарилалтын нэг мөр — `__obyem__:` угтвартай.
 */
export type ObyemRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

/**
 * НЭМЭЛТ АЖЛЫН хуваарилалтын нэг мөр — `__ajil__:` угтвартай.
 */
/**
 * ДЭД БҮТЦИЙН ЗАСВАРЫН хуваарилалтын нэг мөр — `__butets__:` угтвартай.
 */
export type ButetsRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

/** ХАБЭА харах багцын хуваарилалтын нэг мөр — `__habea__:` угтвартай (2026-11-04) */
export type HabeaRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

export type AjilRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

/**
 * ЧАНАРЫН БАРИМТЫН хуваарилалтын нэг мөр — `__chanar__:` угтвартай.
 */
export type ChanarRow = {
  user: string;
  roles: string[];
  bagts: string[];
  grants?: Grant[];
};

/** Урсгалын томилгооны мөрийн `username` угтвар — эрхийн мөрөөс ялгана */
const FLOW_PREFIX = '__flow__:';
/**
 * УРСГАЛЫН МӨРИЙН ШАТНЫ ТУСГААРЛАГЧ (2026-11-30, хэрэглэгч: «нэг аккаунтыг бүх шатанд тохируулах»). Нэг аккаунт олон шатанд
 * томилогдох тул мөр бүр нэг (аккаунт, шат) хос: `__flow__:<нэр>#<шат>`. ArcGIS-ийн нэрэнд `#` орохгүй тул андуурагдахгүй.
 * Хуучин `__flow__:<нэр>` (шатгүй) мөр уншигдсаар байна — тэр аккаунтыг дараагийн засвар шинэ хэлбэрт шилжүүлнэ.
 */
const FLOW_STAGE_SEP = '#';
const flowKey = (user: string, stage?: string): string =>
  FLOW_PREFIX + user.trim().toLowerCase() + (stage ? FLOW_STAGE_SEP + stage : '');
/** Урсгалын мөрийн угтваргүй хэсгийг (нэр[#шат]) задлана */
const splitFlowKey = (rest: string): { user: string; stage: string | null } => {
  const i = rest.indexOf(FLOW_STAGE_SEP);
  return i < 0 ? { user: rest.trim(), stage: null } : { user: rest.slice(0, i).trim(), stage: rest.slice(i + 1).trim() };
};
/** Нэмэлт эрхийн мөрийн `username` угтвар — эрх ба урсгалын мөрөөс ялгана */
const CAP_PREFIX = '__cap__:';
/** Чанарын (QAQC) багцын хуваарилалтын мөрийн угтвар — урсгалынхаас ялгана */
const QAQC_PREFIX = '__qaqc__:';
/** Хуваарийн хуваарилалтын мөрийн угтвар — чанарынхаас ялгана */
const HUVAARI_PREFIX = '__huvaari__:';
/** Инженерийн төлөвлөсөн обьёмын хуваарилалтын угтвар — хуваариныхаас ялгана */
const OBYEM_PREFIX = '__obyem__:';
/** Чанарын баримтын хуваарилалтын угтвар — QAQC-ийнхаас ялгана */
const CHANAR_PREFIX = '__chanar__:';
/** Нэмэлт ажлын хуваарилалтын угтвар — обьёмынхоос ялгана */
const AJIL_PREFIX = '__ajil__:';
/** Дэд бүтцийн засварын багцын хуваарилалтын угтвар — нэмэлт ажлынхаас ялгана */
const BUTETS_PREFIX = '__butets__:';
const HABEA_PREFIX = '__habea__:';
/**
 * ЭРХИЙН ТӨРЛИЙН ЗАГВАРЫН угтвар (2026-09-25) — `__type__:injener` г.м.
 */
const TYPE_PREFIX = '__type__:';
/**
 * СИСТЕМИЙН мөрийн угтвар — одоо ганц хэрэглээ: `__sys__:docgroups` (баримтын сангийн бүлэг).
 * 2026-11-23 (засвар): энд байхгүй болсон боломжийг тайлбарласан хуучин үг байв. Хүснэгтэд үлдсэн өөр `__sys__:` мөр
 * (ж: хуучин `__sys__:maintenance`) ямар ч үйлчлэлгүй — `fetchAll` бүх `__sys__:` мөрийг алгасна.
 */
const SYS_PREFIX = '__sys__:';
/** `username`-ийн БҮХ угтвар — зайтай түлхүүр таних (`isSpacedKey`) ба хэрэглэгчийн мөр таних (`isUserKey`) нэг жагсаалтаас */
const KEY_PREFIXES = [SYS_PREFIX, TYPE_PREFIX, AJIL_PREFIX, BUTETS_PREFIX, HABEA_PREFIX, CHANAR_PREFIX, OBYEM_PREFIX, HUVAARI_PREFIX, QAQC_PREFIX, CAP_PREFIX, FLOW_PREFIX];

/**
 * ЗАЙТАЙ ТҮЛХҮҮР ( 2026-10-19, `MalformedRow.space`) — нэрийн захад эсвэл угтварын ДАРАА зай.
 * Цэвэр функц (`permissions.check` шалгана). Том/жижиг үсэг хамаарахгүй (`LOWER` олно).
 */
export function isSpacedKey(raw: string): boolean {
  const lu = raw.trim().toLowerCase();
  if (raw.toLowerCase() !== lu) return true;
  const pre = KEY_PREFIXES.find((p) => lu.startsWith(p));
  return pre != null && lu.slice(pre.length) !== lu.slice(pre.length).trim();
}

/** Эрхийн төрлийн нэг загвар — `tpl` нь задлаагүй JSON (`roleTypes.cleanTpl` шүүнэ) */
export type TypeRow = { role: string; tpl: unknown };

/**
 * ЗАДЛАГДААГҮЙ (АЛГАССАН) МӨР — 2026-10-19 (аудит). `key` нь хүснэгтийн `username` ЯГ хэвээр (админ хайж олно).
 *   · `json`  — `views` JSON биш / хүлээгдсэн хэлбэр биш
 *   · `stage` — урсгалын мөрөнд шат алга
 *   · `user`  — угтварын дараа нэр хоосон эсвэл аюултай нэр (`__proto__` г.м.)
 */
export type MalformedRow = { key: string; reason: 'json' | 'stage' | 'user' | 'space' | 'untrusted'; oid?: number };

const restBase = () => `${AUTH.portalUrl.replace(/\/+$/, '')}/sharing/rest`;

/** Хатуу тохиргооны super админууд — хүснэгтийн ЖИНХЭНЭ эзэн эдний нэг байх ёстой */
const SUPER_OWNERS = new Set(
  Object.entries(ROLE_BY_USER).filter(([, r]) => r === 'super').map(([u]) => u),
);
let tablePublic = false;
/** Эрхийн хүснэгт нийтэд нээлттэй эсэх — UserAdmin-ы анхааруулга */
export const permsTablePublic = (): boolean => tablePublic;

let tableOrgEditable = false;
/** Эрхийн хүснэгт байгууллагад засагдахаар нээлттэй эсэх (Enterprise) — UserAdmin-ы анхааруулга */
export const permsTableOrgEditable = (): boolean => tableOrgEditable;
let editorFieldAbsent = false;
/** Хүснэгтийн мөрүүдэд `last_edited_user` огт ирээгүй эсэх — `trustedSupers` super мөрийг шалгаж чадахгүй (UserAdmin-ы анхааруулга) */
export const permsEditorFieldAbsent = (): boolean => editorFieldAbsent;
export const noEditorField = (rows: readonly { last_edited_user?: string | null }[]): boolean =>
  rows.length > 0 && rows.every((r) => r.last_edited_user === undefined);
let exposureProbed = false;
type LayerMetaLite = { capabilities?: unknown; serviceItemId?: unknown };
async function probeEntExposure(layerUrl: string): Promise<void> {
  if (exposureProbed) return;
  exposureProbed = true;
  try {
    const meta = await arcgisPost<LayerMetaLite>(layerUrl, {}, { token: 'org' });
    const caps = String(meta.capabilities ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const editable = ['editing', 'create', 'update', 'delete'].some((c) => caps.includes(c));
    let itemId = typeof meta.serviceItemId === 'string' ? meta.serviceItemId : '';
    if (!itemId) {
      const svc = await arcgisPost<LayerMetaLite>(layerUrl.replace(/\/\d+\/?$/, ''), {}, { token: 'org' });
      itemId = typeof svc.serviceItemId === 'string' ? svc.serviceItemId : '';
    }
    if (!itemId) return;
    /* Порталын item — анхдагч `token: 'always'`: портал хост руу хэрэглэгчийн токен явна */
    const item = await arcgisPost<{ access?: unknown }>(`${restBase()}/content/items/${encodeURIComponent(itemId)}`, {});
    const access = String(item.access ?? '').toLowerCase();
    tablePublic = access === 'public';
    tableOrgEditable = editable && (access === 'org' || access === 'public');
  } catch {
    /* шалгаж чадсангүй — анхааруулгагүй (дээрх) */
  }
}

/**
 * Хүснэгтийн URL — тогтмол `SYS_PERMS/230`. ҮҮСГЭДЭГГҮЙ (2026-11-05, аудит №2: хуучин тайлбар «эс бөгөөс үүсгэх» худал байв).
 */
async function tableUrl(): Promise<string> {
  const url = `${SYS_PERMS}/230`;
  if (typeof document !== 'undefined') void probeEntExposure(url);
  return url;
}

/** `fetchAll`-ын сүүлийн уншилтын АЛДАА (амжилттай бол `null`) — `AuthGate` «эрхийн жагсаалт уншигдсангүй»-д шалтгаан болгож харуулна */
let lastFetchError: string | null = null;
export const remoteFetchError = (): string | null => lastFetchError;

type FeatureLayerMod = typeof import('@arcgis/core/layers/FeatureLayer').default;
type FeatureLayerInst = InstanceType<FeatureLayerMod>;
async function layer(url: string): Promise<FeatureLayerInst> {
  await installEntInterceptor();
  const { default: FeatureLayer } = (await import('@arcgis/core/layers/FeatureLayer')) as { default: FeatureLayerMod };
  return new FeatureLayer({ url });
}

type RawAttrs = { objectid?: number; username?: string; role?: string; views?: string; docs?: number; last_edited_user?: string | null };

/**
 * ИТГЭМЖЛЭГДСЭН SUPER-УУД. `last_edited_user`-ийг сервер өөрөө тавьдаг тул хуурамчлагдахгүй: super мөрийг итгэмжлэгдсэн
 * хүн (анхны админ, эсвэл гинжээр итгэмжлэгдсэн super) сүүлд бичсэн бол л хүчинтэй. Хүснэгт байгууллагад засагдахаар нээлттэй
 * үед ч өөртөө `role:'super'` бичсэн мөр эрх өгөхгүй. Талбар огт ирээгүй (`undefined`) мөрт итгэхгүй (2026-12-09, 02-11).
 */
export function trustedSupers(rows: readonly { user: string; editor?: string | null }[], roots: readonly string[]): Set<string> {
  const lc = (s: string) => s.trim().toLowerCase();
  const chain = new Set(roots.map(lc));
  const out = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of rows) {
      const u = lc(r.user);
      if (out.has(u)) continue;
      /* 2026-12-09 (02-11): талбар огт ирээгүй (`undefined`) мөр итгэгдэхгүй — `trustRules.rootWritten`-тэй нэг дүрэм */
      if (r.editor != null && chain.has(lc(r.editor))) {
        out.add(u);
        chain.add(u);
        grew = true;
      }
    }
  }
  return out;
}

/** Хэрэглэгчийн ЭРХИЙН мөрийн түлхүүр үү (угтваргүй · зайгүй · аюулгүй нэр) — `fetchAll`-ийн «Эрхийн мөр» салаанд хүрдэг мөр */
function isUserKey(raw: string): boolean {
  const lu = raw.trim().toLowerCase();
  return !!lu && !isSpacedKey(raw) && !KEY_PREFIXES.some((p) => lu.startsWith(p)) && !UNSAFE_KEY.has(lu);
}

/**
 * МӨРИЙН ИТГЭМЖЛЭЛИЙН ДҮРЭМ — НЭГ ЭХ (2026-11-23, засвар). Урьд нь энэ тооцоо зөвхөн `fetchAll` дотор байсан тул бичихийн өмнөх
 * шинэ уншигчид (`userRead` · `capRead` · `scopedRead` · `flowRead`) мөрийг ШАЛГАЛТГҮЙ буцааж, админы хадгалалт админ биш хүний
 * тарьсан мөрийг нэгтгээд өөрийн нэрээр «хүчинтэй» болгодог байв. Одоо `fetchAll` ба уншигчид энэ нэг функцийг дуудна.
 *
 * ЗӨВХӨН АДМИНЫ БИЧСЭН МӨР ХҮЧИНТЭЙ (2026-11-20; 2026-12-09-нд админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын
 * оронд батлах эрхтэй болсон ч энэ итгэмжлэлийн дүрэм ХЭВЭЭР — super мөр зөвхөн үндсэн админ бичсэн бол хүчинтэй). Энэ хүснэгтэд админ
 * биш хүн ч бичдэг (баримтын сангийн бүлэг — `docsGroups` эрхтэй хүн) тул хүснэгт өөрөө засагдахаар нээлттэй. Урьд нь
 * (2026-11-19) зөвхөн ЭЗЭН НЬ ӨӨРӨӨ бичсэн мөр хэрэгсэгдэхгүй байсан — нэг энгийн хэрэглэгч НӨГӨӨДӨД нь эрх бичиж чаддаг байв.
 * Дүрэм: хэрэглэгчийн · нэмэлт эрхийн · урсгалын · багцын хуваарилалтын · эрхийн төрлийн мөр (устгалын тэмдэг ч) нь
 * `last_edited_user` = итгэмжлэгдсэн super (анхны админ · кодын админ · үндсэн админы томилсон super) үед л хүчинтэй.
 * 2026-11-24: super мөр ба админы аккаунтын мөрийг зөвхөн үндсэн админ бичнэ (гинжгүй). Хязгаар: админы ганц мөрийг
 * REST-ээр шууд `role` өөрчилбөл «админ байсан» гэдгийг мөрөөс таних боломжгүй — үндсэн админы мөр л үргэлж хамгаалагдана.
 * `last_edited_user`-ийг сервер тавьдаг тул хуурамчлагдахгүй. Талбар ирээгүй / хоосон бол: энгийн мөрд итгэнэ; super мөр ба админы
 * аккаунтын мөрд итгэхгүй (2026-12-09, 02-11).
 * Анхаар: дараа нь админ эрхээ хасуулсан хүний бичсэн мөр мөн хүчингүй болно — одоогийн админ дахин хадгалтал (`malformed` 'untrusted').
 *
 * @param rows хүснэгтийн мөрүүд — дор хаяж БҮХ `role = 'super'` мөр орсон байх ёстой (гинжийг тэднээс бодно)
 */
function trustRules(rows: readonly RawAttrs[]): {
  /** Мөрийг итгэмжлэгдсэн админ бичсэн үү (бичсэн хүн тодорхойгүй бол — итгэнэ) — super БИШ мөр ба устгалын тэмдэгт */
  adminWritten: (a: RawAttrs) => boolean;
  /** Идэвхтэй `super` мөр: ЯГ ЭНЭ мөрийг үндсэн админ бичсэн үү (талбар огт ирээгүй бол — итгэнэ) */
  superRowOk: (a: RawAttrs) => boolean;
  /** Мөрийн төрлөөс хамаарч дээрх хоёрын тохирохыг нь */
  rowOk: (a: RawAttrs) => boolean;
  /** Итгэмжлэгдсэн админууд (үндсэн · кодын админ + үндсэн админы бичсэн super мөрийн эзэд), жижиг үсгээр */
  admins: ReadonlySet<string>;
} {
  const lc = (s: string) => s.trim().toLowerCase();
  const roots = new Set([BOOTSTRAP_SUPER, ...SUPER_OWNERS].map(lc));
  const activeSuper = (r: RawAttrs) => r.role === 'super' && r.views !== 'removed';
  /* 2026-11-24 (засвар): гинж хасагдав — үндсэн бус админ REST-ээр шинэ админ үүсгэж, үндсэн админыг хасаж чаддаг байв.
     super мөр ба АДМИНЫ аккаунтын бүх мөр (эрх · `__cap__:` · `__flow__:` · багцын хуваарилалт) зөвхөн үндсэн админ бичсэн бол хүчинтэй. */
  /* 2026-12-09 (02-11): засварлагчийн бүртгэл (`last_edited_user`) хүснэгтэд унтарсан бол super мөр ба админы аккаунтын мөрд
     ИТГЭХГҮЙ — хэн бичсэнийг мэдэхгүй тул REST-ээр админ үүсгэх боломжтой байв. Админ нь зөвхөн кодын админууд (`roots`) үлдэнэ;
     энгийн хэрэглэгчийн эрхийн мөр урьдын адил (портал бүхэлдээ хаагдахгүй), самбар анхааруулга хэвээр. */
  const rootWritten = (a: RawAttrs): boolean =>
    a.last_edited_user != null && roots.has(lc(String(a.last_edited_user)));
  /* 2026-12-10 (хэрэглэгч: «нэг л төрлийн админ — системийн бүх зүйлийг хийж чаддаг»): гинж СЭРГЭВ — админ бүр админ томилно.
     Итгэмжлэгдсэн админ = кодын админ + итгэмжлэгдсэн админы бичсэн идэвхтэй super мөрийн эзэн (давталтаар, `trustedSupers`).
     Кодын админы ТУХАЙ мөрийг (устгалын тэмдэг ч) зөвхөн кодын админ бичсэн бол хүчинтэй — систем админгүй үлдэхгүй. */
  const admins = new Set<string>(roots);
  for (const u of trustedSupers(
    rows.filter((r) => activeSuper(r) && r.username && isUserKey(String(r.username)))
      .map((r) => ({ user: String(r.username), editor: r.last_edited_user })),
    [...roots],
  )) admins.add(u);
  const adminEdited = (a: RawAttrs): boolean =>
    a.last_edited_user != null && admins.has(lc(String(a.last_edited_user)));
  /** Мөр хэний тухай вэ — угтваргүй нэр; `__type__:` · `__sys__:` хэрэглэгчийнх биш (`null`) */
  const targetOf = (a: RawAttrs): string | null => {
    const lu = lc(String(a.username ?? ''));
    if (lu.startsWith(TYPE_PREFIX) || lu.startsWith(SYS_PREFIX)) return null;
    const pre = KEY_PREFIXES.find((p) => lu.startsWith(p));
    if (pre === FLOW_PREFIX) return splitFlowKey(lu.slice(pre.length)).user;
    return pre ? lu.slice(pre.length).trim() : lu;
  };
  const adminWritten = (a: RawAttrs): boolean => {
    const t = targetOf(a);
    if (t && roots.has(t)) return rootWritten(a);
    if (t && admins.has(t)) return adminEdited(a);
    const e = typeof a.last_edited_user === 'string' ? lc(a.last_edited_user) : '';
    return e === '' || admins.has(e);
  };
  const superRowOk = (a: RawAttrs): boolean =>
    (roots.has(lc(String(a.username ?? ''))) ? rootWritten(a) : adminEdited(a));
  return { adminWritten, superRowOk, rowOk: (a) => (activeSuper(a) ? superRowOk(a) : adminWritten(a)), admins };
}

/**
 * БҮХ мөрийг хуудаслаж татна.
 */
async function queryAllRows(fl: FeatureLayerInst, where: string): Promise<RawAttrs[]> {
  const out: RawAttrs[] = [];
  for (let offset = 0; ; ) {
    const res = await fl.queryFeatures({
      where, outFields: ['*'], returnGeometry: false,
      orderByFields: ['objectid ASC'], start: offset, num: 2000,
    });
    out.push(...res.features.map((f) => f.attributes as RawAttrs));
    if (!res.exceededTransferLimit || res.features.length === 0) break;
    offset += res.features.length;
  }
  return out;
}

/**
 * Бүх мөрийг татаж, ЭРХ ба УРСГАЛЫН томилгоо болгон ялгана.
 */
export async function fetchAll(): Promise<{
  perms: Record<string, RemoteRow>; flow: FlowRow[]; caps: CapRow[];
  huvaari: HuvaariRow[]; obyem: ObyemRow[]; chanar: ChanarRow[]; ajil: AjilRow[];
  butets: ButetsRow[]; habea: HabeaRow[]; types: TypeRow[];
  malformed: MalformedRow[];
} | null> {
  try {
    const url = await tableUrl();
    if (!url) return null;
    const fl = await layer(url);
    const rows = await queryAllRows(fl, '1=1');
    editorFieldAbsent = noEditorField(rows);
    const perms: Record<string, RemoteRow> = {};
    /** Түлхүүр `нэр#шат` — нэг аккаунт олон шатанд (2026-11-30) */
    const flowBy = new Map<string, FlowRow>();
    /** Хуучин (шатгүй түлхүүртэй) мөрөөс ирсэн түлхүүрүүд — шинэ хэлбэрийн мөр тэднийг дарна */
    const legacyFlow = new Set<string>();
    const legacyOf = new Map<string, string>();
    const capsBy = new Map<string, CapRow>();
    const huvaariBy = new Map<string, HuvaariRow>();
    const obyemBy = new Map<string, ObyemRow>();
    const chanarBy = new Map<string, ChanarRow>();
    const ajilBy = new Map<string, AjilRow>();
    const butetsBy = new Map<string, ButetsRow>();
    const habeaBy = new Map<string, HabeaRow>();
    const typesBy = new Map<string, TypeRow>();
    const malformed: MalformedRow[] = [];
    /** Итгэмжлэгдээгүй super мөр — тэр хүнд ӨӨР хүчинтэй мөр байхгүй бол л эрхгүй (хоосон) мөр болгоно */
    const neutral = new Map<string, RemoteRow>();
    /** Одоо уншиж буй мөрийн OBJECTID — цэвэрлэгээний товчинд (2026-10-19) */
    let curOid: number | undefined;
    const bad = (key: string, reason: MalformedRow['reason']) => {
      malformed.push({ key, reason, ...(typeof curOid === 'number' ? { oid: curOid } : {}) });
    };
    /** Угтвартай мөр бол угтваргүй нэр (trim · жижиг үсэг), үгүй бол `null` */
    const strip = (lu: string, prefix: string): string | null =>
      (lu.startsWith(prefix) ? lu.slice(prefix.length).trim() : null);
    /** Үүрэгтэй/үүрэггүй багцын хуваарилалтын мөр — `{roles, bagts, grants}` */
    const scoped = (d: ViewsJson, user: string) => ({
      user,
      roles: Array.isArray(d.roles) ? d.roles : [],
      bagts: Array.isArray(d.bagts) ? d.bagts : [],
      ...(Array.isArray(d.grants) ? { grants: d.grants } : {}),
    });
    const SCOPED: [string, Map<string, AjilRow | ButetsRow | HabeaRow | ChanarRow | ObyemRow | HuvaariRow>][] = [
      [AJIL_PREFIX, ajilBy], [BUTETS_PREFIX, butetsBy], [HABEA_PREFIX, habeaBy], [CHANAR_PREFIX, chanarBy], [OBYEM_PREFIX, obyemBy], [HUVAARI_PREFIX, huvaariBy],
    ];
    /* Итгэмжлэлийн дүрэм — `trustRules` (нэг эх; бичихийн өмнөх уншигчид ч мөн түүнийг дуудна) */
    const trust = trustRules(rows);
    let cur: RawAttrs = {};
    /** Энэ мөрийг итгэмжлэгдсэн админ бичсэн үү (бичсэн хүн тодорхойгүй бол — итгэнэ) */
    const adminWritten = (): boolean => trust.adminWritten(cur);

    rowLoop: for (const a of rows) {
      if (!a.username) continue;
      const raw = String(a.username);
      const lu = raw.trim().toLowerCase();
      if (!lu) continue;
      curOid = typeof a.objectid === 'number' ? a.objectid : undefined;
      if (isSpacedKey(raw)) { bad(raw, 'space'); continue; }
      cur = a;

      /* ── Системийн мөр (`__sys__:docgroups` — `docGroupsRead` тусад нь уншина; өөр `__sys__:` мөр үйлчлэлгүй — алгасна) ── */
      if (strip(lu, SYS_PREFIX) != null) continue;

      /* ── Эрхийн төрлийн загварын мөр (2026-09-25) ── */
      const role = strip(lu, TYPE_PREFIX);
      if (role != null) {
        if (!adminWritten()) { bad(raw, 'untrusted'); continue; }
        try {
          const d = JSON.parse(a.views || '{}') as unknown;
          if (!d || typeof d !== 'object') bad(raw, 'json');
          typesBy.set(role, { role, tpl: d && typeof d === 'object' ? d : null });
        } catch { bad(raw, 'json'); typesBy.set(role, { role, tpl: null }); }
        continue;
      }

      /* ── Багцын хуваарилалтын мөрүүд (нэмэлт ажил · дэд бүтэц · чанарын баримт · обьём · хуваарь) ── */
      for (const [prefix, map] of SCOPED) {
        const user = strip(lu, prefix);
        if (user == null) continue;
        if (!user || UNSAFE_KEY.has(user)) { bad(raw, 'user'); continue rowLoop; }
        if (!adminWritten()) { bad(raw, 'untrusted'); continue rowLoop; }
        try {
          const d = JSON.parse(a.views || '{}') as ViewsJson;
          if (!d || typeof d !== 'object') { bad(raw, 'json'); continue rowLoop; }
          map.set(user, scoped(d, user));
        } catch { bad(raw, 'json'); /* эвдэрсэн мөр — алгасна (хуваарилалтгүйтэй ижил, fail-closed) */ }
        continue rowLoop;
      }

      if (strip(lu, QAQC_PREFIX) != null) continue;

      /* ── Нэмэлт эрхийн мөр ── */
      const cUser = strip(lu, CAP_PREFIX);
      if (cUser != null) {
        if (!cUser || UNSAFE_KEY.has(cUser)) { bad(raw, 'user'); continue; }
        if (!adminWritten()) { bad(raw, 'untrusted'); continue; }
        try {
          const d = JSON.parse(a.views || '[]') as unknown;
          if (Array.isArray(d)) capsBy.set(cUser, { user: cUser, caps: d as string[] });
          else bad(raw, 'json');
        } catch { bad(raw, 'json'); /* эвдэрсэн мөр — алгасна (эрхгүйтэй ижил, fail-closed) */ }
        continue;
      }

      /* ── Урсгалын томилгооны мөр ── */
      const fRest = strip(lu, FLOW_PREFIX);
      if (fRest != null) {
        const { user: fUser, stage: keyStage } = splitFlowKey(fRest);
        if (!fUser || UNSAFE_KEY.has(fUser)) { bad(raw, 'user'); continue; }
        if (!adminWritten()) { bad(raw, 'untrusted'); continue; }
        try {
          const d = JSON.parse(a.views || '{}') as {
            stage?: string; bagts?: string[]; viewOnly?: boolean; autoRole?: boolean;
          };
          /* Шинэ хэлбэр: түлхүүрийн шат = JSON-ы шат; хуучин (шатгүй түлхүүр) — шинэ мөр байхгүй үед л */
          if (d && typeof d === 'object' && d.stage && (keyStage === null || keyStage === d.stage)) {
            const fk = `${fUser}${FLOW_STAGE_SEP}${d.stage}`;
            if (keyStage === null) {
              if (flowBy.has(fk) && !legacyFlow.has(fk)) continue;
              /* Хуучин хэлбэрт нэг аккаунт = нэг мөр байсан — давхардвал сүүлийнх (их OID) ялна */
              const prev = legacyOf.get(fUser);
              if (prev && legacyFlow.has(prev)) { flowBy.delete(prev); legacyFlow.delete(prev); }
              legacyOf.set(fUser, fk);
              legacyFlow.add(fk);
            } else legacyFlow.delete(fk);
            flowBy.set(fk, {
              user: fUser,
              stage: d.stage,
              bagts: Array.isArray(d.bagts) ? d.bagts : [],
              ...(d.viewOnly === true ? { viewOnly: true as const } : {}),
              ...(d.autoRole === true ? { autoRole: true as const } : {}),
            });
          } else bad(raw, 'stage');
        } catch { bad(raw, 'json'); /* эвдэрсэн мөр — алгасна (томилгоо байхгүйтэй ижил, fail-closed) */ }
        continue;
      }

      /* ── Эрхийн мөр ── */
      // Устгагдсан аккаунт — `views` талбарт `removed` шууд утга (JSON биш)
      const removed = a.views === 'removed';
      let views: ViewKey[] | 'all' = [];
      if (!removed) {
        try {
          const v = a.views ? JSON.parse(a.views) : [];
          views = v === 'all' ? 'all' : Array.isArray(v) ? (v as ViewKey[]) : [];
          if (v !== 'all' && !Array.isArray(v)) bad(raw, 'json');
        } catch { views = []; bad(raw, 'json'); }
      }
      if (UNSAFE_KEY.has(lu)) { bad(raw, 'user'); continue; }
      /* Админ биш хүний бичсэн мөр — хэрэгсэхгүй. Устгалын тэмдэг (`removed`) ч мөн: эс бөгөөс энгийн хэрэглэгч админыг
         устгаж чадна. Идэвхтэй super мөр доор тусдаа шалгагдана (зөвхөн үндсэн админы бичсэн). */
      if ((a.role !== 'super' || removed) && !adminWritten()) { bad(raw, 'untrusted'); continue; }
      const entry: RemoteRow = {
        username: raw.trim(),
        role: (a.role as Role) || null,
        views,
        docs: a.docs === 1 || (a.docs as unknown) === true,
        ...(removed ? { removed: true } : {}),
      };
      /*
       * 2026-11-23 (засвар): super мөрийн итгэмжлэлийг урьд нь НЭРЭЭР шалгадаг байв (`okSupers.has(нэр)`) — итгэмжлэгдсэн админы
       * нэрээр админ биш хүн нэмсэн ХОЁР ДАХЬ мөр (`role='super'`, `views='all'`) мөн хүчинтэйд тооцогдож, сүүлийн мөр нь
       * админы хадгалсан харагдацыг дардаг байв. Одоо МӨР БҮРИЙГ өөрийнх нь `last_edited_user`-ээр шалгана: итгэмжлэгдээгүй
       * мөр хаягдана ('untrusted'), итгэмжлэгдсэн мөр хэвээр. Тэр хүнд өөр хүчинтэй мөр огт байхгүй бол урьдын адил эрхгүй мөр.
       */
      if (a.role === 'super' && !removed && !trust.superRowOk(a)) {
        console.error('[selbe] Итгэмжлэгдээгүй хүн бичсэн super мөрийг хэрэгсэхгүй болгов:', raw);
        bad(raw, 'untrusted');
        /* 2026-11-23 (аудит): ӨӨРӨӨ бичсэн super мөр (бүртгэлгүй аккаунт өөрийгөө нэмсэн) — мөр огт үүсгэхгүй, эс бөгөөс
           эрхгүй ч порталд нэвтэрдэг байв. Өөр хүн хөндсөн мөрд л (жинхэнэ админ байж болно) эрхгүй мөр үлдээнэ. */
        const selfWritten = String(a.last_edited_user ?? '').trim().toLowerCase() === lu;
        /* 2026-11-24 (засвар): энэ мөр зөвхөн самбарт харагдаж засагдахад — `untrusted` тул нэвтрэлт · баримтын сан ӨГӨХГҮЙ */
        if (!selfWritten && !Object.hasOwn(perms, lu)) neutral.set(lu, { ...entry, role: null, views: [], docs: false, untrusted: true });
        continue;
      }
      neutral.delete(lu);
      perms[lu] = entry;
    }
    lastFetchError = null;
    for (const [u, e] of neutral) perms[u] = e;
    /* 2026-11-24 (засвар): үндсэн админы мөрийг өөр хүн устгасан/дарсан бол (бусад админ байсаар) — үндсэн админ хэвээр super */
    const boot = BOOTSTRAP_SUPER.trim().toLowerCase();
    if ((!Object.hasOwn(perms, boot) || perms[boot].untrusted)
      && Object.values(perms).some((e) => e.role === 'super' && !e.removed && !e.untrusted)) {
      perms[boot] = { username: BOOTSTRAP_SUPER, role: 'super', views: [], docs: false };
    }
    return {
      perms,
      flow: [...flowBy.values()],
      caps: [...capsBy.values()],
      huvaari: [...huvaariBy.values()],
      obyem: [...obyemBy.values()],
      chanar: [...chanarBy.values()],
      ajil: [...ajilBy.values()],
      butets: [...butetsBy.values()],
      habea: [...habeaBy.values()],
      types: [...typesBy.values()],
      malformed,
    };
  } catch (e) {
    lastFetchError = e instanceof Error ? e.message : String(e);
    return null;
  }
}

/**
 * `username`-ээр таарах БҮХ мөрийн OBJECTID (өсөх эрэмбээр).
 */
async function findOids(fl: FeatureLayerInst, username: string): Promise<number[]> {
  const where = `LOWER(username) = '${username.trim().toLowerCase().replace(/'/g, "''")}'`;
  const out: number[] = [];
  for (let offset = 0; ; ) {
    const found = await fl.queryFeatures({
      where, outFields: ['objectid'], returnGeometry: false,
      orderByFields: ['objectid ASC'], start: offset, num: 2000,
    });
    out.push(...found.features
      .map((x) => x.attributes?.objectid as number)
      .filter((x) => typeof x === 'number'));
    if (!found.exceededTransferLimit || found.features.length === 0) break;
    offset += found.features.length;
  }
  return out;
}

const editOk = (r: { error?: unknown }[] | undefined): boolean =>
  (r ?? []).every((x) => x.error == null);

const VIEWS_MAX = 2048;
let lastWriteErr = '';
let lastWriteErrAt = 0;
/**
 * Сүүлийн бичилтийн ТОДОРХОЙ шалтгаан (уншмагц цэвэрлэгдэнэ) — `aclOps.runOp` · `UserAdmin`.
 */
export function takeWriteError(): string {
  const m = Date.now() - lastWriteErrAt < 15_000 ? lastWriteErr : '';
  lastWriteErr = '';
  return m;
}
function noteWriteError(e: unknown): void {
  if (lastWriteErr && Date.now() - lastWriteErrAt < 15_000) return;
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e
    : String((e as { message?: string } | null)?.message ?? e ?? '');
  if (!m) return;
  lastWriteErr = tr('ArcGIS-т хадгалагдсангүй: {0}', m);
  lastWriteErrAt = Date.now();
}
/** applyEdits-ийн үр дүнгийн ЭХНИЙ алдааны текст */
const editErr = (r: { error?: unknown }[] | undefined): string => {
  const x = (r ?? []).find((y) => y.error != null)?.error as { message?: string; description?: string } | undefined;
  return x ? String(x.message ?? x.description ?? '') : '';
};
function assertViewsFit(usernameKey: string, attrs: Record<string, unknown>): void {
  const v = attrs.views;
  if (typeof v !== 'string' || v.length <= VIEWS_MAX) return;
  const msg = tr('«{0}» мөрийн эрхийн өгөгдөл хэт урт ({1} тэмдэгт, дээд тал нь {2}) тул хадгалагдсангүй — багцын жагсаалтыг цөөлөх эсвэл «Бүх багц» болгоно уу.',
    usernameKey, v.length, VIEWS_MAX);
  lastWriteErr = msg;
  lastWriteErrAt = Date.now();
  console.error('[selbe]', msg);
  throw new Error(msg);
}

/** Нэг түлхүүр (username)-д нэг мөр байлгаж upsert хийнэ; давхардлыг цэвэрлэнэ */
async function upsertByKey(usernameKey: string, attrs: Record<string, unknown>): Promise<boolean> {
  try {
    assertViewsFit(usernameKey, attrs);
    const url = await tableUrl();
    if (!url) { noteWriteError(tr('Эрхийн хүснэгт олдсонгүй эсвэл хандах эрхгүй байна.')); return false; }
    const fl = await layer(url);
    const oids = await findOids(fl, usernameKey);
    const target = oids.length ? oids[oids.length - 1] : null;
    const dupes = oids.slice(0, -1);
    const edit = {
      ...(target != null
        ? { updateFeatures: [{ attributes: { objectid: target, ...attrs } }] }
        : { addFeatures: [{ attributes: attrs }] }),
      ...(dupes.length ? { deleteFeatures: dupes.map((objectId) => ({ objectId })) } : {}),
    };
    const r = await fl.applyEdits(edit as Parameters<typeof fl.applyEdits>[0]);
    const ok = [...(r.addFeatureResults ?? []), ...(r.updateFeatureResults ?? [])];
    const good = ok.length > 0 && ok.every((x) => x.error == null) && editOk(r.deleteFeatureResults);
    if (!good) noteWriteError(editErr(ok) || editErr(r.deleteFeatureResults) || tr('ArcGIS бичилтийг хүлээж авсангүй.'));
    /* 2026-11-30 (аудит): эрхийн өөрчлөлт өөрчлөлтийн түүхэд (`auditLog`) — урьд нь эрх олгох · хасах огт бүртгэгддэггүй байв */
    if (good) {
      const table = tableName(url);
      const newOid = (r.addFeatureResults ?? [])[0]?.objectId;
      logAudit([
        { table, oid: target ?? (typeof newOid === 'number' ? newOid : null), op: target != null ? 'update' : 'add', values: attrs },
        ...dupes.map((oid) => ({ table, oid, op: 'delete' as const, values: { username: usernameKey } })),
      ]);
    }
    return good;
  } catch (e) {
    noteWriteError(e);
    return false;
  }
}

/** Дахин хадгалахын өмнөх шалгалт (цэвэр): мөр эхний уншилтаас хойш ХЭВЭЭР үү — засагч · түлхүүр · үүрэг · эрх · баримт */
type RestampRow = { username?: unknown; role?: unknown; views?: unknown; docs?: unknown; last_edited_user?: unknown };
export function restampSame(a: RestampRow | undefined, b: RestampRow | undefined): boolean {
  if (!a || !b) return false;
  const n = (v: unknown) => (v == null ? '' : String(v));
  return n(a.last_edited_user).trim().toLowerCase() === n(b.last_edited_user).trim().toLowerCase()
    && n(a.username) === n(b.username) && n(a.role) === n(b.role) && n(a.views) === n(b.views) && n(a.docs) === n(b.docs);
}

/**
 * `target`-ийг админаас хассаны дараа `actor` итгэмжлэгдсэн админ хэвээр үлдэх үү (2026-12-10). `actor`-ын super мөрийг `target`
 * (эсвэл `target`-аас улбаатай админ) бичсэн бол үлдэхгүй — хасалтын дараа `actor`-ын бичсэн бүх мөр хүчингүй болно.
 * Буцаах: `true` үлдэнэ · `false` үлдэхгүй · `null` уншиж чадсангүй.
 */
export async function adminSurvivesWithout(actor: string, target: string): Promise<boolean | null> {
  try {
    const lc = (s: string) => s.trim().toLowerCase();
    const a = lc(actor), t = lc(target);
    const roots = [BOOTSTRAP_SUPER, ...SUPER_OWNERS].map(lc);
    if (roots.includes(a)) return true;
    if (!a || a === t) return false;
    const url = await tableUrl();
    if (!url) return null;
    const all = await queryAllRows(await layer(url), '1=1');
    const rows = all
      .filter((r) => r.role === 'super' && r.views !== 'removed' && r.username && isUserKey(String(r.username)) && lc(String(r.username)) !== t)
      .map((r) => ({ user: String(r.username), editor: r.last_edited_user }));
    return trustedSupers(rows, roots.filter((r) => r !== t)).has(a);
  } catch (e) {
    noteWriteError(e);
    return null;
  }
}

/**
 * АДМИНЫ БИЧСЭН МӨРҮҮДИЙГ ОДООГИЙН ХЭРЭГЛЭГЧИЙН НЭРЭЭР ДАХИН ХАДГАЛНА (2026-11-23, засвар). Мөр зөвхөн итгэмжлэгдсэн админ сүүлд
 * бичсэн бол хүчинтэй (`trustedSupers`). Тиймээс админ эрхээ хасуулахад түүний хадгалсан БУСАД хүний мөрүүд хүчингүй болж, тэр
 * хүмүүс нэвтэрч чадахгүй болох байв. Эрхийг нь хасахын ӨМНӨ үндсэн админ эдгээр мөрийг утгыг нь өөрчлөлгүй дахин хадгална —
 * сүүлд зассан хүн нь үндсэн админ болно. Буцаах: дахин хадгалсан мөрийн тоо (алдаа гарвал `null`).
 */
export async function restampRowsOf(editor: string): Promise<number | null> {
  try {
    const url = await tableUrl();
    if (!url) return null;
    const fl = await layer(url);
    const name = editor.trim().toLowerCase();
    /* 2026-11-27 (засвар): `fetchAll`-ийн итгэмжлэлийн дүрмээр (`trustRules`) хүчингүй мөрийг (super мөр · админы тухай мөр ·
       үндсэн бус админы өөртөө бичсэн эрх) дахин хадгалахгүй — эс бөгөөс үндсэн админы нэрээр бичигдэж хүчинтэй болдог байв.
       Гинжийг бодохын тулд бүх мөрийг татна (super мөрүүд хэрэгтэй). */
    const all = await queryAllRows(fl, '1=1');
    const trust = trustRules(all);
    const rows = all.filter((r) => typeof r.last_edited_user === 'string' && r.last_edited_user.trim().toLowerCase() === name
      && trust.rowOk(r));
    const ups = rows.filter((r) => typeof r.objectid === 'number' && r.username != null)
      .map((r) => ({ attributes: { objectid: r.objectid, username: r.username } }));
    /* 2026-11-30 (аудит): багц бүрийн ӨМНӨ мөрүүдийг дахин уншиж, эхний уншилтаас хойш ӨӨРЧЛӨГДСӨН мөрийг (өөр хүн зассан ·
       утга нь солигдсон · устсан) алгасна — эс бөгөөс хооронд нь REST-ээр зассан мөр үндсэн админы нэрээр «хүчинтэй» болдог байв.
       Цонх нэг уншилт → нэг бичилт хүртэл богиносно (бүрэн хаалт нь сервер талд л боломжтой). */
    const byOid = new Map(rows.map((r) => [r.objectid as number, r] as const));
    let done = 0;
    for (let i = 0; i < ups.length; i += 200) {
      const part = ups.slice(i, i + 200);
      const fresh = await queryAllRows(fl, '1=1');
      const same = new Set(fresh.filter((f) => restampSame(byOid.get(f.objectid as number), f)).map((f) => f.objectid));
      const send = part.filter((u) => same.has(u.attributes.objectid));
      if (!send.length) continue;
      const r = await fl.applyEdits({ updateFeatures: send } as Parameters<typeof fl.applyEdits>[0]);
      if (!(r.updateFeatureResults ?? []).every((x) => x.error == null)) return null;
      done += send.length;
    }
    return done;
  } catch (e) {
    noteWriteError(e);
    return null;
  }
}

/** Түлхүүрт таарах БҮХ мөрийг устгана (давхардал ч бас) */
async function removeByKey(usernameKey: string): Promise<boolean> {
  try {
    const url = await tableUrl();
    if (!url) { noteWriteError(tr('Эрхийн хүснэгт олдсонгүй эсвэл хандах эрхгүй байна.')); return false; }
    const fl = await layer(url);
    const oids = await findOids(fl, usernameKey);
    if (!oids.length) return true;
    const del = { deleteFeatures: oids.map((objectId) => ({ objectId })) } as Parameters<typeof fl.applyEdits>[0];
    const r = await fl.applyEdits(del);
    const dr = r.deleteFeatureResults ?? [];
    const good = dr.length === oids.length && editOk(dr);
    if (!good) noteWriteError(editErr(r.deleteFeatureResults) || tr('ArcGIS бичилтийг хүлээж авсангүй.'));
    /* 2026-11-30 (аудит): устгалыг түлхүүртэй нь бүртгэнэ — аль эрхийн мөр алга болсныг түүхээс харна */
    if (good) logAudit(oids.map((oid) => ({ table: tableName(url), oid, op: 'delete' as const, values: { username: usernameKey } })));
    return good;
  } catch (e) {
    noteWriteError(e);
    return false;
  }
}

/**
 * ЭВДЭРСЭН (ЗАЙТАЙ г.м.) МӨРИЙГ OBJECTID-ООР УСТГАНА — админы «Эрхийн хүснэгтийн цэвэрлэгээ» (2026-10-19).
 */
export async function removeMalformedRow(oid: number, expectKey: string): Promise<boolean> {
  requireSuper();
  try {
    if (!Number.isInteger(oid) || oid <= 0) return false;
    const url = await tableUrl();
    if (!url) { noteWriteError(tr('Эрхийн хүснэгт олдсонгүй эсвэл хандах эрхгүй байна.')); return false; }
    const fl = await layer(url);
    const rows = await queryAllRows(fl, `objectid = ${oid}`);
    if (!rows.length) return true; // аль хэдийн устгагдсан
    if (String(rows[0].username ?? '') !== expectKey) {
      noteWriteError(tr('Мөр өөрчлөгдсөн байна — хуудсыг шинэчлээд дахин оролдоно уу.'));
      return false;
    }
    const r = await fl.applyEdits({ deleteFeatures: [{ objectId: oid }] } as Parameters<typeof fl.applyEdits>[0]);
    const dr = r.deleteFeatureResults ?? [];
    const good = dr.length === 1 && editOk(dr);
    if (!good) noteWriteError(editErr(r.deleteFeatureResults) || tr('ArcGIS бичилтийг хүлээж авсангүй.'));
    if (good) logAudit([{ table: tableName(url), oid, op: 'delete', values: { username: expectKey } }]);
    return good;
  } catch (e) {
    noteWriteError(e);
    return false;
  }
}

/**
 * НЭГ ТҮЛХҮҮРИЙН `views`-ИЙГ ШИНЭЭР УНШИНА — бичихийн ЯГ ӨМНӨ нэгтгэхэд (2026-10-04).
 */
async function readViewsByKey(key: string, trustedOnly = false): Promise<string | null | undefined> {
  const r = await readRowByKey(key, trustedOnly);
  if (r === undefined) return undefined;
  return r ? String(r.views ?? '') : null;
}

/**
 * Нэг түлхүүрийн их OID-тай МӨРИЙГ бүтнээр — `undefined` = уншиж чадсангүй, `null` = мөр алга.
 *
 * `trustedOnly` (2026-11-23, засвар): урьд нь мөрийг `last_edited_user`-ийг ШАЛГАЛГҮЙ буцаадаг байсан — админ биш хүн REST-ээр
 * тарьсан мөрийг (`fetchAll` хэрэгсдэггүй) админы дараагийн хадгалалт нэгтгээд өөрийн нэрээр бичиж, хүчинтэй болгодог байв
 * (ж: тарьсан `role:'super'` жинхэнэ админ болно; тарьсан `["finEdit","ipcApprove"]` нэгтгэлд үлдэнэ). Одоо `fetchAll`-тай
 * ИЖИЛ дүрмээр (`trustRules`) шүүнэ: итгэмжлэгдээгүй мөр = мөр алга. Нэгтгэл хоосноос эхэлж, админы бичилт тарьсан утгыг дарна.
 * Гинжийг бодоход хэрэгтэй `super` мөрүүдийг НЭГ хүсэлтээр хамт татна — тусдаа хүсэлт унаж «итгэмжлэлийг бодож чадсангүй»
 * гэсэн завсрын төлөв үүсэхгүй (уншилт унавал урьдын адил `undefined`).
 * `__sys__:docgroups`-д хэрэглэхгүй — түүнийг админ биш (`docsGroups` эрхтэй) хүн бичдэг.
 */
async function readRowByKey(key: string, trustedOnly = false): Promise<RawAttrs | null | undefined> {
  try {
    const url = await tableUrl();
    if (!url) return undefined;
    const fl = await layer(url);
    const k = key.trim().toLowerCase();
    const own = `LOWER(username) = '${k.replace(/'/g, "''")}'`;
    if (!trustedOnly) {
      const rows = await queryAllRows(fl, own);
      return rows[rows.length - 1] ?? null;
    }
    const all = await queryAllRows(fl, `${own} OR role = 'super'`);
    const trust = trustRules(all);
    const mine = all.filter((r) => String(r.username ?? '').toLowerCase() === k && trust.rowOk(r));
    return mine[mine.length - 1] ?? null;
  } catch {
    return undefined;
  }
}

/**
 * Урсгалын томилгоог ШИНЭЭР уншина (`guitsetgelAcl.pushFlow`-ийн нэгтгэлд, 2026-10-05).
 * `stage` өгвөл тэр шатны мөр (`__flow__:<нэр>#<шат>`), өгөхгүй бол ХУУЧИН шатгүй мөр (`__flow__:<нэр>`, 2026-11-30).
 */
export async function flowRead(user: string, stage?: string): Promise<{ row: FlowRow | null } | null> {
  const u = user.trim().toLowerCase();
  const v = await readViewsByKey(flowKey(u, stage), true);
  if (v === undefined) return null;
  if (v === null) return { row: null };
  try {
    const d = JSON.parse(v || '{}') as { stage?: string; bagts?: string[]; viewOnly?: boolean; autoRole?: boolean };
    if (!d.stage || (stage !== undefined && d.stage !== stage)) return { row: null };
    return {
      row: {
        user: u,
        stage: d.stage,
        bagts: Array.isArray(d.bagts) ? d.bagts : [],
        ...(d.viewOnly === true ? { viewOnly: true as const } : {}),
        ...(d.autoRole === true ? { autoRole: true as const } : {}),
      },
    };
  } catch {
    /* эвдэрсэн мөр — `fetchAll`-ийн адил алгасна (томилгоогүй, fail-closed) */
    return { row: null };
  }
}

/**
 * Хэрэглэгчийн ЭРХИЙН мөрийг ШИНЭЭР уншина (`permissions.setUser`-ийн нэгтгэлд, 2026-10-05).
 */
export async function userRead(username: string): Promise<{ row: RemoteRow | null } | null> {
  const a = await readRowByKey(username.trim(), true);
  if (a === undefined) return null;
  if (a === null || !a.username) return { row: null };
  const removed = a.views === 'removed';
  let views: ViewKey[] | 'all' = [];
  if (!removed) {
    try {
      const v = a.views ? JSON.parse(a.views) : [];
      views = v === 'all' ? 'all' : Array.isArray(v) ? (v as ViewKey[]) : [];
    } catch { views = []; }
  }
  return {
    row: {
      username: a.username,
      role: (a.role as Role) || null,
      views,
      docs: a.docs === 1 || (a.docs as unknown) === true,
      ...(removed ? { removed: true } : {}),
    },
  };
}

/** Хэрэглэгчийн нэмэлт эрхийг ШИНЭЭР уншина — `null` = уншиж чадсангүй, `[]` = мөр алга */
export async function capRead(user: string): Promise<string[] | null> {
  const v = await readViewsByKey(CAP_PREFIX + user.trim().toLowerCase(), true);
  if (v === undefined) return null;
  if (v === null) return [];
  try {
    const d = JSON.parse(v || '[]') as unknown;
    return Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    /* эвдэрсэн мөр — `fetchAll`-ийн адил эрхгүй гэж уншина (fail-closed) */
    return [];
  }
}

/** `scopedAcl`-ийн систем бүрийн угтвар */
const SCOPED_PREFIX = {
  huvaari: HUVAARI_PREFIX, obyem: OBYEM_PREFIX, chanar: CHANAR_PREFIX,
  ajil: AJIL_PREFIX, butets: BUTETS_PREFIX, habea: HABEA_PREFIX,
} as const;
export type ScopedKind = keyof typeof SCOPED_PREFIX;

/**
 * Багцын хуваарилалтын мөрийг ШИНЭЭР уншина (`scopedAcl.pushRow`-ийн нэгтгэлд).
 * @returns `null` = уншиж чадсангүй; `{ row: null }` = мөр алга; эс бөгөөс `fetchAll`-тэй ижил задлалт.
 */
export async function scopedRead(
  kind: ScopedKind, user: string,
): Promise<{ row: { roles: string[]; bagts: string[]; grants?: Grant[] } | null } | null> {
  const v = await readViewsByKey(SCOPED_PREFIX[kind] + user.trim().toLowerCase(), true);
  if (v === undefined) return null;
  if (v === null) return { row: null };
  try {
    const d = JSON.parse(v || '{}') as ViewsJson;
    return {
      row: {
        roles: Array.isArray(d.roles) ? d.roles : [],
        bagts: Array.isArray(d.bagts) ? d.bagts : [],
        ...(Array.isArray(d.grants) ? { grants: d.grants } : {}),
      },
    };
  } catch {
    /* эвдэрсэн мөр — `fetchAll`-ийн адил алгасна (хуваарилалтгүй) */
    return { row: null };
  }
}

/** Нэг хэрэглэгчийн эрхийн мөрийг нэмэх/шинэчлэх (upsert) */
export function upsert(row: RemoteRow): Promise<boolean> {
  const key = row.username.trim().toLowerCase();
  return upsertByKey(key, {
    username: row.username.trim(),
    role: row.role ?? null,
    // Устгагдсан аккаунт — JSON биш `removed` шууд утга (RemoteRow-ийн тайлбарыг үз)
    views: row.removed ? 'removed' : JSON.stringify(row.views),
    docs: row.docs ? 1 : 0,
  });
}

/** Хэрэглэгчийн эрхийн мөрийг устгах */
export function remove(username: string): Promise<boolean> {
  return removeByKey(username.trim().toLowerCase());
}

/**
 * Урсгалын томилгоог бичих — нэг (аккаунт, шат) нэг мөр (`__flow__:<нэр>#<шат>`, 2026-11-30).
 */
export function flowUpsert(
  user: string, stage: string, bagts: string[], viewOnly = false, autoRole = false,
): Promise<boolean> {
  const key = flowKey(user, stage);
  return upsertByKey(key, {
    username: key,
    role: null,
    views: JSON.stringify({
      stage, bagts, ...(viewOnly ? { viewOnly: true } : {}), ...(autoRole ? { autoRole: true } : {}),
    }),
    docs: 0,
  });
}

/** Нэмэлт эрхийг бичих — нэг хэрэглэгч нэг мөр (`__cap__:` угтвартай) */
export function capUpsert(user: string, caps: string[]): Promise<boolean> {
  const key = CAP_PREFIX + user.trim().toLowerCase();
  return upsertByKey(key, {
    username: key,
    role: null,
    views: JSON.stringify(caps),
    docs: 0,
  });
}

/** Нэмэлт эрхийг бүрмөсөн арилгах (эрхгүй болгох) */
export function capRemove(user: string): Promise<boolean> {
  return removeByKey(CAP_PREFIX + user.trim().toLowerCase());
}

/** Урсгалын томилгоог арилгах — `stage` өгвөл тэр шатны мөр, өгөхгүй бол хуучин шатгүй мөр (2026-11-30) */
export function flowRemove(user: string, stage?: string): Promise<boolean> {
  return removeByKey(flowKey(user, stage));
}

/** Эрхийн төрлийн загварыг бичих — нэг төрөл нэг мөр */
export function typeUpsert(role: string, tpl: unknown): Promise<boolean> {
  const key = TYPE_PREFIX + role.trim().toLowerCase();
  return upsertByKey(key, { username: key, role: null, views: JSON.stringify(tpl), docs: 0 });
}

/**
 * БАРИМТ БИЧГИЙН САНГИЙН БҮЛГҮҮД (2026-10-23) — `__sys__:docgroups` нэг мөр, `views` нь `[{ id, title }]` JSON.
 */
const DOC_GROUPS = 'docgroups';
export type DocGroupRow = { id: string; title: string };
/** @returns `undefined` = уншиж чадсангүй; `null` = мөр алга (анхдагч бүлгүүд) */
export async function docGroupsRead(): Promise<DocGroupRow[] | null | undefined> {
  const v = await readViewsByKey(SYS_PREFIX + DOC_GROUPS);
  if (v === undefined) return undefined;
  if (v === null) return null;
  try {
    const a = JSON.parse(v) as unknown;
    if (!Array.isArray(a)) return null;
    return a
      .filter((x): x is DocGroupRow => !!x && typeof x === 'object' && typeof (x as DocGroupRow).id === 'string' && typeof (x as DocGroupRow).title === 'string')
      .map((x) => ({ id: x.id.trim(), title: x.title.trim() }))
      .filter((x) => x.id && x.title && !UNSAFE_KEY.has(x.id));
  } catch {
    return null;
  }
}
export function docGroupsWrite(list: readonly DocGroupRow[]): Promise<boolean> {
  const key = SYS_PREFIX + DOC_GROUPS;
  return upsertByKey(key, { username: key, role: null, views: JSON.stringify(list), docs: 0 });
}

/**
 * Багцын хуваарилалтыг бичих — нэг хэрэглэгч нэг мөр (`scopedAcl`-ийн таван систем).
 */
export function scopedUpsert(
  kind: ScopedKind, user: string, roles: string[], bagts: string[], grants?: Grant[],
): Promise<boolean> {
  const key = SCOPED_PREFIX[kind] + user.trim().toLowerCase();
  return upsertByKey(key, {
    username: key,
    role: null,
    /* `grants`-тай бол давхар хуулбар бичихгүй (`views` 2048 тэмдэгт) — `scopedAcl` `grants`-ыг түрүүлж уншина */
    views: JSON.stringify(grants ? { grants } : { roles, bagts }),
    docs: 0,
  });
}

/** Багцын хуваарилалтыг арилгах (`scopedUpsert`-ийн эсрэг) */
export function scopedRemove(kind: ScopedKind, user: string): Promise<boolean> {
  return removeByKey(SCOPED_PREFIX[kind] + user.trim().toLowerCase());
}

/** Хуваарийн хуваарилалт — бичих / арилгах */
export function huvaariUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('huvaari', user, roles, bagts, grants); }
export function huvaariRemove(user: string): Promise<boolean> { return scopedRemove('huvaari', user); }
/** Инженерийн төлөвлөсөн обьёмын хуваарилалт — бичих / арилгах */
export function obyemUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('obyem', user, roles, bagts, grants); }
export function obyemRemove(user: string): Promise<boolean> { return scopedRemove('obyem', user); }
/** Чанарын баримтын хуваарилалт — бичих / арилгах */
export function chanarUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('chanar', user, roles, bagts, grants); }
export function chanarRemove(user: string): Promise<boolean> { return scopedRemove('chanar', user); }
/** Нэмэлт ажлын хуваарилалт — бичих / арилгах */
export function ajilUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('ajil', user, roles, bagts, grants); }
export function ajilRemove(user: string): Promise<boolean> { return scopedRemove('ajil', user); }
/** Дэд бүтцийн засварын хуваарилалт — бичих / арилгах */
export function butetsUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('butets', user, roles, bagts, grants); }
export function butetsRemove(user: string): Promise<boolean> { return scopedRemove('butets', user); }
export function habeaUpsert(user: string, roles: string[], bagts: string[], grants?: Grant[]): Promise<boolean> { return scopedUpsert('habea', user, roles, bagts, grants); }
export function habeaRemove(user: string): Promise<boolean> { return scopedRemove('habea', user); }
