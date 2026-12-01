'use client';

import { type ClipboardEvent as CEvt, Fragment, type KeyboardEvent as KEvt, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSyncRef } from '@/lib/useSyncRef';
import { t as tr } from '@/lib/i18nCore';
import { fixCyr, money2, num } from '@/lib/format';
import { msToDay } from '@/modules/sheet/bagtsSheet';
import { DAY, endOf, spanDays, type PlanRow, type Span } from '@/lib/plan';
import { formatDeps, sameDep, type Dep, type DepType } from '@/lib/deps';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { askConfirm, toastUndo } from '@/lib/confirm';
import { balanced, monthKey, monthsOf, planPctFromMonths, remapMonths, shiftRes, sumMonths, sumRes, type MonthRes } from '@/lib/huvaariObyem';
import { ubToday } from '@/lib/projectPlan';
import { dayToMs, pasteCells, pctVols, sameMonths, sameRes, stepSplits } from './util';
import { DateField } from './DateField';
import { HAM_MAX } from './savePrep';
import { MAX_DAYS } from './types';
import h from '../huvaari.module.css';
import { evenPct, round100 } from './copyPkg';

/* ══════════════════ POPUP ХУАНЛИ ══════════════════ */

/**
 * Ажлын нэр дээр дарахад нээгдэх ЦОНХ — огноог ТООГООР оруулна.
 */
/**
 * ХОЦРОЛТЫН (lag) ТАЛБАР — хоногоор, ±365.
 */
export function LagInput({ value, disabled, onCommit }: {
  value: number;
  disabled?: boolean;
  onCommit: (n: number) => void;
}) {
  const [txt, setTxt] = useState(String(value));
  /* Гаднаас (өөр замаар) өөрчлөгдвөл дагана — бичиж буй мөр ижил тоо бол хөндөхгүй. */
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (!(txt.trim() !== '' && Number(txt) === value)) setTxt(String(value));
  }
  return (
    <input type="number" className={h.numIn} value={txt} disabled={disabled}
      min={-365} max={365} step={1} aria-label={tr('Хоцролт (хоног)')}
      title={tr('Хоцролт: FS — дууссанаас, SS — эхэлснээс хойш хэд хоногийн дараа (сөрөг = давхцана)')}
      onChange={(e) => {
        const t = e.target.value;
        setTxt(t);
        const n = Number(t);
        if (t.trim() !== '' && Number.isFinite(n)) onCommit(Math.max(-365, Math.min(365, Math.trunc(n))));
      }}
      onBlur={() => setTxt(String(value))} />
  );
}

/**
 * УРЬДЧИЛАГЧ СОНГОХ COMBOBOX (2026-10-08). Урьд нь ~1,400 `<option>`-той `<select>` байсан тул
 * хэрэглэгч кодоо мэдэхгүй бол жагсаалтыг гүйлгэж хайдаг, мэдэж байсан ч эхний үсгээр л
 * үсэрдэг байв. Одоо: текст бичихэд `cands`-ыг КОД (угтвар) эсвэл НЭР (дэд мөр)-ээр шүүнэ;
 * ↑/↓ тодруулна, Enter сонгоно, Esc хаана; хулганаар ч сонгоно.
 */
function DepPicker({ value, cands, disabled, onPick }: {
  value: number;
  cands: { code: number; label: string }[];
  disabled: boolean;
  onPick: (code: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const lbId = useId();
  const optId = (i: number) => `${lbId}-o${i}`;
  const cur = cands.find((c) => c.code === value);
  /* Хуучин хадгалагдсан код нэр дэвшигчдэд байхгүй байж болно (жиш. одоо дугуй үүсгэх
     байрлалд) — сонголт алдагдахгүйн тулд ил бичнэ */
  const shown = cur ? cur.label : `${value} · ${tr('(жагсаалтад алга)')}`;
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return cands.slice(0, 80);
    const byCode = /^\d+$/.test(s);
    const out: { code: number; label: string }[] = [];
    for (const c of cands) {
      if (byCode ? String(c.code).startsWith(s) : c.label.toLowerCase().includes(s)) {
        out.push(c);
        if (out.length >= 80) break;
      }
    }
    /* Тоо бичсэн ч кодоор олдохгүй бол нэрээр (жиш. «2026» гэсэн нэр) */
    if (byCode && !out.length) for (const c of cands) { if (c.label.toLowerCase().includes(s)) { out.push(c); if (out.length >= 80) break; } }
    return out;
  }, [cands, q]);
  const pick = (code: number) => { onPick(code); setOpen(false); setQ(''); };
  return (
    <span className={`${h.cbox} ${h.mdDepWork}`}>
      <input
        className={`${h.select} ${h.cboxIn}`}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={open ? lbId : undefined}
        aria-activedescendant={open && list[hi] ? optId(hi) : undefined}
        aria-label={tr('Урд ажил — код эсвэл нэрээр хайх')}
        title={open ? tr('Код эсвэл нэрээр хайна · ↑↓ сонгоно · Enter тавина · Esc хаана') : shown}
        value={open ? q : shown}
        placeholder={open ? tr('код эсвэл нэр…') : undefined}
        disabled={disabled}
        onFocus={() => { setQ(''); setHi(0); setOpen(true); }}
        onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
        onBlur={() => { setOpen(false); setQ(''); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setHi((i) => Math.min(list.length - 1, i + 1)); return; }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)); return; }
          if (e.key === 'Enter') {
            if (!open) return;
            e.preventDefault(); e.stopPropagation();
            const c = list[hi];
            if (c) { pick(c.code); e.currentTarget.blur(); }
            return;
          }
          if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); setQ(''); e.currentTarget.blur(); }
        }}
      />
      {open && (
        <ul id={lbId} className={h.cboxList} role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {list.length === 0 ? (
            <li className={h.cboxEmpty}>{tr('Олдсонгүй')}</li>
          ) : list.map((c, i) => (
            <li key={c.code} id={optId(i)} role="option" aria-selected={i === hi}
              className={`${h.cboxItem}${i === hi ? ` ${h.cboxItemHi}` : ''}${c.code === value ? ` ${h.cboxItemOn}` : ''}`}
              onMouseDown={(e) => { e.preventDefault(); pick(c.code); }}
              onMouseEnter={() => setHi(i)}>
              {c.label}
            </li>
          ))}
          {list.length >= 80 && <li className={h.cboxEmpty}>{tr('… шүүлтээ нарийсгана уу')}</li>}
        </ul>
      )}
    </span>
  );
}

type PlanModalProps = {
  r: PlanRow;
  /** Хамгийн ойрын дээд БҮЛЭГ — түүний муж нь хатуу хязгаар */
  par: PlanRow | null;
  blocks: string[];
  blk: number;
  takt: number;
  canEdit: boolean;
  onBlk: (b: number) => void;
  onTakt: (v: number) => void;
  /** Урьдчилагчийн нэр дэвшигчид — дугуй хамаарал үүсгэгчид ХАСАГДСАН */
  cands: { code: number; label: string }[];
  /** ЕРӨНХИЙ олон блокийн сонголт (2026-09-29) — цонх эдгээрийг урьдчилан сонгосон нээгдэнэ */
  initSel?: ReadonlySet<number>;
  /** Үйлчилгээнд `Hamaaral` талбар бий эсэх — үгүй бол уялдааны хэсэг нуугдана */
  hasHam: boolean;
  /** `Hamaaral`-ийн ТАНИГДААГҮЙ токенууд (`residualDeps`) — хадгалахад угтаж залгагдана; уртын шалгалтад (2026-10-04) */
  hamKeep?: readonly string[];
  /** Бодит огноо · нөөцийн талбар үйлчилгээнд бий эсэх (2026-09-23) — үгүй бол хэсэг нуугдана */
  hasActual: boolean;
  hasRes?: boolean;
  /** Сарын обьём/нөөцийн хэсэг гарах уу — гэрээ табд `false` (2026-09-29): «Тавих» нийлбэр шаардахгүй, `ob` null */
  obyem?: boolean;
  /** ЭНЭ блокийн хадгалагдсан/ноорог сарын задаргаа */
  months: Map<string, number>;
  /**
   * САРЫН ЗАДАРГАА ТЭНЦЭЭГҮЙ блокууд (индекс) — чип улаан (2026-10-01, хэрэглэгч: бүгдийг
   * зас). Дуудагч `util.unbalancedBlocks`-ээр (илгээх хаалттай нэг дүрэм) бодно.
   */
  badBlks?: ReadonlySet<number>;
  /**
   * ИДЭВХТЭЙ блокийн ГЭРЭЭНИЙ муж (2026-10-05) — зөвхөн төлөвлөгөө табд; төлөвлөсөн огноо
   * түүнээс гарвал ЗӨӨЛӨН анхааруулна. ХЭЗЭЭ Ч хаахгүй, хавчихгүй.
   */
  geree?: Span | null;
  /** ЭНЭ блокийн хадгалагдсан/ноорог сарын НӨӨЦ (2026-09-24) */
  res: Map<string, MonthRes>;
  xLock?: string;
  /** Гараар төлөвлөгдөхгүй мөрийн шалтгаан (3-р давхрын бүлгээс автомат, 2026-11-13) — огноо, сарын обьём, уялдаа хаалттай */
  planLock?: string;
  /** Сарын хүснэгтэд нөөцийн талбар бий эсэх — `false` бол анхааруулна (`null` = мэдэхгүй) */
  resFields: { hun: boolean | null; mashin: boolean | null };
  onClose: () => void;
  dragged?: boolean;
  onKeep?: () => void;
  onShiftGroup?: (days: number, blks: number[]) => void;
  /** Бүлгийн доорх навч ажлуудын мөнгөн дүнгийн нийлбэр — бүлгээр төлөвлөхөд сарын дүнг харуулна (`null` = мэдэгдэхгүй) */
  groupMoney?: number | null;
  /** БҮЛГЭЭР ТӨЛӨВЛӨХ (2026-10-29) — бүлгийн муж ба сарын хувиар (0–100) доторх ажлуудыг сонгосон блокуудад төлөвлөнө */
  onPlanGroup?: (sp: Span, pct: Map<string, number>, blks: number[]) => void;
  /** Бүлгийн доторх ажлуудын одоогийн сарын мөнгө (обьём × нэгж үнэ) — хувийн анхны утга / том бүлгийн хураангуй */
  groupCurve?: Map<string, number> | null;
  /** Том бүлэг (зөвхөн дэд бүлэгтэй) — төлөвлөхгүй, доторх жижиг бүлгүүдээс бодогдсон хураангуйг л харуулна */
  groupSub?: boolean;
  /** Загвар хуулах — ижил бүтэцтэй (шууд ажлуудын нэрийн дараалал ижил) бусад бүлгүүд */
  groupCopyTargets?: { oid: number; label: string }[];
  /** Энэ бүлгийн төлөвлөлтийг сонгосон бүлгүүдэд хуулна — бүлэг бүр өмнөхөөсөө `step` хоногоор хойш */
  onCopyGroup?: (targets: number[], step: number, blks: number[]) => void;
  /** Анхны төлөвлөгөөт огноо — бүлгийн хоосон хэсэгт чирж тавьсан муж (өгөгдвөл мөрийн мужийг давамгайлна) */
  initSpan?: Span | null;
  /** Тараахаас ӨМНӨ урьдчилан харах — тараалттай НЭГ тооцоо (`Huvaari.groupSchedule`): ажил бүрийн огноо · мөнгө · сарын обьём */
  groupPreview?: (sp: Span, pct: Map<string, number>) => { no: string; work: string; money: number | null; span: Span; months: Map<string, number> | null }[];
  onUndo?: () => () => void;
  returnFocus?: () => HTMLElement | null;
  /** Ирэх 7 хоногийн обьём (2026-11-11) — ажлын мөрд, идэвхтэй блокоор; `null` = харуулахгүй */
  week?: WeekBoxProps | null;
  /** Хэмжих нэгж (м³, тн, ш …) — өгөгдвөл «нийт», «Обьём» баганын нэр, долоо хоногийн хайрцагт харагдана (2026-12-01, F24) */
  negj?: string;
  /** Ажлын нэгж үнэ (мөнгөн дүн ÷ обьём) — өгөгдвөл сар бүрийн мөнгөн дүнгийн багана гарна (2026-12-01, F22) */
  unitCost?: number | null;
  /**
   * ИДЭВХТЭЙ блокийн бодит гүйцэтгэл (0–1) — проп ӨГӨГДВӨЛ (`null` = хэмжигдээгүй = 0%) толгойд «гүйцэтгэсэн» ба
   * «өнөөдрийг хүртэл төлөвлөсөн» гарч, өнгөрсөн сарын мөр ялгарна (2026-12-01, F19)
   */
  actPct?: number | null;
  /**
   * «Задаргааг огноотой хамт шилжүүлэх» товчны ЭХ муж ба задаргаа (2026-12-01, F17). Өгөөгүй бол хадгалагдсан
   * `r.spans[blk]` · `months` · `res`. Чирээд нээсэн үед дуудагч чирэхийн ӨМНӨХ утгыг өгч болно.
   */
  shiftFrom?: { span: Span; months: Map<string, number>; res?: Map<string, MonthRes> } | null;
  /**
   * «Тавих»/«Арилгах» — огноо · уялдаа · сарын обьём+нөөц · бодит огноо · нөөц
   * НЭГ алхамд (null = хөндөхгүй). `blks` — сонгосон блокууд (2026-09-24):
   * `spans` тэдгээрт аль хэдийн тавигдсан; `ob` тэдгээрт хуулагдана;
   * `actual` нь ЗӨВХӨН идэвхтэй `blk`-д (бүртгэл, 2026-09-24 аудит).
   * 2026-12-01 (U4 · F18): алхам > 0, олон блок үед `ob.byBlk` / `ob.resByBlk` нь блок тус бүрийн ШИЛЖСЭН сарын обьём /
   * нөөц — тэр блокт `ob.months` / `ob.res`-ийн ОРОНД тавигдана (жагсаалтад байхгүй блокт `months` / `res`).
   */
  onApply: (
    spans: (Span | null)[] | null,
    deps: Dep[] | null,
    ob: {
      months: Map<string, number> | null; res: Map<string, MonthRes> | null;
      byBlk?: Map<number, Map<string, number>>; resByBlk?: Map<number, Map<string, MonthRes>>;
    } | null,
    actual: { start: number | null; end: number | null } | null,
    res: { hun: number | null; mashin: number | null } | null,
    blks: number[],
    /** Бодит огноо тавигдах блокууд (2026-09-29) — сонгосон бүгд */
    actBlks: number[],
  ) => void;
};

export type WeekBoxProps = {
  /** Долоо хоногийн Даваа гараг (UTC ms) */
  start: number;
  /** Хадгалсан обьём; алга бол null */
  value: number | null;
  /** Ажлын нийт обьём — хувийг харуулахад */
  vol: number;
  canEdit: boolean;
  save: (v: number | null) => Promise<void>;
};

/** Ирэх 7 хоногт хийх обьём — нэг тоо, «Хадгалах» товчоор шууд бичигдэнэ */
function WeekBox({ start, value, vol, canEdit, save, negj }: WeekBoxProps & { negj?: string }) {
  /* 2026-12-01 (F24): хэмжих нэгж өгөгдвөл тооны ард */
  const unit = negj ? ` ${negj}` : '';
  const [txt, setTxt] = useState(value == null ? '' : String(value));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const v = txt.trim() === '' ? null : Number(txt.replace(',', '.'));
  const bad = v != null && (!Number.isFinite(v) || v < 0 || v > vol);
  const dirty = !bad && v !== value;
  const go = async () => {
    if (!dirty || busy) return;
    setBusy(true); setErr(null); setOk(false);
    try { await save(v); setOk(true); } catch (x) { setErr(String((x as Error)?.message ?? x)); } finally { setBusy(false); }
  };
  return (
    <div className={h.mdDeps}>
      <div className={h.mdDepsHead}>
        {tr('Ирэх 7 хоногт хийх обьём')}
        <span className={h.mdDepsN}>{msToDay(start)} – {msToDay(start + 6 * DAY)}</span>
      </div>
      {/* 2026-11-27 (засвар): `weekPct` өдөр бүрд өөрийн долоо хоногийн оруулгын 1/7-ийг нэмдэг болсон — «бүтнээр нэмнэ» гэх хуучин тайлбар буруу байв */}
      <p className={h.mdPar}>{tr('Батлагдсаны дараа «Төсөл төлөвлөгөө биелэлт»-ийн «Ирэх долоо хоног»-ийн төлөвлөгөөт хувьд тусгагдана: ойрын 7 хоногийн өдөр бүрд тухайн долоо хоногийн обьёмын 1/7 нь өнөөдрийн төлөвлөгөөт хувь дээр нэмэгдэнэ. Энд оруулсан обьём {0}-аас эхлэн өдөр өдрөөр тооцогдоно.', msToDay(start))}</p>
      <div className={h.mdMonthGrid}>
        <input
          type="number" min={0} step="any" className={`${h.numIn} ${h.mdMonthIn}`}
          value={txt} disabled={!canEdit || busy}
          aria-label={tr('Ирэх 7 хоногт хийх обьём')}
          onChange={(ev) => { setTxt(ev.target.value); setOk(false); }}
          onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); void go(); } }}
        />
        <span className={h.mdMonth}>{negj ? `${negj} ` : ''}{v != null && !bad ? tr('нийт обьёмын {0}', `${num((v / vol) * 100, 2)}%`) : ''}</span>
        {canEdit && (
          <button type="button" className={h.save} disabled={!dirty || busy} onClick={() => void go()}>
            {busy ? tr('Хадгалж байна…') : tr('Хадгалах')}
          </button>
        )}
      </div>
      {bad && <p className={h.mdWarn} role="alert">{tr('Обьём 0-ээс ажлын нийт обьём ({0}) хүртэл тоо байх ёстой.', `${num(vol, 2)}${unit}`)}</p>}
      {err && <p className={h.mdWarn} role="alert">{err}</p>}
      {ok && <p className={h.mdPar} role="status">{tr('Хадгалагдав')}</p>}
    </div>
  );
}

export function PlanModal(props: PlanModalProps) {
  return <PlanModalBody key={props.r.oid} {...props} />;
}

/** Төлөвлөгөөт огнооны талбарын АНХНЫ утга — мөр · эцэг · блокоос (2026-09-30: эффектээс initializer болов) */
function initPlanDates(r: PlanRow, par: PlanRow | null, blk: number): { a: string; z: string } {
  const own = r.spans[blk] ?? null;
  const p = par?.spans[blk] ?? null;
  const stale = !!(own && p && (own.end < p.start || own.start > p.end));
  const s = !own || stale ? p : own;
  return { a: s ? msToDay(s.start) : '', z: s ? msToDay(s.end) : '' };
}
/** Бодит огнооны талбарын АНХНЫ утга — мөр · блокоос */
function initActual(r: PlanRow, blk: number): { aa: string; az: string } {
  const s = r.aStart?.[blk] ?? null;
  const e = r.aEnd?.[blk] ?? null;
  return { aa: s != null ? msToDay(s) : '', az: e != null ? msToDay(e) : '' };
}

function PlanModalBody({
  r, par, blocks, blk, initSel, takt, canEdit, onBlk, onTakt, cands, hasHam, hamKeep, hasActual, obyem = true, months, res, resFields, onClose, onApply,
  badBlks, geree, returnFocus, xLock, planLock, dragged, onKeep, onShiftGroup, onUndo, groupMoney, onPlanGroup, groupPreview, initSpan, groupCurve, groupSub, groupCopyTargets, onCopyGroup, week,
  negj, unitCost, actPct, shiftFrom,
}: PlanModalProps) {
  const mdRef = useRef<HTMLDivElement>(null);
  useFocusTrap(mdRef, true, returnFocus);
  const applyBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!dragged) return;
    const b = applyBtn.current;
    if (b && !b.disabled) { b.focus(); return; }
    mdRef.current?.querySelector<HTMLElement>('[data-md-dates] input:not([disabled])')?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ЗӨВХӨН нээлтийн агшинд (`dragged` нь нээлтийн шинж)
  }, []);
  const [shiftTxt, setShiftTxt] = useState('');

  const [a, setA] = useState(() => (initSpan ? msToDay(initSpan.start) : initPlanDates(r, par, blk).a));
  const [z, setZ] = useState(() => (initSpan ? msToDay(initSpan.end) : initPlanDates(r, par, blk).z));
  /**
   * СОНГОСОН БЛОКУУД (2026-09-24, хэрэглэгч: «блокийг олноор сонгож нэг
   * төлөвлөлтийг зэрэг тавина»). Идэвхтэй `blk` (огноо/сарын суурь эндээс)
   * ҮРГЭЛЖ дотор нь. Мөр солиход зөвхөн идэвхтэй блок үлдэнэ. «Бүх блокт»
   * checkbox-ыг орлоно.
   */
  const selInit = () => new Set([blk, ...(initSel ?? []).values()].filter((k) => k >= 0 && k < blocks.length));
  const [selB, setSelB] = useState<Set<number>>(selInit);
  /**
   * ИДЭВХТЭЙ БЛОКИЙГ ХАССАНААС үүдсэн блок солилт (2026-10-06 аудит).
   */
  const [keepOnBlk, setKeepOnBlk] = useState(false);
  const toggleB = (k: number) => {
    if (!dEdit && !gEdit) { onBlk(k); return; }
    if (!selB.has(k)) { setSelB(new Set([...selB, k])); return; }
    /* Сүүлчийнхийг хасахгүй — хоосон сонголтод «Тавих» утгагүй */
    if (selB.size === 1) return;
    const next = new Set(selB);
    next.delete(k);
    setSelB(next);
    if (k === blk) {
      setKeepOnBlk(mdDirtyRef.current);
      onBlk(Math.min(...next));
    }
  };
  /**
   * ИДЭВХТЭЙ БЛОКИЙГ ШУУД СОЛИХ (2026-12-01, U5). Чип дээрх нэг даралт сонголтод НЭМДЭГ хэвээр (2026-09-24-ний шийдвэр);
   * энэ нь тусдаа үйлдэл («Идэвхтэй блок» жагсаалт). Сонголт зөвхөн шинэ блок болно — эс бөгөөс «Тавих» шинэ идэвхтэй
   * блокийн задаргааг өмнөх блокууд дээр дарж бичнэ. Хадгалаагүй оруулга байвал асууна.
   */
  const switchBlk = async (k: number) => {
    if (k === blk || !(k >= 0 && k < blocks.length)) return;
    if (mdDirtyRef.current && !(await askConfirm(tr('Оруулсан өөрчлөлт хадгалагдаагүй — хаяж «{0}» блок руу шилжих үү?', blocks[k]), { danger: true, ok: tr('Шилжих') }))) return;
    setKeepOnBlk(false);
    setSelB(new Set([k]));
    onBlk(k);
  };
  /** Уялдааны түр жагсаалт — «Тавих» дартал эх мөрөө хөндөхгүй */
  const [dl, setDl] = useState<Dep[]>(r.deps);
  const depsTxt = formatDeps(r.deps);
  const [depsTxtPrev, setDepsTxtPrev] = useState(depsTxt);
  if (depsTxtPrev !== depsTxt) {
    setDepsTxtPrev(depsTxt);
    if (formatDeps(dl) === depsTxtPrev) setDl(r.deps);
  }

  /**
   * БОДИТ ЭХЭЛСЭН / ДУУССАН (энэ блок) ба ХҮН ХҮЧ / МАШИН (мөр) — 2026-09-23.
   */
  const [aa, setAa] = useState(() => initActual(r, blk).aa);
  const [az, setAz] = useState(() => initActual(r, blk).az);
  const [actTouched, setActTouched] = useState(false);
  const am1 = dayToMs(aa);
  const am2 = dayToMs(az);
  const aBad = am1 != null && am2 != null && am1 > am2;
  const actDirty = !xLock && actTouched && [...selB].some((b) => (am1 ?? null) !== (r.aStart?.[b] ?? null) || (am2 ?? null) !== (r.aEnd?.[b] ?? null));
  const extraDirty = actDirty && !aBad;
  /** Popup-аас `onApply`-д өгөх бодит огноо · нөөц — хөндөөгүй бол `null` */
  const actArg = actDirty && !aBad ? { start: am1, end: am2 } : null;
  const [badTxt, setBadTxt] = useState<ReadonlySet<string>>(() => new Set());
  const markBad = (k: string) => (b: boolean) => setBadTxt((s) => {
    if (s.has(k) === b) return s;
    const n = new Set(s);
    if (b) n.add(k); else n.delete(k);
    return n;
  });

  /**
   * Блок эсвэл мөр солигдвол талбарууд дагаж шинэчлэгдэнэ.
   */

  const mdDirtyRef = useRef(false);
  const tryClose = useCallback(() => {
    if (!mdDirtyRef.current) { onClose(); return; }
    void askConfirm(tr('Оруулсан өөрчлөлт хадгалагдаагүй — хаяж цонхыг хаах уу?'), { danger: true, ok: tr('Хаяж хаах') })
      .then((ok) => { if (ok) onClose(); });
  }, [onClose]);
  const downOnBack = useRef(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') tryClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [tryClose]);

  /**
   * ОГНОО ЗАСАХ ЭРХ. Бүлгийн муж нь дэд ажлуудаасаа бодогддог
   * (2026-09-06) тул гараар засагдахгүй — уялдаа нь харин засагдана.
   */
  const dEdit = canEdit && !r.group && !planLock;
  /** Бүлгээр төлөвлөх горим — бүлгийн огноо · сарын хувь засагдана (доторх ажилд тараана), бүлгийн өөрийн муж хадгалагдахгүй */
  const gEdit = canEdit && r.group && obyem && !!onPlanGroup;
  /** Блокийг олноор сонгож болох горим — чипийн даралт сонголтод нэмнэ/хасна */
  const canPick = dEdit || gEdit;

  const ms1 = dayToMs(a);
  const ms2 = dayToMs(z);
  const bad = ms1 != null && ms2 != null && ms1 > ms2;
  const days = ms1 != null && ms2 != null && !bad ? spanDays({ start: ms1, end: ms2 }) : null;

  /**
   * ҮРГЭЛЖЛЭХ ХОНОГ — засварлагддаг талбар (2026-09-17, хэрэглэгчийн хүсэлт:
   * «эхлэх огноо сонгоод хоногоо бичихэд дуусах огноо автоматаар гарна»).
   * Текст төлөв `durTxt` нь a/z-ээс гарсан `days`-тай хоёр талдаа синк:
   *   · хоног бичихэд → `z = endOf(ms1, n)` (хоёр тал орсон, `plan.endOf`);
   *   · эхлэхийг өөрчлөхөд хоног хадгалагдсан бол дуусах дагаж хөдөлнө;
   *   · дуусахыг гараар өөрчлөхөд хоног дагаж шинэчлэгдэнэ (effect).
   */
  const [durTxt, setDurTxt] = useState(() => (days != null ? String(days) : ''));
  const [prevDays, setPrevDays] = useState(days);
  if (days !== prevDays) {
    setPrevDays(days);
    setDurTxt(days != null ? String(days) : '');
  }
  const durOk = (v: string): number | null => {
    const n = Number(v);
    return v.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_DAYS ? n : null;
  };
  const durBad = dEdit && ms1 != null && durTxt.trim() !== '' && durOk(durTxt) == null;
  const spanLong = (dEdit || gEdit) && days != null && days > MAX_DAYS;
  const onDur = (v: string) => {
    setDurTxt(v);
    const n = durOk(v);
    if (n != null && ms1 != null) setZ(msToDay(endOf(ms1, n)));
  };
  const onStart = (v: string) => {
    setA(v);
    const s = dayToMs(v);
    if (s == null) return;
    if (ms2 != null && s <= ms2) return;
    const n = durOk(durTxt);
    if (n != null) setZ(msToDay(endOf(s, n)));
  };

  /**
   * ЭНЭ блокийн бүлгийн муж — ЗӨВХӨН МЭДЭЭЛЭЛ.
   */
  const pspan = par?.spans[blk] ?? null;

  /* ══════════ САРЫН ОБЬЁМ ══════════
   */
  const total = obyem && !r.group && r.vol != null && r.vol > 0 ? r.vol : null;
  const [mvAll, setMv] = useState<Map<string, number>>(months);
  /** Сарын НӨӨЦ (хүн хүч · машин) — `mv`-тэй зэрэгцээ (2026-09-24) */
  const [mrAll, setMr] = useState<Map<string, MonthRes>>(res);
  const [mvBadK, setMvBadK] = useState<string | null>(null);
  /** Ажлын сарын ХУВИЙН баганад хэрэглэгчийн бичсэн текст (2026-12-01, F21) — бичээгүй сарын хувь обьёмоос бодогдож харагдана */
  const [pctTxt, setPctTxt] = useState<Map<string, string>>(() => new Map());
  /** Буулгалтын үр дүнгийн мэдэгдэл (2026-12-01, U1) — багтаагүй / тоо биш утгын тоо */
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  /** «Өнөөдөр» (УБ) — нээлтийн агшинд нэг удаа (2026-12-01, F19) */
  const [today] = useState(() => ubToday());
  /** Бүлгээр төлөвлөх — сар бүрийн хувь (0–100, нийлбэр 100) */
  /* Анхны утга — доторх ажлуудын одоогийн сарын мөнгөөс (бүлгийн мөнгөнд эзлэх хувь); шинэ муж чирсэн бол хоосон */
  const [gp, setGp] = useState<Map<string, number>>(() => {
    const out = new Map<string, number>();
    if (initSpan || !groupCurve || !groupMoney || !(groupMoney > 0)) return out;
    /* 2026-11-20 (аудит): сар бүрийг тус тусад нь тойруулахад нийлбэр 100.01 болж доорх автомат бөглөлт бодит хэлбэрийг тэнцүү
       хуваалтаар солидог байв (1:1:4 → 33/33/33) — `round100` нийлбэрийг яг 100 болгоно */
    return round100(new Map([...groupCurve].filter(([, v]) => v > 0)));
  });
  /** Нээгдэх үеийн хувь — өөрчлөгдөөгүй бол хаахад «хадгалаагүй» гэж асуухгүй */
  const [gp0] = useState(gp);
  /** Хувийг гараар зассан эсэх — засаагүй бол автомат бөглөлт «хадгалаагүй» гэж тооцогдохгүй, огноо солигдоход дахин бөглөгдөнө */
  const [gpTouched, setGpTouched] = useState(false);
  const gpDirty = gpTouched && (gp.size !== gp0.size || [...gp].some(([k, v]) => gp0.get(k) !== v));
  /**
   * Мөр/блок солигдоход ХАДГАЛАГДСАНАА суурь болгоно.
   */
  /*
   * БЛОК · ЭЦЭГ БҮЛЭГ СОЛИГДОХОД ТАЛБАРУУД ДАГАНА (2026-09-30: урьд `[blk]`/`[r.oid, blk]`/
   * `[r.oid, par?.oid, blk]`-ээр түлхүүрлэсэн 5 эффект). React-ийн «өмнөх prop-той
   * тулгаж зурагдалтын дунд setState» хэв маяг — дараагийн зурагдалт шууд, завсрын
   * зурагдалтгүй. Дүрэм бүр урьдынхтай ИЖИЛ:
   *   · сонгосон блокт идэвхтэйг нэмнэ (2026-09-24-ний «чип нэмэхэд идэвхтэй солигдохгүй»);
   *   · бодит огноо · `actTouched` тэглэнэ; төлөвлөгөөт огноо `initPlanDates`;
   *   · сар/нөөцийн суурь хадгалагдсанаараа.
   * Эцэг бүлэг (`par?.oid`) солигдоход зөвхөн төлөвлөгөөт огноо (урьдын deps-ийн дагуу).
   */
  const [prevBlk, setPrevBlk] = useState(blk);
  const [prevParOid, setPrevParOid] = useState(par?.oid ?? null);
  if (blk !== prevBlk) {
    setPrevBlk(blk);
    setSelB((s) => (s.has(blk) ? s : new Set([...s, blk])));
    if (keepOnBlk) {
      setKeepOnBlk(false);
    } else {
      const ai = initActual(r, blk);
      setAa(ai.aa); setAz(ai.az); setActTouched(false);
      const pi = initPlanDates(r, par, blk);
      setA(pi.a); setZ(pi.z);
      setMv(months); setMr(res);
      setMvBadK(null);
      setPctTxt(new Map()); setPasteMsg(null);
    }
  }
  if ((par?.oid ?? null) !== prevParOid) {
    setPrevParOid(par?.oid ?? null);
    if (blk === prevBlk) { const pi = initPlanDates(r, par, blk); setA(pi.a); setZ(pi.z); }
  }
  /**
   * ЭНЭ МУЖИД ХАМААРАХ САРУУД — жагсаалтын эх сурвалж.
   */
  const mKeys = useMemo(
    () => (ms1 == null || ms2 == null || bad ? [] : monthsOf({ start: ms1, end: ms2 })),
    [ms1, ms2, bad],
  );
  /* Мужаас ГАРСАН сарын утгыг хасна — эс бөгөөс нийлбэр хаанаас ч
     гараагүй тоогоор давна. */
  const mv = useMemo(() => {
    if (!mKeys.length) return mvAll;
    let extra = false;
    for (const k of mvAll.keys()) if (!mKeys.includes(k)) { extra = true; break; }
    if (!extra) return mvAll;
    const out = new Map<string, number>();
    for (const k of mKeys) { const v = mvAll.get(k); if (v != null) out.set(k, v); }
    return out;
  }, [mvAll, mKeys]);
  const mr = useMemo(() => {
    if (!mKeys.length) return mrAll;
    let extra = false;
    for (const k of mrAll.keys()) if (!mKeys.includes(k)) { extra = true; break; }
    if (!extra) return mrAll;
    const out = new Map<string, MonthRes>();
    for (const k of mKeys) { const v = mrAll.get(k); if (v) out.set(k, v); }
    return out;
  }, [mrAll, mKeys]);
  /** Нэг сарын нөөцийн нэг талбарыг бичнэ — хоосон = `null`; хоёулаа null болвол сар Map-аас хасагдана. */
  const setMrCell = (k: string, f: 'hun' | 'mashin', t: string) => {
    const s = t.trim();
    const nv = Number(s);
    const v = s === '' || !Number.isFinite(nv) || nv < 0 ? null : Math.floor(nv);
    setMr((m) => {
      const out = new Map(m);
      const cur = out.get(k) ?? { hun: null, mashin: null };
      const next = { ...cur, [f]: v };
      if (next.hun == null && next.mashin == null) out.delete(k); else out.set(k, next);
      return out;
    });
  };
  const mrSum = sumRes(mr);
  /** Сарын нөөц БАЙНА — мөрийн хүн/машин талбар зөвхөн харагдана (нийлбэр) */
  const mrHas = mrSum.hun != null || mrSum.mashin != null;
  const mrDirty = !sameRes(mr, res);
  const resArg = null;

  const mvSum = sumMonths(mv);
  const mvEmpty = mKeys.filter((k) => mv.get(k) == null);
  const mvFull = mvEmpty.length === 0;
  const mvBal = total == null || balanced(mv, total);
  const mvOk = total == null || (mvFull && mvBal);
  const mvDiff = total == null ? 0 : mvSum - total;
  /**
   * БЛОКИЙН ЧИП УЛААН ЭСЭХ (2026-10-01, хэрэглэгч: бүгдийг зас).
   */
  const chipBad = (k: number): boolean => {
    if (k !== blk) return !!badBlks?.has(k);
    if (total == null) return false;
    return mvAll.size > 0 ? mKeys.length > 0 && !mvBal : !!badBlks?.has(k);
  };
  const [mFocus, setMFocus] = useState<string | null>(null);
  const mRest = total != null && mFocus != null
    ? (Math.round((total - (mvSum - (mv.get(mFocus) ?? 0))) * 100) / 100) || 0
    : null;

  /* ══════════ САРЫН НҮДНИЙ ҮЙЛДЛҮҮД (2026-12-01) ══════════
   * U1 олон утга буулгах · U2 дугуй / ↑↓ утгыг өөрчлөхгүй · U6 Enter дараагийн сар, хоосон нүдэнд Enter эсвэл «=»
   * үлдэгдлээр бөглөнө · U7 хоосон сард 0 тавих товч · F21 хувийн багана. Утгыг ХЭРЭГЛЭГЧ өөрөө өгнө — обьём хэзээ ч
   * автоматаар сар руу тараагдахгүй (`huvaariObyem.splitByPct`-ийн хориг хэвээр).
   */
  type MCol = 'p' | 'v' | 'h' | 'm';
  /** F24: хэмжих нэгж — өгөгдсөн үед л тооны ард */
  const unitTxt = negj ? ` ${negj}` : '';
  /** F22: нэгж үнэ — өгөгдсөн, зөв тоо үед л мөнгөн дүнгийн багана гарна */
  const cost = unitCost != null && Number.isFinite(unitCost) && unitCost >= 0 ? unitCost : null;
  /** F19: бодит гүйцэтгэл (хэмжигдээгүй = 0%; төлөвлөснөөс илүү гүйцэтгэл хэвийн тул дээрээс хязгаарлахгүй) */
  const actFrac = Math.max(0, actPct ?? 0);
  /** F19: өнөөдрийг хүртэл төлөвлөсөн хувь — цонхны ОДООГИЙН оролтоор, ажлын одоогийн обьёмд хуваана */
  const planFrac = actPct !== undefined && total != null && ms1 != null && ms2 != null && !bad
    ? planPctFromMonths(mv, today, { start: ms1, end: ms2 }, total) : null;
  const curMonth = monthKey(today);
  /** Сүлжээний баганууд: сар · хувь · обьём · [мөнгөн дүн] · хүн хүч · машин механизм */
  const gridCols = `auto minmax(54px, 0.7fr) 1fr ${cost != null ? 'auto ' : ''}1fr 1fr`;
  /** Обьём · хувийн нүд түгжээтэй */
  const vLock = !canEdit || !!planLock;
  /** Хүн хүч · машин механизмын нүд түгжээтэй */
  const rLock = !canEdit || !!xLock;
  /** Обьёмыг шууд бичсэн сарын хувийн текстийг мартана — хувь обьёмоос бодогдож харагдана */
  const dropPct = (ks: readonly string[]) => setPctTxt((m) => {
    if (!ks.some((k) => m.has(k))) return m;
    const out = new Map(m);
    for (const k of ks) out.delete(k);
    return out;
  });
  const restOf = (k: string): number => (total == null ? 0
    : (Math.round((total - (mvSum - (mv.get(k) ?? 0))) * 100) / 100) || 0);
  const fillRest = (k: string) => {
    const v = restOf(k);
    if (vLock || !(v > 0)) return;
    dropPct([k]);
    setMvBadK(null);
    setMv((m) => new Map(m).set(k, v));
  };
  /** U7: нийлбэр тэнцсэн үед үлдсэн ХООСОН сар бүрд 0 — хэрэглэгч товчоор баталгаажуулна («хоосон ≠ 0» дүрэм хэвээр) */
  const zeroEmpty = () => {
    if (vLock || !mvEmpty.length) return;
    const ks = mvEmpty.slice();
    dropPct(ks);
    setMv((m) => {
      const out = new Map(m);
      for (const k of ks) if (out.get(k) == null) out.set(k, 0);
      return out;
    });
  };
  /** F21: хувийн нүднүүдийг бичнэ (`'' ` = арилгана) — хувьтай сарын обьём `pctVols`-оор бодогдоно */
  const applyPct = (upd: ReadonlyMap<string, string>) => {
    if (total == null || vLock) return;
    const next = new Map(pctTxt);
    for (const [k, t] of upd) { if (t.trim() === '') next.delete(k); else next.set(k, t.trim()); }
    const typed = new Map<string, number>();
    for (const k of mKeys) {
      const t = next.get(k);
      if (t == null) continue;
      const p = Number(t);
      if (Number.isFinite(p) && p >= 0 && p <= 100) typed.set(k, p);
    }
    const direct = new Map<string, number>();
    for (const k of mKeys) { const v = mv.get(k); if (v != null && !next.has(k)) direct.set(k, v); }
    const vols = pctVols(total, typed, direct);
    setPctTxt(next);
    setMvBadK(null);
    setMv((m) => {
      const out = new Map(m);
      for (const k of upd.keys()) if (!typed.has(k)) out.delete(k);
      for (const [k, v] of vols) out.set(k, v);
      return out;
    });
  };
  const pctShown = (k: string): string | number => {
    const t = pctTxt.get(k);
    if (t != null) return t;
    const v = mv.get(k);
    return v != null && total != null ? Math.round((v / total) * 10000) / 100 : '';
  };
  const cellEl = (col: MCol, k: string): HTMLInputElement | null =>
    gridRef.current?.querySelector<HTMLInputElement>(`input[data-mc="${col}"][data-mk="${k}"]`) ?? null;
  /** Ижил баганын дээд / доод сарын нүд рүү фокус — шилжсэн бол `true` */
  const moveCell = (col: MCol, k: string, d: 1 | -1): boolean => {
    const el = cellEl(col, mKeys[mKeys.indexOf(k) + d] ?? '');
    if (!el || el.disabled) return false;
    el.focus();
    el.select();
    return true;
  };
  const onCellKey = (col: MCol, k: string) => (e: KEvt<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    /* U2: ↑/↓ нь number нүдний утгыг 0.01-ээр өөрчилдөг байв — оронд нь дээд/доод сар руу шилжинэ */
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); moveCell(col, k, e.key === 'ArrowDown' ? 1 : -1); return; }
    /* U6: «=» (хэзээ ч) эсвэл ХООСОН нүдэнд Enter — үлдэгдлээр бөглөнө */
    if (col === 'v' && !e.shiftKey && (e.key === '=' || (e.key === 'Enter' && mv.get(k) == null && e.currentTarget.value === '')) && restOf(k) > 0) {
      e.preventDefault(); e.stopPropagation();
      fillRest(k);
      return;
    }
    if (e.key === '=') { e.preventDefault(); return; }
    /* U6: Enter — дараагийн сар; сүүлчийн сард л цонхны `onEnter` («Тавих») руу дамжина */
    if (e.key === 'Enter' && !e.shiftKey && moveCell(col, k, 1)) { e.preventDefault(); e.stopPropagation(); }
  };
  /** U1: хүснэгтээс хуулсан багана / мужийг фокустай нүднээс доош (таб байвал обьём → хүн хүч → машин механизм) буулгана */
  const onCellPaste = (col: MCol, k: string) => (e: CEvt<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const cols: (MCol | null)[] = col === 'p' ? [vLock ? null : 'p']
      : (['v', 'h', 'm'] as const).slice(['v', 'h', 'm'].indexOf(col)).map((c) => ((c === 'v' ? vLock : rLock) ? null : c));
    const got = pasteCells(text, mKeys, mKeys.indexOf(k), cols);
    if (!got.cells) return;
    /* Ганц энгийн тоо — хөтчийн өөрийн буулгалт (нүдэн дэх сонголтыг хүндэтгэнэ) */
    if (got.cells === 1 && /^\s*\d*\.?\d+\s*$/.test(text)) return;
    e.preventDefault();
    const vs = got.set.filter((x) => x.col === 'v');
    if (vs.length) {
      dropPct(vs.map((x) => x.k));
      setMvBadK(null);
      setMv((m) => { const out = new Map(m); for (const x of vs) out.set(x.k, x.v); return out; });
    }
    const rs = got.set.filter((x) => x.col === 'h' || x.col === 'm');
    if (rs.length) {
      setMr((m) => {
        const out = new Map(m);
        for (const x of rs) {
          const cur = out.get(x.k) ?? { hun: null, mashin: null };
          out.set(x.k, { ...cur, [x.col === 'h' ? 'hun' : 'mashin']: Math.floor(x.v) });
        }
        return out;
      });
    }
    const ps = got.set.filter((x) => x.col === 'p');
    if (ps.length) applyPct(new Map(ps.map((x) => [x.k, String(x.v)])));
    const msg = [
      got.dropped > 0 ? tr('{0} утга мужид багтсангүй', num(got.dropped)) : '',
      got.bad > 0 ? tr('{0} утга тоо биш тул алгасав', num(got.bad)) : '',
    ].filter(Boolean).join(' · ');
    setPasteMsg(msg || null);
  };
  /** Сарын нүдний нийтлэг шинж — фокус (үлдэгдэл), дугуй (U2), товч (U2 · U6), буулгах (U1) */
  const cellProps = (col: MCol, k: string) => ({
    'data-mc': col,
    'data-mk': k,
    onFocus: () => setMFocus(k),
    onBlur: (e: { relatedTarget: EventTarget | null }) => {
      /* «Үлдэгдлээр бөглөх» товч руу Tab-аар очиход товч алга болохгүй (U6) */
      if ((e.relatedTarget as HTMLElement | null)?.dataset?.mdRest != null) return;
      setMFocus((f) => (f === k ? null : f));
    },
    /* U2: фокустай number нүдэн дээр дугуй гүйлгэхэд утга өөрчлөгддөг — фокусыг авч хуудсыг гүйлгүүлнэ */
    onWheel: (e: { currentTarget: HTMLInputElement }) => e.currentTarget.blur(),
    onKeyDown: onCellKey(col, k),
    onPaste: onCellPaste(col, k),
  });

  /**
   * ОЛОН БЛОКТ УЯЛДАА ХУУЛАХ (2026-10-04, хэрэглэгч: «холбоос сонгож бусад блокуудыг
   * давхар сонгож оруулахад бусад блок дээр холбоос хуулагдахгүй — нэг ажлыг дахин
   * дахин хийх шаардлага үүсч байна»).
   */
  const dlOut = useMemo((): Dep[] => {
    if (r.group || selB.size <= 1 || blocks.length <= 1) return dl;
    const mine = dl.filter((d) => d.blk === blk && d.src == null);
    if (!mine.length) return dl;
    const allSel = [...Array(blocks.length).keys()].every((b) => selB.has(b));
    let out = [...dl];
    for (const d of mine) {
      const base = { code: d.code, type: d.type, lag: d.lag };
      if (allSel) {
        out = out.filter((x) => !(x.code === d.code && x.blk != null && x.src == null));
        const i = out.findIndex((x) => x.code === d.code && x.blk == null);
        if (i >= 0) out[i] = base; else out.push(base);
        continue;
      }
      if (out.some((x) => x.code === d.code && x.blk == null)) continue;
      for (const b of [...selB].sort((x, y) => x - y)) {
        if (b === blk) continue;
        const i = out.findIndex((x) => sameDep(x, { code: d.code, blk: b }));
        if (i >= 0) out[i] = { ...base, blk: b }; else out.push({ ...base, blk: b });
      }
    }
    return out;
  }, [dl, selB, blk, blocks.length, r.group]);
  /** Хуулах замаар нэмэгдэх/өөрчлөгдөх уялдаа бий эсэх — хэрэглэгчид ил хэлнэ */
  const depsCopied = formatDeps(dlOut) !== formatDeps(dl);
  /** Уялдаа өөрчлөгдсөн эсэх — бичиглэлээр нь харьцуулна (дараалал ч утгатай) */
  const depsDirty = formatDeps(dlOut) !== formatDeps(r.deps);
  const hamLen = [...(hamKeep ?? []), formatDeps(dlOut)].filter(Boolean).join(',').length;
  const depsTooLong = hasHam && depsDirty && hamLen > HAM_MAX;
  /** Сарын задаргаа хөндөгдсөн үү — хадгалагдсан `months`-той харьцуулна */
  const mvDirty = mv.size !== months.size || [...mv].some(([k, v]) => months.get(k) !== v);
  /** Огноо хөндөгдсөн үү — энэ блокийн хадгалагдсан зурвастай харьцуулна */
  const own = r.spans[blk];
  const spanDirty = (ms1 ?? null) !== (own?.start ?? null) || (ms2 ?? null) !== (own?.end ?? null);
  const pStale = !!(own && pspan && (own.end < pspan.start || own.start > pspan.end));
  const prefilled = !!pspan && (!own || pStale) && ms1 === pspan.start && ms2 === pspan.end;
  const depsOnly = (depsDirty || extraDirty) && (!spanDirty || (prefilled && !mvOk))
    && !mvDirty && !mrDirty && selB.size === 1;
  /** Сарын обьём + нөөц — «Тавих»-д өгөх багц; обьёмгүй мөрд обьём хөндөхгүй. */
  /** ЗӨВХӨН бодит огноо (ба уялдаа) хөндөгдсөн — олон блок сонгосон ч төлөвлөгөөг хуулахгүй (2026-09-29) */
  const extraOnly = extraDirty && (!spanDirty || prefilled) && !mvDirty && !mrDirty;
  const mdDirty = canEdit && (
    (dEdit && spanDirty && !prefilled)
    || (gEdit && ((spanDirty && !prefilled) || gpDirty))
    || depsDirty
    || actDirty
    || mvAll.size !== months.size || [...mvAll].some(([k, v]) => months.get(k) !== v)
    || !sameRes(mrAll, res)
  );
  useSyncRef(mdDirtyRef, mdDirty);
  const obArg = { months: total == null ? null : mv, res: obyem && !xLock && (mrDirty || mrHas) ? mr : null };
  /**
   * АЛХАМТАЙ «ТАВИХ» (2026-12-01, U4 · F18): алхам > 0, олон блок сонгосон, сарын обьёмтой ажилд «Тавих» нь идэвхтэй
   * блокийн задаргааг (обьём + хүн хүч / машин механизм) блок бүрийн шилжилтээр БҮХ сонгосон блокт нэг дор тавина
   * (`stepSplits`). Урьд нь огноо бүх блокт, сарын обьём зөвхөн идэвхтэй блокт тавигдаж, үлдсэн блок задаргаагүй үлддэг
   * байв. «Тавих» энэ замд зөвхөн задаргаа бүрэн, тэнцсэн (`mvOk`) үед л хүрнэ. Обьёмгүй ажилд урьдын адил.
   */
  const stepAll = takt > 0 && selB.size > 1 && total != null;
  const obBlks = takt > 0 && !stepAll ? [blk] : [...selB];
  /* 2026-12-01 (F17): «Задаргааг огноотой хамт шилжүүлэх» — эх муж → одоогийн огноо руу `remapMonths` (нийлбэр хадгалагдана).
     ЗӨВХӨН товч дарахад; огноо солигдоход автоматаар БИШ (мужаас гарсан сарын утга урьдын адил хасагдаж харагдана). */
  const sfSpan = shiftFrom ? shiftFrom.span : own ?? null;
  const sfMonths = shiftFrom ? shiftFrom.months : months;
  const sfRes = shiftFrom ? shiftFrom.res ?? res : res;
  /* Зөвхөн огноо эх мужаас ӨӨР үед л бодогдоно (React Compiler өөрөө санана — гар `useMemo` хэрэггүй) */
  const sfTo = dEdit && total != null && sfSpan && ms1 != null && ms2 != null && !bad && !spanLong
    && (sfSpan.start !== ms1 || sfSpan.end !== ms2) && sumMonths(sfMonths) > 0
    ? remapMonths(sfMonths, sfSpan, { start: ms1, end: ms2 }) : null;
  const canShiftSplit = !!sfTo && !sameMonths(sfTo, mv);
  const shiftSplit = () => {
    if (!sfTo || !sfSpan || ms1 == null || ms2 == null) return;
    const to = { start: ms1, end: ms2 };
    setPctTxt(new Map());
    setMvBadK(null);
    setMv(new Map(sfTo));
    /* Нөөц — зөвхөн урт хэвээр шилжсэн үед (сарын зөрүүгээр); урт өөрчлөгдсөн бол хөндөхгүй */
    if (!xLock && to.end - to.start === sfSpan.end - sfSpan.start) setMr(shiftRes(to, sfSpan, sfRes));
  };
  /** Бодит огноо тавигдах блокууд (2026-09-29) — сонгосон бүгд, алхамаас үл хамаарна */
  const actBlks = [...selB];

  const apply = () => {
    if (depsTooLong) return;
    if (spanLong) return;
    if (r.group) { if (depsDirty) onApply(null, dl, null, null, null, [blk], [blk]); onClose(); return; }
    if (ms1 == null || ms2 == null || bad) {
      /* Огноо буруу ч УЯЛДАА · бодит огноо · нөөцийг дангаар нь тавьж болно —
         төлөвлөгөөт огноог хөндөхгүй */
      if (depsDirty || extraDirty) { onApply(null, depsDirty ? dlOut : null, null, actArg, resArg, obBlks, actBlks); onClose(); }
      return;
    }
    if (depsOnly) { onApply(null, depsDirty ? dlOut : null, null, actArg, resArg, obBlks, actBlks); onClose(); return; }
    if (extraOnly) {
      onApply(null, depsDirty ? dlOut : null, null, actArg, resArg, obBlks, actBlks); onClose(); return;
    }
    if (!mvOk) return;
    const next = r.spans.slice();
    const len = spanDays({ start: ms1, end: ms2 });
    for (const b of selB) {
      const shift = takt > 0 ? (b - blk) * takt * DAY : 0;
      next[b] = b === blk ? { start: ms1, end: ms2 } : { start: ms1 + shift, end: endOf(ms1 + shift, len) };
    }
    /* 2026-12-01 (U4 · C29 · F18): алхамтай үед бусад блокийн задаргаа өдрийн хувиар шилжиж хамт явна */
    const st = stepAll ? stepSplits({ start: ms1, end: ms2 }, takt, blk, [...selB], obArg.months, obArg.res) : null;
    const ob = st ? { ...obArg, byBlk: st.byBlk, ...(obArg.res ? { resByBlk: st.resByBlk } : {}) } : obArg;
    onApply(next, depsDirty ? dlOut : null, ob, actArg, resArg, obBlks, actBlks);
    onClose();
  };

  /**
   * ИДЭВХТЭЙ БЛОКИЙН ЗАДАРГААГ СОНГОСОН БЛОКУУДАД АЛХМААР ШИЛЖҮҮЛЖ ХУУЛАХ (2026-10-08).
   * Алхам > 0 үед «Тавих» сарын задаргааг ЗӨВХӨН идэвхтэй блокт тавьдаг (`obBlks`) —
   * 22 блокт нэг ижил ажлын саруудыг гараар дахин бөглөх хэрэгтэй байв.
   */
  const copyTargets = takt > 0 ? [...selB].filter((b) => b !== blk).sort((x, y) => x - y) : [];
  const copyOff = !mvOk || ms1 == null || ms2 == null || bad || spanLong || mv.size === 0;
  const copyShifted = async () => {
    if (copyOff || r.group || !copyTargets.length || ms1 == null || ms2 == null) return;
    if (!(await askConfirm(tr('Идэвхтэй блокийн сарын задаргааг сонгосон {0} блокт алхмаар шилжүүлж хуулах уу? Тэдгээр блокийн одоогийн задаргаа дарагдана.', num(copyTargets.length)), { ok: tr('Хуулах') }))) return;
    /* 2026-12-01 (C29 · F18): сарыг БАЙРЛАЛААР (i-р сар → i-р сар) биш ӨДРИЙН ХУВИАР буулгана (`stepSplits` → `remapMonths`) —
       урьд нь шилжсэн блокийн шинэ сар хоосон үлдэж, задаргаа огноотойгоо таарахгүй байв (01-16…02-15 50/50, алхам 15 →
       01-31…03-02 мөн 50/50, 3-р сар алга). Хүн хүч, машин механизм мөн шилжиж хамт хуулагдана (`resByBlk`). */
    const next = r.spans.slice();
    const st = stepSplits({ start: ms1, end: ms2 }, takt, blk, copyTargets, mv, obArg.res);
    if (!st.byBlk.size) return;
    for (const [b, sp] of st.spans) next[b] = sp;
    const blks = [...st.byBlk.keys()];
    onApply(next, null, { months: null, res: null, byBlk: st.byBlk, ...(obArg.res ? { resByBlk: st.resByBlk } : {}) }, null, null, blks, blks);
  };

  const gpSum = mKeys.reduce((acc, k) => acc + (gp.get(k) ?? 0), 0);
  /*
   * САРЫН ХУВЬ АВТОМАТ (2026-11-16, хэрэглэгч: «автоматаар гарч ирнэ, гараар засах боломжтой») — огноо оруулмагц сар бүрт
   * жигд хувь бөглөгдөнө. Нээхэд хадгалсан хувь (нийлбэр 100) байвал хэвээр; гараар засаагүй бол огноо солигдоход дахин.
   */
  const [gpSig, setGpSig] = useState<string | null>(null);
  const mSig = mKeys.join(',');
  if (gEdit && !gpTouched && mKeys.length > 0 && gpSig !== mSig) {
    setGpSig(mSig);
    if (gpSig !== null || Math.abs(gpSum - 100) > 0.005) setGp(evenPct(mKeys));
  }
  const gpOk = gEdit && ms1 != null && ms2 != null && !bad && !spanLong && badTxt.size === 0
    && mKeys.length > 0 && Math.abs(gpSum - 100) <= 0.005;
  /** Загвар хуулах — сонгосон бүлгүүд ба бүлэг хоорондын алхам (хоног) */
  const [cpSel, setCpSel] = useState<Set<number>>(new Set());
  const [cpStep, setCpStep] = useState('0');
  const cpStepN = Number(cpStep);
  const cpOk = cpSel.size > 0 && /^-?\d{1,4}$/.test(cpStep.trim()) && Math.abs(cpStepN) <= MAX_DAYS;
  /** Урьдчилан харах — хувь 100% болсон үед л (тараалттай ижил оролт) */
  const gPrev = useMemo(
    () => (gpOk && groupPreview && ms1 != null && ms2 != null
      ? groupPreview({ start: ms1, end: ms2 }, new Map(mKeys.map((k) => [k, gp.get(k) ?? 0])))
      : null),
    [gpOk, groupPreview, ms1, ms2, mKeys, gp],
  );
  const planGroup = async () => {
    if (!gpOk || !onPlanGroup || ms1 == null || ms2 == null) return;
    /* 2026-11-05: том бүлэг (зөвхөн дэд бүлэгтэй) — доторх дэд бүлгүүдийн өмнөх төлөвлөлт дарагдахыг ил анхааруулна */
    const ask = groupSub
      ? tr('Том бүлэг: доторх бүх дэд бүлгийн ажлуудад өмнө тавьсан огноо ба сарын обьём {0} блокт дарагдана. Үргэлжлүүлэх үү?', num(selB.size))
      : tr('Бүлгийн доторх ажлуудын огноо ба сарын обьём {0} блокт дарагдана. Үргэлжлүүлэх үү?', num(selB.size));
    if (!(await askConfirm(ask, { ok: tr('Тараах'), ...(groupSub ? { danger: true } : {}) }))) return;
    onPlanGroup({ start: ms1, end: ms2 }, new Map(mKeys.map((k) => [k, gp.get(k) ?? 0])), [...selB]);
    onClose();
  };

  const clear = async () => {
    const nB = selB.size;
    if (nB > 1 && !onUndo && !(await askConfirm(tr('{0} блокийн огноо ба сарын задаргаа арилна. Үргэлжлүүлэх үү?', num(nB)), { danger: true, ok: tr('Арилгах') }))) return;
    const next = r.spans.slice();
    for (const b of selB) next[b] = null;
    const undo = onUndo?.();
    onApply(next, null, { months: new Map(), res: new Map() }, null, null, [...selB], [...selB]);
    onClose();
    if (undo) void toastUndo(tr('{0} блокийн огноо ба сарын задаргаа арилгав.', num(nB)), undo);
  };

  const applyWhy: string | undefined = depsTooLong ? tr('Уялдааны бичиглэл талбарт багтахгүй ({0} > {1} тэмдэгт)', num(hamLen), num(HAM_MAX))
    : spanLong ? tr('Үргэлжлэх хугацаа {0} хоногоос урт байж болохгүй', num(MAX_DAYS))
    : mvOk || depsOnly || extraOnly || ms1 == null || ms2 == null || bad ? undefined
    : !mvBal ? tr('Сарын обьёмын нийлбэр нийт обьёмтой тэнцээгүй')
    : tr('Хоосон сар бий — ажил хийхгүй сард 0 бичнэ үү');

  const applyOff = depsTooLong ? true
    : r.group
    ? !depsDirty
    : aBad || badTxt.size > 0 || durBad || spanLong ? true
    : (depsOnly || extraOnly) ? false
    : (ms1 == null || ms2 == null || bad) ? (!depsDirty && !extraDirty)
    : !mvOk;
  const onEnter = (e: KEvt<HTMLDivElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.defaultPrevented || e.nativeEvent.isComposing) return;
    const el = e.target as HTMLElement;
    if (el.closest('textarea, button, select, a')) return;
    if (el.closest('[role="dialog"]') !== mdRef.current) return;
    if (!canEdit || applyOff) return;
    e.preventDefault();
    apply();
  };

  return (
    <div className={h.mdBack} role="presentation"
      onPointerDown={(e) => { downOnBack.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        const ok = downOnBack.current && e.target === e.currentTarget;
        downOnBack.current = false;
        if (ok) tryClose();
      }}>
      <div ref={mdRef} className={h.md} role="dialog" aria-modal="true"
        onKeyDown={onEnter}
        onClick={(e) => e.stopPropagation()}>
        <header className={h.mdHead}>
          <span className={h.mdNo}>{r.no}</span>
          <b className={h.mdWork}>{fixCyr(r.work) || tr('(нэргүй)')}</b>
          <button type="button" className={h.mdX} onClick={tryClose} aria-label={tr('Хаах')}>×</button>
        </header>

        {/* ── БЛОКУУД — ОЛНООР СОНГОНО (2026-09-24). Идэвхтэй (тод) блокийн
            огноо/сар суурь болно; сонгосон бүх блокт ижил тавигдана. */}
        <div className={h.mdBlks}>
          <span className={h.mdField}>{tr('Блокууд')}</span>
          {blocks.map((b, k) => {
            const bad = chipBad(k);
            return (
              <button type="button" key={b}
                className={`${h.mdChip} ${selB.has(k) ? h.mdChipOn : ''} ${k === blk ? h.mdChipAct : ''} ${bad ? h.mdChipBad : ''}`}
                aria-pressed={selB.has(k)}
                title={[
                  k === blk ? tr('Идэвхтэй блок — огноо, сарын суурь эндээс') : '',
                  bad ? tr('Энэ блокийн сарын задаргааны нийлбэр обьёмтой тэнцэхгүй') : '',
                  /* 2026-12-01 (U5): дарахад юу болохыг ил хэлнэ — нэг даралт сонголтод нэмнэ/хасна, нээхгүй */
                  canPick && k !== blk
                    ? (selB.has(k)
                      ? tr('Сонгогдсон — «Тавих» дарвал идэвхтэй блокийн огноо, задаргаагаар дарагдана. Дарвал сонголтоос хасна')
                      : tr('Дарвал сонголтод нэмнэ (нээхгүй). Энэ блокийг нээхийн тулд «Идэвхтэй блок» жагсаалтаас сонгоно'))
                    : '',
                ].filter(Boolean).join(' · ') || undefined}
                onClick={() => toggleB(k)}>
                {bad ? `⚠ ${b}` : b}
              </button>
            );
          })}
          {canPick && blocks.length > 1 && (
            <>
              <button type="button" className={h.tlZoomB}
                onClick={() => setSelB(new Set(blocks.map((_, k) => k)))}>{tr('Бүгд')}</button>
              <button type="button" className={h.tlZoomB}
                title={tr('Сонголтыг цуцалж зөвхөн идэвхтэй блокийг үлдээнэ — огноо, задаргааг арилгахгүй')}
                onClick={() => setSelB(new Set([blk]))}>{tr('Зөвхөн идэвхтэй блок')}</button>
              {/* 2026-12-01 (U5): идэвхтэй блокийг шууд солих тусдаа үйлдэл — чипийн нэг даралт сонголтод нэмдэг хэвээр */}
              <label className={h.mdBlkAct}>
                {tr('Идэвхтэй блок')}
                <select className={`${h.select} ${h.mdBlkSel}`} value={blk}
                  title={tr('Сонгосон блокийн огноо, сарын задаргааг нээнэ — сонголт зөвхөн тэр блок болно')}
                  onChange={(e) => void switchBlk(Number(e.target.value))}>
                  {blocks.map((b, k) => <option key={b} value={k}>{chipBad(k) ? `⚠ ${b}` : b}</option>)}
                </select>
              </label>
            </>
          )}
          {selB.size > 1 && (
            <span className={h.mdParWork}>
              {/* 2026-12-01 (U4): «Тавих» яг юуг хэдэн блокт тавихыг хэлнэ */}
              {!dEdit || takt <= 0 ? tr('{0} блокт тавина', num(selB.size))
                : stepAll ? tr('огноо, сарын обьём, хүн хүч, машин механизм {0} блокт алхмаар шилжиж тавигдана', num(selB.size))
                : tr('огноо {0} блокт алхмаар шилжиж тавигдана', num(selB.size))}
            </span>
          )}
        </div>

        {pspan && (
          <p className={h.mdPar}>
            {tr('Бүлгийн муж')}: <b className="num">{msToDay(pspan.start)}</b>
            {' → '}<b className="num">{msToDay(pspan.end)}</b>
            {par?.work ? <span className={h.mdParWork}> · {fixCyr(par.work)}</span> : null}
            {dEdit && (a !== msToDay(pspan.start) || z !== msToDay(pspan.end)) && (
              <button type="button" className={h.mdSnap}
                onClick={() => { setA(msToDay(pspan.start)); setZ(msToDay(pspan.end)); }}>
                {tr('мужаар нь авах')}
              </button>
            )}
          </p>
        )}

        {/* ── ОГНОО — ХОЁР БАГАНА (2026-09-24, хэрэглэгч): «Төлөвлөгөөт» (эхлэх ·
            дуусах · үргэлжлэх — засагдана) ба «Бодит» (эхэлсэн · дууссан ·
            үргэлжлэх — бодогдоно). Бодит нь БҮРТГЭЛ: гинж, бүлгийн муж, сарын
            задаргаанд нөлөөлөхгүй; хагас (эхэлсэн, дуусаагүй) хэвийн; бүлэгт зөвхөн
            харагдана (хүүхдийн MIN/MAX); талбаргүй үйлчилгээнд багана гарахгүй. */}
        {dragged && canEdit && (
          <p className={h.mdWarn} role="status">
            {tr('Хаавал чирэлт буцна')}
            {onKeep && (
              <>
                {' · '}
                <button type="button" className={h.mdSnap} onClick={onKeep}
                  title={tr('Чирсэн огноог сарын задаргаа шаардалгүй үлдээж цонхыг хаана')}>
                  {tr('Огноог үлдээх')}
                </button>
              </>
            )}
          </p>
        )}
        <div className={h.mdCols} data-md-dates="">
          <div className={h.mdCol}>
            <div className={h.mdColHead}>{tr('Төлөвлөгөөт')}</div>
            <label className={h.mdField}>
              {tr('Эхлэх')}
              <DateField value={a} disabled={!dEdit && !gEdit} label={tr('Эхлэх')}
                onChange={onStart} onBad={markBad('a')} />
            </label>
            <label className={h.mdField}>
              {tr('Дуусах')}
              <DateField value={z} disabled={!dEdit && !gEdit} label={tr('Дуусах')}
                onChange={setZ} onBad={markBad('z')} />
            </label>
            <label className={h.mdField}>
              {tr('Үргэлжлэх')}
              <span className={h.mdDays}>
                <input type="number" min={1} max={MAX_DAYS} step={1}
                  className={`${h.numIn}${durBad ? ` ${h.dateBad}` : ''}`} value={durTxt}
                  aria-invalid={durBad}
                  disabled={(!dEdit && !gEdit) || ms1 == null}
                  placeholder={ms1 == null ? '—' : ''}
                  aria-label={tr('Үргэлжлэх хоног')}
                  title={ms1 == null ? tr('Эхлэх огноог эхлээд сонгоно') : tr('Хоног бичихэд дуусах огноо автоматаар бодогдоно')}
                  onChange={(e) => onDur(e.target.value)} />
                {' '}{tr('хоног')}
              </span>
            </label>
            {bad && <span className={h.mdDays}><b className={h.mdBad}>{tr('Дуусах нь эхлэхээс өмнө')}</b></span>}
            {durBad && <span className={h.mdDays}><b className={h.mdBad}>{tr('Үргэлжлэх хоног 1-ээс {0} хүртэлх бүхэл тоо байна', num(MAX_DAYS))}</b></span>}
            {spanLong && !durBad && <span className={h.mdDays}><b className={h.mdBad}>{tr('Үргэлжлэх хугацаа {0} хоногоос урт байж болохгүй', num(MAX_DAYS))}</b></span>}
            {!r.group && geree && ms1 != null && ms2 != null && !bad && (ms1 < geree.start || ms2 > geree.end) && (
              <span className={h.mdWarn} role="status">
                {tr('Гэрээний хугацаанаас ({0} — {1}) гарч байна', msToDay(geree.start), msToDay(geree.end))}
              </span>
            )}
          </div>
          {hasActual && (
            <div className={h.mdCol}>
              <div className={h.mdColHead}>{tr('Бодит')}</div>
              <label className={h.mdField}>
                {tr('Эхэлсэн')}
                <DateField value={aa} disabled={!dEdit || !!xLock} label={tr('Эхэлсэн')}
                  onChange={(v) => { setAa(v); setActTouched(true); }} onBad={markBad('aa')} />
              </label>
              <label className={h.mdField}>
                {tr('Дууссан')}
                <DateField value={az} disabled={!dEdit || !!xLock} label={tr('Дууссан')}
                  onChange={(v) => { setAz(v); setActTouched(true); }} onBad={markBad('az')} />
              </label>
              {aBad && <span className={h.mdDays}><b className={h.mdBad}>{tr('Бодит дууссан нь эхэлснээс өмнө')}</b></span>}
              {xLock && canEdit && <span className={h.mdWarn} role="status">{xLock}</span>}
            </div>
          )}
        </div>
        {badTxt.size > 0 && (
          <span className={h.mdDays}><b className={h.mdBad}>{tr('Огноо буруу — жишээ: 2026-10-04')}</b></span>
        )}


        {planLock && <p className={h.mdPar}>{planLock}</p>}
        {r.group && !gEdit && !planLock && (
          <p className={h.mdPar}>
            {tr('Бүлгийн хугацаа нь доторх ажлуудынхаа хамгийн эрт эхлэх — хамгийн сүүл дуусахаар ӨӨРӨӨ бодогдоно. Гараар засахгүй: ажлуудаа зөөвөл бүлэг дагана.')}
          </p>
        )}
        {r.group && canEdit && onShiftGroup && (() => {
          const nv = Number(shiftTxt);
          const ok = /^[+-]?\d{1,4}$/.test(shiftTxt.trim()) && nv !== 0 && Math.abs(nv) <= MAX_DAYS;
          return (
            <p className={h.mdPar}>
              <label className={h.mdField}>
                {tr('Бүлгийг шилжүүлэх')}
                <input type="number" step={1} min={-MAX_DAYS} max={MAX_DAYS} className={h.numIn} value={shiftTxt}
                  aria-label={tr('Бүлгийг шилжүүлэх хоног')}
                  title={tr('Доторх бүх ажлын огноог сонгосон блокуудад N хоногоор зөөнө (сөрөг = урагш)')}
                  onChange={(e) => setShiftTxt(e.target.value)} />
                {' '}{tr('хоног')}
              </label>
              {' '}
              <button type="button" className={h.tlZoomB} disabled={!ok}
                onClick={() => { if (!ok) return; onShiftGroup(Math.trunc(nv), [...selB]); onClose(); }}>
                {tr('Шилжүүлэх')}
              </button>
              {selB.size > 1 && <span className={h.mdParWork}> {tr('{0} блокт', num(selB.size))}</span>}
            </p>
          );
        })()}
        {gEdit && (
          <div className={h.mdDeps}>
            <div className={h.mdDepsHead}>
              {tr('Бүлгээр төлөвлөх')}
              {groupMoney != null && <span className={h.mdDepsN}>{tr('мөнгөн дүн')} {money2(groupMoney)}</span>}
            </div>
            <p className={h.mdPar}>
              {tr('Дээрх эхлэх, дуусах огноо ба ажилтай сар бүрийн хувийг (нийлбэр 100%, хоосон сар 0%) оруулаад «Доторх ажилд тараах» дарна. Бүлгийн мөнгөн дүнгийн тэр хувь тухайн сард гүйцэтгэгдэнэ: доторх ажлууд мөрийн дарааллаар мөнгөн дүнгийнхээ хувиар энэ муруйг дүүргэж, тус бүр өөрийн эхлэх, дуусах огноо ба сарын обьёмтой болно.')}
            </p>
            {groupSub && (
              <p className={h.mdPar}>
                <b className={h.mdBad}>{tr('Том бүлэг — доторх дэд бүлгүүдийн бүх ажил мөрийн дарааллаар төлөвлөгдөнө; дэд бүлэг бүрд өмнө тавьсан огноо, сарын обьём дарагдана.')}</b>
              </p>
            )}
            {mKeys.length === 0 ? (
              <p className={h.mdPar}>{tr('Огноо оруулмагц сарууд өөрөө гарч ирнэ.')}</p>
            ) : (
              <div className={`${h.mdMonthGrid} ${h.mdPctGrid}`}>
                <span className={h.mdMonthHead}>{tr('Сар')}</span>
                <span className={h.mdMonthHead}>{tr('Хувь (%)')}</span>
                <span className={h.mdMonthHead}>{tr('Мөнгөн дүн')}</span>
                {mKeys.map((k) => (
                  <Fragment key={k}>
                    <span className={h.mdMonth}>{k}</span>
                    <input type="number" className={`${h.numIn} ${h.mdMonthIn}`} min={0} max={100} step="0.01"
                      value={gp.get(k) ?? ''} aria-label={tr('{0}-ны хувь', k)}
                      onChange={(e) => {
                        const t = e.target.value.trim();
                        const v = Number(t);
                        setGpTouched(true);
                        setGp((m) => {
                          const out = new Map(m);
                          if (t === '' || !Number.isFinite(v) || v < 0 || v > 100) out.delete(k);
                          else out.set(k, v);
                          return out;
                        });
                      }} />
                    <span className="num">{groupMoney != null && gp.has(k) ? money2(groupMoney * (gp.get(k) ?? 0) / 100) : '—'}</span>
                  </Fragment>
                ))}
                <span className={h.mdMonthTot}>{tr('Нийлбэр')}</span>
                <span className={`${h.mdMonthTot} num`}>{num(gpSum, 2)}%</span>
                <span className={`${h.mdMonthTot} num`}>{groupMoney != null ? money2(groupMoney * gpSum / 100) : '—'}</span>
              </div>
            )}
            {mKeys.length > 0 && !gpOk && (
              <p className={h.mdWarn}>
                {tr('Хувийн нийлбэр 100% байх ёстой (хоосон сар 0%)')}
              </p>
            )}
            {gPrev && gPrev.length > 0 && (
              <div className={h.mdPrev}>
                <div className={h.mdDepsHead}>{tr('Урьдчилан харах')}<span className={h.mdDepsN}>{num(gPrev.length)} {tr('ажил')}</span></div>
                <table className={h.mdPrevTbl}>
                  <thead>
                    <tr>
                      <th>{tr('№')}</th><th>{tr('Ажил')}</th><th>{tr('Эхлэх')}</th><th>{tr('Дуусах')}</th>
                      <th>{tr('Мөнгөн дүн')}</th><th>{tr('Сарын обьём')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gPrev.map((x, i) => (
                      <tr key={i}>
                        <td>{x.no}</td>
                        <td>{fixCyr(x.work)}</td>
                        <td className="num">{msToDay(x.span.start)}</td>
                        <td className="num">{msToDay(x.span.end)}</td>
                        <td className="num">{x.money != null ? money2(x.money) : '—'}</td>
                        <td className="num">{x.months ? [...x.months].filter(([, v]) => v > 0).map(([k, v]) => `${k}: ${num(v, 2)}`).join(' · ') : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {groupCopyTargets && groupCopyTargets.length > 0 && onCopyGroup && (
              <div className={h.mdPrev}>
                <div className={h.mdDepsHead}>{tr('Загвар хуулах')}<span className={h.mdDepsN}>{num(groupCopyTargets.length)} {tr('ижил бүлэг')}</span></div>
                <p className={h.mdPar}>{tr('Энэ бүлгийн одоогийн огноо ба сарын обьёмыг ижил бүтэцтэй бүлгүүдэд хуулна. Бүлэг бүр өмнөхөөсөө алхмын хоногоор хойш.')}</p>
                {groupCopyTargets.map((t) => (
                  <label key={t.oid} className={h.mdField}>
                    <input type="checkbox" checked={cpSel.has(t.oid)}
                      onChange={(e) => setCpSel((s) => { const x = new Set(s); if (e.target.checked) x.add(t.oid); else x.delete(t.oid); return x; })} />
                    {' '}{fixCyr(t.label)}
                  </label>
                ))}
                <p className={h.mdPar}>
                  <label className={h.mdField}>
                    {tr('Алхам')}
                    <input type="number" step={1} className={h.numIn} value={cpStep} onChange={(e) => setCpStep(e.target.value)}
                      aria-label={tr('Бүлэг хоорондын алхам (хоног)')} />
                    {' '}{tr('хоног')}
                  </label>
                  {' '}
                  <button type="button" className={h.tlZoomB} disabled={!cpOk}
                    onClick={async () => {
                      if (!cpOk) return;
                      if (!(await askConfirm(tr('{0} бүлгийн ажлуудын огноо ба сарын обьём дарагдана. Үргэлжлүүлэх үү?', num(cpSel.size)), { ok: tr('Хуулах') }))) return;
                      onCopyGroup(groupCopyTargets.map((t) => t.oid).filter((o) => cpSel.has(o)), Math.trunc(cpStepN), [...selB]);
                      onClose();
                    }}>
                    {tr('Хуулах')}
                  </button>
                </p>
              </div>
            )}
            <p className={h.mdPar}>
              <button type="button" className={h.save} disabled={!gpOk} onClick={() => void planGroup()}>
                {tr('Доторх ажилд тараах')}
              </button>
              {selB.size > 1 && <span className={h.mdParWork}> {tr('{0} блокт', num(selB.size))}</span>}
            </p>
          </div>
        )}
        {r.group && !gEdit && !groupSub && obyem && r.vol != null && r.vol > 0 && (
          <p className={h.mdPar}>
            {tr('Сарын обьём бүлэгт биш — доторх ажил тус бүрийн цонхонд сараар хуваана.')}
          </p>
        )}
        {r.group && groupSub && obyem && !gEdit && (
          <div className={h.mdDeps}>
            <div className={h.mdDepsHead}>
              {tr('Бүлгийн хураангуй')}
              {groupMoney != null && <span className={h.mdDepsN}>{tr('мөнгөн дүн')} {money2(groupMoney)}</span>}
            </div>
            <p className={h.mdPar}>
              {tr('Том бүлэг гараар төлөвлөгдөхгүй — огноо, сарын хувь ба мөнгө нь доторх жижиг бүлгүүдээс автоматаар бодогдоно. Жижиг бүлгээ нээж төлөвлөнө үү.')}
            </p>
            {groupCurve && groupCurve.size > 0 ? (
              <div className={`${h.mdMonthGrid} ${h.mdPctGrid}`}>
                <span className={h.mdMonthHead}>{tr('Сар')}</span>
                <span className={h.mdMonthHead}>{tr('Хувь (%)')}</span>
                <span className={h.mdMonthHead}>{tr('Мөнгөн дүн')}</span>
                {[...groupCurve].sort(([x], [y]) => (x < y ? -1 : 1)).filter(([, v]) => v > 0).map(([k, v]) => (
                  <Fragment key={k}>
                    <span className={h.mdMonth}>{k}</span>
                    <span className="num">{groupMoney ? `${num((v / groupMoney) * 100, 2)}%` : '—'}</span>
                    <span className="num">{money2(v)}</span>
                  </Fragment>
                ))}
                <span className={h.mdMonthTot}>{tr('Нийлбэр')}</span>
                <span className={`${h.mdMonthTot} num`}>{groupMoney ? `${num(([...groupCurve.values()].reduce((x, y) => x + y, 0) / groupMoney) * 100, 2)}%` : '—'}</span>
                <span className={`${h.mdMonthTot} num`}>{money2([...groupCurve.values()].reduce((x, y) => x + y, 0))}</span>
              </div>
            ) : (
              <p className={h.mdPar}>{tr('Доторх ажлууд сарын обьёмоор төлөвлөгдөөгүй байна.')}</p>
            )}
          </div>
        )}

        {/* ── ИРЭХ 7 ХОНОГИЙН ОБЬЁМ (2026-11-11) — шууд хадгална, ТТБ-ийн «Ирэх долоо хоног»-ийн төлөвлөгөөт хувьд орно ── */}
        {week && <WeekBox key={`${week.start}|${blk}`} {...week} negj={negj} />}

        {/* ── САРЫН ОБЬЁМ ── */}
        {total == null && !r.group && (
          <p className={h.mdPar}>
            {tr('«Обьём» хоосон тул сарын задаргаа хийгдэхгүй.')}
          </p>
        )}
        {total != null && (
          <div className={h.mdDeps}>
            <div className={h.mdDepsHead}>
              {tr('Сарын обьём')}
              <span className={h.mdDepsN}>
                {tr('нийт')} {num(total, 2)}{unitTxt}
              </span>
              {cost != null && <span className={h.mdDepsN}>{tr('мөнгөн дүн')} {money2(total * cost)}</span>}
            </div>
            {/* 2026-12-01 (F19): бодит гүйцэтгэл ба өнөөдрийг хүртэл төлөвлөсөн — дахин төлөвлөхөд харьцуулна. Сар тутмын бодит
                обьёмын эх ажлын түвшинд алга тул нийлбэр дүнгээр; хэмжигдээгүй гүйцэтгэл = 0%. */}
            {actPct !== undefined && (
              <p className={h.mdPar}>
                {tr('гүйцэтгэсэн')}: <b className="num">{num(total * actFrac, 2)}{unitTxt}</b> ({num(actFrac * 100, 2)}%)
                {' · '}{tr('өнөөдрийг хүртэл төлөвлөсөн')}: {planFrac == null ? '—' : (
                  <><b className="num">{num(total * planFrac, 2)}{unitTxt}</b> ({num(planFrac * 100, 2)}%)</>
                )}
              </p>
            )}

            {mKeys.length === 0 ? (
              <p className={h.mdPar}>
                {tr('Огноо оруулмагц сарууд өөрөө гарч ирнэ.')}
              </p>
            ) : (
              <>
                {/* ── САРЫН СҮЛЖЭЭ (2026-09-24): сар · обьём · хүн хүч · машин механизм.
                    12–32 мөр, дотроо гүйнэ (`mdMonthGrid`). Нөөцийн багана
                    хүснэгтийн талбар байхгүй ч БӨГЛӨГДӨНӨ (ноорог/илгээлтэд явна),
                    хадгалахад л алгасаж анхааруулна. */}
                {/* 2026-12-01: + «%» багана (F21 — хэрэглэгчийн бичсэн хувиас обьём бодогдоно), нэгж үнэ өгөгдвөл «Мөнгөн дүн»
                    (F22); нүд бүрд олон утга буулгана (U1), дугуй / ↑↓ утгыг өөрчлөхгүй (U2), Enter дараагийн сар (U6). */}
                <div className={h.mdMonthGrid} ref={gridRef} style={{ gridTemplateColumns: gridCols }}>
                  <span className={h.mdMonthHead}>{tr('Сар')}</span>
                  <span className={h.mdMonthHead}>%</span>
                  <span className={h.mdMonthHead}>{negj ? `${tr('Обьём')} (${negj})` : tr('Обьём')}</span>
                  {cost != null && <span className={h.mdMonthHead}>{tr('Мөнгөн дүн')}</span>}
                  <span className={h.mdMonthHead}>{tr('Хүн хүч')}</span>
                  <span className={h.mdMonthHead}>{tr('Машин механизм')}</span>
                  {mKeys.map((k) => (
                    <Fragment key={k}>
                      <span className={`${h.mdMonth}${actPct !== undefined && k < curMonth ? ` ${h.mdMonthPast}` : ''}`}
                        title={actPct !== undefined && k < curMonth ? tr('Өнгөрсөн сар') : undefined}>{k}</span>
                      <input
                        type="number"
                        className={`${h.numIn} ${h.mdMonthIn}`}
                        value={pctShown(k)}
                        disabled={vLock}
                        min={0}
                        max={100}
                        step="0.01"
                        aria-label={tr('{0}-ны хувь', k)}
                        title={tr('Нийт обьёмын хувь — бичихэд энэ сарын обьём бодогдоно')}
                        {...cellProps('p', k)}
                        onChange={(e) => applyPct(new Map([[k, e.target.value]]))}
                      />
                      <input
                        type="number"
                        className={`${h.numIn} ${h.mdMonthIn}`}
                        value={mv.get(k) ?? ''}
                        disabled={vLock}
                        min={0}
                        step="0.01"
                        aria-label={tr('{0}-ны обьём', k)}
                        placeholder={mFocus === k && mRest != null && mRest >= 0 ? num(mRest, 2) : undefined}
                        {...cellProps('v', k)}
                        onChange={(e) => {
                          const t = e.target.value.trim();
                          dropPct([k]);
                          setMvBadK(t !== '' && (!Number.isFinite(Number(t)) || Number(t) < 0) ? k : null);
                          setMv((m) => {
                            const out = new Map(m);
                            if (t === '') out.delete(k);
                            else {
                              const v = Number(t);
                              if (!Number.isFinite(v) || v < 0) out.delete(k);
                              else out.set(k, v);
                            }
                            return out;
                          });
                        }}
                      />
                      {cost != null && <span className="num">{mv.get(k) != null ? money2((mv.get(k) ?? 0) * cost) : '—'}</span>}
                      <input type="number" className={`${h.numIn} ${h.mdMonthIn}`} min={0} step={1}
                        value={mr.get(k)?.hun ?? ''} disabled={rLock}
                        aria-label={tr('{0}-ны хүн хүч', k)}
                        {...cellProps('h', k)}
                        onChange={(e) => setMrCell(k, 'hun', e.target.value)} />
                      <input type="number" className={`${h.numIn} ${h.mdMonthIn}`} min={0} step={1}
                        value={mr.get(k)?.mashin ?? ''} disabled={rLock}
                        aria-label={tr('{0}-ны машин механизм', k)}
                        {...cellProps('m', k)}
                        onChange={(e) => setMrCell(k, 'mashin', e.target.value)} />
                    </Fragment>
                  ))}
                  {/* 2026-12-01 (U3): нийлбэр ҮРГЭЛЖ бүтэн дүн — урьд нь фокустай сарыг хассан дүн гардаг байв */}
                  <span className={h.mdMonthTot}>{tr('Нийлбэр')}</span>
                  <span className={`${h.mdMonthTot} num`}>{num((mvSum / total) * 100, 2)}%</span>
                  <span className={`${h.mdMonthTot} num`}>{num(mvSum, 2)}</span>
                  {cost != null && <span className={`${h.mdMonthTot} num`}>{money2(mvSum * cost)}</span>}
                  <span className={`${h.mdMonthTot} num`}>{mrSum.hun != null ? num(mrSum.hun) : '—'}</span>
                  <span className={`${h.mdMonthTot} num`}>{mrSum.mashin != null ? num(mrSum.mashin) : '—'}</span>
                </div>
                {mvBadK != null && mKeys.includes(mvBadK) && mv.get(mvBadK) == null && (
                  <p className={h.mdWarn} role="alert">
                    {tr('{0}: сөрөг эсвэл буруу утга — нүд хоосон үлдлээ. 0 эсвэл эерэг тоо бичнэ үү.', mvBadK)}
                  </p>
                )}
                {xLock && canEdit && !hasActual && <p className={h.mdWarn} role="status">{xLock}</p>}
                {(resFields.hun === false || resFields.mashin === false) && mrHas && (
                  <p className={h.mdWarn}>
                    {tr('Сарын хүснэгтэд хүн хүч/машин механизмын талбар алга — сарын нөөц хадгалагдахгүй. Админд мэдэгдэнэ үү.')}
                  </p>
                )}

                {pasteMsg && <p className={h.mdWarn} role="status">{tr('Буулгалт')}: {pasteMsg}</p>}
                {/* 2026-12-01 (U3): төлөвийн мөр нүдэнд бичиж байх үед ч харагдана, бичих бүрд шинэчлэгдэнэ — урьд нь фокустай үед
                    нуугдаж, илүү/дутууг нүднээс гарсны дараа л мэддэг байв. «Үлдэгдлээр бөглөх» энэ мөрөнд (U6: гараас ч хүрнэ). */}
                <p className={mvOk ? h.mdPar : h.mdWarn}>
                  {tr('Нийлбэр')}: <b className="num">{num(mvSum, 2)}</b> / <span className="num">{num(total, 2)}{unitTxt}</span>
                  {mvOk ? (
                    <> · {tr('нийт обьёмтой тэнцэв')}</>
                  ) : (
                    <>
                      {' · '}
                      {mvBal ? tr('нийт обьёмтой тэнцэв') : (
                        <b className={h.mdBad}>
                          {mvDiff > 0 ? tr('{0}-аар илүү', num(mvDiff, 2)) : tr('{0} дутуу', num(-mvDiff, 2))}
                        </b>
                      )}
                      {!mvFull && (
                        <>
                          {' · '}
                          <b className={h.mdBad}>
                            {tr('хоосон сар: {0} — ажил хийхгүй сард 0 бичнэ үү', mvEmpty.join(', '))}
                          </b>
                        </>
                      )}
                    </>
                  )}
                  {mFocus != null && mRest != null && mRest > 0 && !vLock && mv.get(mFocus) !== mRest && (
                    <>
                      {' '}
                      <button type="button" className={h.mdSnap} data-md-rest=""
                        title={tr('{0}-д {1}-ийг тавина. Гараас: хоосон нүдэнд Enter эсвэл «=»', mFocus, num(mRest, 2))}
                        onMouseDown={(e) => e.preventDefault()}
                        onBlur={(e) => { if ((e.relatedTarget as HTMLElement | null)?.dataset?.mk == null) setMFocus(null); }}
                        onClick={() => { const k = mFocus; fillRest(k); cellEl('v', k)?.focus(); }}>
                        {tr('Үлдэгдлээр бөглөх')}
                      </button>
                      <span className={h.mdParWork}> {tr('хоосон нүдэнд Enter эсвэл «=»')}</span>
                    </>
                  )}
                  {/* 2026-12-01 (U7): нийлбэр тэнцсэн ч хоосон сар үлдсэн үед л — сар бүрд 0-ийг гараар бичихийн оронд нэг товч.
                      Хэрэглэгч өөрөө дарж баталгаажуулна; хоосон сар автоматаар 0 болохгүй. */}
                  {mvBal && !mvFull && !vLock && (
                    <>
                      {' '}
                      <button type="button" className={h.mdSnap} onClick={zeroEmpty}
                        title={tr('Хоосон үлдсэн сар бүрд 0 (ажил хийхгүй) гэж тавина: {0}', mvEmpty.join(', '))}>
                        {tr('Хоосон {0} сард 0 тавих', num(mvEmpty.length))}
                      </button>
                    </>
                  )}
                </p>
                {/* 2026-12-01 (F17): огноог зөөсөн үед задаргааг дагуулах — ЗӨВХӨН товчоор, автоматаар биш */}
                {canShiftSplit && (
                  <p className={h.mdPar}>
                    <button type="button" className={h.tlZoomB} onClick={shiftSplit}
                      title={tr('Сарын обьёмыг хуучин муж ({0} — {1})-аас шинэ огноо руу өдрийн хувиар буулгана — нийлбэр хадгалагдана', sfSpan ? msToDay(sfSpan.start) : '', sfSpan ? msToDay(sfSpan.end) : '')}>
                      {tr('Задаргааг огноотой хамт шилжүүлэх')}
                    </button>
                  </p>
                )}
                {dEdit && copyTargets.length > 0 && (
                  <p className={h.mdPar}>
                    <button type="button" className={h.tlZoomB} disabled={copyOff} onClick={() => void copyShifted()}
                      title={copyOff
                        ? tr('Эхлээд идэвхтэй блокийн сарын задаргааг бүрэн, нийлбэр тэнцүү бөглөнө')
                        : tr('Идэвхтэй блокийн саруудыг блок бүрийн алхмын шилжилтээр ({0} хоног × блокийн зөрүү) зөөж хуулна — дараа нь блок бүрийг шалгана уу', num(takt))}>
                      {tr('Идэвхтэй блокийн задаргааг сонгосон блокуудад алхмаар шилжүүлж хуулах')}
                    </button>
                    {' '}<span className={h.mdParWork}>{tr('{0} блокт', num(copyTargets.length))}</span>
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* ── УЯЛДАА ХОЛБООС ── */}
        {hasHam && (
          <div className={h.mdDeps}>
            <div className={h.mdDepsHead}>
              {tr('Уялдаа — урд ажлууд')}
              {dl.length > 0 && <span className={h.mdDepsN}>{num(dl.length)}</span>}
            </div>
            {dl.map((d, j) => (
              <div key={j} className={h.mdDepRow}>
                <DepPicker value={d.code} cands={cands} disabled={!canEdit || !!planLock}
                  onPick={(code) => setDl((v) => v.map((x, k) => (k === j ? { ...x, code } : x)))} />
                <select className={h.select} value={d.type} disabled={!canEdit || !!planLock}
                  title={tr('FS — урд ажил дуусмагц · SS — урд ажилтай зэрэг эхэлнэ')}
                  onChange={(e) => setDl((v) => v.map((x, k) => (k === j ? { ...x, type: e.target.value as DepType } : x)))}>
                  <option value="FS">{tr('дуусаад (FS)')}</option>
                  <option value="SS">{tr('зэрэг (SS)')}</option>
                </select>
                <LagInput value={d.lag} disabled={!canEdit || !!planLock}
                  onCommit={(n) => setDl((v) => v.map((x, k) => (k === j ? { ...x, lag: n } : x)))} />
                <span className={h.mdDepD}>{tr('хоног')}</span>
                {blocks.length > 1 && (
                  <select className={h.select} value={d.blk ?? ''} disabled={!canEdit || !!planLock}
                    title={tr('Аль блокт үйлчлэх — хоосон бол бүх блокт')}
                    onChange={(e) => setDl((v) => v.map((x, k) => {
                      if (k !== j) return x;
                      const { blk: _b, src: _s, ...rest } = x;
                      if (e.target.value === '') return rest;
                      const nb = Number(e.target.value);
                      return x.src != null && x.src !== nb ? { ...rest, blk: nb, src: x.src } : { ...rest, blk: nb };
                    }))}>
                    <option value="">{tr('бүх блок')}</option>
                    {blocks.map((name, b) => <option key={name} value={b}>{name}</option>)}
                    {d.blk != null && d.blk >= blocks.length && (
                      <option value={d.blk}>{tr('{0}-р блок алга', String(d.blk + 1))}</option>
                    )}
                  </select>
                )}
                {blocks.length > 1 && d.blk != null && (
                  <select className={h.select} value={d.src ?? ''} disabled={!canEdit || !!planLock}
                    aria-label={tr('Урд ажлын блок')}
                    title={tr('Урд ажлын аль блокийн огноогоор — хоосон бол ижил блок')}
                    onChange={(e) => setDl((v) => v.map((x, k) => {
                      if (k !== j) return x;
                      const { src: _s, ...rest } = x;
                      const sb = e.target.value === '' ? null : Number(e.target.value);
                      return sb == null || sb === x.blk ? rest : { ...rest, src: sb };
                    }))}>
                    <option value="">{tr('ижил блокоос')}</option>
                    {blocks.map((name, b) => <option key={name} value={b}>{tr('{0}-аас', name)}</option>)}
                  </select>
                )}
                {canEdit && !planLock && (
                  <button type="button" className={h.mdDepX} aria-label={tr('Уялдаа устгах')}
                    onClick={() => setDl((v) => v.filter((_, k) => k !== j))}>×</button>
                )}
              </div>
            ))}
            {!!hamKeep?.length && (
              <span className={h.mdParWork} title={tr('Энд дэмжигдээгүй MS Project бичиглэл — засагдахгүй, устгагдахгүй')}>
                {tr('Танигдаагүй бичиглэл (хэвээр хадгалагдана): {0}', hamKeep.join(', '))}
              </span>
            )}
            {canEdit && depsCopied && (
              <span className={h.mdParWork}>{tr('«Тавих» дарахад энэ блокийн уялдаа сонгосон {0} блокт хуулагдана', num(selB.size))}</span>
            )}
            {canEdit && depsTooLong && (
              <span className={h.mdParWork} role="alert">{tr('Уялдааны бичиглэл {0} тэмдэгт — талбарт {1} хүртэл багтана. Блок цөөлөх эсвэл бүх блокийг сонгож нэг уялдаа болгоно уу.', num(hamLen), num(HAM_MAX))}</span>
            )}
            {canEdit && !planLock && (
              <button type="button" className={h.tlZoomB} disabled={!cands.length}
                onClick={() => setDl((v) => [...v, { code: cands[0].code, type: 'FS', lag: 0 }])}>
                + {tr('Уялдаа нэмэх')}
              </button>
            )}
          </div>
        )}

        {dEdit && blocks.length > 1 && (
          <label className={h.mdField}>
            {tr('алхам (хоног)')}
            <input type="number" min={0} max={365} className={h.numIn} value={takt}
              aria-label={tr('Алхам')}
              title={tr('0 — сонгосон бүх блокт ижил огноо; N — идэвхтэй блокоос дараагийн блок бүр N хоногоор хойшилно')}
              onChange={(e) => onTakt(Math.min(365, Math.max(0, Math.trunc(Number(e.target.value)) || 0)))} />
            <span className={h.mdParWork}>{takt > 0 ? tr('блок бүр {0} хоногоор хойшилно', num(takt)) : tr('сонгосон блокт ижил огноо')}</span>
          </label>
        )}

        {canEdit && applyWhy && <p className={h.mdWarn} role="status">{tr('«Тавих» хаалттай')}: {applyWhy}</p>}
        <footer className={h.mdFoot}>
          {dEdit && (
            <button type="button" className={h.tlZoomB} onClick={() => void clear()}
              disabled={![...selB].some((b) => r.spans[b])}>
              {tr('Арилгах')}
            </button>
          )}
          <span className={h.spacer} />
          <button type="button" className={h.tlZoomB} onClick={tryClose}>{tr('Хаах')}</button>
          {canEdit && (
            <button type="button" className={h.save} onClick={apply} ref={applyBtn}
              disabled={applyOff}
              title={applyWhy}>
              {tr('Тавих')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
