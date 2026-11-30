/**
 * НИЙТИЙН ВЭБИЙН ХҮСНЭГТҮҮД — цэвэр тооцоолол ба тулгалт (сүлжээгүй, 2026-11-03).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/publicSync/compute.check.mjs
 *
 * Шалгана:
 *   §1 `pubPkgCode` — «Багц -1» · «Багц 4-1» · «БАГЦ-7.1» нэг хэлбэрт
 *   §2 `guitsetgelRows` — 00 төсөл · 06 барилга угсралт · багц · блок (айл/давхар) · инженерийн бүлэг; хэмжилтгүй = 0
 *   §3 `sanhuuRows` — E, 4 эх үүсвэр, олгосон, хувь = олгосон ÷ E
 *   §4 `hunHuchRows` — компани бүр + нийт; багцгүй компанийн холбоос
 *   §5 `niigemRows` · `ehUusverRows` — нэрнээс төрөл/хүчин чадал/төлөв; үл үзэгдэх тэмдэгт
 *   §6 `gazarRows` (зөвхөн төслийн нийт) · `diffRows` — зөрсөн мөр л бичигдэнэ, stamp зөвхөн өөрчлөлттэй мөрд, илүү мөр устгана
 */
import assert from 'node:assert/strict';
import {
  pubPkgCode, guitsetgelRows, sanhuuRows, hunHuchRows, pubLaborDay, niigemRows, ehUusverRows, gazarRows, isPubGroupName, PUB_TOTAL, PUB_BUILD,
} from './compute.ts';
import { diffRows, emptyWipe, isTokenExpired } from './sync.ts';
assert.equal(emptyWipe([{ a: 1 }], []), true, 'хоосон үр дүн хүснэгтийг хоослохгүй');
assert.equal(emptyWipe([], []), false);
assert.equal(emptyWipe([{ a: 1 }], [{ a: 2 }]), false);
import { assemblePlan, planPkgProgress } from '@/lib/projectPlanInputs';
import { paidShareOf, withProjectContract } from '@/lib/paidShare';

let n = 0;
const check = (name, fn) => { fn(); n += 1; void name; };
const D = (y, m, d) => Date.UTC(y, m - 1, d);

/* ══════════ §1 ══════════ */
check('pubPkgCode', () => {
  assert.equal(pubPkgCode('Багц -1'), '1');
  assert.equal(pubPkgCode('Багц 4-1'), '4.1');
  assert.equal(pubPkgCode('БАГЦ-7.1'), '7.1');
  assert.equal(pubPkgCode('БАГЦ - 19.1'), '19.1');
  assert.equal(pubPkgCode(' Багц 3.2​'), '3.2');
  assert.equal(pubPkgCode(null), '');
});

/* ══════════ §2 ══════════ */
const rows = [
  { dd_kod: '1', etseg_kod: null, uy_shat: 'ТЭЗҮ', ajil_uilchilgee: 'ТЭЗҮ', tusul_ezleh_huvi: 0.1, ho_dun_geree: 100,
    zahiramj_niislel_tusuv: 100 },
  { dd_kod: '5', etseg_kod: null, uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга угсралт', tusul_ezleh_huvi: 0.9 },
  { dd_kod: '5.2', etseg_kod: '5', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга угсралт ажил', heseg_ezleh_huvi: 1 },
  { dd_kod: '5.2.1', etseg_kod: '5.2', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Орон сууцны хороолол барилга угсралт', heseg_ezleh_huvi: 0.6 },
  { dd_kod: '5.2.1.1', etseg_kod: '5.2.1', uy_shat: 'Барилга угсралт', bagts: 'Багц-1', ajil_uilchilgee: 'Орон сууцны хороолол барилга угсралт',
    heseg_ezleh_huvi: 1, ho_dun_geree: 1000, zahiramj_unet_tsaas: 600, zahiramj_borluulalt_dun: 400,
    geree_ehleh: D(2025, 6, 1), geree_duusah: D(2028, 1, 1) },
  { dd_kod: '5.2.1.1.1', etseg_kod: '5.2.1.1', uy_shat: 'Барилга угсралт', bagts: 'Багц-1', blok: '5/1', ajil_uilchilgee: '5/1 барилга', heseg_ezleh_huvi: 0.5 },
  { dd_kod: '5.2.1.1.2', etseg_kod: '5.2.1.1', uy_shat: 'Барилга угсралт', bagts: 'Багц-1', blok: '5/2', ajil_uilchilgee: '5/2 барилга', heseg_ezleh_huvi: 0.5 },
  { dd_kod: '5.2.3', etseg_kod: '5.2', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'ИНЖЕНЕРИЙН ДЭД БҮТЭЦ', heseg_ezleh_huvi: 0.3 },
  { dd_kod: '5.2.3.1', etseg_kod: '5.2.3', uy_shat: 'Барилга угсралт', bagts: 'Багц-5.1', ajil_uilchilgee: 'Гадна дулаан',
    heseg_ezleh_huvi: 1, ho_dun_geree: 50, zahiramj_unet_tsaas: 30, zahiramj_borluulalt_dun: 20, geree_ehleh: D(2025, 6, 1), geree_duusah: D(2026, 6, 1) },
  { dd_kod: '5.2.4', etseg_kod: '5.2', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'НИЙГМИЙН ДЭД БҮТЭЦ (Нийслэл төсөв)', heseg_ezleh_huvi: 0.1 },
  { dd_kod: '5.2.4.1', etseg_kod: '5.2.4', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ - 19.1', ajil_uilchilgee: '960 хүүхдийн сургууль',
    heseg_ezleh_huvi: 0.5, ho_dun_geree: 20, guitsetgel_huvi: 12.5, geree_ehleh: D(2026, 1, 1), geree_duusah: D(2027, 1, 1) },
  { dd_kod: '5.2.4.2', etseg_kod: '5.2.4', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ - 20.6', ajil_uilchilgee: 'Цагдаагийн байр', heseg_ezleh_huvi: 0.5, ho_dun_geree: 7 },
];
const blocks = new Map([
  ['БАГЦ1|5/1', { overall: 40, date: '2026-10-01', phases: [] }],
]);
const universe = new Map([['БАГЦ1', ['БАГЦ1|5/1', 'БАГЦ1|5/2']]]);
const plan = assemblePlan(rows, { actual: { blocks, universe, infra: new Map([['БАГЦ51', { pct: 36, blocks: 1, total: 1 }]]) }, sched: null }, D(2026, 11, 3));

const g = guitsetgelRows(plan, {
  buildings: new Map([['БАГЦ1|5/1', { ail: 71, davhar: 9 }], ['БАГЦ1|5/2', { ail: 117, davhar: 12 }]]),
  contractors: new Map([['БАГЦ1', 'ХХДМГК ХХК'], ['БАГЦ51', 'ОСНААУГ']]),
  groups: new Map([['5.1', [{ no: '2', name: 'Дулааны шугам', pct: 45.5, start: D(2025, 7, 1), end: D(2026, 3, 1) }, { no: '220', name: 'Дулаан механик', pct: null, start: null, end: null }]]]),
});
const byKod = new Map(g.map((r) => [r.kod, r]));

check('guitsetgel — мөрүүд, түвшин, эцэг', () => {
  assert.deepEqual(g.map((r) => r.kod), [PUB_TOTAL, PUB_BUILD, '1', '1-5/1', '1-5/2', '5.1', '5.1-G2', '5.1-G220', '19.1', '20.6'], 'дараалал');
  assert.equal(byKod.get(PUB_TOTAL).tuvshin, 'tosol');
  assert.equal(byKod.get(PUB_BUILD).tuvshin, 'shat');
  assert.equal(byKod.get(PUB_BUILD).etseg_kod, PUB_TOTAL);
  assert.equal(byKod.get('1').tuvshin, 'bagts');
  /* 2026-11-27 (хэрэглэгч, аудит №48): багц «Төслийн нийт»-ийн доор (бүх үе шатын S — нэг суурь), «Барилга угсралт»-ын доор биш */
  assert.equal(byKod.get('1').etseg_kod, PUB_TOTAL);
  assert.ok(!g.some((r) => r.etseg_kod === PUB_BUILD), '«Барилга угсралт» мөрөнд хүүхэд үлдэхгүй');
  assert.equal(byKod.get('1-5/1').tuvshin, 'blok');
  assert.equal(byKod.get('1-5/1').etseg_kod, '1');
  assert.equal(byKod.get('5.1-G2').tuvshin, 'buleg');
  assert.equal(byKod.get('5.1-G2').etseg_kod, '5.1');
});
check('guitsetgel — явц: блок хэмжилт, хэмжилтгүй = 0, багц = блокуудын дундаж, инженерийн багц = pkgActual', () => {
  assert.equal(byKod.get('1-5/1').guitsetgel_huvi, 40);
  assert.equal(byKod.get('1-5/2').guitsetgel_huvi, 0, 'хэмжилтгүй блок 0 (null биш)');
  assert.equal(byKod.get('1').guitsetgel_huvi, 20, 'багц = 0.5×40 + 0.5×0');
  assert.equal(byKod.get('5.1').guitsetgel_huvi, 36);
  assert.equal(byKod.get('5.1-G2').guitsetgel_huvi, 45.5);
  assert.equal(byKod.get('5.1-G220').guitsetgel_huvi, 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  assert.equal(byKod.get(PUB_BUILD).guitsetgel_huvi, r2(plan.result.values.get(plan.tree.root.children[1]).S), 'барилга угсралт = тэр үе шатны S (2 орон)');
  assert.equal(byKod.get(PUB_TOTAL).guitsetgel_huvi, r2(plan.result.values.get(plan.tree.root).S), 'төслийн нийт = үндэс мөрийн S (2 орон)');
});
check('guitsetgel — гүйцэтгэгч, огноо, айл, давхар', () => {
  assert.equal(byKod.get('1').guitsetgegch_ner, 'ХХДМГК ХХК');
  assert.equal(byKod.get('1-5/1').guitsetgegch_ner, null, 'блок мөрөнд гүйцэтгэгч бичихгүй');
  assert.equal(byKod.get('1').ehleh_ognoo, D(2025, 6, 1));
  assert.equal(byKod.get('1').duusah_ognoo, D(2028, 1, 1));
  assert.equal(byKod.get('1-5/1').ail_too, 71);
  assert.equal(byKod.get('1-5/1').davhar, 9);
  assert.equal(byKod.get('1').ail_too, 188, 'багц = блокуудын айлын нийлбэр');
  assert.equal(byKod.get(PUB_TOTAL).ail_too, 188);
  assert.equal(byKod.get('5.1').ail_too, null, 'инженерийн багцад айл байхгүй');
  assert.equal(byKod.get('5.1-G2').ehleh_ognoo, D(2025, 7, 1));
  assert.equal(byKod.get('19.1').tuvshin, 'bagts', 'нийгмийн байгууламж багцын мөр хэвээр');
  for (const r of g) assert.ok(!('tolov' in r), 'tolov талбар байхгүй (хэрэглэгчийн шийдвэр)');
});

/* 2026-11-04: диапазон мөр багц биш; «Багц-16»-ийн дэд багц (16.1 … 17.7) эцгийн доор; «Нийгмийн дэд бүтэц» зураг төслийн
   хэсэг (2.4) барилгын (5.2.4) өмнө байдаг — явц барилгынхаас */
const rows2 = [
  { dd_kod: '2', etseg_kod: null, uy_shat: 'Зураг төсөл', ajil_uilchilgee: 'Зураг төсөл', tusul_ezleh_huvi: 0.05 },
  { dd_kod: '2.4', etseg_kod: '2', uy_shat: 'Зураг төсөл', ajil_uilchilgee: 'НИЙГМИЙН ДЭД БҮТЭЦ (Нийслэл төсөв)', heseg_ezleh_huvi: 1 },
  { dd_kod: '2.4.1', etseg_kod: '2.4', uy_shat: 'Зураг төсөл', bagts: 'БАГЦ - 19.1', ajil_uilchilgee: '960 хүүхдийн сургууль', heseg_ezleh_huvi: 1, guitsetgel_huvi: 100 },
  ...rows,
  { dd_kod: '5.2.1.8', etseg_kod: '5.2.1', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ 1- 4', ajil_uilchilgee: 'Суурийн холболтын ажил', heseg_ezleh_huvi: 0.1, ho_dun_geree: 80 },
  { dd_kod: '5.2.2', etseg_kod: '5.2', uy_shat: 'Барилга угсралт', bagts: 'Багц-16', ajil_uilchilgee: 'ГАДНА ТОХИЖИЛТ, ӨНДӨРЖИЛТ', heseg_ezleh_huvi: 0.2 },
  { dd_kod: '5.2.2.1', etseg_kod: '5.2.2', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ-16.1', ajil_uilchilgee: 'Өндөржилтийн ажил БАГЦ 1', heseg_ezleh_huvi: 0.5, ho_dun_geree: 9, guitsetgel_huvi: 30,
    geree_ehleh: D(2026, 4, 1), geree_duusah: D(2027, 4, 1) },
  { dd_kod: '5.2.2.2', etseg_kod: '5.2.2', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ-17.1', ajil_uilchilgee: 'Гадна тохижилтийн ажил БАГЦ 1', heseg_ezleh_huvi: 0.5, ho_dun_geree: 7 },
  { dd_kod: '5.2.3.1.9', etseg_kod: '5.2.3', uy_shat: 'Барилга угсралт', bagts: 'БАГЦ-6.1, 6.2', ajil_uilchilgee: 'Төгөл дэд станц өргөтгөх', heseg_ezleh_huvi: 0.1, ho_dun_geree: 4 },
];
const plan2 = assemblePlan(rows2, { actual: { blocks, universe, infra: new Map() }, sched: null }, D(2026, 11, 3));
const g2 = guitsetgelRows(plan2, { buildings: new Map(), contractors: new Map([['БАГЦ161', 'Смарткрафт']]), groups: new Map() });
const byKod2 = new Map(g2.map((r) => [r.kod, r]));
check('guitsetgel — диапазон мөр багц биш («1.4», «6.1,6.2» код гарахгүй)', () => {
  assert.ok(!byKod2.has('1.4'), '«БАГЦ 1- 4» → «1.4» код нийтлэгдэв');
  assert.ok(!byKod2.has('6.1,6.2'), '«БАГЦ-6.1, 6.2» → «6.1,6.2» код нийтлэгдэв');
  assert.ok(!g2.some((r) => /,|^1\.4$/.test(String(r.kod))), 'диапазон код алга');
  assert.equal(byKod2.get('1').tuvshin, 'bagts', 'энгийн багц хэвээр');
});
check('guitsetgel — дэд багц 16.1/17.1 нь «16»-ийн доор, багц түвшин, өөрийн гүйцэтгэгч/явц/огноо', () => {
  assert.equal(byKod2.get('16').tuvshin, 'bagts');
  assert.equal(byKod2.get('16').etseg_kod, PUB_TOTAL);
  const s = byKod2.get('16.1');
  assert.ok(s, '16.1 мөр нийтлэгдэх ёстой');
  assert.equal(s.etseg_kod, '16');
  assert.equal(s.tuvshin, 'bagts');
  assert.equal(s.guitsetgegch_ner, 'Смарткрафт');
  assert.equal(s.guitsetgel_huvi, 30);
  assert.equal(s.ehleh_ognoo, D(2026, 4, 1));
  assert.equal(byKod2.get('17.1').etseg_kod, '16', '17.x ч «Багц-16»-ийн хүүхэд (модны бүтэц)');
  assert.equal(byKod2.get('17.1').guitsetgel_huvi, 0, 'хэмжилтгүй 0');
  const i16 = g2.findIndex((r) => r.kod === '16');
  assert.ok(g2.findIndex((r) => r.kod === '16.1') === i16 + 1 && g2.findIndex((r) => r.kod === '17.1') === i16 + 2, 'эцгийн шууд дараа');
  assert.equal(g2.filter((r) => r.tuvshin === 'bagts').length, 7, '1 · 5.1 · 16 · 16.1 · 17.1 · 19.1 · 20.6');
});
/* 2026-11-27 (аудит): багцын хувь = порталын «Багцын гүйцэтгэл» (`planPkgProgress` S) — зөвхөн барилга угсралтын мөрийн S биш */
check('guitsetgel — багцын хувь = planPkgProgress S (Багц-1: зураг төсөл 100% × 10 + барилга 0% × 90 = 10)', () => {
  const rows3 = [
    { dd_kod: '2', etseg_kod: null, uy_shat: 'Зураг төсөл', ajil_uilchilgee: 'Зураг төсөл', tusul_ezleh_huvi: 0.1 },
    { dd_kod: '2.1', etseg_kod: '2', uy_shat: 'Зураг төсөл', bagts: 'Багц-1', ajil_uilchilgee: 'Багц 1 зураг', heseg_ezleh_huvi: 1, guitsetgel_huvi: 100 },
    { dd_kod: '5', etseg_kod: null, uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга угсралт', tusul_ezleh_huvi: 0.9 },
    { dd_kod: '5.2', etseg_kod: '5', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга угсралт ажил', heseg_ezleh_huvi: 1 },
    { dd_kod: '5.2.1', etseg_kod: '5.2', uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Орон сууцны хороолол барилга угсралт', heseg_ezleh_huvi: 1 },
    { dd_kod: '5.2.1.1', etseg_kod: '5.2.1', uy_shat: 'Барилга угсралт', bagts: 'Багц-1', ajil_uilchilgee: 'Орон сууц', heseg_ezleh_huvi: 1 },
  ];
  const p3 = assemblePlan(rows3, { actual: { blocks: null, universe: null, infra: null }, sched: null }, D(2026, 11, 3));
  const g3 = new Map(guitsetgelRows(p3, { buildings: new Map(), contractors: new Map(), groups: new Map() }).map((r) => [r.kod, r]));
  assert.equal(planPkgProgress(p3).get('БАГЦ1').S, 10);
  assert.equal(g3.get('1').guitsetgel_huvi, 10, 'порталын «Багцын гүйцэтгэл» — барилга угсралтын мөрийн S (0) биш');
  const r2 = (v) => Math.round(v * 100) / 100;
  assert.equal(byKod2.get('16.1').guitsetgel_huvi, r2(planPkgProgress(plan2).get('БАГЦ161').S), 'дэд багц ч мөн');
  /* №48: эцэг багц (Багц-1) ба түүний эцэг «Төслийн нийт» — хоёул бүх үе шатын S (нэг суурь); «Барилга угсралт» 0% нь өөр салаа */
  const g3l = guitsetgelRows(p3, { buildings: new Map(), contractors: new Map(), groups: new Map() });
  assert.equal(g3.get('1').etseg_kod, PUB_TOTAL);
  assert.equal(g3.get(PUB_TOTAL).guitsetgel_huvi, r2(p3.result.values.get(p3.tree.root).S), 'төслийн нийт = үндэс S');
  assert.equal(g3.get(PUB_BUILD).guitsetgel_huvi, 0, 'барилга угсралт 0% — багцын эцэг биш');
  assert.ok(!g3l.some((r) => r.etseg_kod === PUB_BUILD));
});
check('guitsetgel — «Багцын гүйцэтгэл»-д мөргүй эцэг багц (Багц-16) = дэд багцуудын жигнэсэн дундаж (нэг суурь)', () => {
  const pp2 = planPkgProgress(plan2);
  const r2 = (v) => Math.round(v * 100) / 100;
  assert.ok(!pp2.has('БАГЦ16'), 'тест: Багц-16 өөрөө мөргүй');
  const subs = ['БАГЦ161', 'БАГЦ171'].map((k) => pp2.get(k)).filter(Boolean);
  const w = subs.reduce((a, v) => a + v.w, 0);
  const want = r2(subs.reduce((a, v) => a + v.w * (v.S ?? 0), 0) / w);
  assert.equal(byKod2.get('16').guitsetgel_huvi, want, 'packagesAverage(16.1, 17.1)');
  assert.ok(byKod2.get('16').guitsetgel_huvi <= Math.max(...['16.1', '17.1'].map((k) => byKod2.get(k).guitsetgel_huvi)), 'эцэг хүүхдээсээ өндөр биш');
});

/* ══════════ §3 ══════════ */
/* 2026-11-04: олгосон дүн `olgoson_dun`-ийн нийлбэрээс (IPC-ийн `dun`-ийг hoSync бичдэг) */
const planPaid = assemblePlan(rows.map((r) => (r.dd_kod === '5.2.1.1' ? { ...r, olgoson_dun: 400, geree_dun: 800, ho_dungiin_tailbar: 'Гэрээлсэн дүн' } : r)), { actual: { blocks: null, universe: null, infra: null }, sched: null }, D(2026, 7, 2));
check('sanhuu — E, эх үүсвэр, олгосон, хувь', () => {
  const [s] = sanhuuRows(planPaid);
  const E = plan.result.values.get(plan.tree.root).E;
  assert.equal(s.niit_tosov_dun, E);
  assert.equal(E, 1150, 'E = 100 + 1000 + 50 — «Нийслэл төсөв» хэсэг (20 + 7) эцгийн нийлбэрт орохгүй (Excel E718)');
  /* 2026-11-17 (хэрэглэгч): 4 эх үүсвэрийг бүр хасав — нийтийн хүснэгтэд бичигдэхгүй */
  for (const k of ['tosov_unet_tsaas', 'tosov_tosliin_orlogo', 'tosov_niislel_tosov', 'tosov_nzd_nuuts']) assert.ok(!(k in s), `${k} бичигдэв`);
  assert.equal(s.olgoson_sanhuujilt_dun, 400, 'урьдчилгаа + гүйцэтгэл');
  /* 2026-11-23 (аудит): олгосон ÷ ГЭРЭЭНИЙ дүн — порталын «Олгосон хувь»-тай нэг томьёо */
  assert.equal(s.olgoson_huvi, 50);
  assert.ok(!('geree_dun' in s), 'гэрээний дүн өгөхгүй');
});
check('2026-11-24 (аудит): olgoson_huvi = порталын хувь (гэрээлсэн багц + ТЭЗҮ олголт ÷ гэрээ), бүх олголт ÷ гэрээ биш', () => {
  const cf = [{ bagts: 'Багц-1', bagts2: 'Багц-1', geree_dun: 800, ho_dungiin_tailbar: 'Гэрээлсэн дүн' }];
  const ho = [
    { bagts: 'Багц-1', dun: 300 },
    { bagts: '', ajliin_turul: 'ТЭЗҮ,Судалгаа', dun: 50 },
    { bagts: 'Багц-3', dun: 70 }, // гэрээлээгүй багц — хувьд орохгүй
  ];
  const sh = withProjectContract(paidShareOf(cf, ho), 1000);
  const [s] = sanhuuRows(planPaid, { paid: sh.paid, paidPct: sh.pct });
  /* 2026-11-27 (хэрэглэгч, аудит №16): дүн — БҮХ олголт (порталын «Бодитоор олгосон санхүүжилт» `finance.paid`-тэй ижил);
     гэрээлсэн багцын тоологч (350) биш — гэрээнд тохироогүй 70 нийтийн дүнгээс хасагдахгүй */
  assert.equal(s.olgoson_sanhuujilt_dun, 420, 'дүн — бүх олголт');
  assert.equal(sh.paid, 420, 'бүх олголт = порталын дүн');
  assert.equal(s.olgoson_huvi, 35, '(300 + 50) ÷ 1000 — урьд нь 420 ÷ 1000 = 42');
  const [t] = sanhuuRows(planPaid, { paid: 1, paidPct: 100 / 3 });
  assert.equal(t.olgoson_huvi, 33.33, '2 орон бутархай');
  const [u] = sanhuuRows(planPaid, { paid: null, paidPct: null });
  assert.equal(u.olgoson_sanhuujilt_dun, null, 'IPC-ийн олголт мэдэгдэхгүй — дүн null (0 биш)');
});
check('2026-11-09: sanhuu — мөнгө бүхэл төгрөг (амьд E 2,495,841,880,529.33 бичигддэг байв)', () => {
  const frac = rows.map((r) => (r.dd_kod === '5.2.1.1' ? { ...r, ho_dun_geree: 1000.33, zahiramj_unet_tsaas: 600.6, olgoson_dun: 400.4 } : r));
  const [s] = sanhuuRows(assemblePlan(frac, { actual: { blocks: null, universe: null, infra: null }, sched: null }, D(2026, 7, 2)));
  for (const k of ['niit_tosov_dun', 'olgoson_sanhuujilt_dun']) {
    assert.ok(s[k] == null || Number.isInteger(s[k]), `${k} = ${s[k]} бутархай`);
  }
  assert.equal(s.niit_tosov_dun, 1150);
  assert.equal(s.olgoson_sanhuujilt_dun, 400);
});

/* ══════════ §4 ══════════ */
check('hunHuch — компани + нийт, багцын холбоос', () => {
  const day = {
    key: '2026-11-03', at: D(2026, 11, 3), oid: 1, rowsInDay: 1,
    header: { workers: 300, manHours: 2400, technik: 12 },
    comp: {
      HHDMGK: { workers: 200, technik: 5, mongol: 150, gadaad: 50, bagts: 'Багц -1' },
      SC: { workers: 30, technik: 2, mongol: 30, gadaad: 0, bagts: null },
      CHHO: { workers: 4, technik: 0, mongol: null, gadaad: null, bagts: null },
    },
    workers: 234, technik: 7,
  };
  const companies = [
    { sfx: 'HHDMGK', label: 'ХХДМГК ХХК', bagts: 'Багц -1' },
    { sfx: 'SC', label: 'Smart craft', bagts: null },
    { sfx: 'CHHO', label: 'ЧХО', bagts: null },
    { sfx: 'NONE', label: 'байхгүй', bagts: null },
  ];
  const r = hunHuchRows(day, companies);
  assert.equal(r.length, 4, '3 компани + нийт (өдөрт байхгүй компани орохгүй)');
  assert.equal(r[0].bagts_kod, '1');
  assert.equal(r[0].niit_ajiltan_too, 200);
  assert.equal(r[1].bagts_kod, '6.1+6.7', 'маягтад багцгүй — гэрээний холбоос');
  assert.equal(r[2].bagts_kod, null, 'ЧХО багцгүй');
  const t = r[3];
  assert.equal(t.bagts_kod, PUB_TOTAL);
  assert.equal(t.niit_ajiltan_too, 234);
  assert.equal(t.mongol_ajiltan_too, 180);
  assert.equal(t.gadaad_ajiltan_too, 50);
  assert.equal(t.hun_tsag, 2400);
  assert.equal(r[0].hun_tsag, null, 'хүн-цаг зөвхөн нийт мөрд');
  assert.deepEqual(hunHuchRows(null, companies), []);
});

/* ══════════ §5 ══════════ */
check('niigem — төрөл, хүчин чадал, явц, огноо', () => {
  const r = niigemRows(plan);
  assert.equal(r.length, 2);
  assert.equal(r[0].bagts_kod, '19.1');
  assert.equal(r[0].turul, 'сургууль');
  assert.equal(r[0].huchin_chadal, 960);
  assert.equal(r[0].guitsetgel_huvi, 12.5, 'гараар бичсэн guitsetgel_huvi');
  assert.equal(r[0].ehleh_ognoo, D(2026, 1, 1));
  assert.equal(r[1].turul, 'цагдаа');
  assert.equal(r[1].huchin_chadal, null);
  assert.equal(r[1].guitsetgel_huvi, 0, 'хэмжилтгүй 0');
});
check('niigem — ижил нэртэй зураг төслийн хэсэг (2.4) өмнө байсан ч барилгын (5.2.4) явц', () => {
  const first = plan2.tree.nodes.find((n) => /нийгмийн дэд бүтэц/i.test(String(n.row?.ajil_uilchilgee ?? '')) && n.children.length > 0);
  assert.equal(first.phase, 'zurag', 'модонд зураг төслийн хэсэг эхэнд (амьд: 2.4 → 5.2.4)');
  assert.equal(plan2.result.values.get(first.children[0]).S, 100, 'зураг төслийн 19.1 = 100%');
  const r = niigemRows(plan2);
  assert.equal(r.length, 2);
  assert.equal(r[0].bagts_kod, '19.1');
  assert.equal(r[0].guitsetgel_huvi, 12.5, 'барилгын явц (зураг төслийн 100 биш)');
  assert.equal(r[1].guitsetgel_huvi, 0);
});
check('ehUusver — текстээс тоо, төлөв, нэгж', () => {
  const r = ehUusverRows([
    { torol: 'Усан хангамжийн эх үүсвэр', 'нэр': 'Хайлаастын  2000м3 усан сан​', 'хангах_хувь': '80%​', 'нийт_чадал': '6322.4​' },
    { torol: 'Дулааны эх үүсвэр', 'нэр': 'Одоо байгаа Сэлбэ дулааны станц', 'хангах_хувь': '22.8%​', 'нийт_чадал': '21​' },
    { torol: 'Цахилгааны эх үүсвэр', 'нэр': 'Шинээр төлөвлөж буй  110/35/10 дэд станц​', 'хангах_хувь': '62%', 'нийт_чадал': '28.32' },
    { torol: 'Дулааны эх үүсвэр', 'нэр': '' },
  ]);
  assert.equal(r.length, 3, 'нэргүй мөр орохгүй');
  assert.deepEqual(r[0], { turul: 'ус', ner: 'Хайлаастын 2000м3 усан сан', tolov: null, niit_chadal: 6322.4, negj: 'м³/хоног', hangah_huvi: 80 });
  assert.equal(r[1].tolov, 'одоо байгаа');
  assert.equal(r[1].negj, 'МВт');
  assert.equal(r[1].hangah_huvi, 22.8);
  assert.equal(r[2].tolov, 'шинээр барих');
  assert.equal(r[2].turul, 'цахилгаан');
});

/* ══════════ §6 ══════════ */
check('gazar — зөвхөн төслийн нийт (2026-11-11: багцаар хувь бодохгүй)', () => {
  const r = gazarRows({ total: 2088, areaM2: 0, cleared: 1945, cleaned: 0, remaining: 143, resolved: 1945, pct: 93.2, byStatus: [], reasons: [] });
  assert.deepEqual(r, [{ bagts_kod: PUB_TOTAL, niit_negj_talbar_too: 2088, choloolson_too: 1945, choloolson_huvi: 93.2 }]);
  assert.deepEqual(gazarRows(null), [], 'эх унасан → мөргүй');
  /* 2026-11-18: нэгж талбар 0 ирвэл «100%» нийтлэхгүй */
  assert.deepEqual(gazarRows({ total: 0, areaM2: 0, cleared: 0, cleaned: 0, remaining: 0, resolved: 0, pct: null, byStatus: [], reasons: [] }), [], 'нэгж талбар 0 → мөргүй (100% биш)');
});
check('diffRows — зөрсөн мөр л, stamp өөрчлөлттэй мөрд, илүү мөр устгана, түлхүүргүй нэг мөр', () => {
  const now = D(2026, 11, 3);
  const cur = [
    { objectid: 1, kod: '00', ner: 'Төслийн нийт', guitsetgel_huvi: 18.6, ail_too: null, shinechilsen_ognoo: 1 },
    { objectid: 2, kod: '1', ner: 'Багц-1', guitsetgel_huvi: 20, ail_too: 1788, shinechilsen_ognoo: 1 },
    { objectid: 3, kod: 'old', ner: 'хуучин', guitsetgel_huvi: 0, ail_too: null, shinechilsen_ognoo: 1 },
  ];
  const want = [
    { kod: '00', ner: 'Төслийн нийт', guitsetgel_huvi: 18.6, ail_too: null },
    { kod: '1', ner: 'Багц-1', guitsetgel_huvi: 21.5, ail_too: 1788 },
    { kod: '2', ner: 'Багц-2', guitsetgel_huvi: 0, ail_too: 2030 },
  ];
  const d = diffRows(cur, want, ['kod'], true, now);
  assert.deepEqual(d.updates, [{ objectid: 2, guitsetgel_huvi: 21.5, shinechilsen_ognoo: now }], 'өөрчлөгдсөн талбар + stamp л');
  assert.deepEqual(d.adds, [{ kod: '2', ner: 'Багц-2', guitsetgel_huvi: 0, ail_too: 2030, shinechilsen_ognoo: now }]);
  assert.deepEqual(d.deletes, [3]);
  const d2 = diffRows(cur.slice(0, 2), want.slice(0, 2), ['kod'], true, now);
  assert.equal(d2.updates.length, 1, 'ижил мөр (00) stamp-гүй, бичигдэхгүй');
  /* sanhuu — түлхүүргүй: эхний мөрийг засна, илүү мөрийг устгана; stamp-гүй хүснэгт (hunHuch) */
  const s = diffRows([{ objectid: 7, a: 1 }, { objectid: 8, a: 1 }], [{ a: 2 }], [], false, now);
  assert.deepEqual(s.updates, [{ objectid: 7, a: 2 }]);
  assert.deepEqual(s.deletes, [8]);
  assert.deepEqual(diffRows([], [{ a: 1 }], [], false, now).adds, [{ a: 1 }]);
  /* тоо ↔ мөр, null ↔ '' ижил */
  const e = diffRows([{ objectid: 1, kod: '1', v: '40', w: '' }], [{ kod: '1', v: 40, w: null }], ['kod'], false, now);
  assert.equal(e.updates.length, 0);
});

check('бүлгийн мөр: суурь мөр «Үндсэн хугацаа» нийтийн хүснэгтэд гарахгүй', () => {
  assert.equal(isPubGroupName('Үндсэн хугацаа'), false, '`14-G1` мөр гарахгүй');
  assert.equal(isPubGroupName(''), false);
  assert.equal(isPubGroupName('Шугам татах ажил'), true);
});

check('2026-11-30 (аудит): pubLaborDay — өнөөдрийн ДУТУУ өдөр нийтлэгдэхгүй, өмнөх өдөр хэвээр', () => {
  const D = (y, m, d, h = 4) => Date.UTC(y, m - 1, d, h);
  const cs = [{ sfx: 'A' }, { sfx: 'B' }];
  const day = (at, a, b) => ({ at, comp: { A: { workers: a, technik: 0 }, B: { workers: b, technik: 0 } } });
  const yest = day(D(2026, 11, 29), 500, 300);
  const part = day(D(2026, 11, 30, 0), 50, 0);
  const now = D(2026, 11, 30, 1);
  assert.equal(pubLaborDay([part, yest], now, cs), yest, 'B өчигдөр тайлагнасан, өнөөдөр хараахан үгүй → өчигдөр');
  const full = day(D(2026, 11, 30, 0), 50, 290);
  assert.equal(pubLaborDay([full, yest], now, cs), full, 'бүгд тайлагнасан → өнөөдөр');
  assert.equal(pubLaborDay([part, yest], D(2026, 12, 1, 1), cs), part, 'өдөр өнгөрсөн → байгаагаар нь');
  assert.equal(pubLaborDay([part], now, cs), part, 'өмнөх өдөр алга → байгаа өдөр');
  const old = day(D(2026, 11, 10), 500, 300);
  assert.equal(pubLaborDay([part, old], now, cs), part, 'B сүүлийн 7 хоногт идэвхгүй → дутуу гэж үзэхгүй');
  assert.equal(pubLaborDay([], now, cs), null);
});

check('2026-11-30 (аудит): токены хугацаа дууссан алдаа синкийг сешний турш унтраахгүй', () => {
  assert.equal(isTokenExpired(new Error('498 Invalid token')), true);
  assert.equal(isTokenExpired(new Error('499 Token required')), true);
  assert.equal(isTokenExpired(new Error('403 User does not have permissions')), false);
});

console.log(`publicSync.compute: ${n} шалгуур давлаа`);
