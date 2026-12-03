'use client';

/**
 * АЖЛЫН БАЙРНЫ ҮЗЛЭГ — ХАБЭА хуудасны шүүлтүүрээр нээгддэг хоёр самбар.
 *
 * `HABEA.uzleg`-ийн ХОЁР Survey123 маягт (V11 · Гүйцэтгэгчийн) бүтцээрээ
 * БАРАГ ижил тул нэг л дүрслэл хоёуланд үйлчилнэ — URL нь ялгаатай, мөн
 * `v11`-д `site_block`/`company_other` байхгүй (`services.ts`-ийн
 * `HABEA.uzleg`). `block` нь одоогоор чартад ордоггүй.
 */

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { queryFeatures, queryGroup, count, sum, arcgisPost, type Row } from '@/lib/query';
import { getAuth } from '@/lib/draftRemote';
import { devToken } from '@/lib/authToken';
import { attachmentFileName, cntOverTotal, fetchAttachment, formSource, postFormOrSource, rasterTypeOfBlob } from '@/lib/uzlegReport';
import { dataVersion, subscribeData } from '@/lib/dataBus';
import { HABEA, bagtsKey } from '@/lib/services';
import { cached } from '@/lib/live';
import { useAsync } from '@/lib/useAsync';
import { Section, Bars, Donut, Series, Loading, Empty, friendlyError, useTip } from '@/components/ui';
import { CHART } from '@/lib/chartStyle';
import { num, date, text, pct } from '@/lib/format';
import { ubDayKey } from '@/lib/ceo/workforce';
import { markCurMonth, CUR_MONTH_MARK } from './habeaRate';
import { LEVEL_MARK, LEVEL_TONE, levelLabel, type Level } from '@/lib/kpiLevels';
import { Segmented } from '@/components/Switch';
import h from './habea.module.css';

/* ═════════════════ Төрөл ═════════════════ */

/** Аль маягт вэ */
export type UzlegKind = 'v11' | 'guitsetgegch' | 'guitsetgegchMn' | 'zahialagch'
  | 'env' | 'cold' | 'fire' | 'hazard' | 'autocrane' | 'pump' | 'hoist' | 'buildHoist' | 'tower';

const U = HABEA.uzleg.fields;
/**
 * МАЯГТЫН БОГИНО НЭР — «Мэдээлэл» чип ба тайлан татах цонхны асуумжийн хавтанд (2026-10-21, хэрэглэгч:
 * «зай бага эзэлдэг байх»). Бүтэн нэр (`HABEA.uzleg[kind].title`) нь давхарга, тайлангийн гарчиг, hover-т.
 */
export const UZLEG_SHORT: Record<UzlegKind, () => string> = {
  zahialagch: () => tr('Захиалагчийн ажлын байрны үзлэг'),
  v11: () => tr('Ажлын байрны үзлэг V1.1'),
  guitsetgegch: () => tr('Гүйцэтгэгчийн үзлэг (Хятад хэл)'),
  guitsetgegchMn: () => tr('Гүйцэтгэгчийн үзлэг - Барилгын талбай'),
  env: () => tr('Байгаль орчны үзлэг'),
  cold: () => tr('Хүйтний үеийн түр зогсолтын үзлэг'),
  fire: () => tr('Галын аюулгүй байдлын үзлэг'),
  hazard: () => tr('Аюулыг илрүүлэх үзлэг'),
  autocrane: () => tr('Автокран шалгалт'),
  pump: () => tr('Автопомп шалгалт'),
  hoist: () => tr('Дүүжинт өргүүрийн асуумж'),
  buildHoist: () => tr('Барилгын өргүүрийн асуумж'),
  tower: () => tr('Цамхагт кран шалгалт'),
};
type UField = keyof typeof U;
/**
 * МАЯГТ БҮРИЙН ТАЛБАР — `fields` дээр `HABEA.uzleg.fieldsBy[kind]` давхарлана (тэндх).
 * '' = тэр талбар энэ маягтад байхгүй: `r['']` → undefined → тоо мэдэгдэхгүй, оноо null, «дутуу» гэж сануулахгүй.
 */
const FIELDS_BY = HABEA.uzleg.fieldsBy as Partial<Record<UzlegKind, Partial<Record<UField, string>>>>;
const fieldsOf = (kind: UzlegKind): Record<UField, string> => ({ ...U, ...(FIELDS_BY[kind] ?? {}) });

/* ═════════════════ Домэйн (код → нэр) ═════════════════ */

/** Талбар → (код → нэр) */
type Domains = Record<string, Map<string, string>>;

/**
 * ДОМЭЙНЫ КОД → НЭР. Survey123 нь `site` · `company` · `shift` · `week`-ийг
 * codedValue домэйнтой хадгалдаг тул атрибутад «b1», «mcc2», «day» гэсэн КОД
 * ирнэ (2026-09-06-нд амьд метадатаар батлагдсан: site 13 · company 10–11 ·
 * shift 2 · week 11 утга). Хөрвүүлэлтгүй бол чарт кодоор шошгологдоно —
 * хоёр үйлчилгээ одоо хоосон тул анхны мөр ирэхэд л илрэх байсан.
 */
/** `names` — давхаргын талбарын нэрс (хоосон = схем мэдэгдэхгүй), 2026-11-27 */
type UzMeta = { dom: Domains; missing: readonly string[]; failed: boolean; names: ReadonlySet<string> };
const UZ_OPTIONAL: ReadonlySet<string> = new Set<string>([
  U.siteOther, U.companyOther, U.block, U.scEarned, U.scAppl, U.week, U.shift,
]);
const FAILED_DOMAINS: Domains = Object.freeze({}) as Domains;
const FAILED_META: UzMeta = Object.freeze({ dom: FAILED_DOMAINS, missing: [], failed: true, names: new Set<string>() });
const metaCache = new Map<string, Promise<UzMeta>>();

function loadDomains(url: string, kind: UzlegKind): Promise<UzMeta> {
  let p = metaCache.get(url);
  if (!p) {
    type Meta = {
      fields?: { name?: string; domain?: { type?: string; codedValues?: { code?: unknown; name?: string }[] } | null }[];
    };
    /* `_form` хаалттай аккаунтад эх үйлчилгээнээс (`queryFormOrSource`-тай ижил) — эс бөгөөс багц кодоороо үлдэж
       `habeaPkgKey` таарахгүй, багцаар хязгаарласан аккаунтад үзлэг алга болно */
    const readMeta = (u: string) => arcgisPost<Meta>(u, { f: 'json' }, { timeoutMs: 30_000 });
    p = readMeta(url)
      .catch((e: unknown) => {
        const src = formSource(url);
        if (src === url) throw e;
        return readMeta(src);
      })
      .then((j): UzMeta => {
        const out: Domains = {};
        const names = new Set<string>();
        for (const f of j.fields ?? []) {
          if (f.name) names.add(f.name);
          const cv = f.domain?.type === 'codedValue' ? f.domain.codedValues : null;
          if (!f.name || !cv?.length) continue;
          out[f.name] = new Map(cv.map((c) => [String(c.code), String(c.name ?? c.code)]));
        }
        /* Талбаргүй хариу (`fields` хоосон) — схемийг мэдэхгүй, «дутуу» гэж дүгнэхгүй */
        const req = [...new Set(Object.values(fieldsOf(kind)))].filter((n) => n && !UZ_OPTIONAL.has(n));
        const missing = names.size ? req.filter((n) => !names.has(n)) : [];
        return { dom: out, missing, failed: false, names };
      })
      .catch(() => {
        metaCache.delete(url);
        return FAILED_META;
      });
    metaCache.set(url, p);
  }
  return p;
}

export type UzlegRow = {
  oid: number;
  /** Аль маягтынх — зэргийн нэрс (`SEV_LABELS`) маягтаар ялгаатай (2026-10-21) */
  kind: UzlegKind;
  site: string;
  /**
   * ДОЛОО ХОНОГИЙН ТҮЛХҮҮР — чарт ба шүүлтийн; шошгыг `weekLabel` гаргана.
   */
  week: string;
  /**
   * НИЙТ ОНОО — авсан / боломжит. `null` = маягтад онооны талбар БАЙХГҮЙ
   * (гүйцэтгэгчийн маягт) эсвэл бөглөөгүй. 0-ээр орлуулахгүй: «0 оноо»
   * ба «оноо байхгүй» өөр (`null ≠ 0`).
   */
  scE: number | null;
  scA: number | null;
  company: string;
  /** Талбайн багцын нормчилсон түлхүүр (`bagtsKey`) — «Бусад» бол хоосон */
  bagtsK: string;
  /** Хүн хүчний маягтын гүйцэтгэгчийн дагавар (`HABEA.labor.companies.sfx`) — танихгүй бол хоосон */
  coSfx: string;
  block: string;
  shift: string;
  /** Үзлэг хийсэн огноо (epoch ms) — байхгүй бол 0 */
  d: number;
  sevKnown: boolean;
  sevHas: Readonly<Record<SevKey, boolean>>;
  major: number;
  minor: number;
  obs: number;
  conf: number;
  na: number;
};

/** Үл нийцлийн зэргийн түлхүүр — `cnt_*` таван талбар */
type SevKey = 'major' | 'minor' | 'obs' | 'conf' | 'na';
const SEV_KEYS: readonly SevKey[] = ['major', 'minor', 'obs', 'conf', 'na'];

/**
 * ЗЭРГИЙН ДЭЛГЭЦИЙН НЭРС — анхдагч нь үл нийцлийн зэрэг (V1.1 ба адил 8 маягт). 2026-10-21: env ба hazard
 * маягтад `cnt_*` талбарын УТГА өөр (`HABEA.uzleg.fieldsBy`) тул түлхүүр ижил ч нэр нь маягтаар:
 *   · env    → major = үл нийцэл («Үгүй»), conf = нийцсэн («Тийм»)
 *   · hazard → major = өндөр эрсдэл · minor = дунд · obs = бага · conf = талбайд зассан · na = ажиглалт
 * Өнгөний дараалал (улаан → ногоон, na саарал) хэвээр — зэрэг нь хүндрэлээр эрэмбэлэгдсэн.
 */
const DEFAULT_SEV: Record<SevKey, () => string> = {
  major: () => tr('Ноцтой үл нийцэл'), minor: () => tr('Бага зэргийн үл нийцэл'), obs: () => tr('Ажиглалт'),
  conf: () => tr('Нийцсэн'), na: () => tr('Хамааралгүй'),
};
const SEV_LABELS: Partial<Record<UzlegKind, Partial<Record<SevKey, () => string>>>> = {
  env: { major: () => tr('Үл нийцэл') },
  hazard: {
    major: () => tr('Өндөр эрсдэлтэй'), minor: () => tr('Дунд түвшний'), obs: () => tr('Бага түвшний'),
    conf: () => tr('Талбайд зассан'), na: () => tr('Ажиглалт хийсэн'),
  },
};
const sevLabel = (kind: UzlegKind | undefined, k: SevKey): string => (kind && SEV_LABELS[kind]?.[k]?.()) || DEFAULT_SEV[k]();

const nn = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/** Тоо эсвэл `null` — талбар байхгүй/хоосон бол 0 БИШ `null` (`nn`-ээс ялгаатай) */
const nnull = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/**
 * Долоо хоногийн ДУГААР — `w37` ба `37` ХОЁУЛАНГ таньна.
 */
const weekNum = (k: string): number | null => {
  const m = /^(?:\d{4}-)?w?(\d+)$/i.exec(k.trim());
  return m ? Number(m[1]) : null;
};

/** ISO-8601 долоо хоног (жил, дугаар) — хуанлийн өдрөөс; Даваа гарагаас, 1-р долоо хоног нь Пүрэв агуулсан */
export const isoWeekOf = (y: number, m0: number, d: number): { year: number; no: number } => {
  const t = new Date(Date.UTC(y, m0, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), no: Math.ceil(((t.getTime() - y0.getTime()) / 86_400_000 + 1) / 7) };
};

/**
 * Үзлэгийн огноо → долоо хоногийн түлхүүр «2026-W37» (Улаанбаатарын хуанли — `ubDayKey`).
 */
export const uzWeekKey = (ms: number): string => {
  const [y, m, d] = ubDayKey(ms).split('-').map(Number);
  const w = isoWeekOf(y, m - 1, d);
  return `${w.year}-W${String(w.no).padStart(2, '0')}`;
};

/** «2026-W37» → 2026; жилгүй түлхүүрт `null` */
const weekYear = (k: string): string | null => /^(\d{4})-/.exec(k.trim())?.[1] ?? null;

/**
 * Долоо хоногийн шошго — `37` / `w37` → «37-р долоо хоног».
 */
export const weekLabel = (k: string, withYear = false): string => {
  const n = weekNum(k);
  const y = withYear ? weekYear(k) : null;
  if (n != null && y) return tr('{0} оны {1}-р долоо хоног', y, String(n));
  return n != null ? tr('{0}-р долоо хоног', String(n)) : k === 'other' ? tr('Бусад') : k;
};

/**
 * Survey123-ийн домэйны бичвэрийг цэвэрлэнэ.
 */
const clean = (v: unknown): string => text(v, '—').replace(/["']/g, '').trim() || '—';

/**
 * ҮЗЛЭГИЙН КОМПАНИЙН КОД → ХҮН ХҮЧНИЙ ГҮЙЦЭТГЭГЧ (2026-09-15).
 *
 * Хоёр маягт ӨӨР бүртгэлтэй: үзлэг нь Survey123-ийн домэйн код (`mcc2`),
 * хүн хүч нь баганын дагавар (`HHDMGK`). Нэг шүүлтүүрээр хоёуланг шүүхийн
 * тулд энд холбоно.
 */
const CO_SFX: Record<string, string> = {
  mcc2: 'HHDMGK',
  cceb6: 'HBZIT',
  cceb5: 'HBTIT',
  morin_suvd: 'MSK',
  nutgiin_buyan: 'NBG',
  monkon: 'MK',
  professionalstroi: 'P',
  mms: 'MMSE',
  smart_craft: 'SC',
  osnaaug: 'OSNAAG',
};

/* ═════════════════ БАГЦ 2-ЫН ДЭД ТАЛБАЙГ НЭГТГЭХ ═════════════════ */

/**
 * «Багц 2 · 2.1 · 2.2 · 2.3-1 · 2.3-2» — НЭГ талбайн дэд хэсгүүд тул ХАБЭА-д
 * НЭГ «Багц 2» болж харагдана (2026-09-16, хэрэглэгчийн хүсэлт).
 */
const PKG2_RE = /^\s*багц\s*-?\s*2(\s*[.\-–]\s*\d[\d.\-–\s]*)?\s*$/i;

/** ХАБЭА-гийн багцын ШОШГО — Багц 2-ын дэд талбай «Багц 2» болно */
export const habeaPkgLabel = (raw: string): string => (PKG2_RE.test(raw) ? tr('Багц-2') : raw);

/** ХАБЭА-гийн багцын ТҮЛХҮҮР — шүүлт, бүлэглэлт бүгд үүгээр */
export const habeaPkgKey = (raw: unknown): string =>
  (PKG2_RE.test(String(raw ?? '')) ? bagtsKey('Багц-2') : bagtsKey(raw));

export const norm = (r: Row, dom: Domains, kind: UzlegKind): UzlegRow => {
  const F = fieldsOf(kind);
  /**
   * Домэйны код → нэр; «Бусад» (`other`) сонгосон үед жинхэнэ нэр нь
   * `*_other` талбарт бичигдэнэ. Толинд байхгүй код нь өөрөө үлдэнэ.
   */
  const named = (field: string, other?: string): string => {
    const code = r[field];
    if (other && code === 'other') return clean(r[other]);
    const s = code == null ? '' : String(code);
    return clean(dom[field]?.get(s) ?? s);
  };
  const site = named(F.site, F.siteOther);
  const d = nn(r[F.ognoo]);
  /* Итгэмжгүй тоотой мөр — зэрэг бүр «мэдэгдэхгүй» (чартад орохгүй, «{0} үзлэг тоогүй»-д ил тоологдоно) */
  const badCnt = cntOverTotal(r, [F.major, F.minor, F.obs, F.conf, F.na]);
  const known = (f: string) => !badCnt && r[f] != null && r[f] !== '';
  const cntOf = (f: string) => (badCnt ? 0 : nn(r[f]));
  const sevHas: Record<SevKey, boolean> = {
    major: known(F.major), minor: known(F.minor), obs: known(F.obs), conf: known(F.conf), na: known(F.na),
  };
  const sevKnown = sevHas.major && sevHas.minor && sevHas.obs && sevHas.conf;
  return {
    oid: nn(r.objectid),
    kind,
    site,
    week: d > 0 ? uzWeekKey(d) : '',
    scE: nnull(r[F.scEarned]),
    scA: nnull(r[F.scAppl]),
    company: named(F.company, F.companyOther),
    bagtsK: r[F.site] === 'other' ? '' : habeaPkgKey(site),
    coSfx: CO_SFX[String(r[F.company] ?? '')] ?? '',
    block: clean(r[F.block]),
    shift: named(F.shift),
    d,
    sevKnown,
    sevHas,
    major: cntOf(F.major),
    minor: cntOf(F.minor),
    obs: cntOf(F.obs),
    conf: cntOf(F.conf),
    na: cntOf(F.na),
  };
};

/* ═════════════════ Ачаалалт ═════════════════ */

/**
 * НЭВТЭРСЭН ХЭРЭГЛЭГЧИЙН ТОКЕНТОЙ ачаалалт.
 */
/**
 * `_form` ХАРАГДАЦ УНШИГДАХГҮЙ БОЛ ЭХ ҮЙЛЧИЛГЭЭНЭЭС (2026-11-04). Survey123-ийн `_form` харагдац зөвхөн зарим аккаунтад
 * нээлттэй (403) — багцын аккаунтад хүн хүч огт татагдахгүй байв. Талбарууд ижил. Эх нь ч хаалттай бол АНХНЫ алдаа.
 */
export async function queryFormOrSource(
  url: string, opts: Parameters<typeof queryFeatures>[1],
): Promise<Row[]> {
  try {
    return await queryFeatures(url, opts);
  } catch (e) {
    const src = formSource(url);
    if (src === url) throw e;
    try { return await queryFeatures(src, opts); } catch { throw e; }
  }
}

const loadPrivate = async (url: string): Promise<Row[]> => {
  const auth = await getAuth();
  if (!auth && !devToken()) throw new Error(tr('Үзлэгийн маягтыг зөвхөн нэвтэрсэн хэрэглэгч харна — порталд нэвтэрнэ үү.'));
  return queryFormOrSource(url, { outFields: ['*'] });
};

const loaders: Record<UzlegKind, () => Promise<Row[]>> = {
  v11: cached(
    () => loadPrivate(HABEA.uzleg.v11.url),
    5 * 60_000,
    ['HABEA'],
  ),
  guitsetgegch: cached(
    () => loadPrivate(HABEA.uzleg.guitsetgegch.url),
    5 * 60_000,
    ['HABEA'],
  ),
  guitsetgegchMn: cached(() => loadPrivate(HABEA.uzleg.guitsetgegchMn.url), 5 * 60_000, ['HABEA']),
  zahialagch: cached(
    () => loadPrivate(HABEA.uzleg.zahialagch.url),
    5 * 60_000,
    ['HABEA'],
  ),
  env: cached(() => loadPrivate(HABEA.uzleg.env.url), 5 * 60_000, ['HABEA']),
  cold: cached(() => loadPrivate(HABEA.uzleg.cold.url), 5 * 60_000, ['HABEA']),
  fire: cached(() => loadPrivate(HABEA.uzleg.fire.url), 5 * 60_000, ['HABEA']),
  hazard: cached(() => loadPrivate(HABEA.uzleg.hazard.url), 5 * 60_000, ['HABEA']),
  autocrane: cached(() => loadPrivate(HABEA.uzleg.autocrane.url), 5 * 60_000, ['HABEA']),
  pump: cached(() => loadPrivate(HABEA.uzleg.pump.url), 5 * 60_000, ['HABEA']),
  hoist: cached(() => loadPrivate(HABEA.uzleg.hoist.url), 5 * 60_000, ['HABEA']),
  buildHoist: cached(() => loadPrivate(HABEA.uzleg.buildHoist.url), 5 * 60_000, ['HABEA']),
  tower: cached(() => loadPrivate(HABEA.uzleg.tower.url), 5 * 60_000, ['HABEA']),
};

/**
 * ЭХ СУРВАЛЖИЙН ГАРЧИГ — хоёр маягт зэрэгцэн харагдах үед (зүүн V1.1 ·
 * баруун захиалагчийн) аль тал аль маягтынх болохыг хэлнэ. Картуудын
 * гарчиг хоёр талд ИЖИЛ («Үл нийцлийн зэрэг») тул үүнгүйгээр ялгагдахгүй.
 * Өнгөт дөрвөлжин нь газрын зураг дээрх тэр маягтын цэгтэй ижил өнгө.
 */
export function UzSrcHead({ title, hue }: { title: string; hue: string }) {
  return (
    <div className={h.srcHead}>
      <i style={{ background: hue }} aria-hidden />
      <span>{title}</span>
    </div>
  );
}

/* ═════════════════ Өмнөх долоо хоногийн дундаж оноо (KPI) ═════════════════ */

/** Улаанбаатарын цагийн бүс (UTC+8, зуны цаггүй) — `ubDayKey`-ийн дүрэм */
const UB_OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

/**
 * ӨМНӨХ БҮТЭН ДОЛОО ХОНОГ — Даваа 00:00-оос Даваа 00:00 хүртэл, УЛААНБААТАРЫН цагаар.
 */
export function prevWeek(now = new Date()): { start: Date; end: Date; no: number } {
  const [y, m, d] = ubDayKey(now.getTime()).split('-').map(Number);
  /* UB-ийн хуанлийн өдрийг UTC-ийн «шошго» болгож гарагийг тооцно */
  const day = Date.UTC(y, m - 1, d);
  const mon = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;
  const prevMon = new Date(mon - 7 * DAY_MS);
  return {
    start: new Date(mon - 7 * DAY_MS - UB_OFFSET_MS),
    end: new Date(mon - UB_OFFSET_MS),
    no: isoWeekOf(prevMon.getUTCFullYear(), prevMon.getUTCMonth(), prevMon.getUTCDate()).no,
  };
};

/** ArcGIS SQL-ийн огноо — сервер UTC-ээр хадгалдаг; `prevWeek`-ийн хил аль хэдийн ЖИНХЭНЭ агшин (UB) */
const sqlTs = (d: Date) => `timestamp '${d.toISOString().slice(0, 19).replace('T', ' ')}'`;

/**
 * ОНОО БҮРТГЭДЭГ ЗАХИАЛАГЧИЙН ХОЁР МАЯГТ — KPI ба «компаниар» чарт ХОЁУЛАНГ
 * нийлүүлнэ (2026-09-17, хэрэглэгчийн хүсэлт: «2 датаг 2 уулангийг нь ашигла»).
 */
const SCORE_URLS = [HABEA.uzleg.v11.url, HABEA.uzleg.zahialagch.url] as const;

/** Өмнөх долоо хоногийн оноо — (талбай × компани)-ийн нэг нүд */
export type ScoreRow = {
  /** Хуудасны «Багц» шүүлтийн түлхүүр (`habeaPkgKey`) — «Бусад» талбайд хоосон */
  pkgK: string;
  /** Хуудасны «Компани» шүүлтийн түлхүүр (`CO_SFX`) — холбогдоогүй бол хоосон */
  coSfx: string;
  coCode: string;
  coLabel: string;
  /** Багцын ШОШГО (`habeaPkgLabel`) — «Үл нийцэл — багцаар»-т */
  pkgLabel: string;
  e: number;
  a: number;
  n: number;
  /**
   * ОНООТОЙ үзлэгийн тоо — `e/a`-д орсон мөрүүд (`sc_all_earned` бөглөгдсөн, `sc_all_appl > 0`).
   */
  ns: number;
  /** Үл нийцэл = ноцтой + бага зэргийн (`cnt_major + cnt_minor`) */
  nc: number;
};

export type WeekScores = { no: number; rows: ScoreRow[] };

/**
 * ӨМНӨХ БҮТЭН ДОЛОО ХОНОГИЙН ОНОО — (ТАЛБАЙ × КОМПАНИ)-ААР бүлэглэсэн, ХОЁР маягт.
 */
const WEEK_LOADERS_MAX = 2;
const weekScoreLoaders = new Map<number, () => Promise<WeekScores>>();
export function loadWeekScores(now: Date = new Date()): Promise<WeekScores> {
  const w = prevWeek(now);
  const k = w.start.getTime();
  let f = weekScoreLoaders.get(k);
  if (!f) {
    f = cached(() => fetchWeekScores(w), 5 * 60_000, ['HABEA']);
    weekScoreLoaders.set(k, f);
    while (weekScoreLoaders.size > WEEK_LOADERS_MAX) {
      const oldest = weekScoreLoaders.keys().next().value;
      if (oldest == null) break;
      weekScoreLoaders.delete(oldest);
    }
  }
  return f();
}

/**
 * ИТГЭМЖТЭЙ ТООТОЙ МӨРИЙН SQL нөхцөл (2026-11-27) — `cntOverTotal`-ийн урвуу: нийт (`cnt_findings`) хоосон, эсвэл
 * зэргийн тоонуудын нийлбэр нийтээс ИХГҮЙ. Давхаргад нийтийн талбар алга бол '' (шүүлтгүй — `cntOverTotal` ч шалгахгүй).
 */
export function trustedCntSql(meta: { names: UzMeta['names'] }, kind: UzlegKind): string {
  const TOTAL = 'cnt_findings';
  if (!meta.names.has(TOTAL)) return '';
  const F = fieldsOf(kind);
  const parts = [F.major, F.minor, F.obs, F.conf, F.na].filter((f) => f && meta.names.has(f)).map((f) => `COALESCE(${f}, 0)`);
  return `(${TOTAL} IS NULL OR ${parts.length ? parts.join(' + ') : '0'} <= ${TOTAL})`;
}

async function fetchWeekScores(w: { start: Date; end: Date; no: number }): Promise<WeekScores> {
  const auth = await getAuth();
  if (!auth && !devToken()) throw new Error(tr('Үзлэгийн маягтыг зөвхөн нэвтэрсэн хэрэглэгч харна — порталд нэвтэрнэ үү.'));
  const where = `(${U.ognoo} >= ${sqlTs(w.start)} AND ${U.ognoo} < ${sqlTs(w.end)})`;
  const groupBy = `${U.site},${U.company}`;
  const kindOf = (url: string): UzlegKind => (url === HABEA.uzleg.v11.url ? 'v11' : 'zahialagch');
  const metas = await Promise.all(SCORE_URLS.map((url) => loadDomains(url, kindOf(url))));
  if (metas.some((m) => m.failed)) throw new Error(tr('Маягтын кодын тайлбар уншигдсангүй — дахин оролдоно уу.'));
  const parts = await Promise.all(SCORE_URLS.map((url, ui) => {
    /* 2026-11-27: зэргийн тоо нь маягтын нийтээс их (залгагдсан) мөр — чарттай ижил (`cntOverTotal`) — үл нийцлийн
       нийлбэрт орохгүй; үзлэгийн тоо (n) хэвээр. Нийтийн талбаргүй маягтад нэмэлт асуулгагүй. */
    const trust = trustedCntSql(metas[ui], kindOf(url));
    return Promise.all([
    queryGroup(
      url,
      groupBy,
      trust ? [count('objectid', 'n')] : [count('objectid', 'n'), sum(U.major, 'mj'), sum(U.minor, 'mn')],
      where,
    ),
    trust ? queryGroup(url, groupBy, [sum(U.major, 'mj'), sum(U.minor, 'mn')], `(${where}) AND ${trust}`) : Promise.resolve([]),
    queryGroup(
      url,
      groupBy,
      [sum(U.scEarned, 'e'), sum(U.scAppl, 'a'), count('objectid', 'ns')],
      `(${where}) AND ${U.scEarned} IS NOT NULL AND ${U.scAppl} > 0`,
    ),
    metas[ui],
    ] as const);
  }));
  type Acc = { site: string; coCode: string; n: number; nc: number; e: number; a: number; ns: number };
  const rows: ScoreRow[] = [];
  for (const [grpAll, grpNc, scoreAll, { dom }] of parts) {
    const keyOf = (r: Record<string, unknown>) =>
      `${r[U.site] == null ? '' : String(r[U.site])}|${r[U.company] == null ? '' : String(r[U.company])}`;
    const acc = new Map<string, Acc>();
    const cell = (r: Record<string, unknown>): Acc => {
      const key = keyOf(r);
      let c = acc.get(key);
      if (!c) {
        c = {
          site: r[U.site] == null ? '' : String(r[U.site]),
          coCode: r[U.company] == null ? '' : String(r[U.company]),
          n: 0, nc: 0, e: 0, a: 0, ns: 0,
        };
        acc.set(key, c);
      }
      return c;
    };
    for (const r of grpAll) {
      const c = cell(r);
      c.n += Number(r.n ?? 0);
      c.nc += Number(r.mj ?? 0) + Number(r.mn ?? 0);
    }
    for (const r of grpNc as readonly Record<string, unknown>[]) {
      const c = cell(r);
      c.nc += Number(r.mj ?? 0) + Number(r.mn ?? 0);
    }
    for (const r of scoreAll) {
      const c = cell(r);
      c.e += Number(r.e ?? 0);
      c.a += Number(r.a ?? 0);
      c.ns += Number(r.ns ?? 0);
    }
    for (const c of acc.values()) {
      const { site, coCode } = c;
      const siteName = clean(dom[U.site]?.get(site) ?? site);
      rows.push({
        pkgK: !site || site === 'other' ? '' : habeaPkgKey(siteName),
        pkgLabel: !site || site === 'other' ? '' : habeaPkgLabel(siteName),
        coSfx: CO_SFX[coCode] ?? '',
        coCode,
        coLabel: coCode === 'other' ? tr('Бусад') : clean(dom[U.company]?.get(coCode) ?? coCode),
        e: c.e, a: c.a, n: c.n, ns: c.ns, nc: c.nc,
      });
    }
  }
  return { no: w.no, rows };
}

/** Хуудасны шүүлтээр нүднүүдийг шүүнэ — `filterUzleg`-тэй ижил «ба» дүрэм */
const passScore = (r: ScoreRow, pkgs: readonly string[], cos: readonly string[]) =>
  (!pkgs.length || pkgs.includes(r.pkgK)) && (!cos.length || cos.includes(r.coSfx));

/** Долоо хоногийн ДУНДАЖ ОНОО — багц ба компанийн шүүлтийг ДАГАНА */
export function weekScoreOf(
  rows: readonly ScoreRow[], pkgs: readonly string[], cos: readonly string[],
): { pct: number | null; n: number; ns: number } {
  let e = 0, a = 0, n = 0, ns = 0;
  for (const r of rows) {
    if (!passScore(r, pkgs, cos)) continue;
    e += r.e; a += r.a; n += r.n; ns += r.ns;
  }
  return { pct: a > 0 ? (e / a) * 100 : null, n, ns };
}

/**
 * КОМПАНИАР ОНОО — багцын шүүлтийг ДАГАНА, компанийн шүүлтийг ҮЛ ТООМСОРЛОНО
 * (ArcGIS-ийн хөндлөн шүүлт: чарт ӨӨРИЙН хэмжээсээр шүүгдэхгүй — эс бөгөөс
 * нэг компани дармагц бусад нь алга болж дахин сонгох боломжгүй).
 * Нэг компани хоёр маягт/олон талбайд байвал КОДООР нийлнэ.
 */
/**
 * ӨМНӨХ ДОЛОО ХОНОГИЙН ҮЛ НИЙЦЭЛ — БАГЦААР (2026-09-17, хэрэглэгчийн хүсэлт:
 * «Үзлэгийн оноо — компаниар»-ын ДООР, түүн шиг долоо хоногоор солигддог, 2
 * маягтаас). Долоо хоногийн дүрэм нь `loadWeekScores`-тэй НЭГ.
 */
export function weekNcByPkg(rows: readonly ScoreRow[], cos: readonly string[]) {
  const acc = new Map<string, { label: string; value: number }>();
  for (const r of rows) {
    if (!r.pkgK || r.nc <= 0 || !passScore(r, [], cos)) continue;
    const cur = acc.get(r.pkgK) ?? { label: r.pkgLabel, value: 0 };
    cur.value += r.nc;
    acc.set(r.pkgK, cur);
  }
  return [...acc.entries()]
    .map(([key, v]) => ({ key, label: v.label, value: v.value, display: num(v.value), color: 'var(--bad)' }))
    .sort((x, y) => y.value - x.value);
}

/**
 * ОНООНЫ ӨНГӨ (2026-10-08, хэрэглэгчийн заасан босго):
 *   70%-иас доош — улаан · 70–90% — улбар шар · 90% ба түүнээс дээш — ногоон.
 */
export const UZLEG_SCORE_GOOD = 90;
export const UZLEG_SCORE_OK = 70;
export const uzScoreLevel = (p: number): Level => {
  const r = Math.round(p);
  return r >= UZLEG_SCORE_GOOD ? 'good' : r >= UZLEG_SCORE_OK ? 'warn' : 'bad';
};
export const scoreColor = (p: number): string => LEVEL_TONE[uzScoreLevel(p)];

/**
 * ӨМНӨХ ДОЛОО ХОНОГИЙН ОНОО — БАГЦААР (2026-10-08, хэрэглэгч: нүүрний «Үзлэгийн оноо —
 * компаниар»-ын ОРОНД «Ажлын байрны үзлэг» шиг босоо багана). Долоо хоногийн дүрэм нь
 * `loadWeekScores`-тэй НЭГ (KPI-тэй ижил), оноо = Σ авсан / Σ боломжит.
 */
export function weekScoreByPkg(rows: readonly ScoreRow[], cos: readonly string[]) {
  const acc = new Map<string, { label: string; e: number; a: number }>();
  for (const r of rows) {
    if (!r.pkgK || r.a <= 0 || !passScore(r, [], cos)) continue;
    const cur = acc.get(r.pkgK) ?? { label: r.pkgLabel, e: 0, a: 0 };
    cur.e += r.e;
    cur.a += r.a;
    acc.set(r.pkgK, cur);
  }
  return [...acc.entries()]
    .map(([key, v]) => ({ key, label: v.label, value: (v.e / v.a) * 100 }))
    .sort((x, y) => y.value - x.value);
}


type State =
  | { state: 'idle' }
  | { state: 'loading' }
  /** `retry` — 2026-09-30: алдааны дараа ДАХИН татах (`cached` алдааг кэшлэдэггүй) */
  | { state: 'error'; message: string; retry?: () => void }
  /** `domFail` — 2026-10-06: кодын тайлбар (domain) уншигдсангүй, утга кодоор харагдана */
  | { state: 'ready'; rows: UzlegRow[]; domFail?: boolean; schemaMissing?: readonly string[] };

/**
 * Сонгосон маягтыг татна. `kind` нь `null` бол юу ч татахгүй.
 */
/**
 * БАГЦ ба КОМПАНИЙН ШҮҮЛТ — хуудасны олон сонголттой шүүлтүүрээс.
 */
/**
 * ЧАРТААС ШҮҮХ ХЭМЖЭЭСҮҮД — ArcGIS Dashboard-ын ОЛОН СОНГОЛТЫН горим
 * (2026-09-15, хэрэглэгчийн хүсэлт: «чарт шүүлтүүр нь ArcGIS-ийнх шиг,
 * бүх чартыг multi шүүлтүүртэй болго»).
 */
export type UzDim = 'sev' | 'shift' | 'company' | 'week' | 'day' | 'month';
export type UzSel = Record<UzDim, string[]>;

const uzEmpty = (sel: UzSel) => (
  <Empty label={tr('Бүртгэл алга')} hint={Object.values(sel).some((v) => v.length > 0)
    ? tr('Сонгосон шүүлтэд тохирох үзлэг алга — сонголтоо арилгаж бүгдийг харна.')
    : tr('Сонгосон хугацаа, багцад энэ маягтаар үзлэг бүртгэгдээгүй.')} />
);

/** Зэргийн түлхүүр → хүний уншиж болох нэр (чипэнд) */
/**
 * ГАЗРЫН ЗУРАГ ДЭЭР ДАРСАН ҮЗЛЭГИЙН КАРТЫН МӨРҮҮД.
 */
export function uzPickRows(r: UzlegRow): [string, string][] {
  const rows: [string, string][] = [
    [tr('Огноо'), r.d > 0 ? date(r.d) : '—'],
    [tr('Талбай'), r.site],
    [tr('Компани'), r.company],
    [tr('Ээлж'), r.shift],
  ];
  const sev: [string, number][] = [
    [sevLabel(r.kind, 'major'), r.major],
    [sevLabel(r.kind, 'minor'), r.minor],
    [sevLabel(r.kind, 'obs'), r.obs],
    [sevLabel(r.kind, 'conf'), r.conf],
  ];
  for (const [k, v] of sev) if (v > 0) rows.push([k, num(v)]);
  return rows.filter(([, v]) => v !== '—');
}

export const uzValueLabel = (d: UzDim, v: string, kind?: UzlegKind): string => {
  /* Долоо хоног нь КОДООР (`w3`) хадгалагдана — чипэнд хүний нэрээр. */
  if (d === 'week') return weekLabel(v, true);
  if (d !== 'sev') return v;
  /* Зэргийн нэр маягтаар ялгаатай (`SEV_LABELS`) — чип нь донатын нэртэй ижил */
  return (SEV_KEYS as readonly string[]).includes(v) ? sevLabel(kind, v as SevKey) : v;
};

const SEV_OF: Record<string, (x: UzlegRow) => number> = {
  major: (x) => x.major, minor: (x) => x.minor, obs: (x) => x.obs,
  conf: (x) => x.conf, na: (x) => x.na,
};

/**
 * Сонголтын гишүүнчлэл — хоосон = бүгд.
 */
const SEL_SETS = new WeakMap<readonly string[], ReadonlySet<string>>();
export const inSel = (arr: readonly string[], v: string): boolean => {
  if (arr.length === 0) return true;
  if (arr.length < 16) return arr.includes(v);
  let s = SEL_SETS.get(arr);
  if (!s) { s = new Set(arr); SEL_SETS.set(arr, s); }
  return s.has(v);
};
const inSet = inSel;

/**
 * НЭГ МӨР ШҮҮЛТЭЭР ГАРАХ УУ — `except` хэмжээсийг ТООЦОХГҮЙ.
 */
export function uzPass(x: UzlegRow, uz: UzSel, except?: UzDim): boolean {
  if (except !== 'sev' && uz.sev.length && !uz.sev.some((k) => (SEV_OF[k]?.(x) ?? 0) > 0)) return false;
  if (except !== 'shift' && !inSet(uz.shift, x.shift)) return false;
  if (except !== 'company' && !inSet(uz.company, x.company)) return false;
  if (except !== 'week' && !inSet(uz.week, x.week)) return false;
  if (except !== 'day' && uz.day.length && !(x.d > 0 && inSet(uz.day, ubDayKey(x.d)))) return false;
  if (except !== 'month' && uz.month.length && !(x.d > 0 && uz.month.includes(ubDayKey(x.d).slice(0, 7)))) return false;
  return true;
}

/**
 * ХУУДАСНЫ БАГЦ · КОМПАНИЙН шүүлт — чартын сонголтоос ӨМНӨХ суурь олонлог.
 */
export function filterUzleg(st: State, pkgs: readonly string[], cos: readonly string[]): State {
  if (st.state !== 'ready' || (!pkgs.length && !cos.length)) return st;
  return {
    ...st,
    rows: st.rows.filter((x) =>
      (!pkgs.length || pkgs.includes(x.bagtsK))
      && (!cos.length || cos.includes(x.coSfx))),
  };
}
type Pick = { sel: UzSel; onPick: (d: UzDim, key: string) => void };

/**
 * Нэг маягтын хэвийн болгосон мөрүүд — React-гүй.
 */
export async function loadUzlegRows(kind: UzlegKind): Promise<UzlegRow[]> {
  const [rows, meta] = await Promise.all([loaders[kind](), loadDomains(HABEA.uzleg[kind].url, kind)]);
  return rows.map((r) => norm(r, meta.dom, kind));
}

/**
 * ТҮҮХИЙ мөр + хэвийн болгосон мөр ИЖИЛ дараалалтай — үзлэгийн тайлан татахад
 * (`UzlegExport`). Түүхий мөрөнд асуулт бүрийн хариулт, хэвийн болгосонд огноо,
 * багц, компанийн нэр. Хуудастай НЭГ ачаалагч (кэш хуваалцана).
 */
export async function loadUzlegBoth(kind: UzlegKind): Promise<{ raw: Row[]; rows: UzlegRow[]; domFail: boolean }> {
  const [raw, meta] = await Promise.all([loaders[kind](), loadDomains(HABEA.uzleg[kind].url, kind)]);
  return { raw, rows: raw.map((r) => norm(r, meta.dom, kind)), domFail: meta.failed };
}

/** Тогтмол лавлагаа — рендер бүрд шинэ объект үүсгэж deps-ийг хөдөлгөхгүй */
const UZ_IDLE: State = { state: 'idle' };
const UZ_LOADING: State = { state: 'loading' };

export function useUzleg(kind: UzlegKind | null, tick = 0): State {
  const [st, setSt] = useState<{ kind: UzlegKind | null; st: State }>({ kind: null, st: { state: 'idle' } });
  const [tries, setTries] = useState(0);
  /* Хуудасны давтан шинэчлэл (`tick`) ба хүснэгт рүү бичилт (`dataBus`) — `useAsync`-ийн `keepOn`-той ижил */
  const bus = useSyncExternalStore(subscribeData, dataVersion, () => 0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!kind) { setSt({ kind: null, st: { state: 'idle' } }); return undefined; }
    let alive = true;
    /* Ижил маягтын дахин таталтад хуучин мөр дэлгэцэд үлдэнэ — шинэ нь ирэхэд чимээгүй солигдоно; алдвал доорх `error` */
    setSt((cur) => (cur.kind === kind && cur.st.state === 'ready' ? cur : { kind, st: { state: 'loading' } }));
    Promise.all([loaders[kind](), loadDomains(HABEA.uzleg[kind].url, kind)])
      .then(([rows, meta]) => {
        if (alive) {
          setSt({ kind, st: {
            state: 'ready', rows: rows.map((r) => norm(r, meta.dom, kind)), domFail: meta.failed, schemaMissing: meta.missing,
          } });
        }
      })
      .catch((e: unknown) => {
        if (alive) {
          setSt({ kind, st: {
            state: 'error',
            message: friendlyError(e),
            retry: () => setTries((n) => n + 1),
          } });
        }
      });
    return () => { alive = false; };
  }, [kind, tries, tick, bus]);

  if (!kind) return UZ_IDLE;
  return st.kind === kind ? st.st : UZ_LOADING;
}

/* ═════════════════ Нэгтгэл ═════════════════ */

/** Түлхүүрээр тоолж, ихээс бага руу — «—» (бөглөөгүй) ХАСНА */
/**
 * ДОЛОО ХОНОГООР — оноо эсвэл тоо.
 */
function byWeek(rows: UzlegRow[]) {
  const score = rows.some((x) => (x.scA ?? 0) > 0);
  /* `d0` — тухайн долоо хоногийн ХАМГИЙН ЭРТ үзлэгийн огноо (эрэмбэд) */
  const m = new Map<string, { n: number; e: number; a: number; d0: number }>();
  for (const r of rows) {
    if (!r.week || !(r.d > 0)) continue;
    const cur = m.get(r.week) ?? { n: 0, e: 0, a: 0, d0: Infinity };
    cur.n += 1;
    if (r.scA != null && r.scA > 0 && r.scE != null) { cur.a += r.scA; cur.e += r.scE; }
    if (r.d > 0 && r.d < cur.d0) cur.d0 = r.d;
    m.set(r.week, cur);
  }
  const multiYear = new Set([...m.keys()].map(weekYear).filter(Boolean)).size > 1;
  const items = [...m.entries()]
    .sort((x, y) => {
      const dx = x[1].d0, dy = y[1].d0;
      const fx = Number.isFinite(dx) ? 0 : 1, fy = Number.isFinite(dy) ? 0 : 1;
      if (fx !== fy) return fx - fy;
      if (!fx && dx !== dy) return dx - dy;
      return (weekNum(x[0]) ?? 1e9) - (weekNum(y[0]) ?? 1e9);
    })
    .flatMap(([k, v]) => {
      /* Шошго нь ТОВЧ («37-р») — нарийн баганад багтах ёстой;
         бүтэн нэр нь hover-ийн гарчиг ба шүүлтийн чипэнд гарна. */
      const wn = weekNum(k);
      const yr = multiYear ? weekYear(k) : null;
      const short = wn != null ? `${yr ? `${yr}·` : ''}${tr('{0}-р', String(wn))}` : weekLabel(k);
      if (!score) return [{ key: k, label: short, value: v.n, display: num(v.n) }];
      if (v.a <= 0) return [];
      const p = (v.e / v.a) * 100;
      return [{ key: k, label: short, value: p, display: pct(p, 0) }];
    });
  return { items, score };
}

function countBy(rows: UzlegRow[], of: (x: UzlegRow) => string) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = of(r);
    if (k === '—') continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([key, value]) => ({ key, label: key, value, display: num(value) }))
    .sort((a, b) => b.value - a.value);
}

/**
 * ҮЛ НИЙЦЛИЙН ЗЭРЭГ — маягтын өөрийн `cnt_*` нийлбэрүүд.
 */
function severity(rows: UzlegRow[]) {
  const sum = (k: SevKey) => rows.reduce((s, x) => (x.sevHas[k] ? s + x[k] : s), 0);
  const k0 = rows[0]?.kind;
  return [
    { key: 'major', label: sevLabel(k0, 'major'), value: sum('major'), color: 'var(--score-1)' },
    { key: 'minor', label: sevLabel(k0, 'minor'), value: sum('minor'), color: 'var(--score-2)' },
    { key: 'obs', label: sevLabel(k0, 'obs'), value: sum('obs'), color: 'var(--score-3)' },
    { key: 'conf', label: sevLabel(k0, 'conf'), value: sum('conf'), color: 'var(--score-5)' },
    { key: 'na', label: sevLabel(k0, 'na'), value: sum('na'), color: 'var(--ink-3)' },
  ]
    .filter((x) => x.value > 0)
    .map((x) => ({ ...x, display: num(x.value) }));
}

/**
 * САРААР — үзлэгийн ТОО.
 */
/**
 * ӨДРИЙН ЦУВАА — нэг өдөрт хийгдсэн үзлэгийн тоо (2026-09-15, хэрэглэгчийн
 * хүсэлт: «Ажлын байрны үзлэг V1.1 өдрөөр чарт нэм»).
 */
function byDay(rows: UzlegRow[]) {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (r.d <= 0) continue;
    const k = ubDayKey(r.d);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, value]) => ({ key: k, label: k.slice(5).replace('-', '.'), value, display: num(value) }));
}

/**
 * ЦАГ ХУГАЦААНЫ ЦУВААНД НЭГ ДОР ХАРАГДАХ ҮЕИЙН ТОО — ХАБЭА-гийн БҮХ
 * өдөр · сар · долоо хоногийн чартад НЭГ утга.
 */
export const SERIES_VISIBLE = 7;

function byMonth(rows: UzlegRow[], curYm = '') {
  const m = new Map<string, number>();
  for (const r of rows) {
    if (r.d <= 0) continue;
    const ym = ubDayKey(r.d).slice(0, 7);
    m.set(ym, (m.get(ym) ?? 0) + 1);
  }
  return markCurMonth([...m.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, value]) => ({ key: ym, label: ym.replace('-', '.'), value, display: num(value) })), curYm);
}

/* ═════════════════ Самбар ═════════════════ */

/**
 * ЗҮҮН баганын хэсэг — үл нийцлийн задаргаа ба ээлж.
 */
/* ═════════════════ Хавсаргасан зураг ═════════════════ */

type UzPhoto = { src: string; cap: string; tip: string; name?: string; type?: string };

/**
 * ХАВСРАЛТЫН ЗУРАГ — BLOB URL (2026-10-09, аюулгүй байдал).
 */
const BLOB_CACHE_MAX = 12;
const blobCache = new Map<string, Promise<Blob | null>>();
function attBlob(url: string): Promise<Blob | null> {
  const hit = blobCache.get(url);
  if (hit) { blobCache.delete(url); blobCache.set(url, hit); return hit; }
  const p = fetchAttachment(url);
  const drop = () => { if (blobCache.get(url) === p) blobCache.delete(url); };
  p.then((b) => { if (!b) drop(); }, drop);
  blobCache.set(url, p);
  while (blobCache.size > BLOB_CACHE_MAX) {
    const oldest = blobCache.keys().next().value;
    if (oldest == null) break;
    blobCache.delete(oldest);
  }
  return p;
}

const rasterBlob = async (b: Blob): Promise<Blob | null> => {
  const t = await rasterTypeOfBlob(b);
  if (!t) return null;
  return b.type === t ? b : new Blob([b], { type: t });
};

/**
 * Хавсралтын blob URL — `src: null` = ачаалж буй, `''` = татагдсангүй.
 */
function useAttachmentUrl(url: string): { src: string | null; unsupported: boolean } {
  const [st, setSt] = useState<{ url: string; obj: string; unsupported: boolean }>({ url: '', obj: '', unsupported: false });
  useEffect(() => {
    let alive = true;
    let obj = '';
    attBlob(url).then(async (b) => (b ? { b, safe: await rasterBlob(b) } : null)).then(
      (r) => {
        if (!alive) return;
        obj = r?.safe ? URL.createObjectURL(r.safe) : '';
        setSt({ url, obj, unsupported: !!r && !r.safe });
      },
      () => { if (alive) setSt({ url, obj: '', unsupported: false }); },
    );
    return () => {
      alive = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [url]);
  return st.url === url ? { src: st.obj, unsupported: st.unsupported } : { src: null, unsupported: false };
}

/**
 * Хавсралтыг шинэ табад — токенгүй, blob URL-аар (60с-ийн дараа revoke).
 */
export async function openAttachment(url: string, name?: string, type?: string): Promise<void> {
  const b = await attBlob(url).catch(() => null);
  if (!b) return;
  const safe = await rasterBlob(b);
  const obj = URL.createObjectURL(safe ?? new Blob([b], { type: 'application/octet-stream' }));
  if (safe) window.open(obj, '_blank', 'noopener');
  else {
    const link = document.createElement('a');
    link.href = obj;
    link.download = attachmentFileName(url.split('/').pop() ?? '', name, type || b.type);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  setTimeout(() => URL.revokeObjectURL(obj), 60_000);
}

/**
 * ХАВСРАЛТЫН ЗУРАГ + ХОЛБООС — `<a><img/></a>` бүтэц (CSS хэвээр), хаяг нь blob URL.
 */
export function AttPhoto({ url, alt, title, className, name, type }: {
  url: string; alt: string; title?: string; className?: string;
  name?: string; type?: string;
}) {
  const { src, unsupported } = useAttachmentUrl(url);
  return (
    <a
      href={src || undefined}
      target="_blank"
      rel="noreferrer"
      title={title}
      className={className}
      onClick={(e) => { e.preventDefault(); if (src != null) void openAttachment(url, name, type); }}
    >
      {src
        ? <img src={src} alt={alt} />
        : (
          <span className={h.photoNote}>
            {src === ''
              ? (unsupported ? tr('Хөтөч энэ форматыг харуулахгүй — дарж татна') : tr('Зураг татагдсангүй'))
              : tr('Зураг ачаалж байна…')}
          </span>
        )}
    </a>
  );
}

/**
 * ҮЗЛЭГИЙН ХАВСРАЛТ ЗУРГУУД — НЭГ хүсэлтээр (2026-09-15, хэрэглэгчийн
 * хүсэлт: «Ээлжээр чартын доор attach хийсэн зургийг оруул»).
 */
type UzPhotoSet = { items: UzPhoto[]; failed: number };
async function loadUzPhotos(url: string, rows: UzlegRow[]): Promise<UzPhotoSet> {
  if (!rows.length) return { items: [], failed: 0 };
  const auth = await getAuth();
  if (!auth && !devToken()) throw new Error(tr('Үзлэгийн маягтыг зөвхөн нэвтэрсэн хэрэглэгч харна — порталд нэвтэрнэ үү.'));
  const OID_BATCH = 100;
  const groups: {
    parentObjectId: number;
    attachmentInfos?: { id: number; name?: string; contentType?: string }[];
  }[] = [];
  let failed = 0;
  let firstErr: unknown = null;
  for (let i = 0; i < rows.length; i += OID_BATCH) {
    const chunk = rows.slice(i, i + OID_BATCH);
    try {
      const j = await postFormOrSource<{ attachmentGroups?: typeof groups }>(url, '/queryAttachments', {
        f: 'json',
        objectIds: chunk.map((x) => x.oid).join(','),
        attachmentTypes: 'image/jpeg,image/png,image/gif,image/webp,image/heic',
      }, { token: 'org' });
      groups.push(...(j.attachmentGroups ?? []));
    } catch (e) {
      failed += chunk.length;
      firstErr ??= e;
    }
  }
  if (failed === rows.length) throw firstErr;
  const byOid = new Map(rows.map((x) => [x.oid, x]));
  const out: (UzPhoto & { d: number })[] = [];
  for (const g of groups) {
    const r = byOid.get(g.parentObjectId);
    if (!r) continue;
    for (const a of g.attachmentInfos ?? []) {
      if (!String(a.contentType ?? 'image/').startsWith('image/')) continue;
      out.push({
        d: r.d,
        src: `${url}/${g.parentObjectId}/attachments/${a.id}`,
        cap: `${r.d > 0 ? date(r.d) : '—'} · ${r.site}`,
        tip: r.company,
        name: a.name,
        type: a.contentType,
      });
    }
  }
  return { items: out.sort((a, b) => b.d - a.d).map(({ src, cap, tip, name, type }) => ({ src, cap, tip, name, type })), failed };
}

/**
 * ХАВСРАЛТЫН СЛАЙДЕР — нэг зураг, ‹ › товч, доор нь огноо · талбай · компани.
 */
function UzPhotoSlider({ url, rows }: { url: string; rows: UzlegRow[] }) {
  const ids = rows.map((x) => x.oid).join(',');
  const [idx, setIdx] = useState(0);
  const q = useAsync<UzPhotoSet>(() => loadUzPhotos(url, rows), [url, ids]);
  if (q.state === 'loading') return <Loading label={tr('Зураг ачаалж байна…')} />;
  if (q.state === 'error') {
    return (
      <div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
        <Empty label={tr('Зураг татагдсангүй: {0}', friendlyError(q.error))} />
        {q.retry && <button type="button" className={h.retry} onClick={q.retry}>{tr('Дахин оролдох')}</button>}
      </div>
    );
  }
  const n = q.data.items.length;
  const failNote = q.data.failed > 0 && (
    <div className={h.photoNote} role="alert">
      {tr('{0} үзлэгийн зураг татагдсангүй', num(q.data.failed))}{' '}
      {q.retry && <button type="button" className={h.retry} onClick={q.retry}>{tr('Дахин оролдох')}</button>}
    </div>
  );
  if (!n) return failNote || <Empty label={tr('Хавсаргасан зураг алга')} />;
  const cur = Math.min(idx, n - 1);
  const p = q.data.items[cur];
  return (
    <div>
      <div className={h.slide}>
        <button
          type="button"
          className={h.slideNav}
          disabled={n < 2}
          onClick={() => setIdx((i) => (Math.min(i, n - 1) - 1 + n) % n)}
          aria-label={tr('Өмнөх зураг')}
        >
          ‹
        </button>
        <AttPhoto url={p.src} alt={`${p.cap} · ${p.tip}`} title={p.tip} className={h.slideImg} name={p.name} type={p.type} />
        <button
          type="button"
          className={h.slideNav}
          disabled={n < 2}
          onClick={() => setIdx((i) => (Math.min(i, n - 1) + 1) % n)}
          aria-label={tr('Дараагийн зураг')}
        >
          ›
        </button>
      </div>
      <div className={h.slideCap}>
        <span className={h.slideCapText}>{p.cap} · {p.tip}</span>
        <b className="num">{cur + 1}/{n}</b>
      </div>
      {failNote}
    </div>
  );
}

/**
 * ҮЛ НИЙЦЭЛ — БАГЦААР (2026-09-17, хэрэглэгчийн хүсэлт: «аль багц дээр хамгийн
 * их үл нийцэл гарч байгааг харуул», «Үл нийцлийн зэрэг»-ийн ДООР).
 */
function byPkgNc(rows: UzlegRow[]) {
  const m = new Map<string, { label: string; value: number }>();
  for (const r of rows) {
    if (!r.bagtsK) continue;
    const v = r.major + r.minor;
    if (v <= 0) continue;
    const cur = m.get(r.bagtsK) ?? { label: habeaPkgLabel(r.site), value: 0 };
    cur.value += v;
    m.set(r.bagtsK, cur);
  }
  return [...m.entries()]
    .map(([key, v]) => ({ key, label: v.label, value: v.value, display: num(v.value), color: 'var(--bad)' }))
    .sort((a, b) => b.value - a.value);
}

/**
 * ОНОО — БАГЦААР (2026-10-08, хэрэглэгчийн хүсэлт: жишээ зурагтай ижил БОСОО багана,
 * өнгө нь `scoreColor`-ийн босгоор, 90%-ийн тасархай зураас).
 * Оноо = Σ авсан / Σ боломжит (үзлэг бүрийн хувийн дундаж БИШ — жинтэй).
 */
function byPkgScore(rows: UzlegRow[]) {
  const m = new Map<string, { label: string; e: number; a: number }>();
  for (const r of rows) {
    if (!r.bagtsK || r.scE == null || r.scA == null || r.scA <= 0) continue;
    const cur = m.get(r.bagtsK) ?? { label: habeaPkgLabel(r.site), e: 0, a: 0 };
    cur.e += r.scE;
    cur.a += r.scA;
    m.set(r.bagtsK, cur);
  }
  return [...m.entries()]
    .map(([key, v]) => ({ key, label: v.label, value: (v.e / v.a) * 100 }))
    .sort((a, b) => b.value - a.value);
}

export function ScoreColumns({ items, selected, onSelect }: {
  items: { key: string; label: string; value: number }[];
  selected: string[];
  onSelect?: (key: string) => void;
}) {
  const tip = useTip();
  return (
    <div className={h.scoreCols}>
      {items.map((it) => {
        const on = selected.includes(it.key);
        const dim = selected.length > 0 && !on;
        const lv = uzScoreLevel(it.value);
        return (
          <button
            key={it.key} type="button" aria-pressed={on}
            className={h.scoreCol} style={{ opacity: dim ? CHART.dim : 1 }}
            onClick={onSelect ? () => onSelect(it.key) : undefined}
            {...tip.bind({
              label: it.label,
              value: pct(it.value, 0),
              color: LEVEL_TONE[lv],
              hint: [levelLabel(lv), `${tr('Зорилт')}: ${pct(UZLEG_SCORE_GOOD, 0)}`],
            })}
          >
            <span className={h.scoreTop}>
              <span className={h.scoreName}>{it.label}</span>
              <b className={`${h.scoreVal} num`}>
                <span className={h.scoreMark} style={{ color: LEVEL_TONE[lv] }}>{LEVEL_MARK[lv]}</span>
                {pct(it.value, 0)}
              </b>
            </span>
            <span className={h.scoreTrack}>
              <span className={h.scoreBar} style={{ width: `${Math.max(0, Math.min(100, it.value))}%`, ["--c" as string]: LEVEL_TONE[lv] } as React.CSSProperties} />
              {/* Зорилтот 90% — тасархай тэмдэг */}
              <i className={h.scoreTarget} style={{ left: `${UZLEG_SCORE_GOOD}%` }} aria-hidden />
            </span>
          </button>
        );
      })}
      {tip.node}
    </div>
  );
}

export function UzlegLeft({
  st, url, sel, onPick, pkgSt, pkgSel, onPkg, photos = true,
}: {
  st: State;
  url: string;
  /** «Багц» шүүлтгүй олонлог — «Үл нийцэл — багцаар» чартад (`byPkgNc`) */
  pkgSt?: State;
  pkgSel?: string[];
  onPkg?: (key: string) => void;
  /** `false` — зургийг дуудагч өөрөө өөр газар (`UzlegPhotos`) байршуулна */
  photos?: boolean;
} & Pick) {
  if (st.state === 'loading') return <Section title={tr('Үзлэг')}><Loading /></Section>;
  if (st.state === 'error') {
    return (
      <Section title={tr('Үзлэг')}>
        <Empty label={tr('Татагдсангүй: {0}', st.message)} />
        {st.retry && <button type="button" className={h.retry} onClick={st.retry}>{tr('Дахин оролдох')}</button>}
      </Section>
    );
  }
  if (st.state !== 'ready') return null;

  const all = st.rows.filter((x) => uzPass(x, sel));
  const sevRows = st.rows.filter((x) => uzPass(x, sel, 'sev'));
  const sev = severity(sevRows);
  const total = sev.reduce((s, x) => s + x.value, 0);
  const noCnt = sevRows.filter((x) => !SEV_KEYS.some((k) => x.sevHas[k])).length;
  const cntUnknown = sevRows.length > 0 && noCnt === sevRows.length;
  const sevNote = cntUnknown
    ? `${tr('{0} үзлэг', num(all.length))} · ${tr('Заалтын тоо мэдэгдэхгүй')}`
    : `${tr('{0} үзлэг · {1} заалт', num(all.length), num(total))}${noCnt ? ` ${tr('({0} үзлэг тоогүй)', num(noCnt))}` : ''}`;
  const byPkg = pkgSt?.state === 'ready' ? byPkgNc(pkgSt.rows.filter((x) => uzPass(x, sel))) : [];
  const byScore = pkgSt?.state === 'ready' ? byPkgScore(pkgSt.rows.filter((x) => uzPass(x, sel))) : [];

  return (
    <>
      {st.domFail && (
        <p className={h.photoNote} role="status">
          ⚠ {tr('Кодын тайлбар уншигдсангүй — зарим утга кодоор харагдана.')}
        </p>
      )}
      {!!st.schemaMissing?.length && (
        <p className={h.photoNote} role="alert">
          ⚠ {tr('Маягтын талбар олдсонгүй: {0} — холбогдох тоо «—» гэж харагдана.', st.schemaMissing.join(', '))}
        </p>
      )}
      {byScore.length > 0 && (
        <Section title={tr('Ажлын байрны үзлэг')} note={tr('оноо — багцаар')} fill>
          <ScoreColumns items={byScore} selected={pkgSel ?? []} onSelect={onPkg} />
        </Section>
      )}
      <Section
        title={tr('Үл нийцлийн зэрэг')}
        note={sevNote}
        tone="primary"
      >
        {sev.length
          ? (
            <Donut
              items={sev.map(({ display: _d, ...x }) => x)}
              stack fitLegend soft size="md" center={num(total)} centerLabel={tr('заалт')}
              selected={sel.sev} onSelect={(k) => onPick('sev', k)}
            />
          )
          : <Empty label={cntUnknown ? tr('Заалтын тоо мэдэгдэхгүй') : tr('Бүртгэл алга')} />}
      </Section>
      {pkgSt && (
        <Section
          title={tr('Нийт үл нийцэл — багцаар')}
          note={byPkg.length ? tr('ноцтой ба бага зэргийн үл нийцэл') : undefined}
        >
          {byPkg.length
            ? <Bars items={byPkg} selected={pkgSel ?? null} onSelect={onPkg} />
            : <Empty label={tr('Үл нийцэл бүртгэгдээгүй')} />}
        </Section>
      )}
      {photos && <UzlegPhotos st={st} url={url} sel={sel} />}
    </>
  );
}

/**
 * ХАВСАРГАСАН ЗУРАГ — тусдаа карт (2026-09-17): захиалагчийн хоёр маягтын
 * горимд «Үзлэг — гүйцэтгэгчээр»-ийн ДООР байрлуулахын тулд салгав.
 */
export function UzlegPhotos({ st, url, sel }: { st: State; url: string; sel: UzSel }) {
  if (st.state !== 'ready') return null;
  return (
    <Section title={tr('Хавсаргасан зураг')} note={tr('шинэ нь эхэндээ · дарж томруулна')}>
      <UzPhotoSlider url={url} rows={st.rows.filter((x) => uzPass(x, sel))} />
    </Section>
  );
}

/**
 * БАРУУН баганын хэсэг — гүйцэтгэгч ба талбай. ХОЁР карт.
 */
export function UzlegRight({ st, sel, onPick }: { st: State } & Pick) {
  if (st.state !== 'ready') return null;

  const co = countBy(st.rows.filter((x) => uzPass(x, sel, 'company')), (x) => x.company);

  return (
    <>
      <Section
        title={tr('Нийт үзлэг — гүйцэтгэгчээр')}
        note={co.length ? tr('{0} компани', num(co.length)) : undefined}
      >
        {co.length
          ? <Bars items={co} selected={sel.company} onSelect={(k) => onPick('company', k)} />
          : uzEmpty(sel)}
      </Section>
    </>
  );
}

/**
 * ДООД зурвасын хэсэг — ӨДРӨӨР ба САРААР, хоёр карт зэрэгцэн.
 */
/**
 * ЦУВААНЫ АЛХМЫН ШИЛЖҮҮЛЭГЧ — картын ГАРЧГИЙН мөрөнд.
 */
export const stepNote = (
  step: 'day' | 'month',
  set: ((v: 'day' | 'month') => void) | null,
  note: ReactNode,
) => (
  <span className={h.stepWrap}>
    {set && (
      <Segmented value={step} onChange={set} label={tr("Цувааны алхам")}
        options={[{ value: 'day', label: tr("Өдөр") }, { value: 'month', label: tr("Сар") }]} />
    )}
    {note != null && <span className={h.stepNote}>{note}</span>}
  </span>
);

export function UzlegFin({ st, sel, onPick, curYm = '', week = true }: {
  st: State; curYm?: string;
  /** «Үзлэг — долоо хоногоор» картыг харуулах эсэх — гүйцэтгэгчийн зэрэгцээ харагдацад хасна (2026-11-03) */
  week?: boolean;
} & Pick) {
  const scroll = useRef<HTMLDivElement>(null);
  /**
   * ӨДӨР ↔ САР — НЭГ КАРТ, гарчгийн шилжүүлэгчтэй (2026-09-17, хэрэглэгчийн
   * хүсэлт: «Техник болон хүн цаг» дээрх хугацааны чарт шиг). Урьд нь өдөр
   * ба сар ХОЁР тусдаа карт байв.
   */
  const [step, setStep] = useState<'day' | 'month'>('day');
  const days = st.state === 'ready' ? byDay(st.rows.filter((x) => uzPass(x, sel, 'day'))) : [];
  const mon = st.state === 'ready' ? byMonth(st.rows.filter((x) => uzPass(x, sel, 'month')), curYm) : [];
  const monPartial = mon.some((x) => x.key === curYm);
  const series = step === 'day' ? days : mon;
  const seriesLen = series.length;
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [seriesLen, step]);

  /* ДОЛОО ХОНОГИЙН ЦУВАА — мөн сүүлийн `SERIES_VISIBLE` үе, гүйлгэгчтэй. */
  const wkScroll = useRef<HTMLDivElement>(null);
  const wk = st.state === 'ready'
    ? byWeek(st.rows.filter((x) => uzPass(x, sel, 'week')))
    : { items: [], score: false };
  const wkLen = wk.items.length;
  useEffect(() => {
    const el = wkScroll.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [wkLen]);

  if (st.state !== 'ready') return null;

  const recent = st.rows.filter((x) => uzPass(x, sel) && x.d > 0).sort((a, b) => b.d - a.d).slice(0, 1);

  return (
    <>
      <Section
        title={step === 'day' ? tr('Үзлэг — өдрөөр') : tr('Үзлэг — сараар')}
        note={stepNote(step, setStep,
          step === 'day'
            ? (days.length ? tr('{0} өдөр', num(days.length)) : null)
            : (recent.length
              ? `${tr('сүүлийнх: {0}', date(recent[0].d))}${monPartial ? ` · ${tr('{0} явагдаж буй сар (дутуу)', CUR_MONTH_MARK)}` : ''}`
              : null))}
        fill
      >
        {series.length
          ? (
            <div className={`${h.dayScroll} ${h.dayScrollFill}`} ref={scroll}>
              <div style={{ minWidth: `${Math.max(100, (series.length / SERIES_VISIBLE) * 100)}%` }}>
                <Series tidyLabels
                  items={series} height={110} unit={tr('үзлэг')} line showValues grow
                  selected={step === 'day' ? sel.day : sel.month}
                  onSelect={(k) => onPick(step === 'day' ? 'day' : 'month', k)}
                />
              </div>
            </div>
          )
          : uzEmpty(sel)}
      </Section>
      {/*
        * ДОЛОО ХОНОГООР — ОНОО. 2026-09-17-нд ХОЁР УДАА өөрчлөгдсөн:
        * «Үзлэг — талбайгаар»-ын оронд баруун баганад багана болж орсон,
        * дараа нь хэрэглэгчийн хүсэлтээр («доошоо цуваул, smooth line
        * болго») ЭНД, өдөр ба сарын цуваатай НЭГ ЗУРВАСТ, ижил муруйгаар.
        * Гурвуулаа ЦАГ ХУГАЦААНЫ цуваа тул зэрэгцэн харагдах нь зөв.
        */}
      {week && (
      <Section
        title={wk.score ? tr('Үзлэг — долоо хоногоор, оноо') : tr('Үзлэг — долоо хоногоор')}
        note={wk.items.length
          ? (wk.score ? tr('авсан / боломжит оноо') : tr('оноо бүртгэгддэггүй · үзлэгийн тоо'))
          : undefined}
        fill
      >
        {wk.items.length
          ? (
            <div className={`${h.dayScroll} ${h.dayScrollFill}`} ref={wkScroll}>
              <div style={{ minWidth: `${Math.max(100, (wk.items.length / SERIES_VISIBLE) * 100)}%` }}>
                <Series tidyLabels
                  items={wk.items} height={110} line showValues grow
                  color={wk.score ? 'var(--good)' : undefined}
                  selected={sel.week} onSelect={(k) => onPick('week', k)}
                />
              </div>
            </div>
          )
          : uzEmpty(sel)}
      </Section>
      )}
    </>
  );
}
