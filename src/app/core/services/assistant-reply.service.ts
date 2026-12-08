import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { TranscriptMessage, TranscriptTarget } from '../models/transcript.model';
import { nowIso } from '../utils/dates';
import { HighlightService } from './highlight.service';
import { TranscriptRollbackService } from './transcript-rollback.service';
import { TranscriptService } from './transcript.service';
import { VoiceService } from './voice.service';

/** "Thinking" before an answer that is already known (scripted demo, prototype) */
export const THINK_MS = 1200;

/**
 * The answers of the assistant, scripted (DemoScriptService) or understood from what was said
 * (LiveVoiceService): first on their way (dots), then written with their changes applied (they can
 * be rolled back like any other), read aloud in the language of the app, and the last change shown
 * on its page, joined to its card.
 */
@Injectable({ providedIn: 'root' })
export class AssistantReplyService {
  private readonly document = inject(DOCUMENT);
  private readonly transcript = inject(TranscriptService);
  private readonly rollback = inject(TranscriptRollbackService);
  private readonly highlight = inject(HighlightService);
  private readonly voice = inject(VoiceService);

  /** An answer on its way (dots): its id, to deliver it */
  pending(id: string, worksheetId?: string): string {
    this.transcript.add({
      id,
      text: '',
      timestamp: nowIso(),
      pending: true,
      ...(worksheetId ? { worksheetId } : {}),
    });
    return id;
  }

  /**
   * The answer `id` written in place of its dots: its changes applied (their previous values read
   * from the data first), read aloud (unless `speak` is false: silent demo), then `show` (default:
   * the last change) shown on its page, joined to the card of its change when it is one of them
   * (unless `highlight` is false: the demo played to its end at once)
   */
  async deliver(
    id: string,
    answer: Omit<TranscriptMessage, 'id' | 'timestamp'>,
    show?: { target: TranscriptTarget; area: string },
    { speak = true, highlight = true }: { speak?: boolean; highlight?: boolean } = {},
  ): Promise<void> {
    const message = this.transcript.withDataLanguage({ ...answer, id, timestamp: nowIso() });
    const changes = (message.changes ?? []).map((change) => this.rollback.capture(change));
    for (const change of changes) this.rollback.reapply(change);
    this.transcript.replace(id, { ...message, ...(changes.length ? { changes } : {}) });
    if (speak) {
      const question = message.question ? ' ' + this.transcript.localized(message.question) : '';
      this.voice.speak(this.transcript.text(message) + question);
    }
    if (!highlight) return;

    const last = changes.at(-1);
    const shown = show ?? (last ? { target: last.target, area: last.area } : null);
    if (!shown) return;
    const index = changes.findIndex(
      (change) =>
        change.target.type === shown.target.type && change.target.id === shown.target.id && change.area === shown.area,
    );
    // Its card rendered first, to join the element to it
    await wait(50);
    const card =
      index < 0
        ? undefined
        : (this.document.querySelector<HTMLElement>(`[data-change="${id}/${index}"] .change`) ?? undefined);
    await this.highlight.show(shown.target, shown.area, card);
  }
}

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
