import { Injectable, computed, inject } from '@angular/core';
import { WorksheetStore } from './worksheet.store';
import { InvoiceStore } from './invoice.store';

/** What is going on with a client (from its worksheets and their invoices) */
export interface ClientActivity {
  /** Latest worksheet or invoice date (yyyy-MM-dd), '' if none */
  lastDate: string;
  openWorksheets: number;
  openInvoices: number;
  /** Sent, not paid yet, still within the payment term */
  sentInvoices: number;
  /** Sent, not paid after the payment term */
  overdueInvoices: number;
}

const NO_ACTIVITY: ClientActivity = {
  lastDate: '',
  openWorksheets: 0,
  openInvoices: 0,
  sentInvoices: 0,
  overdueInvoices: 0,
};

/**
 * Activity of each client, computed from the worksheets (which refer to clients by id) and the
 * invoices (through their worksheet). Used to order and badge the client list.
 */
@Injectable({ providedIn: 'root' })
export class ClientActivityService {
  private readonly worksheets = inject(WorksheetStore);
  private readonly invoices = inject(InvoiceStore);

  private readonly byClient = computed(() => {
    const result = new Map<string, ClientActivity>();
    const entry = (clientId: string) => {
      if (!result.has(clientId)) result.set(clientId, { ...NO_ACTIVITY });
      return result.get(clientId)!;
    };
    const worksheets = new Map(this.worksheets.worksheets().map((worksheet) => [worksheet.id, worksheet]));
    for (const worksheet of worksheets.values()) {
      const activity = entry(worksheet.clientId);
      if (worksheet.status === 'open') activity.openWorksheets++;
      if (worksheet.date && worksheet.date > activity.lastDate) activity.lastDate = worksheet.date;
    }
    for (const invoice of this.invoices.invoices()) {
      const worksheet = worksheets.get(invoice.worksheetId);
      if (!worksheet) continue;
      const activity = entry(worksheet.clientId);
      const status = this.invoices.shownStatus(invoice);
      if (status === 'open') activity.openInvoices++;
      if (status === 'sent') activity.sentInvoices++;
      if (status === 'overdue') activity.overdueInvoices++;
      if (invoice.date > activity.lastDate) activity.lastDate = invoice.date;
    }
    return result;
  });

  of(clientId: string): ClientActivity {
    return this.byClient().get(clientId) ?? NO_ACTIVITY;
  }
}
