/**
 * БАТЛАГДСАН ГҮЙЦЭТГЭЛИЙН ТҮҮХ — багцын «бодит · нэмэгдсэн · хүрсэн» хувь (2026-12-01, хэрэглэгч: «өмнөх гүйцэтгэлүүдийн
 * түүх» · «хувь нэг нэгээр маш удаан бодогдож байна» → «архиваас нэг дор бодох»). «Хяналтын хугацаа»-ны «Өмнөх гүйцэтгэлүүд».
 *
 * Гүйцэтгэл бүрийн хуудсыг тусад нь татахгүй: бөглөх хуудасны архивын «Б.» мөрийн түүх (`blockProgress.loadBlockHistory` ·
 * `loadInfraHistory` — самбар, тайлангийн НЭГ эх) дээр багцын жинлэсэн дунджийг (`weightOf` — `pkgProgressOf`-ийн дүрэм)
 * огнооны дарааллаар гүйлгэнэ:
 *   · бодит  — тэр гүйцэтгэлийн өдрийн (ба хуудасны) цэгүүдийг оруулахаас ӨМНӨХ багцын хувь;
 *   · хүрсэн — оруулсны ДАРААХ;  нэмэгдсэн = хүрсэн − бодит.
 * Нэг өдөрт багцын хоёр хуудас (9 · 12 давхар) батлагдсан бол хуудас тус бүрийн цэг тусдаа тооцогдоно (`sheet`).
 * Хуудас нь мэдэгдэхгүй хуучин нэртэй («Гүйцэтгэл · 2026.09.06») гүйцэтгэл — тэр өдрийн үлдсэн бүх цэг.
 * Аль ч гүйцэтгэлд хамаарахгүй цэг (хяналтын урсгалаас гадуурх засвар) өдрийнхөө ЭХЭНД орно — хэн нэгний өсөлт болохгүй.
 */
import { weightOf, type BlockHistory, type BlockUniverse } from '@/lib/blockProgress';

export type HistWork = {
  key: string;
  /** `bagtsKey` («БАГЦ1») — түүх ба хуваарийн түлхүүрийн угтвар */
  pkg: string;
  /** Гүйцэтгэлийн өдөр `YYYY-MM-DD` («Ажлын нэр»-ээс); задрахгүй бол `null` → хувь тодорхойгүй */
  day: string | null;
  /** Хуудасны түлхүүр (`Pkg.key`); хуучин нэртэй бол `null` */
  sheet: string | null;
};
export type HistGain = { before: number; inc: number; after: number };

/** «Гүйцэтгэл · 2026.11.30 · …» → `2026-11-30` */
export function fillDayOf(ajil: string): string | null {
  const m = /^Гүйцэтгэл · (\d{4})\.(\d{2})\.(\d{2})/.exec(ajil);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** ЦЭВЭР тооцоо (тестлэгдэнэ). Түүхэнд цэггүй өдрийн гүйцэтгэл — өсөлт 0 (бодит = хүрсэн). */
export function archiveGains(
  works: readonly HistWork[],
  hist: BlockHistory,
  universe: BlockUniverse,
  weights: ReadonlyMap<string, number> | null,
): Map<string, HistGain> {
  const out = new Map<string, HistGain>();
  const byPkg = new Map<string, HistWork[]>();
  for (const w of works) {
    if (!w.day) continue;
    const a = byPkg.get(w.pkg) ?? [];
    a.push(w);
    byPkg.set(w.pkg, a);
  }
  for (const [pk, list] of byPkg) {
    const keys = new Set<string>(universe.get(pk) ?? []);
    const pre = `${pk}|`;
    /** огноо → тэр өдрийн цэгүүд */
    const byDay = new Map<string, { key: string; pct: number | null; sheet: string }[]>();
    for (const [k, pts] of hist) {
      if (!k.startsWith(pre)) continue;
      keys.add(k);
      for (const p of pts) {
        const a = byDay.get(p.date) ?? [];
        a.push({ key: k, pct: p.pct, sheet: p.sheet ?? '' });
        byDay.set(p.date, a);
      }
    }
    for (const w of list) if (w.day && !byDay.has(w.day)) byDay.set(w.day, []);
    const all = [...keys];
    const wOf = weightOf(all, weights);
    let wsum = 0;
    for (const k of all) wsum += wOf(k);
    const state = new Map<string, number>();
    const mean = (): number => {
      if (!(wsum > 0)) return 0;
      let s = 0;
      for (const [k, v] of state) s += wOf(k) * v;
      return s / wsum;
    };
    const put = (p: { key: string; pct: number | null }) => { if (p.pct != null && Number.isFinite(p.pct)) state.set(p.key, p.pct); else state.delete(p.key); };
    for (const day of [...byDay.keys()].sort()) {
      let rest = byDay.get(day)!;
      const ws = list.filter((w) => w.day === day);
      const sheets = new Set(ws.map((w) => w.sheet).filter((x): x is string => !!x));
      const legacy = ws.filter((w) => !w.sheet);
      /* Хэнд ч хамаарахгүй цэг — өдрийн эхэнд (хуучин нэртэй гүйцэтгэл байвал тэд авна) */
      if (!legacy.length) {
        const mine = (p: { sheet: string }) => sheets.has(p.sheet) || (p.sheet === '' && sheets.size > 0);
        rest.filter((p) => !mine(p)).forEach(put);
        rest = rest.filter(mine);
      }
      for (const w of ws.filter((x) => !!x.sheet)) {
        const before = mean();
        /* хуудасны түлхүүргүй (хуучин кэш) цэг — тэр өдрийн эхний хуудаст */
        const take = rest.filter((p) => p.sheet === w.sheet || p.sheet === '');
        take.forEach(put);
        rest = rest.filter((p) => !take.includes(p));
        const after = mean();
        out.set(w.key, { before, inc: after - before, after });
      }
      legacy.forEach((w, i) => {
        const before = mean();
        if (i === 0) { rest.forEach(put); rest = []; }
        const after = mean();
        out.set(w.key, { before, inc: after - before, after });
      });
    }
  }
  return out;
}

/** Сүлжээний тал — архивын түүх (блоктой + блокгүй багц), хуваарь, жинг НЭГ удаа (кэштэй ачаалагчдаар) */
export async function loadArchiveGains(works: readonly HistWork[]): Promise<Map<string, HistGain>> {
  const bp = await import('@/lib/blockProgress');
  const [h, ih, u, iu, w] = await Promise.all([
    bp.loadBlockHistory(), bp.loadInfraHistory(), bp.loadBlockUniverse(), bp.loadInfraUniverse(), bp.loadBlockWeights().catch(() => null),
  ]);
  return archiveGains(works, new Map([...h, ...ih]), new Map([...u, ...iu]), w);
}
