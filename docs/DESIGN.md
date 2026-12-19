# Design spec

_Last updated: 2026-11-29 · Owner: Claude (frontend)_ · What each feature does and why: `FEATURES.md` · Endpoints: `SCREENS.md`

This is the reference for building any frontend page. If a page disagrees with this file, the page is wrong.

## 1. Design language (already in the app, keep it)

- **Feel:** a calm, editorial money notebook. Warm paper background, ink text, one green accent. Thin borders, no shadows on cards, small radii (4–6px). Quiet, never playful.
- **Type:** `FONT_SERIF` (Fraunces) for page titles, panel titles, dialog titles and empty-state titles only. `FONT_SANS` (Inter) for everything else. `FONT_MONO` (IBM Plex Mono) for amounts in lists and tables, chart ticks and dates in tables. Every number that can change gets `fontVariantNumeric: "tabular-nums"`.
- **Colour:** only tokens from `src/theme.ts` (`COLORS`, `CATEGORY_PALETTE`, `OTHER_COLOR`). Don't write hex values in pages.
- **Light and dark (added 2026-11-29):** every token has a light and a dark value in `theme.ts`. `COLORS.x` is a `var(--cs-x)` reference, and MUI sets `<html data-color-scheme>`, so components never branch on the theme. The user picks System / Light / Dark in Settings → Profile → Appearance (stored per browser under `cs-mode`; an inline script in `index.html` applies it before the first paint). Rules:
  - For partial opacity use `tint(COLORS.x, 0.5)` (CSS `color-mix`). Never MUI's `alpha()` or a hex suffix like `` `${COLORS.x}99` ``: neither works on a CSS variable.
  - Shadows use `tint(COLORS.shadow, …)`. Quiet filled areas (the forecast range) use `COLORS.fillSubtle`, not a faded `border`.
  - Dark is a warm charcoal (`bg #1A1816`, cards `#24211D`), not an inversion. The same hues are stepped lighter. Text pairs clear 4.5:1 and chart marks 3:1 in both schemes.
  - The dark category palette is the same hue per slot as the light one, lighter, and keeps the slots' relative lightness. It passes the dataviz validator on `#24211D` (worst adjacent colour-blind ΔE 11.0, normal vision 20.2). Re-run the validator for **both** modes before changing either column.
  - Inverted surfaces (ink background, like the bulk-action bar and primary buttons) flip too: they're dark-on-light in light mode and light-on-dark in dark mode. Hover on them mixes in `COLORS.bg`.
  - Green `accent` = income, good, positive returns, primary links. Red `negative` = spending over, losses, errors, destructive actions. Amber `warning` = near a limit, needs attention.
  - Category colours come from `categoryColors()`. Asset-class colours come from `ASSET_CLASSES` in `src/lib/categories.ts`. Never pick a hue by eye, never reorder the palette.
  - Severity: positive → `accent`/`accentSoft`; info → `ink` on `bg`; warning → `warning`/`warningSoft`; critical → `negative`/`negativeSoft`.
- **Layout:** pages render inside `DashboardLayout` (never wrap themselves). Start with `<PageHeader title subtitle actions />`. Content goes in `<Panel>` cards. Grids use `display: grid` with `gap: 3` and stack to one column below `lg` (or `md` for simple two-column layouts). Panel padding is fixed by `cardSx`, so don't add more.
- **Building blocks to reuse:** `PageHeader`, `Panel`, `Stat` + `Delta`, `Meter`, `EmptyState`, `ErrorNotice`/`Loading`, `FormDialog`, `ConfirmDialog`, `RowMenu`, `MoneyField`, `CategoryDot`/`CategoryLabel`, `MonthSwitcher`, `useApi`, `useDialog`, `refetchSx`, the format helpers in `src/lib/format.ts`, and the motion primitives below.
- **Tabs inside a page:** MUI `Tabs` styled like Settings (muted labels, ink selected, 2px accent indicator, bottom border). Keep the tab in the URL (`?tab=`) so reloads and links land on it.
- **Tables:** follow the Investments holdings table (`size="small"`, muted 12.5px headers, mono numeric cells right-aligned with class `num`, columns hidden on phones with class `wide`).
- **Copy:** sentence case, short plain sentences, no exclamation marks, no jargon without a one-line meaning. Amounts via `formatINR` (Indian grouping). Errors say what to do next. Empty states say what the page is for and offer the one action that fills it.

## 2. Motion system

Motion should make the app feel quick and connected, not decorative. Everything uses the same few durations and one easing curve, so pages feel like one product.

### Tokens: `src/lib/motion.ts`

| Token | Value | Use |
|---|---|---|
| `DURATION.instant` | 100 ms | hover/press colour changes |
| `DURATION.fast` | 160 ms | fades, small UI, page transition |
| `DURATION.base` | 240 ms | collapses, dialogs, panels, reveals |
| `DURATION.slow` | 420 ms | meters and bars growing, chart draw |
| `DURATION.count` | 700 ms | hero number count-up |
| `EASE.standard` | `cubic-bezier(0.2, 0, 0, 1)` | almost everything (fast start, soft landing) |
| `EASE.exit` | `cubic-bezier(0.4, 0, 1, 1)` | things leaving |
| `STAGGER_MS` | 45 ms | between siblings in a reveal, capped at 6 steps |

The MUI theme uses the same durations and easing, so `Collapse`, `Fade`, dialogs and menus already match.

### Primitives (in `src/components/motion/`, `src/hooks/`)

| Primitive | What it does | Where to use it |
|---|---|---|
| `<PageTransition>` | Fades and lifts the page 6px when the route changes (keyed on pathname) | Once, in `DashboardLayout` around `<Outlet/>` |
| `<Reveal index={i}>` | Fade + 6px rise on mount, delayed `i × 45ms` (capped) | Top-level blocks of a page: stat strip, then panels in reading order. Not on every row |
| `<AnimatedNumber value format>` | Counts up from 0 on first show, then tweens old → new on change | Hero and headline stats (`Stat` values), totals that change after an edit |
| `useCountUp(value)` | The hook behind `AnimatedNumber` | Custom displays |
| `useEntered()` | `false` on first render, `true` one frame later | Bars/meters: `width: entered ? pct : 0` with a `DURATION.slow` width transition, so they grow in |
| `useReducedMotion()` | `true` when the OS asks for less motion | JS-driven animation (count-ups, recharts `isAnimationActive`) |
| `useToast()` | `toast("Transaction added")`, optional `{ action: { label, onClick } }`, `{ tone: "error" }` | After every successful create/update/delete, and for Undo |

### Rules

1. **First load:** skeletons (MUI `Skeleton`, `animation="pulse"`, shaped like the content) inside the real `Panel`, then content reveals. Use `Loading` (the spinner) only for small areas.
2. **Refetch:** never blank the content. Keep data and dim it with `refetchSx(loading)`. Numbers tween to new values.
3. **Lists:** when a row is added or removed, use MUI `TransitionGroup` + `Collapse` (rows slide open/closed). Dismissed insight cards collapse away.
4. **Charts:** recharts animation on, `animationDuration={DURATION.slow}`, `animationEasing="ease-out"`, off when `useReducedMotion()`.
5. **Hover:** clickable rows get a `COLORS.bg` background tint. Clickable cards: the border goes to `COLORS.faint`. Both use `DURATION.instant`. No lifting, no scaling, no shadows.
6. **Selection/active states:** the sidebar active bar slides to the new item. Tabs use MUI's sliding indicator.
7. **Reduced motion:** `index.css` turns transform animations into plain short fades. JS animations jump straight to the end value. Every new animation must respect this.
8. **Never animate:** text colour of amounts, layout of tables while the user is reading, or anything on a timer that loops.

## 3. Navigation

Sidebar, top to bottom: Overview, Transactions, Budgets, Goals, Investments, Accounts, **Insights**. Bottom group: **Import**, Settings, Log out.

Routes:

| Route | Page | File |
|---|---|---|
| `/insights` | Insights (tabs: This month, Next move, What if, Year in review) | `pages/Insights.tsx` |
| `/import` | Import hub (tabs: New import, History, Rules) | `pages/Import.tsx` |
| `/import/:id` | Review a statement import (or map columns for a generic CSV) | `pages/ImportReview.tsx` |
| `/import/holdings/:id` | Review an investment statement import | `pages/HoldingsImportReview.tsx` |

Deep links used across pages: `/transactions?category_id=&account_id=&type=&search=&date_from=&date_to=&import_id=`, `/import?kind=investment`, `/import?account_id=3`, `/investments?tab=holdings`, `/insights?tab=next-move`, `/insights?tab=what-if&goal_id=3`, `/settings?tab=financial-profile`.

## 4. Page designs

### 4.1 Import hub: `/import`, tab "New import"

```
Import                                                          [avatar]
Bring in a year of transactions from your bank or UPI app.

[ New import ]  History   Rules
──────────────────────────────────────────────────────────────────────────
 ① Source ─── ② Upload ─── ③ Review ─── ④ Done          (small stepper, mono numerals)

┌ Lock icon ─ Your files stay with you ─────────────────────────────────┐
│ Statements are read on your own server and deleted right after.       │
│ Nothing is sent to banks, apps or AI services.                        │
└───────────────────────────────────────────────────────────────────────┘

BANK ACCOUNTS
┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│ [HD] HDFC    │ │ [SB] SBI     │ │ [IC] ICICI   │ │ [AX] Axis    │  monogram tile
│ XLS · CSV    │ │ XLS · PDF    │ │ XLS · PDF    │ │ CSV · XLS    │  formats in mono
└──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘
CREDIT CARDS        UPI APPS          INVESTMENTS               OTHER
…                   Google Pay …      CAMS/KFintech CAS         Any CSV or Excel
                                      "All your mutual funds,   "Map the columns
                                       from every app"           yourself"
```

- Source cards: `Panel`-like tiles (border, radius 6, padding 2), 4 per row on desktop, 2 on phones. A monogram square (2 letters, `COLORS.bg` fill, serif) instead of bank logos (no logos: we don't use other companies' branding). Hover: border → `faint`. `?kind=investment` scrolls to and highlights the Investments group.
- Choosing a source moves to step 2 **on the same page** (the URL becomes `?source=hdfc_bank`). Back arrow returns.

**Step 2 – Upload**

```
← Back to sources
[HD]  HDFC Bank statement
How to get this file                      ┌───────────────────────────────┐
 1. NetBanking → Accounts → Statement     │        ⇪                      │
 2. Pick the date range (up to a year)    │  Drop your statement here     │
 3. Download as XLS                       │  or browse · XLS, CSV · 10 MB │
                                          └───────────────────────────────┘
                                          Account   [HDFC Savings ▾]  + New account
                                          Password  [••••••]  (PDF only, hint below)
                                                            [ Read statement ]
```

- Drop zone: dashed `border` 1.5px, radius 6. On drag-over the border goes `accent` and the background `accentSoft` (`DURATION.fast`). After a file is picked, show the file chip (name, size, ✕).
- While reading: the button shows "Reading…" and a thin indeterminate progress bar under the drop zone. Then navigate to `/import/:id`.
- Errors (wrong file type, wrong password, unreadable) appear as `ErrorNotice` above the button, with a sentence that says what to do.
- Investment sources skip the account picker and go to `/import/holdings/:id`.

### 4.2 Review: `/import/:id`

```
Review import                                    [Discard]  [Import 214 transactions]
HDFC Bank · HDFC Savings · statement_fy25.xls · 1 Apr 2025 – 31 Mar 2026

┌──────────────────────────────────────────────────────────────────────────────┐
│ 248 rows      214 to import      21 duplicates      9 transfers    17 need a  │
│                                   skipped            skipped        category  │
│ ✓ Balances match the statement (₹85,000 → ₹1,12,430)                        │
└──────────────────────────────────────────────────────────────────────────────┘

 All 248 · Needs category 17 · Duplicates 21 · Transfers 9 · Skipped 30     [Search…]
┌──┬──────────┬──────────────────────────────────┬─────────────────────┬──────────┐
│☐ │ 12 Apr   │ Swiggy                           │ ● Food & Dining  ▾  │  −₹486   │
│  │          │ UPI-SWIGGY-SWIGGY8@YBL-YESB0…    │   your rule         │          │
│☐ │ 13 Apr   │ Landlord                     DUP │ ● Rent           ▾  │ −₹25,000 │ (dimmed, skipped)
│☐ │ 14 Apr   │ HDFC Credit Card       TRANSFER  │ —  skipped          │ −₹42,310 │
└──┴──────────┴──────────────────────────────────┴─────────────────────┴──────────┘
                                  Showing 1–50 of 248   [Show 50 more]

(rows selected) ─────────────────────────────── slides up from the bottom ──────
  12 selected     [Set category ▾]   [Skip]   [Include]                    ✕
```

- Summary strip numbers use `AnimatedNumber`, so they tween when rows change.
- Filter chips are text tabs like the Home "All / Expenses / Income" tabs, with counts in mono.
- Row: description is editable inline (click → text field). Raw narration underneath in `FONT_MONO` 11.5px `faint`, truncated with a tooltip for the full text. Category picker: a compact select with the category dot. Under it, the reason ("your rule", "used before", "keyword", "guess · 62%") in 11.5px `muted`. Rows with no category show an amber "Needs a category" label.
- Duplicate/transfer badges: small caps chips (`warningSoft`/`bg`) with a tooltip explaining why ("Same amount and UPI ref as a transaction on 13 Apr"). Skipped rows are at 55% opacity, with an "Include" toggle.
- Changing a row's category to X when other rows share its `merchant_key` shows a toast: "Apply Food & Dining to 8 more Swiggy rows?" with actions **Apply** and **Always**. Always also creates a rule.
- Bulk bar: fixed to the bottom of the content area, ink background, slides up (`DURATION.base`), shows when ≥1 row is selected.
- "Import N transactions" is disabled while any included row needs a category. The tooltip says why, and clicking the summary's "17 need a category" switches to that filter.
- After commit: replace the page body with the Done state:

```
            ✓  (accent circle, scales in)
     214 transactions imported
  21 duplicates and 9 transfers were skipped. 3 rules created.
  [View transactions]   [Undo import]   [Import another]
```

**Generic CSV: column mapping (status `needs_mapping`)**

```
Map your columns                                                   [Continue]
We couldn't recognise this file's layout. Tell us what each column is once,
and save it as a template for next time.

Header row  [ Row 18 ▾ ]   Date format [ DD/MM/YYYY ▾ ]   Amount sign [ negative = spent ▾ ]
┌──────────────┬──────────────┬──────────────┬──────────────┬──────────────┐
│ [Date      ▾]│[Description▾]│ [Debit     ▾]│ [Credit    ▾]│ [Balance   ▾]│  ← role per column
├──────────────┼──────────────┼──────────────┼──────────────┼──────────────┤
│ 01/04/25     │ UPI-SWIGGY…  │ 486.00       │              │ 84,514.00    │  first 5 rows
└──────────────┴──────────────┴──────────────┴──────────────┴──────────────┘
Preview:  12 Apr · Swiggy · −₹486  …   (live, from the current mapping)
☐ Save as a template named [ My bank ]
```

### 4.3 History tab

A table: Source (monogram + name), Account, File, Period, Imported (count), When, Status chip (`Imported`, `Undone`, `Waiting for review`). Row menu: View transactions (`/transactions?import_id=`), Continue review (if not committed), Undo import (ConfirmDialog: "Undo this import? 214 transactions from statement_fy25.xls will be deleted."). Investment imports appear in the same list with their own icon. Empty state: "Nothing imported yet" + "Import a statement".

### 4.4 Rules tab

```
Rules                                                              [Add rule]
Rules run on every import, before any guessing. The first match wins.

Test a narration [ UPI-ZOMATO-zomato@hdfcbank…        ]  → matches "ZOMATO" → ● Food & Dining

┌────────────────────────────────────────────────────────────────────────────┐
│ contains  SWIGGY            → ● Food & Dining   shown as "Swiggy"   48 ⋮ │
│ contains  BESCOM            → ● Bills & Utilities                    12 ⋮ │
└────────────────────────────────────────────────────────────────────────────┘
```

Pattern in mono uppercase. Rule dialog: pattern, category, "Show as" (optional rename), checkbox "Also apply to my existing transactions" (the toast afterwards says how many changed). Add/remove animates with `Collapse`.

### 4.5 Holdings import review: `/import/holdings/:id`

```
Review investment statement                    [Discard]  [Apply 9 changes]
CAMS + KFintech CAS · cas_oct.pdf · as of 31 Oct 2026

 6 new   ·   3 updated   ·   4 unchanged   ·   1 no longer in statement
┌──┬────────────────────────────────────────┬──────────┬───────────┬────────────┐
│☑ │ Parag Parikh Flexi Cap Fund     NEW    │ Equity   │ 820.5 u   │ ₹69,660    │
│  │ Flexi Cap · Direct · Groww             │          │           │            │
│☑ │ HDFC Mid-Cap Opportunities   UPDATED   │ Equity   │ 410 → 455 │ ₹78,120    │
│☐ │ Axis Bluechip Fund        NOT IN FILE  │ Equity   │ —         │ remove?    │
└──┴────────────────────────────────────────┴──────────┴───────────┴────────────┘
```

Then a Done state like 4.2, linking to `/investments`.

### 4.6 Insights: `/insights`

Header: title "Insights", subtitle "How your money habits look against a few rules of thumb.", `MonthSwitcher` on the right (a year switcher on Year in review, nothing on What if, which always starts from today). Tabs: **This month**, **Next move**, **What if**, **Year in review** (keys `month`, `next-move`, `what-if`, `year`). The Next move and What if tabs are in §4.10.

**This month**

```
┌ Health check ───────────────────────────────────────────────────────────────┐
│ ● Savings rate         31%        target 20%+          Good            ⌄    │
│ ● Emergency fund       4.2 months target 6 months      Fair   ▓▓▓▓▓▓░░░ ⌄    │
│ ● Needs / wants / save 52 · 27 · 21  target 50 · 30 · 20  Good  [▓▓▓|▓▓|▓]⌄ │
│ ● Credit cards         No interest paid                Good            ⌄    │
│ ● Investing            14% of income  target 15%+      Fair            ⌄    │
│ ● Goals                2 of 3 on pace                  Fair            ⌄    │
└──────────────────────────────────────────────────────────────────────────────┘
   expanded row: "Why it matters" (first principle, 1–2 sentences)
                 "How we work it out" (formula in plain words) + link to the data

┌ Worth a look (3) ──────────────────┐   ┌ Recurring payments ─────────────────┐
│ ▌ Food & Dining is up 48%          │   │ Netflix      monthly  ₹649   ₹7,788/yr│
│ ▌ ₹3,200 above your 3-month avg…   │   │ Spotify ↑17% monthly  ₹139   ₹1,668/yr│
│ ▌ See transactions →           ✕   │   │ …                                     │
│ ▌ (severity stripe on the left)    │   │ 7 subscriptions · ₹24,300 a year      │
└────────────────────────────────────┘   └───────────────────────────────────────┘
```

- Status dot colours: good = `accent`, fair = `warning`, poor = `negative`, unknown = `faint` (with "Import more data to see this").
- Meters inside rows grow in with `useEntered`. The needs/wants/savings bar is a three-segment stacked bar with target ticks.
- Insight cards: 3px left stripe in the severity colour, title in 15px semibold, body muted, an action link, and a dismiss ✕ that collapses the card away (toast "Hidden. [Undo]"). Positive cards use the accent stripe.
- Grid: checklist full width, then cards (2fr) and recurring (1fr). One column below `lg`.

**Year in review** (year switcher instead of month)

```
Your 2026 in money
┌ Earned ₹14.2L ┬ Spent ₹9.1L ┬ Saved 36% ┬ Best month: Jul (48%) ┐  (AnimatedNumber)
┌ Income vs spending by month (bars, 12 months) ────────────────────────────────┐
┌ Where it went (category bars, top 8 + Other) ─┐ ┌ Top merchants (10, count + ₹) ┐
┌ Biggest expense · Subscriptions total · Days with no spending ────────────────┐
```

### 4.7 Investments: `/investments` (revamp)

Header actions: **Import statement** (outlined, → `/import?kind=investment`) and **Add holding** (contained).

Summary panel: Current value (hero, `AnimatedNumber`), Invested, Returns (₹ and %), **XIRR**, Holdings count. Tabs: **Overview**, **Holdings**.

**Overview**

```
┌ Asset allocation ──────────────────────────────── [Edit target] ┐ ┌ Checks ─────────────────────────┐
│ [██████████ equity ████████|███ debt ███|█ gold █]  actual      │ │ ▌ 2 regular plans · ~₹4,800/yr  │
│ [·········· target ·····60%·|····30%····|··10%··]   target ticks │ │ ▌ Reliance is 19% of equity     │
│ Equity   71%  ₹6.1L   +11 pts vs target                          │ │ ▌ Equity 11 pts above target    │
│ Debt     21%  ₹1.8L    −9 pts                                    │ └─────────────────────────────────┘
│ Gold      8%  ₹0.7L    −2 pts                                    │
└──────────────────────────────────────────────────────────────────┘
┌ Equity by market cap ──────┐ ┌ Mutual funds by category ──┐ ┌ By platform ─────────┐
│ Large ▓▓▓▓▓▓▓ 58%          │ │ Flexi Cap   ▓▓▓▓ ₹1.2L     │ │ Zerodha ▓▓▓▓ ₹3.4L   │
│ Mid   ▓▓▓    24%           │ │ Index       ▓▓▓  ₹2.5L     │ │ Groww   ▓▓   ₹2.1L   │
│ Small ▓▓     18%           │ │ Liquid      ▓    ₹0.6L     │ │ Kuvera  ▓    ₹0.9L   │
└────────────────────────────┘ └────────────────────────────┘ └──────────────────────┘
```

- Edit target: a `FormDialog` with one percentage field per asset class and a live total that must reach 100%.
- Drift: within ±5 points is muted text; beyond that, `warning`.

**Holdings tab:** the existing table, grouped by asset class. Each group header shows the colour dot, name, subtotal value and returns, and can collapse. Columns: Holding (name, then `sub_category · platform · Direct/Regular` and a source badge "CAS · 31 Oct" or "Manual · 12 Nov"), Units, Avg price, Price, Value, Returns, XIRR. A filter row offers platform and asset class selects. The holding dialog gains asset class (defaulted from the instrument), sub-category, platform and plan fields.

### 4.8 Overview (Home) additions

- **Insights panel** in the right column, above Investments: the top 2–3 insight cards (compact) and the savings-rate check, with "All insights →".
- **First-run state:** when there are no transactions at all, replace the main grid with a welcome panel: "Start with a bank statement" (primary → `/import`), "Or add a transaction by hand" (secondary). Explain in one line that files stay private.
- Header gets a secondary **Import** button (outlined) next to Add transaction on desktop.

### 4.9 Polish for existing pages

- `Stat` values → `AnimatedNumber` when numeric. `Meter` and spend bars grow in. Panels reveal in order. Skeletons for first load.
- Transactions: reads filters from the URL (including `import_id`, which shows a removable "From one import" chip). Add/delete rows animate. Header gets an **Import** button. Imported rows show a small "imported" icon with a tooltip.
- Accounts: row menu gets "Import statement" (→ `/import?account_id=`).
- Every create/update/delete shows a toast. Deletes that can't be undone keep the ConfirmDialog.
- Session: a 401 from `getMe()` sends the user to `/login` (network errors don't).
- Routes are lazy-loaded (`React.lazy`), so the first load gets smaller. The Suspense fallback is a page-shaped skeleton.

### 4.10 Smart advice (features 1–6, `FEATURES.md` Track D)

The frontend never computes advice. It shows what `src/api/advice.ts` returns and explains it. Every component is in `src/components/advice/`.

**Shared rules for every advice surface**

- **Show the math.** Every advice view has a "How we got this" toggle (`SnapshotDetails`): a collapsible list of the snapshot numbers it used (income and its basis, spending, essentials, surplus, money in the bank, card dues, emergency-fund months, months of data), then the `assumptions` as a muted bullet list. It is closed by default. The label is a text button with a chevron that rotates (`DURATION.fast`).
- **Defaults are said out loud.** When the profile is not filled in (`profile_complete === false`, or `FinancialProfile.updated_at === null`), show `ProfileNudge`: a slim `COLORS.bg` row with an info icon, "These targets use defaults: a 6-month emergency fund and a salaried income.", and the link "Fill in your financial profile →" (`/settings?tab=financial-profile`). The compact variant is one line, for Overview.
- **Not enough data means saying so.** When `months_of_data < 3`, or a next move comes back with no moves, show `NotEnoughData`: "Import at least 3 months of transactions to see this." plus the button **Import a statement** (→ `/import`). Never show a guess.
- **Guardrail footnote** (`AdviceFootnote`) under the Next move and What if tabs, 12px `faint`: "Rules of thumb from your own numbers, not investment, tax or legal advice. We suggest kinds of places for money, never specific products."
- **Words:** amounts via `formatINR`, ranges compact (`₹58–66k` via `formatINRCompact` on both ends). Write "money in the bank", not "liquid balance". "Surplus" is the one jargon word, with its meaning next to it the first time: "₹18,000 left after spending".

#### Feature 1: Next best move

**Overview panel** (`NextMovePanel`), full width, directly under the masthead and above the main grid. Hidden on the first-run state.

```
┌ Next move for November ────────────────────────────────── See the plan → ┐
│ ₹18,000                         ① Clear your ICICI card bill      ₹4,200 │
│ to put to work this month       ② Top up the emergency fund       ₹8,000 │
│ Average of Sep–Nov: ₹1,22,000   ③ Goa trip                        ₹3,000 │
│ in, ₹88,000 out                 ④ Invest in debt, your underweight ₹2,800 │
│ [▓▓▓▓1▓▓▓|▓▓▓▓▓2▓▓▓▓▓|▓▓3▓|▓4]  (waterfall bar)                          │
│ ⓘ These targets use defaults…  Fill in your financial profile →          │ (compact nudge, only when needed)
└──────────────────────────────────────────────────────────────────────────┘
```

- Two columns inside the panel at `md`+ (`1fr 1.6fr`), stacked below. Left: the surplus in serif 32px (`AnimatedNumber`), "to put to work this month" muted, then `surplus_basis` in 12.5px muted. Right: up to 4 steps. Each is a step number in a 22px circle (`COLORS.bg` fill, mono 12px), the title in 14px, and the amount in mono, right-aligned. Rows are 40px tall, with no dividers.
- **Waterfall bar** (`Waterfall`): one horizontal bar, 10px tall, split into one segment per move, widths proportional to `amount / surplus`. Steps are ordered, so segments use one hue from dark to light: `tint(COLORS.accent, [1, 0.72, 0.5, 0.34, 0.22][step - 1])`, with 2px surface gaps and 4px rounded outer ends. Any surplus left unallocated is a `COLORS.border` segment at the end. Each segment carries its step number underneath in mono 11px `muted`, so colour is never the only cue. It grows in (`useEntered`, `DURATION.slow`). Hover on a segment shows a tooltip with the title and amount.
- **Spend-less case** (the only move is `spend_less`): the left side says "₹4,200 short this month" in serif with `COLORS.negative`, and the right side shows that move's title, reason and action link. No waterfall bar.
- Loading: a skeleton stat plus 4 skeleton rows. Error: `ErrorNotice` inside the panel. Not enough data: `NotEnoughData`, compact.

**Insights → Next move** (`NextMoveTab`), for the month in the header's `MonthSwitcher`.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ₹18,000 to put to work in November                    How we got this ⌄ │
│ Average of Sep–Nov: ₹1,22,000 in, ₹88,000 out                            │
│ [▓▓▓▓1▓▓▓|▓▓▓▓▓2▓▓▓▓▓|▓▓3▓|▓4]                                           │
└──────────────────────────────────────────────────────────────────────────┘
ⓘ These targets use defaults…                       (full nudge, when needed)
┌──────────────────────────────────────────────────────────────────────────┐
│ ①  Clear your ICICI card bill                                     ₹4,200 │
│    Into: Card bill payment                                               │
│    Card interest is about 36–42% a year, more than any investment earns. │
│    Pay card bill →                                                       │
├──────────────────────────────────────────────────────────────────────────┤
│ ②  Top up the emergency fund                                      ₹8,000 │
│    Into: Savings account or a liquid fund                                │
│    [▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░]  ₹1,42,000 of ₹2,10,000                        │
│    …                                                                     │
└──────────────────────────────────────────────────────────────────────────┘
Assumptions (muted list) · footnote
```

- The top panel is the summary, the waterfall and the `SnapshotDetails` toggle (fetches `getSnapshot` for the same month). The steps sit in one `Panel` with dividers between them, in reading order. Each step: number circle, title 15px semibold, amount mono 15px right, "Into: {destination}" 13px muted, `reason` 13.5px ink, an optional `Meter`-style progress bar (6px, accent, grows in) with "₹x of ₹y" in mono 12px, and the optional action link.
- Each step reveals with `Reveal index={i}`. When the month changes, the content stays, dims (`refetchSx`) and the numbers tween.

#### Feature 2: Month-end forecast

`ForecastPanel` takes `variant: "overview" | "budgets"`. It shows for the current month and for future months. For past months it renders nothing, since the API returns 422 there.

```
┌ Month-end forecast ──────────────────────────────────────── Budgets → ┐
│ ₹62,000 likely by 30 Nov                    ▲ ₹4,000 over budget      │
│ Likely between ₹58–66k · ₹41,200 spent so far                         │
│      ┌──────────────────────────────────────────── Budget ₹58,000 ┄┄┄ │
│      │                                  ┄┄┄┄┄┄┄┄┄┄┄ ₹62,000           │
│      │                     ╱‾‾‾‾‾‾‾┊ ┄┄┄ (range band)                 │
│      │      ___________╱‾‾‾        ┊                                  │
│      1        8        15     Today 22        29                       │
│  ── Spent   ┄┄ Projected                                              │
│ Due in the next 14 days                                               │
│ Rent · 1 Dec                ₹25,000                                   │
│ Netflix · 3 Dec                ₹649     +2 more                       │
└────────────────────────────────────────────────────────────────────────┘
```

- **Headline:** `projected_spend` in serif 26px (`AnimatedNumber`) plus "likely by {last day}". Under it: the range and `spent_so_far`. On the right, a budget status with an icon and label (never colour alone): projected over `budget_total` → `negative` "▲ ₹4,000 over budget"; at 95–100% → `warning` "Close to your budget"; under → `accent` "₹3,000 under budget"; no budgets → muted "No budget set", linking to `/budgets`.
- **Chart** (recharts `ComposedChart`, one y-axis, height 200 on Overview and 240 on Budgets). x = day of month, with mono ticks every 7 days. y = cumulative ₹ with `formatINRCompact` ticks and a recessive grid (`COLORS.border`, horizontal only).
  - **Spent** (`actual`): `COLORS.ink`, 2px solid, no dots.
  - **Projected** (`projected`): `COLORS.ink`, 2px, `strokeDasharray="4 4"`, starting at today's actual so the two join.
  - **Range band:** an `Area` between low and high after today, `COLORS.fillSubtle` fill, no stroke. The contract gives the range only at month end, so the UI fans it out linearly from today's actual: `band(d) = actual_today + (projected(d) − actual_today) × (low or high − actual_today) / (projected_end − actual_today)`.
  - **Budget:** a `ReferenceLine` at `budget_total` with `COLORS.faint` 1px dashes and a muted label "Budget ₹58,000" at the right. **Today:** a vertical `ReferenceLine` in `COLORS.border`, labelled "Today".
  - A legend row under the chart (Spent, Projected, as in Home's cash-flow legend), plus a direct end label on the projected line in mono 12px `ink`. Tooltip: a crosshair, then the date, "Spent ₹x" or "Projected ₹x", and on the last day the range. Animation per §2 rule 4.
- **Upcoming bills:** "Due in the next 14 days" with `upcoming` rows (category dot, description, the date in mono, the amount right). Overview shows 3 plus "+N more" (expands with `Collapse`). Budgets shows them all.
- **Budgets variant:** it goes between the "left to spend" panel and the budget list. Budget rows also use `by_category`: the meter's tick moves from "even pace today" to the projected month-end amount (one tick, never two; the subtitle becomes "The tick on each bar is where you're likely to end the month."; past months keep the even-pace tick), and when the projection passes the budget, a line under the meter "On pace for ₹5,600 by month end" in `warning`, or in `negative` once it passes 100%. The `method` text goes in 12px faint under the chart.
- **Overview variant:** first in the left column, above Cash flow.

#### Feature 3: Financial profile

**Settings → Financial profile** (`?tab=financial-profile`, `FinancialProfileTab`), a form inside one `Panel`, not a dialog.

```
Financial profile
Some advice depends on things your transactions can't show. Every question is optional.
Last saved 12 Nov  ·  (or) Not filled in yet, so advice uses defaults.

Year you were born          [ 1994 ]           Used for how long your money has to grow.
People who rely on you      [ − 0 + ]          Children, parents or anyone you support.
How you earn                [ Salaried ▾ ]
Comfort with ups and downs  ( Low | Medium | High )
                            "I'd rather grow slowly than see a fall."   (the selected one's meaning)
Tax regime                  ( New | Old )      Only used for tax-saving tips.
Emergency fund target       [ 6 ] months       We suggest 6 for a salary, 9 for self-employed or business.
Monthly take-home           [ ₹          ]     Leave empty and we'll work it out from your salary credits.
                                                                     [ Save profile ]
```

- Label column 220px at `md`+ (stacked on phones), field, helper text in 12.5px muted. Toggle groups are MUI `ToggleButtonGroup` (`size="small"`, the selected one in `accentSoft` with `accent` text).
- Changing **How you earn** updates the emergency-fund target to that default (6 or 9), unless the user has typed their own target.
- **Save profile** is enabled only when something changed. It shows "Saving…", then the toast "Profile saved. Advice now uses it." Validation matches the backend: birth year between 1930 and 16 years ago, dependents 0–20, target 1–24 months, take-home ≥ 0. Errors appear under the field.

`ProfileNudge` is described above, under the shared rules. It appears in the Next move panel and tab, and in What if.

#### Feature 4: What if

**Insights → What if** (`WhatIfTab`, prop `goalId: number | null` from `?goal_id=`). Two columns at `lg` (`minmax(300px, 1fr) 2fr`), stacked below.

```
┌ Change something ─────────────┐ ┌──────────────────────────────────────────────────┐
│ Look ahead   [ 5 years ▾ ]    │ │ Left each month   Emergency fund     Invested in   │
│                               │ │ ₹34,000 → ₹41,000  4.2 → 9.8 months  5 years       │
│ ☑ Spend less on               │ │ +₹7,000           at 5 years         ₹21.4L → ₹26.1L│
│   [● Food & Dining ▾] −20% ━○ │ ├──────────────────────────────────────────────────┤
│   + Another category          │ │ Invested value                                     │
│ ☐ Income changes              │ │   ─── With changes  ₹26.1L                         │
│ ☑ Invest more each month      │ │   ┄┄┄ Today's path  ₹21.4L                         │
│   [ ₹5,000 ] 2k 5k 10k        │ │   2027   2028   2029   2030   2031                 │
│ ☐ Raise SIPs every year       │ ├──────────────────────────────────────────────────┤
│ ☐ A big one-off purchase      │ │ Goals          Today's path  With changes          │
│                               │ │ Goa trip       Mar 2027      Jan 2027  2 mo sooner │
│ Reset                         │ │ New car        Not in 5 yrs  Aug 2030              │
└───────────────────────────────┘ └──────────────────────────────────────────────────┘
How we got this ⌄ · assumptions · footnote
```

- **Controls:** each change is a row with a checkbox and a label. Ticking it opens its inputs (`Collapse`). Unticked changes are not sent.
  - Spend less on: a category select (expense categories with a dot) and a slider from 5 to 50% in steps of 5. "+ Another category" allows up to 3.
  - Income changes: a slider from −100 to +50% in steps of 5, marked "Job loss" at −100 and "0" at 0. The value label adds the rupees: "+10% · ₹12,200 more a month" (from the snapshot's `income_monthly`).
  - Invest more each month: a `MoneyField` with the quick chips ₹2,000, ₹5,000 and ₹10,000.
  - Raise SIPs every year: a slider from 0 to 20%.
  - A big one-off purchase: an amount and a month (`type="month"`, from next month on).
  - Look ahead: 1, 3, 5, 10, 20 or 30 years (12…360 months). Default 5 years, or with `goalId`, the first option that covers the goal's target date.
  - **Reset** unticks everything.
- **Running it:** call `runWhatIf` 300 ms after the last change (debounced), and once on mount with no changes. Keep the last result on screen while a new one runs (`refetchSx`, numbers tween). If an earlier request finishes after a later one, ignore it.
- **Compare strip** (`statStripSx`): Left each month, Emergency fund at the horizon, Invested at the horizon. Each shows "baseline → scenario" in mono and a `Delta`-style difference under it. Equal values show just the one number.
- **Chart:** recharts `LineChart`, one y-axis, height 260. "Today's path" (`baseline`) in `COLORS.muted`, 2px, `strokeDasharray="4 4"`. "With changes" (`scenario`) in `COLORS.accent`, 2px solid. A legend, plus direct end labels (mono 12px, ink text) with each line's last value. x ticks are years. Tooltip: a crosshair with the month, both values and the difference. With no changes ticked, the lines overlap, so show only "Today's path" and the hint "Tick a change on the left to compare."
- **Goals table** (`tableSx`): Goal, Today's path, With changes, and the difference: "2 months sooner" in `accent`, "3 months later" in `negative`, "Not within 5 years" in muted. The row for `goalId` gets a `COLORS.bg` background and scrolls into view.
- Not enough data (`months_of_data < 3`): the whole tab is `NotEnoughData`.

**Goals → Simulate:** each goal card's `RowMenu` gets **Simulate** as its first item (→ `/insights?tab=what-if&goal_id={id}`). The page header gets an outlined **What if…** button (→ `/insights?tab=what-if`).

#### Feature 5: Budget suggestions

On Budgets, the header gets an outlined **Suggest budgets** button. The empty-month panel (the one with "Copy last month's") gets it too, as the second action. It opens `SuggestBudgetsDialog` (`FormDialog`, `maxWidth="md"`).

```
Suggested budgets for December
Based on your last 3 full months. Untick any you don't want, and change any amount.

☑  ● Food & Dining      typical ₹7,340 · last month ₹8,120          [ ₹ 7,500 ]
☑  ● Groceries          typical ₹6,100 · last month ₹5,900          [ ₹ 6,500 ]  Essential +5%
☐  ● Shopping           typical ₹4,800 · now ₹6,000                 [ ₹ 4,500 ]  10% below typical
────────────────────────────────────────────────────────────────────────────────
Total ₹38,500 · your average income is ₹1,22,000                [ Cancel ] [ Set 7 budgets ]
```

- Rows: a checkbox, the category label, "typical ₹x · last month ₹y" in mono 12.5px muted (plus "· now ₹z" when a budget exists), an editable `MoneyField` holding `suggested`, and the `reason` in 12px muted. On phones the field moves under the label.
- Pre-ticked: categories with no budget yet. Categories that already have one start unticked, and when ticked the confirm button counts them as updates.
- Confirm is "Set N budgets". It calls `createBudget` for new ones and `updateBudget` for existing ones, then closes, refetches, and shows the toast "7 budgets set for December." If some calls fail, the dialog stays open on the failed rows with their errors.
- Empty (no suggestions): "Not enough history yet. Suggestions need at least one full month of spending."

#### Feature 6: Unusual charge alerts

**Overview** (`AlertsPanel`): first in the right column, above Spending by category. It **renders nothing when there are no alerts**, so it isn't an empty card.

```
┌ Check these charges (2) ──────────────────────────────┐
│ ▌ ⧉ Possible double charge at Swiggy                ✕ │
│ ▌   Two charges of ₹486, four minutes apart, 12 Nov.  │
│ ▌   See the charges →                                 │
│ ▌ ₹ Bank fee: SMS alert charge                      ✕ │
└───────────────────────────────────────────────────────┘
```

- Each alert is a card like `InsightCard`: a 3px `warning` stripe (fees too), an icon by kind (double charge: `ContentCopyOutlined`; unusual amount: `TrendingUpRounded`; large new merchant: `StorefrontOutlined`; fee: `ReceiptLongOutlined`), the title 14.5px semibold, the body in muted, and the `action` link. Show 3, with "+N more" expanding the rest.
- ✕ dismisses it. The card collapses (`Collapse`), and the toast "Dismissed. [Undo]" calls `restoreAlert`.

**Transactions:** the page fetches `listAlerts()` once and maps transaction id → alert. A flagged row shows a 16px `warning` icon (`ErrorOutlineRounded`) after the description, with a tooltip of the alert's title and body. The row menu gains **Looks fine** (dismisses the alert, with the same toast and Undo). Alerts that fail to load hide the markers silently and don't block the list.

## 5. States every page must handle

| State | Look |
|---|---|
| First load | Skeleton in the real layout, no layout shift when data arrives |
| Empty | `EmptyState` with an icon, a one-line purpose and the one action that fills it |
| Error | `ErrorNotice` with Retry, in the panel that failed (other panels still work) |
| Refetch | Content stays, dimmed with `refetchSx`, numbers tween |
| Mutation | Button shows "Saving…" and is disabled. Success → dialog closes + toast. Failure → message inside the dialog |
| Phone (360px) | One column, no horizontal page scroll (tables may scroll inside their panel), tap targets ≥ 40px |
