import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../../shared/icon/icon';
import { LineStatus, TranscriptChange } from '../../core/models/transcript.model';
import { WorksheetStore } from '../../core/services/worksheet.store';
import { InvoiceStore } from '../../core/services/invoice.store';
import { ClientService } from '../../core/services/client.service';
import { ChangeState, TranscriptRollbackService } from '../../core/services/transcript-rollback.service';

/**
 * One change of an assistant answer in the transcript: the worksheet or invoice, the field or
 * line, previous → new value (Planned / Done with a check of the final status colour); only
 * something added (a value where there was none, lines added to a text): + what was added. The card
 * takes the background of the line once changed; clicking it shows the changed element.
 * A small button in its bottom right corner rolls the change back, then applies it again.
 */
@Component({
  selector: 'app-transcript-change',
  imports: [NgTemplateOutlet, TranslatePipe, Icon],
  templateUrl: './transcript-change.html',
  styleUrl: './transcript-change.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranscriptChangeCard {
  private readonly worksheets = inject(WorksheetStore);
  private readonly invoices = inject(InvoiceStore);
  private readonly clients = inject(ClientService);
  private readonly rollback = inject(TranscriptRollbackService);

  readonly change = input.required<TranscriptChange>();
  /** Clicked: the card (the changed element is joined to it) */
  readonly show = output<HTMLElement>();

  /** Applied / rolled back… (null: no rollback button) */
  protected readonly state = computed<ChangeState | null>(() => this.rollback.state(this.change()));

  /**
   * Only something added: nothing before (a new item, client, worksheet, a line planned), or, the
   * status not moving, a value where there was none (a note) or lines added after the text
   * (comments, hours); what was added (its text, the new status), else null
   */
  protected readonly added = computed<{ text: string; status: LineStatus | null } | null>(() => {
    const { before, after, statusBefore, statusAfter } = this.change();
    if (!before && !statusBefore) return after || statusAfter ? { text: after, status: statusAfter ?? null } : null;
    if (statusBefore !== statusAfter) return null;
    if (!before) return after ? { text: after, status: null } : null;
    return after.startsWith(`${before}\n`) ? { text: after.slice(before.length + 1), status: null } : null;
  });

  /** Planned / Done shown by the card: the previous one once rolled back */
  protected readonly status = computed(() =>
    this.state() === 'rolled-back' ? this.change().statusBefore : this.change().statusAfter,
  );

  protected readonly rollbackLabelKey = computed(() => {
    switch (this.state()) {
      case 'rolled-back':
        return 'transcript.reapply';
      case 'changed':
        return 'transcript.rollbackChanged';
      case 'locked':
        return 'transcript.rollbackLocked';
      default:
        return 'transcript.rollback';
    }
  });

  protected toggleRollback(): void {
    if (this.state() === 'rolled-back') this.rollback.reapply(this.change());
    else this.rollback.rollback(this.change());
  }

  protected targetIcon(): 'invoice' | 'tool' | 'cart' | 'person' {
    const icons = { invoice: 'invoice', 'shopping-list': 'cart', client: 'person', worksheet: 'tool' } as const;
    return icons[this.change().target.type];
  }

  /** What a change is about: "Kia Ceed – Fabrice Favre", the invoice number or the client */
  protected targetLabel(): { key: string; params: Record<string, string> } {
    if (this.change().target.type === 'shopping-list') {
      return { key: 'transcript.shoppingList', params: {} };
    }
    if (this.change().target.type === 'client') {
      return { key: 'transcript.client', params: { name: this.clients.nameOf(this.change().target.id) } };
    }
    if (this.change().target.type === 'invoice') {
      return { key: 'transcript.invoice', params: { number: this.invoices.getById(this.change().target.id)?.number ?? '' } };
    }
    const worksheet = this.worksheets.getById(this.change().target.id);
    return { key: 'transcript.worksheet', params: { vehicle: worksheet?.vehicle ?? '', client: this.clients.nameOf(worksheet?.clientId) } };
  }
}
