'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * НЭГ МӨРИЙН УТГЫГ ХАЙРЦАГТАА БАГТААНА (2026-12-07, UI/UX үнэлгээ №2).
 *
 * Том мөнгөн дүн («2,046,548,873,194.00 ₮») нарийн картад дунд нь тасарч, эсвэл хоёр мөр болж байв. Энэ бүрэлдэхүүн
 * утгыг НЭГ мөрөнд барьж, багтахгүй бол үсгийн хэмжээг багтах хүртэл БАГАСГАНА (`min`-ээс доош биш). Багтаж байвал
 * юу ч өөрчлөхгүй — эцэг элементийн фонт хэвээр.
 *
 * Хэрэглэх нөхцөл: эцэг нь шахагдаж чаддаг байх (`min-width: 0`) — эс бөгөөс өргөн нь агуулгаараа тэлж, хэмжих зүйлгүй.
 */
export function FitText({ children, min = 10 }: { children: ReactNode; min?: number }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      i.style.fontSize = '';
      const avail = o.clientWidth;
      const need = i.getBoundingClientRect().width;
      if (avail <= 0 || need <= avail + 0.5) return;
      const base = parseFloat(getComputedStyle(i).fontSize) || 16;
      i.style.fontSize = `${Math.max(min, Math.floor((base * avail / need) * 10) / 10)}px`;
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    /* Эцгийн өргөн өөрчлөгдөхөд дахин хэмжинэ (өөрийн өргөнийг ажиглавал фонт солих бүрт дахин дуудагдана) */
    const ro = new ResizeObserver(fit);
    ro.observe(o.parentElement ?? o);
    return () => ro.disconnect();
  });

  return (
    <span ref={outer} style={{ display: 'block', minWidth: 0, maxWidth: '100%', overflow: 'hidden', whiteSpace: 'nowrap' }}>
      <span ref={inner} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>{children}</span>
    </span>
  );
}
