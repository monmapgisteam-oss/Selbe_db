import { t as tr } from '@/lib/i18nCore';
import { queryFeatures } from '@/lib/query';
import { CHANAR_MA_SVC } from '@/lib/services/env';
import { addDoc, attTypeLabel, deleteDoc, docKey, listAllDocs, listDocs, withRecentDocs, type AttMeta, type ChanarDoc, type DocIndex } from '@/lib/chanarDocs';
import { entItemTypeOf } from '@/lib/entDocs';
import { currentUser, requireCap } from '@/lib/who';
import { AUTH } from '@/lib/services';
import { hasCap } from '@/lib/caps';
import { capLabel } from '@/modules/capText';

/**
 * MA — МАТЕРИАЛ БАТАЛГААЖУУЛАЛТ (2026-10-09). Survey123 маягт → Enterprise hosted
 * feature service (`services/env.ts` CHANAR_MA_SVC — Enterprise, давхарга `/0`). Портал УНШИНА, бөглөхгүй.
 */
export const MA_URL = CHANAR_MA_SVC ? `${CHANAR_MA_SVC}/FeatureServer/0` : '';

export type Verdict = 'A' | 'AN' | 'R';

export type MaRow = {
  oid: number;
  globalId: string;
  respNo: string;
  respDate: number | null;
  recvDate: number | null;
  subDocNo: string;
  pkg: string;
  pkgLabel: string;
  contractor: string;
  material: string;
  /** `багц:des` түлхүүрүүд — дараалал Survey123-ынх */
  works: string[];
  verdict: Verdict | null;
  anNote: string;
  rReason: string;
  docItems: string[];
  apprName: string;
  apprPos: string;
  revName: string;
  revPos: string;
  ackName: string;
  ackPos: string;
  prepName: string;
  prepPos: string;
  recvByName: string;
  recvByPos: string;
  created: number | null;
  edited: number | null;
};

/** МА хүснэгтийн талбарууд — `tools/data-audit.mjs` схемийн тулгалтад ч (2026-11-04) */
export const MA_F = {
  oid: 'objectid', gid: 'globalid', pkg: 'pkg', pkgLabel: 'pkg_label', contractorName: 'contractor_name',
  materialName: 'material_name', subDocNo: 'sub_doc_no', recvDate: 'recv_date', respNo: 'resp_no', respDate: 'resp_date',
  /* 2026-10-29: `works` (4000 тэмдэгт ≈ 300 ажил) → `works_all` (25000); хуучин `works` талбарыг 2026-10-30 устгасан */
  works: 'works_all', docItems: 'doc_items', verdict: 'verdict', anNote: 'an_note', rReason: 'r_reason',
  apprName: 'appr_name', apprPos: 'appr_pos', revName: 'rev_name', revPos: 'rev_pos', ackName: 'ack_name', ackPos: 'ack_pos',
  prepName: 'prep_name', prepPos: 'prep_pos', recvByName: 'recv_by_name', recvByPos: 'recv_by_pos', created: 'created_date', edited: 'last_edited_date',
} as const;
const F = MA_F;

const str = (v: unknown): string => (v == null ? '' : String(v).trim());
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Survey123 select_multiple → утгын жагсаалт. Survey123 ТАСЛАЛААР хадгалдаг (ODK нь зайгаар) — хоёуланг таслана; давхардал · хоосон хасна */
export function splitMulti(v: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of str(v).split(/[\s,]+/)) {
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export function toVerdict(v: unknown): Verdict | null {
  const s = str(v).toUpperCase();
  return s === 'A' || s === 'AN' || s === 'R' ? s : null;
}

/** Нэг мөрийн атрибут → `MaRow` (тестлэгдэнэ) */
export function rowOf(a: Record<string, unknown>): MaRow {
  return {
    oid: Number(a[F.oid]),
    globalId: str(a[F.gid]),
    respNo: str(a[F.respNo]),
    respDate: num(a[F.respDate]),
    recvDate: num(a[F.recvDate]),
    subDocNo: str(a[F.subDocNo]),
    pkg: str(a[F.pkg]),
    pkgLabel: str(a[F.pkgLabel]) || str(a[F.pkg]),
    contractor: str(a[F.contractorName]),
    material: str(a[F.materialName]),
    works: splitMulti(a[F.works]),
    verdict: toVerdict(a[F.verdict]),
    anNote: str(a[F.anNote]),
    rReason: str(a[F.rReason]),
    docItems: splitMulti(a[F.docItems]),
    apprName: str(a[F.apprName]),
    apprPos: str(a[F.apprPos]),
    revName: str(a[F.revName]),
    revPos: str(a[F.revPos]),
    ackName: str(a[F.ackName]),
    ackPos: str(a[F.ackPos]),
    prepName: str(a[F.prepName]),
    prepPos: str(a[F.prepPos]),
    recvByName: str(a[F.recvByName]),
    recvByPos: str(a[F.recvByPos]),
    created: num(a[F.created]),
    edited: num(a[F.edited]),
  };
}

/** Бүх MA — сүүлд илгээсэн нь эхэнд */
export async function loadMa(): Promise<MaRow[]> {
  if (!MA_URL) throw new Error(tr('MA үйлчилгээ тохируулаагүй.'));
  /* `queryFeatures` → хавтгай атрибут (`Row`), хуудаслалт · 200-аар ирсэн `{error}` дотроо */
  const rows = await queryFeatures(MA_URL, { where: '1=1', outFields: ['*'], orderBy: `${F.oid} DESC` });
  return rows.map((r) => rowOf(r as Record<string, unknown>));
}

export const verdictLabel = (v: Verdict | null): string =>
  v === 'A' ? tr('A — Зөвшөөрсөн') : v === 'AN' ? tr('AN — Саналтай зөвшөөрсөн') : v === 'R' ? tr('R — Буцаасан') : tr('Шийдвэргүй');

/** Батлагдсан (ажил эхлэх хаалгыг нээдэг) шийдвэр — A эсвэл AN */
export const isApproved = (v: Verdict | null): boolean => v === 'A' || v === 'AN';

/**
 * АЖИЛ БҮРИЙН MA ХААЛГА. Тухайн ажлыг (`багц:des`) сонгосон MA-ууд дундаас:
 *   · нэг ч MA байхгүй → 'none' (материал баталгаажуулалт шаардагдаагүй гэж ҮЗЭХГҮЙ — тодорхойгүй);
 *   · бүгд A/AN → 'ok'; аль нэг нь R эсвэл шийдвэргүй → 'blocked'.
 */
export type MaGate = 'none' | 'ok' | 'blocked';
export function maGateOf(workKey: string, rows: readonly MaRow[]): { gate: MaGate; mas: MaRow[] } {
  /* 2026-11-18: шинэ дугаараар дахин ирүүлж солигдсон буцаалт (R) хаалганд тооцогдохгүй — урьд нь ажлыг үүрд хаадаг байв */
  const mas = effectiveMas(rows).filter((r) => r.works.includes(workKey));
  if (!mas.length) return { gate: 'none', mas };
  return { gate: mas.every((r) => isApproved(r.verdict)) ? 'ok' : 'blocked', mas };
}

/**
 * ЧАНАРЫН ГИНЖ — MA → MIR → FIC → М-акт (2026-10-09, хэрэглэгч: «MA үүсэх бүрд араас нь
 * уялдаанууд харагдана, тэдгээр дээр шатлалын уялдаа»). MA бүрийн картан дээр 4 шат.
 */
export type StageKey = 'MA' | 'MIR' | 'FIC' | 'MAKT';
/* 2026-12-01: 'docs' — шийдвэр A/AN боловч шаардлагатай хоёр PDF-ийн аль нэг дутуу; 'unknown' — шийдвэр A/AN,
   хавсралт уншигдаагүй тул батлагдсан эсэх тодорхойгүй (зөвхөн MA шатанд) */
export type StageState = 'done' | 'rejected' | 'pending' | 'next' | 'locked' | 'docs' | 'unknown';
export type ChainInput = { MIR?: Verdict | null; FIC?: Verdict | null; MAKT?: Verdict | null };
export type Stage = { key: StageKey; state: StageState };

/**
 * MA-ГИЙН ХОЁР PDF (2026-12-01, хэрэглэгчийн эцсийн шийдвэр): гараар хөтөлж байсан архивт нэг MA = гүйцэтгэгчийн НЭГ нэгтгэсэн
 * хүсэлтийн PDF + НЭГ хариу бичгийн PDF. Тиймээс MA нь шийдвэр A/AN гарсан БА `submittal` («Гүйцэтгэгчийн MA хүсэлт») ба
 * `response` («Хариу бичгийн эх скан») төрлийн хавсралт тус бүр ядаж нэг байгаа үед л «Батлагдсан». Урьд нь зөвхөн шийдвэрээр
 * ногоон болдог байсан тул PDF оруулаагүй MA батлагдсан мэт харагддаг байв. Survey123-ын `doc_items` жагсаалт юуг ч ХААХГҮЙ.
 */
export const MA_REQ_DOCS = ['submittal', 'response'] as const;
export type MaReqDoc = (typeof MA_REQ_DOCS)[number];
/** 'ok' — хоёр PDF бүрэн; 'missing' — дутуу; 'unknown' — хавсралт уншигдаагүй (нэвтрээгүй · ачаалж буй · алдаа) */
export type DocsState = 'ok' | 'missing' | 'unknown';
type AttLike = { meta: Pick<AttMeta, 'type'>; contentType?: string };

/**
 * Шаардлагатай хоёр төрлөөс дутуу нь (`MA_REQ_DOCS`-ийн дарааллаар). Бусад төрлийн хавсралт (гэрчилгээ · лаб · бусад …) орлохгүй.
 * 2026-12-01: дүрэм нь PDF — тэр төрлөөр хавсаргасан ЗУРАГ (JPG · PNG) тоологдохгүй («PDF 2/2» гэж худал харуулахгүй).
 */
export function maDocsMissing(atts: readonly AttLike[]): MaReqDoc[] {
  const have = new Set(atts.filter((a) => !(a.contentType ?? '').toLowerCase().startsWith('image/')).map((a) => String(a.meta.type ?? '').trim()));
  return MA_REQ_DOCS.filter((x) => !have.has(x));
}

/** `atts` нь `null` / `undefined` — хавсралт уншигдаагүй → 'unknown' (батлагдсан гэж үзэхгүй) */
export function maDocsState(atts: readonly AttLike[] | null | undefined): DocsState {
  if (!atts) return 'unknown';
  return maDocsMissing(atts).length ? 'missing' : 'ok';
}

const stageState = (v: Verdict | null | undefined): StageState =>
  v === undefined ? 'next' : v == null ? 'pending' : isApproved(v) ? 'done' : 'rejected';

/** `docs` — MA-гийн хоёр PDF-ийн бүрдэл (`maDocsState`); шийдвэр R / шийдвэргүй үед нөлөөгүй. Дутуу / тодорхойгүй бол дараагийн шатууд хаалттай */
export function chainOf(ma: Verdict | null, docs: DocsState, next: ChainInput = {}): Stage[] {
  const maState: StageState = ma == null ? 'pending' : !isApproved(ma) ? 'rejected'
    : docs === 'ok' ? 'done' : docs === 'missing' ? 'docs' : 'unknown';
  const out: Stage[] = [{ key: 'MA', state: maState }];
  for (const key of ['MIR', 'FIC', 'MAKT'] as const) {
    const prev = out[out.length - 1].state;
    out.push({ key, state: prev === 'done' ? stageState(next[key]) : 'locked' });
  }
  return out;
}
export const ipcReady = (chain: readonly Stage[]): boolean => chain.every((s) => s.state === 'done');
export const stageLabel = (k: StageKey): string =>
  k === 'MA' ? tr('MA · Материал') : k === 'MIR' ? tr('MIR · Үзлэг') : k === 'FIC' ? tr('FIC · Явцын үзлэг') : tr('М-акт · Дууссан');
export const stageStateLabel = (s: StageState): string =>
  s === 'done' ? tr('Батлагдсан') : s === 'rejected' ? tr('Буцаасан') : s === 'pending' ? tr('Хянагч шийднэ')
    : s === 'next' ? tr('Гүйцэтгэгч оруулна') : s === 'docs' ? tr('Баримт дутуу') : s === 'unknown' ? tr('Тодорхойгүй') : tr('Хаалттай');

/**
 * Нэг хариу бичгийн дугаар (`resp_no`) олон удаа илгээгдсэн бол (засвар · давхар илгээлт)
 * ХАМГИЙН СҮҮЛИЙНХ (их objectid) л хүчинтэй. Дугааргүй мөр тус бүр өөрөө.
 */
export function latestPerRespNo(rows: readonly MaRow[]): MaRow[] {
  const best = new Map<string, MaRow>();
  const loose: MaRow[] = [];
  for (const r of rows) {
    if (!r.respNo) { loose.push(r); continue; }
    const cur = best.get(r.respNo);
    if (!cur || r.oid > cur.oid) best.set(r.respNo, r);
  }
  return [...best.values(), ...loose].sort((a, b) => b.oid - a.oid);
}

/**
 * ДАХИН ИРҮҮЛСЭН MA-ГИЙН ХОЛБОО (2026-10-23, UX аудит Q10). Буцаасан (R) MA-г гүйцэтгэгч засаад ШИНЭ хариу
 * бичгийн дугаартай илгээвэл `latestPerRespNo` хоёуланг нь тусдаа карт болгодог тул «хоёр өөр материал» мэт
 * харагддаг байв. Нэг багц + нэг материалын нэр (том/жижиг үсэг · зай ялгахгүй) доторх R мөрийн ДАРААГИЙН
 * (их objectid) мөрийг түүний дахин ирүүлэлт гэж холбоно.
 */
/** 2026-11-27: `prevs` — энэ MA-гаар солигдсон БҮХ буцаалт (нэг MA хэд хэдэн тусдаа буцаалтын ажлыг хамарч болно), objectid
 * буурахаар; `prev` = хамгийн сүүлийнх нь (`prevs[0]`) */
export type ResubLink = { prev?: MaRow; prevs?: MaRow[]; next?: MaRow };
/** Нэг багц + нэг материалын нэрээр бүлэглэнэ — бүлэг бүр objectid өсөхөөр */
function resubGroups(rows: readonly MaRow[]): MaRow[][] {
  const groups = new Map<string, MaRow[]>();
  for (const r of rows) {
    const mat = r.material.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!mat || !r.pkg) continue;
    const k = `${r.pkg}|${mat}`;
    const g = groups.get(k);
    if (g) g.push(r); else groups.set(k, [r]);
  }
  const out = [...groups.values()];
  for (const g of out) g.sort((a, b) => a.oid - b.oid);
  return out;
}
/** 2026-11-27: дараагийн MA нь буцаасан MA-гийн ажлын ядаж нэгийг хамарсан бол л дахин ирүүлэлт (ажилгүй R — хуучнаараа) */
const sharesWork = (rej: MaRow, nxt: MaRow): boolean => !rej.works.length || rej.works.some((w) => nxt.works.includes(w));
export function resubmitLinks(rows: readonly MaRow[]): Map<number, ResubLink> {
  const out = new Map<number, ResubLink>();
  for (const g of resubGroups(rows)) {
    for (let i = 0; i + 1 < g.length; i++) {
      if (g[i].verdict !== 'R') continue;
      const nx = g.slice(i + 1).find((x) => sharesWork(g[i], x));
      if (!nx) continue;
      out.set(g[i].oid, { ...out.get(g[i].oid), next: nx });
      /* g нь objectid өсөхөөр — шинэ буцаалт урд орно; `prev`-ийг дарж бичихгүй, бүгдийг `prevs`-д хадгална */
      const prevs = [g[i], ...(out.get(nx.oid)?.prevs ?? [])];
      out.set(nx.oid, { ...out.get(nx.oid), prev: prevs[0], prevs });
    }
  }
  return out;
}

/**
 * КАРТЫН ДАРААЛАЛ (2026-11-27) — дахин ирүүлсэн MA-гийн ДООР түүгээр солигдсон буцаалтууд (`prevs` бүгд, гинжээр нь).
 * Мөр бүр ЯГ нэг удаа гарна: нэг MA хоёр тусдаа буцаалтыг хамарсан ч аль нь ч жагсаалтаас алга болохгүй.
 */
export function resubOrder(rows: readonly MaRow[], links: ReadonlyMap<number, ResubLink>): MaRow[] {
  const out: MaRow[] = [];
  const seen = new Set<number>();
  const emit = (r: MaRow): void => {
    if (seen.has(r.oid)) return;
    seen.add(r.oid);
    out.push(r);
    for (const p of links.get(r.oid)?.prevs ?? []) emit(p);
  };
  for (const r of rows) if (!links.get(r.oid)?.next) emit(r); // буцаалт нь шинэ хувилбарынхаа доор орно
  for (const r of rows) emit(r); // хамгаалалт: шинэ хувилбар нь `rows`-д байхгүй мөр ч алдагдахгүй
  return out;
}

/**
 * ХҮЧИНТЭЙ MA мөрүүд (2026-11-18) — дугаар бүрийн сүүлийн илгээлт (`latestPerRespNo`), үүнээс ШИНЭ дугаараар дахин ирүүлж
 * солигдсон буцаалтыг хассан. 2026-11-27: буцаалт (R) зөвхөн дараагийн MA-ууд (ижил багц + материал) хамарсан ажлынхаа
 * хувьд солигдоно — бүх ажлыг нь хамарсан бол хасагдана; хэсэгчлэн бол ХАМРААГҮЙ ажлуудаараа хүчинтэй хэвээр (`works`
 * нь зөвхөн тэдгээр ажил) — буцаасан ажил хаалттай үлдэнэ.
 */
export function effectiveMas(rows: readonly MaRow[]): MaRow[] {
  const latest = latestPerRespNo(rows);
  const repl = new Map<number, MaRow | null>();
  for (const g of resubGroups(latest)) {
    g.forEach((r, i) => {
      if (r.verdict !== 'R') return;
      const later = g.slice(i + 1);
      if (!later.length) return;
      if (!r.works.length) { repl.set(r.oid, null); return; }
      const left = r.works.filter((w) => !later.some((x) => x.works.includes(w)));
      if (!left.length) repl.set(r.oid, null);
      else if (left.length < r.works.length) repl.set(r.oid, { ...r, works: left });
    });
  }
  const out: MaRow[] = [];
  for (const r of latest) {
    if (!repl.has(r.oid)) { out.push(r); continue; }
    const v = repl.get(r.oid);
    if (v) out.push(v);
  }
  return out;
}

/* ═══════════════ БАРИМТ — геопорталын тусдаа item (`chanarDocs`, 2026-10-29) ═══════════════ */

export { ATT_TYPES, attTypeLabel, formatKeywords, parseKeywords, isExpired, type AttType, type AttMeta } from '@/lib/chanarDocs';
export type MaAtt = ChanarDoc;

/** Оруулагчийн геопорталын хавтас — Survey123 Connect-ийн MA маягтын хавтастай ижил нэр */
export const MA_DOC_FOLDER = 'Survey-MA';
/** Холбоосын таг — хариу бичгийн дугаараар; дугааргүй MA-д objectid-оор */
export const maDocKey = (ma: Pick<MaRow, 'respNo' | 'oid'>): string => docKey('ma', ma.respNo || `oid-${ma.oid}`);

/** Нэвтэрсэн хэрэглэгчид харагдах, энэ MA-д холбогдсон item-ууд (Enterprise сешн шаардана) */
export const listMaAtts = (ma: Pick<MaRow, 'respNo' | 'oid'>): Promise<MaAtt[]> => listDocs(maDocKey(ma));

/** Бүх MA-гийн хавсралт НЭГ хайлтаар (2026-12-01) — картын жагсаалт · цэсний тэмдэгт; карт бүрд тусдаа хайлт хийхгүй */
export type MaAttIndex = DocIndex;
export const loadMaAttIndex = (): Promise<MaAttIndex> => listAllDocs('ma');
/**
 * Индексээс нэг MA-гийн хавсралтууд. `null` = тодорхойгүй: хайлт хязгаартаа тасарсан (`truncated`) БА олдсон хавсралтаар
 * PDF дутуу гарч байвал «дутуу» гэж дүгнэхгүй (олдоогүй нь тасарсан хэсэгт байж болно). Бүрэн олдсон бол тасарсан ч үнэн.
 */
export function maAttsIn(ma: Pick<MaRow, 'respNo' | 'oid'>, idx: MaAttIndex): MaAtt[] | null {
  /* Энэ хөтчид саяхан нэмсэн · устгасныг тооцно (`withRecentDocs`) — индекс (дэлгэцийн, цэсний тэмдгийн TTL кэш) хоцорсон ч зөв */
  const key = maDocKey(ma);
  const l = withRecentDocs(key, idx.by.get(key) ?? []);
  return idx.truncated && maDocsMissing(l).length ? null : l;
}

/**
 * Нэг MA-гийн дутуу PDF — ОДОО порталаас уншиж (Enterprise сешн шаардана; `ficMakt` хаалганд). Шийдвэр A/AN биш бол хайлт
 * хийхгүй (гинж өөрөө хаана).
 */
export async function maDocsMissingNow(ma: Pick<MaRow, 'respNo' | 'oid' | 'verdict'>): Promise<MaReqDoc[]> {
  if (!isApproved(ma.verdict)) return [];
  return maDocsMissing(await listMaAtts(ma));
}

/**
 * MA «БАТЛАГДСАН» БИШ БОЛ ШАЛТГААН (2026-12-01, хэрэглэгчийн шийдвэр: «MA батлагдаагүй бол MIR илгээж болно, гэхдээ систем дээр
 * PDF оруулах гэх мэт нь хориотой»). Хоосон мөр = батлагдсан (шийдвэр A/AN БА хоёр PDF бүрэн). MIR-ийн хавсралтын дэлгэцийн
 * түгжээ (`Ma.tsx`) ба бичилтийн хаалга (`mir.mirMaGate`) ХОЁУЛАА энэ нэг дүрмийг хэрэглэнэ — хоёр өөр дүрэм бичигдэхгүй.
 * `ma` байхгүй (MIR-ийн MA дугаар аль ч MA-тай таараагүй) → батлагдаагүй. `missing` — `maDocsMissing` / `maDocsMissingNow`-ийн үр дүн.
 */
export function maUnapprovedWhy(ma: Pick<MaRow, 'respNo' | 'verdict'> | undefined, missing: readonly MaReqDoc[], maNo = ''): string {
  if (!ma) return maNo ? tr('«{0}» дугаартай MA олдсонгүй.', maNo) : tr('MIR-д MA дугаар бичигдээгүй.');
  if (ma.verdict == null) return tr('MA {0}-д шийдвэр гараагүй.', ma.respNo);
  if (!isApproved(ma.verdict)) return tr('MA {0} буцаагдсан (R).', ma.respNo);
  if (missing.length) return tr('MA {0}-д PDF дутуу: {1}.', ma.respNo, missing.map((x) => `«${attTypeLabel(x)}»`).join(', '));
  return '';
}

export function requireAttachCap(): void {
  try { requireCap('chanarAuthor'); } catch {
    try { requireCap('chanarReview'); } catch {
      throw new Error(tr('Энэ үйлдэлд эрхгүй — админаас «{0}» эсвэл «{1}» эрх авна уу.', capLabel('chanarAuthor'), capLabel('chanarReview')));
    }
  }
}

export async function maAttachScopeDeny(
  pkgKey: string,
  strict: boolean = typeof window !== 'undefined' && !!AUTH.appId,
): Promise<string | null> {
  if (!strict) return null;
  const me = currentUser();
  if (!me) return tr('Нэвтэрсэн хэрэглэгч тодорхойгүй — дахин нэвтэрнэ үү.');
  const [{ PKGS }, { isAuthorFor, reviewerRolesFor }] = await Promise.all([
    import('@/modules/sheet/bagts.pkg'), import('@/lib/chanarAcl'),
  ]);
  const bagts = PKGS.find((p) => p.key === pkgKey)?.group ?? '';
  if (!bagts) return tr('MA-гийн багц ({0}) танигдсангүй — багцын хүрээг шалгах боломжгүй.', pkgKey || '—');
  const asAuthor = hasCap(me, 'chanarAuthor') && isAuthorFor(me, bagts);
  const asReviewer = hasCap(me, 'chanarReview') && reviewerRolesFor(me, bagts).length > 0;
  return asAuthor || asReviewer ? null : tr('«{0}» багцад чанарын баримтын эрхгүй — MA-гийн хавсралт нэмэх, устгах боломжгүй.', bagts);
}

/** Хавсралтын бичилтийн өмнө: MA мөрийг серверээс олж багцын хүрээг шалгана (`maAttachScopeDeny`) */
async function requireAttachScope(oid: number): Promise<void> {
  if (!(typeof window !== 'undefined' && !!AUTH.appId)) return;
  const ma = (await loadMa()).find((r) => r.oid === Number(oid));
  if (!ma) throw new Error(tr('MA олдсонгүй — устгагдсан байж магадгүй.'));
  const deny = await maAttachScopeDeny(ma.pkg);
  if (deny) throw new Error(deny);
}

/** Баримт нэмнэ — item оруулж байгууллагад хуваалцана; `warn` = хуваалцаж чадаагүй анхааруулга */
export async function addMaAtt(ma: Pick<MaRow, 'respNo' | 'oid'>, file: File, meta: AttMeta): Promise<{ doc: MaAtt; warn?: string }> {
  const oid = ma.oid;
  /* 2026-12-01: шаардлагатай хоёр төрөл зөвхөн PDF — зураг тэр төрлөөр хадгалагдвал MA-гийн бүрдэлд тоологдохгүй тул оруулахгүй */
  if ((MA_REQ_DOCS as readonly string[]).includes(meta.type) && entItemTypeOf(file) !== 'PDF') {
    throw new Error(tr('«{0}» төрөлд зөвхөн PDF файл хавсаргана.', attTypeLabel(meta.type)));
  }
  requireAttachCap();
  await requireAttachScope(oid);
  return addDoc({ key: maDocKey(ma), folder: MA_DOC_FOLDER }, file, meta);
}

export async function deleteMaAtt(ma: Pick<MaRow, 'respNo' | 'oid'>, att: MaAtt): Promise<void> {
  const oid = ma.oid;
  requireAttachCap();
  await requireAttachScope(oid);
  await deleteDoc(att);
}

export { docBlob as maAttBlob } from '@/lib/chanarDocs';
