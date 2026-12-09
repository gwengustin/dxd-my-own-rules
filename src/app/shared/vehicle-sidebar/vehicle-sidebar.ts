import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon, IconName } from '../icon/icon';
import { Clearable } from '../clearable/clearable';
import { VehicleLogo } from '../vehicle-logo/vehicle-logo';
import { SiteLogo } from '../site-logo/site-logo';
import { Dropdown } from '../dropdown/dropdown';
import { PanelResize } from '../panel-resize/panel-resize';
import { SnapToGrid } from '../snap-to-grid/snap-to-grid';
import { PanelWidthService } from '../../core/services/panel-width.service';
import { panelLeave } from '../panel-leave';
import { InvoiceShownStatus } from '../../core/models/invoice.model';
import { TopLayer } from '../top-layer/top-layer';

/**
 * One card of the list: a vehicle and its client (a worksheet, an invoice…). Two rows at most:
 * what it is (vehicle - client, or its title), then where it stands (date and status chip,
 * counts, or else the second line).
 */
export interface VehicleCard {
  id: string;
  vehicle: string;
  client: string;
  /** ISO date (yyyy-MM-dd) on the second row, if any */
  date: string | null;
  /** Without a brand logo: show the vehicle on the lift (work in progress) instead of a car */
  lifted?: boolean;
  /** Cards that are not a vehicle (e.g. a client): own title, second line and icon */
  title?: string;
  /** Second row when there are no counts (e.g. the town of a client with nothing going on) */
  subtitle?: string;
  icon?: IconName;
  /** Yellow dot before the title (a client who pays cash): its accessible text */
  flagKey?: string;
  /** Counts on the second row (e.g. open worksheets, open / sent invoices) */
  badges?: CardBadge[];
  /** Finished (invoiced worksheet, paid invoice): grey card */
  done?: boolean;
  /** Status chip on the second row, after the date (e.g. an invoice to bill): `status-chip--{status}` */
  chip?: { status: InvoiceShownStatus; labelKey: string };
  /** Also found by the search but not shown (e.g. the number of an invoice) */
  keywords?: string;
  /**
   * A website (a supplier): the card is a link opening it in a new tab, the logo of the site in
   * front (unless `icon`); never selected
   */
  href?: string;
  /** Its menu (the "⋮" button at its end, e.g. edit / delete a supplier): none when empty */
  actions?: CardAction[];
}

/** An action of the menu of a card */
export interface CardAction {
  id: string;
  icon: IconName;
  labelKey: string;
}

export interface CardBadge {
  count: number;
  icon: IconName;
  /** Tones of the invoice status chips: open = to bill, sent = awaiting payment, overdue */
  tone: 'neutral' | 'open' | 'sent' | 'overdue';
  /** Accessible text, with {{count}} */
  labelKey: string;
}

export interface SortOption {
  id: string;
  labelKey: string;
}

export interface VehicleCardGroup {
  id: string;
  /** Translation key of the group heading; the first group (open items) has none in the design */
  titleKey: string | null;
  cards: VehicleCard[];
  /** Done items (invoiced worksheets, paid invoices, archived clients): the tab of the title opens the group, closed at first */
  collapsible?: boolean;
}

/**
 * Left side panel listing vehicle cards by group, with a search ("Left sidebar" component set
 * of the Figma file: Default / selected card / Closed). Used for worksheets, invoices, clients and
 * the suppliers of the shopping list (cards that are links to their website).
 */
@Component({
  selector: 'app-vehicle-sidebar',
  imports: [TopLayer, DatePipe, NgTemplateOutlet, TranslatePipe, Icon, Clearable, VehicleLogo, SiteLogo, Dropdown, PanelResize, SnapToGrid],
  templateUrl: './vehicle-sidebar.html',
  styleUrl: './vehicle-sidebar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // is-opening: read here, the binding runs also while the panel is closed (see opening)
  host: { '[class.is-open]': 'open()', '[class.is-opening]': 'opening()', '[class.is-closing]': 'leave.leaving()' },
})
export class VehicleSidebar {
  /** Name of the panel (rail, screen readers): no title is shown when it is open */
  readonly titleKey = input.required<string>();
  /** Placeholder of the search, saying what it looks in ("Search worksheets") */
  readonly searchKey = input('common.search');
  readonly groups = input.required<VehicleCardGroup[]>();
  readonly selectedId = input<string | null>(null);
  readonly open = input(true);
  /** Opened by the user (not when a page shows it already open): the panel slides in */
  protected readonly opening = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: (open, previous) => open && !!previous && !previous.source,
  });
  /** Label of the "New…" button; no button when null */
  readonly newLabelKey = input<string | null>(null);
  readonly emptyKey = input.required<string>();
  /** Shown on a card without vehicle nor client */
  readonly untitledKey = input<string>('worksheets.untitled');

  /** Ways to order the cards: a button next to the search opens them (none: no button) */
  readonly sortOptions = input<SortOption[]>([]);
  readonly sort = model<string | null>(null);

  /** Name of the "⋮" button of the cards that have a menu (e.g. "Actions of the supplier") */
  readonly actionsKey = input('common.actions');

  readonly selectCard = output<string>();
  /** An action chosen in the menu of a card */
  readonly cardAction = output<{ cardId: string; action: string }>();
  readonly create = output<void>();
  readonly openChange = output<boolean>();
  /** The panel starts to slide out (closing): what is joined to it lets go and goes with it */
  readonly closeStart = output<void>();

  /** Closing: the rail takes its place at once, the panel slides out to the left over it */
  protected readonly leave = panelLeave(() => this.openChange.emit(false));
  /**
   * Going back into its button (already closed for the page): what joins the band of the page
   * stays joined until it is gone, as it was joined at once when it opened (the opening in reverse)
   */
  readonly closing = this.leave.leaving;

  protected close(): void {
    this.closeStart.emit();
    this.leave.start();
  }

  /** Closed to make room (the transcript opening, see PanelsLayout): as with its button */
  slideOut(): void {
    if (this.open() && !this.leave.leaving()) this.close();
  }

  constructor() {
    // Opened again while sliding out: shown at once
    effect(() => {
      if (this.open()) untracked(() => this.leave.end());
    });
  }

  protected readonly query = signal('');
  /** Width chosen by dragging the right edge, kept from one page to the other */
  protected readonly widths = inject(PanelWidthService);

  /** What the search looks for (trimmed, lower case); empty: no search */
  private readonly search = computed(() => this.query().trim().toLowerCase());
  /** Collapsible groups opened (true) or closed (false) by their tab, by group id (no search) */
  private readonly toggled = signal<Record<string, boolean>>({});
  /** The same while searching, for this search only: each new search opens the groups again */
  private readonly toggledInSearch = linkedSignal<string, Record<string, boolean>>({
    source: this.search,
    computation: () => ({}),
  });

  /**
   * Groups filtered by the search; empty groups are hidden. A collapsible group is closed at
   * first, but open while searching (even if its tab closed it before) or when it holds the card
   * shown, so neither is ever hidden; its tab decides once used (during a search, for that search).
   */
  protected readonly visibleGroups = computed(() => {
    const query = this.search();
    const toggled = query ? this.toggledInSearch() : this.toggled();
    return this.groups()
      .map((group) => {
        const cards = group.cards.filter((card) => !query || searchText(card).includes(query));
        const holdsSelected = cards.some((card) => card.id === this.selectedId());
        const expanded = !group.collapsible || (toggled[group.id] ?? (!!query || holdsSelected));
        return { ...group, cards, expanded };
      })
      .filter((group) => group.cards.length > 0);
  });

  protected toggleGroup(id: string, expanded: boolean): void {
    const toggled = this.search() ? this.toggledInSearch : this.toggled;
    toggled.update((groups) => ({ ...groups, [id]: !expanded }));
  }
}

/** What the search looks in: vehicle, client, title, second line (even when hidden) and keywords */
const searchText = (card: VehicleCard): string =>
  [card.vehicle, card.client, card.title, card.subtitle, card.keywords].filter(Boolean).join(' ').toLowerCase();
