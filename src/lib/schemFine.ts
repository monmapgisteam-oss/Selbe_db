/**
 * ҮЙЛ АЖИЛЛАГААНЫ НАРИЙВЧИЛСАН СХЕМ — АЖИЛЛАГАА БҮР ӨӨРИЙН КАРТТАЙ.
 *
 * ЭНД 33 КАРТ: ажиллагаа бүр (зөвшөөрсөн · хүлээгдэж буй · татгалзсан ·
 * чөлөөлсөн · үлдсэн · тайлагнасан блок · тайлангүй блок · хяналтын 7 шат ·
 * шилжүүлсэн · төсөв · гэрээ · олголт …) тус тусдаа хайрцаг.
 */

import { t as tr } from '@/lib/i18nCore';
import type { ViewKey } from '@/lib/services';
import type { EdgeKind, Geo, SchemId } from '@/lib/schem';

/* ══════════════════ Топологи ══════════════════ */

export type FineId =
  | 'plan' | 'tezu' | 'zur'
  | 'zov' | 'zovOk' | 'zovWait' | 'zovNo'
  | 'son'
  | 'gaz' | 'gazOk' | 'gazLeft'
  | 'huv' | 'ajil'
  | 'ma' | 'bar' | 'barOk' | 'barNo'
  | 'ers' | 'hab' | 'habInc'
  | 'hyCo' | 'hyEng' | 'hyMgr' | 'hyPlan' | 'hyDir' | 'hyHead' | 'hyChief' | 'hyDone'
  | 'finBudget' | 'finContract' | 'finPaid'
  | 'ash' | 'tailan';

export type FineNode = {
  id: FineId;
  /**
   * Дэлгэрэнгүй самбар АЛЬ бүлгийнхийг нээх вэ.
   */
  group: SchemId;
  title: string;
  desc: string;
  view: ViewKey | null;
  icon: string;
  col: number;
  row: number;
};

export type FineEdge = { from: FineId; to: FineId; kind: EdgeKind; label?: string };

/**
 *   багана 0  төлөвлөх → ТЭЗҮ → ажлын зураг төсөл
 *   багана 1–2 нөхцөл бүрдүүлэх (зөвшөөрөл · сонгон шалгаруулалт · газар) ба тэдгээрийн ТӨЛӨВҮҮД
 *   багана 3–4 хуваарь (+ нэмэлт ажил) → барилга угсралт (+ материал)
 *   багана 5  барилгын үр дүн (блокийн ангилал · ХАБЭА · эрсдэл)
 *   багана 6  ГҮЙЦЭТГЭЛИЙН ХЯНАЛТЫН 7 ШАТ — цорын ганц жинхэнэ төлөвийн машин
 *   багана 7  батлагдсан ажил ба санхүү (төлбөрийн акт)
 *   багана 8  ашиглалтад оруулах → тайлан
 */
export const FINE_NODES: readonly FineNode[] = [
  {
    id: 'plan', group: 'tolovlolt', col: 0, row: 1, view: 'plan', icon: 'layers',
    get title() { return tr('Ерөнхий төлөвлөгөө'); },
    get desc() { return tr('Төслийн суурь тоо: нийт талбай, хүн ам, батлагдсан төсөвт өртөг'); },
  },
  {
    id: 'tezu', group: 'zurag', col: 0, row: 2, view: 'zuragTosol', icon: 'file',
    get title() { return tr('ТЭЗҮ'); },
    get desc() { return tr('Техник эдийн засгийн үндэслэл — «Зургийн бүртгэл»-ийн төлөвөөр явц бодогдоно'); },
  },
  {
    id: 'zur', group: 'zurag', col: 0, row: 3, view: 'zuragTosol', icon: 'file',
    get title() { return tr('Ажлын зураг төсөл'); },
    get desc() { return tr('Багц бүрийн ажлын зураг — явц нь «Зургийн бүртгэл»-ийн баримтын төлөвөөс'); },
  },

  /* ── Зөвшөөрөл ба түүний ТӨЛӨВҮҮД ── */
  {
    id: 'zov', group: 'zovshoorol', col: 1, row: 0, view: 'zovshoorol', icon: 'shield',
    get title() { return tr('Зөвшөөрөл авах'); },
    get desc() { return tr('Багц бүрд шаардагдах зөвшөөрлийн бүртгэл. «Бүрдэлт» нь зөвшөөрөгдсөн нь нийтэд эзлэх хувь'); },
  },
  {
    id: 'zovOk', group: 'zovshoorol', col: 2, row: 0, view: 'zovshoorol', icon: 'shield',
    get title() { return tr('Зөвшөөрсөн'); },
    get desc() { return tr('Эрх бүхий байгууллага «Зөвшөөрсөн» гэж шийдвэрлэсэн бичиг баримтын тоо'); },
  },
  {
    id: 'zovWait', group: 'zovshoorol', col: 2, row: 1, view: 'zovshoorol', icon: 'shield',
    get title() { return tr('Хүлээгдэж буй зөвшөөрөл'); },
    get desc() { return tr('Хүсэлт өгсөн ч шийдвэр гараагүй — гадны байгууллагад хүлээгдэж буй зөвшөөрөл'); },
  },
  {
    id: 'zovNo', group: 'zovshoorol', col: 1, row: 1, view: 'zovshoorol', icon: 'shield',
    get title() { return tr('Зөвшөөрөөгүй / танигдаагүй'); },
    get desc() { return tr('Зөвшөөрөөгүй, эсвэл төлөвийн утга нь толинд байхгүй тул баталгаажсан гэж үзэх боломжгүй'); },
  },

  {
    id: 'son', group: 'songon', col: 1, row: 2, view: 'songon', icon: 'briefcase',
    get title() { return tr('Захирамж · Сонгон шалгаруулалт'); },
    get desc() { return tr('Захирамжийн огноо, дугаараас гэрээ байгуулах хүртэл. Гэрээ байгуулсан бол 100%'); },
  },

  /* ── Газар чөлөөлөлт ба түүний ангилал ── */
  {
    id: 'gaz', group: 'gazar', col: 1, row: 4, view: 'gazar', icon: 'frame',
    get title() { return tr('Газар чөлөөлөх'); },
    get desc() { return tr('Барилга эхлүүлэхийн өмнөх нөхцөл: нэгж талбар бүрийн чөлөөлөлтийн төлөв'); },
  },
  {
    id: 'gazOk', group: 'gazar', col: 2, row: 4, view: 'gazar', icon: 'frame',
    get title() { return tr('Чөлөөлсөн талбар'); },
    get desc() { return tr('Эзэмшигчтэй тооцоо дууссан, барилга угсралт эхлэх боломжтой нэгж талбарууд'); },
  },
  {
    id: 'gazLeft', group: 'gazar', col: 1, row: 5, view: 'gazar', icon: 'frame',
    get title() { return tr('Үлдсэн талбар'); },
    get desc() { return tr('Хараахан чөлөөлөгдөөгүй нэгж талбар ба тэдгээрийн талбай — барилгыг хойшлуулж буй хүчин зүйл'); },
  },

  {
    id: 'huv', group: 'huvaari', col: 3, row: 2, view: 'huvaari', icon: 'calendar',
    get title() { return tr('Хуваарь төлөвлөх · батлах'); },
    get desc() { return tr('Гүйцэтгэгч блок бүрийн хуваарийг илгээж, батлагч батална. Карт дээр батлуулахаар хүлээгдэж буй хүсэлт'); },
  },
  {
    id: 'ajil', group: 'ajil', col: 3, row: 1, view: 'ajilBatlah', icon: 'plus',
    get title() { return tr('Нэмэлт ажил батлах'); },
    get desc() { return tr('Гэрээнд байгаагүй ажлын мөрийг хянаж батлах — батлагдсан мөр хуваарьт орно'); },
  },
  {
    id: 'ma', group: 'ma', col: 4, row: 0, view: 'ma', icon: 'listCheck',
    get title() { return tr('Материал баталгаажуулалт'); },
    get desc() { return tr('Материалын A/AN/R шийдвэр. Буцаасан (R) эсвэл шийдвэргүй материалтай ажил эхлэхгүй'); },
  },
  {
    id: 'bar', group: 'barilga', col: 4, row: 2, view: 'pkgProg', icon: 'building',
    get title() { return tr('Барилга угсралт'); },
    get desc() { return tr('Багц бүрийн «Барилга угсралт» үе шатны гүйцэтгэл — «Төсөл төлөвлөгөө биелэлт»-ийн «Багцын гүйцэтгэл»-ээс'); },
  },

  /* ── Барилгын үр дүн ── */
  {
    id: 'barOk', group: 'barilga', col: 5, row: 0, view: 'pkgProg', icon: 'building',
    get title() { return tr('Тайлагнасан блок'); },
    get desc() { return tr('Гүйцэтгэлийн хуудас нь бөглөгдсөн блокууд = нийт блок хасах тайлангүй блок'); },
  },
  {
    id: 'barNo', group: 'barilga', col: 5, row: 1, view: 'pkgProg', icon: 'building',
    get title() { return tr('Тайлангүй блок'); },
    get desc() { return tr('Гүйцэтгэл нь огт бөглөгдөөгүй блокууд. Багцын болон дундаж гүйцэтгэлд 0%-иар орно'); },
  },
  {
    id: 'ers', group: 'ersdel', col: 5, row: 3, view: 'ersdel', icon: 'waves',
    get title() { return tr('Эхлээгүй блок (<1%)'); },
    get desc() { return tr('Гүйцэтгэл нь 1%-иас доогуур (ажил бодитоор эхлээгүй) тайлагнасан блокууд — эрсдэлийн дохио'); },
  },
  {
    id: 'hab', group: 'habea', col: 5, row: 4, view: 'habea', icon: 'flame',
    get title() { return tr('Хүн хүч, техник'); },
    get desc() { return tr('ХАБЭА-гийн бүртгэлээр талбай дээр ажиллаж буй ажилтан ба техникийн тоо'); },
  },
  {
    id: 'habInc', group: 'habea', col: 5, row: 5, view: 'habea', icon: 'flame',
    get title() { return tr('Осол, зөрчил'); },
    get desc() { return tr('ХАБЭА-д бүртгэгдсэн осол ба аюулгүй байдлын зөрчлийн тоо'); },
  },

  /* ── ХЯНАЛТЫН 7 ШАТ (2026-10-23; урьд нь 6) — цорын ганц жинхэнэ төлөвийн машин; буцаалт НЭГ алхам ухарна ── */
  {
    id: 'hyCo', group: 'hyanalt', col: 6, row: 0, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Гүйцэтгэгч компани'); },
    get desc() { return tr('Гүйцэтгэлээ бөглөж хяналтад илгээх ЭХНИЙ шат. Буцаасан ажил энд эргэж ирнэ'); },
  },
  {
    id: 'hyEng', group: 'hyanalt', col: 6, row: 1, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Хяналтын инженер'); },
    get desc() { return tr('Талбай дээр шалгаж зөвшөөрөх эсвэл гүйцэтгэгч рүү буцаах ХОЁР дахь шат'); },
  },
  {
    id: 'hyMgr', group: 'hyanalt', col: 6, row: 2, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Багцын ахлах инженер'); },
    get desc() { return tr('Багцын хэмжээнд баталгаажуулах ГУРАВ дахь шат — буцаавал инженер рүү очно'); },
  },
  {
    id: 'hyPlan', group: 'hyanalt', col: 6, row: 3, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Төлөвлөлтийн инженер'); },
    get desc() { return tr('Дөрөв дэх шат — буцаавал багцын ахлах инженер рүү очно; дараа нь төлөвлөлтийн ахлах инженер батална'); },
  },
  {
    id: 'hyDir', group: 'hyanalt', col: 6, row: 4, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Төлөвлөлтийн ахлах инженер'); },
    get desc() { return tr('Тав дахь шат — буцаавал төлөвлөлтийн инженер рүү очно; дараа нь хэлтсийн, газрын дарга батална'); },
  },
  {
    id: 'hyHead', group: 'hyanalt', col: 6, row: 5, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Хэлтсийн дарга'); },
    get desc() { return tr('Зургаа дахь шат — буцаавал төлөвлөлтийн ахлах инженер рүү очно'); },
  },
  {
    id: 'hyChief', group: 'hyanalt', col: 6, row: 6, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Газрын дарга'); },
    get desc() { return tr('ЭЦСИЙН долоо дахь шат. Зөвшөөрсний дараа л ажил эх хүснэгтэд бүртгэгдэнэ'); },
  },
  {
    id: 'hyDone', group: 'hyanalt', col: 7, row: 0, view: 'guitsetgel', icon: 'pen',
    get title() { return tr('Шилжүүлсэн'); },
    get desc() { return tr('Долоон шатыг бүрэн давж баталгаажсан ажил — хяналтад хүлээгдэхээ больсон'); },
  },

  /* ── Санхүү — ХЭМЖҮҮР, дараалал БИШ ── */
  {
    id: 'finBudget', group: 'sankhuu', col: 7, row: 2, view: 'finance', icon: 'calc',
    get title() { return tr('Төсөвт өртөг'); },
    get desc() { return tr('Батлагдсан төсөв. Блокийн гүйцэтгэлийн жин ч мөн эндээс тооцогдоно'); },
  },
  {
    id: 'finContract', group: 'sankhuu', col: 7, row: 3, view: 'finance', icon: 'calc',
    get title() { return tr('Гэрээний дүн'); },
    get desc() { return tr('Гүйцэтгэгчидтэй байгуулсан гэрээнүүдийн нийлбэр ба төсөвт эзлэх хувь'); },
  },
  {
    id: 'finPaid', group: 'sankhuu', col: 7, row: 4, view: 'ipc', icon: 'coins',
    get title() { return tr('Төлбөрийн акт (IPC)'); },
    get desc() { return tr('Батлагдсан гүйцэтгэлээр олгосон санхүүжилт ба гэрээнд эзлэх хувь'); },
  },
  {
    id: 'ash', group: 'ashiglalt', col: 8, row: 3, view: 'ashiglalt', icon: 'stamp',
    get title() { return tr('Ашиглалтад оруулах'); },
    get desc() { return tr('Хүлээлгэн өгөх, зүгшрүүлэх үе шат — «Төсөл төлөвлөгөө биелэлт»-ийн явцаар'); },
  },

  {
    id: 'tailan', group: 'tailan', col: 8, row: 4, view: 'tailan', icon: 'chart',
    get title() { return tr('Тайлан'); },
    get desc() { return tr('Нэгтгэсэн үзүүлэлт. «Сүүлийн тайлангийн нас» нь мэдээлэл хэр шинэ болохыг хэлнэ'); },
  },
];

export const FINE_EDGES: readonly FineEdge[] = [
  { from: 'plan', to: 'tezu', kind: 'main' },
  { from: 'tezu', to: 'zur', kind: 'main' },
  { from: 'zur', to: 'zov', kind: 'main' },
  { from: 'zur', to: 'son', kind: 'main' },
  { from: 'zur', to: 'gaz', kind: 'main' },

  { from: 'zov', to: 'zovOk', kind: 'main' },
  { from: 'zov', to: 'zovWait', kind: 'feed' },
  { from: 'zov', to: 'zovNo', kind: 'feed' },

  { from: 'gaz', to: 'gazOk', kind: 'main' },
  { from: 'gaz', to: 'gazLeft', kind: 'feed' },

  /* Нийлэлт — ЗӨВШӨӨРСӨН, ГЭРЭЭ, ЧӨЛӨӨЛСӨН гурав бүрдсэн үед хуваарь утгатай */
  { from: 'zovOk', to: 'huv', kind: 'main' },
  { from: 'son', to: 'huv', kind: 'main' },
  { from: 'gazOk', to: 'huv', kind: 'main' },
  { from: 'son', to: 'ajil', kind: 'feed' },
  { from: 'ajil', to: 'huv', kind: 'feed' },
  { from: 'huv', to: 'bar', kind: 'main' },
  { from: 'huv', to: 'ma', kind: 'feed' },
  { from: 'ma', to: 'bar', kind: 'feed' },

  { from: 'bar', to: 'barOk', kind: 'main' },
  { from: 'bar', to: 'barNo', kind: 'feed' },
  { from: 'bar', to: 'ers', kind: 'feed' },
  { from: 'bar', to: 'hab', kind: 'feed' },
  { from: 'hab', to: 'habInc', kind: 'feed' },

  /* ── Хяналтын гинж — ЖИНХЭНЭ дараалал ── */
  { from: 'barOk', to: 'hyCo', kind: 'main' },
  { from: 'hyCo', to: 'hyEng', kind: 'main' },
  { from: 'hyEng', to: 'hyMgr', kind: 'main' },
  { from: 'hyMgr', to: 'hyPlan', kind: 'main' },
  { from: 'hyPlan', to: 'hyDir', kind: 'main' },
  { from: 'hyDir', to: 'hyHead', kind: 'main' },
  { from: 'hyHead', to: 'hyChief', kind: 'main' },
  { from: 'hyChief', to: 'hyDone', kind: 'main' },
  { from: 'hyEng', to: 'hyCo', kind: 'back', get label() { return tr('Буцаасан'); } },
  { from: 'hyMgr', to: 'hyEng', kind: 'back' },
  { from: 'hyPlan', to: 'hyMgr', kind: 'back' },
  { from: 'hyDir', to: 'hyPlan', kind: 'back' },
  { from: 'hyHead', to: 'hyDir', kind: 'back' },
  { from: 'hyChief', to: 'hyHead', kind: 'back' },

  /* ── Санхүү — БҮГД `feed`. Кодод төлөвийн машин байхгүй тул `main` болговол
     «гэрээ байгуулмагц олголт автоматаар явна» гэж уншигдана. ── */
  { from: 'plan', to: 'finBudget', kind: 'feed' },
  { from: 'finBudget', to: 'finContract', kind: 'feed' },
  { from: 'finContract', to: 'finPaid', kind: 'feed' },
  { from: 'hyDone', to: 'finPaid', kind: 'feed' },

  { from: 'finPaid', to: 'ash', kind: 'main' },
  { from: 'ash', to: 'tailan', kind: 'main' },
];

export const FINE_BY_ID: Record<FineId, FineNode> = Object.fromEntries(
  FINE_NODES.map((n) => [n.id, n]),
) as Record<FineId, FineNode>;

/**
 * БҮЛГИЙН ҮНДСЭН КАРТ — тухайн бүлгийн анхааруулга хаана буух вэ.
 *
 * Тиймээс анхааруулга бүр `Issue.at`-аар ЯГ өөрийн картаа заана; заагаагүй
 * (бүлэг бүхэлдээ хамаарах — жишээ нь «үйлчилгээ татагдсангүй») нь энэ үндсэн
 * картад буна.
 */
export const GROUP_ROOT: Record<SchemId, FineId> = {
  tolovlolt: 'plan',
  zurag: 'zur',
  zovshoorol: 'zov',
  songon: 'son',
  gazar: 'gaz',
  huvaari: 'huv',
  ajil: 'ajil',
  ma: 'ma',
  barilga: 'bar',
  /* Буцаалт нь ажлыг ГҮЙЦЭТГЭГЧ рүү эргүүлдэг тул хяналтын бүлгийн үндэс тэр */
  hyanalt: 'hyCo',
  habea: 'hab',
  ersdel: 'ers',
  sankhuu: 'finPaid',
  ashiglalt: 'ash',
  tailan: 'tailan',
};

export const GEO_FINE: Geo = { w: 196, h: 130, gapX: 40, gapY: 30, pad: 28 };

/**
 * Топологийн дараалал (`back` ирмэгийг үл тооно).
 */
export function fineOrder(): FineId[] {
  const indeg = new Map<FineId, number>(FINE_NODES.map((n) => [n.id, 0]));
  const next = new Map<FineId, FineId[]>(FINE_NODES.map((n) => [n.id, []]));
  for (const e of FINE_EDGES) {
    if (e.kind === 'back') continue;
    indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
    next.get(e.from)!.push(e.to);
  }
  const rank = (a: FineId, b: FineId) => {
    const x = FINE_BY_ID[a]; const y = FINE_BY_ID[b];
    return x.col - y.col || x.row - y.row;
  };
  const q = FINE_NODES.filter((n) => indeg.get(n.id) === 0).map((n) => n.id).sort(rank);
  const out: FineId[] = [];
  while (q.length) {
    const id = q.shift()!;
    out.push(id);
    for (const to of next.get(id)!) {
      const d = (indeg.get(to) ?? 0) - 1;
      indeg.set(to, d);
      if (d === 0) { q.push(to); q.sort(rank); }
    }
  }
  return out;
}
