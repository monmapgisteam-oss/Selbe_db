/**
 * «EXCEL ТАТАХ»-ЫН ХҮСНЭГТ (2026-12-01) — хуваарийн ажил × блок бүрийн огноо, обьём, сарын обьём, хүн хүч, машин механизм.
 * Зөвхөн ТАТАХ тал (`useAnalysis.exportPlan`). Excel-ээс буцааж оруулах боломжийг хэрэглэгч авхуулсан (2026-12-01:
 * «зөвхөн оруулахыг авах») — сарын обьёмыг цонхны нүдэнд бичнэ эсвэл хуулж буулгана (`PlanModal` — `onPaste`).
 */
import { t as tr } from '@/lib/i18nCore';
import type { XlsxCell } from '@/lib/xlsx';
import type { MonthRes } from '@/lib/huvaariObyem';

/** Нөөцийн баганын толгой — «Хүн хүч 2026-04». `tr()`-д ЗӨВХӨН шууд бичвэр (`tools/i18n-extract.mjs`) */
const resLabel = (kind: 'hun' | 'mashin'): string => (kind === 'hun' ? tr('Хүн хүч') : tr('Машин механизм'));
export const resHead = (kind: 'hun' | 'mashin', month: string): string => `${resLabel(kind)} ${month}`;

/** «Excel татах»-ын нэг мөр — ажил × блок */
export type ExportItem = {
  no: string;
  des: number | null;
  work: string;
  blok: string;
  /** `YYYY-MM-DD` */
  start: string;
  end: string;
  days: number;
  vol: number | null;
  months: ReadonlyMap<string, number>;
  res: ReadonlyMap<string, MonthRes>;
};

/**
 * Багана: № · Код · Ажил · Блок · Эхлэх · Дуусах · Хоног · Обьём · сарууд (обьём) · «Хүн хүч <сар>» · «Машин механизм <сар>».
 * `monthKeys` — эрэмбэлэгдсэн сарууд; `withRes` худал бол (гэрээний хуваарь) нөөцийн багана гарахгүй.
 * Нэг нүдэнд нэг утга: сар бүр тусдаа багана.
 */
export function obyemExportRows(
  items: readonly ExportItem[],
  monthKeys: readonly string[],
  withRes: boolean,
  note?: string,
): { rows: XlsxCell[][]; headRows: number } {
  const bold = { bold: true, fill: 'E8EEF7', border: true };
  const names = [
    tr('№'), tr('Код'), tr('Ажил'), tr('Блок'), tr('Эхлэх'), tr('Дуусах'), tr('Хоног'), tr('Обьём'), ...monthKeys,
    ...(withRes ? [...monthKeys.map((k) => resHead('hun', k)), ...monthKeys.map((k) => resHead('mashin', k))] : []),
  ];
  const head: XlsxCell[] = names.map((v) => ({ v, s: bold }));
  const rows: XlsxCell[][] = note ? [[{ v: note, s: { bold: true } }], head] : [head];
  for (const it of items) {
    rows.push([
      it.no, it.des, it.work, it.blok, it.start, it.end, it.days, it.vol,
      ...monthKeys.map((k) => it.months.get(k) ?? null),
      ...(withRes ? [
        ...monthKeys.map((k) => it.res.get(k)?.hun ?? null),
        ...monthKeys.map((k) => it.res.get(k)?.mashin ?? null),
      ] : []),
    ]);
  }
  return { rows, headRows: note ? 2 : 1 };
}
