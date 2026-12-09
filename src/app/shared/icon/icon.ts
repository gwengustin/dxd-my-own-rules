import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * App icon names → Google Material Symbols (https://fonts.google.com/icons).
 * To add an icon: add it here AND to the `icon_names` list of the font link in index.html.
 */
const MATERIAL_SYMBOLS = {
  back: 'arrow_back',
  archive: 'archive',
  calendar: 'calendar_today',
  cart: 'shopping_cart',
  car: 'directions_car',
  check: 'check',
  'chevron-down': 'keyboard_arrow_down',
  'chevron-left': 'keyboard_arrow_right',
  'chevron-right': 'keyboard_arrow_right',
  grid: 'grid_on',
  'grid-off': 'grid_off',
  history: 'history',
  more: 'more_vert',
  close: 'close',
  delete: 'delete',
  edit: 'edit',
  'mark-read': 'mark_chat_read',
  'damage-bump': 'circle',
  'damage-impact': 'close',
  'damage-scratch': 'pen_size_2',
  note: 'maps_ugc',
  pdf: 'picture_as_pdf',
  person: 'person',
  registration: 'two_pager',
  invoice: 'receipt_long',
  redo: 'redo',
  forward: 'arrow_forward',
  hide: 'visibility_off',
  show: 'visibility',
  undo: 'undo',
  unarchive: 'unarchive',
  // Side panels: the menu icon with its arrow, which points where the panel goes (the left one
  // closes to the left…): mirrored when it points to the right (FLIPPED). A collapsed panel on the
  // right shows its own icon and name instead
  'left-panel-close': 'menu_open',
  'left-panel-open': 'menu_open',
  language: 'language',
  lift: 'car_repair',
  menu: 'menu',
  mic: 'mic',
  voice: 'record_voice_over',
  plus: 'add',
  'plus-circle': 'add_circle',
  'right-panel-close': 'menu_open',
  search: 'search',
  send: 'send',
  settings: 'settings',
  sort: 'sort',
  store: 'storefront',
  tool: 'build',
  transcript: 'speech_to_text_2',
  upload: 'add_photo_alternate',
  motorcycle: 'two_wheeler',
  warning: 'warning',
} as const;

export type IconName = keyof typeof MATERIAL_SYMBOLS;

/** Drawn mirrored (left / right): Material Symbols has no glyph for them */
const FLIPPED: ReadonlySet<IconName> = new Set<IconName>(['chevron-left', 'left-panel-open', 'right-panel-close']);

/** Every icon of the app (design system page) */
export const ICON_NAMES = Object.keys(MATERIAL_SYMBOLS) as IconName[];
export type IconSize = 'small' | 'medium' | 'large' | 'xlarge';

/** Google Material Symbols icon; takes the current text color and the size tokens. */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '{{ symbol() }}',
  host: {
    class: 'material-symbols-outlined',
    'aria-hidden': 'true',
    translate: 'no',
    '[style.--icon-size]': 'sizeVar()',
    '[style.transform]': 'flipped() ? "scaleX(-1)" : null',
  },
  styles: `
    // Material Symbols keep ~1/6 of empty margin around each glyph: the glyph is
    // drawn 20% bigger so it fills the space like the Figma icons, and the negative
    // margin keeps the space taken in the layout equal to --icon-size (centered).
    :host {
      --glyph-size: calc(var(--icon-size) * 1.2);
      display: inline-block;
      flex: none;
      width: var(--glyph-size);
      height: var(--glyph-size);
      margin: calc((var(--icon-size) - var(--glyph-size)) / 2);
      font-size: var(--glyph-size);
      line-height: var(--line-height-single);
      text-align: center;
      user-select: none;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input<IconSize>('medium');

  protected readonly symbol = computed(() => MATERIAL_SYMBOLS[this.name()]);
  protected readonly flipped = computed(() => FLIPPED.has(this.name()));
  protected readonly sizeVar = computed(() => `var(--icon-size-${this.size()})`);
}
