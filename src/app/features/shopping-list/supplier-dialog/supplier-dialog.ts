import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ModalDialog } from '../../../shared/modal-dialog/modal-dialog';
import { websiteUrl } from '../../../core/services/supplier.service';
import { Supplier } from '../../../core/models/supplier.model';

/**
 * A supplier, new or edited: its name and its website ("esa.ch" is enough: https:// is added).
 * Saved only when both are there; Escape or Cancel leave it (a click outside too, while nothing
 * was typed).
 */
@Component({
  selector: 'app-supplier-dialog',
  imports: [TranslatePipe, ModalDialog],
  template: `
    <dialog
      class="dialog"
      aria-labelledby="supplier-title"
      appModalDialog
      [closeOnBackdrop]="!dirty()"
      (dismiss)="closed.emit()"
    >
      <form class="dialog__box" (submit)="save($event)">
        <h2 id="supplier-title" class="text-heading">
          {{ (supplier() ? 'suppliers.editTitle' : 'suppliers.new') | translate }}
        </h2>
        <div class="dialog__body">
          <label class="field">
            <span class="field__label">{{ 'suppliers.name' | translate }}</span>
            <input class="input" type="text" autofocus [value]="name()" (input)="name.set($any($event.target).value)" />
          </label>
          <label class="field">
            <span class="field__label">{{ 'suppliers.website' | translate }}</span>
            <input
              class="input"
              type="url"
              inputmode="url"
              placeholder="www.example.ch"
              [value]="website()"
              (input)="website.set($any($event.target).value)"
            />
          </label>
        </div>
        <div class="dialog__actions">
          <button type="button" class="button" (click)="closed.emit()">{{ 'common.cancel' | translate }}</button>
          <button type="submit" class="button button--primary" [disabled]="!valid()">
            {{ (supplier() ? 'common.save' : 'shoppingList.add') | translate }}
          </button>
        </div>
      </form>
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierDialog {
  /** The supplier edited; none: a new one */
  readonly supplier = input<Supplier | null>(null);

  readonly saved = output<{ name: string; url: string }>();
  readonly closed = output<void>();

  protected readonly name = linkedSignal(() => this.supplier()?.name ?? '');
  protected readonly website = linkedSignal(() => this.supplier()?.url ?? '');
  private readonly url = computed(() => websiteUrl(this.website()));
  protected readonly valid = computed(() => !!this.name().trim() && !!this.url());
  /** Something typed: a click outside does not throw it away */
  protected readonly dirty = computed(
    () => this.name() !== (this.supplier()?.name ?? '') || this.website() !== (this.supplier()?.url ?? ''),
  );

  protected save(event: Event): void {
    event.preventDefault();
    const url = this.url();
    if (!this.name().trim() || !url) return;
    this.saved.emit({ name: this.name().trim(), url });
  }
}
