/**
 * IPC ↔ ГҮЙЦЭТГЭЛИЙН ХОЛБООС — «олгосон төлбөр» ба «бодит хийсэн ажил»-ыг
 * тулгах цорын ганц газар.
 *
 * ОЙЛГОЛТ. IPC мөр нь «хэдэн ₮ олгосон» гэдгийг л мэднэ (`dun`). Бөглөх
 * хуудас нь «хэдэн м³ хийсэн» гэдгийг мэднэ (`obyem`). Хоёрын хооронд ямар ч
 * холбоос БАЙГААГҮЙ тул «олгосон нь хийсэндээ таарч байна уу» гэдгийг хэн ч
 * шалгаж чаддаггүй байв. Энэ модуль тэр гүүрийг барина:
 *
 *     guits_obyem = тухайн агшны ХУРИМТЛАГДСАН обьём (мөр бүрийн Σ блок)
 *     guits_une   = Σ (обьём × нэгж өртөг)          → «байх ЁСТОЙ» ₮
 *     guits_zoruu = олгосон хуримтлал − гүйцэтгэлийн хуримтлал (Σ guits_une энэ мөр хүртэл)   → зөрүү
 */

/** ArcGIS-д БИЧИХ талбарууд — 2026-09-09-нд нэмэгдсэн (39 талбар болсон). */
export const LINK_FIELDS = {
  /** Тухайн агшны хуримтлагдсан обьём (нэгж холилдсон — ЖИШИХ БУС, лавлах) */
  obyem: 'guits_obyem',
  /** Σ (обьём × нэгж өртөг) — «байх ёстой» ₮ */
  une: 'guits_une',
  /** Олгосон хуримтлал − `une` */
  zoruu: 'guits_zoruu',
} as const;

/* ───────────────────── БӨГЛӨЛТИЙН АГШИН ───────────────────── */

/**
 * НЭГ АГШНЫ хэмжилт — нэг багцын, нэг өдрийн бөглөлтөөс гарсан дүн.
 */
export type Snapshot = {
  /** `YYYY-MM-DD` */
  day: string;
  /** Σ бөглөсөн обьём — нэгж холилдсон, лавлах зорилгоор */
  obyem: number | null;
  /** Σ (обьём × нэгж өртөг), ₮ */
  une: number | null;
  /** Ажилтай ч нэгж үнэгүй мөрийн тоо — эдгээр нь `une`-д ороогүй (0 бол талбар байхгүй) */
  noUnit?: number;
};

/** `snapshotOf`-ийн шаарддаг ХАМГИЙН БАГА мөрийн хэлбэр (`bagtsSheet.SheetRow`-ийн дэд олонлог) */
export type ObyemRow = {
  group?: boolean;
  unit: number | null;
  obyem: readonly (number | null)[];
  /** Тухайн өдрийн ажил (`bagtsSheet.SheetRow.obyemDay`, 2026-11-04) — байхгүй бол `obyem` */
  obyemDay?: readonly (number | null)[];
};

/**
 * ТУХАЙН ӨДРИЙН АГШИН (2026-11-04, хэрэглэгч: «бөглөлт бүр IPC болно») — `obyemDay`-ээр, хуримтлал биш.
 * `syncIpcFromFill` AUTO мөрийн `guits_une`/`guits_obyem`-ийг үүгээр бичнэ.
 */
export function snapshotDayOf(rows: readonly ObyemRow[], day: string): Snapshot {
  return snapshotOf(rows.map((r) => ({ group: r.group, unit: r.unit, obyem: r.obyemDay ?? r.obyem })), day);
}

/**
 * Бөглөх хуудасны мөрүүдээс НЭГ АГШНЫ дүн.
 */
export function snapshotOf(rows: readonly ObyemRow[], day: string): Snapshot {
  let obyem: number | null = null;
  let une: number | null = null;
  let noUnit = 0;
  for (const r of rows) {
    if (r.group) continue;
    let sum: number | null = null;
    for (const v of r.obyem) { if (v != null) sum = (sum ?? 0) + v; }
    if (sum == null) continue;
    obyem = (obyem ?? 0) + sum;
    if (r.unit == null) { if (sum !== 0) noUnit += 1; continue; }
    une = (une ?? 0) + sum * r.unit;
  }
  return { day, obyem, une, ...(noUnit ? { noUnit } : {}) };
}
