# Frontend plan

_Last updated 25 Dec 2026. Claude builds the frontend. Your part is the section called "Your pointers"._

## Where we are

**The redesign is built, tested and pushed to GitHub.** All eight steps under "Order of work" are done.

| | |
|---|---|
| Folder | `centsible-frontend`, next to this repo |
| Branch | `calm-consistent-ui`, built on `dark-mode-and-tests` |
| Saved | Committed and pushed on 26 Dec. Not merged into `main` yet |
| Tests | 116 pass, lint and build are clean. 52 checks in a real browser pass too |

### What's real and what's sample data

- **Uses your backend:** sign up, log in, log out, load your profile, change your name, delete your account.
- **Sample data:** everything else, including change password. It goes back to the start when you reload the page.

Switching a screen to the real API means changing one function in `src/api/`. The screen itself stays as it is.

### Not checked yet

- The new frontend with the real backend. The browser checks used a stand-in for login.
- Safari, Firefox and a real phone. Only Chromium has been tried, including at phone size.

### Known gaps

| Gap | Plan |
|---|---|
| "Deactivate account" works in the backend but has no button | Claude adds it to Settings, next to Delete account |
| `public/logo.png` is 1.4 MB, unused, and still ships with every build | Waits for your answer about the logo (question 4 below) |
| The 52 browser checks are scripts in a temporary folder, and a restart can wipe them | Turn them into proper tests in the repo |

### Pick up from here

1. ✅ **Saved.** Pushed on 26 Dec.
2. **Use it for a few days,** then write down your pointers and answer the four questions, both at the end of this file.
3. **Claude makes those changes,** plus the gaps above.
4. **Connect the screens one at a time** as each API is finished: categories first, then accounts, then transactions.

### Run it

On a new laptop, create the second folder first: run `git worktree add ../centsible-frontend calm-consistent-ui` in this repo, then `npm ci` in `centsible-frontend/frontend/smart-expense-tracker/`.

Your usual folder still shows the old frontend, so use both folders:

```bash
# 1. In this repo, in docker/
docker compose up -d backend
docker compose exec backend alembic upgrade head   # there's a newer migration you may not have run

# 2. In centsible-frontend/frontend/smart-expense-tracker/
npm run dev                                        # http://localhost:5173
```

Start only `backend`, not the whole stack: the old frontend's container uses the same port.

### Where things are written down

- How everything should look and move: `DESIGN.md`
- Which endpoint each screen needs: `SCREENS.md`
- How the code is organised: `CLAUDE.md`, "Frontend architecture"

## What was wrong

Checked by opening every page in light, dark and phone sizes, and by timing what happens on each click.

**Motion**
- Every visit to a page replays the whole entrance: grey placeholders, then panels rising one after another, then numbers counting up. Going back to Overview takes about **1 second** to settle, every single time. Other pages take about 1.3 seconds.
- Numbers start at 80% of the real value and count up. For half a second, a money app shows you a balance that isn't true.
- Pages forget their data as soon as you leave, which is why the placeholders keep coming back.

**It doesn't feel like one product**
- Amounts appear in three different typefaces, sometimes in the same panel, and text comes in **22 sizes**.
- The All / Expenses / Income filter looks one way on Overview and another on Transactions.
- Green means link, selected, success, income and "good" all at once, so it means nothing.
- Amounts are written as ₹23.6 and ₹5,68,504.4.
- Login and signup use a different style of field from the rest of the app.

**It looks generic**
- Cream paper, a bookish serif and forest green is a very common template look right now.
- Alerts, insights and checks are all the same box with a coloured stripe down the left.
- The browser tab still shows Vite's logo.

**Smaller things**
- Monthly totals are drawn as smooth curves, which invents values between the months.
- Fonts load from Google on every visit, although the app promises that nothing leaves your server.
- Overview is nine panels of equal weight, and on a phone it's five screens long.

## The idea

**A well-kept ledger.** Quiet ruled paper, one clear typeface, blue ink for what you can act on, and the accountant's double rule under a final total. Nothing decorative.

### Motion: things move only when your place or your money changes

Three speeds, one curve, used everywhere:

| Speed | For |
|---|---|
| **Quick**, 120 ms | Hover, press, and anything leaving |
| **Move**, 220 ms | Pages, months, tabs, dialogs, opening and closing |
| **Settle**, 450 ms | Numbers, bars and charts |

| When you… | This happens |
|---|---|
| Go to another page | The page fades in once, as a whole. Nothing inside it moves separately |
| Change month, year or tab | The sheet slides in slightly from the side you're heading towards, like turning a page |
| Choose a tab, filter or menu item | One marker slides to your choice. It's the same marker in the sidebar, the tabs and the filters |
| Open or close something | It unfolds where it is |
| Add, edit, delete or import money | The numbers roll from the old value to the new one, and their bars move with them. The new row is tinted for a moment so you can see where it landed |
| See a chart for the first time | It draws once. Not again until you reload |
| Hover | Colour only |

**What never happens:** panels arriving one by one, a number showing something that was never true, placeholders on a page you've already seen, or anything that loops, bounces, floats or grows. If your device asks for reduced motion, slides become short fades and everything else appears in place.

### Look

- **One typeface,** IBM Plex Sans, served from our own site. Its digits all have the same width, so amounts line up in columns and don't wobble when they change.
- **Seven text sizes:** 12, 13, 14, 16, 20, 28, 44.
- **Each colour has one job.** Blue: you can act on this, or you're here. Green: money coming in. Red: trouble, such as over budget or a loss. Amber: worth a look. Ordinary spending is plain ink, because spending isn't a mistake.
- **Money is always written the same way:** whole rupees, or exactly two decimals. A final total gets a rule above it and a double rule below.
- **Lists are ruled, not boxed.** No stripes.
- One filter control, one kind of field, one kind of link.

## Order of work

| | Step | Status |
|---|---|---|
| 1 | **Remember data between pages.** Show what we have at once, check for changes in the background, and forget everything at logout | ✅ |
| 2 | **One motion system,** replacing the entrance effects | ✅ |
| 3 | **Typeface, sizes and colours** in both light and dark | ✅ |
| 4 | **Money** written one way, with ledger totals | ✅ |
| 5 | **Lists, filters, links** made the same everywhere | ✅ |
| 6 | **Cash flow as bars** | ✅ |
| 7 | **Login and signup** matched to the app, and our own tab icon | ✅ |
| 8 | **Tests that guard the rules,** so a stray size or speed fails the build | ✅ |

### Before and after

Measured by script in Chromium, on sample data.

| | Before | After |
|---|---|---|
| Coming back to Overview: placeholders shown | 94 | **0** |
| Coming back to Overview: until the text stops changing | about 1,000 ms | **about 70 ms** |
| First visit to Transactions: until the text stops changing | 1,325 ms | 603 ms |
| First visit to Goals | 1,296 ms | 565 ms |
| First visit to Accounts | 1,289 ms | 320 ms |
| First visit to Budgets (its charts draw once) | 1,291 ms | 1,139 ms |
| Text sizes | 22 | 7 |

### Bugs found and fixed on the way
- Amounts such as ₹1.10 and ₹16.10 were rejected as invalid.
- Chart axes could show a rounded label that was wrong (₹1.05L written as ₹1.1L).
- A date with its time was cut off in the Add transaction form.
- With several unsaved edits on an import, one failing put all of them back.

## Changes that wait for the backend

| When | What changes on screen |
|---|---|
| Lesson 6 | Transactions: "Show older" instead of page numbers |
| Lesson 8 | Settings: "Log out of every device" |
| Checkpoint 2 | Settings: change password works for real |
| Milestone 2 | A demo account, and screens without a backend are hidden on the public site |
| Lesson 16 | Import: "Reading your statement…" while the worker runs, and a clear message when it fails |
| Lesson 23 | A place to ask questions |
| Every endpoint | Its screen switches from sample data to the real API |

## Ideas waiting for you

Layout changes are a matter of taste, so these are proposals:

1. **Overview** opens with three things only: your balance, this month in and out, and anything that needs attention. Everything else moves down or to its own page.
2. **Transactions** as a true ledger page: date, details and amount in columns, with a running total for each day.
3. **Phone:** the four main pages in a bar at the bottom, and a round "add" button within thumb reach.
4. **Your logo.** `public/logo.png` is purple with a $ sign, and the app is in rupees. It isn't used anywhere yet, and it hasn't been touched.

## Your pointers

_Write anything here, or just say it in chat. Rough is fine: "the X page feels slow", "I hate the Y"._

-

**Four questions that would help:**
1. When you open the app, what are the first three things you want to see?
2. Do you prefer more on the screen, or more space?
3. Which app, any app, feels good to use? What do you like about it?
4. Is the name Centsible staying, with "cents" in a rupee app? And do you want the purple logo?
