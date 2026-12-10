/**
 * MILESTONE ТАВИХ, ЗАСАХ ЭРХ (2026-12-08, хэрэглэгч: «төлөвлөлтийн инженер болон төлөвлөлтийн ахлах инженер»).
 *
 * Гүйцэтгэлийн урсгалын `planner` (Төлөвлөлтийн инженер) эсвэл `director` (Төлөвлөлтийн ахлах инженер) шатанд ТЭР БАГЦАД
 * томилогдсон, «Зөвхөн харна» биш аккаунт. Бусад бүгд зөвхөн харна. Нэвтрэлт унтраалттай (локал dev), Node (тест),
 * шалгуурын горимд шалгахгүй — бусад бичилтийн хамгаалалттай нэг дүрэм (`writeGuard`).
 */
import { t as tr } from './i18nCore';
import { AUTH, bagtsKey, roleForUser } from './services';
import { bagtsFor, isViewOnly } from './guitsetgelAcl';
import { currentUser, writeGuardsOn } from './who';

const STAGES = ['planner', 'director'] as const;

/** Цэвэр шалгалт — `scopeOf(шат)`: `null` = бүх багц, `[]` = томилогдоогүй; `viewOnly(шат)` = зөвхөн харна */
export function milestoneAllowed(
  group: string,
  scopeOf: (stage: (typeof STAGES)[number]) => readonly string[] | null,
  viewOnly: (stage: (typeof STAGES)[number]) => boolean,
): boolean {
  const k = bagtsKey(group);
  return STAGES.some((st) => {
    if (viewOnly(st)) return false;
    const sc = scopeOf(st);
    return sc === null || (!!k && sc.some((g) => bagtsKey(g) === k));
  });
}

/** Энэ хэрэглэгч энэ багцад milestone тавьж, засаж чадах уу */
export function canMilestone(user: string | null | undefined, group: string): boolean {
  if (!writeGuardsOn() || typeof window === 'undefined' || !AUTH.appId) return true;
  if (!user) return false;
  if (roleForUser(user) === 'super') return true; // 2026-12-09 (хэрэглэгч): админ бүх багцад
  return milestoneAllowed(group, (st) => bagtsFor(user, st), (st) => isViewOnly(user, st));
}

/** Эрхгүй бол шиднэ — хадгалах функцийг шууд дуудсан ч хамгаална */
export function requireMilestone(group: string): void {
  if (canMilestone(currentUser(), group)) return;
  throw new Error(tr('Milestone тавих, засах эрхгүй — энэ багцын төлөвлөлтийн инженер эсвэл төлөвлөлтийн ахлах инженер л хийнэ.'));
}
