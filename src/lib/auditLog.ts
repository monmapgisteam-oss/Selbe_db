/**
 * ӨӨРЧЛӨЛТИЙН ТҮҮХ (2026-11-20, хэрэглэгч: бодит ашиглалтад «хэн, хэзээ, юуг юу болгосон» харагдах ёстой).
 *
 * ХАМРАХ ХҮРЭЭ (2026-11-30, аудит — урьд «бүх бичилт» гэж бичсэн нь буруу байв): ЗӨВХӨН `tableWrite.applyAll`-аар явсан бичилт
 * ба эрхийн хүснэгтийн бичилт (`permsRemote` — эрх олгох · хасах), 2026-12-09-өөс батлагдсан гүйцэтгэлийн нэгтгэлийн (190,
 * `negtgelWrite`) шууд бичилт. Бусад шууд `applyEdits` дууддаг урсгалууд (гүйцэтгэл · хуваарь ·
 * ажил · тоо хэмжээний баталгаа, бөглөх хуудас, ХАБЭА г.м.) ЭНД БҮРТГЭГДЭХГҮЙ — тэд өөрийн төлөвийн мөртэй. Хуучин утга
 * хадгалагдахгүй (зөвхөн шинэ утга); устгалд багана · утга алга.
 *
 * Бичилт амжилттай болсны дараа энд нэг мөр бүртгэгдэнэ: огноо, хэрэглэгч, хүснэгт,
 * мөр (objectid), үйлдэл (нэмсэн · зассан · устгасан), багана, тэр баганын утга (багана бүр нэг мөр). Хүснэгт: `Guitsetgel_talbe/235` «audit» (notebook-оор
 * үүсгэнэ). Бүртгэл унах нь ҮНДСЭН бичилтийг хэзээ ч зогсоохгүй — алдааг консолд л бичнэ. Хүснэгт БАЙХГҮЙ үед л дахин
 * оролдохгүй (сешнд нэг удаа, `tableMissing`); бусад алдаа (нэг удаагийн 400 г.м.) дараагийн бичилтийн бүртгэлийг зогсоохгүй.
 */
import { SYS_AUDIT } from '@/lib/services/env';
import { arcgisPost } from './authToken';
import { currentUser } from './who';
import { serverNow } from './serverClock';

export type AuditOp = 'add' | 'update' | 'delete';
export type AuditEntry = { table: string; oid: number | null; op: AuditOp; values: Record<string, unknown> | null };

/** Нэг утгын дээд урт — хүснэгтийн талбар 4000 тэмдэгт */
const MAX = 3900;
let broken = false;

/** Хүснэгтийн богино нэр: «…/Guitsetgel_talbe/FeatureServer/182» → «Guitsetgel_talbe/182» (цэвэр) */
export function tableName(url: string): string {
  const m = /\/([^/]+)\/(?:Feature|Map)Server\/(\d+)\/?$/.exec(url);
  return m ? `${m[1]}/${m[2]}` : url.slice(-60);
}

/** Нэг нүдний утга — бичвэр болгоно (урт бол тайрна) */
const cell = (v: unknown): string | null => {
  if (v == null) return null;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return t.length > MAX ? `${t.slice(0, MAX)}…` : t;
};

/**
 * Бүртгэлийн мөрүүд (цэвэр). 2026-11-23 (хэрэглэгч: «нэг нүдэнд нэг утга»): бичигдсэн БАГАНА БҮР НЭГ МӨР — `bagana` (баганын
 * нэр), `utga` (тэр баганын шинэ утга). Мөрийн дугаарын багана (`objectid`) тусдаа `oid`-д байгаа тул давтахгүй. Утгагүй
 * үйлдэл (устгал) — баганагүй ганц мөр.
 */
export function auditRows(entries: readonly AuditEntry[], user: string | null, at: number): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const e of entries) {
    const head = { ognoo: at, hereglegch: user ?? null, husnegt: e.table, oid: e.oid, uildel: e.op };
    const cols = Object.entries(e.values ?? {}).filter(([k]) => !/^objectid$/i.test(k));
    if (!cols.length) { out.push({ attributes: { ...head, bagana: null, utga: null } }); continue; }
    for (const [k, v] of cols) out.push({ attributes: { ...head, bagana: k, utga: cell(v) } });
  }
  return out;
}

/**
 * ХҮСНЭГТ АЛГА гэсэн алдаа юу (цэвэр). 2026-11-30 (аудит): урьд нь мессежид «400» байхад л (`describeArcgisError` кодыг
 * төгсгөлд нь нэмдэг — «… [Guitsetgel_talbe/FeatureServer/235/applyEdits 400]») бүртгэл сешний турш унтардаг байв. Одоо зөвхөн
 * хүснэгт / хаяг олдоогүйг илтгэх бичвэр, эсвэл 404 код.
 */
export function tableMissing(message: string): boolean {
  const m = message.trim();
  return /not found|does not exist|Invalid URL/i.test(m) || /^HTTP 404$/.test(m) || / 404\]$/.test(m);
}

/** `applyEdits`-ийн хариунд БИЧИГДЭЭГҮЙ мөрийн тоо (цэвэр) — хариу ирээгүй мөр ч бичигдээгүйд тооцогдоно */
export function auditRejected(res: unknown, sent: number): number {
  const list = (res as { addResults?: unknown } | null)?.addResults;
  const ok = Array.isArray(list) ? list.filter((r) => (r as { success?: unknown } | null)?.success !== false).length : 0;
  return Math.max(0, sent - ok);
}

/** Бичилтийг бүртгэнэ — алдаа гаргахгүй, үндсэн урсгалыг хүлээлгэхгүй */
export function logAudit(entries: readonly AuditEntry[]): void {
  if (broken || !entries.length || !SYS_AUDIT || typeof window === 'undefined') return;
  /* 2026-12-09 (01-11): серверийн цагаар — хөтчийн цаг буруу бол түүхийн дараалал эвдрэхгүй */
  const rows = auditRows(entries, currentUser(), serverNow());
  void (async () => {
    for (let i = 0; i < rows.length; i += 500) {
      const part = rows.slice(i, i + 500);
      const res = await arcgisPost(`${SYS_AUDIT}/applyEdits`, { adds: JSON.stringify(part) });
      /* 2026-11-30 (аудит): мөр бүрийн хариуг шалгана — урьд нь `success:false` чимээгүй алга болдог байв */
      const bad = auditRejected(res, part.length);
      if (bad) console.warn(`[selbe] өөрчлөлтийн түүх: ${bad}/${part.length} мөр бичигдсэнгүй`, res);
    }
  })().catch((e) => {
    broken = tableMissing(String((e as Error)?.message ?? e));
    console.warn('[selbe] өөрчлөлтийн түүх бичигдсэнгүй', e);
  });
}
