'use client';

/**
 * ХУВААРИЙН ШИНЖИЛГЭЭ (2026-10-29) — `Huvaari.tsx`-ээс механикаар салгав (логик ХЭВЭЭР). Самбарын нээлттэй таб дээр л
 * бодно (`lib/planAnalysis`): асуудал · эгзэгтэй зам (хуанлийн улаан хүрээ — `critOids`) · хоцролт · нөөц · Excel экспорт.
 * Өгөгдлийг өөрчлөхгүй.
 */
import { useCallback, useMemo } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { fixCyr } from '@/lib/format';
import { spanDays, type PlanRow, type Span } from '@/lib/plan';
import { effSpan } from '@/lib/deps';
import { baselineDelays, criticalFloat, hasCriticalLinks, planIssues, sumResByMonth } from '@/lib/planAnalysis';
import { monthsOf, type MonthRes } from '@/lib/huvaariObyem';
import { buildXlsx, downloadXlsx } from '@/lib/xlsx';
import { fileDate } from '@/lib/csvFile';
import type { Schema } from '@/modules/sheet/bagts.pkg';
import { msToDay } from '@/modules/sheet/bagtsSheet';
import type { AnaTab } from './AnalysisPanel';
import type { PlanKind } from './types';
import { obyemExportRows, type ExportItem } from './obyemExport';

export function useAnalysis({
  ana, plan, base, blk, unbalRows, kind, refSpanOf, sc, obResOf, obOf, pkgKey, rowsAt, exportNote,
}: {
  ana: AnaTab | null;
  plan: PlanRow[];
  base: PlanRow[];
  blk: number;
  unbalRows: Map<number, number[]>;
  kind: PlanKind;
  refSpanOf: (oid: number, b: number) => Span | null;
  sc: Schema | null;
  obResOf: (des: number | null, blok: string) => Map<string, MonthRes>;
  obOf: (des: number | null, blok: string) => Map<string, number>;
  pkgKey: string;
  /**
   * 2026-11-23 (аудит): блок бүрд экспортлох мөр — PDF-тэй ИЖИЛ шүүлт (`exportAt`). Өгөөгүй бол бүх мөр.
   */
  rowsAt?: (b: number) => PlanRow[];
  /** Ноорог / урьдчилан харалт / шүүлтийн тэмдэглэл — PDF-ийн `draftLabel`-тай ижил; файлын эхний мөрөнд */
  exportNote?: string;
}) {
  const anaIssues = useMemo(
    () => (ana === 'issues' ? planIssues(plan, blk, {
      unbal: unbalRows,
      geree: kind === 'plan' ? (i) => refSpanOf(plan[i].oid, blk) : undefined,
      withDeps: kind === 'plan',
      groupSpan: (i) => effSpan(plan, i, blk),
    }) : null),
    [ana, plan, blk, unbalRows, kind, refSpanOf],
  );
  /* Уялдаагүй блокт `null` — самбар «бодогдохгүй» гэж хэлнэ, хуанлид улаан хүрээ зурахгүй (ноорог уялдаа `plan`-д орсон) */
  const anaCrit = useMemo(() => (ana === 'crit' && hasCriticalLinks(plan, blk) ? criticalFloat(plan, blk) : null), [ana, plan, blk]);
  const critOids = useMemo(() => {
    if (!anaCrit) return null;
    const s = new Set<number>();
    for (const [i, f] of anaCrit) if (f <= 0) s.add(plan[i].oid);
    return s;
  }, [anaCrit, plan]);
  const anaDelays = useMemo(() => (ana === 'delay' ? baselineDelays(base, plan, blk) : null), [ana, base, plan, blk]);
  const anaRes = useMemo(() => {
    if (ana !== 'res' || !sc) return null;
    const parts: Map<string, MonthRes>[] = [];
    for (const r of plan) {
      if (r.group || r.des == null) continue;
      for (const blok of sc.bld) parts.push(obResOf(r.des, blok));
    }
    return sumResByMonth(parts);
  }, [ana, sc, plan, obResOf]);
  /**
   * EXCEL — ажил × блок бүрийн огноо · хоног · обьём · сарын обьём (ноорог орсон, одоогийн таб).
   * 2026-12-01 (F20): төлөвлөгөөний хуваарьт сар бүрийн «Хүн хүч», «Машин механизм» багана нэмэгдэв; ажлын хугацааны
   * БҮХ сар баганад гарна (бөглөөгүй сар ч).
   */
  const exportPlan = useCallback(() => {
    if (!sc) return;
    const items: ExportItem[] = [];
    const mset = new Set<string>();
    const isPlan = kind === 'plan';
    /* PDF-тэй ижил: шүүлтэд таарсан мөр л (блок бүрээр), урвуу (дуусах < эхлэх) муж — хуваарьгүй гэж тооцно */
    const allow = rowsAt ? sc.bld.map((_, b) => new Set(rowsAt(b).map((x) => x.oid))) : null;
    for (const r of plan) {
      if (r.group) continue;
      r.spans.forEach((sp, b) => {
        if (!sp || sp.end < sp.start) return;
        if (allow && !allow[b]?.has(r.oid)) return;
        const blok = sc.bld[b] ?? '';
        const des = isPlan && blok ? r.des : null;
        const months = des != null ? obOf(des, blok) : new Map<string, number>();
        const res = des != null ? obResOf(des, blok) : new Map<string, MonthRes>();
        for (const k of months.keys()) mset.add(k);
        for (const k of res.keys()) mset.add(k);
        if (des != null) for (const k of monthsOf(sp)) mset.add(k);
        items.push({
          no: r.no, des: r.des, work: fixCyr(r.work), blok, start: msToDay(sp.start), end: msToDay(sp.end), days: spanDays(sp),
          vol: r.vol, months, res,
        });
      });
    }
    const { rows: rowsX, headRows } = obyemExportRows(items, [...mset].sort(), isPlan, exportNote);
    const bytes = buildXlsx([{ name: isPlan ? tr('Төлөвлөгөө') : tr('Гэрээ'), rows: rowsX, frozen: { rows: headRows, cols: 3 }, cols: [6, 6, 48, 8, 11, 11, 7, 10] }]);
    downloadXlsx(`${tr('Хуваарь')}_${pkgKey}_${fileDate()}.xlsx`, bytes);
  }, [sc, plan, kind, obOf, obResOf, pkgKey, rowsAt, exportNote]);

  return { anaIssues, anaCrit, critOids, anaDelays, anaRes, exportPlan };
}
