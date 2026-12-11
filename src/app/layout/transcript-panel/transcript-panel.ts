import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../../shared/icon/icon';
import { Clearable } from '../../shared/clearable/clearable';
import { SnapToGrid } from '../../shared/snap-to-grid/snap-to-grid';
import { TranscriptChange, TranscriptMessage } from '../../core/models/transcript.model';
import { TranscriptChangeCard } from '../transcript-change/transcript-change';
import { DateFilter } from '../../shared/date-filter/date-filter';
import { HighlightService } from '../../core/services/highlight.service';
import { TranscriptService } from '../../core/services/transcript.service';
import { PanelWidthService } from '../../core/services/panel-width.service';
import { PanelResize } from '../../shared/panel-resize/panel-resize';
import { panelLeave } from '../../shared/panel-leave';
import { monthsBeforeIso, todayIso } from '../../core/utils/dates';
import { DemoScriptService } from '../../core/services/demo-script.service';
import { LiveVoiceService } from '../../core/services/live-voice.service';
import { ListeningGrid } from '../listening-grid/listening-grid';
import { Thinking } from '../../shared/thinking/thinking';

interface TranscriptDay {
  date: string;
  messages: TranscriptMessage[];
}

/**
 * "Transcript" component set (Default = collapsed, Opened).
 * A user message is what was said; the assistant reply under it lists what was changed from it
 * (previous → new value). Clicking a change opens its worksheet or invoice and highlights the
 * changed element.
 */
@Component({
  selector: 'app-transcript-panel',
  imports: [
    DatePipe,
    TranslatePipe,
    Icon,
    Clearable,
    TranscriptChangeCard,
    DateFilter,
    PanelResize,
    SnapToGrid,
    ListeningGrid,
    Thinking,
  ],
  templateUrl: './transcript-panel.html',
  styleUrl: './transcript-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // is-opening: read here, the binding runs also while the panel is closed (see opening)
  host: { '[class.is-open]': 'open()', '[class.is-opening]': 'opening()', '[class.is-closing]': 'leave.leaving()' },
})
export class TranscriptPanel {
  readonly messages = input.required<TranscriptMessage[]>();
  readonly open = input(false);
  /** Opened by the user (not when a page shows it already open): the panel slides in */
  protected readonly opening = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: (open, previous) => open && !!previous && !previous.source,
  });
  readonly openChange = output<boolean>();

  /** Closing: the rail takes its place at once, the panel slides out to the right over it */
  protected readonly leave = panelLeave(() => this.openChange.emit(false));
  /** Answers the assistant could not apply (red badge, shown even when the panel is closed) */
  readonly problemCount = input(0);

  private readonly highlight = inject(HighlightService);

  /** The link to the element shown goes with the panel, to the right */
  protected close(): void {
    this.highlight.letGo(true);
    this.leave.start();
  }
  protected readonly transcript = inject(TranscriptService);
  protected readonly demo = inject(DemoScriptService);
  private readonly live = inject(LiveVoiceService);

  /** Listening: to the scripted demo (`?demo`, until its last step), else for real (LiveVoiceService) */
  protected readonly listening = computed(() => this.demo.listening() || this.live.listening());
  /** An answer on its way: the button waits for it */
  protected readonly speakDisabled = computed(() => !this.listening() && (this.demo.playing() || this.live.busy()));

  /** The next step of the demo while there is one; then what is said, listened to for real */
  protected speak(): void {
    if (this.demo.listening() || this.demo.hasNext()) this.demo.next();
    else this.live.press();
  }
  protected readonly widths = inject(PanelWidthService);

  protected readonly query = signal('');

  /**
   * Red badge: scrolls to the oldest answer to check, what was said above it at the top of the
   * panel (as when speaking). Shown even if a search, a chosen day or the history limit hid it;
   * once it is answered or marked as read, the next click goes to the next one
   */
  protected showOldestProblem(): void {
    const oldest = [...this.messages()]
      .filter((message) => this.transcript.isProblem(message))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))[0];
    if (!oldest) return;
    this.query.set('');
    this.dateFilter.set(null);
    const day = oldest.timestamp.slice(0, 10);
    this.transcript.historyFrom.update((from) => (day < from ? day : from));
    afterNextRender(
      () => {
        const scroller = this.scroller()?.nativeElement;
        const answer = scroller?.querySelector<HTMLElement>(`[data-message="${oldest.id}"]`);
        if (!scroller || !answer) return;
        const said = answer.previousElementSibling?.classList.contains('message--user')
          ? (answer.previousElementSibling as HTMLElement)
          : answer;
        const offset = said.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        scroller.scrollTo({ top: scroller.scrollTop + offset, behavior: 'smooth' });
      },
      { injector: this.injector },
    );
  }

  /**
   * An answer chosen with its button: what was then done comes under the question, scrolled into
   * view (its bottom at the bottom of the panel) when it goes below it. Not past the top of the
   * answer: what was asked stays in view
   */
  protected choose(message: TranscriptMessage, index: number): void {
    this.transcript.choose(message, index);
    afterNextRender(
      () => {
        const scroller = this.scroller()?.nativeElement;
        const answer = scroller?.querySelector<HTMLElement>(
          `.message:not(.message--user)[data-message="${CSS.escape(message.id)}"]`,
        );
        if (!scroller || !answer) return;
        const below = answer.getBoundingClientRect().bottom - viewBottom(scroller);
        if (below <= 0) return;
        const offset = Math.min(below, answer.getBoundingClientRect().top - scroller.getBoundingClientRect().top);
        scroller.scrollTo({ top: scroller.scrollTop + offset, behavior: 'smooth' });
      },
      { injector: this.injector },
    );
  }

  /** Opens the changed element, joined to the card of the change */
  protected show(change: TranscriptChange, card: HTMLElement): void {
    this.highlight.show(change.target, change.area, card);
  }

  /** Only the messages of this day (yyyy-MM-dd), chosen with the calendar button */
  protected readonly dateFilter = signal<string | null>(null);

  /**
   * Without search nor chosen day, only the history from `transcript.historyFrom` (a month, more
   * with "Load more"); a search or a chosen day looks in the whole history
   */
  private readonly limited = computed(() => !this.query().trim() && !this.dateFilter());

  /** Days not shown yet (before `historyFrom`) that have messages, newest last */
  private readonly olderDays = computed(() => {
    const from = this.transcript.historyFrom();
    return this.messages()
      .map((message) => message.timestamp.slice(0, 10))
      .filter((day) => day < from)
      .sort();
  });

  /** "Load more" at the top of the history */
  protected readonly hasOlder = computed(() => this.limited() && this.olderDays().length > 0);

  protected readonly days = computed<TranscriptDay[]>(() => {
    const query = this.query().trim().toLowerCase();
    const date = this.dateFilter();
    const from = this.limited() ? this.transcript.historyFrom() : '';
    const days = new Map<string, TranscriptMessage[]>();
    const sorted = [...this.messages()].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    for (const message of sorted) {
      if (query && !this.transcript.text(message).toLowerCase().includes(query)) continue;
      const day = message.timestamp.slice(0, 10);
      if (date && day !== date) continue;
      if (day < from) continue;
      days.set(day, [...(days.get(day) ?? []), message]);
    }
    // The chosen day, or today, is shown even without message (today: last, the previous above)
    const shown = date ?? this.today;
    if (!query && !days.has(shown)) days.set(shown, []);
    return [...days].map(([day, messages]) => ({ date: day, messages }));
  });


  /** yyyy-MM-dd, local time */
  protected readonly today = todayIso();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly injector = inject(Injector);

  /**
   * One more month of history: a month before the first day shown; after a month without messages,
   * the month up to the latest day with messages (no click for nothing). The messages shown stay in
   * place, the older ones come above them
   */
  protected loadMore(): void {
    const scroller = this.scroller()?.nativeElement;
    const fromBottom = scroller ? scroller.scrollHeight - scroller.scrollTop : 0;
    const latestOlder = this.olderDays().at(-1);
    this.transcript.historyFrom.update((from) => {
      const monthBefore = monthsBeforeIso(from, 1);
      return latestOlder && latestOlder < monthBefore ? monthsBeforeIso(latestOlder, 1) : monthBefore;
    });
    if (scroller) {
      afterNextRender(() => (scroller.scrollTop = scroller.scrollHeight - fromBottom), { injector: this.injector });
    }
  }

  constructor() {
    // Closed (also without sliding out: tablet backdrop…): the link to the element shown goes with
    // it. Opened again while sliding out: shown at once
    effect(() => {
      if (!this.open()) untracked(() => this.highlight.letGo());
      else untracked(() => this.leave.end());
    });

    // When the panel opens: where it was left (also on another page), else on today (bottom)
    afterRenderEffect(() => {
      const scroller = this.scroller()?.nativeElement;
      if (!scroller) return;
      // Next frame: once the panel has its final size (fonts, layout of the open panel)
      requestAnimationFrame(() => {
        scroller.scrollTop = this.transcript.scrollTop ?? scroller.scrollHeight;
      });
    });

    // A message said now, its answer: scrolled down to what was said (the grey bubble at the top of
    // the panel, its answer under it), not further (at once: a smooth scroll would break the link
    // of the change shown right after); once, when it is said (not again at each message after
    // it). Found by its id: messages of a later day (the data dated for the presentation,
    // rehearsed before) may come after it. Its answer asking a question: further if needed, its
    // question and its answers to choose above the button to speak. An answer of its own, after
    // the answer of what was said (the prototype message online, nothing heard): its bottom in view. The
    // demo played at once (`?demo=end`): at the bottom, ready to speak
    let saidShown: string | undefined;
    let toEndShown = false;
    afterRenderEffect(() => {
      const live = this.transcript.live();
      const playedToEnd = this.demo.playedToEnd();
      const scroller = this.scroller()?.nativeElement;
      if (!scroller) return;
      const saidIndex = live.map((message) => !!message.userId).lastIndexOf(true);
      const said = live[saidIndex];
      const last = live.at(-1);
      if (playedToEnd && !toEndShown) {
        toEndShown = true;
        if (saidIndex < playedToEnd) saidShown = said?.id;
        scroller.scrollTop = scroller.scrollHeight;
        return;
      }
      if (said && said.id !== saidShown) {
        saidShown = said.id;
        const bubble = scroller.querySelector<HTMLElement>(`[data-message="${CSS.escape(said.id)}"]`);
        if (bubble) scroller.scrollTop += bubble.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      }
      if (!last || last.userId) return;
      const answer = scroller.querySelector<HTMLElement>(
        `.message:not(.message--user)[data-message="${CSS.escape(last.id)}"]`,
      );
      const below = answer ? answer.getBoundingClientRect().bottom - viewBottom(scroller) : 0;
      const ownAnswer = live.length - 1 > saidIndex + 1;
      if ((ownAnswer || this.transcript.isProblem(last)) && below > 0) scroller.scrollTop += below;
    });
  }
}

/** Bottom of what is seen of the transcript: above the button to speak (its scroll padding) */
function viewBottom(scroller: HTMLElement): number {
  const padding = parseFloat(getComputedStyle(scroller).scrollPaddingBottom) || 0;
  return scroller.getBoundingClientRect().bottom - padding;
}
