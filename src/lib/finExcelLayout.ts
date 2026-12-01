/**
 * САНХҮҮЖИЛТИЙН ХҮСНЭГТИЙН МӨРИЙН АНГИЛАЛ — чартын бүлэг, «Нийт»-ийн хүрээ, нуугдах/тоологдохгүй хэсгийн код.
 * Finance нь багануудаа серверийн metadata-аас авна (баганын Excel зохиомж 2026-11-30-нд хасагдсан — хэрэглэгчгүй байв).
 */

/* ═══════════════ МӨРИЙН БҮТЭЦ — Excel-ийн шатлал ═══════════════
 */

/**
 * ЕРӨНХИЙ НИЙЛБЭРЭЭС ХАСАГДАХ ХЭСГҮҮД — Excel-ийн мөр 7-ийн ТОМЬЁО.
 */
/**
 * ЧАРТЫН АНГИЛАЛ — ДАШБОАРДЫН 7 БҮЛЭГ.
 *
 *   1 ТЭЗҮ, ЗУРАГ ТӨСӨЛ
 *   2 БАРИЛГА УГСРАЛТ            (гадна тохижилт, өндөржилт)
 *   3 ОРОН СУУЦНЫ ХОРООЛОЛ
 *   4 ИНЖЕНЕРИЙН ДЭД БҮТЭЦ
 *   5 НИЙГМИЙН ДЭД БҮТЭЦ
 *   6 ГАЗАР ЧӨЛӨӨЛӨЛТ, БУУЛГАЛТ ЦЭВЭРЛЭГЭЭ
 *   7 БОНДЫН ХҮҮ
 */
const FIN_XL_CHART_SPLIT: Record<string, string> = {
  'ОРОН СУУЦНЫ ХОРООЛОЛ - Барилга угсралт': 'ОРОН СУУЦНЫ ХОРООЛОЛ',
  'ИНЖЕНЕРИЙН ДЭД БҮТЭЦ - Барилга угсралт': 'ИНЖЕНЕРИЙН ДЭД БҮТЭЦ',
  'ГАДНА ТОХИЖИЛТ, ӨНДӨРЖИЛТ - Барилга угсралт': 'ГАДНА ТОХИЖИЛТ, ӨНДӨРЖИЛТ',
};

/**
 * Мөрийн чартын ангилал — «ОРОН СУУЦНЫ ХОРООЛОЛ».
 */
export const finXlChartCat = (row: Record<string, unknown>): string => {
  const s = (v: unknown) => String(v ?? '').trim();
  return FIN_XL_CHART_SPLIT[s(row.ajil_tuvshin2)] ?? s(row.ajil_tuvshin1);
};

/** Чартын ангилалд хэрэгтэй талбарууд — `outFields`-д ЗААВАЛ бүгд */
export const FIN_XL_CHART_FIELDS = [
  'bagts_tuvshin1', 'ajil_tuvshin1', 'bagts_tuvshin2', 'ajil_tuvshin2',
] as const;
export const FIN_XL_TOTAL_CODE_FIELD = 'bagts_tuvshin1';
export const FIN_XL_TOTAL_SKIP: readonly string[] = ['5', '6', '7'];

/**
 * Мөр ерөнхий нийлбэрт орох уу — 2026-11-23: ТТБ-ийн «Мөнгөний нийлбэрт тооцох» унтраалгаар (`mongo_niit`, мөр өөрөө ба
 * дээд мөрүүд — `cfClass.cfMoneyMap`). Тэр утга алга (182 биш эх, тест) бол хуучнаар `bagts_tuvshin1` кодоор.
 */
export const finXlInTotal = (row: Record<string, unknown>): boolean => {
  const m = row.mongo_niit;
  if (m === 0 || m === 1) return m === 1;
  return !FIN_XL_TOTAL_SKIP.includes(String(row[FIN_XL_TOTAL_CODE_FIELD] ?? '').trim());
};

/**
 * ХҮСНЭГТЭД ОГТ ХАРАГДАХГҮЙ ХЭСЭГ — «7 БОНДЫН ХҮҮ» (2026-09-10, хэрэглэгчийн
 * заавар: «зураг дээрх 2 мөрийг hide, хүмүүст ерөөсөө харуулахгүй шүү, гэхдээ
 * код дээрээ хэвийн ажиллаад явна»).
 */
export const FIN_XL_ROW_HIDE: readonly string[] = ['7'];

/**
 * «БАГЦ АЖЛЫН ТОО»-НД ТООЛОГДОХГҮЙ ХЭСЭГ — «6 ГАЗАР ЧӨЛӨӨЛӨЛТ, БУУЛГАЛТ
 * ЦЭВЭРЛЭГЭЭ» (2026-09-10, хэрэглэгчийн заавар: «78 биш 74»).
 */
export const FIN_XL_WORK_SKIP: readonly string[] = ['6'];

/**
 * ГАЗАР ЧӨЛӨӨЛӨЛТ, БУУЛГАЛТ ЦЭВЭРЛЭГЭЭ хэсгийн код (2026-09-15).
 */
export const FIN_XL_LAND_CODE = '6';

/** Мөр хүснэгтэд НУУГДСАН уу — `true` бол огт зурагдахгүй */
export const finXlRowHidden = (row: Record<string, unknown>): boolean => (
  FIN_XL_ROW_HIDE.includes(String(row[FIN_XL_TOTAL_CODE_FIELD] ?? '').trim())
);
