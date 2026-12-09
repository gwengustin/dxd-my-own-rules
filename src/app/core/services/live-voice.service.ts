import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { TranscriptChange } from '../models/transcript.model';
import { Worksheet } from '../models/worksheet.model';
import { nowIso } from '../utils/dates';
import { AssistantReplyService, THINK_MS, wait } from './assistant-reply.service';
import { AssistantService } from './assistant.service';
import { ClientService } from './client.service';
import { LanguageService } from './language.service';
import { TranscriptService } from './transcript.service';
import { UserService } from './user.service';
import { WorksheetSettingsStore } from './worksheet-settings.store';
import { WorksheetStore, isLocked } from './worksheet.store';

/** Listening stops after this long without a new word (the browser alone stops at the first short
 * pause), or at a press */
const SILENCE_MS = 1000;

/** The speech recognition of the browser (Web Speech API: not in the DOM types of TypeScript) */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

/**
 * What the mechanic says, listened to for real (outside the scripted demo, DemoScriptService):
 * - served on this computer (`npm start`, localhost): the speech recognition of the browser (Chrome,
 *   Edge) writes it once said, then Claude understands it (AssistantService: the Claude API with
 *   a key, else Claude Code on this computer) and the answer is given like any other
 *   (AssistantReplyService). It stops after SILENCE_MS without a new word, or at a press.
 * - online (GitHub Pages): no key to call Claude. The assistant says it is a prototype, and shows an
 *   example: a planned line of an open worksheet marked as done (it can be rolled back).
 */
@Injectable({ providedIn: 'root' })
export class LiveVoiceService {
  private readonly document = inject(DOCUMENT);
  private readonly transcript = inject(TranscriptService);
  private readonly replies = inject(AssistantReplyService);
  private readonly assistant = inject(AssistantService);
  private readonly worksheets = inject(WorksheetStore);
  private readonly settings = inject(WorksheetSettingsStore);
  private readonly clients = inject(ClientService);
  private readonly users = inject(UserService);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  /** What is said is being listened to */
  readonly listening = signal(false);
  /** An answer is on its way */
  readonly busy = signal(false);

  private recognition: Recognition | null = null;
  private count = 0;

  /** Listens (a press while listening: stops), or the example of the prototype */
  press(): void {
    if (this.listening()) {
      this.recognition?.stop();
      return;
    }
    if (this.busy()) return;
    const Recognition = this.recognitionClass();
    if (!isLocal(this.document) || !Recognition) {
      void this.prototype();
      return;
    }
    this.listen(new Recognition());
  }

  /** What is said written once said (as in the demo), then understood */
  private listen(recognition: Recognition): void {
    const id = `live-${Date.now()}-${++this.count}`;
    let said = '';
    recognition.lang = this.language.active() === 'fr' ? 'fr-FR' : 'en-US';
    // The words heard so far kept (a press stops it before the end), written only once said.
    // Continuous: the browser does not stop at a pause, the silence does (SILENCE_MS after the
    // last word); its pieces make one message
    recognition.interimResults = true;
    recognition.continuous = true;
    let silence = 0;
    recognition.onresult = (event) => {
      said = Array.from(event.results, (result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(' ');
      clearTimeout(silence);
      silence = window.setTimeout(() => recognition.stop(), SILENCE_MS);
    };
    let error = '';
    recognition.onerror = (event) => {
      console.warn('Speech recognition:', event.error, event.message);
      error = event.error;
    };
    recognition.onend = () => {
      clearTimeout(silence);
      this.recognition = null;
      this.listening.set(false);
      if (said) {
        this.transcript.add({ id, userId: this.users.currentUser()?.id ?? 'user-1', text: said, timestamp: nowIso() });
        void this.answer(id, said);
      }
      // Nothing heard: why, said in the panel (stopped by a press: nothing to say)
      else if (error !== 'aborted') {
        const reason = HEARD_ERRORS.includes(error) ? error : error ? 'other' : 'no-speech';
        void this.replies.deliver(this.replies.pending(`${id}-reply`), {
          text: this.translate.instant(`transcript.live.heard.${reason}`, { error }),
          problem: true,
        });
      }
    };
    this.recognition = recognition;
    this.transcript.open.set(true);
    this.listening.set(true);
    recognition.start();
  }

  /** What was said understood by Claude, its answer given */
  private async answer(saidId: string, said: string): Promise<void> {
    this.busy.set(true);
    const id = this.replies.pending(`${saidId}-reply`);
    try {
      const understood = await this.assistant.understand(said);
      await this.replies.deliver(id, {
        text: understood.text,
        ...(understood.worksheetId ? { worksheetId: understood.worksheetId } : {}),
        ...(understood.changes.length ? { changes: understood.changes } : {}),
        ...(understood.problem ? { problem: true } : {}),
      });
      // The page asked for (a change made is already shown on its own page)
      if (understood.open && !understood.changes.length) await this.router.navigate(understood.open);
    } catch (error) {
      console.error('Assistant:', error);
      await this.replies.deliver(id, { text: this.translate.instant(await errorKey(error)), problem: true });
    } finally {
      this.busy.set(false);
    }
  }

  /** Online: it is a prototype; for the example, a planned line of an open worksheet marked as done */
  private async prototype(): Promise<void> {
    this.busy.set(true);
    this.transcript.open.set(true);
    try {
      const id = this.replies.pending(`prototype-${Date.now()}-${++this.count}`);
      await wait(THINK_MS);
      const example = this.example();
      const intro = this.translate.instant('transcript.live.prototype');
      if (!example) {
        await this.replies.deliver(id, { text: intro });
        return;
      }
      const { worksheet, change } = example;
      const done = this.translate.instant('transcript.live.example', {
        line: this.translate.instant(change.labelKey),
        vehicle: worksheet.vehicle,
        client: this.clients.nameOf(worksheet.clientId),
      });
      await this.replies.deliver(id, { text: `${intro} ${done}`, worksheetId: worksheet.id, changes: [change] });
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * A planned line still to do, on the worksheet shown if it is open, else on the first open
   * worksheet that has one
   */
  private example(): { worksheet: Worksheet; change: TranscriptChange } | null {
    this.settings.load();
    const shown = /^\/worksheets\/([^/?#]+)/.exec(this.router.url)?.[1];
    const open = this.worksheets.worksheets().filter((worksheet) => !isLocked(worksheet));
    const candidates = [...open.filter((worksheet) => worksheet.id === shown), ...open];
    for (const worksheet of candidates) {
      const lines = (this.settings.templateFor(worksheet.kind)?.sections ?? []).flatMap((section) => section.lines);
      for (const line of lines) {
        const state = worksheet.lines[line.id];
        if (!line.titleKey || !state?.planned || state.done) continue;
        const shownValue = state.quantity || state.note;
        return {
          worksheet,
          change: {
            target: { type: 'worksheet', id: worksheet.id },
            area: `line:${line.id}`,
            labelKey: line.titleKey,
            before: shownValue,
            after: shownValue,
            statusBefore: 'planned',
            statusAfter: 'done',
            patch: { before: { done: false }, after: { done: true } },
          },
        };
      }
    }
    return null;
  }

  /** The speech recognition of the browser (Chrome, Edge), null where there is none (Firefox) */
  private recognitionClass(): (new () => Recognition) | null {
    const view = this.document.defaultView as
      | (Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
      | null;
    return view?.SpeechRecognition ?? view?.webkitSpeechRecognition ?? null;
  }
}

/** Served on this computer (`npm start`): Claude can be called through the proxy of the dev server */
function isLocal(document: Document): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(document.location.hostname);
}

/** Errors of the speech recognition explained in the panel (transcript.live.heard.*), else "other" */
const HEARD_ERRORS = ['no-speech', 'not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'];

/** What went wrong, said to the mechanic */
async function errorKey(error: unknown): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  if (error instanceof Anthropic.AuthenticationError) return 'transcript.live.badKey';
  // Claude Code on this computer could not answer (proxy.conf.mjs, without an API key)
  if (error instanceof Anthropic.UnprocessableEntityError) return 'transcript.live.claudeCode';
  if (error instanceof Anthropic.APIConnectionError) return 'transcript.live.offline';
  return 'transcript.live.failed';
}
