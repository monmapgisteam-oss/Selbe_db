/**
 * IPC БАРИМТ — «Хүснэгт 7»-гийн PDF хуудас (pdfmake) (2026-09-29). Дуудагч — `ipcFlowPdf`.
 */
import type { T7Row } from '@/lib/ipcDoc';

/** Гарын үсэг зурах хүмүүс — хоосон бол цэгтэй зураас л */
export type IpcSigners = {
  approve: string;
  ceo: string;
  chiefAcc: string;
  hoSpec: string;
  pmoHead: string;
  pmoDept: string;
  pm: string;
  cDir: string;
  cAcc: string;
  cEng: string;
};

const CUSTOMER = '"Сэлбэ хорин минутын хот корпорац" ХХК';
const APPROVER = 'НИЙСЛЭЛИЙН ЗАСАГ ДАРГЫН ТАМГЫН ГАЗРЫН ХӨРӨНГӨ ОРУУЛАЛТЫН ХЭЛТСИЙН ДАРГА';

/* ── Тоо, огноо ── */
const f2 = (x: number | null) => (x == null || Math.abs(x) < 0.005 ? '-' : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const d = (ms: number | null) => (ms == null ? '-' : new Date(ms).toISOString().slice(0, 10).replace(/-/g, '.'));
const sig = (name: string) => (name.trim() ? `/${name.trim()}/` : '/................................/');

const TH = { bold: true, fontSize: 7, alignment: 'center' as const, fillColor: '#eeeeee' };
type Obj = Record<string, unknown>;
const cell = (text: string, o: Obj = {}): Obj => ({ text, fontSize: 7, ...o });
const numCell = (text: string, bold = false): Obj =>
  cell(text, { alignment: 'right', bold });

/* ── Толгой ── */
function approveBlock(signers: IpcSigners): Obj {
  return {
    stack: [
      { text: 'БАТЛАВ:', bold: true, fontSize: 8 },
      { columns: [
        { text: APPROVER, bold: true, fontSize: 8, width: 'auto' },
        { text: `  ......................  ${sig(signers.approve)}`, fontSize: 8, width: '*' },
      ] },
    ],
    margin: [0, 0, 0, 6],
  };
}

function infoLines(lines: [string, string][], right: string[]): Obj {
  return {
    columns: [
      { width: '*', stack: lines.map(([k, v], i) => ({ text: [{ text: `${i + 1}. ${k}: ` }, { text: v, bold: true }], fontSize: 8, margin: [0, 1, 0, 1] })) },
      { width: 'auto', stack: right.map((t, i) => ({ text: t, fontSize: 8, bold: i > 0, alignment: 'right' })) },
    ],
    margin: [0, 0, 0, 6],
  };
}

/* ══════════════ 1. Хүснэгт 7 ══════════════ */
/**
 * «Хүснэгт 7»-гийн хуудас — IPC баримтын хүснэгтийн (`Guitsetgel_talbe/238`) мөр (2026-11-23).
 */
export type T7Page = {
  t7: readonly T7Row[];
  annual: number | null;
  project: string;
  contractNo: string;
  contractor: string;
  /** Огноо (мс) */
  at: number | null;
  signers: IpcSigners;
};

export function t7Page(pg: T7Page): Obj[] {
  const s = pg.signers;
  const body: Obj[][] = [[
    cell('Зардлын нэр төрөл', TH), cell('Гэрээний дүн', TH), cell('Тухайн онд батлагдсан санхүүжилт', TH),
    cell('Нийт гүйцэтгэл', TH), cell('Нийт санхүүжилт', TH), cell('Өмнөх санхүүжилт', TH),
    cell('Одоо санхүүжих', TH), cell('Үлдэгдэл санхүүжилт', TH),
  ]];
  pg.t7.forEach((r: T7Row, i) => {
    body.push([
      cell(r.label, { bold: r.bold, alignment: r.bold ? 'center' : 'left' }),
      numCell(f2(r.contract), r.bold),
      /* «Тухайн онд батлагдсан» — нэг нүд бүх мөрөөр (скан баримтынхаар) */
      i === 0
        ? ({ ...cell(f2(pg.annual), { alignment: 'center', bold: true }), rowSpan: pg.t7.length })
        : ({}),
      numCell(f2(r.perf), r.bold),
      numCell(f2(r.fin), r.bold),
      numCell(f2(r.prev), r.bold),
      numCell(f2(r.now), r.bold),
      numCell(f2(r.remain), r.bold),
    ]);
  });
  const signer = (role: string, name: string) => ({ columns: [
    { text: role, fontSize: 8, width: 190 },
    { text: `......................  ${sig(name)}`, fontSize: 8, width: '*' },
  ], margin: [0, 5, 0, 0] });
  return [
    { text: 'Хүснэгт 7', alignment: 'right', fontSize: 8 },
    approveBlock(s),
    { text: 'УЛСЫН ТӨСВИЙН ХӨРӨНГӨ ОРУУЛАЛТААС САНХҮҮЖҮҮЛЭХ БАРИЛГА УГСРАЛТЫН АЖЛЫН САНХҮҮЖИЛТИЙН ХҮСНЭГТ', bold: true, fontSize: 10, alignment: 'center', margin: [0, 2, 0, 8] },
    infoLines(
      [['Төсөл арга хэмжээний нэр', pg.project || '-'], ['Гэрээний дугаар', pg.contractNo || '-'], ['Огноо', d(pg.at)]],
      ['Гүйцэтгэгч', pg.contractor || '-'],
    ),
    { table: { headerRows: 1, widths: [150, '*', 80, '*', '*', '*', '*', '*'], body }, layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5 } },
    { unbreakable: true, stack: [
      { text: 'Боловсруулсан:', fontSize: 8, margin: [0, 10, 0, 0] },
      { text: 'Захиалагчийг төлөөлж:', fontSize: 8, margin: [0, 4, 0, 0] },
      { text: CUSTOMER, fontSize: 8, margin: [12, 0, 0, 0] },
      { stack: [signer('Гүйцэтгэх захирал:', s.ceo), signer('Ерөнхий нягтлан бодогч:', s.chiefAcc)], margin: [160, 0, 0, 0] },
      { text: 'НЗДТГазар Санхүү, хөрөнгө оруулалтын газрын', fontSize: 8, margin: [0, 8, 0, 0] },
      { stack: [signer('Хөрөнгө оруулалтын хэлтсийн мэргэжилтэн', s.hoSpec)], margin: [160, 0, 0, 0] },
    ] },
  ];
}
