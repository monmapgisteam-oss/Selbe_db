/**
 * ГҮЙЦЭТГЭЛЭЭС IPC ҮҮСГЭХ ЛОГИКИЙН ШАЛГУУР — цэвэр функц, сүлжээгүй.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/ipcAuto.check.mjs
 *
 * Хамгаалж буй БОДИТ алдаанууд:
 *   1. НЭГ АГШИНД ОЛОН МӨР ҮҮСЭХ. Ижил өдрийн бөглөлт дахин батлагдвал
 *      (буцаагдаад дахин илгээгдсэн) хоёр дахь мөр үүсгэвэл тэр агшны
 *      гүйцэтгэл ХОЁР ДАХИН тоологдоно. Нэг багц · нэг агшин = НЭГ мөр.
 *   2. ГАРААР ОРУУЛСАН МӨРИЙГ ДАРЖ БИЧИХ. Санхүүгийн газрын бодит
 *      гүйлгээний баримтыг автомат бичилт УСТГАХ ЁСГҮЙ.
 *   3. `dun`-Д БИЧИХ. Обьёмоос бодсон дүнг «олгосон» гэж бичвэл хийгдээгүй
 *      төлбөр нийлбэрт орж, `sumPaid()` ХУДАЛ болно.
 *   4. ХООСОН БӨГЛӨЛТӨӨС МӨР ҮҮСЭХ. «Энэ агшинд гүйцэтгэл 0» гэсэн худал
 *      бичлэг үлдэнэ (`null ≠ 0`).
 *   5. ДИАПАЗОН БАГЦ буруу эзэнд наалдах («Багц-1-4» → «БАГЦ14»).
 *   6. ЗӨРҮҮГ 0 БОЛГОХ. `dun` хараахан бичигдээгүй үед зөрүү `null` байх
 *      ёстой — `0` нь «таарсан» гэсэн ХУДАЛ мэдэгдэл.
 *   7. `geree_kod` ХООСОН ҮЛДЭХ (2026-09-10-нд АМЬДААР ГАРСАН). Кодгүй
 *      мөрийг `groupHo` нь КОДГҮЙ гэрээ (ХО-0045)-тэй нэг бүлэгт оруулж,
 *      Багц 3.3-ын гүйцэтгэл ӨӨР багцын картад харагдав; тэр гэрээ 1
 *      төлбөрөөс 8 болов.
 */
import assert from 'node:assert/strict';
import {
  dayOf, isAuto, autoDay, autoId, findAutoRow,
  autoInsert, autoUpdate, planAuto, AUTO_PREFIX, contractFor, pickContract,
  sheetsVerdict,
} from './ipcAuto.ts';
import { LINK_FIELDS } from './ipcLink.ts';
import { HO_IPC, pkgKeyOf } from './services.ts';

const C = HO_IPC.contractFields;
const P = HO_IPC.payFields;

/* ══ 1. dayOf ══ */
{
  assert.equal(dayOf('2026-09-09'), '2026-09-09');
  assert.equal(dayOf('2026-09-09T10:00:00Z'), '2026-09-09', 'цаг таслагдана');
  assert.equal(dayOf('2026-09'), null, '⚠️ бүтэн огноо шаардана');
  assert.equal(dayOf('хог'), null);
  assert.equal(dayOf(''), null);
}

/* ══ 2. autoId · isAuto · autoDay ══ */
{
  const id = autoId('БАГЦ33', '2026-09-09');
  assert.equal(id, `${AUTO_PREFIX}БАГЦ33|2026-09-09`);
  assert.equal(isAuto({ [P.id]: id }), true);
  assert.equal(autoDay({ [P.id]: id }), '2026-09-09');

  assert.equal(isAuto({ [P.id]: 'ХО-0001' }), false, '⚠️ гараар оруулсан мөр');
  assert.equal(isAuto({}), false, 'ID-гүй мөр');
  assert.equal(autoDay({ [P.id]: 'ХО-0001' }), null);
}

/* ══ 3. findAutoRow — №2 ба №5 ══ */
{
  const rows = [
    { [P.id]: 'ХО-0015', [C.pkg]: 'Багц-3.3' },                          // гараар
    { [P.id]: autoId('БАГЦ33', '2026-09-03'), [C.pkg]: 'Багц-3.3' },     // өөр агшин
    { [P.id]: autoId('БАГЦ33', '2026-09-09'), [C.pkg]: 'Багц-3.3' },     // ЭНЭ
    { [P.id]: autoId('БАГЦ2', '2026-09-09'), [C.pkg]: 'Багц-2' },        // өөр багц
  ];
  const hit = findAutoRow(rows, 'БАГЦ33', '2026-09-09');
  assert.equal(hit[P.id], autoId('БАГЦ33', '2026-09-09'), 'зөв мөр олдов');

  const other = findAutoRow(rows, 'БАГЦ33', '2026-09-03');
  assert.equal(other[P.id], autoId('БАГЦ33', '2026-09-03'),
    '⚠️ ижил сарын өөр агшин тусдаа мөр');

  assert.equal(findAutoRow(rows, 'БАГЦ33', '2026-09-30'), null, 'байхгүй агшин');
  assert.equal(findAutoRow(rows, '', '2026-09-09'), null, 'багцгүй');
  const manual = [{ [P.id]: 'ХО-0015', [C.pkg]: 'Багц-3.3' }];
  assert.equal(findAutoRow(manual, 'БАГЦ33', '2026-09-09'), null,
    '⚠️ гараар оруулсан мөрийг ОЛОХГҮЙ — дарж бичихгүй');
}

/* ══ 4. autoInsert — №3 `dun`-д БИЧИХГҮЙ ══ */
{
  const a = autoInsert({ pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 1234, une: 9.5e9 });
  assert.equal(a[C.pkg], 'Багц-3.3');
  assert.equal(a[P.id], autoId('БАГЦ33', '2026-09-09'));
  assert.equal(a[P.kind], HO_IPC.kinds.work, 'төрөл = Гүйцэтгэл');
  assert.equal(a[P.year], 2026);
  assert.equal(a[LINK_FIELDS.obyem], 1234);
  assert.equal(a[LINK_FIELDS.une], 9.5e9);

  assert.equal(a[P.payDate], '2026-09-09', '⚠️ огноо ЗААВАЛ бичигдэнэ');
  assert.equal(typeof a[P.payDate], 'string', '⚠️ epoch тоо БИШ, мөр');

  assert.ok(!(P.amount in a), '⚠️ `dun`-д БИЧИХГҮЙ — олгосон гэж худлаа тоологдоно');
  assert.ok(!(P.ipcNo in a), '⚠️ IPC дугаар ОРОХГҮЙ — санхүү нөхнө');
  assert.ok(!(C.order1No in a), '⚠️ захирамж ОРОХГҮЙ');
  assert.ok(!(C.contractTotal in a), '⚠️ гэрээний төсөв ОРОХГҮЙ');

  assert.equal(a[LINK_FIELDS.zoruu], null, '⚠️ 0 БИШ');
}

/* ══ 5. autoUpdate — зөрүү бодогдоно ══ */
{
  const cur = { [HO_IPC.oid]: 77, [P.amount]: 10e9, [P.id]: autoId('БАГЦ33', '2026-09-09') };
  const u = autoUpdate(cur, { pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 500, une: 9e9 });
  assert.equal(u[HO_IPC.oid], 77, 'OID түлхүүр');
  assert.equal(u[LINK_FIELDS.obyem], 500);
  assert.equal(u[LINK_FIELDS.une], 9e9);
  assert.equal(u[LINK_FIELDS.zoruu], 1e9, '10 − 9 = 1 тэрбум илүү олгосон');

  assert.ok(!(C.pkg in u), '⚠️ багц дахин бичигдэхгүй');
  assert.ok(!(P.id in u), '⚠️ ID дахин бичигдэхгүй');
  assert.ok(!(P.amount in u), '⚠️ `dun` дахин бичигдэхгүй');

  const noDun = autoUpdate({ [HO_IPC.oid]: 78 }, {
    pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 500, une: 9e9,
  });
  assert.equal(noDun[LINK_FIELDS.zoruu], null, '⚠️ 0 БИШ — төлөгдөөгүй');
  /* Мөнгөн дүн хэмжигдээгүй бол ч `null` */
  const noUne = autoUpdate({ [HO_IPC.oid]: 79, [P.amount]: 10e9 }, {
    pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 500, une: null,
  });
  assert.equal(noUne[LINK_FIELDS.zoruu], null, '⚠️ нэгж өртөггүй → зөрүүгүй');
  /* 2026-12-09 (08.22): шинэ урсгал — AUTO мөрд `dun` алга, олгосон нь `PAY|…` мөрүүдээс (AUTO өдөр хүртэл) */
  const K = 'Багц-3.3';
  const auto1 = { [HO_IPC.oid]: 80, [P.id]: autoId('БАГЦ33', '2026-09-01'), [C.code]: K, [P.kind]: HO_IPC.kinds.work, [P.payDate]: '2026-09-01', [LINK_FIELDS.une]: 4e9 };
  const auto2 = { [HO_IPC.oid]: 81, [P.id]: autoId('БАГЦ33', '2026-09-20'), [C.code]: K, [P.kind]: HO_IPC.kinds.work, [P.payDate]: '2026-09-20' };
  const pays = [
    { [P.id]: `PAY|${K}|1`, [C.code]: K, [P.kind]: HO_IPC.kinds.work, [P.ipcNo]: 1, [P.amount]: 3e9, [P.payDate]: '2026-09-10' },
    { [P.id]: `PAY|${K}|2`, [C.code]: K, [P.kind]: HO_IPC.kinds.work, [P.ipcNo]: 2, [P.amount]: 5e9, [P.payDate]: '2026-10-05' },
    { [P.id]: 'PAY|Багц-4.1|1', [C.code]: 'Багц-4.1', [P.kind]: HO_IPC.kinds.work, [P.ipcNo]: 1, [P.amount]: 9e9, [P.payDate]: '2026-09-02' },
    { [P.id]: `PAY|${K}|A`, [C.code]: K, [P.kind]: HO_IPC.kinds.advance, [P.amount]: 7e9, [P.payDate]: '2026-08-01' },
  ];
  const all = [auto1, auto2, ...pays];
  assert.equal(autoUpdate(auto1, { pkg: K, code: K, day: '2026-09-01', obyem: 1, une: 4e9 }, all)[LINK_FIELDS.zoruu], null, '9-01 хүртэл төлбөр алга → null (0 биш)');
  assert.equal(autoUpdate(auto2, { pkg: K, code: K, day: '2026-09-20', obyem: 1, une: 2e9 }, all)[LINK_FIELDS.zoruu], 3e9 - 6e9, 'олгосон 3 (9-10) − хуримтлал 4 + 2 = −3 тэрбум; 10-05, өөр гэрээ, урьдчилгаа орохгүй');
}

/* ══ 6. planAuto — №1 агшинд НЭГ мөр ══ */
{
  const a = { pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 500, une: 9e9 };

  /* Байхгүй бол НЭМНЭ */
  assert.equal(planAuto([], a).op, 'insert');

  const rows = [{
    [HO_IPC.oid]: 77, [P.id]: autoId('БАГЦ33', '2026-09-09'), [C.pkg]: 'Багц-3.3',
  }];
  const p = planAuto(rows, a);
  assert.equal(p.op, 'update', '⚠️ INSERT БИШ — агшинд НЭГ мөр');
  assert.equal(p.attrs[HO_IPC.oid], 77);

  const next = planAuto(rows, { ...a, day: '2026-09-10' });
  assert.equal(next.op, 'insert', '⚠️ ижил сарын шинэ агшин → ШИНЭ мөр');
  assert.equal(next.attrs[P.id], autoId('БАГЦ33', '2026-09-10'));

  const manual = [{ [P.id]: 'ХО-0015', [C.pkg]: 'Багц-3.3', [P.ipcNo]: 1 }];
  assert.equal(planAuto(manual, a).op, 'insert',
    '⚠️ гараар оруулсныг дарахгүй, тусдаа автомат мөр');
}

/* ══ 6b. №7 — ГЭРЭЭНИЙ КОД (2026-09-10-ний бодит алдаа) ══ */
{
  /* `geree_kod` шинэ мөрд ЗААВАЛ бичигдэнэ */
  const ins = autoInsert({
    pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09', obyem: 1, une: 1,
  });
  assert.equal(ins[C.code], 'Багц-3.3', '⚠️ код БАЙХГҮЙ бол буруу бүлэгт очно');

  const noCode = planAuto([], {
    pkg: 'Багц-3.3', code: '', day: '2026-09-09', obyem: 1, une: 1,
  });
  assert.equal(noCode.op, 'skip');
  assert.equal(noCode.why, 'no-code', '⚠️ кодгүй мөр ҮҮСГЭХГҮЙ');
  /* 2026-11-06: гэрээгүй блокгүй багцыг хувиар л бөглөсөн — бичих дүнгүй тул алдаа биш, бүртгэл хүлээгдэж үлдэхгүй */
  assert.equal(planAuto([], { pkg: 'Багц-3.3', code: '', day: '2026-09-09', obyem: null, une: null }).why, 'no-data');

  /* contractFor(…).code — БАЙГАА мөрөөс код олно */
  const rows = [
    { [P.id]: 'ХО-0015', [C.pkg]: 'Багц-3.3', [C.code]: 'Багц-3.3' },
    { [P.id]: 'ХО-0045', [C.pkg]: '', [C.code]: '' },
  ];
  assert.equal(contractFor(rows, 'БАГЦ33').code, 'Багц-3.3');
  assert.equal(contractFor(rows, 'БАГЦ99').code, '', 'олдохгүй бол хоосон');
  assert.equal(contractFor(rows, '').code, '', 'багцгүй');

  const empty = [{ [P.id]: 'ХО-0045', [C.pkg]: 'Багц-9', [C.code]: '' }];
  assert.equal(contractFor(empty, pkgKeyOf('Багц-9')).code, '',
    '⚠️ кодгүй мөрөөс код авахгүй');

  const autoOnly = [{
    [P.id]: autoId('БАГЦ33', '2026-09-01'), [C.pkg]: 'Багц-3.3', [C.code]: 'БУРУУ',
  }];
  assert.equal(contractFor(autoOnly, 'БАГЦ33').code, '',
    '⚠️ автомат мөрөөс код авбал алдаа мөнхөрнө');

  const multi = [
    { [P.id]: 'ХО-0001', [C.pkg]: 'Багц-7', [C.code]: 'Багц-7 ЗТ', [C.workType]: 'ТЭЗҮ,Судалгаа', [P.kind]: 'Гүйцэтгэл' },
    { [P.id]: 'ХО-0002', [C.pkg]: 'Багц-7', [C.code]: 'Багц-7', [C.workType]: 'Барилга угсралт', [P.kind]: 'Урьдчилгаа төлбөр' },
  ];
  assert.deepEqual(contractFor(multi, 'БАГЦ7'), { code: 'Багц-7', warn: null }, 'барилга угсралт давамгайлна');
  assert.equal(contractFor(multi, 'БАГЦ7').code, 'Багц-7');
  const two = [
    { [P.id]: 'ХО-0003', [C.pkg]: 'Багц-5', [C.code]: 'Багц-5Б', [C.workType]: 'Барилга угсралт', [P.kind]: 'Урьдчилгаа төлбөр' },
    { [P.id]: 'ХО-0004', [C.pkg]: 'Багц-5', [C.code]: 'Багц-5А', [C.workType]: 'Барилга угсралт', [P.kind]: 'Гүйцэтгэл' },
  ];
  assert.deepEqual(contractFor(two, 'БАГЦ5'), { code: 'Багц-5А', warn: null }, '«Гүйцэтгэл» төлбөртэй нь');
  const tie = [
    { [P.id]: 'ХО-0005', [C.pkg]: 'Багц-6', [C.code]: 'Багц-6Б', [C.workType]: 'Барилга угсралт' },
    { [P.id]: 'ХО-0006', [C.pkg]: 'Багц-6', [C.code]: 'Багц-6А', [C.workType]: 'Барилга угсралт' },
  ];
  const t = contractFor(tie, 'БАГЦ6');
  assert.equal(t.code, 'Багц-6А', 'тодорхой (кодын эрэмбэ), мөрийн дарааллаас үл хамаарна');
  assert.equal(contractFor([...tie].reverse(), 'БАГЦ6').code, 'Багц-6А');
  assert.ok(t.warn && t.warn.includes('Багц-6А') && t.warn.includes('Багц-6Б'), `анхааруулга: ${t.warn}`);
  assert.deepEqual(pickContract([], 'X'), { pick: null, warn: null });
  /* 2026-11-23: гүйцэтгэлийн автомат мөр зургийн (ТЭЗҮ) гэрээнд ХЭЗЭЭ Ч холбогдохгүй — багцад зургийн гэрээ л байсан ч */
  assert.deepEqual(pickContract([{ code: 'Багц 5.3 · Ажлын зураг төсөл · oid:9', workType: 'ТЭЗҮ,Судалгаа', hasWork: false }], 'Багц 5.3'), { pick: null, warn: null });
  assert.equal(pickContract([{ code: 'З', workType: 'ТЭЗҮ,Судалгаа', hasWork: false }, { code: 'Б', workType: 'Барилга угсралт', hasWork: false }], 'X').pick.code, 'Б');
}

/* ══ 7. planAuto — алгасах тохиолдлууд ══ */
{
  const base = { pkg: 'Багц-3.3', code: 'Багц-3.3', day: '2026-09-09' };
  const s = planAuto([], { ...base, obyem: null, une: null });
  assert.equal(s.op, 'skip');
  assert.equal(s.why, 'no-data', '⚠️ хоосон бөглөлтөөс мөр үүсэхгүй');

  assert.equal(planAuto([], { ...base, obyem: 0, une: 0 }).op, 'insert',
    '⚠️ жинхэнэ тэг гүйцэтгэл БИЧИГДЭНЭ');
  /* Аль нэг нь хэмжигдсэн байхад ч бичигдэнэ */
  assert.equal(planAuto([], { ...base, obyem: 500, une: null }).op, 'insert');

  const r = planAuto([], { pkg: 'Багц-1-4', code: 'Багц-1-4', day: '2026-09-09', obyem: 1, une: 1 });
  assert.equal(r.op, 'skip');
  assert.equal(r.why, 'no-pkg', '⚠️ диапазон багц буруу эзэнд наалдахгүй');

  assert.equal(planAuto([], { ...base, day: '2026-09', obyem: 1, une: 1 }).why, 'bad-day',
    '⚠️ сар дангаараа хүрэхгүй — бүтэн огноо шаардана');
  assert.equal(planAuto([], { ...base, day: '2026', obyem: 1, une: 1 }).why, 'bad-day');
  assert.equal(planAuto([], { ...base, day: '', obyem: 1, une: 1 }).why, 'bad-day');
}

/* ══ 8. ЗӨРҮҮ = ХУРИМТЛАЛ − une (2026-09-25-ны аудит, Багц 3.3 IPC-5) ══
   Урьд нь `dun − une` (6.32 − 34.77 = −28.45 тэрбум) гардаг байв. Гараар
   оруулсан 4 ажлын IPC + AUTO мөрийн `dun` = 34.77 тэрбум → зөрүү ≈ 0.
   Урьдчилгаа ба ӨӨР гэрээний мөр хуримтлалд ОРОХГҮЙ. */
{
  const bn = 1e9;
  const code = 'Багц-3.3';
  const work = (no, dun) => ({
    [P.id]: `ХО-00${no}`, [C.pkg]: code, [C.code]: code,
    [P.kind]: HO_IPC.kinds.work, [P.ipcNo]: no, [P.amount]: dun * bn,
  });
  const rows = [
    work(1, 6.85), work(2, 10.02), work(3, 5.71), work(4, 5.87),
    { [P.id]: 'ХО-0099', [C.pkg]: code, [C.code]: code, [P.kind]: HO_IPC.kinds.advance, [P.amount]: 3 * bn },
    { [P.id]: 'ХО-0100', [C.pkg]: 'Багц-4.1', [C.code]: 'Багц-4.1', [P.kind]: HO_IPC.kinds.work, [P.ipcNo]: 1, [P.amount]: 9 * bn },
    {
      [HO_IPC.oid]: 501, [P.id]: autoId('БАГЦ33', '2026-09-09'), [C.pkg]: code, [C.code]: code,
      [P.kind]: HO_IPC.kinds.work, [P.amount]: 6.32 * bn,
    },
  ];
  const p = planAuto(rows, { pkg: code, code, day: '2026-09-09', obyem: 1, une: 34.77 * bn });
  assert.equal(p.op, 'update');
  const z = p.attrs[LINK_FIELDS.zoruu];
  assert.ok(typeof z === 'number' && Math.abs(z) < 1e3,
    `⚠️ зөрүү ≈ 0 байх ёстой (хуримтлал − une), гарсан: ${z}`);
}

/* ── 2026-10-09 (F6 · F2 · R6): AUTO гэрээ тогтвортой · warn дамжина · блокгүй багц · finally ── */
{
  const { autoContractFor } = await import('./ipcAuto.ts');
  const two = [
    { [P.id]: 'ХО-0003', [C.pkg]: 'Багц-5', [C.code]: 'Багц-5Б', [C.workType]: 'Барилга угсралт', [P.kind]: 'Урьдчилгаа төлбөр' },
    { [P.id]: 'ХО-0004', [C.pkg]: 'Багц-5', [C.code]: 'Багц-5А', [C.workType]: 'Барилга угсралт', [P.kind]: 'Гүйцэтгэл' },
  ];
  assert.deepEqual(autoContractFor(two, 'БАГЦ5'), { code: 'Багц-5А', warn: null }, 'AUTO мөргүй — contractFor');
  /* өмнөх AUTO мөрүүд «Багц-5Б»-д — түүх хуваагдахгүй, тэндээ үргэлжилнэ, анхааруулгатай */
  const withAuto = [...two,
    { [P.id]: autoId('БАГЦ5', '2026-09-01'), [C.pkg]: 'Багц-5', [C.code]: 'Багц-5А' },
    { [P.id]: autoId('БАГЦ5', '2026-09-20'), [C.pkg]: 'Багц-5', [C.code]: 'Багц-5Б' },
  ];
  const a = autoContractFor(withAuto, 'БАГЦ5');
  assert.equal(a.code, 'Багц-5Б', 'хамгийн сүүлийн AUTO мөрийн гэрээ');
  assert.ok(a.warn && a.warn.includes('Багц-5Б'), 'гэрээ сонголт зөрсөн — анхааруулга');
  /* AUTO мөрийн код ГАРААР оруулсан гэрээнд байхгүй (буруу) бол хэрэглэхгүй */
  const stale = [...two, { [P.id]: autoId('БАГЦ5', '2026-09-20'), [C.pkg]: 'Багц-5', [C.code]: 'БУРУУ' }];
  assert.equal(autoContractFor(stale, 'БАГЦ5').code, 'Багц-5А', 'гэрээгүй AUTO код — үл тооно');
  /* олон гэрээний warn ДАМЖИНА */
  const tie = [
    { [P.id]: 'ХО-0005', [C.pkg]: 'Багц-6', [C.code]: 'Багц-6Б', [C.workType]: 'Барилга угсралт' },
    { [P.id]: 'ХО-0006', [C.pkg]: 'Багц-6', [C.code]: 'Багц-6А', [C.workType]: 'Барилга угсралт' },
  ];
  assert.ok(autoContractFor(tie, 'БАГЦ6').warn, 'warn хаягдахгүй');

  const { readFileSync } = await import('node:fs');
  const W = readFileSync('src/lib/ipcAutoWrite.ts', 'utf8');
  assert.ok(W.includes("const { code: c, warn: cw } = autoContractFor(rows, pkgKeyOf(bagts));") && !W.includes('contractCodeOf('), 'syncIpcFromFill warn-ийг хаяхгүй (F6)');
  assert.ok(!W.includes('isBlocklessBagts'), '2026-11-04: блокгүй багц ч обьём × нэгж үнээр бодогдоно');
  /* 2026-11-04: IPC-д орсон мөрийг шинэчлэхгүй, ижил өдөр шинэ мөр; олон багцтай гэрээг олно */
  {
    const m = await import('./ipcAuto.ts');
    const a = { pkg: 'Багц 2', day: '2026-10-11', code: 'Багц-2', obyem: 1, une: 2 };
    const base = { [P.id]: 'AUTO|БАГЦ2|2026-10-11', [C.pkg]: 'Багц 2', [C.code]: 'Багц-2' };
    assert.equal(m.planAuto([base], a).op, 'update', 'төлөвгүй мөр шинэчлэгдэнэ');
    assert.equal(m.planAuto([{ ...base, ipc_tuluv: 'Гүйцэтгэл' }], a).op, 'update', '«Гүйцэтгэл» мөр шинэчлэгдэнэ');
    const locked = m.planAuto([{ ...base, ipc_tuluv: 'IPC үүссэн' }], a);
    assert.equal(locked.op, 'insert', 'IPC-д орсон мөр шинэчлэгдэхгүй');
    assert.equal(locked.attrs[P.id], 'AUTO|БАГЦ2|2026-10-11|2', 'давтагдашгүй ID');
    assert.equal(locked.attrs.ipc_tuluv, 'Гүйцэтгэл');
    /* 2026-11-05: өдрийн бүх ажил 2, 5 — түгжигдсэн мөрд 0.4, 1 орсон → шинэ мөр зөвхөн үлдэгдэл 0.6, 1 */
    const day2 = m.planAuto([{ ...base, ipc_tuluv: 'Олгосон', guits_une: 1, guits_obyem: 0.4 }], a);
    assert.equal(day2.op, 'insert');
    assert.equal(day2.attrs.guits_une, 1, 'ижил өдрийн IPC-д орсон дүн хасагдана');
    assert.ok(Math.abs(day2.attrs.guits_obyem - 0.6) < 1e-9);
    const two = m.planAuto([
      { ...base, ipc_tuluv: 'Олгосон', guits_une: 1, guits_obyem: 0.4 },
      { ...base, [P.id]: 'AUTO|БАГЦ2|2026-10-11|2', ipc_tuluv: 'IPC үүссэн', guits_une: 0.5, guits_obyem: 0.1 },
    ], a);
    assert.equal(two.attrs[P.id], 'AUTO|БАГЦ2|2026-10-11|3');
    assert.ok(Math.abs(two.attrs.guits_une - 0.5) < 1e-9, 'хоёр түгжигдсэн мөрийн нийлбэр хасагдана');
    /* Жааз өдрийн нийт ажлыг хадгалдаг — IPC-д орсон дүнг хасаж зөвхөн нэмэгдсэнийг бичнэ */
    const paidBase = { ...base, ipc_tuluv: 'IPC үүссэн', guits_obyem: 1, guits_une: 50 };
    const more = m.planAuto([paidBase], { ...a, obyem: 3, une: 70 });
    assert.equal(more.attrs.guits_une, 20, 'нэмэгдсэн ажил л, 50 давхар төлөгдөхгүй');
    assert.equal(more.attrs.guits_obyem, 2);
    assert.deepEqual(m.planAuto([paidBase], { ...a, obyem: 1, une: 50 }), { op: 'skip', why: 'no-data' }, 'нэмэгдсэн ажилгүй бол шинэ мөр үүсэхгүй');
    const gone = m.planAuto([{ ...paidBase, ipc_tuluv: 'Цуцлагдсан' }], { ...a, obyem: 3, une: 70 });
    assert.equal(gone.attrs.guits_une, 70, 'цуцлагдсан мөрийн дүн хасагдахгүй');
    /* 2026-11-09: AUTO 1000 → IPC → 1300 (|2 = 300) → IPC устгав → дахин батлав: эхний мөр 1000 хэвээр, нийт 1300 */
    {
      const r1 = { ...base, [HO_IPC.oid]: 1, ipc_tuluv: 'Гүйцэтгэл', guits_obyem: 1, guits_une: 1000 };
      const r2 = { ...base, [HO_IPC.oid]: 2, [P.id]: 'AUTO|БАГЦ2|2026-10-11|2', ipc_tuluv: 'Гүйцэтгэл', guits_obyem: 0.3, guits_une: 300 };
      const re = m.planAuto([r1, r2], { ...a, obyem: 1.3, une: 1300 });
      assert.equal(re.op, 'update');
      assert.equal(re.attrs[HO_IPC.oid], 1);
      assert.equal(re.attrs.guits_une, 1000, 'түгжээгүй |2 мөрийн дүн ч хасагдана — өдрийн нийт 1300-аас давахгүй');
      assert.ok(Math.abs(re.attrs.guits_obyem - 1) < 1e-9);
      /* түгжигдсэн + сул мөр холимог: шинэчлэх мөр бусдын нийлбэрийг хасна */
      const mix = m.planAuto([{ ...r1, ipc_tuluv: 'Олгосон' }, r2], { ...a, obyem: 1.5, une: 1500 });
      assert.equal(mix.op, 'update');
      assert.equal(mix.attrs[HO_IPC.oid], 2);
      assert.equal(mix.attrs.guits_une, 500);
      /* цуцлагдсан мөр хасагдахгүй */
      assert.equal(m.planAuto([{ ...r1, ipc_tuluv: 'Цуцлагдсан' }, r2], { ...a, obyem: 1.3, une: 1300 }).attrs.guits_une, 1300);
    }
    /* Цуцалсан гэрээнд шинэ гүйцэтгэл холбогдохгүй */
    const c1 = { [P.id]: 'ХО-1', [C.pkg]: 'Багц 2', [C.code]: 'Хуучин', ipc_tuluv: 'Цуцлагдсан' };
    const c2 = { [P.id]: 'ХО-2', [C.pkg]: 'Багц 2', [C.code]: 'Шинэ' };
    assert.equal(m.contractFor([c1], 'БАГЦ2').code, '', 'зөвхөн цуцлагдсан гэрээ сонгогдохгүй');
    assert.equal(m.contractFor([c1, c2], 'БАГЦ2').code, 'Шинэ');
    assert.equal(m.autoContractFor([c1, c2, { [P.id]: 'AUTO|БАГЦ2|2026-10-01', [C.pkg]: 'Багц 2', [C.code]: 'Хуучин' }], 'БАГЦ2').code, 'Шинэ', 'өмнөх AUTO мөр цуцалсан гэрээнд буцаахгүй');
    const W2 = readFileSync('src/lib/ipcAutoWrite.ts', 'utf8');
    assert.ok(W2.includes("if (upTo !== at) { reads.push('no-frame'); continue; }"), 'тэр өдөр жаазгүй хуудасны хуучин ажил давхар тоологдохгүй');
    const multi = [{ [P.id]: 'ХО-1', [C.pkg]: 'БАГЦ-10,  БАГЦ-11', [C.code]: 'БАГЦ-10,11', [C.workType]: 'ГИШСүлжээ' }];
    assert.equal(m.contractFor(multi, 'БАГЦ10').code, 'БАГЦ-10,11', 'олон багцтай гэрээг олно');
    assert.equal(m.contractFor(multi, 'БАГЦ11').code, 'БАГЦ-10,11');
    assert.equal(m.contractFor(multi, 'БАГЦ12').code, '');
  }
  assert.ok(W.includes("if (!cols.length) { reads.push('no-obyem'); continue; }"), 'обьёмгүй хуудас «дутуу» биш (F2)');
  /* 2026-11-06: блокгүй хуудасны `obyem_sum` зөвхөн бөглөх бүдүүвчид — `synthetic` бол IPC мөр чимээгүй алга болдог */
  assert.ok(W.includes('p.floors == null ? { fill: true } : {}'), 'блокгүй хуудас бөглөх бүдүүвчээр');
  assert.ok(W.includes("if (!upTo) { reads.push('unpublished'); continue; }"), 'жаазгүй хуудас «unpublished» (аудит №6)');
  /* 2026-11-04: жааз бүр тухайн өдрийн ажил — өмнөх өдрийн жаазыг (`upTo < at`) дахин тоолохгүй, тэр өдрийн жаазыг л уншина */
  assert.ok(W.includes("if (upTo !== at) { reads.push('no-frame'); continue; }")
    && W.includes('loadRows(pkg, sc, at, need, { strict: true })') && !W.includes('loadRows(pkg, sc, upTo'),
    'ipcAutoWrite: тэр өдөр жаазгүй хуудас «no-frame» (0 оролцоо), өмнөх өдрийн жааз уншигдахгүй');
  assert.ok(W.includes('const verdict = sheetsVerdict(reads);') && W.includes('if (!verdict.go) return verdict.result;'), 'шийдвэр sheetsVerdict-ээр (аудит №6)');
  assert.ok(W.includes('const weights = uniqueBlockCounts(schemas.map((x) => x?.bld ?? []));')
    && W.includes('if (sc && sc.bld.length > 0 && weights[i] === 0) continue;'), 'давхардсан хуудас IPC-д алгасагдана (2026-10-26)');
  {
    const { uniqueBlockCounts } = await import('./blockProgress.ts');
    const b9 = ['5/1', '5/2', '5/3', '5/4', '5/5', '5/6', '6/1', '6/2', '6/3', '6/4', '6/5', '6/6', '6/7', '6/8'];
    const b12 = ['6/1', '6/2', '6/3', '6/4', '6/5', '6/6', '6/7', '6/8'];
    assert.deepEqual(uniqueBlockCounts([b9, b12]), [14, 0], '4-2: 12F жин 0 → IPC-д алгасна');
  }
  assert.ok(W.includes('const warns = [cw, verdict.warn, unitWarn]'), 'нийтлэгдээгүй хуудасны warn дуудагчид хүрнэ (аудит №6)');
  assert.ok(/\} finally \{\s*(?:\/\*[^]*?\*\/\s*)?if \(tried\) invalidate\('HO_IPC'\);/.test(W), 'refreshAutoZoruu finally-д зарлана (R6)');
  /* 2026-11-23 (аудит №48): ашиглагддаггүй `ipcDocLoad` (IPC баримт/PDF) устсан */
  console.log('✅ ipcAuto 2026-10-09: AUTO гэрээ · warn · блокгүй · finally');
}

/* ══ 2026-10-09 (аудит №6): sheetsVerdict — огт нийтлэгдээгүй хуудас 0 оролцоотой ══
 * Хоёр хуудастай багцад нөгөө хуудас ХЭЗЭЭ Ч нийтлэгдээгүй бол урьд нь `missing` → `ok:false`
 * → `markRegistered` дуудагдахгүй → `regPending` мөнхөд. Нэгтгэл (`summaryOf`) тэр хуудсыг 0% гэж
 * бичдэг — IPC ч нэг дүрмээр үргэлжилнэ (нийлбэрт 0), харин анхааруулга буцаана. */
{
  /* бүх хуудас уншигдсан — үргэлжилнэ, анхааруулгагүй */
  let v = sheetsVerdict(['read', 'read']);
  assert.ok(v.go && v.warn == null, 'бүгд уншигдсан → go, warn-гүй');
  /* нэг нь огт нийтлэгдээгүй — ҮРГЭЛЖИЛНЭ (0 оролцоотой), анхааруулгатай */
  v = sheetsVerdict(['read', 'unpublished']);
  assert.ok(v.go, '⚠️ огт нийтлэгдээгүй хуудас — missing БИШ, бичилт үргэлжилнэ (аудит №6)');
  assert.ok(v.go && v.warn && v.warn.includes('огт илгээгдээгүй'), 'анхааруулга «огт илгээгдээгүй» гэж тодруулна (2026-10-23: нийтлэх → илгээх)');
  /* тэр өдөр бөглөгдөөгүй / уншигдаагүй (`missing`) — хэвээр татгалзана (09-15-ны дүрэм) */
  v = sheetsVerdict(['read', 'missing']);
  assert.ok(!v.go && !v.result.ok && v.result.error.includes('бөглөгдөөгүй'), 'дутуу хуудас → ok:false хэвээр');
  /* бүгд обьёмын баганагүй — no-data (F2 хэвээр) */
  v = sheetsVerdict(['no-obyem', 'no-obyem']);
  assert.ok(!v.go && v.result.ok && v.result.op === 'skip' && v.result.why === 'no-data', 'бүгд обьёмгүй → no-data');
  assert.ok(v.result.warn, 'обьёмын багана алга — чимээгүй алгасахгүй, батлагчид хэлнэ');
  /* юу ч уншигдаагүй — батлагдсан хуудасны өөрийн жааз байх ёстой тул АЛДАА (fail-closed), no-data биш */
  v = sheetsVerdict(['unpublished', 'unpublished']);
  assert.ok(!v.go && !v.result.ok && v.result.error.includes('огт илгээгдээгүй'), 'бүгд нийтлэгдээгүй → ok:false, шалтгаан ил');
  v = sheetsVerdict(['no-obyem', 'unpublished']);
  assert.ok(!v.go && !v.result.ok, 'обьёмгүй + нийтлэгдээгүй → уншигдсан зүйлгүй → ok:false');
  /* нэг хуудастай багц */
  v = sheetsVerdict(['read']);
  assert.ok(v.go && v.warn == null, 'нэг хуудас уншигдсан → go');
  v = sheetsVerdict(['missing']);
  assert.ok(!v.go && !v.result.ok, 'нэг хуудас уншигдаагүй → ok:false');
  console.log('✅ ipcAuto 2026-10-09 (аудит №6): sheetsVerdict — огт нийтлэгдээгүй хуудас 0 оролцоотой');
}

/* ══ 2026-11-04: sheetsVerdict — тэр өдөр жаазгүй хуудас (`no-frame`) 0 оролцоотой, анхааруулгагүй ══
 * Хоёр хуудастай багцад (Багц 1 · 9F/12F) нөгөө хуудас ӨӨР өдөр бөглөгдсөн бол түүний өмнөх жааз дахин тоологдож
 * AUTO|БАГЦ1|2026-09-03 = 58,402,563 биш 8,771,170,049 болж байв. Одоо тэр хуудас тэр өдөр 0 оролцоотой. */
{
  let v = sheetsVerdict(['read', 'no-frame']);
  assert.ok(v.go && v.warn == null, '⚠️ нөгөө хуудас тэр өдөр жаазгүй — бичилт үргэлжилнэ, анхааруулгагүй (хэвийн тохиолдол)');
  v = sheetsVerdict(['no-frame', 'read', 'unpublished']);
  assert.ok(v.go && v.warn && v.warn.includes('огт илгээгдээгүй'), 'no-frame + unpublished — unpublished-ийн анхааруулга хэвээр');
  v = sheetsVerdict(['read', 'no-frame', 'missing']);
  assert.ok(!v.go && !v.result.ok && v.result.error.includes('бөглөгдөөгүй'), 'missing хэвээр хаана');
  v = sheetsVerdict(['no-frame', 'no-frame']);
  assert.ok(!v.go && !v.result.ok && v.result.error.includes('жаазгүй'), '⚠️ нэг ч хуудас тэр өдөр жаазгүй → ok:false (батлагдсан хуудас өөрийн жаазтай байх ёстой)');
  v = sheetsVerdict(['no-frame', 'no-obyem']);
  assert.ok(!v.go && !v.result.ok, 'no-frame + обьёмгүй → уншигдсан зүйлгүй → ok:false (no-data биш)');
  console.log('✅ ipcAuto 2026-11-04: sheetsVerdict — тэр өдөр жаазгүй хуудас 0 оролцоотой');
}

console.log('ipcAuto.check ✓');
