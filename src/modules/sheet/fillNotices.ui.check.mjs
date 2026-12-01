/**
 * «ГҮЙЦЭТГЭЛ БӨГЛӨХ»-ийн жижиг UI дүрмүүд — огнооны хоног · шатны нэр гүйцэтгэгчид.
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/modules/sheet/fillNotices.ui.check.mjs
 */
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FillDatePicker } from './fill/FillDatePicker.tsx';
import { FillNotices } from './fill/notices.tsx';

/* ── Хоногийн «Тавих» — гараар бичсэн (Enter дараагүй) эхлэх огноогоор бодно ── */
{
  const row = { oid: 7, start: [Date.parse('2026-05-01T00:00:00Z')], end: [null], work: 'x' };
  const run = (kind, value, days, typed, pendDate = {}) => {
    const calls = [];
    const pick = { kind, row, b: 0, value, rect: {}, days };
    const tree = FillDatePicker({ pick, setPick: () => calls.push(['close']), busy: false, say: (m) => calls.push(['say', m]),
      setAsOf: () => {}, commitDate: (_r, _b, k, raw) => calls.push(['commit', k, raw]), pendDate });
    const p = tree.props.children.props;
    const can = p.days.canApply(typed);
    if (can) p.days.onApply(typed);
    return { can, calls };
  };
  assert.deepEqual(run('s', '2026-05-01', '30', '2026-06-01').calls,
    [['commit', 's', '2026-06-01'], ['commit', 'e', '2026-06-30'], ['close']], 'бичсэн огноо эхлэл болж, дуусах нь түүнээс');
  assert.deepEqual(run('s', '2026-05-01', '30', null).calls,
    [['commit', 's', '2026-05-01'], ['commit', 'e', '2026-05-30'], ['close']], 'бичээгүй бол нээсэн утга');
  assert.deepEqual(run('s', '2026-05-01', '30', '').calls,
    [['commit', 's', '2026-05-01'], ['commit', 'e', '2026-05-30'], ['close']], 'талбарыг хоосолсон (`parseDayInput` → "") — нээсэн утга, «цэвэрлэх» биш');
  assert.equal(run('s', '', '30', '').can, false, 'эхлэлгүй, хоосон талбар — идэвхгүй');
  assert.equal(run('s', '', '30', null).can, false, 'эхлэлгүй — идэвхгүй');
  assert.equal(run('s', '', '30', '2026-06-01').can, true, 'хоосон нүдэнд бичсэн огноотой — идэвхтэй');
  assert.deepEqual(run('e', '2026-08-01', '10', '2026-09-09').calls,
    [['commit', 'e', '2026-05-10'], ['close']], '«Дуусах» нүдэнд бичсэн огноо эхлэл БИШ — эхлэх нүднээс бодно');
  console.log('✅ хоногийн «Тавих» — гараар бичсэн эхлэх огноо');
}

/* ── Шатны нэр — гүйцэтгэгчид инженерээс дээш шат нэрээр харагдахгүй («Илгээсэн ажил» табтай нэг дүрэм) ── */
{
  const base = {
    locked: false, submitFailed: false, resend: async () => {}, resending: false, unmovedWarn: [], subReadErr: null,
    otherDaysInReview: [], otherDaysReturned: [], noEdit: false, busy: false, resumedOid: null,
    resumeReturned: async () => {}, returned: false, canAct: true, inReview: true,
  };
  const text = (o) => renderToStaticMarkup(h(FillNotices, { ...base, ...o })).replace(/<[^>]+>/g, '');
  assert.ok(text({ reviewStage: 'head' }).includes('Хэлтсийн дарга'), 'дотоод хэрэглэгчид шатны нэр');
  assert.ok(!text({ reviewStage: 'head', hideStage: true }).includes('Хэлтсийн дарга'), 'гүйцэтгэгчид дээд шатны нэр нуугдана');
  assert.ok(text({ reviewStage: 'head', hideStage: true }).includes('хяналтад байна'), 'гүйцэтгэгчид ерөнхий бичвэр');
  assert.ok(text({ reviewStage: 'engineer', hideStage: true }).includes('Хяналтын инженер'), 'инженерийн шат гүйцэтгэгчид харагдана');
  console.log('✅ шатны нэр — гүйцэтгэгчид нуугдана');
}

/* ── 2026-12-01 (C25 · C26 · C27 · S9): сарын задаргаа — уншилт чимээгүй унахгүй, обьём дамжина, огнооны засварт анхааруулна ── */
{
  const { readFileSync } = await import('node:fs');
  const { SheetHead } = await import('./fill/SheetHead.tsx');
  const { monthsOutsideSpan } = await import('../../lib/huvaariObyem.ts');
  const sc = { bld: ['5/1', '5/2'], synthetic: false };
  const head = (o) => renderToStaticMarkup(h('table', null, h(SheetHead, { sc, nBld: 2, bands: [{ label: 'A', count: 2 }], grip: () => ({}), ...o })));
  assert.ok(!head({}).includes('сарын задаргаа уншигдсангүй'), 'уншигдсан үед тэмдэг алга');
  for (const compact of [false, true]) {
    const t = head({ planFail: true, compact });
    assert.ok(t.includes('сарын задаргаа уншигдсангүй'), `уншигдаагүй бол төлөвлөгөөт хувийн дэргэд ил (compact=${compact})`);
    const at = t.indexOf('data-plan-fail');
    assert.ok(t.lastIndexOf('Төлөвлөгөөт гүйцэтгэл', at) > t.lastIndexOf('<th', at), 'тэмдэг «Төлөвлөгөөт гүйцэтгэл» толгой ДОТОР');
  }

  const F = readFileSync(new URL('./FillNew.tsx', import.meta.url), 'utf8').split('\r\n').join('\n');
  assert.ok(!/[^\w]loadPkgPlan\(/.test(F), 'FillNew: зөвхөн уншдаг — кэштэй `loadPkgPlanCached`');
  assert.ok(F.includes('loadPlanSoft(pkg.key, { load: loadPkgPlanCached, count: countPlanRows })'), 'FillNew: нэг дахин оролдоод failed төлөв');
  assert.ok(!/loadPlanSoft\([\s\S]{0,200}\.catch\(\(\) => \{\}\)/.test(F), 'FillNew: чимээгүй catch үлдээгүй');
  assert.ok(F.includes('planFail={obPlanFail} onPlanRetry={retryObPlan}'), 'FillNew: толгойд төлөв дамжина');
  assert.ok(F.includes('? { start, end } : null, row.vol)'), 'FillNew: planPctFromMonths-ийн 4-р аргумент = одоогийн обьём');
  const cd = F.slice(F.indexOf('const commitDate = ('), F.indexOf('const setAsOfUser'));
  assert.ok(cd.includes('monthsOutsideSpan(j.months, { start: sMs, end: eMs })'), 'commitDate: задаргаа шинэ хугацаанаас гадуур эсэх');
  assert.ok(cd.includes('Сарын задаргаа шинэ огноотой таарахгүй боллоо — «Хуваарь»-т задаргааг шинэчилнэ үү; тэр хүртэл төлөвлөгөөт хувь огнооны шугаман дүрмээр бодогдоно.'), 'commitDate: анхааруулгын үг');
  assert.ok(cd.indexOf('monthsOutsideSpan(') < cd.indexOf('setPendDate('), 'анхааруулга саад болохгүй — засвар дараа нь хэвээр бичигдэнэ');
  assert.ok(/offChkRef\.current\.set\(`\$\{r\.oid\}:\$\{b\}`/.test(cd) && cd.includes('setTimeout('), 'эхлэх+дуусах хамт тавихад СҮҮЛИЙН хослолоор нэг удаа шалгана');

  /* Дүрэм: 03-01..04-30 задаргаатай ажлыг 05-01..06-30 руу шилжүүлбэл таарахгүй; 03-15..04-20 бол таарна */
  const d = (iso) => Date.parse(`${iso}T00:00:00Z`);
  const m = new Map([['2026-03', 40], ['2026-04', 60]]);
  assert.equal(monthsOutsideSpan(m, { start: d('2026-05-01'), end: d('2026-06-30') }), true);
  assert.equal(monthsOutsideSpan(m, { start: d('2026-03-15'), end: d('2026-04-20') }), false);
  console.log('✅ сарын задаргаа — уншигдаагүйг ил харуулна · обьём дамжина · огнооны засварт анхааруулна');
}

console.log('fillNotices.ui.check: ok');
