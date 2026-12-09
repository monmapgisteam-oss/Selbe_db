/**
 * 6 ТҮВШНИЙ ХУВААРЬ — харагдацын гэрээ (сүлжээгүй, фикстурын модоор).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/modules/levelPlan.ui.check.mjs
 *
 * Хамгаалж буй зүйл:
 *   1. Импортоос өмнө (dd_kod-той мөр 0) — алдаа биш, «импортлогдоогүй» төлөв; таб зурагдахгүй.
 *   2. L1–L6 бүгд зурагдана (6 таб), L1–L3 гант (өнөөдрийн шугам, milestone), L4–L6 heatmap.
 *   3. null ≠ 0: хуваарьгүй блокийн нүд «—», ажилгүй нүд хоосон.
 *   4. Унасан эх ил харагдана (`failed`).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const React = (await import('react')).default;
const { createElement: h } = React;
const { renderToStaticMarkup } = await import('react-dom/server');
const { LocaleProvider } = await import('@/lib/i18n');
const { LevelPlanBody } = await import('./LevelPlan.tsx');
const { assemblePlan, emptyPlan } = await import('@/lib/projectPlanInputs');
const { linearPlanned } = await import('@/lib/projectPlan');

const DAY = 86_400_000;
const D = (iso) => Date.parse(`${iso}T00:00:00Z`);
const fx = JSON.parse(readFileSync(new URL('../lib/projectPlan.fixture.json', import.meta.url), 'utf8'));
const fromSerial = (s) => (s == null ? null : (s - 25569) * DAY);
const str = (i) => (i == null ? null : fx.strs[i]);
const stored = fx.rows.map((r) => ({
  dd_kod: r[0], etseg_kod: r[1], uy_shat: r[2], bagts: str(r[3]), blok: r[4], ajil_uilchilgee: str(r[5]),
  ho_dun_geree: r[6], heseg_ezleh_huvi: r[7], tusul_ezleh_huvi: r[8],
  geree_ehleh: fromSerial(r[9]), geree_duusah: fromSerial(r[10]),
  gazar_ehleh: fromSerial(r[11]), gazar_duusah: fromSerial(r[12]),
  guits_ehleh: fromSerial(r[13]), guits_duusah: fromSerial(r[14]),
}));
const render = (d, initial) => renderToStaticMarkup(h(LocaleProvider, null, h(LevelPlanBody, { d, initial })));

/* ── 1. Хоосон ── */
{
  const at = D('2026-10-21') + 12 * 3600_000;
  const html = render({ plan: emptyPlan(at), marks: null, at, failed: [] }, 1);
  assert.ok(html.includes('импортлогдоогүй'), 'хоосон төлөв');
  assert.ok(!html.includes('role="tablist"'), 'таб зурагдахгүй');
}

/* ── 2. Бүтэн мод: Багц-1-ийн 5/1 л хуваарьтай (2026 онд жигд) ── */
{
  const at = D('2026-10-21') + 12 * 3600_000;
  const sched = {
    has: (_p, b) => b === '5/1',
    at: (p, b, asOf) => (b === '5/1' && /1$/.test(String(p).replace(/\D/g, '')) ? linearPlanned(D('2026-01-01'), D('2026-12-31'), asOf) : null),
    prime: () => {},
    keys: () => [],
  };
  const actual = { blocks: new Map([['БАГЦ1|5/1', { overall: 40, date: '2026-10-01', phases: [] }]]), universe: new Map(), infra: new Map() };
  const plan = assemblePlan(stored, { actual, sched, land: new Map() }, at, ['schedule:b41_9f']);
  const d = { plan, marks: new Map(), at, failed: plan.failed };

  const l1 = render(d, 1);
  assert.equal((l1.match(/aria-label="L[1-6] /g) ?? []).length, 6, '6 түвшний товч');
  /* 2026-10-29: бүлгийн түвшний товч («0 1 … N», Хуваарь шиг) */
  assert.ok(l1.includes('Бүгдийг хураах — зөвхөн дээд түвшний бүлгүүд') && l1.includes('Бүх ажлын мөрийг дэлгэнэ'), 'бүлгийн түвшний товч (Хуваарь шиг 0…N)');
  assert.equal((l1.match(/role="tab"/g) ?? []).length, 0, 'дутуу tab загвар үлдээгүй');
  assert.ok(l1.includes('L1.1') && l1.includes('L1.2') && !l1.includes('L1.3'), 'L1 мөрүүд («Үе шат» хасагдсан)');
  assert.match(l1, /class="[^"]*lv1/, 'L1-ийн өнгө');
  assert.ok(l1.includes('Өнөөдөр 2026.10.21'), 'өнөөдрийн шугамын шошго');
  /* 2026-10-30: хугацааны хуваарь · таамаг · тайлан */
  for (const t of ['Жил', 'Улирал', 'Сар', 'Таамаг дуусах', 'Excel татах', 'PDF / хэвлэх']) assert.ok(l1.includes(t), t);
  assert.ok(l1.includes('Багц-4.1 · 9 давхар хуваарь'), 'унасан эх ил (нэрээр)');
  assert.ok(!l1.includes('schedule:b41_9f'), 'дотоод код дэлгэцэнд гарахгүй');

  const l2 = render(d, 2);
  assert.ok(l2.includes('Ашиглалтад оруулах') && l2.includes('Хийгдээгүй'), 'L2 milestone, огноо алга → «хийгдээгүй» (улаан)');
  assert.ok(l2.includes('Өндөржилтийн нэмэлт гэрээ'), 'L2 төслийн ерөнхий — нэмэлт гэрээ');

  const l3 = render(d, 3);
  assert.ok(l3.includes('Барилга угсралт — нийт'), 'L3 барилгын нийт');
  assert.ok(l3.includes('Бөглөх хуудасны дэд бүлгийг ачаалж байна'), 'дэд бүлэг ачаалж байна (SSR)');

  const l4 = render(d, 4);
  assert.ok(l4.includes('Багцын нийт') && l4.includes('Өсөх дүн'), 'L4 мөрүүд');
  assert.ok(l4.includes('Хуваарийн сарын төлөвлөгөө — блокуудын жигнэсэн дүн'), 'багцын тооцооны тайлбар');
  assert.ok(l4.includes('>26.01<'), '2026-01 багана');
  assert.ok(l4.includes('>—<'), 'хуваарьгүй блок «—» (0 БИШ)');

  const l5 = render(d, 5);
  assert.ok(l5.includes('10.19–10.25'), '7 хоног Даваагаас');
  assert.ok(l5.includes('Нийлбэр'));
  assert.ok(l5.includes('Багц-2') || l5.includes('БАГЦ-2') || l5.includes('Багц 2'), 'L5 — бүх багц нэг дор');
  assert.ok(!l5.includes('>5/1<'), 'анхдагчаар хураасан — блок харагдахгүй, багцын нийт л');

  const l6 = render(d, 6);
  assert.ok(l6.includes('>10.21<') && l6.includes('>11.03<'), '14 өдөр');

  /* 2026-11-24: «Холбоос засах» — `hamaaral` эрхгүй хүнд хуудас ЯГ өмнөх шигээ; эрхтэй хүнд зөвхөн нэг товч нэмэгдэнө */
  const rc = (lvl, canLink) => renderToStaticMarkup(h(LocaleProvider, null, h(LevelPlanBody, { d, initial: lvl, canLink })));
  const btn = /<button type="button" class="[^"]*" aria-pressed="false" title="Багцын хамаарлыг энэ хуваарь дээр холбох, салгах">Холбоос засах<\/button>/;
  for (const lvl of [1, 2, 3, 4, 5, 6]) {
    const base = render(d, lvl);
    assert.ok(!base.includes('Холбоос засах'), `L${lvl}: эрхгүй — засах товчгүй`);
    assert.equal(rc(lvl, false), base, `L${lvl}: canLink=false — анхдагчтай ижил`);
    const withCap = rc(lvl, true);
    assert.match(withCap, btn, `L${lvl}: эрхтэй — «Холбоос засах» товч`);
    assert.equal(withCap.replace(btn, ''), base, `L${lvl}: товчноос бусад нь өөрчлөгдөөгүй (мөр · зурвас · тооцоо)`);
  }
  assert.ok(!l2.includes('data-edit') && !l2.includes('lkEdit') && !l2.includes('lkPick'), 'засах горимын класс зөвхөн горимд');
}

/* ── 3. Эрх ба цэс (2026-11-24): «Багцын хамаарал» хуудас хасагдаж, засвар 6 түвшинд ── */
{
  const { VIEWS, NAV_GROUPS } = await import('@/lib/services.ts');
  const { CAP_HOST_VIEW } = await import('@/lib/caps.ts');
  assert.ok(!VIEWS.some((v) => v.key === 'bagtsHamaaral'), '«Багцын хамаарал» харагдац хасагдсан');
  assert.ok(!NAV_GROUPS.some((g) => g.views.includes('bagtsHamaaral')), 'цэснээс хасагдсан');
  assert.deepEqual(CAP_HOST_VIEW.hamaaral, ['tuvshin6'], '`hamaaral` эрх → «6 түвшний хуваарь»');
  const src = readFileSync(new URL('./LevelPlan.tsx', import.meta.url), 'utf8');
  assert.match(src, /hasCap\(user\?\.username, 'hamaaral'\)/, 'товч `hamaaral` эрхээр');
}

/* ── 4. 2026-11-27: хадгалсан хуучин багц ↔ багц холбоо — эрхгүй хүнд ч (харах горимд) зөвхөн жагсаалт ── */
{
  const { LegacyList } = await import('./LevelLinkEdit.tsx');
  const html = renderToStaticMarkup(h(LocaleProvider, null, h(LegacyList, { deps: [{ from: 'A1', to: 'B2' }] })));
  assert.ok(html.includes('Хуучин багц хоорондын холбоо') && html.includes('<b>A1</b>') && html.includes('<b>B2</b>'), `хуучин холбоо харагдана (${html})`);
  assert.ok(!html.includes('<button'), 'харах горимд товчгүй (устгах · шилжүүлэх алга)');
  const lsrc = readFileSync(new URL('./LevelLinkEdit.tsx', import.meta.url), 'utf8');
  assert.match(lsrc, /const legacyQ = useAsync\(loadLegacyDeps, \[\]\);/, 'хуучин холбоог засах горимоос үл хамааран уншина');
  assert.match(lsrc, /if \(!on\) return \{ rowEdit: undefined, staged: NONE, ui: legacyErr \?\? \(legacy\.length \? <LegacyList deps=\{legacy\} \/> : null\), exit \};/,
    'харах горимд хуучин холбооны жагсаалт (уншилт унасан бол анхааруулга)');
  /* 2026-12-09 (07-13): автомат устгал зөвхөн засах горимд, «Хадгалах» амжилттай болсны ДАРАА */
  assert.match(lsrc, /if \(!on \|\| !g \|\| !legacy\.length \|\| savedTick === 0\) return;/, 'автомат устгал зөвхөн засах горимд, хадгалсны дараа');
  assert.match(lsrc, /if \(wrote\) \{ setSavedTick\(\(n\) => n \+ 1\); reload\(\); \}/, 'хадгалалт амжилттай бол л устгалыг асаана');
}

/* ── 5. 2026-11-27 (засвар): хуучин холбооны уншилт унавал «холбоогүй» биш — ил анхааруулга + «Дахин оролдох» ── */
{
  const { LegacyError } = await import('./LevelLinkEdit.tsx');
  const html = renderToStaticMarkup(h(LocaleProvider, null, h(LegacyError, { error: new Error('Багцын хамаарлын бичлэг эвдэрсэн байна'), retry: () => {} })));
  assert.ok(html.includes('role="alert"') && html.includes('Хуучин багц хоорондын холбоо уншигдсангүй'), `анхааруулга (${html})`);
  assert.ok(html.includes('Багцын хамаарлын бичлэг эвдэрсэн байна'), 'шалтгаан ил');
  assert.ok(html.includes('Дахин оролдох'), 'дахин оролдох товч');
  const raw = renderToStaticMarkup(h(LocaleProvider, null, h(LegacyError, { error: new Error('Failed to fetch') })));
  assert.ok(!raw.includes('Failed to fetch') && !raw.includes('<button'), `техникийн англи алдаа ил гарахгүй · retry-гүй бол товчгүй (${raw})`);
  const lsrc = readFileSync(new URL('./LevelLinkEdit.tsx', import.meta.url), 'utf8');
  assert.match(lsrc, /const legacyErr = legacyQ\.state === 'error' \? <LegacyError error=\{legacyQ\.error\} retry=\{retryLegacy\} \/> : null;/, 'уналтын төлөв уншигдана');
  assert.match(lsrc, /\{legacyErr\}\s+\{legacy\.length > 0 && \(/, 'засах горимын самбарт ч анхааруулга');
}

/* ── 6. 2026-11-27 (засвар): зураас дарахад шинэ холбоо нэмэгдэхгүй · «өнөөдөр» = Улаанбаатарын өдөр ── */
{
  const lsrc = readFileSync(new URL('./LevelLinkEdit.tsx', import.meta.url), 'utf8');
  const onLine = lsrc.slice(lsrc.indexOf('const onLine = useCallback'), lsrc.indexOf('const rowCls = useCallback'));
  assert.match(onLine, /linePick\(ids, lines, \(id\) => g\.nodes\.has\(id\)\)/, 'зураас — зөвхөн одоогийн холбоо (`linePick`)');
  assert.match(onLine, /if \(gone\) \{[\s\S]*?reload\(\);\s+return;/, 'хуучирсан зураас — мэдэгдээд дахин ачаална, сэлгэхгүй');
  const psrc = readFileSync(new URL('./LevelPlan.tsx', import.meta.url), 'utf8');
  assert.ok(!psrc.includes('dayOfLocal'), 'хөтчийн цагийн бүсийн өдөр хэрэглэхгүй');
  assert.match(psrc, /const today = ubToday\(d\.at\);/, 'өнөөдрийн шугам · багана — Улаанбаатарын өдөр');
  assert.match(psrc, /dropSheetDetail\(\); retrySheet\?\.\(\);/, 'холбоос дахин ачаалахад зураасны кэш хаягдана');
  assert.match(psrc, /dropSheetDetail\(\); dropWorkCache\(\); retrySheet\?\.\(\);\s+setLinkOn\(true\);/, '«Холбоос засах» асаахад зураас ба граф хамт шинээр уншина');
  /* Улаанбаатарын 2026-11-28 02:00 (UTC 11-27 18:00) — хөтчийн бүсээс үл хамааран 11-28-ны багана */
  const at = Date.parse('2026-11-27T18:00:00Z');
  const plan = assemblePlan(stored, { actual: { blocks: new Map(), universe: new Map(), infra: new Map() }, sched: { has: () => false, at: () => null, prime: () => {}, keys: () => [] }, land: new Map() }, at, []);
  const l6 = render({ plan, marks: new Map(), at, failed: [] }, 6);
  assert.ok(l6.includes('>11.28<') && !l6.includes('>11.27<'), 'L6 эхний багана — Улаанбаатарын өдөр (11.28)');
  assert.ok(render({ plan, marks: new Map(), at, failed: [] }, 1).includes('Өнөөдөр 2026.11.28'), 'L1 өнөөдрийн шугам — Улаанбаатарын өдөр');
}

console.log('levelPlan.ui.check ✓');
