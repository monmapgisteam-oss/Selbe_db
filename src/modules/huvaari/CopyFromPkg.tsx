'use client';

/**
 * БАГЦ ХООРОНД ХУУЛАХ ЦОНХ (2026-11-16) — өөр хуудасны 3-р давхрын бүлгүүдийн төлөвлөлтийг энэ хуудасны ижил нэртэй
 * бүлгүүдэд хоногийн шилжилттэйгээр тавина (`copyPkg.sourceUnitPlans` → `useGroupPlan.planGroups`).
 * 2026-12-01 (U8): хуулахаас ӨМНӨ урьдчилсан тоолол (`onCheck` — юу ч бичихгүй хуурай ажиллагаа): хэдэн бүлэг таарч,
 * хэдэн ажлын төлөвлөлт дарагдах, аль бүлгүүд таарахгүйг НЭРЭЭР нь үзүүлнэ; тоолол гарсны дараа л «Хуулах» идэвхжинэ.
 * Шилжүүлэх хоног буруу бол талбарын доор шалтгааныг бичнэ.
 */
import { useEffect, useRef, useState } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { num } from '@/lib/format';
import { useFocusTrap } from '@/lib/useFocusTrap';
import type { Pkg } from '@/modules/sheet/bagts.pkg';
import h from '../huvaari.module.css';
import { shiftOk, type CopyPlan } from './copyPkg';
import { useLatest } from './useLatest';

/** Урьдчилсан тоолол — `copyUnitItems`-ийн үр дүнгийн тоо ба нэрс (`items` хэрэггүй) */
export type CopyPreview = Pick<CopyPlan, 'groups' | 'works' | 'missNames' | 'noDate'>;

/** Жагсаалтад үзүүлэх нэрийн дээд тоо — үлдсэнийг «… ба өөр N» гэж тоогоор */
const NAMES_MAX = 30;

function Names({ title, names }: { title: string; names: readonly string[] }) {
  if (!names.length) return null;
  const rest = names.length - NAMES_MAX;
  return (
    <>
      <p className={h.mdWarn}>{title}</p>
      <ul className={h.mdPar} style={{ paddingLeft: 18, maxHeight: 132, overflowY: 'auto' }}>
        {names.slice(0, NAMES_MAX).map((x, i) => <li key={`${i}|${x}`}>{x}</li>)}
        {rest > 0 && <li>{tr('… ба өөр {0} бүлэг', num(rest))}</li>}
      </ul>
    </>
  );
}

export function CopyFromPkg({ pkgs, blocks, blk, onClose, onCopy, onCheck }: {
  /** Эх болох хуудсууд (энэ хуудаснаас бусад) */
  pkgs: readonly Pkg[];
  blocks: readonly string[];
  /** Идэвхтэй блок */
  blk: number;
  onClose: () => void;
  /** Хуулна — алдаа бол мессеж, амжилттай бол `null` */
  onCopy: (srcKey: string, shiftDays: number, allBlocks: boolean) => Promise<string | null>;
  /**
   * ХУУРАЙ АЖИЛЛАГАА (2026-12-01) — `onCopy`-той ижил аргументаар тоолно, ЮУ Ч БИЧИХГҮЙ. Алдаа бол мессеж (string).
   * Өгөөгүй бол урьдын адил шууд хуулна.
   */
  onCheck?: (srcKey: string, shiftDays: number, allBlocks: boolean) => Promise<CopyPreview | string>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);
  const [src, setSrc] = useState(pkgs[0]?.key ?? '');
  const [shift, setShift] = useState('0');
  const [all, setAll] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const shiftN = Number(shift);
  const shiftGood = shiftOk(shift);
  const allEff = all || blocks.length <= 1;
  /* Урьдчилсан тоолол — `key` нь ямар оролтод харгалзахыг хадгална (оролт өөрчлөгдвөл хуучин тоолол хүчингүй) */
  /* 2026-12-01 (хяналт): тоолол уншигдаагүй бол «Дахин оролдох» — урьд нь талбарыг өөрчилж байж л дахин тоолдог байв */
  const [tryN, setTryN] = useState(0);
  const want = onCheck && src && shiftGood ? `${src}|${Math.trunc(shiftN)}|${allEff ? 1 : 0}|${tryN}` : '';
  const [prev, setPrev] = useState<{ key: string; res: CopyPreview | string } | null>(null);
  const checkRef = useLatest(onCheck);
  useEffect(() => {
    if (!want) return;
    let dead = false;
    /* Хоног бичих бүрд эх багцыг дахин уншихгүйн тулд богино хүлээлт */
    const id = setTimeout(() => {
      const fn = checkRef.current;
      if (!fn) return;
      fn(src, Math.trunc(shiftN), allEff)
        .then((res) => { if (!dead) setPrev({ key: want, res }); })
        .catch(() => { if (!dead) setPrev({ key: want, res: tr('Урьдчилсан тоолол гарсангүй. Дахин оролдоно уу.') }); });
    }, 300);
    return () => { dead = true; clearTimeout(id); };
  }, [want, src, shiftN, allEff, checkRef]);
  const cur = prev && prev.key === want ? prev.res : null;
  const pv = cur && typeof cur !== 'string' ? cur : null;
  const checking = !!want && !cur;
  const ok = !!src && shiftGood && !busy && (!onCheck || (!!pv && pv.groups > 0));
  const run = async () => {
    if (!ok) return;
    setBusy(true);
    setErr('');
    try {
      const e = await onCopy(src, Math.trunc(shiftN), allEff);
      if (e) setErr(e); else onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={h.mdBack} role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={ref} className={h.md} role="dialog" aria-modal="true" aria-label={tr('Өөр багцаас хуулах')}
        onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <header className={h.mdHead}>
          <b className={h.mdWork}>{tr('Өөр багцаас хуулах')}</b>
          <button type="button" className={h.mdX} onClick={onClose} disabled={busy} aria-label={tr('Хаах')}>×</button>
        </header>
        <p className={h.mdPar}>
          {tr('Сонгосон багцын 3-р давхрын бүлгүүдийн огноо ба сарын хувийг энэ хуудасны ижил нэртэй бүлгүүдэд тавина. Тэдгээр бүлгийн одоогийн төлөвлөлт дарагдана.')}
        </p>
        <div className={h.mdDepRow}>
          <label className={h.mdField}>
            {tr('Эх багц')}{' '}
            <select id="cp-src" className={h.select} value={src} disabled={busy} onChange={(e) => { setErr(''); setSrc(e.target.value); }}>
              {pkgs.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </label>
        </div>
        <div className={h.mdDepRow}>
          <label className={h.mdField}>
            {tr('Шилжүүлэх')}{' '}
            <input id="cp-shift" type="number" step={1} min={-9999} max={9999} className={h.numIn} value={shift} disabled={busy}
              aria-invalid={!shiftGood} aria-describedby={shiftGood ? undefined : 'cp-shift-err'}
              onChange={(e) => { setErr(''); setShift(e.target.value); }} />{' '}
            {tr('хоног')}
          </label>
        </div>
        {!shiftGood && <p id="cp-shift-err" className={h.mdWarn} role="alert">{tr('Шилжүүлэх хоног: −9999…9999 хүртэлх бүхэл тоо бичнэ.')}</p>}
        {blocks.length > 1 && (
          <div className={h.mdDepRow}>
            <label className={h.mdField}>
              <input type="radio" name="cp-blk" checked={all} disabled={busy} onChange={() => { setErr(''); setAll(true); }} /> {tr('бүх блок')}
            </label>
            <label className={h.mdField}>
              <input type="radio" name="cp-blk" checked={!all} disabled={busy} onChange={() => { setErr(''); setAll(false); }} /> {tr('зөвхөн {0}', blocks[blk] ?? '')}
            </label>
          </div>
        )}
        {onCheck && (
          <div aria-live="polite">
            {checking && <p className={h.mdPar}>{tr('Урьдчилан тоолж байна…')}</p>}
            {typeof cur === 'string' && (
              <p className={h.mdWarn} role="alert">
                {cur}{' '}
                <button type="button" className={h.tlZoomB} disabled={busy} onClick={() => setTryN((x) => x + 1)}>{tr('Дахин оролдох')}</button>
              </p>
            )}
            {pv && (
              <>
                <p className={h.mdPar}>
                  {pv.groups > 0
                    ? <b>{tr('{0} бүлэг таарна — {1} ажлын одоогийн төлөвлөлт дарагдана.', num(pv.groups), num(pv.works))}</b>
                    : <b>{tr('Нэг ч бүлэг таарсангүй — хуулах зүйл алга.')}</b>}
                </p>
                <Names title={tr('Эх багцад ижил нэртэй, огноотой бүлэг олдоогүй — {0} бүлэг хөндөгдөхгүй:', num(pv.missNames.length))} names={pv.missNames} />
                <Names title={tr('Эх багцын бүлэг сонгосон блокт огноогүй — {0} бүлэг хөндөгдөхгүй:', num(pv.noDate.length))} names={pv.noDate} />
              </>
            )}
          </div>
        )}
        {err && <p className={h.mdWarn} role="alert">{err}</p>}
        <footer className={h.mdFoot}>
          <button type="button" className={h.save} disabled={!ok} onClick={() => void run()}>
            {busy ? tr('Хуулж байна…') : tr('Хуулах')}
          </button>
        </footer>
      </div>
    </div>
  );
}
