/**
 * IPC БАРИМТ — хувь хэмжээ · «Хүснэгт 7»-гийн мөр (санхүүжилтийн хүснэгт: гэрээ · нийт · өмнөх · одоо · үлдэгдэл) · багцын код
 * (2026-09-29). Сар бүрийн гурван хуудаст баримтын тооцоо (`buildIpcDoc`) 2026-11-30-нд хасагдсан — дуудагчгүй байв; баримт
 * одоо `ipcDocTable` (238-ын мөр) → `ipcFlowPdf`-ээр гарна.
 */

/* ══════════════════ ХУВЬ ХЭМЖЭЭ ══════════════════ */
export const IPC_RATES = {
  vat: 0.10,
  norm: 0.0018,
  tech: 0.02,
  author: 0.01,
  /** Магадлашгүй ажил — ЗӨВХӨН гэрээний задаргаанд (гүйцэтгэлд 0) */
  contingency: 0.02,
  retention: 0.05,
  recovery: 0.25,
} as const;

/* ══════════════════ ГАРАЛТ ══════════════════ */

/** Хүснэгт 7-гийн нэг мөр. `null` = хоосон нүд («—») */
export type T7Row = {
  label: string;
  bold?: boolean;
  contract: number | null;
  perf: number | null;
  fin: number | null;
  prev: number | null;
  now: number | null;
  remain: number | null;
};

/** «Багц 3.2» → «P0302», «Багц 1» → «P0100», «Багц 4-1» → «P0401» */
export function pkgCodeOf(group: string): string {
  const m = /(\d+)(?:[.\-](\d+))?/.exec(group);
  if (!m) return 'P0000';
  return `P${m[1].padStart(2, '0')}${(m[2] ?? '0').padStart(2, '0')}`;
}
