'use client';

/**
 * ХУУЧИН ХУВИЛБАРААС БИЧИХИЙГ ХААНА (2026-11-30, хэрэглэгч: «цаашид зөрүү гарах уу → зас»).
 *
 * Нээлттэй үлдсэн цонх шинэ deploy-ийн дараа ч ХУУЧИН кодоороо ажилласаар байдаг тул хүснэгтэд хуучин томьёогоор бичиж
 * зөрүү үүсгэж болно (жишээ: 187-ийн толийг хуучин тооцоогоор дарах). Deploy бүр `out/version.json`-д commit-ийн SHA-г бичнэ
 * (`.github/workflows/deploy.yml`). Портал 5 мин тутам ба таб руу буцахад түүнийг уншиж, өөрийн `BUILD_SHA`-аас өөр бол:
 *   · толгойд «шинэчлэгдсэн» мэдэгдэл (`Portal`);
 *   · БҮХ ArcGIS бичилт (REST · JS API · шууд `fetch`) хаагдана — `window.fetch`-ийн нэг давхарга, бичих endpoint-д
 *     ArcGIS-ийн алдааны хэлбэрээр хариулна (дуудагч бүр өөрийн алдааны замаар харуулна).
 * Dev (SHA алга) ба `version.json` уншигдаагүй үед юу ч хаахгүй — сүлжээний алдаа бичилтийг зогсоохгүй.
 */

import { BUILD_SHA } from './buildInfo';
import { isWriteEndpoint } from './authToken';
import { t as tr } from './i18nCore';

const EVENT = 'selbe-build-stale';
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const CHECK_MS = 5 * 60_000;

let stale = false;

/** Цэвэр: ажиллаж буй хувилбар (`mine`) байршсанаас (`live`) хоцорсон уу — хоёулаа зөв SHA байж, ялгаатай үед л */
export function isOutdated(mine: string, live: unknown): boolean {
  const l = typeof live === 'string' ? live.trim() : '';
  return SHA_RE.test(mine) && SHA_RE.test(l) && l.toLowerCase() !== mine.trim().toLowerCase();
}

export const isStaleBuild = (): boolean => stale;

export const STALE_BUILD_MSG = (): string =>
  tr('Портал шинэ хувилбараар шинэчлэгдсэн — хуучин хуудаснаас хадгалахгүй. Хуудсаа дахин ачаалаад дахин оролдоно уу.');

function markStale(): void {
  if (stale) return;
  stale = true;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

/** Байршсан хувилбарыг уншиж харьцуулна — хоцорсон бол `true` */
export async function checkBuild(): Promise<boolean> {
  if (typeof window === 'undefined' || !SHA_RE.test(BUILD_SHA)) return false;
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) {
      const j = (await r.json()) as { sha?: unknown } | null;
      if (isOutdated(BUILD_SHA, j?.sha)) markStale();
    }
  } catch { /* сүлжээ — дараагийн шалгалтаар */ }
  return stale;
}

export function subscribeStale(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

const urlOf = (input: RequestInfo | URL): string =>
  (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

/** Хоцорсон үед бичих хүсэлтэд ArcGIS-ийн алдааны хариу (сүлжээнд гаргахгүй) */
export function staleWriteResponse(): Response {
  return new Response(JSON.stringify({ error: { code: 409, message: STALE_BUILD_MSG(), details: [] } }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
}

let wrapped = false;

/** `fetch`-ийн давхарга (нэг удаа) + үечилсэн шалгалт. Буцаах функц нь шалгалтыг л зогсооно. */
export function startBuildWatch(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!wrapped) {
    wrapped = true;
    const orig = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
      (stale && isWriteEndpoint(urlOf(input)) ? Promise.resolve(staleWriteResponse()) : orig(input, init));
  }
  void checkBuild();
  const t = setInterval(() => { void checkBuild(); }, CHECK_MS);
  const vis = () => { if (document.visibilityState === 'visible') void checkBuild(); };
  document.addEventListener('visibilitychange', vis);
  return () => {
    clearInterval(t);
    document.removeEventListener('visibilitychange', vis);
  };
}

/** Тестэд — төлөвийг тавих/цэвэрлэх */
export function _setStale(v: boolean): void { stale = v; }
