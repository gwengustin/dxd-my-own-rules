import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, untracked } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { readPreference, writePreference } from '../utils/local-storage';

export const SUPPORTED_LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

const STORAGE_KEY = 'language';
const DEFAULT_LANGUAGE: Language = 'en';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);

  readonly languages = SUPPORTED_LANGUAGES;
  readonly current = this.translate.currentLang;

  /** English by default; French only when the user picked it (remembered locally) */
  init(): void {
    this.use(this.storedLanguage() ?? DEFAULT_LANGUAGE);
  }

  /** The language of the app, also before it is set (from the stored choice): the data is read in it */
  active(): Language {
    return this.asSupported(this.current() ?? null) ?? this.storedLanguage() ?? DEFAULT_LANGUAGE;
  }

  use(language: Language): void {
    this.translate.use(language);
    this.document.documentElement.lang = language;
    writePreference(STORAGE_KEY, language);
  }

  private storedLanguage(): Language | null {
    return this.asSupported(readPreference(STORAGE_KEY));
  }

  private asSupported(value: string | null): Language | null {
    return SUPPORTED_LANGUAGES.find((language) => language === value) ?? null;
  }
}

/**
 * Calls `apply` with the new language each time the language of the app changes (not when it is
 * set at start): a store writes its texts again in it (`relocalize`). In an injection context
 */
export function onDataLanguageChange(apply: (language: Language) => void): void {
  const language = inject(LanguageService);
  let previous = language.active();
  effect(() => {
    const now = language.active();
    if (now === previous) return;
    previous = now;
    untracked(() => apply(now));
  });
}
