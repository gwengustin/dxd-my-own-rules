import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../icon/icon';
import { LanguageService } from '../../core/services/language.service';

/** One day of the month shown */
interface Day {
  iso: string;
  number: number;
  label: string;
  /** Of the month before or after: shown lighter, to fill the weeks */
  outside: boolean;
  today: boolean;
  /** After the last day that can be chosen */
  late: boolean;
}

/**
 * A month to pick a day from, in place of the browser's date picker: the app's menu (white, its
 * line grey, round days), the chosen day grey and bold like the current choice of a menu, today
 * circled. Six weeks always (the month changes without the height moving), Monday first. Keyboard:
 * ← → a day, ↑ ↓ a week, Page up / down a month, Home / End the week; Enter or Space picks,
 * Escape closes (`closed`). Opened by <app-date-input> and <app-date-filter>, in the top layer.
 */
@Component({
  selector: 'app-date-picker',
  imports: [Icon, TranslatePipe],
  templateUrl: './date-picker.html',
  styleUrl: './date-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePicker {
  /** The chosen day, YYYY-MM-DD ('' when none) */
  readonly value = input('');
  readonly valueChange = output<string>();
  /** The last day that can be chosen, YYYY-MM-DD ('' when any) */
  readonly max = input('');
  /** A button to remove the day chosen (an optional date) */
  readonly clearable = input(false);
  /** Escape: the menu holding it closes */
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly locale = computed(() => `${this.language.active()}-CH`);

  /** The day the keyboard is on (the only day reached by Tab): the chosen one, else today */
  protected readonly focused = linkedSignal(() => this.value() || toIso(new Date()));
  /** The month shown: the one of the day the keyboard is on */
  protected readonly month = signal<{ year: number; month: number }>(monthOf(this.focused()));

  protected readonly title = computed(() => {
    const { year, month } = this.month();
    const text = new Intl.DateTimeFormat(this.locale(), { month: 'long', year: 'numeric' }).format(
      new Date(year, month, 1),
    );
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  /** No month after the one of the last day that can be chosen */
  protected readonly lastMonth = computed(() => {
    const max = this.max();
    if (!max) return false;
    const { year, month } = this.month();
    const last = monthOf(max);
    return year * 12 + month >= last.year * 12 + last.month;
  });

  /** Monday to Sunday, one letter */
  protected readonly weekdays = computed(() => {
    const format = new Intl.DateTimeFormat(this.locale(), { weekday: 'narrow' });
    const long = new Intl.DateTimeFormat(this.locale(), { weekday: 'long' });
    // 5 January 2026 is a Monday
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(2026, 0, 5 + i);
      return { short: format.format(date), long: long.format(date) };
    });
  });

  /** Six weeks from the Monday on or before the first of the month */
  protected readonly weeks = computed(() => {
    const { year, month } = this.month();
    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
    const today = toIso(new Date());
    const label = new Intl.DateTimeFormat(this.locale(), { dateStyle: 'full' });
    const weeks: Day[][] = [];
    for (let week = 0; week < 6; week++) {
      const days: Day[] = [];
      for (let weekday = 0; weekday < 7; weekday++) {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7 + weekday);
        const iso = toIso(date);
        days.push({
          iso,
          number: date.getDate(),
          label: label.format(date),
          outside: date.getMonth() !== month,
          today: iso === today,
          late: !!this.max() && iso > this.max(),
        });
      }
      weeks.push(days);
    }
    return weeks;
  });

  /** The keyboard on the day it is on (when the menu opens) */
  focusDay(): void {
    this.host.querySelector<HTMLElement>('.date-picker__day[tabindex="0"]')?.focus();
  }

  protected pick(day: Day): void {
    if (day.late) return;
    this.focused.set(day.iso);
    if (day.outside) this.month.set(monthOf(day.iso));
    if (day.iso !== this.value()) this.valueChange.emit(day.iso);
  }

  /** The month before (-1) or after (+1) */
  protected turn(step: number): void {
    const { year, month } = this.month();
    this.month.set(monthOf(toIso(new Date(year, month + step, 1))));
    // The keyboard stays on the same day of the month (the last one if it is shorter)
    const day = Number(this.focused().slice(8));
    const last = new Date(year, month + step + 1, 0).getDate();
    this.focused.set(toIso(new Date(year, month + step, Math.min(day, last))));
  }

  protected clear(): void {
    this.valueChange.emit('');
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
      return;
    }
    const [year, month, day] = this.focused().split('-').map(Number);
    const weekday = (new Date(year, month - 1, day).getDay() + 6) % 7;
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => new Date(year, month - 1, day - 1),
      ArrowRight: () => new Date(year, month - 1, day + 1),
      ArrowUp: () => new Date(year, month - 1, day - 7),
      ArrowDown: () => new Date(year, month - 1, day + 7),
      Home: () => new Date(year, month - 1, day - weekday),
      End: () => new Date(year, month - 1, day + 6 - weekday),
      PageUp: () => new Date(year, month - 2, Math.min(day, new Date(year, month - 1, 0).getDate())),
      PageDown: () => new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate())),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const iso = toIso(move());
    this.focused.set(iso);
    this.month.set(monthOf(iso));
    afterNextRender(() => this.focusDay(), { injector: this.injector });
  }
}

function toIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function monthOf(iso: string): { year: number; month: number } {
  const [year, month] = iso.split('-').map(Number);
  return { year, month: month - 1 };
}
