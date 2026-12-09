/**
 * ӨГӨГДЛИЙН КАТАЛОГ — порталын уншдаг/бичдэг БҮХ эх сурвалж, давхарга/хүснэгт
 * тус бүрээр (2026-09-25, хэрэглэгчийн хүсэлт: «Системийн баримт»-ын оронд).
 */

import { t as tr, getLocaleGeneration } from '@/lib/i18nCore';
import { LAYERS, VIEWS, CATALOG_LAYER_IDS, IRGED_TOILET_DEF, IRGED_BUILT_DEF, IMAGERY, IRGED_ROAD, SCENE, MESH_VERSIONS, IRGED_SCENE, BIM, ELEVATION_URL, HO_IPC, IPC_DOC, CASHFLOW_NEW, TUSUL_NEGTGEL, BAGTS_NEGTGEL, HABEA, GUITS, layerUrl, type LayerDef, type ViewKey } from '@/lib/services';
import { HYANALT } from '@/lib/hyanalt';
import { URL as ZOV_URL } from '@/lib/zovshoorol';
import { HUVAARI_OBYEM } from '@/lib/huvaariObyem';
import { PKGS } from '@/modules/sheet/bagts.pkg';
import { SCENE3D_LAYERS } from '@/lib/scene3d';
import { BUTETS_PACKS, PACK_OF_LAYER } from '@/lib/butetsPacks';
import { ERSDEL_FS } from '@/lib/ersdel';

/* ══════════════════ Төрөл ══════════════════ */

export type CatGroup =
  | 'guits' | 'fin' | 'huvaari' | 'chanar' | 'zov' | 'gazar'
  | 'infra' | 'plan' | 'habea' | 'iot' | 'img' | 'sys';

/** давхарга · хүснэгт · 3D · зураг */
export type CatKind = 'layer' | 'table' | '3d' | 'image';

/** Шатлалын нэг алхам. `ref` нь өөр каталогийн мөрийн `id` — дарахад тийш үсэрнэ. */
export type StepPart = { label: string; ref?: string };
/** `with` — ЗЭРЭГ явагдах (нэг агшинд бичигддэг) хажуугийн алхам: «Нэгтгэл · IPC» */
export type Step = StepPart & { with?: StepPart[] };

/** Засах эрх — `cap` нь эрхийн түлхүүр/мөрийн угтвар (mono), `text` тайлбар */
export type Editor = { cap?: string; text: string };

/** Нэг хүснэгт дотор олон төрлийн мөр хадгалдаг бол (Selbe_Permissions г.м.) */
export type RowKind = { key: string; text: string };

export type CatEntry = {
  id: string;
  name: string;
  /** Үйлчилгээний нэр (URL-аас задалсан, кирилл нь decode хийгдсэн) */
  service: string;
  /** Дэд давхарга/хүснэгтийн дугаар (эсвэл кодоор үүсгэсэн хүснэгтийн нэр) */
  layer: string | null;
  /** Бүтэн хаяг — ажиллах үед олддог (кодоор үүсгэсэн) хүснэгтэд `null` */
  url: string | null;
  kind: CatKind;
  group: CatGroup;
  /** Энэ эх рүү заадаг порталын дотоод id-ууд (`LAYERS` · `scene3d:*` · `irged:*`) */
  aliases: string[];
  /** Хуучин үйлчилгээний хаяг — ЗӨВХӨН газрын зургийн загварын (webmap-style) түлхүүр */
  styleSrc: string[];
  /** Үйлчилгээний нэрийг өгдөг орчны хувьсагч (Survey123 г.м.) */
  env?: string;
  views: ViewKey[];
  /** Бүх газрын зурагтай харагдацын суурь (ортофото, меш, өндөр) */
  allMaps?: true;
  purpose: () => string;
  chain: () => Step[];
  editors: () => Editor[];
  rows?: () => RowKind[];
  note?: () => string;
  /** Үйлчилгээ УСТГАГДСАН (400) — `CLOSED_SERVICES` */
  closed?: true;
};

export const CAT_GROUPS: { key: CatGroup; label: () => string }[] = [
  { key: 'guits', label: () => tr('Гүйцэтгэл') },
  { key: 'fin', label: () => tr('Санхүү') },
  { key: 'huvaari', label: () => tr('Хуваарь') },
  { key: 'chanar', label: () => tr('Чанар') },
  { key: 'zov', label: () => tr('Зөвшөөрөл') },
  { key: 'gazar', label: () => tr('Газар') },
  { key: 'infra', label: () => tr('Дэд бүтэц') },
  { key: 'plan', label: () => tr('Ерөнхий төлөвлөгөө') },
  { key: 'habea', label: () => tr('ХАБЭА') },
  { key: 'iot', label: () => tr('IoT') },
  { key: 'img', label: () => tr('3D/зураг') },
  { key: 'sys', label: () => tr('Эрх/систем') },
];

export const kindLabel = (k: CatKind): string =>
  k === 'layer' ? tr('давхарга')
    : k === 'table' ? tr('хүснэгт')
      : k === '3d' ? '3D'
        : tr('зураг');

/**
 * УСТГАГДСАН (400) ҮЙЛЧИЛГЭЭНҮҮД — ArcGIS REST-ийн занга.
 */
export const CLOSED_SERVICES = [
  'Selbe_guitsetgel_consolidated',
  'Selbe_ET_20260721',
  'Selbe_ET_20260725',
  'Бусад_мэдээлэл_20260724',
  'dugui_zam_20260731',
  'busiin_medeelel_final',
  'Tuluvlult_talbai',
  'Selbe_barilga_last',
  'A',
] as const;
/** Устгагдсан үйлчилгээнүүдээс каталогт ӨӨРИЙН мөртэй нь (түүхийн баримт болгон) */
export const CLOSED_WITH_ROWS = ['Selbe_guitsetgel_consolidated', 'Selbe_ET_20260721'] as const;

/* ══════════════════ URL задлах ══════════════════ */

const SERVER_RE = /(FeatureServer|MapServer|ImageServer|SceneServer|VectorTileServer)/;

const dec = (u: string): string => {
  try { return decodeURIComponent(u); } catch { return u; }
};

/** `…/rest/services/[Hosted/]<нэр>/<Server>[/<n>]` → нэр ба дугаар */
export function parseUrl(url: string): { service: string; layer: string | null; server: string | null } {
  const u = dec(url).replace(/\/+$/, '');
  const m = /\/services\/(?:Hosted\/)?(.+?)\/(FeatureServer|MapServer|ImageServer|SceneServer|VectorTileServer)(?:\/(\d+))?/.exec(u);
  if (m) return { service: m[1], layer: m[3] ?? null, server: m[2] };
  /* Хэлбэр танигдаагүй (жиш. өндрийн загвар env-ээс) — сүүлийн хоёр хэсэг */
  const parts = u.split('/').filter(Boolean);
  const sm = SERVER_RE.exec(u);
  return { service: parts.slice(-2).join('/'), layer: null, server: sm ? sm[1] : null };
}

const keyOfUrl = (url: string) => dec(url).replace(/\/+$/, '').toLowerCase();

/** `SELBE_ALL_DATA_last_0917/108` гэх мэт богино бичиглэл */
export const shortRef = (e: Pick<CatEntry, 'service' | 'layer'>): string =>
  e.layer != null ? `${e.service}/${e.layer}` : e.service;

/* ══════════════════ Нийтлэг шатлал ══════════════════ */

const S = (label: string, ref?: string): Step => (ref ? { label, ref } : { label });

/** Гараар шинэчлэгддэг лавлах давхарга */
const refChain = (view: string = tr('Газрын зураг')): Step[] => [
  S(tr('ArcGIS Pro / Enterprise-ээр гараар шинэчилнэ')),
  S(tr('давхарга')),
  S(view),
];

/** Гүйцэтгэлийн 7 шатны хяналтын 6 хянагч (`hyanalt.REVIEW_STAGES`; 2026-10-23: төлөвлөлтийн инженер нэмэгдэв) */
const reviewSteps = (): Step[] => [
  S(tr('Хяналтын инженер'), 'hyanalt'),
  S(tr('Багцын ахлах инженер')),
  S(tr('Төлөвлөлтийн инженер')),
  S(tr('Төлөвлөлтийн ахлах инженер')),
  S(tr('Хэлтсийн дарга')),
  S(tr('Газрын дарга батална')),
];

const flowEditors = (): Editor[] => [
  { cap: '__flow__', text: tr('Гүйцэтгэгч компани') },
  { cap: '__flow__', text: tr('Хяналтын инженер') },
  { cap: '__flow__', text: tr('Багцын ахлах инженер') },
  { cap: '__flow__', text: tr('Төлөвлөлтийн инженер') },
  { cap: '__flow__', text: tr('Төлөвлөлтийн ахлах инженер') },
  { cap: '__flow__', text: tr('Хэлтсийн дарга') },
  { cap: '__flow__', text: tr('Газрын дарга') },
];

const NONE = (): Editor[] => [];

/* ══════════════════ Регистрийн давхаргууд ══════════════════ */

/** Порталын id-ийн угтвараар бүлэг */
function groupOfId(id: string): CatGroup {
  if (id.startsWith('infra:') || id.startsWith('src:') || id === 'source:eh'
    || id === 'usan-san' || id === 'bm146' || id === 'et:11') return 'infra';
  if (id.startsWith('habea:')) return 'habea';
  if (id.startsWith('iot:')) return 'iot';
  if (id.startsWith('gazar:') || id.startsWith('land:')) return 'gazar';
  if (id.startsWith('mon:')) return 'guits';
  return 'plan';
}

/** Тусгай зориулалт — id-аар. Үлдсэнд нь угтвараар ерөнхий өгүүлбэр. */
const PURPOSE_BY_ID: Record<string, (title: string) => string> = {
  zone: () => tr('Хот төлөвлөлтийн бүсийн хил — порталын бүсийн шүүлтийн суурь.'),
  'et:24': () => tr('Төлөвлөсөн барилгууд — төлөв, зориулалт, өрх, хүн ам, зогсоол.'),
  khil1: () => tr('Сэлбэ 1 төслийн талбайн хил — газрын зурагт үргэлж асна.'),
  'source:eh': () => tr('Дулаан, цахилгаан, усны эх үүсвэрийн байгууламж ба хэрэглэгч бүрд хуваарилсан хүчин чадал.'),
  'land:left': () => tr('Газар чөлөөлөлтийн нэгж талбар — эзэмшигч, төлөв, явцын мэдээ.'),
  'gazar:parcel': () => tr('Кадастрын нэгж талбар — газар чөлөөлөлтийн лавлах суурь.'),
  'gazar:building': () => tr('Чөлөөлөх талбайн одоогийн барилга ба үнэлгээ.'),
  'mon:building': () => tr('Орон сууцны барилгын блокийн хил — гүйцэтгэлийг Bagts_* хуудаснаас блокоор холбож будна.'),
  'habea:osol': () => tr('Осол, зөрчлийн бүртгэл — Survey123 маягтаар талбайгаас.'),
  'habea:uzV11': () => tr('Ажлын байрны ХАБЭА-ын үзлэг (V1.1) — Survey123 маягт.'),
  'habea:uzG': () => tr('Гүйцэтгэгчийн хийсэн ажлын байрны үзлэг — Survey123 маягт.'),
  'habea:uzZ': () => tr('Захиалагчийн хийсэн ажлын байрны үзлэг — Survey123 маягт.'),
  'habea:action': () => tr('Үзлэгээс гарсан үл нийцлийн арилгалт — төлөв, зэрэг, дуусах хугацаа, хариуцагч.'),
  'habea:crane': () => tr('Цамхагт краны байршил ба төлөв (одоо байгаа / буусан).'),
  'habea:buffer': () => tr('Цамхагт краны аюулгүйн бүсийн полигон.'),
  'irged:toilet': () => tr('Гэр хорооллын нүхэн жорлон — иргэдэд хүрэх үр өгөөжийн «өмнө» байдал.'),
  'irged:built': () => tr('Гэр хорооллын одоогийн барилга (байшин · гэр) — «өмнө» байдал.'),
  'ersdel:sample': () => tr('Ус ба агаарын чанарын харуулын байршил — эрсдэлийн загварын цэгүүд.'),
};

function purposeOf(ids: string[], title: string): string {
  for (const id of ids) {
    const f = PURPOSE_BY_ID[id];
    if (f) return f(title);
  }
  const id = ids[0] ?? '';
  if (id.startsWith('habea:uz')) return tr('ХАБЭА-ын үзлэгийн маягт (Survey123): {0}.', title);
  if (id.startsWith('src:')) return tr('Эх үүсвэрийн байгууламж — төрлөөр шүүсэн харагдац: {0}.', title);
  if (id.startsWith('infra:')) return tr('Инженерийн шугам сүлжээний давхарга: {0}.', title);
  if (id.startsWith('pkg:')) return tr('Багцын ажлын хамрах талбай: {0}.', title);
  if (id.startsWith('iot:')) return tr('IoT мэдрэгчийн байршил ба телеметр: {0}.', title);
  if (id.startsWith('sb:')) return tr('2D ерөнхий төлөвлөгөөний суурь давхарга: {0}.', title);
  if (id.startsWith('scene3d:')) return tr('3D горимын давхарга (webscene «selbe_3D_ 0804»): {0}.', title);
  return tr('Ерөнхий төлөвлөгөөний давхарга: {0}.', title);
}

const packName = (id: string): string | null => {
  const k = PACK_OF_LAYER[id];
  return k ? (BUTETS_PACKS.find((p) => p.key === k)?.name ?? k) : null;
};

function chainOf(ids: string[]): Step[] {
  const has = (p: string) => ids.some((x) => x === p || x.startsWith(p));
  if (ids.includes('land:left')) {
    return [
      S(tr('Газрын албаны ажилтан (gazar эрх) төлөв засна')),
      S(tr('давхарга (шууд, архивгүй)')),
      { label: tr('Газар чөлөөлөлт'), with: [{ label: tr('Нэгтгэл гүйцэтгэл (авто)'), ref: 'negtgel-tusul' }] },
      S(tr('Дашбоард · Тайлан')),
    ];
  }
  if (ids.some((x) => PACK_OF_LAYER[x])) {
    return [
      S(tr('ArcGIS Pro-оор нийтэлсэн (CAD)')),
      S(tr('Засварлагч (butets · багцаар) атрибут, хэлбэр засна')),
      S(tr('давхарга (шууд, батлах шатгүй)')),
      S(tr('Инженерийн дэд бүтэц · Газрын зураг')),
    ];
  }
  if (has('habea:osol') || has('habea:uz')) {
    return [
      S(tr('Талбайн ажилтан Survey123 маягт бөглөнө')),
      S(tr('давхарга')),
      S(tr('ХАБЭА · Дашбоард')),
    ];
  }
  if (has('iot:')) {
    return [S(tr('Мэдрэгч')), S(tr('IoT хүснэгт (real-time)')), S(tr('IoT хяналт'))];
  }
  if (ids.includes('mon:building')) {
    return [
      ...refChain(),
      { label: tr('Гүйцэтгэлийн өнгө — Bagts_* хуудаснаас блокоор'), ref: 'hyanalt' },
    ];
  }
  if (has('habea:')) return refChain(tr('ХАБЭА · Газрын зураг'));
  if (has('irged:')) return refChain(tr('Иргэдэд хүрэх үр өгөөж'));
  if (has('ersdel:')) return refChain(tr('Эрсдэлийн загвар'));
  if (ids.every((x) => x.startsWith('scene3d:'))) return refChain(tr('Газрын зураг (3D горим)'));
  return refChain();
}

function editorsOf(ids: string[]): Editor[] {
  const out: Editor[] = [];
  const packs = [...new Set(ids.map(packName).filter((x): x is string => !!x))];
  for (const p of packs) out.push({ cap: 'butets', text: tr('Засварлагч — {0}', p) });
  if (ids.includes('land:left')) out.push({ cap: 'gazar', text: tr('Газрын төлөв засах') });
  return out;
}

/** Код дотроос олдсон нэмэлт уншигч харагдацууд (VIEWS[].layers-д ороогүй) */
const EXTRA_VIEWS: Record<string, ViewKey[]> = {
  'land:left': ['gdash', 'dashboard', 'tailan', 'schem'],
  'mon:building': ['gdash', 'dashboard', 'tailan'],
  'source:eh': ['dashboard'],
  'habea:osol': ['gdash', 'tailan'],
  'habea:crane': ['gdash'],
  'habea:uzV11': ['habea'],
  'habea:uzG': ['habea'],
  'habea:uzZ': ['habea'],
  'habea:uzGmn': ['habea'],
  'habea:uzEnv': ['habea'],
  'habea:uzCold': ['habea'],
  'habea:uzFire': ['habea'],
  'habea:uzHazard': ['habea'],
  'habea:uzAutocrane': ['habea'],
  'habea:uzPump': ['habea'],
  'habea:uzHoist': ['habea'],
  'habea:uzBuildHoist': ['habea'],
  'habea:uzTower': ['habea'],
  'habea:action': ['habea'],
  'irged:toilet': ['irged'],
  'irged:built': ['irged'],
  'ersdel:sample': ['ersdel'],
};

const VIEW_ORDER = VIEWS.map((v) => v.key);
const sortViews = (vs: Iterable<ViewKey>): ViewKey[] =>
  [...new Set(vs)].sort((a, b) => VIEW_ORDER.indexOf(a) - VIEW_ORDER.indexOf(b));

function viewsOf(ids: string[]): ViewKey[] {
  const out = new Set<ViewKey>();
  for (const v of VIEWS) if (v.layers.some((l) => ids.includes(l))) out.add(v.key);
  for (const id of ids) for (const v of EXTRA_VIEWS[id] ?? []) out.add(v);
  if (!out.size && ids.some((id) => CATALOG_LAYER_IDS.includes(id))) out.add('plan');
  if (!out.size && ids.some((id) => id.startsWith('scene3d:'))) out.add('plan');
  return sortViews(out);
}

type RawSrc = { id: string; url: string; title: string; geom: LayerDef['geom'] | '3d' };

/**
 * УСТГАГДСАН AGOL үйлчилгээнүүдийн ХАРУУЛАХ хаяг (`closed: true` мөрүүд) — хүсэлт ХЭЗЭЭ Ч явахгүй (2026-10-26:
 * AGOL түлхүүрийн суурь `HJ` хасагдсан тул энд зөвхөн баримтын мөр).
 */
const GONE_AGOL = 'https://services.arcgis.com/HJzgwvlNIXssnQar/arcgis/rest/services';

function registryEntries(): CatEntry[] {
  const raw: RawSrc[] = [
    ...LAYERS.map((l) => ({ id: l.id, url: layerUrl(l), title: l.title, geom: l.geom })),
    { id: IRGED_TOILET_DEF.id, url: layerUrl(IRGED_TOILET_DEF), title: IRGED_TOILET_DEF.title, geom: IRGED_TOILET_DEF.geom },
    { id: IRGED_BUILT_DEF.id, url: layerUrl(IRGED_BUILT_DEF), title: IRGED_BUILT_DEF.title, geom: IRGED_BUILT_DEF.geom },
    { id: 'ersdel:sample', url: ERSDEL_FS.url, title: tr('Жишээ харуулын цэгүүд'), geom: 'point' },
    ...SCENE3D_LAYERS.map((l) => ({ id: l.id, url: l.url, title: l.title, geom: '3d' as const })),
  ];
  const byUrl = new Map<string, RawSrc[]>();
  for (const r of raw) {
    const k = keyOfUrl(r.url);
    const list = byUrl.get(k);
    if (list) list.push(r); else byUrl.set(k, [r]);
  }
  const out: CatEntry[] = [];
  for (const list of byUrl.values()) {
    /* Үндсэн id: `sb:*` / `scene3d:*` биш нь түрүүлнэ (`et:24` > `sb:4`) */
    const rank = (id: string) => (id.startsWith('scene3d:') ? 2 : id.startsWith('sb:') ? 1 : 0);
    const sorted = [...list].sort((a, b) => rank(a.id) - rank(b.id));
    const main = sorted[0];
    const ids = sorted.map((r) => r.id);
    const titles = [...new Set(sorted.map((r) => r.title))];
    const p = parseUrl(main.url);
    const styleSrc: string[] = [];
    const allScene = sorted.every((r) => r.geom === '3d');
    const envOf = main.id.startsWith('habea:osol') ? 'NEXT_PUBLIC_HABEA_INCIDENT_SVC'
      : main.id === 'habea:uzV11' ? 'NEXT_PUBLIC_HABEA_UZLEG_V11_SVC'
        : main.id === 'habea:uzG' ? 'NEXT_PUBLIC_HABEA_UZLEG_G_SVC'
          : main.id === 'habea:uzZ' || main.id.startsWith('iot:') ? 'NEXT_PUBLIC_ENT_DATA'
            : undefined;
    out.push({
      id: `lyr:${main.id}`,
      name: titles.join(' / '),
      service: p.service,
      layer: p.layer,
      url: main.url,
      kind: allScene ? '3d' : 'layer',
      group: allScene ? 'img' : groupOfId(main.id),
      aliases: ids,
      styleSrc,
      ...(envOf ? { env: envOf } : {}),
      views: viewsOf(ids),
      purpose: () => purposeOf(ids, titles[0]),
      chain: () => chainOf(ids),
      editors: () => editorsOf(ids),
      ...(sorted.some((r) => r.id.startsWith('src:') || r.id === 'source:eh')
        ? { note: () => tr('Нэг давхаргыг `torol` талбараар шүүж хэд хэдэн харагдац болгоно.') }
        : {}),
    });
  }
  return out;
}

/* ══════════════════ Гүйцэтгэл ══════════════════ */

const BAGTS_VIEWS: ViewKey[] = [
  'gdash', 'dashboard', 'pkgProg', 'huvaari', 'huvaariBatlah', 'ajilBatlah',
  'tailan', 'finance', 'guitsetgel',
];

function bagtsEntries(): CatEntry[] {
  return PKGS.map((pkg) => {
    const p = parseUrl(pkg.url);
    return {
      id: `bagts:${pkg.key}`,
      name: tr('{0} — гүйцэтгэл бөглөх хуудас', pkg.label),
      service: p.service,
      layer: p.layer,
      url: pkg.url,
      kind: 'table' as const,
      group: 'guits' as const,
      aliases: [pkg.key],
      styleSrc: [],
      views: sortViews(BAGTS_VIEWS),
      purpose: () => tr('Багцын ажил × блокийн гүйцэтгэл, обьём, хуваарь — батлагдсан хувилбар бүр шинэ хуулбар болж архивлагдана.'),
      chain: () => [
        S(tr('Гүйцэтгэгч бөглөнө')),
        S(tr('Ноорог · илгээлт (Guitsetgel_talbe / 191)'), 'draft'),
        ...reviewSteps(),
        S(tr('Архивт шинэ хуулбар ({0})', p.service)),
        {
          label: tr('Нэгтгэл (selbe_bagts_guitsetgel_negtgel)'),
          ref: 'negtgel-bagts',
          with: [{ label: 'IPC', ref: 'ho-ipc' }],
        },
        S(tr('Дашбоард')),
      ],
      editors: () => [
        ...flowEditors(),
        { cap: 'planApprove', text: tr('Хуваарийн огноо — батлахад') },
        { cap: 'obyemApprove', text: tr('Инженерийн төлөвлөсөн обьём — батлахад') },
        { cap: 'ajilApprove', text: tr('Нэмэлт ажлын мөр — батлахад') },
      ],
      note: () => tr('Мөн хуваарийн огноо (Хуваарь батлах), инженерийн төлөвлөсөн обьём (Обьём батлах), нэмэлт ажлын мөр (Нэмэлт ажил батлах) батлагдахад энд бичигдэнэ.'),
    };
  });
}

function guitsEntries(): CatEntry[] {
  const hy = parseUrl(HYANALT.url);
  const ng = parseUrl(BAGTS_NEGTGEL.url);
  const tn = parseUrl(TUSUL_NEGTGEL.url);
  const cons = `${GONE_AGOL}/Selbe_guitsetgel_consolidated/FeatureServer/0`;
  return [
    {
      id: 'draft',
      name: tr('Гүйцэтгэлийн ноорог ба илгээлт'),
      service: 'Guitsetgel_talbe / 191',
      layer: 'drafts',
      url: null,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: sortViews(['guitsetgel', 'huvaari']),
      purpose: () => tr('Бөглөж буй ноорог, хянагдаж буй илгээлт (diff) — үндсэн өгөгдөлд хүрэхээс өмнөх завсрын хадгалалт.'),
      chain: () => [
        S(tr('Гүйцэтгэгч бөглөнө (localStorage + хуулбар)')),
        S(tr('«Нийтлэх» = илгээлт (sub|багц|өдөр)')),
        ...reviewSteps(),
        S(tr('Батлагдахад done|… болж хөлдөнө')),
      ],
      editors: () => [...flowEditors(), { cap: 'plan', text: tr('Хуваарийн ноорог') }],
      rows: () => [
        { key: 'n:<багц>', text: tr('Бөглөлтийн ноорог — ажил × блок бүрд мөр (obyem_sum · бодит_гүйцэтгэл · огноо)') },
        { key: 'n:plan:<төрөл>:<багц>', text: tr('Хуваарийн ноорог — ажил × блок бүрд мөр, сарын обьём ажил × блок × сар бүрд') },
        { key: 'sub|<багц>|<өдөр>', text: tr('Идэвхтэй илгээлт (толгой) — багц × өдөр бүрд нэг') },
        { key: 'done|<багц>|<oid>', text: tr('Батлагдсан илгээлт (толгой, хөлдсөн)') },
        { key: 'n:sub:<oid>', text: tr('Илгээлтийн нүд — толгойн OBJECTID-оор, үе бүрд (MVCC)') },
        { key: 'n:hsub:<oid>', text: tr('Хуваарийн илгээх агшны хуулбар — батлагдтал') },
        { key: '<багц> · plan:<төрөл>:<багц>', text: tr('Хуучин JSON ноорог — шилжүүлэлт тулгагдтал') },
      ],
      note: () => tr('Мөрийн баганыг ArcGIS Notebook нэмнэ (notebook_draft191.py); нэмэгдэх хүртэл хуучин JSON горим ажилласаар.'),
    },
    {
      id: 'hyanalt',
      name: tr('Гүйцэтгэлийн хяналтын бүртгэл'),
      service: hy.service,
      layer: hy.layer,
      url: HYANALT.url,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: sortViews(['guitsetgel', 'schem']),
      purpose: () => tr('Илгээлт бүрийн 7 шатны хяналт — хэн, хэзээ, ямар шийдвэр, буцаасан шалтгаан.'),
      chain: () => [
        S(tr('Гүйцэтгэгч илгээнэ (шинэ мөр)'), 'draft'),
        S(tr('Хяналтын инженер')),
        S(tr('Багцын ахлах инженер')),
        S(tr('Төлөвлөлтийн инженер')),
        S(tr('Төлөвлөлтийн ахлах инженер')),
        S(tr('Хэлтсийн дарга')),
        S(tr('Газрын дарга')),
        S(tr('Төлөв «Шилжүүлсэн» → архив (Bagts_*)')),
      ],
      editors: flowEditors,
      note: () => tr('Дахин илгээхэд хуучин мөрийг засахгүй — шинэ мөр үүснэ (буцаалтын түүх хадгалагдана).'),
    },
    {
      id: 'negtgel-bagts',
      name: tr('Багцын гүйцэтгэлийн нэгтгэл'),
      service: ng.service,
      layer: ng.layer,
      url: BAGTS_NEGTGEL.url,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: sortViews(['gdash', 'dashboard', 'tailan', 'schem']),
      purpose: () => tr('Багц бүрийн батлагдсан гүйцэтгэлийн хувь (батлагдсан хувилбар бүр нэг мөр) — төлөвлөгөө ба бодитын харьцуулалт.'),
      chain: () => [
        S(tr('Газрын дарга эцэслэн батална'), 'hyanalt'),
        S(tr('Архивын «Б.» мөрийн нэгдсэн хувь')),
        S(tr('Систем автоматаар бүртгэнэ (багц · огноо)')),
        S(tr('Ерөнхий дашбоард · Тайлан · Схем')),
      ],
      editors: () => [{ text: tr('Систем — эцсийн батлалтын үед (хүн засахгүй)') }],
    },
    {
      id: 'negtgel-tusul',
      name: tr('Төслийн нэгтгэл гүйцэтгэл'),
      service: tn.service,
      layer: tn.layer,
      url: TUSUL_NEGTGEL.url,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: sortViews(['guitsetgel', 'gdash', 'tailan']),
      purpose: () => tr('«Төсөл төлөвлөгөө биелэлт»-ийн ажлын задаргааны мод — жин, төлөвлөгөө, гүйцэтгэл, биелэлт (0–100).'),
      chain: () => [
        { label: tr('«Төсөл төлөвлөгөө биелэлт»'), with: [
          { label: tr('Газар чөлөөлөлт'), ref: 'lyr:land:left' },
          { label: tr('Гүйцэтгэл бөглөх (батлагдсан)'), ref: 'bagts:b1_9f' },
        ] },
        S(tr('Систем «Төсөл төлөвлөгөө биелэлт»-ээс энэ хүснэгтийг автоматаар шинэчилнэ')),
        S(tr('Гүйцэтгэл (Нэгтгэл) · Ерөнхий дашбоард · Тайлан')),
      ],
      editors: () => [{ text: tr('Систем автоматаар бичнэ') }, { cap: 'finEdit', text: tr('Санхүүгийн бүртгэл засах') }],
      note: () => tr('Мод нь системийн томьёоноос (negtgelTree.ts); хүснэгтийн мөр өөрчлөгдвөл тэр файлыг дахин үүсгэнэ.'),
    },
    {
      id: 'obyem-batlah',
      name: tr('Инженерийн обьём батлах урсгал'),
      service: 'Guitsetgel_talbe',
      layer: '193',
      url: `${GUITS}/193`,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: sortViews(['guitsetgel']),
      purpose: () => tr('Инженерийн төлөвлөсөн обьёмын засвар батлагдтал энд хүлээнэ.'),
      chain: () => [
        S(tr('Инженер (obyemEdit) Гүйцэтгэл бөглөх дээр засна')),
        S(tr('«Батлуулах» → энэ хүснэгт')),
        S(tr('Батлагч (obyemApprove) батална')),
        S(tr('Bagts_* «Инженерийн_төлөвлөсөн_обьём»'), 'bagts:b1_9f'),
      ],
      editors: () => [
        { cap: 'obyemEdit', text: tr('Инженерийн обьём засах') },
        { cap: 'obyemApprove', text: tr('Инженерийн обьём батлах') },
        { cap: '__obyem__', text: tr('Багцын хуваарилалт') },
      ],
    },
    {
      id: 'consolidated',
      name: tr('Хуучин гүйцэтгэлийн нэгтгэсэн хүснэгт'),
      service: 'Selbe_guitsetgel_consolidated',
      layer: '0',
      url: cons,
      kind: 'table',
      group: 'guits',
      aliases: [],
      styleSrc: [],
      views: [],
      purpose: () => tr('2026-08-27-нд Bagts_* хуудас руу шилжсэн хуучин эх — порталд идэвхтэй уншигч байхгүй.'),
      chain: () => [S(tr('Устгагдсан (400)')), S(tr('Bagts_* хуудас руу шилжсэн'), 'bagts:b1_9f')],
      editors: NONE,
      closed: true,
    },
  ];
}

/* ══════════════════ Санхүү ══════════════════ */

function finEntries(): CatEntry[] {
  const cf = parseUrl(CASHFLOW_NEW.url);
  const ipc = parseUrl(HO_IPC.url);
  const ipcDoc = parseUrl(IPC_DOC.url);
  const finEditors = (): Editor[] => [
    { cap: 'finEdit', text: tr('Санхүүгийн бүртгэл — утга засах') },
    { cap: 'ipcCreate', text: tr('IPC үүсгэх') },
    { cap: 'ipcApprove', text: tr('IPC баталгаажуулах') },
    { cap: 'finRow', text: tr('Санхүүгийн бүртгэл — мөр нэмэх') },
  ];
  return [
    {
      id: 'cashflow',
      name: tr('Гэрээ ба хөрөнгө оруулалтын бүртгэл (Cashflow)'),
      service: cf.service,
      layer: cf.layer,
      url: CASHFLOW_NEW.url,
      kind: 'table',
      group: 'fin',
      aliases: [],
      styleSrc: [],
      views: sortViews(['finance', 'pkgFin', 'pkgProg', 'gdash', 'dashboard', 'tailan', 'schem', 'zuragTosol', 'zahiramj', 'songon', 'zovshoorolTtb', 'ashiglalt', 'tuvshin6']),
      purpose: () => tr('Гэрээ бүрийн төсөв, гэрээний дүн, шатны гүйцэтгэл ба сарын санхүүжилтийн төлөвлөгөө.'),
      chain: () => [
        S(tr('Санхүүгийн ажилтан (finEdit · finRow) засна')),
        S(`${cf.service}/${cf.layer} (${tr('шууд, архивгүй')})`),
        { label: tr('Санхүүжилт · Багцын санхүү'), with: [{ label: tr('Нэгтгэл гүйцэтгэл (авто)'), ref: 'negtgel-tusul' }] },
        S(tr('Дашбоард · Тайлан')),
      ],
      editors: () => [
        ...finEditors(),
        { cap: 'zuragEdit', text: tr('ТЭЗҮ, зураг төсөл засах') },
        { cap: 'zahiramjEdit', text: tr('Захирамж оруулах') },
        { cap: 'songonEdit', text: tr('Сонгон шалгаруулалт оруулах') },
        { cap: 'zovshoorolTtbEdit', text: tr('Зөвшөөрөл (төлөвлөгөө) оруулах') },
        { cap: 'ashiglaltEdit', text: tr('Ашиглалтад оруулах огноо оруулах') },
        { cap: 'ttbSwitch', text: tr('«Төсөл төлөвлөгөө биелэлт»-ийн 4 унтраалга') },
      ],
      note: () => tr('Устгасан мөрийг порталаас буцаах арга байхгүй (хувилбарын түүх асаагүй).'),
    },
    {
      id: 'ho-ipc',
      name: tr('Олгосон санхүүжилт · IPC'),
      service: ipc.service,
      layer: ipc.layer,
      url: HO_IPC.url,
      kind: 'table',
      group: 'fin',
      aliases: [],
      styleSrc: [],
      views: sortViews(['finance', 'pkgFin', 'gdash', 'dashboard', 'tailan', 'schem']),
      purpose: () => tr('Гэрээ бүрийн урьдчилгаа ба гүйцэтгэлийн төлбөр (IPC) — дүн, огноо.'),
      chain: () => [
        { label: tr('Санхүүгийн ажилтан (finEdit · finRow) засна'), with: [
          { label: tr('Гүйцэтгэлийн эцсийн батлалт → IPC мөр (авто, багц · сар)'), ref: 'hyanalt' },
        ] },
        S(`${ipc.service}/${ipc.layer}`),
        S(tr('Санхүүжилт · Багцын санхүү · Дашбоард · Тайлан')),
      ],
      editors: () => [...finEditors(), { text: tr('Систем — гүйцэтгэл батлагдахад') }],
    },
    /* 2026-11-23: IPC баримтын хүснэгт — нэг мөр = нэг IPC (эсвэл урьдчилгаа); олгосон мөнгө нь 185-д төлбөрийн мөр болно */
    {
      id: 'ipc-doc',
      name: tr('IPC баримт (Хүснэгт 7)'),
      service: ipcDoc.service,
      layer: ipcDoc.layer,
      url: IPC_DOC.url,
      kind: 'table',
      group: 'fin',
      aliases: [],
      styleSrc: [],
      views: sortViews(['finance']),
      purpose: () => tr('IPC бүрийн нийт дүн, суутгал (урьдчилгаа эргэн төлөлт, хяналт, барьцаа…), гүйцэтгэгчид төлөх дүн, ажлын үе, гарын үсэг.'),
      chain: () => [
        S(tr('Төлөгдөөгүй бөглөлтийн нийлбэрээс IPC үүсгэнэ (ipcCreate)')),
        S(`${ipcDoc.service}/${ipcDoc.layer}`),
        { label: tr('Баталгаажуулахад төлбөрийн мөр (ipcApprove)'), ref: 'ho-ipc' },
      ],
      editors: () => [
        { cap: 'ipcCreate', text: tr('IPC үүсгэх') },
        { cap: 'ipcApprove', text: tr('IPC баталгаажуулах') },
      ],
    },
  ];
}

/* ══════════════════ Хуваарь ══════════════════ */

function huvaariEntries(): CatEntry[] {
  const ob = parseUrl(HUVAARI_OBYEM);
  return [
    {
      id: 'huvaari-obyem',
      name: tr('Хуваарийн сарын обьём'),
      service: ob.service,
      layer: ob.layer,
      url: HUVAARI_OBYEM,
      kind: 'table',
      group: 'huvaari',
      aliases: [],
      styleSrc: [],
      views: sortViews(['huvaari', 'guitsetgel']),
      purpose: () => tr('Ажил × блок × сар бүрийн төлөвлөсөн обьём — нийлбэр нь төлөвлөсөн обьёмтой тэнцүү.'),
      chain: () => [
        S(tr('Гүйцэтгэгч (plan) хуанли дээр чирж, сарын обьём тохируулна')),
        S(tr('«Батлуулах»'), 'huvaari-batlah'),
        S(tr('Батлагч (planApprove) батална')),
        S(tr('энэ хүснэгт (сар × блок мөр)')),
        S(tr('Хуваарь · Гүйцэтгэл бөглөх (төлөвлөгөөт хувь)')),
      ],
      editors: () => [{ cap: 'planApprove', text: tr('Батлахад бичигдэнэ') }],
    },
    {
      id: 'huvaari-batlah',
      name: tr('Хуваарь батлах урсгал'),
      service: 'Guitsetgel_talbe',
      layer: '192',
      url: `${GUITS}/192`,
      kind: 'table',
      group: 'huvaari',
      aliases: [],
      styleSrc: [],
      views: sortViews(['huvaari', 'huvaariBatlah']),
      purpose: () => tr('Батлагдаагүй хуваарийн санал — батлагдтал эх хуваарь хөдлөхгүй.'),
      chain: () => [
        S(tr('Гүйцэтгэгч (plan) зохионо')),
        S(tr('Ноорог (Guitsetgel_talbe / 191 · plan:…)'), 'draft'),
        S(tr('«Батлуулах» → энэ хүснэгт (Хүлээгдэж буй)')),
        S(tr('Батлагч (planApprove) батлах / буцаах')),
        { label: tr('Bagts_* огноо'), ref: 'bagts:b1_9f', with: [{ label: tr('Сарын обьём'), ref: 'huvaari-obyem' }] },
      ],
      editors: () => [
        { cap: 'plan', text: tr('Хуваарь төлөвлөх') },
        { cap: 'planApprove', text: tr('Хуваарь батлах') },
        { cap: '__huvaari__', text: tr('Багцын хуваарилалт') },
      ],
    },
    {
      id: 'ajil-batlah',
      name: tr('Нэмэлт ажил батлах урсгал'),
      service: 'Guitsetgel_talbe',
      layer: '189',
      url: `${GUITS}/189`,
      kind: 'table',
      group: 'huvaari',
      aliases: [],
      styleSrc: [],
      views: sortViews(['huvaari', 'ajilBatlah', 'guitsetgel']),
      purpose: () => tr('Гэрээний хамрах хүрээнд шинээр нэмэх ажлын мөр — батлагдтал үндсэн өгөгдөлд орохгүй.'),
      chain: () => [
        S(tr('Менежер (addRow) Хуваарь дээр мөр нэмнэ')),
        S(tr('энэ хүснэгт (Хүлээгдэж буй)')),
        S(tr('Батлагч (ajilApprove) батална')),
        S(tr('Bagts_* шинэ жааз (бүх мөртэй хуулбар)'), 'bagts:b1_9f'),
      ],
      editors: () => [
        { cap: 'addRow', text: tr('Мөр нэмэх') },
        { cap: 'ajilApprove', text: tr('Нэмэлт ажил батлах') },
        { cap: '__ajil__', text: tr('Багцын хуваарилалт') },
      ],
    },
  ];
}


/* ══════════════════ Зөвшөөрөл · ХАБЭА · Эрх ══════════════════ */

function otherEntries(): CatEntry[] {
  const zv = parseUrl(ZOV_URL);
  const lb = parseUrl(HABEA.labor.url);
  const et = `${GONE_AGOL}/Selbe_ET_20260721/FeatureServer`;
  return [
    {
      id: 'zovshoorol',
      name: tr('Багцын ажлын зөвшөөрлийн бүртгэл'),
      service: zv.service,
      layer: zv.layer,
      url: ZOV_URL,
      kind: 'table',
      group: 'zov',
      aliases: [],
      styleSrc: [],
      views: sortViews(['zovshoorol', 'schem', 'tailan']),
      purpose: () => tr('Багц бүрийн зөвшөөрөл — шат, төлөв, огноо, шийдвэрлэх байгууллага.'),
      chain: () => [
        S(tr('Зөвшөөрөл хариуцагч (zovshoorol эрх) бүртгэнэ · засна')),
        S(tr('энэ хүснэгт (шууд)')),
        S(tr('Зөвшөөрөл · Схем · Тайлан')),
      ],
      editors: () => [{ cap: 'zovshoorol', text: tr('Зөвшөөрөл засах') }],
    },
    {
      id: 'habea:labor',
      name: tr('Өдрийн ажилтан, техникийн тоо'),
      service: lb.service,
      layer: lb.layer,
      url: HABEA.labor.url,
      kind: 'layer',
      group: 'habea',
      aliases: [],
      styleSrc: [],
      env: 'NEXT_PUBLIC_HABEA_LABOR_SVC',
      views: sortViews(['habea', 'gdash', 'tailan']),
      purpose: () => tr('Гүйцэтгэгч бүрийн өдрийн ажилтан, хүн-цаг, техникийн тоо.'),
      chain: () => [
        S(tr('Талбайн ажилтан Survey123 маягт бөглөнө')),
        S(tr('давхарга')),
        S(tr('ХАБЭА · Дашбоард')),
      ],
      editors: NONE,
    },
    ...HABEA.registers.items.filter((it) => it.table != null).map((it): CatEntry => {
      const url = `${HABEA.registers.url}/${it.table}`;
      const p = parseUrl(url);
      return {
        id: `habea:reg:${it.table}`,
        name: tr('ХАБ-ын бүртгэл — {0}', it.label),
        service: p.service,
        layer: p.layer,
        url,
        kind: 'table',
        group: 'habea',
        aliases: [],
        styleSrc: [],
        env: 'NEXT_PUBLIC_ENT_DATA',
        views: sortViews(['habea']),
        purpose: () => it.sum
          ? tr('Долоо хоног бүрийн тоо (огноогүй — долоо хоногийн дугаараар) — ХАБЭА-гийн «Бусад үзүүлэлт» карт.')
          : tr('ХАБ-ын баримтын бүртгэл (огноотой мөр) — ХАБЭА-гийн «Бусад үзүүлэлт» картад долоо хоногоор тоологдоно.'),
        chain: () => [
          S(tr('ХАБЭА-гийн өгөгдөл оруулагч (habeaData эрх) «+ Нэмэх» маягтаар — Enterprise-д нэвтэрч')),
          S(tr('энэ хүснэгт (шууд, Enterprise)')),
          S(tr('ХАБЭА · «Бусад үзүүлэлт»')),
        ],
        editors: () => [{ cap: 'habeaData', text: tr('ХАБЭА-гийн бүртгэл оруулах') }],
      };
    }),
    {
      id: 'habea:waste',
      name: tr('Хог хаягдал — долоо хоногийн рейс'),
      service: parseUrl(HABEA.waste.url).service,
      layer: parseUrl(HABEA.waste.url).layer,
      url: HABEA.waste.url,
      kind: 'table',
      group: 'habea',
      aliases: [],
      styleSrc: [],
      env: 'NEXT_PUBLIC_ENT_DATA',
      views: sortViews(['habea']),
      purpose: () => tr('Хаягдлын төрөл × долоо хоног, багц бүрийн рейсийн тоо — ХАБЭА-гийн «Хог хаягдал» карт.'),
      chain: () => [
        S(tr('ХАБЭА-гийн өгөгдөл оруулагч (habeaData эрх) «+ Нэмэх» маягтаар — Enterprise-д нэвтэрч')),
        S(tr('энэ хүснэгт (шууд, Enterprise)')),
        S(tr('ХАБЭА · «Хог хаягдал»')),
      ],
      editors: () => [{ cap: 'habeaData', text: tr('ХАБЭА-гийн бүртгэл оруулах') }],
    },
    {
      id: 'perms',
      name: tr('Хэрэглэгчийн эрх ба хуваарилалт'),
      service: 'Selbe_Permissions',
      layer: 'permissions',
      url: null,
      kind: 'table',
      group: 'sys',
      aliases: [],
      styleSrc: [],
      views: [],
      purpose: () => tr('Хэн ямар харагдац, эрх, урсгалын шат, багцын хүрээтэй — нэвтрэх бүрд уншигдана.'),
      chain: () => [
        S(tr('Эрхийн хүснэгтийн супер админ «Хэрэглэгч ба эрх» самбараас засна')),
        S(tr('энэ хүснэгт (мөрийн төрлөөр)')),
        S(tr('Нэвтрэхэд эрх, харагдац, шат тогтоно')),
      ],
      editors: () => [
        { text: tr('Эрхийн хүснэгтийн супер админ') },
        { cap: 'docsGroups', text: tr('Баримтын сангийн бүлэг — зөвхөн баримтын бүлгийн мөр') },
      ],
      rows: () => [
        { key: '<хэрэглэгч>', text: tr('Үүрэг ба харагдах харагдацууд') },
        { key: '__flow__:', text: tr('Гүйцэтгэлийн урсгалын томилгоо — шат ба багц') },
        { key: '__cap__:', text: tr('Нэмэлт эрхүүд (finEdit, plan, gazar …)') },
        { key: '__huvaari__:', text: tr('Хуваарийн багцын хуваарилалт') },
        { key: '__obyem__:', text: tr('Инженерийн обьёмын багцын хуваарилалт') },
        { key: '__chanar__:', text: tr('Чанарын баримтын багцын хуваарилалт') },
        { key: '__ajil__:', text: tr('Нэмэлт ажлын багцын хуваарилалт') },
        { key: '__butets__:', text: tr('Дэд бүтцийн засварын багцын хуваарилалт') },
        { key: '__habea__:', text: tr('ХАБЭА харах багцын хуваарилалт') },
        { key: '__type__:', text: tr('Эрхийн төрлийн загвар') },      ],
      note: () => tr('Хүснэгтийг super админ анх нэвтрэхэд код өөрөө үүсгэнэ; бүх харагдац (нэвтрэлт) уншина.'),
    },
    {
      id: 'et-closed',
      name: tr('Хуучин ерөнхий төлөвлөгөөний үйлчилгээ (Ерөнхий төлөвлөгөө 07-21)'),
      service: 'Selbe_ET_20260721',
      layer: null,
      url: et,
      kind: 'layer',
      group: 'plan',
      aliases: [],
      styleSrc: [],
      views: [],
      purpose: () => tr('Устгагдсан үйлчилгээ — өгөгдөл Enterprise-ийн selbe_ET-ээс уншигдана.'),
      chain: () => [S(tr('Устгагдсан (400)')), S(tr('selbe_ET руу шилжсэн'), 'lyr:et:24')],
      editors: NONE,
      closed: true,
    },
  ];
}

/* ══════════════════ 3D ба зураг ══════════════════ */

function imgEntries(): CatEntry[] {
  type Src = { id: string; title: string; url: string; kind: CatKind; views: ViewKey[]; allMaps?: true; purpose: () => string };
  const list: Src[] = [
    {
      id: 'img:ortho', title: IMAGERY.title, url: IMAGERY.url, kind: 'image', views: [], allMaps: true,
      purpose: () => tr('Агаарын зураг (ортофото) — 2D газрын зургийн суурь.'),
    },
    ...(IRGED_ROAD.url ? [{
      id: 'img:road', title: IRGED_ROAD.title, url: IRGED_ROAD.url, kind: 'image' as const, views: ['irged' as const],
      purpose: () => tr('Замын вектор тайл — иргэдэд хүрэх үр өгөөжийн суурь.'),
    }] : []),
    {
      id: 'img:elev', title: tr('Өндрийн загвар'), url: ELEVATION_URL, kind: 'image', views: [], allMaps: true,
      purpose: () => tr('Газрын гадаргын өндрийн загвар — 3D горимын суурь.'),
    },
    ...MESH_VERSIONS.new.layers.map((l) => ({
      id: `mesh:${l.key}`, title: l.title, url: l.url, kind: '3d' as const, views: [], allMaps: true as const,
      purpose: () => tr('Нисгэгчгүй онгоцны нислэгээр бүтээсэн 3D бодит загвар (меш).'),
    })),
    ...SCENE.layers.map((l) => ({
      id: `mesh:${l.key}`, title: l.title, url: l.url, kind: '3d' as const, views: [], allMaps: true as const,
      purpose: () => tr('Нисгэгчгүй онгоцны нислэгээр бүтээсэн 3D бодит загвар (меш).'),
    })),
    ...IRGED_SCENE.layers.map((l) => ({
      id: `mesh:${l.key}`, title: l.title, url: l.url, kind: '3d' as const, views: ['irged' as ViewKey],
      purpose: () => tr('Иргэдэд хүрэх үр өгөөжийн «өмнө» байдлын 3D бодит загвар.'),
    })),
    ...BIM.layers.map((l) => ({
      id: l.key, title: l.title, url: l.url, kind: '3d' as const, views: [], allMaps: true as const,
      purpose: () => tr('Барилгын BIM загвар (3D хавтан) — багц, блокоор.'),
    })),
  ];
  return list.map((x) => {
    const p = parseUrl(x.url);
    return {
      id: x.id,
      name: x.title,
      service: p.service,
      layer: p.layer,
      url: x.url,
      kind: x.kind,
      group: 'img' as const,
      aliases: [],
      styleSrc: [],
      ...(x.id === 'img:elev' ? {} : { env: 'NEXT_PUBLIC_ENT_DATA' }),
      views: sortViews(x.views),
      ...(x.allMaps ? { allMaps: true as const } : {}),
      purpose: x.purpose,
      chain: () => x.id === 'img:elev' ? [
        S(tr('Esri-гийн нийтийн өндрийн үйлчилгээ (гадаад)')),
        S(tr('3D горимын гадаргуу')),
      ] : [
        S(tr('Нислэг / загварчлал → ArcGIS Enterprise-д нийтэлнэ')),
        S(x.kind === '3d' ? tr('3D үйлчилгээ') : tr('зургийн үйлчилгээ')),
        S(x.allMaps ? tr('Бүх газрын зураг') : tr('Газрын зураг')),
      ],
      editors: NONE,
    };
  });
}

/* ══════════════════ Нийт ══════════════════ */

let cache: { gen: number; list: CatEntry[] } | null = null;

/** Бүх мөр — бүлгийн дарааллаар. Хэл бүрд нэг удаа бүтээнэ. */
export function dataCatalog(): CatEntry[] {
  const gen = getLocaleGeneration();
  if (cache && cache.gen === gen) return cache.list;
  const all = [
    ...bagtsEntries(),
    ...guitsEntries(),
    ...finEntries(),
    ...huvaariEntries(),
    ...otherEntries(),
    ...registryEntries(),
    ...imgEntries(),
  ];
  const order = CAT_GROUPS.map((g) => g.key);
  const list = all
    .map((e, i) => ({ e, i }))
    .sort((a, b) => order.indexOf(a.e.group) - order.indexOf(b.e.group) || a.i - b.i)
    .map((x) => x.e);
  cache = { gen, list };
  return list;
}

/** Хайлтад орох бүх текст — нэр, хаяг, id, зориулалт, шатлал */
export function searchText(e: CatEntry): string {
  const steps = e.chain().flatMap((s) => [s.label, ...(s.with ?? []).map((w) => w.label)]);
  return [
    e.name, e.service, e.layer ?? '', e.id, ...e.aliases, ...e.styleSrc, e.env ?? '',
    e.purpose(), ...steps, ...e.editors().map((x) => `${x.cap ?? ''} ${x.text}`),
  ].join(' ').toLowerCase();
}
