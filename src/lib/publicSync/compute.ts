/**
 * НИЙТИЙН ВЭБИЙН ХҮСНЭГТҮҮД — ЦЭВЭР ТООЦООЛОЛ (2026-11-03).
 *
 * selbecity.mn-д өгөх 6 хүснэгтийн мөрүүдийг системийн ИЖИЛ эхээс бодно (өөр томьёо БИШ):
 *   · явц — «Төсөл төлөвлөгөө биелэлт» (`computePlan`): төслийн нийт = үндэс мөрийн S, барилга угсралт = тэр үе
 *     шатны S, багц/блок = модны мөр; инженерийн багц — бөглөх хуудасны бүлэг (gun 1);
 *   · санхүү — үндэс мөрийн E (урьдчилсан төсөвт өртөг), HO-ийн олгосон (`sumPaid`);
 *   · хүн хүч — ХАБЭА маягтын сүүлийн өдөр (`groupDays`), компани бүр + нийт;
 *   · газар — нэгж талбарын тоо/чөлөөлсөн, зөвхөн төслийн нийтээр (`loadLandStatus`, 2026-11-11);
 *   · нийгэм — модны «Барилга угсралт ажил» салааны «Нийгмийн дэд бүтэц» хэсгийн хүүхдүүд; эх үүсвэр — `SOURCE_FS`.
 * Хэрэглэгчийн дүрэм: хэмжилтгүй явц = 0 (null биш); архивгүй — мөр дарж бичигдэнэ; `tolov` талбар байхгүй.
 */
import { planPkgProgress, type ProjectPlan } from '@/lib/projectPlanInputs';
import { moneySums, packagesAverage, planPkgKey, type PlanNode, type PlanPkgProgress, type PlanValues } from '@/lib/projectPlan';
import { WORKFORCE_LOOKBACK_DAYS, isReported, ubDayKey, type WorkforceDay } from '@/lib/ceo/workforce';
import type { LandStatus } from '@/lib/land';
import { HABEA, SOURCE_FS, buildingKey, isPkgRange, pkgKeyOf } from '@/lib/services';

export type PubVal = string | number | null;
export type PubRow = Record<string, PubVal>;
export type PublicTables = {
  hunHuch: PubRow[];
  sanhuu: PubRow[];
  guitsetgel: PubRow[];
  gazar: PubRow[];
  niigem: PubRow[];
  ehUusver: PubRow[];
};

/** Мөрийн ТҮЛХҮҮР талбарууд — upsert (`sanhuu` нэг мөр: түлхүүргүй) */
export const PUBLIC_KEYS: Record<keyof PublicTables, readonly string[]> = {
  hunHuch: ['bagts_kod', 'guitsetgegch_ner'],
  sanhuu: [],
  guitsetgel: ['kod'],
  gazar: ['bagts_kod'],
  niigem: ['bagts_kod', 'ner'],
  ehUusver: ['turul', 'ner'],
};

/** Төсөл бүхэлдээ / нийт мөрийн код */
export const PUB_TOTAL = '00';
/** «Барилга угсралт» үе шатны мөрийн код — ТТБ-ийн 6-р мөр */
export const PUB_BUILD = '06';

/** «Багц -3.1» · «Багц 4-1» · «БАГЦ-7.1» → «3.1» · «4.1» · «7.1»; хоосон → '' */
export function pubPkgCode(v: unknown): string {
  const s = String(v ?? '').replace(/​/g, '').trim();
  if (!s) return '';
  const body = s.replace(/^\s*багц\s*[-–—]?\s*/i, '').trim();
  return body.replace(/\s+/g, '').replace(/(\d)[-–—](\d)/g, '$1.$2');
}

/** Хэмжилтгүй явц = 0 (хэрэглэгчийн дүрэм); 0–100, 2 орон */
const pct = (v: number | null | undefined): number => (v == null || !Number.isFinite(v) ? 0 : Math.round(v * 100) / 100);
const numOr = (v: unknown, d: number | null = null): number | null => {
  if (v == null || v === '') return d;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/​/g, '').replace(/[%\s]/g, '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : d;
};
const ms = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : v);
const txt = (v: unknown): string => String(v ?? '').replace(/​/g, '').replace(/\s+/g, ' ').trim();

/* ══════════════ 1. Хүн хүч ══════════════ */

/**
 * ХАБЭА маягтад багц заагдаагүй гүйцэтгэгчид — гэрээний хүснэгтээс (2026-11-03, амьд): ОСНААУГ 5.1+5.2,
 * Смарткрафт 6.1+6.7, Эм Эм Эс 6.2+6.4, ГУББ 7.1. ЧХО — гэрээнд байхгүй → багцгүй.
 */
export const PUB_LABOR_BAGTS: Readonly<Record<string, string>> = {
  OSNAAG: '5.1+5.2', SC: '6.1+6.7', MMSE: '6.2+6.4', GUBB: '7.1',
};

/**
 * НИЙТЛЭХ ӨДӨР (2026-11-30, аудит): хамгийн сүүлийн өдөр нь ӨНӨӨДӨР бөгөөд сүүлийн `WORKFORCE_LOOKBACK_DAYS` хоногт тайлагнаж
 * байсан компаниас өнөөдөр хараахан тайлагнаагүй нь байвал ӨМНӨХ өдрийг нийтэлнэ (`computeWorkforce`-ийн «тайлагнаагүй»
 * дүрэмтэй нэг). Урьд нь өглөө нэг компани маягт илгээмэгц бусад 11 нь 0 хүн, «Нийт» нь тэр ганц компанийн тоо болж
 * нийтийн вэбд бичигддэг байв. Өдөр өнгөрсөн бол (өчигдөр ба түүнээс өмнө) байгаагаар нь.
 */
export function pubLaborDay(
  days: readonly WorkforceDay[], now: number,
  companies: readonly { sfx: string }[] = HABEA.labor.companies,
): WorkforceDay | null {
  const latest = days[0] ?? null;
  const prev = days[1] ?? null;
  if (!latest || !prev || ubDayKey(latest.at) !== ubDayKey(now)) return latest;
  const from = latest.at - WORKFORCE_LOOKBACK_DAYS * 86_400_000;
  const look = days.filter((d) => d.at < latest.at && d.at >= from);
  const reported = (d: WorkforceDay, sfx: string): boolean => { const x = d.comp[sfx]; return !!x && isReported(x); };
  const missing = companies.some((c) => !reported(latest, c.sfx) && look.some((d) => reported(d, c.sfx)));
  return missing ? prev : latest;
}

export function hunHuchRows(day: WorkforceDay | null, companies: readonly { sfx: string; label: string; bagts: string | null }[] = HABEA.labor.companies): PubRow[] {
  if (!day) return [];
  const out: PubRow[] = [];
  let mongol: number | null = null, gadaad: number | null = null;
  for (const c of companies) {
    const x = day.comp[c.sfx];
    if (!x) continue;
    if (x.mongol != null) mongol = (mongol ?? 0) + x.mongol;
    if (x.gadaad != null) gadaad = (gadaad ?? 0) + x.gadaad;
    out.push({
      bagts_kod: PUB_LABOR_BAGTS[c.sfx] ?? (pubPkgCode(x.bagts ?? c.bagts) || null),
      guitsetgegch_ner: c.label,
      burtgel_ognoo: day.at,
      mongol_ajiltan_too: x.mongol,
      gadaad_ajiltan_too: x.gadaad,
      niit_ajiltan_too: x.workers,
      tehnik_too: x.technik,
      hun_tsag: null,
    });
  }
  out.push({
    bagts_kod: PUB_TOTAL,
    guitsetgegch_ner: 'Нийт',
    burtgel_ognoo: day.at,
    mongol_ajiltan_too: mongol,
    gadaad_ajiltan_too: gadaad,
    niit_ajiltan_too: day.workers,
    tehnik_too: day.technik,
    hun_tsag: day.header.manHours,
  });
  return out;
}

/* ══════════════ 2. Санхүү ══════════════ */

/** Төслийн нийт төсөв = үндэс мөрийн E; олгосон = HO бүх төлбөр (урьдчилгаа + гүйцэтгэл); хувь = олгосон ÷ ГЭРЭЭНИЙ дүн
 *  (2026-11-23, аудит: порталын «Олгосон хувь»-тай нэг томьёо — урьд нь ÷ төсөв тул 27.1% ↔ портал 33.0%) */
export function sanhuuRows(plan: ProjectPlan, ipc?: { paid: number | null; paidPct: number | null }): PubRow[] {
  const root = plan.tree.root;
  const E = plan.result.values.get(root)?.E ?? null;
  /* 2026-11-23 (засвар): олгосон дүн — «Төлбөрийн акт (IPC)»-ийн БҮХ олголтын нийлбэр (портал, тайлангийн «Бодитоор олгосон
     санхүүжилт» `finance.paid`-тэй НЭГ эх). Өгөөгүй бол (шалгуур) хуучин эх.
     2026-11-27 (хэрэглэгч, аудит №16): дүн ДАХИН бүх олголт (`ipc.paid`) — гэрээлсэн багцын тоологч руу шилжүүлбэл гэрээнд тохироогүй
     (олон багц хамарсан, гэрээ баталгаажаагүй багцын) төлбөр нийтийн дүнгээс хасагддаг байв. Хувь нь `paidPct` хэвээр.
     IPC-ийн олголт мэдэгдэхгүй (`paid` null) бол дүн ч null (0 биш). */
  const contract = moneySums(plan.tree).get(root)?.contract ?? null;
  const paid = ipc ? ipc.paid : (moneySums(plan.tree).get(root)?.paid ?? null);
  /* 2026-11-24 (аудит): хувь — порталын «Олгосон хувь» ЯГ (`reportData.loadFinance().paidPct` = (гэрээлсэн багцын + ТЭЗҮ/зургийн
     олголт) ÷ гэрээлсэн дүн); бүх олголт ÷ гэрээ биш. 2 орон бутархай. */
  const pct = ipc ? ipc.paidPct : contract && paid != null ? (paid / contract) * 100 : null;
  /* 2026-11-09: мөнгө бүхэл төгрөгөөр (2,495,841,880,529.33 → 2,495,841,880,529) — нийтийн хүснэгтэд бутархай ₮ бичихгүй */
  const tg = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : Math.round(v));
  return [{
    niit_tosov_dun: tg(E),
    olgoson_sanhuujilt_dun: tg(paid),
    olgoson_huvi: pct == null || !Number.isFinite(pct) ? null : Math.round(pct * 100) / 100,
  }];
}

/* ══════════════ 3. Явц ══════════════ */

export type PubBuilding = { ail: number | null; davhar: number | null };
/** Инженерийн багцын бөглөх хуудасны БҮЛЭГ (gun 1) — сүүлийн агшин */
export type PubGroup = { no: string; name: string; pct: number | null; start: number | null; end: number | null };
/** Бүлгийн мөр болох нэр — хоосон ба 40 хүснэгтийн түр суурь мөр («Үндсэн хугацаа») нийтийн хүснэгтэд гарахгүй */
export const isPubGroupName = (name: string): boolean => !!name && name !== 'Үндсэн хугацаа';
export type GuitsetgelInputs = {
  /** `buildingKey` → айл/давхар (барилгын давхарга) */
  buildings: ReadonlyMap<string, PubBuilding>;
  /** `pkgKeyOf(bagts)` → гүйцэтгэгч (HO гэрээ) */
  contractors: ReadonlyMap<string, string>;
  /** `pubPkgCode` → бүлгүүд (инженерийн багц) */
  groups: ReadonlyMap<string, readonly PubGroup[]>;
};

const bagtsOf = (n: PlanNode): string => String(n.row?.bagts ?? '').trim();
/** «Барилга угсралт ажил» хэсгийн мөр (`sub === 'barilga'`) — «Бэлтгэл ажил» (5.1.x) ба бусад үе шат орохгүй */
const inWorks = (n: PlanNode): boolean => n.phase === 'barilga' && n.sub === 'barilga';
/**
 * БАГЦЫН мөр — өөрөө багцтай, эцэг нь багцгүй; «Барилга угсралт ажил» хэсэг дотор (`sub === 'barilga'`).
 * «Бэлтгэл ажил» (5.1.x) хэсэгт ижил багцын мөрүүд давхар байдаг — тэдгээр ОРОХГҮЙ (давхар код, давхар айл).
 * 2026-11-04: олон багц хамарсан мөр («БАГЦ 1- 4», «БАГЦ-6.1, 6.2» — `isPkgRange`) багц БИШ: урьд нь «1.4»,
 * «6.1,6.2» код болж нийтлэгдэж байв.
 */
export const isPkgNode = (n: PlanNode): boolean =>
  inWorks(n) && !n.blok && !!bagtsOf(n) && !isPkgRange(bagtsOf(n)) && !(n.parent && bagtsOf(n.parent));
/**
 * ДЭД БАГЦЫН мөр — багцтай эцгийн (жишээ «Багц-16») багцтай, блокгүй хүүхэд (БАГЦ-16.1 … 17.7).
 * `isPkgNode` эцэгтэй тул хасдаг — эцгийнх нь доор `tuvshin: 'bagts'`, `etseg_kod` = эцгийн код гэж нийтэлнэ.
 */
export const isSubPkgNode = (n: PlanNode): boolean =>
  inWorks(n) && !n.blok && !!bagtsOf(n) && !isPkgRange(bagtsOf(n)) && !!n.parent && isPkgNode(n.parent);

const span = (v: PlanValues | undefined, a: keyof PlanValues, b: keyof PlanValues): [number | null, number | null] =>
  [ms(v?.[a] as number | null), ms(v?.[b] as number | null)];
const has = (d: [number | null, number | null]) => d[0] != null || d[1] != null;
/** Гэрээний (H/I) огноо, байхгүй бол гүйцэтгэгчийн төлөвлөгөөт (L/M) — төсөл · үе шат · багц */
const contractDates = (v: PlanValues | undefined): [number | null, number | null] => (has(span(v, 'H', 'I')) ? span(v, 'H', 'I') : span(v, 'L', 'M'));
/** Гүйцэтгэгчийн төлөвлөгөөт (L/M, Хуваариас), байхгүй бол гэрээний — блок */
const blockDates = (v: PlanValues | undefined): [number | null, number | null] => (has(span(v, 'L', 'M')) ? span(v, 'L', 'M') : span(v, 'H', 'I'));

export function guitsetgelRows(plan: ProjectPlan, inp: GuitsetgelInputs): PubRow[] {
  const { tree, result } = plan;
  const out: PubRow[] = [];
  const row = (p: {
    kod: string; etseg: string | null; tuvshin: string; ner: string; guits?: string | null;
    pct: number | null | undefined; dates: [number | null, number | null]; ail?: number | null; davhar?: number | null;
  }): PubRow => ({
    kod: p.kod, etseg_kod: p.etseg, tuvshin: p.tuvshin, ner: p.ner, guitsetgegch_ner: p.guits ?? null,
    guitsetgel_huvi: pct(p.pct), ehleh_ognoo: p.dates[0], duusah_ognoo: p.dates[1],
    ail_too: p.ail ?? null, davhar: p.davhar ?? null,
  });

  const rootV = result.values.get(tree.root);
  /* 2026-11-27 (аудит): багцын мөрийн хувь — порталын «Багцын гүйцэтгэл» (`planPkgProgress` S, 2-р унтраалгатай бүх үе шат);
     урьд нь зөвхөн барилга угсралтын багцын мөрийн S. Багц тэр эхэд мөргүй (жишээ: дэд багцуудаас бүрдэх «Багц-16») бол мөрийн S. Блок хэвээр. */
  const pp = planPkgProgress(plan);
  /* 2026-11-27 (хэрэглэгч, аудит №48): НЭГ шатлалд НЭГ суурь — тэр эхэд мөргүй эцэг багц (дэд багцуудаас бүрдэх «Багц-16») нь
     дэд багцуудынхаа «Багцын гүйцэтгэл»-ийн жигнэсэн дундаж (`packagesAverage`); урьд нь мөрийн барилгын S тул дэд багцаасаа өөр
     суурьтай байв. Дэд багц ч алга бол мөрийн S. */
  const pkgS = (bagts: string, v: PlanValues | undefined, subs: readonly string[] = []): number | null | undefined => {
    const k = planPkgKey(bagts);
    const e = k ? pp.get(k) : undefined;
    if (e) return e.S;
    const sub = new Map(subs.map((s) => [s, pp.get(planPkgKey(s))] as const).filter((x): x is [string, PlanPkgProgress] => !!x[1]));
    return sub.size ? packagesAverage(sub).S : v?.S;
  };
  let ailTotal: number | null = null;
  const pkgRows: PubRow[] = [];

  const build = tree.root.children.find((c) => c.phase === 'barilga') ?? null;
  const seen = new Set<string>();
  for (const n of tree.nodes) {
    if (!isPkgNode(n)) continue;
    const bagts = bagtsOf(n);
    const code = pubPkgCode(bagts);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const key = pkgKeyOf(bagts);
    const v = result.values.get(n);
    const blocks = n.children.filter((c) => !!c.blok);
    let ail: number | null = null;
    const blockRows: PubRow[] = [];
    for (const b of blocks) {
      const bv = result.values.get(b);
      const bld = inp.buildings.get(buildingKey(bagts, b.blok!)) ?? null;
      if (bld?.ail != null) ail = (ail ?? 0) + bld.ail;
      blockRows.push(row({
        kod: `${code}-${b.blok}`, etseg: code, tuvshin: 'blok', ner: b.blok!, pct: bv?.S,
        dates: blockDates(bv), ail: bld?.ail ?? null, davhar: bld?.davhar ?? null,
      }));
    }
    if (ail != null) ailTotal = (ailTotal ?? 0) + ail;
    /* 2026-11-27 (хэрэглэгч, аудит №48): багцын хувь = порталын «Багцын гүйцэтгэл» (бүх үе шат) тул эцэг нь «Төслийн нийт»
       (`PUB_TOTAL`, мөн бүх үе шатын S) — урьд нь «Барилга угсралт» (`PUB_BUILD`, зөвхөн барилгын S) доор тул хүүхэд эцгээсээ
       өндөр гардаг байв. Талбар, `tuvshin` өөрчлөгдөөгүй (зөвхөн `etseg_kod`-ийн утга) — нийтийн хүснэгтийн бүтэц хэвээр. */
    pkgRows.push(row({
      kod: code, etseg: PUB_TOTAL, tuvshin: 'bagts', ner: txt(n.row?.ajil_uilchilgee) || bagts,
      guits: inp.contractors.get(key) ?? null, pct: pkgS(bagts, v, n.children.filter(isSubPkgNode).map(bagtsOf)), dates: contractDates(v), ail,
    }));
    pkgRows.push(...blockRows);
    /* Дэд багц (Багц-16 → 16.1 … 17.7) — өөрийн гэрээ, гүйцэтгэгч, явцтай; эцгийн код доор */
    for (const s of n.children.filter(isSubPkgNode)) {
      const sb = bagtsOf(s);
      const sc = pubPkgCode(sb);
      if (!sc || seen.has(sc)) continue;
      seen.add(sc);
      const sv = result.values.get(s);
      pkgRows.push(row({
        kod: sc, etseg: code, tuvshin: 'bagts', ner: txt(s.row?.ajil_uilchilgee) || sb,
        guits: inp.contractors.get(pkgKeyOf(sb)) ?? null, pct: pkgS(sb, sv), dates: contractDates(sv),
      }));
    }
    if (!blocks.length) {
      for (const g of inp.groups.get(code) ?? []) {
        pkgRows.push(row({ kod: `${code}-G${g.no}`, etseg: code, tuvshin: 'buleg', ner: g.name, pct: g.pct, dates: [g.start, g.end] }));
      }
    }
  }

  out.push(row({ kod: PUB_TOTAL, etseg: null, tuvshin: 'tosol', ner: 'Төслийн нийт', pct: rootV?.S, dates: contractDates(rootV), ail: ailTotal }));
  if (build) {
    /* Төслийн нийтэд ОРСОН хувь (`result.total`) — «Барилга угсралтад тооцохгүй» мөртэй үед мөрийн хувиас өөр (2026-11-23) */
    const bv = result.total?.values.get(build) ?? result.values.get(build);
    out.push(row({ kod: PUB_BUILD, etseg: PUB_TOTAL, tuvshin: 'shat', ner: txt(build.row?.ajil_uilchilgee) || 'Барилга угсралт', pct: bv?.S, dates: contractDates(bv), ail: ailTotal }));
  }
  out.push(...pkgRows);
  return out;
}

/* ══════════════ 4. Газар чөлөөлөлт ══════════════ */

/** 2026-11-11 (хэрэглэгч): зөвхөн төслийн нийт мөр — нэг нэгж талбар олон багцад хамаардаг тул багцаар хувь бодохгүй */
export function gazarRows(status: LandStatus | null): PubRow[] {
  /* 2026-11-18 (хэрэглэгч: «5-ыг зас»): нэгж талбар 0 ирвэл (давхарга хоосон / дахин импортлогдож буй) «0 талбар, 100%
     чөлөөлсөн» гэж нийтэлдэг байв — мөр гаргахгүй; `sync` хүснэгтийг хөндөхгүй, хуучин зөв тоо үлдэнэ */
  if (!status || !(status.total > 0)) return [];
  return [{
    bagts_kod: PUB_TOTAL, niit_negj_talbar_too: status.total, choloolson_too: status.resolved,
    choloolson_huvi: Math.round((status.resolved / status.total) * 1000) / 10,
  }];
}

/* ══════════════ 5. Нийгмийн дэд бүтэц ══════════════ */

export const niigemType = (name: string): string => {
  const s = name.toLowerCase();
  if (s.includes('сургууль')) return 'сургууль';
  if (s.includes('цэцэрлэг')) return 'цэцэрлэг';
  if (s.includes('эмнэлэг')) return 'эмнэлэг';
  if (s.includes('цагдаа')) return 'цагдаа';
  return 'бусад';
};
/** «1,560 хүүхдийн сургууль» → 1560; тоогүй бол null */
export const niigemCapacity = (name: string): number | null => {
  const m = /(\d[\d,\s]*)\s*хүүхд/i.exec(name);
  return m ? numOr(m[1]) : null;
};

/**
 * «Нийгмийн дэд бүтэц» хэсэг — ЗӨВХӨН «Барилга угсралт ажил» салаанаас (2026-11-04): ижил нэртэй хэсэг зураг төсөл
 * (2.4), газар чөлөөлөлт, зөвшөөрөл, сонгон шалгаруулалт, бэлтгэл ажил үе шатанд ч байдаг тул эхний олдсон (2.4)
 * хэсгийн зураг төслийн явц (100%) барилгын явц мэт нийтлэгдэж байв.
 */
export function niigemRows(plan: ProjectPlan): PubRow[] {
  const sect = plan.tree.nodes.find((n) => inWorks(n) && /нийгмийн дэд бүтэц/i.test(txt(n.row?.ajil_uilchilgee)) && n.children.length > 0);
  if (!sect) return [];
  return sect.children.map((n) => {
    const v = plan.result.values.get(n);
    const name = txt(n.row?.ajil_uilchilgee);
    const d = contractDates(v);
    return {
      bagts_kod: pubPkgCode(n.row?.bagts) || null, ner: name, turul: niigemType(name), huchin_chadal: niigemCapacity(name),
      guitsetgel_huvi: pct(v?.S), ehleh_ognoo: d[0], duusah_ognoo: d[1],
    };
  });
}

/* ══════════════ 6. Эх үүсвэр ══════════════ */

export const ehUusverType = (v: unknown): string => {
  const s = txt(v).toLowerCase();
  if (s.includes('дулаан')) return 'дулаан';
  if (s.includes('ус')) return 'ус';
  if (s.includes('цахилгаан')) return 'цахилгаан';
  return s || 'бусад';
};
export const ehUusverState = (name: string): string | null => {
  const s = name.toLowerCase();
  if (s.startsWith('одоо байгаа')) return 'одоо байгаа';
  if (s.startsWith('баригдаж буй')) return 'баригдаж буй';
  if (s.startsWith('шинээр')) return 'шинээр барих';
  return null;
};

export function ehUusverRows(rows: readonly Record<string, unknown>[]): PubRow[] {
  const F = SOURCE_FS.fields;
  return rows.map((r) => {
    const name = txt(r[F.name]);
    const turul = ehUusverType(r[F.type]);
    return {
      turul, ner: name, tolov: ehUusverState(name),
      niit_chadal: numOr(r[F.total]), negj: turul === 'ус' ? 'м³/хоног' : 'МВт', hangah_huvi: numOr(r[F.share]),
    };
  }).filter((r) => r.ner);
}
