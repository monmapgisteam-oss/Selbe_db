/**
 * Цэсний тэмдэг — ДАРААЛАЛГҮЙ ирсэн хариу шинэ тоог дарахгүй (2026-10-01).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/components/navBadges.check.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBadgeRefresher, BADGE_VIEWS } from '@/components/navBadges';

/* ── 2026-10-08: «Хуваарь» харагдацад зохиогчийн БУЦААГДСАН илгээлтийн тэмдэг (`countPlanReturned`),
   «Хуваарь батлах»-д батлагчийн хүлээгдэж буй (`countPlanPending`) — хоёулаа `huvaariBatlah.ts`-д ── */
{
  assert.ok(BADGE_VIEWS.has('huvaariBatlah'), 'huvaariBatlah тэмдэггүй');
  assert.ok(BADGE_VIEWS.has('huvaari'), 'huvaari (буцаагдсан) тэмдэггүй');
  const L = fs.readFileSync('src/lib/huvaariBatlah.ts', 'utf8');
  assert.ok(/export async function countPlanReturned\(username: string \| null \| undefined\): Promise<number \| null>/.test(L), 'countPlanReturned алга');
  assert.ok(/export async function countPlanPending\(username: string \| null \| undefined\): Promise<number \| null>/.test(L), 'countPlanPending алга');
  const body = L.slice(L.indexOf('export async function countPlanReturned('));
  assert.ok(body.includes("x.status === PLAN_STATUS.returned") && body.includes("huvaariScope(me, 'author')") && L.includes("cached(loadLastPerPkg, BADGE_TTL, ['HUVAARI_BATLAH'])"),
    'countPlanReturned: буцаагдсан · зохиогчийн хүрээ · HUVAARI_BATLAH кэш');
  assert.ok(/export async function countPlanApproved\(username: string \| null \| undefined\): Promise<number \| null>/.test(L), 'countPlanApproved алга');
  const ab = L.slice(L.indexOf('export async function countPlanApproved('));
  assert.ok(ab.includes('x.status === PLAN_STATUS.approved') && ab.includes('PLAN_APPROVED_TTL') && ab.includes('!seen.has(x.oid)'),
    'countPlanApproved: батлагдсан · 3 хоног · хараагүй');
  const N = fs.readFileSync('src/components/navBadges.ts', 'utf8');
  assert.ok(N.includes("{ view: 'huvaari', load: async () => countPlanNews }"), 'navBadges: «Хуваарь» тэмдэг countPlanNews биш');
  const ln = N.slice(N.indexOf('export async function loadPlanNews('));
  assert.ok(ln.includes('m.countPlanReturned(username)') && ln.includes('m.countPlanApproved(username)'),
    'loadPlanNews: lib-ийн буцаагдсан/батлагдсан тоолуурын эрх · хүрээгээр хаагдаагүй');
  assert.ok(ln.includes('!rSeen.has(x.oid)') && ln.includes('!aSeen.has(x.oid)') && N.includes('export function markPlanReturnedSeen('),
    'loadPlanNews: «харсан» буцаагдсан/батлагдсан хасагдаагүй');
  assert.ok(ln.includes('if (nR == null || nA == null) return null;'), 'loadPlanNews: null ≠ 0 (мэдэхгүй бол null)');
  const H = fs.readFileSync('src/modules/Huvaari.tsx', 'utf8');
  assert.ok(H.includes('markPlanReturnedSeen(d.oid)'), 'Huvaari: буцаагдсан шийдвэрийг харсныг тэмдэглэхгүй');
  const V = fs.readFileSync('src/components/ViewRail.tsx', 'utf8');
  assert.ok(V.includes("? tr('шинэ шийдвэр {0} (буцаасан · батлагдсан)', num(n))") && V.includes("badgeLabelFor(k, n, num)"), 'ViewRail: «Хуваарь» тэмдгийн утга «шинэ шийдвэр N» биш');
  console.log('✅ хуваарийн тэмдэг — батлагчид хүлээгдэж буй · зохиогчид буцаагдсан/батлагдсан');
}

/** Гараар шийдэх Promise — хариуны дарааллыг тест удирдана */
const deferred = () => {
  let resolve, reject;
  const p = new Promise((r, j) => { resolve = r; reject = j; });
  return { p, resolve, reject };
};

/* ── Хуучин (удаан) хариу шинэ хариуны ДАРАА ирвэл хаягдана ── */
{
  const calls = [];
  const refresh = makeBadgeRefresher((user, scope) => {
    const d = deferred();
    calls.push({ user, scope, d });
    return d.p;
  });
  const first = refresh('bat', 'all');
  const second = refresh('bat', 'all');
  /* Шинэ нь ЭХЭЛЖ ирнэ (бичилтийн дараах тоо), хуучин нь дараа нь */
  calls[1].d.resolve({ ajilBatlah: 0 });
  calls[0].d.resolve({ ajilBatlah: 5 });
  assert.deepEqual(await second, { ajilBatlah: 0 });
  assert.equal(await first, null, 'хуучин хариу шинэ тоог дарав');
  console.log('✅ дараалалгүй хариу: хуучин нь хаягдана, шинэ тоо үлдэнэ');
}

/* ── Дарааллаар ирвэл хоёулаа хэрэглэгдэнэ (сүүлийнх нь л сүүлд) ── */
{
  const ds = [];
  const refresh = makeBadgeRefresher(() => { const d = deferred(); ds.push(d); return d.p; });
  const a = refresh(null, 'all');
  ds[0].resolve({ chanar: 1 });
  assert.deepEqual(await a, { chanar: 1 });
  const b = refresh(null, 'all');
  ds[1].resolve({ chanar: 2 });
  assert.deepEqual(await b, { chanar: 2 });
  console.log('✅ дарааллаар ирсэн хариу бүр хэрэглэгдэнэ');
}

/* ── Хэрэглэгч солигдоход өмнөх хүний удаан хариу шинэ хүний тоог дарахгүй ── */
{
  const ds = [];
  const refresh = makeBadgeRefresher((user) => { const d = deferred(); ds.push({ user, d }); return d.p; });
  const old = refresh('huuchin', 'all');
  const cur = refresh('shine', 'all');
  ds[1].d.resolve({ huvaariBatlah: 1 });
  ds[0].d.resolve({ huvaariBatlah: 9 });
  assert.deepEqual(await cur, { huvaariBatlah: 1 });
  assert.equal(await old, null);
  console.log('✅ хэрэглэгч солигдоход өмнөх хүний тоо гарахгүй');
}

/* ── Алдаа → null (чимээгүй, өмнөх тоо хэвээр); шидэхгүй ── */
{
  const refresh = makeBadgeRefresher(async () => { throw new Error('сүлжээ'); });
  assert.equal(await refresh(null, 'all'), null);
  console.log('✅ алдаа → null (тэмдэг чимээгүй)');
}

/* ── 2026-10-23 (UX аудит R5 · Q4): тэмдгийн шошго (`badgeLabelFor`) ба «MA» тоолуур ── */
{
  const { badgeLabelFor } = await import('@/components/navBadges');
  assert.ok(BADGE_VIEWS.has('ma'), 'ma (FIC · М-акт) тэмдэггүй');
  assert.equal(badgeLabelFor('guitsetgel', 0), null, '0 → шошгогүй');
  assert.equal(badgeLabelFor('ajilBatlah', 3), null, 'бусад харагдац → ердийн шошго');
  assert.match(badgeLabelFor('ma', 2) ?? '', /2/, 'ma шошгонд тоо');
  const N = fs.readFileSync('src/components/navBadges.ts', 'utf8');
  const mc = N.slice(N.indexOf('async function countMaPending('), N.indexOf('const SOURCES'));
  assert.ok(mc.includes("d.status === 'pending'") && mc.includes('isOwnUpload(d.uploadedBy, me, sess.user)') && mc.includes("st.state === 'locked'"),
    'countMaPending: decideFm-ийн шалгуур (pending · өөрийнх биш · хаалттай биш)');
  assert.ok(mc.includes('if (!sess) return null;'), 'countMaPending: Enterprise сешнгүй → null (null ≠ 0)');
  /* 2026-12-01: MA-гийн хоёр PDF-ийн бүрдэл гинжид орно (PDF дутуу MA-гийн FIC · М-акт тоологдохгүй); хайлт зөвхөн хэрэгтэй үед */
  assert.ok(mc.includes('ma.chainOf(m.verdict, docsOf(m), {') && mc.includes('ma.maDocsState(ma.maAttsIn(m, idx))')
    && mc.indexOf("if (!count(() => 'ok')) return 0;") < mc.indexOf('ma.loadMaAttIndex()'),
    'countMaPending: MA-гийн баримтын бүрдэл гинжид ороогүй');
  /* 2026-12-01: хавсралтын индекс (хуудаслалттай том хайлт) тоолол бүрд дахин уншигдахгүй — MA · MIR-тэй ижил TTL кэш, автобусад бүртгэлтэй */
  assert.ok(mc.includes('await maAttForBadge(`${me}|${sess.user}`, () => ma.loadMaAttIndex())') && !/await ma\.loadMaAttIndex\(\)/.test(mc),
    'countMaPending: хавсралтын индекс TTL кэшээр биш');
  assert.ok(/function maAttForBadge\([^]*?Date\.now\(\) - c\.at < MA_BADGE_TTL_MS\) return c\.p;/.test(N)
    && N.includes('register(() => { maMirCache = null; maAttCache = null; }, []);'), 'maAttForBadge: TTL · автобусын бүртгэл алга');
  console.log('✅ тэмдгийн шошго · MA тоолуур');
}

/* subscribeNavBadges — эрх (`__cap__:`) ба чанарын хуваарилалт ирэхэд тоог дахин бодно; бөөн дохио → нэг тооцоо */
{
  const { subscribeNavBadges } = await import('@/components/navBadges');
  const win = new EventTarget();
  const had = globalThis.window;
  globalThis.window = win;
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  let n = 0;
  /* 2026-11-23: `subscribeNavBadges` гурван модулийг (эрх · чанар · ХАБЭА) ачаалсны ДАРАА л дохионд бүртгүүлдэг. ХАБЭА-гийнх энд
     урьдчилан ачаалагдаагүй байсан тул удаан машинд (CI) 100 мс-д амжихгүй, дохио алдагдаж шалгуур унадаг байв. */
  await Promise.all([import('@/lib/caps'), import('@/lib/chanarAcl'), import('@/lib/habeaAcl')]);
  const off = subscribeNavBadges(() => { n += 1; }, 5);
  await wait(300);
  const capEvent = 'selbe-caps-change';
  const aclEvent = 'selbe-chanar-acl-change';
  win.dispatchEvent(new Event(capEvent));
  win.dispatchEvent(new Event(capEvent));
  win.dispatchEvent(new Event(aclEvent));
  await wait(150);
  assert.equal(n, 1, 'гурван дохио → нэг дахин тооцоо');
  win.dispatchEvent(new Event(aclEvent));
  await wait(150);
  assert.equal(n, 2, 'чанарын хуваарилалтын дохио → дахин тооцоо');
  off();
  win.dispatchEvent(new Event(capEvent));
  win.dispatchEvent(new Event(aclEvent));
  await wait(30);
  assert.equal(n, 2, 'тайлсны дараа дуудагдахгүй');
  /* Тайлсны дараа ачаалал дуусвал захиалга үлдэхгүй */
  let m = 0;
  subscribeNavBadges(() => { m += 1; }, 5)();
  await wait(20);
  win.dispatchEvent(new Event(capEvent));
  await wait(30);
  assert.equal(m, 0, 'ачаалал дуусахаас өмнө тайлсан ч захиалга үлдэхгүй');
  if (had === undefined) delete globalThis.window; else globalThis.window = had;
  console.log('✅ subscribeNavBadges: эрх · чанарын хуваарилалт → тэмдэг дахин тоологдоно');
}
