/**
 * MIR (материалын үзлэг) — цэвэр логик: Survey123 мөр → `MirRow`, хавсралтын туг, MA-гийн шат.
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/mir.check.mjs
 */
import assert from 'node:assert/strict';
import { mirRowOf, mirsByMa, mirVerdictFor } from '@/lib/mir.ts';

const attrs = (o = {}) => ({
  objectid: 7, uniquerowid: 'R7', doc_no: 'NBG-SLB-MIR-0001', insp_date: 1_700_000_000_000, pkg: 'b1_9f', pkg_label: 'Багц 1 · 9 давхар',
  ma_no: 'SLB-REP-MA-P0100-0015-00', material_name: 'Арматур', verdict: 'A', x_count: 0, att_flags: 'lab cert photo', ...o,
});

/* 1. хавсралтын туг — зайгаар 3 туг; таслалаар; давхардал · хоосон хасна; «s» үсэгтэй утга бүтэн */
{
  assert.deepEqual(mirRowOf(attrs()).attFlags, ['lab', 'cert', 'photo'], '⚠️ зайгаар тусгаарласан 3 туг');
  assert.deepEqual(mirRowOf(attrs({ att_flags: 'lab,cert' })).attFlags, ['lab', 'cert'], 'Survey123 таслалаар');
  assert.deepEqual(mirRowOf(attrs({ att_flags: ' photos  photos,invoice ' })).attFlags, ['photos', 'invoice'], '«s» үсэг тасрахгүй · давхардалгүй');
  assert.deepEqual(mirRowOf(attrs({ att_flags: null })).attFlags, []);
  assert.deepEqual(mirRowOf(attrs({ att_flags: '' })).attFlags, []);
}
console.log('✅ mirRowOf — att_flags зай · таслал · давхардалгүй');

/* 2. MA-аар бүлэглэх · шатын дүн */
{
  const map = mirsByMa([mirRowOf(attrs({ objectid: 1, verdict: 'R' })), mirRowOf(attrs({ objectid: 3 })), mirRowOf(attrs({ objectid: 9, ma_no: '' }))]);
  assert.deepEqual(map.get('SLB-REP-MA-P0100-0015-00').map((r) => r.oid), [3, 1], 'сүүлийнх эхэнд');
  assert.equal(map.has(''), false, 'MA-гүй мөр бүлэгт орохгүй');
  assert.equal(mirVerdictFor(map.get('SLB-REP-MA-P0100-0015-00')), 'A', 'нэг ачаа A → шат нээгдэнэ');
  assert.equal(mirVerdictFor([mirRowOf(attrs({ verdict: 'R' }))]), 'R');
  assert.equal(mirVerdictFor([mirRowOf(attrs({ verdict: 'R' })), mirRowOf(attrs({ verdict: null }))]), null, 'шийдвэргүй ачаа → хүлээж буй');
  assert.equal(mirVerdictFor(undefined), undefined);
  assert.equal(mirVerdictFor([]), undefined);
}
console.log('✅ mirsByMa · mirVerdictFor');

/* 3. 2026-10-22 (аудит): эцгийн түлхүүр `uniquerowid || globalid`, GUID талбарын бичиглэл `{ТОМ}` */
{
  const { guidBraced } = await import('@/lib/mir.ts');
  assert.equal(guidBraced('2d70dc7c-7bec-4fd6-bfd3-1bf1b1135c85'), '{2D70DC7C-7BEC-4FD6-BFD3-1BF1B1135C85}');
  assert.equal(guidBraced(' {ABC} '), '{ABC}');
  assert.equal(guidBraced(null), '');
  assert.equal(mirRowOf(attrs({ uniquerowid: null, globalid: '{2d70dc7c-0000}' })).rowId, '{2D70DC7C-0000}', 'uniquerowid NULL → globalid');
  assert.equal(mirRowOf(attrs({ uniquerowid: 'u1', globalid: '{G}' })).rowId, '{U1}', 'uniquerowid тэргүүнд');
  assert.equal(mirRowOf(attrs({ uniquerowid: null, globalid: null })).rowId, '', 'хоёулаа хоосон');
}
console.log('✅ MIR — rowId = uniquerowid || globalid (2026-10-22)');

/* 4. 2026-12-01 (хэрэглэгчийн шийдвэр): MA «Батлагдсан» биш бол MIR-ийн хавсралт нэмэх · устгах хориотой — бичилтийн хаалга
      `mirMaGate` (дүрэм: `ma.maUnapprovedWhy` — шийдвэр A/AN БА хоёр PDF), дэлгэцийн түгжээ `Ma.tsx` (`lockWhy`) */
{
  const { readFileSync } = await import('node:fs');
  const { mirMaGate } = await import('@/lib/mir.ts');
  const { maUnapprovedWhy } = await import('@/lib/ma.ts');
  const ma = (o = {}) => ({ oid: 1, respNo: 'M1', verdict: 'A', ...o });
  let reads = 0;
  const io = (rows, missing = []) => ({ loadMa: async () => rows, missingNow: async () => { reads += 1; return missing; } });

  await assert.rejects(mirMaGate('M1', io([ma({ verdict: 'R' })])), /MIR-ийн хавсралтыг өөрчлөх боломжгүй — материал баталгаажуулалт батлагдаагүй: MA M1 буцаагдсан \(R\)\./, 'R → татгалзана');
  await assert.rejects(mirMaGate('M1', io([ma({ verdict: null })])), /MA M1-д шийдвэр гараагүй\./, 'шийдвэргүй → татгалзана');
  await assert.rejects(mirMaGate('M1', io([ma()], ['response'])), /MA M1-д PDF дутуу: «Хариу бичгийн эх скан»\./, 'A боловч PDF дутуу → татгалзана');
  await assert.rejects(mirMaGate('M1', io([ma({ verdict: 'AN' })], ['submittal', 'response'])),
    /PDF дутуу: «Гүйцэтгэгчийн MA хүсэлт», «Хариу бичгийн эх скан»\./, 'AN, хоёр PDF дутуу');
  reads = 0;
  await assert.rejects(mirMaGate('M404', io([ma()])), /«M404» дугаартай MA олдсонгүй\./, 'дугаар таараагүй → батлагдаагүй');
  await assert.rejects(mirMaGate('  ', io([ma({ respNo: '' })])), /MIR-д MA дугаар бичигдээгүй\./, 'MA дугааргүй MIR дугааргүй MA-тай таарахгүй');
  assert.equal(reads, 0, 'MA олдоогүй бол хавсралт уншихгүй');
  await mirMaGate('M1', io([ma()]));
  await mirMaGate(' M1 ', io([ma({ verdict: 'AN' })]));
  /* нэг дугаартай олон илгээлт — сүүлийнх (objectid их) нь шийднэ (`ficMakt.maOf`-той ижил) */
  await assert.rejects(mirMaGate('M1', io([ma({ oid: 1 }), ma({ oid: 2, verdict: 'R' })])), /буцаагдсан/);
  await mirMaGate('M1', io([ma({ oid: 1, verdict: 'R' }), ma({ oid: 2 })]));

  /* дүрэм нэг: дэлгэц ба бичилт хоёулаа `maUnapprovedWhy` */
  assert.equal(maUnapprovedWhy(ma(), []), '');
  assert.equal(maUnapprovedWhy(ma({ verdict: 'R' }), []), 'MA M1 буцаагдсан (R).');
  assert.equal(maUnapprovedWhy(undefined, [], 'X'), '«X» дугаартай MA олдсонгүй.');

  const L = readFileSync(new URL('./mir.ts', import.meta.url), 'utf8');
  for (const fn of ['addMirAtt', 'deleteMirAtt']) {
    const body = L.slice(L.indexOf(`export async function ${fn}(`)).split('\n}')[0];
    assert.match(body, /requireAttachCap\(\);[\s\S]*await requireMirScope\(m\);[\s\S]*await mirMaGate\(m\.maNo\);[\s\S]*(addDoc|deleteDoc)\(/,
      `${fn}: эрх → багцын хүрээ → MA хаалга → бичилт`);
  }
  assert.match(L, /maUnapprovedWhy\(ma, ma \? await io\.missingNow\(ma\) : \[\], no\)/, 'хаалга нь хуваалцсан дүрмийг дуудна');

  const U = readFileSync(new URL('../modules/Ma.tsx', import.meta.url), 'utf8');
  assert.match(U, /const mirLockWhy = chain\[0\]\.state === 'done' \? ''/, 'MA шат «Батлагдсан» үед л түгжээгүй');
  assert.match(U, /maUnapprovedWhy\(r, atts \? maDocsMissing\(atts\) : \[\]\)/, 'дэлгэцийн шалтгаан нь бичилтийн хаалгатай нэг дүрэм');
  assert.match(U, /<MirList mirs=\{mirs\} canAttach=\{canAttach\} lockWhy=\{mirLockWhy\} \/>/, 'MIR цонх түгжээг авна');
  assert.match(U, /<MirItem key=\{m\.oid\} m=\{m\} canAttach=\{canAttach\} lockWhy=\{lockWhy\} \/>/);
  assert.match(U, /<MirInfo m=\{m\} st=\{st\} canAttach=\{canAttach\} lockWhy=\{lockWhy\} \/>/);
  assert.match(U, /<DocsPanel subject=\{\{ kind: 'mir', mir: m \}\} canAttach=\{canAttach\} lockWhy=\{lockWhy\} \/>/, 'MIR-ийн хавсралтын самбар түгжээг авна');
  assert.doesNotMatch(U, /<DocsPanel subject=\{\{ kind: 'ma'[^\n]*lockWhy/, 'MA-гийн өөрийн хавсралт түгжигдэхгүй');
  assert.match(U, /className=\{s\.chipX\} disabled=\{busy \|\| locked\}/, 'устгах товч идэвхгүй');
  assert.match(U, /className=\{s\.ghostBtn\} disabled=\{busy \|\| locked\} onClick=\{\(\) => \{ void upload\(\); \}\}/, 'хавсаргах товч идэвхгүй');
}
console.log('✅ MIR — MA батлагдаагүй бол хавсралт нэмэх · устгах хориотой (хаалга + дэлгэцийн түгжээ, 2026-12-01)');
