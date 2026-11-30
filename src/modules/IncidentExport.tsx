'use client';

/**
 * ОСОЛ, ЗӨРЧЛИЙН ТАЙЛАН ТАТАХ ЦОНХ (2026-11-30, хэрэглэгч: «осол зөрчлийн мэдээллийг тайлан татах хэсэгт оруулмаар, тайлан
 * нь татагддаг байх»). «Тайлан татах»-ын асуумжийн жагсаалтын «Осол, зөрчил» хавтангаас нээгдэнэ (`UzlegExport`).
 * «Үл нийцлийн мэдээлэл»-ийн цонхтой (`ActionExport`) ижил алхам, загвар:
 *
 *   1. Хугацаа       — сүүлийн 7 хоног · сүүлийн сар · огноо сонгох · бүгд (ослын огноо `field_22`)
 *   2. Багц          — олон сонголт (хоосон = бүх багц), хугацаандаа тоотой
 *   3. Осол / зөрчил — олон сонголт (хоосон = бүгд)
 *   Формат           — PDF (нийт → төрлөөр чарт → дэлгэрэнгүй, зурагтай) эсвэл Excel («Осол, зөрчил» хуудас, зурагтай)
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { t as tr } from '@/lib/i18nCore';
import { useFocusTrap } from '@/lib/useFocusTrap';
import { ubDayKey } from '@/lib/ceo/workforce';
import { num } from '@/lib/format';
import { friendlyError } from '@/components/ui';
import { renderPdfBase64, download } from '@/lib/emailReport';
import { getAuth } from '@/lib/draftRemote';
import { devToken } from '@/lib/authToken';
import { loadIncidents, incKindClass, INC_KIND_HUE, type Inc, type IncKindClass } from '@/lib/habeaIncident';
import { buildIncidentPdf, buildIncidentXlsx, incidentPdfRefs, loadIncidentPhotos } from '@/lib/incidentReport';
import { loadPhotoImages } from '@/lib/uzlegReport';
import { XLSX_MIME } from '@/lib/xlsx';
import { ACTION_WINDOW_DAYS, ubWindowStart } from '@/lib/habeaStage';
import { habeaPkgLabel } from './habeaUzleg';
import x from './uzlegExport.module.css';

const dayStr = (d: number) => ubDayKey(d);
const dayStart = (v: string) => Date.parse(`${v}T00:00:00+08:00`);
const dayEnd = (v: string) => Date.parse(`${v}T23:59:59.999+08:00`);

type Preset = 'w' | 'm' | 'custom' | 'all';
const PRESETS: { key: Preset; label: () => string }[] = [
  { key: 'w', label: () => tr('Сүүлийн 7 хоног') },
  { key: 'm', label: () => tr('Сүүлийн сар') },
  { key: 'custom', label: () => tr('Огноо сонгох') },
  { key: 'all', label: () => tr('Бүгд') },
];
const KINDS: IncKindClass[] = ['osol', 'near', 'zurchil', 'none'];
const kindLabel = (k: IncKindClass) => (k === 'osol' ? tr('Осол') : k === 'near' ? tr('Осол дөхсөн') : k === 'zurchil' ? tr('Зөрчил') : tr('Төрөл заагаагүй'));
/** Багцын чип — хуудасны түлхүүрээр (`bagtsK`, «Багц 2.1» ба «Багц-2.1» нэг), нэр нь анх таарсан бичиглэлээр */
const pkgKeyOf = (r: Inc) => r.bagtsK || '—';

export function IncidentExportDialog({ scope = null, onClose, onBack }: {
  /** ХАБЭА харах хүрээ (`habeaPkgKey`) — `null` = бүх багц */
  scope?: readonly string[] | null;
  onClose: () => void; onBack?: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  useFocusTrap(boxRef, true);
  const [now] = useState(() => Date.now());
  const today = dayStr(now);
  const [items, setItems] = useState<Inc[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [preset, setPreset] = useState<Preset>('m');
  const [from, setFrom] = useState(() => dayStr(ubWindowStart(now, ACTION_WINDOW_DAYS)));
  const [to, setTo] = useState(today);
  const [pkgs, setPkgs] = useState<string[]>([]);
  const [kinds, setKinds] = useState<IncKindClass[]>([]);
  const [fmt, setFmt] = useState<'pdf' | 'xlsx'>('pdf');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const auth = await getAuth();
      if (!auth && !devToken()) throw new Error(tr('Үзлэгийн маягтыг зөвхөн нэвтэрсэн хэрэглэгч харна — порталд нэвтэрнэ үү.'));
      return loadIncidents();
    })()
      .then((d) => { if (alive) setItems(d); })
      .catch((e: unknown) => { if (alive) setLoadErr(friendlyError(e)); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [busy, onClose]);

  const pickPreset = (p: Preset) => {
    setPreset(p); setDone(''); setErr('');
    if (p === 'w') { setFrom(dayStr(now - 6 * 86_400_000)); setTo(today); }
    if (p === 'm') { setFrom(dayStr(ubWindowStart(now, ACTION_WINDOW_DAYS))); setTo(today); }
  };

  /* Эрхийн хүрээ → хугацаа → багц → осол/зөрчил; чип бүрийн тоо нь өөрийнхөө өмнөх шатаар */
  const mine = useMemo(
    () => (!items ? [] as Inc[] : scope ? items.filter((r) => scope.includes(r.bagtsK)) : items),
    [items, scope],
  );
  /* Багцын нэр — БҮХ хугацааны бүртгэлээс: сонгосон багц энэ хугацаанд бүртгэлгүй болсон ч түлхүүр биш нэрээрээ харагдана */
  const pkgLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of mine) {
      const k = pkgKeyOf(r);
      if (!m.has(k)) m.set(k, r.bagtsRaw && r.bagtsRaw !== '—' ? tr(habeaPkgLabel(r.bagtsRaw)) : tr('Багц заагаагүй'));
    }
    return m;
  }, [mine]);
  const inRange = useMemo(() => {
    if (preset === 'all') return mine;
    const a = dayStart(from); const b = dayEnd(to);
    return mine.filter((r) => r.d > 0 && r.d >= a && r.d <= b);
  }, [mine, preset, from, to]);
  const pkgCounts = useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const r of inRange) {
      const k = pkgKeyOf(r);
      const cur = m.get(k);
      if (cur) cur.n += 1; else m.set(k, { label: pkgLabel.get(k) ?? k, n: 1 });
    }
    /* Сонгосон багц энэ хугацаанд бүртгэлгүй бол 0 тоотойгоор үлдэнэ — шүүлт нуугдахгүй */
    for (const k of pkgs) if (!m.has(k)) m.set(k, { label: pkgLabel.get(k) ?? k, n: 0 });
    return [...m.entries()].sort((p, q) => p[1].label.localeCompare(q[1].label, 'mn', { numeric: true }));
  }, [inRange, pkgs, pkgLabel]);
  const byPkg = useMemo(
    () => (pkgs.length ? inRange.filter((r) => pkgs.includes(pkgKeyOf(r))) : inRange),
    [inRange, pkgs],
  );
  const kindCounts = useMemo(() => {
    const n: Record<IncKindClass, number> = { osol: 0, near: 0, zurchil: 0, none: 0 };
    for (const r of byPkg) n[incKindClass(r.kind)] += 1;
    return n;
  }, [byPkg]);
  const chosen = useMemo(
    () => (kinds.length ? byPkg.filter((r) => kinds.includes(incKindClass(r.kind))) : byPkg),
    [byPkg, kinds],
  );
  const period = preset === 'all' ? tr('Бүх хугацаа') : `${from} – ${to}`;

  /**
   * Зургийн анхааруулга (2026-11-30, аудит) — `UzlegExport`-ийн адил: хавсралтын жагсаалт нь татагдаагүй бүртгэл, татагдаагүй
   * зураг ба HEIC (хөрвүүлэх боломжгүй) — урьд нь эхний ба сүүлийнх нь чимээгүй алгасагддаг байв. Тайлан зурагтайгаа гарна.
   */
  const warnPhotos = (records: number, failedN: number, heicN: number) => {
    const msg = [
      records ? tr('{0} бүртгэлийн зураг татагдсангүй', num(records)) : '',
      failedN ? tr('{0} зураг татагдсангүй', num(failedN)) : '',
      heicN ? tr('{0} зураг HEIC — хөрвүүлэх боломжгүй', num(heicN)) : '',
    ].filter(Boolean).join(' · ');
    if (msg) setErr(msg);
  };

  const run = async () => {
    if (!chosen.length) return;
    setErr(''); setDone('');
    try {
      /* Багц: сонголт; сонголтгүй хязгаартай аккаунтад файлд орсон багцууд («Бүх багц» гэж ташаа бичихгүй) */
      const shownPkgs = pkgs.length
        ? pkgCounts.filter(([k]) => pkgs.includes(k)).map(([, v]) => v.label)
        : scope ? [...new Set(chosen.map((r) => pkgLabel.get(pkgKeyOf(r)) ?? '—'))].sort((a, b) => a.localeCompare(b, 'mn', { numeric: true })) : [];
      const meta = { period, pkgs: shownPkgs, kinds, now };
      const base = `HSE Incident Report ${preset === 'all' ? 'бүх хугацаа' : `${from}–${to}`}${shownPkgs.length === 1 ? ` ${shownPkgs[0]}` : ''}`;
      if (fmt === 'pdf') {
        /* Зураг — PDF-д ч (2026-11-30, хэрэглэгч); татагдаагүй нь алгасагдаж тайлан гарна */
        setBusy(tr('Зургийг хайж байна…'));
        const { photos, failedRecords } = await loadIncidentPhotos(chosen);
        const { images, failed, heic } = await loadPhotoImages(incidentPdfRefs(photos), {
          mode: 'pdf',
          onProgress: (d, t) => setBusy(tr('Зураг татаж байна… {0}/{1}', num(d), num(t))),
        });
        warnPhotos(failedRecords, failed.length, heic.length);
        setBusy(tr('PDF үүсгэж байна…'));
        let logo: string | null = null;
        try { const res = await fetch('/logo.svg'); if (res.ok) logo = await res.text(); } catch { logo = null; }
        const b64 = await renderPdfBase64(buildIncidentPdf(chosen, meta, logo, photos, images));
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        download(`${base}.pdf`, new Blob([bytes], { type: 'application/pdf' }));
        setDone(tr('Татагдлаа: {0}', `${base}.pdf`));
      } else {
        setBusy(tr('Зургийг хайж байна…'));
        const { photos, failedRecords } = await loadIncidentPhotos(chosen);
        const refs = [...new Map([...photos.values()].flat().map((p) => [p.url, p])).values()].map((ref) => ({ ref, max: 640 }));
        const { images, failed, heic } = await loadPhotoImages(refs, {
          mode: 'xlsx',
          onProgress: (d, t) => setBusy(tr('Зураг татаж байна… {0}/{1}', num(d), num(t))),
        });
        setBusy(tr('Excel үүсгэж байна…'));
        const bytes = buildIncidentXlsx(chosen, meta, photos, images);
        warnPhotos(failedRecords, failed.length, heic.length);
        download(`${base}.xlsx`, new Blob([bytes as BlobPart], { type: XLSX_MIME }));
        setDone(tr('Татагдлаа: {0}', `${base}.xlsx`));
      }
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy('');
    }
  };

  const lock = !!busy;
  return (
    <div className={x.back} role="presentation" onClick={() => { if (!lock) onClose(); }}>
      <div ref={boxRef} className={x.box} role="dialog" aria-modal="true" aria-labelledby="inc-exp-title" onClick={(e) => e.stopPropagation()}>
        <header className={x.head}>
          <div>
            <h2 id="inc-exp-title" className={x.title}>{tr('Осол, зөрчлийн тайлан')}</h2>
          </div>
          <button type="button" className={x.close} onClick={onClose} aria-label={tr('Хаах')} disabled={lock}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        </header>

        <div className={x.body}>
          {/* ── 1. Хугацаа ── */}
          <section className={x.step}>
            <h3 className={x.stepHead}>
              <i>1</i>{tr('Хугацаа')}
              {onBack && <button type="button" className={x.link} onClick={onBack} disabled={lock}>{tr('‹ Асуумж')}</button>}
            </h3>
            <div className={x.presets}>
              {PRESETS.map((p) => (
                <button key={p.key} type="button" aria-pressed={preset === p.key} disabled={lock}
                  className={`${x.chip} ${preset === p.key ? x.chipOn : ''}`} onClick={() => pickPreset(p.key)}>
                  {p.label()}
                </button>
              ))}
            </div>
            {preset !== 'all' && (
              <div className={x.dates}>
                <label className={x.field}>
                  <span>{tr('Эхлэх огноо')}</span>
                  <input type="date" value={from} max={to} disabled={lock}
                    onChange={(e) => { setFrom(e.target.value); setPreset('custom'); setDone(''); }} />
                </label>
                <span className={x.dash} aria-hidden>—</span>
                <label className={x.field}>
                  <span>{tr('Дуусах огноо')}</span>
                  <input type="date" value={to} min={from} max={today} disabled={lock}
                    onChange={(e) => { setTo(e.target.value); setPreset('custom'); setDone(''); }} />
                </label>
              </div>
            )}
          </section>

          {loadErr && <p className={x.err} role="alert">{tr('Татагдсангүй: {0}', loadErr)}</p>}
          {!items && !loadErr && <div className={x.skeleton} aria-busy="true">{tr('Осол, зөрчлийг уншиж байна…')}</div>}

          {items && (
            <>
              {/* ── 2. Багц ── */}
              <section className={x.step}>
                <h3 className={x.stepHead}>
                  <i>2</i>{tr('Багц')}
                  {pkgs.length > 0 && (
                    <button type="button" className={x.link} onClick={() => { setPkgs([]); setDone(''); }} disabled={lock}>{tr('Бүгд')}</button>
                  )}
                </h3>
                {pkgCounts.length
                  ? (
                    <div className={x.chips}>
                      {pkgCounts.map(([k, v]) => {
                        const on = pkgs.includes(k);
                        return (
                          <button key={k} type="button" aria-pressed={on} disabled={lock}
                            className={`${x.chip} ${on ? x.chipOn : ''}`}
                            onClick={() => { setPkgs((cur) => (cur.includes(k) ? cur.filter((y) => y !== k) : [...cur, k])); setDone(''); }}>
                            <span className={x.chipText}>{v.label}</span>
                            <b className="num">{num(v.n)}</b>
                          </button>
                        );
                      })}
                    </div>
                  )
                  : <p className={x.empty}>{tr('Энэ хугацаанд осол, зөрчил алга')}</p>}
              </section>

              {/* ── 3. Осол / зөрчил ── */}
              <section className={x.step}>
                <h3 className={x.stepHead}>
                  <i>3</i>{tr('Осол / зөрчил')}
                  {kinds.length > 0 && (
                    <button type="button" className={x.link} onClick={() => { setKinds([]); setDone(''); }} disabled={lock}>{tr('Бүгд')}</button>
                  )}
                </h3>
                <div className={x.chips}>
                  {KINDS.filter((k) => k !== 'none' || kindCounts.none > 0 || kinds.includes(k)).map((k) => {
                    const on = kinds.includes(k);
                    return (
                      <button key={k} type="button" aria-pressed={on} disabled={lock}
                        className={`${x.chip} ${on ? x.chipOn : ''}`}
                        onClick={() => { setKinds((cur) => (cur.includes(k) ? cur.filter((y) => y !== k) : [...cur, k])); setDone(''); }}>
                        <span className={x.formDot} style={{ background: INC_KIND_HUE[k] }} aria-hidden />
                        <span className={x.chipText}>{kindLabel(k)}</span>
                        <b className="num">{num(kindCounts[k])}</b>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        <footer className={x.foot}>
          <div className={x.fmt} role="radiogroup" aria-label={tr('Формат')}>
            {(['pdf', 'xlsx'] as const).map((f) => (
              <button key={f} type="button" role="radio" aria-checked={fmt === f} disabled={lock}
                className={`${x.fmtOpt} ${fmt === f ? x.fmtOn : ''}`} onClick={() => setFmt(f)}>
                <b>{f === 'pdf' ? 'PDF' : 'Excel'}</b>
              </button>
            ))}
          </div>
          {err && <p className={x.err} role="alert">{err}</p>}
          {busy && <div className={x.progress} aria-live="polite"><span>{busy}</span><div className={x.bar}><i className={x.barIndet} /></div></div>}
          {done && !busy && <p className={x.done} role="status">{done}</p>}
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={onClose} disabled={lock}>{tr('Болих')}</button>
            <button type="button" className={`${x.btn} ${x.pri}`} onClick={() => { void run(); }} disabled={lock || !items || !chosen.length}>
              {fmt === 'pdf' ? tr('PDF татах') : tr('Excel татах')}
              {chosen.length > 0 && <span className={`${x.btnCount} num`}>{num(chosen.length)}</span>}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
