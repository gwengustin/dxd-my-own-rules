import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { DatePicker } from '../date-picker/date-picker';
import { Icon } from '../icon/icon';
import { TopLayer } from '../top-layer/top-layer';

/** YYYY-MM-DD as the app writes dates: DD.MM.YYYY ('' stays '') */
export function dateText(iso: string | null | undefined): string {
  return iso ? iso.split('-').reverse().join('.') : '';
}

/**
 * A date to choose, in place of the browser's <input type="date">: the day written as the app
 * writes dates (DD.MM.YYYY), the calendar icon on its right; a click, ↓, Enter or Space opens
 * <app-date-picker> under it (in the top layer, like the list of <app-select>). Picking a day, or
 * Escape, closes it and gives the keyboard back; so does leaving it. Inside a field, its icon and
 * month are placed on the pill.
 */
@Component({
  selector: 'app-date-input',
  imports: [DatePicker, Icon, TopLayer, TranslatePipe],
  template: `
    <button
      #trigger
      type="button"
      class="input date-input__trigger"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="ariaLabel()"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown)="onKeydown($event)"
    >
      @if (text()) {
        {{ text() }}
      } @else {
        <span class="date-input__placeholder">{{ 'datePicker.placeholder' | translate }}</span>
      }
    </button>
    <span class="field-button field-button--placed date-input__icon" aria-hidden="true">
      <app-icon name="calendar" size="small" />
    </span>
    @if (open()) {
      <app-date-picker
        appTopLayer
        class="date-input__picker"
        [value]="value() ?? ''"
        [max]="max()"
        [clearable]="clearable()"
        (valueChange)="pick($event)"
        (closed)="close(true)"
        (mousedown)="$event.preventDefault()"
      />
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }

    // The day, and room on the right for the icon
    .date-input__trigger {
      display: flex;
      align-items: center;
      padding-right: calc(var(--space-200) + var(--field-button-size) + var(--space-200));
      text-align: left;
      white-space: nowrap;
      cursor: pointer;

      &:disabled {
        cursor: default;
      }
    }

    // Inside a field the icon is placed on the pill, in its padding (see .field)
    :host-context(.field) .date-input__trigger {
      padding-right: var(--field-button-size);
    }

    .date-input__placeholder {
      color: var(--color-grey);
    }

    // Only a picture: the click goes to the control
    .date-input__icon {
      pointer-events: none;
    }

    // Right under the control, on its left edge (no gap, as the list of a select)
    .date-input__picker {
      position: absolute;
      top: 100%;
      left: 0;
      z-index: var(--z-overlay);

      @media (prefers-reduced-motion: no-preference) {
        animation: menu-in var(--transition-fast);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'onFocusOut($event)' },
})
export class DateInput {
  /** The day, YYYY-MM-DD ('' or null when none) */
  readonly value = input<string | null | undefined>('');
  readonly disabled = input(false);
  /** The last day that can be chosen, YYYY-MM-DD */
  readonly max = input('');
  /** The day can be removed (a button under the month) */
  readonly clearable = input(true);
  /** Accessible name when no <label> names it */
  readonly ariaLabel = input<string | null>(null);
  /** The day chosen, YYYY-MM-DD ('' when removed) */
  readonly valueChange = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly picker = viewChild(DatePicker);

  protected readonly open = signal(false);
  protected readonly text = computed(() => dateText(this.value()));

  protected toggle(): void {
    if (this.open()) this.close(false);
    else this.show();
  }

  protected pick(day: string): void {
    if (day !== (this.value() ?? '')) this.valueChange.emit(day);
    this.close(true);
  }

  /** `back`: the keyboard goes back to the control (it was in the month) */
  protected close(back: boolean): void {
    this.open.set(false);
    if (back) this.trigger().nativeElement.focus();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' && !this.open()) {
      event.preventDefault();
      this.show();
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.close(false);
    }
  }

  /** The keyboard (or a click) elsewhere: closed */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.host.contains(next)) this.open.set(false);
  }

  /** Opened with the keyboard on the day chosen (else today) */
  private show(): void {
    this.open.set(true);
    afterNextRender(() => this.picker()?.focusDay(), { injector: this.injector });
  }
}
