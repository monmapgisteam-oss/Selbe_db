'use client';

/**
 * ХЭРЭГЛЭГЧИЙН КАРТЫН «УРСГАЛТАЙ ХУУДАС» ХЭСЭГ — ЗӨВХӨН ХАРУУЛНА (2026-10-01).
 */

import { t as tr } from '@/lib/i18nCore';
import { VIEWS } from '@/lib/services';
import { STAGE_LABEL } from '@/lib/hyanaltGroup';
import type { Stage } from '@/lib/hyanalt';
import { aclPendingFor, allAclReady, liveErhSource, lockMsg, regrantOp } from '@/lib/aclOps';
import { userErh } from '@/lib/erhOverview';
import { ungrantedCaps, workflowRows, type WfSource } from '@/lib/workflowSources';
import { useAclRunner } from '@/modules/useAclRunner';
import { paneLabel, panesOfView, paneOfSys, type ErhPane } from '@/modules/capText';
import { bagtsText, capLabelShort, roleLabel } from '@/modules/erhLabels';
import s from './userAdmin.module.css';

/** Эх сурвалжийн текст — «Хуваарийн эрх · Зохиогч · Багц 3.1» */
function srcText(x: WfSource): string {
  if (x.sys === 'type') {
    if (x.role === 'zahiral') return [tr('Эрхийн төрөл'), tr('Ерөнхий захирал'), tr('зөвхөн харна')].join(' · ');
    return [tr('Эрхийн төрөл'), x.role === 'all' ? tr('Бүх багц') : tr('Өөрийн багц'),
      x.role === 'all' ? '' : bagtsText(x.bagts), tr('зөвхөн харна')].filter(Boolean).join(' · ');
  }
  const pane = paneLabel(paneOfSys(x.sys, x.cap));
  if (x.sys === 'cap') return `${pane} · ${x.cap ? capLabelShort(x.cap) : x.role} · ${tr('шууд олгосон')}`;
  const role = x.sys === 'flow' ? STAGE_LABEL[x.role as Stage]
    : roleLabel(x.sys, x.role);
  return [pane, role, bagtsText(x.bagts), x.viewOnly ? tr('зөвхөн харна') : ''].filter(Boolean).join(' · ');
}

export function UserWorkflow({ user, onGo }: { user: string; onGo: (pane: ErhPane | 'types') => void }) {
  const { busy, err, run } = useAclRunner();
  const ready = allAclReady();
  const head = (
    <div className={s.topicHead}>
      <span className={s.topicHeadLabel}>{tr('Урсгалтай хуудас')}</span>
      <span className={s.saveHint}>{tr('хуваарилалтаар л нээгдэнэ')}</span>
    </div>
  );
  if (!ready) {
    return (
      <section className={s.cardSec} id="erh-sec-workflow">
        {head}
        <div className={s.capNote}>{lockMsg()}</div>
      </section>
    );
  }

  const e = userErh(liveErhSource(), user);
  const rows = workflowRows(e);
  const pending = aclPendingFor(user);
  /* 2026-12-09 (хэрэглэгч): админ (super) дахин бүх харагдац, бүх эрх, бүх багц — хуваарилалт түүнд үйлчлэхгүй */
  const missing = e.superUser || e.codeSuper || pending ? [] : ungrantedCaps(rows);
  const title = (v: string) => VIEWS.find((x) => x.key === v)?.title ?? v;

  return (
    <section className={s.cardSec} id="erh-sec-workflow">
      {head}
      <div className={s.capNote}>
        {e.superUser
          ? tr('Админ (super) — урсгалтай бүх хуудас нээлттэй, хуваарилалт үйлчлэхгүй.')
          : tr('Эдгээр хуудас унтраалгаар биш, тухайн эрхийн хуудсанд багц/шат олгоход нээгдэж, хасахад хаагдана. Эх сурвалж дээр дарж тэр хуудас руу очно.')}
      </div>
      {missing.length > 0 && (
        <div className={s.capErr} role="alert">
          {tr('Хуваарилалт бий атлаа эрх олгогдоогүй (бичилт унасан): {0}.', missing.map((c) => capLabelShort(c)).join(', '))}
          {' '}
          <button type="button" className={s.linkBtn} disabled={busy}
            onClick={() => { void run(regrantOp(user, missing)); }}>
            {busy ? tr('Олгож байна…') : tr('Дахин олгох')}
          </button>
        </div>
      )}
      {e.unknownBagts.length > 0 && (
        <div className={s.capErr} role="alert">
          {tr('Танигдаагүй багц ({0}) — ямар ч багц нээгдэхгүй; тухайн эрхийн хуудсанд багцыг дахин сонгоно уу.', e.unknownBagts.join(', '))}
        </div>
      )}
      {err && <div className={s.capErr} role="alert">{err}</div>}
      <div className={s.wfList}>
        {rows.map((r) => (
          <div key={r.view} className={s.wfRow}>
            <span className={s.wfName}>
              {title(r.view)}
              <span className={`${s.wfState} ${r.open ? s.wfOpen : ''}`}>{r.open ? tr('нээлттэй') : tr('хаалттай')}</span>
            </span>
            <span className={s.wfSrcs}>
              {r.sources.map((x, i) => {
                const bad = !x.granted && !e.superUser && !e.codeSuper && !pending;
                return (
                  <button
                    key={`${x.sys}|${x.role}|${i}`}
                    type="button"
                    className={`${s.wfSrc} ${bad ? s.wfSrcBad : ''}`}
                    title={bad
                      ? tr('Хуваарилалт бий атлаа эрх олгогдоогүй — «Дахин олгох» дарна уу. Дарвал тэр хуудас руу очно.')
                      : tr('Тэр хуудас руу очих')}
                    onClick={() => onGo(x.sys === 'type' ? 'types' : paneOfSys(x.sys, x.cap))}
                  >
                    {srcText(x)}{bad ? ` · ${tr('эрх олгогдоогүй')}` : ''}
                  </button>
                );
              })}
              {!r.sources.length && (
                <>
                  <span className={s.wfNone}>{tr('хуваарилалтгүй')}</span>
                  {panesOfView(r.view).map((p) => (
                    <button key={p} type="button" className={s.wfSrc} onClick={() => onGo(p)}
                      title={tr('Энэ хуудсанд багц/шат олгоход нээгдэнэ')}>
                      {paneLabel(p)} →
                    </button>
                  ))}
                </>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
