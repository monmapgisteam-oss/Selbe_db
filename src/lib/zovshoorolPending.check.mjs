/**
 * ЗӨВШӨӨРӨЛ — ХООСОН ТӨЛӨВ · ТӨЛӨВИЙН ШҮҮЛТ · УДАЖ БУЙ «ХҮЛЭЭГДЭЖ БУЙ» (сүлжээгүй).
 *
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/zovshoorolPending.check.mjs
 *
 * Хамгаалж буй алдаа:
 *  1. Хүлээлтийн насыг `ognoo`-оор тоолох — тэр нь ШИЙДВЭРЛЭСЭН огноо тул
 *     «Хүлээгдэж буй» мөрд хоосон; нас нь Editor Tracking-ийн `CreationDate`.
 *  2. Бүртгэгдсэн цаг мэдэгдэхгүй мөрийг «0 хоног» (= шинэ) гэж үзэх — `null`.
 *  3. Зөвшөөрөл 0 үед хуудас толгойтой хоосон үлдэх (хоосон төлөв алга байв).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TOLOV, PENDING_STALE_DAYS, pendingAgeDays, isStalePending, filterZov, summarize,
  sinceFieldsOf, sinceOf,
} from './zovshoorol.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 1, 12);
const z = (o) => ({
  /* 2026-12-09 (10-12): стандарт нэр — стандарт бус нэр засварт засагдана (доор шалгана) */
  oid: 1, bagts: 'Багц-1', shat: 1, ner: 'x', selbe: '', tolov: TOLOV.wait, ognoo: null,
  dugaar: '', baiguullaga: '', hariutsagch: '', tailbar: '', since: null, ...o,
});

/* ══════════════ 1. Босго ══════════════ */
assert.equal(PENDING_STALE_DAYS, 30, 'анхдагч босго 30 хоног');

/* ══════════════ 2. Нас ══════════════ */
assert.equal(pendingAgeDays(z({ since: NOW - 45 * DAY }), NOW), 45);
assert.equal(pendingAgeDays(z({ since: null }), NOW), null, 'бүртгэгдсэн цаг алга → null (0 БИШ)');
assert.equal(pendingAgeDays(z({ tolov: TOLOV.ok, since: NOW - 90 * DAY }), NOW), null, 'шийдвэрлэсэн нь хүлээгдээгүй');
assert.equal(pendingAgeDays(z({ since: NOW + DAY }), NOW), 0, 'ирээдүйн тамга сөрөг нас өгөхгүй');

/* ══════════════ 3. Удаж буй эсэх ══════════════ */
assert.ok(isStalePending(z({ since: NOW - 31 * DAY }), NOW), '31 хоног → удаж буй');
assert.ok(!isStalePending(z({ since: NOW - 30 * DAY }), NOW), '30 хоног → хараахан биш («-аас ИЛҮҮ»)');
assert.ok(!isStalePending(z({ since: null }), NOW), 'нас мэдэгдэхгүй → тэмдэглэхгүй');
assert.ok(!isStalePending(z({ tolov: TOLOV.no, since: NOW - 99 * DAY }), NOW));
assert.ok(isStalePending(z({ since: NOW - 8 * DAY }), NOW, 7), 'босгыг өөрчилж болно');
console.log('✅ хүлээлтийн нас ба «удаж буй» босго');

/* ══════════════ 4. Шүүлт ══════════════ */
const rows = [
  z({ oid: 1, since: NOW - 60 * DAY }),
  z({ oid: 2, since: NOW - 5 * DAY }),
  z({ oid: 3, tolov: TOLOV.ok, ognoo: NOW }),
  z({ oid: 4, tolov: TOLOV.no, ognoo: NOW }),
  z({ oid: 5, tolov: 'unknown' }),
  z({ oid: 6, since: null }),
];
const ids = (f) => filterZov(rows, f, NOW).map((r) => r.oid);
assert.deepEqual(ids('all'), [1, 2, 3, 4, 5, 6]);
assert.deepEqual(ids('wait'), [1, 2, 6]);
assert.deepEqual(ids('stale'), [1]);
assert.deepEqual(ids('ok'), [3]);
assert.deepEqual(ids('no'), [4]);
assert.deepEqual(ids('unknown'), [5]);
console.log('✅ төлөвийн шүүлт');

/* ══════════════ 5. Хураангуй ══════════════ */
const sm = summarize(rows, NOW);
assert.equal(sm.stale, 1);
assert.equal(sm.wait, 3, '`stale` нь `wait`-ийн дэд олонлог — давхар тоолохгүй');
assert.equal(sm.ok + sm.wait + sm.no + sm.unknown, sm.total);
assert.equal(summarize(rows).stale, 0, '`now`-гүй дуудагчид (CEO, тайлан) өөрчлөгдөхгүй');
assert.equal(summarize([rows[0]], NOW).alert, false);
console.log('✅ хураангуй: удаж буй тоо, alert өөрчлөгдөөгүй');

/* ══════════════ 6. Editor Tracking-ийн талбар — метадатагаас ══════════════ */
const sf = sinceFieldsOf({
  editFieldsInfo: { creationDateField: 'created_date', creatorField: 'created_user', editDateField: 'last_edited_date', editorField: 'last_edited_user' },
});
assert.deepEqual(sf, { created: 'created_date', edited: 'last_edited_date' });
assert.equal(sinceFieldsOf({ editFieldsInfo: null }), null, 'тохиргоо унтраалттай → null');
assert.equal(sinceFieldsOf(null), null);
assert.equal(sinceOf({ created_date: 100, last_edited_date: 200 }, sf), 100, 'ҮҮСГЭСЭН огноо давамгайлна');
assert.equal(sinceOf({ created_date: null, last_edited_date: 200 }, sf), 200, 'үүсгэсэн алга → сүүлд зассан');
assert.equal(sinceOf({ created_date: null, last_edited_date: null }, sf), null);
assert.equal(sinceOf({ created_date: 0 }, sf), null, '0 тамга = огноо алга');
assert.equal(sinceOf({ created_date: 100 }, null), null, 'метадатагүй → null');
console.log('✅ бүртгэгдсэн цаг: CreationDate → EditDate → null');

/* ══════════════ 7. Харагдац — хоосон төлөв, шүүлт, тэмдэглэгээ (эх код) ══════════════ */
{
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  const src = strip(fs.readFileSync('src/modules/Zovshoorol.tsx', 'utf8'));
  assert.match(src, /rows\.length === 0 \?/, 'Зөвшөөрөл: 0 мөрийн салаа алга');
  assert.match(src, /tr\('Зөвшөөрөл бүртгэгдээгүй'\)/, 'Зөвшөөрөл: хоосон төлөвийн бичвэр');
  assert.match(src, /filterZov\(rows, flt, now\)/, 'Зөвшөөрөл: төлөвийн шүүлт алга');
  assert.match(src, /isStalePending\(z, now\)/, 'Зөвшөөрөл: удаж буй тэмдэглэгээ алга');
  assert.doesNotMatch(src.replace(/setNow\(Date\.now\(\)\)/g, ''), /Date\.now\(\)/,
    'Зөвшөөрөл: render доторх Date.now() цэвэр бус');
  const css = fs.readFileSync('src/modules/zovshoorol.module.css', 'utf8');
  const stale = /\.stale\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.ok(stale, '.stale класс алга');
  assert.doesNotMatch(stale, /animation/, 'удаж буй хүлээлт анивчих ёсгүй');
  /* 2026-11-24: «Зөвшөөрлийн явц» ЗӨВХӨН ХАРАХ — бүртгэл readOnly; засах нь «Зөвшөөрөл оруулах» хуудсанд */
  const page = /export function Zovshoorol\(\)[\s\S]*?\n\}/.exec(src)?.[0] ?? '';
  assert.match(page, /<ZovPlan canEdit=\{false\} \/>/, 'явцын хуудас: ZovPlan засахгүй');
  assert.match(page, /<ZovRegister readOnly \/>/, 'явцын хуудас: бүртгэл readOnly');
  assert.match(src, /const canEdit = useMemo\(\s*\(\) => !readOnly && hasCap\(/, 'readOnly бол эрхтэй ч canEdit=false');
  for (const btn of [/canEdit && \(\s*<button[^>]*onClick=\{\(\) => setEdit\(blank\('', 1\)\)\}/, /<ZovPdf z=\{z\} canEdit=\{canEdit\} \/>/, /\{canEdit && \(\s*<div className=\{s\.actions\}>/]) {
    assert.match(src, btn, `нэмэх/засах/PDF нь canEdit-ээр хаагдана: ${btn}`);
  }
  const reg = fs.readFileSync('src/components/viewRegistry.tsx', 'utf8');
  assert.match(reg, /zovshoorolTtb: \(\) => <><ZovshoorolTtb \/><ZovRegister \/><\/>/, '«Зөвшөөрөл оруулах»: засах боломжтой бүртгэл');
  assert.match(reg, /import\('@\/modules\/Zovshoorol'\)\.then\(\(m\) => m\.ZovRegister\)/);
}
console.log('✅ харагдац: хоосон төлөв · шүүлт · тэмдэглэгээ');

/* ══════════════ 8. diffZov — танигдаагүй төлөв, null/'' (2026-10-09) ══════════════ */
{
  const { diffZov, F } = await import('./zovshoorol.ts');
  const row = z({ oid: 9, tolov: 'unknown', dugaar: '', selbe: '', tailbar: '' });
  const draft = (o) => ({ ...row, tolov: TOLOV.wait, ...o });
  assert.deepEqual(diffZov(row, draft({})), { [F.tolov]: TOLOV.wait },
    'танигдаагүй серверийн төлөв ЗААВАЛ бичигдэнэ (сонголт ижил мэт харагдсан ч)');
  assert.deepEqual(diffZov(row, draft({ tolov: null })), {}, 'төлөв сонгоогүй (null) бол бичихгүй');
  /* 2026-12-09 (10-12): серверт стандарт бус нэр / хоосон код — бусад засвартай хамт засагдана */
  const odd = z({ oid: 9, bagts: 'Багц 1', bagtsKod: null });
  const dOdd = diffZov(odd, { ...odd, tolov: TOLOV.wait, ner: 'y' });
  assert.equal(dOdd[F.bagts], 'Багц-1', 'стандарт нэрээр дахин бичнэ');
  assert.ok('bagts_kod' in dOdd, 'хоосон код бичигдэнэ');
  const known = z({ oid: 9, tolov: TOLOV.wait, dugaar: '', selbe: '' });
  assert.deepEqual(diffZov(known, { ...known }), {}, "'' ↔ '' — ялгаа алга");
  assert.deepEqual(diffZov(known, { ...known, dugaar: 'A-1' }), { [F.dugaar]: 'A-1' });
  assert.deepEqual(diffZov({ ...known, dugaar: 'A-1' }, { ...known, dugaar: '' }), { [F.dugaar]: null },
    "хоослох нь '' биш null бичнэ");
}
console.log("✅ diffZov: танигдаагүй төлөв · null/'' хэвийншүүлэлт");

/* ══════════════ 9. saveZov — хариуны боловсруулалт (хуурамч post, 2026-10-09) ══════════════ */
{
  const { saveZov, F, TOLOV: T } = await import('./zovshoorol.ts');
  const calls = [];
  let reply = {};
  let dupRows = [];
  /* 2026-10-09: дараалсан асуулгын хариу (урьдчилсан → бичсэний дараах тоолол) — хоосон бол `dupRows` */
  const queryQueue = [];
  let lose = false;
  const realF = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    const p = Object.fromEntries(new URLSearchParams(String(init?.body ?? '')));
    calls.push({ u, p });
    let body;
    if (u.endsWith('/applyEdits') && lose && !p.deletes) throw new TypeError('fetch failed');
    if (u.endsWith('/applyEdits')) body = p.deletes ? { deleteResults: [{ success: true }] } : reply;
    else if (u.endsWith('/query')) body = { features: (queryQueue.length ? queryQueue.shift() : dupRows).map((a) => ({ attributes: a })) };
    else body = { objectIdField: 'objectid', fields: [] };
    return { ok: true, status: 200, json: async () => structuredClone(body), text: async () => JSON.stringify(body) };
  };
  const draft = { bagts: 'Багц 1', shat: 3, ner: 'Шинэ', selbe: '', tolov: T.wait, ognoo: null,
    dugaar: '', baiguullaga: '', hariutsagch: '', tailbar: '' };
  const edits = () => calls.filter((c) => c.u.endsWith('/applyEdits'));
  try {
    /* нэмэх — давхардалгүй → шинэ OID */
    reply = { addResults: [{ success: true, objectId: 42 }] };
    assert.equal(await saveZov(draft), 42);
    const dupQ = calls.find((c) => c.u.endsWith('/query'));
    assert.ok(dupQ, 'нэмэхийн өмнө давхардлыг серверээс асууна');
    assert.match(dupQ.p.where, new RegExp(`${F.bagts} IN \\(N'Багц-1', N'Багц 1'\\) AND ${F.shat} = 3`));
    assert.ok(calls.indexOf(dupQ) < calls.indexOf(edits()[0]), 'асуулт бичилтээс ӨМНӨ');

    /* нэмэх — зэрэгцээ хэрэглэгч ижил дараалал эзэлсэн → бичихгүй, нэрээр нь хэлнэ */
    calls.length = 0;
    dupRows = [{ [F.ner]: 'Хуучин зөвшөөрөл' }];
    await assert.rejects(() => saveZov(draft), /Хуучин зөвшөөрөл/);
    assert.equal(edits().length, 0, 'давхардсан үед applyEdits явахгүй');
    dupRows = [];

    /* серверийн мөрийн татгалзал → шалтгаантай алдаа */
    reply = { addResults: [{ success: false, error: { description: 'locked' } }] };
    await assert.rejects(() => saveZov(draft), /locked/);
    /* хоосон хариу → амжилт БИШ */
    reply = {};
    await assert.rejects(() => saveZov(draft), (e) => e instanceof Error);
    /* 200-аар ирсэн алдаа → шидэнэ */
    reply = { error: { code: 400, message: 'bad', details: [] } };
    await assert.rejects(() => saveZov(draft));

    /* засвар — ялгаагүй бол сүлжээ хөндөхгүй */
    calls.length = 0;
    const before = { ...draft, bagts: 'Багц-1', oid: 7, since: null }; // сервер стандарт нэртэй (10-12)
    assert.equal(await saveZov({ ...draft, oid: 7 }, before), 7);
    assert.equal(edits().length, 0, 'өөрчлөлтгүй засвар бичигдэхгүй');
    /* засвар — зөвхөн өөрчлөгдсөн талбар */
    reply = { updateResults: [{ success: true, objectId: 7 }] };
    assert.equal(await saveZov({ ...draft, oid: 7, dugaar: 'Z-9' }, before), 7);
    const ups = JSON.parse(edits()[0].p.updates);
    assert.deepEqual(ups[0].attributes, { objectid: 7, [F.dugaar]: 'Z-9' });
    /* 2026-11-30 (аудит): бичихийн өмнө мөрийг ДАХИН уншина (зэрэгцээ засварын шалгалт) — давхардлын асуулга алга */
    const qs = calls.filter((c) => c.u.endsWith('/query'));
    assert.deepEqual(qs.map((c) => c.p.where), ['objectid = 7'], 'багц/шат өөрчлөгдөөгүй — зөвхөн мөрийн дахин уншилт');
    assert.ok(calls.indexOf(qs[0]) < calls.indexOf(edits()[0]), 'дахин уншилт бичилтээс ӨМНӨ');

    /* 2026-11-30 (аудит): ЗЭРЭГЦЭЭ ЗАСВАР — маягт нээгдсэнээс хойш өөр хэрэглэгч ижил талбарыг өөрчилсөн бол бичихгүй */
    const srv = (o) => ({ objectid: 7, [F.bagts]: 'Багц 1', [F.shat]: 3, [F.ner]: 'Шинэ', [F.tolov]: T.wait, ...o });
    calls.length = 0;
    queryQueue.push([srv({ [F.tolov]: T.ok, [F.ognoo]: Date.UTC(2026, 10, 25) })]);
    await assert.rejects(
      () => saveZov({ ...draft, oid: 7, tolov: T.no, ognoo: Date.UTC(2026, 10, 26) }, before),
      (e) => e.name === 'ZovConflictError' && e.fields.includes(F.tolov) && e.fields.includes(F.ognoo),
    );
    assert.equal(edits().length, 0, 'зөрчилтэй засвар бичигдэхгүй — нөгөө хүний шийдвэр хэвээр');
    /* нөгөө хүн ӨӨР талбар өөрчилсөн → зөрчил биш, зөвхөн манай талбар бичигдэнэ */
    calls.length = 0;
    queryQueue.push([srv({ [F.tailbar]: 'өөр хүний тайлбар' })]);
    assert.equal(await saveZov({ ...draft, oid: 7, dugaar: 'Z-9' }, before), 7);
    assert.deepEqual(JSON.parse(edits()[0].p.updates)[0].attributes, { objectid: 7, [F.dugaar]: 'Z-9' });
    /* бичсэний ДАРАА багц+дараалал давхардсан (хоёр хүн зэрэг нэг байр руу зөөсөн) → хадгалагдсан, мэдээлнэ */
    calls.length = 0;
    queryQueue.push([srv({})], [], [{ objectid: 9, [F.ner]: 'Зэрэг зөөсөн' }]);
    await assert.rejects(() => saveZov({ ...draft, oid: 7, shat: 4 }, before),
      (e) => e.name === 'ZovClashError' && e.kept === true && e.oid === 7 && /Зэрэг зөөсөн/.test(e.message));
    assert.equal(edits().length, 1, 'засвар бичигдсэн, буцаагаагүй');

    /* 2026-10-09: засвараар шатыг солиход давхардлыг ӨӨРИЙГӨӨ хасаж асууна */
    calls.length = 0;
    queryQueue.push([srv({})]);
    dupRows = [{ objectid: 9, [F.ner]: 'Бусад' }];
    await assert.rejects(() => saveZov({ ...draft, oid: 7, shat: 4 }, before), /Бусад/);
    assert.match(calls.filter((c) => c.u.endsWith('/query'))[1].p.where, /objectid <> 7/);
    assert.equal(edits().length, 0);
    dupRows = [];

    /* 2026-10-09: бичсэний ДАРАА зэрэгцээ давхардал — манай OID их → өөрийгөө устгаад мэдээлнэ */
    calls.length = 0;
    reply = { addResults: [{ success: true, objectId: 50 }] };
    queryQueue.push([], [{ objectid: 49, [F.ner]: 'Зэрэг' }, { objectid: 50, [F.ner]: 'Шинэ' }]);
    await assert.rejects(() => saveZov(draft), (e) => e.name === 'ZovClashError' && e.kept === false && /Зэрэг/.test(e.message));
    assert.deepEqual(JSON.parse(edits().find((c) => c.p.deletes).p.deletes), [50], 'өөрийн мөрийг устгав');
    /* манай OID бага → үлдээнэ, kept=true */
    calls.length = 0;
    reply = { addResults: [{ success: true, objectId: 48 }] };
    queryQueue.push([], [{ objectid: 48, [F.ner]: 'Шинэ' }, { objectid: 49, [F.ner]: 'Зэрэг' }]);
    await assert.rejects(() => saveZov(draft), (e) => e.name === 'ZovClashError' && e.kept === true && e.oid === 48);
    assert.equal(edits().filter((c) => c.p.deletes).length, 0, 'бага OID-тэй мөрийг устгахгүй');

    /* 2026-10-09: хариу АЛДАГДСАН нэмэлт — дахин илгээхгүй, уншиж тогтооно */
    calls.length = 0;
    lose = true;
    queryQueue.push([], [{ objectid: 61, [F.ner]: 'Шинэ' }]);
    assert.equal(await saveZov(draft), 61, 'бичигдсэн мөрийг нэрээр нь таньж амжилт');
    assert.equal(edits().length, 1, 'бичилтийг ДАХИН илгээгээгүй');
    /* 2026-10-09: хариу алдагдсан + давхардал (ижил нэр 2 мөр + бусад) → ЮУГ Ч устгахгүй, kept=true,
       «манайх» = ижил нэртэйн ХАМГИЙН БАГА OID */
    calls.length = 0;
    queryQueue.push([], [{ objectid: 70, [F.ner]: 'Шинэ' }, { objectid: 71, [F.ner]: 'Зэрэг' }, { objectid: 72, [F.ner]: 'Шинэ' }]);
    await assert.rejects(() => saveZov(draft), (e) => e.name === 'ZovClashError' && e.kept === true && e.oid === 70 && /Зэрэг/.test(e.message));
    assert.equal(edits().filter((c) => c.p.deletes).length, 0, 'алдагдсан хариуны замд устгахгүй');
    assert.equal(edits().length, 1, 'бичилтийг ДАХИН илгээгээгүй');
    /* шалгах асуулга ч унавал анхны (алдагдсан) алдаа дамжина */
    calls.length = 0;
    const realQ = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith('/query') && calls.some((c) => c.u.endsWith('/applyEdits'))) throw new Error('down');
      return realQ(url, init);
    };
    await assert.rejects(() => saveZov(draft), (e) => e instanceof TypeError);
    globalThis.fetch = realQ;
    lose = false;
  } finally {
    globalThis.fetch = realF;
  }
}
console.log('✅ saveZov: давхардлын урьдчилсан асуулт · мөрийн татгалзал · хоосон/200 алдаа · зөвхөн ялгаа');

console.log('\nzovshoorolPending.check: ok');
