/**
 * MILESTONE — УНШИХ / ХАДГАЛАХ (2026-12-08). Хуурамч ArcGIS дээр ЖИНХЭНЭ `milestoneStore` ажиллана. Хамгаалж буй гэрээ:
 *   1. ажлын milestone хадгалахад хүний 4 утга + системийн таамаг огноо, хоцролт мөрд бичигдэнэ; бүлгийн мөрд хугацаа нь
 *      доторх ажлуудаар;
 *   2. хуваарь өөрчлөгдөхөд `refreshMilestones` зөвхөн зөрсөн мөрийн таамаг огноо, хоцролтыг шинэчилнэ;
 *   3. устгахад 6 нүд хоосорно;
 *   4. багцын milestone-ийн хос — ижил нэртэй холбоотой ажил; таамаг огноо = хоёр талын хожуу нь;
 *   5. эрх: тэр багцын төлөвлөлтийн инженер, төлөвлөлтийн ахлах инженер («Зөвхөн харна» биш).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/milestoneStore.check.mjs
 */
import assert from 'node:assert/strict';
import { addTable } from './arcgisFake.mjs';

const S = await import('@/lib/milestoneStore.ts');
const { milestoneAllowed } = await import('@/lib/milestoneAcl.ts');
const { msSpan, msJoint, msRecOf, msStale } = await import('@/lib/milestone.ts');

const D = (s) => Date.parse(`${s}T00:00:00Z`);
S._setMsBusyCheck(async () => null);

/* ── Цэвэр: хугацаа, нэгдсэн огноо ── */
{
  const rows = [
    { depth: 0, group: true, start: [null], end: [null] },
    { depth: 1, group: false, start: [D('2027-01-10'), D('2027-01-05')], end: [D('2027-02-01'), null] },
    { depth: 1, group: false, start: [null], end: [D('2027-03-15')] },
    { depth: 0, group: false, start: [D('2026-01-01')], end: [D('2026-01-02')] },
  ];
  assert.deepEqual(msSpan(rows, 1), { start: D('2027-01-05'), end: D('2027-02-01') }, 'ажил — бүх блокийн эрт эхлэх, хожуу дуусах');
  assert.deepEqual(msSpan(rows, 0), { start: D('2027-01-05'), end: D('2027-03-15') }, 'бүлэг — доторх ажлуудаар, дараагийн бүлэг орохгүй');
  assert.deepEqual(msSpan(rows, 2), { start: null, end: D('2027-03-15') });
  assert.deepEqual(msSpan(rows, 9), { start: null, end: null });
  assert.equal(msJoint([D('2027-05-10'), null, D('2027-05-20')]), D('2027-05-20'), 'хоёр талын хожуу нь');
  assert.equal(msJoint([null, undefined]), null);
  assert.equal(msRecOf({ name: '  ', ctl: 1, type: 'FS', lag: 0, date: 1, delay: 0 }), null, 'нэргүй бол milestone-гүй');
  assert.equal(msStale({ name: 'x', ctl: null, type: 'FS', lag: 0, date: 5, delay: null }, 5, null), false);
  assert.equal(msStale({ name: 'x', ctl: null, type: 'FS', lag: 0, date: 5, delay: null }, 6, null), true);
  console.log('✅ msSpan · msJoint · msRecOf · msStale');
}

/* ── Хуурамч хуудас (блокгүй): бүлэг + 2 ажил ── */
const URL = 'https://gis.selbecity.mn/map/rest/services/Hosted/Test_ms/FeatureServer/7';
const pkg = { key: 'tstMs', url: URL, group: 'Багц М', label: 'Багц М', name: 'Багц М', floors: null };
const FIELDS = [
  'objectid', 'f', 'ажил', 'gun', 'des_dugaar', 'buglusun_ognoo', 'ажил_гүйцэтгэл', 'obyem_sum', 'bagts_hamaaral',
  'төлөвлөгөөт_хуваарь__эхлэх', 'төлөвлөгөөт_хуваарь__дуусах',
  'milestone_ner', 'hyazgaar_ognoo', 'milestone_ognoo', 'hamaaral_turul', 'hamaaral_honog', 'milestone_hotsrolt',
  'bagts_milestone_ner', 'bagts_hyazgaar_ognoo', 'bagts_milestone_ognoo', 'bagts_hamaaral_turul', 'bagts_hamaaral_honog', 'bagts_milestone_hotsrolt',
];
const T = addTable(URL, { oid: 'objectid', fields: FIELDS });
const fill = D('2026-12-01') + 12 * 3600_000;
const blank = Object.fromEntries(FIELDS.slice(8).map((k) => [k, null]));
T.insert({ ...blank, f: '1', 'ажил': 'КАРКАС', gun: 0, des_dugaar: 1, buglusun_ognoo: fill });
T.insert({ ...blank, f: '1.1', 'ажил': 'Суурь', gun: 1, des_dugaar: 2, buglusun_ognoo: fill, 'төлөвлөгөөт_хуваарь__эхлэх': D('2027-02-22'), 'төлөвлөгөөт_хуваарь__дуусах': D('2027-03-20') });
T.insert({ ...blank, f: '1.2', 'ажил': 'Цутгалт', gun: 1, des_dugaar: 3, buglusun_ognoo: fill, 'төлөвлөгөөт_хуваарь__эхлэх': D('2027-03-01'), 'төлөвлөгөөт_хуваарь__дуусах': D('2027-04-20') });
const rowOf = (no) => T.rows.find((r) => r.f === no);

{
  const sh = await S.readMsSheet(pkg, { strict: true });
  assert.deepEqual(sh.cols, { work: true, pkg: true }, '12 багана бүрэн танигдсан');
  assert.equal(sh.rows.length, 3);
  const [grp, a, b] = sh.rows;
  assert.equal(grp.group, true);
  assert.deepEqual([grp.start, grp.end], [D('2027-02-22'), D('2027-04-20')], 'бүлгийн хугацаа доторх ажлуудаар');
  assert.deepEqual([a.start, a.end], [D('2027-02-22'), D('2027-03-20')]);
  assert.equal(b.ms, null);

  /* 1. Ажлын milestone: бүлгийн мөр, FS + 0, хяналт 03-31 → таамаг 04-20, хоцролт +20 */
  const r1 = await S.saveMilestone(pkg, grp.id, 'work', { name: ' Каркас дууссан ', control: D('2027-03-31'), type: 'FS', lag: 0 });
  assert.deepEqual(r1, { ok: true });
  const g = rowOf('1');
  assert.equal(g.milestone_ner, 'Каркас дууссан');
  assert.equal(g.hyazgaar_ognoo, D('2027-03-31'));
  assert.equal(g.hamaaral_turul, 'FS');
  assert.equal(g.hamaaral_honog, 0);
  assert.equal(g.milestone_ognoo, D('2027-04-20'), 'таамаг = дуусах огноо');
  assert.equal(g.milestone_hotsrolt, 20, 'хоцролт = таамаг − хяналт');
  assert.equal(g.bagts_milestone_ner, null, 'багцын milestone-ийн нүд хөндөгдөөгүй');
  /* SS + 5 хоног, хяналтын огноогүй → хоцролт хоосон (0 биш) */
  assert.deepEqual(await S.saveMilestone(pkg, a.id, 'work', { name: 'Суурь эхэлсэн', control: null, type: 'SS', lag: 5 }), { ok: true });
  assert.equal(rowOf('1.1').milestone_ognoo, D('2027-02-27'));
  assert.equal(rowOf('1.1').milestone_hotsrolt, null);
  /* Буруу оролт — юу ч бичихгүй */
  const bad = await S.saveMilestone(pkg, b.id, 'work', { name: '', control: null, type: 'FS', lag: -1 });
  assert.equal(bad.ok, false);
  assert.equal(rowOf('1.2').milestone_ner, null);
  const gone = await S.saveMilestone(pkg, 'tstMs\u0001x ¦ y\u00010', 'work', { name: 'x', control: null, type: 'FS', lag: 0 });
  assert.equal(gone.ok, false, 'олдоогүй мөр');
  console.log('✅ saveMilestone (ажлын) — 4 утга + таамаг огноо, хоцролт');
}

/* 2. Хуваарь өөрчлөгдөв: «Цутгалт» 05-10 хүртэл сунав → зөвхөн бүлгийн milestone зөрнө */
{
  rowOf('1.2')['төлөвлөгөөт_хуваарь__дуусах'] = D('2027-05-10');
  const v = await S.loadMsView(pkg, true);
  const grp = v.sheet.rows[0];
  assert.deepEqual(S.workNow(grp), { date: D('2027-05-10'), delay: 40 });
  assert.equal(grp.ms.date, D('2027-04-20'), 'хадгалсан утга хуучнаараа — дэлгэц хадгалснаар харуулна');
  const r = await S.refreshMilestones(pkg);
  assert.deepEqual(r, { changed: 1, errors: [] }, 'зөвхөн зөрсөн нэг мөр');
  assert.equal(rowOf('1').milestone_ognoo, D('2027-05-10'));
  assert.equal(rowOf('1').milestone_hotsrolt, 40);
  assert.equal(rowOf('1').milestone_ner, 'Каркас дууссан', 'хүний бичсэн утга хөндөгдөөгүй');
  assert.deepEqual(await S.refreshMilestones(pkg), { changed: 0, errors: [] }, 'дахин — бичих зүйлгүй');
  console.log('✅ refreshMilestones — зөвхөн зөрсөн мөр');
}

/* 3. Багцын milestone (хосгүй) + харуулах жагсаалт + устгах */
{
  const sh = await S.readMsSheet(pkg, { strict: true });
  const b = sh.rows[2];
  assert.deepEqual(await S.saveMilestone(pkg, b.id, 'pkg', { name: 'Багц М хүлээлгэн өгөх', control: D('2027-05-20'), type: 'FS', lag: 10 }), { ok: true });
  const x = rowOf('1.2');
  assert.equal(x.bagts_milestone_ner, 'Багц М хүлээлгэн өгөх');
  assert.equal(x.bagts_milestone_ognoo, D('2027-05-20'));
  assert.equal(x.bagts_milestone_hotsrolt, 0, 'хугацаандаа = 0');
  assert.equal(x.milestone_ner, null, 'ажлын milestone-ийн нүд хөндөгдөөгүй');
  const items = S.itemsOf(await S.readMsSheet(pkg, { strict: true }));
  assert.deepEqual(items.map((i) => [i.kind, i.no, i.rec.name]), [
    ['work', '1', 'Каркас дууссан'], ['work', '1.1', 'Суурь эхэлсэн'], ['pkg', '1.2', 'Багц М хүлээлгэн өгөх'],
  ]);
  assert.deepEqual(await S.saveMilestone(pkg, b.id, 'pkg', null), { ok: true });
  for (const k of FIELDS.slice(17)) assert.equal(x[k], null, `${k} хоосорсон`);
  assert.equal(rowOf('1').milestone_ner, 'Каркас дууссан');
  console.log('✅ багцын milestone — хадгалах, жагсаах, устгах');
}

/* 4. Хос — ижил нэртэй холбоотой ажил; таамаг = хоёр талын хожуу нь */
{
  const rec = { name: 'Дулаан холболт', ctl: D('2027-05-15'), type: 'FS', lag: 10, date: null, delay: null };
  const me = { id: 'a', start: D('2027-01-01'), end: D('2027-04-30'), ms: null, bms: rec };
  const mk = (id, end, name) => ({ id, pkg: { key: 'p2', label: 'Багц 2' }, row: { id, start: null, end, ms: null, bms: name ? { ...rec, name } : null } });
  const peers = [mk('x', D('2027-05-20'), 'Дулаан холболт'), mk('y', D('2027-09-01'), 'Өөр'), mk('z', D('2027-09-01'), null)];
  const pair = S.pairOf(me, peers);
  assert.deepEqual(pair.map((p) => p.id), ['x'], 'зөвхөн ижил нэртэй нь хос');
  assert.deepEqual(S.pkgNow(me, pair), { date: D('2027-05-30'), delay: 15 }, 'нөгөө багц 05-20 + 10 → 05-30; хяналт 05-15 → +15');
  assert.deepEqual(S.pkgNow(me, []), { date: D('2027-05-10'), delay: -5 }, 'хосгүй бол өөрийн огноогоор');
  console.log('✅ багцын milestone-ийн хос — нэгдсэн таамаг огноо');
}

/* 5. Архивлалт явж байвал бичихгүй */
{
  S._setMsBusyCheck(async () => 'архивлаж байна');
  const sh = await S.readMsSheet(pkg, { strict: true });
  const r = await S.saveMilestone(pkg, sh.rows[2].id, 'work', { name: 'x', control: null, type: 'FS', lag: 0 });
  assert.deepEqual(r, { ok: false, error: 'архивлаж байна' });
  assert.equal(rowOf('1.2').milestone_ner, null);
  S._setMsBusyCheck(async () => null);
  console.log('✅ архивлалтын үед бичихгүй');
}

/* 6. Эрх */
{
  const none = () => [];
  const no = () => false;
  assert.equal(milestoneAllowed('Багц-1', none, no), false, 'томилогдоогүй');
  assert.equal(milestoneAllowed('Багц-1', (st) => (st === 'planner' ? ['Багц-1'] : []), no), true, 'төлөвлөлтийн инженер, өөрийн багц');
  assert.equal(milestoneAllowed('Багц-2', (st) => (st === 'planner' ? ['Багц-1'] : []), no), false, 'өөр багц');
  assert.equal(milestoneAllowed('Багц-2', (st) => (st === 'director' ? null : []), no), true, 'төлөвлөлтийн ахлах инженер, бүх багц');
  assert.equal(milestoneAllowed('Багц-1', () => ['Багц-1'], () => true), false, '«Зөвхөн харна» бол үгүй');
  console.log('✅ эрх — төлөвлөлтийн инженер, төлөвлөлтийн ахлах инженер');
}

console.log('milestoneStore.check: OK');
