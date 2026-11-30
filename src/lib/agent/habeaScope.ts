/**
 * AI ТУСЛАХ — «ХАБЭА — багцаар харах» ХҮРЭЭ (2026-11-30, аудит).
 *
 * Урьд нь агент эх сурвалжийг ЗӨВХӨН харагдацын эрхээр (`registry.allowedLayers`) шийддэг тул ХАБЭА хуудсан дээр
 * «Багц 1»-ээр хязгаарлагдсан гүйцэтгэгч туслахаас «Багц 2-ын осол» гэж асуухад бусад багцын осол, кран, хүн хүчийг
 * хариулж байв. Одоо ХАБЭА-ийн эх сурвалж бүрт хуудастай ИЖИЛ хүрээ (`habeaViewScope`):
 *   · `null` (хязгааргүй)            → шүүлтгүй;
 *   · `[]` (эрх уншигдаагүй/эвдэрсэн/оноогдоогүй), нэвтэрсэн хэрэглэгч тодорхойгүй → ТАТГАЛЗАНА (fail-closed);
 *   · `[…]` багцууд                   → хуудасны газрын зурагтай ижил `objectid IN (…)` (багцын түлхүүр `habeaPkgKey`):
 *       осол — `incRaw` («Бусад» → `<field>_other`), кран — `багц`, аюултай бүс — краны холбоос (`craneLinks`),
 *       үзлэг — `loadUzlegBoth` мөрийн `bagtsK`, үл нийцэл — `loadActions` мөрийн `pkgK`.
 *     Мөрөөр нь багцад хуваах боломжгүй эх (`ds:habea` — өдрийн нэгдсэн тайлан бүх гүйцэтгэгчтэй) → ТАТГАЛЗАНА.
 */
import { t as tr } from '@/lib/i18nCore';
import { AUTH, HABEA } from '@/lib/services';
import { HABEA_UZLEG_LAYER_ID } from '@/lib/services/groups';
import { queryFeatures, type Row } from '@/lib/query';
import { currentUser } from '@/lib/who';
import { craneLinks } from '@/lib/habeaCrane';

/**
 * «Осол, зөрчил» (`habea:osol`) — ХООСОН НООРГИЙГ ХАСАХ хатуу шүүлт (2026-11-30, аудит): хуудас ба тайлангийн
 * `isBlankIncident` (төрөл, багц, огноо ГУРВУУЛАА хоосон) — урьд нь туслах түүнийг ч тоолж KPI-ээс их тоо хэлдэг байв.
 */
export const HABEA_INC_BASE_WHERE = ((I) => [
  `(${I.turul} IS NOT NULL AND ${I.turul} <> '')`,
  `(${I.bagts} IS NOT NULL AND ${I.bagts} <> '')`,
  `${I.ognoo} IS NOT NULL`,
].join(' OR '))(HABEA.incident.fields);

/** ХАБЭА-ийн эх сурвалж мөн үү — `habea:*` давхарга ба `ds:habea` */
export const isHabeaSource = (id: string): boolean => id.startsWith('habea:') || id === 'ds:habea';

export type HabeaRestrict = { where: string } | { deny: string } | null;

/** Хүрээ ба мөрийн ачаалагч — шалгуурт сольж болно */
export type HabeaScopeDeps = {
  scope: () => Promise<readonly string[] | null>;
  /** id → [objectid, багцын түлхүүр][] (осол · кран · үзлэг · үл нийцэл); `null` = энэ эх мөрөөр шүүгдэхгүй */
  rows: (id: string, url: string) => Promise<{ oid: number; pkgK: string }[] | null>;
  /** Аюултай бүс — краны `objectid`, `orig_oid`, багцын түлхүүр */
  cranes: () => Promise<{ oid: number; origOid: number; pkgK: string }[]>;
};

const nn = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const sameUrl = (a: string, b: string) => a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();

export const habeaDenyMsg = (): string =>
  tr('ХАБЭА-ийн энэ мэдээллийг таны «ХАБЭА — багцаар харах» эрхээр AI туслах уншихгүй (багц оноогдоогүй, эрхийн мэдээлэл уншигдаагүй эсвэл эх нь багцаар хуваагддаггүй).');

/**
 * Нэвтэрсэн хэрэглэгч ТОДОРХОЙГҮЙ үеийн хүрээ (шалгуурт экспортлов).
 *   · нэвтрэлт унтраалттай → `undefined` (хуудасны `habeaViewScope` шийднэ — хязгааргүй);
 *   · браузер → `[]` (fail-closed: хязгааргүй гэж ҮЗЭХГҮЙ);
 *   · Node (Telegram бот, `tools/live-ask.mjs`) → `null`. 2026-11-30 (аудит): тэнд порталын нэвтэрсэн хэрэглэгч гэж
 *     ОГТ байхгүй (`setCurrentUser` зөвхөн `AuthGate`-д) тул урьд нь ХАБЭА-ийн эх бүр ХҮН БҮРД татгалзагддаг байв. Ботын
 *     хандалтыг өөрийнх нь харагдацын хүрээ (`scope`) шийднэ — `who.requireCap`-ийн Node дүрэмтэй ижил.
 */
export const unknownUserScope = (authOn: boolean, browser: boolean): readonly string[] | null | undefined =>
  (!authOn ? undefined : browser ? [] : null);

const defaultDeps = (): HabeaScopeDeps => ({
  scope: async () => {
    const user = currentUser();
    if (!user) {
      const s = unknownUserScope(!!AUTH.appId, typeof window !== 'undefined');
      if (s !== undefined) return s;
    }
    const { habeaViewScope } = await import('@/modules/habeaScope');
    return habeaViewScope(user);
  },
  rows: async (id, url) => {
    const { habeaPkgKey } = await import('@/modules/habeaUzleg');
    if (id === 'habea:osol') {
      const { incRaw } = await import('@/lib/habeaIncident');
      const I = HABEA.incident.fields;
      const rows: Row[] = await queryFeatures(HABEA.incident.url, { outFields: ['*'], orderBy: 'objectid ASC' });
      return rows.map((r) => ({ oid: nn(r.objectid), pkgK: habeaPkgKey(incRaw(r, I.bagts)) }));
    }
    if (id === 'habea:crane') {
      const C = HABEA.crane.fields;
      const rows: Row[] = await queryFeatures(HABEA.crane.url, { outFields: [C.oid, C.bagts], orderBy: `${C.oid} ASC` });
      return rows.map((r) => ({ oid: nn(r[C.oid]), pkgK: habeaPkgKey(r[C.bagts]) }));
    }
    if (id === 'habea:action') {
      const { loadActions } = await import('@/modules/HabeaAction');
      return (await loadActions()).map((r) => ({ oid: r.oid, pkgK: r.pkgK }));
    }
    const kind = (Object.entries(HABEA_UZLEG_LAYER_ID) as [keyof typeof HABEA_UZLEG_LAYER_ID, string][]).find(([, v]) => v === id)?.[0];
    /* Давхаргын хаяг маягтын эх хаягтай таарахгүй бол objectid нь өөр — шүүхгүй, татгалзана */
    if (kind && sameUrl(HABEA.uzleg[kind].url, url)) {
      const { loadUzlegBoth } = await import('@/modules/habeaUzleg');
      return (await loadUzlegBoth(kind)).rows.map((r) => ({ oid: r.oid, pkgK: r.bagtsK }));
    }
    return null;
  },
  cranes: async () => {
    const { habeaPkgKey } = await import('@/modules/habeaUzleg');
    const C = HABEA.crane.fields;
    const rows: Row[] = await queryFeatures(HABEA.crane.url, { outFields: [C.oid, C.link, C.bagts], orderBy: `${C.oid} ASC` });
    return rows.map((r) => ({ oid: nn(r[C.oid]), origOid: nn(r[C.link]), pkgK: habeaPkgKey(r[C.bagts]) }));
  },
});

const inList = (field: string, ids: number[]): string => (ids.length ? `${field} IN (${ids.join(',')})` : '1=0');

/**
 * Эх сурвалжийн ХҮРЭЭНИЙ шүүлт — ХАБЭА биш бол `null`. Ачаалал унавал шиднэ (`runTool` «ArcGIS алдаа» гэж ил хэлнэ —
 * хязгааргүй болж унахгүй).
 */
export async function habeaRestriction(
  src: { id: string; url: string; oidField: string },
  deps: Partial<HabeaScopeDeps> = {},
): Promise<HabeaRestrict> {
  if (!isHabeaSource(src.id)) return null;
  const d = { ...defaultDeps(), ...deps };
  const scope = await d.scope();
  if (scope === null) return null;
  if (!scope.length) return { deny: habeaDenyMsg() };
  if (src.id === 'habea:buffer') {
    const all = await d.cranes();
    const links = craneLinks(all);
    const mine = all.filter((c) => scope.includes(c.pkgK)).map((c) => links.get(c.oid) ?? 0).filter((l) => l > 0);
    return { where: inList(HABEA.crane.fields.bufferLink, [...new Set(mine)]) };
  }
  const rows = await d.rows(src.id, src.url);
  if (!rows) return { deny: habeaDenyMsg() };
  return { where: inList(src.oidField, rows.filter((r) => r.oid > 0 && scope.includes(r.pkgK)).map((r) => r.oid)) };
}
