/**
 * MA (материал баталгаажуулалт) — цэвэр логик: Survey123 мөр → `MaRow`, ажлын хаалга,
 * сүүлийн хувилбар, хавсралтын мета (`keywords`).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/ma.check.mjs
 */
import assert from 'node:assert/strict';
import {
  rowOf, splitMulti, toVerdict, maGateOf, latestPerRespNo, formatKeywords, parseKeywords, isExpired, isApproved, resubmitLinks,
} from '@/lib/ma.ts';

const attrs = (o = {}) => ({
  objectid: 1, globalid: '{G}', pkg: 'b1_9f', pkg_label: 'Багц 1 · 9 давхар', contractor_name: 'NBG', material_name: 'Арматур',
  sub_doc_no: 'NBG-SLB-MA-0001-00', recv_date: 1_700_000_000_000, resp_no: 'SLB-REP-MA-P0100-0015-00', resp_date: 1_700_100_000_000,
  works_all: 'b1_9f:12  b1_9f:15 b1_9f:12', doc_items: 'scope conf', verdict: 'A', an_note: null, r_reason: null,
  appr_name: 'Д.Одгэрэл', prep_name: 'Г.Гантулга', created_date: 1, last_edited_date: 2, ...o,
});

/* 1. мөр задлах — select_multiple зайгаар, давхардал хасна; verdict хэвийн */
{
  const r = rowOf(attrs());
  assert.deepEqual(r.works, ['b1_9f:12', 'b1_9f:15']);
  assert.deepEqual(rowOf(attrs({ works_all: 'b1_12f:5,b1_12f:14, b1_12f:5' })).works, ['b1_12f:5', 'b1_12f:14'], 'Survey123 таслалаар');
  /* 2026-10-30: зөвхөн `works_all` (25000) — хуучин `works` талбар үйлчилгээнээс устсан */
  assert.deepEqual(rowOf(attrs({ works_all: '  ' })).works, [], 'хоосон → ажилгүй');
  assert.deepEqual(r.docItems, ['scope', 'conf']);
  assert.equal(r.verdict, 'A');
  assert.equal(r.pkgLabel, 'Багц 1 · 9 давхар');
  assert.equal(rowOf(attrs({ pkg_label: null })).pkgLabel, 'b1_9f');
  assert.equal(toVerdict(' an '), 'AN');
  assert.equal(toVerdict('X'), null);
  assert.deepEqual(splitMulti(null), []);
  assert.equal(isApproved('AN'), true);
  assert.equal(isApproved('R'), false);
  assert.equal(isApproved(null), false);
}
console.log('✅ rowOf — works зайгаар · давхардалгүй · verdict · pkgLabel нөөц');

/* 2. ажлын хаалга — нэг ч MA байхгүй = none; бүгд A/AN = ok; нэг нь R/хоосон = blocked */
{
  const beton = rowOf(attrs({ objectid: 1, resp_no: 'R1', works_all: 'b1_9f:12 b1_9f:15', verdict: 'A' }));
  const armatur = rowOf(attrs({ objectid: 2, resp_no: 'R2', works_all: 'b1_9f:12', verdict: 'R' }));
  const pending = rowOf(attrs({ objectid: 3, resp_no: 'R3', works_all: 'b1_9f:15', verdict: null }));
  assert.equal(maGateOf('b1_9f:99', [beton, armatur]).gate, 'none');
  assert.equal(maGateOf('b1_9f:12', [beton]).gate, 'ok');
  assert.equal(maGateOf('b1_9f:12', [beton, armatur]).gate, 'blocked', 'олон MA-гийн нэг нь R → хаалттай');
  assert.equal(maGateOf('b1_9f:15', [beton, pending]).gate, 'blocked', 'шийдвэргүй MA → хаалттай');
  assert.equal(maGateOf('b1_9f:12', [beton, armatur]).mas.length, 2);
}
console.log('✅ maGateOf — none · ok · олон MA-гийн нэг нь R/хоосон = blocked');

/* 3. нэг resp_no олон удаа илгээгдвэл сүүлийнх (их oid) ялна; дугааргүй мөр бүр өөрөө */
{
  const old = rowOf(attrs({ objectid: 5, resp_no: 'R1', verdict: 'R' }));
  const nu = rowOf(attrs({ objectid: 9, resp_no: 'R1', verdict: 'A' }));
  const n1 = rowOf(attrs({ objectid: 6, resp_no: '' }));
  const n2 = rowOf(attrs({ objectid: 7, resp_no: '' }));
  const l = latestPerRespNo([old, n1, nu, n2]);
  assert.deepEqual(l.map((r) => r.oid), [9, 7, 6]);
  assert.equal(maGateOf('b1_9f:12', [old, nu]).gate, 'ok', 'хуучин R хувилбар тоологдохгүй');
}
console.log('✅ latestPerRespNo — сүүлийн хувилбар ялна · дугааргүй мөр тус бүр');

/* 3б. 2026-10-23 (UX аудит Q10): буцаасан (R) MA-г шинэ дугаартай дахин ирүүлбэл холбоно — нэг багц + материал */
{
  const r1 = rowOf(attrs({ objectid: 10, resp_no: 'X1', material_name: 'Арматур', verdict: 'R' }));
  const r2 = rowOf(attrs({ objectid: 12, resp_no: 'X2', material_name: '  арматур ', verdict: 'A' }));
  const other = rowOf(attrs({ objectid: 11, resp_no: 'X3', material_name: 'Бетон', verdict: 'R' }));
  const okOld = rowOf(attrs({ objectid: 13, resp_no: 'X4', material_name: 'Тоосго', verdict: 'A' }));
  const okNew = rowOf(attrs({ objectid: 14, resp_no: 'X5', material_name: 'Тоосго', verdict: 'A' }));
  const L = resubmitLinks([r2, other, r1, okOld, okNew]);
  assert.equal(L.get(10)?.next?.oid, 12, 'R → дараагийн ижил материал');
  assert.equal(L.get(12)?.prev?.oid, 10);
  assert.equal(L.has(11), false, 'өөр материал холбогдохгүй');
  assert.equal(L.has(13), false, 'R биш мөр дахин ирүүлэлт биш');
}
console.log('✅ resubmitLinks — R → дахин ирүүлсэн MA');

/* 3в. 2026-11-27: дахин ирүүлэлт = ижил ажлыг хамарсан дараагийн MA; хэсэгчлэн хамарсан R хамраагүй ажлаараа хаалттай */
{
  const { effectiveMas } = await import('@/lib/ma.ts');
  const rej = rowOf(attrs({ objectid: 20, resp_no: 'Y1', material_name: 'Арматур', works_all: 'b1_9f:1 b1_9f:2', verdict: 'R' }));
  const other = rowOf(attrs({ objectid: 21, resp_no: 'Y2', material_name: 'Арматур', works_all: 'b1_9f:7', verdict: 'A' }));
  const part = rowOf(attrs({ objectid: 22, resp_no: 'Y3', material_name: 'Арматур', works_all: 'b1_9f:1', verdict: 'A' }));
  const L = resubmitLinks([rej, other, part]);
  assert.equal(L.get(20)?.next?.oid, 22, 'өөр ажлын MA (21) дахин ирүүлэлт биш — ижил ажилтай 22');
  assert.equal(L.has(21), false);
  /* зөвхөн өөр ажилтай MA ирсэн → R бүтнээрээ хүчинтэй */
  assert.equal(maGateOf('b1_9f:1', [rej, other]).gate, 'blocked', 'өөр ажлын MA буцаалтыг арилгахгүй');
  assert.equal(maGateOf('b1_9f:7', [rej, other]).gate, 'ok');
  /* хэсэгчлэн: 1-ийг дахин ирүүлж батлуулсан, 2 хаалттай хэвээр */
  const eff = effectiveMas([rej, other, part]);
  assert.deepEqual(eff.find((r) => r.oid === 20)?.works, ['b1_9f:2'], 'R зөвхөн хамраагүй ажлаараа');
  assert.deepEqual(rej.works, ['b1_9f:1', 'b1_9f:2'], 'эх мөр өөрчлөгдөхгүй');
  assert.equal(maGateOf('b1_9f:1', [rej, other, part]).gate, 'ok');
  assert.equal(maGateOf('b1_9f:2', [rej, other, part]).gate, 'blocked', 'буцаасан ажил хаалттай үлдэнэ');
  /* бүрэн хамарсан → R хасагдана */
  const full = rowOf(attrs({ objectid: 23, resp_no: 'Y4', material_name: 'Арматур', works_all: 'b1_9f:2', verdict: 'A' }));
  assert.equal(effectiveMas([rej, part, full]).some((r) => r.oid === 20), false);
}
console.log('✅ resubmitLinks/effectiveMas — ажлаар тулгана · хэсэгчлэн хамарсан R хаалттай');

/* 3г. 2026-11-27: нэг MA хоёр ТУСДАА буцаалтын ажлыг хамарвал хоёулаа `prevs`-д — аль ч карт жагсаалтаас алга болохгүй */
{
  const { resubOrder } = await import('@/lib/ma.ts');
  const a = rowOf(attrs({ objectid: 10, resp_no: 'Z1', material_name: 'Цемент', works_all: 'b1_9f:1', verdict: 'R' }));
  const b = rowOf(attrs({ objectid: 11, resp_no: 'Z2', material_name: 'Цемент', works_all: 'b1_9f:2', verdict: 'R' }));
  const c = rowOf(attrs({ objectid: 12, resp_no: 'Z3', material_name: 'Цемент', works_all: 'b1_9f:1 b1_9f:2', verdict: 'A' }));
  const lone = rowOf(attrs({ objectid: 9, resp_no: 'Z0', material_name: 'Элс', verdict: 'A' }));
  const rows = latestPerRespNo([a, b, c, lone]);
  const L = resubmitLinks(rows);
  assert.equal(L.get(10)?.next?.oid, 12);
  assert.equal(L.get(11)?.next?.oid, 12);
  assert.deepEqual(L.get(12)?.prevs?.map((r) => r.oid), [11, 10], 'хоёр буцаалт хоёулаа хадгалагдана');
  assert.equal(L.get(12)?.prev?.oid, 11);
  assert.deepEqual(resubOrder(rows, L).map((r) => r.oid), [12, 11, 10, 9], 'MA-1 (oid 10) алга болохгүй');
  /* гинж: R → R → A */
  const c1 = rowOf(attrs({ objectid: 30, resp_no: 'W1', material_name: 'Шил', verdict: 'R' }));
  const c2 = rowOf(attrs({ objectid: 31, resp_no: 'W2', material_name: 'Шил', verdict: 'R' }));
  const c3 = rowOf(attrs({ objectid: 32, resp_no: 'W3', material_name: 'Шил', verdict: 'A' }));
  const chain = latestPerRespNo([c1, c2, c3]);
  assert.deepEqual(resubOrder(chain, resubmitLinks(chain)).map((r) => r.oid), [32, 31, 30]);
  /* мөр бүр яг нэг удаа */
  const all = latestPerRespNo([a, b, c, lone, c1, c2, c3]);
  const o2 = resubOrder(all, resubmitLinks(all)).map((r) => r.oid);
  assert.deepEqual([...o2].sort((x, y) => x - y), all.map((r) => r.oid).sort((x, y) => x - y));
}
console.log('✅ resubOrder — нэг MA олон буцаалтыг сольсон ч бүх карт гарна');

/* 4. хавсралтын мета — keywords ↔ объект; `;` `=` утгаас хасагдана; хугацаа */
{
  const k = formatKeywords({ type: 'conf', no: 'TC-26;1078896', std: 'MNS 0138:2010 = ok', valid: '2027-04-27', title: 'Керамик тоосго' });
  assert.ok(k.length <= 255);
  const m = parseKeywords(k);
  assert.equal(m.type, 'conf');
  assert.equal(m.no, 'TC-26 1078896');
  assert.equal(m.std, 'MNS 0138:2010 ok');
  assert.equal(m.valid, '2027-04-27');
  assert.equal(m.title, 'Керамик тоосго');
  assert.equal(parseKeywords('').type, 'other');
  assert.equal(parseKeywords('att_file').type, 'att_file', 'Survey123-ын өөрийн хавсралт — асуултын нэр');
  assert.equal(formatKeywords({ type: 'lab', valid: '27.04.2027' }).includes('valid='), false, 'буруу огноо хадгалахгүй');
  assert.equal(isExpired('2020-01-01', Date.UTC(2026, 9, 9)), true);
  assert.equal(isExpired('2099-01-01', Date.UTC(2026, 9, 9)), false);
  assert.equal(isExpired(undefined), false);
}
console.log('✅ хавсралтын мета — keywords урвуу · цэвэрлэлт · хугацаа');

/* 5. ШАТЛАЛЫН УЯЛДАА — хатуу дараалал; өмнөх батлагдаагүй бол дараагийнх хаалттай; IPC = 4 шат done */
{
  const { chainOf, ipcReady } = await import('@/lib/ma.ts');
  const st = (c) => c.map((x) => `${x.key}:${x.state}`).join(' ');
  assert.equal(st(chainOf(null, 'ok')), 'MA:pending MIR:locked FIC:locked MAKT:locked');
  assert.equal(st(chainOf('R', 'ok')), 'MA:rejected MIR:locked FIC:locked MAKT:locked');
  assert.equal(st(chainOf('A', 'ok')), 'MA:done MIR:next FIC:locked MAKT:locked', 'MIR холбогдоогүй — хүлээгдэж буй');
  assert.equal(st(chainOf('AN', 'ok', { MIR: 'A' })), 'MA:done MIR:done FIC:next MAKT:locked');
  assert.equal(st(chainOf('A', 'ok', { MIR: 'R', FIC: 'A' })), 'MA:done MIR:rejected FIC:locked MAKT:locked', 'MIR R → FIC хаалттай (батлагдсан ч)');
  assert.equal(st(chainOf('A', 'ok', { MIR: 'A', FIC: null })), 'MA:done MIR:done FIC:pending MAKT:locked');
  assert.equal(ipcReady(chainOf('A', 'ok', { MIR: 'A', FIC: 'A', MAKT: 'AN' })), true);
  assert.equal(ipcReady(chainOf('A', 'ok', { MIR: 'A', FIC: 'A' })), false, 'М-акт гараагүй → IPC олгохгүй');
}
console.log('✅ chainOf — MA → MIR → FIC → М-акт хатуу дараалал · IPC = 4 шат батлагдсан');

/* 5б. 2026-12-01 (хэрэглэгчийн эцсийн шийдвэр): MA = шийдвэр A/AN БА хоёр PDF — `submittal` (гүйцэтгэгчийн MA хүсэлт) ба
   `response` (хариу бичгийн эх скан). Урьд нь зөвхөн шийдвэрээр «Батлагдсан» болдог байв. `doc_items` юуг ч хаахгүй. */
{
  const { chainOf, ipcReady, maDocsMissing, maDocsState, maAttsIn, maDocKey, stageStateLabel, MA_REQ_DOCS, ATT_TYPES, attTypeLabel } = await import('@/lib/ma.ts');
  const { groupDocsByKey, DOC_TAG } = await import('@/lib/chanarDocs.ts');
  const st = (c) => c.map((x) => `${x.key}:${x.state}`).join(' ');
  const att = (type) => ({ meta: { type } });
  const next = { MIR: 'A', FIC: 'A', MAKT: 'A' };
  assert.deepEqual([...MA_REQ_DOCS], ['submittal', 'response']);

  /* A + хоёр PDF → батлагдсан (нэмэлт хавсралт саад болохгүй) */
  const full = [att('response'), att('conf'), att('submittal')];
  assert.deepEqual(maDocsMissing(full), []);
  assert.equal(maDocsState(full), 'ok');
  assert.equal(st(chainOf('A', maDocsState(full), next)), 'MA:done MIR:done FIC:done MAKT:done');
  assert.equal(st(chainOf('AN', maDocsState(full))), 'MA:done MIR:next FIC:locked MAKT:locked');

  /* A + зөвхөн MA хүсэлт → 'docs', MIR-ээс хойш хаалттай (батлагдсан ч), IPC олгохгүй */
  const onlySub = [att('submittal')];
  assert.deepEqual(maDocsMissing(onlySub), ['response']);
  assert.equal(st(chainOf('A', maDocsState(onlySub), next)), 'MA:docs MIR:locked FIC:locked MAKT:locked');
  assert.equal(ipcReady(chainOf('A', maDocsState(onlySub), next)), false);
  /* A + зөвхөн хариу бичиг → 'docs' */
  const onlyResp = [att('response'), att('response')];
  assert.deepEqual(maDocsMissing(onlyResp), ['submittal']);
  assert.equal(st(chainOf('AN', maDocsState(onlyResp), next)), 'MA:docs MIR:locked FIC:locked MAKT:locked');
  /* A + зөвхөн БУСАД төрөл (бүх бусад төрөл байсан ч) → 'docs': өөр төрөл орлохгүй */
  const others = ATT_TYPES.filter((t) => !MA_REQ_DOCS.includes(t)).map(att);
  assert.equal(others.length, 8);
  assert.deepEqual(maDocsMissing(others), ['submittal', 'response']);
  assert.equal(st(chainOf('A', maDocsState(others), next)), 'MA:docs MIR:locked FIC:locked MAKT:locked');
  /* хавсралтгүй → хоёулаа дутуу; «шаардлагагүй» гэсэн тойруу зам байхгүй (`doc_items` хоосон ч) */
  assert.deepEqual(maDocsMissing([]), ['submittal', 'response']);
  assert.equal(st(chainOf('A', maDocsState([]))), 'MA:docs MIR:locked FIC:locked MAKT:locked');
  assert.equal(stageStateLabel('docs'), 'Баримт дутуу');

  /* хавсралт уншигдаагүй (нэвтрээгүй · ачаалж буй · алдаа) → батлагдсан гэж ХАРУУЛАХГҮЙ */
  assert.equal(maDocsState(null), 'unknown');
  assert.equal(maDocsState(undefined), 'unknown');
  assert.equal(st(chainOf('A', 'unknown', next)), 'MA:unknown MIR:locked FIC:locked MAKT:locked');
  assert.equal(ipcReady(chainOf('A', 'unknown', next)), false);

  /* R · шийдвэргүй — PDF-ийн бүрдэл нөлөөгүй (хуучнаараа) */
  for (const d of ['ok', 'missing', 'unknown']) {
    assert.equal(st(chainOf('R', d, next)), 'MA:rejected MIR:locked FIC:locked MAKT:locked');
    assert.equal(st(chainOf(null, d, next)), 'MA:pending MIR:locked FIC:locked MAKT:locked');
  }

  /* хавсралтын төрөл хуучнаараа 10 (маягтын `doc_items`-ийн кодууд НЭМЭГДЭЭГҮЙ); `maker`-ийн утга өөрчлөгдөөгүй */
  assert.deepEqual([...ATT_TYPES], ['response', 'submittal', 'conf', 'lab', 'qual', 'spec', 'maker', 'photo', 'transl', 'other']);
  assert.equal(attTypeLabel('maker'), 'Үйлдвэрлэгчийн бүртгэл, зөвшөөрөл');
  assert.equal(attTypeLabel('submittal'), 'Гүйцэтгэгчийн MA хүсэлт');
  assert.equal(attTypeLabel('response'), 'Хариу бичгийн эх скан');

  /* БҮХ MA-гийн хавсралт нэг хайлтаас — `ma:<түлхүүр>` тагаар бүлэглэнэ; түлхүүр = `maDocKey` (том/жижиг үсэг · зай ялгахгүй,
     дугааргүй MA → `oid-<objectid>`) */
  const item = (id, tags, t) => ({ id, title: id, owner: 'u', modified: 1, size: 1, access: 'org', tags, description: `t=${t}`, type: 'PDF', name: `${id}.pdf` });
  const ma = rowOf(attrs({ resp_no: ' SLB-REP-MA-P0100-0015-00 ' }));
  const noNo = rowOf(attrs({ objectid: 77, resp_no: null }));
  const key = maDocKey(ma);
  assert.equal(key, 'ma:slb-rep-ma-p0100-0015-00');
  assert.equal(maDocKey(noNo), 'ma:oid-77');
  const by = groupDocsByKey([
    item('s1', [DOC_TAG, 'ma:slb-rep-ma-p0100-0015-00', 't:submittal'], 'submittal'),
    item('r1', [DOC_TAG, ' MA:SLB-REP-MA-P0100-0015-00 '], 'response'),
    item('o1', [DOC_TAG, 'ma:OID-77'], 'submittal'),
    item('o2', [DOC_TAG, 'ma:oid-7'], 'response'),
    item('m1', [DOC_TAG, 'mir:slb-rep-ma-p0100-0015-00'], 'response'),
    item('x1', ['ma:oid-77'], 'response'),
  ], 'ma');
  const idx = { by, truncated: false };
  assert.deepEqual(maAttsIn(ma, idx).map((d) => d.id), ['s1', 'r1'], 'том үсэг · захын зайтай таг ижил MA-д');
  assert.equal(st(chainOf('A', maDocsState(maAttsIn(ma, idx)))), 'MA:done MIR:next FIC:locked MAKT:locked');
  assert.deepEqual(maAttsIn(noNo, idx).map((d) => d.id), ['o1'], 'oid-77 ≠ oid-7; чанарын таггүй x1 · MIR-ийн m1 орохгүй');
  assert.deepEqual(maDocsMissing(maAttsIn(noNo, idx)), ['response']);
  assert.deepEqual(maAttsIn(rowOf(attrs({ resp_no: 'ӨӨР-1' })), idx), [], 'хавсралтгүй = хоосон (тодорхой) → дутуу');
  /* хайлт хязгаартаа тасарсан: дутуу гарвал «тодорхойгүй» (null), бүрэн олдсон бол үнэн */
  assert.equal(maAttsIn(noNo, { by, truncated: true }), null, 'тасарсан + дутуу → тодорхойгүй');
  assert.equal(maAttsIn(ma, { by, truncated: true }).length, 2, 'тасарсан ч бүрэн олдсон нь үнэн');
  assert.equal(maDocsState(maAttsIn(noNo, { by, truncated: true })), 'unknown');

  /* дүрэм нь PDF: шаардлагатай төрлөөр хавсаргасан ЗУРАГ тоологдохгүй; `addMaAtt` тэр төрөлд зургийг оруулахгүй */
  const img = (type) => ({ meta: { type }, contentType: 'image/*' });
  const pdfAtt = (type) => ({ meta: { type }, contentType: 'application/pdf' });
  assert.deepEqual(maDocsMissing([img('submittal'), img('response')]), ['submittal', 'response'], 'JPG/PNG — PDF биш');
  assert.deepEqual(maDocsMissing([img('submittal'), pdfAtt('submittal'), pdfAtt('response')]), []);
  assert.equal(st(chainOf('A', maDocsState([pdfAtt('submittal'), img('response')]), next)), 'MA:docs MIR:locked FIC:locked MAKT:locked');
  const { addMaAtt } = await import('@/lib/ma.ts');
  for (const t of MA_REQ_DOCS) {
    await assert.rejects(addMaAtt(ma, { name: 'scan.png', type: 'image/png' }, { type: t }), /төрөлд зөвхөн PDF файл хавсаргана/);
  }

  /* порталын хайлтын индекс хоцордог: саяхан нэмсэн · устгасныг индексээс уншихдаа засна (дэлгэц · цэсний тэмдэг · хаалга ижил) */
  const { noteDocAdded, noteDocRemoved } = await import('@/lib/chanarDocs.ts');
  noteDocAdded(maDocKey(noNo), { id: 'o9', name: 'r.pdf', size: 1, contentType: 'application/pdf', meta: { type: 'response' }, owner: 'u', modified: 1 });
  assert.deepEqual(maAttsIn(noNo, idx).map((d) => d.id), ['o9', 'o1'], 'хоцорсон индекст байхгүй шинэ PDF');
  assert.equal(maDocsState(maAttsIn(noNo, idx)), 'ok');
  assert.equal(maAttsIn(noNo, { by, truncated: true }).length, 2, 'тасарсан индекс ч саяын нэмэлтээр бүрэн болвол үнэн');
  noteDocRemoved('s1');
  assert.deepEqual(maDocsMissing(maAttsIn(ma, idx)), ['submittal'], 'саяхан устгасан PDF хоцорсон индексээс буцаж ирэхгүй');
  noteDocRemoved('o9');
}
console.log('✅ MA хоёр PDF — A/AN + submittal + response = батлагдсан · дутуу = docs · бусад төрөл орлохгүй · тодорхойгүй · R хэвээр · тагаар бүлэглэлт');

/* 6. MIR — мөр задлах · MA-аар бүлэглэх · MIR шат (олон ачаа: нэг A хангалттай, бүгд R = R) */
{
  const { mirRowOf, mirsByMa, mirVerdictFor } = await import('@/lib/mir.ts');
  const { chainOf } = await import('@/lib/ma.ts');
  const m = (o) => mirRowOf({ objectid: 1, uniquerowid: 'U1', doc_no: 'NBG-SLB-MIR-0020', ma_no: 'SLB-REP-MA-P1', verdict: 'A', x_count: 0,
    c1_con: 'OK', c1_cli: 'na', c2_cli: 'X', ...o });
  const r = m();
  assert.equal(r.checks.length, 8);
  assert.deepEqual(r.checks[0], ['OK', 'NA']);
  assert.deepEqual(r.checks[1], [null, 'X']);
  const a = m({ objectid: 1, verdict: 'R' });
  const b = m({ objectid: 3, verdict: 'A' });
  const c = m({ objectid: 2, ma_no: 'SLB-REP-MA-P2', verdict: 'R' });
  const map = mirsByMa([a, b, c, m({ objectid: 9, ma_no: '' })]);
  assert.deepEqual(map.get('SLB-REP-MA-P1').map((x) => x.oid), [3, 1], 'сүүлийнх эхэнд');
  assert.equal(map.has(''), false, 'MA дугааргүй MIR бүлэглэгдэхгүй');
  assert.equal(mirVerdictFor(undefined), undefined);
  assert.equal(mirVerdictFor(map.get('SLB-REP-MA-P1')), 'A', 'нэг ачаа A → шат нээгдэнэ');
  assert.equal(mirVerdictFor(map.get('SLB-REP-MA-P2')), 'R', 'бүгд R → R');
  assert.equal(chainOf('A', 'ok', { MIR: mirVerdictFor(map.get('SLB-REP-MA-P2')) })[1].state, 'rejected');
  assert.equal(chainOf('A', 'ok', { MIR: mirVerdictFor(map.get('SLB-REP-MA-P1')) })[2].state, 'next', 'MIR A → FIC хүлээгдэж буй');
}
console.log('✅ MIR — мөр · MA-аар бүлэглэх · олон ачааны шат');

/* 7. FIC · М-акт — мөр задлах · MA-аар бүлэглэх · шат (нэг A хангалттай · хүлээж буй = null · бүгд R = R) */
{
  const { fmRowOf, fmByMa, fmVerdictFor } = await import('@/lib/ficMakt.ts');
  const { chainOf, ipcReady } = await import('@/lib/ma.ts');
  const f = (o) => fmRowOf({ objectid: 1, kind: 'FIC', ma_no: 'M1', pdf_item: 'x', status: 'pending', uploaded_by: 'a', ...o });
  assert.equal(f({ status: 'bogus' }).status, 'pending');
  assert.equal(f({ kind: 'makt' }).kind, 'MAKT');
  const map = fmByMa([f({ objectid: 1, status: 'R' }), f({ objectid: 4, status: 'pending' }), f({ objectid: 2, kind: 'MAKT', status: 'A' }), f({ objectid: 9, ma_no: '' })]);
  const e = map.get('M1');
  assert.deepEqual(e.FIC.map((x) => x.oid), [4, 1]);
  assert.equal(map.has(''), false);
  assert.equal(fmVerdictFor(undefined), undefined);
  assert.equal(fmVerdictFor(e.FIC), null, 'батлагдсан алга, хүлээж буй байна → шийдвэр хүлээж буй');
  assert.equal(fmVerdictFor([f({ status: 'R' })]), 'R');
  assert.equal(fmVerdictFor([f({ status: 'R' }), f({ status: 'AN' })]), 'A');
  /* бүх гинж: MA A → MIR A → FIC A → М-акт A = IPC */
  assert.equal(ipcReady(chainOf('A', 'ok', { MIR: 'A', FIC: fmVerdictFor([f({ status: 'A' })]), MAKT: fmVerdictFor(e.MAKT) })), true);
  assert.equal(chainOf('A', 'ok', { MIR: 'R', FIC: 'A', MAKT: 'A' })[3].state, 'locked', 'MIR R → FIC/М-акт батлагдсан ч хаалттай');
}
console.log('✅ FIC · М-акт — мөр · бүлэглэх · шат · бүтэн гинж = IPC');

/* ── 2026-10-12 (дарааллын аудит): `decideFm` — гинжийн шат `locked` бол шийдвэр гаргахгүй (`addFm`-ийн ижил `chainOf`) ── */
{
  const { readFileSync } = await import('node:fs');
  const L = readFileSync(new URL('./ficMakt.ts', import.meta.url), 'utf8');
  const fn = L.slice(L.indexOf('export async function decideFm('));
  const chain = fn.indexOf('chainOf(ma.verdict');
  const fresh = fn.indexOf("queryFm(url, `objectid = ${Number(row.oid)}`)");
  const write = fn.indexOf('await post<');
  assert.ok(chain > 0 && fresh > chain && write > fresh, 'decideFm: гинжийн шалгалт `pending` уншилт ба бичилтийн ӨМНӨ байх ёстой');
  assert.ok(/stage\.state === 'locked'\) \{\s*throw new Error/.test(fn.slice(chain, fresh)), 'decideFm: locked шатанд шиддэггүй');
  const add = L.slice(L.indexOf('export async function addFm('), L.indexOf('export async function decideFm('));
  assert.ok(/stage\.state === 'locked'/.test(add), 'addFm: locked шалгалт алга (хуучин дүрэм)');
  /* 2026-12-01: хоёулаа MA-гийн хоёр PDF-ийн хаалгыг (`maDocsGate`) гинжээс ӨМНӨ, бичилтээс өмнө дуудна */
  const gate = fn.indexOf('await maDocsGate(ma)');
  assert.ok(gate > 0 && gate < chain, 'decideFm: MA-гийн PDF-ийн хаалга алга');
  assert.ok(add.indexOf('await maDocsGate(ma)') > 0 && add.indexOf('await maDocsGate(ma)') < add.indexOf('entUploadPdf('), 'addFm: баримтын хаалга PDF оруулахаас өмнө биш');
  console.log('✅ 2026-10-12 — decideFm гинжийн locked шалгалт');
}

/* Actual FIC/М-акт module, with only its external services replaced. The fake
 * server independently evaluates WHERE and applies each calculation atomically. */
{
  const [{ readFileSync }, vm, ts, ma, mir, { PKGS }, { calculateRows, whereMatches }] = await Promise.all([
    import('node:fs'), import('node:vm'), import('typescript'), import('@/lib/ma.ts'), import('@/lib/mir.ts'),
    import('@/modules/sheet/bagts.pkg'), import('./hyanaltDecision.fake.mjs'),
  ]);
  const source = readFileSync(new URL('./ficMakt.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const target = 'https://fm.test/rest/services/Hosted/FIC/FeatureServer/0';
  const T0 = Date.UTC(2026, 9, 21, 6, 7, 8, 123);
  const original = (kind = 'FIC') => ({
    objectid: 1, kind, ma_no: 'M1', status: 'pending', reason: null,
    uploaded_by: 'uploader', decided_by: null, decided_at: null,
  });
  const fields = ['objectid', 'kind', 'ma_no', 'status', 'reason', 'uploaded_by', 'decided_by', 'decided_at'];
  const state = {};
  const reset = (row = original()) => Object.assign(state, {
    rows: [row], requests: [], writes: 0, fallback: 0, barrier: null, deleted: [],
    metadata: { supportsCalculate: true, fields: fields.map((name) => ({ name })) },
    response: undefined, failure: null, beforeCalculate: null, missingDocs: [], uploads: 0,
  });
  const json = (value) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  // Preserve quoted strings while converting the fake server's UTC date literals
  // to numeric epoch values. Production still sends the standard SQL timestamp.
  const sqlForFake = (sql) => sql.replace(/N?'(?:''|[^'])*'|timestamp\s+'[^']*'/gi, (token) =>
    /^timestamp/i.test(token) ? String(Date.parse(`${token.slice(token.indexOf("'") + 1, -1).replace(' ', 'T')}Z`)) : token);
  const commit = (body) => {
    const calculation = new URLSearchParams(body);
    calculation.set('where', sqlForFake(body.get('where')));
    return json(calculateRows(state.rows, calculation, () => { state.writes += 1; }));
  };
  const fetch = async (url, init) => {
    const body = new URLSearchParams(init.body);
    if (url.endsWith('/sharing/rest/search')) return json({ results: [{ title: 'Selbe_Chanar_FIC_MAKT', url: target.slice(0, -2) }] });
    if (url === target) return json(state.metadata);
    if (url === `${target}/query`) return json({ features: state.rows
      .filter((row) => whereMatches(body.get('where'), row)).map((row) => ({ attributes: { ...row } })) });
    if (url === `${target}/applyEdits`) { state.fallback += 1; throw new Error('unconditional write forbidden'); }
    assert.equal(url, `${target}/calculate`, 'only the conditional writer may mutate');
    state.requests.push(body);
    state.beforeCalculate?.();
    if (state.response !== undefined) return json(state.response);
    if (state.failure === 'before') throw new TypeError('connection lost before write');
    if (state.failure === 'after') { commit(body); throw new TypeError('committed response lost'); }
    if (state.barrier) return new Promise((resolve) => {
      state.barrier.pending.push({ body, resolve });
      if (state.barrier.pending.length === 2) state.barrier.ready();
    });
    return commit(body);
  };
  const tr = (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => String(args[i]));
  const client = (user) => {
    const dependencies = {
      '@/lib/i18nCore': { t: tr },
      '@/lib/entDocs': { ENT_PORTAL: 'https://fm.test/portal', entSession: () => ({ token: user, user }), entStamp: async () => {}, entExactUser: async () => user,
        entUploadPdf: async () => { state.uploads += 1; return { item: { id: 'ITEM1', owner: 'item_owner' } }; },
        entDeletePdf: async (id, owner) => { state.deleted.push([id, owner]); } },
      '@/lib/services/env': { ENT_HOSTED: '' },
      /* MA-гийн хавсралтын уншилт (геопортал) — стуб: `state.missingDocs` = дутуу PDF-ийн төрлүүд */
      '@/lib/ma': { ...ma, loadMa: async () => [rowOf(attrs({ resp_no: 'M1' }))], maDocsMissingNow: async () => state.missingDocs },
      '@/lib/mir': { ...mir, loadMir: async () => [{ oid: 1, maNo: 'M1', verdict: 'A' }] },
      '@/lib/chanarAcl': {}, '@/lib/who': { currentUser: () => user, requireCap: () => {}, superSelfOk: () => false },
      '@/lib/services': { AUTH: { appId: '' } }, '@/modules/sheet/bagts.pkg': { PKGS },
      '@/modules/chanar/chanarUi': { fromDateInput: () => null },
    };
    const exports = {};
    vm.runInNewContext(compiled, {
      exports, require: (name) => { assert.ok(Object.hasOwn(dependencies, name), name); return dependencies[name]; },
      fetch, URLSearchParams, AbortSignal, Date, console,
    }, { filename: 'ficMakt.ts' });
    return exports;
  };
  const a = client('reviewer_a');
  const b = client('reviewer_b');
  for (const kind of ['FIC', 'MAKT']) {
    for (const first of ['reviewer_a', 'reviewer_b']) {
      reset(original(kind));
      // М-акт also needs an approved FIC in its existing chain preflight.
      if (kind === 'MAKT') state.rows.push({ ...original(), objectid: 2, status: 'A' });
      let ready;
      const arrived = new Promise((resolve) => { ready = resolve; });
      const barrier = { pending: [], ready }; state.barrier = barrier;
      const expected = a.fmRowOf(state.rows[0]);
      const calls = [a.decideFm(expected, 'A', 'Approval'), b.decideFm(expected, 'R', "O'Brien's return")]
        .map((p) => p.then(() => ({ ok: true }), (error) => ({ ok: false, error })));
      await Promise.race([arrived, Promise.all(calls).then(() => {
        assert.fail('both decisions finished before reaching the atomic calculation barrier');
      })]);
      assert.equal(barrier.pending.length, 2, 'both clients read pending before either UPDATE');
      const winner = barrier.pending.find((x) => x.body.get('token') === first);
      const loser = barrier.pending.find((x) => x !== winner);
      winner.resolve(commit(winner.body));
      assert.equal((await calls[first === 'reviewer_a' ? 0 : 1]).ok, true);
      const completed = structuredClone(state.rows);
      loser.resolve(commit(loser.body));
      const outcomes = await Promise.all(calls);
      assert.equal(outcomes.filter((x) => x.ok).length, 1);
      assert.match(outcomes.find((x) => !x.ok).error.message, /Төлөв өөрчлөгдсөн/);
      assert.deepEqual(state.rows, completed, 'a delayed loser cannot change the winning attribution, date or reason');
      assert.equal(state.rows[0].decided_by, first);
      assert.equal(state.rows[0].status, first === 'reviewer_a' ? 'A' : 'R');
      assert.equal(state.rows[0].reason, first === 'reviewer_a' ? 'Approval' : "O'Brien's return");
      assert.equal(state.writes, 1);
      assert.equal(state.fallback, 0);
    }
  }
  for (const metadata of [{}, { supportsCalculate: false }, { supportsCalculate: true },
    { supportsCalculate: true, fields: fields.filter((x) => x !== 'status').map((name) => ({ name })) }]) {
    reset(); state.metadata = metadata;
    const before = structuredClone(state.rows);
    await assert.rejects(a.decideFm(a.fmRowOf(state.rows[0]), 'A', ''), /дэмжигдээгүй/);
    assert.deepEqual(state.rows, before);
    assert.equal(state.requests.length, 0);
    assert.equal(state.fallback, 0);
  }
  for (const field of ['reason', 'decided_by', 'decided_at', 'kind', 'ma_no', 'uploaded_by']) {
    reset();
    state.beforeCalculate = () => { state.rows[0][field] = field === 'decided_at' ? T0 : 'concurrent'; };
    await assert.rejects(a.decideFm(a.fmRowOf(state.rows[0]), 'A', ''), /Төлөв өөрчлөгдсөн/);
    assert.equal(state.writes, 0, `guarded metadata: ${field}`);
    assert.equal(state.fallback, 0);
  }
  reset({ ...original(), reason: "O'Brien AND (status = 'A')", decided_by: 'old_reviewer', decided_at: T0 });
  await a.decideFm(a.fmRowOf(state.rows[0]), 'AN', 'With notes');
  assert.equal(state.writes, 1);
  assert.ok(state.requests[0].get('where').includes("timestamp '2026-10-21 06:07:08.123'"), 'date predicates use UTC including milliseconds');
  assert.equal(JSON.parse(state.requests[0].get('calcExpression')).find((x) => x.field === 'decided_at').value, state.rows[0].decided_at);
  for (const response of [{}, { success: false, updatedFeatureCount: 0 }, { success: false, updatedFeatureCount: 1 }, { success: true },
    { success: true, updatedFeatureCount: '1' }, { success: true, updatedFeatureCount: 2 }, { success: true, updatedFeatureCount: -1 }]) {
    reset(); state.response = response;
    await assert.rejects(a.decideFm(a.fmRowOf(state.rows[0]), 'A', ''), /үр дүн дутуу/);
    assert.equal(state.requests.length, 1, 'malformed response is not replayed');
    assert.equal(state.fallback, 0);
  }
  reset(); state.failure = 'before';
  await assert.rejects(a.decideFm(a.fmRowOf(state.rows[0]), 'A', ''));
  assert.equal(state.writes, 0);
  assert.equal(state.requests.length, 1);
  reset(); state.failure = 'after';
  const stale = a.fmRowOf(state.rows[0]);
  await assert.rejects(a.decideFm(stale, 'A', 'Committed approval'));
  assert.equal(state.writes, 1);
  assert.equal(state.requests.length, 1, 'lost write response never triggers a retry or cleanup write');
  assert.equal(state.rows[0].decided_by, 'reviewer_a');
  await assert.rejects(b.decideFm(stale, 'R', 'Late return'), /аль хэдийн шийдвэрлэгдсэн/);
  assert.equal(state.writes, 1);
  assert.equal(state.fallback, 0);
  /* 2026-11-27: addFm — мөр нэмэгдээгүй бол оруулсан PDF item буцаан устгагдана; мөр үнэндээ нэмэгдсэн бол устгахгүй */
  reset();
  const pdf = { name: 'fic.pdf', type: 'application/pdf' };
  await assert.rejects(a.addFm({ kind: 'FIC', maNo: 'M1', docNo: 'D1', docDate: '', file: pdf }), /PDF буцаан устгагдсан/);
  assert.deepEqual(state.deleted, [['ITEM1', 'item_owner']], 'мөргүй үлдсэн PDF item устгагдсан');
  reset();
  state.rows.push({ ...original(), objectid: 7, pdf_item: 'ITEM1' });
  await a.addFm({ kind: 'FIC', maNo: 'M1', docNo: 'D1', docDate: '', file: pdf });
  assert.deepEqual(state.deleted, [], 'хариу алдагдсан ч мөр бий — PDF устгахгүй');
  /* 2026-12-01: MA-гийн хоёр PDF-ийн аль нэг дутуу бол FIC · М-акт оруулахгүй, шийдвэрлэхгүй — дутуу PDF-ийн нэртэй алдаа */
  reset(); state.missingDocs = ['submittal', 'response'];
  await assert.rejects(a.addFm({ kind: 'FIC', maNo: 'M1', docNo: 'D1', docDate: '', file: pdf }),
    /MA M1-д PDF дутуу: «Гүйцэтгэгчийн MA хүсэлт», «Хариу бичгийн эх скан»\./);
  assert.equal(state.uploads, 0, 'PDF дутуу MA-д FIC оруулагдахгүй');
  state.missingDocs = ['response'];
  await assert.rejects(a.decideFm(a.fmRowOf(state.rows[0]), 'A', ''), /M1-д PDF дутуу: «Хариу бичгийн эх скан»\./);
  assert.equal(state.requests.length, 0, 'PDF дутуу MA-гийн баримтад шийдвэр бичигдэхгүй');
  assert.equal(state.writes, 0);
  state.missingDocs = [];
  await a.decideFm(a.fmRowOf(state.rows[0]), 'A', '');
  assert.equal(state.writes, 1, 'хоёр PDF бүрдсэний дараа шийдвэр гарна');
  /* жинхэнэ `maDocsMissingNow`: шийдвэр A/AN биш MA-д портал руу хайлт хийхгүй (гинж өөрөө хаана) */
  assert.deepEqual(await ma.maDocsMissingNow(rowOf(attrs({ resp_no: 'M9', verdict: 'R' }))), []);
  assert.deepEqual(await ma.maDocsMissingNow(rowOf(attrs({ resp_no: 'M9', verdict: null }))), []);
  console.log('✅ FIC · М-акт — atomic WHERE · two race orders · guarded metadata · fail-closed · lost response · addFm цэвэрлэгээ');
}
