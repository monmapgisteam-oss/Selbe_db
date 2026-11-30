/**
 * Баримт бичгийн сан — `docLib.ts` (сүлжээгүй).
 *   node --experimental-transform-types --import ./tools/ts-alias.mjs src/lib/docLib.check.mjs
 */
import assert from 'node:assert/strict';

const { libPdfs, isChanarDoc, isModulePdf, LIB_QUERY, deletePdf, movePdf } = await import('./docLib.ts');

/* 2026-11-23 (аудит): чанарын баримт (`selbe-chanar-doc`) ба FIC/М-акт сангийн жагсаалтад орохгүй — сангаас устгагдах/зөөгдөхгүй */
{
  const p = (id, title, tags) => ({ id, title, owner: 'u', tags });
  const all = [
    p('a', 'Тайлан.pdf', ['selbe-portal', 'selbe-docgrp:tezu']),
    p('b', 'Шалгалтын акт.pdf', ['selbe-portal', 'Selbe-Chanar-Doc', 'k:1']),
    p('c', 'FIC · 12', ['selbe-portal']),
    p('d', 'М-акт.pdf', ['selbe-portal', 'selbe-fm']),
    p('e', 'Хуучин.pdf', undefined),
  ];
  assert.equal(isChanarDoc(all[1]), true);
  assert.equal(isChanarDoc(all[4]), false);
  assert.deepEqual(libPdfs(all).map((d) => d.id), ['a', 'e']);
  console.log('✅ баримтын сан: чанарын баримт · FIC/М-акт хасагдана');
}

/* 2026-11-30 (аудит): IPC · зөвшөөрөл · зургийн бүртгэлийн PDF сангийн жагсаалтад орохгүй, сангаас устгагдахгүй/зөөгдөхгүй */
{
  const p = (id, tags) => ({ id, title: `${id}.pdf`, owner: 'u', tags });
  const all = [
    p('lib', ['selbe-portal', 'selbe-docgrp:g1']), p('ipc', ['selbe-portal', 'selbe-ipc']),
    p('zov', ['selbe-portal', 'Selbe-Zov', 'zov-7']), p('zurag', ['selbe-portal', 'selbe-zurag']),
  ];
  assert.deepEqual(all.map(isModulePdf), [false, true, true, true]);
  assert.deepEqual(libPdfs(all).map((d) => d.id), ['lib']);
  for (const t of ['selbe-fm', 'selbe-chanar-doc', 'selbe-ipc', 'selbe-zov', 'selbe-zurag']) {
    assert.ok(LIB_QUERY.includes(` NOT tags:"${t}"`), `хайлтад ${t} хасагдана (2000-ын хязгаарт орохгүй)`);
  }
  assert.ok(LIB_QUERY.startsWith('type:"PDF" AND tags:"selbe-portal"'));
  const src = (await import('node:fs')).readFileSync(new URL('./docLib.ts', import.meta.url), 'utf8');
  for (const fn of ['deletePdf', 'movePdf']) {
    const body = src.slice(src.indexOf(`export async function ${fn}(`));
    assert.ok(body.indexOf('requireLibPdf(pdf);') > 0 && body.indexOf('requireLibPdf(pdf);') < body.indexOf('await ent'), `${fn}: бичихээс өмнө сангийн файл эсэхийг шалгана`);
  }
  assert.equal(typeof deletePdf, 'function');
  assert.equal(typeof movePdf, 'function');
  console.log('✅ баримтын сан: бусад модулийн PDF (IPC · зөвшөөрөл · зураг) хасагдана · хайлтад шүүнэ');
}

console.log('docLib.check: OK');
