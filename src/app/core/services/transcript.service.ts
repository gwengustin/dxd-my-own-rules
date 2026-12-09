import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiService } from '../api/api.service';
import { API_ENDPOINTS } from '../api/api.config';
import { LocalizedText, TranscriptMessage, TranscriptOption } from '../models/transcript.model';
import { LanguageService, onDataLanguageChange } from './language.service';
import { TranscriptRollbackService } from './transcript-rollback.service';
import { localizeData, mapTexts, relocalize, relocalizeClock } from '../utils/localized';
import { monthsBeforeIso, todayIso } from '../utils/dates';

@Injectable({ providedIn: 'root' })
export class TranscriptService {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly rollback = inject(TranscriptRollbackService);

  /**
   * What was said and answered, in each language (shown in the language of the moment); what was
   * changed, in the language of the data (of the moment too)
   */
  private readonly loadedAll = toSignal(this.api.get<TranscriptMessage[]>(API_ENDPOINTS.transcripts, { localize: false }), {
    initialValue: [] as TranscriptMessage[],
  });
  private readonly loaded = computed(() => this.loadedAll().map((message) => this.withDataLanguage(message)));

  /** Messages said since the app was opened (DemoScriptService), after the loaded ones */
  private readonly _live = signal<TranscriptMessage[]>([]);
  readonly live = this._live.asReadonly();

  readonly messages = computed(() => [...this.loaded(), ...this._live()]);

  constructor() {
    // What the messages said now changed, written in the new language (the times of the hours too)
    onDataLanguageChange((language) =>
      this._live.update((messages) =>
        messages.map((message) => {
          const changes = message.changes?.map((change) => {
            const written = relocalize(change, language);
            return change.area === 'hours' ? mapTexts(written, (text) => relocalizeClock(text, language)) : written;
          });
          return { ...message, ...(changes ? { changes } : {}), ...(message.options ? { options: relocalize(message.options, language) } : {}) };
        }),
      ),
    );
  }

  /** The changes of a message (and of its answers to choose) in the language of the data */
  withDataLanguage(message: TranscriptMessage): TranscriptMessage {
    const language = this.language.active();
    return {
      ...message,
      ...(message.changes ? { changes: localizeData(message.changes, language) } : {}),
      ...(message.options
        ? { options: message.options.map((option) => ({ ...option, changes: localizeData(option.changes, language) })) }
        : {}),
    };
  }

  /** A message said now, or its answer */
  add(message: TranscriptMessage): void {
    this._live.update((list) => [...list, message]);
  }

  /** A message said now that changes: its words as they are heard, its answer once ready */
  replace(id: string, message: TranscriptMessage): void {
    this._live.update((list) => list.map((current) => (current.id === id ? message : current)));
  }

  /** Text of a message in the language of the app (else in English, else in the first one given) */
  text(message: TranscriptMessage): string {
    return this.localized(message.text);
  }

  /** A text of the transcript (message, answer to choose…) in the language of the app */
  localized(text: LocalizedText): string {
    if (typeof text === 'string') return text;
    return text[this.language.current() ?? ''] ?? text['en'] ?? Object.values(text)[0] ?? '';
  }

  /**
   * The panel is open: kept here (not in each page) so it stays open when going from a worksheet
   * to an invoice and back, e.g. after clicking a change of an answer
   */
  readonly open = signal(false);

  /**
   * Scroll position of the panel, kept when another page is opened (each page has its own
   * panel). Null until the panel was scrolled: it then opens on today.
   */
  scrollTop: number | null = null;

  /**
   * First day (yyyy-MM-dd) shown in the panel: a month of history, one more month for each
   * "Load more". Kept here with the scroll position, as each page has its own panel
   */
  readonly historyFrom = signal(monthsBeforeIso(todayIso(), 1));

  /** Problem answers already seen and validated by the user (kept in memory) */
  private readonly validated = signal<ReadonlySet<string>>(new Set());
  /** Answers chosen with their button, by question: the index of the answer (kept in memory) */
  private readonly chosen = signal<Readonly<Record<string, number>>>({});
  /** Questions answered by voice: a message said after them answers them */
  private readonly answeredByVoice = computed(
    () => new Set(this.messages().flatMap((message) => (message.answers ? [message.answers] : []))),
  );

  /** Answers the assistant could not apply, not answered nor validated yet: counted on a red badge */
  readonly problemCount = computed(() => this.messages().filter((message) => this.isProblem(message)).length);

  /** Not applied and still to be answered (by voice, by choosing an answer) or marked as read */
  isProblem(message: TranscriptMessage): boolean {
    return (
      !!message.problem &&
      !this.validated().has(message.id) &&
      !this.answeredByVoice().has(message.id) &&
      this.chosen()[message.id] === undefined
    );
  }

  /** The answer chosen with its button for a question, if any */
  choice(message: TranscriptMessage): TranscriptOption | null {
    const index = this.chosen()[message.id];
    return index === undefined ? null : (message.options?.[index] ?? null);
  }

  /** An answer chosen: what it changes is applied (it can be rolled back, like any change) */
  choose(message: TranscriptMessage, index: number): void {
    const option = message.options?.[index];
    if (!option || !this.isProblem(message)) return;
    for (const change of option.changes ?? []) this.rollback.reapply(change);
    this.chosen.update((chosen) => ({ ...chosen, [message.id]: index }));
  }

  /** The user has seen that nothing was done: the answer is no longer shown as a problem */
  validate(id: string): void {
    this.validated.update((ids) => new Set([...ids, id]));
  }
}
