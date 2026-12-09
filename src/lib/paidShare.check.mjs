/**
 * «ОЛГОСОН ÷ ГЭРЭЭЛСЭН ДҮН» — ПОРТАЛЫН НЭГ ТОДОРХОЙЛОЛТ (2026-10-01, «хэрэглэгч: бүгдийг зас»).
 *
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/paidShare.check.mjs
 *
 * Хамгаалах алдаа: «IPC» хуудас · ТУХ 26.47% (HO-ийн гэрээт дүн), Тайлан · удирдлагын
 * тайлан · CEO карт 26.01% (Cashflow-ийн гэрээлсэн дүн) — нэг үзүүлэлт, хоёр тоо.
 *  1. `paidShareOf` — тоологч = гэрээлсэн багцын олголт, хуваарь = Cashflow CONTRACTED ∧ inTotal.
 *  2. Ижил оролтод бүх дуудагч (CEO карт · «IPC» толгой · томьёо) ЯГ нэг утга.
 *  3. Дуудагч файлууд томьёогоо ДАХИН бичээгүй — `paidShare`-ээс импортолно.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paidShareOf, paidPctOf, PAID_SHARE_CONTRACTED } from './paidShare.ts';
import { ipcHeadShare, ipcTotals, contractBlocks } from './ipcTable.ts';
import { groupHo } from './ipc.ts';
import { computeIpc } from './ceo/ipc.ts';
import { pct } from './format.ts';
import { CONTRACTED } from './gdash.ts';

let n = 0;
const ok = (name, fn) => { fn(); n += 1; console.log('  ✓', name); };
const near = (a, b, msg) => assert.ok(a != null && b != null && Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} ≉ ${b}`);

/* ── Хуурамч өгөгдөл ──
   Cashflow: Багц 1 (гэрээлсэн 800), Багц 2 (гэрээлсэн 1200), Багц 3 (гэрээгүй — төсөв л),
             5-р хэсгийн мөр (inTotal-аас ГАДУУР, гэрээлсэн 999 — хуваарьт орохгүй).
   HO: Багц-1 200 + 100, Багц-2 300, Багц-3 50 (гэрээгүй багц), «Багц-1-4» 40 (диапазон),
       `dun` хоосон мөр (алгасна). HO-ийн гэрээт дүн (gereet_tosov_niit) нь Cashflow-оос ӨӨР. */
const CF = (o) => ({
  objectid: o.oid, bagts: o.pkg, bagts2: o.pkg2 ?? null, bagts_tuvshin1: o.sec ?? '2',
  ho_dungiin_tailbar: o.note ?? '', geree_dun: o.contract ?? null, ho_dun_geree: o.cost ?? null, olgoson_dun: o.paid ?? null,
});
const cf = [
  CF({ oid: 1, pkg: 'БАГЦ-1', note: CONTRACTED, contract: 800, paid: 300 }),
  CF({ oid: 2, pkg: 'БАГЦ-2', note: CONTRACTED, contract: 1200, paid: 300 }),
  CF({ oid: 3, pkg: 'БАГЦ-3', note: 'Урьдчилсан тооцоо', contract: 500, cost: 600 }),
  CF({ oid: 4, pkg: 'БАГЦ-9', note: CONTRACTED, contract: 999, sec: '5' }),
];
const HO = (o) => ({
  objectid: o.oid, geree_kod: o.code, bagts: o.pkg, dun: o.dun, ipc_dugaar: o.no ?? null,
  tulult_turul: 'Гүйцэтгэл', gereet_tosov_niit: o.ct ?? null, tosov_niit: null, guilgee_ognoo: null,
});
const ho = [
  HO({ oid: 1, code: 'Багц-1', pkg: 'Багц-1', dun: 200, no: 1, ct: 780 }),
  HO({ oid: 2, code: 'Багц-1', pkg: 'Багц-1', dun: 100, no: 2, ct: 780 }),
  HO({ oid: 3, code: 'Багц-2', pkg: 'Багц-2', dun: 300, no: 1, ct: 1190 }),
  HO({ oid: 4, code: 'Багц-3', pkg: 'Багц-3', dun: 50, no: 1, ct: null }),
  HO({ oid: 5, code: 'Багц-1-4', pkg: 'Багц-1-4', dun: 40, no: 1, ct: null }),
  HO({ oid: 6, code: 'Багц-2', pkg: 'Багц-2', dun: null, no: 2, ct: 1190 }),
];

console.log('\n1. paidShareOf — Тайлан/CEO-гийн тодорхойлолт');
const s = paidShareOf(cf, ho);
ok('хуваарь = Cashflow CONTRACTED ∧ inTotal (800 + 1200); 5-р хэсэг ба гэрээгүй мөр орохгүй', () => {
  assert.equal(s.contract, 2000);
});
ok('тоологч = гэрээлсэн багцын олголт (200 + 100 + 300); гэрээгүй/диапазон → paidOther', () => {
  assert.equal(s.paid, 690, 'БҮХ олголт (хоосон dun алгасна — null ≠ 0)');
  assert.equal(s.paidContracted, 600);
  assert.equal(s.paidOther, 90);
  near(s.pct, 30);
});
ok('gdash.CONTRACTED-тай ижил тэмдэгт', () => assert.equal(PAID_SHARE_CONTRACTED, CONTRACTED));
ok('null ≠ 0: хуваарь 0 / тоологч уншигдаагүй / HO мөргүй → null', () => {
  assert.equal(paidPctOf(10, 0), null);
  assert.equal(paidPctOf(null, 100), null);
  assert.equal(paidShareOf(cf, []).pct, null);
  assert.equal(paidShareOf([], ho).pct, null);
});
ok('2026-10-09: бүх `dun` хоосон HO мөр → pct null, paidKnown 0 («0%» биш)', () => {
  const blank = paidShareOf(cf, [HO({ oid: 9, code: 'Багц-1', pkg: 'Багц-1', dun: null })]);
  assert.equal(blank.paidKnown, 0);
  assert.equal(blank.pct, null);
  assert.equal(s.paidKnown, 5);
});

ok('2026-10-09: холбоостой багц (HO «Багц-8.1» → «Багц 8», HO «Багц-7» ↔ Cashflow «БАГЦ-7.1») гэрээлсэнд тоологдоно', () => {
  const cfA = [
    CF({ oid: 11, pkg: 'Багц 8', note: CONTRACTED, contract: 400, paid: 32 }),
    CF({ oid: 12, pkg: 'БАГЦ-7.1', note: CONTRACTED, contract: 600, paid: 187 }),
  ];
  const hoA = [
    HO({ oid: 11, code: 'Багц-8.1', pkg: 'Багц-8.1', dun: 32 }),
    HO({ oid: 12, code: 'Багц-7', pkg: 'Багц-7', dun: 187 }),
    HO({ oid: 13, code: 'Багц-1-4', pkg: 'Багц-1-4', dun: 5 }),
  ];
  const a = paidShareOf(cfA, hoA);
  assert.equal(a.paidContracted, 219, 'холбоостой олголт paidOther-д хаягдахгүй');
  assert.equal(a.paidOther, 5, 'зөвхөн диапазон мөр гадуур');
});

ok('2026-11-09: тоологч HO-оос — 182-ын `olgoson_dun` хоцорсон (синк хийгдээгүй) ч хувь, гадуурх олголт зөрөхгүй', () => {
  /* Амьд (2026-11-09): HO 665,426,302,067 ₮, 182-ын olgoson_dun 530,872,795,391 ₮ → «гадуур 134,553,506,676 ₮» гэж худал гардаг байв */
  const stale = cf.map((r) => ({ ...r, olgoson_dun: r.olgoson_dun == null ? null : 1 }));
  const a = paidShareOf(stale, ho);
  assert.equal(a.paidContracted, s.paidContracted);
  assert.equal(a.paidOther, s.paidOther);
  assert.equal(a.paidContracted + a.paidOther, a.paid, 'тоологч + гадуурх = нийт олгосон');
});
ok('2026-11-09: олон багцын мөр («Багц-1-2») гишүүд нь гэрээлсэн ч гадуурх — удирдлагын тайлангийн 04-т тусдаа мөр (`execFinRanges`)', () => {
  const a = paidShareOf(cf, [...ho, HO({ oid: 7, code: 'Багц-1-2', pkg: 'Багц-1-2', dun: 70 })]);
  assert.equal(a.paidContracted, 600);
  assert.equal(a.paidOther, 160, '«Багц-1-2» 70 + «Багц-1-4» 40 + гэрээгүй «Багц-3» 50');
});

/* 2026-11-27: олон багцын жагсаалт («БАГЦ-10, 11, 13, 15») — `planPaidSync`-тэй ижил хуваалтаар тоологчид орно */
{
  const { planPaidSync } = await import('./hoSync/compute.ts');
  const B = (o) => ({ ...CF(o), uy_shat: 'Барилга угсралт', geree_dugaar: 'Г-10' });
  const cfL = [
    B({ oid: 21, pkg: 'БАГЦ-10', note: CONTRACTED, contract: 100 }),
    B({ oid: 22, pkg: 'БАГЦ-11', note: CONTRACTED, contract: 300 }),
    B({ oid: 23, pkg: 'БАГЦ-13', note: CONTRACTED, contract: 0 }),
    B({ oid: 24, pkg: 'БАГЦ-15', note: CONTRACTED, contract: 0 }),
  ];
  const hoL = [{ ...HO({ oid: 21, code: 'БАГЦ-10,11,13,15', pkg: 'БАГЦ-10, 11, 13, 15', dun: 80 }), ajliin_turul: 'ГИШСүлжээ', geree_dugaar: 'Г-10' }];
  const a = paidShareOf(cfL, hoL);
  ok('бүх багц гэрээлсэн — бүтэн дүн тоологчид', () => {
    assert.equal(a.paidContracted, 80);
    assert.equal(a.paidOther, 0);
  });
  ok('ТТБ-ийн олгосон дүнгийн нийлбэртэй тэнцэнэ', () => {
    const ps = planPaidSync(hoL, cfL);
    assert.equal(ps.updates.reduce((t, u) => t + (u.olgoson_dun ?? 0), 0), a.paidContracted);
  });
  ok('нэг багц хуваарьт ороогүй (5-р хэсэг) — гэрээний дүнгийн жингээр хэсэг нь л', () => {
    const b = paidShareOf(cfL.map((r) => (r.objectid === 22 ? { ...r, bagts_tuvshin1: '5' } : r)), hoL);
    assert.equal(b.paidContracted, 20, '80 × 100 / 400');
    assert.equal(b.paidOther, 60);
  });
  ok('2026-12-09 (08.16): өөр үе шат, өөр гэрээний мөр жинд орохгүй — `splitListPay`-тай нэг шүүлт', () => {
    const extra = [
      { ...CF({ oid: 25, pkg: 'БАГЦ-11', note: CONTRACTED, contract: 5000, sec: '5' }), uy_shat: 'Ажлын зураг төсөл', geree_dugaar: 'Г-10' },
      { ...CF({ oid: 26, pkg: 'БАГЦ-10', note: CONTRACTED, contract: 9000, sec: '5' }), uy_shat: 'Барилга угсралт', geree_dugaar: 'Г-99' },
    ];
    const d = paidShareOf([...cfL, ...extra], hoL);
    assert.equal(d.paidContracted, 80, 'хуваарьт ороогүй зургийн / өөр гэрээний мөр хувийг бууруулахгүй');
  });
  ok('таарах багцгүй жагсаалт — өмнөх дүрмээр гадуурх', () => {
    const c = paidShareOf(cfL, [HO({ oid: 1, code: 'X', pkg: 'БАГЦ-31, 32', dun: 9 })]);
    assert.equal(c.paidContracted, 0);
    assert.equal(c.paidOther, 9);
  });
}

/* 2026-11-27 (аудит №50): `withProjectContract`-ийн 3-р аргумент — хуваарьт (Төслийн нийт гэрээ) орсон нөхөх олговор тоологч
   ба нийт олгосонд нэмэгдэнэ: ТТБ (670 + 100) / 2100 = 36.7% (урьд нь 670 / 2100 = 31.9%) */
{
  const { withProjectContract } = await import('./paidShare.ts');
  const base = { contract: 2000, paid: 670, paidContracted: 670, paidDesign: 0, paidOther: 0, paidKnown: 1, pct: 33.5 };
  const w = withProjectContract(base, 2100, 100);
  ok('олговор тоологч ба олгосонд', () => {
    assert.equal(w.paidContracted, 770);
    assert.equal(w.paid, 770);
    assert.equal(w.paidOther, 0);
    assert.ok(Math.abs(w.pct - (770 / 2100) * 100) < 1e-9, `${w.pct}`);
  });
  ok('олговоргүй (0 / хоосон / NaN) — урьдын адил', () => {
    for (const c of [undefined, null, 0, NaN, -5]) {
      const x = withProjectContract(base, 2100, c);
      assert.equal(x.paidContracted, 670);
      assert.equal(x.paid, 670);
    }
  });
}

console.log('\n2. Ижил оролт → бүх дуудагч ЯГ нэг утга');
const ref = { contract: s.contract, paidContracted: s.paidContracted };
ok('Тайлан (buildFindings.paidRate) / удирдлагын тайлан (fin.share) — paidPctOf(finance)', () => {
  /* reportData.finance = { contractAmount: share.contract, paidContracted: share.paidContracted } */
  near(paidPctOf(s.paidContracted, s.contract), s.pct);
});
ok('CEO IPC карт — «гэрээнд эзлэх» нь ижил хувь', () => {
  const k = computeIpc(ho, Date.now(), ref);
  assert.ok(k.facts.includes(`гэрээнд эзлэх ${pct(s.pct)}`), k.facts.join(' | '));
});
ok('«IPC» хуудасны толгой — Cashflow-ийн хувь, HO-ийн гэрээт дүнгийнх БИШ', () => {
  const t = ipcTotals(contractBlocks(groupHo(ho)));
  const h = ipcHeadShare(t, { contract: s.contract, pct: s.pct, paidOther: s.paidOther });
  assert.equal(h.src, 'cashflow');
  near(h.pct, s.pct);
  assert.equal(h.other, 90, 'хувьд ороогүй олголт тусад нь');
  assert.notEqual(t.paidPct, h.pct, 'HO-ийн хувь (урьдын 26.47%-ийн хэлбэр) өөр байх ёстой — тест утга учиртай');
});
ok('2026-11-04: «IPC» — loadFinance уналтад нөөц томьёогоор хувь гаргахгүй', () => {
  const t = ipcTotals(contractBlocks(groupHo(ho)));
  const h = ipcHeadShare(t, null);
  assert.equal(h.src, 'ho');
  assert.equal(h.pct, null, 'нэг томьёо ачаалагдах хүртэл хувь харуулахгүй');
});

console.log('\n2б. Олон багцын жагсаалттай төлбөр (2026-11-27, аудит №5)');
{
  const { splitListPay, unsplitPays } = await import('./paidShare.ts');
  const { planPaidSync } = await import('./hoSync/compute.ts');
  const row = (oid, pkg, contract, phase = 'Барилга угсралт') => ({
    objectid: oid, bagts: pkg, uy_shat: phase, ho_dungiin_tailbar: CONTRACTED, geree_dun: contract,
  });
  const cfL = [row(10, 'БАГЦ-10', 100), row(11, 'БАГЦ-11', 300), row(13, 'БАГЦ-13', 600), row(15, 'БАГЦ-15', 0),
    row(16, 'БАГЦ-10', 999, 'ТЭЗҮ')];
  ok('splitListPay — гэрээний дүнгийн жингээр, үе шат ажлын төрлөөр, Σ = төлбөр', () => {
    const s = splitListPay('БАГЦ-10, БАГЦ-11, БАГЦ-13, БАГЦ-15', 'Барилга угсралт', 1000.01, cfL);
    const m = new Map(s.map((x) => [x.key, x.amount]));
    assert.equal(m.get('БАГЦ10'), 100, 'ТЭЗҮ-ийн мөр жинд орохгүй');
    assert.equal(m.get('БАГЦ11'), 300);
    assert.ok(Math.abs(s.reduce((a, x) => a + x.amount, 0) - 1000.01) < 1e-9, 'төлбөр хасагдахгүй');
  });
  ok('splitListPay — нэг багц, муж («Багц-1-4»), таарах мөргүй жагсаалт → null', () => {
    assert.equal(splitListPay('Багц-1', 'Барилга угсралт', 5, cfL), null);
    assert.equal(splitListPay('Багц-1-4', 'Барилга угсралт', 5, cfL), null);
    assert.equal(splitListPay('БАГЦ-20, БАГЦ-21', 'Барилга угсралт', 5, cfL), null);
  });
  ok('splitListPay — ижил багцад ӨӨР гэрээний мөр байвал ЭНЭ гэрээнийхэд л (2026-11-30, ≡ planPaidSync)', () => {
    const rowN = (oid, pkg, contract, no) => ({ ...row(oid, pkg, contract), geree_dugaar: no });
    const cf2 = [rowN(1, 'БАГЦ-10', 100, 'A'), rowN(2, 'БАГЦ-10', 900, 'B'), rowN(3, 'БАГЦ-11', 100, 'A')];
    const s = new Map(splitListPay('БАГЦ-10, БАГЦ-11', 'Барилга угсралт', 1000, cf2, 'A').map((x) => [x.key, x.amount]));
    assert.equal(s.get('БАГЦ10'), 500, 'B гэрээний 900 жинд орохгүй');
    assert.equal(s.get('БАГЦ11'), 500);
    const ho = [{ objectid: 1, murun_id: 'ХО-9', geree_kod: 'Г9', geree_dugaar: 'A', bagts: 'БАГЦ-10, БАГЦ-11', ajliin_turul: 'Барилга угсралт', dun: 1000 }];
    const ps = planPaidSync(ho, cf2);
    const paidOf = (oid) => ps.updates.find((u) => u.objectid === oid)?.olgoson_dun ?? null;
    assert.equal(paidOf(1), s.get('БАГЦ10'), 'planPaidSync-тэй ижил (Багц-10)');
    assert.equal(paidOf(3), s.get('БАГЦ11'), 'planPaidSync-тэй ижил (Багц-11)');
    assert.equal(paidOf(2), null, 'B гэрээнд олголт очихгүй');
    /* Дугаар таарах мөр алга бол бүх тохирох мөр (нөөц) */
    assert.ok(splitListPay('БАГЦ-10, БАГЦ-11', 'Барилга угсралт', 1000, cf2, 'Z'));
  });
  ok('splitListPay ≡ planPaidSync (ТТБ-д бичигдэх хэсэг)', () => {
    const ho = [{ objectid: 1, murun_id: 'ХО-1', geree_kod: 'Г1', bagts: 'БАГЦ-10, БАГЦ-11, БАГЦ-13, БАГЦ-15', ajliin_turul: 'Барилга угсралт', dun: 1000 }];
    const ps = planPaidSync(ho, cfL);
    const s = new Map(splitListPay(ho[0].bagts, ho[0].ajliin_turul, 1000, cfL).map((x) => [x.key, x.amount]));
    const byOid = new Map(ps.updates.map((u) => [u.objectid, u.olgoson_dun]));
    assert.equal(byOid.get(10), s.get('БАГЦ10'));
    assert.equal(byOid.get(11), s.get('БАГЦ11'));
    assert.equal(byOid.get(13), s.get('БАГЦ13'));
  });
  ok('unsplitPays — хуваагдсан жагсаалт «хэд хэдэн багцад» үлдэхгүй, муж үлдэнэ', () => {
    const pays = [{ bagts: 'БАГЦ-10, БАГЦ-11', ajliin_turul: 'Барилга угсралт', dun: 4 }, { bagts: 'Багц-1-4', dun: 9 }];
    assert.deepEqual(unsplitPays(pays, cfL).map((r) => r.bagts), ['Багц-1-4']);
  });
}

console.log('\n3. Дуудагчид томьёогоо давтаагүй');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
for (const [file, names] of [
  ['./reportData.ts', ['paidShareOf', 'paidPctOf']],
  ['./execReport.ts', ['paidPctOf']],
  ['./ceo/ipc.ts', ['paidPctOf']],
  ['../modules/IpcTable.tsx', ['paidPctOf', 'ipcHeadShare']],
  ['../modules/tuh/model.ts', ['paidShareOf']],
]) {
  ok(`${file} → @/lib/paidShare`, () => {
    const src = read(file);
    assert.ok(src.includes("from '@/lib/paidShare'"), 'импорт алга');
    for (const nm of names) assert.ok(src.includes(`${nm}(`), `${nm} дуудагдаагүй`);
    assert.ok(!/paidContracted\s*\/\s*\w/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'гараар бичсэн «paidContracted / …» томьёо');
  });
}

console.log(`\n${n} шалгалт ✓`);
