import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../icon/icon';
import { TopLayer } from '../top-layer/top-layer';

let nextId = 0;

/** A choice: its text (`label`, or `labelKey` translated), then `suffix` (e.g. " (100.-/h)") */
export interface SelectOption {
  value: string;
  label?: string;
  labelKey?: string;
  suffix?: string;
}

/**
 * A choice among a fixed list (hourly rate…), in place of the browser's <select>: the list is the
 * app's (global `.dropdown-menu`, like the menus and the list of <app-combobox>), the current
 * choice grey and bold with its check. Click or ↓ / Enter / Space opens it; ↑ / ↓ move,
 * Enter / Space pick, Escape closes. Inside a field, its arrow and list are placed on the pill.
 */
@Component({
  selector: 'app-select',
  imports: [TopLayer, Icon, NgTemplateOutlet, TranslatePipe],
  templateUrl: './select.html',
  styleUrl: './select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Select {
  readonly value = input('');
  readonly options = input<readonly SelectOption[]>([]);
  readonly disabled = input(false);
  /** Accessible name when no <label> names it */
  readonly ariaLabel = input<string | null>(null);
  readonly valueChange = output<string>();

  protected readonly listId = `select-list-${nextId++}`;
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);
  protected readonly current = computed(() => this.options().find((option) => option.value === this.value()));

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  protected pick(option: SelectOption): void {
    if (option.value !== this.value()) this.valueChange.emit(option.value);
    this.close();
  }

  protected close(): void {
    this.open.set(false);
    this.activeIndex.set(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.options().length;
    if (!count) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open()) this.show();
        else if (event.key === 'ArrowDown') this.activeIndex.update((i) => (i + 1) % count);
        else this.activeIndex.update((i) => (i <= 0 ? count - 1 : i - 1));
        break;
      case 'Home':
      case 'End':
        if (!this.open()) return;
        event.preventDefault();
        this.activeIndex.set(event.key === 'Home' ? 0 : count - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (this.open() && this.activeIndex() >= 0) this.pick(this.options()[this.activeIndex()]);
        else this.toggle();
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  protected optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  /** Opened on the current choice */
  private show(): void {
    this.activeIndex.set(Math.max(0, this.options().findIndex((option) => option.value === this.value())));
    this.open.set(true);
  }
}
