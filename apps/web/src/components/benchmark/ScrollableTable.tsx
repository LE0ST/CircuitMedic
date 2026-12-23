// Horizontal table scroller with swipe hint, edge fades, and sticky first column.
// LicenseRef-MITNC-1.0

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export function ScrollableTable({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScroll, setCanScroll] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const update = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const overflow = el.scrollWidth - el.clientWidth > 4;
    setCanScroll(overflow);
    setAtStart(el.scrollLeft <= 3);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 3);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    update();
    const onScroll = () => update();
    el.addEventListener('scroll', onScroll, { passive: true });
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        el.removeEventListener('scroll', onScroll);
      };
    }
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [update, children]);

  return (
    <div
      className={`bm-table-scroller${canScroll ? ' is-scrollable' : ''}${atStart ? ' is-start' : ''}${atEnd ? ' is-end' : ''}`}
    >
      {canScroll && !atStart && <span className="bm-table-fade bm-table-fade--left" aria-hidden="true" />}
      {canScroll && !atEnd && <span className="bm-table-fade bm-table-fade--right" aria-hidden="true" />}
      {canScroll && atStart && (
        <p className="bm-swipe-hint">Swipe to compare</p>
      )}
      <div
        ref={scrollerRef}
        className="bm-table-scroll"
        role="region"
        aria-label={label}
        tabIndex={canScroll ? 0 : undefined}
      >
        {children}
      </div>
    </div>
  );
}
