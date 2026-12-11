import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { nowIso } from '../utils/dates';
import { AssistantReplyService, THINK_MS, wait } from './assistant-reply.service';
import { AssistantService } from './assistant.service';
import { LanguageService } from './language.service';
import { TranscriptService } from './transcript.service';
import { UserService } from './user.service';

/** Listening stops after this long without a new word (the browser alone stops at the first short
 * pause), or at a press */
const SILENCE_MS = 1000;
/** Online: listened to for this long (nothing written), before the prototype message */
const PROTOTYPE_LISTEN_MS = 2000;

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
 * - online (GitHub Pages): no key to call Claude. It listens all the same for PROTOTYPE_LISTEN_MS
 *   (or until a press), nothing written, then the assistant says it is a prototype: in red, as an
 *   answer where nothing was done, to mark as read.
 */
@Injectable({ providedIn: 'root' })
export class LiveVoiceService {
  private readonly document = inject(DOCUMENT);
  private readonly transcript = inject(TranscriptService);
  private readonly replies = inject(AssistantReplyService);
  private readonly assistant = inject(AssistantService);
  private readonly users = inject(UserService);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  /** What is said is being listened to */
  readonly listening = signal(false);
  /** An answer is on its way */
  readonly busy = signal(false);

  private recognition: Recognition | null = null;
  /** Online: stops the listening of the prototype at once */
  private stopPrototype: (() => void) | null = null;
  private count = 0;

  /** Listens (a press while listening: stops); online, the message of the prototype */
  press(): void {
    if (this.listening()) {
      this.recognition?.stop();
      this.stopPrototype?.();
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

  /**
   * Online: listened to all the same (waves, "Listening…") for PROTOTYPE_LISTEN_MS or until a
   * press, nothing written; then it is a prototype, in red (nothing done): to mark as read
   */
  private async prototype(): Promise<void> {
    this.busy.set(true);
    this.transcript.open.set(true);
    try {
      this.listening.set(true);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, PROTOTYPE_LISTEN_MS);
        this.stopPrototype = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      this.stopPrototype = null;
      this.listening.set(false);
      const id = this.replies.pending(`prototype-${Date.now()}-${++this.count}`);
      await wait(THINK_MS);
      await this.replies.deliver(id, { text: this.translate.instant('transcript.live.prototype'), problem: true });
    } finally {
      this.busy.set(false);
    }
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
