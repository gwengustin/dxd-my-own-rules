import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  contentChild,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranscriptService } from '../../core/services/transcript.service';
import { TranscriptPanel } from '../transcript-panel/transcript-panel';
import { VehicleSidebar } from '../../shared/vehicle-sidebar/vehicle-sidebar';
import { PanelWidthService } from '../../core/services/panel-width.service';
import { SidebarService } from '../../core/services/sidebar.service';
import { isDesktop } from '../../core/utils/breakpoints';

/**
 * Page layout shared by the pages (worksheets, invoices, clients, shopping list):
 * left side panel (projected with the `sidebar` attribute) | work area (other content) |
 * transcript panel (common to the whole app).
 *
 * The page binds its side panel to the layout state through a template reference:
 *   <app-panels-layout #layout>
 *     <app-vehicle-sidebar sidebar [open]="layout.sidebarOpen()" (openChange)="layout.sidebarOpen.set($event)" />
 *     …work area content…
 *   </app-panels-layout>
 *
 * A panel opening: the work area takes its new width at once, and its content slides from where
 * it was to where it goes, with the panel. Closing: the panel keeps its place until it is gone
 * (side-panel .is-closing), then the work area takes the room left in one go and its content
 * slides there. Content as wide as the work area marked `data-width-follows-panel` (shopping list)
 * also grows or shrinks as it slides: never cut nor wider than its place.
 *
 * The transcript opens twice as wide as the side panel: if the work area would then be narrower
 * than its base size (a page as wide as an invoice, a cell on each side), the side panel closes
 * to make room, sliding out at the same time.
 */
@Component({
  selector: 'app-panels-layout',
  imports: [TranscriptPanel],
  templateUrl: './panels-layout.html',
  styleUrl: './panels-layout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.no-transcript]': '!withTranscript()',
    '[class.no-sidebar]': '!withSidebar()',
    // Read here: the binding runs also while no panel is open (see overlayOpening)
    '[class.overlay-opening]': 'overlayOpening()',
  },
})
export class PanelsLayout {
  protected readonly transcript = inject(TranscriptService);

  /** The transcript panel on the right (not on every page) */
  readonly withTranscript = input(true);
  /** The side panel on the left (a page without a list has none) */
  readonly withSidebar = input(true);

  /** Below the desktop width the side panels overlay the work area */
  private readonly isDesktop = isDesktop;
  /**
   * Desktop: shared by every page (see SidebarService), closed on a page it stays closed on the
   * next. Below, it covers the work area: each page shows it closed
   */
  readonly sidebarOpen = this.isDesktop() ? inject(SidebarService).open : signal(false);
  /** Shared by every page (see TranscriptService.open) */
  readonly transcriptOpen = this.transcript.open;

  /** A panel was just opened over the work area (not shown open with the page): the backdrop fades in */
  protected readonly overlayOpening = linkedSignal<boolean, boolean>({
    source: computed(() => this.sidebarOpen() || this.transcriptOpen()),
    computation: (open, previous) => open && !!previous && !previous.source,
  });

  private readonly workArea = viewChild.required<ElementRef<HTMLElement>>('workArea');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly widths = inject(PanelWidthService);
  /** The side panel of the page, closed to make room for the transcript */
  private readonly sidebar = contentChild(VehicleSidebar);

  constructor() {
    // The transcript opening: before it is shown (same update, one movement of the page)
    let transcriptWasOpen = this.transcriptOpen();
    effect(() => {
      const open = this.transcriptOpen();
      untracked(() => {
        if (open && !transcriptWasOpen) this.makeRoomForTranscript();
        transcriptWasOpen = open;
      });
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const area = this.workArea().nativeElement;
      // Where each element of the work area is, as laid out (not as moving)
      const boxes = new WeakMap<Element, Box>();
      const measure = () => Array.from(area.children).map((child) => [child, box(child as HTMLElement)] as const);
      let running: Animation[] = [];
      let panels = this.panels();
      for (const [child, now] of measure()) boxes.set(child, now);
      // The work area resized: if a panel opened / closed, its content goes from where it was
      const observer = new ResizeObserver(() => {
        const now = this.panels();
        // A movement still going: the elements measured where they go, not where they are shown
        running.forEach((animation) => animation.cancel());
        running = [];
        const measured = measure();
        if (now.key !== panels.key && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // Opening: with the panel, sliding in. Closing: the panel kept its place until it was gone
          // (side-panel .is-closing), the page then takes the room left
          const closing = now.count < panels.count;
          const [duration, easing] = cssTransition(closing ? '--transition-panel-out' : '--transition-panel');
          const timing: KeyframeAnimationOptions = { duration, easing, fill: 'backwards' };
          for (const [child, after] of measured) {
            const before = boxes.get(child);
            if (!before) continue;
            if (child.hasAttribute('data-width-follows-panel') && Math.abs(before.width - after.width) > 1) {
              // Its width changes too (rows as wide as the work area): it grows or shrinks as it
              // slides, never cut. Only when asked: a page laid out on the width of the work area
              // (container queries) takes its new layout at once, it would be squeezed in its old width.
              // Left margin from where it would be without one
              const base = after.left - after.marginLeft;
              running.push(
                child.animate(
                  [
                    { marginLeft: `${before.left - base}px`, width: `${before.width}px` },
                    { marginLeft: `${after.left - base}px`, width: `${after.width}px` },
                  ],
                  timing,
                ),
              );
            } else if (Math.abs(before.start - after.start) > 1) {
              // Else it only slides
              running.push(
                child.animate([{ transform: `translateX(${before.start - after.start}px)` }, { transform: 'none' }], timing),
              );
            }
          }
        }
        panels = now;
        for (const [child, after] of measured) boxes.set(child, after);
      });
      observer.observe(area);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /**
   * The transcript about to open (still a rail): if the content of the work area would then be
   * narrower than its base size, the side panel closes. Desktop only (below, the panels overlay
   * the work area)
   */
  private makeRoomForTranscript(): void {
    if (!this.withSidebar() || !this.sidebarOpen() || !this.isDesktop()) return;
    const area = this.workArea().nativeElement;
    const rail = this.host.querySelector<HTMLElement>('.transcript');
    const chosen = this.widths.width('transcript');
    const open = Math.min(
      cssLength('var(--panel-max-width)'),
      Math.max(cssLength('var(--panel-min-width)'), chosen ?? cssLength('var(--transcript-width)')),
    );
    // The work area loses what the panel gains; its content is inside its scrollbar
    const content = area.clientWidth - (open - (rail?.offsetWidth ?? 0));
    if (content >= cssLength('calc(var(--page-max-width) + 2 * var(--cell-size))')) return;
    const sidebar = this.sidebar();
    if (sidebar) sidebar.slideOut();
    else this.sidebarOpen.set(false);
  }

  /** Which panels are open */
  private panels(): { key: string; count: number } {
    const open = [this.withSidebar() && this.sidebarOpen(), this.withTranscript() && this.transcriptOpen()];
    return { key: open.join(), count: open.filter(Boolean).length };
  }

  /** After choosing an item in the side panel: on small screens the panel covers the content */
  closeSidebarOnSmallScreens(): void {
    if (!this.isDesktop()) this.sidebarOpen.set(false);
  }

  protected closeOverlays(): void {
    this.sidebarOpen.set(false);
    this.transcriptOpen.set(false);
  }
}

/** A length of the design tokens (e.g. "var(--panel-width)") in px, as laid out */
function cssLength(value: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position: absolute; visibility: hidden; width: ${value}`;
  document.body.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}

/** Where an element of the work area is laid out (transforms left out), in px */
interface Box {
  /** Left of its border box */
  left: number;
  /** Width of its border box */
  width: number;
  /** Its left margin as laid out (an automatic one too) */
  marginLeft: number;
  /** Left of its content box */
  start: number;
}

function box(element: HTMLElement): Box {
  const style = getComputedStyle(element);
  const left = element.offsetLeft;
  return {
    left,
    width: element.offsetWidth,
    marginLeft: parseFloat(style.marginLeft) || 0,
    start: left + element.clientLeft + (parseFloat(style.paddingLeft) || 0),
  };
}

/** "200ms ease-out" (a transition token) as a duration in ms and an easing */
function cssTransition(token: string): [number, string] {
  const [time = '200ms', ...easing] = getComputedStyle(document.documentElement).getPropertyValue(token).trim().split(/\s+/);
  const ms = time.endsWith('ms') ? parseFloat(time) : parseFloat(time) * 1000;
  return [ms || 200, easing.join(' ') || 'ease'];
}
