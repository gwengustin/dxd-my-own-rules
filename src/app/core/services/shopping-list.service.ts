import { Injectable, computed, inject, signal } from '@angular/core';
import { API_ENDPOINTS } from '../api/api.config';
import { ApiService } from '../api/api.service';
import { ShoppingListItem } from '../models/shopping-list.model';
import { onDataLanguageChange } from './language.service';
import { relocalize } from '../utils/localized';
import { UndoService } from './undo.service';
import { nowIso } from '../utils/dates';

/**
 * Shopping list, kept in memory for the prototype (replace the edits with API calls later).
 * Edits are recorded for undo / redo (see UndoService).
 */
@Injectable({ providedIn: 'root' })
export class ShoppingListService {
  private readonly api = inject(ApiService);
  private readonly history = inject(UndoService);

  private readonly _items = signal<ShoppingListItem[]>([]);
  private readonly _loaded = signal(false);
  /** The items are loaded (an item added before would be replaced by them) */
  readonly loaded = this._loaded.asReadonly();

  /** Oldest first (order of addition) */
  readonly items = computed(() =>
    [...this._items()].sort((a, b) => a.addedAt.localeCompare(b.addedAt)),
  );

  /** Items not ordered yet: badge of the "Shopping list" navigation pill */
  readonly count = computed(() => this._items().filter((item) => !item.ordered).length);

  constructor() {
    // The texts of the data written in the new language
    onDataLanguageChange((language) => this.history.rewrite(this._items, (list) => relocalize(list, language)));
    this.api.get<ShoppingListItem[]>(API_ENDPOINTS.shoppingList).subscribe((items) => {
      this._items.set(items);
      this.history.track(this._items);
      this._loaded.set(true);
    });
  }

  add(item: Omit<ShoppingListItem, 'id' | 'addedAt' | 'ordered'>): ShoppingListItem {
    const added: ShoppingListItem = {
      ...item,
      id: crypto.randomUUID(),
      // Local time, like the other dates of the mock data
      addedAt: nowIso(),
      ordered: false,
    };
    this.history.record();
    this._items.update((items) => [...items, added]);
    return added;
  }

  setOrdered(id: string, ordered: boolean): void {
    this.history.record();
    this._items.update((items) =>
      items.map((item) => (item.id === id ? { ...item, ordered } : item)),
    );
  }

  remove(id: string): void {
    this.history.record();
    this._items.update((items) => items.filter((item) => item.id !== id));
  }

  /** Puts a removed item back as it was (same id and date); nothing if it is already there */
  restore(item: ShoppingListItem): void {
    this.history.record();
    this._items.update((items) =>
      items.some((existing) => existing.id === item.id) ? items : [...items, item],
    );
  }

  update(id: string, changes: Partial<Pick<ShoppingListItem, 'label' | 'quantity'>>): void {
    const current = this._items().find((item) => item.id === id);
    if (!current) return;

    const label = changes.label === undefined ? current.label : changes.label.trim();
    const quantity =
      changes.quantity === undefined ? current.quantity : Math.max(1, changes.quantity);
    if (label === current.label && quantity === current.quantity) return;

    this.history.record();
    this._items.update((items) =>
      items.map((item) =>
        item.id === id ? { ...item, label: label || current.label, quantity } : item,
      ),
    );
  }
}
