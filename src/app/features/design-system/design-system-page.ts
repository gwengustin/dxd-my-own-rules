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
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DesignToken, DesignTokensService } from '../../core/services/design-tokens.service';
import { GridService } from '../../core/services/grid.service';
import { ICON_NAMES, Icon, IconName, IconSize } from '../../shared/icon/icon';
import { VehicleLogo } from '../../shared/vehicle-logo/vehicle-logo';
import { SiteLogo } from '../../shared/site-logo/site-logo';
import { VehicleRow } from '../../shared/vehicle-row/vehicle-row';
import { AutoGrow } from '../../shared/auto-grow/auto-grow';
import { Combobox } from '../../shared/combobox/combobox';
import { Clearable } from '../../shared/clearable/clearable';
import { HideableField } from '../invoice/hideable-field/hideable-field';
import { TranscriptChangeCard } from '../../layout/transcript-change/transcript-change';
import { Thinking } from '../../shared/thinking/thinking';
import { DatePicker } from '../../shared/date-picker/date-picker';
import { DateInput } from '../../shared/date-input/date-input';
import { SnapToGrid } from '../../shared/snap-to-grid/snap-to-grid';
import { TranscriptChange } from '../../core/models/transcript.model';
import { WorksheetStore } from '../../core/services/worksheet.store';
import { WorksheetSettingsStore } from '../../core/services/worksheet-settings.store';
import { Select } from '../../shared/select/select';
import { TaskLine } from '../worksheet/task-line/task-line';
import { ListeningGrid } from '../../layout/listening-grid/listening-grid';
import { emptyLineState, LineState } from '../../core/models/worksheet.model';
import { TemplateLine } from '../../core/models/worksheet-template.model';
import {
  FluidLinkService,
  LinkBox,
  LinkEnd,
  LinkOptions,
} from '../../core/services/fluid-link.service';

/**
 * The grey links shown (FluidLinkService): into the band of a page without a frame, the same with
 * the card lower (up into the end of the band), into a framed element
 */
const LINK_SCENES = ['band', 'elbow', 'edge'] as const;
type LinkScene = (typeof LINK_SCENES)[number];

/** Text styles, in two columns: the titles (title font), the rest (body font) */
const TYPE_COLUMNS = [
  {
    font: '--font-heading',
    styles: [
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
    ],
  },
  {
    font: '--font-body',
    styles: [
      { key: 'body', cls: '', size: '--font-size-medium', lineHeight: '--line-height-body' },
      {
        key: 'small',
        cls: 'text-small',
        size: '--font-size-small',
        lineHeight: '--line-height-body',
      },
    ],
  },
];

/**
 * The palette: the neutrals, then one row per status colour (red, yellow / green, blue, two by
 * two), its shades from the lightest; one colour per swatch, with every token that is that colour
 * (a flag is also the solid fill or the text of its status). `inks`: a colour used as a ground
 * shows "Aa" in each text colour put on it (light green and blue: black on the lines, the
 * colour on the chips)
 */
const PALETTE: { id: string; tokens: string[]; inks?: string[] }[][] = [
  [
    { id: 'white', tokens: ['--color-white'], inks: ['var(--color-black)'] },
    { id: 'greyLighter', tokens: ['--color-grey-lighter'], inks: ['var(--color-black)'] },
    { id: 'greyLight', tokens: ['--color-grey-light'], inks: ['var(--color-black)'] },
    { id: 'grey', tokens: ['--color-grey'] },
    { id: 'greyDark', tokens: ['--color-grey-dark'], inks: ['var(--color-white)'] },
    { id: 'black', tokens: ['--color-black'], inks: ['var(--color-white)'] },
  ],
  [
    { id: 'redLighter', tokens: ['--color-red-lighter'], inks: ['var(--color-black)'] },
    { id: 'red', tokens: ['--color-red-flag'], inks: ['var(--color-white)'] },
  ],
  [
    { id: 'yellowLighter', tokens: ['--color-yellow-lighter'], inks: ['var(--color-black)'] },
    { id: 'yellow', tokens: ['--color-yellow-flag'], inks: ['var(--color-black)'] },
  ],
  [
    {
      id: 'greenLighter',
      tokens: ['--color-green-lighter'],
      inks: ['var(--color-black)', 'var(--color-green-flag)'],
    },
    { id: 'green', tokens: ['--color-green-flag'] },
  ],
  [
    {
      id: 'blueLighter',
      tokens: ['--color-blue-lighter'],
      inks: ['var(--color-black)', 'var(--color-blue-flag)'],
    },
    { id: 'blue', tokens: ['--color-blue-flag'] },
  ],
];

/** The hover of a colour (the red buttons): mixed with --hover-darken of black */
const RED_HOVER =
  'color-mix(in srgb, var(--color-red-flag), var(--color-black) var(--hover-darken))';

/** The effects: what they do to a ground (no text on it), the token they use */
const EFFECTS: { id: string; tokens: string[]; sample: Record<string, string> }[] = [
  {
    // The red button, then its hover
    id: 'hover',
    tokens: ['--hover-darken'],
    sample: {
      background: `linear-gradient(to right, var(--color-red-flag) 50%, ${RED_HOVER} 50%)`,
      'border-color': 'transparent',
    },
  },
  {
    id: 'disabled',
    tokens: ['--opacity-disabled'],
    sample: {
      background: 'var(--color-grey-dark)',
      'border-color': 'var(--color-grey-dark)',
      opacity: 'var(--opacity-disabled)',
    },
  },
  {
    id: 'backdrop',
    tokens: ['--overlay-backdrop'],
    sample: { background: 'var(--overlay-backdrop)', 'border-color': 'transparent' },
  },
];

/** Icons of the design system page, by role (in the order of the page) */
const ICON_GROUPS: { id: string; icons: IconName[] }[] = [
  {
    id: 'navigation',
    icons: [
      'back',
      'forward',
      'chevron-down',
      'chevron-left',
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
      'plus',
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
      'store',
      'transcript',
      'registration',
      'calendar',
      'settings',
      'language',
      'voice',
      'warning',
      'car',
      'motorcycle',
      'lift',
    ],
  },
];

/** Icons of the tool of this page only (the button of the grid): not part of the visual language */
const DEV_ICONS: IconName[] = ['grid', 'grid-off'];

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
    SiteLogo,
    Combobox,
    Clearable,
    HideableField,
    TranscriptChangeCard,
    Thinking,
    DatePicker,
    DateInput,
    SnapToGrid,
    Select,
    TaskLine,
    ListeningGrid,
    VehicleRow,
    AutoGrow,
  ],
  templateUrl: './design-system-page.html',
  styleUrl: './design-system-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesignSystemPage {
  protected readonly ds = inject(DesignTokensService);
  /** The grid of the layout behind the app: its button is on this page only */
  protected readonly grid = inject(GridService);
  private readonly translate = inject(TranslateService);
  // Real data for the transcript changes (a worksheet and one of its lines)
  private readonly worksheets = inject(WorksheetStore);
  private readonly settings = inject(WorksheetSettingsStore);

  private readonly tokens = this.ds.tokens;
  /** Icons by role; an icon not classified yet is shown in "Others" */
  protected readonly iconGroups = [
    ...ICON_GROUPS,
    {
      id: 'other',
      icons: ICON_NAMES.filter(
        (n) => !DEV_ICONS.includes(n) && !ICON_GROUPS.some((g) => g.icons.includes(n)),
      ),
    },
  ].filter((group) => group.icons.length > 0);

  /**
   * Buttons shown in each state (`is-hover` gives the hover look without the pointer).
   * `key`: text of the button (and name of the row, unless `row` is set); `lead`: icon before the
   * text (optional on these buttons: shown once); `icon`: button with only an icon, at the size of
   * the icon rule (medium, large in a main icon button).
   */
  protected readonly buttonStates = ['normal', 'hover', 'disabled'] as const;
  protected readonly buttonVariants: {
    key: string;
    row?: string;
    cls: string;
    lead?: IconName;
    icon?: IconName;
    iconSize?: IconSize;
  }[] = [
    { key: 'primary', cls: 'button button--primary', lead: 'send' },
    { key: 'secondary', cls: 'button', lead: 'pdf' },
    // Red only to confirm a deletion (a delete button is grey: secondary, or a grey icon)
    { key: 'danger', row: 'deleteConfirm', cls: 'button button--danger' },
    // Adds an item: a worksheet, a client, a vehicle, a field, an option, a rule, a line (the + between
    // two lines of the settings is the only other way to add)
    { key: 'outlined', cls: 'button button--outlined', lead: 'plus-circle' },
    // Validate (voice notes) and Load more only, always with an icon
    { key: 'subtle', cls: 'button-subtle', lead: 'mark-read' },
    // The main action of a place, alone (open the invoice of a worksheet)
    {
      key: 'iconPrimary',
      cls: 'icon-button icon-button--primary',
      icon: 'invoice',
      iconSize: 'large',
    },
    // Next to a search (sort, date) or a field, in the header (history, undo / redo), and to delete
    {
      key: 'iconSecondary',
      cls: 'icon-button icon-button--secondary',
      icon: 'sort',
      iconSize: 'medium',
    },
    // One cell, inside a line (note / delete, menu of a vehicle, rollback)
    {
      key: 'iconInline',
      cls: 'icon-button icon-button--inline',
      icon: 'delete',
      iconSize: 'medium',
    },
  ];
  /** The button to speak, then listening: the liquid around it, still */
  protected readonly speakStates = ['normal', 'listening'] as const;
  protected readonly vehicleStates = ['shown', 'hidden', 'hover'] as const;
  protected readonly sampleVehicle = {
    name: 'Triumph Street Triple RS',
    plate: 'VD 5841',
    kind: 'motorcycle',
  } as const;
  protected readonly rowStates = ['normal', 'hover'] as const;
  protected readonly sideCardStates = ['normal', 'hover', 'selected'] as const;
  /** The pills of the menu sample, in order: the current page, a page on hover, a page */
  protected readonly menuStates = ['selected', 'hover', 'normal'] as const;
  /** The day chosen in the date picker sample (shown in its field), and in the date field */
  protected readonly pickedDate = signal('2026-12-15');
  protected readonly fieldDate = signal('');
  /** Where each pill of the menu sample starts: its state named above it */
  protected readonly menuStateLeft = signal<number[]>([]);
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
      {
        target,
        area: '',
        labelKey: lineKey,
        before: '',
        after: '',
        statusBefore: 'planned',
        statusAfter: 'done',
      },
      // Only something added: + what was added
      {
        target,
        area: 'date',
        labelKey: 'transcript.newWorksheet',
        before: '',
        after: '11.12.2026',
      },
    ];
  });

  constructor() {
    this.worksheets.load();
    this.settings.load();

    // The scenes of the grey links joined again when their elements are rendered again (the old
    // ones gone from the page, their links went with them). Not for the links drawn in their layers
    const rendered = new MutationObserver((records) => {
      if (records.some((record) => !(record.target as Element).closest?.('.fluid-link-layer')))
        this.joinLinkScenes();
    });
    afterNextRender(() => {
      this.placeMenuTab();
      this.joinLinkScenes();
      rendered.observe(this.host, { subtree: true, childList: true });
    });
    // The current page under its pill again when the names change size (language, fonts loaded)
    const resize = new ResizeObserver(() => this.placeMenuTab());
    afterNextRender(() => {
      const menu = this.menuSample()?.nativeElement;
      if (menu) resize.observe(menu);
    });
    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
      rendered.disconnect();
      for (const scene of LINK_SCENES) this.links.disconnect(`ds-link-${scene}`, { now: true });
    });
  }

  /** The white tab of the menu under its first pill, as MainNav.placeCurrent does; the names of
   * the states above the pills */
  private placeMenuTab(): void {
    const menu = this.menuSample()?.nativeElement;
    const pills = [...(menu?.querySelectorAll<HTMLElement>(':scope > .pill') ?? [])];
    this.menuStateLeft.set(pills.map((each) => each.offsetLeft));
    const pill = pills[0];
    const tab = menu?.querySelector<HTMLElement>('.pills__current');
    if (!pill || !tab) return;
    tab.style.setProperty('--current-left', `${pill.offsetLeft}px`);
    tab.style.setProperty('--current-right', `${pill.offsetLeft + pill.offsetWidth}px`);
  }

  /** The elements each scene was joined to (joined again only when they change) */
  private readonly joinedScenes = new Map<LinkScene, HTMLElement[]>();

  /** Each scene of the grey links joined as in the app, drawn in its own layer */
  private joinLinkScenes(): void {
    const options: Record<LinkScene, LinkOptions> = {
      band: {},
      elbow: { elbow: true },
      edge: {},
    };
    for (const scene of LINK_SCENES) {
      const area = this.host.querySelector<HTMLElement>(`.link-scene__area[data-scene="${scene}"]`);
      const start = area?.querySelector<HTMLElement>('.link-scene__start');
      const end = area?.querySelector<HTMLElement>('.link-scene__end');
      const layer = area?.querySelector<SVGSVGElement>('.fluid-link-layer');
      if (!start || !end || !layer) continue;
      const joined = this.joinedScenes.get(scene);
      if (joined?.[0] === start && joined[1] === end) continue;
      this.joinedScenes.set(scene, [start, end]);
      // The selected card: over its grey line (no light seam)
      const left: LinkEnd = { element: start, overlap: 1 };
      // A band: grey like the link, its shape given (as the band of the worksheet), so the link
      // goes over its round corners instead of around them; a framed element: cut out of the link
      const right: LinkEnd = end.classList.contains('link-scene__band')
        ? { element: end, box: () => bandBox(end) }
        : { element: end };
      this.links.connect(`ds-link-${scene}`, left, right, {
        ...options[scene],
        follow: true,
        layer,
      });
    }
  }

  /** The palette (one row per colour), then the effects */
  protected readonly palette = PALETTE.map((row) =>
    row.map((colour) => ({ ...colour, tokens: this.byName(colour.tokens) })),
  );
  protected readonly effects = EFFECTS.map((effect) => ({
    ...effect,
    tokens: this.byName(effect.tokens),
  }));

  /** Text styles in two columns, each under its font */
  protected readonly typeColumns = TYPE_COLUMNS.map((column) => ({
    ...column,
    token: this.tokens.find((t) => t.name === column.font),
  }));
  protected readonly spaces = this.byGroup('spacing');
  /** Strokes first, then the radii */
  protected readonly strokes = this.tokens.filter((t) => t.name.startsWith('--stroke-'));
  protected readonly radii = this.byGroup('radius');

  /** Translation key of "when is this token used" (designSystem.usage, by name without "--") */
  protected usageKey(name: string): string {
    return 'designSystem.usage.' + name.slice(2);
  }

  /**
   * Value of a token, readable: a mixed colour `color-mix(in srgb, var(--color-blue-flag) 20%,
   * var(--color-white))` gives "= 20% --color-blue-flag + 80% --color-white"; one cell of the grid
   * gives "1 cell (32px)"; another token gives "= --color-black #000000"; any other value is
   * returned as is
   */
  protected readable(token: DesignToken): string {
    const value = this.ds.value(token);
    const mix =
      /^color-mix\(\s*in \w+,\s*var\((--[\w-]+)\)\s+([\d.]+)%,\s*var\((--[\w-]+)\)\s*\)$/.exec(
        value,
      );
    if (mix) {
      const [, first, percent, second] = mix;
      return `= ${percent}% ${first} + ${100 - Number(percent)}% ${second}`;
    }
    const alias = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value)?.[1];
    if (alias === '--cell-size') {
      const px = Math.round(
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue(alias)),
      );
      return this.translate.instant('designSystem.oneCell', {
        px: Number.isFinite(px) ? `${px}px` : '',
      });
    }
    if (alias) return `= ${alias} ${this.valueOf(alias)}`;
    return value;
  }

  /** The square of a token in the list of a colour group: its colour, or what the effect does */
  protected chipStyle(token: DesignToken): Record<string, string> {
    if (token.name === '--opacity-disabled') {
      return { background: 'var(--color-black)', opacity: `var(${token.name})` };
    }
    if (token.name === '--hover-darken') {
      return {
        background: `color-mix(in srgb, var(--color-white), var(--color-black) var(${token.name}))`,
      };
    }
    return { background: `var(${token.name})` };
  }

  /** Tokens by name, in the order given */
  private byName(names: string[]): DesignToken[] {
    return names.flatMap((name) => this.tokens.filter((t) => t.name === name));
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

/** The band of a scene: its box, its left corners round (one cell), as bandBox of WorksheetPage */
function bandBox(band: HTMLElement): LinkBox {
  const rect = band.getBoundingClientRect();
  const cell = parseFloat(getComputedStyle(band).getPropertyValue('--cell-size'));
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    radii: [cell, 0, 0, cell],
  };
}
