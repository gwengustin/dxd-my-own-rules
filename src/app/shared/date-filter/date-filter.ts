import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { DatePicker } from '../date-picker/date-picker';
import { Icon } from '../icon/icon';
import { TopLayer } from '../top-layer/top-layer';

/**
 * Calendar button that picks one day (yyyy-MM-dd) with <app-date-picker>, opened under it (in the
 * top layer, like a menu). Dark while a day is chosen; `value` null = no filter.
 */
@Component({
  selector: 'app-date-filter',
  imports: [TranslatePipe, Icon, DatePicker, TopLayer],
  template: `
    <button
      #trigger
      type="button"
      class="icon-button icon-button--secondary"
      aria-haspopup="dialog"
      [class.active]="value()"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="labelKey() | translate"
      [attr.title]="labelKey() | translate"
      (click)="toggle()"
    >
      <app-icon name="calendar" />
    </button>
    @if (open()) {
      <app-date-picker
        appTopLayer
        class="date-filter__picker"
        [value]="value() ?? ''"
        [max]="max()"
        (valueChange)="pick($event)"
        (closed)="close(true)"
        (mousedown)="$event.preventDefault()"
      />
    }
  `,
  styles: `
    :host {
      position: relative;
      flex: none;
      display: inline-flex;
    }

    .icon-button.active,
    .icon-button.active:hover {
      background: var(--color-black);
      color: var(--color-white);
    }

    // Under the button, on its right edge (as the menus: global .dropdown-menu)
    .date-filter__picker {
      position: absolute;
      top: calc(100% + var(--space-200));
      right: 0;
      z-index: var(--z-overlay);

      @media (prefers-reduced-motion: no-preference) {
        animation: menu-in var(--transition-fast);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'onFocusOut($event)' },
})
export class DateFilter {
  readonly value = model<string | null>(null);
  /** Latest day that can be chosen (yyyy-MM-dd) */
  readonly max = input<string>('');
  readonly labelKey = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly picker = viewChild(DatePicker);

  protected readonly open = signal(false);

  protected toggle(): void {
    if (this.open()) {
      this.close(false);
      return;
    }
    this.open.set(true);
    afterNextRender(() => this.picker()?.focusDay(), { injector: this.injector });
  }

  protected pick(day: string): void {
    this.value.set(day || null);
    this.close(true);
  }

  /** `back`: the keyboard goes back to the button (it was in the month) */
  protected close(back: boolean): void {
    this.open.set(false);
    if (back) this.trigger().nativeElement.focus();
  }

  /** The keyboard (or a click) elsewhere: closed */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.host.contains(next)) this.open.set(false);
  }
}
