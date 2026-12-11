import { SUPPORTED_LANGUAGES } from '../services/language.service';

const LANGUAGES: readonly string[] = SUPPORTED_LANGUAGES;

/**
 * Texts of the mock data written in each language of the app ({ "en": …, "fr": … }): comments,
 * notes, "Other" lines, invoice texts, shopping-list labels… The data is read in one language, the
 * one of the app when it is loaded (ApiService). Each text read is remembered with its
 * translations: when the language changes, the stores write their texts again in the new one
 * (`relocalize`, see `onDataLanguageChange`), also inside a longer text (a comment added to
 * others), and the times of the hours (`relocalizeClock`).
 */

/** { "en": …, "fr": … }: an object whose keys are languages of the app and whose values are texts */
export function isLocalizedText(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([key, text]) => LANGUAGES.includes(key) && typeof text === 'string');
}

/** Every text read, in each of its languages: the same text in all of them */
const translations = new Map<string, Record<string, string>>();
/** Texts long enough to be looked for inside a longer one (a line of the comments) */
const PART_MIN_LENGTH = 8;

/** Every text of `value` in `language` (else in English, else the first one given) */
export function localizeData<T>(value: T, language: string): T {
  if (isLocalizedText(value)) {
    for (const text of Object.values(value)) translations.set(text, value);
    return (value[language] ?? value['en'] ?? Object.values(value)[0]) as T;
  }
  if (Array.isArray(value)) return value.map((item) => localizeData(item, language)) as T;
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localizeData(item, language)])) as T;
  }
  return value;
}

/**
 * Every text of `value` that was read in another language (localizeData), written in `language`:
 * a whole text, or a part of a longer one (a line added to the comments)
 */
export function relocalize<T>(value: T, language: string): T {
  return mapTexts(value, (text) => relocalizeText(text, language));
}

/** Every text (string) of `value` written again by `write` */
export function mapTexts<T>(value: T, write: (text: string) => string): T {
  if (typeof value === 'string') return write(value) as T;
  if (Array.isArray(value)) return value.map((item) => mapTexts(item, write)) as T;
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapTexts(item, write)])) as T;
  }
  return value;
}

function relocalizeText(text: string, language: string): string {
  // A whole text, then its parts: a text of the demo may hold the comments of the moment
  let result = translations.get(text)?.[language] ?? text;
  // The longest first: a text inside another one is not replaced before it
  const parts = [...translations.keys()].filter((part) => part.length >= PART_MIN_LENGTH && result.includes(part));
  for (const part of parts.sort((a, b) => b.length - a.length)) {
    const translated = translations.get(part)?.[language];
    if (translated && translated !== part) result = result.split(part).join(translated);
  }
  return result;
}

/** The times of the hours as written in `language`: "14:05" in English, "14h05" ("14h") in French */
export function relocalizeClock(text: string, language: string): string {
  if (language === 'fr') {
    return text.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hours: string, minutes: string) =>
      minutes === '00' ? `${hours}h` : `${hours}h${minutes}`,
    );
  }
  return text.replace(/\b(\d{1,2})h(\d{2})?(?![\p{L}\d])/gu, (_, hours: string, minutes?: string) => `${hours}:${minutes ?? '00'}`);
}
