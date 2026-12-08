import { DestroyRef, ElementRef, afterNextRender, inject } from '@angular/core';
import { FluidLinkService } from '../core/services/fluid-link.service';

/**
 * The selected item of a list on the left (a rule, a line of the preview) joined to what shows it
 * on the right (the rule, the line editor) by a fluid link (FluidLinkService), like the card shown
 * in the side panel and the worksheet (cardLink). The link follows them when the page scrolls; the
 * right end may be taller than the window: joined where it shows.
 *
 * `layer`: where it is drawn (LinkOptions.layer), found in the host.
 *
 * Joined again only when an end changes (another item selected, rendered again…) or the layout
 * does (side by side, or the list above when the page is narrow: no link then): not when the item
 * is edited, the link would break and grow again. To be called in an injection context (a field or
 * the constructor of the component that holds both ends)
 */
export function selectionLink(key: string, left: string, right: string, layer?: string): void {
  const links = inject(FluidLinkService);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The ends the link was last asked for (none: nothing selected, or not side by side) */
  let joined: [HTMLElement, HTMLElement] | null = null;
  let frame = 0;

  const join = (): void => {
    const start = host.querySelector<HTMLElement>(left);
    const end = host.querySelector<HTMLElement>(right);
    const sideBySide = !!start && !!end && end.getBoundingClientRect().left >= start.getBoundingClientRect().right;
    const next: [HTMLElement, HTMLElement] | null = sideBySide ? [start, end] : null;
    if (next?.[0] === joined?.[0] && next?.[1] === joined?.[1]) return;
    joined = next;
    if (!next) {
      links.disconnect(key);
      return;
    }
    // Over the line of the selected item (grey like the link): no light seam along its round corners
    // Not facing each other (the selected item lower than the end of what shows it): in an S.
    // Drawn in `layer` (in what moves with the selected item): it does not trail behind while the
    // page scrolls
    links.connect(key, { element: next[0], overlap: 1 }, { element: next[1], partial: true }, {
      follow: true,
      bend: true,
      layer: (layer && host.querySelector<SVGSVGElement>(layer)) || undefined,
    });
  };

  const schedule = (): void => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(join);
  };
  const mutations = new MutationObserver(schedule);
  const resize = new ResizeObserver(schedule);
  afterNextRender(() => {
    mutations.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    resize.observe(host);
    schedule();
  });

  inject(DestroyRef).onDestroy(() => {
    mutations.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
    links.disconnect(key, { now: true });
  });
}
