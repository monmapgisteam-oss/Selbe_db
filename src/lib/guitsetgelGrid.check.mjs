/**
 * «БАГЦ × ШАТ» ХҮСНЭГТИЙН НҮДНИЙ ДҮРЭМ — цэвэр функц (2026-09-30).
 *   node --experimental-transform-types --import./tools/ts-alias.mjs src/lib/guitsetgelGrid.check.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GRID_ALL, GRID_REVIEW, cellHolds, planCellAdd, planCellRemove, selfLockedStages } from './guitsetgelGrid.ts';

const PK = ['Багц 1', 'Багц 2', 'Багц 3.1'];
const [P1, P2, P3] = PK;

/* ── 1. Шинэ аккаунт → зөвхөн энэ багцаар томилно ── */
assert.deepEqual(planCellAdd(null, 'engineer', P2), { kind: 'create', stage: 'engineer', bagts: [P2] });
assert.deepEqual(planCellAdd(undefined, 'engineer', GRID_ALL), { kind: 'create', stage: 'engineer', bagts: [GRID_ALL] });

/* ── 2. Ижил шат → багц нэмнэ (эрх хөндөхгүй); аль хэдийн байвал юу ч үгүй ── */
const eng = { stage: 'engineer', bagts: [P1] };
assert.deepEqual(planCellAdd(eng, 'engineer', P2), { kind: 'set', stage: 'engineer', bagts: [P1, P2] });
assert.deepEqual(planCellAdd(eng, 'engineer', P1), { kind: 'none' });
assert.deepEqual(planCellAdd(eng, 'engineer', GRID_ALL), { kind: 'set', stage: 'engineer', bagts: [GRID_ALL] });

/* ── 3. «Бүх багц» аль хэдийн хамарна — дахин нэмбэл ХУМИГДАНА, тиймээс none ── */
const all = { stage: 'manager', bagts: [GRID_ALL] };
assert.deepEqual(planCellAdd(all, 'manager', P3), { kind: 'none' });
assert.deepEqual(planCellAdd(all, 'manager', GRID_ALL), { kind: 'none' });
assert.equal(cellHolds(all, 'manager', P3), 'all', 'ALL нь багц бүрийн мөрд харагдана');
assert.equal(cellHolds(all, 'manager', GRID_ALL), 'all');
assert.equal(cellHolds(eng, 'engineer', GRID_ALL), null, 'ил багцтай хүн «Бүх багц» мөрд гарахгүй');
assert.equal(cellHolds(eng, 'engineer', P1), 'pkg');
assert.equal(cellHolds(eng, 'manager', P1), null, 'өөр шатны баганад гарахгүй');

/* ── 4. Өөр шатны мөр → ТЭР шатанд ШИНЭ томилгоо (2026-11-30: нэг аккаунт олон шатанд, хуучин шат хэвээр; 'move' байхгүй) ── */
assert.deepEqual(planCellAdd(eng, 'director', P3), { kind: 'create', stage: 'director', bagts: [P3] });
assert.deepEqual(planCellAdd(all, 'company', GRID_ALL), { kind: 'create', stage: 'company', bagts: [GRID_ALL] });
assert.deepEqual(eng, { stage: 'engineer', bagts: [P1] }, 'өөр шатны мөр хөндөгдөхгүй');
for (const cur of [null, eng, all]) {
  for (const st of ['engineer', 'manager', 'director', 'company']) {
    assert.notEqual(planCellAdd(cur, st, P2).kind, 'move', 'шилжүүлэх төлөвлөгөө буцаж ирэв');
  }
}

/* ── 5. Хасах: үлдэх багцтай → set; сүүлийн багц → drop (fail-closed, «бүх багц» руу БУЦАХГҮЙ) ── */
const two = { stage: 'engineer', bagts: [P1, P2] };
assert.deepEqual(planCellRemove(two, 'engineer', P1, PK), { kind: 'set', stage: 'engineer', bagts: [P2] });
assert.deepEqual(planCellRemove(eng, 'engineer', P1, PK), { kind: 'drop', stage: 'engineer' });
assert.deepEqual(planCellRemove(eng, 'engineer', P2, PK), { kind: 'none' }, 'хамаараагүй нүд');
assert.deepEqual(planCellRemove(eng, 'manager', P1, PK), { kind: 'none' }, 'өөр шатны нүд');
assert.deepEqual(planCellRemove(null, 'engineer', P1, PK), { kind: 'none' });

/* ── 6. «Бүх багц»-ыг нэг мөрөөс хасах → бусад бүх багцын ИЛ жагсаалт (асууна) ── */
assert.deepEqual(planCellRemove(all, 'manager', P2, PK), { kind: 'narrow', stage: 'manager', bagts: [P1, P3] });
assert.deepEqual(planCellRemove({ stage: 'manager', bagts: [GRID_ALL] }, 'manager', P1, [P1]), { kind: 'drop', stage: 'manager' },
  'ганц багцтай төсөлд ALL → хоосон биш, бүхэлд нь хасна');
/* «Бүх багц» мөрнөөс хасах → томилгоог бүхэлд нь (хоосон жагсаалт гэж байхгүй) */
assert.deepEqual(planCellRemove(all, 'manager', GRID_ALL, PK), { kind: 'drop', stage: 'manager' });
assert.deepEqual(planCellRemove(eng, 'engineer', GRID_ALL, PK), { kind: 'none' });

/* ── 7. GRID_ALL = guitsetgelAcl.ALL_BAGTS ── */
const m = fs.readFileSync('src/lib/guitsetgelAcl.ts', 'utf8').match(/export const ALL_BAGTS = '([^']*)'/);
assert.ok(m, 'ALL_BAGTS олдсонгүй');
assert.equal(GRID_ALL, m[1], 'GRID_ALL нь ALL_BAGTS-тай ижил байх ёстой');

/* ── 8. Өөрийгөө батлах дүрмээр ЗААВАЛ гацах шат (2026-11-30, аудит) ── */
{
  const full = (extra = {}) => ({
    company: ['w'], engineer: ['e'], manager: ['m'], planner: ['p'], director: ['d'], head: ['h'], chief: ['c'], ...extra,
  });
  assert.deepEqual([...selfLockedStages(full())], [], 'шат бүрт өөр хүн — гацахгүй');
  /* X ганцаараа инженер ба менежер → менежер дээр гацна (нэг илгээлтийг хоёр шатанд батлахгүй) */
  assert.deepEqual([...selfLockedStages(full({ engineer: ['x'], manager: ['x'] }))], ['manager'],
    'гацах шат нь ГАНЦ менежер — дараагийн шатны өөр хүнийг буруутгахгүй');
  /* Хоёр хүн хоёулаа инженер+менежер — гацахгүй (нэг нь инженер, нөгөө нь менежер) */
  assert.deepEqual([...selfLockedStages(full({ engineer: ['x', 'y'], manager: ['x', 'y'] }))], []);
  /* Хоёр хүн гурван шатанд л — гурав дахь шат гацна */
  assert.deepEqual([...selfLockedStages(full({ engineer: ['x', 'y'], manager: ['X', 'y'], planner: ['x', 'y'] }))],
    ['planner'], 'том/жижиг үсэг ялгахгүй');
  /* Ганц гүйцэтгэгч өөрөө инженер → өөрийн илгээснийг хянахгүй, инженер дээр гацна */
  assert.deepEqual([...selfLockedStages(full({ company: ['x'], engineer: ['x'] }))], ['engineer']);
  /* Гүйцэтгэгч хоёр — илгээгч нь аль нь ч байж болох тул ЗААВАЛ гацах биш */
  assert.deepEqual([...selfLockedStages(full({ company: ['x', 'w'], engineer: ['x'] }))], []);
  /* Нэг аккаунт БҮХ шатанд ганцаараа → менежерээс хойшх шат бүр (ганц хүн нь давхар томилогдсон) */
  const one = Object.fromEntries(['engineer', 'manager', 'planner', 'director', 'head', 'chief'].map((s) => [s, ['x']]));
  assert.deepEqual([...selfLockedStages({ company: ['w'], ...one })], ['manager', 'planner', 'director', 'head', 'chief']);
  /* Ганц аккаунт гүйцэтгэгч ба бүх шатанд → инженерээс эхлэн бүгд */
  assert.deepEqual([...selfLockedStages({ company: ['x'], ...one })], ['engineer', 'manager', 'planner', 'director', 'head', 'chief']);
  /* Хоосон шат — энд тэмдэглэхгүй (тусдаа «аккаунт алга» дүрэм), дараагийн шатыг үргэлжлүүлэн шалгана */
  assert.deepEqual([...selfLockedStages(full({ director: [] }))], []);
  assert.deepEqual([...selfLockedStages(full({ engineer: [], manager: ['x'], planner: ['x'] }))], ['planner']);
  /* GRID_REVIEW = hyanalt.REVIEW_STAGES */
  const rs = fs.readFileSync('src/lib/hyanalt.ts', 'utf8').match(/export const REVIEW_STAGES = \[([^\]]*)\]/);
  assert.ok(rs, 'REVIEW_STAGES олдсонгүй');
  assert.deepEqual([...GRID_REVIEW], rs[1].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean));
}

console.log('guitsetgelGrid.check: ok');
