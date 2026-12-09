'use client';

/**
 * ХҮСНЭГТ РҮҮ БИЧИХ — дурын ArcGIS FeatureServer давхарга/хүснэгтэд.
 */

import { logAudit, tableName } from './auditLog';
import { t as tr } from '@/lib/i18nCore';
import { arcgisPost } from '@/lib/query';
import { requireCap } from './who';
import type { CapKey } from './caps';

/** Сервер өөрөө удирддаг талбарууд — БИЧИХГҮЙ (илгээвэл хүсэлт бүхэлдээ унана) */
const SERVER_FIELDS = /^(objectid|globalid|shape|shape__|creationdate|creator|editdate|editor|created_user|created_date|last_edited_user|last_edited_date)/i;

export type EditResult = {
  /** Амжилттай бичигдсэн мөрийн тоо (нэмсэн + зассан + устгасан) */
  n: number;
  /** Нэмсэн мөрүүдийн шинэ OBJECTID */
  oids: number[];
};

type ApplyResult = { success?: boolean; objectId?: number; error?: { description?: string } };

const post = (url: string, body: Record<string, string>) => arcgisPost(url, body);

/**
 * Үр дүнгийн массивыг шалгаж, эхний бүтэлгүйг алдаа болгоно.
 */
function check(list: ApplyResult[], label: string, expected: number): number[] {
  if (list.length !== expected)
    throw new Error(`${label}: ${tr('сервер {0}/{1} мөрийн хариу буцаав — бичигдээгүй гэж үзнэ', list.length, expected)}`);
  const bad = list.find((r) => r.success === false);
  if (bad) throw new Error(`${label}: ${bad.error?.description || tr('амжилтгүй')}`);
  return list.map((r) => r.objectId).filter((x): x is number => typeof x === 'number');
}

/**
 * Серверийн талбаруудыг хасна.
 */
const clean = (a: Record<string, unknown>, drop?: RegExp): Record<string, unknown> => {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(a)) if (!SERVER_FIELDS.test(k) && !drop?.test(k)) o[k] = v;
  return o;
};

/**
 * Cashflow-ийн хүснэгтийн (`Guitsetgel_talbe/182`) ТООЦООЛСОН талбарууд — хүснэгтэд багана байхгүй (2026-11-16): ангиллын 6
 * (`cfClass`) ба Д/Д-ээс гардаг 3 (эцэг код · түвшин · үе шат). Мөр нэмэх/засах кодууд эдгээрийг атрибутад үлдээсэн ч
 * серверт ИЛГЭЭХГҮЙ.
 */
const CF_URL = /\/Guitsetgel_talbe\/FeatureServer\/182\/?$/i;
/* 2026-11-20: `geree_ehleh` · `geree_duusah` — санах ойн талбар (182-т багана алга), бичилтэд хэзээ ч орохгүй */
const CF_VIRTUAL = /^(etseg_kod|tuvshin|uy_shat|(bagts|ajil)_tuvshin[123]|geree_ehleh|geree_duusah)$/;

/**
 * НЭМЭХ · ЗАСАХ · УСТГАХ гурвыг НЭГ `applyEdits` хүсэлтээр — АТОМААР.
 */
export async function applyAll(
  url: string,
  oidField: string,
  edit: {
      /**
     * Нэмэх мөрүүд. Талбарууд нь атрибут; ТУСГАЙЛСАН `geometry` түлхүүр нь
     * атрибут БИШ, объектын геометр гэж тайлагдана.
     */
  adds?: Record<string, unknown>[];
    /**
     * Засах мөрүүд. `oidField` ЗААВАЛ агуулна; зөвхөн ӨӨРЧЛӨГДСӨН талбарыг
     * оруулна. `adds`-тай ижлээр `geometry` түлхүүр нь атрибут БИШ.
     */
    updates?: Record<string, unknown>[];
    deletes?: number[];
  },
  /**
   * 2026-12-09 (01-7): ЗААВАЛ — `cap` (хэрэглэгчийн засах эрх энд шалгагдана) эсвэл `system` (автомат синк / эрхийн самбар:
   * дуудагч өөрөө эрхээ шалгасан — шалтгааныг нэрлэнэ). Урьд нь cap-гүй дуудлага эрх шалгалгүй бичдэг байв (fail-open).
   */
  opts: { cap: CapKey } | { system: string },
): Promise<EditResult> {
  const drop = CF_URL.test(url) ? CF_VIRTUAL : undefined;
  const adds = (edit.adds ?? []).map((a) => {
    const { geometry, ...attrs } = a;
    return geometry == null
      ? { attributes: clean(attrs, drop) }
      : { attributes: clean(attrs, drop), geometry };
  });
  const updates = (edit.updates ?? []).map((a) => {
    const { geometry, ...rest } = a;
    const oid = rest[oidField];
    if (typeof oid !== 'number') throw new Error(tr('Мөрийн дугаар алга — засварыг илгээх боломжгүй'));
    const f: Record<string, unknown> = { attributes: { ...clean(rest, drop), [oidField]: oid } };
    if (geometry != null) f.geometry = geometry;
    return f;
  });
  const deletes = edit.deletes ?? [];
  if (!adds.length && !updates.length && !deletes.length) return { n: 0, oids: [] };

  const body: Record<string, string> = { rollbackOnFailure: 'true' };
  if (adds.length) body.adds = JSON.stringify(adds);
  if (updates.length) body.updates = JSON.stringify(updates);
  if (deletes.length) body.deletes = deletes.join(',');

  if ('cap' in opts && opts.cap) requireCap(opts.cap);
  else if (!('system' in opts) || !String(opts.system ?? '').trim()) throw new Error(tr('Бичих эрхийн шалгалт заагаагүй — бичилт зогсов'));
  const j = await post(`${url}/applyEdits`, body);
  const oids = check((j.addResults ?? []) as ApplyResult[], tr('Мөр нэмэх'), adds.length);
  const nUpd = check((j.updateResults ?? []) as ApplyResult[], tr('Утга засах'), updates.length).length;
  const nDel = check((j.deleteResults ?? []) as ApplyResult[], tr('Мөр устгах'), deletes.length).length;
  /* 2026-11-20: өөрчлөлтийн түүх — хэн, хэзээ, аль хүснэгтийн аль мөрийг юу болгосон (`lib/auditLog`, бичилтийг хүлээлгэхгүй) */
  {
    const table = tableName(url);
    const attrsOf = (f: Record<string, unknown>) => (f.attributes ?? {}) as Record<string, unknown>;
    logAudit([
      ...adds.map((f, i) => ({ table, oid: oids[i] ?? null, op: 'add' as const, values: attrsOf(f) })),
      ...updates.map((f) => ({ table, oid: Number(attrsOf(f)[oidField]), op: 'update' as const, values: attrsOf(f) })),
      ...deletes.map((oid) => ({ table, oid, op: 'delete' as const, values: null })),
    ]);
  }
  return { n: oids.length + nUpd + nDel, oids };
}
