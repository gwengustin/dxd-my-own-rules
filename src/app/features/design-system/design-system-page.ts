import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
    signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { DesignToken, DesignTokensService } from '../../core/services/design-tokens.service';
import { ICON_NAMES, Icon, IconName, IconSize } from '../../shared/icon/icon';
import { VehicleLogo } from '../../shared/vehicle-logo/vehicle-logo';
import { Combobox } from '../../shared/combobox/combobox';
import { Clearable } from '../../shared/clearable/clearable';
import { HideableField } from '../invoice/hideable-field/hideable-field';
import { TranscriptChangeCard } from '../../layout/transcript-change/transcript-change';
import { TranscriptChange } from '../../core/models/transcript.model';
import { WorksheetStore } from '../../core/services/worksheet.store';
import { WorksheetSettingsStore } from '../../core/services/worksheet-settings.store';
import { Select } from '../../shared/select/select';
import { TaskLine } from '../worksheet/task-line/task-line';
import { emptyLineState, LineState } from '../../core/models/worksheet.model';
import { TemplateLine } from '../../core/models/worksheet-template.model';
import { FluidLinkService, LinkEnd, LinkOptions } from '../../core/services/fluid-link.service';

/**
 * The grey links shown (FluidLinkService): to a framed element, to the band of a page without a
 * frame, the same two not facing (S, up into the end of the band), and the link of a vocal note
 * change (a family of its own)
 */
const LINK_SCENES = ['edge', 'band', 'bend', 'elbow', 'transient'] as const;
type LinkScene = (typeof LINK_SCENES)[number];

const STATUS_FAMILIES = ['info', 'sent', 'success', 'error'] as const;

const TEXT_STYLES = [
  {
    key: 'heading',
    cls: 'text-heading',
    size: '--font-size-heading',
    lineHeight: '--line-height-heading',
  },
  {
    key: 'subheading',
    cls: 'text-subheading',
    size: '--font-size-subheading',
    lineHeight: '--line-height-heading',
  },
  { key: 'body', cls: '', size: '--font-size-medium', lineHeight: '--line-height-body' },
  { key: 'small', cls: 'text-small', size: '--font-size-small', lineHeight: '--line-height-body' },
];

/** Icons of the design system page, by role (in the order of the page) */
const ICON_GROUPS: { id: string; icons: IconName[] }[] = [
  {
    id: 'navigation',
    icons: [
      'back',
      'forward',
      'chevron-down',
      'chevron-right',
      'menu',
      'more',
      'left-panel-close',
      'left-panel-open',
      'right-panel-close',
    ],
  },
  {
    id: 'actions',
    icons: [
      'plus-circle',
      'note',
      'edit',
      'delete',
      'close',
      'undo',
      'redo',
      'search',
      'sort',
      'send',
      'pdf',
      'upload',
      'archive',
      'unarchive',
      'hide',
      'show',
      'mark-read',
      'check',
      'history',
      'mic',
      'drag',
      'damage-bump',
      'damage-impact',
      'damage-scratch',
    ],
  },
  {
    id: 'objects',
    icons: [
      'tool',
      'invoice',
      'person',
      'cart',
      'transcript',
      'registration',
      'calendar',
      'settings',
      'language',
      'voice',
      'warning',
      'grid',
      'grid-off',
      'car',
      'motorcycle',
      'lift',
    ],
  },
];


/**
 * Design system (only reachable by its URL, /design-system): every token and the shared
 * components, in their states, with their use. The tokens are changed in _tokens.scss; the rules
 * are in DESIGN.md.
 */
@Component({
  selector: 'app-design-system-page',
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    Icon,
    VehicleLogo,
    Combobox,
    Clearable,
    HideableField,
    TranscriptChangeCard,
    Select,
    TaskLine,
  ],
  templateUrl: './design-system-page.html',
  styleUrl: './design-system-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignSystemPage {
  protected readonly ds = inject(DesignTokensService);
  // Real data for the transcript changes (a worksheet and one of its lines)
  private readonly worksheets = inject(WorksheetStore);
  private readonly settings = inject(WorksheetSettingsStore);

  private readonly tokens = this.ds.tokens;
  /** Icons by role; an icon not classified yet is shown in "Others" */
  protected readonly iconGroups = [
    ...ICON_GROUPS,
    { id: 'other', icons: ICON_NAMES.filter((n) => !ICON_GROUPS.some((g) => g.icons.includes(n))) },
  ].filter((group) => group.icons.length > 0);

  /**
   * Buttons shown in each state (`is-hover` gives the hover look without the pointer).
   * `key`: text of the button (and name of the row, unless `row` is set); `lead`: small icon
   * before the text; `withIcon`: same button as the row above, shown with its icon ("+ icon"
   * row); `icon`: button with only an icon, at the size of the icon rule (medium, large in a
   * main icon button).
   */
  protected readonly buttonStates = ['normal', 'hover', 'disabled'] as const;
  protected readonly buttonVariants: {
    key: string;
    row?: string;
    cls: string;
    lead?: IconName;
    withIcon?: boolean;
    icon?: IconName;
    iconSize?: IconSize;
  }[] = [
    { key: 'primary', cls: 'button button--primary' },
    { key: 'primary', cls: 'button button--primary', lead: 'send', withIcon: true },
    { key: 'secondary', cls: 'button' },
    { key: 'secondary', cls: 'button', lead: 'pdf', withIcon: true },
    // Red only to confirm a deletion (a delete button is grey: secondary, or a grey icon)
    { key: 'danger', row: 'deleteConfirm', cls: 'button button--danger' },
    // Adds an item: a worksheet, a client, a vehicle, a field, an option, a rule, a line (the + between
    // two lines of the settings is the only other way to add)
    { key: 'outlined', cls: 'button button--outlined', lead: 'plus-circle' },
    // Validate (vocal notes) and Load more only, always with an icon
    { key: 'subtle', cls: 'button-subtle', lead: 'mark-read' },
    { key: 'icon', cls: 'icon-button', icon: 'note', iconSize: 'medium' },
    // The main action of a place, alone (open the invoice of a worksheet)
    { key: 'iconPrimary', cls: 'icon-button icon-button--primary', icon: 'invoice', iconSize: 'large' },
    // Next to a search (sort, date), in the header (history, undo / redo), and to delete
    { key: 'iconSecondary', cls: 'icon-button icon-button--secondary', icon: 'sort', iconSize: 'medium' },
    // One cell, inside a line (note / delete, menu of a vehicle, rollback)
    { key: 'iconInline', cls: 'icon-button icon-button--inline', icon: 'delete', iconSize: 'medium' },
    // Inside a field (clear, arrow of a list, hide / delete)
    { key: 'fieldButton', cls: 'field-button', icon: 'close', iconSize: 'small' },
  ];
  protected readonly speakStates = ['normal', 'hover', 'listening'] as const;
  protected readonly vehicleStates = ['shown', 'hidden', 'hover'] as const;
  protected readonly rowStates = ['normal', 'hover'] as const;
  protected readonly sideCardStates = ['normal', 'hover', 'selected'] as const;
  protected readonly iconSizes = ['small', 'medium', 'large', 'xlarge'] as const;

  /** Lines of a worksheet in their three states (the real TaskLine, not editable here) */
  protected readonly lineSamples: { line: TemplateLine; state: LineState }[] = [
    { line: { id: 'ds-todo', titleKey: 'designSystem.samples.lineTodo' }, state: emptyLineState() },
    {
      line: { id: 'ds-planned', titleKey: 'designSystem.samples.linePlanned' },
      state: { ...emptyLineState(), planned: true },
    },
    {
      line: { id: 'ds-done', titleKey: 'designSystem.samples.lineDone' },
      state: { ...emptyLineState(), planned: true, done: true },
    },
  ];
  protected readonly linesOpen = signal(true);

  protected readonly linkScenes = LINK_SCENES;
  private readonly links = inject(FluidLinkService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly menuSample = viewChild<ElementRef<HTMLElement>>('menuSample');

  /** Samples of the controls: they work, but change nothing in the app */
  protected readonly segmentedValue = signal<'car' | 'motorcycle'>('car');
  protected readonly comboValue = signal('');
  /** A choice among a fixed list, as the hourly rate of a client */
  protected readonly selectValue = signal('loyalty');
  protected readonly selectOptions = [
    { value: 'standard', labelKey: 'invoice.rates.standard', suffix: ' (110.-/h)' },
    { value: 'loyalty', labelKey: 'invoice.rates.loyalty', suffix: ' (100.-/h)' },
  ];
  protected readonly comboOptions = ['Fabrice Favre', 'Matthieu Berclaz', 'Patrice Petit'];
  /** The client of the sample who pays cash (yellow dot) */
  protected readonly comboCash = 'Matthieu Berclaz';
  protected readonly noteHidden = signal(false);
  protected readonly noteText = signal('Sans les bougies');

  /** Two changes of an answer, on the first worksheet: a value, and a line planned → done */
  protected readonly changeSamples = computed<TranscriptChange[]>(() => {
    const worksheet = this.worksheets.worksheets()[0];
    const lineKey = this.settings.allSections()[0]?.lines.find((line) => line.titleKey)?.titleKey;
    if (!worksheet || !lineKey) return [];
    const target = { type: 'worksheet' as const, id: worksheet.id };
    return [
      { target, area: '', labelKey: 'worksheet.kilometers', before: "61'000", after: "61'240" },
      { target, area: '', labelKey: lineKey, before: '', after: '', statusBefore: 'planned', statusAfter: 'done' },
    ];
  });

  constructor() {
    this.worksheets.load();
    this.settings.load();

    afterNextRender(() => {
      this.placeMenuTab();
      this.joinLinkScenes();
    });
    // The current page under its pill again when the names change size (language, fonts loaded)
    const resize = new ResizeObserver(() => this.placeMenuTab());
    afterNextRender(() => {
      const menu = this.menuSample()?.nativeElement;
      if (menu) resize.observe(menu);
    });
    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
      for (const scene of LINK_SCENES) this.links.disconnect(`ds-link-${scene}`, { now: true });
    });
  }

  /** The white tab of the menu under its first pill, as MainNav.placeCurrent does */
  private placeMenuTab(): void {
    const menu = this.menuSample()?.nativeElement;
    const pill = menu?.querySelector<HTMLElement>(':scope > .pill');
    const tab = menu?.querySelector<HTMLElement>('.pills__current');
    if (!pill || !tab) return;
    tab.style.setProperty('--current-left', `${pill.offsetLeft}px`);
    tab.style.setProperty('--current-right', `${pill.offsetLeft + pill.offsetWidth}px`);
  }

  /** Each scene of the grey links joined as in the app, drawn in its own layer */
  private joinLinkScenes(): void {
    const options: Record<LinkScene, LinkOptions> = {
      edge: {},
      band: {},
      bend: { bend: true },
      elbow: { elbow: true },
      transient: { bend: true },
    };
    for (const scene of LINK_SCENES) {
      const area = this.host.querySelector<HTMLElement>(`.link-scene__area[data-scene="${scene}"]`);
      const start = area?.querySelector<HTMLElement>('.link-scene__start');
      const end = area?.querySelector<HTMLElement>('.link-scene__end');
      const layer = area?.querySelector<SVGSVGElement>('.fluid-link-layer');
      if (!start || !end || !layer) continue;
      // The selected card: over its grey line (no light seam); the element of a change: not
      const left: LinkEnd = scene === 'transient' ? { element: start } : { element: start, overlap: 1 };
      this.links.connect(`ds-link-${scene}`, left, { element: end }, { ...options[scene], follow: true, layer });
    }
  }

  /** Colors: one family per status (text, background, border) */
  protected readonly statusFamilies = STATUS_FAMILIES.map((id) => ({
    id,
    tokens: this.tokens.filter((t) => t.name.startsWith(`--color-${id}`)),
  }));
  /** Text / icon colours, shown on the background and on a surface */
  protected readonly inks = this.tokens.filter((t) => t.name.startsWith('--color-on-background'));

  protected readonly fonts = this.tokens.filter((t) => /^--font-(body|heading)$/.test(t.name));
  /** Text styles of the app: sample class and the tokens it is made of */
  protected readonly textStyles = TEXT_STYLES;
  protected readonly spaces = this.byGroup('spacing');
  protected readonly radii = this.byGroup('radius');
  /** Strokes, opacity, shadows, backdrop, motion: each kind has its own sample */
  protected readonly effects = this.byGroup('effects').map((token) => ({
    token,
    kind: token.name.split('-')[2] as 'stroke' | 'opacity' | 'shadow' | 'overlay',
  }));

  /** Translation key of "when is this token used" (designSystem.usage, by name without "--") */
  protected usageKey(name: string): string {
    return 'designSystem.usage.' + name.slice(2);
  }

  /**
   * A mixed colour, readable: `color-mix(in srgb, var(--color-info) 12%, var(--color-surface))`
   * gives "12% --color-info + 88% --color-surface" (any other value is returned as is)
   */
  protected mixFormula(token: DesignToken): string {
    const value = this.ds.value(token);
    const mix =
      /color-mix\(in \w+,\s*var\(--color-([\w-]+)\)\s+([\d.]+)%,\s*var\(--color-([\w-]+)\)\)/.exec(
        value,
      );
    if (!mix) return value;
    const [, first, percent, second] = mix;
    return `${percent}% --color-${first} + ${100 - Number(percent)}% --color-${second}`;
  }

  /** Current value of a token, by name */
  protected valueOf(name: string): string {
    const token = this.tokens.find((t) => t.name === name);
    return token ? this.ds.value(token) : '';
  }

  private byGroup(group: DesignToken['group']): DesignToken[] {
    return this.tokens.filter((t) => t.group === group);
  }
}
