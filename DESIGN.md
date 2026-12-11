# Design rules

The rules of the app's visual language. The **design system page** (`/design-system`) shows the
tokens and every shared component in its states; this file says **when** to use what. When a rule
changes, change it here, on the design system page (its texts: `designSystem` in
`public/i18n/*.json`) and in the code together.

Sources: tokens in `src/styles/_tokens.scss`, shared styles in `src/styles.scss` and
`src/styles/_*.scss`.

## Grid and shapes

- Everything sits on a grid of square cells (`--cell-size`, 32px wanted, 28px on phones, fitted so
  the window is a whole number of cells). Sizes and positions are whole cells; widths are rounded up
  with `appSnap` (SnapToGrid).
- The grid can be drawn behind the app to see what is off it: its button is on the design system
  page only (in its head); shown, it stays on every page until hidden there (remembered).
- A control is two cells high (`--control-height`); a field inside a row, one cell
  (`--control-height-inline`).
- The column of a page (worksheet, client, invoice) is placed by one mixin (`page-column`): at most
  28 cells, in whole cells, centred with whole cells on its left. It starts at the same place on
  every page; its grey band (worksheet, client) goes in the space on its left, and so do the hours
  beside an invoice, when that space is seven cells at least (else above it).
- A page without a side panel (settings, design system) is wider: its column is at most 47 cells
  (`--page-wide-max-width`: twelve units of four cells, less the cell between two), still in
  whole cells with whole cells on its left.
- Everything is a pill: rounded by one cell (`--radius-200`). Only small marks inside a control are
  square (`--radius-100`), only real circles are `--radius-circle`.
- Pills that touch share one line (`shared-border` mixin): fields of a form, lines of a worksheet,
  rows, side panel cards. A pill that touches nothing and frames its content (the invoice, its
  hours, the line editor, a rule, a change card) is a frame (`frame` mixin): white, a grey border
  of its own.
- No raw values: colours, spaces, radii, fonts, strokes and timings come from tokens. The only
  exceptions are the scrollbar arrows (a data URI cannot use a variable).

## Colours

- Neutrals are named by their shade, from the lightest: `--color-white`, `--color-grey-lighter`,
  `--color-grey-light`, `--color-grey`, `--color-grey-dark`, `--color-black`. One name per colour;
  their roles are below and on the design system page.
- `--color-white`: the background and the elements on it (cards, fields, lines, dialogs); text on
  dark buttons.
- Text and icons: `--color-black`; `--color-grey-dark` for secondary text (dates, counts, hints),
  also the background of the dark pills and buttons (main menu, main actions); `--color-grey` for
  placeholders and the borders of fields and lines.
- `--color-grey-light`: the background under a group of pills, title tabs, grey buttons and chips, the
  **selected item** and the **grey link** joining it. `--color-grey-lighter`: read-only fields.
  Their hover: see States. A field never takes a grey background to be noticed: grey says read-only.
- Status colours say whose turn it is: yellow the garage acts (planned, to bill, the button to
  speak while listening), red a problem or overdue, blue waiting for the client, green finished.
- Small marks (chips, count badges, dots, damage marks, the button to speak): solid when the garage
  has to act (to bill, overdue, items to order), light otherwise (awaiting payment, paid), their
  text then in the colour (blue, green: dark enough to be read on their light background).
- A page of the main menu with something for the garage to do shows how many after its name, in a
  solid yellow badge (`problem-badge--to-do`): invoices to bill, items to order. None at zero.
- Large surfaces (lines, change cards, warnings, the bubble of an answer not applied): always
  light, black text and icons: the background alone carries the colour.
- They are named like the neutrals, by their shade: `--color-<colour>-flag` the colour of the
  flag (red: also the border of an answer not applied); `-lighter` 20% of it (backgrounds; 15% for
  green, so its text stays readable on it).

## Typography

- Every title (page, panel, section, dialog, group, group in a dialog) is in the title font:
  `.text-heading` for a page, a panel, a section or a dialog; `.text-subheading` (or
  `.group-title`) for a group, in a dialog too (`.dialog__legend`). Bold body text is never a
  title.
- Bold (`--font-weight-strong`, `.text-strong`) only stresses something inside the content: the
  current choice, the title of a line, a total.
- On paper (the invoice as PDF) the sheet is compact, like a printed invoice: `--line-height-print`,
  lines of a table two pixels apart, its parts one `--space-400` apart. The screen keeps its room.

## States

| State | Look |
| --- | --- |
| Hover | the background one step darker: a neutral takes the next shade (white → `--color-grey-lighter`, grey light → `--color-grey`, grey dark → `--color-black`); a colour is mixed with `--hover-darken` of black (the red buttons) |
| Hover of a box (checkbox, radio) in a line, a row or an item of a dialog | a grey pill one cell high behind the box and its text (`choice.round-hover`), like the round buttons of the line |
| Selected (an item shown or edited elsewhere) | grey (`--color-grey-light`), its line grey too, no outline; joined to where it is shown by a grey link |
| Current choice among a few (segmented control, menu of choices) | dark (segmented) / grey and bold (menu) |
| Current page (main menu) | white tab over the dark menu, its foot joined to the page |
| Keyboard focus | `--stroke-strong` ring; on a pill sharing its line, that line strong instead |
| Field being typed in (focused, by the keyboard or the mouse) | its line `--stroke-strong` (`.is-focus` gives the look in the design system page) |
| Shown from a voice note change | dark strong border (`.is-highlighted`) |
| Disabled (a button or a box that cannot be used) | `--opacity-disabled` |
| Waiting for an answer (voice notes) | grey drops (`app-thinking`, `--color-grey-light`) merging and parting like the grey links; still when motion is reduced |
| Read-only field (a disabled field) | `--color-grey-lighter` background, its value stays readable; never faded |
| Field to fill in (a price still 0 on an invoice) | `--color-yellow-lighter` background (`.input--to-fill`): the garage acts |

`--stroke-strong` is never the selection.

## Buttons: by intent

| Intent | Button |
| --- | --- |
| The main action of a place | Primary (dark): `button button--primary`, or alone as an icon `icon-button icon-button--primary` |
| Other actions, **deleting included** | Secondary (grey): `button`, or a grey round icon `icon-button icon-button--secondary` |
| Confirm a deletion | Red `button--danger`, **only** in the confirmation dialog |
| Add an item (worksheet, client, vehicle, field, option, rule, line) | Outlined `button button--outlined` with `plus-circle` |
| Insert a line between two lines (settings) | the small `+` on the edge between them: the only other way to add |
| Validate (voice notes), Load more, remove an option of a field (settings) | Subtle `button-subtle`, with an icon, or alone as an icon `icon-button`; nothing else |
| An action inside a line | `icon-button icon-button--inline` (one cell) |
| An action inside a field (clear, arrow of a list, hide) | `field-button` |

## Icons

Google Material Symbols (Outlined). One size per use: small inside a field, a chip or a badge
(both icons of the date filter chip); medium in a button, a menu, a link, the chevrons; large alone
in a main (black) icon button; extra large for the picture of an item (vehicle logo, client, the
logo of a supplier's site). The logo of a site keeps its own colours, the only picture that is not
in the text colour: it is how the mechanic recognises the site.

## Side panel cards

A card shows an item on the page, selected while it is shown (grey, joined by a grey link). A card
that opens a website (a supplier on the shopping list) is a link instead: the site opens in a new
tab, the card is never selected and has no grey link; the logo of the site in front, its address
under the name. Its actions (edit, delete) are in a "⋮" menu of one cell at its end, like the menu
of a vehicle row (`.side-card-item`: the button sits beside the link, never inside it).

## Menus

Every menu (`.dropdown-menu`: select, combobox, sort, account, kind of field, choices of a rule)
carries the `appTopLayer` directive: drawn in the browser's top layer, it is never cut by what
scrolls and never grows a scrollbar. It opens under its button, above it when there is no room
below, and follows it while the page scrolls. Nothing has to be aligned for its menus to fit.

Dates are never picked with the browser's picker: a date field is `app-date-input` (the day as
DD.MM.YYYY, the calendar icon on its right), the filter of the voice notes `app-date-filter`; both
open `app-date-picker` under them, a menu holding one month on the grid (a day per cell, Monday
first, six weeks), the chosen day grey and bold like the current choice of a menu, today circled,
the days of the months around in `--color-grey`, the days after the last one allowed disabled.

## Groups and backgrounds

- Lines and rows of a group touch each other on a grey background, one cell in from the edges.
- A group that opens / closes has a grey **title tab** with its round arrow (`.title-tab-toggle`),
  joined to its lines (`fillet.tab-join`: a round inner corner of one cell). A group that does not
  open has a plain title (`.group-title`), no tab.
- Joins between grey shapes are hollow quarter circles of one cell (`fillet` mixins). The grey
  always stays under the borders.

## Grey links

A grey link (FluidLinkService) joins the **selected item** to **where it is shown or edited**.

- **When**: one link per pair of areas, only while both are side by side; none when they are
  stacked or when a panel covers the page. Two frames that go together (the hours of the worksheet
  and the invoice) are joined beside each other, and also stacked (the hours above the invoice on a
  narrow page): a vertical link, the same turned a quarter round. The hours are then a cell
  narrower on each side, so the link rounds into the top of the invoice as into its side.
- **Ends**: the selected item is grey with a grey line (the link goes over it by 1px); the other end
  keeps its border over the grey.
- **What it enters**: an element with a border of its own (invoice, line editor, rule) takes the
  link on its edge, no band needed. A page without a frame (worksheet, client) gets a grey band one
  cell wide on its left, which its fields and lines join, and the link enters the band.
- **Shape**: as high as where both ends face each other, rounding into their edges (quarter circles
  of one cell where an end goes on above or under it).
- **Not facing** (the selected item lower than the end of the other one): into a framed element,
  an S through the space between the two columns, into its side (columns close together: the
  part going down against the column of the item, its inside along the round corner of the pill
  under the item, never a pinch between two curves); into a band, across under the
  band, then up into its end (the band seems to go on down to the item). An S goes across each
  end along its height (a line and a change card); an end more than twice as high as the other
  one is entered by a part as thin as the one going down, on the side of the other end (the top
  of an invoice taller than the window), like the elbow rising into a band: never a grey block as
  high as the whole element.
- **Over or under**: it passes under what is between its ends (fields, titles: cut out), but over
  the actions of a page (its buttons: grey like the link, they would no longer show as buttons) and
  the damage diagram with its legend, a picture it would otherwise cut in two (`data-link-over`).
- **Motion**: grows from both ends, pinches to break, goes with a panel that closes: first the link
  goes into the card (drawn in the panel from then on, never left alone over the page) while the
  band of the page goes away to the right, into the page; then the panel goes back into its button,
  keeping its place; once it is gone the page takes the room left in one go and slides there (never
  wider, squeezed or cut while the panel is still there). What joins the band (fields, tabs, lines)
  stays joined until the panel is gone.
- **Drawing**: in a layer that moves with the selected item (`LinkOptions.layer`) when the item
  scrolls with the page, so the link never trails behind; else in the layer over the page
  (FluidLinks).

| Where | Selected item | Joined to |
| --- | --- | --- |
| Worksheets, clients | card of the side panel | the grey band on the left of the page (no frame) |
| Invoices | card of the side panel | the invoice (framed: its edge) |
| Invoices, while billing | the hours of the worksheet (framed, not selected) | the invoice: beside it, or under it (vertical) |
| Settings: lines | line of the preview | its editor (framed), which stays in view while the preview scrolls |
| Settings: rules | card of the rule (the list stays in view) | the rule (framed) |

**Change card** (an answer of the voice notes): the old value struck through → the new one; when
something is only added (a value where there was none, lines added to a text), `+` and only what
was added, nothing struck through and no "empty"; a line planned or done from nothing, only its
status with its check (no `+`).

**Voice note change** (a family of its own, not a selection): the change card and the element it
changed, which gets a dark strong border; the link goes in an S and breaks at the next click, or
as soon as one of them moves.

## Adding or changing a component

1. Use the tokens and the shared classes; a new pattern goes into the shared styles, not into a
   page.
2. Show it on the design system page, in its states, with its use (`designSystem.samples.*Usage`,
   in English and French): where it is used and the rule that is not obvious from the sample, in
   one or two short sentences. Show the real component, not a copy of its styles.
3. Add or update its rule here.
