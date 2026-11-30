/**
 * ГҮЙЦЭТГЭЛИЙН УРСГАЛЫН ЭРХИЙН ХҮСНЭГТ — НҮДНИЙ ЦЭВЭР ДҮРЭМ (2026-09-30).
 *
 * `GuitsetgelAcl` панел нь «багц × шат» хүснэгт болов: мөр = багц, багана =
 * шат, нүд бүрд тэр багцын тэр шатанд томилогдсон аккаунтууд. Гэхдээ
 * ХАДГАЛАЛТ нь (аккаунт, шат) хосоор (`guitsetgelAcl.Assign`, 2026-11-30: нэг аккаунт олон шатанд): мөр бүр
 * = нэг шат + багцын жагсаалт (эсвэл «бүх багц»). Тиймээс нүдэнд нэмэх/хасах бүрийг тэр аккаунтын ТЭР ШАТНЫ
 * мөрийн өөрчлөлт болгож хөрвүүлэх хэрэгтэй — энэ файл ЗӨВХӨН тэр хөрвүүлэлтийг хийнэ (бичилтгүй, UI-гүй, тестлэгдэнэ).
 */

import type { Stage } from './hyanalt';

/** «Бүх багц» — `guitsetgelAcl.ALL_BAGTS`-тай ижил (тестээр батлагдана) */
export const GRID_ALL = '*';

/** Аккаунтын одоогийн томилгоо (байхгүй бол null) */
export type CellCur = { stage: Stage; bagts: string[] } | null | undefined;

/** Нүдний үйлдлийг аккаунтын мөрийн өөрчлөлт болгосон төлөвлөгөө */
export type CellPlan =
  /** Өөрчлөлтгүй (аль хэдийн хамарсан / энэ нүдэнд байхгүй) */
  | { kind: 'none' }
  /** Шинэ томилгоо (энэ шатанд) — эрх олгоно; бусад шат хэвээр (2026-11-30) */
  | { kind: 'create'; stage: Stage; bagts: string[] }
  /** Ижил шатны багц солих — эрх хөндөхгүй (grant=false) */
  | { kind: 'set'; stage: Stage; bagts: string[] }
  /** «Бүх багц» → ил жагсаалт — асууна, grant=false */
  | { kind: 'narrow'; stage: Stage; bagts: string[] }
  /** Томилгоог бүхэлд нь хасах — ✕-ийн зам (`flowDropOp`) */
  | { kind: 'drop'; stage: Stage };

const hasAll = (b: string[]): boolean => b.includes(GRID_ALL);

/**
 * Энэ аккаунт (pkg, stage) нүдийг хамардаг уу.
 * `'all'` — «бүх багц»-аар; `'pkg'` — тэр багцаар ил; null — үгүй.
 * `pkg === GRID_ALL` («Бүх багц» мөр) бол зөвхөн «бүх багц»-тай нь хамарна.
 */
export function cellHolds(cur: CellCur, stage: Stage, pkg: string): 'all' | 'pkg' | null {
  if (!cur || cur.stage !== stage) return null;
  if (hasAll(cur.bagts)) return 'all';
  if (pkg === GRID_ALL) return null;
  return cur.bagts.includes(pkg) ? 'pkg' : null;
}

/** (pkg, stage) нүдэнд аккаунт НЭМЭХ */
export function planCellAdd(cur: CellCur, stage: Stage, pkg: string): CellPlan {
  if (!cur || cur.stage !== stage) return { kind: 'create', stage, bagts: [pkg] };
  if (hasAll(cur.bagts)) return { kind: 'none' };
  if (pkg === GRID_ALL) return { kind: 'set', stage, bagts: [GRID_ALL] };
  if (cur.bagts.includes(pkg)) return { kind: 'none' };
  return { kind: 'set', stage, bagts: [...cur.bagts, pkg] };
}

/**
 * (pkg, stage) нүднээс аккаунт ХАСАХ.
 * @param allPkgs бүх багцын жагсаалт (`PKG_GROUPS`) — «бүх багц»-ыг ил болгоход
 */
export function planCellRemove(cur: CellCur, stage: Stage, pkg: string, allPkgs: readonly string[]): CellPlan {
  const held = cellHolds(cur, stage, pkg);
  if (!cur || !held) return { kind: 'none' };
  /* «Бүх багц» мөрнөөс хасах = «бүх багц»-ыг цуцлах; хоосон жагсаалт байхгүй тул бүхэлд нь */
  if (pkg === GRID_ALL) return { kind: 'drop', stage };
  const base = held === 'all' ? [...allPkgs] : cur.bagts;
  const left = base.filter((b) => b !== pkg && b !== GRID_ALL);
  if (!left.length) return { kind: 'drop', stage };
  return held === 'all' ? { kind: 'narrow', stage, bagts: left } : { kind: 'set', stage, bagts: left };
}

/** Шийдвэрлэх шатууд — `hyanalt.REVIEW_STAGES`-тай ИЖИЛ дараалал (тестээр батлагдана) */
export const GRID_REVIEW: readonly Stage[] = ['engineer', 'manager', 'planner', 'director', 'head', 'chief'];

/**
 * ӨӨРИЙГӨӨ БАТЛАХ ДҮРМЭЭР ЗААВАЛ ГАЦАХ ШАТУУД — нэг багцад (2026-11-30, аудит).
 *
 * Нэг аккаунт олон шатанд томилогдох болсон тул «шийдвэрлэх аккаунт байна» гэдэг нь хангалтгүй: `hyanaltStore.selfApprovalDeny`
 * нэг илгээлтийг нэг хүн ХОЁР шатанд батлахыг, `submitterDeny` өөрийн илгээснийг хянахыг хориглоно. Тиймээс шат бүрт
 * ӨӨР ӨӨР хүн хэрэгтэй: өмнөх шатуудад давхардалгүй оноосон хүмүүсээс өөр хүн `st`-д олдохгүй бол ажил `st` дээр ЗААВАЛ гацна.
 * Гүйцэтгэгчийн (`company`) шатанд ГАНЦ хүн байвал илгээгч нь үргэлж тэр тул түүнийг хяналтын шатуудаас хасна.
 * `deciders` — шат бүрийн ШИЙДВЭРЛЭХ («Зөвхөн харна» биш, идэвхтэй) аккаунтууд. Хоосон шатыг энд тэмдэглэхгүй (тусдаа дүрэм).
 * Энэ нь ЗААВАЛ гацах тохиолдол л: хүрэлцэх хүн байсан ч өмнөх шатанд «буруу» хүн баталбал гацаж болно — үүнийг тэмдэглэхгүй.
 */
export function selfLockedStages(deciders: Partial<Record<Stage, readonly string[]>>): Set<Stage> {
  const lc = (u: string) => u.trim().toLowerCase();
  const company = [...new Set((deciders.company ?? []).map(lc))];
  const sole = company.length === 1 ? company[0] : null;
  const cand = GRID_REVIEW.map((st) => [...new Set((deciders[st] ?? []).map(lc))].filter((u) => u !== sole));
  const out = new Set<Stage>();
  /* Хоёр талт тааруулалт (Kuhn) — шат ↔ хүн */
  const owner = new Map<string, number>();
  const tryStage = (i: number, seen: Set<string>): boolean => {
    for (const u of cand[i]) {
      if (seen.has(u)) continue;
      seen.add(u);
      const j = owner.get(u);
      if (j === undefined || tryStage(j, seen)) { owner.set(u, i); return true; }
    }
    return false;
  };
  for (let i = 0; i < GRID_REVIEW.length; i += 1) {
    /* Хоосон шат — «аккаунт алга» дүрэм тусад нь тэмдэглэнэ; энд алгасаж дараагийн шатуудыг үргэлжлүүлэн шалгана */
    if (!(deciders[GRID_REVIEW[i]] ?? []).length) continue;
    /* Өмнөх шатуудад оноогдсон хүмүүсээс ӨӨР хүн олдохгүй → энэ шатны хүн бүр давхар томилогдсон, ажил энд гацна */
    if (!tryStage(i, new Set())) out.add(GRID_REVIEW[i]);
  }
  return out;
}
