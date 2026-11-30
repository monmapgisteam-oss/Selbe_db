/**
 * IoT ХЯНАГЧ (`tools/iot-watch.mjs`) — мэдэгдлийн мөр ба төлөвийн санах ой (2026-11-27, сүлжээгүй).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs tools/iot-watch.check.mjs
 *
 * Хамгаалж буй алдаа:
 *   1. (аудит №18) Төлөвийг Telegram руу илгээхээс ӨМНӨ бичдэг байсан — илгээлт унасан шилжилт дараагийн шалгалтад
 *      «өөрчлөлтгүй» болж, «БОСГО ДАВСАН» мэдэгдэл хэзээ ч явдаггүй байв.
 *   2. (аудит №43) Гэмтлийн мөр «—%r.h.» гэж гардаг байв — татгалзсан заалт (654.36) харагдах ёстой.
 */
import assert from 'node:assert/strict';
import { check, detail, faultRow, unsentState, isNewTransition } from './iot-watch.mjs';

const quiet = async (fn) => {
  const { log, error } = console;
  console.log = () => {}; console.error = () => {};
  try { return await fn(); } finally { console.log = log; console.error = error; }
};

const metric = (o) => ({ key: 'fill', label: 'Хогийн савны дүүрэлт', unit: '%', dp: 0, fault: false, faultValue: null, faultRaw: false, latest: null, trend: null, ...o });
const sensor = (series) => ({ key: 'waste', label: 'Хогийн сав', lastAt: Date.now(), series });
const ALERT = { value: 80, note: 'Сав ≥80% дүүрсэн' };

/* ── 1. Төлөв илгээлтийн ДАРАА ── */
{
  const run = async (state, series, send) => {
    const saved = [];
    const sentTo = [];
    const res = await quiet(() => check({
      load: async () => [sensor(series)],
      loadState: () => state,
      saveState: (o) => saved.push(o),
      to: ['1', '2'],
      send: async (chat, text) => { await send(chat); sentTo.push({ chat, text }); },
    }));
    return { res, saved, sentTo };
  };
  const hot = [metric({ latest: 85, alert: ALERT })];
  const down = async () => { throw new Error('fetch failed'); };

  /* ok → alert, Telegram бүх хүлээн авагчид унав: хадгалсан төлөв ӨМНӨХ (ok) хэвээр */
  const a = await run({ waste: 'ok' }, hot, down);
  assert.equal(a.res, 'failed');
  assert.deepEqual(a.saved, [{ waste: 'ok' }], 'мэдэгдээгүй шилжилт хадгалагдахгүй');
  /* дараагийн шалгалт (сэргэсэн): ижил шилжилт ДАХИН илгээгдэж, одоо л alert хадгалагдана */
  const b = await run(a.saved[0], hot, async () => {});
  assert.equal(b.res, 'sent');
  assert.equal(b.sentTo.length, 2);
  assert.match(b.sentTo[0].text, /БОСГО ДАВСАН/);
  assert.match(b.sentTo[0].text, /85%/);
  assert.deepEqual(b.saved, [{ waste: 'alert|fill=hit' }]);
  /* гурав дахь шалгалт: өөрчлөлтгүй — чимээгүй */
  const c = await run(b.saved[0], hot, async () => { throw new Error('илгээх ёсгүй'); });
  assert.equal(c.res, 'quiet');
  assert.equal(c.sentTo.length, 0);
  assert.deepEqual(c.saved, [{ waste: 'alert|fill=hit' }]);

  /* 2026-11-30 (аудит): нэг хүлээн авагчид л хүрсэн — төлөв хадгалагдана, АВААГҮЙ хүлээн авагчид дараагийн шалгалтад дахин илгээнэ */
  const d = await run({ waste: 'ok' }, hot, async (chat) => { if (chat === '1') throw new Error('blocked'); });
  assert.equal(d.res, 'partial');
  assert.equal(d.saved[0].waste, 'alert|fill=hit');
  assert.deepEqual(d.saved[0]._retry.map((x) => x.chat), ['1'], 'аваагүй хүлээн авагч санагдана');
  assert.match(d.saved[0]._retry[0].text, /БОСГО ДАВСАН/);
  const d2 = await run(d.saved[0], hot, async () => {});
  assert.equal(d2.res, 'quiet', 'шинэ шилжилтгүй');
  assert.deepEqual(d2.sentTo.map((x) => x.chat), ['1'], 'зөвхөн аваагүй хүлээн авагчид дахин илгээв');
  assert.deepEqual(d2.saved, [{ waste: 'alert|fill=hit' }], 'хүрмэгц дахин илгээлт арилна');
  /* дахин унавал хэвээр хүлээнэ; 24 цагаас хуучин бол орхино */
  const d3 = await run(d.saved[0], hot, down);
  assert.equal(d3.saved[0]._retry.length, 1);
  const stale = { ...d.saved[0], _retry: [{ ...d.saved[0]._retry[0], at: Date.now() - 25 * 3_600_000 }] };
  const d4 = await run(stale, hot, async () => {});
  assert.equal(d4.sentTo.length, 0);
  assert.deepEqual(d4.saved, [{ waste: 'alert|fill=hit' }]);

  /* 2026-11-30 (аудит): аль хэдийн «alert» мэдрэгчид ХОЁР ДАХЬ үзүүлэлт босго давбал / гэмтэл нэмэгдвэл дахин мэдэгдэнэ */
  const two = [metric({ latest: 85, alert: ALERT }), metric({ key: 'temp', label: 'Температур', unit: '°C', latest: 31, alert: { value: 28, note: 'Халуун' } })];
  const f = await run({ waste: 'alert|fill=hit' }, two, async () => {});
  assert.equal(f.res, 'sent');
  assert.match(f.sentTo[0].text, /Температур: <b>31°C<\/b>/);
  assert.deepEqual(f.saved, [{ waste: 'alert|fill=hit,temp=hit' }]);
  const g = await run({ waste: 'alert|fill=hit' }, [hot[0], metric({ key: 'temp', label: 'Температур', fault: true, faultValue: 999 })], async () => {});
  assert.equal(g.res, 'sent', 'босго давсан үед гэмтэл нэмэгдэв');
  assert.deepEqual(g.saved, [{ waste: 'alert|fill=hit,temp=fault' }]);
  /* үзүүлэлт ЦӨӨРӨХ (хоёрын нэг нь хэвийн) — мэдэгдэл биш, төлөв шинэчлэгдэнэ */
  const h = await run(f.saved[0], hot, async () => {});
  assert.equal(h.res, 'quiet');
  assert.deepEqual(h.saved, [{ waste: 'alert|fill=hit' }]);
  /* хуучин хэлбэрийн төлөв (зөвхөн үг) — шинэчлэлтийн дараа дахин мэдэгдэхгүй */
  const i = await run({ waste: 'alert' }, hot, async () => {});
  assert.equal(i.res, 'quiet');
  assert.deepEqual(i.saved, [{ waste: 'alert|fill=hit' }]);
  assert.equal(isNewTransition('ok', 'alert|fill=hit'), true);
  assert.equal(isNewTransition('alert|fill=hit', 'fault|fill=fault'), true);
  assert.equal(isNewTransition('alert|a=hit,b=hit', 'alert|a=hit'), false);
  assert.equal(isNewTransition(undefined, 'ok'), true);

  /* анхны ажиллалт (өмнөх төлөвгүй) дээр унавал түлхүүр бичигдэхгүй → дараа нь дахин мэдэгдэнэ */
  const e = await run({}, hot, down);
  assert.deepEqual(e.saved, [{}]);
  assert.deepEqual(unsentState({ a: 'ok', b: 'alert' }, { a: 'alert', b: 'alert', c: 'fault' }, ['a', 'c']), { a: 'ok', b: 'alert' },
    'өөрчлөгдөөгүй түлхүүр (b) шинэ төлөвөөрөө, өөрчлөгдсөн нь өмнөхөөрөө');
}

/* ── 2. Гэмтлийн мөрөнд татгалзсан утга ── */
{
  const soil = metric({ label: 'Хөрсний чийг', unit: '%r.h.', dp: 0, fault: true, faultValue: 654.36 });
  assert.equal(faultRow(soil), '  • Хөрсний чийг: <b>654.36%r.h.</b> — боломжгүй утга, мэдрэгчийн гэмтэл');
  assert.ok(!faultRow(soil).includes('—%'), '«—» утгын оронд гарахгүй');
  /* түүхий заалт (хөрвүүлэхээс өмнөх зай) — «%» нэгж залгахгүй */
  assert.equal(faultRow(metric({ fault: true, faultValue: 12, faultRaw: true })),
    '  • Хогийн савны дүүрэлт: <b>түүхий заалт 12</b> — боломжгүй утга, мэдрэгчийн гэмтэл');
  /* утга мэдэгдэхгүй — «—<нэгж>» хэсэг бүрмөсөн алга */
  assert.equal(faultRow(metric({ fault: true })), '  • Хогийн савны дүүрэлт — боломжгүй утга, мэдрэгчийн гэмтэл');
  assert.deepEqual(detail(sensor([soil])), [faultRow(soil)]);
}

console.log('iot-watch.check: OK');
