/**
 * HO ← CASHFLOW — АВТОМАТ ХОЛБОЛТ (2026-11-03): Cashflow-д бичилт хийгдэх бүрт (dataBus `CASHFLOW_NEW`) ба портал
 * нээгдэхэд HO-ийн гэрээний түвшний талбарыг Cashflow-ийн утгаар дарж бичнэ (`planHoSync`). Бичилт — нэвтэрсэн
 * хэрэглэгчийн токеноор; амжилттай бол `invalidate('HO_IPC')` (HO-г уншдаг кэшүүд шинэчлэгдэнэ; дараагийн давталт
 * зөрүүгүй тул дахин бичихгүй — гогцоогүй). 403 бол энэ сешнд дахин оролдохгүй.
 */
import { withTabLock } from '@/lib/tabLock';
import { useEffect } from 'react';
import { subscribeData, invalidate, writeEpoch } from '@/lib/dataBus';
import { queryFeatures } from '@/lib/query';
import { applyAll } from '@/lib/tableWrite';
import { canAutoSync } from '@/lib/caps';
import { currentUser } from '@/lib/who';
import { HO_IPC, CASHFLOW_NEW, CF_MONTH } from '@/lib/services';
import { buildTree } from '@/lib/projectPlan';
import { sortPlanRows, toStoredRow } from '@/lib/projectPlanInputs';
import { dupAddsToDelete, planBlockBudgets, planHoSync, planPaidSync, type HoSyncPlan, type Row } from './compute';

export type HoSyncResult = { at: number; blocks: number; paid: number; unassigned: string[]; updated: number; added: number; unmatched: string[]; error: string | null };

const CF = CASHFLOW_NEW.fields;

/** Cashflow-ийн гэрээлсэн ажлын мөрүүд (сарын мөргүй) — `tools/data-audit.mjs` ч уншина (2026-11-04) */
export async function loadCfContractRows(): Promise<Row[]> {
  return queryFeatures(CASHFLOW_NEW.url, {
    where: `(${CF.amountNote} IS NOT NULL OR ${CF.paid} IS NOT NULL OR ${CF.advance} IS NOT NULL)`,
    outFields: [CASHFLOW_NEW.oid, CF.pkg, CF.phase, CF.detail, CF.amountNote, CF.budgetOrder, CF.contractAmount, CF.paid, CF.advance, CF.contractor, CF.contractNo,
      CF.orderDate, CF.orderNo, CF.contractDate],
  });
}

/**
 * IPC → ТТБ ОЛГОСОН ДҮНГИЙН БИЧИГДЭЭГҮЙ ЗӨРҮҮ (2026-11-23, аудит №4) — ЗӨВХӨН уншина, бичихгүй. ТТБ-ийн хадгалсан
 * олгосон дүн нь синкийн эрхтэй хэрэглэгч порталыг нээх хүртэл IPC-ээс хоцордог тул «Төсөл төлөвлөгөө биелэлт» хүснэгт
 * «синк хүлээгдэж буй» тэмдэг харуулна. `delta` = Σ (IPC-ийн дүн − хадгалсан дүн), ₮.
 */
export async function paidSyncPending(): Promise<{ rows: number; delta: number }> {
  const [ho, cf] = await Promise.all([
    queryFeatures(HO_IPC.url, { outFields: ['*'], orderBy: `${HO_IPC.oid} ASC` }),
    loadCfContractRows(),
  ]);
  const ps = planPaidSync(ho, cf);
  const byOid = new Map(cf.map((r) => [Number(r[CASHFLOW_NEW.oid]), r] as const));
  const n = (v: unknown): number => (v == null || v === '' || !Number.isFinite(Number(v)) ? 0 : Number(v));
  let rows = 0;
  let delta = 0;
  for (const u of ps.updates) {
    if (!(CF.paid in u)) continue;
    rows += 1;
    delta += n(u[CF.paid]) - n(byOid.get(Number(u[CASHFLOW_NEW.oid]))?.[CF.paid]);
  }
  return { rows, delta };
}

/** Багцын дүнг дагах дэд мөрийн засвар — «Төсөл төлөвлөгөө биелэлт»-ийн мөрүүдээс (бичилтгүй) */
export async function computeBlockBudgets(): Promise<Row[]> {
  const rows = await queryFeatures(CASHFLOW_NEW.url, {
    where: `${CF.ddKod} IS NOT NULL`,
    /* 2026-11-23 (засвар): тооцох сонголтын баганууд — эдгээргүйгээр асаалттай «Нийслэл төсөв»-ийн мөр ч «тооцохгүй» гэж уншигддаг байв */
    outFields: [CASHFLOW_NEW.oid, CF.ddKod, CF.parentKod, CF.level, CF.phase, CF.pkg, CF.block, CF.detail, CF.budget, CF_MONTH.id,
      CF.inTotal, CF.inPhase, CF.inMoney, CF.inTime],
    orderBy: `${CF.ddKod} ASC, ${CASHFLOW_NEW.oid} ASC`,
  });
  return planBlockBudgets(buildTree(sortPlanRows(rows.map((r) => toStoredRow(r as Record<string, unknown>)).filter((r) => r.dd_kod))));
}

/** Тооцоолол л (бичилтгүй) — шалгалт/туршилтад */
export async function computeHoSync(): Promise<HoSyncPlan> {
  const [ho, cf] = await Promise.all([
    queryFeatures(HO_IPC.url, { outFields: ['*'], orderBy: `${HO_IPC.oid} ASC` }),
    loadCfContractRows(),
  ]);
  return planHoSync(ho, cf);
}

let inflight: Promise<HoSyncResult> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
/**
 * Эрхгүй (403) — `DISABLE_MS` хүртэл дахин оролдохгүй (2026-11-05, аудит №3: урьд нь сешн дуустал — токен сэргэсэн ч
 * `olgoson_dun` дахин бичигдэхгүй, алдаа нь хэрэглэгчид харагдахгүй байв)
 */
const DISABLE_MS = 10 * 60_000;
let disabled: string | null = null;
let disabledUntil = 0;
let last: HoSyncResult | null = null;
const watchers = new Set<() => void>();
export const subscribeHoSync = (cb: () => void): (() => void) => { watchers.add(cb); return () => { watchers.delete(cb); }; };
/** Гэрээний мөрт оноогдоогүй төлбөрүүд — `useSyncExternalStore`-ийн тогтвортой утга */
export const hoUnassignedText = (): string => last?.unassigned.join(', ') ?? '';
/**
 * Сүүлийн синкийн АЛДАА — хэрэглэгчид харуулахаар (`IpcTable`); `no-cap` (эрхгүй хэрэглэгч — хэвийн) бол хоосон.
 * `useSyncExternalStore`-ийн тогтвортой утга.
 */
export const hoSyncErrorText = (): string => (last?.error && last.error !== 'no-cap' ? last.error : '');

const isForbidden = (e: unknown): boolean => /\b(403|499|498)\b|эрхгүй|permission|not authorized|token required|invalid token/i.test(e instanceof Error ? e.message : String(e));

/**
 * 2026-11-05 (аудит): өөрийн бичилтийн invalidate автобусаар өөрийгөө дахин сэрээхгүй (`projectPlanSync`-тэй нэг хэв) —
 * batch дотор мэдэгдэл хойшилдог тул бичилтийн үеэр (`writeEpoch`) таньна.
 */
let ownEpoch = -1;
/** `invalidate` захиалагчдыг СИНХРОН дууддаг — үе нь дараа нь л тогтох тул тэр агшинд `muted`-аар таньна */
let muted = false;
const isOwnNotice = (): boolean => muted || writeEpoch() === ownEpoch;
function invalidateQuiet(...keys: Parameters<typeof invalidate>): void {
  muted = true;
  try { invalidate(...keys); } finally { muted = false; }
  ownEpoch = writeEpoch();
}

/** Явж буй синк дууссаны ДАРАА шинээр нэг удаа ажиллуулна — сая бичсэн гэрээг тэр синк хараагүй байж болно (IpcFlow) */
export function runHoSyncAfter(): Promise<HoSyncResult> {
  return inflight ? inflight.then(() => runHoSync()) : runHoSync();
}

export function runHoSync(): Promise<HoSyncResult> {
  if (inflight) { again = true; return inflight; }
  inflight = withTabLock('hoSync', async (): Promise<HoSyncResult> => {
    const res: HoSyncResult = { at: Date.now(), blocks: 0, paid: 0, unassigned: [], updated: 0, added: 0, unmatched: [], error: null };
    if (disabled && Date.now() < disabledUntil) { res.error = `disabled: ${disabled}`; return res; }
    disabled = null;
    if (!canAutoSync(currentUser())) { res.error = 'no-cap'; return res; }
    try {
      /* Багцын дүн → блокууд. Дараагийн тооцоонд зөрүүгүй тул дахин бичихгүй (гогцоогүй) */
      const blocks = await computeBlockBudgets();
      if (blocks.length) {
        await applyAll(CASHFLOW_NEW.url, CASHFLOW_NEW.oid, { updates: blocks }, { system: 'hoSync' });
        res.blocks = blocks.length;
        invalidateQuiet('CASHFLOW_NEW');
      }
      const p = await computeHoSync();
      res.unmatched = p.unmatched;
      /* 2026-11-20 (аудит): өөр компьютер энэ хооронд ижил гэрээг нэмсэн байж болно — нэмэхийн ӨМНӨ дахин уншиж, одоо ч
         алга гэрээг л нэмнэ (давхар гэрээ, ижил «ХО» дугаар үүсэхээс сэргийлнэ) */
      if (p.adds.length) {
        const again = await computeHoSync();
        const still = new Set(again.adds.map((a) => String(a[HO_IPC.contractFields.code] ?? '')));
        p.adds = again.adds.filter((a) => still.has(String(a[HO_IPC.contractFields.code] ?? '')));
      }
      if (p.updates.length || p.adds.length) {
        const made = await applyAll(HO_IPC.url, HO_IPC.oid, { updates: p.updates, adds: p.adds }, { system: 'hoSync' });
        res.updated = p.updates.length;
        res.added = p.adds.length;
        /* 2026-11-23 (аудит): нэмсний ДАРАА дахин уншиж, өөр компьютер зэрэг нэмсэн (бага objectid) ижил кодтой мөр байвал өөрийнхөө
           мөрийг устгана — таб хоорондын түгжээ өөр компьютерт үйлчлэхгүй. Уншилт унавал дараагийн синкээр. */
        if (p.adds.length && made.oids.length) {
          try {
            const codes = [...new Set(p.adds.map((a) => String(a[HO_IPC.contractFields.code] ?? '').trim()).filter(Boolean))];
            const where = codes.map((c) => `${HO_IPC.contractFields.code} = N'${c.replace(/'/g, "''")}'`).join(' OR ');
            const now = where ? await queryFeatures(HO_IPC.url, { where, outFields: [HO_IPC.oid, HO_IPC.contractFields.code] }) : [];
            const del = dupAddsToDelete(now, made.oids);
            if (del.length) { await applyAll(HO_IPC.url, HO_IPC.oid, { deletes: del }, { system: 'hoSync' }); res.added -= del.length; }
          } catch (e) {
            console.warn('[hoSync] нэмсний дараах давхардлын шалгалт унав:', e);
          }
        }
        invalidateQuiet('HO_IPC');
      }
      /* IPC → ТТБ: олгосон дүн, урьдчилгаа. Зөрүүгүй бол бичихгүй (гогцоогүй) */
      const [hoNow, cfNow] = await Promise.all([
        queryFeatures(HO_IPC.url, { outFields: ['*'], orderBy: `${HO_IPC.oid} ASC` }),
        loadCfContractRows(),
      ]);
      const ps = planPaidSync(hoNow, cfNow);
      res.unassigned = ps.unassigned;
      if (ps.updates.length) {
        await applyAll(CASHFLOW_NEW.url, CASHFLOW_NEW.oid, { updates: ps.updates }, { system: 'hoSync' });
        res.paid = ps.updates.length;
        invalidateQuiet('CASHFLOW_NEW');
      }
    } catch (e) {
      res.error = e instanceof Error ? e.message : String(e);
      if (isForbidden(e)) { disabled = res.error; disabledUntil = Date.now() + DISABLE_MS; }
      console.warn('[hoSync] HO ← Cashflow:', res.error);
    }
    last = res;
    watchers.forEach((cb) => cb());
    return res;
  }).finally(() => {
    inflight = null;
    if (again) { again = false; scheduleHoSync(); }
  });
  return inflight;
}

const DEBOUNCE_MS = 15_000;
const BOOT_DELAY_MS = 6_000;
export function scheduleHoSync(delay = DEBOUNCE_MS): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void runHoSync(); }, delay);
}

/** Портал нээгдэхэд нэг удаа + бичилт бүрийн дараа (dataBus) */
export function startHoSync(): () => void {
  if (typeof window === 'undefined') return () => {};
  const unsub = subscribeData(() => { if (!isOwnNotice()) scheduleHoSync(); });
  scheduleHoSync(BOOT_DELAY_MS);
  return () => { unsub(); if (timer) { clearTimeout(timer); timer = null; } };
}

export function useHoSync(on: boolean): void {
  useEffect(() => (on ? startHoSync() : undefined), [on]);
}

export const __test = { isMuted: () => muted, isOwnNotice, invalidateQuiet };
