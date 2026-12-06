/**
 * Scrolls the nearest scrollable area (work area, panel…) so that `element` is shown, without
 * scrolling the window like `scrollIntoView` does (that would move the header out of view).
 * `start`: element at the top of the area (minus `margin`); `center`: in the middle.
 */
export function scrollIntoArea(
  element: HTMLElement,
  { block = 'start', margin = 16, smooth = false }: { block?: 'start' | 'center'; margin?: number; smooth?: boolean } = {},
): void {
  const area = scrollableParent(element);
  if (!area) return;
  const offset = element.getBoundingClientRect().top - area.getBoundingClientRect().top;
  const target =
    block === 'center'
      ? area.scrollTop + offset - (area.clientHeight - element.offsetHeight) / 2
      : area.scrollTop + offset - margin;
  area.scrollTo({ top: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' });
}

/**
 * Scrolls `area` by `delta` px (as far as it can), smoothly; resolves once it has stopped
 * (at once if it cannot move)
 */
export function scrollAreaBy(area: HTMLElement, delta: number): Promise<void> {
  const max = area.scrollHeight - area.clientHeight;
  const top = Math.min(max, Math.max(0, area.scrollTop + delta));
  if (Math.abs(top - area.scrollTop) < 1) return Promise.resolve();
  return new Promise((resolve) => {
    // scrollend is missing in some browsers: give up waiting after a while
    const timeout = setTimeout(done, 1000);
    function done() {
      clearTimeout(timeout);
      area.removeEventListener('scrollend', done);
      resolve();
    }
    area.addEventListener('scrollend', done);
    area.scrollTo({ top, behavior: 'smooth' });
  });
}

export function scrollableParent(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return null;
}
