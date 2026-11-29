// In-memory stand-in for the advice engine (B-65 … B-71). Everything is computed from
// the same seeded store as ./index.ts and with the same month boundaries and helpers
// as ./mock-insights.ts, so the dashboard, Insights and advice never disagree. The
// rules are the spec: docs/FEATURES.md "Track D: Smart advice". ./advice.ts validates
// input and calls these.
import * as db from "./mock";
import { formatDate, formatINR } from "../lib/format";
import {
  BANK_FEE,
  CARD_INTEREST,
  CLASS_LABELS,
  DAY_MS,
  allocation,
  balanceAt,
  dateKey,
  detectRecurring,
  firstDataMonth,
  goalNeed,
  hasData,
  holdingInvested,
  holdingValue,
  isLiquidFund,
  localDay,
  localMonth,
  monthAt,
  portfolio,
  round1,
  round2,
  text,
  totals,
  type Detected,
  type Month,
} from "./mock-insights";
import type {
  AssetClass,
  BudgetSuggestion,
  Cadence,
  EmploymentType,
  FinancialProfile,
  FinancialProfileIn,
  FinancialSnapshot,
  MoneyMove,
  MonthForecast,
  NextBestMove,
  TransactionAlert,
  UpcomingBill,
  WhatIfChange,
  WhatIfRequest,
  WhatIfResult,
} from "./types";

// ---------------- State the real API would store per user ----------------

export const dismissedAlerts = new Set<string>();

// ---------------- Small helpers ----------------

const ASSET_CLASSES = Object.keys(CLASS_LABELS) as AssetClass[];

function median(values: number[]) {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Linear interpolation between the closest ranks, like numpy's default.
function percentile(values: number[], p: number) {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

const currentMonth = () => {
  const now = new Date();
  return monthAt(now.getMonth() + 1, now.getFullYear());
};
const monthIndex = (m: { month: number; year: number }) => m.year * 12 + m.month - 1;
const shortMonth = (m: Month) => m.start.toLocaleDateString("en-IN", { month: "short" });
const rangeLabel = (months: Month[]) =>
  months.length === 0 ? "" : months.length === 1 ? shortMonth(months[0]) : `${shortMonth(months[0])}–${shortMonth(months[months.length - 1])}`;
const expenseCategories = () => db.categories.filter((c) => c.type === "expense");
const essentialIds = () => new Set(expenseCategories().filter((c) => c.necessity === "high").map((c) => c.id));
const cardLabel = (account: (typeof db.accounts)[number]) => (account.institution ? account.institution.replace(/ Bank$/, "") : account.name);

// ---------------- Financial profile (B-66) ----------------

const defaultEmergencyMonths = (employment: EmploymentType | null) => (employment === "self_employed" || employment === "business" ? 9 : 6);

export function getProfile(): FinancialProfile {
  const p = db.financialProfile;
  return { ...p, emergency_months_target: p.updated_at === null ? defaultEmergencyMonths(p.employment) : p.emergency_months_target };
}

export function saveProfile(input: FinancialProfileIn): FinancialProfile {
  const { birth_year, dependents, employment, risk_comfort, tax_regime, emergency_months_target, monthly_income_override } = input;
  Object.assign(db.financialProfile, {
    birth_year,
    dependents,
    employment,
    risk_comfort,
    tax_regime,
    emergency_months_target,
    monthly_income_override,
    updated_at: new Date().toISOString(),
  });
  return getProfile();
}

// ---------------- Snapshot (B-65) ----------------

// The months every average is taken over: the 3 calendar months before the selected
// one (for December, September to November), as far as they are on record. Months
// further ahead than next month have no data of their own yet, so they use next
// month's window.
function anchorMonth(month: number, year: number) {
  const next = monthAt(currentMonth().month, currentMonth().year, 1);
  const selected = monthAt(month, year);
  return selected.key > next.key ? next : selected;
}

function basisMonths(month: number, year: number): Month[] {
  const anchor = anchorMonth(month, year);
  const first = firstDataMonth();
  return [3, 2, 1].map((i) => monthAt(anchor.month, anchor.year, -i)).filter((m) => hasData(m, first));
}

// A salary: one income description in every month of the window, at a steady amount.
function detectSalary(months: Month[]): number | null {
  if (months.length < 2) return null;
  const keys = new Set(months.map((m) => m.key));
  const groups = new Map<string, { months: Set<string>; amounts: number[]; latest: { date: string; amount: number } }>();
  for (const t of db.transactions) {
    if (t.type !== "income" || !keys.has(localMonth(t.date))) continue;
    const key = t.description.trim().toLowerCase();
    const g = groups.get(key) ?? { months: new Set<string>(), amounts: [], latest: { date: t.date, amount: t.amount } };
    g.months.add(localMonth(t.date));
    g.amounts.push(t.amount);
    if (t.date > g.latest.date) g.latest = { date: t.date, amount: t.amount };
    groups.set(key, g);
  }
  let best: number | null = null;
  for (const g of groups.values()) {
    const steady = (Math.max(...g.amounts) - Math.min(...g.amounts)) / Math.max(...g.amounts) <= 0.15;
    if (g.months.size === months.length && steady && (best === null || g.latest.amount > best)) best = g.latest.amount;
  }
  return best;
}

interface Basis {
  snapshot: FinancialSnapshot;
  months: Month[]; // the window the averages come from
  range: string; // "Aug–Oct"
  byCategory: Map<number, number>; // average monthly spend per category over the window
  cashLike: number; // bank + cash + wallets at the snapshot date
  liquidFunds: number;
  averageIncome: number;
}

function buildBasis(month: number, year: number): Basis {
  const now = new Date();
  const profile = getProfile();
  const selected = monthAt(month, year);
  const months = basisMonths(month, year);
  const n = months.length;
  const monthTotals = months.map((m) => totals(m.key));

  const byCategory = new Map<number, number>();
  for (const t of monthTotals) t.byCategory.forEach((amount, id) => byCategory.set(id, (byCategory.get(id) ?? 0) + amount / n));
  const essentials = essentialIds();
  let essential = 0;
  byCategory.forEach((amount, id) => {
    if (essentials.has(id)) essential += amount;
  });

  const averageIncome = n ? monthTotals.reduce((s, t) => s + t.income, 0) / n : 0;
  const expenses = n ? monthTotals.reduce((s, t) => s + t.expenses, 0) / n : 0;
  const override = profile.monthly_income_override;
  const salary = detectSalary(months);
  const income = override !== null ? override : averageIncome;
  const surplus = income - expenses;

  // Balances on the last day of the month, or today for this month and later ones.
  const asOf = selected.end < now ? selected.end : now;
  const cashLike = db.accounts
    .filter((a) => a.type === "bank" || a.type === "cash" || a.type === "wallet")
    .reduce((s, a) => s + balanceAt(a.id, asOf), 0);
  const liquidFunds = db.holdings.filter(isLiquidFund).reduce((s, h) => s + holdingValue(h), 0);
  const liquid = Math.max(0, cashLike + liquidFunds);
  const cardDues = db.accounts.filter((a) => a.type === "credit_card").reduce((s, a) => s + Math.max(0, -balanceAt(a.id, asOf)), 0);

  const { byClass, total } = allocation();
  const byClassRecord = Object.fromEntries(ASSET_CLASSES.map((c) => [c, round2(byClass.get(c) ?? 0)])) as Record<AssetClass, number>;

  const first = firstDataMonth();
  const anchor = anchorMonth(month, year);
  const monthsOfData = first ? Math.max(0, monthIndex(anchor) - monthIndex({ month: Number(first.slice(5, 7)), year: Number(first.slice(0, 4)) })) : 0;

  const recurringMonthly = detectRecurring(asOf).reduce((s, r) => s + r.annual_cost / 12, 0);
  const goalsMonthly = db.goals.filter((g) => g.saved_amount < g.target_amount).reduce((s, g) => s + goalNeed(g, now).perMonth, 0);

  return {
    snapshot: {
      month,
      year,
      income_monthly: round2(income),
      income_basis: override !== null ? "profile" : salary !== null ? "salary_detected" : "average",
      expenses_monthly: round2(expenses),
      essential_monthly: round2(essential),
      surplus_monthly: round2(surplus),
      savings_rate: income > 0 ? round1((surplus / income) * 100) : null,
      liquid_balance: round2(liquid),
      card_dues: round2(cardDues),
      investments_value: round2(total),
      investments_by_class: byClassRecord,
      emergency_months: essential > 0 ? round1(liquid / essential) : null,
      recurring_monthly: round2(recurringMonthly),
      goals_monthly_needed: round2(goalsMonthly),
      months_of_data: monthsOfData,
    },
    months,
    range: rangeLabel(months),
    byCategory,
    cashLike,
    liquidFunds,
    averageIncome,
  };
}

export function snapshot(month: number, year: number): FinancialSnapshot {
  return buildBasis(month, year).snapshot;
}

// ---------------- Next best move (B-67) ----------------

// Kinds of places for money, never products (SEBI: naming a fund is investment advice).
const DESTINATIONS: Record<AssetClass, string> = {
  equity: "Equity funds, such as a broad index fund",
  debt: "Debt funds or PPF",
  gold: "Gold ETFs or gold funds",
  hybrid: "Hybrid funds",
  real_estate: "REITs",
  cash: "A savings account or a liquid fund",
  crypto: "Crypto",
  other: "Long-term investments",
};

const EMERGENCY_SHARE = 0.6; // at most this much of the surplus goes to the emergency fund each month
const SHORT_TERM_MONTHS = 36; // goals due within 3 years get their own step
const isEmergencyGoal = (name: string) => /emergency/i.test(name);

function surplusBasis(b: Basis) {
  const s = b.snapshot;
  if (b.months.length === 0) return "No full months on record yet";
  const out = `${formatINR(Math.round(s.expenses_monthly))} out`;
  if (s.income_basis === "profile") return `Take-home from your profile: ${formatINR(Math.round(s.income_monthly))} in. Average of ${b.range}: ${out}`;
  return `Average of ${b.range}: ${formatINR(Math.round(s.income_monthly))} in, ${out}`;
}

function moveAssumptions(b: Basis, profile: FinancialProfile): string[] {
  const s = b.snapshot;
  const essentials = expenseCategories()
    .filter((c) => c.necessity === "high")
    .map((c) => c.name);
  const targetSource = profile.updated_at === null ? "default for a salaried income" : "from your profile";
  const target = Object.entries(portfolio.target)
    .filter(([, pct]) => pct > 0)
    .map(([cls, pct]) => `${pct}% ${CLASS_LABELS[cls as AssetClass].toLowerCase()}`)
    .join(", ");
  const income =
    s.income_basis === "profile"
      ? "Income is the monthly take-home from your profile."
      : s.income_basis === "salary_detected"
        ? `Income is your average over ${b.range}, including a regular salary we found.`
        : `Income is your average over ${b.range}. We didn't find a regular salary.`;
  return [
    income,
    `Essentials are the categories marked Essential: ${essentials.join(", ")}.`,
    "Card interest is about 36–42% a year, more than any investment earns.",
    `Emergency fund target: ${profile.emergency_months_target} months of essentials (${targetSource}).`,
    `At most ${EMERGENCY_SHARE * 100}% of the surplus goes to the emergency fund each month, so investing doesn't stop.`,
    "Money for goals due within 3 years goes somewhere safe, not into shares.",
    "A goal named like an emergency fund is covered by the emergency fund step.",
    `Target mix: ${target || "not set"}. You can change it on Investments.`,
  ];
}

// Surplus ≤ 0: one move, at the category furthest above its usual level.
function spendLess(b: Basis, surplus: number): MoneyMove {
  const first = firstDataMonth();
  const start = b.months[0];
  const before = [6, 5, 4, 3, 2, 1].map((i) => monthAt(start.month, start.year, -i)).filter((m) => hasData(m, first));
  const beforeTotals = before.map((m) => totals(m.key).byCategory);
  const rows = expenseCategories()
    .map((c) => {
      const recent = b.byCategory.get(c.id) ?? 0;
      const usual = beforeTotals.length ? median(beforeTotals.map((t) => t.get(c.id) ?? 0)) : null;
      return { c, recent, usual, over: usual === null ? 0 : recent - usual };
    })
    .filter((r) => r.recent > 0);
  const above = rows.filter((r) => r.over > 0).sort((a, b2) => b2.over - a.over)[0];
  const pick = above ?? rows.filter((r) => r.c.necessity !== "high").sort((a, b2) => b2.recent - a.recent)[0] ?? rows.sort((a, b2) => b2.recent - a.recent)[0];
  const shortfall = Math.max(0, -surplus);
  const name = pick?.c.name ?? "your biggest category";
  const amount = pick ? Math.round(Math.min(pick.recent, Math.max(shortfall, pick.over, pick.recent * 0.1))) : shortfall;
  const gap = shortfall > 0 ? `You spent ${formatINR(shortfall)} more than you earned a month over ${b.range}.` : `Over ${b.range} you spent everything you earned.`;
  const why = above
    ? ` ${name} averaged ${formatINR(Math.round(above.recent))}, ${formatINR(Math.round(above.over))} above your usual ${formatINR(Math.round(above.usual ?? 0))}, so it's the first place to look.`
    : ` ${name} is your biggest category you can choose to spend less in, at ${formatINR(Math.round(pick?.recent ?? 0))} a month.`;
  const last = b.months[b.months.length - 1];
  return {
    step: 1,
    kind: "spend_less",
    title: `Spend less on ${name}`,
    amount,
    destination: `Less spending on ${name}`,
    reason: `${gap}${why} Saving or investing only works once spending is below income.`,
    progress: null,
    action: pick
      ? { label: `See ${name} spending`, to: `/transactions?category_id=${pick.c.id}&date_from=${dateKey(start.start)}&date_to=${dateKey(last.end)}` }
      : null,
  };
}

export function nextMove(month: number, year: number): NextBestMove {
  const b = buildBasis(month, year);
  const s = b.snapshot;
  const profile = getProfile();
  const surplus = Math.round(s.surplus_monthly);
  const result: NextBestMove = {
    month,
    year,
    surplus,
    surplus_basis: surplusBasis(b),
    moves: [],
    profile_complete: profile.updated_at !== null,
    assumptions: moveAssumptions(b, profile),
  };
  if (s.months_of_data < 3) return result;
  if (surplus <= 0) return { ...result, moves: [spendLess(b, surplus)] };

  const moves: Omit<MoneyMove, "step">[] = [];
  let left = surplus;
  const take = (want: number) => {
    const amount = Math.max(0, Math.min(left, Math.round(want)));
    left -= amount;
    return amount;
  };
  const essential = s.essential_monthly;

  // 1. A month of essentials in the bank.
  const buffer = take(essential - b.cashLike);
  if (buffer > 0) {
    moves.push({
      kind: "keep_buffer",
      title: "Keep a month of essentials in the bank",
      amount: buffer,
      destination: "Your savings account",
      reason: `Money in the bank is ${formatINR(Math.round(Math.max(0, b.cashLike)))}, less than one month of essentials (${formatINR(Math.round(essential))}). With a buffer, a surprise bill doesn't go on a card, so this comes first.`,
      progress: { current: Math.round(Math.max(0, b.cashLike)), target: Math.round(essential) },
      action: { label: "See accounts", to: "/accounts" },
    });
  }

  // 2. Card dues in full, biggest first.
  const now = new Date();
  const asOf = monthAt(month, year).end < now ? monthAt(month, year).end : now;
  const cards = db.accounts
    .filter((a) => a.type === "credit_card")
    .map((a) => ({ a, owed: Math.ceil(Math.max(0, -balanceAt(a.id, asOf))) }))
    .filter((c) => c.owed > 0)
    .sort((x, y) => y.owed - x.owed);
  for (const { a, owed } of cards) {
    const amount = take(owed);
    if (amount <= 0) continue;
    const rest = owed - amount;
    moves.push({
      kind: "pay_card_dues",
      title: `Clear your ${cardLabel(a)} card bill`,
      amount,
      destination: "Card bill payment",
      reason:
        "Card interest is about 36–42% a year, more than any investment earns, so clearing the bill beats saving or investing." +
        (rest > 0 ? ` This month's surplus covers ${formatINR(amount)} of the ${formatINR(owed)} due. Pay the rest from the bank if you can.` : ""),
      progress: null,
      action: { label: "See what's on the card", to: `/transactions?account_id=${a.id}` },
    });
  }

  // 3. Emergency fund up to target, at most 60% of the surplus.
  const target = profile.emergency_months_target * essential;
  const gap = target - s.liquid_balance - buffer;
  const cap = Math.floor(surplus * EMERGENCY_SHARE);
  const emergency = take(Math.min(gap, cap));
  if (emergency > 0) {
    const months = s.emergency_months ?? 0;
    moves.push({
      kind: "emergency_fund",
      title: "Top up the emergency fund",
      amount: emergency,
      destination: "Savings account or a liquid fund",
      reason:
        `You have about ${months} months of essentials set aside against a ${profile.emergency_months_target}-month target. It comes before goals and investing because it keeps a job loss or a big bill from becoming debt.` +
        (gap > cap ? ` We cap it at ${EMERGENCY_SHARE * 100}% of the surplus so investing doesn't stop.` : ""),
      progress: { current: Math.round(s.liquid_balance), target: Math.round(target) },
      action: { label: "See accounts", to: "/accounts" },
    });
  }

  // 4. Goals due within 3 years, soonest first.
  const goals = db.goals
    .filter((g) => g.saved_amount < g.target_amount && !isEmergencyGoal(g.name))
    .map((g) => ({ g, need: goalNeed(g, now) }))
    .filter(({ need }) => (need.target.getFullYear() - now.getFullYear()) * 12 + need.target.getMonth() - now.getMonth() <= SHORT_TERM_MONTHS)
    .sort((x, y) => x.g.target_date.localeCompare(y.g.target_date));
  for (const { g, need } of goals) {
    const amount = take(need.perMonth);
    if (amount <= 0) continue;
    const monthsAway = (need.target.getFullYear() - now.getFullYear()) * 12 + need.target.getMonth() - now.getMonth();
    const when = need.target.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    const partial = amount < need.perMonth ? ` This month's surplus covers ${formatINR(amount)} of it.` : "";
    moves.push({
      kind: "short_term_goal",
      title: `Save for ${g.name}`,
      amount,
      destination: monthsAway <= 12 ? "Savings account or a recurring deposit" : "A recurring deposit or a short-term debt fund",
      reason: need.overdue
        ? `Its date has passed with ${formatINR(need.remaining)} still to go.${partial} Finish it, or move the date on the Goals page.`
        : `Due ${when}, so it needs ${formatINR(need.perMonth)} a month.${partial} Money you need within 3 years goes somewhere safe, which is why goals come before long-term investing.`,
      progress: { current: g.saved_amount, target: g.target_amount },
      action: { label: "See goals", to: "/goals" },
    });
  }

  // 5. The rest is long-term money, into the most underweight asset class.
  const rest = take(left);
  if (rest > 0) {
    const { byClass, total } = allocation();
    const targets = ASSET_CLASSES.filter((c) => portfolio.target[c] > 0);
    const gaps = targets
      .map((cls) => ({ cls, actual: total > 0 ? ((byClass.get(cls) ?? 0) / total) * 100 : 0, target: portfolio.target[cls] }))
      .map((d) => ({ ...d, gap: d.actual - d.target }))
      .sort((x, y) => x.gap - y.gap);
    const under = gaps.find((d) => d.gap < 0);
    const label = under ? CLASS_LABELS[under.cls] : null;
    moves.push({
      kind: "long_term_invest",
      title: under ? `Invest in ${label!.toLowerCase()}, your underweight class` : "Invest for the long term",
      amount: rest,
      destination: under ? DESTINATIONS[under.cls] : "Your usual investments, in your target mix",
      reason:
        total <= 0
          ? `You haven't added any investments yet. Money you won't need for 5 years or more can grow in ${(under ? DESTINATIONS[under.cls] : DESTINATIONS.equity).toLowerCase()}.`
          : under
            ? `${label} is ${Math.round(under.actual)}% of your investments against a ${under.target}% target. Putting new money there moves you back to your mix without selling anything.`
            : "Your investments match your target mix, so keep adding in the same proportions. This is money you won't need for 5 years or more.",
      progress: null,
      action: { label: "See allocation", to: "/investments" },
    });
  }

  return { ...result, moves: moves.map((m, i) => ({ ...m, step: i + 1 })) };
}

// ---------------- Forecast (B-68) ----------------

const CADENCE_STEP: Record<Cadence, { months: number; days: number }> = {
  weekly: { months: 0, days: 7 },
  monthly: { months: 1, days: 0 },
  quarterly: { months: 3, days: 0 },
  yearly: { months: 12, days: 0 },
};

// Expected dates of a recurring payment between two day keys (inclusive), counted on
// from its last charge. Monthly bills keep their day, clamped to short months.
function occurrences(r: Detected, from: string, to: string): string[] {
  const out: string[] = [];
  const [ly, lm, ld] = r.last_date.split("-").map(Number);
  const step = CADENCE_STEP[r.cadence];
  for (let k = 1; k < 1000; k++) {
    let d: Date;
    if (step.months) {
      const first = new Date(ly, lm - 1 + k * step.months, 1);
      const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      d = new Date(first.getFullYear(), first.getMonth(), Math.min(ld, lastDay));
    } else d = new Date(ly, lm - 1, ld + k * step.days);
    const key = dateKey(d);
    if (key > to) break;
    if (key >= from) out.push(key);
  }
  return out;
}

function upcomingBills(recurring: Detected[], from: string, to: string): UpcomingBill[] {
  const latestAccount = new Map<string, { date: string; account_id: number | null }>();
  for (const t of db.transactions) {
    if (t.type !== "expense") continue;
    const key = t.description.trim().toLowerCase();
    const seen = latestAccount.get(key);
    if (!seen || t.date > seen.date) latestAccount.set(key, { date: t.date, account_id: t.account_id });
  }
  return recurring
    .flatMap((r) =>
      occurrences(r, from, to).map((due_date) => ({
        merchant_key: r.merchant_key,
        description: r.description,
        category_id: r.category_id,
        amount: r.amount,
        due_date,
        account_id: latestAccount.get(r.merchant_key)?.account_id ?? null,
      }))
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || b.amount - a.amount);
}

export function forecast(month: number, year: number): MonthForecast {
  const now = new Date();
  const todayKey = dateKey(now);
  const m = monthAt(month, year);
  const current = currentMonth();
  const days = m.end.getDate();
  // Days already behind us; today counts as done, so its spending is "actual".
  const done = m.key === current.key ? now.getDate() : m.key < current.key ? days : 0;
  const daysLeft = days - done;

  // What happened so far this month.
  const spentByDay = new Array<number>(days + 1).fill(0);
  const spentByCategory = new Map<number, number>();
  let incomeSoFar = 0;
  for (const t of db.transactions) {
    if (localMonth(t.date) !== m.key || new Date(t.date) > now) continue;
    if (t.type === "income") incomeSoFar += t.amount;
    else {
      spentByDay[Number(localDay(t.date).slice(8, 10))] += t.amount;
      spentByCategory.set(t.category_id, (spentByCategory.get(t.category_id) ?? 0) + t.amount);
    }
  }
  const spentSoFar = spentByDay.reduce((a, b) => a + b, 0);

  // Bills still due this month, from recurring detection. Expected dates count on from
  // each bill's last charge, so one expected today hasn't been charged yet: it's still
  // due, and goes on the next day of the chart so today's two values stay equal.
  const recurring = detectRecurring(now);
  const recurringKeys = new Set(recurring.map((r) => r.merchant_key));
  const isPast = m.key < current.key;
  const fromDay = isPast ? null : dateKey(new Date(m.year, m.month - 1, Math.max(1, done)));
  const bills = fromDay ? upcomingBills(recurring, fromDay, dateKey(m.end)) : [];
  const billsByDay = new Array<number>(days + 1).fill(0);
  const billsByCategory = new Map<number, number>();
  for (const bill of bills) {
    billsByDay[Math.min(days, Math.max(done + 1, Number(bill.due_date.slice(8, 10))))] += bill.amount;
    if (bill.category_id !== null) billsByCategory.set(bill.category_id, (billsByCategory.get(bill.category_id) ?? 0) + bill.amount);
  }
  const billsTotal = bills.reduce((s, bill) => s + bill.amount, 0);

  // Usual variable spending (everything that isn't a recurring bill) over the 3 full
  // months before this one: the median of their daily averages.
  const first = firstDataMonth();
  const history = [3, 2, 1].map((i) => monthAt(current.month, current.year, -i)).filter((h) => hasData(h, first));
  const historyKeys = new Set(history.map((h) => h.key));
  const dayTotals = new Map<string, number>();
  const monthVariable = new Map<string, number>();
  const categoryVariable = new Map<number, number>();
  for (const t of db.transactions) {
    if (t.type !== "expense" || recurringKeys.has(t.description.trim().toLowerCase())) continue;
    const key = localMonth(t.date);
    if (!historyKeys.has(key)) continue;
    const day = localDay(t.date);
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + t.amount);
    monthVariable.set(key, (monthVariable.get(key) ?? 0) + t.amount);
    categoryVariable.set(t.category_id, (categoryVariable.get(t.category_id) ?? 0) + t.amount);
  }
  const rate = median(history.map((h) => (monthVariable.get(h.key) ?? 0) / h.end.getDate()));

  // The likely range: the middle half (25th–75th percentile) of every stretch of
  // `daysLeft` consecutive days in those months.
  const series: number[] = [];
  for (const h of history) for (let d = 1; d <= h.end.getDate(); d++) series.push(dayTotals.get(dateKey(new Date(h.year, h.month - 1, d))) ?? 0);
  let low = rate * daysLeft;
  let high = rate * daysLeft;
  if (daysLeft > 0 && series.length >= daysLeft) {
    const sums: number[] = [];
    let run = series.slice(0, daysLeft).reduce((a, b) => a + b, 0);
    sums.push(run);
    for (let i = daysLeft; i < series.length; i++) {
      run += series[i] - series[i - daysLeft];
      sums.push(run);
    }
    low = Math.min(low, percentile(sums, 0.25));
    high = Math.max(high, percentile(sums, 0.75));
  }

  const fixed = spentSoFar + billsTotal;
  const projected = fixed + rate * daysLeft;

  // Cumulative series. Today has both values so the two lines join.
  const daily: MonthForecast["daily"] = [];
  let actual = 0;
  let projectedRun = 0;
  for (let d = 1; d <= days; d++) {
    actual += spentByDay[d];
    if (d === done) projectedRun = actual + (done === days ? billsByDay[d] : 0);
    if (d > done) projectedRun += rate + billsByDay[d];
    daily.push({
      date: dateKey(new Date(m.year, m.month - 1, d)),
      actual: d <= done ? round2(actual) : null,
      projected: !isPast && d >= done ? round2(projectedRun) : null,
    });
  }

  // Per category: what's spent, bills due, and its share of the usual variable spend.
  const variableTotal = [...categoryVariable.values()].reduce((a, b) => a + b, 0);
  const monthBudgets = db.budgets.filter((bg) => bg.month === month && bg.year === year);
  const by_category = expenseCategories()
    .map((c) => {
      const spent = spentByCategory.get(c.id) ?? 0;
      const share = variableTotal > 0 ? (categoryVariable.get(c.id) ?? 0) / variableTotal : 0;
      const proj = spent + (billsByCategory.get(c.id) ?? 0) + share * rate * daysLeft;
      const budget = monthBudgets.find((bg) => bg.category_id === c.id)?.amount ?? null;
      return { category_id: c.id, spent: round2(spent), projected: Math.round(proj), budget };
    })
    .filter((r) => r.spent > 0 || r.projected > 0 || r.budget !== null)
    .sort((a, b) => b.projected - a.projected);

  const inTwoWeeks = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14));
  const range = rangeLabel(history);
  const method =
    daysLeft === 0
      ? "The month is over, so this is what you spent."
      : `Bills still due this month, plus your usual daily spending (the median of ${range || "past months"}, about ${formatINR(Math.round(rate))} a day) for the ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left. The range is the middle half of past ${daysLeft}-day stretches.`;

  return {
    month,
    year,
    as_of: todayKey,
    spent_so_far: round2(spentSoFar),
    projected_spend: Math.round(projected),
    projected_low: Math.round(fixed + low),
    projected_high: Math.round(fixed + high),
    budget_total: monthBudgets.length ? round2(monthBudgets.reduce((s, bg) => s + bg.amount, 0)) : null,
    income_so_far: round2(incomeSoFar),
    projected_income: Math.round(Math.max(incomeSoFar, buildBasis(month, year).snapshot.income_monthly)),
    daily,
    by_category,
    upcoming: upcomingBills(recurring, todayKey, inTwoWeeks),
    method,
  };
}

// ---------------- What-if (B-69) ----------------

// Yearly returns per asset class. Stated in the assumptions; not a promise.
const RETURNS: Record<AssetClass, number> = { equity: 10, debt: 7, gold: 6, hybrid: 8.5, real_estate: 6, cash: 4, crypto: 0, other: 6 };

interface Plan {
  income: number;
  spend: Map<number, number>; // monthly, per category
  extraSip: number;
  stepUp: number; // % a year
  oneOffs: Map<number, number>; // month index (1 = next month) → ₹
}

interface Start {
  savings: number; // money in the bank after clearing card dues
  invested: Record<AssetClass, number>; // excluding liquid funds, which count as savings
  sip: Record<AssetClass, number>; // current monthly SIPs per class
  extraMix: Record<AssetClass, number>; // how extra SIPs split (target mix, fractions)
  essentials: Set<number>;
  goals: { id: number; name: string; remaining: number }[]; // in target-date order
  firstMonth: Month; // the month after the current one
  targetMonths: number; // emergency fund target from the profile
}

interface Outcome {
  surplus: number;
  savingsRate: number | null;
  emergencyMonths: number | null;
  invested: number;
  series: number[];
  goalDates: Map<number, string | null>;
}

function simulate(start: Start, plan: Plan, horizon: number): Outcome {
  const spend = [...plan.spend.values()].reduce((a, b) => a + b, 0);
  let essential = 0;
  plan.spend.forEach((amount, id) => {
    if (start.essentials.has(id)) essential += amount;
  });
  const surplus = plan.income - spend;
  const growth = Object.fromEntries(ASSET_CLASSES.map((c) => [c, Math.pow(1 + RETURNS[c] / 100, 1 / 12)])) as Record<AssetClass, number>;
  const value = { ...start.invested };
  const baseSip = ASSET_CLASSES.reduce((s, c) => s + start.sip[c], 0);
  const goals = start.goals.map((g) => ({ ...g, left: g.remaining }));
  const goalDates = new Map<number, string | null>(goals.map((g) => [g.id, null]));
  let savings = start.savings;
  const safetyNet = Math.max(start.targetMonths * essential, start.savings);
  const series: number[] = [];

  for (let t = 1; t <= horizon; t++) {
    const multiplier = Math.pow(1 + plan.stepUp / 100, Math.floor((t - 1) / 12));
    const sipDue = (baseSip + plan.extraSip) * multiplier;
    savings += surplus - (plan.oneOffs.get(t) ?? 0);
    // SIPs come out of savings; when savings run out, they pause.
    const sipPaid = Math.max(0, Math.min(sipDue, savings));
    savings = Math.max(0, savings - sipPaid);
    const paidShare = sipDue > 0 ? sipPaid / sipDue : 0;
    let total = 0;
    for (const c of ASSET_CLASSES) {
      const sip = (start.sip[c] + plan.extraSip * start.extraMix[c]) * multiplier * paidShare;
      value[c] = value[c] * growth[c] + sip;
      total += value[c];
    }
    // Goals take what's left this month, soonest date first. That money is set aside
    // for the goal, so it leaves the safety net.
    let toGoals = Math.max(0, Math.min(surplus - sipPaid, savings));
    for (const g of goals) {
      if (g.left <= 0 || toGoals <= 0) continue;
      const put = Math.min(g.left, toGoals);
      g.left -= put;
      toGoals -= put;
      savings -= put;
      if (g.left <= 1e-6) {
        const end = monthAt(start.firstMonth.month, start.firstMonth.year, t - 1).end;
        goalDates.set(g.id, dateKey(end));
      }
    }
    // New money beyond the safety net is long-term money, invested at the target mix
    // (the last step of the next-move waterfall). The safety net is the emergency
    // target, or what's in the bank today if that's more, so today's money isn't moved.
    const excess = savings - safetyNet;
    if (excess > 0) {
      savings = safetyNet;
      total = 0;
      for (const c of ASSET_CLASSES) {
        value[c] += excess * start.extraMix[c];
        total += value[c];
      }
    }
    series.push(total);
  }
  return {
    surplus,
    savingsRate: plan.income > 0 ? round1((surplus / plan.income) * 100) : null,
    emergencyMonths: essential > 0 ? round1(savings / essential) : null,
    invested: series.length ? series[series.length - 1] : ASSET_CLASSES.reduce((s, c) => s + value[c], 0),
    series,
    goalDates,
  };
}

function applyChanges(base: Plan, changes: WhatIfChange[], firstMonth: Month): Plan {
  const plan: Plan = { ...base, spend: new Map(base.spend), oneOffs: new Map(base.oneOffs) };
  for (const c of changes) {
    if (c.kind === "cut_category") {
      const now = plan.spend.get(c.category_id);
      if (now !== undefined) plan.spend.set(c.category_id, now * (1 - c.pct / 100));
    } else if (c.kind === "change_income") plan.income = Math.max(0, plan.income * (1 + c.pct / 100));
    else if (c.kind === "add_sip") plan.extraSip += c.amount;
    else if (c.kind === "sip_step_up") plan.stepUp = c.pct;
    else if (c.kind === "one_off_purchase") {
      const [y, mo] = c.month.split("-").map(Number);
      const t = Math.max(1, monthIndex({ month: mo, year: y }) - monthIndex(firstMonth) + 1);
      plan.oneOffs.set(t, (plan.oneOffs.get(t) ?? 0) + c.amount);
    }
  }
  return plan;
}

export function whatIf(request: WhatIfRequest): WhatIfResult {
  const horizon = request.horizon_months;
  const current = currentMonth();
  const b = buildBasis(current.month, current.year);
  const s = b.snapshot;
  const firstMonth = monthAt(current.month, current.year, 1);

  // Monthly SIP per class, estimated the same way as mock-insights' estimatedMonthlySip
  // (what's been put into each imported fund, spread over 3 years, rounded to ₹500).
  const sip = Object.fromEntries(ASSET_CLASSES.map((c) => [c, 0])) as Record<AssetClass, number>;
  for (const h of db.holdings) {
    if (h.source === "import" && h.asset_type === "mutual_fund" && !isLiquidFund(h)) {
      sip[h.asset_class] += Math.max(500, Math.round(holdingInvested(h) / 36 / 500) * 500);
    }
  }
  const sipTotal = ASSET_CLASSES.reduce((n, c) => n + sip[c], 0);
  const targetTotal = ASSET_CLASSES.reduce((n, c) => n + portfolio.target[c], 0);
  const extraMix = Object.fromEntries(
    ASSET_CLASSES.map((c) => [c, targetTotal > 0 ? portfolio.target[c] / targetTotal : c === "equity" ? 1 : 0])
  ) as Record<AssetClass, number>;

  const invested = Object.fromEntries(ASSET_CLASSES.map((c) => [c, 0])) as Record<AssetClass, number>;
  for (const h of db.holdings) if (!isLiquidFund(h)) invested[h.asset_class] += holdingValue(h);

  const goals = db.goals
    .filter((g) => g.saved_amount < g.target_amount)
    .sort((x, y) => x.target_date.localeCompare(y.target_date))
    .map((g) => ({ id: g.id, name: g.name, remaining: g.target_amount - g.saved_amount }));

  const start: Start = {
    savings: Math.max(0, s.liquid_balance - s.card_dues),
    invested,
    sip,
    extraMix,
    essentials: essentialIds(),
    goals,
    firstMonth,
    targetMonths: getProfile().emergency_months_target,
  };
  const basePlan: Plan = { income: s.income_monthly, spend: new Map(b.byCategory), extraSip: 0, stepUp: 0, oneOffs: new Map() };
  const baseline = simulate(start, basePlan, horizon);
  const scenario = simulate(start, applyChanges(basePlan, request.changes, firstMonth), horizon);

  const present = ASSET_CLASSES.filter((c) => invested[c] > 0 || sip[c] > 0 || extraMix[c] > 0);
  const returns = present.map((c) => `${CLASS_LABELS[c].toLowerCase()} ${RETURNS[c]}%`).join(", ");
  const mix = ASSET_CLASSES.filter((c) => extraMix[c] > 0)
    .map((c) => `${Math.round(extraMix[c] * 100)}% ${CLASS_LABELS[c].toLowerCase()}`)
    .join(", ");

  return {
    horizon_months: horizon,
    baseline: { surplus_monthly: round2(baseline.surplus), savings_rate: baseline.savingsRate },
    scenario: { surplus_monthly: round2(scenario.surplus), savings_rate: scenario.savingsRate },
    goals: goals.map((g) => ({ goal_id: g.id, name: g.name, baseline_date: baseline.goalDates.get(g.id) ?? null, scenario_date: scenario.goalDates.get(g.id) ?? null })),
    emergency_months: { baseline: baseline.emergencyMonths, scenario: scenario.emergencyMonths },
    invested_at_horizon: { baseline: Math.round(baseline.invested), scenario: Math.round(scenario.invested) },
    series: baseline.series.map((v, i) => ({ month: monthAt(firstMonth.month, firstMonth.year, i).key, baseline: Math.round(v), scenario: Math.round(scenario.series[i]) })),
    assumptions: [
      `Starts from your averages over ${b.range || "the months on record"}: ${formatINR(Math.round(s.income_monthly))} in and ${formatINR(Math.round(s.expenses_monthly))} out a month.`,
      "Income and spending stay at that level, with no raises or inflation.",
      `Investments grow at a steady yearly rate: ${returns}.`,
      `Your current SIPs are about ${formatINR(sipTotal)} a month, estimated from your fund holdings. Extra SIPs follow your target mix (${mix}).`,
      "Card dues are paid from the bank first. Liquid funds count as money in the bank, not as invested. Money in the bank earns no interest here.",
      "Each month, what's left after spending and SIPs goes to goals in date order. Money already in the bank stays as your safety net.",
      `Once the bank holds your emergency fund target (${start.targetMonths} months of essentials) or today's balance, whichever is more, new money beyond it is invested at your target mix.`,
      "If savings run out, SIPs pause rather than borrowing. A one-off purchase comes out of savings in its month.",
      "Emergency fund months are money in the bank divided by essential spending.",
    ],
  };
}

// ---------------- Budget suggestions (B-70) ----------------

const MIN_BUDGETABLE = 250; // ₹ a typical month
const roundUp500 = (n: number) => Math.max(500, Math.ceil(n / 500) * 500);

export function budgetSuggestions(month: number, year: number): BudgetSuggestion[] {
  const b = buildBasis(month, year);
  if (b.months.length === 0) return [];
  const monthTotals = b.months.map((m) => totals(m.key).byCategory);
  const lastMonth = totals(monthAt(month, year, -1).key).byCategory;
  const lowSavings = b.snapshot.savings_rate !== null && b.snapshot.savings_rate < 20;
  const budgets = db.budgets.filter((bg) => bg.month === month && bg.year === year);

  return expenseCategories()
    // Skip categories whose typical month is too small to be worth a limit (a few bank fees).
    .filter((c) => median(monthTotals.map((t) => t.get(c.id) ?? 0)) >= MIN_BUDGETABLE)
    .map((c) => {
      const typical = median(monthTotals.map((t) => t.get(c.id) ?? 0));
      let base = typical;
      let reason = "Your typical month, rounded up";
      if (c.necessity === "high") {
        base = typical * 1.05;
        reason = "Essential, so 5% extra room";
      } else if (c.necessity === "low" && lowSavings) {
        base = typical * 0.9;
        reason = "10% below your typical month, to lift your savings rate";
      }
      return {
        category_id: c.id,
        suggested: roundUp500(base),
        median_3m: round2(typical),
        last_month: round2(lastMonth.get(c.id) ?? 0),
        current_budget: budgets.find((bg) => bg.category_id === c.id)?.amount ?? null,
        reason,
      };
    })
    .sort((x, y) => y.suggested - x.suggested);
}

// ---------------- Alerts (B-71) ----------------

const ALERT_DAYS = 45;
const DOUBLE_MINUTES = 10;
const NUMBER_WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const merchantKey = (description: string) => description.trim().toLowerCase();
const hasNoTime = (d: Date) => d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0;
const searchLink = (description: string, from: string, to: string) =>
  `/transactions?search=${encodeURIComponent(description)}&date_from=${from}&date_to=${to}`;

export function alerts(): TransactionAlert[] {
  const now = new Date();
  const since = now.getTime() - ALERT_DAYS * DAY_MS;
  const expenses = db.transactions.filter((t) => t.type === "expense").sort((a, b) => a.date.localeCompare(b.date));
  const recent = expenses.filter((t) => {
    const ms = new Date(t.date).getTime();
    return ms >= since && ms <= now.getTime();
  });
  const out: TransactionAlert[] = [];

  // Possible double charge: same merchant, amount and account within 10 minutes (or
  // the same day when the statement has no times).
  const groups = new Map<string, typeof recent>();
  for (const t of recent) {
    const key = `${merchantKey(t.description)}|${t.amount}|${t.account_id ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  for (const rows of groups.values()) {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1];
      const b = rows[i];
      const da = new Date(a.date);
      const db2 = new Date(b.date);
      const minutes = Math.round((db2.getTime() - da.getTime()) / 60_000);
      const untimed = hasNoTime(da) && hasNoTime(db2) && localDay(a.date) === localDay(b.date);
      if (!untimed && minutes > DOUBLE_MINUTES) continue;
      const gap = untimed
        ? "on the same day"
        : minutes === 0
          ? "less than a minute apart"
          : `${NUMBER_WORDS[minutes]} ${minutes === 1 ? "minute" : "minutes"} apart`;
      out.push({
        id: `double:${a.id}:${b.id}`,
        kind: "possible_double_charge",
        transaction_ids: [a.id, b.id],
        title: `Possible double charge at ${b.description}`,
        body: `Two charges of ${formatINR(b.amount)}, ${gap}, on ${formatDate(b.date)}.`,
        action: { label: "See the charges", to: searchLink(b.description, localDay(a.date), localDay(b.date)) },
        created_at: b.date,
      });
    }
  }

  for (const t of recent) {
    const day = localDay(t.date);
    const earlier = expenses.filter((e) => e.id !== t.id && e.date < t.date && merchantKey(e.description) === merchantKey(t.description));
    const one = { label: "See the charge", to: searchLink(t.description, day, day) };

    // Unusual amount: over 3× the merchant's usual and over ₹1,000.
    if (earlier.length >= 3) {
      const usual = median(earlier.map((e) => e.amount));
      if (usual > 0 && t.amount > 3 * usual && t.amount > 1000) {
        out.push({
          id: `unusual:${t.id}`,
          kind: "unusual_amount",
          transaction_ids: [t.id],
          title: `Unusual amount at ${t.description}`,
          body: `${formatINR(t.amount)} on ${formatDate(t.date)}, about ${Math.round(t.amount / usual)} times your usual ${formatINR(Math.round(usual))}.`,
          action: one,
          created_at: t.date,
        });
      }
    }

    // A first payment to a merchant, over ₹10,000.
    if (earlier.length === 0 && t.amount > 10000) {
      out.push({
        id: `new:${t.id}`,
        kind: "large_new_merchant",
        transaction_ids: [t.id],
        title: `Large first payment to ${t.description}`,
        body: `${formatINR(t.amount)} on ${formatDate(t.date)}, the first charge we've seen from this merchant.`,
        action: one,
        created_at: t.date,
      });
    }

    // Fees, found by their narration.
    const card = CARD_INTEREST.test(text(t));
    if (card || BANK_FEE.test(text(t))) {
      out.push({
        id: `fee:${t.id}`,
        kind: "fee_charged",
        transaction_ids: [t.id],
        title: `${card ? "Card interest" : "Bank fee"}: ${t.description}`,
        body: `${formatINR(t.amount)} on ${formatDate(t.date)}. ${card ? "Paying the full card bill by the due date avoids it." : "Some banks waive these on request."}`,
        action: one,
        created_at: t.date,
      });
    }
  }

  return out.filter((a) => !dismissedAlerts.has(a.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
