import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * A menu drawn over everything, in the browser's top layer (popover API): no scrolling area can
 * cut it or grow a scrollbar because of it, wherever its button is (an editor that scrolls itself,
 * a side panel…).
 *
 * Put it on a menu shown with @if (`.dropdown-menu`, the list of a select…). It opens where its
 * own styles put it, under its button, then goes to the top layer at that place. It follows the
 * button while the page scrolls, and opens above the button when there is no room below.
 *
 * `appTopLayer`: what it follows and opens above (its button, or what holds it); by default the
 * element its styles place it in (its offsetParent).
 *
 * @if (open()) { <div class="dropdown-menu" appTopLayer>…</div> }
 */
@Directive({ selector: '[appTopLayer]' })
export class TopLayer {
  readonly anchor = input<HTMLElement | '' | undefined>(undefined, { alias: 'appTopLayer' });

  constructor() {
    const menu = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let anchor: HTMLElement | null = null;
    /** Where its styles put it, from the top left of the anchor */
    let offset = { top: 0, left: 0 };

    const place = (): void => {
      if (!anchor?.isConnected) return;
      const box = anchor.getBoundingClientRect();
      const height = menu.offsetHeight;
      const width = menu.offsetWidth;
      const viewport = document.documentElement;
      let top = box.top + offset.top;
      // No room below, more above: above the anchor, as far from it as it was under it
      const gap = Math.max(0, offset.top - box.height);
      const above = box.top - gap - height;
      if (top + height > viewport.clientHeight && box.top - gap > viewport.clientHeight - (box.bottom + gap)) {
        top = Math.max(0, above);
      }
      const left = Math.max(0, Math.min(box.left + offset.left, viewport.clientWidth - width));
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
    };

    const resize = new ResizeObserver(place);
    afterNextRender(() => {
      const given = this.anchor();
      anchor = given || (menu.offsetParent as HTMLElement | null);
      if (!anchor || !menu.isConnected) return;
      // Where its styles put it, measured before it leaves its place
      const rect = menu.getBoundingClientRect();
      const box = anchor.getBoundingClientRect();
      offset = { top: rect.top - box.top, left: rect.left - box.left };
      menu.setAttribute('popover', 'manual');
      menu.style.position = 'fixed';
      menu.style.width = `${rect.width}px`;
      menu.showPopover();
      place();
      resize.observe(menu);
      resize.observe(anchor);
      // Any scrolling area (captured: scroll does not bubble)
      document.addEventListener('scroll', place, { capture: true, passive: true });
      window.addEventListener('resize', place);
    });

    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
      document.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
    });
  }
}
