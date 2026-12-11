import { Injectable, computed, inject, signal } from '@angular/core';
import { API_ENDPOINTS } from '../api/api.config';
import { ApiService } from '../api/api.service';
import { Supplier } from '../models/supplier.model';
import { LanguageService, onDataLanguageChange } from './language.service';
import { relocalize } from '../utils/localized';
import { UndoService } from './undo.service';

/**
 * The suppliers of the garage (side panel of the shopping list), kept in memory for the prototype
 * (replace the edits with API calls later). Every edit can be undone (see UndoService).
 */
@Injectable({ providedIn: 'root' })
export class SupplierService {
  private readonly api = inject(ApiService);
  private readonly history = inject(UndoService);
  private readonly language = inject(LanguageService);

  private readonly _suppliers = signal<Supplier[]>([]);

  /** By name, in alphabetical order of the language of the app (Würth among the W) */
  readonly suppliers = computed(() => {
    const collator = new Intl.Collator(this.language.active(), { sensitivity: 'base' });
    return [...this._suppliers()].sort((a, b) => collator.compare(a.name, b.name));
  });

  constructor() {
    // The texts of the data written in the new language
    onDataLanguageChange((language) => this.history.rewrite(this._suppliers, (list) => relocalize(list, language)));
    this.api.get<Supplier[]>(API_ENDPOINTS.suppliers).subscribe((suppliers) => {
      this._suppliers.set(suppliers);
      this.history.track(this._suppliers);
    });
  }

  add(name: string, url: string): Supplier {
    const added: Supplier = { id: crypto.randomUUID(), name: name.trim(), url };
    this.history.record();
    this._suppliers.update((suppliers) => [...suppliers, added]);
    return added;
  }

  getById(id: string): Supplier | undefined {
    return this._suppliers().find((supplier) => supplier.id === id);
  }

  update(id: string, name: string, url: string): void {
    const current = this.getById(id);
    if (!current || (current.name === name.trim() && current.url === url)) return;
    this.history.record();
    this._suppliers.update((suppliers) =>
      suppliers.map((supplier) => (supplier.id === id ? { ...supplier, name: name.trim(), url } : supplier)),
    );
  }

  remove(id: string): void {
    this.history.record();
    this._suppliers.update((suppliers) => suppliers.filter((supplier) => supplier.id !== id));
  }
}

/**
 * The address typed for a website as a full link ("esa.ch" → "https://esa.ch/"); null when it is
 * not one (no domain with a dot, spaces…)
 */
export function websiteUrl(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /^[^.]+(\.[^.]+)+$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}
