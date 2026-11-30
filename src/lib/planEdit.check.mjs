/**
 * `planEdit` — «Төсөл төлөвлөгөө биелэлт»-ийн гараар оруулах дүрэм (2026-10-30).
 *   · гүйцэтгэлийн хувь — гараар оруулдаг үе шатын навчинд л; эцэг · барилга угсралт · газар засагдахгүй;
 *   · огноо/дугаар — хадгалагдсан бүх мөрд;
 *   · мөр нэмэх — гараар оруулдаг үе шатад, Д/Д давхардаагүй мөрийн доор; Д/Д-г систем олгоно (давхардахгүй);
 *   · шинэ бүлэг — жингийн нийлбэр яг 100%; байгаа мөрүүдийн дунд — жин 0;
 *   · устгах — гараар нэмсэн, дэд мөргүй, сарын мөнгөгүй мөр л;
 *   · шүүлт — тохирсон мөр + өвөг; утгын шүүлт засаж болох мөрд л.
 */
import assert from 'node:assert/strict';
import { buildTree } from './projectPlan.ts';
import {
  addWhy, deleteWhy, editWhy, filterPlan, importCutoff, isEmptyVal, isManualRow, isNewGroup, newRowAttrs,
  newRowsWhy, nextCodes, pkgOptions, NO_FILTER,
} from './planEdit.ts';

const T0 = Date.UTC(2026, 9, 26, 3);
const LATER = Date.UTC(2026, 9, 30, 5);
const rows = [
  { objectid: 1, dd_kod: '1', etseg_kod: null, tuvshin: 0, uy_shat: 'ТЭЗҮ', ajil_uilchilgee: 'ТЭЗҮ', created_date: T0 },
  { objectid: 2, dd_kod: '1.1', etseg_kod: '1', tuvshin: 1, uy_shat: 'ТЭЗҮ', bagts: 'Багц-1', ajil_uilchilgee: 'ТЭЗҮ боловсруулах',
    heseg_ezleh_huvi: 1, guitsetgel_huvi: 0, cashflow_id: 7, created_date: T0 },
  { objectid: 3, dd_kod: '2', etseg_kod: null, tuvshin: 0, uy_shat: 'Ажлын зураг төсөл', ajil_uilchilgee: 'Ажлын зураг төсөл', created_date: T0 },
  { objectid: 4, dd_kod: '2.1', etseg_kod: '2', tuvshin: 1, uy_shat: 'Ажлын зураг төсөл', bagts: 'Багц-2', ajil_uilchilgee: 'Зураг',
    heseg_ezleh_huvi: 1, guitsetgel_huvi: 50, created_date: T0 },
  { objectid: 5, dd_kod: '2.1.1', etseg_kod: '2.1', tuvshin: 2, uy_shat: 'Ажлын зураг төсөл', ajil_uilchilgee: 'Гараар нэмсэн',
    heseg_ezleh_huvi: 0, created_date: LATER },
  { objectid: 6, dd_kod: '2.1.7', etseg_kod: '2.1', tuvshin: 2, uy_shat: 'Ажлын зураг төсөл', ajil_uilchilgee: 'Хуучин', created_date: T0 },
  { objectid: 7, dd_kod: '5', etseg_kod: null, tuvshin: 0, uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга угсралт', created_date: T0 },
  { objectid: 8, dd_kod: '5.1', etseg_kod: '5', tuvshin: 1, uy_shat: 'Барилга угсралт', bagts: 'Багц-1', ajil_uilchilgee: 'Багц-1 барилга', created_date: T0 },
  { objectid: 9, dd_kod: '3', etseg_kod: null, tuvshin: 0, uy_shat: 'Зөвшөөрөл', ajil_uilchilgee: 'Зөвшөөрөл А', created_date: T0 },
  { objectid: 10, dd_kod: '3', etseg_kod: null, tuvshin: 0, uy_shat: 'Зөвшөөрөл', ajil_uilchilgee: 'Зөвшөөрөл Б', created_date: T0 },
];
const tree = buildTree(rows);
const node = (oid) => tree.nodes.find((n) => n.row.objectid === oid);

/* ── Засах ── */
assert.equal(editWhy(node(2), 'pct'), null, 'ТЭЗҮ навч — гүйцэтгэл засагдана');
assert.match(editWhy(node(4), 'pct'), /Дэд мөр/, 'дэд мөртэй мөрийн хувь дэд мөрөөс бодогдоно');
assert.match(editWhy(node(8), 'pct'), /системээс/, 'барилга угсралтын гүйцэтгэл системээс');
assert.equal(editWhy(node(8), 'handoverDate'), null, 'огноо бүх мөрд засагдана');
assert.equal(editWhy(node(4), 'orderNo'), null);
/* 2026-11-06: гэрээ байгуулагдсан сонгон шалгаруулалтын навч — S = 100 (`tenderSigned`), оруулсан утга дарагдаж алга болдог байв */
{
  const T = Date.UTC(2026, 10, 6);
  const t = buildTree([
    { objectid: 1, dd_kod: '4', etseg_kod: null, tuvshin: 0, uy_shat: 'Сонгон шалгаруулалт', ajil_uilchilgee: 'Сонгон шалгаруулалт' },
    { objectid: 2, dd_kod: '4.1', etseg_kod: '4', tuvshin: 1, uy_shat: 'Сонгон шалгаруулалт', bagts: 'Багц-1', ajil_uilchilgee: 'Багц-1', geree_ognoo: Date.UTC(2026, 0, 1) },
    { objectid: 3, dd_kod: '4.1.1', etseg_kod: '4.1', tuvshin: 2, uy_shat: 'Сонгон шалгаруулалт', bagts: 'Багц-1', blok: '5/1', ajil_uilchilgee: '5/1' },
    { objectid: 4, dd_kod: '4.2', etseg_kod: '4', tuvshin: 1, uy_shat: 'Сонгон шалгаруулалт', bagts: 'Багц-2', ajil_uilchilgee: 'Багц-2', geree_ognoo: Date.UTC(2027, 0, 1) },
  ]);
  const by = (o) => t.nodes.find((n) => n.row.objectid === o);
  assert.match(editWhy(by(3), 'pct', T), /Гэрээ байгуулагдсан/, 'багцын гэрээ өнгөрсөн → блокийн навч түгжигдэнэ');
  assert.equal(editWhy(by(4), 'pct', T), null, 'огноо ирээгүй → засагдана');
  assert.match(editWhy(by(4), 'pct', Date.UTC(2027, 0, 2)), /Гэрээ байгуулагдсан/, 'огноо өнгөрсөн → түгжигдэнэ');
  assert.match(editWhy(by(2), 'pct', T), /Дэд мөр/, 'эцэг — дэд мөрөөс');
  assert.equal(editWhy(by(3), 'contractDate', T), null, 'огноо засагдсаар');
}
/* 2026-11-03: төсөвт өртөг ба эх үүсвэр — доод мөрөнд утга бичигдсэн бол эцэг мөр нийлбэр (засагдахгүй), навчинд засагдана */
{
  const leaf = { code: 'x.1', row: { objectid: 91, ho_dun_geree: 100 }, children: [], outside: false };
  const par = { code: 'x', row: { objectid: 90, ho_dun_geree: null }, children: [leaf], outside: false };
  assert.equal(editWhy(leaf, 'budget'), null, 'навч — засагдана');
  assert.match(editWhy(par, 'budget'), /Дэд мөр/, 'эцэг — хүүхдээс бодогдоно');
  /* 2026-11-04: багцын гэрээний мөр засагдана, блок нь засагдахгүй */
  const pkgRow = { code: 'z', row: { objectid: 94, cashflow_id: 11, ho_dun_geree: 500 }, parent: null, children: [], outside: false };
  const blockRow = { code: 'z.1', row: { objectid: 95, ho_dun_geree: 500 }, parent: pkgRow, children: [], outside: false };
  pkgRow.children.push(blockRow);
  assert.equal(editWhy(pkgRow, 'budget'), null, 'багцын гэрээний дүн засагдана');
  assert.match(editWhy(blockRow, 'budget'), /хувиар бодогдоно/, 'блокийн дүн засагдахгүй');
  assert.match(editWhy({ ...leaf, row: { ...leaf.row, objectid: null } }, 'budget'), /хадгалагдаагүй/);
}
/* 2026-11-03: нэмсэн ажил (зураг төслийн, эцэгтэйгээ ижил багцтай, мөнгөгүй) — мөнгө нь эцгийн төсвөөс жингээр оноогдоно */
{
  const t = buildTree([...rows,
    { objectid: 95, dd_kod: '2.1.8', etseg_kod: '2.1', tuvshin: 2, uy_shat: 'Ажлын зураг төсөл', bagts: 'Багц-2', ajil_uilchilgee: 'Хайгуул', heseg_ezleh_huvi: 1, created_date: LATER },
  ]);
  const w = t.nodes.find((n) => n.row.objectid === 95);
  assert.match(editWhy(w, 'budget'), /жингээр оноогдоно/);
  assert.equal(editWhy(w, 'pct'), null, 'гүйцэтгэлийн хувь засагдана');
  assert.equal(editWhy(node(5), 'budget'), null, 'багцгүй гараар нэмсэн мөр — нэмсэн ажил биш');
}
assert.match(editWhy({ ...node(2), row: { ...node(2).row, objectid: null } }, 'contractDate'), /хадгалагдаагүй/);

/* ── Импортын хил · гараар нэмсэн ── */
const cut = importCutoff(rows);
assert.equal(cut, T0 + 86_400_000);
assert.equal(isManualRow(node(5).row, cut), true);
assert.equal(isManualRow(node(6).row, cut), false);
assert.equal(isManualRow(node(5).row, null), false, 'хил алга → гараар нэмсэн гэж үзэхгүй');
assert.equal(importCutoff([{ dd_kod: 'x' }]), null);

/* ── Устгах ── */
assert.equal(deleteWhy(node(5), cut), null, 'гараар нэмсэн навч устгагдана');
assert.match(deleteWhy(node(6), cut), /гараар нэмсэн/, 'импортын мөр устгахгүй');
assert.match(deleteWhy(node(2), cut), /мөнгө/, 'сарын мөнгөтэй мөр устгахгүй');
assert.match(deleteWhy(node(4), cut), /Дэд мөр/i);

/* ── Мөр нэмэх ── */
assert.equal(addWhy(tree, node(4)), null);
assert.match(addWhy(tree, node(8)), /системээс/, 'барилга угсралтад нэмэхгүй');
assert.match(addWhy(tree, node(9)), /давхардсан/, 'Д/Д давхардсан эцэг — шинэ мөр өөр мөрөнд залгагдана');
assert.equal(addWhy(tree, node(10)), null, 'давхардсан кодын хамгийн их objectid-тай мөрөнд нэмж болно');
{
  const [a] = newRowAttrs(tree, node(10), [{ name: 'Шинэ', weight: 100, pct: null }]);
  const t3 = buildTree([...rows, { ...a, objectid: 200 }]);
  const kid = t3.nodes.find((n) => n.row.objectid === 200);
  assert.equal(kid.parent.row.objectid, 10, 'шинэ мөр зөв эцэгтээ (давхардсан Д/Д)');
}
assert.deepEqual(nextCodes(tree, node(4), 2), ['2.1.8', '2.1.9'], 'хамгийн их дугаар + 1 (давхардахгүй)');
assert.deepEqual(nextCodes(tree, node(2), 1), ['1.1.1']);
assert.equal(isNewGroup(node(2)), true);
assert.equal(isNewGroup(node(4)), false);

/* шинэ бүлэг — жингийн нийлбэр 100 */
const g = (w, p = null, name = 'А-даалгавар') => ({ name, weight: w, pct: p });
assert.equal(newRowsWhy(node(2), [g(25), g(25), g(50)]), null);
assert.match(newRowsWhy(node(2), [g(25), g(25)]), /100%/);
assert.match(newRowsWhy(node(2), [g(null)]), /жин/i);
assert.match(newRowsWhy(node(2), [g(100, null, '  ')]), /нэр/);
assert.match(newRowsWhy(node(2), [g(100, 120)]), /0–100/);
assert.equal(newRowsWhy(node(2), [g(33.33), g(33.33), g(33.34)]), null, 'бутархай нийлбэр хүлцэлтэй');
/* байгаа мөрүүдийн дунд — жин шаардахгүй */
assert.equal(newRowsWhy(node(4), [g(null)]), null);
assert.match(newRowsWhy(node(4), []), /алга/);

const adds = newRowAttrs(tree, node(2), [g(40, 10, ' Загвар '), g(60)]);
assert.deepEqual(adds[0], {
  dd_kod: '1.1.1', etseg_kod: '1.1', tuvshin: 2, uy_shat: 'ТЭЗҮ', bagts: 'Багц-1',
  ajil_uilchilgee: 'Загвар', heseg_ezleh_huvi: 0.4, guitsetgel_huvi: 10,
}, 'жин 0–1 бутархайгаар, нэр тайрагдсан');
assert.equal(adds[1].dd_kod, '1.1.2');
/* 2026-11-27: жин оруулаагүй (байгаа мөрүүдийн дунд) мөр — null (гараар тавьсан 0% биш; үлдэгдлийг дүрмээр) */
assert.equal(newRowAttrs(tree, node(4), [g(70)])[0].heseg_ezleh_huvi, null, 'байгаа мөрүүдийн дунд — жингүй (null)');
assert.equal(newRowAttrs(tree, node(4), [g(0)])[0].heseg_ezleh_huvi, null, 'PlanEntry-ийн 0 ч null');
assert.equal(newRowAttrs(tree, node(4), [g(null)])[0].heseg_ezleh_huvi, null, 'жин оруулаагүй — null');

/* 2026-11-27: тогтмол жингийн нийлбэр 100%-аас хэтрэхгүй (`phaseWeightWhy`) */
{
  const { phaseWeightWhy } = await import('./planEdit.ts');
  const wr = [
    { objectid: 1, dd_kod: '1', uy_shat: 'ТЭЗҮ', ajil_uilchilgee: 'ТЭЗҮ', heseg_ezleh_huvi: 0.6 },
    { objectid: 2, dd_kod: '2', uy_shat: 'Зөвшөөрөл', ajil_uilchilgee: 'Зөвшөөрөл', heseg_ezleh_huvi: null },
    { objectid: 3, dd_kod: '3', uy_shat: 'Сонгон шалгаруулалт', ajil_uilchilgee: 'Сонгон', heseg_ezleh_huvi: 0.3 },
  ];
  const at = (rs, oid) => buildTree(rs).nodes.find((n) => n.row.objectid === oid);
  assert.equal(phaseWeightWhy(at(wr, 2), null), null, 'хоосон — томьёо');
  assert.equal(phaseWeightWhy(at(wr, 2), 10), null, '60 + 30 + 10 = 100% — болно');
  assert.match(phaseWeightWhy(at(wr, 2), 11) ?? '', /101\.00%.*10\.00%/, '101% — татгалзана, хамгийн ихдээ 10%');
  assert.equal(phaseWeightWhy(at(wr, 3), 40), null, '60 + 40 = 100% — болно');
  assert.match(phaseWeightWhy(at(wr, 3), 41) ?? '', /40\.00%/, 'хамгийн ихдээ 40%');
  /* аль хэдийн хэтэрсэн нийлбэрийг (60 + 70) бууруулах — болно, өсгөх — үгүй */
  const over = wr.map((r) => (r.objectid === 3 ? { ...r, heseg_ezleh_huvi: 0.7 } : r));
  assert.equal(phaseWeightWhy(at(over, 3), 50), null, '130% → 110% бууруулах — зөвшөөрнө');
  assert.match(phaseWeightWhy(at(over, 3), 80) ?? '', /100%/, '130% → 140% — татгалзана');
  /* 2026-11-27 (аудит): тооцооноос хасагдсан ах дүүгийн (`skip` — хуудасгүй бэлтгэл, `noProgress`) хадгалсан жин нийлбэрт орохгүй */
  {
    const { computePlan } = await import('./projectPlan.ts');
    const sk = [
      { objectid: 1, dd_kod: '5', ajil_uilchilgee: 'Үе шат' },
      { objectid: 2, dd_kod: '5.1', etseg_kod: '5', ajil_uilchilgee: 'Бүлэг' },
      { objectid: 3, dd_kod: '5.1.1', etseg_kod: '5.1', ajil_uilchilgee: 'А', heseg_ezleh_huvi: 0.6, noProgress: true },
      { objectid: 4, dd_kod: '5.1.2', etseg_kod: '5.1', ajil_uilchilgee: 'Б', heseg_ezleh_huvi: 0.4 },
    ];
    const tk = buildTree(sk);
    const res = computePlan(tk);
    const skipped = (c) => !!res.values.get(c)?.skip;
    const b = tk.nodes.find((n) => n.row.objectid === 4);
    assert.ok(skipped(tk.nodes.find((n) => n.row.objectid === 3)), 'А тооцооноос хасагдсан');
    assert.equal(phaseWeightWhy(b, 80, skipped), null, 'хасагдсан 60%-ийг тоолохгүй — 80% зөвшөөрнө');
    assert.match(phaseWeightWhy(b, 80) ?? '', /140\.00%/, 'predicate-гүй бол хуучин дүрэм (бүгдийг тоолно)');
    assert.equal(phaseWeightWhy(tk.nodes.find((n) => n.row.objectid === 3), 90, skipped), null, 'хасагдсан мөр өөрөө — шалгахгүй');
  }
}

/* шинэ мөрүүд модонд зөв эцэгтэйгээ орно */
const t2 = buildTree([...rows, ...adds.map((a, i) => ({ ...a, objectid: 100 + i }))]);
const p2 = t2.nodes.find((n) => n.row.objectid === 2);
assert.deepEqual(p2.children.map((c) => c.code), ['1.1.1', '1.1.2']);
assert.equal(p2.children[0].phase, 'tezu');

/* ── Шүүлт ── */
assert.deepEqual(pkgOptions(tree).map((o) => o.label), ['Багц-1', 'Багц-2']);
const codes = (f) => [...filterPlan(tree, { ...NO_FILTER, ...f })].map((n) => n.row.objectid).sort((a, b) => a - b);
assert.deepEqual(codes({ name: 'гараар' }), [3, 4, 5], 'тохирсон мөр + өвөг');
const pk2 = pkgOptions(tree).find((o) => o.label === 'Багц-2').key;
assert.deepEqual(codes({ pkg: pk2 }), [3, 4, 5, 6], 'багцаар (өвгийн багцыг өвлөсөн дэд мөр ч)');
assert.deepEqual(codes({ fill: { pct: 'empty' } }), [1, 2, 3, 4, 5, 6, 9, 10], '0/хоосон хувьтай, засаж болох навч + өвөг (4 нь эцэг)');
assert.deepEqual(codes({ fill: { pct: 'filled' } }), [], 'утгатай засагдах хувь алга (2.1 нь эцэг)');
assert.equal(isEmptyVal('pct', 0), true);
assert.equal(isEmptyVal('orderNo', 0), false);
assert.equal(isEmptyVal('orderNo', '  '), true);

/* 2026-11-23 (аудит): дэд мөр нэмэх — санах ойн мод хуучирсан ч хүснэгтийн шинэ Д/Д-тэй давхцахгүй, ижил нэртэй мөр дахин нэмэгдэхгүй */
{
  const { addDupWhy } = await import('./planEdit.ts');
  assert.deepEqual(nextCodes(tree, node(4), 1, ['2.1.8', '2.1.12']), ['2.1.13'], 'хүснэгтэд байгаа (модонд алга) Д/Д-ийн араас');
  assert.deepEqual(nextCodes(tree, node(4), 1, ['3.1.99']), ['2.1.8'], 'өөр эцгийн код нөлөөлөхгүй');
  const live = [{ code: '2.1.8', name: ' Шинэ  ажил ' }];
  assert.match(addDupWhy(tree, node(4), [{ name: 'шинэ ажил', weight: null, pct: null }], live) ?? '', /аль хэдийн нэмэгдсэн/, 'хариу алдагдсан өмнөх «Хадгалах» нэмсэн мөр');
  assert.equal(addDupWhy(tree, node(4), [{ name: 'Өөр ажил', weight: null, pct: null }], live), null, 'өөр нэр — нэмнэ');
  const known = tree.nodes.find((x) => x.code.startsWith('2.1.'));
  const kn = String(known.row?.ajil_uilchilgee ?? 'x');
  assert.equal(addDupWhy(tree, node(4), [{ name: kn, weight: null, pct: null }], [{ code: known.code, name: kn }]), null, 'модонд байгаа мөр давхцал биш (энгийн дүрэм)');
  console.log('✅ дэд мөр нэмэх: шинэ Д/Д · давхар нэмэлтгүй');
}

/* 2026-11-23 (аудит №17): «дэд мөргүй» гэж үзсэн эцэгт энэ хооронд өөр хүн дэд мөр нэмсэн бол 100% жинтэй дахин нэмэхгүй */
{
  const { staleGroupWhy } = await import('./planEdit.ts');
  const leaf = tree.nodes.find((x) => x.children.length === 0 && x.code);
  assert.ok(leaf, 'дэд мөргүй мөр');
  assert.match(staleGroupWhy(tree, leaf, [{ code: `${leaf.code}.1` }]) ?? '', /дэд мөр нэмэгдсэн/, 'модонд үл мэдэгдэх шууд дэд мөр → татгалзана');
  assert.equal(staleGroupWhy(tree, leaf, [{ code: `${leaf.code}.1.2` }]), null, 'ач мөр (шууд биш) — нөлөөгүй');
  assert.equal(staleGroupWhy(tree, leaf, []), null, 'шинэ мөргүй — нэмнэ');
  assert.equal(staleGroupWhy(tree, node(4), [{ code: '2.1.99' }]), null, 'аль хэдийн бүлэг (жин 0-ээр нэмэгдэнэ) — татгалзахгүй');
  /* №18: устгахын өмнө дэд мөрийг хүснэгтээс шинээр асууна */
  const src = (await import('node:fs')).readFileSync(new URL('./planEdit.ts', import.meta.url), 'utf8');
  assert.match(src, /export async function deletePlanRow[\s\S]{0,600}LIKE[\s\S]{0,200}if \(kids\.length\) throw/, 'устгахын өмнө дэд мөрийг шинээр шалгана');
  console.log('✅ дэд мөр нэмэх/устгах: хуучирсан модоор 200% жин · эзэнгүй дэд мөргүй');
}

/* ── 2026-11-30 (аудит): бүртгэлээр дарагддаг мөрийн хувь засагдахгүй (оруулсан утга тооцоонд ордоггүй, синкээр дарагддаг байв) ── */
{
  const { setRegisterLock } = await import('./projectPlan.ts');
  const { savePlanValue } = await import('./planEdit.ts');
  setRegisterLock((n) => (n.row?.objectid === 2 ? 'бүртгэлээс бодогдоно' : null));
  try {
    assert.equal(editWhy(node(2), 'pct'), 'бүртгэлээс бодогдоно', 'түгжээтэй навч — шалтгаантай');
    assert.equal(editWhy(node(2), 'orderNo'), null, 'зөвхөн хувь түгжигдэнэ — огноо, дугаар хэвээр');
    assert.match(editWhy(node(4), 'pct'), /Дэд мөр/, 'бусад мөр хэвээр');
    assert.throws(() => savePlanValue(node(2), 'pct', 80), /бүртгэлээс бодогдоно/, 'хадгалалт ч татгалзана');
  } finally { setRegisterLock(null); }
  assert.equal(editWhy(node(2), 'pct'), null, 'түгжээ авсны дараа засагдана');
  console.log('✅ бүртгэлээр дарагдсан мөрийн хувь түгжээтэй');
}

console.log('planEdit.check ✓');
