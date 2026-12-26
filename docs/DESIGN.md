# Design spec

_Last updated: 2026-12-25 · Owner: Claude (frontend)_ · What each feature does and why: `FEATURES.md` · Endpoints: `SCREENS.md` · Why it changed: `FRONTEND_PLAN.md`

This is the reference for building any frontend page. If a page disagrees with this file, the page is wrong. Where a wireframe in §4 disagrees with §1 or §2, §1 and §2 win.

## 1. Design language

**A well-kept ledger.** Quiet ruled paper, one clear typeface, blue ink for what you can act on, and the accountant's double rule under a final total. Nothing decorative. `src/design.test.ts` and `src/theme.test.ts` guard most of these rules and name the file and line that breaks one.

### Type
- **One family,** IBM Plex Sans, served from our own site (`src/fonts.css`). Its digits all have the same width, so amounts line up without a monospaced font.
- **Seven sizes** (`TYPE_SCALE`): 12 captions and axes · 13 labels · 14 body · 16 panel titles · 20 figures in a panel, dialog titles · 28 page titles · 44 the one hero number.
- **Five icon sizes** (`ICON_SCALE`): 14, 16, 18, 20, 24.
- Sentence case. No uppercase, letter-spaced labels.

### Colour
Only tokens from `src/theme.ts`, never a hex value in a page. Each has one job:

| Token | Job |
|---|---|
| `accent` | You can act on this, or you are here: links, selection, focus |
| `positive` | Money coming in, a gain, a check that passed |
| `negative` | Trouble: over budget, a loss, an error, deleting. **Not** ordinary spending |
| `warning` | Worth a look |
| `ink` | Everything else, ordinary spending and neutral meters included |
| `muted` / `faint` | Secondary text / icons and marks only, never text |

- Every token has a light and a dark value. `COLORS.x` is a `var(--cs-x)` reference, so components never branch on the theme. The user picks System, Light or Dark in Settings (stored under `cs-mode`; a script in `index.html` applies it before the first paint).
- For partial opacity use `tint(COLORS.x, 0.5)`. MUI's `alpha()` and hex suffixes don't work on a CSS variable.
- Dark is selected, not inverted. Text pairs clear 4.5:1 and marks 3:1 in both.
- `CATEGORY_PALETTE` is a validated colour-blind-safe order. Don't reorder or extend it by eye, and re-run the dataviz validator for both modes before changing it (surfaces `#FFFFFF` and `#191E27`). Category colours come from `categoryColors()`, asset classes from `ASSET_CLASSES`.

### Money
- Whole rupees, or exactly two decimals. Never ₹23.6. Use the helpers in `src/lib/format.ts`.
- A final total gets a rule above and a double rule below (`totalSx`, or `Stat size="hero"`). Only the one figure a page or list adds up to.

### Surfaces and lists
- Thin borders, no shadow on cards, small radii. Lists are ruled rows, not boxes or stripes, and the last row has no rule.
- `Badge` only where there's something to act on or know. Facts go in the meta line, joined by " · ".
- Links are accent, underlined on hover, with no "→". An arrow between two values (40 → 45) is fine.
- One filter control: `Segmented` for a few choices, small selects for the rest. Small fields are 14px text and 36px tall, and 16px text on touch screens so phones don't zoom in.
- Keyboard focus is one ring everywhere (`:focus-visible` in `index.css`).

### Layout
- Pages render inside `DashboardLayout` and never wrap themselves. Start with `<PageHeader title subtitle actions />`, then `<Panel>`s in a grid with `gap: 3`, one column below `lg`.
- Key figures go in `Stat`s inside `statStripSx`: in a row on desktop, two to a row on phones, with any percentage below its number.
- Tabs inside a page: `PageTabs`, with the tab in the URL (`?tab=`).
- **Reuse:** `PageHeader`, `Panel`, `PageTabs`, `Segmented`, `Stat` + `Delta`, `Meter`, `NoteRow`, `Badge`, `Load`, `EmptyState`, `ErrorNotice`, `FormDialog`, `ConfirmDialog`, `RowMenu`, `MoneyField`, `PasswordField`, `CategoryDot`, `MonthSwitcher`, and `src/components/styles.ts`.

### Charts
- Bars for monthly totals, never a curve: a curve draws values between months that never existed. Lines only for something that builds up day by day.
- Spread `axis`, `tooltip` and `rupeeAxis(highest)` from `components/chart.ts`. `rupeeAxis` picks round steps, so a label is never a rounded lie.

### Copy
Sentence case, short plain sentences, no exclamation marks, no unexplained jargon. Errors say what to do next. Empty states say what the page is for and offer the one action that fills it.

## 2. Motion

**Things move only when the user's place or their money changes.** Everything else sits still. When in doubt, leave the animation out.

### Tokens: `src/lib/motion.ts`

| Token | Value | For |
|---|---|---|
| `DURATION.quick` | 120 ms | Hover, press, anything leaving |
| `DURATION.move` | 220 ms | Pages, months, tabs, dialogs, opening and closing |
| `DURATION.settle` | 450 ms | Numbers, meters, charts |
| `EASE` | `cubic-bezier(0.2, 0, 0, 1)` | Everything |
| `GRACE` | 150 ms | A shorter wait shows nothing: no placeholder, no dimming |
| `LANDED` | 1400 ms | How long a new row stays tinted |

The MUI theme uses the same values, so dialogs, menus and `Collapse` already match. `index.css` mirrors them, and a test checks that it does.

### What moves

| When the user… | This happens | With |
|---|---|---|
| Opens another page | It fades in once, as a whole | `PageTransition`, in the layout only |
| Changes month, year, tab or step | The sheet slides 16px in from the side they're heading to | `<Sheet at={…}>`, with `name` for tabs |
| Picks a tab, filter or menu item | One 2px marker slides to it | `Segmented`, `PageTabs`, `useMarker` |
| Opens or closes something | It unfolds in place. Table groups open at once, because table rows can't fold | `Collapse` |
| Adds, edits, deletes or imports money | Numbers roll from old to new, bars follow, the new row is tinted | `Stat`, `Meter`, `useLanded()` |
| Sees a chart or bar for the first time | It draws once, not again until a reload | `useChartMotion(data)`, `useEntered(useDrawIn())` |
| Hovers | Colour only | |

### Rules
1. **Another month or filter isn't a money change.** The numbers swap, they don't roll.
2. **Never:** panels arriving one by one, a number counting up from a value that was never true, placeholders on a page already seen, loops, bounces, lifts, pop-ins, ripples.
3. **Charts:** pass `useChartMotion` the object from the API and wrap the chart in `memo()`. recharts replays its animation, and hides its labels meanwhile, for every new array.
4. **Row tint** (`cs-landed`) is for rows on paper, not whole cards.
5. **Toasts** only for what the page doesn't already show, and for Undo.
6. **Reduced motion:** slides become a 120 ms fade, everything else appears in place. This is handled in `index.css` and `useReducedMotion()`.
7. A `position: fixed` element inside a page needs a MUI `Portal`, or a slide's transform anchors it to the page.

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
 ① Source ─── ② Upload ─── ③ Review ─── ④ Done          (small stepper)

┌ Lock icon ─ Your files stay with you ─────────────────────────────────┐
│ Statements are read on your own server and deleted right after.       │
│ Nothing is sent to banks, apps or AI services.                        │
└───────────────────────────────────────────────────────────────────────┘

BANK ACCOUNTS
┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│ [HD] HDFC    │ │ [SB] SBI     │ │ [IC] ICICI   │ │ [AX] Axis    │  monogram tile
│ XLS · CSV    │ │ XLS · PDF    │ │ XLS · PDF    │ │ CSV · XLS    │  formats
└──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘
CREDIT CARDS        UPI APPS          INVESTMENTS               OTHER
…                   Google Pay …      CAMS/KFintech CAS         Any CSV or Excel
                                      "All your mutual funds,   "Map the columns
                                       from every app"           yourself"
```

- Source cards: `Panel`-like tiles (border, radius 6, padding 2), 4 per row on desktop, 2 on phones. A monogram square (2 letters, `COLORS.bg` fill) instead of bank logos (no logos: we don't use other companies' branding). Hover: border → `faint`. `?kind=investment` scrolls to and highlights the Investments group.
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

- Drop zone: dashed `border` 1.5px, radius 6. On drag-over the border goes `accent` and the background `accentSoft` (`DURATION.quick`). After a file is picked, show the file chip (name, size, ✕).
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

- Summary strip numbers use `AnimatedNumber`, so they roll when rows change.
- The filter is a `Segmented` with counts. It scrolls sideways on phones.
- Row: description is editable inline (click → text field). Raw narration underneath in 12px `muted`, truncated with a tooltip for the full text. Category picker: a compact select with the category dot. Under it, the reason ("your rule", "used before", "keyword", "guess · 62%") in 12px `muted`. Rows with no category show an amber "Needs a category" label.
- Duplicates and transfers get a `Badge` with a tooltip explaining why ("Same amount and UPI ref as a transaction on 13 Apr"). Skipped rows are at 55% opacity, with an "Include" toggle.
- Changing a row's category to X when other rows share its `merchant_key` shows a toast: "Apply Food & Dining to 8 more Swiggy rows?" with actions **Apply** and **Always**. Always also creates a rule.
- Bulk bar: fixed to the bottom of the content area, ink background, settles in like a dialog (`cs-lift`), shows when ≥1 row is selected.
- "Import N transactions" is disabled while any included row needs a category. The tooltip says why, and clicking the summary's "17 need a category" switches to that filter.
- After commit: replace the page body with the Done state:

```
            ✓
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

Pattern in semibold uppercase, as typed in statements. Rule dialog: pattern, category, "Show as" (optional rename), checkbox "Also apply to my existing transactions" (the toast afterwards says how many changed). Add/remove animates with `Collapse`.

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
│   Food & Dining is up 48%          │   │ Netflix      monthly  ₹649   ₹7,788/yr│
│   ₹3,200 above your 3-month avg…   │   │ Spotify ↑17% monthly  ₹139   ₹1,668/yr│
│   See transactions             ✕   │   │ …                                     │
│                                    │   │ 7 subscriptions · ₹24,300 a year      │
└────────────────────────────────────┘   └───────────────────────────────────────┘
```

- Status dot colours: good = `positive`, fair = `warning`, poor = `negative`, unknown = `faint` (with "Import more data to see this").
- The needs/wants/savings bar is a three-segment stacked bar with target ticks.
- Insights are ruled `NoteRow`s: a severity icon, a semibold title, a muted body, an action link, and a dismiss ✕ that folds the row away (toast "Hidden. [Undo]").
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
│ [██████████ equity ████████|███ debt ███|█ gold █]  actual      │ │   2 regular plans · ~₹4,800/yr  │
│ [·········· target ·····60%·|····30%····|··10%··]   target ticks │ │   Reliance is 19% of equity     │
│ Equity   71%  ₹6.1L   +11 pts vs target                          │ │   Equity 11 pts above target    │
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

- **Insights panel** in the right column, above Investments: the top 2–3 insight cards (compact) and the savings-rate check, with "All insights".
- **First-run state:** when there are no transactions at all, replace the main grid with a welcome panel: "Start with a bank statement" (primary → `/import`), "Or add a transaction by hand" (secondary). Explain in one line that files stay private.
- Header gets a secondary **Import** button (outlined) next to Add transaction on desktop.

### 4.9 Polish for existing pages

- Transactions: reads filters from the URL (including `import_id`, which shows a removable "From one import" chip). Add/delete rows animate. Header gets an **Import** button. Imported rows show a small "imported" icon with a tooltip.
- Accounts: row menu gets "Import statement" (→ `/import?account_id=`).
- Deletes that can't be undone keep the ConfirmDialog.
- Session: a 401 from `getMe()` sends the user to `/login` (network errors don't).
- Routes are lazy-loaded (`React.lazy`), so the first load gets smaller. The Suspense fallback is a page-shaped skeleton.

### 4.10 Smart advice (features 1–6, `FEATURES.md` Track D)

The frontend never computes advice. It shows what `src/api/advice.ts` returns and explains it. Every component is in `src/components/advice/`.

**Shared rules for every advice surface**

- **Show the math.** Every advice view has a "How we got this" toggle (`SnapshotDetails`): a collapsible list of the snapshot numbers it used (income and its basis, spending, essentials, surplus, money in the bank, card dues, emergency-fund months, months of data), then the `assumptions` as a muted bullet list. It is closed by default. The label is a text button with a chevron that rotates (`DURATION.quick`).
- **Defaults are said out loud.** When the profile is not filled in (`profile_complete === false`, or `FinancialProfile.updated_at === null`), show `ProfileNudge`: a slim `COLORS.bg` row with an info icon, "These targets use defaults: a 6-month emergency fund and a salaried income.", and the link "Fill in your financial profile" (`/settings?tab=financial-profile`). The compact variant is one line, for Overview.
- **Not enough data means saying so.** When `months_of_data < 3`, or a next move comes back with no moves, show `NotEnoughData`: "Import at least 3 months of transactions to see this." plus the button **Import a statement** (→ `/import`). Never show a guess.
- **Guardrail footnote** (`AdviceFootnote`) under the Next move and What if tabs, 12px `muted`: "Rules of thumb from your own numbers, not investment, tax or legal advice. We suggest kinds of places for money, never specific products."
- **Words:** amounts via `formatRupees`, ranges compact (`₹58–66k` via `formatINRCompact` on both ends). Write "money in the bank", not "liquid balance". "Surplus" is the one jargon word, with its meaning next to it the first time: "₹18,000 left after spending".

#### Feature 1: Next best move

**Overview panel** (`NextMovePanel`), full width, directly under the masthead and above the main grid. Hidden on the first-run state.

```
┌ Next move for November ────────────────────────────────── See the plan   ┐
│ ₹18,000                         ① Clear your ICICI card bill      ₹4,200 │
│ to put to work this month       ② Top up the emergency fund       ₹8,000 │
│ Average of Sep–Nov: ₹1,22,000   ③ Goa trip                        ₹3,000 │
│ in, ₹88,000 out                 ④ Invest in debt, your underweight ₹2,800 │
│ [▓▓▓▓1▓▓▓|▓▓▓▓▓2▓▓▓▓▓|▓▓3▓|▓4]  (waterfall bar)                          │
│ ⓘ These targets use defaults…  Fill in your financial profile            │ (compact nudge, only when needed)
└──────────────────────────────────────────────────────────────────────────┘
```

- Two columns inside the panel at `md`+ (`1fr 1.6fr`), stacked below. Left: the surplus in 28px (`AnimatedNumber`), "to put to work this month" muted, then `surplus_basis` in 13px muted. Right: up to 4 steps. Each is a step number in a 22px circle, the title in 14px, and the amount right-aligned. Rows are 40px tall, with no dividers.
- **Waterfall bar** (`Waterfall`): one horizontal bar, 10px tall, split into one segment per move, widths proportional to `amount / surplus`. Steps are ordered, so segments use one hue from dark to light: `tint(COLORS.ink, [1, 0.72, 0.5, 0.34, 0.22][step - 1])`, with 2px surface gaps and 4px rounded outer ends. Any surplus left unallocated is a `COLORS.border` segment at the end. Each segment carries its step number underneath in 12px `muted`, so colour is never the only cue. It draws once (`useDrawIn`). Hover on a segment shows a tooltip with the title and amount.
- **Spend-less case** (the only move is `spend_less`): the left side says "₹4,200 short this month" in `COLORS.negative`, and the right side shows that move's title, reason and action link. No waterfall bar.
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
│    Pay card bill                                                         │
├──────────────────────────────────────────────────────────────────────────┤
│ ②  Top up the emergency fund                                      ₹8,000 │
│    Into: Savings account or a liquid fund                                │
│    [▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░]  ₹1,42,000 of ₹2,10,000                        │
│    …                                                                     │
└──────────────────────────────────────────────────────────────────────────┘
Assumptions (muted list) · footnote
```

- The top panel is the summary, the waterfall and the `SnapshotDetails` toggle (fetches `getSnapshot` for the same month). The steps sit in one `Panel` with dividers between them, in reading order. Each step: number circle, title 14px semibold, amount right, "Into: {destination}" 13px muted, `reason` 14px ink, an optional `Meter` with "₹x of ₹y" in 12px, and the optional action link.
- When the month changes, the old sheet stays until the new one is ready, then slides (`Sheet`).

#### Feature 2: Month-end forecast

`ForecastPanel` takes `variant: "overview" | "budgets"`. It shows for the current month and for future months. For past months it renders nothing, since the API returns 422 there.

```
┌ Month-end forecast ──────────────────────────────────────── Budgets   ┐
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

- **Headline:** `projected_spend` in 28px (`AnimatedNumber`) plus "likely by {last day}". Under it: the range and `spent_so_far`. On the right, a budget status with an icon and label (never colour alone): projected over `budget_total` → `negative` "▲ ₹4,000 over budget"; at 95–100% → `warning` "Close to your budget"; under → `positive` "₹3,000 under budget". When budgets don't cover every category it says so: "Budgeted categories: close to the limit"; no budgets → muted "No budget set", linking to `/budgets`.
- **Chart** (recharts `ComposedChart`, one y-axis, height 200 on Overview and 240 on Budgets). x = day of month, with ticks every 7 days. y = cumulative ₹ with `rupeeAxis` ticks and a recessive grid (`COLORS.border`, horizontal only).
  - **Spent** (`actual`): `COLORS.ink`, 2px solid, no dots.
  - **Projected** (`projected`): `COLORS.ink`, 2px, `strokeDasharray="4 4"`, starting at today's actual so the two join.
  - **Range band:** an `Area` between low and high after today, `tint(COLORS.ink, 0.14)` fill, no stroke. The contract gives the range only at month end, so the UI fans it out linearly from today's actual: `band(d) = actual_today + (projected(d) − actual_today) × (low or high − actual_today) / (projected_end − actual_today)`.
  - **Budget:** a `ReferenceLine` at `budget_total` with `COLORS.faint` 1px dashes and a muted label "Budget ₹58,000" at the right. **Today:** a vertical `ReferenceLine` in `COLORS.border`, labelled "Today".
  - A legend row under the chart (Spent, Projected, as in Home's cash-flow legend), plus a direct end label on the projected line in 12px `ink`. Tooltip: a crosshair, then the date, "Spent ₹x" or "Projected ₹x", and on the last day the range. Animation per §2 rule 3.
- **Upcoming bills:** "Due in the next 14 days" with `upcoming` rows (category dot, description and date, the amount right). Overview shows 3 plus "Show N more" (expands with `Collapse`). Budgets shows them all.
- **Budgets variant:** it goes between the "left to spend" panel and the budget list. Budget rows also use `by_category`: the meter's tick moves from "even pace today" to the projected month-end amount (one tick, never two; the subtitle becomes "The tick on each bar is where you're likely to end the month."; past months keep the even-pace tick), and when the projection passes the budget, a line under the meter "On pace for ₹5,600 by month end" in `warning`, or in `negative` once it passes 100%. The `method` text goes in 12px muted under the chart.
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

- Label column 220px at `md`+ (stacked on phones), field, helper text in 13px muted. Choices are `Segmented`.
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
- **Running it:** call `runWhatIf` 300 ms after the last change (debounced), and once on mount with no changes. Keep the last result on screen while a new one runs. Numbers roll, because the user changed the money. If an earlier request finishes after a later one, ignore it.
- **Compare strip** (`statStripSx`): Left each month, Emergency fund at the horizon, Invested at the horizon. Each shows "baseline → scenario" and a `Delta`-style difference under it. Equal values show just the one number.
- **Chart:** recharts `LineChart`, one y-axis, height 260. "Today's path" (`baseline`) in `COLORS.muted`, 2px, `strokeDasharray="4 4"`. "With changes" (`scenario`) in `COLORS.accent`, 2px solid. A legend, plus direct end labels (12px, ink text) with each line's last value. x ticks are years. Tooltip: a crosshair with the month, both values and the difference. With no changes ticked, the lines overlap, so show only "Today's path" and the hint "Tick a change on the left to compare."
- **Goals table** (`tableSx`): Goal, Today's path, With changes, and the difference: "2 months sooner" in `positive`, "3 months later" in `negative`, "Not within 5 years" in muted. The row for `goalId` gets a `COLORS.bg` background and scrolls into view.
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

- Rows: a checkbox, the category label, "typical ₹x · last month ₹y" in 13px muted (plus "· now ₹z" when a budget exists), an editable `MoneyField` holding `suggested`, and the `reason` in 12px muted. On phones the field moves under the label.
- Pre-ticked: categories with no budget yet. Categories that already have one start unticked, and when ticked the confirm button counts them as updates.
- Confirm is "Set N budgets". It calls `createBudget` for new ones and `updateBudget` for existing ones, then closes, refetches, and shows the toast "7 budgets set for December." If some calls fail, the dialog stays open on the failed rows with their errors.
- Empty (no suggestions): "Not enough history yet. Suggestions need at least one full month of spending."

#### Feature 6: Unusual charge alerts

**Overview** (`AlertsPanel`): first in the right column, above Spending by category. It **renders nothing when there are no alerts**, so it isn't an empty card.

```
┌ Check these charges (2) ──────────────────────────────┐
│   ⧉ Possible double charge at Swiggy                ✕ │
│     Two charges of ₹486, four minutes apart, 12 Nov.  │
│     See the charges                                   │
│   ₹ Bank fee: SMS alert charge                      ✕ │
└───────────────────────────────────────────────────────┘
```

- Each alert is a `NoteRow` like an insight: an icon by kind in `warning` (double charge: `ContentCopyOutlined`; unusual amount: `TrendingUpRounded`; large new merchant: `StorefrontOutlined`; fee: `ReceiptLongOutlined`), the title 14px semibold, the body in muted, and the `action` link. Show 3, with "Show N more" expanding the rest.
- ✕ dismisses it. The row folds away (`Collapse`), and the toast "Dismissed. [Undo]" calls `restoreAlert`.

**Transactions:** the page fetches `listAlerts()` once and maps transaction id → alert. A flagged row shows a 16px `warning` icon (`ErrorOutlineRounded`) after the description, with a tooltip of the alert's title and body. The row menu gains **Looks fine** (dismisses the alert, with the same toast and Undo). Alerts that fail to load hide the markers silently and don't block the list.

## 5. States every page must handle

| State | Look |
|---|---|
| First load | Nothing for 150 ms, then a skeleton in the real layout, no layout shift when data arrives |
| Empty | `EmptyState` with an icon, a one-line purpose and the one action that fills it |
| Error | `ErrorNotice` with Retry, in the panel that failed (other panels still work) |
| Coming back to a page | What it showed last, at once. Changes arrive in the background |
| Another month or filter | The old content stays until the new is ready. A long wait dims it |
| Mutation | Button shows "Saving…" and is disabled. Success → dialog closes and the change shows on the page (a toast only if it doesn't). Failure → message inside the dialog |
| Phone (360px) | One column, no horizontal page scroll (tables may scroll inside their panel), tap targets ≥ 40px |
