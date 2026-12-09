/**
 * HO ← CASHFLOW холболт — цэвэр тооцоолол (сүлжээгүй, 2026-11-03).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/hoSync/compute.check.mjs
 *
 * Шалгана: багцын код тохироо (нэг гэрээ олон багц → нийлбэр), үе шат (ТЭЗҮ ↔ зураг/ТЭЗҮ, бусад ↔ барилга угсралт),
 * «Гэрээлсэн дүн» л, гэрээний бүх мөрөнд давтаж бичих, зөрөөгүй талбар бичигдэхгүй, Cashflow-д байхгүй талбар хөндөгдөхгүй,
 * мөргүй гэрээ хөндөгдөхгүй.
 */
import assert from 'node:assert/strict';
import { hoPkgParts, phasesOf, hoFromCf, planHoSync, planBlockBudgets, planPaidSync, isRegisterRow } from './compute.ts';
/* 2026-11-19: холбоосын багана (`bagts_kod`, `ttb_oid`) — доорх хуучин шалгуурууд тэднийг тооцохгүй (тусдаа шалгуур төгсгөлд) */
const LINK = ['bagts_kod', 'ttb_oid'];
const dropLink = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !LINK.includes(k)));
const phs = (...a) => {
  const r = planHoSync(...a);
  return { ...r, updates: r.updates.map(dropLink).filter((u) => Object.keys(u).length > 1), adds: r.adds.map(dropLink) };
};
import { buildTree } from '../projectPlan.ts';

assert.deepEqual(hoPkgParts('Багц-1'), ['1']);
assert.deepEqual(hoPkgParts('БАГЦ 1- 4'), ['1-4']);
assert.deepEqual(hoPkgParts('Багц-1-4'), ['1-4']);
assert.deepEqual(hoPkgParts('БАГЦ-10,  БАГЦ-11, БАГЦ-13, БАГЦ-15'), ['10', '11', '13', '15']);
assert.deepEqual(hoPkgParts(null), []);
/* 2026-11-05: дэд багцын зураас = цэг (хуудас «Багц 4-1» ↔ Cashflow «Багц-4.1»); өсөх хос = диапазон хэвээр */
assert.deepEqual(hoPkgParts('Багц 4-1'), ['4.1']);
assert.deepEqual(hoPkgParts('Багц-4.1'), ['4.1']);
assert.deepEqual(hoPkgParts('БАГЦ 4-2, Багц-4.1'), ['4.2', '4.1']);
assert.deepEqual(hoPkgParts('БАГЦ 1-4'), ['1-4'], 'диапазон хэвээр');
assert.deepEqual(phasesOf('ТЭЗҮ,Судалгаа'), ['ТЭЗҮ', 'Ажлын зураг төсөл', 'Төсөв'], '2026-12-07: «Төсөв» үе шат тусдаа — зургийн гэрээний олголтын хүрээнд хэвээр');
assert.deepEqual(phasesOf('ГИШСүлжээ'), ['Барилга угсралт']);
assert.deepEqual(phasesOf('Барилга угсралт'), ['Барилга угсралт']);

const cf = (o) => ({ objectid: 0, ho_dungiin_tailbar: 'Гэрээлсэн дүн', uy_shat: 'Барилга угсралт', ...o });
const cfRows = [
  cf({ objectid: 1, bagts: 'Багц-1', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 1000, geree_dun: 900, zahiramj_unet_tsaas: 600, zahiramj_borluulalt_dun: 400, guitsetgegch: 'ХХДМГК', geree_dugaar: 'Г-1', zahiramj_ognoo: 1700000000000, zahiramj_dugaar: 'А/1' }),
  cf({ objectid: 2, bagts: 'Багц-1', uy_shat: 'Ажлын зураг төсөл', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 50, geree_dun: 50 }), // зураг — барилгын гэрээнд ОРОХГҮЙ
  cf({ objectid: 3, bagts: 'Багц-1', ho_dungiin_tailbar: 'Урьдчилсан дүн', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 70 }), // гэрээлээгүй — орохгүй
  cf({ objectid: 4, bagts: 'Багц-10', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 10, geree_dun: 10, zahiramj_unet_tsaas: 6, zahiramj_borluulalt_dun: 4, guitsetgegch: 'УСУГ' }),
  cf({ objectid: 5, bagts: 'БАГЦ-11', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 20, geree_dun: 20, zahiramj_unet_tsaas: 12, zahiramj_borluulalt_dun: 8 }),
  cf({ objectid: 6, bagts: 'Багц-8', uy_shat: 'Ажлын зураг төсөл', zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 465, geree_dun: 323, zahiramj_unet_tsaas: 465, guitsetgegch: 'ЭХЭЗХ', geree_dugaar: 'З-8' }),
];
const ho = [
  { objectid: 11, geree_kod: 'Багц-1', bagts: 'Багц-1', ajliin_turul: 'Барилга угсралт', zahiramj1_dugaar: 'А/1', tosov_niit: 1000, gereet_tosov_niit: 880, tosov_unet_tsaas: 600, tosov_borluulalt: 380, hemnelt_hetrelt: 120, guitsetgegch: 'ХХДМГК', geree_dugaar: 'Г-1', zahiramj1_ognoo: '2023-11-14', zahiramj1_dugaar: 'А/1', gereet_unet_tsaas: 555, tosol_ner: 'Сэлбэ' },
  { objectid: 12, geree_kod: 'Багц-1', bagts: 'Багц-1', ajliin_turul: 'Барилга угсралт', tosov_niit: null, gereet_tosov_niit: null, dun: 5 },
  { objectid: 13, geree_kod: 'БАГЦ-10,11', bagts: 'БАГЦ-10,  БАГЦ-11', ajliin_turul: 'ГИШСүлжээ', zahiramj1_dugaar: 'А/1', tosov_niit: 30, gereet_tosov_niit: 30, tosov_unet_tsaas: 18, tosov_borluulalt: 12, hemnelt_hetrelt: 0, guitsetgegch: 'УСУГ' },
  { objectid: 14, geree_kod: 'Багц-8', bagts: 'Багц-8', ajliin_turul: 'ТЭЗҮ,Судалгаа', zahiramj1_dugaar: 'А/1', tosov_niit: 465, gereet_tosov_niit: 323, tosov_unet_tsaas: 465, hemnelt_hetrelt: 142, guitsetgegch: 'ЭХЭЗХ', geree_dugaar: 'З-8' },
  { objectid: 15, geree_kod: '', bagts: null, ajliin_turul: 'ТЭЗҮ,Судалгаа', tosov_niit: 0.5 },
  { objectid: 16, geree_kod: 'Багц-99', bagts: 'Багц-99', ajliin_turul: 'ГИШСүлжээ', tosov_niit: 1 },
];
const p = phs(ho, cfRows);

assert.deepEqual(p.matched.get('Багц-1'), [1], 'барилгын гэрээ — зөвхөн барилга угсралтын «Гэрээлсэн дүн» мөр');
assert.deepEqual(p.matched.get('БАГЦ-10,11'), [4, 5], 'нэг гэрээ хоёр багц');
assert.deepEqual(p.matched.get('Багц-8'), [6], 'ТЭЗҮ гэрээ ↔ зураг төслийн мөр');
assert.deepEqual(p.unmatched, ['Багц-99'], 'мөргүй гэрээ хөндөгдөхгүй; кодгүй мөр орохгүй');

const u11 = p.updates.find((u) => u.objectid === 11);
assert.deepEqual(u11, { objectid: 11, gereet_tosov_niit: 900, hemnelt_hetrelt: 100 }, 'зөрсөн талбар л; эх үүсвэрийн талбар (tosov_borluulalt …) · tosol_ner хөндөгдөхгүй (2026-11-17)');
const u12 = p.updates.find((u) => u.objectid === 12);
assert.equal(u12.tosov_niit, 1000, 'гэрээний бүх мөрөнд давтаж бичнэ');
assert.equal(u12.gereet_tosov_niit, 900);
assert.equal(u12.guitsetgegch, 'ХХДМГК');
assert.equal(u12.zahiramj1_dugaar, 'А/1');
assert.equal(u12.zahiramj1_ognoo, '2023-11-14', 'DateOnly — ms → «YYYY-MM-DD»');
assert.ok(!('dun' in u12), 'төлбөрийн талбар хөндөгдөхгүй');
/* BigInteger бүхэл; Integer 32 бит хэтэрвэл талбар хөндөгдөхгүй */
const big = hoFromCf([cf({ zahiramj_dugaar: 'А/1', ho_dun_zahiramj: 1000.6, geree_dun: 900.4, zahiramj_niislel_tusuv: 3_800_000_000 })]);
assert.equal(big.tosov_niit, 1001);
assert.equal(big.gereet_tosov_niit, 900);
assert.equal(big.hemnelt_hetrelt, 100, 'хэмнэлт бүхэл');
assert.ok(!('tosov_niislel_tosov' in big) && !('tosov_unet_tsaas' in big) && !('tosov_borluulalt' in big), '4 эх үүсвэр HO руу бичигдэхгүй (2026-11-17)');
assert.equal(p.updates.find((u) => u.objectid === 13), undefined, 'нийлбэр таарч байвал бичихгүй (10+20=30 · 6+12=18 · 4+8=12)');
assert.equal(p.updates.find((u) => u.objectid === 14), undefined, 'Багц-8 таарч байна');
assert.equal(p.updates.find((u) => u.objectid === 15), undefined);
assert.equal(p.updates.find((u) => u.objectid === 16), undefined);

/* 2026-11-04: бага зөрүү алгасагдахгүй (4.9 тэрбумд 4 ₮) */
{
  const c = [cf({ objectid: 70, bagts: 'Багц-5.1', geree_dun: 4_921_479_350 })];
  const h = [{ objectid: 71, geree_kod: 'Багц-5.1', bagts: 'Багц-5.1', ajliin_turul: 'ГИШСүлжээ', gereet_tosov_niit: 4_921_479_346 }];
  assert.equal(phs(h, c).updates[0].gereet_tosov_niit, 4_921_479_350, '4 ₮ зөрүү бичигдэнэ');
}
/* 2026-11-04: HO-д байхгүй гэрээ автоматаар нэмэгдэж, дараагийн удаа дахин нэмэгдэхгүй */
{
  const c = [
    cf({ objectid: 80, bagts: 'БАГЦ 1-6 БАГЦ 8-17', uy_shat: 'ТЭЗҮ', ajil_uilchilgee: 'ТЭЗҮ ажил', geree_dun: 3_553_800_000, geree_dugaar: 'Н/1', guitsetgegch: 'ББСМО', zahiramj_dugaar: 'А/9', ho_dun_zahiramj: 3_800_000_000 }),
    cf({ objectid: 81, bagts: 'БАГЦ-7.1', uy_shat: 'Ажлын зураг төсөл', geree_dun: 505_000_000, geree_dugaar: 'Х/29' }),
    cf({ objectid: 82, bagts: 'БАГЦ-7.1', geree_dun: 22_868_075_730, geree_dugaar: 'A/1291' }),
    cf({ objectid: 83, bagts: 'Багц-5.3', geree_dun: 100 }),
    cf({ objectid: 84, bagts: 'Багц-5.4', geree_dun: 200 }),
    cf({ objectid: 85, bagts: 'Багц-9', geree_dun: null }), // дүнгүй — нэмэхгүй
    cf({ objectid: 86, bagts: 'Багц-12', ho_dungiin_tailbar: 'Урьдчилсан дүн', geree_dun: 5 }), // гэрээгүй
    cf({ objectid: 87, bagts: 'Багц-13', uy_shat: 'Зөвшөөрөл', geree_dun: 7 }), // таарах үе шатгүй — үүрд нэмэгдэхээс хамгаална
    cf({ objectid: 88, bagts: 'Багц-10', geree_dun: 10, geree_dugaar: 'У/1' }),
    cf({ objectid: 89, bagts: 'Багц-11', geree_dun: 20, geree_dugaar: 'У/1' }), // нэг гэрээний дугаар
  ];
  const h = [{ objectid: 90, murun_id: 'ХО-0041', geree_kod: 'БАГЦ-7.1', bagts: 'БАГЦ-7.1', ajliin_turul: 'ГИШСүлжээ', gereet_tosov_niit: 22_868_075_730, geree_dugaar: 'A/1291' }];
  const q = phs(h, c);
  assert.deepEqual(q.adds.map((a) => a.geree_kod), ['БАГЦ 1-6 БАГЦ 8-17', 'БАГЦ-7.1 · Ажлын зураг төсөл', 'Багц-5.3', 'Багц-5.4', 'Багц-10, Багц-11']);
  assert.deepEqual(q.adds.map((a) => a.murun_id), ['ХО-0042', 'ХО-0043', 'ХО-0044', 'ХО-0045', 'ХО-0046'], 'давтагдашгүй дугаар');
  assert.deepEqual(q.adds.map((a) => a.ajliin_turul), ['ТЭЗҮ,Судалгаа', 'ТЭЗҮ,Судалгаа', 'ГИШСүлжээ', 'ГИШСүлжээ', 'ГИШСүлжээ']);
  const a0 = q.adds[0];
  assert.equal(a0.bagts, 'БАГЦ 1-6 БАГЦ 8-17');
  assert.equal(a0.tosol_ner, 'ТЭЗҮ ажил');
  assert.equal(a0.gereet_tosov_niit, 3_553_800_000);
  assert.equal(a0.tosov_niit, 3_800_000_000);
  assert.equal(a0.guitsetgegch, 'ББСМО');
  assert.equal(a0.geree_dugaar, 'Н/1');
  assert.ok(!('dun' in a0), 'төлбөр бичихгүй');
  assert.equal(q.adds[4].gereet_tosov_niit, 30, 'нэг дугаартай мөрүүд нэг гэрээ');
  /* Нэмсний дараа: бүгд таарч, шинэ мөр нэмэхгүй, засвар гарахгүй */
  const again = phs([...h, ...q.adds.map((a, i) => ({ objectid: 100 + i, ...a }))], c);
  assert.deepEqual(again.adds, [], 'дахин нэмэгдэхгүй');
  assert.deepEqual(again.updates, [], 'нэмсэн мөр зөрүүгүй');
  assert.deepEqual(again.matched.get('БАГЦ-7.1'), [82], 'барилгын гэрээ зураг төслийн мөрийг авахгүй');
  assert.deepEqual(again.matched.get('БАГЦ-7.1 · Ажлын зураг төсөл'), [81]);
  /* Зэрэг нэмсэн давхар мөр (ижил код) — нэг гэрээнд нэгтгэгдэнэ */
  const dup = phs([...h, ...q.adds.map((a, i) => ({ objectid: 100 + i, ...a })), { objectid: 200, ...q.adds[2] }], c);
  assert.deepEqual(dup.adds, [], 'давхар мөр шинэ гэрээ үүсгэхгүй');
}

/* 2026-11-04: багцын дүн өөрчлөгдөхөд блокууд хувиар дагана */
{
  const pkg = (own, a, b, c) => buildTree([
    { objectid: 1, dd_kod: '5', etseg_kod: null, tuvshin: 0, uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга' },
    { objectid: 2, dd_kod: '5.1', etseg_kod: '5', tuvshin: 1, uy_shat: 'Барилга угсралт', bagts: 'Багц-1', ajil_uilchilgee: 'Багц', cashflow_id: 11, ho_dun_geree: own },
    { objectid: 3, dd_kod: '5.1.1', etseg_kod: '5.1', tuvshin: 2, uy_shat: 'Барилга угсралт', bagts: 'Багц-1', blok: '5/1', ajil_uilchilgee: '9 давхар', ho_dun_geree: a },
    { objectid: 4, dd_kod: '5.1.2', etseg_kod: '5.1', tuvshin: 2, uy_shat: 'Барилга угсралт', bagts: 'Багц-1', blok: '5/2', ajil_uilchilgee: '12 давхар', ho_dun_geree: b },
    { objectid: 5, dd_kod: '5.1.3', etseg_kod: '5.1', tuvshin: 2, uy_shat: 'Барилга угсралт', bagts: 'Бүгд', ajil_uilchilgee: 'Газар шороо', ho_dun_geree: c },
  ]);
  assert.deepEqual(planBlockBudgets(pkg(1000, 300, 600, 100)), [], 'нийлбэр таарч байвал бичихгүй');
  assert.deepEqual(planBlockBudgets(pkg(1000.4, 300, 600, 100)), [], '1 ₮ хүрэхгүй зөрүү — бичихгүй');
  const u = planBlockBudgets(pkg(2000, 300, 600, 100));
  assert.deepEqual(u.map((x) => [x.objectid, x.ho_dun_geree]), [[3, 600], [4, 1200], [5, 200]], 'харьцаа хэвээр, 2 дахин');
  const r = planBlockBudgets(pkg(1001, 333, 333, 334));
  assert.equal(r.reduce((a, x) => a + x.ho_dun_geree, 0), 1001, 'бөөрөнхийллийн дараа нийлбэр яг тэнцүү');
  const applied = pkg(1001, ...r.map((x) => x.ho_dun_geree));
  assert.deepEqual(planBlockBudgets(applied), [], 'бичсний дараа дахин бичихгүй');
  /* Дэд гэрээтэй мөр — хамаарахгүй; дэд мөр дүнгүй бол хамаарахгүй */
  const contracts = buildTree([
    { objectid: 1, dd_kod: '5', etseg_kod: null, tuvshin: 0, uy_shat: 'Барилга угсралт', ajil_uilchilgee: 'Барилга' },
    { objectid: 2, dd_kod: '5.1', etseg_kod: '5', tuvshin: 1, uy_shat: 'Барилга угсралт', cashflow_id: 11, ho_dun_geree: 500, ajil_uilchilgee: 'Гэрээ' },
    { objectid: 3, dd_kod: '5.1.1', etseg_kod: '5.1', tuvshin: 2, uy_shat: 'Барилга угсралт', cashflow_id: 12, ho_dun_geree: 100, ajil_uilchilgee: 'Дэд гэрээ' },
  ]);
  assert.deepEqual(planBlockBudgets(contracts), [], 'өөр гэрээг хөндөхгүй');
}

/* 2026-11-04: IPC-ийн `dun` гэрээний мөрийн `olgoson_dun`, `urdchilgaa_dun`-д автоматаар орно */
{
  const c = [
    cf({ objectid: 1, bagts: 'Багц-10', geree_dun: 60, geree_dugaar: 'У/1' }),
    cf({ objectid: 2, bagts: 'БАГЦ-11', geree_dun: 40, geree_dugaar: 'У/1', olgoson_dun: 7 }),
    cf({ objectid: 3, bagts: 'Багц-2', geree_dun: 500 }),
    cf({ objectid: 4, bagts: 'Багц-3', geree_dun: 80, olgoson_dun: 9, urdchilgaa_dun: 9 }), // төлбөргүй болсон
  ];
  const row = (o) => ({ geree_kod: 'У', bagts: 'Багц-10', ajliin_turul: 'ГИШСүлжээ', tulult_turul: 'Гүйцэтгэл', ...o });
  const h = [
    row({ objectid: 1, murun_id: 'ХО-1', dun: 30, tulult_turul: 'Урьдчилгаа төлбөр' }),
    row({ objectid: 2, murun_id: 'ХО-2', bagts: 'БАГЦ-11', dun: 20, tulult_turul: 'Урьдчилгаа төлбөр' }),
    row({ objectid: 3, murun_id: 'ХО-3', dun: 10 }),
    row({ objectid: 4, murun_id: 'AUTO|БАГЦ10|2026-01-01', dun: null, ipc_tuluv: 'Гүйцэтгэл' }), // олгоогүй — тоологдохгүй
    row({ objectid: 5, murun_id: 'ХО-5', geree_kod: 'Б2', bagts: 'Багц-2', ajliin_turul: 'Барилга угсралт', dun: 200, tulult_turul: 'Урьдчилгаа төлбөр' }),
    row({ objectid: 6, murun_id: 'ХО-6', geree_kod: 'Б2', bagts: 'Багц 2', ajliin_turul: 'Барилга угсралт', dun: 50 }),
    row({ objectid: 7, murun_id: 'ХО-7', dun: -10 }), // цуцлалтын сөрөг мөр
    row({ objectid: 8, murun_id: 'ХО-8', geree_kod: 'Б3', bagts: 'Багц-3', ajliin_turul: 'Барилга угсралт', dun: null }),
  ];
  const q = planPaidSync(h, c);
  assert.deepEqual(q.unassigned, []);
  const by = new Map(q.updates.map((u) => [u.objectid, u]));
  assert.deepEqual(by.get(1), { objectid: 1, olgoson_dun: 30, urdchilgaa_dun: 30 }, 'багцын мөр өөрийн багцын дүнг авна; 30 + 10 − 10');
  assert.deepEqual(by.get(2), { objectid: 2, olgoson_dun: 20, urdchilgaa_dun: 20 });
  assert.deepEqual(by.get(3), { objectid: 3, olgoson_dun: 250, urdchilgaa_dun: 200 }, 'нэг багцтай гэрээ — бичиглэл зөрсөн мөр ч орно');
  assert.deepEqual(by.get(4), { objectid: 4, olgoson_dun: null, urdchilgaa_dun: null }, 'төлбөргүй бол хоосолно');
  /* Олон багц нэг мөрөнд — гэрээний дүнгийн жингээр хуваагдана (60 : 40), төлбөр хасагдахгүй */
  const un = planPaidSync([row({ objectid: 9, murun_id: 'ХО-0044', bagts: 'Багц-10, БАГЦ-11', dun: 5 })], c.slice(0, 2));
  assert.deepEqual(un.unassigned, []);
  assert.deepEqual(un.updates.map((u) => u.olgoson_dun), [3, 2], 'дүн жингээр, нийлбэр бүтэн');
  /* Гэрээний мөр огт олдоогүй — оноогдоогүй хэвээр */
  const none = planPaidSync([row({ objectid: 9, murun_id: 'ХО-0045', geree_kod: 'Алга', bagts: 'Багц-99', dun: 5 })], c.slice(0, 2));
  assert.deepEqual(none.unassigned, ['ХО-0045']);
  /* Цуцлагдсан гэрээг AUTO мөр сэргээхгүй */
  const dead = phs([
    row({ objectid: 20, murun_id: 'ХО-20', geree_kod: 'Ц', bagts: 'Багц-10', ipc_tuluv: 'Цуцлагдсан' }),
    row({ objectid: 21, murun_id: 'AUTO|БАГЦ10|2026-01-02', geree_kod: 'Ц', bagts: 'Багц-10', ipc_tuluv: 'Гүйцэтгэл' }),
  ], c.slice(0, 2));
  assert.equal(dead.matched.has('Ц'), false, 'AUTO мөртэй ч цуцлагдсан хэвээр');
  /* Дахин бичихгүй */
  const done = c.map((r) => { const u = by.get(r.objectid); return u ? { ...r, ...u } : r; });
  assert.deepEqual(planPaidSync(h, done).updates, [], 'зөрүүгүй бол бичихгүй');
  /* Багц бүрээр задарсан мөрүүд — гэрээ бүх багцаа олно */
  assert.deepEqual(phs(h, c).matched.get('У'), [1, 2], 'эхний мөрөөр биш, бүх мөрийн багцаар');
}

/* 2026-11-06: цуцлагдсан багцыг дахин гэрээлэхэд шинэ гэрээ IPC-д нэмэгдэнэ */
{
  const dead = [
    { objectid: 1, murun_id: 'ХО-0001', geree_kod: 'Багц-6.1', bagts: 'Багц-6.1', ajliin_turul: 'ГИШСүлжээ', geree_dugaar: 'Н/1', ipc_tuluv: 'Цуцлагдсан' },
  ];
  const fresh = cf({ objectid: 7, bagts: 'Багц-6.1', geree_dun: 500, geree_dugaar: 'Н/2' });
  const p1 = phs(dead, [fresh]);
  assert.equal(p1.adds.length, 1, 'өөр дугаартай мөр цуцлагдсан гэрээнийх биш');
  assert.equal(p1.adds[0].geree_kod, 'Багц-6.1 · Барилга угсралт', 'цуцлагдсан гэрээний кодтой давхцахгүй');
  assert.equal(p1.adds[0].geree_dugaar, 'Н/2');
  const after = [...dead, { objectid: 2, ...p1.adds[0] }];
  const p2 = phs(after, [fresh]);
  assert.deepEqual(p2.adds, [], 'дахин нэмэгдэхгүй');
  assert.deepEqual(p2.matched.get('Багц-6.1 · Барилга угсралт'), [7]);
  assert.equal(p2.matched.has('Багц-6.1'), false);
  /* Гаднаас цуцалсан: мөрийн дугаар ижил хэвээр — эзэнтэй, шинэ гэрээ үүсэхгүй */
  assert.deepEqual(phs(dead, [cf({ objectid: 7, bagts: 'Багц-6.1', geree_dun: 500, geree_dugaar: 'Н/1' })]).adds, []);
  /* Дугааргүй цуцлагдсан гэрээ ба дугааргүй мөр — мөн эзэнтэй */
  const noNo = [{ ...dead[0], geree_dugaar: null }];
  assert.deepEqual(phs(noNo, [cf({ objectid: 7, bagts: 'Багц-6.1', geree_dun: 500 })]).adds, []);
}
/* 2026-11-06: шинэ дугаартай мөр байгаа гэрээний мөнгөнд нийлэхгүй; дугаар зассан нь шинэ гэрээ үүсгэхгүй */
{
  const head = { objectid: 1, murun_id: 'ХО-0032', geree_kod: 'Багц-1-4', bagts: 'Багц-1-4', ajliin_turul: 'ТЭЗҮ,Судалгаа', geree_dugaar: 'Х/81', gereet_tosov_niit: 100 };
  const old = cf({ objectid: 2, bagts: 'БАГЦ 1- 4', uy_shat: 'Ажлын зураг төсөл', geree_dun: 100, geree_dugaar: 'Х/81' });
  const add = cf({ objectid: 3, bagts: 'БАГЦ 1- 4', uy_shat: 'Ажлын зураг төсөл', geree_dun: 40, geree_dugaar: 'Х/99' });
  const q1 = phs([head], [old, add]);
  assert.deepEqual(q1.matched.get('Багц-1-4'), [2], 'шинэ дугаартай мөр нийлэхгүй');
  assert.equal(q1.updates.length, 0, 'байгаа гэрээний дүн өөрчлөгдөхгүй');
  assert.equal(q1.adds.length, 1, 'шинэ гэрээ тусдаа');
  assert.equal(q1.adds[0].gereet_tosov_niit, 40);
  const q2 = phs([head, { objectid: 9, ...q1.adds[0] }], [old, add]);
  assert.deepEqual(q2.adds, [], 'дахин нэмэгдэхгүй');
  assert.deepEqual(q2.matched.get('Багц-1-4'), [2]);
  assert.deepEqual(q2.matched.get(q1.adds[0].geree_kod), [3]);
  /* 182-т дугаар зассан: гэрээ мөрөө алдахгүй, шинэ дугаар IPC-д бичигдэнэ, төлбөр оноогдсон хэвээр */
  const edited = cf({ objectid: 2, bagts: 'БАГЦ 1- 4', uy_shat: 'Ажлын зураг төсөл', geree_dun: 100, geree_dugaar: 'Х/81-А' });
  const q3 = phs([head], [edited]);
  assert.deepEqual(q3.matched.get('Багц-1-4'), [2]);
  assert.deepEqual(q3.adds, []);
  assert.equal(q3.updates[0].geree_dugaar, 'Х/81-А');
  /* …гэхдээ өөр гэрээний дугаартай мөрийг авахгүй */
  const other = { ...head, objectid: 5, geree_kod: 'Өөр', geree_dugaar: 'Х/99', gereet_tosov_niit: 40 };
  const q4 = phs([head, other], [edited, add]);
  assert.deepEqual(q4.matched.get('Багц-1-4'), [2]);
  assert.deepEqual(q4.matched.get('Өөр'), [3]);
  /* Дугааргүй хамт мөр байсан ч дугаар засагдсан мөр гэрээндээ үлдэнэ (шинэ гэрээ үүсэхгүй, гэрээний дүн хасагдахгүй) */
  const blank = cf({ objectid: 4, bagts: 'БАГЦ 1- 4', uy_shat: 'Ажлын зураг төсөл', geree_dun: 20 });
  const q5 = phs([head], [edited, blank]);
  assert.deepEqual(q5.matched.get('Багц-1-4'), [2, 4]);
  assert.deepEqual(q5.adds, []);
  assert.equal(q5.updates[0].geree_dugaar, 'Х/81-А');
  /* Дугаартай мөр нь хэвээр бол дугааргүй мөр гэрээнд нэмэгдсэн хэвээр */
  assert.deepEqual(phs([head], [old, blank]).matched.get('Багц-1-4'), [2, 4]);
}
/* 2026-11-06: ижил багцыг гурав дахь удаа гэрээлэхэд код нь цуцлагдсан гэрээнийхтэй нийлэхгүй */
{
  const base = { bagts: 'Багц-6.1', ajliin_turul: 'ГИШСүлжээ', ipc_tuluv: 'Цуцлагдсан' };
  const dead = [
    { objectid: 1, murun_id: 'ХО-0001', geree_kod: 'Багц-6.1', geree_dugaar: 'Н/1', ...base },
    { objectid: 2, murun_id: 'ХО-0002', geree_kod: 'Багц-6.1 · Барилга угсралт', geree_dugaar: 'Н/2', ...base },
  ];
  const third = cf({ objectid: 7, bagts: 'Багц-6.1', geree_dun: 500, geree_dugaar: 'Н/3' });
  const p1 = phs(dead, [third]);
  assert.equal(p1.adds.length, 1);
  assert.equal(p1.adds[0].geree_kod, 'Багц-6.1 · Барилга угсралт · Н/3');
  const p2 = phs([...dead, { objectid: 3, ...p1.adds[0] }], [third]);
  assert.deepEqual(p2.adds, [], 'дахин нэмэгдэхгүй');
  assert.deepEqual(p2.updates, [], 'цуцлагдсан гэрээний мөр хөндөгдөхгүй');
  assert.deepEqual(p2.matched.get('Багц-6.1 · Барилга угсралт · Н/3'), [7]);
  /* Нэг удаад хоёр шинэ гэрээ ижил багцад — тус тусдаа */
  const two = phs([dead[0]], [third, cf({ objectid: 8, bagts: 'Багц-6.1', geree_dun: 30, geree_dugaar: 'Н/4' })]);
  assert.equal(new Set(two.adds.map((a) => a.geree_kod)).size, 2);
}


/* 2026-11-18 ЗУРГИЙН ГЭРЭЭ = НЭГ БАРИМТЫН МӨР: дугааргүй зургийн гэрээ багцынхаа бүх баримтыг авахгүй — нэрээрээ ганц мөр */
{
  const d = (o) => cf({ uy_shat: 'Ажлын зураг төсөл', bagts: 'Багц 2', ...o });
  const rows = [
    d({ objectid: 11, ajil_uilchilgee: 'Архитектур', geree_dun: 100 }),
    d({ objectid: 12, ajil_uilchilgee: 'Бүтээц', geree_dun: 200 }),
    d({ objectid: 13, ajil_uilchilgee: 'Бүтээц', geree_dun: 300 }),
  ];
  const first = phs([], rows);
  assert.deepEqual(first.adds.map((a) => a.geree_kod), ['Багц 2 · Ажлын зураг төсөл · oid:11', 'Багц 2 · Ажлын зураг төсөл · oid:12', 'Багц 2 · Ажлын зураг төсөл · oid:13'],
    'зургийн гэрээний код үргэлж мөрийн дугаартай');
  assert.deepEqual(first.adds.map((a) => a.gereet_tosov_niit), [100, 200, 300], 'гэрээ бүр ӨӨРИЙН баримтын дүнтэй');
  /* 2026-11-19: «Ажлын үнэ» нь «Төлбөрийн акт»-д гэрээний дүн БА олгосон дүн («Олгосон» төлөвтэй) */
  assert.deepEqual(first.adds.map((a) => [a.dun, a.ipc_tuluv]), [[100, 'Олгосон'], [200, 'Олгосон'], [300, 'Олгосон']]);
  /* хуучин код (мөрийн дугааргүй), багцын нийлбэр бичигдсэн гэрээнүүд — өөрийн мөрийн дүн рүү засагдана */
  const ho = [
    { objectid: 1, murun_id: 'ХО-0101', geree_kod: 'Багц 2', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Архитектур', gereet_tosov_niit: 600, dun: 40 },
    { objectid: 2, murun_id: 'ХО-0102', geree_kod: 'Багц 2 · Ажлын зураг төсөл', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Бүтээц', gereet_tosov_niit: 600 },
    { objectid: 3, murun_id: 'ХО-0103', geree_kod: 'Багц 2 · Ажлын зураг төсөл · oid:13', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Бүтээц', gereet_tosov_niit: 600, dun: 7 },
  ];
  const p = phs(ho, rows);
  assert.deepEqual([...p.matched], [['Багц 2', [11]], ['Багц 2 · Ажлын зураг төсөл', [12]], ['Багц 2 · Ажлын зураг төсөл · oid:13', [13]]], 'ижил нэртэй хоёр баримт — нэг мөр нэг гэрээ');
  assert.deepEqual(p.updates.map((u) => [u.objectid, u.gereet_tosov_niit, u.dun, u.ipc_tuluv]), [[1, 100, 100, 'Олгосон'], [2, 200, 200, 'Олгосон'], [3, 300, 300, 'Олгосон']],
    'гэрээний дүн ба олгосон дүн хоёулаа өөрийн баримтын «Ажлын үнэ»');
  assert.deepEqual(p.adds, []);
  const paid = planPaidSync(ho, rows);
  assert.deepEqual(paid.updates, [], 'бүртгэлийн мөрийн олгосон дүнг төлбөрийн акт дарж бичихгүй — эх нь бүртгэл');
  /* тогтвортой: бичигдсэний дараа засваргүй; акттай мөрийн төлбөр хөндөгдөхгүй; үнэ өөрчлөгдвөл дагана */
  const done = ho.map((h) => ({ ...h, ...(p.updates.find((u) => u.objectid === h.objectid) ?? {}) }));
  assert.deepEqual(phs(done, rows).updates, []);
  const acted = done.map((h) => (h.objectid === 1 ? { ...h, ipc_dugaar: 1, dun: 60 } : h));
  assert.deepEqual(phs(acted, rows).updates, [], 'акт үүсгэсэн мөрийн дүнг дарахгүй');
  const repriced = phs(done, rows.map((x) => (x.objectid === 12 ? { ...x, geree_dun: 250 } : x)));
  assert.deepEqual(repriced.updates, [{ objectid: 2, gereet_tosov_niit: 250, dun: 250 }]);
  assert.deepEqual([isRegisterRow(rows[0]), isRegisterRow(cfRows[0]), isRegisterRow({ ...rows[0], geree_dugaar: 'З/1' })], [true, false, false]);
  /* баримтын нэр өөрчлөгдсөн — кодын мөрийн дугаараар олно, гэрээний нэр дагана */
  const renamed = rows.map((r) => (r.objectid === 13 ? { ...r, ajil_uilchilgee: 'Суурь' } : r));
  const r2 = phs(ho, renamed);
  assert.deepEqual(r2.matched.get('Багц 2 · Ажлын зураг төсөл · oid:13'), [13]);
  assert.ok(r2.updates.some((u) => u.objectid === 3 && u.tosol_ner === 'Суурь'));
  assert.deepEqual(r2.adds, [], 'нэр өөрчлөгдөхөд давхар гэрээ үүсэхгүй');
  /* цуцлагдсан зургийн гэрээ зөвхөн өөрийн мөрийг эзэмшинэ — бусад баримтын гэрээг хаахгүй */
  const dead = phs([{ ...ho[0], ipc_tuluv: 'Цуцлагдсан' }], rows);
  assert.deepEqual(dead.adds.map((a) => a.tosol_ner), ['Бүтээц', 'Бүтээц']);
  /* дугаартай зургийн гэрээ хуучнаараа — дугаараар олон мөр */
  const numbered = rows.map((r) => ({ ...r, geree_dugaar: 'З/1' }));
  const n = phs([{ objectid: 9, murun_id: 'ХО-0200', geree_kod: 'Багц 2', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', geree_dugaar: 'З/1' }], numbered);
  assert.deepEqual(n.matched.get('Багц 2'), [11, 12, 13]);
}

/* 2026-11-23: зургийн мөр барилгын гэрээтэй ИЖИЛ кодтой — тусдаа бүлэг; барилгын гэрээний дугаар, дүн зургийн мөрт бичигдэхгүй */
{
  const hoM = [
    { objectid: 1, murun_id: 'ХО-0007', geree_kod: 'Багц-3.1', bagts: 'Багц-3.1', ajliin_turul: 'Барилга угсралт', geree_dugaar: 'Г-31' },
    { objectid: 2, murun_id: 'AUTO|БАГЦ31|2026-09-04', geree_kod: 'Багц-3.1', bagts: 'Багц-3.1', ajliin_turul: null },
    { objectid: 3, murun_id: 'ХО-0077', geree_kod: 'Багц-3.1', bagts: 'Багц-3.1', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Загвар зураг: Багц 3-1' },
  ];
  const cfM = [
    cf({ objectid: 50, bagts: 'Багц-3.1', geree_dugaar: 'Г-31', ho_dun_zahiramj: 1000, geree_dun: 900, guitsetgegch: 'Барилгачин' }),
    cf({ objectid: 51, bagts: 'Багц-3.1', uy_shat: 'Ажлын зураг төсөл', ajil_uilchilgee: 'Загвар зураг: Багц 3-1', geree_dun: 7 }),
  ];
  const pm = planHoSync(hoM, cfM);
  assert.deepEqual(pm.matched.get('Багц-3.1'), [50], 'барилгын гэрээ зөвхөн өөрийн мөртэй');
  const u3 = pm.updates.find((u) => u.objectid === 3) ?? {};
  assert.ok(u3.geree_dugaar !== 'Г-31' && u3.guitsetgegch !== 'Барилгачин' && u3.gereet_tosov_niit !== 900, 'зургийн мөрт барилгын гэрээний мэдээлэл бичигдэхгүй');
  assert.ok((pm.updates.find((u) => u.objectid === 2) ?? {}).geree_dugaar === 'Г-31', 'төрөлгүй (автомат гүйцэтгэлийн) мөр барилгын гэрээтэй хамт');
  assert.equal(pm.adds.length, 0, 'зураг өөрийн гэрээтэйгээ таарсан — давхар гэрээ үүсэхгүй');
}

const w = hoFromCf([cfRows[3], cfRows[4]]);
assert.equal(w.tosov_niit, 30);
assert.equal(w.guitsetgegch, 'УСУГ', 'бичвэр — эхний утгатай мөрөөс');
assert.ok(!('tosov_niislel_tosov' in w), 'эх үүсвэрийн талбар гарахгүй');

/* 2026-11-19: холбоосын багана — багцын код ба ганц мөртэй гэрээний «Төсөл төлөвлөгөө биелэлт»-ийн мөр */
{
  const { pkgCodeOf } = await import('./compute.ts');
  assert.deepEqual(['Багц 4-1', 'БАГЦ-4.1', '4.1', 'Багц 6.1, 6.2', 'Багц 1-4', 'Тухайлсан', null].map(pkgCodeOf), ['4.1', '4.1', '4.1', '6.1,6.2', '1-4', null, null]);
  const raw = planHoSync(ho, cfRows);
  const u11 = raw.updates.find((u) => u.objectid === 11);
  assert.deepEqual([u11.bagts_kod, u11.ttb_oid], ['1', 1], 'ганц мөртэй гэрээ — мөрийн objectid ба багцын код');
  const u13 = raw.updates.find((u) => u.objectid === 13);
  assert.deepEqual([u13.bagts_kod, u13.ttb_oid ?? null], ['10,11', null], 'хоёр мөртэй гэрээ — код нь хоёр багц, мөр тодорхойгүй');
}
console.log('hoSync.compute: ok');

/* 2026-11-19: зургийн гэрээ хадгалсан `ttb_oid`-оороо мөрөө олно — баримтын нэр өөрчлөгдсөн ч */
{
  const d = (o) => ({ objectid: 0, ho_dungiin_tailbar: 'Гэрээлсэн дүн', uy_shat: 'Ажлын зураг төсөл', bagts: 'Багц 2', ...o });
  const rows = [d({ objectid: 41, ajil_uilchilgee: 'Шинэ нэр', geree_dun: 100 }), d({ objectid: 42, ajil_uilchilgee: 'Өөр', geree_dun: 50 })];
  const ho = [{ objectid: 1, murun_id: 'ХО-0500', geree_kod: 'Багц 2 · Ажлын зураг төсөл · oid:999', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Хуучин нэр', ttb_oid: 41 }];
  const p = planHoSync(ho, rows);
  assert.deepEqual(p.matched.get('Багц 2 · Ажлын зураг төсөл · oid:999'), [41], 'ttb_oid-оор — нэр, кодын дугаар таарахгүй ч');
}
/* 2026-11-23 (аудит): хоёр компьютер ижил гэрээний толгой мөрийг зэрэг нэмсэн — хожуу (их objectid) нь өөрийгөө устгана */
{
  const { dupAddsToDelete } = await import('./compute.ts');
  const h = (objectid, geree_kod) => ({ objectid, geree_kod });
  const rows = [h(50, 'Багц 2 · oid:9'), h(51, 'Багц 2 · oid:9'), h(52, 'Багц 3 · oid:7')];
  assert.deepEqual(dupAddsToDelete(rows, [51, 52]), [51], 'минийх (51) хожуу — устгана; давхцалгүй 52 үлдэнэ');
  assert.deepEqual(dupAddsToDelete(rows, [50]), [], 'минийх (50) эрт — нөгөө тал өөрийгөө устгана');
  assert.deepEqual(dupAddsToDelete(rows, [50, 51]), [], 'хоёулаа минийх — устгахгүй');
  console.log('✅ HO синк: зэрэг нэмсэн давхар толгой мөрөөс нэг л үлдэнэ');
}

/* 2026-11-27: «Зургийн бүртгэл»-ийн «Ажлын үнэ» арилсан / баримт устсан — бүртгэлээс бичсэн олгосон дүн хоосорно */
{
  const d = (o) => ({ objectid: 0, ho_dungiin_tailbar: 'Гэрээлсэн дүн', uy_shat: 'Ажлын зураг төсөл', bagts: 'Багц 2', ...o });
  const other = d({ objectid: 42, ajil_uilchilgee: 'Өөр', geree_dun: 50 });
  /* «Өөр» баримт өөрийн гэрээтэй (нэрээр эзэмшинэ) — ганц үлдсэн мөрийг устсан баримтын гэрээ авахгүй */
  const hoO = { objectid: 2, murun_id: 'ХО-0601', geree_kod: 'Багц 2 · Ажлын зураг төсөл · oid:42', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Өөр', ttb_oid: 42, gereet_tosov_niit: 50, bagts_kod: '2', dun: 50, ipc_tuluv: 'Олгосон' };
  const sync = (h, c) => planHoSync([...h, hoO], c);
  const hoR = { objectid: 1, murun_id: 'ХО-0600', geree_kod: 'Багц 2 · Ажлын зураг төсөл · oid:41', bagts: 'Багц 2', ajliin_turul: 'ТЭЗҮ,Судалгаа', tosol_ner: 'Архитектур', ttb_oid: 41, dun: 100, ipc_tuluv: 'Олгосон', guilgee_ognoo: '2026-05-01' };
  const live = sync([hoR], [d({ objectid: 41, ajil_uilchilgee: 'Архитектур', geree_dun: 100 }), other]);
  assert.ok(!live.updates.some((u) => 'dun' in u), 'үнэтэй үед хэвээр');
  /* баримт устсан (эсвэл үнэгүй тул 182-оос уншигдаагүй) */
  const gone = sync([hoR], [other]);
  assert.deepEqual(gone.updates, [{ objectid: 1, dun: null, ipc_tuluv: null }], 'олгосон дүн ба «Олгосон» хоосорно, огноо хэвээр');
  /* үнэгүй бүртгэлийн мөр уншигдсан (тэмдэглэгээгүй) */
  assert.deepEqual(sync([hoR], [d({ objectid: 41, ajil_uilchilgee: 'Архитектур', ho_dungiin_tailbar: null, geree_dun: null }), other]).updates,
    [{ objectid: 1, dun: null, ipc_tuluv: null }]);
  /* тэмдэглэгээ үлдсэн ч үнэгүй — таарсан мөрөөс ч хоосорно */
  const unpriced = sync([hoR], [d({ objectid: 41, ajil_uilchilgee: 'Архитектур', geree_dun: null }), other]);
  assert.deepEqual(unpriced.updates.filter((u) => 'dun' in u).map((u) => [u.objectid, u.dun, u.ipc_tuluv]), [[1, null, null]]);
  /* бусад төлбөрийг хөндөхгүй */
  assert.deepEqual(sync([{ ...hoR, ipc_dugaar: 1 }], [other]).updates, [], 'акт үүсгэсэн гэрээ');
  assert.deepEqual(sync([{ ...hoR, ttb_oid: null, geree_kod: 'Багц 2 · Ажлын зураг төсөл' }], [other]).updates, [], 'бүртгэлийн холбоосгүй хуучин гэрээ');
  assert.deepEqual(sync([hoR], [d({ objectid: 41, ajil_uilchilgee: 'Архитектур', geree_dun: 100, geree_dugaar: 'З/1' }), other]).updates.filter((u) => 'dun' in u), [], 'гэрээний дугаартай болсон мөр — актаар явна');
  assert.deepEqual(sync([hoR], []).updates, [], '182 уншигдаагүй (хоосон) бол хөндөхгүй');
  assert.deepEqual(sync([{ ...hoR, dun: null, ipc_tuluv: null }], [other]).updates, [], 'аль хэдийн хоосон — засваргүй');
  console.log('✅ HO синк: бүртгэлийн үнэ арилсан/баримт устсан — олгосон дүн хоосорно');
}

/* 2026-11-27: 185 → 182 олгосон дүн 2 оронтой бутархайн нарийвчлалаар (0.5 ₮-өөс бага зөрүүг алгасахгүй) */
{
  const cfP = [cf({ objectid: 70, bagts: 'Багц-7', geree_dugaar: 'Г-7', geree_dun: 1000, olgoson_dun: 100 })];
  const hoP = [{ objectid: 1, murun_id: 'ХО-0700', geree_kod: 'Багц-7', bagts: 'Багц-7', ajliin_turul: 'Барилга угсралт', geree_dugaar: 'Г-7', dun: 100.3 }];
  assert.deepEqual(planPaidSync(hoP, cfP).updates, [{ objectid: 70, olgoson_dun: 100.3 }], '0.30 ₮-ийн зөрүү бичигдэнэ');
  assert.deepEqual(planPaidSync([{ ...hoP[0], dun: 100.004 }], cfP).updates, [], '0.005-аас бага зөрүү — засваргүй');
  const three = [0.1, 0.2, 99.7].map((dun, i) => ({ ...hoP[0], objectid: i + 1, dun }));
  assert.deepEqual(planPaidSync(three, cfP).updates, [], 'хөвөгч нийлбэр (0.1 + 0.2 + 99.7) 100 гэж бичигдэнэ');
  console.log('✅ HO синк: олгосон дүн 2 оронтой');
}
