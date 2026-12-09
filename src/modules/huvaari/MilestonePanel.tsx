'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { useFocusTrap } from '@/lib/useFocusTrap';
import type { Pkg } from '@/modules/sheet/bagts.pkg';
import { dayToMs, msToDay } from '@/modules/sheet/bagtsSheet';
import { canMilestone } from '@/lib/milestoneAcl';
import {
  msDelay, msForecast, msInputOf, msJoint, msStale, msState, msLagOf, MS_LAG_MAX, MS_NAME_MAX,
  type MsRec, type MsState, type MsType,
} from '@/lib/milestone';
import {
  loadMsView, pairOf, pkgNow, refreshMilestones, saveMilestone, workNow,
  type MsKind, type MsRow, type MsView,
} from '@/lib/milestoneStore';
import type { NodeId } from '@/lib/workDeps';
import { DateField } from './DateField';
import h from '../huvaari.module.css';
import m from './milestone.module.css';

/**
 * «MILESTONE» ХЭСЭГ — БАГЦЫН ТҮВШИНД (2026-12-08, хэрэглэгч). «Хуваарь»-д сонгосон багцын хуудасны milestone-уудыг
 * жагсааж, нэмж, засаж, устгана. Автоматаар үүсэхгүй — аль ажил дээр тавихыг хүн сонгоно. Хоёр төрөл: ажлын (багц
 * доторх) ба багцын (холбоотой өөр багцын ажилд мөн хадгалж болно). Нэр, хяналтын огноо, төрөл (FS / SS), хоногийг хүн
 * бичнэ; таамаг огноо ба хоцролтыг систем бодож өгөгдөлд бичнэ. Засах эрх: тэр багцын төлөвлөлтийн инженер,
 * төлөвлөлтийн ахлах инженер (`milestoneAcl`); бусад нь зөвхөн харна.
 *
 * UI / UX (2026-12-08, 2-р шат): төлөвийг өнгөнөөс гадна ТЭМДЭГ + үгээр (▲ хоцорно · ▼ эрт · ● хугацаандаа · ○ тодорхойгүй);
 * дээр нь тоон тойм; жагсаалт хоцорч буйгаас эхэлнэ; оруулах талбар жагсаалтын ДЭЭР нээгдэж, хадгалахаас өмнө таамаг
 * огноо, хоцролтыг урьдчилан харуулна; устгахад мөрөн дотор баталгаа асууна (хөтчийн цонхгүй).
 */

type Form = {
  kind: MsKind;
  rowId: NodeId | '';
  /** Засаж буй (байгаа) milestone уу */
  edit: boolean;
  name: string;
  ctl: string;
  type: MsType;
  lag: string;
  peers: NodeId[];
};

const rowLabel = (r: Pick<MsRow, 'no' | 'work'>): string => [r.no, r.work].filter(Boolean).join(' · ') || '—';

/** Хоцролтын бичвэр — хэмжигдээгүйг шалтгаантай нь (0 гэж худал харуулахгүй) */
export function delayText(rec: Pick<MsRec, 'ctl' | 'date' | 'delay'>): string {
  if (rec.delay == null) {
    if (rec.date == null) return tr('ажилд огноо төлөвлөөгүй');
    if (rec.ctl == null) return tr('хяналтын огноогүй');
    return '—';
  }
  if (rec.delay > 0) return tr('{0} хоног хоцорно', String(rec.delay));
  if (rec.delay < 0) return tr('{0} хоног эрт', String(-rec.delay));
  return tr('хугацаандаа');
}

/** Төлөвийн тэмдэг — өнгө ялгадаггүй хүнд ч ялгарна */
export const MS_ICON: Record<MsState, string> = { late: '▲', early: '▼', ontime: '●', unknown: '○' };

const typeText = (rec: Pick<MsRec, 'type' | 'lag'>): string => {
  const t = rec.type === 'SS' ? tr('ажил эхлэхэд') : tr('ажил дуусахад');
  return rec.lag ? `${t} + ${tr('{0} хоног', String(rec.lag))}` : t;
};

/** Хоцорч буй нь эхэнд (их хоцролтоос), дараа нь таамаг огноогоор */
const byUrgency = (pick: (r: MsRow) => MsRec | null) => (a: MsRow, b: MsRow): number => {
  const x = pick(a)!, y = pick(b)!;
  const late = (v: MsRec) => ((v.delay ?? 0) > 0 ? v.delay! : 0);
  const at = (v: MsRec) => v.date ?? v.ctl ?? Number.POSITIVE_INFINITY;
  return late(y) - late(x) || at(x) - at(y) || x.name.localeCompare(y.name);
};

export function MilestonePanel({ pkg, user, onClose, focusOid }: {
  pkg: Pkg; user: string | null | undefined; onClose: () => void;
  /** «Хуваарь»-ийн ◆ тэмдгээс нээсэн мөр — жагсаалтад тодруулна */
  focusOid?: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);
  const canEdit = canMilestone(user, pkg.group);
  const [view, setView] = useState<MsView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [ctlBad, setCtlBad] = useState(false);
  const [q, setQ] = useState('');
  /** Устгах баталгаа хүлээж буй мөр (`төрөл:мөр`) */
  const [delAsk, setDelAsk] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const formRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (refresh: boolean) => {
    setErr(null);
    try {
      let v = await loadMsView(pkg, true);
      if (refresh && canEdit) {
        /* Хуваарь өөрчлөгдсөн бол хадгалсан таамаг огноо, хоцролтыг дахин бодож бичнэ */
        const stale = v.sheet.rows.some((r) => {
          if (r.ms) { const n = workNow(r); if (msStale(r.ms, n.date, n.delay)) return true; }
          if (r.bms && !v.linkError) { const n = pkgNow(r, pairOf(r, v.peers.get(r.id))); if (msStale(r.bms, n.date, n.delay)) return true; }
          return false;
        });
        if (stale) {
          const res = await refreshMilestones(pkg);
          if (!alive.current) return;
          if (res.errors.length) setNote(tr('Таамаг огноо шинэчлэгдсэнгүй: {0}', res.errors.join('; ')));
          else if (res.changed) setNote(tr('Хуваарь өөрчлөгдсөн тул {0} мөрийн таамаг огноо, хоцролт шинэчлэгдлээ.', String(res.changed)));
          v = await loadMsView(pkg, true);
        }
      }
      if (alive.current) setView(v);
    } catch (e) {
      if (alive.current) setErr(String((e as Error)?.message ?? e));
    }
  }, [pkg, canEdit]);
  useEffect(() => { setView(null); setForm(null); setNote(null); setDelAsk(null); void load(true); }, [load]);

  const rows = useMemo(() => view?.sheet.rows ?? [], [view]);
  const workList = useMemo(() => rows.filter((r) => r.ms).sort(byUrgency((r) => r.ms)), [rows]);
  const pkgList = useMemo(() => rows.filter((r) => r.bms).sort(byUrgency((r) => r.bms)), [rows]);
  const picked = form ? rows.find((r) => r.id === form.rowId) ?? null : null;
  const linked = useMemo(() => (picked && view ? view.peers.get(picked.id) ?? [] : []), [picked, view]);

  /** Тоон тойм — хадгалсан утгаар */
  const sum = useMemo(() => {
    const out: Record<MsState, number> = { late: 0, early: 0, ontime: 0, unknown: 0 };
    for (const r of rows) for (const x of [r.ms, r.bms]) if (x) out[msState(x.delay)] += 1;
    return out;
  }, [rows]);

  const open = (kind: MsKind, r?: MsRow) => {
    setFormErr(null);
    setNote(null);
    setDelAsk(null);
    setQ('');
    const rec = r ? (kind === 'work' ? r.ms : r.bms) : null;
    const inp = rec ? msInputOf(rec) : null;
    setForm({
      kind, rowId: r?.id ?? '', edit: !!rec,
      name: inp?.name ?? '', ctl: msToDay(inp?.control ?? null), type: inp?.type ?? 'FS', lag: String(inp?.lag ?? 0),
      peers: r && kind === 'pkg' && view ? pairOf(r, view.peers.get(r.id)).map((p) => p.id) : [],
    });
    /* Талбар жагсаалтын дээр нээгдэнэ — харагдах хэсэгт авчирч, эхний бөглөх талбарт анхаарал тавина */
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: 'nearest' });
      (r ? nameRef.current : searchRef.current)?.focus();
    });
  };

  /** Ажил сонгоход — тэр ажилд энэ төрлийн milestone байвал утгыг нь дүүргэж ЗАСНА */
  const pickRow = (id: NodeId) => {
    if (!form) return;
    const r = rows.find((x) => x.id === id);
    const rec = r ? (form.kind === 'work' ? r.ms : r.bms) : null;
    if (r && rec) { open(form.kind, r); return; }
    setForm({ ...form, rowId: id, edit: false, peers: [] });
  };

  const run = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, okMsg: string) => {
    setBusy(true);
    setFormErr(null);
    setNote(null);
    try {
      const res = await fn();
      if (!alive.current) return;
      if (!res.ok) setFormErr(res.error); else { setForm(null); setDelAsk(null); }
      await load(false);
      if (alive.current && res.ok) setNote(okMsg);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const lagN = form ? msLagOf(form.lag) : null;
  /** УРЬДЧИЛСАН ТООЦОО — хадгалахаас өмнө таамаг огноо, хоцролт (хадгалах тооцоотой нэг томьёо) */
  const preview = useMemo(() => {
    if (!form || !picked || lagN == null) return null;
    const own = msForecast(picked.start, picked.end, form.type, lagN);
    const sel = form.kind === 'pkg' ? linked.filter((p) => form.peers.includes(p.id)) : [];
    const date = msJoint([own, ...sel.map((p) => msForecast(p.row.start, p.row.end, form.type, lagN))]);
    const ctl = form.ctl && !ctlBad ? dayToMs(form.ctl) : null;
    return { date, ctl, delay: msDelay(date, ctl) };
  }, [form, picked, lagN, linked, ctlBad]);

  const submit = () => {
    if (!form || busy) return;
    if (!form.rowId) { setFormErr(tr('Ажлаа сонгоно уу.')); return; }
    if (!form.name.trim()) { setFormErr(tr('Milestone-ийн нэр хоосон байна.')); nameRef.current?.focus(); return; }
    if (ctlBad) { setFormErr(tr('Хяналтын огноо буруу — жишээ: 2026-10-04')); return; }
    if (lagN == null) { setFormErr(tr('Хоног нь 0-ээс {0} хүртэлх бүхэл тоо байна.', String(MS_LAG_MAX))); return; }
    const inp = { name: form.name.trim(), control: form.ctl ? dayToMs(form.ctl) : null, type: form.type, lag: lagN };
    void run(
      () => saveMilestone(pkg, form.rowId as NodeId, form.kind, inp, form.kind === 'pkg' ? form.peers : []),
      tr('«{0}» хадгалагдлаа.', inp.name),
    );
  };

  const remove = (kind: MsKind, r: MsRow) => {
    const rec = kind === 'work' ? r.ms : r.bms;
    if (!rec) return;
    void run(() => saveMilestone(pkg, r.id, kind, null), tr('«{0}» устгагдлаа.', rec.name));
  };

  const matched = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => rowLabel(r).toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const SHOW = 300;
  const filtered = matched.slice(0, SHOW);

  const status = (rec: Pick<MsRec, 'ctl' | 'date' | 'delay'>) => {
    const st = msState(rec.delay);
    return (
      <span className={`${m.chip} ${m[st]}`}>
        <span aria-hidden="true">{MS_ICON[st]}</span> {delayText(rec)}
      </span>
    );
  };

  const table = (kind: MsKind, list: MsRow[]) => (
    <div className={m.scroll}>
      <table className={m.t}>
        <thead>
          <tr>
            <th>{tr('Milestone')}</th>
            <th>{tr('Ажил')}</th>
            <th>{tr('Хэзээ')}</th>
            <th>{tr('Хяналтын огноо')}</th>
            <th>{tr('Таамаг огноо')}</th>
            <th>{tr('Хоцролт')}</th>
            {kind === 'pkg' && <th>{tr('Хамт хадгалсан багц')}</th>}
            {canEdit && <th aria-label={tr('Үйлдэл')} />}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const rec = (kind === 'work' ? r.ms : r.bms)!;
            const pair = kind === 'pkg' && view ? pairOf(r, view.peers.get(r.id)) : [];
            const now = kind === 'work' ? workNow(r) : pkgNow(r, pair);
            const stale = !(kind === 'pkg' && view?.linkError) && msStale(rec, now.date, now.delay);
            const key = `${kind}:${r.id}`;
            const asking = delAsk === key;
            const editing = !!form && form.edit && form.kind === kind && form.rowId === r.id;
            return (
              <tr key={r.id} className={`${focusOid === r.oid ? m.focus : ''}${editing ? ` ${m.editing}` : ''}`}>
                <td className={m.name}>{rec.name}</td>
                <td className={m.work}>{rowLabel(r)}</td>
                <td className={m.nowrap}>{typeText(rec)}</td>
                <td className={m.nowrap}>{msToDay(rec.ctl) || '—'}</td>
                <td className={m.nowrap}>
                  {msToDay(rec.date) || '—'}
                  {stale && <span className={m.tag} title={tr('Хуваарь өөрчлөгдсөн — хадгалсан таамаг огноо хуучирсан. Төлөвлөлтийн инженер энэ хэсгийг нээхэд шинэчлэгдэнэ.')}>{tr('хуучирсан')}</span>}
                </td>
                <td className={m.nowrap}>{status(rec)}</td>
                {kind === 'pkg' && (
                  <td className={m.work}>{pair.length ? pair.map((p) => `${p.pkg.label}: ${rowLabel(p.row)}`).join('; ') : tr('зөвхөн энэ багц')}</td>
                )}
                {canEdit && (
                  <td>
                    {asking ? (
                      <span className={m.acts} role="group" aria-label={tr('«{0}» milestone-ийг устгах уу?', rec.name)}>
                        <span className={m.ask}>{tr('Устгах уу?')}</span>
                        <button type="button" className={`${m.mini} ${m.danger}`} disabled={busy} onClick={() => remove(kind, r)}>{busy ? tr('Устгаж байна…') : tr('Тийм')}</button>
                        <button type="button" className={m.mini} disabled={busy} onClick={() => setDelAsk(null)}>{tr('Үгүй')}</button>
                      </span>
                    ) : (
                      <span className={m.acts}>
                        <button type="button" className={m.mini} disabled={busy} onClick={() => open(kind, r)}>{tr('Засах')}</button>
                        <button type="button" className={m.mini} disabled={busy} onClick={() => setDelAsk(key)}>{tr('Устгах')}</button>
                      </span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const colsOk = form && view ? (form.kind === 'work' ? view.sheet.cols.work : view.sheet.cols.pkg) : true;
  const total = workList.length + pkgList.length;
  const downOnBack = useRef(false);
  return (
    <div className={h.mdBack} role="presentation"
      onPointerDown={(e) => { downOnBack.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        const ok = downOnBack.current && e.target === e.currentTarget;
        downOnBack.current = false;
        /* Бөглөж буй талбартай үед гадна дарахад хаагдахгүй — бичсэн зүйл алдагдахгүй */
        if (ok && !busy && !form) onClose();
      }}>
      <div ref={ref} className={`${h.md} ${m.wide}`} role="dialog" aria-modal="true" aria-label={tr('Milestone')}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || busy) return;
          e.preventDefault(); e.stopPropagation();
          /* Esc: эхлээд устгах асуулт, дараа нь талбар, эцэст нь цонх */
          if (delAsk) setDelAsk(null); else if (form) { setForm(null); setFormErr(null); } else onClose();
        }}>
        <header className={h.mdHead}>
          <b className={h.mdWork}>{tr('Milestone')} — {pkg.label}</b>
          <button type="button" className={h.mdX} onClick={onClose} disabled={busy} aria-label={tr('Хаах')}>×</button>
        </header>

        {err && (
          <p className={m.err} role="alert">
            {tr('Milestone уншигдсангүй: {0}', err)}{' '}
            <button type="button" className={m.mini} onClick={() => void load(true)}>{tr('Дахин оролдох')}</button>
          </p>
        )}
        {!view && !err && <p className={m.empty} role="status">{tr('Уншиж байна…')}</p>}
        {view?.linkError && <p className={m.err} role="alert">{view.linkError}</p>}

        {view && (
          <div className={m.top}>
            <ul className={m.sum} aria-label={tr('Тойм')}>
              <li><b>{total}</b> {tr('нийт')}</li>
              <li className={m.late}><span aria-hidden="true">{MS_ICON.late}</span> <b>{sum.late}</b> {tr('хоцорч буй')}</li>
              <li className={m.ontime}><span aria-hidden="true">{MS_ICON.ontime}</span> <b>{sum.ontime}</b> {tr('хугацаандаа')}</li>
              <li className={m.early}><span aria-hidden="true">{MS_ICON.early}</span> <b>{sum.early}</b> {tr('эрт')}</li>
              <li className={m.unknown} title={tr('Хяналтын огноо эсвэл ажлын төлөвлөгөөт огноо байхгүй тул хоцролт бодогдоогүй')}>
                <span aria-hidden="true">{MS_ICON.unknown}</span> <b>{sum.unknown}</b> {tr('хоцролт бодогдоогүй')}
              </li>
            </ul>
            {canEdit && !form && (
              <span className={m.adds}>
                <button type="button" className={h.save} disabled={busy} onClick={() => open('work')}>+ {tr('Ажлын milestone')}</button>
                <button type="button" className={h.save} disabled={busy} onClick={() => open('pkg')}>+ {tr('Багцын milestone')}</button>
              </span>
            )}
          </div>
        )}
        {view && !canEdit && (
          <p className={m.note}>{tr('Зөвхөн харах. Milestone-ийг энэ багцын төлөвлөлтийн инженер, төлөвлөлтийн ахлах инженер тавьж, засна.')}</p>
        )}
        {note && <p className={m.ok} role="status">{note}</p>}
        {formErr && !form && <p className={m.err} role="alert">{formErr}</p>}

        {view && canEdit && form && (
          <div ref={formRef} className={m.formBox}
            onKeyDown={(e) => {
              const tag = (e.target as HTMLElement).tagName;
              if (e.key === 'Enter' && tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox' && e.target !== searchRef.current) { e.preventDefault(); submit(); }
            }}>
            <h3 className={m.h}>
              {form.kind === 'work'
                ? (form.edit ? tr('Ажлын milestone засах') : tr('Ажлын milestone нэмэх'))
                : (form.edit ? tr('Багцын milestone засах') : tr('Багцын milestone нэмэх'))}
            </h3>
            {!colsOk && <p className={m.err} role="alert">{tr('Энэ хүснэгтэд milestone-ийн багана дутуу — админ нэмэх хүртэл хадгалах боломжгүй.')}</p>}
            <div className={m.form}>
              <label htmlFor="ms-row">{tr('1. Ажил')}</label>
              <div className={m.col}>
                {form.edit && picked ? <b>{rowLabel(picked)}</b> : (
                  <>
                    <input ref={searchRef} type="text" className={h.select} value={q} placeholder={tr('Ажлын нэр эсвэл дугаараар хайх')}
                      aria-label={tr('Ажил хайх')} onChange={(e) => setQ(e.target.value)} />
                    <select id="ms-row" className={`${h.select} ${m.pick}`} size={6} value={form.rowId}
                      onChange={(e) => pickRow(e.target.value)}>
                      {filtered.map((r) => (
                        <option key={r.id} value={r.id}>
                          {'  '.repeat(Math.min(r.depth, 6))}{rowLabel(r)}
                          {(form.kind === 'work' ? r.ms : r.bms) ? ` — ${tr('milestone-тай')}` : ''}
                        </option>
                      ))}
                    </select>
                    <span className={m.note}>
                      {matched.length === 0
                        ? tr('Тохирох ажил олдсонгүй.')
                        : matched.length > SHOW
                          ? tr('{0} ажлаас эхний {1} харагдаж байна — хайлтаар нарийсгана уу.', String(matched.length), String(SHOW))
                          : tr('{0} ажил', String(matched.length))}
                    </span>
                  </>
                )}
                {picked && (
                  <span className={m.note}>
                    {tr('Төлөвлөгөөт хугацаа: {0} – {1}', msToDay(picked.start) || '—', msToDay(picked.end) || '—')}
                  </span>
                )}
              </div>

              <label htmlFor="ms-name">{tr('2. Нэр')}</label>
              <input id="ms-name" ref={nameRef} type="text" className={h.select} maxLength={MS_NAME_MAX} value={form.name}
                placeholder={tr('Жишээ: Каркас дууссан')} onChange={(e) => setForm({ ...form, name: e.target.value })} />

              <label htmlFor="ms-type">{tr('3. Хэзээ')}</label>
              <div className={m.row}>
                <select id="ms-type" className={h.select} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MsType })}>
                  <option value="FS">{tr('ажил дуусахад (FS)')}</option>
                  <option value="SS">{tr('ажил эхлэхэд (SS)')}</option>
                </select>
                <span>+</span>
                <input type="number" min={0} max={MS_LAG_MAX} step={1} className={`${h.select} ${m.lag}${lagN == null ? ` ${m.bad}` : ''}`} value={form.lag}
                  aria-label={tr('Хоног')} aria-invalid={lagN == null} onChange={(e) => setForm({ ...form, lag: e.target.value })} />
                <span>{tr('хоног')}</span>
              </div>

              <label>{tr('4. Хяналтын огноо')}</label>
              <div className={m.row}>
                <DateField value={form.ctl} label={tr('Хяналтын огноо')} onBad={setCtlBad} onChange={(v) => setForm((f) => (f ? { ...f, ctl: v } : f))} />
                <span className={m.note}>{tr('Milestone болох ёстой өдөр. Хоосон бол хоцролт бодогдохгүй.')}</span>
              </div>

              {form.kind === 'pkg' && (
                <>
                  <label>{tr('5. Хамт хадгалах багц')}</label>
                  <div className={m.checks}>
                    {!picked && <span className={m.note}>{tr('Эхлээд ажлаа сонгоно уу.')}</span>}
                    {picked && !linked.length && (
                      <span className={m.note}>{tr('Энэ ажил өөр багцын ажилтай холбогдоогүй («6 түвшний хуваарь»-ийн багцын хамаарал) — зөвхөн энэ багцад хадгалагдана.')}</span>
                    )}
                    {linked.map((p) => (
                      <label key={p.id}>
                        <input type="checkbox" checked={form.peers.includes(p.id)}
                          onChange={(e) => setForm({ ...form, peers: e.target.checked ? [...form.peers, p.id] : form.peers.filter((x) => x !== p.id) })} />
                        <span>{p.pkg.label}: {rowLabel(p.row)} <span className={m.note}>({msToDay(p.row.start) || '—'} – {msToDay(p.row.end) || '—'})</span></span>
                      </label>
                    ))}
                    {linked.length > 0 && <span className={m.note}>{tr('Сонгосон багцын хүснэгтэд ижил milestone хадгалагдана. Таамаг огноо нь хоёр талын хожуу нь.')}</span>}
                  </div>
                </>
              )}
            </div>

            {/* Урьдчилсан тооцоо — хадгалахаас өмнө үр дүнг харуулна */}
            <p className={m.preview} role="status" aria-live="polite">
              {!picked
                ? tr('Ажлаа сонгоход таамаг огноо энд гарна.')
                : !preview
                  ? tr('Хоног буруу тул таамаг огноо бодогдсонгүй.')
                  : (
                    <>
                      {tr('Таамаг огноо')}: <b>{msToDay(preview.date) || '—'}</b>
                      {' · '}
                      {status({ ctl: preview.ctl, date: preview.date, delay: preview.delay })}
                    </>
                  )}
            </p>
            {formErr && <p className={m.err} role="alert">{formErr}</p>}
            <footer className={h.mdFoot}>
              <span className={h.spacer} />
              <button type="button" className={h.tlZoomB} disabled={busy} onClick={() => { setForm(null); setFormErr(null); }}>{tr('Болих')}</button>
              <button type="button" className={h.save} disabled={busy || !colsOk} onClick={submit}>{busy ? tr('Хадгалж байна…') : tr('Хадгалах')}</button>
            </footer>
          </div>
        )}

        {view && (
          <>
            <h3 className={m.h}>{tr('Ажлын milestone')} ({workList.length})</h3>
            {workList.length ? table('work', workList) : <p className={m.empty}>{tr('Ажлын milestone тавиагүй байна.')}</p>}
            <h3 className={m.h}>{tr('Багцын milestone')} ({pkgList.length})</h3>
            {pkgList.length ? table('pkg', pkgList) : <p className={m.empty}>{tr('Багцын milestone тавиагүй байна.')}</p>}
          </>
        )}

        {!form && (
          <footer className={h.mdFoot}>
            <span className={h.spacer} />
            <button type="button" className={h.discard} disabled={busy} onClick={onClose}>{tr('Хаах')}</button>
          </footer>
        )}
      </div>
    </div>
  );
}
