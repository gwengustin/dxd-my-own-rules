# Greasy Notes

Prototype of a tool for an independent mechanic who works alone: what he says while he works fills
his worksheets, his invoices and his shopping list, so nothing is forgotten and invoices go out
sooner.

Online prototype: https://gwengustin.github.io/dxd-my-own-rules/

## Context

Project of the [ECAL](https://ecal.ch) (École cantonale d'art de Lausanne), **Master Digital
Experience Design**, semester 3, course **My Own Rules**. The brief, *Building Tools*: design a
digital tool that helps a precise type of user do a complex or specialized task, with a process of
one's own, backed by evidence.

## Framing

The tool is framed for the **independent mechanic working alone**: a month and a half of invoicing
backlog, defects forgotten after a walk around the car, hands busy or dirty, a weak network. The
garage software on the market is made for garages with several mechanics.

Goal: **avoid forgetting work and speed up invoicing**, by speaking instead of typing.

## Methodology

1. **Understand**: an observation internship in an independent garage, a benchmark of garage
   software.
2. **Plan**: user stories prioritized with MoSCoW, reworked after each test (see the backlog).
3. **Prototype in code**: the real flows (worksheet → invoice) with mock data, so that the mechanic
   can try them.
4. **Test**:
   - V0.1, a former mechanic now developer and two designers: back and save buttons, reopening a
     worksheet, the state of the invoices.
   - V0.2, the independent mechanic in his workshop. Went well: the voice notes, a pre-filled but
     flexible worksheet, faster invoicing. Went wrong: the open worksheets not understood, the
     postpone pop-up skipped, the hours missing on the invoice page.
5. **Analyze**: the feedback sorted into the backlog (fix, UX, feature).
6. **Improve**, with the feedback of the teachers and of people discovering the app:
   - **Side panels**: the vehicles in the workshop as cards, joined to their page by a "fluid link"
     (US 29).
   - **Voice notes panel**: each change leads to its element; when not sure, the assistant asks
     with two answers to choose.
   - **UI**: a "metaball" look on a grid of cells; color only where it means something (racing
     flags: whose turn it is). Components on the page `/design-system`.

## Backlog

The user stories ("As a user, I want…") and their state at V0.4.

| ID | Type | As a user, I want… | Priority | Status |
| --: | --- | --- | --- | --- |
| 1 | FEAT | to have a digital version of the workshop worksheets, in order to make invoicing easier | Must | Done V0.1 |
| 2 | FEAT | to take notes using voice commands, so that I don't have to wash my hands or walk across the workshop | Must | Backlog |
| 3 | FEAT | to choose when I'm being listened to, in order to protect my privacy | Must | Backlog |
| 4 | FEAT | to access the dated raw data, so that I can track the time spent on a task | Must | Done V0.1 |
| 5 | FEAT | to mark a task as completed or started, along with details, so that I can pick up where I left off more easily after an interruption | Must | Done V0.1 |
| 6 | FEAT | to postpone a task to the next intervention when I wasn't able to finish, so that I don't have to remember it | Must | Done V0.1 |
| 7 | FEAT | to see an overview of what has been done in previous interventions, to help me decide what work needs to be done | Must | Done V0.1 |
| 8 | UX | back and undo buttons in the header, so that I can easily go back to the previous page or undo a mistake | Must | Done V0.2 |
| 9 | FEAT | to reopen an invoiced worksheet, so that I can correct a mistake | Must | Done V0.2 |
| 10 | FEAT | to delete/archive a client, so that I can keep my list clean | Must | Done V0.2 |
| 11 | FEAT | the quantity I enter for a fluid to be carried over to the invoice, so that I don't have to type it again | Must | Done V0.2 |
| 12 | UX | to see the state of each invoice bigger (open, sent, paid), so that I know which ones still have to be sent or paid | Must | Done V0.2 |
| 13 | UX | my changes to be saved automatically, with a save button only in pop-ups, so that I don't have to look for a save button | Must | Done V0.2 |
| 14 | FEAT | to filter the transcript by date, so that I can find what I said on a given day | Must | Done V0.2 |
| 15 | UX | a "Mark as read" button on the messages the assistant could not apply, so that the red counter only shows what I still have to check | Must | Done V0.2 |
| 16 | UX | the preview in the worksheet settings to look exactly like a real worksheet, so that I can see the result of my changes | Must | Done V0.2 |
| 17 | UX | the planning rules in two columns (the list of rules and the selected rule), so that I know which rule I am editing | Must | Done V0.2 |
| 18 | FEAT | to undo a change made by the transcript, so that I can cancel it if the assistant misunderstood me | Must | Done V0.2 |
| 19 | UX | the Delete and Create the invoice buttons not to be next to each other, so that I avoid mistakes | Should | Done V0.2 |
| 20 | UI | the "Other" fields to be aligned with the other lines, so that the worksheet is easy to read | Should | Done V0.2 |
| 21 | UI | enough space between the elements, so that the pages are comfortable to read | Should | Done V0.2 |
| 22 | FEAT | the invoice to be created only when at least one line is done, and to be asked which unfinished items to carry over, so that I don't forget them | Must | Done V0.2 |
| 23 | FEAT | the comments of my worksheet to appear in the invoice and to be able to hide them from the client, so that I choose what the client sees | Must | Done V0.2 |
| 24 | FIX | to undo my actions on all pages, so I don't get annoyed by a misclick | Must | Done V0.3 |
| 25 | FIX | a fluid to which I add a quantity to be marked as planned, to avoid having to click again | Must | Done V0.3 |
| 26 | FIX | to delete a vehicle registration certificate image, so that I can register another one | Must | Done V0.3 |
| 27 | UX | to click the scroll bar easily, so that I don't have to learn a new way of using a trackpad | Must | Done V0.3 |
| 28 | FEAT | to see the hours written on the worksheet when I prepare the invoice, so that I can set the labour time without going back to the worksheet | Must | Done V0.4 |
| 29 | UX | to understand that the cards on the side are the vehicles currently in my workshop, so that I can have an overview of the open work | Should | Done V0.4 |
| 30 | UX | the postpone pop-up not to be skipped when I double-click on "Create the invoice", so that I don't lose the items I didn't do | Should | Done V0.5 |
| 31 | UX | to see the state of the page (loading, failed), so that I know what is happening when the network is weak | Must | Backlog |
| 32 | FEAT | to flag problematic customers (cash payment only), so that I see a warning as soon as I open their worksheet | Must | Done V0.4 |
| 33 | FEAT | to add images to a worksheet, so that I keep job photos with the vehicle instead of on my phone | Must | Backlog |
| 34 | FEAT | to create a price quote from a worksheet, so that I don't have to send a photo of the worksheet | Must | Backlog |
| 35 | FEAT | to see my suppliers (with links) on the shopping list page, so that I can order directly on their website | Could | Done V0.5 |
| 36 | FEAT | a compact invoice PDF, so that most invoices fit on one page | Should | Done V0.5 |
| 37 | FEAT | to export my invoiced amounts to Excel for a chosen period, so that I can do my accounting and see my yearly figures | Must | Backlog |
| 38 | UX | the transcript to understand what I am talking about even when I use a synonym or mechanics' slang, so that my voice notes end up on the right line | Must | Done V0.5 |
| 39 | UX | a grab icon on each line of the worksheet settings, so that I know I can drag the lines to reorder them | Could | Backlog |
| 40 | FEAT | to postpone an item directly from the worksheet, not only from the pop-up, so that I can plan it for the next visit as soon as I know I won't do it | Could | Backlog |

## Getting started

```bash
npm install
npm start          # http://localhost:4200
npm run build      # production build in dist/
```

Every push on `main` is published on GitHub Pages (`.github/workflows/deploy.yml`). Asset URLs
must stay relative (no leading `/`): the site is served from a sub-path.

### Voice notes: the demo and live voice

The **Speak** button of the *Voice notes* panel works in three ways:

| Where | What it does |
| --- | --- |
| `?demo` in the address | **Scripted demo**: each press (or **Page Down** / right arrow on a presentation remote) plays the next step of `public/mock-api/demo-script.json`, read aloud in the language of the app (a `silent` step: what is said written at once, its answer not read aloud; a step with `answers`: a question answered by voice, listened to like any step). After the last step, the demo ends by itself and the button switches to live voice. |
| On this computer (`npm start`, localhost) | **Live voice**: the browser writes down what is said (Chrome or Edge), Claude understands it: it fills in the open worksheets (hours, kilometres, comments, lines planned / done, notes, quantities), creates worksheets and clients, adds to the shopping list, opens a page, or answers the question. Each change can be rolled back. |
| Online (GitHub Pages) | **Prototype message**: it listens for 2 seconds (or until a second press), nothing is written down, then the assistant explains that it is a prototype, in red (nothing was done), to mark as read. |

`?demo` is kept for the tab (reload = the demo starts again from its data); `?demo=off` ends it.
`?demo=end` opens the app as it is at the end of the presentation: every step played at once
(nothing listened to, read aloud or shown; the pollen filter question answered by voice, "The cabin air filter"), then the
demo ends and **Speak** works as above (live voice on this computer, the prototype message online).

**Links** (after `npm start`):

- On the day of the presentation: http://localhost:4200/?demo
- To rehearse before then (the data is dated for 11 December 2026): http://localhost:4200/?demo&date=2026-12-11
  (`?date` is kept for the tab too; `?date=` without a day goes back to the real date)
- The state at the end of the presentation, to try the app from there: http://localhost:4200/?demo=end
  (before 11 December 2026: http://localhost:4200/?demo=end&date=2026-12-11)

**Live voice setup**: Claude is called through the proxy of the dev server (`proxy.conf.mjs`),
in one of two ways (the terminal of `npm start` says which):

- **Claude Code on this computer** (default, no key): each sentence is sent to `claude -p`, logged in
  with your Claude Code account (no API credits; it counts in your Claude Code usage, a few seconds
  more per sentence). Found in the VS Code extension, else on the PATH, else set `CLAUDE_PATH`.
- **Claude API**: copy `.env.example` to `.env.local` and put a Claude API key in it
  (https://platform.claude.com/settings/keys), or set `ANTHROPIC_API_KEY`. Paid by usage; faster.

Restart `npm start` after a change. The key never reaches the browser, and `.env` / `.env.*` are
ignored by git. Live voice needs a network (the speech recognition of the browser and Claude are
online services). If the network is weak on the day, use `?demo`.

## Taking over the code

Angular 22, standalone components and signals.

```
public/i18n/       en.json, fr.json: every UI text
public/mock-api/   JSON files standing in for the backend
src/styles/        _tokens.scss: design tokens
src/app/           core (models, services), layout, shared components, features (one per page)
```

- **Data**: no backend, everything comes from `public/mock-api/*.json` through `ApiService` and is
  kept in memory. Point `API_BASE_URL` (`core/api/api.config.ts`) to a real backend.
- **Worksheets**: sections, lines and planning rules in `worksheet-settings.json`, editable in the
  app (user menu → *Worksheet settings*).
- **Translations**: [ngx-translate](https://ngx-translate.org), English and French.
- **Icons**: [Google Material Symbols](https://fonts.google.com/icons), mapped in
  `shared/icon/icon.ts` and listed in `icon_names` in `index.html`.
- **Brand logos**: [Simple Icons](https://simpleicons.org); Triumph from
  [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Logo_Triumph.svg) (public domain).
  Logos are trademarks of their owners.
