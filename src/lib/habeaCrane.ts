/**
 * ЦАМХАГТ КРАН ↔ АЮУЛТАЙ БҮС — холбоосын түлхүүр (кран 194 `orig_oid` ↔ бүс 195 `orig_fid`).
 *
 * 2026-11-30 (аудит, амьд өгөгдөлд илэрсэн): `orig_oid` хоосон краны нөөц түлхүүр нь өөрийн `objectid` байсан. Тэр тоо
 * ӨӨР краны `orig_oid`-той давхцвал хоёр кран нэг бүсийг «өөрийнх» гэж үзэж — буусан краны саарал өнгө идэвхтэй краны
 * аюултай бүсэд буух, бүсийг дарахад өөр кран сонгогдох, багцаар шүүхэд өөр краны бүс харагдах алдаа гарч байв.
 *
 * Дүрэм: `orig_oid` байвал түүгээр; хоосон бол `objectid` — ЗӨВХӨН ямар ч краны `orig_oid`-той давхцахгүй үед.
 * Давхцвал холбоосгүй (0): буруу бүс зурахаас бүсгүй нь дээр. JSX-гүй тул Node шалгуурт шууд ачаалагдана.
 */

export type CraneKeyIn = { oid: number; origOid: number };

/** `objectid` → бүсийн `orig_fid` түлхүүр (0 = холбоосгүй) */
export function craneLinks(rows: readonly CraneKeyIn[]): Map<number, number> {
  const orig = new Set(rows.map((r) => r.origOid).filter((o) => o > 0));
  const out = new Map<number, number>();
  for (const r of rows) {
    if (!(r.oid > 0)) continue;
    out.set(r.oid, r.origOid > 0 ? r.origOid : orig.has(r.oid) ? 0 : r.oid);
  }
  return out;
}

/**
 * Бүсийн `orig_fid` → краны `objectid` (0 = олдсонгүй). Нэг түлхүүртэй олон кран (өгөгдлийн давхардал) бол ХАМГИЙН БАГА
 * `objectid` — жагсаалтын дарааллаас хамаарахгүй, тогтвортой.
 */
export function craneByLink(cranes: readonly { oid: number; link: number }[], fid: number): number {
  if (!(fid > 0)) return 0;
  let best = 0;
  for (const c of cranes) if (c.link === fid && c.oid > 0 && (best === 0 || c.oid < best)) best = c.oid;
  return best;
}
