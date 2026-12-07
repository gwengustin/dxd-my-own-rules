import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterEveryRender,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { WorksheetStore } from '../../../core/services/worksheet.store';
import { WorksheetSettingsStore } from '../../../core/services/worksheet-settings.store';
import { VehicleKind } from '../../../core/models/vehicle-brand.model';
import { TemplateLine } from '../../../core/models/worksheet-template.model';
import { LineEditor } from '../line-editor/line-editor';
import { RulesEditor } from '../rules-editor/rules-editor';
import { TaskLine } from '../../worksheet/task-line/task-line';
import { emptyLineState } from '../../../core/models/worksheet.model';
import { TemplateTextService } from '../../../core/services/template-text.service';
import { Icon } from '../../../shared/icon/icon';
import { SnapToGrid } from '../../../shared/snap-to-grid/snap-to-grid';
import { selectionLink } from '../../../shared/selection-link';

type SettingsTab = 'lines' | 'rules';

/**
 * Worksheet settings (account menu), per kind of vehicle (car / motorcycle):
 * - Lines: the worksheet as it will look (left); click a line to edit it (right, level with the line),
 *   drag it to move it.
 * - Planning rules (RulesEditor): "when this line is planned (with these options), also plan those lines".
 * Kept in memory like the rest of the prototype (WorksheetSettingsStore).
 */
@Component({
  selector: 'app-worksheet-settings-page',
  imports: [NgTemplateOutlet, TranslatePipe, LineEditor, RulesEditor, TaskLine, Icon, SnapToGrid],
  templateUrl: './worksheet-settings-page.html',
  styleUrl: './worksheet-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorksheetSettingsPage {
  protected readonly store = inject(WorksheetSettingsStore);

  protected readonly kinds: VehicleKind[] = ['car', 'motorcycle'];
  protected readonly tabs: SettingsTab[] = ['lines', 'rules'];
  protected readonly kind = signal<VehicleKind>('car');
  protected readonly tab = signal<SettingsTab>('lines');

  protected readonly template = computed(() => this.store.templateFor(this.kind()));

  /**
   * Line edited on the right: the one clicked in the preview, else the first one of the template
   * ("Other" lines cannot be edited)
   */
  protected readonly selected = signal<string | null>(null);
  protected readonly selectedLine = computed(() => {
    const lines = (this.template()?.sections ?? []).flatMap((section) => section.lines).filter((line) => !line.repeatable);
    return lines.find((line) => line.id === this.selected()) ?? lines[0];
  });

  /** The preview shows empty lines, as in a new worksheet */
  protected readonly emptyState = emptyLineState();

  /** Line being dragged, and where it would be dropped */
  protected readonly drag = signal<{ sectionId: string; lineId: string; from: number } | null>(null);
  protected readonly dropAt = signal<{ sectionId: string; index: number } | null>(null);

  private readonly texts = inject(TemplateTextService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // Settings and the worksheets that use them
    inject(WorksheetStore).load();
    // Texts are edited in every language at once
    this.texts.load();
    // Lines tab: the selected line of the preview joined to its editor on the right
    selectionLink('settings-line', '.preview-line--selected', 'app-line-editor', '.lines-layout > .fluid-link-layer');

    // Lines tab: the editor level with the selected line, again after each change (another line
    // selected, lines added or moved) and when the lines wrap (the preview resized)
    const resize = new ResizeObserver(() => this.anchorEditor());
    let observed: HTMLElement | null = null;
    afterEveryRender(() => {
      const preview = this.host.querySelector<HTMLElement>('.worksheet-preview');
      if (preview !== observed) {
        resize.disconnect();
        if (preview) resize.observe(preview);
        observed = preview;
      }
      this.anchorEditor();
    });
    inject(DestroyRef).onDestroy(() => resize.disconnect());
  }

  /**
   * The top of the editor level with the top of the selected line: both scroll with the page, the
   * editor is always beside the line it edits (and joined to it). Stacked (narrow page): under the
   * preview, not moved
   */
  private anchorEditor(): void {
    const editor = this.host.querySelector<HTMLElement>('.editor');
    if (!editor) return;
    const line = this.host.querySelector<HTMLElement>('.preview-line--selected');
    const top = line?.getBoundingClientRect();
    const sideBySide = !!top && editor.getBoundingClientRect().left >= top.right;
    const offset = sideBySide ? Math.max(0, top.top - editor.parentElement!.getBoundingClientRect().top) : 0;
    const margin = `${offset}px`;
    if (editor.style.marginTop !== margin) editor.style.marginTop = margin;
  }

  /** New line (title to fill, no field yet) inserted at `index` of the section, and edited */
  protected addLine(sectionId: string, index: number): void {
    const titleKey = this.texts.create('');
    const id = `line-${crypto.randomUUID().slice(0, 8)}`;
    this.store.insertTemplateLine(this.kind(), sectionId, index, { id, titleKey });
    this.selected.set(id);
  }

  protected select(line: TemplateLine): void {
    if (!line.repeatable) this.selected.set(line.id);
  }

  /** Lines of a section that can be moved: all but the trailing "Other" line */
  private movableCount(sectionId: string): number {
    const lines = this.template()?.sections.find((section) => section.id === sectionId)?.lines ?? [];
    return lines.filter((line) => !line.repeatable).length;
  }

  /** Alt + arrow up / down on a line of the preview: moves it by one (focus kept on it) */
  protected moveBy(sectionId: string, from: number, delta: number, event: Event): void {
    const to = from + delta;
    if (from >= this.movableCount(sectionId) || to < 0 || to >= this.movableCount(sectionId)) return;
    this.store.moveTemplateLine(this.kind(), sectionId, from, to);
    const element = event.currentTarget as HTMLElement;
    afterNextRender(() => element.focus(), { injector: this.injector });
  }

  protected startDrag(event: DragEvent, sectionId: string, lineId: string, from: number): void {
    event.dataTransfer?.setData('text/plain', lineId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    this.drag.set({ sectionId, lineId, from });
  }

  /** Over the top half of a line: dropped before it, else after it (same section only) */
  protected dragOver(event: DragEvent, sectionId: string, index: number): void {
    if (this.drag()?.sectionId !== sectionId) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    // Never under the "Other" line: it stays last
    this.dropAt.set({ sectionId, index: Math.min(index + (after ? 1 : 0), this.movableCount(sectionId)) });
  }

  protected isDropTarget(sectionId: string, index: number, side: 'before' | 'after'): boolean {
    const at = this.dropAt();
    const drag = this.drag();
    if (!at || !drag || at.sectionId !== sectionId || at.index === drag.from || at.index === drag.from + 1) return false;
    return side === 'before' ? at.index === index : at.index === index + 1;
  }

  protected dropLine(event: DragEvent, sectionId: string): void {
    event.preventDefault();
    const drag = this.drag();
    const at = this.dropAt();
    if (drag && at && at.sectionId === sectionId) {
      const to = at.index > drag.from ? at.index - 1 : at.index;
      if (to !== drag.from) this.store.moveTemplateLine(this.kind(), sectionId, drag.from, to);
    }
    this.endDrag();
  }

  protected endDrag(): void {
    this.drag.set(null);
    this.dropAt.set(null);
  }
}
