import { SUPPORTED_LANGUAGES } from '../services/language.service';

const LANGUAGES: readonly string[] = SUPPORTED_LANGUAGES;

/**
 * Texts of the mock data written in each language of the app ({ "en": …, "fr": … }): comments,
 * notes, "Other" lines, invoice texts, shopping-list labels… The data is read in one language, the
 * one of the app when it is loaded (ApiService): changing the language then changes the screens at
 * once, the texts of the data at the next load.
 */

/** { "en": …, "fr": … }: an object whose keys are languages of the app and whose values are texts */
export function isLocalizedText(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([key, text]) => LANGUAGES.includes(key) && typeof text === 'string');
}

/** Every text of `value` in `language` (else in English, else the first one given) */
export function localizeData<T>(value: T, language: string): T {
  if (isLocalizedText(value)) return (value[language] ?? value['en'] ?? Object.values(value)[0]) as T;
  if (Array.isArray(value)) return value.map((item) => localizeData(item, language)) as T;
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localizeData(item, language)])) as T;
  }
  return value;
}
