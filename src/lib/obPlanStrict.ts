/**
 * САРЫН ЗАДАРГААГ БИЧИГЧ ЗАМД УНШИХ — чимээгүй шугаман дүрэм рүү УНАХГҮЙ (2026-12-01, хэрэглэгчийн шийдвэр C27).
 *
 * Урьд нь батлах/архивлах/«ажил нэмэх»/«Улсын комисс» зам `try { loadPkgPlan } catch { null }` гэж алдааг залгиад
 * төлөвлөгөөт хувийг ОГНООНЫ ШУГАМАН дүрмээр бодож жаазанд БИЧДЭГ байв (жишээ: 01-01..03-31, задаргаа 100/100/800,
 * 02-28-нд сараар 20% — уншилт унавал 65.6% бичигдэнэ, хэнд ч мэдэгдэхгүй). Одоо:
 *   · нэг дахин оролдоно;
 *   · болохгүй бол хүснэгт ХООСОН гэдэг нь МЭДЭГДЭЖ байвал л (`countPlanRows() === 0`) задаргаагүйгээр үргэлжилнэ;
 *   · эс бөгөөс `PlanReadError` — дуудагч ЮУ Ч БИЧИХГҮЙ зогсоно.
 * `planProgress` / `projectPlanInputs`-ийн 2026-11-30-ны «уншигдаагүй бол failed» дүрэмтэй нэг утга.
 */
import { t as tr } from './i18nCore';
import type { PkgPlan } from './huvaariObyem';

/** Бичигч замын хэрэглэгчид харуулах алдаа — үг үсэг нь хэрэглэгчийн шийдвэрээр */
export const planReadErrorText = (): string => tr('Сарын задаргаа уншигдсангүй — юу ч бичсэнгүй. Дахин оролдоно уу.');

export class PlanReadError extends Error {
  constructor(cause?: unknown) {
    super(planReadErrorText());
    this.name = 'PlanReadError';
    (this as { cause?: unknown }).cause = cause;
  }
}

export interface PlanStrictDeps {
  load: (pkgKey: string) => Promise<{ plan: PkgPlan }>;
  count: () => Promise<number | null>;
  /** Дахин оролдохын өмнөх завсар (мс) — шалгалтад 0 */
  waitMs?: number;
}

/**
 * Багцын сарын задаргаа. `null` = хүснэгт хоосон гэдэг нь мэдэгдсэн (задаргаа байхгүй — шугаман дүрэм ЗӨВ).
 * Уншигдаагүй бол `PlanReadError` шиднэ.
 */
export async function loadPlanStrict(pkgKey: string, deps?: PlanStrictDeps): Promise<PkgPlan | null> {
  const d: PlanStrictDeps = deps ?? await import('./huvaariObyem').then((m) => ({ load: m.loadPkgPlan, count: m.countPlanRows }));
  let err: unknown;
  for (let i = 0; i < 2; i += 1) {
    try {
      return (await d.load(pkgKey)).plan;
    } catch (e) {
      err = e;
      const w = d.waitMs ?? 400;
      if (i === 0 && w > 0) await new Promise((r) => setTimeout(r, w));
    }
  }
  /* `countPlanRows` алдаандаа `null` буцаадаг — «мэдэхгүй» нь хоосон БИШ */
  let cnt: number | null = null;
  try { cnt = await d.count(); } catch { cnt = null; }
  if (cnt === 0) return null;
  console.warn(`[selbe] сарын задаргаа: ${pkgKey} уншигдсангүй (2 оролдлого) — бичихгүй`, err);
  throw new PlanReadError(err);
}

/**
 * ХАРАХ зам (хянагчийн дэлгэц) — шидэхгүй: уншигдаагүй бол `failed: true`, дуудагч анхааруулга гаргана.
 */
export async function loadPlanSoft(pkgKey: string, deps?: PlanStrictDeps): Promise<{ plan: PkgPlan | null; failed: boolean }> {
  try {
    return { plan: await loadPlanStrict(pkgKey, deps), failed: false };
  } catch {
    return { plan: null, failed: true };
  }
}
