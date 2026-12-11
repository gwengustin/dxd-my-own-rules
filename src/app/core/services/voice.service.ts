import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { readPreference, writePreference } from '../utils/local-storage';
import { Language, LanguageService } from './language.service';
import { LocalizedText } from '../models/transcript.model';

/** Read when a voice is chosen, to hear it */
const SAMPLE: Record<Language, string> = {
  en: 'Start time and kilometres added to Fabrice’s Kia worksheet.',
  fr: 'Heure de début et kilomètres ajoutés à la fiche de la Kia de Fabrice.',
};

/**
 * The voice that reads the answers aloud, in the language of the app (English voices when it is in
 * English, French ones in French). The voices are those of the browser (Chrome: "Google …", Edge:
 * "… Online (Natural)", Windows: "Microsoft …"); the one chosen in the user menu is remembered for
 * each language, else a natural one is taken.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly synth = inject(DOCUMENT).defaultView?.speechSynthesis ?? null;
  private readonly language = inject(LanguageService);

  /** Every voice of the browser (loaded after the page: updated when they come) */
  private readonly all = signal<SpeechSynthesisVoice[]>([]);
  /** The voice chosen for each language (its name) */
  private readonly chosenByLanguage = signal<Partial<Record<Language, string>>>({
    en: readPreference('voice-en') ?? undefined,
    fr: readPreference('voice-fr') ?? undefined,
  });

  private readonly current = computed(() => {
    this.language.current();
    return this.language.active();
  });

  /** The voices of the language of the app */
  readonly voices = computed(() => {
    const language = this.current();
    return this.all().filter((voice) => voice.lang.toLowerCase().startsWith(language));
  });

  /** The voice used: the one chosen, else a natural one, else the first one of the language */
  readonly voice = computed(() => {
    const voices = this.voices();
    const chosen = this.chosenByLanguage()[this.current()];
    return (
      voices.find((voice) => voice.name === chosen) ??
      voices.find((voice) => /natural/i.test(voice.name)) ??
      voices.find((voice) => /online|google/i.test(voice.name)) ??
      voices[0] ??
      null
    );
  });

  constructor() {
    if (!this.synth) return;
    const load = () => this.all.set(this.synth!.getVoices());
    load();
    this.synth.addEventListener('voiceschanged', load);
  }

  /** Chosen in the user menu (for the language of the app), remembered, and heard at once */
  choose(name: string): void {
    const language = this.current();
    this.chosenByLanguage.update((chosen) => ({ ...chosen, [language]: name }));
    writePreference(`voice-${language}`, name);
    this.speak(SAMPLE[language]);
  }

  /** Read aloud in the language of the app (what was being read is stopped) */
  speak(text: LocalizedText): void {
    const language = this.current();
    const said = typeof text === 'string' ? text : (text[language] ?? text['en']);
    if (!this.synth || !said) return;
    this.synth.cancel();
    const utterance = new SpeechSynthesisUtterance(said);
    const voice = this.voice();
    utterance.lang = voice?.lang ?? language;
    if (voice) utterance.voice = voice;
    this.synth.speak(utterance);
  }
}
