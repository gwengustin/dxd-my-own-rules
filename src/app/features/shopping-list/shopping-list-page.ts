import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { SnapToGrid } from '../../shared/snap-to-grid/snap-to-grid';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ShoppingListService } from '../../core/services/shopping-list.service';
import { ClientService } from '../../core/services/client.service';
import { ShoppingListItem } from '../../core/models/shopping-list.model';
import { PanelsLayout } from '../../layout/panels-layout/panels-layout';
import { VehicleLogo } from '../../shared/vehicle-logo/vehicle-logo';
import { Icon } from '../../shared/icon/icon';
import { VehicleDialog } from '../../shared/vehicle-dialog/vehicle-dialog';
import { Combobox } from '../../shared/combobox/combobox';
import { WorksheetStore } from '../../core/services/worksheet.store';
import { SupplierService } from '../../core/services/supplier.service';
import { CardAction, VehicleCardGroup, VehicleSidebar } from '../../shared/vehicle-sidebar/vehicle-sidebar';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { SupplierDialog } from './supplier-dialog/supplier-dialog';
import { scrollIntoArea, scrollableParent } from '../../shared/scroll-into-area';

/** Ordered items shown at first, and added by each "Load more" */
const ORDERED_PAGE = 10;

/**
 * Shopping list, with the suppliers of the garage in the side panel (links to their website, in
 * alphabetical order; added or edited in a dialog, deleted after a confirmation). Items in the order they were added, each optionally linked to a client (link to
 * its page) and / or one of its vehicles (opens its vehicle info), checked once ordered. The
 * ordered ones above (the latest 10, "Load more" for older ones), then "To order" and the others; opens on that title (the ordered ones above
 * it); new items are added at the bottom.
 */
@Component({
  selector: 'app-shopping-list-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    PanelsLayout,
    VehicleSidebar,
    VehicleLogo,
    Icon,
    VehicleDialog,
    SupplierDialog,
    ConfirmDialog,
    SnapToGrid,
    Combobox,
  ],
  templateUrl: './shopping-list-page.html',
  styleUrl: './shopping-list-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShoppingListPage {
  protected readonly list = inject(ShoppingListService);
  protected readonly clients = inject(ClientService);
  protected readonly worksheets = inject(WorksheetStore);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly suppliers = inject(SupplierService);

  /** The suppliers as cards of the side panel: a link to their site, its address under the name */
  protected readonly supplierCards = computed<VehicleCardGroup[]>(() => [
    {
      id: 'suppliers',
      titleKey: null,
      cards: this.suppliers.suppliers().map((supplier) => ({
        id: supplier.id,
        vehicle: '',
        client: '',
        date: null,
        title: supplier.name,
        subtitle: siteName(supplier.url),
        href: supplier.url,
        actions: SUPPLIER_ACTIONS,
      })),
    },
  ]);

  /** The supplier dialog: a new one ('new') or the one edited (its id); null: closed */
  protected readonly supplierDialog = signal<string | null>(null);
  protected readonly editedSupplier = computed(() => {
    const id = this.supplierDialog();
    return id && id !== 'new' ? (this.suppliers.getById(id) ?? null) : null;
  });
  /** The supplier to delete, asked to confirm */
  protected readonly supplierToDelete = signal<{ id: string; name: string } | null>(null);

  protected supplierAction({ cardId, action }: { cardId: string; action: string }): void {
    const supplier = this.suppliers.getById(cardId);
    if (!supplier) return;
    if (action === 'edit') this.supplierDialog.set(supplier.id);
    else if (action === 'delete') this.supplierToDelete.set({ id: supplier.id, name: supplier.name });
  }

  protected saveSupplier({ name, url }: { name: string; url: string }): void {
    const edited = this.editedSupplier();
    if (edited) this.suppliers.update(edited.id, name, url);
    else this.suppliers.add(name, url);
    this.supplierDialog.set(null);
  }

  /** Already ordered (above), then the ones to order; both in the order they were added */
  protected readonly ordered = computed(() => this.list.items().filter((item) => item.ordered));
  protected readonly toOrder = computed(() => this.list.items().filter((item) => !item.ordered));

  /** Ordered items shown (the latest ones): 10, 10 more for each "Load more" */
  private readonly orderedLimit = signal(ORDERED_PAGE);
  protected readonly orderedShown = computed(() => this.ordered().slice(-this.orderedLimit()));
  protected readonly hasMoreOrdered = computed(() => this.ordered().length > this.orderedLimit());
  private readonly injector = inject(Injector);

  /** 10 more ordered items, above: the items shown stay in place */
  protected loadMoreOrdered(event: Event): void {
    const area = scrollableParent(event.currentTarget as HTMLElement);
    const fromBottom = area ? area.scrollHeight - area.scrollTop : 0;
    this.orderedLimit.update((limit) => limit + ORDERED_PAGE);
    if (area) afterNextRender(() => (area.scrollTop = area.scrollHeight - fromBottom), { injector: this.injector });
  }

  /** Vehicle info dialog (vehicle chip of an item); renaming the vehicle renames its worksheets */
  protected readonly openVehicle = signal<{ clientId: string; vehicleId: string } | null>(null);
  protected readonly dialogVehicle = computed(() => {
    const open = this.openVehicle();
    const client = open && this.clients.getById(open.clientId);
    const vehicle = client?.vehicles.find((v) => v.id === open!.vehicleId);
    return client && vehicle ? { client, vehicle } : null;
  });

  /** New item form */
  protected readonly newLabel = signal('');
  protected readonly newQuantity = signal(1);
  /** Client and vehicle chosen by name, as on the worksheet (a name not known: none) */
  protected readonly newClientName = signal('');
  protected readonly newVehicleName = signal('');
  protected readonly newClient = computed(() => this.clients.byName(this.newClientName()));
  /** Its vehicles still brought in (the archived ones are not suggested, as on the worksheet) */
  protected readonly newVehicleNames = computed(() =>
    (this.newClient()?.vehicles ?? [])
      .filter((vehicle) => !vehicle.archived)
      .map((vehicle) => vehicle.name)
      .filter(Boolean),
  );

  constructor() {
    // Once loaded: the "To order" title at the very top of the screen, whole; the ordered items
    // above it are out of view (the gap between the groups), none cut by the edge
    let scrolled = false;
    effect(() => {
      if (scrolled || this.list.items().length === 0) return;
      scrolled = true;
      requestAnimationFrame(() => this.keepToOrderOnTop());
    });
  }

  /**
   * Scrolls "To order" to the top, again each time the page changes size while it settles (the
   * rows rounded to the grid by SnapToGrid a frame later, the fonts arriving), until the user
   * scrolls or 1.5 s have passed
   */
  private keepToOrderOnTop(): void {
    const page = this.host.nativeElement.querySelector('.page-content');
    const title = this.host.nativeElement.querySelector('.to-order');
    const area = title && scrollableParent(title);
    if (!page || !title || !area) return;
    const pin = () => scrollIntoArea(title, { margin: 0 });
    const observer = new ResizeObserver(pin);
    const userEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    const stop = () => {
      observer.disconnect();
      clearTimeout(timeout);
      userEvents.forEach((type) => area.removeEventListener(type, stop));
    };
    const timeout = setTimeout(stop, 1500);
    userEvents.forEach((type) => area.addEventListener(type, stop, { passive: true }));
    observer.observe(page);
    pin();
  }

  protected clientOf(item: ShoppingListItem) {
    return this.clients.getById(item.clientId);
  }

  protected vehicleOf(item: ShoppingListItem) {
    return this.clientOf(item)?.vehicles.find((vehicle) => vehicle.id === item.vehicleId);
  }

  protected chooseClient(name: string): void {
    this.newClientName.set(name);
    this.newVehicleName.set('');
  }

  protected add(event: Event): void {
    event.preventDefault();
    const label = this.newLabel().trim();
    if (!label) return;
    const item = this.list.add({
      label,
      quantity: Math.max(1, this.newQuantity() || 1),
      clientId: this.newClient()?.id,
      vehicleId: this.clients.vehicleOf(this.newClient()?.id, this.newVehicleName())?.id,
    });
    this.newLabel.set('');
    this.newQuantity.set(1);
    requestAnimationFrame(() => {
      const added = this.host.nativeElement.querySelector(`[data-area="item:${item.id}"]`);
      if (added) scrollIntoArea(added, { block: 'center', smooth: true });
    });
  }
}

/** The menu of a supplier card */
const SUPPLIER_ACTIONS: CardAction[] = [
  { id: 'edit', icon: 'edit', labelKey: 'suppliers.edit' },
  { id: 'delete', icon: 'delete', labelKey: 'suppliers.delete' },
];

/** The address of a site as shown under its name: "https://www.esa.ch/" → "esa.ch" */
function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
