import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiService } from '../api/api.service';
import { API_ENDPOINTS } from '../api/api.config';
import {
  LocalizedText,
  TranscriptChange,
  TranscriptMessage,
  TranscriptOption,
  TranscriptTarget,
} from '../models/transcript.model';
import { nowIso } from '../utils/dates';
import { HighlightService } from './highlight.service';
import { TranscriptRollbackService } from './transcript-rollback.service';
import { TranscriptService } from './transcript.service';
import { UserService } from './user.service';
import { WorksheetStore } from './worksheet.store';
import { LanguageService } from './language.service';
import { VoiceService } from './voice.service';

/**
 * One step of the scripted demo (`demo-script.json`): what the presenter says, then the answer of
 * the assistant. Texts may hold values read when the step is played:
 * - {{now}}: the time, to the nearest 5 minutes ("14:05", "14h05" in French), never before a time
 *   already written;
 *   {{nowUp}}: the same, at least 5 minutes after the last time written (the end of a period);
 * - {{hours}}: the hours of the step's worksheet; {{hoursLine}}: the same with a line break after
 *   them, or nothing when empty (to add a line);
 * - {{nowIso}}: the date and time (yyyy-MM-ddTHH:mm:ss).
 * What is said and answered is shown in the language of the moment; the values of the changes
 * ({ "en": …, "fr": … }) are written in the language of the data (see ApiService).
 */
interface DemoStep {
  id: string;
  /** What the presenter says: written once listened to */
  said: LocalizedText;
  worksheetId?: string;
  /** The question of an earlier step it answers (its id) */
  answers?: string;
  reply: {
    text: LocalizedText;
    /**
     * What is changed. Their previous values are read from the data when the step is played
     * (patch.before left out), or null for a worksheet, client or item created
     */
    changes?: TranscriptChange[];
    problem?: boolean;
    options?: TranscriptOption[];
    /** Shown once answered (default: the last change, joined to its card) */
    show?: { target: TranscriptTarget; area: string };
  };
}

/** Pace of the words of the presenter, about the speed at which they are said */
const WORD_MS = 330;
/** The assistant "thinking" before its answer */
const THINK_MS = 1200;
const FIVE_MINUTES = 5 * 60_000;

/**
 * Scripted demo of the vocal notes, for presentations: each press of the microphone button of the
 * transcript (or the "next" button of a presentation remote: Page Down or the right arrow) plays the next step of
 * `demo-script.json`. The panel opens, listens (waves on the grid, ListeningGrid) for about the time
 * it takes to say the sentence (a second press: at once), writes it, then the answer: its changes
 * are applied (they can be rolled back like any other), the last one is shown on its page, and the
 * answer is read aloud in the language of the app (VoiceService). Reloading the page starts the
 * demo again from its data.
 */
@Injectable({ providedIn: 'root' })
export class DemoScriptService {
  private readonly api = inject(ApiService);
  private readonly document = inject(DOCUMENT);
  private readonly transcript = inject(TranscriptService);
  private readonly rollback = inject(TranscriptRollbackService);
  private readonly highlight = inject(HighlightService);
  private readonly worksheets = inject(WorksheetStore);
  private readonly users = inject(UserService);
  private readonly language = inject(LanguageService);
  private readonly voice = inject(VoiceService);

  private readonly steps = toSignal(this.api.get<DemoStep[]>(API_ENDPOINTS.demoScript, { localize: false }), {
    initialValue: [] as DemoStep[],
  });
  private readonly index = signal(0);

  /** A step is being played (what is said, then its answer) */
  readonly playing = signal(false);
  /** What the presenter says is being listened to */
  readonly listening = signal(false);
  /** Steps left to play */
  readonly hasNext = computed(() => this.index() < this.steps().length);

  /** Pressed again while listening: what was said written at once */
  private allWords = false;
  /** The last time written in the hours ({{now}}, {{nowUp}}): the next ones never before it */
  private lastTime = 0;

  constructor() {
    this.document.addEventListener('keydown', (event) => {
      if (!isRemoteNext(event)) return;
      event.preventDefault();
      this.next();
    });
  }

  /** The next step; while listening, what was said at once */
  next(): void {
    if (this.listening()) {
      this.allWords = true;
      return;
    }
    const step = this.steps()[this.index()];
    if (!step || this.playing()) return;
    this.index.update((index) => index + 1);
    void this.play(step);
  }

  private async play(step: DemoStep): Promise<void> {
    this.playing.set(true);
    this.transcript.open.set(true);
    try {
      const vars = this.vars(step);
      await this.hear(step, vars);
      await this.answer(step, vars);
    } finally {
      this.listening.set(false);
      this.playing.set(false);
    }
  }

  /** What is said: listened to for about the time it takes to say it, then written at once */
  private async hear(step: DemoStep, vars: Record<string, string>): Promise<void> {
    const said = resolve(step.said, vars);
    const words = this.transcript.localized(said).split(' ').length;
    this.allWords = false;
    this.listening.set(true);
    for (let count = 0; count < words && !this.allWords; count++) await wait(WORD_MS);
    this.listening.set(false);
    this.transcript.add({
      id: `demo-${step.id}`,
      userId: this.users.currentUser()?.id ?? 'user-1',
      text: said,
      timestamp: nowIso(),
      ...(step.worksheetId ? { worksheetId: step.worksheetId } : {}),
      ...(step.answers ? { answers: `demo-${step.answers}-reply` } : {}),
    });
  }

  /** The answer: its changes applied, read aloud, then shown on its page */
  private async answer(step: DemoStep, vars: Record<string, string>): Promise<void> {
    const pending: TranscriptMessage = {
      id: `demo-${step.id}-reply`,
      text: '',
      timestamp: nowIso(),
      ...(step.worksheetId ? { worksheetId: step.worksheetId } : {}),
    };
    this.transcript.add({ ...pending, pending: true });
    await wait(THINK_MS);

    const reply = resolve(step.reply, vars);
    const message = this.transcript.withDataLanguage({
      ...pending,
      timestamp: nowIso(),
      text: reply.text,
      ...(reply.changes?.length ? { changes: reply.changes } : {}),
      ...(reply.problem ? { problem: true, options: reply.options } : {}),
    });
    // Previous values read before anything is changed, then applied
    const changes = (message.changes ?? []).map((change) => this.rollback.capture(change));
    for (const change of changes) this.rollback.reapply(change);
    this.transcript.replace(pending.id, { ...message, ...(changes.length ? { changes } : {}) });
    this.speak(reply.text);

    const last = changes.at(-1);
    const shown = reply.show ?? (last ? { target: last.target, area: last.area } : null);
    if (!shown) return;
    // Its card rendered first, to join the element to it
    await wait(50);
    const card = reply.show
      ? undefined
      : (this.document.querySelector<HTMLElement>(`[data-change="${pending.id}/${changes.length - 1}"] .change`) ?? undefined);
    await this.highlight.show(shown.target, shown.area, card);
  }

  /** The answer read aloud, in the language of the app (VoiceService) */
  private speak(text: LocalizedText): void {
    this.voice.speak(text);
  }

  /** Values of the texts of a step, read when it is played */
  private vars(step: DemoStep): Record<string, string> {
    const nearest = Math.round(Date.now() / FIVE_MINUTES) * FIVE_MINUTES;
    const now = Math.max(nearest, this.lastTime);
    const nowUp = Math.max(nearest, this.lastTime + FIVE_MINUTES);
    const script = JSON.stringify(step);
    if (script.includes('{{nowUp}}')) this.lastTime = nowUp;
    else if (script.includes('{{now}}')) this.lastTime = now;
    const hours = this.worksheets.getById(step.worksheetId ?? null)?.hours ?? '';
    const french = this.language.active() === 'fr';
    return {
      now: clock(new Date(now), french),
      nowUp: clock(new Date(nowUp), french),
      hours,
      hoursLine: hours ? `${hours}\n` : '',
      nowIso: nowIso(),
    };
  }
}

/** "14:05"; in French "14h05", "14h" on the hour (as written on the worksheets) */
function clock(date: Date, french: boolean): string {
  const minutes = String(date.getMinutes()).padStart(2, '0');
  if (!french) return `${date.getHours()}:${minutes}`;
  return `${date.getHours()}h${date.getMinutes() ? minutes : ''}`;
}

/** The {{name}} of every text of `value` replaced by its value */
function resolve<T>(value: T, vars: Record<string, string>): T {
  const json = JSON.stringify(value).replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    name in vars ? JSON.stringify(vars[name]).slice(1, -1) : match,
  );
  return JSON.parse(json) as T;
}

/**
 * The "next" button of a presentation remote: Page Down (Logitech R400, R500…) or the right arrow
 * (Logitech Spotlight…). Left to a field being typed in; the right arrow only when nothing that
 * uses it has the focus (the page itself, a button or a link: not a slider, a menu, a resize handle…)
 */
function isRemoteNext(event: KeyboardEvent): boolean {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  if (isEditable(event.target)) return false;
  if (event.key === 'PageDown') return true;
  return event.key === 'ArrowRight' && !event.defaultPrevented && leavesArrows(event.target);
}

/** Typing in a field: the keys are left to it */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** The focused element does nothing with the arrows: the page, or a plain button or link */
function leavesArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement) || target === target.ownerDocument.body) return true;
  if (!['BUTTON', 'A'].includes(target.tagName) || target.hasAttribute('role')) return false;
  return !target.closest('[role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="toolbar"]');
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
