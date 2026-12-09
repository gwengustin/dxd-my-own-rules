import { DestroyRef, ElementRef, afterNextRender, effect, inject, untracked } from '@angular/core';
import { FluidLinkService, LinkEnd } from '../../core/services/fluid-link.service';
import { isDesktop } from '../../core/utils/breakpoints';

const KEY = 'card';

export interface CardLinkOptions {
  /** The card shown (its id): joined again when it changes */
  shown: () => unknown;
  /** The side panel is open */
  open: () => boolean;
  /** What the card opens, once rendered (joined again when it changes) */
  target: () => LinkEnd | undefined;
  /**
   * The target is a band (one cell wide): a card lower than its end is joined to it all the same,
   * the link going under it and up into it (LinkOptions.elbow)
   */
  elbow?: boolean;
  /**
   * A card not facing the target otherwise (not under the end of a band: the invoice, a card above
   * the band) is joined to it all the same, in an S (LinkOptions.bend)
   */
  bend?: boolean;
  /**
   * The elements whose ::before is the band of the page the card joins: the panel closing, the
   * band goes away to the right while the link goes into the card, before the panel closes
   */
  bands?: () => HTMLElement[];
}

export interface CardLink {
  /** Joins the card shown again (a card clicked, even the one already shown) */
  join: () => void;
  /**
   * The side panel closes: the link pinches, its left part going into the card (drawn in the panel
   * from then on: never left alone over the page), its right part into the band of the page, which
   * goes away to the right, into the page (--transition-link-away); then the panel goes into its
   * button
   */
  letGo: () => void;
}

/**
 * The card shown in the side panel (VehicleSidebar) joined to what it opens (the band of the
 * worksheet, the client details, the invoice) by a fluid link (FluidLinkService), which follows
 * them when the panel or the page scrolls, and waits for them while they cannot be joined (the
 * card half scrolled out: joined once scrolled into view). Joined when the card shown, the panel
 * or the target change, and when the card itself is rendered again (back in the list once the
 * search is cleared, moved to another group…). Desktop only: below, the open panel covers the work
 * area. To be called in an injection context (a field or the constructor of the page)
 */
export function cardLink({ shown, open, target, elbow = false, bend = false, bands }: CardLinkOptions): CardLink {
  const links = inject(FluidLinkService);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const selectedCard = () => host.querySelector<HTMLElement>('.side-card--selected');
  /** The card the link was last asked for (none: no card shown, panel closed…) */
  let joined: HTMLElement | null = null;
  let frame = 0;

  const join = (): void => {
    cancelAnimationFrame(frame);
    // Panel closed: the link goes with it at once, in the same update (nothing left in the middle)
    if (!open() || !isDesktop()) {
      joined = null;
      links.disconnect(KEY, { now: true });
      return;
    }
    // Once rendered (the card shown, the target)
    frame = requestAnimationFrame(() => {
      const card = selectedCard();
      const end = target();
      if (!card || !end || !open()) {
        joined = null;
        links.disconnect(KEY);
        return;
      }
      joined = card;
      // Over the border of the card (grey like the link): no light seam along its round corners
      links.connect(KEY, { element: card, overlap: 1 }, end, { follow: true, elbow, bend });
    });
  };

  effect(() => {
    void [shown(), open(), target()];
    untracked(join);
  });

  // The card shown rendered again without anything else changing (the list filtered then not, the
  // card moved to another group): the link went with the old one, the new one is joined
  const observer = new MutationObserver(() => {
    if (selectedCard() !== joined && open() && isDesktop()) join();
  });
  afterNextRender(() =>
    observer.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }),
  );

  inject(DestroyRef).onDestroy(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    links.disconnect(KEY, { now: true });
  });

  const panelLayer = () => host.querySelector<SVGSVGElement>('app-vehicle-sidebar .panel > .fluid-link-layer');
  const letGo = (): void => {
    const card = joined?.isConnected ? joined : null;
    // Pinched: its left part into the card, its right part into the band, which goes away to the
    // right (the band box of the page follows it: bandScale)
    links.disconnect(KEY, { toward: 'apart', into: panelLayer() });
    if (card && bands && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const band of bands()) bandAway(band);
    }
  };
  return { join, letGo };
}

/**
 * The band (the ::before of `element`) goes away to the right, into the page: it narrows from its
 * left edge to nothing (--transition-link-away), as the link goes into the card. Over at once: the
 * band is already hidden (opacity 0) once its panel is closed
 */
function bandAway(element: HTMLElement): void {
  const style = getComputedStyle(element, '::before');
  if (style.content === 'none' || parseFloat(style.opacity) === 0) return;
  const [time = '200ms', ...easing] = getComputedStyle(element)
    .getPropertyValue('--transition-link-away')
    .trim()
    .split(/\s+/);
  element.animate(
    [
      { transform: 'scaleX(1)', transformOrigin: 'right center', opacity: 1 },
      { transform: 'scaleX(0)', transformOrigin: 'right center', opacity: 1 },
    ],
    {
      duration: parseFloat(time) * (time.endsWith('ms') ? 1 : 1000),
      easing: easing.join(' ') || 'ease-in',
      pseudoElement: '::before',
    },
  );
}

/**
 * How wide the band (the ::before of `element`) is now, from 1 (whole) to 0: it narrows to the
 * right as its panel closes (bandAway). The band box of the page is that wide, so the part of the
 * link going into it stays joined to it
 */
export function bandScale(element: HTMLElement | null | undefined): number {
  if (!element) return 1;
  const transform = getComputedStyle(element, '::before').transform;
  if (!transform || transform === 'none') return 1;
  const scale = new DOMMatrixReadOnly(transform).a;
  return Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
}
