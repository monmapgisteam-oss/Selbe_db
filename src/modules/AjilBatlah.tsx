'use client';

/**
 * НЭМЭЛТ АЖИЛ БАТЛАХ — батлахыг хүлээж буй БҮХ саналын дараалал (2026-09-22).
 *
 * ═══════════════════════════════════════════════════════════════════════
 *
 * БАТЛАХ = `decideAjil` (урсгалын мөр `approved`) → `ajilApply.
 * materializeAdds` (сүүлийн жааз + шинэ мөр → бүтэн жааз `applyAdds` →
 * `applied`). Хоёр дахь алхам унавал мөр `approved` хэвээр үлдэж доорх
 * «Батлагдсан · буулгаагүй» хэсэгт гарна — «Дахин буулгах» товч
 * `materializeAdds`-ыг дахин дуудна (идемпотент: давхардлыг хаяна).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { scopeHas } from '@/lib/scopedAcl';
import { useAuth } from '@/components/AuthGate';
import { ajilScope, hasAjilRole, subscribeAjilAcl } from '@/lib/ajilAcl';
import { roleForUser, sameBagts } from '@/lib/services';
import { date, dayKey, fixCyr, num } from '@/lib/format';
import { PKGS, type Pkg } from '@/modules/sheet/bagts.pkg';
import {
  NO_PARENT_REASON, NO_KEY_REASON, displayAjilReason, ajilClaimHolder, ajilTableState, decideAjil, loadAllApproved, loadAllPending, loadAllReturned, loadPayloadStamped, returnStuckAjil, withdrawAjil,
  type AjilPayload, type AjilSubmission,
} from '@/lib/ajilBatlah';
import { roleOf } from '@/lib/permissions';
import { busyGate, classifyStuck, materializeAdds, mayReapply, parentsCheck } from '@/lib/ajilApply';
import { hasCap, subscribeCaps } from '@/lib/caps';
import s from './ajilBatlah.module.css';
import { Loading, userError } from '@/components/ui';
import { setNavDirty } from '@/lib/navGuard';
import { REASON_MAX, serverNow } from '@/lib/huvaariBatlah';
import { askConfirm } from '@/lib/confirm';

/** Багцын түлхүүр → бүртгэл. Модулийн хүрээнд нэг л удаа боддог. */
const PKG_BY_KEY = new Map<string, Pkg>(PKGS.map((p) => [p.key, p]));

const num3 = (v: number): string => (Number.isFinite(v) ? Number(v.toFixed(3)).toLocaleString('en-US') : '—');

const ALL = '';

/**
 * Татах төлөв.
 */
type State =
  | { k: 'loading' }
  | { k: 'blocked'; why: string }
  | { k: 'error'; msg: string }
  | {
    k: 'ready'; rows: AjilSubmission[]; /** батлагдсан ч буугаагүй (2026-09-24) */ approved: AjilSubmission[];
    returned: AjilSubmission[];
    /** 2026-12-09 (07-17): «Буцаасан — сүүлийн 30 хоног» уншигдаагүй бол алдааны бичвэр (чимээгүй хоосон биш) */
    returnedErr: string;
    at: number;
  };

/** `payload` задарсан эсэх — мөр дэлгэхэд л татагдана */
type Detail =
  | { k: 'loading' }
  | { k: 'fail' }
  /** `stamp` — харсан хувилбарын тэмдэг (2026-09-30); `decideAjil`-д дамжина */
  | { k: 'ok'; p: AjilPayload; stamp: string };

export function AjilBatlah() {
  const { user, status } = useAuth();
  const [aclN, setAclN] = useState(0);
  useEffect(() => subscribeAjilAcl(() => setAclN((x) => x + 1)), []);
  useEffect(() => subscribeCaps(() => setAclN((x) => x + 1)), []);

  const [st, setSt] = useState<State>({ k: 'loading' });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  const [open, setOpen] = useState<number | null>(null);
  const [detail, setDetail] = useState<Map<number, Detail>>(new Map());
  /** Буцаах шалтгаан — МӨР ТУТАМ, `oid`-оор түлхүүрлэгдэнэ */
  const [reason, setReason] = useState<Map<number, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [settled, setSettled] = useState<ReadonlySet<number>>(new Set());
  const [applyErr, setApplyErr] = useState<ReadonlyMap<number, string>>(new Map());
  const [noParent, setNoParent] = useState<ReadonlySet<number>>(new Set());
  const afterApply = useCallback((oid: number, error: string | null, code?: string) => {
    setSettled((x) => new Set(x).add(oid));
    setNoParent((x) => {
      if ((code === 'no-parent') === x.has(oid)) return x;
      const n = new Set(x);
      if (code === 'no-parent') n.add(oid); else n.delete(oid);
      return n;
    });
    setApplyErr((m) => {
      const n = new Map(m);
      if (error) n.set(oid, error); else n.delete(oid);
      return n;
    });
  }, []);

  const [q, setQ] = useState('');
  const [grp, setGrp] = useState(ALL);

  const me = (user?.username ?? '').trim().toLowerCase();
  /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц, бусдын оронд батлах */
  const isSuper = roleForUser(user?.username) === 'super';

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = window.setInterval(() => { if (!document.hidden) setNow(serverNow()); }, 45_000);
    return () => window.clearInterval(id);
  }, []);
  /** Түгжигч — ӨӨРӨӨ биш (`h !== me`); өөрийн өөр табын түгжээг «ажиллаж байна» гэж харуулахгүй */
  const holderOf = (x: AjilSubmission, at: number): string | null => {
    const h = ajilClaimHolder(x, Math.max(now, at));
    return h && h !== me ? h : null;
  };
  /** Одоо дэлгэгдсэн мөр — дараалал дахин уншигдахад түүний агуулгыг шинэчилнэ */
  const openRef = useRef<number | null>(null);
  useEffect(() => { openRef.current = open; }, [open]);
  /**
   * Кэшийн ҮЕ — `resetDetail` бүрд өснө (2026-09-30). Өмнөх үеийн хоцорсон
   * хариу шинэ кэшийг ХУУЧИН агуулгаар дарахгүй.
   */
  const gen = useRef(0);

  /** Нэг мөрийн агуулгыг (дахин) татна — кэшийг үл харгалзан */
  const fetchDetail = useCallback((oid: number) => {
    const g = gen.current;
    setDetail((m) => new Map(m).set(oid, { k: 'loading' }));
    void (async () => {
      const r = await loadPayloadStamped(oid).catch(() => null);
      if (!alive.current || g !== gen.current) return;
      setDetail((m2) => new Map(m2).set(oid, r ? { k: 'ok', p: r.p, stamp: r.stamp } : { k: 'fail' }));
    })();
  }, []);

  const resetDetail = useCallback(() => {
    gen.current += 1;
    setDetail(new Map());
    if (openRef.current != null) fetchDetail(openRef.current);
  }, [fetchDetail]);

  /* ══════════════════════ ТАТАХ ══════════════════════ */
  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSt({ k: 'loading' });
    void (async () => {
      try {
        const t = await ajilTableState();
        if (!alive) return;
        if (!t.ok) {
          setSt({ k: 'blocked', why:
            t.why === 'auth'
              ? tr('Нэвтрээгүй тул илгээлтийн жагсаалт уншигдсангүй. Нэвтэрсний дараа дахин оролдоно уу.')
              : t.why === 'error'
                ? tr('Порталын хайлт амжилтгүй: {0}', t.detail ? userError(t.detail) : '')
                : tr('Нэмэлт ажлын батлах хүснэгт олдсонгүй — админд мэдэгдэнэ үү.') });
          return;
        }
        let returnedErr = '';
        const [rows, approved, returned] = await Promise.all([loadAllPending(), loadAllApproved(),
          loadAllReturned(30).catch((e: unknown) => { returnedErr = userError(e); return [] as AjilSubmission[]; })]);
        if (!alive) return;
        setSt({ k: 'ready', rows, approved, returned, returnedErr, at: serverNow() });
        resetDetail();
      } catch (e) {
        if (alive) setSt({ k: 'error', msg: userError(e) });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, status, isSuper, user?.username]);

  /* ══════════════════════ ХАМРАХ ХҮРЭЭ ══════════════════════ */
  /**
   * Энэ бол ҮЙЛДЛИЙН ХАЙРЦАГ. Өөр батлагчийн дараалал энд харагдах нь
   * (1) шуугиан, (2) `decideAjil` татгалзах товч дарахыг урих, (3) бусдын
   * ажлын хэмжээг гоожуулах. Тиймээс:
   *     `null`     → бүх pending
   *     `[...]`    → зөвхөн тэр бүлгүүд
   *     `[]`       → ХООСОН + «админаас багц гуй»
   */
  const scope = useMemo(
    /* 2026-12-09 (хэрэглэгч): админ (super) — бүх багцын дараалал (бусдын оронд ч, өөрийн илгээлтийг ч батална) */
    () => (status === 'off' || isSuper ? null : ajilScope(user?.username, 'approver')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.username, status, isSuper, aclN],
  );
  /** Нэг ч багц хуваарилагдаагүй — дараалал хоосон байгаагийн ШАЛТГААН */
  const noScope = Array.isArray(scope) && scope.length === 0;
  /** Батлагчийн үүрэг ОГТ байхгүй — өөр шалтгаан, өөр мессеж */
  const noRole = status !== 'off' && !isSuper && !hasAjilRole(user?.username, 'approver');
  const panelSuper = status !== 'off' && !isSuper && roleOf(user?.username) === 'super';

  const all = useMemo(() => (st.k === 'ready' ? st.rows : []), [st]);
  const mine = useMemo(
    () => all.filter((x) => scopeHas(scope, x.pkgGroup)),
    [all, scope],
  );
  /**
   * Батлагдсан ч буугаагүй — ХҮРЭЭГЭЭР шүүж ангилсан (`classifyStuck`).
   */
  const stuck = useMemo(
    () => (st.k === 'ready'
      ? classifyStuck(st.approved, { now: st.at, scope, knownPkg: (k) => PKG_BY_KEY.has(k), settled, noParent })
      : []),
    [st, scope, settled, noParent],
  );
  /**
   * «Дахин буулгах» эрх — батлагч ЭСВЭЛ админ (`mayReapply`; lib-д ч ижил шалгуур).
   */
  const canReapply = useMemo(
    () => mayReapply({ authOff: status === 'off', isSuper, hasApprove: hasCap(user?.username, 'ajilApprove') }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, isSuper, user?.username, aclN],
  );
  const nextReady = useMemo(
    () => stuck.reduce((t, x) => (x.kind === 'fresh' && x.readyAt != null && x.readyAt < t ? x.readyAt : t), Infinity),
    [stuck],
  );
  const loadedAt = st.k === 'ready' ? st.at : null;
  useEffect(() => {
    if (loadedAt == null || !Number.isFinite(nextReady)) return;
    const id = window.setTimeout(reload, Math.max(1_000, nextReady - loadedAt + 1_000));
    return () => window.clearTimeout(id);
  }, [nextReady, loadedAt, reload]);
  /** Хүрээнээс ГАДНА байгаа эсэх — хоосон төлвийг ялгахад л (ТООГ хэлэхгүй) */
  const outside = all.length > mine.length;

  const groupOpts = useMemo(
    () => [...new Set(mine.map((x) => x.pkgGroup))].sort((a, b) => a.localeCompare(b, 'mn')),
    [mine],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return mine.filter((x) => {
      const label = PKG_BY_KEY.get(x.pkgKey)?.label ?? x.pkgKey;
      return (!needle
          || label.toLowerCase().includes(needle)
          || x.author.toLowerCase().includes(needle)
          || (x.note ?? '').toLowerCase().includes(needle))
        && (!grp || sameBagts(x.pkgGroup, grp));
    });
  }, [mine, q, grp]);

  /* ── Гурван хэсэг: шийдвэрлэх · өөрийн · бүртгэлгүй багц ── */
  const known = (x: AjilSubmission) => PKG_BY_KEY.has(x.pkgKey);
  /* Өөрөө илгээсэн эсэх — буцаагдсан жагсаалт ба «Татах»-д */
  const authored = useCallback(
    (x: AjilSubmission) => !!me && me === x.author.trim().toLowerCase(),
    [me],
  );
  /* Шийдвэрлэх боломжгүй өөрийн илгээлт — 2026-12-09 (хэрэглэгч): админ (super) өөрийн илгээснийг ч батална */
  const isOwn = useCallback((x: AjilSubmission) => !isSuper && authored(x), [isSuper, authored]);
  const returned = useMemo(() => {
    if (st.k !== 'ready') return [];
    const needle = q.trim().toLowerCase();
    return st.returned.filter((x) => scopeHas(scope, x.pkgGroup)
      && (!grp || sameBagts(x.pkgGroup, grp))
      && (!needle
        || (PKG_BY_KEY.get(x.pkgKey)?.label ?? x.pkgKey).toLowerCase().includes(needle)
        || x.author.toLowerCase().includes(needle)
        || (x.reason ?? '').toLowerCase().includes(needle)));
  }, [st, scope, q, grp]);
  const todo = filtered.filter((x) => known(x) && !isOwn(x));
  const own = filtered.filter((x) => known(x) && isOwn(x));
  const orphan = filtered.filter((x) => !known(x));

  const dirty = !!q || !!grp;

  /* ══════════════════════ МӨР ДЭЛГЭХ ══════════════════════ */
  const toggle = useCallback((oid: number) => {
    setOpen((cur) => (cur === oid ? null : oid));
    const cur = detail.get(oid);
    if (!cur || cur.k === 'fail') fetchDetail(oid);
  }, [detail, fetchDetail]);

  /* ══════════════════════ БАТЛАХ ══════════════════════ */
  const approve = useCallback(async (x: AjilSubmission) => {
    if (busy) return;
    const d = detail.get(x.oid);
    if (d?.k !== 'ok') return;
    const n = d.p.adds.length;
    if (!(await askConfirm(tr('{0} мөрийг батлах уу? Батлагдмагц мөрүүд үндсэн хүснэгтэд шууд бичигдэнэ — «Хуваарь» ба «Гүйцэтгэл бөглөх» хоёуланд гарна.', num(n)), { ok: tr('Батлах') }))) return;
    if (!alive.current) return;
    setBusy(true); setErr(''); setNote('');
    let decided = false;
    try {
      const gate = await busyGate(x.pkgKey);
      if ('error' in gate) {
        setErr(tr('Буулгах боломжгүй тул шийдвэр гаргасангүй: {0}', userError(gate.error)));
        return;
      }
      const pc = await parentsCheck(x.pkgKey, d.p.adds);
      if (!alive.current) return;
      if (!pc.ok) {
        setErr(pc.error);
        if (pc.missing.length) setReason((m) => (m.get(x.oid)?.trim() ? m : new Map(m).set(x.oid, NO_PARENT_REASON())));
        return;
      }
      const r = await decideAjil({
        oid: x.oid,
        approve: true,
        approver: user?.username ?? '',
        author: x.author,
        stamp: d.stamp,
      });
      if (!r.ok) {
        setErr(r.error ? userError(r.error) : tr('Шийдвэр хадгалагдсангүй.'));
        if (r.stale) reload();
        return;
      }
      decided = true;
      setNavDirty('ajil-apply', true, tr('Нэмэлт ажлыг хуудсанд буулгаж байна'));
      let m: Awaited<ReturnType<typeof materializeAdds>>;
      try {
        m = await materializeAdds({ pkgKey: x.pkgKey, ajilOid: x.oid, stamp: d.stamp });
      } finally {
        setNavDirty('ajil-apply', false);
      }
      if (!alive.current) return;
      afterApply(x.oid, m.ok ? null : m.error, m.ok ? undefined : m.code);
      if (m.ok) setNote((m.already ? tr('Мөрүүд аль хэдийн хуудсанд байна — «буулгасан» гэж тэмдэглэв.') : tr('Батлагдаж хуудсанд орлоо — {0} мөр үндсэн хүснэгтэд бичигдэв.', num(m.added))) + (m.warn ? ' ' + m.warn : ''));
      else setErr(tr('Батлагдсан, гэвч хуудсанд буулгаж чадсангүй: {0} — «Батлагдсан · буулгаагүй» хэсгээс дахин буулгана уу.', m.error));
      setOpen(null);
      reload();
    } catch (e) {
      if (!alive.current) return;
      const msg = userError(e);
      if (decided) {
        afterApply(x.oid, msg);
        setErr(tr('Батлагдсан, гэвч хуудсанд буулгаж чадсангүй: {0} — «Батлагдсан · буулгаагүй» хэсгээс дахин буулгана уу.', msg));
        setOpen(null);
        reload();
      } else setErr(msg);
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [busy, user, reload, detail, afterApply]);

  /* ══════════════════════ ДАХИН БУУЛГАХ ══════════════════════
   */
  const reapply = useCallback(async (x: AjilSubmission) => {
    if (busy) return;
    setBusy(true); setErr(''); setNote('');
    setNavDirty('ajil-apply', true, tr('Нэмэлт ажлыг хуудсанд буулгаж байна'));
    try {
      const m = await materializeAdds({ pkgKey: x.pkgKey, ajilOid: x.oid });
      if (!alive.current) return;
      afterApply(x.oid, m.ok ? null : m.error, m.ok ? undefined : m.code);
      if (m.ok) setNote((m.already ? tr('Мөрүүд аль хэдийн хуудсанд байна — «буулгасан» гэж тэмдэглэв.') : tr('Хуудсанд орлоо — {0} мөр үндсэн хүснэгтэд бичигдэв.', num(m.added))) + (m.warn ? ' ' + m.warn : ''));
      else setErr(tr('Хуудсанд буулгаж чадсангүй: {0}', m.error));
      reload();
    } catch (e) {
      if (!alive.current) return;
      const msg = userError(e);
      afterApply(x.oid, msg);
      setErr(msg);
    } finally {
      setNavDirty('ajil-apply', false);
      if (alive.current) setBusy(false);
    }
  }, [busy, reload, afterApply]);

  /* ══════════════════════ ГАЦСАН БАТЛАЛТЫГ БУЦААХ (2026-10-04) ══════════════════════
   */
  const returnStuck = useCallback(async (x: AjilSubmission, why: string) => {
    if (busy) return;
    if (!(await askConfirm(tr('Батлагдсан ч хуудсанд буулгах боломжгүй илгээлтийг нэмэгчид буцаах уу? Шалтгаан: {0}', why), { ok: tr('Нэмэгчид буцаах') }))) return;
    if (!alive.current) return;
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await returnStuckAjil({ oid: x.oid, me: user?.username ?? '', reason: why });
      if (!alive.current) return;
      if (r.ok) setNote(tr('Илгээлт нэмэгчид буцаагдлаа.'));
      else setErr(r.error ? userError(r.error) : tr('Буцааж чадсангүй.'));
      reload();
    } catch (e) {
      if (alive.current) setErr(userError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [busy, user, reload]);

  /* ══════════════════════ БУЦААХ ══════════════════════ */
  const reject = useCallback(async (x: AjilSubmission) => {
    const why = (reason.get(x.oid) ?? '').trim();
    if (busy || !why) return;
    if (!(await askConfirm(tr('Илгээлтийг буцаах уу? Бичсэн шалтгаан нэмэгчид илгээгдэнэ — нэмэгч засаад дахин илгээнэ.'), { ok: tr('Буцаах') }))) return;
    if (!alive.current) return;
    setBusy(true); setErr(''); setNote('');
    try {
      const d = detail.get(x.oid);
      const r = await decideAjil({
        oid: x.oid,
        approve: false,
        approver: user?.username ?? '',
        author: x.author,
        reason: why,
        stamp: d?.k === 'ok' ? d.stamp : undefined,
      });
      if (!r.ok) {
        setErr(r.error ? userError(r.error) : tr('Шийдвэр хадгалагдсангүй.'));
        if (r.stale) reload();
        return;
      }
      setNote(tr('Нэмэлт ажил буцаагдлаа — нэмэгч засаад дахин илгээнэ.'));
      setReason((m) => { const n = new Map(m); n.delete(x.oid); return n; });
      setOpen(null);
      reload();
    } catch (e) {
      setErr(userError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [reason, busy, user, reload, detail]);

  /* ══════════════════════ ИЛГЭЭЛТЭЭ ТАТАХ ══════════════════════
   */
  const withdraw = useCallback(async (x: AjilSubmission) => {
    if (busy) return;
    if (!(await askConfirm(tr('Илгээлтээ татах уу? Батлагч шийдвэрлэхээ болино; мөрүүдээ «Хуваарь» хуудсанд дахин нэмнэ.'), { ok: tr('Илгээлтээ татах') }))) return;
    if (!alive.current) return;
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await withdrawAjil({ oid: x.oid, me: user?.username ?? '' });
      if (!r.ok) { setErr(r.error ? userError(r.error) : tr('Илгээлт татагдсангүй.')); return; }
      setNote(tr('Илгээлт татагдлаа — «Хуваарь» хуудсанд дахин нэмж илгээнэ үү.'));
      setOpen(null);
      reload();
    } catch (e) {
      setErr(userError(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [busy, user, reload]);

  /* ══════════════════════ ЗУРАГДАЛТ ══════════════════════ */
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        <b className={s.title}>{tr('Нэмэлт ажил батлах')}</b>
        <span className={s.sub}>
          {tr('«Хуваарь» хуудаснаас ирсэн, батлахыг хүлээж буй шинэ ажлын мөрүүд — батлагдмагц үндсэн хүснэгтэд бичигдэнэ')}
        </span>
      </div>

      <div className={s.bar}>
        <input
          className={s.search}
          placeholder={tr('Багц, илгээгч, тайлбараар хайх…')}
          aria-label={tr('Багц, илгээгч, тайлбараар хайх…')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={s.select} value={grp} onChange={(e) => setGrp(e.target.value)} aria-label={tr('Бүх багц')}>
          <option value={ALL}>{tr('Бүх багц')}</option>
          {groupOpts.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        {dirty && (
          <button className={s.clear} onClick={() => { setQ(''); setGrp(ALL); }}>
            {tr('Цэвэрлэх')}
          </button>
        )}
        <span className={s.spacer} />
        <span className={s.total}>{tr('{0} илгээлт', st.k === 'ready' ? num(filtered.length) : '—')}</span>
      </div>

      <div className={s.body}>
        {err && <div className={s.error} role="alert">{err}</div>}
        {note && <div className={s.note} role="status">{note}</div>}
        {st.k === 'ready' && panelSuper && (noRole || noScope || outside) && (
          <div className={s.note} role="note">
            {tr('Хүрээ нь хуваарилалтаас — танд энэ багц хуваарилагдаагүй. Панелийн «super» үүрэг зөвхөн харагдацыг нээнэ; батлахын тулд «Нэмэлт ажлын эрх» хэсэгт багц хуваарилна уу.')}
          </div>
        )}

        {st.k === 'blocked' && st.why && (
          <div className={s.note} role="alert">
            {st.why}
            <button className={s.clear} onClick={reload}>{tr('Дахин оролдох')}</button>
          </div>
        )}
        {st.k === 'error' && (
          <div className={s.note} role="alert">
            {tr('Үйлчилгээнээс өгөгдөл татаж чадсангүй: {0}', st.msg)}
            <button className={s.clear} onClick={reload}>{tr('Дахин оролдох')}</button>
          </div>
        )}

        {st.k === 'loading' ? (
          <Loading />
        ) : st.k !== 'ready' ? null : (
          <>
            <div className={s.list}>
              <div className={s.groupHead}>
                <span>{tr('Шийдвэрлэх')}</span>
                <span className={s.groupCount}>
                  {tr('хүлээгдэж буй {0}', num(todo.length))}
                </span>
              </div>
              {todo.length === 0 ? (
                <div className={s.empty}>
                  {noRole
                    ? tr('Танд нэмэлт ажил батлах үүрэг олгогдоогүй байна. Админ «Нэмэлт ажлын эрх» хэсэгт батлагчаар томилсны дараа саналууд энд харагдана.')
                    : noScope
                      ? tr('Танд нэг ч багц хуваарилагдаагүй байна. Админ «Нэмэлт ажлын эрх» хэсэгт багц зааж өгсний дараа батлах ажил харагдана.')
                      /* 2026-11-23 (аудит): шүүлт идэвхтэй бол ЭХЛЭЭД шүүлтийг нэрлэнэ — урьд нь «багцуудад алга» гэж төөрөгдүүлдэг байв */
                      : dirty
                        ? tr('Шүүлтэнд тохирох илгээлт алга.')
                        : outside
                          ? tr('Таны багцуудад батлах нэмэлт ажил алга.')
                          : tr('Батлах нэмэлт ажил алга — «Хуваарь» хуудаснаас илгээмэгц энд гарч ирнэ.')}
                </div>
              ) : todo.map((x) => (
                <Row
                  key={x.oid} sub={x} open={open === x.oid} onToggle={toggle}
                  detail={detail.get(x.oid)} busy={busy} holder={holderOf(x, st.at)}
                  reason={reason.get(x.oid) ?? ''}
                  onReason={(v) => setReason((m) => new Map(m).set(x.oid, v))}
                  onReject={() => void reject(x)}
                  onApprove={() => void approve(x)}
                />
              ))}
            </div>

            {stuck.length > 0 && (
              <div className={s.list} style={{ marginTop: 18 }}>
                <div className={s.groupHead}>
                  <span>{tr('Батлагдсан · буулгаагүй')}</span>
                  <span className={s.groupCount}>{num(stuck.length)}</span>
                </div>
                <div className={s.note} role="status">
                  {tr('Эдгээр илгээлт батлагдсан боловч үндсэн хүснэгтэд бичигдээгүй (сүлжээ, зэрэгцээ батлалт). «Дахин буулгах» дарна уу — давхар мөр үүсэхгүй.')}
                </div>
                {stuck.map(({ sub: x, kind, readyAt }) => (
                  <Row
                    key={x.oid} sub={x} open={open === x.oid} onToggle={toggle}
                    detail={detail.get(x.oid)} busy={busy} holder={holderOf(x, st.at)}
                    reason="" onReason={() => {}}
                    badge={tr('Батлагдсан')}
                    lastError={applyErr.get(x.oid)}
                    onReapply={kind === 'retry' && canReapply ? () => void reapply(x) : undefined}
                    onReturnStuck={kind === 'orphan' && canReapply
                      ? () => void returnStuck(x, noParent.has(x.oid) ? NO_PARENT_REASON() : NO_KEY_REASON())
                      : undefined}
                    ownWhy={kind === 'orphan'
                      ? (noParent.has(x.oid)
                        ? tr('Эцэг бүлэг хуудсанд олдсонгүй — дахин буулгах боломжгүй. Нэмэгчид буцаана уу.')
                        : tr('Энэ багцын түлхүүр бүртгэлд алга — хуудсанд буулгах боломжгүй. Админд хандана уу.'))
                      : kind === 'fresh'
                        ? tr('Саяхан батлагдсан — батлагчийн цонх яг одоо хуудсанд бичиж байж магадгүй. Давхар бичилтээс сэргийлж «Дахин буулгах» {0} минутын дараа нээгдэнэ (хуудас өөрөө шинэчлэгдэнэ).',
                          num(Math.max(1, Math.ceil(((readyAt ?? st.at) - st.at) / 60_000))))
                        : canReapply
                          ? undefined
                          : tr('Дахин буулгах эрхгүй — нэмэлт ажлын батлагч эсвэл админ буулгана.')}
                  />
                ))}
              </div>
            )}

            {own.length > 0 && (
              <div className={s.list} style={{ marginTop: 18 }}>
                <div className={s.groupHead}>
                  <span>{tr('Өөрийн илгээсэн — өөр батлагч шийдвэрлэнэ')}</span>
                  <span className={s.groupCount}>{num(own.length)}</span>
                </div>
                {own.map((x) => (
                  <Row
                    key={x.oid} sub={x} open={open === x.oid} onToggle={toggle}
                    detail={detail.get(x.oid)} busy={busy} holder={holderOf(x, st.at)}
                    reason="" onReason={() => {}}
                    ownWhy={tr('Өөрийн илгээсэн нэмэлт ажлыг өөрөө батлах боломжгүй — өөр батлагч шийдвэрлэнэ.')}
                    onWithdraw={() => void withdraw(x)}
                  />
                ))}
              </div>
            )}

            {st.returnedErr && (
              <div className={s.note} role="alert" style={{ marginTop: 18 }}>
                {tr('«Буцаасан — сүүлийн 30 хоног» уншигдсангүй: {0}', st.returnedErr)}
                <button className={s.clear} onClick={reload}>{tr('Дахин оролдох')}</button>
              </div>
            )}
            {returned.length > 0 && (
              <details className={s.list} style={{ marginTop: 18 }}>
                <summary className={s.groupHead}>
                  <span>{tr('Буцаасан — сүүлийн 30 хоног')}</span>
                  <span className={s.groupCount}>{num(returned.length)}</span>
                </summary>
                {returned.map((x) => (
                  <div key={x.oid} className={s.item}>
                    <div className={s.open}>
                      <span className={s.who}>
                        <span className={s.ajil}>{PKG_BY_KEY.get(x.pkgKey)?.label ?? x.pkgKey}</span>
                        <span className={s.meta}>
                          {tr('{0} илгээсэн · {1} буцаасан · {2} · {3} мөр', x.author, x.approver ?? '—',
 date(x.approverAt), num(x.rowCount))}
                        </span>
                      </span>
                      <div className={s.reasonBox}>
                        <div className={s.reasonLabel}>{tr('Буцаасан шалтгаан')}</div>
                        {displayAjilReason(x.reason) || '—'}
                      </div>
                    </div>
                  </div>
                ))}
              </details>
            )}

            {orphan.length > 0 && (
              <div className={s.list} style={{ marginTop: 18 }}>
                <div className={s.groupHead}>
                  <span>{tr('Бүртгэлгүй багц')}</span>
                  <span className={s.groupCount}>{num(orphan.length)}</span>
                </div>
                {orphan.map((x) => (
                  <Row
                    key={x.oid} sub={x} open={open === x.oid} onToggle={toggle}
                    detail={detail.get(x.oid)} busy={busy} holder={holderOf(x, st.at)}
                    reason={reason.get(x.oid) ?? ''}
                    onReason={(v) => setReason((m) => new Map(m).set(x.oid, v))}
                    onReject={isOwn(x) ? undefined : () => void reject(x)}
                    onWithdraw={authored(x) ? () => void withdraw(x) : undefined}
                    ownWhy={tr('Энэ багцын түлхүүр бүртгэлд алга — батлах боломжгүй. Буцаавал нэмэгч зөв багцаар дахин илгээнэ.')}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════ НЭГ ИЛГЭЭЛТИЙН МӨР ══════════════════════ */

function Row({
  sub, open, onToggle, detail, busy, reason, onReason, onReject, onApprove, ownWhy, onWithdraw, onReapply, onReturnStuck, badge, lastError, holder,
}: {
  sub: AjilSubmission;
  open: boolean;
  onToggle: (oid: number) => void;
  detail: Detail | undefined;
  busy: boolean;
  reason: string;
  onReason: (v: string) => void;
  onReject?: () => void;
  onApprove?: () => void;
  /** Үйлдэл хаалттай байгаагийн ИЛ шалтгаан (өөрийн илгээлт, бүртгэлгүй багц) */
  ownWhy?: string;
  /** Зохиогч өөрийн илгээлтээ татна — зөвхөн «Өөрийн» хэсэгт */
  onWithdraw?: () => void;
  /** Батлагдсан ч буугаагүй мөрийг дахин буулгана (2026-09-24) — зөвхөн «Батлагдсан · буулгаагүй» хэсэгт */
  onReapply?: () => void;
  onReturnStuck?: () => void;
  /** Төлвийн тэмдэг — анхдагч «Хүлээгдэж буй» */
  badge?: string;
  lastError?: string;
  holder?: string | null;
}) {
  const pkg = PKG_BY_KEY.get(sub.pkgKey);
  const p = detail?.k === 'ok' ? detail.p : null;

  return (
    <div className={s.item}>
      <button
        type="button"
        className={s.itemHead}
        onClick={() => onToggle(sub.oid)}
        aria-expanded={open}
      >
        <span className={s.chev}>{open ? '▾' : '▸'}</span>
        <span className={s.who}>
          <span className={s.ajil}>{pkg?.label ?? sub.pkgKey}</span>
          <span className={s.meta}>
            {sub.author}
            {' · '}
            {sub.authorSent == null ? '—' : dayKey(sub.authorSent)}
            {' · '}
            {tr('{0} мөр', num(sub.rowCount))}
            {holder && !busy ? ` · ${tr('{0} ажиллаж байна', holder)}` : ''}
          </span>
        </span>
        <span className={`${s.badge} ${s.bWait}`}>{badge ?? tr('Хүлээгдэж буй')}</span>
      </button>

      {open && (
        <div className={s.open}>
          {sub.note && (
            <div className={s.reasonBox}>
              <div className={s.reasonLabel}>{tr('Нэмэгчийн тайлбар')}</div>
              {sub.note}
            </div>
          )}

          {detail?.k === 'loading' && (
            <Loading />
          )}
          {detail?.k === 'fail' && (
            <div className={s.error} role="alert">
              {tr('Илгээлтийн агуулга уншигдсангүй — батлах боломжгүй. Буцаавал нэмэгч дахин илгээнэ.')}
            </div>
          )}

          {p && p.adds.length > 0 && (
            <div className={s.chWrap}>
              <div className={s.chHead}>
                <span>{tr('Нэмэгдэх ажил')}</span>
                <span className={s.chCount}>{num(p.adds.length)}</span>
              </div>
              <div className={s.chList}>
                {p.adds.map((a) => (
                  <div key={a.oid} className={s.chItem}>
                    <span className={s.chWork}>
                      {a.no ? `${a.no} · ` : ''}{fixCyr(a.work)}
                    </span>
                    <span className={s.chBlk}>
                      {tr('Эцэг: {0}', a.parentWork || '—')}
                    </span>
                    <span className={s.chVal}>
                      {a.vol == null ? '—' : num3(a.vol)}
                      {a.unit == null ? '' : ` × ${num3(a.unit)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {holder && !busy && (
            <div className={s.note} role="status">
              {tr('{0} энэ илгээлтийг яг одоо шийдвэрлэж/буулгаж байна — дуусахыг хүлээгээд хуудсаа шинэчилнэ үү.', holder)}
            </div>
          )}

          {ownWhy && (
            <div className={s.note} role="status">{ownWhy}</div>
          )}

          {lastError && (
            <div className={s.error} role="alert">{tr('Сүүлийн буулгалт унав: {0}', lastError)}</div>
          )}

          {onReject && (
            <>
              <label className={s.reasonLabel} htmlFor={`why-${sub.oid}`}>
                {tr('Буцаах шалтгаан (буцаахад заавал)')}
              </label>
              <textarea
                id={`why-${sub.oid}`}
                className={s.field}
                rows={2}
                value={reason}
                maxLength={REASON_MAX}
                onChange={(e) => onReason(e.target.value)}
                disabled={busy}
              />
            </>
          )}

          {(() => {
            const why: string[] = [];
            if (busy) why.push(tr('Өөр үйлдэл хийгдэж байна — дуусахыг хүлээнэ үү.'));
            else {
              if (onApprove && detail?.k !== 'ok' && detail?.k !== 'fail')
                why.push(tr('Агуулга ачаалагдсаны дараа батлах боломжтой.'));
              if (onReject && !reason.trim())
                why.push(tr('Буцаахын тулд дээр шалтгаанаа бичнэ үү.'));
            }
            return why.length ? <div className={s.reasonLabel} role="note">{why.join(' ')}</div> : null;
          })()}

          <div className={s.actions}>
            {onApprove && (
              <button
                type="button"
                className={`${s.btn} ${s.ok}`}
                disabled={busy || detail?.k !== 'ok'}
                title={p
                  ? tr('Батлагдмагц мөрүүд үндсэн хүснэгтэд шууд бичигдэнэ.')
                  : tr('Мөрийг дэлгэж агуулгыг харсны дараа батлана.')}
                onClick={onApprove}
              >
                {tr('Батлах')}
              </button>
            )}
            {onReapply && (
              <button
                type="button"
                className={`${s.btn} ${s.ok}`}
                disabled={busy}
                title={tr('Батлагдсан мөрүүдийг үндсэн хүснэгтэд дахин бичнэ — аль хэдийн байгаа мөр давхардахгүй')}
                onClick={onReapply}
              >
                {tr('Дахин буулгах')}
              </button>
            )}
            {onReturnStuck && (
              <button
                type="button"
                className={`${s.btn} ${s.bad}`}
                disabled={busy}
                title={tr('Илгээлтийг шалтгаантай нь нэмэгчид буцаана — тэр засаад дахин илгээнэ')}
                onClick={onReturnStuck}
              >
                {tr('Нэмэгчид буцаах')}
              </button>
            )}
            {onWithdraw && (
              <button
                type="button"
                className={`${s.btn} ${s.bad}`}
                disabled={busy}
                title={tr('Хүлээгдэж буй илгээлтээ буцааж авна — батлагч шийдвэрлэхээ болино')}
                onClick={onWithdraw}
              >
                {tr('Илгээлтээ татах')}
              </button>
            )}
            {onReject && (
              <button
                type="button"
                className={`${s.btn} ${s.bad}`}
                disabled={busy || !reason.trim()}
                title={reason.trim() ? undefined : tr('Буцаах шалтгааныг бичнэ үү.')}
                onClick={onReject}
              >
                {tr('Буцаах')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
