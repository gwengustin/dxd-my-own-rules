import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranscriptTarget } from '../models/transcript.model';
import {
  scrollAreaBy,
  scrollIntoArea,
  scrollWholeIntoArea,
  scrollableParent,
} from '../../shared/scroll-into-area';
import { FluidLinkService } from './fluid-link.service';

const HIGHLIGHT_CLASS = 'is-highlighted';
/** How long to wait for the target page to show the element */
const FIND_TIMEOUT_MS = 3000;
/** Frames the element must stay the same before it is highlighted */
const STABLE_FRAMES = 5;

/**
 * Opens a worksheet or an invoice and shows one of its elements, e.g. the field a transcript
 * change refers to. Elements are found by their `data-area` attribute. Shown from the card of the
 * change: brought level with the card as far as it can and joined to it by a fluid link
 * (FluidLinkService; in an S when they cannot be level), which
 * breaks as soon as one of them moves (the worksheet or the transcript scrolled), or at the next
 * click anywhere. The element keeps the class is-highlighted until then (its border dark, as when
 * it has the focus); not joined (it cannot be), until the next click.
 */
@Injectable({ providedIn: 'root' })
export class HighlightService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly links = inject(FluidLinkService);
  /** The last element asked for: an older one still on its way is dropped */
  private request = 0;

  async show(target: TranscriptTarget, area: string, from?: HTMLElement): Promise<void> {
    const request = ++this.request;
    // Another page has its own transcript panel: the card is found there again by its name
    const card = from?.closest('[data-change]')?.getAttribute('data-change');
    const pages = { worksheet: '/worksheets', invoice: '/invoices', client: '/clients' } as const;
    const route = target.type === 'shopping-list' ? ['/shopping-list'] : [pages[target.type], target.id];
    await this.router.navigate(route);
    const element = await this.find(area);
    if (!element || request !== this.request) return;
    if (!from?.isConnected && card) {
      from = this.document.querySelector<HTMLElement>(`[data-change="${CSS.escape(card)}"] .change`) ?? undefined;
    }

    this.clear();
    element.classList.add(HIGHLIGHT_CLASS);
    // Removed by the next click (registered after this one has finished)
    setTimeout(() => this.document.addEventListener('pointerdown', () => this.clear(), { once: true }));

    if (!from?.isConnected) {
      scrollIntoArea(element, { block: 'center', smooth: true });
      return;
    }
    // The card cut by the transcript (scrolled, or at its bottom): brought whole into it first, or
    // the link could not join it
    await scrollWholeIntoArea(from);
    if (request !== this.request) return;
    await this.align(element, from);
    if (request === this.request && element.classList.contains(HIGHLIGHT_CLASS)) {
      // The link gone (the worksheet or the transcript scrolled), the element is no longer shown
      this.links.connect('highlight', { element }, { element: from }, {
        bend: true,
        onBreak: () => element.classList.remove(HIGHLIGHT_CLASS),
      });
    }
  }

  /**
   * The element level with the card it is shown from, as far as its area scrolls (the card stays
   * where it is: under what was said; only brought whole into the transcript when it was cut).
   * Still higher or lower (the kilometres at the top of the worksheet): the link goes in an S
   * (FluidLinkService, `bend`)
   */
  private async align(element: HTMLElement, card: HTMLElement): Promise<void> {
    const middle = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      return (rect.top + rect.bottom) / 2;
    };
    const area = scrollableParent(element);
    if (area) await scrollAreaBy(area, middle(element) - middle(card));
  }

  /**
   * The transcript closing: the link goes with it, into the card, to the right as it shrinks into
   * its button (`away`: drawn in the panel from then on, cut with it), or at once (already closed). The element
   * stays shown
   */
  letGo(away = false): void {
    const into = this.document.querySelector<SVGSVGElement>('app-transcript-panel .panel > .fluid-link-layer');
    this.links.disconnect('highlight', away ? { toward: 'right', into } : { now: true });
  }

  private clear(): void {
    this.document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((el) => el.classList.remove(HIGHLIGHT_CLASS));
    this.links.disconnect('highlight');
  }

  /**
   * The page may still be loading or re-rendering (another worksheet selected): look on each
   * frame until the same element is found several frames in a row, or too late
   */
  private find(area: string): Promise<HTMLElement | null> {
    const start = performance.now();
    let previous: HTMLElement | null = null;
    let stableFrames = 0;
    return new Promise((resolve) => {
      const look = () => {
        const element = this.document.querySelector<HTMLElement>(`[data-area="${CSS.escape(area)}"]`);
        stableFrames = element && element === previous ? stableFrames + 1 : 0;
        previous = element;
        if (stableFrames >= STABLE_FRAMES || performance.now() - start > FIND_TIMEOUT_MS) resolve(element);
        else requestAnimationFrame(look);
      };
      look();
    });
  }
}
