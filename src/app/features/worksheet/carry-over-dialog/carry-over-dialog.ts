import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ModalDialog } from '../../../shared/modal-dialog/modal-dialog';

export interface CarryOverItem {
  /** Line state key (e.g. "oilFilter" or "partsOther~2") */
  key: string;
  /** Translated line title, or the free text of an "Other" line */
  titleKey?: string;
  text?: string;
  /** The comment added to the line, if any (shown under its title) */
  note?: string;
}

export interface CarryOverGroup {
  sectionTitleKey: string;
  items: CarryOverItem[];
}

export interface CarryOverResult {
  /** Lines to carry over to the next intervention */
  carryOver: string[];
  /** Lines marked done from the dialog */
  done: string[];
}

/** What becomes of a line planned but not done */
export type CarryOverChoice = 'carry' | 'done';

/**
 * Shown before creating the invoice: lists the lines planned but not done.
 * - Each item is either carried over to the next intervention or marked done (two radios on its
 *   right); nothing is chosen when the dialog opens.
 * - The first row sets every item at once (its radio is checked when all items have that choice).
 * - The invoice can be created once every item has a choice.
 */
@Component({
  selector: 'app-carry-over-dialog',
  imports: [TranslatePipe, ModalDialog],
  templateUrl: './carry-over-dialog.html',
  styleUrl: './carry-over-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarryOverDialog {
  readonly groups = input.required<CarryOverGroup[]>();
  readonly confirmed = output<CarryOverResult>();
  readonly cancelled = output<void>();

  protected readonly choices: readonly CarryOverChoice[] = ['carry', 'done'];

  private readonly keys = computed(() => this.groups().flatMap((group) => group.items.map((item) => item.key)));

  /** The choice of each item: none when the dialog opens */
  protected readonly chosen = linkedSignal<Map<string, CarryOverChoice>>(() => {
    this.groups();
    return new Map();
  });

  protected readonly carryCount = computed(() => this.count('carry'));
  protected readonly doneCount = computed(() => this.count('done'));
  protected readonly remainingCount = computed(() => this.keys().length - this.chosen().size);

  /** The choice every item has, if they all have the same one */
  protected readonly allChoice = computed<CarryOverChoice | null>(() => {
    const [first, ...rest] = this.keys().map((key) => this.chosen().get(key));
    return first && rest.every((choice) => choice === first) ? first : null;
  });

  protected choose(key: string, choice: CarryOverChoice): void {
    this.chosen.update((current) => new Map(current).set(key, choice));
  }

  protected chooseAll(choice: CarryOverChoice): void {
    this.chosen.set(new Map(this.keys().map((key) => [key, choice])));
  }

  protected confirm(): void {
    if (this.remainingCount()) return;
    const withChoice = (choice: CarryOverChoice) => this.keys().filter((key) => this.chosen().get(key) === choice);
    this.confirmed.emit({ carryOver: withChoice('carry'), done: withChoice('done') });
  }

  private count(choice: CarryOverChoice): number {
    return [...this.chosen().values()].filter((value) => value === choice).length;
  }
}
