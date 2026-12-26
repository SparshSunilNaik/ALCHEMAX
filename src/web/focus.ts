// Keeps the keyboard where the work is. When the focused button disappears, because a page was read or a value was approved, the browser puts the
// focus back to the very top. This moves it to the nearest place that is still there: the next control in the same row, or the heading of the section or page.
// People who use a mouse are left alone.
const CAN = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary';
const PLACE = /^(MAIN|SECTION|ARTICLE|ASIDE)$/; const LINE = /^(LI|TD|TR|UL|OL)$/;

export function keepFocus(root: HTMLElement): () => void {
  let keys = false; let trail: HTMLElement[] = []; let due = 0;
  const key = () => { keys = true; }; const mouse = () => { keys = false; trail = []; };
  const seen = (e: FocusEvent) => { const t: HTMLElement[] = []; for (let x = e.target as HTMLElement | null; x && x !== document.body; x = x.parentElement) t.push(x); trail = t; };
  const check = () => {
    due = 0; const had = trail[0]; if (!keys || !had || (document.activeElement && document.activeElement !== document.body)) return;
    if (had.isConnected) { if (!(had as HTMLButtonElement).disabled) had.focus({ preventScroll: true }); return; } // a busy button comes back by itself
    for (const x of trail) {
      if (!x.isConnected) continue;
      if (PLACE.test(x.tagName)) { const h = x.querySelector<HTMLElement>(x.tagName === 'MAIN' ? 'h1' : 'h1, h2, h3'); if (!h) { if (x.tagName === 'MAIN') return; continue; } if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus(); return; }
      if (LINE.test(x.tagName)) { const c = x.querySelector<HTMLElement>(CAN); if (c) { c.focus(); return; } }
    }
  };
  const later = () => { if (!due) due = requestAnimationFrame(check); };
  const watch = new MutationObserver(later); watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  addEventListener('keydown', key, true); addEventListener('pointerdown', mouse, true); root.addEventListener('focusin', seen);
  return () => { watch.disconnect(); cancelAnimationFrame(due); removeEventListener('keydown', key, true); removeEventListener('pointerdown', mouse, true); root.removeEventListener('focusin', seen); };
}
