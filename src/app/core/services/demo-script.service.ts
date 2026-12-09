import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { ApiService } from '../api/api.service';
import { API_ENDPOINTS } from '../api/api.config';
import {
  LocalizedText,
  TranscriptChange,
  TranscriptOption,
  TranscriptTarget,
} from '../models/transcript.model';
import { nowIso } from '../utils/dates';
import { DEMO_MODE, DEMO_TO_END, endDemoMode } from '../utils/demo-mode';
import { skipMinutes } from '../utils/demo-clock';
import { AssistantReplyService, THINK_MS, wait } from './assistant-reply.service';
import { LiveVoiceService } from './live-voice.service';
import { ShoppingListService } from './shopping-list.service';
import { TranscriptService } from './transcript.service';
import { UserService } from './user.service';
import { WorksheetStore } from './worksheet.store';
import { LanguageService } from './language.service';

/**
 * One step of the scripted demo (`demo-script.json`): what the presenter says, then the answer of
 * the assistant. Texts may hold values read when the step is played:
 * - {{now}}: the time, to the nearest 5 minutes ("14:05", "14h05" in French), never before a time
 *   already written;
 *   {{nowUp}}: the same, at least 5 minutes after the last time written (the end of a period);
 *   {{fiveMinutesAgo}}: 5 minutes before {{now}} ("I started five minutes ago"), never before a time
 *   already written;
 * - {{hours}}: the hours of the step's worksheet; {{hoursLine}}: the same with a line break after
 *   them, or nothing when empty (to add a line);
 * - {{comments}}, {{commentsLine}}: the same for the comments of the worksheet;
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
  /**
   * Silent demo: what is said written at once (no listening), the answer shown after a short pause
   * and not read aloud (its changes applied and shown as usual). A step that answers a question by
   * voice (`answers`) is still listened to: the presenter says it, only its answer is not read aloud
   */
  silent?: boolean;
  /**
   * Minutes of work since the step before ("an hour later"): the clock of the app moved forward
   * before the step is played, so that the hours of the worksheet look real. The first step moves
   * it back by all of them first: once they are played, the app is on the real time again
   */
  later?: number;
  reply: {
    text: LocalizedText;
    /**
     * What is changed. Their previous values are read from the data when the step is played
     * (patch.before left out), or null for a worksheet, client or item created
     */
    changes?: TranscriptChange[];
    /**
     * A question (part of what was said not understood), with its answers to choose: applied after
     * the changes above, when chosen. Their patch.before is given (not read from the data)
     */
    problem?: boolean;
    /** The question asked, shown apart from the text, just above its answers */
    question?: LocalizedText;
    options?: TranscriptOption[];
    /** Shown once answered (default: the last change, joined to its card) */
    show?: { target: TranscriptTarget; area: string };
  };
}

/** Pace of the words of the presenter, about the speed at which they are said */
const WORD_MS = 330;
/** A silent step: a short pause before its answer, instead of the "thinking" of the others */
const SILENT_THINK_MS = 500;
const FIVE_MINUTES = 5 * 60_000;

/**
 * Scripted demo of the voice notes, for presentations: each press of the microphone button of the
 * transcript (or the "next" button of a presentation remote: Page Down or the right arrow) plays the next step of
 * `demo-script.json`. The panel opens, listens (waves on the grid, ListeningGrid) for about the time
 * it takes to say the sentence (a second press: at once), writes it, then the answer
 * (AssistantReplyService). A silent step (`silent`) writes what is said at once and does not read
 * its answer aloud (one that answers a question by voice is still listened to). Reloading the page
 * starts the demo again from its data. Only with `?demo` in the address (DEMO_MODE), and until its last step: then (and without `?demo`) the
 * button listens for real (LiveVoiceService), the "next" key of the remote too (in that tab; without
 * `?demo`, the keys are left to the page). A question still open when "next" is pressed: its first
 * answer is chosen, the next press plays the next step; unless the next step answers it by voice
 * (`answers`: listened to, written, then its answer, as any step).
 * `?demo=end` (DEMO_TO_END): all the steps played at once, once the data is loaded, to try the app
 * from the state at the end of the presentation.
 */
@Injectable({ providedIn: 'root' })
export class DemoScriptService {
  private readonly api = inject(ApiService);
  private readonly document = inject(DOCUMENT);
  private readonly transcript = inject(TranscriptService);
  private readonly replies = inject(AssistantReplyService);
  private readonly worksheets = inject(WorksheetStore);
  private readonly shoppingList = inject(ShoppingListService);
  private readonly live = inject(LiveVoiceService);
  private readonly users = inject(UserService);
  private readonly language = inject(LanguageService);

  private readonly steps = toSignal(
    DEMO_MODE ? this.api.get<DemoStep[]>(API_ENDPOINTS.demoScript, { localize: false }) : of([] as DemoStep[]),
    { initialValue: [] as DemoStep[] },
  );
  private readonly index = signal(0);
  /** The demo is on: `?demo` in the address, until its last step has been played */
  private readonly active = signal(DEMO_MODE);

  /** A step is being played (what is said, then its answer) */
  readonly playing = signal(false);
  /** What the presenter says is being listened to */
  readonly listening = signal(false);
  /** Steps left to play */
  readonly hasNext = computed(() => this.active() && this.index() < this.steps().length);

  /** Pressed again while listening: what was said written at once */
  private allWords = false;
  /** The steps played at once (`?demo=end`): no listening, no pauses, nothing read aloud or shown */
  private readonly _atOnce = signal(false);
  /** Played at once (`?demo=end`): how many messages were said then (0: not played at once). The
   * panel ends at the bottom, ready to speak, not on the last of them */
  private readonly _playedToEnd = signal(0);
  readonly playedToEnd = this._playedToEnd.asReadonly();
  /** The last time written in the hours ({{now}}, {{nowUp}}): the next ones never before it */
  private lastTime = 0;

  constructor() {
    if (!DEMO_MODE) return;
    // `?demo=end`: once the steps and the data they change are loaded
    if (DEMO_TO_END) {
      const ready = effect(() => {
        if (!this.steps().length || !this.worksheets.loaded() || !this.shoppingList.loaded()) return;
        ready.destroy();
        untracked(() => void this.playToEnd());
      });
    }
    // The "next" key of the remote: the next step; after the last one (the demo played, or
    // `?demo=end`), the button to speak, listening for real
    this.document.addEventListener('keydown', (event) => {
      if (!isRemoteNext(event)) return;
      event.preventDefault();
      if (this.active()) this.next();
      else this.live.press();
    });
  }

  /**
   * The next step; while listening, what was said at once; a question of the step before still
   * open: its first answer chosen (as at the presentation), the next press plays the next step
   */
  next(): void {
    if (this.listening()) {
      this.allWords = true;
      return;
    }
    if (this.playing()) return;
    if (this.answerFirst(this.steps()[this.index() - 1])) return;
    const step = this.steps()[this.index()];
    if (!step) return;
    this.index.update((index) => index + 1);
    void this.play(step);
  }

  /** All the steps at once, a question answered by its first answer (as at the presentation) */
  private async playToEnd(): Promise<void> {
    this._atOnce.set(true);
    for (const step of this.steps()) {
      this.index.update((index) => index + 1);
      await this.play(step);
      this.answerFirst(step);
    }
    this._atOnce.set(false);
    this._playedToEnd.set(this.transcript.live().length);
  }

  /**
   * The question of a step still open (not answered, not marked as read): its first answer chosen.
   * Not when a step of the script answers it by voice (`answers`): that step is played instead
   */
  private answerFirst(step: DemoStep | undefined): boolean {
    if (!step || this.steps().some((each) => each.answers === step.id)) return false;
    const reply = this.transcript.messages().find((message) => message.id === `demo-${step.id}-reply`);
    if (!reply?.options?.length || !this.transcript.isProblem(reply)) return false;
    this.transcript.choose(reply, 0);
    return true;
  }

  private async play(step: DemoStep): Promise<void> {
    this.playing.set(true);
    this.transcript.open.set(true);
    try {
      // The first step: the clock moved back by the time all the steps skip, so that it ends on the
      // real time (people trying the app after the demo write the real hours)
      if (step === this.steps()[0]) skipMinutes(-this.steps().reduce((sum, each) => sum + (each.later ?? 0), 0));
      if (step.later) skipMinutes(step.later);
      const vars = this.vars(step);
      await this.hear(step, vars);
      await this.answer(step, vars);
    } finally {
      this.listening.set(false);
      this.playing.set(false);
      // The last step played: the demo ends, the button listens for real from now on
      if (this.index() >= this.steps().length) {
        this.active.set(false);
        endDemoMode();
      }
    }
  }

  /** What is said: listened to for about the time it takes to say it, then written at once */
  private async hear(step: DemoStep, vars: Record<string, string>): Promise<void> {
    const said = resolve(step.said, vars);
    if ((!step.silent || step.answers) && !this._atOnce()) {
      const words = this.transcript.localized(said).split(' ').length;
      this.allWords = false;
      this.listening.set(true);
      for (let count = 0; count < words && !this.allWords; count++) await wait(WORD_MS);
      this.listening.set(false);
    }
    this.transcript.add({
      id: `demo-${step.id}`,
      userId: this.users.currentUser()?.id ?? 'user-1',
      text: said,
      timestamp: nowIso(),
      ...(step.worksheetId ? { worksheetId: step.worksheetId } : {}),
      ...(step.answers ? { answers: `demo-${step.answers}-reply` } : {}),
    });
  }

  /** The answer: its changes applied, read aloud (not a silent step), then shown on its page */
  private async answer(step: DemoStep, vars: Record<string, string>): Promise<void> {
    const id = this.replies.pending(`demo-${step.id}-reply`, step.worksheetId);
    if (!this._atOnce()) await wait(step.silent ? SILENT_THINK_MS : THINK_MS);
    const reply = resolve(step.reply, vars);
    await this.replies.deliver(
      id,
      {
        text: reply.text,
        ...(step.worksheetId ? { worksheetId: step.worksheetId } : {}),
        ...(reply.changes?.length ? { changes: reply.changes } : {}),
        ...(reply.problem ? { problem: true, question: reply.question, options: reply.options } : {}),
      },
      reply.show,
      { speak: !step.silent && !this._atOnce(), highlight: !this._atOnce() },
    );
  }

  /** Values of the texts of a step, read when it is played */
  private vars(step: DemoStep): Record<string, string> {
    const nearest = Math.round(Date.now() / FIVE_MINUTES) * FIVE_MINUTES;
    const now = Math.max(nearest, this.lastTime);
    const nowUp = Math.max(nearest, this.lastTime + FIVE_MINUTES);
    const fiveMinutesAgo = Math.max(nearest - FIVE_MINUTES, this.lastTime);
    const script = JSON.stringify(step);
    if (script.includes('{{nowUp}}')) this.lastTime = nowUp;
    else if (script.includes('{{now}}')) this.lastTime = now;
    else if (script.includes('{{fiveMinutesAgo}}')) this.lastTime = fiveMinutesAgo;
    const worksheet = this.worksheets.getById(step.worksheetId ?? null);
    const hours = worksheet?.hours ?? '';
    const comments = worksheet?.comments ?? '';
    const french = this.language.active() === 'fr';
    return {
      now: clock(new Date(now), french),
      nowUp: clock(new Date(nowUp), french),
      hours,
      hoursLine: hours ? `${hours}\n` : '',
      fiveMinutesAgo: clock(new Date(fiveMinutesAgo), french),
      comments,
      commentsLine: comments ? `${comments}\n` : '',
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
