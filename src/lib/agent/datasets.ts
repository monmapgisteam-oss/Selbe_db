'use client';

import { t as tr, perLocale } from '@/lib/i18nCore';
import { SENSORS } from '@/lib/sensors';
/**
 * АГЕНТЫН ХОЁР ДАХЬ БҮРТГЭЛ — газрын зургийн ДАВХАРГА БИШ өгөгдлийн эх сурвалжууд.
 */

import { PKGS } from '@/modules/sheet/bagts.pkg';
import {
  CASHFLOW_NEW,
  HO_IPC,
  HABEA,
  BAGTS_NEGTGEL,
  BOUNDARY,
  USAN_SAN,
  CF_WORK_WHERE,
  type ViewKey,
} from '@/lib/services';

/**
 * `true` — санхүү (`ds:cashflow2` = гэрээ/хуваарь, `ds:ipc` = олгосон төлбөр)
 * агентад НЭЭЛТТЭЙ. Удирдлага мөнгө, гэрээ, барилгын явцыг асуудаг тул эдгээргүй
 * бол агент үндсэн зорилгоо биелүүлэхгүй (төслийн эзний шийдвэр, 2026-08-13).
 */
export const SENSITIVE_ENABLED = true;

/**
 * Хогийн савны мэдрэгчийн ТҮҮХИЙ ЗАЙН талбар ба савны гүн (мм) — `sensors.ts`-ийн `derive`-тэй ижил байх ёстой
 * (`screenCompute.check.mjs` тулгана), 2026-11-27.
 */
export const WASTE_DISTANCE_FIELD = 'payload_decoded_data_distance';
export const WASTE_BIN_DEPTH_MM = 3015;

/**
 * IoT хэмжигдэхүүний ГЭМТЛИЙН МӨРИЙГ хасах where (2026-11-30, аудит) — `sensors.ts`-ийн дэлгэцийн дүрэмтэй ижил:
 * түүхий муж (`rawValid`), үгүй бол физик муж (`valid`, хөрвүүлэлтгүй талбарт), мөн хамт шалгах талбар (`faultWith` — хоосон бол дүгнэхгүй).
 * Мужгүй хэмжигдэхүүнд хоосон мөр.
 */
export function iotFaultWhere(m: Pick<(typeof SENSORS)[number]['metrics'][number], 'field' | 'valid' | 'rawValid' | 'faultWith' | 'derive'>): string {
  const own = m.rawValid ?? (m.derive ? undefined : m.valid);
  const fw = m.faultWith;
  return [
    own ? `${m.field} BETWEEN ${own.min} AND ${own.max}` : '',
    fw ? `(${fw.field} IS NULL OR ${fw.field} BETWEEN ${fw.min} AND ${fw.max})` : '',
  ].filter(Boolean).join(' AND ');
}

export type Dataset = {
  /** `ds:` угтвартай — давхаргын id-аас ялгарна */
  id: string;
  title: string;
  url: string;
  /** OID талбарын нэр — анхдагч `OBJECTID` */
  oid?: string;
  baseWhere?: string;
  /** Аль харагдацын эрхээр хамгаалагдах вэ */
  view: ViewKey;
  /** 2026-12-09 (13-13): эдгээр харагдацын аль нэгтэй хүнд ч нээгдэнэ (`view`-ээс гадна) */
  alsoViews?: readonly ViewKey[];
  /**
   * Багц/бүсийн код агуулах талбар — бүсийн нэгдсэн тоймд ашиглагдана.
   */
  zoneField?: string;
  /** Хэрэглэгчийн хэлдэг үгс */
  synonyms?: string[];
  /** Машины нэр → хүний ойлгох утга (нэгжтэй нь) */
  fields?: Record<string, string>;
  note?: string;
  warn?: string;
  /** Зөвшөөрөлгүйгээр агентад нээгдэхгүй */
  sensitive?: boolean;
};
const lzSynonyms8 = perLocale(() => ([tr('багцын гүйцэтгэл'), tr('төлөвлөгөө'), tr('биелэлт'), tr('хоцролт'), tr('эзлэхүүн')]));

const lzWarn7 = perLocale(() => (tr('⚠️ ГРЕЙН — ХАМГИЙН ЧУХАЛ: нэг гэрээ олон мөртэй; `{3}`-тэй мөр = НЭГ ТӨЛБӨР, `{3}` ХООСОН мөр (ихэвчлэн `{5}` нь «AUTO|…» — гүйцэтгэл бөглөлтөөс үүссэн) = төлбөр БИШ. ГЭРЭЭНИЙ талбарууд ({0}, {1}, төсвийн/гэрээний эх үүсвэрүүд, гүйцэтгэгч, захирамж) `{2}` бүрд ДАВТАГДАНА. Тэдгээрийг ШУУД SUM() хийвэл олон мөртэй гэрээ мөрийнхөө тоогоор ДАВХАР тоологдоно — ЭХЛЭЭД `{2}`-оор бүлэглэж MAX ав. Төлбөрийн талбарууд ({3}, {4}) харин мөр бүрд өөр тул шууд SUM зөв. Төлбөрийн ТОО = `{3}` > 0 ба `{6}` = «{7}» мөр. ', HO_IPC.contractFields.budgetTotal, HO_IPC.contractFields.contractTotal, HO_IPC.contractFields.code, HO_IPC.payFields.amount, HO_IPC.payFields.payDate, HO_IPC.payFields.id, HO_IPC.status.field, HO_IPC.status.paid) +
      tr('⚠️ СУУТГАЛ ЭНД БАЙХГҮЙ. `{0}` нь аль хэдийн БОДИТ ОЛГОСОН дүн. «Барьцаа», «урьдчилгааны эргэн төлөлт», «захиалагчийн/зохиогчийн хяналтын суутгал», «цэвэр дүн», «төлөгдөөгүй үлдэгдэл» гэсэн ойлголтууд энэ эх сурвалжид ОГТ бүртгэгддэггүй — асуувал «бүртгэгддэггүй» гэж хариул, бодож гаргах гэж бүү оролд. ', HO_IPC.payFields.amount) +
      tr('⚠️ IPC-ИЙН ТӨЛӨВ `{0}`: «{1}» (бөглөлтөөс үүссэн, IPC-д ороогүй) → «{2}» → «{3}» → «{4}»; гэрээ цуцлагдсан бол «{5}»; хоосон мөр ч бий. Батлаагүй IPC устгагддаг, баталсан нь буцахгүй. `{6}` = гарын үсэгтэй сканы баримт. Төлөвийг асуувал ЭНЭ талбараар хариул. ОЛГОСОН дүнг төлөвөөр БҮҮ шүү: бүх мөрийн `{7}` нийлбэр л дэлгэцтэй таарна. «Хугацаа хэтэрсэн», «төлөх ёстой огноо» бүртгэгддэггүй. ', HO_IPC.status.field, HO_IPC.status.work, HO_IPC.status.created, HO_IPC.status.signed, HO_IPC.status.paid, HO_IPC.status.cancelled, HO_IPC.docItem, HO_IPC.payFields.amount) +
      tr('⚠️ «ОЛГОСОН» = БҮХ ТӨЛБӨР: урьдчилгаа + гүйцэтгэл хоёулаа. Зөвхөн гүйцэтгэлийг тоолж «олгосон» гэж БҮҮ хэл. Төслийн нийт олголт ба олгосон хувийг `compute` → `finance_summary`-аас ав (дэлгэцийн ЯГ тэр тоо). ') +
      tr('⚠️ «ОЛГОСОН ХУВЬ» (порталын НЭГ дүрэм): ГЭРЭЭЛСЭН багцын олголт ÷ `ds:cashflow2`-ийн «Гэрээлсэн дүн» (Excel-ийн НИЙТ хүрээ, `ho_dungiin_tailbar` = «Гэрээлсэн дүн»). Гэрээлсэн багцын олголт = HO мөрийн багцыг (`bagts`) холбоосын хүснэгтээр (`FIN_PKG_ALIAS`: одоо хөрвүүлэлтгүй — нэр ижил) хөрвүүлээд Cashflow-ийн гэрээлсэн мөрийн багцтай (pkg2 эсвэл дээд багц) таарсан олголт; диапазон мөр («Багц-1-4») ба гэрээгүй багцын олголт хувьд ОРОХГҮЙ. Бүх олголтыг хуваавал ӨНДӨР гарна; HO-ийн гэрээт төсөв (`gereet_tosov_niit`)-өөр БҮҮ хуваа. Тоог амьдаар бод. ') +
      tr('⚠️ Талбарын нэр `{0}` нь ДООД ЗУРААСТАЙ (толинд `on` гэж бичигдсэн ч үйлчилгээнд өөр) — `on` гэж бичвэл хүсэлт УНАНА. ', HO_IPC.payFields.year) +
      tr('⚠️ `{0}` нь ЗӨВХӨН гүйцэтгэлийн мөрд; урьдчилгаад ҮРГЭЛЖ хоосон. Гэрээ бүрд 1-ээс эхэлж цоорхойгүй дугаарлагдана — цоорхой олдвол тэр нь ӨГӨГДӨЛ ДУТУУ гэсэн дохио. ', HO_IPC.payFields.ipcNo) +
      tr('⚠️ `{0}` талбарууд МЭДЭЭЛЭЛГҮЙ (null эсвэл 0) — «хүлээгдэж буй гүйцэтгэл тэг» гэж БҮҮ унш. ', HO_IPC.emptyFields.join(', ')) +
      tr('⚠️ Гэрээтэй ({1}) нэгдэхдээ БАГЦААР: `{0}` → `ds:cashflow2`.`{2}`. Гэрээний код («Багц-1») тэнд БАЙХГҮЙ. Мөн ЭНД зөвхөн гэрээний нэг хэсэг бий — багцын ихэнх нь энэ хүснэгтэд ОГТ БАЙХГҮЙ, тиймээс «нийт төсөл» гэсэн тоог ЭНДЭЭС гаргаж БОЛОХГҮЙ. ', HO_IPC.contractFields.pkg, 'ds:cashflow2', CASHFLOW_NEW.fields.pkg2) +
      tr('⚠️ `{0}` зарим мөрд ХООСОН (null ≠ 0). Сарын цуваанд эдгээрийг ОРУУЛАХГҮЙ — сүүлийн сар руу шахвал хуурамч оргил үүснэ; харин багц/нийт дүнд ҮЛДЭНЭ. Тиймээс «сараар нийлбэр» ба «нийт» хоёр ЗӨРЖ болно, зөрүүг хариултад дурд. ', HO_IPC.payFields.payDate) +
      tr('⚠️ Огноо БҮГД `DateOnly` — «2026-06-08» гэсэн МӨР, epoch мс БИШ. Сарыг эхний 7 тэмдэгтээс ав. ') +
      tr('Мөнгөн дүн ТӨГРӨГӨӨР; хариултад ХЭЗЭЭ Ч товчлохгүй — бүтнээр, мянгатын таслалтай бич.')));

const lzSynonyms6 = perLocale(() => ([tr('олгосон санхүүжилт'), tr('төлбөр'), tr('урьдчилгаа'), tr('гүйцэтгэл'), tr('хэмнэлт'), tr('гэрээт төсөв'), 'IPC']));

const lzSynonyms5 = perLocale(() => ([tr('санхүүжилт'), tr('захирамж'), tr('гэрээ'), tr('төсөвт өртөг'), tr('олгосон')]));

const lzSynonyms4 = perLocale(() => ([tr('хил'), tr('төлөвлөлтийн талбай'), tr('хүрээ')]));

const lzSynonyms3 = perLocale(() => ([tr('усан сан'), tr('ус хуримтлуулах')]));

const lzSynonyms2 = perLocale(() => ([tr('хабэа'), tr('ажилтан'), tr('ажиллах хүч'), tr('техник'), tr('кран'), tr('экскаватор')]));

const lzSynonyms1 = perLocale(() => ([tr('ажлын хуудас'), tr('гүйцэтгэл бөглөх'), tr('багцын ажил'), tr('шатлал')]));
const lzFieldsIpc = perLocale(() => ({
      /* ── ТӨЛБӨРИЙН түвшин — мөр БҮРД өөр ── */
      get [HO_IPC.payFields.id]() { return tr('Мөрийн ID — давтагдашгүй: «ХО-0001» төлбөр · «AUTO|…» гүйцэтгэл бөглөлтөөс үүссэн мөр · «IPC|…» IPC баримт'); },
      get [HO_IPC.payFields.kind]() { return tr('Төлбөрийн төрөл: «{0}» | «{1}» | хоосон (бүртгэгдээгүй)', HO_IPC.kinds.advance, HO_IPC.kinds.work); },
      get [HO_IPC.payFields.ipcNo]() { return tr('IPC дугаар (1,2,3…) — ⚠️ ЗӨВХӨН «{0}» мөрд. «{1}» мөрд ҮРГЭЛЖ хоосон тул «IPC хэд вэ» гэсэн тоонд урьдчилгааг ТООЛОХГҮЙ.', HO_IPC.kinds.work, HO_IPC.kinds.advance); },
      get [HO_IPC.payFields.amount]() { return tr('ТӨЛБӨРИЙН ДҮН, ₮ — ⚠️ БОДИТ ОЛГОСОН дүн (суутгал АЛЬ ХЭДИЙН хасагдсан/байхгүй). Хоосон мөр нь «0 ₮ олгосон» БИШ: бүртгэгдээгүй, эсвэл төлбөр биш (гүйцэтгэлийн мөр).'); },
      get [HO_IPC.payFields.payDate]() { return tr('Гүйлгээ хийсэн огноо (AUTO мөрд бөглөлтийн огноо) — DateOnly МӨР «2025-09-25», epoch БИШ. Зарим мөрд хоосон.'); },
      get [HO_IPC.status.field]() { return tr('IPC-ийн төлөв: «{0}» · «{1}» · «{2}» · «{3}» · «{4}» · хоосон', HO_IPC.status.work, HO_IPC.status.created, HO_IPC.status.signed, HO_IPC.status.paid, HO_IPC.status.cancelled); },
      get [HO_IPC.docItem]() { return tr('Гарын үсэгтэй IPC сканы баримтын item id'); },
      get guits_obyem() { return tr('Гүйцэтгэлийн мөрийн хуримтлагдсан обьём'); },
      get guits_une() { return tr('Гүйцэтгэлийн мөрийн тухайн өдрийн ажлын үнэ, ₮ — олгосон дүн БИШ'); },
      get guits_zoruu() { return tr('Зөрүү, ₮ = олгосон хуримтлал − гүйцэтгэлийн хуримтлал'); },
      get [HO_IPC.payFields.year]() { return tr('Он — ⚠️ талбарын нэр ДООД ЗУРААСТАЙ (`on_`); `on` гэж бичвэл хүсэлт УНАНА. Integer (жиш. 2025), огноо БИШ.'); },
      /* ── ГЭРЭЭНИЙ түвшин — `geree_kod` бүрд ДАВТАГДАНА ── */
      get [HO_IPC.contractFields.code]() { return tr('Гэрээний код («Багц-1») — ⚠️ ГОЛ БҮЛЭГЛЭХ ТҮЛХҮҮР; нэг гэрээ олон мөртэй. Гэрээний түвшний ямар ч тоог ЭНЭ талбараар бүлэглэж MAX/MIN аваад дараа нь нийлүүл. Хоосон мөр байж болно.'); },
      get [HO_IPC.contractFields.pkg]() { return tr('Багц = төсөл арга хэмжээний нэр («Багц-3.1»). Багцаар шүүх/бүлэглэхэд ЭНИЙГ ашигла. ⚠️ «Багц-1-4», «БАГЦ-10,  БАГЦ-11, БАГЦ-13, БАГЦ-15» мэт МУЖИЙН утга бий — тэднийг нэг багцад оноож БОЛОХГҮЙ.'); },
      get [HO_IPC.contractFields.no]() { return tr('№ — гэрээний дугаарлалт'); },
      get [HO_IPC.contractFields.project]() { return tr('Төслийн бүтэн нэр'); },
      get [HO_IPC.contractFields.contractor]() { return tr('Гүйцэтгэгч байгууллага — ⚠️ `ds:cashflow2`-ийн {0}-той бичиглэлээр зөрж болно; нэрээр тулгалгүй БАГЦААР тулга.', CASHFLOW_NEW.fields.contractor); },
      get [HO_IPC.contractFields.workType]() { return tr('Ажлын төрөл: «Барилга угсралт» · «ГИШСүлжээ» · «ТЭЗҮ,Судалгаа»'); },
      get [HO_IPC.contractFields.contractForm]() { return tr('Гэрээний хэлбэр (FIDIC г.м.)'); },
      get [HO_IPC.contractFields.legalBasis]() { return tr('Хуулийн үндэслэл — хоосон мөр байж болно'); },
      get [HO_IPC.contractFields.order1Date]() { return tr('Захирамжийн огноо 1 — DateOnly МӨР'); },
      get [HO_IPC.contractFields.order1No]() { return tr('Захирамжийн дугаар 1'); },
      get [HO_IPC.contractFields.order2Date]() { return tr('Захирамжийн огноо 2 — DateOnly МӨР; хоосон байж болно'); },
      get [HO_IPC.contractFields.order2No]() { return tr('Захирамжийн дугаар 2'); },
      get [HO_IPC.contractFields.order3Date]() { return tr('Захирамжийн огноо 3 — DateOnly МӨР; хоосон байж болно'); },
      get [HO_IPC.contractFields.order3No]() { return tr('Захирамжийн дугаар 3'); },
      get [HO_IPC.contractFields.contractNo]() { return tr('Гэрээний дугаар — хоосон мөр байж болно'); },
      get [HO_IPC.contractFields.amendment]() { return tr('Гэрээний нэмэлт: «Үгүй» | «Тийм» | хоосон'); },
      get [HO_IPC.contractFields.budgetTotal]() { return tr('Нийт төсөвт өртөг /Захирамж/, ₮ — ⚠️ ГЭРЭЭНИЙ түвшний талбар: {0} бүрд ДАВТАГДАНА. SUM() шууд авбал олон мөртэй гэрээ ДАВХАР тоологдоно; ЭХЛЭЭД {0}-оор бүлэглэж MAX ав.', HO_IPC.contractFields.code); },
      get [HO_IPC.contractFields.contractTotal]() { return tr('Гэрээ байгуулагдсан төсөв, ₮ — ⚠️ ГЭРЭЭНИЙ түвшний, {0} бүрд ДАВТАГДАНА.', HO_IPC.contractFields.code); },
      get [HO_IPC.contractFields.saving]() { return tr('Хэмнэлт/хэтрэлт, ₮ = төсөвт өртөг − гэрээт төсөв. ⚠️ ГЭРЭЭНИЙ түвшний, ДАВТАГДАНА.'); },
      ...Object.fromEntries(
        HO_IPC.emptyFields.map((f) => [f, tr('Хүлээгдэж буй гүйцэтгэл — ⚠️ МЭДЭЭЛЭЛГҮЙ (null эсвэл 0). Уншихгүй.')]),
      ),
    }));

const lzFieldsCashflow2 = perLocale(() => ({
      get [CASHFLOW_NEW.fields.detail]() { return tr('Нарийвчилсан төрөл — ажлын БҮТЭН нэр'); },
      get [CASHFLOW_NEW.fields.pkg2]() { return tr('Багц («БАГЦ-16.3») — багцаар ШҮҮХ/БҮЛЭГЛЭХДЭЭ ЭНИЙГ ашигла. Багцгүй ажил ч бий (газар чөлөөлөлт, бондын хүү). «БАГЦ 1-4», «БАГЦ 1-6 БАГЦ 8-17», «Бүх багц» гэсэн МУЖИЙН утга ч байна — нэг багцад оноож болохгүй.'); },
      get [CASHFLOW_NEW.fields.contractor]() { return tr('Гүйцэтгэгч байгууллага. ⚠️ Төлбөрийн хүснэгтийн {0}-тай бичиглэлээр (хашилт, зай) зөрж болно — нэрээр тулгаж БОЛОХГҮЙ, БАГЦААР тулга.', HO_IPC.contractFields.contractor); },
      get [CASHFLOW_NEW.fields.client]() { return tr('Захиалагчийн хяналтын байгууллага'); },
      get [CASHFLOW_NEW.fields.budget]() { return tr('Урьдчилсан төсөвт өртөг, ₮ — БҮХ мөнгөн тооцооны эх'); },
      get [CASHFLOW_NEW.fields.amountNote]() { return tr('Хөрөнгө оруулалтын дүнгийн тайлбар («Гэрээлсэн дүн» г.м.)'); },
      get [CASHFLOW_NEW.fields.startDate]() { return tr('Төлөвлөгөөт хугацаа эхлэх (epoch мс)'); },
      get [CASHFLOW_NEW.fields.endDate]() { return tr('Төлөвлөгөөт хугацаа дуусах (epoch мс)'); },
      get [CASHFLOW_NEW.fields.orderDate]() { return tr('Захирамжийн огноо (epoch мс)'); },
      get [CASHFLOW_NEW.fields.orderNo]() { return tr('Захирамжийн дугаар — зөвхөн КИРИЛЛ үсэгтэй («А/1309»)'); },
      get [CASHFLOW_NEW.fields.contractDate]() { return tr('Гэрээ байгуулсан огноо (epoch мс)'); },
      get [CASHFLOW_NEW.fields.contractNo]() { return tr('Гэрээний дугаар. Олон ажилд ХООСОН (null ≠ «гэрээгүй»).'); },
      get [CASHFLOW_NEW.fields.contractAmount]() { return tr('Гэрээний дүн, ₮'); },
      get [CASHFLOW_NEW.fields.progressPct]() { return tr('Гэрээний гүйцэтгэлийн хувь — тоо, 0–100 (99.41 = 99.41%)'); },
    }));




const ALL: Dataset[] = [
  /* ─────────── Эмзэг БУС ─────────── */

/* ─────────── ГҮЙЦЭТГЭЛ БӨГЛӨХ ХУУДАС ───────────
   */
  {
    id: 'ds:task_sheet',
    get title() { return tr('Ажлын хуудас (гүйцэтгэл бөглөх)'); },
    url: PKGS[0].url,
    oid: 'objectid',
    view: 'guitsetgel',
    get synonyms() { return lzSynonyms1(); },
    fields: {
      get f_() { return tr('№ — «A. Бэлтгэл ажил», «Б. Барилга угсралтын ажил», «Б1», «3.2», «7»'); },
      get ажил() { return tr('Ажлын нэр. Бүлгийн мөрд ХООСОН — нэр нь № дотор байдаг'); },
      get хувийн_жин_шинэ() { return tr('Хувийн жин 0–1. Шатлал ялгахад ч хэрэглэгддэг (толгой = 1)'); },
      get обьём__шинэ() { return tr('Мөрийн төлөвлөсөн тоо хэмжээ'); },
      get бодит_гүйцэтгэл() { return tr('Мөрийн НЭГТГЭСЭН бодит гүйцэтгэл 0–1 (бүх блокоор)'); },
      get төлөвлөгөөт_гүйцэтгэл() { return tr('Мөрийн төлөвлөгөөт гүйцэтгэл 0–1'); },
      get buglusun_ognoo() { return tr('Бөглөсөн огноо (epoch мс) — АГШНЫ түлхүүр'); },
    },
    get warn() { return tr('⚠️ Хуудас нь ӨРГӨН хэлбэртэй: мөр = АЖИЛ, багана = БЛОК. Блок бүрийн гүйцэтгэл нь «F5_1_гүйцэтгэл», «F5_2_гүйцэтгэл»… гэсэн ТУСДАА багана бөгөөд багц бүрд блокийн тоо өөр. Тодорхой блокийн тоог асуувал тухайн багануудыг нэрлэж ав. ') +
      tr('⚠️ Энэ бол {1} хуудасны ЗӨВХӨН НЭГ нь («{0}»). Бусад багцын тоо ЭНД БАЙХГҮЙ — төслийн нийт дүнг эндээс бодож БОЛОХГҮЙ. ', PKGS[0].label, PKGS.length) +
      tr('⚠️ Гүйцэтгэл 0–1 (хувь БИШ) — харуулахдаа ×100. ') +
      tr('⚠️ Нийтлэх бүрд хуудас бүхэлдээ доор нь ХУУЛБАРЛАГДАЖ нэмэгддэг тул нэг ажил ОЛОН мөртэй. Одоогийн байдлыг гаргахдаа «buglusun_ognoo» хамгийн ИХ утгатай мөрийг ав.'); },
  },

  {
    id: 'ds:habea',
    get title() { return tr('ХАБЭА — хөдөлмөр, техникийн тайлан'); },
    url: HABEA.labor.url,
    oid: 'objectid',
    view: 'habea',
    get synonyms() { return lzSynonyms2(); },
    fields: {
      get [HABEA.labor.fields.ognoo]() { return tr('Тайлангийн огноо'); },
      get [HABEA.labor.fields.niitAjiltan]() { return tr('Нийт ажилтны тоо (бүх гүйцэтгэгч)'); },
      get [HABEA.labor.fields.hunTsag]() { return tr('Хүн-цаг'); },
      get [HABEA.labor.fields.niitTehnik]() { return tr('Нийт техник (бүх гүйцэтгэгч)'); },
    },
    get warn() { return tr('ӨДӨР ТУТМЫН НЭГДСЭН тайлан — зарим өдөр 2+ мөртэй (компаниуд тусдаа маягт илгээсэн). ') +
      tr('Тийм өдрийг нэгтгэ: компанийн талбарыг түүнийг бөглөсөн сүүлийн мөрөөс, өдрийн нийтийг тэдгээр мөрийн нийлбэрээр. ') +
      tr('Ажилтны тоог бүх мөрөөр НИЙЛҮҮЛЭХ нь БУРУУ (нэг ажилтан олон өдөр давтагдана). ') +
      tr('Тухайн өдрийн байдлыг асуувал СҮҮЛИЙН огноогоор шүүнэ; хандлага асуувал огноогоор эрэмбэлнэ. ') +
      tr('Гүйцэтгэгч тус бүрийн задаргаа нь дагаварласан талбаруудаар байна: ') +
      tr('`MNG_ajiltani_too_<SFX>` (монгол), `G_ajiltanii_too_<SFX>` (гадаад), ') +
      tr('`Niit_ajiltan_<SFX>` (нийт ажилтан), `Tehnik_<SFX>` (техник) — ') +
      'SFX ∈ HHDMGK, HBZIT, HBTIT, MSK, NBG, MK, P, MMSE, SC, OSNAAG, GUBB, CHHO. ' +
      tr('`Bagts_<SFX>` (багц) ЗӨВХӨН HHDMGK, HBZIT, HBTIT, MSK, NBG, MK, P-д бий. ') +
      tr('Техникийн ТӨРЛИЙН (цамхагт кран, экскаватор г.м.) задаргаа энэ маягтад БАЙХГҮЙ — ') +
      tr('краны талаар асуувал `Цамхагт_кран` давхаргаас уншина.'); },
  },

  {
    id: 'ds:usan_san',
    get title() { return tr('Усан сан'); },
    url: USAN_SAN.url,
    view: 'plan',
    get synonyms() { return lzSynonyms3(); },
  },

  {
    id: 'ds:boundary',
    get title() { return tr('Төлөвлөлтийн талбайн хил'); },
    url: BOUNDARY.plan.url,
    view: 'plan',
    get synonyms() { return lzSynonyms4(); },
    get note() { return tr('Төслийн нийт талбай = энэ давхаргын hec_area талбар (га) — геометрээс дахин тооцохгүй.'); },
  },

  /* ─────────── ЭМЗЭГ — зөвшөөрөл гартал хаалттай ─────────── */

  /* ds:cashflow (BUS_cashflow) 2026-08-13-нд, ds:invest (Хөрөнгө оруулалт өртөг
     /249) 2026-08-14-нд хасагдав — санхүүгийн ЦОРЫН ГАНЦ зөв эх нь доорх
     ds:cashflow2 (Cashflow_0909 /0) ба ds:ipc (HO_guitsetgel_arcgis_csv /196).
     INVEST өгөгдөл тодруулагдсаны дараа эргэн нэмнэ. */

  {
    id: 'ds:cashflow2',
    get title() { return tr('Санхүүжилт — гэрээ, захирамж, эх үүсвэр (дашбоардын эх)'); },
    url: CASHFLOW_NEW.url,
    oid: CASHFLOW_NEW.oid,
    baseWhere: CF_WORK_WHERE,
    view: 'pkgFin',
    alsoViews: ['finance'],
    sensitive: true,
    zoneField: CASHFLOW_NEW.fields.pkg2,
    get synonyms() { return lzSynonyms5(); },
    get fields() { return lzFieldsCashflow2(); },
    get warn() { return tr('⚠️ Хүснэгтэд АЖЛЫН мөр (нэг мөр = нэг ажил/гэрээ) ба САРЫН S-Curve мөр хамт байдаг. Агентын асуулгад зөвхөн ажлын мөр (`{0}`) АВТОМАТААР шүүгдэнэ — сарын мөрийг асуух боломжгүй, «сар тутмын төлөвлөсөн санхүүжилт» асуувал «Санхүүжилтийн дэлгэцээс харна уу» гэж хариул. ', CF_WORK_WHERE)
      + tr('⚠️ ТӨСЛИЙН НИЙТ дүн (төсөвт өртөг, захирамж, гэрээлсэн дүн) нь НИЙТ хүрээ: «Нийгмийн дэд бүтэц (Нийслэл төсөв)»-ийн мөрүүд ОРОХГҮЙ. Ангиллын баганаар (`bagts_tuvshin1` г.м.) `where`/`groupBy` хийж БОЛОХГҮЙ — тэд хүснэгтэд байхгүй. Бүх мөрийн шууд нийлбэр дэлгэцээс ӨНДӨР гарна — нийт дүнг `compute` → `finance_summary`-аас ав. ')
      + tr('⚠️ Төлбөрийн хүснэгттэй (`ds:ipc`) холбох ГЭРЭЭНИЙ КОД ЭНД БАЙХГҮЙ. Тэнд `{0}` («Багц-1») гэсэн өөрийн гэрээний код бий ч ЭНЭ хүснэгтэд тэр код ОГТ байхгүй — хоёрыг холбох цорын ганц зам нь БАГЦЫН талбар ({0} → {1}). Нэг багцад олон гэрээ байж болохыг санаж, гэрээ тутмын нэгтгэл гаргах гэж бүү оролд. ', HO_IPC.contractFields.pkg, CASHFLOW_NEW.fields.pkg2)
      + tr('⚠️ ХУВЬ, ӨССӨН (хуримтлагдсан) дүн, суутгалын томьёо, төлөх дүн, зөрүү — эдгээр багана БАЙХГҮЙ. Хэрэгтэй бол мөрүүдээ татаад ӨӨРӨӨ бод; байхгүй багана нэрлэвэл хүсэлт унана. ')
      + tr('⚠️ Огноо (`{0}`, `{1}`) нь epoch мс. ', CASHFLOW_NEW.fields.orderDate, CASHFLOW_NEW.fields.contractDate)
      + tr('Мөнгөн дүн ТӨГРӨГӨӨР; хариултад ХЭЗЭЭ Ч товчлохгүй — бүтнээр, мянгатын таслалтай бич.'); },
  },

  /**
   * ХӨРӨНГӨ ОРУУЛАЛТЫН ГҮЙЦЭТГЭЛ — гүйцэтгэгч компанид ОЛГОСОН санхүүжилтийн
   * ганц эх (`HO_guitsetgel_arcgis_csv /196`, 45 мөр, 36 багана).
   */
  {
    id: 'ds:ipc',
    get title() { return tr('Хөрөнгө оруулалтын гүйцэтгэл — гүйцэтгэгчид олгосон санхүүжилт'); },
    url: HO_IPC.url,
    oid: HO_IPC.oid,
    view: 'pkgFin',
    alsoViews: ['ipc', 'finance'],
    sensitive: true,
    zoneField: HO_IPC.contractFields.pkg,
    get synonyms() { return lzSynonyms6(); },
    get fields() { return lzFieldsIpc(); },
    get warn() { return lzWarn7(); },
  },

  /* ─────────── БАГЦЫН ГҮЙЦЭТГЭЛ · ТӨЛӨВЛӨГӨӨ ───────────
   */
  {
    id: 'ds:pkg_progress',
    get title() { return tr('Багцын гүйцэтгэл — төлөвлөгөө ба бодит'); },
    url: BAGTS_NEGTGEL.url,
    oid: BAGTS_NEGTGEL.oid,
    view: 'pkgProg',
    zoneField: BAGTS_NEGTGEL.fields.bagts,
    get synonyms() { return lzSynonyms8(); },
    fields: {
      get [BAGTS_NEGTGEL.fields.date]() { return tr('Бүртгэсэн огноо (epoch мс) — багц бүрийн СҮҮЛИЙН мөрийг үүгээр сонго'); },
      get [BAGTS_NEGTGEL.fields.bagts]() { return tr('Багцын нэр («Багц 3.1» гэх мэт)'); },
      get [BAGTS_NEGTGEL.fields.progress]() { return tr('Бодит гүйцэтгэл (%, 0–100)'); },
      get [BAGTS_NEGTGEL.fields.planned]() { return tr('Төлөвлөгөөт гүйцэтгэл (%, 0–100)'); },
      get [BAGTS_NEGTGEL.fields.volume]() { return tr('Бодит эзлэхүүн'); },
      get [BAGTS_NEGTGEL.fields.volumePlan]() { return tr('Төлөвлөгөөт эзлэхүүн'); },
    },
    get warn() { return tr('⚠️ Хүснэгт нь append-only: багц бүрд огноо тутам мөр НЭМЭГДДЭГ. Одоогийн байдлыг гаргахдаа багц бүрийн ХАМГИЙН СҮҮЛИЙН огноотой мөрийг ав — бүх мөрөөр дундаж авбал хуучин заалт хольж хазайна. ')
      + tr('⚠️ Хувь нь 0–100 (БУТАРХАЙ 0–1 БИШ) — ×100 хийхгүй. ')
      + tr('⚠️ Энд хадгалсан гүйцэтгэл нь батлалтын үеийн ЭНГИЙН дундаж — дэлгэцүүд багцын явцыг «Төсөл төлөвлөгөө биелэлт» (`ds:cashflow2`.`guitsetgel_huvi`, төсвөөр жигнэсэн) хүснэгтээс харуулдаг тул багцын ОДООГИЙН явцыг тэндээс ав. ')
      /* 2026-11-27 (аудит №41): тэмдэг урвуу байв (`бодит − төлөвлөгөө`, сөрөг = түрүүлсэн). `pkg_plan`-ийн `gap`-тай ИЖИЛ:
         төлөвлөгөө − бодит, эерэг = хоцорсон */
      + tr('⚠️ Хоцролтыг `{0} − {1}` (төлөвлөгөө − бодит) гэж бод; эерэг бол төлөвлөгөөнөөс ХОЦОРСОН, сөрөг бол ТҮРҮҮЛСЭН гэсэн үг.', BAGTS_NEGTGEL.fields.planned, BAGTS_NEGTGEL.fields.progress); },
  },


  /* ─────────── IoT МЭДРЭГЧ ───────────
   */
  ...SENSORS.map((sn): Dataset => {
    const synonyms = perLocale(() => [tr('мэдрэгч'), tr('сенсор'), tr('IoT'), sn.label]);
    const fields = perLocale(() => ({
      received_datetime: tr('Хэмжсэн хугацаа (ISO-8601, +08:00) — цуваа ба эрэмбэ ҮҮГЭЭР'),
      ingested_at: tr('ArcGIS руу АЧААЛСАН хугацаа — хэмжилтийн хугацаа БИШ, цуваанд хэрэглэхгүй'),
      ...Object.fromEntries(sn.metrics.map((m) => [
        m.field,
        /* 2026-11-27: хогийн савны талбарт ТҮҮХИЙ ЗАЙ (мм) хадгалагддаг — дүүрэлт % нь дэлгэцийн хөрвүүлэлт (`derive`) */
        m.field === WASTE_DISTANCE_FIELD
          ? tr('Мэдрэгчээс хогны гадаргуу хүртэлх ТҮҮХИЙ ЗАЙ, мм (дүүрэлтийн % БИШ) — зай БАГА = сав ДҮҮРЭН. Дүүрэлт % = ({0} − зай) ÷ {0} × 100, 0–100-д хумина (савны гүн {0} мм).', WASTE_BIN_DEPTH_MM)
          : `${m.label}${m.unit ? ` (${m.unit})` : ''} — ${m.note}`,
      ])),
    }));
    return {
      id: `ds:iot_${sn.key}`,
      get title() { return `IoT · ${sn.label}`; },
      url: sn.url,
      oid: 'objectid',
      view: 'iot' as const,
      get synonyms() { return synonyms(); },
      get fields() { return fields(); },
      get note() { return sn.note; },
      get warn() {
        return tr('⚠️ Задарсан утга мөр БҮРД БАЙХГҮЙ (Mononet-ийн decoder тогтворгүй) — асуулга бүрд `<талбар> IS NOT NULL` шүүлт ЗААВАЛ тавь, эс бөгөөс дундаж/тоолол хазайна. ')
          + tr('⚠️ Сүүлийн заалт нь ӨНӨӨДРИЙНХ байх албагүй: хэдэн хоногоор хоцорч болно. Хариултад заалтын ОГНООГ заавал дурд. ')
          + (sn.metrics.some((m) => m.derive)
            ? tr('⚠️ Түүхий талбар нь дэлгэцийн утгаас ӨӨР: «{0}» нь мм-ээр хэмжсэн ЗАЙ бөгөөс дүүрэлтийн хувь БИШ (дүүрэлт = ({1} − зай) / {1} × 100).', sn.metrics.find((m) => m.derive)?.field ?? '', WASTE_BIN_DEPTH_MM)
            : '')
          /* 2026-11-30 (аудит): «IoT мэдрэгч» дэлгэц мэдрэгчийн ГЭМТЛИЙН мөрийг (чийг 654.36, температур −1) хасдаг ч туслах
             түүхий мөрөөр дундаж / сүүлийн заалт бодож дэлгэцээс өөр тоо хэлдэг байв — дэлгэцийн мужийг шүүлт болгож өгнө */
          + ((conds) => (conds.length
            ? ' ' + tr('⚠️ МЭДРЭГЧИЙН ГЭМТЛИЙН мөрийг (боломжгүй утга) дэлгэц тооцдоггүй — тухайн талбарыг бодохдоо where-д ЗААВАЛ нэм: {0}.', conds.join('; '))
            : ''))(sn.metrics.map(iotFaultWhere).filter(Boolean));
      },
    };
  }),
];


/** Агентад НЭЭЛТТЭЙ өгөгдлийн эх сурвалжууд */
export const DATASETS: Dataset[] = ALL.filter((d) => SENSITIVE_ENABLED || !d.sensitive);

export const DATASET_BY_ID: Record<string, Dataset> = Object.fromEntries(
  DATASETS.map((d) => [d.id, d]),
);
