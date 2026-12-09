import { t as tr } from '@/lib/i18nCore';
import { BAGTS_AJLUUD, GUITS, GAZAR_CH, ENT_HOSTED } from './env';

/**
 * НИЙТИЙН ВЭБИЙН ХҮСНЭГТҮҮД (2026-11-03) — selbecity.mn-д өгөх тоон статистик; spatial биш 6 hosted table.
 * Эзэн: хэрэглэгч; org-д edit эрхтэй хуваалцсан; систем нэвтэрсэн хэрэглэгчийн токеноор дарж бичнэ
 * (`lib/publicSync`). View-үүдийг хэрэглэгч өөрөө үүсгэнэ — код view-г мэдэхгүй, ашиглахгүй.
 */
export const SELBE_PUBLIC = {
  url: `${ENT_HOSTED}/selbe_public_sanhuu_guitsetgel_hunhuch_gazar_niiigem_eh_uusver/FeatureServer`,
  oid: 'objectid',
  tables: { sanhuu: 244, niigem: 245, hunHuch: 246, guitsetgel: 247, gazar: 248, ehUusver: 249 },
} as const;

/* ══════════════════════ Барилгын хяналт ══════════════════════ */


/* ══════════════════════ Газар чөлөөлөлт (тусдаа үйлчилгээ) ══════════════════════ */


/**
 * Барилгын үнэлгээ — полигон доторх барилгуудын тоо ба ГАЗАР ЧӨЛӨӨЛӨЛТИЙН
 * үнэлгээ (`NIIT_UNE`, `MKV_UNE`).
 */
export const GAZAR_BUILDING = {
  // test_data [96] selbe_gadna_building — 2026-08-13 шилжив (oid FID→OBJECTID)
  url: `${GAZAR_CH}/150`,
  oid: "objectid",
  fields: {
    /** Барилгын нийт үнэлгээ (₮) */
    value: "niit_une",
    /** 1 м²-ийн үнэ (₮) */
    unitPrice: "mkv_une",
    floors: "davhar_too",
    rooms: "oroo_too",
    type: "torol",
    material: "material",
    name: "building_n",
  },
} as const;

/** Кадастрын нэгж талбар — полигон доторх нэгжийн тоо/талбай/зориулалт */
export const GAZAR_PARCEL = {
  // test_data [95] Selbe_gadna_parcel — 2026-08-13 шилжив
  url: `${GAZAR_CH}/151`,
  oid: "objectid",
  fields: {
    area: "area_m2",
    /** Газрын зориулалт (нэр) */
    landuse: "landuse_de",
    /** Эрхийн төрөл */
    right: "rigth_type",
    parcelId: "parcel_id",
  },
} as const;


/** Барилгын явц · 113 блок */
/**
 * Барилгын блок — 113 полигон.
 */
export const BUILDING = {
  url: `${BAGTS_AJLUUD}/0`,
  oid: "objectid",
  fields: {
    bagts: "bagts",
    block: "blok",
    contractor: "bar_comp",
    floors: "davhar",
    households: "ail_too",
    type: "torol",
    /** Дулаан авах — ТӨЛӨВЛӨСӨН огноо (2026-11-23 нэмэв; «Дулаан авах огноо» цэсэнд засна) */
    heatPlan: "dulaan_avah_ognoo",
    /** Дулаан авсан — БОДИТ огноо */
    heatDone: "dulaan_avsan_ognoo",
  },
} as const;

/* BUS_cashflow (багцын төсөв/эх үүсвэр/сарын олголт) 2026-08-13-нд бүрмөсөн
   хасагдав — санхүүгийн бодит эх нь CASHFLOW_NEW (гэрээ) + HO_IPC (олгосон төлбөр). */

/* ══════════════════════ Санхүүжилт (шинэ харагдац) ══════════════════════ */

/**
 * ХӨРӨНГӨ ОРУУЛАЛТЫН ГҮЙЦЭТГЭЛ — гүйцэтгэгч компанид ОЛГОСОН САНХҮҮЖИЛТ.
 * `HO_guitsetgel_arcgis_csv/196`, 45 мөр, геометргүй.
 *
 * АМЬД ХЭМЖИЛТ (2026-09-09): төсөвт өртөг 2,090.20 тэрбум ₮ · гэрээ
 * 2,005.71 · хэмнэлт 84.49 · олгосон НИЙТ 530.87 (урьдчилгаа 314.01 +
 * гүйцэтгэл 216.86) = гэрээнд эзлэх 26.5%.
 */
/**
 * ЗУРАГ ТӨСЛИЙН БҮРТГЭЛ (2026-11-11, хэрэглэгч) — Excel «ЗУРАГ ТӨСӨЛ-LOG»-ийн «Ажлын зураг төсөл» ба «ТӨСӨВ» хуудсууд нэг
 * хүснэгтэд (`buleg`: 001…004 зураг, 005 төсөв). Мөр бүрийн PDF — Enterprise item (`pdf_item_id`), `docFolder` фолдерт.
 */
export const ZURAG_BURTGEL = {
  url: `${GUITS}/234`,
  oid: "objectid",
  docFolder: "zurag pdf",
  tag: "selbe-zurag",
} as const;

export const HO_IPC = {
  url: `${GUITS}/185`,
  oid: "objectid",
  /** `tulult_turul`-ийн утгууд. 2 мөрд хоосон — «ангилагдаагүй» */
  /** IPC МӨРИЙН ТӨЛӨВ (`ipc_tuluv`, 2026-11-04) — зөвхөн «Олгосон» мөрийн `dun` олгосон дүнд тоологдоно */
  status: {
    field: "ipc_tuluv",
    work: "Гүйцэтгэл",
    created: "IPC үүссэн",
    signed: "Гарын үсэг зурсан",
    paid: "Олгосон",
    cancelled: "Цуцлагдсан",
  },
  /** Гарын үсэгтэй сканы Enterprise item (`IPC barimt` хавтас) */
  docItem: "ipc_barimt_id",
  docFolder: "IPC barimt",
  kinds: { advance: "Урьдчилгаа төлбөр", work: "Гүйцэтгэл" },
  /**
   * ГЭРЭЭНИЙ түвшний талбар — `geree_kod` бүрд ДАВТАГДАНА.
   */
  contractFields: {
    code: "geree_kod",              // Гэрээний код «Багц-1» (44/45)
    no: "dugaar",                   // № (44/45)
    pkg: "bagts",                   // Төсөл арга хэмжээний нэр = БАГЦ (44/45)
    project: "tosol_ner",           // Төслийн бүтэн нэр
    contractor: "guitsetgegch",     // Гүйцэтгэгч байгууллага
    workType: "ajliin_turul",       // Барилга угсралт 30 · ГИШСүлжээ 12 · ТЭЗҮ,Судалгаа 3
    contractForm: "geree_helber",   // FIDIC г.м.
    legalBasis: "huuliin_undeslel", // Хуулийн үндэслэл (43/45)
    order1Date: "zahiramj1_ognoo",  // Захирамжийн огноо 1 (45/45)
    order1No: "zahiramj1_dugaar",
    order2Date: "zahiramj2_ognoo",  // (31/45)
    order2No: "zahiramj2_dugaar",
    order3Date: "zahiramj3_ognoo",  // (24/45)
    order3No: "zahiramj3_dugaar",
    contractNo: "geree_dugaar",     // Гэрээний дугаар (37/45)
    /** 2026-11-19: багцын стандарт код («4.1», «6.1,6.2») — нэрийн бичвэрийн оронд холбоос */
    pkgCode: "bagts_kod",
    /** 2026-11-19: «Төсөл төлөвлөгөө биелэлт»-ийн тохирсон мөрийн objectid (ганц мөртэй гэрээнд) */
    planOid: "ttb_oid",
    amendment: "geree_nemelt",      // «Үгүй» | «Тийм» (37/45)
    budgetTotal: "tosov_niit",      // Нийт төсөвт өртөг /Захирамж/
    contractTotal: "gereet_tosov_niit",  // Гэрээ байгуулагдсан төсөв
    saving: "hemnelt_hetrelt",
  },
  /** ТӨЛБӨРИЙН түвшний талбар — мөр БҮРД өөр */
  payFields: {
    id: "murun_id",        // Мөрийн ID «ХО-0001» (45/45 давтагдашгүй)
    year: "on_",
    kind: "tulult_turul",  // Урьдчилгаа төлбөр | Гүйцэтгэл | хоосон(2)
    ipcNo: "ipc_dugaar",
    amount: "dun",         // ТӨЛБӨРИЙН ДҮН, ₮ (43/45 — 2 хоосон)
    payDate: "guilgee_ognoo", // Гүйлгээ хийсэн огноо (40/45)
  },
  emptyFields: ["hul_turiin_san", "hul_ho_helts", "hul_zahialagch"],
  /**
   * ХҮЛЭЭГДЭЖ БУЙ ГҮЙЦЭТГЭЛ — эх үүсвэр бүрээр (2026-09-30, «ТУХ» харагдац).
   */
  pendingFields: { treasury: "hul_turiin_san", ho: "hul_ho_helts", client: "hul_zahialagch" },
} as const;

/**
 * IPC БАРИМТЫН ХҮСНЭГТ (2026-11-23, хэрэглэгч) — `Guitsetgel_talbe/238` «ipc». НЭГ МӨР = НЭГ IPC (эсвэл нэг урьдчилгаа).
 * IPC нь төлөгдөөгүй бөглөлтүүдийн (AUTO мөр, `HO_IPC`) НИЙЛБЭРЭЭС нэг удаа үүснэ. «Хүснэгт 7»-гийн ОДОО САНХҮҮЖИХ дүнгүүд
 * ба «Хавсралт №8»-ын зардлын мөрүүд энд; өмнөх · хуримтлагдсан · үлдэгдэл багана ХАДГАЛАГДАХГҮЙ — ижил гэрээний өмнөх IPC-
 * үүд ба гэрээний дүнгээс бодогдоно (`ipcDocTable.cumulative`). Олгосон мөнгө нь баталгаажуулахад «Төлбөрийн акт (IPC)»
 * (185)-д ТӨЛБӨРИЙН МӨР болж бичигдэнэ (`dun`) — бүх нийлбэр хуучин дүрмээрээ 185-аас тоологдоно. Бүх талбар хоосон байж болно.
 */
export const IPC_DOC = {
  url: `${GUITS}/238`,
  oid: "objectid",
  /** `turul`-ийн утгууд */
  types: { advance: "Урьдчилгаа", work: "Гүйцэтгэл" },
  fields: {
    type: "turul",                  // «Урьдчилгаа» | «Гүйцэтгэл»
    no: "ipc_dugaar",               // Гэрээний IPC дугаар — 185-ын хуучин баримттай нэг цуваа
    kod: "ipc_kod",                 // «SLB-IPC-P0402-001»
    code: "geree_kod",
    contractNo: "geree_dugaar",
    pkg: "bagts",
    pkgCode: "bagts_kod",
    contractor: "guitsetgegch",
    contractorRd: "guitsetgegch_rd",
    start: "ehleh_ognoo",           // DateOnly — ажлын үеийн эхлэл
    end: "duusah_ognoo",            // DateOnly — «энэ өдөр хүртэлх ажил»
    signDate: "garyn_useg_ognoo",   // DateOnly — гарын үсэгтэй скан орсон өдөр
    payDate: "guilgee_ognoo",       // DateOnly — баталгаажуулсан (олгосон) өдөр
    annual: "tuhain_ond_batlagdsan",
    /* ── «Хүснэгт 7» — одоо санхүүжих дүн ── */
    total: "niit_dun",              // Нийт дүн — гүйцэтгэл (урьдчилгаанд = урьдчилгаа санхүүжилт)
    advance: "urdchilgaa_sanhuujilt",
    recovery: "urdchilgaa_tololt",
    recoveryPct: "urdchilgaa_tololt_huvi", // хувь, 0–100
    overBudget: "tosvoos_davsan",
    norm: "norm_san",
    clientCtl: "zahialagch_hyanalt",
    authorCtl: "zohiogch_hyanalt",
    retention: "baritsaa",
    retentionPct: "baritsaa_huvi",  // хувь, 0–100
    payable: "guitsetgegchid_tuluh",
    status: "tuluv",                // `HO_IPC.status`-ийн утгууд
    note: "tailbar",                // Суутгалын тайлбар (2000)
    docItem: "barimt_id",           // Гарын үсэгтэй сканы Enterprise item
  },
  /** «Хавсралт №8» — тайлант үеийн зардлын мөрүүд */
  costFields: {
    labor: "z_ajillah_huch",
    material: "z_material",
    machine: "z_mashin",
    equipment: "z_tonog",
    transport: "z_teever",
    direct: "z_shuud",
    overhead: "z_udirdlaga",
    profit: "z_ashig",
    works: "z_bua",
    vat: "z_nuat",
    norm: "z_norm_san",
    sum: "z_dun",
    tech: "z_tehnik_hyanalt",
    design: "z_zurag",
    author: "z_zohiogch",
    contingency: "z_magadlashgui",
    client: "z_zahialagch_niit",
    insurance: "z_daatgal",
    total: "z_bugd",
    reviewed: "hyanalt_hyanasan",
  },
  /** Гарын үсэг зурах хүмүүсийн нэр */
  signers: {
    approve: "batlav",
    ceo: "z_zahiral",
    finHead: "z_sanhuu_darga",
    chiefAcc: "z_nyagtlan",
    hoSpec: "ho_mergejilten",
    pmoHead: "h_darga",
    pm1: "h_menejer1",
    pm2: "h_menejer2",
    cDir: "g_zahiral",
    cAcc: "g_nyagtlan",
    cPm: "g_tusliin",
    cEng: "g_injener",
  },
} as const;

type Row = Record<string, unknown>;

/** Хоосон/тоо биш → `null`. 0 нь жинхэнэ тэг — `null` БИШ. */
export const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/**
 * ТӨЛБӨРИЙН ОГНОО — гүйлгээний огноо, хоосон бол захирамжийн огноо 1 (2026-11-19, аудит: огноогүй 2 урьдчилгаа 29.8 тэрбум ₮
 * хугацааны «одоо» дүн ба сарын олголтын цуваанаас хаягддаг байв; захирамжийн огноо 45/45 бөглөгдсөн).
 */
export const hoPayDate = (r: Row): unknown => {
  const v = r[HO_IPC.payFields.payDate];
  return v == null || v === '' ? r[HO_IPC.contractFields.order1Date] ?? null : v;
};

/**
 * ТӨЛБӨРИЙН ДҮН — ₮. `null` = БҮРТГЭГДЭЭГҮЙ (45-ийн 2), 0 ТӨЛБӨР БИШ.
 */
export const hoAmount = (r: Row): number | null => {
  const v = r[HO_IPC.payFields.amount];
  if (v == null || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/**
 * ТӨЛБӨРИЙН ДЭЛГЭЦИЙН КОД.
 */
export const hoPayCode = (r: Row): string => {
  const P = HO_IPC.payFields;
  if (r[P.kind] === HO_IPC.kinds.advance) return tr('Урьдчилгаа');
  const n = r[P.ipcNo];
  return n == null || n === "" ? tr('Гүйцэтгэл') : `IPC-${String(n).padStart(2, "0")}`;
};

/**
 * ХЭМНЭЛТ/ХЭТРЭЛТ = төсөвт өртөг − гэрээт төсөв. `null` = аль нэг нь
 * хэмжигдээгүй.
 */
export const hoSaving = (r: Row): number | null => {
  const C = HO_IPC.contractFields;
  const b = num(r[C.budgetTotal]);
  const g = num(r[C.contractTotal]);
  return b == null || g == null ? null : b - g;
};

/**
 * ГЭРЭЭ ба ХӨРӨНГӨ ОРУУЛАЛТЫН БҮРТГЭЛ — `Cashflow_0909/0` (`Cashflow_final`, 78 мөр).
 *
 *   bagts_tuvshin1 / ajil_tuvshin1  →  «1 · ТЭЗҮ, ЗУРАГ ТӨСӨЛ»
 *   bagts_tuvshin2 / ajil_tuvshin2  →  «1.2 · Инженерийн дэд бүтэц - ТЭЗҮ…»
 *   bagts_tuvshin3 / ajil_tuvshin3  →  «4.1 · Гадна цахилгаан холбоо…»
 *   bagts          / ajil_uilchilgee →  навч: «БАГЦ-5.1 · Ус хангамж…»
 *
 * Хуучин `Tusul`/`Turul` хос нь эдгээрийн эхний хоёр түвшин, `Ded_bagts` нь
 * `bagts` болов (50/53 түлхүүр давхцаж, газрын зургийн холбоос хэвээр).
 */
export const CASHFLOW_NEW = {
  url: `${GUITS}/182`,
  oid: "objectid",
  fields: {
    /**
     * ТӨРӨЛ — задаргааны 2-р түвшин («ОРОН СУУЦНЫ ХОРООЛОЛ - Барилга угсралт»).
     */
    type: "ajil_tuvshin2",
    /** ХЭСЭГ — задаргааны 1-р түвшин («ТЭЗҮ, ЗУРАГ ТӨСӨЛ» · «БАРИЛГА УГСРАЛТ») */
    project: "ajil_tuvshin1",
    /**
     * БАГЦ — навчны багц («БАГЦ-5.1»).
     */
    pkg: "bagts",
    pkg2: "bagts",
    detail: "ajil_uilchilgee",       // Ажил, үйлчилгээ (ажлын бүтэн нэр)
    /** Төслийн нийтэд тооцох — 1 Тооцно · 0 Тооцохгүй · хоосон = Тооцно (2026-11-16, хэрэглэгч Enterprise-д нэмсэн) */
    inTotal: "niit_tootsoh",
    /** Үе шатны гүйцэтгэлд тооцох — 1 Тооцно · 0 Тооцохгүй · хоосон = Тооцно (2026-11-17, хэрэглэгч Enterprise-д нэмсэн) */
    inPhase: "uy_shat_tootsoh",
    /** Мөнгөний нийлбэрт тооцох — 1 Тооцно · 0 Тооцохгүй · хоосон = анхдагч (2026-11-19, хэрэглэгч: «газар чөлөөлөлт нийслэлийн
     *  төсвөөс — гүйцэтгэлд тооцно, мөнгө нь тооцогдохгүй»). Мөр өөрийн мөнгийг харуулсаар, эцгийн нийлбэрт орохгүй */
    inMoney: "mongo_tootsoh",
    /** 2026-11-19: багцын стандарт код («4.1», «6.1,6.2») — `pkgCodeOf(bagts)`, систем бөглөнө */
    pkgCode: "bagts_kod",
    /** 2026-11-19: «Зургийн бүртгэл» (234)-ийн мөрийн objectid — бүртгэлээс үүссэн баримтын мөрд, систем бөглөнө */
    zuragOid: "zurag_oid",
    /** Хугацааны нийтэд тооцох — 1 · 0 · хоосон = Тооцно. Мөр өөрийн огноог харуулсаар, эцгийн эхлэх/дуусахад орохгүй */
    inTime: "hugatsaa_tootsoh",
    /**
     * ХӨРӨНГӨ ОРУУЛАЛТЫН ДҮН (гэрээ болон урьдчилсан тооцоолол) — БҮХ мөнгөн
     * тооцооны эх. Хуучин `Urdch_tusuwt_urtug`-ийн залгамжлагч.
     */
    budget: "ho_dun_geree",
    /** ХО дүн (ЗАХИРАМЖ болон урьдчилсан тооцоолол) — 0909-д ШИНЭ */
    budgetOrder: "ho_dun_zahiramj",
    amountNote: "ho_dungiin_tailbar", // «Гэрээлсэн дүн» г.м.
    startDate: "guits_ehleh",         // Төлөвлөгөөт хугацаа эхлэх (2026-11-04: ганц огнооны багана)
    endDate: "guits_duusah",          // Төлөвлөгөөт хугацаа дуусах
    orderDate: "zahiramj_ognoo",      // Захирамжийн огноо
    orderNo: "zahiramj_dugaar",       // Захирамжийн дугаар
    client: "zahialagch_hynalt_baig",    // Захиалагчийн хяналтын байгууллага
    contractor: "guitsetgegch",          // Гүйцэтгэгч байгууллага
    contractDate: "geree_ognoo",
    contractNo: "geree_dugaar",          // Гэрээний дугаар
    contractAmount: "geree_dun",         // Гэрээний дүн — урьдчилсан төсвөөс (`ho_dun_geree`) ТУСДАА (2026-11-04)
    progressPct: "guitsetgel_huvi",
    /** Д/Д — Excel B («5.2.1.1») */
    ddKod: "dd_kod",
    /** Эцэг мөрийн Д/Д — Excel-ийн томьёоны модоор (`negtgelTree`) */
    parentKod: "etseg_kod",
    /** Шатлалын түвшин — 0 = үе шат (ТЭЗҮ · … · Барилга угсралт) */
    level: "tuvshin",
    /** Үе шатын нэр (0-р түвшний мөрийн D) */
    phase: "uy_shat",
    /** Блок («5/1», «29/3») — зөвхөн блокийн мөрд */
    block: "blok",
    /** Хэсэгт эзлэх — Excel F (0–1) */
    wSection: "heseg_ezleh_huvi",
    /** Төсөлд эзлэх — Excel G (0–1) */
    wProject: "tusul_ezleh_huvi",
    /** Гүйцэтгэгчийн төлөвлөгөөт эхлэх/дуусах */
    contractorStart: "guits_ehleh",
    contractorEnd: "guits_duusah",
    /** Сонгон шалгаруулалтын огноо */
    tenderDate: "songon_ognoo",
    /** Ашиглалтад өгөх огноо */
    handoverDate: "ashiglalt_ognoo",
    /** Сарын мөнгөний эх — 'garaar' (анхдагч, гараар оруулсан сарын мөр) | 'huvaari' (Хуваарь-аас) */
    monthSource: "sar_mongo_eh",
    /** Олгосон дүн · урьдчилгаа — IPC-ээс систем бичнэ (`hoSync.planPaidSync`), гараар засахгүй */
    paid: "olgoson_dun",
    advance: "urdchilgaa_dun",
  },
  /**
   * ШАТНЫ ГҮЙЦЭТГЭЛ — гэрээ бүрийн бэлтгэл ажлын явц (0–100).
   */
  stages: {
    tezu: "tezu",
    design: "ajliin_zurag_tusul",
    land: "gazar_chuluulult",
    permit: "zuwshuurul",
    tender: "songon_shalgaruulalt",
    build: "guitsetgel_huvi",
  },
} as const;

/**
 * АЖЛЫН МӨР Л — сарын cashflow мөрүүдийг ХАСНА.
 */
export const CF_WORK_WHERE = 'cashflow_id IS NOT NULL';

/**
 * 2026-11-04 (хэрэглэгч: давхар багана устгана) — `zahiramj_niit_dun` хүснэгтээс хасагдсан; `geree_dun` тусдаа багана хэвээр.
 * ГЭРЭЭНИЙ ДҮН = «Гэрээлсэн дүн» тэмдэгтэй мөрийн `geree_dun`; ЗАХИРАМЖИЙН НИЙТ = `zahiramj_dugaar`-тай мөрийн `ho_dun_zahiramj`.
 */
export const contractAmountOf = (r: Readonly<Record<string, unknown>>): unknown => (
  String(r[CASHFLOW_NEW.fields.amountNote] ?? '').replace(/\s+/g, ' ').trim() === 'Гэрээлсэн дүн' ? r[CASHFLOW_NEW.fields.contractAmount] : null
);
export const orderTotalOf = (r: Readonly<Record<string, unknown>>): unknown => (
  String(r[CASHFLOW_NEW.fields.orderNo] ?? '').trim() ? r[CASHFLOW_NEW.fields.budgetOrder] : null
);

/**
 * САРЫН МӨР Л — S-Curve-ийн задаргаа.
 */
/* 2026-11-17: сарын мөр хүснэгтэд байхгүй (сарын мөнгөний 4 багана хасагдсан) — `CF_MONTH`-ийн `start`…`amount` нь зөвхөн
   Хуваариас тооцоолсон сарын мөрийн САНАХ ОЙН түлхүүр, серверийн талбар БИШ. */

/** Сарын задаргааны талбарууд — `Cashflow_final` дотор */
export const CF_MONTH = {
  /** Эцэг ажлын дугаар — ажлын мөрийн `Cashflow_ID`-тэй тэнцүү */
  id: "cashflow_id",
  start: "cashflow_start",
  end: "cashflow_end",
  /** Тухайн сард төлөвлөсөн гүйцэтгэлийн хувь — ажил тус бүрд нийлбэр 100 */
  pct: "cashflow_huwi",
  /** `pct` × ажлын `ho_dun_geree` / 100 */
  amount: "cashflow_dun",
} as const;

/**
 * ТӨСЛИЙН НЭГТГЭЛ ГҮЙЦЭТГЭЛ — Guitsetgel_talbe / 187 («Төсөл төлөвлөгөө биелэлт» (182)-ийн толь).
 */
export const TUSUL_NEGTGEL = {
  url: `${GUITS}/187`,
  oid: "objectid",
  /** Хувийн талбаруудын масштаб — 100 = 0–100 хадгалагдсан */
  scale: 100,
  /** ХЭРЭГЛЭГЧ ГАРААР засахгүй. Систем (`sysWrite`) толилолт ба `syncNegtgel`-ээр мөр, хувийн баганыг бичиж,
   *  мөр нэмж устгадаг — энэ тугийг зөвхөн `syncNegtgel` шалгана. */
  readOnly: true,
  fields: {
    /** Д/Д — ажлын задаргааны код («5.2.1.1»), нийт мөрд «0» */
    code: "wbs_id",
    /** Багцын дугаар — «Багц-1», «БАГЦ - 19.1» */
    bagts: "pkg_code",
    name: "name",
    /** Урьдчилсан төсөвт өртөг, ₮ */
    budget: "budget",
    /** Хэсэгт эзлэх — эцэг доторх жин (0–100) — Excel F */
    inSection: "share_sec",
    /** Төсөлд эзлэх хувь (0–100) — Excel G */
    inProject: "share_prj",
    /** Гэрээ/Хавсралт 5 — төлөвлөгөөт эхлэх/дуусах (ms) — Excel H · I */
    ctStart: "ct_start",
    ctEnd: "ct_end",
    /** Гүйцэтгэгч — төлөвлөгөөт эхлэх/дуусах («YYYY-MM-DD») — Excel J · K */
    exStart: "ex_start",
    exEnd: "ex_end",
    /** ОСНАУГ/Газар чөлөөлөлт/хуулийн маргаан/Өндөржилт нөлөөлөл — бодит эхлэх/дуусах — Excel L · M */
    actStart: "act_start",
    actEnd: "act_end",
    /** Төлөвлөгөөт хувь (0–100) — гэрээ · гэрээ ГЧ · гүйцэтгэгч · дараа долоо хоног · өмнөх долоо хоног — Excel N…R */
    planGeree: "pln_ct",
    planGch: "pln_ct_adj",
    planGuits: "pln_ex",
    planNextWk: "pln_nextwk",
    planPrevWk: "pln_prevwk",
    /** Гүйцэтгэлийн хувь (0–100) — Excel S */
    actPct: "act_pct",
    /** Төлөвлөгөө биелэлт (0–100) — гэрээ · гэрээ ГЧ · гүйцэтгэгч · долоо хоногийн — Excel T…W */
    perfGeree: "perf_ct",
    perfGch: "perf_ctadj",
    perfGuits: "perf_ex",
    perfWk: "perf_wk",
    /** Үе шат (1-р түвшний нэр) — нийт мөрд хоосон */
    phase: "phase",
    /**
     * СИСТЕМИЙН БОДСОН утга (2026-10-27, хэрэглэгч: «хуучин утгыг дарж бичихгүйгээр шинэ field нээгээд ашиглая»;
     * талбаруудыг хэрэглэгч Enterprise-д өөрөө нэмсэн). Excel-ийн баганууд (`act_pct`, `pln_nextwk` …) ХӨНДӨГДӨХГҮЙ.
     */
    sysAct: "sys_guitsetgel",
    sysNextWk: "sys_next_week",
    sysAt: "sys_shinechilsen",
  },
  sysWrite: true,
} as const;

/**
 * САРЫН ТЭНХЛЭГИЙН ЭХЛЭЛ.
 */
export const MONTH_AXIS_FROM = "2025-09";

/**
 * САРЫН ТЭНХЛЭГ — `MONTH_AXIS_FROM`-оос ӨНӨӨДРИЙГ хүртэл, тасралтгүй.
 */
export function cfMonthAxis(now: Date = new Date()): string[] {
  const out: string[] = [];
  const [fy, fm] = MONTH_AXIS_FROM.split("-").map(Number);
  /* Улаанбаатарын сар (`format.monthKey`-тэй ижил: +8 цаг, UTC уншилт) — хөтчийн бүсээс үл хамаарна (2026-11-09) */
  const ub = new Date(now.getTime() + 8 * 3_600_000);
  const ny = ub.getUTCFullYear();
  const nm = ub.getUTCMonth() + 1;
  const nowYm = `${ny}-${String(nm).padStart(2, "0")}`;
  const span = (ny - fy) * 12 + (nm - fm) + 1;
  const limit = Math.min(120, Math.max(1, span));
  if (span > 120) console.warn(`[cfMonthAxis] ${MONTH_AXIS_FROM}…${nowYm} = ${span} сар > 120 — тэнхлэг таслагдав`);
  const skip = Math.max(0, span - limit);
  let y = fy + Math.floor((fm - 1 + skip) / 12);
  let mo = ((fm - 1 + skip) % 12) + 1;
  for (let guard = 0; guard < limit; guard += 1) {
    const label = `${y}-${String(mo).padStart(2, "0")}`;
    out.push(label);
    if (label >= nowYm) break;
    mo += 1;
    if (mo > 12) { mo = 1; y += 1; }
  }
  return out;
}



/**
 * «Гүйцэтгэл бөглөх» хуудасны НЭГТГЭСЭН хүснэгт — бөглөсөн нүд бүр энд НЭМЭГДЭЖ
 * (append) бичигдэнэ, хуучин огноо хэзээ ч дарагдахгүй. Тиймээс нүд бүрийн
 * ХАМГИЙН СҮҮЛИЙН огноотой мөрийг авбал тухайн агшны бүтэн зураг гарна.
 *
 * `dugaar` нь excel-ийн А баганын № — шатлалын цорын ганц үнэн эх сурвалж:
 *   «А.» = Бэлтгэл ажил, «Б.» = БАРИЛГА УГСРАЛТЫН АЖИЛ (барилгын нийт гүйцэтгэл).
 * Б. мөрийн барилга бүрийн нүд нь эх хүснэгт өөрөө бодсон дэд-үе шатын жинтэй
 * нийлбэр — Барилгын хяналтын «нийт гүйцэтгэл» ҮҮНИЙГ шууд авна.
 */
/**
 * БАГЦЫН ГҮЙЦЭТГЭЛИЙН НЭГТГЭЛ — БАТЛАГДСАН үр дүнгийн бүртгэл.
 *
 * Мөр бүр = НЭГ БАГЦЫН, НЭГ АГШНЫ батлагдсан гүйцэтгэл. «Гүйцэтгэл бөглөх»
 * хуудаснаас дөрвөн шатны хяналт өнгөрсний дараа энд бүртгэгдэнэ.
 */
export const BAGTS_NEGTGEL = {
  url: `${GUITS}/190`,
  oid: "objectid",
  fields: {
    /** Агшны огноо — түүхийн тэнхлэг. Багц бүрийн СҮҮЛИЙН мөрийг үүгээр сонгоно */
    date: "burtgesen_ognoo",
    /** Багцын нэр — «Багц 4-1». `bagtsKey()`-ээр нормчилж холбоно */
    bagts: "bagts_ner",
    /** Бодит гүйцэтгэлийн хувь (0–100) */
    progress: "bagts_guitsetgel_huvi_1",
    /** Тухайн огноогоор БАЙХ ЁСТОЙ хувь (0–100) — хоцрогдол эндээс бодогдоно */
    planned: "tolovlogoot_huvi",
    /** Гүйцэтгэсэн обьём */
    volume: "bodit_obyom_1",
    /** Төлөвлөгөөт обьём */
    volumePlan: "tolovlogoot_obyom_1",
  },
} as const;

/**
 * `url` нь 2026-08-29-нд УСТГАГДАВ: `Selbe_guitsetgel_consolidated` нь
 * хаагдсан (499) бөгөөд гүйцэтгэлийн өгөгдөл 2026-08-27-нд амьд `Bagts_*`
 * хуудсууд руу шилжсэн (`blockProgress.fetchConstruction` → `loadSheetRows`).
 * Хаягийг үлдээвэл дараагийн хүн «эх сурвалж нь энэ» гэж уншаад үхсэн
 * үйлчилгээ рүү хүсэлт бичнэ — тиймээс бүрмөсөн хасав.
 */
export const TASK_SHEET = {
  oid: "objectid",
  /** Барилга угсралтын ажлын үе шатын № — нийт гүйцэтгэлийн мөр */
  constructionNo: 'Б.',
  /**
   * «А. Бэлтгэл ажил» мөрийн № (КИРИЛЛ А). Зарим хуудсанд (b2_12f · b32_9f) латин «A.» гэж бичигдсэн тул
   * мөр таних газар `isPrepNo` / `prepWhere`-ийг (хоёр үсгийг хоёуланг) хэрэглэнэ — 2026-11-05, ТТБ 5.1.3.1.x
   * блокийн мөрийн явц энэ мөрөөс (`blockProgress.compute` → `prep`).
   */
  prepNo: 'А.',
  /**
   * Барилга угсралтын ДЭД үе шатууд (Б1…Б5) — «Гүйцэтгэл толгой ажлаар»
   * жагсаалт ЯГ эдгээр таваас бүрдэнэ:
   *   Б1 Барилгын ажил · Б2 Халаалт агаар сэлгэлт · Б3 Цэвэр бохир ус
   *   Б4 Цахилгаан, гэрэлтүүлэг · Б5 Холбоо дохиолол
   */
  subPhaseNos: ['Б1', 'Б2', 'Б3', 'Б4', 'Б5'] as readonly string[],
  fields: {
    bagts: "bagts", // «Багц 4-1»
    no: "dugaar", // № (excel багана А) — «А.», «Б.», «Б1», «1.2», «3»
    level: "tuvshin", // шатлал 1–5 (5 = навч ажил)
    work: "ajil", // ажлын нэр
    date: "ognoo", // YYYY-MM-DD
    version: "huvilbar", // upload багцын хувилбар
    weight: "huviin_jin", // Хувийн жин (толгой мөрөнд 1)
    section: "angilal_b", // давхрын хэсэг — `applySections` стампална
    block: "barilga_blok", // «5/1 барилга» / «5/1 блок»
    progress: "guitsetgel", // гүйцэтгэл 0–1
  },
} as const;

/**
 * № НҮДИЙГ НОРМЧЛОХ ЦОРЫН ГАНЦ ДҮРЭМ — үе шатын мөрийг таних цорын ганц эх.
 *
 *   «Б»                        → «Б.»
 *   «Б.»                       → «Б.»
 *   «Б. БАРИЛГА УГСРАЛТЫН АЖИЛ» → «Б.»
 *   «А»                        → «А.»   (үе шат таних тул `levelFromNo` = 1)
 *   «Б1» · «Б2.1» · «3.2» · «7» → өөрчлөгдөхгүй
 */
export const normalizeTaskNo = (raw: unknown): string => {
  const s = String(raw ?? '').trim();
  // үсэг + (цэг | зай | мөрийн төгсгөл) — цифр залгасныг ОГТ хөндөхгүй
  const m = /^([A-Za-zА-Яа-яӨөҮү])(?:\.|\s|$)/.exec(s);
  return m ? `${m[1]}.` : s;
};

/** Энэ мөр нь БАРИЛГА УГСРАЛТЫН НИЙТ ажил мөн үү (дэд үе шат ОРОХГҮЙ)? */
export const isConstructionNo = (raw: unknown): boolean =>
  normalizeTaskNo(raw) === TASK_SHEET.constructionNo;

/**
 * НИЙТ мөрийг барих ArcGIS SQL предикат — `normalizeTaskNo`-ийн серверийн тал.
 */
export const constructionWhere = (field: string): string => {
  const letter = TASK_SHEET.constructionNo.replace(/\./g, ''); // «Б.» → «Б»
  return `(${field} = N'${letter}' OR ${field} LIKE N'${letter}.%')`;
};

/** «А. Бэлтгэл ажил» мөрийн үсгүүд — кирилл «А» ба латин «A» (хуудас бүрд өөр бичигдсэн) */
const PREP_LETTERS: readonly string[] = [TASK_SHEET.prepNo.replace(/\./g, ''), 'A'];

/** Энэ мөр нь «А. БЭЛТГЭЛ АЖИЛ» мөн үү (кирилл «А.» эсвэл латин «A.»)? */
export const isPrepNo = (raw: unknown): boolean => {
  const no = normalizeTaskNo(raw);
  return PREP_LETTERS.some((l) => no === `${l}.`);
};

/**
 * «А. Бэлтгэл ажил» мөрийг барих ArcGIS SQL предикат — `isPrepNo`-гийн серверийн тал (хоёр үсэг хоёулаа).
 */
export const prepWhere = (field: string): string =>
  `(${PREP_LETTERS.map((l) => `${field} = N'${l}' OR ${field} LIKE N'${l}.%'`).join(' OR ')})`;

/**
 * Багцын нэр гурван эх сурвалжид гурван янз бичигдсэн:
 *   барилгын давхарга «Багц 4.1» · нэгтгэсэн хүснэгт «Багц 4-1» · master «БАГЦ-4-1»
 * Тэмдэгт/хоосон зайг хасаж том үсгээр жиших — гурвуулаа «БАГЦ41» болно.
 * 2026-11-19 (аудит): «Багц» үггүй дан дугаар («17.1» · «11» · «6.1» — IPC-ийн `bagts`) «БАГЦ171» · «БАГЦ11» болно — урьд нь
 * «171» болж Cashflow-ийн «БАГЦ171»-тэй таардаггүй тул тэдгээрийн төлбөр багцаас гадуур үлддэг байв. «0» (багцгүй) хэвээр.
 */
export const bagtsKey = (v: unknown) => {
  const k = String(v ?? "")
    .toUpperCase()
    .replace(/[^0-9А-ЯӨҮA-Z]/g, "");
  return /^\d+$/.test(k) && /^\s*\d+([.-]\d+)?\s*$/.test(String(v ?? '')) && !/^0+$/.test(k) ? `БАГЦ${k}` : k;
};

/**
 * Зураасаар («N-M») бичигдэж болох ДЭД багцын кодууд — `PKGS`-ийн бүлгүүд (+2.3.x). Жагсаалтад алга «N-M» нь
 * диапазон («Багц 1-4») байж болох тул `canonPkg` хөндөхгүй. `pkgCanon.check` `PKGS`-тэй тулгана.
 */
export const PKG_SUB_CODES: ReadonlySet<string> = new Set([
  '3.1', '3.2', '3.3', '4.1', '4.2', '2.3.1', '2.3.2',
  '5.1', '5.2', '5.3', '5.4',
  '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7', '6.8', '6.10',
  '7.1', '7.2',
  '16.1', '16.2', '16.3', '16.4', '16.5', '16.6', '16.7', '16.8',
  '17.1', '17.2', '17.3', '17.4', '17.5', '17.6', '17.7',
  '19.1', '19.2', '19.3',
  '20.1', '20.2', '20.3', '20.4', '20.5', '20.6', '20.7', '20.8', '20.9',
]);

const PKG_RE = /^багц\s*[-_–]?\s*(\d+(?:\s*[.\-_–]\s*\d+){0,2})$/iu;

/** Ганц багцын нэр → «Багц-N.M»; таарахгүй бол `null` */
const canonOne = (s: string): string | null => {
  if (/^БАГЦ\d+$/u.test(s)) return null; // дотоод түлхүүр («БАГЦ41»)
  const m = s.match(PKG_RE);
  if (!m) return null;
  const parts = m[1].split(/\s*[.\-_–]\s*/u).map((p) => String(Number(p)));
  // Хоёр хэсэгтэй зураасан хэлбэр — мэдэгдэх дэд багц биш бол диапазон гэж үзнэ
  if (parts.length === 2 && /\d\s*[-–]\s*\d/u.test(m[1]) && !PKG_SUB_CODES.has(parts.join('.'))) return null;
  if (parts.length > 1 && parts[parts.length - 1] === '0') parts.pop(); // «10.0» → «10»
  return `Багц-${parts.join('.')}`;
};

/**
 * БАГЦЫН НЭРИЙН НЭГ СТАНДАРТ БИЧЛЭГ (2026-11-19): «Багц 4-1»/«БАГЦ-4.1»/«Багц5_1» → «Багц-4.1»/«Багц-5.1»;
 * «<багц> · үлдэгдэл» шошгын эхийг ч мөн («Багц 4-1 · 9 давхар» → «Багц-4.1 · 9 давхар»). Диапазон/жагсаалт,
 * дотоод түлхүүр, чөлөөт текст — ХЭВЭЭР. Багцын нэр бичих газар бүр үүгээр дамжина.
 */
export function canonPkg(v: string): string;
export function canonPkg<T>(v: T): T | string;
export function canonPkg(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  const s = v.trim();
  const one = canonOne(s);
  if (one != null) return one;
  const i = s.indexOf('·');
  if (i > 0) {
    const head = canonOne(s.slice(0, i).trim());
    if (head != null) return `${head} · ${s.slice(i + 1).trim()}`;
  }
  return v;
}

/**
 * Текст доторх БАГЦ бүрийн нэрийг стандарт болгох («Гүйцэтгэл · 2026.09.07 · Багц 4-1 · 9 давхар» → «… · Багц-4.1 · …») —
 * хуучин/шинэ бичлэгтэй текстийг хооронд нь `includes`-ээр жишихэд.
 */
export const canonPkgText = (v: unknown): string =>
  String(v ?? '').replace(/багц\s*[-_–]?\s*\d+(?:\s*[.\-_–]\s*\d+){0,2}/giu, (t) => canonOne(t) ?? t);

/** Текстэд багцын нэр (эсвэл «<багц> · …» шошго) агуулагдах уу — хуучин/шинэ бичлэг аль аль нь таарна */
export const pkgTextHas = (text: unknown, name: unknown): boolean => {
  const n = canonPkgText(name);
  return n !== '' && canonPkgText(text).includes(n);
};

/** Хоёр багцын нэр нэг багц уу (`bagtsKey`-ээр; хоосон нь хэзээ ч таарахгүй) */
export const sameBagts = (a: unknown, b: unknown): boolean => {
  const k = bagtsKey(a);
  return k !== '' && k === bagtsKey(b);
};

/**
 * ОЛОН БАГЦЫГ ХАМАРСАН мөр мөн үү («БАГЦ 1-4», «БАГЦ 1-6\nБАГЦ 8-17»)?
 *
 * Тиймээс багц↔гэрээ тааруулах бүх газар (Санхүүжилт, Барилгын цогц хяналт)
 * диапазон мөрийг ЭНЭ шалгуураар ЭХЛЭЭД хасна. Диапазоны дүнг тодорхой нэг
 * багцад хуваарилах боломжгүй тул алдагдахгүй — зүгээр л буруу эзэнд очихгүй.
 */
export const isPkgRange = (v: unknown) => {
  const s = String(v ?? "").trim();
  // Олон мөрт нүд («БАГЦ 1-6» + шинэ мөр + «БАГЦ 8-17») — аль нэгд нь ч хамаарахгүй
  if (/[\r\n]/.test(s)) return true;
  // Таслалаар жагсаасан («БАГЦ-6.1, 6.2»)
  if (s.includes(",")) return true;
  // «БАГЦ 1-4», «БАГЦ 1- 4» — ТООН ДИАПАЗОН.
  const m = s.match(/(\d+)\s*[-–—]\s*(\d+)\s*$/u);
  return m != null && Number(m[2]) > Number(m[1]);
};

/**
 * Гэрээний мөрөөс БАГЦЫН түлхүүр. Диапазон/жагсаалт мөрд ХООСОН мөр буцаана —
 * багцын түлхүүрүүд хэзээ ч хоосон биш тул ийм мөр аль ч багцад наалдахгүй.
 * Багц↔гэрээ тааруулах бүх газар `bagtsKey`-ийн ОРОНД энийг хэрэглэнэ.
 */
export const pkgKeyOf = (v: unknown) => (isPkgRange(v) ? "" : bagtsKey(v));

/** «5/1 барилга» / «5/1 блок» → «5/1» (давхаргын `BLOK`-той тааруулах) */
export const blockKey = (v: unknown) =>
  String(v ?? "")
    .trim()
    .split(/\s+/)[0];

/** Барилгын мөрийн түлхүүр — багц + блок хосоор (дэлхийд давтагдашгүй) */
export const buildingKey = (bagts: unknown, block: unknown) =>
  `${bagtsKey(bagts)}|${blockKey(block)}`;

/**
 * ГАЗАР ЧӨЛӨӨЛӨЛТ — хоёр тусдаа FeatureServer.
 */
export const PARCEL_LEFT = {
  /**
   * `Selbe_parcel_20260906` [121] `Selbe_jijuur` — 2026-09-06 шилжив
   * (хэрэглэгчийн заасан ХАМГИЙН СҮҮЛИЙН эх).
   *
   *   · `Tuluv` талбар БАЙХГҮЙ БОЛСОН. Хуучин нь ТӨЛӨВ (Бүрэн чөлөөлсөн /
   *     Цэвэрлэсэн / Үлдсэн / Гэрээлсэн) ба ШАЛТГААН (`явцын_мэдээ`) хоёр
   *     ТУСДАА талбар байсныг шинэ эх нь НЭГ талбарт (`явцы_1`) нийлүүлсэн.
   *   · «Цэвэрлэсэн нэгж талбар» (201) ба «Үлдсэн нэгж талбар» (171) гэсэн
   *     ангилал бүрмөсөн АЛГА. Одоо «Бүрэн чөлөөлсөн» (1,945) ба түүнээс
   *     бусад 8 шалтгаан (143) гэсэн ХОЁР ангилал.
   *   · Улмаар чөлөөлөлтийн хувь 89.9% → 93.2% болов (амьд хэмжилт).
   */
  url: `${GAZAR_CH}/152`,
  oid: "objectid",
  fields: {
    /**
     * ТӨЛӨВ ба ШАЛТГААН — НЭГ талбар (`status` ба `progress` хоёулаа энэ).
     *
     * Амьд утгууд (2026-09-06): «Бүрэн чөлөөлсөн» 1,945 · зөвшилцөх 63 ·
     * гэрээлсэн 25 · татгалзсан 19 · үлдэх саналтай 17 · үнийн дүн
     * зөвшөөрөөгүй 9 · маргаантай 5 · дүйцүүлсэн 3 · АТД 2.
     */
    status: 'явцы_1',
    progress: 'явцы_1',
    /**
     * Талбай (м²) — КАДАСТРААС, 2,064/2,088 бөглөгдсөн.
     */
    area: "area_m2",
    /**
     * Гараар бичсэн талбай — `area_m2` хоосон мөрийг НӨХНӨ (140/2,088).
     */
    areaAlt: 'талб_1',
    /**
     * Блок — ЗӨВХӨН 31 мөрд бөглөгдсөн (хуучин эхэд 196). Шинэ эх нь энэ
     * баганыг `_1` бүлэгт АВААГҮЙ тул блокоор бүлэглэсэн задаргаа ХООСОРНО.
     */
    block: 'блок',
    /** Кадастрын нэгж талбарын дугаар (2,063/2,088) */
    parcelNo: "parcel_id",
    /**
     * НӨХӨХ ОЛГОВОР, ₮ (2026-11-17) — НЗД-ын захирамжийн жагсаалтаас нэгж талбарын дугаараар. `comp` = нийт (газар + үл хөдлөх
     * + эд хөрөнгө); хоосон = олговор бүртгэгдээгүй (0 БИШ). `compOrder` «ТААРААГҮЙ <дугаар>»-аар эхэлбэл жагсаалтын дугаар
     * өгөгдөлд байхгүй тул өөр талбарт ТҮР бичигдсэн дүн — нийлбэрт орно, тухайн талбарынх биш.
     */
    comp: 'olgovor_niit',
    compLand: 'olgovor_gazar',
    compProp: 'olgovor_horongo',
    compGoods: 'olgovor_ed',
    compOrder: 'olgovor_zahiramj',
    /** Эзэмшигчийн овог нэр — `_1` бүлэг (143/2,088) */
    owner: 'овог_1',
    /** Хаяг — `_1` бүлэг (143/2,088) */
    address: 'хаяг_1',
    /**
     * Газрын зориулалт. Хуучин `Төрөл` (текст) АЛГА; шинэ эхэд `Turul` нь
     * ТООН код (" "/1/2/3/4) тул хүнд уншигдахгүй. `Zoriulalt` нь текст
     * («Гэр, орон сууцны хашааны га» 575 …) тул түүнийг авав.
     */
    landuse: "zoriulalt",
    /**
     * Газрын зориулалтын БҮТЭН нэр (кадастр).
     */
    landuseFull: "landuse_de",
    /** Чөлөөлөлтийн тэмдэглэл — `_1` бүлэг (143/2,088) */
    note: 'тайл_1',
  },
} as const;

/**
 * ЧӨЛӨӨЛӨГДСӨН ТӨЛӨВИЙН ЦОРЫН ГАНЦ УТГА.
 */
export const PARCEL_CLEARED = 'Бүрэн чөлөөлсөн';

/** «Чөлөөлөгдсөн» SQL нөхцөл */
export const parcelClearedWhere = () =>
  `${PARCEL_LEFT.fields.status} = N'${PARCEL_CLEARED}'`;

/**
 * «ҮЛДСЭН» (чөлөөлөгдөөгүй) SQL нөхцөл.
 */
export const parcelLeftWhere = () =>
  `(${PARCEL_LEFT.fields.status} IS NULL OR ${PARCEL_LEFT.fields.status} <> N'${PARCEL_CLEARED}')`;

/**
 * Нэгж талбарын ObjectID-уудын SQL — газрын зургийн шүүлт ба `zoomToWhere`-т.
 */
export const parcelOidsWhere = (oids: readonly number[]): string =>
  `${PARCEL_LEFT.oid} IN (${oids.join(',')})`;

/**
 * НЭГЖ ТАЛБАРЫН ТӨЛӨВ → ӨНГӨ (2026-11-16, хэрэглэгчийн тайлбарын зураг) — газрын зураг, тайлбар, дашбоард, засах маягт
 * БҮГД эндээс. Хуучин 9 төлөвийг өгөгдөлд шинэ нэрээр сольсон: «үнийн дүн зөвшөөрөөгүй» → Үнэлгээ зөвшөөрөөгүй ·
 * «татгалзсан» → Татгалзсан · «зөвшилцөх», «маргаантай», «үлдэх саналтай», «гэрээлсэн», «дүйцүүлсэн», «АТД» → Газрын
 * зөрчил, маргаан, зөвшилцөх · «цэвэрлэх» → Цэвэрлэгээ. Чөлөөлөлтийн хувьд ЗӨВХӨН «Бүрэн чөлөөлсөн» тооцогдоно
 * («Цэвэрлэгээ» тооцогдохгүй — `isClearedStatus`). Нэрийн ард тоо бичихгүй — тоо дашбоардад.
 */
export const PARCEL_STATUS_HUES: Record<string, string> = {
  "Бүрэн чөлөөлсөн": "#22c55e",
  "Цэвэрлэгээ": "#a78bfa",
  "Үнэлгээ зөвшөөрөөгүй": "#ffff66",
  "Хамтран ажиллах АННБ иргэн": "#3d9fc7",
  "Татгалзсан": "#f04f4f",
  "Павилон": "#90ffe6",
  "Газрын зөрчил, маргаан, зөвшилцөх": "#fb923c",
};

/**
 * Гүйцэтгэлийн 4 түвшин.
 */
export const PROGRESS_LEVELS = [
  {
    key: "l1",
    get label() { return tr('Эхэлсэн'); },
    range: "0–25%",
    min: 0,
    max: 25,
    color: "#b91c1c",
  },
  {
    key: "l2",
    get label() { return tr('Явцад'); },
    range: "25–50%",
    min: 25,
    max: 50,
    color: "#f97316",
  },
  {
    key: "l3",
    get label() { return tr('Дуусах шатанд'); },
    range: "50–75%",
    min: 50,
    max: 75,
    color: "#a3e635",
  },
  {
    key: "l4",
    get label() { return tr('Бэлэн болох'); },
    range: "75–100%",
    min: 75,
    max: 101,
    color: "#0d9488",
  },
] as const;


/**
 * ХҮҮХДИЙН ТОГЛООМ — төрлийн жагсаалт (`huuhdiin_togloom/18`, 111 цэг).
 * MapCanvas 2D-д төрөл бүрийг ЭГЦ ДЭЭРЭЭС харсан SVG дүрсээр зурна — өнгө нь
 * эндээс нэг эх сурвалжтай.
 */
export const TOGLOOM_TYPES: { value: string; color: string; kind: "slide" | "swing" | "set" }[] = [
  { value: 'Гулгуур', color: "#f59e0b", kind: "slide" },
  { value: 'Дүүжин', color: "#0ea5e9", kind: "swing" },
  { value: 'Том гулсууран тоглоом', color: "#22c55e", kind: "set" },
];

/**
 * ҮЛ НИЙЦЛИЙН ТӨЛӨВИЙН ЭХ — `HSE_Action` (2026-11-20, хэрэглэгч): Workforce-ийн `esritask_status` биш, ХОЁР талбар
 * (домэйн нь `esritask_status`-тэй ижил кодтой):
 *   · `contractor_status` «Гүйцэтгэгчийн үйл явц» — 1 Хуваарилсан · 2 Гүйцэтгэж байна · 4 Шалгуулах
 *   · `review_decision`   «Захиалагчийн шийдвэр»  — 5 Засвар шаардлагатай · 3 Дууссан
 * Мөрийн төлөв = шийдвэр бөглөгдсөн бол шийдвэр, эс бөгөөс гүйцэтгэгчийн явц. Амьд 2026-11-20: `esritask_status`
 * 35 мөрөнд хоцорсон байв (гүйцэтгэгч «Шалгуулах» болгосон 29 мөр тэнд «Хуваарилсан» хэвээр).
 */
export const ACTION_FIELDS = { contractor: 'contractor_status', decision: 'review_decision' } as const;

/** Мөрийн төлөвийн код — хоёулаа хоосон бол `null` (төлөв тодорхойгүй) */
export function actionStatus(r: Readonly<Record<string, unknown>>): number | null {
  const code = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  return code(r[ACTION_FIELDS.decision]) ?? code(r[ACTION_FIELDS.contractor]);
}

/** Газрын зургийн ижил дүрэм — Arcade (`paint.expr`); текст буцаана, хоёулаа хоосон бол "" (анхдагч өнгө) */
export const ACTION_STATUS_ARCADE =
  `var d = $feature.${ACTION_FIELDS.decision}; var c = $feature.${ACTION_FIELDS.contractor};`
  + ' return IIf(!IsEmpty(d), Text(d), IIf(!IsEmpty(c), Text(c), ""));';
