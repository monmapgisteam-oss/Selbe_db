'use client';

/**
 * ТӨСЛИЙН ҮЙЛ АЖИЛЛАГААНЫ СХЕМ.
 *
 *   «Ерөнхий»     — `schem.ts`-ийн 15 карт. Төслийн мөчлөг — цэсний нэрээр, амьд тоогоор.
 *   «Дэлгэрэнгүй» — `schemFine.ts`-ийн 33 карт. АЖИЛЛАГАА БҮР өөрийн хайрцагтай:
 *                   ТЭЗҮ · зураг төсөл · зөвшөөрлийн төлөв · сонгон · газар · хуваарь ·
 *                   нэмэлт ажил · материал · блок · хяналтын 7 шат · төлбөрийн акт · ашиглалт …
 *   Үе шатны хувь (төлөвлөгөөт · гүйцэтгэл) «Төсөл төлөвлөгөө биелэлт»-ээс (`schemPlan.ts`, 2026-11-23).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t as tr, getDictEpoch, getLocaleGeneration } from '@/lib/i18nCore';
import { Data } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useAsync } from '@/lib/useAsync';
import { num, pct, mnt } from '@/lib/format';
import { bagtsKey, type LayerDef, type ViewKey } from '@/lib/services';
import { qtyText } from '@/lib/totals';
import { readParam, writeParams } from '@/lib/urlState';
import { STAGE_LABEL } from '@/lib/hyanaltGroup';
import {
  NODES, NODE_BY_ID, EDGES, GEO, PROJECT_WIDE, buildSchem, edgeLabelAt, edgePath, layoutOf, pkgRow,
  stageRail, topoOrder,
  type Box, type EdgeKind, type Geo, type Health, type Metric, type SchemId,
  type SchemSources, type SchemState,
} from '@/lib/schem';
import {
  FINE_NODES, FINE_EDGES, FINE_BY_ID, GEO_FINE, fineOrder,
} from '@/lib/schemFine';
import {
  alertsByCard, cardStat, nodeDetail, worstTone,
  type CardStat, type Cell, type Issue,
} from '@/lib/schemDetail';
import { loadSchemSources } from '@/lib/schemData';
import { Segmented } from '@/components/Switch';
import c from './schem.module.css';

/* ══════════════════ Туслах ══════════════════ */

/**
 * ДАГАЛДАХ ТООЦООНЫ КЭШ — `src` × багц × нарийвчлал × хэл.
 */
type Derived = {
  state: ReturnType<typeof buildSchem> | null;
  rail: ReturnType<typeof stageRail>;
  alerts: Map<string, Issue[]>;
  alertN: number;
  stats: Map<string, CardStat>;
};
const DERIVED = new WeakMap<SchemSources, Map<string, Derived>>();

function derivedOf(src: SchemSources, pkg: string | null, fine: boolean): Derived {
  let per = DERIVED.get(src);
  if (!per) { per = new Map(); DERIVED.set(src, per); }
  const key = `${pkg ?? ''}|${fine ? 1 : 0}|${getLocaleGeneration()}|${getDictEpoch()}`;
  const hit = per.get(key);
  if (hit) return hit;
  const state = fine ? null : buildSchem(src, pkg);
  const rail = stageRail(src, pkg);
  const alerts = alertsByCard(src, pkg, fine);
  const alertN = [...alerts.values()].reduce((a, l) => a + l.length, 0);
  const stats = new Map<string, CardStat>();
  if (fine) {
    for (const n of FINE_NODES) {
      const s = cardStat(src, pkg, n.id);
      if (s) stats.set(n.id, s);
    }
  }
  const out: Derived = { state, rail, alerts, alertN, stats };
  per.set(key, out);
  return out;
}

/**
 * Төлөвийн ҮГ — өнгө ганцаараа хангалтгүй (өнгө сохор, хар цагаан хэвлэлт).
 */
const healthText = (h: Health): string => (
  h === 'good' ? tr('Хэвийн')
    : h === 'warn' ? tr('Анхаарах')
      : h === 'bad' ? tr('Эрсдэлтэй')
        : tr('Мэдээлэлгүй')
);
const HEALTH_TAG: Record<Health, string> = {
  good: c.hGood, warn: c.hWarn, bad: c.hBad, none: c.hNone,
};
const HEALTH_BORDER: Record<Health, string> = {
  good: c.bGood, warn: c.bWarn, bad: c.bBad, none: c.bNone,
};
const HEALTH_SWATCH: Record<Health, string> = {
  good: c.legGood, warn: c.legWarn, bad: c.legBad, none: c.legNone,
};

/**
 * `qtyText`-ийн нэгжийн тодорхойлолт — талбай м²-аар (1 га-аас бага бол «N м²»).
 */
const AREA_QTY = { qty: { field: '', unit: 'м²' } } as LayerDef;

/**
 * Метрикийн бичиглэл.
 */
function show(m: Metric): string {
  if (m.value == null) return '—';
  switch (m.kind) {
    case 'pct': return pct(m.value);
    case 'mnt': return mnt(m.value);
    case 'ha': return qtyText(AREA_QTY, m.value * 10_000) ?? '—';
    case 'day': return tr('{0} хоног', num(m.value));
    default: return num(m.value, Number.isInteger(m.value) ? 0 : 2);
  }
}

/**
 * Хүснэгтийн нүд.
 */
function cellText(x: Cell): string {
  if (x.v == null) return '—';
  if (x.kind && typeof x.v === 'number') return show({ label: '', value: x.v, kind: x.kind });
  return String(x.v);
}

/* ══════════════════ Нэг карт ══════════════════ */

/**
 * Зурагдах карт — ХОЁУЛАНГ НЬ (ерөнхий ба нарийн) нэг хэлбэрт оруулсан.
 */
type Card = {
  id: string;
  group: SchemId;
  title: string;
  desc: string;
  icon: string;
  view: ViewKey | null;
  col: number;
  row: number;
};

/**
 * КАРТ ДЭЭР ХАРУУЛАХ АНХААРУУЛГЫН ДЭЭД ТОО.
 */
const CARD_ALERTS = 2;

const CARD_ALERTS_COARSE = 1;

function Node({
  card, st, alerts, stat, box, rail, fine, wide, allowed, selected, onOpen,
}: {
  card: Card;
  /**
   * Энэ картын тоо ТӨСЛИЙН НИЙТ (багцаар задардаггүй) эсэх.
   */
  wide: boolean;
  /**
   * ЭНЭ картад хамаарах анхааруулгууд (`alertsByCard`).
   */
  alerts: Issue[];
  /**
   * КАРТЫН ҮР ДҮН — «энэ ажиллагаа хаана хүрсэн бэ» (`cardStat`).
   */
  stat: CardStat | null;
  /**
   * Амьд төлөв. `null` бол ПРОЦЕССЫН карт — зөвхөн юу хийгддэг нь бичигдэнэ.
   */
  st: SchemState | null;
  /** `null` бол БОСОО жагсаалтын горим — байрлал нь урсгалаар тодорхойлогдоно */
  box: Box | null;
  rail: { stage: string; n: number }[] | null;
  /** Нарийн схемийн карт — жижиг үсэг, нягт зай */
  fine: boolean;
  allowed: boolean;
  selected: boolean;
  onOpen: (cardId: string, g: SchemId) => void;
}) {
  const stacked = box == null;
  const tone = alerts.length ? worstTone(alerts) : null;
  const border = st ? HEALTH_BORDER[st.health]
    : tone ? HEALTH_BORDER[tone]
      : stat ? HEALTH_BORDER[stat.tone] : '';
  const alarm = tone === 'bad' ? c.aBad : tone === 'warn' ? c.aWarn : '';
  const tip = [
    card.desc,
    ...(stat ? [`${stat.label}: ${show(stat)}${stat.why ? ` (${stat.why})` : ''}`] : []),
    ...(wide ? [tr('төслийн нийт')] : []),
    ...alerts.map((a) => `⚠ ${a.text}`),
    tr('Дарж дэлгэрэнгүйг харна'),
  ].join('\n');

  return (
    <button
      type="button"
      className={[
        c.node,
        fine ? c.fineNode : '',
        border,
        alarm,
        wide ? c.wide : '',
        stacked ? c.stackNode : '',
        selected ? c.sel : '',
      ].filter(Boolean).join(' ')}
      style={box ? { left: box.x, top: box.y, width: box.w, minHeight: box.h } : undefined}
      aria-expanded={selected}
      data-schem-card={card.id}
      title={tip}
      onClick={() => onOpen(card.id, card.group)}
    >
      <span className={c.nodeHead}>
        <span className={c.nodeIcon}><Icon name={card.icon} size={fine ? 11 : 13} /></span>
        <span className={c.nodeTitle}>{card.title}</span>
        {alarm && (
          <span className={`${c.aBadge} ${tone === 'bad' ? c.hBad : c.hWarn}`}>
            ⚠ {alerts.length}
          </span>
        )}
      </span>

      {/**
        * КАРТЫН ТОДОРХОЙЛОЛТ — «тайлагнасан блок гэж юу вэ» гэсэн асуулт
        * зурган дээрээс шууд хариулагдана.
        */}
      {fine && <span className={c.nodeDesc}>{card.desc}</span>}

      {/**
        * КАРТЫН ҮР ДҮН (2026-09-02, хэрэглэгч: «карт болгон дээр үр дүнгийн
        * alert харагдана»).
        */}
      {stat && (
        <span className={`${c.stat} ${HEALTH_TAG[stat.tone]}`}>
          <span className={c.statLabel}>{stat.label}</span>
          <span className={`${c.statValue} ${stat.value == null ? c.mNone : ''}`}>
            {show(stat)}
          </span>
        </span>
      )}

      {/* ХЯНАЛТЫН ДОЛООН ЦЭГ (`STAGE_ORDER`) — «Ерөнхий» горимд төлөвийн машиныг ил үлдээнэ. */}
      {st && rail && (
        <span className={c.rail}>
          {rail.map((r, i) => (
            <span key={r.stage} className={`${c.railDot} ${r.n > 0 ? c.railOn : ''}`}
              title={`${STAGE_LABEL[r.stage as keyof typeof STAGE_LABEL]}: ${num(r.n)}`}>
              {i > 0 && <span className={c.railSep}>›</span>}
              <i aria-hidden />
              {num(r.n)}
            </span>
          ))}
        </span>
      )}

      {st && (
      <span className={c.metrics}>
        {st.metrics.map((m) => (
          <span key={m.label} className={c.metric} title={m.why ?? undefined}>
            <span className={c.mLabel}>{m.label}</span>
            <span className={`${c.mValue} ${m.value == null ? c.mNone : ''}`}>{show(m)}</span>
          </span>
        ))}
      </span>
      )}

      {st?.note && <span className={c.note} title={st.note}>{st.note}</span>}

      {/**
        * ПРОЦЕССЫН АНХААРУУЛГА (2026-09-02, хэрэглэгч: «процессын үед ямар
        * alert байгааг харуулна»).
        */}
      {alerts.length > 0 && (
        <span className={c.alerts}>
          {alerts.slice(0, fine ? CARD_ALERTS : CARD_ALERTS_COARSE).map((a, i) => (
            <span key={`${a.tone}-${i}`} className={`${c.alert} ${HEALTH_TAG[a.tone]}`}>
              <i className={c.alertDot} aria-hidden />
              <span className={c.alertText}>{a.text}</span>
            </span>
          ))}
          {alerts.length > (fine ? CARD_ALERTS : CARD_ALERTS_COARSE) && (
            <span className={c.alertMore}>
              {tr('… бас {0} анхааруулга', alerts.length - (fine ? CARD_ALERTS : CARD_ALERTS_COARSE))}
            </span>
          )}
        </span>
      )}

      {(st || wide || (!allowed && card.view)) && (
      <span className={c.tags}>
        {st && <span className={`${c.tag} ${HEALTH_TAG[st.health]}`}>{healthText(st.health)}</span>}
        {wide && <span className={c.tag}>{tr('төслийн нийт')}</span>}
        {!allowed && card.view && <span className={c.tag}>{tr('эрхгүй')}</span>}
      </span>
      )}
    </button>
  );
}

/* ══════════════════ Дэлгэрэнгүй самбар ══════════════════ */

function Panel({
  id, src, pkg, allowed, view, onGo, onClose,
}: {
  id: SchemId;
  src: SchemSources;
  pkg: string;
  allowed: boolean;
  /** 2026-12-09 (10-2): дарсан КАРТЫН харагдац — картын «эрхгүй» тэмдэгтэй нэг (алга бол бүлгийнх) */
  view: ViewKey | null;
  onGo: (v: ViewKey) => void;
  onClose: () => void;
}) {
  const n = NODE_BY_ID[id];
  const d = useMemo(() => nodeDetail(src, id, pkg || null), [src, id, pkg]);
  const wide = PROJECT_WIDE.has(id);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { headRef.current?.focus(); }, []);

  return (
    <aside className={c.panel} role="complementary" aria-label={n.title}>
      <div className={c.panelHead}>
        <span className={c.nodeIcon}><Icon name={n.icon} size={14} /></span>
        <h3 ref={headRef} tabIndex={-1} className={c.panelTitle}>{n.title}</h3>
        <span className={c.spacer} />
        <button type="button" className={c.xBtn} onClick={onClose}
          title={tr('Хаах')} aria-label={tr('Хаах')}>✕</button>
      </div>

      <p className={c.panelDesc}>{n.desc}</p>
      <p className={c.panelScope}>
        {!pkg ? tr('Төслийн нийт')
          : wide ? `${tr('Төслийн нийт')} · ${tr('багцаар задардаггүй')}` : pkg}
      </p>

      {d.sources.length > 0 && (
        <div className={c.pSrc}>
          {d.sources.map((s) => (
            <span key={s.name} className={`${c.srcTag} ${s.ok ? c.srcOk : c.srcBad}`}>
              {s.ok ? `${s.name} ✓` : `${s.name} — ${tr('татагдсангүй')}`}
            </span>
          ))}
        </div>
      )}

      <section className={c.pSec}>
        <h4 className={c.pSecTitle}>{tr('Үзүүлэлт')}</h4>
        <div className={c.pMetrics}>
          {d.metrics.map((m) => (
            <div key={m.label} className={c.pMetric} title={m.why ?? undefined}>
              <span className={c.mLabel}>{m.label}</span>
              <span className={`${c.mValue} ${m.value == null ? c.mNone : ''}`}>{show(m)}</span>
            </div>
          ))}
        </div>
      </section>

      {d.tables.map((t) => (
        <section key={t.title} className={c.pSec}>
          <h4 className={c.pSecTitle}>{t.title}</h4>
          {t.rows.length === 0 ? (
            <p className={c.pEmpty}>{tr('Мөр алга')}</p>
          ) : (
            <div className={c.pTableWrap}>
              <table className={c.pTable}>
                <thead>
                  <tr>{t.cols.map((col) => <th key={col}>{col}</th>)}</tr>
                </thead>
                <tbody>
                  {t.rows.map((r, i) => (
                    <tr key={`${t.title}-${i}`}>
                      {r.map((x, k) => (
                        <td key={`${t.cols[k] ?? k}`} className={x.v == null ? c.mNone : undefined}>
                          {cellText(x)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      {d.issues.length > 0 && (
        <section className={c.pSec}>
          <h4 className={c.pSecTitle}>{tr('Анхаарах')}</h4>
          <ul className={c.pIssues}>
            {d.issues.map((is, i) => (
              <li key={`${is.tone}-${i}`} className={`${c.pIssue} ${HEALTH_TAG[is.tone]}`}>
                {is.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view && (
        <button type="button" className={c.goBtn} disabled={!allowed}
          onClick={() => onGo(view)}>
          {allowed ? tr('Харагдац руу очих') : tr('Энэ харагдац танд нээлттэй биш')}
        </button>
      )}
    </aside>
  );
}

/* ══════════════════ Зураг ══════════════════ */

type Wire = { from: string; to: string; kind: EdgeKind; label?: string };

function Diagram({
  cards, state, alerts, stats, edges, geo, rail, fine, pkgOn, allowed, openCard, onOpen,
}: {
  cards: Card[];
  /** `null` бол процессын зураг — картууд тоогүй */
  state: Record<string, SchemState> | null;
  /** Картын id → түүнд хамаарах анхааруулгууд (`alertsByCard`) */
  alerts: Map<string, Issue[]>;
  /** Картын id → үр дүн (`cardStat`). Ерөнхий схемд ХООСОН — тэнд метрик бий. */
  stats: Map<string, CardStat>;
  edges: readonly Wire[];
  geo: Geo;
  rail: { stage: string; n: number }[] | null;
  fine: boolean;
  /** Багц сонгогдсон эсэх — нарийн картын «төслийн нийт» тэмдэг зөвхөн тэр үед */
  pkgOn: boolean;
  allowed: (v: ViewKey | null) => boolean;
  /** Сонгогдсон КАРТЫН id — самбар нээсэн карт */
  openCard: string | null;
  onOpen: (cardId: string, g: SchemId) => void;
}) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const [k, setK] = useState(1);
  const [stacked, setStacked] = useState(false);

  const L = useMemo(() => layoutOf(cards, geo), [cards, geo]);

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 16;
      const h = el.clientHeight - 16;
      /* 2026-12-07 (UI/UX №4): өндөрт багтаах гэж жижгэрүүлэхгүй — өргөн хүрэлцвэл 100%-иас доош буулгахгүй, илүү гарсан
         өндрийг босоо гүйлгэнэ (урьд нь өргөн, өндрийн БАГААР шахаж, картын бичвэр уншигдахгүй жижиг болдог байв). */
      const kw = w / L.w;
      const raw = Math.max(Math.min(kw, h / L.h), Math.min(kw, 1));
      setStacked(el.clientWidth < 760 || raw < 0.62);
      /* Доод хязгаар 0.9 — бичвэр уншигдах хэмжээнээс доош жижгэрэхгүй; багтахгүй бол хэвтээ, босоо гүйлгэнэ */
      setK(Math.min(1.9, Math.max(0.9, raw)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [L.w, L.h]);

  /**
   * Дэлгэц уншигчид зориулсан урсгалын өгүүлбэр.
   */
  const byId = useMemo(
    () => Object.fromEntries(cards.map((x) => [x.id, x])) as Record<string, Card>,
    [cards],
  );
  const prose = useMemo(
    () => edges.filter((e) => e.kind !== 'back')
      .map((e) => `${byId[e.from].title} → ${byId[e.to].title}`)
      .join('; '),
    [edges, byId],
  );

  const nodeOf = (card: Card, box: Box | null) => {
    const st = state ? state[card.id] ?? null : null;
    const wide = st ? !!st.projectWide : pkgOn && PROJECT_WIDE.has(card.group);
    return (
      <Node key={card.id} card={card} st={st}
        alerts={alerts.get(card.id) ?? []} stat={stats.get(card.id) ?? null}
        box={box} fine={fine} wide={wide}
        rail={!fine && card.id === 'hyanalt' ? rail : null}
        allowed={allowed(card.view)} selected={openCard === card.id} onOpen={onOpen} />
    );
  };

  if (stacked) {
    return (
      <div className={c.canvas} ref={wrap}>
        <div className={c.stack}>
          {cards.map((card, i) => (
            <div key={card.id}>
              {i > 0 && <div className={c.stackArrow} aria-hidden>↓</div>}
              {nodeOf(card, null)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={c.canvas} ref={wrap}>
      <p className={c.sr}>{tr('Урсгал')}: {prose}</p>
      <div className={c.stageBox} style={{ width: L.w * k, height: L.h * k }}>
      <div className={c.stage} style={{ width: L.w, height: L.h, transform: `scale(${k})` }}>
        <svg className={c.edges} width={L.w} height={L.h} viewBox={`0 0 ${L.w} ${L.h}`} aria-hidden="true">
          <defs>
            <marker id="schem-a" markerWidth="7" markerHeight="7" refX="6" refY="3.5"
              orient="auto" markerUnits="strokeWidth">
              <path d="M0 0 L7 3.5 L0 7 z" fill="var(--line-strong)" />
            </marker>
            <marker id="schem-b" markerWidth="7" markerHeight="7" refX="6" refY="3.5"
              orient="auto" markerUnits="strokeWidth">
              <path d="M0 0 L7 3.5 L0 7 z" fill="var(--bad)" />
            </marker>
          </defs>
          {edges.map((e) => {
            const d = edgePath(L.box[e.from], L.box[e.to], e.kind);
            const cls = e.kind === 'back' ? c.edgeBack : e.kind === 'feed' ? c.edgeFeed : c.edgeMain;
            const at = e.label ? edgeLabelAt(L.box[e.from], L.box[e.to], e.kind) : null;
            return (
              <g key={`${e.from}-${e.to}-${e.kind}`}>
                <path d={d} className={cls}
                  markerEnd={`url(#${e.kind === 'back' ? 'schem-b' : 'schem-a'})`} />
                {at && (
                  <text className={c.edgeLab} x={at.x} y={at.y} style={{ textAnchor: at.anchor }}>
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {cards.map((card) => nodeOf(card, L.box[card.id]))}
      </div>
      </div>
    </div>
  );
}

/* ══════════════════ Үндсэн харагдац ══════════════════ */

/** «Ерөнхий» схемийн картууд — топологийн дараалалтай */
const COARSE_CARDS: Card[] = topoOrder().map((id) => {
  const n = NODE_BY_ID[id];
  return { id, group: id, get title() { return n.title; }, get desc() { return n.desc; }, icon: n.icon, view: n.view, col: n.col, row: n.row };
});
/** «Дэлгэрэнгүй» схемийн картууд */
const FINE_CARDS: Card[] = fineOrder().map((id) => {
  const n = FINE_BY_ID[id];
  return { id, group: n.group, get title() { return n.title; }, get desc() { return n.desc; }, icon: n.icon, view: n.view, col: n.col, row: n.row };
});

if (COARSE_CARDS.length !== NODES.length || FINE_CARDS.length !== FINE_NODES.length) {
  throw new Error('[selbe] схемийн топологи бүрэн биш — карт мөчлөгт орсон байж магадгүй');
}

export function Schem({
  setView, navScope = 'all',
}: {
  setView: (v: ViewKey) => void;
  /** Хэрэглэгчийн эрхэд байгаа харагдацууд; `'all'` бол хязгааргүй */
  navScope?: 'all' | ViewKey[];
}) {
  const q = useAsync<SchemSources>(loadSchemSources, []);
  const [pkg, setPkg] = useState<string>(() => readParam('pkg') ?? '');
  /**
   * СОНГОГДСОН КАРТ ба түүний БҮЛЭГ — НЭГ төлөвт.
   */
  const [pick, setPick] = useState<{ card: string; group: SchemId } | null>(null);
  const [fine, setFine] = useState(() => readParam('fine') !== '0');

  /* Сонголтыг URL-д тусгана (replace — түүх урсгахгүй) */
  useEffect(() => {
    writeParams({ pkg: pkg ? bagtsKey(pkg) : null, fine: fine ? null : '0' });
  }, [pkg, fine]);

  const allowed = useCallback(
    (v: ViewKey | null) => !!v && (navScope === 'all' || navScope.includes(v)),
    [navScope],
  );

  const go = useCallback((v: ViewKey) => setView(v), [setView]);

  /**
   * САМБАР ХААГДАХАД ФОКУС КАРТ РУУ БУЦНА (2026-10-06, аудит).
   */
  const lastCard = useRef<string | null>(null);
  useEffect(() => {
    const prev = lastCard.current;
    lastCard.current = pick?.card ?? null;
    if (pick || !prev) return;
    const el = Array.from(document.querySelectorAll<HTMLElement>('[data-schem-card]'))
      .find((x) => x.dataset.schemCard === prev);
    el?.focus();
  }, [pick]);

  /** Esc — самбар хаана. Хулганагүй хэрэглэгч зөвхөн ✕ хайх шаардлагагүй. */
  useEffect(() => {
    if (pick == null) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPick(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pick]);

  const pickView: ViewKey | null = pick
    ? ([...FINE_CARDS, ...COARSE_CARDS].find((x) => x.id === pick.card)?.view ?? NODE_BY_ID[pick.group].view ?? null)
    : null;
  const toggle = useCallback((cardId: string, g: SchemId) => {
    /* ЯГ ТЭР картыг дахин дарвал хаана; өөр картыг дарвал самбар СОЛИГДОНО */
    setPick((cur) => (cur?.card === cardId ? null : { card: cardId, group: g }));
  }, []);

  const bagtsList = q.state === 'ready' ? q.data.bagts ?? [] : [];
  const pkgHit = pkgRow(bagtsList, pkg);
  const pkgSel = pkg ? pkgHit?.label ?? pkg : '';

  return (
    <div className={c.frame}>
      <header className={c.head}>
        <div>
          <h2 className={c.title}>{tr('Үйл ажиллагааны схем')}</h2>
          <p className={c.sub}>{tr('Төлөвлөхөөс ашиглалтад оруулах хүртэлх урсгал — «Төсөл төлөвлөгөө биелэлт»-ийн амьд тоогоор')}</p>
        </div>
        <span className={c.spacer} />
        <Segmented value={fine ? 'fine' : 'coarse'} onChange={(v) => setFine(v === 'fine')} label={tr('Нарийвчлал')}
          options={[{ value: 'fine', label: tr('Дэлгэрэнгүй') }, { value: 'coarse', label: tr('Ерөнхий') }]} />
        <label className={c.field}>
          {tr('Багц')}{' '}
          <select className={c.select} value={pkgSel} onChange={(e) => setPkg(e.target.value)}>
            <option value="">{tr('Төслийн нийт')}</option>
            {bagtsList.map((b) => (
              <option key={b.key} value={b.label}>{b.label}</option>
            ))}
            {pkg && !pkgHit && <option value={pkg}>{pkg}</option>}
          </select>
        </label>
      </header>

      <div className={c.legend}>
        <span className={c.leg}><i className={c.legLine} />{tr('үе шатны хамаарал')}</span>
        <span className={c.leg}><i className={`${c.legLine} ${c.legDash}`} />{tr('тэжээх холбоо')}</span>
        <span className={c.leg}><i className={`${c.legLine} ${c.legBack}`} />{tr('буцаах шилжилт')}</span>
        {(['good', 'warn', 'bad', 'none'] as Health[]).map((h) => (
          <span key={h} className={c.leg}>
            <i className={`${c.legDot} ${HEALTH_SWATCH[h]}`} />
            {healthText(h)}
          </span>
        ))}
        <span className={c.spacer} />
        <span className={c.leg}>{tr('Карт дээр дарж дэлгэрэнгүйг харна')}</span>
      </div>

      <Data q={q} minH={420} loading={tr('Схем бэлтгэж байна…')}>
        {(src) => {
          const { state, rail, alerts, alertN, stats } = derivedOf(src, pkg || null, fine);
          return (
            <>
              {src.failed.length > 0 && (
                <p className={c.warnBar} role="status">
                  {tr('{0} эх сурвалж татагдсангүй — тэдгээрийн тоо «—» байна.', src.failed.join(', '))}
                  {q.retry && (
                    <>
                      {' '}
                      <button type="button" className={c.goBtn} onClick={q.retry}>{tr('Дахин оролдох')}</button>
                    </>
                  )}
                </p>
              )}
              {alertN > 0 && (
                <p className={c.alertBar} role="status">
                  {tr('Процессуудад {0} анхааруулга — картан дээр тэмдэглэв.', alertN)}
                </p>
              )}
              <div className={c.body}>
                <Diagram
                  cards={fine ? FINE_CARDS : COARSE_CARDS}
                  state={state}
                  alerts={alerts}
                  stats={stats}
                  edges={fine ? FINE_EDGES : EDGES}
                  geo={fine ? GEO_FINE : GEO}
                  rail={rail} fine={fine} pkgOn={!!pkg} allowed={allowed}
                  openCard={pick?.card ?? null} onOpen={toggle} />
                {pick && (
                  <Panel key={pick.card} id={pick.group} src={src} pkg={pkgSel}
                    allowed={allowed(pickView)} view={pickView}
                    onGo={go} onClose={() => setPick(null)} />
                )}
              </div>
            </>
          );
        }}
      </Data>
    </div>
  );
}
