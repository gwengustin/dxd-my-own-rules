import { DestroyRef, ElementRef, afterNextRender, inject } from '@angular/core';
import { FluidLinkService } from '../core/services/fluid-link.service';

/**
 * The selected item of a list on the left (a rule, a line of the preview) joined to what shows it
 * on the right (the rule, the line editor) by a fluid link (FluidLinkService), like the card shown
 * in the side panel and the worksheet (cardLink). The link follows them when the page scrolls; the
 * right end may be taller than the window: joined where it shows.
 *
 * `layer`: where it is drawn (LinkOptions.layer), found in the host. `overlap`: how far it goes over
 * the edge of the left end (LinkEnd.overlap): 1 for a selected item, grey like the link; 0 for a
 * frame keeping its border (the hours beside the invoice). `stacked`: also joined when the left end
 * is above the other one (the page narrow), by a vertical link (the hours above the invoice); else
 * no link then.
 *
 * Joined again only when an end changes (another item selected, rendered again…) or the layout
 * does (side by side, or one above the other): not when the item is edited, the link would break
 * and grow again. To be called in an injection context (a field or
 * the constructor of the component that holds both ends)
 */
export function selectionLink(
  key: string,
  left: string,
  right: string,
  { layer, overlap = 1, stacked = false }: { layer?: string; overlap?: number; stacked?: boolean } = {},
): void {
  const links = inject(FluidLinkService);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The ends the link was last asked for (none: nothing selected, or not side by side), and how */
  let joined: [HTMLElement, HTMLElement] | null = null;
  let joinedVertical = false;
  let frame = 0;

  const join = (): void => {
    const start = host.querySelector<HTMLElement>(left);
    const end = host.querySelector<HTMLElement>(right);
    const [a, b] = [start?.getBoundingClientRect(), end?.getBoundingClientRect()];
    const sideBySide = !!a && !!b && b.left >= a.right;
    const vertical = !sideBySide && stacked && !!a && !!b && b.top >= a.bottom;
    const next: [HTMLElement, HTMLElement] | null = sideBySide || vertical ? [start!, end!] : null;
    if (next?.[0] === joined?.[0] && next?.[1] === joined?.[1] && vertical === joinedVertical) return;
    joined = next;
    joinedVertical = vertical;
    if (!next) {
      links.disconnect(key);
      return;
    }
    // Over the line of the selected item (grey like the link, `overlap`): no light seam along its
    // round corners
    // Not facing each other (the selected item lower than the end of what shows it): in an S.
    // Drawn in `layer` (in what moves with the selected item): it does not trail behind while the
    // page scrolls
    links.connect(key, { element: next[0], overlap }, { element: next[1], partial: true }, {
      follow: true,
      bend: true,
      vertical,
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
    // A host shown as its content only (display: contents) is never resized itself
    addEventListener('resize', schedule);
    schedule();
  });

  inject(DestroyRef).onDestroy(() => {
    mutations.disconnect();
    resize.disconnect();
    removeEventListener('resize', schedule);
    cancelAnimationFrame(frame);
    links.disconnect(key, { now: true });
  });
}
