/** Worksheet, invoice, shopping list or client changed by the assistant */
export interface TranscriptTarget {
  type: 'worksheet' | 'invoice' | 'shopping-list' | 'client';
  id: string;
}

/**
 * One change made by the assistant from what it understood of the last transcript.
 * `area` is the element changed on the target page (its `data-area` attribute: "hours",
 * "line:engineOil", "item:brakeFluid"…), highlighted when the change is clicked.
 */
export interface TranscriptChange {
  target: TranscriptTarget;
  area: string;
  /** Translation key of the changed field or line */
  labelKey: string;
  /** Values as text; empty = nothing before / nothing after */
  before: string;
  after: string;
  /** Lines: Planned / Done before and after the change (none = neither) */
  statusBefore?: LineStatus;
  statusAfter?: LineStatus;
  /** Raw values, to roll the change back and apply it again; none = it cannot be rolled back */
  patch?: TranscriptPatch;
}

/**
 * Raw values of a change: `before` restores the previous state (rollback), `after` applies the
 * change again.
 * - worksheet: its changed fields (area "hours"…), or those of the line state (area "line:<key>");
 *   a worksheet created: the whole worksheet, null = not there (the area is only what is shown);
 * - invoice: the changed fields of the item (area "item:<id>");
 * - shopping list: the whole item, null = not on the list;
 * - client (created): the whole client, null = not there.
 */
export interface TranscriptPatch {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export type LineStatus = 'planned' | 'done';

/**
 * A text in each language of the app ({ "en": …, "fr": … }), or the same in all of them. The demo
 * messages are given in both, so they follow the language of the app.
 */
export type LocalizedText = string | Partial<Record<string, string>>;

/** An answer to choose for a request the assistant did not understand (a button) */
export interface TranscriptOption {
  /** The answer, short */
  label: LocalizedText;
  /** What the assistant says once it is chosen (what was done) */
  reply: LocalizedText;
  /** What is changed then */
  changes?: TranscriptChange[];
}

export interface TranscriptMessage {
  id: string;
  /** User who sent the message (User.id). Absent for replies from the assistant. */
  userId?: string;
  /** Shown with TranscriptService.text (in the language of the app) */
  text: LocalizedText;
  /** ISO date-time */
  timestamp: string;
  /** Worksheet the message relates to, if any */
  worksheetId?: string;
  /** Assistant replies: what was changed, with the previous and new values */
  changes?: TranscriptChange[];
  /** Assistant replies: the request could not be applied (e.g. which vehicle?); to be answered */
  problem?: boolean;
  /**
   * Assistant replies not applied: the question, apart from what was done (`text`), shown under the
   * changes, just above its answers
   */
  question?: LocalizedText;
  /** Assistant replies not applied: the two most likely answers, to choose with a button */
  options?: TranscriptOption[];
  /** User messages: the question of the assistant they answer (said right after it) */
  answers?: string;
  /** Assistant replies: on their way (dots, before the answer) */
  pending?: boolean;
}
