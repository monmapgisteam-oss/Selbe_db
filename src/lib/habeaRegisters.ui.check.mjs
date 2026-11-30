/**
 * ХАБ-ЫН БҮРТГЭЛ · ХОГ ХАЯГДАЛ — уншилт ба бичилт (хуурамч fetch, сүлжээгүй). 2026-10-09.
 *
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/habeaRegisters.ui.check.mjs
 *
 * Хамгаалж буй алдаа:
 *  1. Долоо хоногийн хил хөтчийн ЛОКАЛ цагаар (UB биш) — үзлэгийн KPI-аас 8 цагаар зөрнө.
 *  2. Кэш долоо хоногоор түлхүүрлэгдээгүй — Даваа дамжихад TTL дотор ӨМНӨХ долоо хоногийн тоо.
 *  3. `count` ирээгүй → 0 (`null ≠ 0`); хоосон нүд/Week → 0 нэмэгдэх.
 *  4. Хуудаслалтгүй (≤2000) уншилт — `orderByFields` + `resultOffset`.
 *  5. ХАРИУ АЛДАГДСАН нэмэлтийг сохроор дахин илгээж ДАВХАРДУУЛАХ — GlobalID / тоогоор шалгана.
 *  6. `invalidate('HABEA')` зөвхөн амжилтад — алдагдсан хариунд карт хуучин үлдэнэ.
 *  7. 2026-10-19: Enterprise руу бичилт НЭРГҮЙ явдаг байв — сешнгүй бол илгээхгүй, сешнтэй бол токен POST биеэр.
 *  8. 2026-10-19: «Сайжруулалт» — мөргүй долоо хоног 0 БИШ `null`; он талбаргүй хүснэгтэд утга + «оны ялгаагүй»
 *     тэмдэглэл (`null` биш); `max(week)` асуулга унавал бүх ачаалалт унахгүй.
 * 10. 2026-10-19: `NEXT_PUBLIC_ENT_PORTAL_URL` хоосон — бичилт урьдын адил нэргүй (production эвдрэхгүй).
 *  9. 2026-10-19: талбарын англи шошго Enterprise-ийн ЖИЖИГ үсэгтэй нэрэнд ч таарна.
 */
import assert from 'node:assert/strict';

const R = await import('./habeaRegisters.ts');
const { prevWeek } = await import('../modules/habeaUzleg.tsx');
const { dataVersion } = await import('./dataBus.ts');

/* ══════════ 0. (2026-10-21, кэшийн аудит) POLL нь TTL-ээс УРТ ══════════ */
{
  assert.equal(R.HABEA_TTL_MS, 5 * 60_000, 'ХАБЭА кэшийн TTL 5 мин (`live.SESSION_TTL_MS`-тэй ижил)');
  assert.ok(R.HABEA_POLL_MS > R.HABEA_TTL_MS, 'poll нь TTL-ээс УРТ — тэнцүү бол эхний tick бүр кэшээс буцна (бодит шинэчлэл 10 мин)');
  assert.ok(R.HABEA_POLL_MS - R.HABEA_TTL_MS >= 10_000, 'зөрүү ≥10 с — хүсэлтийн хугацаанаас урт');
}

/* ══════════ 1. UB долоо хоног ══════════ */
{
  const now = new Date(Date.parse('2026-09-14T00:30:00+08:00')); // Даваа 00:30 UB (UTC-ээр Ням)
  const w = R.lastFullWeek(now);
  assert.equal(w.start.toISOString(), new Date(Date.parse('2026-09-07T00:00:00+08:00')).toISOString(), 'эхлэл = өмнөх Даваа 00:00 UB');
  assert.equal(w.end.toISOString(), new Date(Date.parse('2026-09-14T00:00:00+08:00')).toISOString());
  assert.deepEqual(w, prevWeek(now), 'habeaUzleg.prevWeek-тэй НЭГ дүрэм');
  assert.ok(R.isWeekNo(1) && R.isWeekNo(53) && !R.isWeekNo(0) && !R.isWeekNo(54) && !R.isWeekNo(null) && !R.isWeekNo(2.5));
  assert.match(R.newGlobalId(), /^\{[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}\}$/);
}

/* ══════════ Хуурамч ArcGIS ══════════ */
const calls = [];
let handler = () => ({});
const realF = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  const p = Object.fromEntries(u.searchParams);
  if (init?.body) Object.assign(p, Object.fromEntries(new URLSearchParams(String(init.body))));
  const path = decodeURIComponent(u.pathname);
  calls.push({ path, p });
  const body = await handler(path, p);
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
};
const lose = () => { throw new TypeError('fetch failed'); };

try {
  /* ══════════ 2–3. Бүртгэлийн тоо — кэш долоо хоногоор, count алга → null ══════════ */
  {
    calls.length = 0;
    handler = (path) => (path.endsWith('/40/query') ? {} : { count: 4 });
    const a = await R.loadHabeaRegisters(new Date(Date.parse('2026-09-14T10:00:00+08:00')));
    assert.equal(a.rows.find((r) => r.key === 'zaavar').week, null, 'count алга → null (0 БИШ)');
    assert.equal(a.rows.find((r) => r.key === 'sanuulah').week, 4);
    assert.equal(a.rows.find((r) => r.key === 'ayul').week, null, 'эх сурвалжгүй → null');
    assert.match(calls[0].p.where, /timestamp '2026-09-06 16:00:00'/, 'хил UB Даваа 00:00 = UTC Ням 16:00');
    const n1 = calls.length;
    await R.loadHabeaRegisters(new Date(Date.parse('2026-09-14T11:00:00+08:00')));
    assert.equal(calls.length, n1, 'ижил долоо хоног — кэшээс');
    const b = await R.loadHabeaRegisters(new Date(Date.parse('2026-09-21T09:00:00+08:00')));
    assert.ok(calls.length > n1, 'шинэ долоо хоног — TTL дотор ч ДАХИН татна');
    assert.equal(b.weekNo, 38);
  }

  /* ══════════ 8. «Сайжруулалт» (33) — null ≠ 0, олон он (2026-10-19) ══════════ */
  {
    const { invalidate } = await import('./dataBus.ts');
    const at = new Date(Date.parse('2026-10-14T10:00:00+08:00')); // өмнөх долоо хоног = 41
    const run = async (sum, max) => {
      handler = (path, p) => {
        if (!path.endsWith('/33/query')) return { count: 1 };
        const st = JSON.parse(p.outStatistics)[0];
        if (st.statisticType === 'max') return max === 'fail' ? { error: { code: 400, message: 'max failed' } } : { features: [{ attributes: { m: max } }] };
        return { features: [{ attributes: sum }] };
      };
      invalidate('HABEA');
      return (await R.loadHabeaRegisters(at)).rows.find((r) => r.key === 'saijruulalt');
    };
    const ok7 = await run({ s: 7, n: 2 }, 41);
    assert.equal(ok7.week, 7, 'долоо хоногийн нийлбэр');
    assert.match(ok7.hint ?? '', /Оны ялгаагүй/, 'он талбаргүй — тэмдэглэлтэй');
    const none = await run({ s: null, n: 0 }, 40);
    assert.equal(none.week, null, 'мөргүй долоо хоног → null (0 БИШ)');
    assert.ok(none.hint, 'шалтгаан hover-т');
    const multi = await run({ s: 3, n: 1 }, 52);
    assert.equal(multi.week, 3, 'он талбаргүй, өнгөрсөн оны дугаар байсан ч тухайн долоо хоногийн утга (null БИШ)');
    assert.match(multi.hint ?? '', /нийлбэрт орсон байж болзошгүй/, 'олон оны сэрэмжлүүлэг hover-т');
    const maxFail = await run({ s: 5, n: 1 }, 'fail');
    assert.equal(maxFail.week, 5, 'max(week) асуулга унасан ч бүртгэл ачаалагдана');
    assert.equal(R.isoWeekYear(new Date(Date.parse('2026-12-28T00:00:00+08:00'))), 2026);
    assert.equal(R.isoWeekYear(new Date(Date.parse('2025-12-29T00:00:00+08:00'))), 2026, 'ISO 2026-W01 нь 2025-12-29-нд эхэлнэ');
  }

  /* ══════════ 9. Талбарын шошго — ТОМ/жижиг үсэг үл хамаарна (2026-10-19) ══════════ */
  {
    assert.equal(R.entryFieldLabel({ name: 'огноо', alias: 'ALIAS', type: 'date' }), 'Огноо', 'Enterprise-ийн жижиг үсэгтэй нэр');
    assert.equal(R.entryFieldLabel({ name: 'Огноо', alias: 'ALIAS', type: 'date' }), 'Огноо', 'AGOL-ийн нэр');
    assert.equal(R.entryFieldLabel({ name: 'шинэ_талбар', alias: 'ALIAS', type: 'text' }), 'ALIAS', 'танихгүй → alias');
  }

  /* ══════════ 3–4. Хог хаягдал — хуудаслалт, хоосон нүд/Week ══════════ */
  {
    calls.length = 0;
    handler = (path, p) => {
      if (!path.endsWith('/query')) return {};
      if (p.resultOffset === '0') {
        return {
          exceededTransferLimit: true,
          features: [
            { attributes: { objectid: 1, week: 40, metric: 'Бетон (рейс)', bagts1: 2, bagts2: null } },
            { attributes: { objectid: 2, week: null, metric: 'Бетон (рейс)', bagts1: null, bagts2: 0 } },
          ],
        };
      }
      return { features: [{ attributes: { objectid: 3, week: 41, metric: 'Ахуйн хог (рейс)', bagts1: null } }] };
    };
    const d = await R.loadHabeaWaste(new Date('2026-10-09T12:00:00+08:00'));
    assert.equal(calls.length, 2, 'хоёр хуудас');
    assert.equal(calls[0].p.orderByFields, 'objectid', 'хуудаслалт OID-ээр эрэмбэлнэ');
    assert.equal(calls[1].p.resultOffset, '2');
    assert.deepEqual(d.weeks, [40, 41], 'хоосон Week → 0-р долоо хоног БИШ');
    assert.equal(d.weekNo, 40, 'өмнөх бүтэн долоо хоног');
    const beton = d.rows.find((r) => r.metric === 'Бетон (рейс)').byPkg;
    assert.equal(beton['Багц-1'], 2, '40-р долоо хоногийн мөр');
    assert.equal('Багц-2' in beton, false, 'хоосон нүд 0 болж нэмэгдэхгүй; Week хоосон мөр орохгүй (null ≠ 0)');
    assert.equal(d.rows.find((r) => r.metric === 'Ахуйн хог (рейс)'), undefined, '41-р долоо хоног орохгүй');
    assert.equal(d.multiYear, false, 'нэг оны өгөгдөл');
    /* 2026-11-21: Огноо/сар/өдрийн шүүлтийг дагах — бүх долоо хоног `byWeek`-д, сонгосноор нь нийлүүлнэ */
    assert.deepEqual(d.byWeek.map((r) => r.wk).sort(), [40, 41], 'Week хоосон мөр byWeek-д орохгүй');
    const both = R.wasteRowsFor(d.byWeek, [40, 41]);
    assert.equal(both.length, 2, 'хоёр долоо хоногийн хоёр төрөл');
    assert.deepEqual(R.wasteRowsFor(d.byWeek, [40]), d.rows, 'анхдагч rows = өмнөх долоо хоног');
    /* 2026-11-30 (аудит): оруулах маягтын «аль хэдийн бүртгэсэн» анхааруулга — долоо хоног + төрлөөр, багц бүрийн нийлбэр */
    {
      const bw = [
        { wk: 47, metric: 'Ахуйн хог (рейс)', byPkg: { 'Багц-1': 5 } },
        { wk: 47, metric: 'Ахуйн хог (рейс)', byPkg: { 'Багц-1': 5, 'Багц-2': 1 } },
        { wk: 47, metric: 'Бетон (рейс)', byPkg: { 'Багц-1': 9 } },
        { wk: 46, metric: 'Ахуйн хог (рейс)', byPkg: { 'Багц-1': 7 } },
      ];
      assert.deepEqual(R.wasteExisting(bw, 47, 'Ахуйн хог (рейс)'), [{ name: 'Багц-1', value: 10 }, { name: 'Багц-2', value: 1 }]);
      assert.deepEqual(R.wasteExisting(bw, 48, 'Ахуйн хог (рейс)'), [], 'бүртгэлгүй долоо хоног — анхааруулгагүй');
      const dlg = (await import('node:fs')).readFileSync(new URL('../modules/HabeaEntry.tsx', import.meta.url), 'utf8');
      assert.ok(dlg.includes('wasteExisting(had, weekN, metric)') && dlg.includes('{existNote && <p className={e.muted} role="status">{existNote}</p>}'),
        'маягт өмнөх бүртгэлийг хадгалахаас өмнө харуулна');
    }
    assert.equal(R.wasteWeeksFor([], []), null, 'шүүлтгүй → анхдагч долоо хоног');
    assert.deepEqual(R.wasteWeeksFor(['2026-10-05', '2026-10-06', '2026-10-12'], []), [41, 42], 'өдөр → тэр өдрийн долоо хоног');
    assert.deepEqual(R.wasteWeeksFor([], ['2026-10']), [40, 41, 42, 43, 44], 'сар → Пүрэв гараг нь сардаа орсон долоо хоногууд');
    assert.deepEqual(R.wasteWeeksFor([], ['2026-09']), [36, 37, 38, 39], '10-01 (Пүрэв) → 40 нь 10-р сард');
    assert.deepEqual(R.wasteWeeksFor(['2026-09-30', '2026-10-05'], ['2026-10']), [41], 'өдөр ба сар хоёулаа — сардаа багтах өдөр л');
    /* 2026-11-23 хяналт: өөр онд хүрсэн сонголт — «он ялгагдаагүй» сануулгын эх */
    assert.deepEqual(R.isoYearsFor(['2026-10-05'], []), [2026]);
    assert.deepEqual(R.isoYearsFor(['2027-01-01'], []), [2026], '2027-01-01 нь ISO 2026-W53');
    assert.deepEqual(R.isoYearsFor([], ['2025-10', '2026-10']), [2025, 2026]);
    assert.deepEqual(R.wasteWeeksFor(['2027-01-01'], []), [53]);
    assert.equal(R.weekRunLabel([40, 41, 42, 44]), '40–42, 44');
    assert.equal(R.weekRunLabel([7]), '7');
    /* 2027-ийн 2-р долоо хоногт (өмнөх = 1) 40, 41 нь өнгөрсөн оных → он ялгагдаагүйг ил хэлнэ */
    const d2 = await R.loadHabeaWaste(new Date('2027-01-13T12:00:00+08:00'));
    assert.equal(d2.weekNo, 1);
    assert.equal(d2.multiYear, true, 'олон оны өгөгдөл илэрнэ');
    assert.equal(R.MULTI_YEAR_GAP, 8);
    assert.equal(R.isMultiYear([38, 39, 40, 44], 40), false, '40-р долоо хоногт 44 — шивэх алдаа / урьдчилсан оруулга');
    assert.equal(R.isMultiYear([40, 41, 47], 40), false, '+7 — босгоос доош');
    assert.equal(R.isMultiYear([40, 48], 40), true, '+8 — өнгөрсөн оных');
    assert.equal(R.isMultiYear([1, 2, 40, 41, 52], 1), true, 'оны эхэнд өнгөрсөн оны 40…52');
    assert.equal(R.isMultiYear([10, 11, 40], 12), true, 'weekNo ≤ 12 үед ≥ 40');
    assert.equal(R.isMultiYear([], 5), false);
    handler = (path) => (path.endsWith('/query')
      ? { features: [{ attributes: { objectid: 1, week: 40, metric: 'Бетон (рейс)', bagts1: 1 } }, { attributes: { objectid: 2, week: 44, metric: 'Бетон (рейс)', bagts1: 1 } }] }
      : {});
    const { invalidate } = await import('./dataBus.ts');
    invalidate('HABEA');
    const d3 = await R.loadHabeaWaste(new Date('2026-10-09T12:00:00+08:00'));
    assert.deepEqual(d3.weeks, [40, 44]);
    assert.equal(d3.multiYear, false, 'ирээдүйн ганц долоо хоног (44) — «он ялгагдаагүй» БИШ');
  }

  /* ══════════ Хог хаягдал — давхаргын `Create` эрх (2026-10-09 аудит) ══════════ */
  {
    assert.equal(R.parseCanCreate('Query'), false, 'зөвхөн Query → нэмэх боломжгүй');
    assert.equal(R.parseCanCreate('Create,Delete,Query,Update,Editing'), true);
    assert.equal(R.parseCanCreate('Query, Create'), true);
    assert.equal(R.parseCanCreate(undefined), null, 'метадатагүй → тодорхойгүй');
    handler = () => ({ capabilities: 'Query' });
    assert.equal(await R.loadWasteCanCreate(), false);
    assert.equal(R.isOrgAdminRole('org_admin'), true);
    for (const r of ['org_publisher', 'org_user', 'account_admin', '', null, undefined]) assert.equal(R.isOrgAdminRole(r), false, String(r));
    assert.equal(await R.loadIsOrgAdmin(), false, 'Node / нэвтрэлтгүй → false (хүсэлт явахгүй)');
  }

  /* ══════════ 5–6. Бүртгэл нэмэх — GlobalID ══════════ */
  const edits = () => calls.filter((c) => c.path.endsWith('/applyEdits'));
  /* ══════════ 7. Enterprise сешнгүй бол БИЧИХГҮЙ (2026-10-19) ══════════ */
  {
    /* 10. Тохируулаагүй — нэргүй бичилт (урьдын зан), токен илгээхгүй */
    R.setEntPortal('');
    R.setEntTokenSource(() => null);
    assert.equal(R.habeaEntConfigured(), false);
    calls.length = 0;
    const gid0 = R.newGlobalId();
    handler = (path) => (path.endsWith('/applyEdits') ? { addResults: [{ success: true, objectId: 1, globalId: gid0 }] } : { count: 0 });
    const warn = console.warn;
    console.warn = () => {};
    try { await R.addRegister(35, { Огноо: 1 }, gid0); } finally { console.warn = warn; }
    const anon = calls.find((c) => c.path.endsWith('/applyEdits'));
    assert.ok(anon, 'тохируулаагүй — бичилт явна (production эвдрэхгүй)');
    assert.equal(anon.p.token, undefined, 'тохируулаагүй — Enterprise токенгүй (нэргүй)');
    R.setEntPortal('https://ent.example/geoportal');
    assert.equal(R.habeaEntConfigured(), true);
  }
  {
    R.setEntTokenSource(() => null);
    calls.length = 0;
    handler = () => ({ count: 0 });
    await assert.rejects(() => R.addRegister(35, { Огноо: 1 }, R.newGlobalId()), (x) => x instanceof R.HabeaEntSignInRequired);
    await assert.rejects(() => R.addWaste(41, 'Бетон (рейс)', { багц_1: 1 }), (x) => x instanceof R.HabeaEntSignInRequired);
    assert.equal(calls.length, 0, 'сешнгүй — нэг ч хүсэлт явахгүй (нэргүй бичилт БАЙХГҮЙ)');
    R.setEntTokenSource(() => 'ENT_TOK');
  }
  {
    const gid = R.newGlobalId();
    /* амжилт — useGlobalIds + клиентийн GlobalID; дугаарыг бичихийн өмнө дахин бодно */
    calls.length = 0;
    handler = (path, p) => {
      if (path.endsWith('/applyEdits')) return { addResults: [{ success: true, objectId: 9, globalId: gid }] };
      if (p.outStatistics) return { features: [{ attributes: { m: 41 } }] };
      return { count: 0 };
    };
    let v0 = dataVersion();
    await R.addRegister(35, { Огноо: 1 }, gid, { autoSeq: 'f_' });
    const e = edits()[0];
    assert.equal(e.p.useGlobalIds, 'true');
    assert.equal(e.p.token, 'ENT_TOK', 'Enterprise токен POST биеэр');
    const att = JSON.parse(e.p.adds)[0].attributes;
    assert.equal(att.globalid, gid);
    assert.equal(att.f_, 42, 'санал болгосон дугаар бичихийн ӨМНӨ дахин бодогдоно');
    assert.ok(dataVersion() > v0, 'амжилтад invalidate');

    /* хариу алдагдсан → GlobalID-аар асууна; олдвол амжилт, ДАХИН ИЛГЭЭХГҮЙ */
    calls.length = 0;
    handler = (path) => (path.endsWith('/applyEdits') ? lose() : { count: 1 });
    await R.addRegister(35, { Огноо: 1 }, gid);
    assert.equal(edits().length, 1, 'нэг л илгээлт');
    const q = calls.filter((c) => c.path.endsWith('/query')).at(-1);
    assert.equal(q.p.where, `globalid = '${gid}'`);

    /* хариу алдагдсан, мөр олдсонгүй → тодорхойгүй (HabeaLostWrite), invalidate хийгдэнэ */
    calls.length = 0;
    handler = (path) => (path.endsWith('/applyEdits') ? lose() : { count: 0 });
    v0 = dataVersion();
    await assert.rejects(() => R.addRegister(35, { Огноо: 1 }, gid), (x) => x instanceof R.HabeaLostWrite);
    assert.ok(dataVersion() > v0, 'алдагдсан хариунд ч invalidate (finally)');

    /* дахин дарсан (retry) — мөр аль хэдийн байвал applyEdits ЯВАХГҮЙ */
    calls.length = 0;
    handler = () => ({ count: 1 });
    await R.addRegister(35, { Огноо: 1 }, gid, { retry: true });
    assert.equal(edits().length, 0, 'дахин илгээхгүй');

    /* давхар GlobalID-ийн татгалзал (хоцорч суусан анхны бичилт) → мөр байвал амжилт */
    calls.length = 0;
    handler = (path) => (path.endsWith('/applyEdits')
      ? { addResults: [{ success: false, error: { description: 'duplicate GlobalID' } }] } : { count: 1 });
    await R.addRegister(35, { Огноо: 1 }, gid, { retry: true });

    /* тодорхой татгалзал — мөр байхгүй → шалтгаантай алдаа */
    handler = (path) => (path.endsWith('/applyEdits')
      ? { addResults: [{ success: false, error: { description: 'locked' } }] } : { count: 0 });
    await assert.rejects(() => R.addRegister(35, { Огноо: 1 }, gid), /locked/);
    /* хоосон хариу — амжилт БИШ */
    handler = (path) => (path.endsWith('/applyEdits') ? {} : { count: 0 });
    await assert.rejects(() => R.addRegister(35, { Огноо: 1 }, gid));
  }

  /* ══════════ 5. Хог хаягдал нэмэх — GlobalID-гүй, тоогоор ══════════ */
  {
    const cols = { bagts1: 3, bagts2: null, bagst3_1: null, bagst3_2: null, bagst3_3: null, bagst4_1: null, bagst4_2: 0 };
    await assert.rejects(() => R.addWaste(0, 'Бетон (рейс)', cols), /1–53/, 'долоо хоног 1–53');
    await assert.rejects(() => R.addWaste(54, 'Бетон (рейс)', cols));

    /* хариу алдагдсан, тоо өссөн → амжилт */
    calls.length = 0;
    let cnt = 2;
    handler = (path) => {
      if (path.endsWith('/applyEdits')) { cnt += 1; return lose(); }
      return { count: cnt };
    };
    await R.addWaste(41, 'Бетон (рейс)', cols);
    const w = calls.find((c) => c.path.endsWith('/query')).p.where;
    assert.match(w, /week = 41 AND metric = N'Бетон \(рейс\)' AND bagts1 = 3 AND bagts2 IS NULL/, 'хоосон нүд IS NULL (0 БИШ)');
    assert.match(w, /bagst4_2 = 0/);
    const add = JSON.parse(edits()[0].p.adds)[0].attributes;
    assert.equal(add.bagts2, null, 'хоосон нүд null бичигдэнэ');
    assert.equal(edits()[0].p.token, 'ENT_TOK', 'хог хаягдлын бичилт ч токентой');

    /* хариу алдагдсан, тоо өсөөгүй → HabeaLostWrite (before, sig) */
    handler = (path) => (path.endsWith('/applyEdits') ? lose() : { count: 5 });
    let lost;
    await assert.rejects(() => R.addWaste(41, 'Бетон (рейс)', cols), (x) => { lost = x; return x instanceof R.HabeaLostWrite; });
    assert.equal(lost.before, 5);
    assert.ok(lost.sig);

    /* ижил утгаар дахин дарсан — хоцорч суусан бол (тоо 6) applyEdits ЯВАХГҮЙ */
    calls.length = 0;
    handler = () => ({ count: 6 });
    await R.addWaste(41, 'Бетон (рейс)', cols, { before: lost.before, sig: lost.sig });
    assert.equal(edits().length, 0, 'давхардуулахгүй');
  }
} finally {
  globalThis.fetch = realF;
}

console.log('✅ habeaRegisters — UB долоо хоног · кэш · null ≠ 0 · хуудаслалт · алдагдсан хариу давхардахгүй');
