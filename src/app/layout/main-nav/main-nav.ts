import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map } from 'rxjs';
import { Icon, IconName } from '../../shared/icon/icon';
import { ShoppingListService } from '../../core/services/shopping-list.service';
import { InvoiceStore } from '../../core/services/invoice.store';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { SnapToGrid } from '../../shared/snap-to-grid/snap-to-grid';
import { TopLayer } from '../../shared/top-layer/top-layer';

interface NavItem {
  path: string;
  labelKey: string;
  icon: IconName;
  /** What the garage has to do on the page: its number after the name, and what it counts (read aloud) */
  badge?: { count: () => number; labelKey: string };
}

/**
 * Main navigation of the header: icon + name pills; on mobile, and wherever the pills do not fit, a
 * button showing the current page opens a menu with every page.
 */
@Component({
  selector: 'app-main-nav',
  imports: [TopLayer, NgTemplateOutlet, RouterLink, RouterLinkActive, TranslatePipe, Icon, Dropdown, SnapToGrid],
  templateUrl: './main-nav.html',
  styleUrl: './main-nav.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
})
export class MainNav {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The pills are wider than the room left for them in their row: the button instead */
  protected readonly compact = signal(false);
  private readonly shoppingList = inject(ShoppingListService);
  private readonly invoices = inject(InvoiceStore);

  protected readonly items: NavItem[] = [
    { path: '/worksheets', labelKey: 'nav.worksheet', icon: 'tool' },
    {
      path: '/invoices',
      labelKey: 'nav.invoice',
      icon: 'invoice',
      badge: { count: () => this.invoices.toBillCount(), labelKey: 'nav.toBillCount' },
    },
    { path: '/clients', labelKey: 'nav.client', icon: 'person' },
    {
      path: '/shopping-list',
      labelKey: 'nav.shoppingList',
      icon: 'cart',
      badge: { count: () => this.shoppingList.count(), labelKey: 'nav.badgeCount' },
    },
  ];

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Page shown on the mobile menu button */
  protected readonly current = computed(() => this.items.find((item) => this.url().startsWith(item.path)));

  private readonly pills = viewChild<ElementRef<HTMLElement>>('pills');
  private readonly currentPill = viewChild<ElementRef<HTMLElement>>('marker');

  constructor() {
    // The invoices to bill are counted whatever the page open (only once: the pages load them too)
    this.invoices.load();
    // Another page: the white pill flows to it
    afterRenderEffect(() => {
      this.current();
      untracked(() => this.placeCurrent(true));
    });
    // Pills resized (fonts loaded, other language): it follows at once. Pills or their row
    // resized: do they still fit?
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const pills = this.pills()?.nativeElement;
      const row = this.host.nativeElement.parentElement;
      if (!pills) return;
      const observer = new ResizeObserver(() => {
        this.placeCurrent(false);
        this.fit();
      });
      observer.observe(pills);
      if (row) observer.observe(row);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /**
   * Compact when the pills (their own width, even hidden) are wider than their row without the
   * other things in it (back / forward)
   */
  private fit(): void {
    const pills = this.pills()?.nativeElement;
    const host = this.host.nativeElement;
    const row = host.parentElement;
    if (!pills || !row) return;
    const others = [...row.children]
      .filter((child) => child !== host)
      .reduce((width, child) => width + (child as HTMLElement).offsetWidth, 0);
    this.compact.set(pills.offsetWidth > row.clientWidth - others);
  }

  /** The white pill under the link of the current page (none for a page out of the menu) */
  private placeCurrent(animate: boolean): void {
    const pills = this.pills()?.nativeElement;
    const marker = this.currentPill()?.nativeElement;
    if (!pills || !marker) return;
    const current = this.current();
    const index = current ? this.items.indexOf(current) : -1;
    const link = index >= 0 ? pills.querySelectorAll<HTMLElement>('a.pill')[index] : undefined;
    marker.classList.toggle('pills__current--none', !link);
    if (!link) return;
    const left = link.offsetLeft;
    const right = left + link.offsetWidth;
    const previous = parseFloat(marker.style.getPropertyValue('--current-left'));
    const moves = animate && !Number.isNaN(previous) && Math.abs(previous - left) > 0.5;
    // Before the new edges, in the same frame: they take the transitions of the direction
    marker.classList.toggle('pills__current--forward', moves && left > previous);
    marker.classList.toggle('pills__current--backward', moves && left < previous);
    marker.classList.toggle('pills__current--first', index === 0);
    marker.style.setProperty('--current-left', `${left}px`);
    marker.style.setProperty('--current-right', `${right}px`);
  }
}
