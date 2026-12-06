import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ModalDialog } from '../modal-dialog/modal-dialog';
import { Icon } from '../icon/icon';

/**
 * Asks to confirm an action (e.g. delete a worksheet). Escape, a click on the backdrop or
 * "Cancel" cancel it; the confirm button is red for a destructive action (`danger`).
 * `warningKey`: what else the action does that deserves attention (a warning under the message,
 * same params).
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [TranslatePipe, ModalDialog, Icon],
  template: `
    <dialog
      class="dialog"
      aria-labelledby="confirm-title"
      [attr.aria-describedby]="warningKey() ? 'confirm-message confirm-warning' : 'confirm-message'"
      appModalDialog
      (dismiss)="cancelled.emit()"
    >
      <form class="dialog__box" (submit)="$event.preventDefault(); confirmed.emit()">
        <h2 id="confirm-title" class="text-subheading">{{ titleKey() | translate }}</h2>
        <p id="confirm-message" class="dialog__body">{{ messageKey() | translate: params() }}</p>
        @if (warningKey(); as warning) {
          <p id="confirm-warning" class="notice notice--warning">
            <app-icon name="warning" />
            <span>{{ warning | translate: params() }}</span>
          </p>
        }
        <div class="dialog__actions">
          <button type="button" class="button" (click)="cancelled.emit()">{{ 'common.cancel' | translate }}</button>
          <button type="submit" class="button" [class.button--danger]="danger()" [class.button--primary]="!danger()">
            {{ confirmKey() | translate }}
          </button>
        </div>
      </form>
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly titleKey = input.required<string>();
  readonly messageKey = input.required<string>();
  readonly params = input<Record<string, string>>({});
  readonly confirmKey = input.required<string>();
  readonly danger = input(false);
  readonly warningKey = input<string | null>(null);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
