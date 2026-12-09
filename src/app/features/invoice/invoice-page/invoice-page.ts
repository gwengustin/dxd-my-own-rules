import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';

import { Router } from '@angular/router';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { toSignal } from '@angular/core/rxjs-interop';



/** Placeholder replaced by each invoice number in the translated title */

const NUMBER_SLOT = '{{n}}';

import { InvoiceStore } from '../../../core/services/invoice.store';

import { WorksheetStore } from '../../../core/services/worksheet.store';

import { WorksheetSettingsStore } from '../../../core/services/worksheet-settings.store';

import { ClientService } from '../../../core/services/client.service';

import { Invoice, InvoiceShownStatus } from '../../../core/models/invoice.model';

import { PanelsLayout } from '../../../layout/panels-layout/panels-layout';

import { VehicleCard, VehicleCardGroup, VehicleSidebar } from '../../../shared/vehicle-sidebar/vehicle-sidebar';

import { InvoiceDocument, ItemChange } from '../invoice-document/invoice-document';

import { Icon } from '../../../shared/icon/icon';

import { cardLink } from '../../../shared/vehicle-sidebar/card-link';

import { selectionLink } from '../../../shared/selection-link';



/** Invoices: list on the left (open, sent, paid), the selected invoice in the middle. */

@Component({

  selector: 'app-invoice-page',

  imports: [TranslatePipe, Icon, PanelsLayout, VehicleSidebar, InvoiceDocument],

  templateUrl: './invoice-page.html',

  styleUrl: './invoice-page.scss',

  changeDetection: ChangeDetectionStrategy.OnPush,

})

export class InvoicePage {

  private readonly router = inject(Router);

  protected readonly store = inject(InvoiceStore);

  protected readonly worksheets = inject(WorksheetStore);

  protected readonly settings = inject(WorksheetSettingsStore);

  protected readonly clients = inject(ClientService);

  private readonly translate = inject(TranslateService);

  private readonly layout = viewChild.required(PanelsLayout);

  private readonly invoiceDocument = viewChild(InvoiceDocument);

  private readonly hours = viewChild<ElementRef<HTMLElement>>('hours');



  /** Route parameter `:id` (bound via withComponentInputBinding) */

  readonly id = input<string>();



  protected readonly invoice = computed(() => this.store.getById(this.id() ?? null));

  protected readonly loaded = computed(() => this.store.loaded() && this.worksheets.loaded());



  /** "Invoice No …" in the current language (updated when it changes), for the search of the cards */
  private readonly numberLabel = toSignal(this.translate.stream('invoice.number', { number: NUMBER_SLOT }));

  /** Invoices as cards of the left panel (vehicle and client come from their worksheet), in two
   * rows: vehicle - client, then the date and the status chip. The ones still to deal with
   * together, in the order of their life (to bill, awaiting payment, overdue), each with its chip; the
   * paid ones (grey, no chip) in their own group, closed at first. The number is not shown but
   * the search finds it */
  protected readonly cardGroups = computed<VehicleCardGroup[]>(() => {
    const byStatus = this.store.byStatus();
    const card = (invoice: Invoice): VehicleCard => {
      const worksheet = this.worksheets.getById(invoice.worksheetId);
      const shown = this.store.shownStatus(invoice);
      return {
        id: invoice.id,
        vehicle: worksheet?.vehicle ?? '',
        client: this.clients.nameOf(worksheet?.clientId),
        // The date of the work (its worksheet), as on the invoice
        date: worksheet?.date ?? null,
        keywords: String(this.numberLabel() ?? '').replace(NUMBER_SLOT, invoice.number),
        done: invoice.status === 'paid',
        chip: shown === 'paid' ? undefined : { status: shown, labelKey: `invoice.status.${shown}` },
      };
    };
    // Newest first within each status (see InvoiceStore.byStatus)
    const order: InvoiceShownStatus[] = ['open', 'sent', 'overdue'];
    const toDeal = [...byStatus.open, ...byStatus.sent]
      .map(card)
      .sort((x, y) => order.indexOf(x.chip!.status) - order.indexOf(y.chip!.status));
    return [
      { id: 'toDeal', titleKey: null, cards: toDeal },
      { id: 'paid', titleKey: 'invoices.groups.paid', cards: byStatus.paid.map(card), collapsible: true },
    ];
  });



  /** The card shown joins the invoice: where it shows (it is often taller than the window) */

  protected readonly card = cardLink({

    shown: computed(() => this.invoice()?.id),

    open: () => this.layout().sidebarOpen(),

    target: () => {

      const sheet = this.invoiceDocument()?.sheet()?.nativeElement;

      return sheet && { element: sheet, partial: true };

    },
    bend: true,

  });



  constructor() {

    // While billing, the hours joined to the invoice by a grey link: beside it, or above it on a

    // narrow page (vertical); both are framed: each keeps its border, the link stops on it

    selectionLink('hours', 'aside.hours', 'article.invoice', { overlap: 0, stacked: true });



    // The hours (while billing) face the labour lines, or the first lines without labour: where

    // they start in the invoice, and the height of the hours (to keep them in the middle)

    effect((onCleanup) => {

      const hours = this.hours()?.nativeElement;

      const sheet = this.invoiceDocument()?.sheet()?.nativeElement;

      if (!hours || !sheet) return;

      const place = () => {

        const lines =

          sheet.querySelector<HTMLElement>('[data-section="labour"]') ?? sheet.querySelector<HTMLElement>('.items');

        const start = lines ? lines.getBoundingClientRect().top - sheet.getBoundingClientRect().top : 0;

        hours.style.setProperty('--hours-start', `${Math.max(0, start)}px`);

        hours.style.setProperty('--hours-height', `${hours.offsetHeight}px`);

      };

      // Again when the invoice (its lines) or the hours change size

      const observer = new ResizeObserver(place);

      observer.observe(sheet);

      observer.observe(hours);

      onCleanup(() => observer.disconnect());

    });



    this.store.load();

    this.worksheets.load();



    // Without a valid id, show the first open invoice

    effect(() => {

      if (!this.loaded() || this.invoice()) return;

      const first = this.store.byStatus().open[0] ?? this.store.invoices()[0];

      if (first) this.router.navigate(['/invoices', first.id], { replaceUrl: true });

    });

  }



  protected select(id: string): void {

    this.router.navigate(['/invoices', id]);

    this.layout().closeSidebarOnSmallScreens();

    // Also the card already shown: joined again

    this.card.join();

  }



  /**

   * No backend yet: the browser prints the invoice (its print dialog offers "Save as PDF").

   * The print styles keep only the invoice; the page title becomes the suggested file name.

   */

  protected saveAsPdf(invoice: Invoice, client: string | undefined): void {

    const title = document.title;

    const number = this.translate.instant('invoice.number', { number: invoice.number });

    document.title = client ? `${number} - ${client}` : number;

    window.print();

    document.title = title;

  }



  protected changeItem(invoiceId: string, { sectionId, itemId, changes }: ItemChange): void {

    this.store.updateItem(invoiceId, sectionId, itemId, changes);

  }

}

