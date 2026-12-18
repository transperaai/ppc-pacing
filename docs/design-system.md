# Design system

This is the look and feel of every screen in the app. Austin agreed it in a design review on 16 Dec 2026 (direction C, "warm modern"). Build every screen from it. Don't invent a new colour, size or component inside a ticket.

- **Tokens:** `src/styles/tokens.css` holds the values. `src/styles/tokens.ts` holds the names and usage notes.
- **Components:** `src/components/ui/`. Import them from `@/components/ui`.
- **Shell:** `src/components/shell/` and `src/app/(app)/layout.tsx`.
- **Live reference:** the **Design kit** page (`/design-kit`). It shows every token and component working, in both themes. It only exists on preview deployments and local dev, and only Admins see it. It never ships to production.
- **Layout reference:** the prototype (`docs/reference/prototype/`). Its layout is the spec and this doc is the look. Screen map and reference shots: `docs/reference/prototype/screens/README.md`.

## Layout comes from the prototype

Austin arranged the prototype's screens on purpose (16 Dec 2026). Every screen copies the matching prototype screen's **placement and arrangement**, and this design system supplies its **look**:

| From the prototype (copy it) | From this design system (never the prototype's) |
| --- | --- |
| What sits where on the screen, and in what order | Colours, type, spacing, radius, shadows, motion |
| Grouping: which things share a card, panel or row | The components that render each piece |
| Page header layout: context line, title, description, the actions on the right | Icons (lucide), channel logos (`ChannelIcon`) |
| Tabs, filters, search, counts and buttons, and where each one sits | Status pills, tags, badges |
| Table columns, their order and what each cell holds (a name with a second line, etc.) | Light and dark themes, phone layout |
| Which pop-ups exist and what they hold | Writing style |

Rules:
- Start every screen from its prototype reference shot (`docs/reference/prototype/screens/`) and its source in `docs/reference/prototype/source/js/`. Lay it out the same way, then build it from the kit.
- If the prototype arrangement needs a piece the kit doesn't have (a segmented control, a section nav), add it to the kit (rules below). Don't rearrange the screen to suit the kit.
- Leave out a prototype control whose feature belongs to a later ticket. Don't fake it. The PR lists it under "Not there yet".
- Any other difference from the prototype's layout is a **departure**. List it in the PR under "Departures from the prototype", with the reason, for Austin to approve before merge. That includes a place where this doc's rules and the prototype disagree.
- The PR shows every screen it builds or changes next to the prototype screen (`side-by-side.py` in the screens folder makes the pair).
- **Exception: System health.** The prototype's System health page was filler (Austin, 16 Dec 2026). Don't match it; ticket #23 designs that page from the build, in the kit.
- The prototype's own notes win on what's prototype-only: Slack preview, Prototype notes, the role switcher, "Viewing as" and Reset demo data are not app screens.

## The feel

Modern SaaS calm (Claude, Stripe, Vercel) with Aperitif warmth. The screen is a warm ivory canvas with white cards on soft shadows. Burgundy is for the one primary action, page titles and selection. Coral is a marker: the active nav bar, the focus ring, unread badges. The data comes first and colour only flags what needs attention. Motion is quick and calm, so the app feels alive without slowing anyone down.

**Agreed decisions**

| Decision | Choice |
| --- | --- |
| Direction | C, warm modern: ivory canvas, white cards, burgundy actions, coral marks |
| Density | Comfortable (14 px vertical cell padding, 36 px controls) |
| Theme | Follows the computer by default, with Match my computer / Light / Dark in the avatar menu |
| Motion | Content fades up, big bars grow in, menus pop, toasts spring up. All of it turns off when the computer asks for reduced motion |
| Devices | Desktop first. On phones the board and alerts can be read comfortably and the sidebar becomes a drawer |
| Pacing in tables | A status pill (word + dot) and the numbers. **No small progress bars in table cells.** |
| Big progress bars | The client page's per-channel bar with the "Plan for today" marker is the signature component (`ProgressBar`) |
| Board filters | Clickable count tiles (`StatTile` with `onSelect`): All, Critical, Over, Under, On track |
| Channel icons | Each platform's real logo in its own colours (`ChannelIcon`): Google Ads in blue, yellow and green, TikTok with its cyan and red, ChatGPT as the OpenAI knot. Shown with the channel name, except beside a client's name in a list, where small logos stand alone (name in the tooltip), as the prototype has it |
| Top bar | Only controls that work. Data freshness, HubSpot health and "Viewing as" get added by the tickets that make them work |

## Tokens

Use a token, never a hex value. Every colour has a light and a dark value (via `light-dark()`), so a component written with tokens works in both themes automatically. A test fails if a component's CSS has a raw colour.

| Group | Tokens | Use |
| --- | --- | --- |
| Surfaces | `canvas`, `surface`, `surface-sunken`, `surface-raised`, `border`, `border-strong` | The page sits on canvas and content in surface cards. Sunken for hover rows, tracks and read-only areas. Raised plus a shadow for anything floating. |
| Text | `ink`, `ink-muted`, `ink-disabled` | Body text, supporting text, disabled controls. Muted passes 4.5:1 on every surface. |
| Brand | `brand`, `brand-hover`, `on-brand`, `brand-tint`, `brand-ink` | Brand is the fill for the primary button and checked switches; it turns rosé in dark. Tint and ink are for selection and page titles. |
| Accent | `accent`, `accent-ink`, `on-accent`, `gold`, `focus-ring` | Coral marks for navigation only (active nav bar, tab underline, focus ring), never counts or alerts, so coral isn't read as red. Use accent-ink for coral text such as links. Gold is for Winners. |
| Status | `critical`, `over`, `under`, `on-track`, each with `-ink` and `-tint`; `critical-strong`, `on-critical-strong` | Solid for bars and dots, ink for text, tint for pill backgrounds. Status is always a word as well as a colour. `critical-strong` is a filled, deeper red kept for budget mismatch. See Alert colours below. |
| Series | `series-1` … `series-8` | Parts of a whole that aren't a status (the budget split). Use in order, never cycled, always with a label beside the colour. The order keeps neighbours apart for colour-blind readers in both themes (checked with the dataviz palette validator); light slots 2 to 5 sit under 3:1 on white, so they are never used without a visible label. Added after Austin's QA of #9. |
| Danger | `danger`, `danger-hover`, `on-danger` | Buttons that remove access or data. |
| Type | `text-display`, `text-title`, `text-title-2`, `text-heading`, `text-body-lg`, `text-body`, `text-label`, `text-small`, `text-metric` | Use the `font:` shorthand (`font: var(--text-body)`). Inter, sentence case, tabular figures. |
| Spacing | `space-1` … `space-8` (4, 8, 12, 16, 24, 32, 48, 64) | Cards pad 24, gaps between cards are 24, page sections sit 32 apart. |
| Radius | `radius-sm` 6, `radius-md` 10, `radius-lg` 16, `radius-pill` | Controls use md; cards and dialogs use lg; pills and badges use pill. |
| Shadow | `shadow-sm`, `shadow-card`, `shadow-md`, `shadow-lg` | Cards, then menus and toasts, then dialogs. |
| Motion | `duration-fast` 150, `duration` 250, `duration-slow` 600, `duration-bar` 900, `ease-out`, `ease-spring` | Hovers, menus, content fading in, bars growing. All durations drop to 0 for reduced motion. |

## Components

| Component | Use it for | Notes |
| --- | --- | --- |
| `Button` (`primary`, `secondary`, `ghost`, `danger`, `danger-ghost`; `sm`/`md`; `loading`, `icon`) | Every action | One primary per view. Labels start with a verb and run 1 to 3 words. For links styled as buttons use `buttonClass()`. |
| `Field` + `Input` / `Select` | Forms | Label above, then a hint or an error below. Errors say what happened, then what to do. `Select` is the native select, styled. |
| `MoneyInput` | An amount of money, such as a budget | "$" in front, figures right-aligned. `noPaste` blocks pasting for a "type the amount to confirm" box; `invalid` marks it wrong. Added in ticket #13. |
| `Checkbox` | A choice saved with a button, such as "The client approved this change" | Label beside it. Added in ticket #13. |
| `Textarea` | Several lines of text, such as the reason for a change | Use it inside a `Field`, like `Input`. |
| `Switch` | Settings that apply straight away | For choices saved with a button, use a checkbox. |
| `Pill` | Status: critical-strong, critical, over, under, on-track, neutral, brand | Always a word as well as the colour. critical-strong (filled deep red) only for budget mismatch. |
| `Tag` (`neutral`, `warn`, `winner`; optional `icon`) | Labelling a thing, such as a channel and its monthly budget on the board | Not a status: use `Pill` for status. `warn` marks something that needs setting up in HubSpot. `winner` (gold, with the trophy icon) marks a winner from the Monday scan on the Campaigns tab (added with #18, 17 Dec). |
| `Badge` | Counts waiting on someone (nav, tabs) | Coral. |
| `KpiChip` | A KPI against its target | `good` sets the colour of the change; `alert` marks a breach. |
| `Card` | Most content | Use `padded={false}` for a table inside. |
| `Collapsible` | Things kept for the record but out of the way, such as the "Not active" list | Starts closed. A title, a count and an optional line of description; any content inside, often a `Table`. Added in ticket #4. `flush` makes it the foot of another card (Team's "Deactivated", as in the prototype). |
| `StatTile` | Headline numbers; board status filters | With `onSelect` it becomes a filter button. |
| `ProgressBar` | Spend against budget, with the plan marker | The client page, one per channel. Never put it in a table cell. Coloured by the channel's pace (ticket #9). |
| `TrendChart`, `TrendLegend`, `TrendExtrasKey` | The client page's spend trend for one channel | Plan in ink, spend and forecast in the pace colour, the budget line, Today, labelled moments ("Went over pace · 4 Dec", "Budget changed · 15 Dec"), the day's figures on hover. One y axis; a hidden table carries the same figures for screen readers. Added in ticket #9. Ticket #16 adds `extras`: each Extra as a dashed gold band over its dates on the chart itself, named at its foot and in the hover figures (ended ones greyed), An Extra with `points` also gets its own plan (dashed), spend (thick) and forecast (dotted) lines in gold on the same axis over its dates, named at the end, with its own figures and pace in the hover. `TrendLegend extras` adds "Extra dates" and `extraLines` adds "Extra plan" and "Extra spend" to the legend; `TrendExtrasKey` under the chart says what each Extra is and how it is pacing. |
| `StatusDot` | A status colour beside the word it stands for: the board's status tabs, the trend's channel tabs | Never alone; the word says it too. Added in ticket #9. |
| `Table`, `tableStyles.num`, `SubText` | Data tables | Numbers are right-aligned. Rows fade in and highlight on hover. |
| `Tabs` | Views of one thing (client: Plan, Campaigns, KPIs, Activity) | |
| `Toolbar`, `Count` | The row above a list: filters on the left, then the count, search and main action on the right | From the prototype. `inset` puts it inside a card above its table (Team). Added in the prototype layout PR. |
| `ButtonTabs` | Tabs that filter the list under them on the same page (the board's All / Critical / Over / Under / On track) | Look like `Tabs`. An `end` slot holds shortcuts on the right. A tab can be `disabled` with a title naming the ticket that brings it. Added in the prototype layout PR. |
| `Twisty`, `SortHeader` | A row that opens to show the rows under it (board clients and their channels); a column heading that sorts | From the prototype's board. A disabled `SortHeader` shows the arrows but can't sort yet. Added in the prototype layout PR. |
| `TreeTable` | Rows that open to the rows under them, with every column aligned all the way down: a campaign's ad sets and their ads on the Campaigns tab | Names indent one step per level behind a `Twisty`; deeper rows read lighter. A `focused` row is outlined in gold and is the target of a link (the Winners page's Show). Listens for `EXPAND_ALL_EVENT` so Expand all opens every row. Added in the Campaigns tab redesign (Austin, 17 Dec). |
| `Pending` | A figure or control from the prototype that a later ticket builds (the board's KPIs until #17) | Dashed and muted so it never reads as data; its title names the ticket. Use it instead of dropping a prototype column. Remove it in the ticket that builds the figure. `Segmented` items can also be `disabled` with a title. Added in the prototype layout PR. |
| `SplitBar` | One total divided into parts: the client page's Budget split | One bar with a series colour per part (`--series-1` to `--series-8`, in channel order, never cycled) and a legend naming each part with its amount and share; hovering a segment names it. Not a status, so never status colours. Series colours replaced the ink shades after Austin's QA of #9 (16 Dec), so each channel is easy to tell apart. `LinkTabs` items can also be `disabled` with a title naming the ticket (the client page's KPIs and Settings tabs). Added in the prototype layout PR. |
| `Segmented` | Switching between views of one list, such as Mine / All AMs or Pacing / Budgets | Links when each option has an href, buttons otherwise. |
| `SearchField` | Searching a list | Input with the magnifier. In a `FilterForm` it applies on Enter. |
| `FilterForm` | A list's filters kept in the address | A select applies at once; search applies on Enter. |
| `TabCount` | A count beside a tab label, such as "All 20" | Neutral; `warn` for something to do. |
| `SectionNav` | A page split into groups, such as Settings | Groups on the left (links, so the choice survives a reload), the chosen group on the right. `top` holds a search above the list and `foot` a switch below it (Settings' "Find a setting" and "Only changed"). Becomes a row of links on phones. |
| `LinkTabs` | A filter kept in the address, such as the Change log's source filter | It looks like `Tabs`, but each tab is a link, so the filter survives a reload and can be shared. |
| `PanelTabs` | Sections whose panels all come with the page, such as a client page's tabs | It looks like `LinkTabs` and keeps the tab in the address (reload, shared links and Back work), but a click switches in the browser at once, with no server request. Hidden panels stay on the page. Added for the client page (speed, 17 Dec). |
| `Menu`, `MenuItem`, … | Short action lists, the avatar menu | Built on Radix, so keyboard support comes with it. |
| `Dialog` | A focused task or a confirmation | Cancel plus one primary action. `size="lg"` (800 px, 32 px side padding; Austin asked for more room on 17 Dec) holds a form such as Edit budget: the body scrolls, the footer stays, `eyebrow` adds the small line above the title and `footerStart` a summary on the footer's left. Large size added in ticket #13; the KPI targets pop-up (#17) uses it too. Also `size="wide"` (600 px, roomier padding, space between the fields, a rule above the footer) for a short form with two or three fields that needs no scrolling, such as Mark known (Austin's QA of #10, 17 Dec). `size="xl"` (up to 1040 × 880 px, full screen on a phone) holds a form with a live preview beside it: the Flight planner, ticket #16. |
| `ChoiceCards` | Two or three big choices that start a task | Icon, title and one line each; the chosen one is outlined. Added in ticket #16 (Flight planner jobs). |
| `DialogSection` | One titled part of an lg dialog (Team's Edit) | Title and a line on the left, controls on the right, a rule between parts; stacks on phones. |
| `Tooltip` | Explaining a term or an icon-only button | Never use it to hide something the person needs. |
| `useToast()` | Confirming something just happened | Past tense, e.g. "Role changed". Gone after 4 s. |
| `DetailList` | One record's fields, such as a change's before, after and reason | Labels are muted on the left. |
| `Notice` | A message in the page (info, warn, critical, critical-strong, success, neutral) | One line per kind of problem, with a count, never one per alert. `warn` (amber) added with alert colours, 17 Dec. |
| `TaskRow` | One item on a short to-do list in the page, such as an ad account waiting to be linked (the prototype's Needs mapping rows) | Tinted warn (a suggestion is ready) or info (someone has to decide). Icon, title, a quiet meta line and a hint on the left; actions on the right, wrapping under on phones. Added in ticket #8. |
| `Skeleton` | Holding space while data loads | Size it like what will replace it. |
| `EmptyState` | A screen or list with nothing in it | Say what will appear and how it gets there. |
| `PageHeader` | Top of every page | A small context line, the title in brand-ink, then the actions. |
| `Avatar`, `ChannelIcon` | People, ad platforms | |

## Alert colours

Agreed with Austin on 17 Dec to avoid red alert fatigue. Red means one thing: money is at risk and someone must act today.

| Level | Colour (Status) | Means | Examples |
| --- | --- | --- | --- |
| Critical, strong | `critical-strong`, filled | Red by design, must stand out | Budget mismatch |
| Critical | `critical` | Act today | Critical overspend, Spend stopped, a failed HubSpot write, any warning left open too long |
| Warning | `over` (amber) | Look this week | High and Medium alerts, No data on its first day, Overpacing, over-allocated split, a held HubSpot change waiting |
| Info | `neutral` or `under` | Worth knowing | Low alerts, Removed in HubSpot |
| Good | `on-track` | On track | On track, Fully allocated |

- Alerts never pick a colour by hand: `alertLevel` and `worstTone` in `src/lib/alert-level.ts` decide it from the severity and how long it has been open.
- Nothing is silenced: a warning still open after 2 days (No data: 1 day) turns red and says "Open 2 days, escalated".
- One red thing per row at most. Where several alerts meet, show one count line in the colour of the loudest, linking to the list.
- Pacing statuses keep their colours (Critical red, Over amber, Under blue, On track green). No data still sorts with Critical but is amber until it has lasted a day.
- Form errors, failed-save toasts and Delete or Deactivate buttons stay red: they answer something you just did.

## Shell

A sidebar sits beside the canvas in `sidebar`, a shade darker than the canvas with a hairline border, so it stands apart (Austin, 16 Dec): logo, Workspace items, then an Admin section. "Collapse menu" at its foot shrinks it to a 68 px icon rail with the names in tooltips; it slides smoothly, and the choice is saved in the `ap-sidebar` cookie, so it stays the same on that computer. The active item gets a brand tint and a coral bar. A sticky, translucent top bar holds a status slot and the avatar menu (name, role, theme, sign out). Content fills the full width beside the sidebar, with `space-6` padding (`space-4` on phones), so boards and tables use the whole screen. There's no centred column or maximum width. Keep long paragraphs readable by their own max width (page descriptions already have one). Under 900 px the sidebar becomes a drawer behind a menu button.

While test mode is on, an amber **test mode banner** (`src/components/test-mode-banner.tsx`, `--test-banner-height`) is pinned above the top bar on every screen, sign-in included, so nobody forgets they're on fake data. On phones it shortens to one line.

To add a screen, add it to `MENU` in `src/lib/auth/menu.ts` (with its action and group) and add its icon in `src/components/shell/sidebar.tsx`.

## Writing

Use sentence case everywhere and Australian spelling. Write plainly; keep the Aperitif wit for empty states. Confirmations go in past tense with no "successfully". Errors give no "Error:" prefix and no exclamation marks.

## Adding to the system

If a ticket needs something the kit doesn't have, add it to `src/components/ui/` with tokens only. Put it on the Design kit page and in the components table above, in the same PR. Then say so in the PR so Austin can review the new piece.
