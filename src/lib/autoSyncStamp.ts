/**
 * «ТӨСӨЛ ТӨЛӨВЛӨГӨӨ БИЕЛЭЛТ»-ЭЭС АВТОМАТААР ШИНЭЧЛЭГДДЭГ ХҮСНЭГТҮҮДИЙН СҮҮЛИЙН ШИНЭЧЛЭЛТ (2026-12-03, CLAUDE.md 12).
 *
 * Хоёр тэмдгийг зөвхөн автомат синк бичдэг (гараар засахад өөрчлөгдөхгүй):
 *   · «Нэгтгэл гүйцэтгэл» (187) — `sys_shinechilsen` (`negtgelMirror`).
 *   · Нийтийн вэбийн хүснэгт — `shinechilsen_ognoo` (`publicSync`). «Төсөл төлөвлөгөө биелэлт»-ээс бодогддог 3 хүснэгт:
 *     «Санхүү», «Гүйцэтгэл», «Нийгмийн дэд бүтэц».
 * Уншиж чадаагүй бол `null` биш `'unread'` (CLAUDE.md 7 — «уншигдсангүй»).
 */
import { max, queryStats } from '@/lib/query';
import { SELBE_PUBLIC, TUSUL_NEGTGEL } from '@/lib/services';

export type Stamp = number | null | 'unread';
export type AutoSyncStamps = { negtgel: Stamp; publicWeb: Stamp };

const PUBLIC_FROM_PLAN = ['sanhuu', 'guitsetgel', 'niigem'] as const;

async function maxOf(url: string, field: string): Promise<number | null> {
  const v = (await queryStats(url, [max(field)])).m;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Хоёр утгын хамгийн сүүлийнх; аль нэг нь уншигдаагүй бол `'unread'` */
export function latest(vals: readonly Stamp[]): Stamp {
  if (vals.some((v) => v === 'unread')) return 'unread';
  const nums = vals.filter((v): v is number => typeof v === 'number');
  return nums.length ? Math.max(...nums) : null;
}

export async function loadAutoSyncStamps(): Promise<AutoSyncStamps> {
  const negtgel = maxOf(TUSUL_NEGTGEL.url, TUSUL_NEGTGEL.fields.sysAt).catch((): Stamp => 'unread');
  const pubs = PUBLIC_FROM_PLAN.map((t) =>
    maxOf(`${SELBE_PUBLIC.url}/${SELBE_PUBLIC.tables[t]}`, 'shinechilsen_ognoo').catch((): Stamp => 'unread'));
  const [n, ...p] = await Promise.all([negtgel, ...pubs]);
  return { negtgel: n, publicWeb: latest(p) };
}
