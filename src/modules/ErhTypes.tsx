'use client';

/**
 * «ЭРХИЙН ТӨРӨЛ» ХУУДАС — 12 төрөл (`TYPE_ORDER`) × ХАРАХ тохиргоо (2026-09-25 · 2026-09-30).
 *
 * Төрөл бүрд юу ХАРАХ-ыг (харагдац · ТЭЗҮ-БОНУ · нүүр цонх · админ самбар)
 * чеклээд «Хадгалах» — загвар `__type__:` мөрөнд бичигдэнэ. Хадгалсны дараа
 * «Хэрэгжүүлэх» нь тэр төрлийн бүх хэрэглэгчид загварыг дахин тараана
 * (`roleTypeApply.applyType`).
 */

import { useEffect, useState } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { askConfirm } from '@/lib/confirm';
import { VIEWS, type Role, type ViewKey } from '@/lib/services';
import { listUsers, remoteReady, roleOf, subscribe } from '@/lib/permissions';
import {
  TYPE_ORDER, isStoredTpl, saveTpl, settingGroups, subscribeTypes, tplOf, tplViewKeys, typeLabel, typesReady,
  unseenViews, roleAccess, type TypeTpl,
  HUVAARI_MARK, HV_ROW, hvScopeOf, planViewDecided, seenWith, tplSeenKeys, withHvScope, type HvScope, type SettingRow,
} from '@/lib/roleTypes';
import { huvaariAclReady, listHuvaariAssigns, subscribeHuvaariAcl } from '@/lib/huvaariAcl';
import { isWorkflowView } from '@/lib/caps';
import { applyTypeBulk, bulkStatus, subscribeBulk } from '@/lib/roleTypeApply';
import { ROLE_STAGE } from '@/lib/services';
import { flowAclReady } from '@/lib/guitsetgelAcl';
import { liveErhSource } from '@/lib/aclOps';
import { typeStageGaps } from '@/lib/erhOverview';
import ua from '@/components/userAdmin.module.css';
import s from './erhTypes.module.css';

type Drafts = Partial<Record<Role, TypeTpl>>;

const sameSeen = (a?: readonly string[], b?: readonly string[]): boolean =>
  (!a || !b) ? a === b : a.length === b.length && a.every((x) => b.includes(x));
const eq = (a: TypeTpl, b: TypeTpl): boolean =>
  a.home === b.home && a.on.length === b.on.length && a.on.every((x) => b.on.includes(x)) && sameSeen(a.seen, b.seen);

/**
 * @param remote — дээд панелийн remote уншилтын төлөв (2026-10-01): уншилт ДУУССАН ч
 *   загвар ирээгүй бол «уншигдаж байна…»-г ҮҮРД биш, алдаа + «Дахин оролдох» харуулна.
 */
export function ErhTypes({ remote, onDirty }: {
  remote?: { busy: boolean; retry: () => void };
  onDirty?: (dirty: boolean) => void;
} = {}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    const a = subscribeTypes(f);
    const b = subscribe(f);
    const c = subscribeBulk(f);
    const d = subscribeHuvaariAcl(f);
    return () => { a(); b(); c(); d(); };
  }, []);

  const [drafts, setDrafts] = useState<Drafts>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const bulk = bulkStatus();
  const busy = saving || !!bulk?.running;

  const groups = settingGroups();
  const allIds = groups.flatMap((g) => g.rows.map((r) => r.id));

  const cur = (r: Role): TypeTpl => drafts[r] ?? tplOf(r);
  const isDirty = (r: Role): boolean => !!drafts[r] && !eq(drafts[r] as TypeTpl, tplOf(r));
  const dirtyRoles = TYPE_ORDER.filter(isDirty);
  const hasDirty = dirtyRoles.length > 0;
  useEffect(() => {
    onDirty?.(hasDirty);
    return () => onDirty?.(false);
  }, [hasDirty, onDirty]);

  /** @param decided админ энэ үйлдлээр шийдсэн хуудсууд — бусад шинэ хуудасны тэмдэг арилахгүй */
  const put = (r: Role, t: TypeTpl, decided: readonly ViewKey[] = []) => {
    setMsg('');
    const next = isStoredTpl(r) ? { ...t, seen: seenWith(t, decided) } : t;
    setDrafts((d) => ({ ...d, [r]: next }));
  };
  /** Хадгалсан загварт тохируулаагүй (хадгалсны дараа нэмэгдсэн) харагдацууд — ноорог тооцно */
  const unseenOf = (r: Role): ViewKey[] => {
    const d = drafts[r];
    return d?.seen ? tplViewKeys().filter((k) => !d.seen?.includes(k)) : unseenViews(r);
  };
  const viewTitle = (k: string): string => VIEWS.find((v) => v.key === k)?.title ?? k;
  const flip = (r: Role, id: string, v: boolean) => {
    const t = cur(r);
    put(r, { ...t, on: v ? [...new Set([...t.on, id])] : t.on.filter((x) => x !== id) }, id.startsWith('view:') ? [id.slice(5) as ViewKey] : []);
  };
  const allowed = (_r: Role, id: string): boolean => id !== 'admin' && !id.startsWith('huvaari:');
  const setHv = (r: Role, v: HvScope) => { const t = cur(r); put(r, { ...t, on: withHvScope(t.on, v) }, [HUVAARI_MARK]); };
  /** «Хуваарь харах» шийдэгдээгүй (энэ тохиргооноос ӨМНӨ хадгалсан) багана — анхдагч утга үйлчилж байна */
  const hvUndecided = (r: Role): boolean => !planViewDecided(cur(r), isStoredTpl(r));
  /** Тэр төрлийн хэдэн хүнд «Хуваарийн эрх»-ийн тэр үүрэг бий (уншигдаагүй бол `null`) */
  const roleHolders = (r: Role, role: 'author' | 'approver'): number | null => {
    if (!huvaariAclReady()) return null;
    const mine = new Set(usersOf(r));
    return listHuvaariAssigns().filter((a) => mine.has(a.user) && a.grants.some((g) => g.role === role)).length;
  };
  /** Нүүр цонхны сонголтын тэмдэг — тэр төрөлд загвараар нээгдэхгүй бол */
  const homeNote = (r: Role, k: ViewKey): string => {
    /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац — түүнд хаалттай хуудас байхгүй */
    if (r === 'super') return '';
    if (k === 'huvaari' && hvScopeOf(cur(r).on) !== 'none') return '';
    if (isWorkflowView(k)) return ` · ${tr('хуваарилалтаар')}`;
    return cur(r).on.includes(`view:${k}`) ? '' : ` · ${tr('хаалттай')}`;
  };

  const usersOf = (r: Role): string[] => listUsers()
    .filter((u) => roleOf(u.username) === r)
    .map((u) => u.username.toLowerCase());
  /**
   * Загварын (урсгалын бус) харагдацаас ДУТУУ харагдацтай хэрэглэгчид — хадгалсан мөрийн `views` загварын дэд олонлог биш.
   */
  const driftOf = (r: Role): number => {
    const tv = roleAccess(r).views;
    if (tv === 'all') return 0;
    const want = tv.filter((v) => !isWorkflowView(v));
    return listUsers().filter((u) => roleOf(u.username) === r && Array.isArray(u.views)
      && want.some((v) => !(u.views as ViewKey[]).includes(v))).length;
  };

  const canSave = remoteReady() && !busy;

  const save = async () => {
    if (!canSave || !dirtyRoles.length) return;
    setSaving(true); setErr(''); setMsg('');
    try {
      const failed: Role[] = [];
      for (const r of dirtyRoles) {
        if (!(await saveTpl(r, cur(r)))) failed.push(r);
      }
      setDrafts((d) => {
        const n = { ...d };
        for (const r of dirtyRoles) if (!failed.includes(r)) delete n[r];
        return n;
      });
      if (failed.length) setErr(tr('Хадгалагдсангүй: {0} — холболтоо шалгаад дахин дарна уу. Таны өөрчлөлт хэвээр байна.', failed.map(typeLabel).join(', ')));
      else setMsg(tr('Хадгалагдлаа. Хэрэглэгчдэд тараахын тулд баганын «Хэрэгжүүлэх»-ийг дарна уу.'));
    } finally {
      setSaving(false);
    }
  };

  const applyAll = async (r: Role) => {
    if (busy) return;
    if (!remoteReady()) { setErr(tr('Эрхийн хүснэгт уншигдсангүй — засвар хаалттай, дахин ачаална уу.')); return; }
    if (!typesReady()) { setErr(tr('Эрхийн төрлийн загвар уншигдаагүй — дахин ачаална уу.')); return; }
    const users = usersOf(r);
    if (!users.length) return;
    if (!(await askConfirm(tr('«{0}» төрлийн {1} хэрэглэгчид загварыг хэрэгжүүлэх үү? Харагдац нь загварынхаар солигдоно; засах эрх хөндөгдөхгүй.', typeLabel(r), String(users.length)), { ok: tr('Хэрэгжүүлэх') }))) return;
    setErr(''); setMsg('');
    if (!(await applyTypeBulk(r, users))) setErr(tr('Өөр хэрэгжүүлэлт явагдаж байна — дуустал хүлээнэ үү.'));
  };

  /* Бөөнөөр хэрэгжүүлэлтийн явц/үр дүн — модулийн төлөвөөс */
  const bulkDone = bulk ? bulk.ok + bulk.errors.length + bulk.skipped.length : 0;
  const bulkMsg = !bulk ? '' : bulk.running
    ? tr('«{0}»: хэрэгжүүлж байна… {1}/{2}', typeLabel(bulk.role), String(bulkDone), String(bulk.total))
    : tr('«{0}»: {1}/{2} хэрэглэгчид хэрэгжлээ.', typeLabel(bulk.role), String(bulk.ok), String(bulk.total));
  const bulkStage = bulk && !bulk.running ? ROLE_STAGE[bulk.role] : undefined;
  const bulkNoStage = bulkStage && flowAclReady()
    ? typeStageGaps(liveErhSource()).filter((g) => g.want === bulkStage && !g.have).map((g) => g.user)
    : [];
  const bulkErr = !bulk ? '' : [
    ...(bulk.skipped.length ? [tr('Хадгалаагүй ноорогтой тул алгассан: {0}', bulk.skipped.join(', '))] : []),
    ...bulk.errors,
    ...(bulkNoStage.length ? [tr('⚠️ «{0}» төрөл урсгалын шат олгодоггүй — шатанд томилогдоогүй: {1}. «Гүйцэтгэлийн урсгалын эрх» хуудсанд томилохгүй бол «Гүйцэтгэл» хуудас нээгдэхгүй, батлах боломжгүй.', typeLabel(bulk.role), bulkNoStage.join(', '))] : []),
  ].join('\n');

  if (!typesReady()) {
    if (remote && !remote.busy) {
      return (
        <div className={ua.addErr} role="alert">
          {tr('Эрхийн төрлийн загвар уншигдсангүй — ArcGIS-ийн эрхийн хүснэгтэд хандаж чадсангүй. Сүлжээ эсвэл нэвтрэлтээ шалгаад дахин оролдоно уу.')}
          {' '}
          <button type="button" className={ua.linkBtn} onClick={remote.retry}>{tr('Дахин оролдох')}</button>
        </div>
      );
    }
    return <div className={ua.capNote}>{tr('Эрхийн хүснэгт уншигдаж байна… Уншигдсаны дараа төрлийн загвар засах боломжтой.')}</div>;
  }

  return (
    <>
      <div className={s.wrap}>
        <table className={s.tbl}>
          <thead>
            <tr>
              <th className={s.corner}>{tr('Тохиргоо')}</th>
              {TYPE_ORDER.map((r, i) => {
                const n = usersOf(r).length;
                return (
                  <th key={r} className={`${s.head} ${isDirty(r) ? s.dirty : ''}`}>
                    <span className={s.headNo}>
                      {r === 'super' ? tr('админ') : String(i + 1)}
                      {isStoredTpl(r) ? '' : ` · ${tr('анхдагч')}`}
                    </span>
                    {typeLabel(r)}
                    {unseenOf(r).length > 0 && (
                      <button
                        type="button"
                        className={s.newBadge}
                        disabled={busy}
                        title={tr('Энэ загварыг хадгалсны дараа нэмэгдсэн хуудас: {0}. Чеклэх, эсвэл энд дарж «тохируулсан» гэж тэмдэглээд «Хадгалах» дарна уу.', unseenOf(r).map(viewTitle).join(', '))}
                        onClick={() => put(r, cur(r), tplSeenKeys())}
                      >
                        {tr('шинэ хуудас — загварт тохируулаагүй')}
                      </button>
                    )}
                    {driftOf(r) > 0 && !isDirty(r) && (
                      <span className={s.newBadge} role="note"
                        title={tr('Эдгээр хэрэглэгчийн хадгалсан эрхэд загварын зарим хуудас алга — «Хэрэгжүүлэх» дарж загварыг хэрэгжүүлнэ.')}>
                        {tr('{0} хэрэглэгч загвараас зөрсөн', String(driftOf(r)))}
                      </span>
                    )}
                    <div className={s.headBtns}>
                      <button type="button" className={s.mini} disabled={busy}
                        aria-label={`${tr('бүгд')} — ${typeLabel(r)}`}
                        /* 2026-11-23 (аудит): энд сонгогддоггүй түлхүүрийг (admin · huvaari:*) «арилгах»-тай адил хэвээр үлдээнэ — Super-ийн admin алга болдог байв */
                        onClick={() => put(r, { ...cur(r), on: [...new Set([...allIds.filter((id) => allowed(r, id)), ...cur(r).on.filter((id) => !allowed(r, id))])] }, tplViewKeys())}>
                        {tr('бүгд')}
                      </button>
                      <button type="button" className={s.mini} disabled={busy}
                        aria-label={`${tr('арилгах')} — ${typeLabel(r)}`}
                        onClick={() => put(r, { ...cur(r), on: cur(r).on.filter((id) => !allowed(r, id)) }, tplViewKeys())}>
                        {tr('арилгах')}
                      </button>
                    </div>
                    <div className={s.headBtns}>
                      <button
                        type="button"
                        className={s.mini}
                        disabled={busy || !n || isDirty(r)}
                        aria-label={`${tr('Хэрэгжүүлэх ({0})', String(n))} — ${typeLabel(r)}`}
                        title={isDirty(r) ? tr('Эхлээд хадгална уу') : tr('Энэ төрлийн бүх хэрэглэгчид загварыг дахин хэрэгжүүлнэ')}
                        onClick={() => { void applyAll(r); }}
                      >
                        {tr('Хэрэгжүүлэх ({0})', String(n))}
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr className={s.sec}><td className={s.secLbl} colSpan={TYPE_ORDER.length + 1}>{tr('Нүүр цонх')}</td></tr>
            <tr>
              <td className={s.lbl}><span className={s.lblText}>{tr('Нэвтрэхэд нээгдэх цонх')}</span></td>
              {TYPE_ORDER.map((r) => (
                <td key={r}>
                  <select id={`tt-home-${r}`} className={s.sel} value={cur(r).home} disabled={busy}
                    aria-label={`${tr('Нэвтрэхэд нээгдэх цонх')} — ${typeLabel(r)}`}
                    onChange={(e) => put(r, { ...cur(r), home: e.target.value as ViewKey })}>
                    {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.title}{homeNote(r, v.key)}</option>)}
                  </select>
                </td>
              ))}
            </tr>
            {groups.map((g) => (
              <Group key={g.title} title={g.title} rows={g.rows} cur={cur} flip={flip} allowed={allowed} busy={busy}
                setHv={setHv} holders={roleHolders}
                isNew={(r, id) => (id === HV_ROW ? hvUndecided(r) : id.startsWith('view:') && unseenOf(r).includes(id.slice(5) as ViewKey))} />
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.bar}>
        <button type="button" className={ua.saveBtn} disabled={!canSave || !dirtyRoles.length} onClick={() => { void save(); }}>
          {dirtyRoles.length ? tr('Хадгалах ({0} төрөл)', String(dirtyRoles.length)) : tr('Хадгалах')}
        </button>
        {dirtyRoles.length > 0 && (
          <button type="button" className={ua.cancelBtn} disabled={busy} onClick={() => setDrafts({})}>
            {tr('Болих')}
          </button>
        )}
        {!remoteReady() && <span className={s.err}>{tr('Эрхийн хүснэгт уншигдсангүй — засвар хаалттай, дахин ачаална уу.')}</span>}
        {msg && <span className={s.ok}>{msg}</span>}
        {bulkMsg && <span className={s.ok} role="status">{bulkMsg}</span>}
      </div>
      {err && <div className={s.err} role="alert">{err}</div>}
      {bulkErr && <div className={s.err} role="alert">{bulkErr}</div>}
    </>
  );
}

function Group({
  title, rows, cur, flip, allowed, busy, isNew, setHv, holders,
}: {
  title: string;
  rows: SettingRow[];
  setHv: (r: Role, v: HvScope) => void;
  holders: (r: Role, role: 'author' | 'approver') => number | null;
  cur: (r: Role) => TypeTpl;
  flip: (r: Role, id: string, v: boolean) => void;
  allowed: (r: Role, id: string) => boolean;
  busy: boolean;
  isNew: (r: Role, id: string) => boolean;
}) {
  return (
    <>
      <tr className={s.sec}><td className={s.secLbl} colSpan={TYPE_ORDER.length + 1}>{title}</td></tr>
      {rows.map((row) => (
        <tr key={row.id}>
          <td className={s.lbl}>
            <span className={s.lblText}>{row.label}</span>
            {TYPE_ORDER.some((r) => isNew(r, row.id)) && (row.select ? (
              <span className={s.newBadge} title={tr('Шар нүдэнд анхдагч утга үйлчилж байна — сонгоод «Хадгалах» дарж батална уу.')}>
                {tr('шинэ тохиргоо — анхдагч утга')}
              </span>
            ) : (
              <span className={s.newBadge} title={tr('Зарим хадгалсан загварт энэ хуудас тохируулагдаагүй — шар нүдэнд чеклэх эсвэл баганын тэмдгийг дарна уу.')}>
                {tr('шинэ хуудас — загварт тохируулаагүй')}
              </span>
            ))}
            {row.hint && <span className={s.lblHint}>{row.hint}</span>}
          </td>
          {TYPE_ORDER.map((r) => (
            <td key={r} className={isNew(r, row.id) ? s.cellNew : undefined}>
              {row.select ? (
                <select id={`tt-${r}-hv`} className={s.sel} value={hvScopeOf(cur(r).on)} disabled={busy}
                  aria-label={`${row.label} — ${typeLabel(r)}`}
                  onChange={(e) => setHv(r, e.target.value as HvScope)}>
                  <option value="all">{tr('Бүх багц')}</option>
                  <option value="own">{tr('Өөрийн багц')}</option>
                  <option value="none">{tr('Үгүй')}</option>
                </select>
              ) : row.info ? (
                (() => {
                  const n = holders(r, row.info);
                  return (
                    <span className={s.info} title={tr('«Хуваарийн эрх»-ээс багцаар оноогдоно')}>
                      <input type="checkbox" className={s.cb} checked={!!n} disabled readOnly
                        aria-label={`${row.label} — ${typeLabel(r)}`} />
                      {n == null ? '…' : n > 0 ? String(n) : ''}
                    </span>
                  );
                })()
              ) : (
              <input
                id={`tt-${r}-${row.id.replace(/[^a-zA-Z0-9]/g, '_')}`}
                type="checkbox"
                className={s.cb}
                checked={cur(r).on.includes(row.id)}
                disabled={busy || !allowed(r, row.id)}
                aria-label={`${row.label} — ${typeLabel(r)}`}
                onChange={(e) => flip(r, row.id, e.target.checked)}
              />
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
