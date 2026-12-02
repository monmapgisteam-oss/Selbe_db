import { t as tr } from '@/lib/i18nCore';
import { ENT_SEARCH_HARD_MAX, entDeletePdf, entItemBlob, entItemTypeOf, entSearch, entUploadDoc, type EntPdf } from '@/lib/entDocs';

/**
 * MA · MIR-ИЙН БАРИМТ (гэрчилгээ · лабораторийн дүн · зураг …) — ГЕОПОРТАЛЫН ТУСДАА ITEM (2026-10-29, хэрэглэгчийн
 * шийдвэр: «тусдаа item болгож орхи, survey-ийн хавтсанд»). FIC · М-акт-тай ижил зам (`entDocs`): item бүр байгууллагад
 * хуваалцагдана, оруулагчийн «Survey-MA» / «Survey-MIR» хавтсанд.
 *
 *   · Холбоос — item-ийн ТАГ: `selbe-chanar-doc` + `ma:<хариу бичгийн №>` эсвэл `mir:<uniquerowid>`; жагсаалт = тагаар хайлт.
 *   · Мета (төрөл · гэрчилгээний № · стандарт · хүчинтэй хугацаа · нэр) — item-ийн `description`-д `k=v;…` (`formatKeywords`).
 *   · Feature service-ийн attachment БИШ — MA давхаргад attachments асаах оролдлого (updateDefinition) хэрэгжээгүй.
 */
export const DOC_TAG = 'selbe-chanar-doc';

export const ATT_TYPES = ['response', 'submittal', 'conf', 'lab', 'qual', 'spec', 'maker', 'photo', 'transl', 'other'] as const;
export type AttType = (typeof ATT_TYPES)[number];
export const attTypeLabel = (t: string): string => ({
  response: tr('Хариу бичгийн эх скан'), submittal: tr('Гүйцэтгэгчийн MA хүсэлт'), conf: tr('Тохирлын гэрчилгээ'),
  lab: tr('Лабораторийн дүн'), qual: tr('Чанарын гэрчилгээ'), spec: tr('Техникийн үзүүлэлт / каталог'),
  maker: tr('Үйлдвэрлэгчийн бүртгэл, зөвшөөрөл'), photo: tr('Зураг'), transl: tr('Орчуулга'), other: tr('Бусад'),
} as Record<string, string>)[t] ?? t;

/** Баримтын мета — `k=v;…` хэлбэрээр (≤255 тэмдэгт; `;` `=` утгаас хасна) */
export type AttMeta = { type: AttType | string; no?: string; std?: string; valid?: string; title?: string };
const clean = (s: string | undefined, max: number) => (s ?? '').replace(/[;=]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export function formatKeywords(m: AttMeta): string {
  const parts = [`t=${clean(m.type, 16) || 'other'}`];
  if (m.no) parts.push(`no=${clean(m.no, 60)}`);
  if (m.std) parts.push(`std=${clean(m.std, 60)}`);
  if (m.valid && /^\d{4}-\d{2}-\d{2}$/.test(m.valid)) parts.push(`valid=${m.valid}`);
  if (m.title) parts.push(`ti=${clean(m.title, 80)}`);
  return parts.join(';').slice(0, 255);
}
export function parseKeywords(k: string | null | undefined): AttMeta {
  const m: AttMeta = { type: 'other' };
  for (const p of (k ?? '').split(';')) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    const key = p.slice(0, i).trim(); const v = p.slice(i + 1).trim();
    if (key === 't' && v) m.type = v;
    else if (key === 'no') m.no = v;
    else if (key === 'std') m.std = v;
    else if (key === 'valid' && /^\d{4}-\d{2}-\d{2}$/.test(v)) m.valid = v;
    else if (key === 'ti') m.title = v;
  }
  /* Survey123-ын өөрийн хавсралт (keywords = асуултын нэр) → төрөл нь тэр нэр */
  if (m.type === 'other' && k && !k.includes('=')) m.type = k.trim();
  return m;
}
/** Хүчинтэй хугацаа дууссан эсэх (өнөөдрөөс өмнө) */
export const isExpired = (valid: string | undefined, now = Date.now()): boolean =>
  !!valid && new Date(`${valid}T23:59:59`).getTime() < now;

export type ChanarDoc = {
  /** Порталын item id */
  id: string;
  name: string;
  size: number | null;
  contentType: string;
  meta: AttMeta;
  owner: string;
  modified: number;
};

/** Баримтын эзэн (MA эсвэл MIR): `key` — холбоосын таг, `folder` — оруулагчийн геопорталын хавтас */
export type DocSubject = { key: string; folder: string };

/** Хайлтын таг — `ma:<№>` · `mir:<guid>`; тагт зай · таслал орохгүй (портал тагийг таслалаар задалдаг) */
export const docKey = (kind: 'ma' | 'mir', id: string): string => `${kind}:${id.replace(/[,\s{}"']/g, '').toLowerCase()}`;

export function docOfItem(it: EntPdf): ChanarDoc {
  return {
    id: it.id, name: it.name || it.title, size: it.size, contentType: it.type === 'Image' ? 'image/*' : 'application/pdf',
    meta: { ...parseKeywords(it.description), ...(it.description?.includes('ti=') ? {} : { title: it.title }) },
    owner: it.owner, modified: it.modified,
  };
}

/**
 * Item-ийн нэг тагийг `docKey`-ийн хэвшүүлэлтээр (2026-12-01): `ma:` / `mir:` таг → жижиг үсэг, зай хасна; бусад таг хэвээр.
 * Геопорталд гараар зассан таг (`MA:SLB-…`, захын зайтай) ч нэг MA-д тооцогдоно — жагсаалт (`listDocs`) ба нэг хайлтын
 * бүлэглэлт (`groupDocsByKey`) ХОЁУЛАА энэ нэг дүрмээр тулгана (өмнө нь жагсаалт яг таарах тагийг л авч, дэлгэц зөрдөг байв).
 */
export function normDocTag(raw: string): string {
  const t = raw.trim();
  const i = t.indexOf(':');
  const kind = i > 0 ? t.slice(0, i).toLowerCase() : '';
  return kind === 'ma' || kind === 'mir' ? docKey(kind, t.slice(i + 1)) : t;
}
/** Item энэ холбоосын тагтай юу (`key` — `docKey`-ийн үр дүн) */
export const hasDocTag = (tags: readonly string[] | undefined, key: string): boolean => (tags ?? []).some((t) => normDocTag(t) === key);

/**
 * ЭНЭ ХӨТЧИД САЯ НЭМСЭН · УСТГАСАН БАРИМТ (2026-12-01). Порталын хайлтын индекс нэмэлт · устгалтаас хэдэн секунд хоцордог тул
 * дөнгөж хавсаргасан PDF хайлтад гарахгүй, дөнгөж устгасан нь гарсаар байдаг. Үүнээс болж цонхыг хаагаад дахин нээхэд MA шат
 * «Баримт дутуу» руу буцаж, FIC · М-актын хаалга (`ficMakt.maDocsGate`) дэлгэцтэй зөрдөг байв. `DOC_LAG_MS` хугацаанд бүх
 * уншигч (`listDocs` · `ma.maAttsIn`) хайлтын үр дүнг энэ тэмдэглэлээр засна; хугацаа өнгөрвөл хайлт өөрөө эх сурвалж.
 * Өгөгдлийн кэш БИШ (серверийн хариуг хадгалахгүй) — өөрийн бичилтийн түр тэмдэглэл; тиймээс автобусын хүчингүй болголтод хаягдахгүй.
 */
export const DOC_LAG_MS = 120_000;
const recentAdded = new Map<string, { key: string; doc: ChanarDoc; at: number }>();
const recentRemoved = new Map<string, number>();
export function noteDocAdded(key: string, doc: ChanarDoc, now = Date.now()): void {
  recentRemoved.delete(doc.id);
  recentAdded.set(doc.id, { key, doc, at: now });
}
export function noteDocRemoved(id: string, now = Date.now()): void {
  recentAdded.delete(id);
  recentRemoved.set(id, now);
}
/** Хайлтаас ирсэн жагсаалтыг саяын нэмэлт · устгалтаар засна (тестлэгдэнэ): устгасныг хасна, хайлтад хараахан гараагүй нэмснийг эхэнд */
export function withRecentDocs(key: string, docs: readonly ChanarDoc[], now = Date.now()): ChanarDoc[] {
  for (const [id, at] of recentRemoved) if (now - at >= DOC_LAG_MS) recentRemoved.delete(id);
  for (const [id, e] of recentAdded) if (now - e.at >= DOC_LAG_MS) recentAdded.delete(id);
  const out = docs.filter((d) => !recentRemoved.has(d.id));
  const fresh = [...recentAdded.values()].filter((e) => e.key === key && !out.some((d) => d.id === e.doc.id)).map((e) => e.doc);
  return fresh.length ? [...fresh.reverse(), ...out] : out;
}

/** Тухайн MA/MIR-ийн баримтууд (сүүлд өөрчлөгдсөн нь эхэнд). Хайлт тагаар; үр дүнг тагаар дахин шүүнэ (хайлт ойролцоо таардаг). */
export async function listDocs(key: string): Promise<ChanarDoc[]> {
  const items = await entSearch(`tags:"${DOC_TAG}" AND tags:"${key}"`);
  return withRecentDocs(key, items.filter((it) => hasDocTag(it.tags, key)).map(docOfItem));
}

/**
 * БҮХ MA (эсвэл MIR)-ИЙН БАРИМТ НЭГ ХАЙЛТААР (2026-12-01) — MA-гийн картын жагсаалт карт бүрд тусдаа хайлт хийхгүйн тулд.
 * `by` — холбоосын таг (`ma:<№>` — `docKey`-ийн хэвшүүлэлтээр) → баримтууд; `truncated` — портал хайлтын хязгаарт
 * (`ENT_SEARCH_HARD_MAX`) хүрсэн тул зарим баримт дутуу байж болно: тэр үед «байхгүй» гэж ДҮГНЭЖ БОЛОХГҮЙ (байгаа нь үнэн).
 */
export type DocIndex = { by: Map<string, ChanarDoc[]>; truncated: boolean };

/**
 * Item-уудыг `ma:` / `mir:` тагаар нь бүлэглэнэ (тестлэгдэнэ) — чанарын баримтын таггүй, эсвэл өөр төрлийн тагтай item орохгүй.
 * Түлхүүрийг `docKey`-ээр хэвшүүлнэ (жижиг үсэг · зай хасна) — `maDocKey` / `mirDocKey`-ээр шууд хайж болно.
 */
export function groupDocsByKey(items: readonly EntPdf[], kind: 'ma' | 'mir'): Map<string, ChanarDoc[]> {
  const out = new Map<string, ChanarDoc[]>();
  const pre = `${kind}:`;
  for (const it of items) {
    const tags = it.tags ?? [];
    if (!tags.includes(DOC_TAG)) continue;
    const keys = new Set<string>();
    for (const raw of tags) {
      const k = normDocTag(raw);
      if (k.startsWith(pre) && k.length > pre.length) keys.add(k);
    }
    if (!keys.size) continue;
    const doc = docOfItem(it);
    for (const k of keys) {
      const l = out.get(k);
      if (l) l.push(doc); else out.set(k, [doc]);
    }
  }
  return out;
}

export async function listAllDocs(kind: 'ma' | 'mir'): Promise<DocIndex> {
  const items = await entSearch(`tags:"${DOC_TAG}"`, ENT_SEARCH_HARD_MAX);
  return { by: groupDocsByKey(items, kind), truncated: items.length >= ENT_SEARCH_HARD_MAX };
}

export async function addDoc(subject: DocSubject, file: File, meta: AttMeta): Promise<{ doc: ChanarDoc; warn?: string }> {
  const title = (meta.title ?? '').trim() || file.name.replace(/\.(pdf|jpe?g|png)$/i, '');
  const { item, warn } = await entUploadDoc(file, {
    title, folder: subject.folder, description: formatKeywords({ ...meta, title }),
    tags: [DOC_TAG, subject.key, `t:${(meta.type || 'other').replace(/[,\s]/g, '')}`],
  });
  /* `type` — хариу уншигдаагүй үеийн нөөц item-д төрөл байхгүй; файлаас тогтооно (зураг PDF гэж тоологдохгүй) */
  const doc = docOfItem({ ...item, type: item.type || entItemTypeOf(file) || '', description: formatKeywords({ ...meta, title }), name: item.name || file.name });
  noteDocAdded(subject.key, doc);
  return { doc, warn };
}

/** Item устгана — порталд зөвхөн эзэн / админ; бусдад портал татгалзана (алдаа ил) */
export async function deleteDoc(doc: ChanarDoc): Promise<void> {
  await entDeletePdf(doc.id, doc.owner);
  noteDocRemoved(doc.id);
}

/** Баримтын файл — токентой POST, Blob (objectURL-ээр нээнэ) */
export const docBlob = (doc: ChanarDoc): Promise<Blob> => entItemBlob(doc.id);
