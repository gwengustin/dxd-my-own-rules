import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/** The browsers lay out in 1/64 px */
const LAYOUT_UNITS = 64;

/** Which sizes are rounded: the height (block), the width (inline) or both */
export type SnapAxis = 'block' | 'inline' | 'both';

/**
 * Keeps an element on the layout grid: its height (and / or width) is rounded up to a whole
 * number of cells (--cell-size), whatever its content. The missing size is given to the element
 * as --snap-y / --snap-x (px), and split in two as --snap-y-start / -end (x the same): its CSS
 * adds it to its padding, e.g. `padding-top: calc(var(--space-400) + var(--snap-y-start, 0px))`.
 * The halves are whole layout units (1/64 px), so the size is exact (half of the space would be
 * rounded by the browser).
 *
 * Recomputed each time the element changes size (content, window, font loaded), from its natural
 * size (measured without the space), so the result is stable.
 */
@Directive({
  selector: '[appSnap]',
})
export class SnapToGrid {
  readonly appSnap = input<SnapAxis | ''>('block');

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private frame = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // In the next frame: changing the size inside the observer would notify it again at once
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(() => this.update());
      });
      // Border box: the space added is padding, the content box does not change with it
      observer.observe(this.element, { box: 'border-box' });
      destroyRef.onDestroy(() => {
        observer.disconnect();
        cancelAnimationFrame(this.frame);
      });
    });
  }

  private update(): void {
    const cell = parseFloat(getComputedStyle(this.element).getPropertyValue('--cell-size'));
    if (!cell) return;
    const axis = this.appSnap() || 'block';
    const snapY = axis !== 'inline';
    const snapX = axis !== 'block';
    // Natural size: measured without the space added before (all in one go, the observer only
    // sees the final size)
    if (snapY) this.set('--snap-y', 0);
    if (snapX) this.set('--snap-x', 0);
    const { width, height } = this.element.getBoundingClientRect();
    if (snapY) this.set('--snap-y', missing(height, cell));
    if (snapX) this.set('--snap-x', missing(width, cell));
  }

  private set(property: string, space: number): void {
    const start = Math.floor((space / 2) * LAYOUT_UNITS) / LAYOUT_UNITS;
    const style = this.element.style;
    style.setProperty(property, `${space}px`);
    style.setProperty(`${property}-start`, `${start}px`);
    style.setProperty(`${property}-end`, `${space - start}px`);
  }
}

/** Space to add to a size to reach the next whole number of cells (none if it is one already) */
function missing(size: number, cell: number): number {
  // Tolerance for rounding errors of the sizes (fractions of a cell)
  return Math.max(0, Math.ceil(size / cell - 0.001) * cell - size);
}
