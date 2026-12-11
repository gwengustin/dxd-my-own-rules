import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ApiService } from '../api/api.service';
import { API_ENDPOINTS } from '../api/api.config';
import { Company } from '../models/company.model';
import {
  Invoice,
  InvoiceItem,
  InvoiceSection,
  InvoiceShownStatus,
  InvoiceStatus,
  shownStatus,
} from '../models/invoice.model';
import { TemplateSection } from '../models/worksheet-template.model';
import { Worksheet, parseQuantity } from '../models/worksheet.model';
import { onDataLanguageChange } from './language.service';
import { relocalize } from '../utils/localized';
import { UndoService } from './undo.service';
import { todayIso } from '../utils/dates';

/** Fields of an item that can be edited while the invoice is open (note: undefined = deleted) */
export type EditableItemFields = Partial<Pick<InvoiceItem, 'quantity' | 'price' | 'discount' | 'note' | 'hideNote'>>;

/**
 * Invoices and the garage settings (VAT, hourly rates…), kept in memory for the prototype;
 * replace the methods with API calls once a backend exists.
 *
 * Edits of an open invoice are recorded for undo / redo (see UndoService); sending it or marking
 * it paid cannot be undone.
 */
@Injectable({ providedIn: 'root' })
export class InvoiceStore {
  private readonly api = inject(ApiService);
  private readonly history = inject(UndoService);

  private readonly _invoices = signal<Invoice[]>([]);
  private readonly _company = signal<Company | null>(null);
  private readonly _loaded = signal(false);
  private loading = false;

  constructor() {
    // The texts of the data written in the new language
    onDataLanguageChange((language) => {
      this.history.rewrite(this._invoices, (invoices) => relocalize(invoices, language));
      this._company.update((company) => relocalize(company, language));
    });
  }

  /** Shown invoices (not the ones of a reopened worksheet) */
  readonly invoices = computed(() => this._invoices().filter((invoice) => !invoice.hidden));
  readonly company = this._company.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  /** Invoices by status, newest first */
  readonly byStatus = computed(() => {
    const groups: Record<InvoiceStatus, Invoice[]> = { open: [], sent: [], paid: [] };
    const newestFirst = [...this.invoices()].sort(
      (a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number),
    );
    for (const invoice of newestFirst) groups[invoice.status].push(invoice);
    return groups;
  });

  /** Invoices to bill (open): badge of the "Invoice" navigation pill */
  readonly toBillCount = computed(() => this.invoices().filter((invoice) => invoice.status === 'open').length);

  load(): void {
    if (this._loaded() || this.loading) return;
    this.loading = true;
    forkJoin({
      invoices: this.api.get<Invoice[]>(API_ENDPOINTS.invoices),
      company: this.api.get<Company>(API_ENDPOINTS.company),
    }).subscribe(({ invoices, company }) => {
      // Invoices created before the data arrived stay on top
      this._invoices.update((created) => [...created, ...invoices]);
      this.history.track(this._invoices);
      this._company.set(company);
      this._loaded.set(true);
    });
  }

  /** Status to show: 'overdue' for a sent invoice past the payment term of the garage */
  shownStatus(invoice: Invoice): InvoiceShownStatus {
    const company = this._company();
    return company ? shownStatus(invoice, company.paymentTermDays) : invoice.status;
  }

  getById(id: string | null): Invoice | undefined {
    return this.invoices().find((invoice) => invoice.id === id);
  }

  /** Most recent invoice of a worksheet */
  latestFor(worksheetId: string): Invoice | undefined {
    return [...this.invoices()]
      .filter((invoice) => invoice.worksheetId === worksheetId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number))[0];
  }

  /**
   * Open invoice of the done lines of a worksheet (see `itemsOf`); labour at the client's hourly
   * rate (`clientRateId`, else the default one). A worksheet has at most one open invoice: asking
   * again returns it, shown again if the worksheet had been reopened, its items following the done
   * lines of the worksheet (what was entered on the invoice is kept, see `mergeItems`).
   */
  createFromWorksheet(worksheet: Worksheet, sections: TemplateSection[], clientRateId?: string): Invoice {
    const existing = this._invoices().find((invoice) => invoice.worksheetId === worksheet.id && invoice.status === 'open');
    if (existing) {
      const price = this.hourlyPrice(existing.rateId);
      this.patch(existing.id, ({ hidden: _hidden, ...invoice }) => ({
        ...invoice,
        sections: mergeItems(invoice.sections, itemsOf(worksheet, sections, price)),
      }));
      return this.getById(existing.id) ?? existing;
    }

    const company = this._company();
    const known = (id: string | undefined) => !!id && !!company?.hourlyRates.some((rate) => rate.id === id);
    const rateId = known(clientRateId) ? clientRateId! : (company?.defaultRateId ?? '');
    const today = todayIso();
    const number = this.nextNumber(today);

    const invoice: Invoice = {
      id: `inv-${number}`,
      number,
      worksheetId: worksheet.id,
      status: 'open',
      date: today,
      sentOn: null,
      rateId,
      sections: itemsOf(worksheet, sections, this.hourlyPrice(rateId)),
    };
    this._invoices.update((list) => [invoice, ...list]);
    return invoice;
  }

  /**
   * The worksheet is reopened: its invoice is hidden (kept, see `createFromWorksheet`). A sent one
   * is open again, the date it was sent kept to warn that the next version is not the one sent;
   * a paid one is not touched (its worksheet cannot be reopened)
   */
  hideInvoiceOf(worksheetId: string): void {
    this._invoices.update((list) =>
      list.map((invoice): Invoice => {
        if (invoice.worksheetId !== worksheetId || invoice.status === 'paid') return invoice;
        if (invoice.status === 'open') return { ...invoice, hidden: true };
        return { ...invoice, status: 'open', sentOn: null, earlierSentOn: invoice.sentOn ?? undefined, hidden: true };
      }),
    );
  }

  /** Invoice hidden since its worksheet was reopened (see `hideInvoiceOf`) */
  hiddenOf(worksheetId: string): Invoice | undefined {
    return this._invoices().find((invoice) => invoice.worksheetId === worksheetId && invoice.hidden);
  }

  /**
   * Its reopened worksheet is deleted: so is its hidden invoice (same undo step as the worksheet:
   * call it right after WorksheetStore.remove)
   */
  removeHiddenOf(worksheetId: string): void {
    if (!this.hiddenOf(worksheetId)) return;
    this.history.record();
    this._invoices.update((list) => list.filter((invoice) => !(invoice.worksheetId === worksheetId && invoice.hidden)));
  }

  /** Sends an open invoice: it becomes read-only and its payment term starts today */
  send(id: string): void {
    const today = todayIso();
    // This version is the one sent now
    this.patch(id, ({ earlierSentOn: _earlier, ...invoice }) => ({ ...invoice, status: 'sent', sentOn: today }));
    this.history.clear();
  }

  /** A sent invoice has been paid by the client */
  markPaid(id: string): void {
    this.patch(id, (invoice) => ({ ...invoice, status: 'paid' }), 'sent');
    this.history.clear();
  }

  /** Changes the hourly rate: the labour items (counted in hours) take its price */
  setRate(id: string, rateId: string): void {
    const price = this._company()?.hourlyRates.find((rate) => rate.id === rateId)?.price;
    if (price === undefined) return;
    this.edit(id, (invoice) => ({
      ...invoice,
      rateId,
      sections: invoice.sections.map((section) => ({
        ...section,
        items: section.items.map((item) => (item.unit === 'hour' ? { ...item, price } : item)),
      })),
    }));
  }

  /** Shows or hides the observations and tips on the invoice (they are kept) */
  setObservationHidden(id: string, hidden: boolean): void {
    this.edit(id, (invoice) => ({ ...invoice, hideObservation: hidden }));
  }

  updateItem(id: string, sectionId: string, itemId: string, changes: EditableItemFields): void {
    this.edit(id, (invoice) => ({
      ...invoice,
      sections: invoice.sections.map((section) =>
        section.sectionId !== sectionId
          ? section
          : { ...section, items: section.items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)) },
      ),
    }));
  }

  /** Price of an hourly rate of the garage (0 when unknown) */
  private hourlyPrice(rateId: string): number {
    return this._company()?.hourlyRates.find((rate) => rate.id === rateId)?.price ?? 0;
  }

  /** Invoice numbers: 2 + yyMMdd of the invoice date (2261025), +1 while already taken */
  private nextNumber(isoDate: string): string {
    const taken = new Set(this._invoices().map((invoice) => invoice.number));
    let number = Number(`2${isoDate.slice(2, 4)}${isoDate.slice(5, 7)}${isoDate.slice(8, 10)}`);
    while (taken.has(String(number))) number++;
    return String(number);
  }

  /** Edit of an open invoice (one undo step) */
  private edit(id: string, fn: (invoice: Invoice) => Invoice): void {
    if (this.getById(id)?.status !== 'open') return;
    this.history.record();
    this.patch(id, fn);
  }

  /** Applies a change to an invoice in the given status (by default only open invoices are edited) */
  private patch(id: string, fn: (invoice: Invoice) => Invoice, status: InvoiceStatus = 'open'): void {
    this._invoices.update((list) =>
      list.map((invoice) => (invoice.id === id && invoice.status === status ? fn(invoice) : invoice)),
    );
  }
}

/**
 * Items of the done lines of a worksheet, by template section: one per line (with the note of the
 * line), counted in the unit of its section (fluids: the quantity filled in the worksheet, else 1);
 * labour at `hourlyPrice`, other prices to fill in
 */
function itemsOf(worksheet: Worksheet, sections: TemplateSection[], hourlyPrice: number): InvoiceSection[] {
  return sections.map((section) => ({
    sectionId: section.id,
    items: section.lines.flatMap((line) =>
      Object.keys(worksheet.lines)
        .filter((key) => (key === line.id || key.startsWith(`${line.id}~`)) && worksheet.lines[key].done)
        .map((key): InvoiceItem => {
          const state = worksheet.lines[key];
          const text = line.titleKey ? undefined : String(state.values[line.fields?.[0]?.id ?? ''] ?? '');
          const note = state.note?.trim();
          return {
            id: key,
            ...(line.titleKey ? { lineId: line.id } : { text }),
            quantity: (section.invoiceUnit === 'litre' && parseQuantity(state.quantity)) || 1,
            unit: section.invoiceUnit,
            price: section.invoiceUnit === 'hour' ? hourlyPrice : 0,
            discount: 0,
            // The note of the line ("sans les bougies"), under the item
            ...(note ? { note } : {}),
          };
        }),
    ),
  }));
}

/**
 * Items of an invoice whose worksheet was reopened, invoiced again: the done lines of the worksheet
 * (`fresh`, in the order of the template: the lines done since are added, the ones no longer
 * "Done" removed). An item already there keeps what was entered on the invoice (quantity, price,
 * discount, note); only its free text follows the worksheet ("Other" lines: not editable on the
 * invoice)
 */
function mergeItems(current: InvoiceSection[], fresh: InvoiceSection[]): InvoiceSection[] {
  return fresh.map((section) => ({
    ...section,
    items: section.items.map((item) => {
      const kept = current.find((old) => old.sectionId === section.sectionId)?.items.find((old) => old.id === item.id);
      return kept ? { ...kept, ...(item.text !== undefined ? { text: item.text } : {}) } : item;
    }),
  }));
}
