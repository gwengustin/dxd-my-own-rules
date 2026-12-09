import { Injectable, effect, signal } from '@angular/core';
import { readPreference, writePreference } from '../utils/local-storage';

/** The browsers lay out in 1/64 px */
const LAYOUT_UNITS = 64;

/**
 * Fits the layout grid to the window: the cell keeps about the size of the --grid-cell token, but
 * slightly bigger so the window is exactly a whole number of cells wide. Never smaller: what is
 * made to fit in two cells (a line of the worksheet: its padding and buttons in px) would no longer
 * fit and take three (zoomed out to 90%, a cell of 31.75px). The cell used
 * is set on <html> as --grid-cell-fit; the tokens read it through --cell-size.
 *
 * Also shows the grid behind the whole app (class show-grid on <html>), to see what is off it:
 * turned on and off on the design system page only, it stays shown on the other pages,
 * remembered.
 */
@Injectable({ providedIn: 'root' })
export class GridService {
  private readonly root = document.documentElement;

  /** The grid drawn behind the app */
  readonly shown = signal(readPreference('grid') === 'on');

  constructor() {
    this.fit();
    window.addEventListener('resize', () => this.fit());
    effect(() => this.root.classList.toggle('show-grid', this.shown()));
  }

  toggle(): void {
    this.shown.update((shown) => !shown);
    writePreference('grid', this.shown() ? 'on' : null);
  }

  private fit(): void {
    const target = parseFloat(getComputedStyle(this.root).getPropertyValue('--grid-cell'));
    const width = window.innerWidth;
    if (!target || !width) return;
    const cells = Math.max(1, Math.floor(width / target));
    // In whole layout units (1/64 px): sizes of several cells then add up exactly, without
    // rounding errors piling up down the page (the last cell is off by less than a pixel)
    const cell = Math.round((width / cells) * LAYOUT_UNITS) / LAYOUT_UNITS;
    this.root.style.setProperty('--grid-cell-fit', `${cell}px`);
  }
}
