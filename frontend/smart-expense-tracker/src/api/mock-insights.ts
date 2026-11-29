// In-memory stand-in for the insights engine (B-60 … B-64). Everything is computed
// from the same seeded store the rest of the mock API reads (./mock.ts), using the
// same month boundaries, so an insight, the dashboard and the Budgets page always
// agree. The backend will run these rules in SQL/Python; the thresholds and copy are
// the spec (docs/FEATURES.md, Track C).
import * as db from "./mock";
import { formatINR } from "../lib/format";
import type {
  AllocationTarget,
  AssetClass,
  Cadence,
  CashFlowPoint,
  HealthCheck,
  HealthStatus,
  Holding,
  Insight,
  InsightSeverity,
  InsightsReport,
  RecurringPayment,
  Transaction,
  YearReview,
} from "./types";

// ---------------- State the real API would store per user ----------------

export const dismissed = new Set<string>();

export const portfolio: { target: AllocationTarget } = {
  target: { equity: 60, debt: 30, gold: 10, hybrid: 0, real_estate: 0, cash: 0, crypto: 0, other: 0 },
};

// ---------------- Date and money helpers (same rules as ./index.ts) ----------------

const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localDay = (iso: string) => dateKey(new Date(iso));
export const localMonth = (iso: string) => localDay(iso).slice(0, 7);
export const monthKey = (month: number, year: number) => `${year}-${pad(month)}`;
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (rows: { amount: number }[]) => rows.reduce((total, r) => total + r.amount, 0);
export const DAY_MS = 86_400_000;

export interface Month {
  month: number;
  year: number;
  key: string; // YYYY-MM
  start: Date;
  end: Date; // last day, 23:59:59.999
}

export function monthAt(month: number, year: number, shift = 0): Month {
  const start = new Date(year, month - 1 + shift, 1);
  const m = start.getMonth() + 1;
  const y = start.getFullYear();
  return { month: m, year: y, key: monthKey(m, y), start, end: new Date(y, m, 0, 23, 59, 59, 999) };
}

const monthName = (m: Month) => m.start.toLocaleDateString("en-IN", { month: "long" });
const rangeQuery = (from: Date, to: Date) => `date_from=${dateKey(from)}&date_to=${dateKey(to)}`;

// Totals for one calendar month, from the same rows the dashboard sums.
export function totals(key: string) {
  let income = 0;
  let expenses = 0;
  const byCategory = new Map<number, number>();
  for (const t of db.transactions) {
    if (localMonth(t.date) !== key) continue;
    if (t.type === "income") income += t.amount;
    else {
      expenses += t.amount;
      byCategory.set(t.category_id, (byCategory.get(t.category_id) ?? 0) + t.amount);
    }
  }
  return { income, expenses, byCategory };
}

// The first month with any transaction. Rules that compare against earlier months
// only run when those months are on record.
export function firstDataMonth(): string | null {
  let first: string | null = null;
  for (const t of db.transactions) {
    const k = localMonth(t.date);
    if (!first || k < first) first = k;
  }
  return first;
}

export const hasData = (m: Month, first: string | null) => first !== null && m.key >= first;

// Account balance at the end of a month: opening balance plus everything up to then.
export function balanceAt(accountId: number, end: Date) {
  const account = db.accounts.find((a) => a.id === accountId);
  if (!account) return 0;
  let balance = account.opening_balance;
  for (const t of db.transactions) {
    if (t.account_id !== accountId || new Date(t.date) > end) continue;
    balance += t.type === "income" ? t.amount : -t.amount;
  }
  return balance;
}

export const holdingValue = (h: Holding) => h.units * h.current_price;
export const holdingInvested = (h: Holding) => h.units * h.avg_buy_price;
const LIQUID_FUNDS = new Set(["Liquid", "Overnight", "Money Market"]);
export const isLiquidFund = (h: Holding) => h.asset_class === "debt" && h.asset_type === "mutual_fund" && LIQUID_FUNDS.has(h.sub_category ?? "");

// ---------------- Pattern matching on descriptions ----------------

export const CARD_INTEREST = /finance charge|interest charge|late (payment )?fee|overlimit/i;
export const BANK_FEE = /sms (alert )?charge|annual fee|card fee|atm (withdrawal )?charge|cash withdrawal charge|min(imum)? balance|non[- ]maintenance|service charge|gst on charges/i;
const FOOD_DELIVERY = /swiggy|zomato|eatsure|domino|magicpin/i;
const FEE_KINDS: [RegExp, string][] = [
  [/sms/i, "SMS alerts"],
  [/annual fee|card fee/i, "card fees"],
  [/atm|cash withdrawal/i, "ATM withdrawals"],
  [/min(imum)? balance|non[- ]maintenance/i, "minimum balance"],
];

export const text = (t: Transaction) => `${t.description} ${t.note ?? ""}`;

// ---------------- Recurring payments ----------------

const CADENCES: { cadence: Cadence; min: number; max: number; perYear: number; months: number; days: number }[] = [
  { cadence: "weekly", min: 5, max: 9, perYear: 52, months: 0, days: 7 },
  { cadence: "monthly", min: 25, max: 35, perYear: 12, months: 1, days: 30 },
  { cadence: "quarterly", min: 80, max: 100, perYear: 4, months: 3, days: 91 },
  { cadence: "yearly", min: 350, max: 380, perYear: 1, months: 12, days: 365 },
];

// A subscription is a recurring charge with a fixed price (one price change allowed)
// under this much a month. Rent and EMIs are bigger; utility bills vary.
const SUBSCRIPTION_LIMIT = 5000;

export interface Detected extends RecurringPayment {
  changed_on: string | null; // first charge at the new price
  fixed: boolean; // at most two distinct amounts in the run
}

// Same merchant, similar amount (within 15% of the latest charge), regular gaps,
// at least 3 times, and still active (the next charge isn't long overdue).
export function detectRecurring(until: Date): Detected[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of db.transactions) {
    if (t.type !== "expense" || new Date(t.date) > until) continue;
    const key = t.description.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  const found: Detected[] = [];
  for (const [merchant_key, all] of groups) {
    if (all.length < 3) continue;
    const sorted = [...all].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];

    // Walk back from the latest charge while amounts stay close to it.
    const run: Transaction[] = [latest];
    for (let i = sorted.length - 2; i >= 0; i--) {
      const a = sorted[i].amount;
      if (Math.abs(a - latest.amount) / Math.max(a, latest.amount) > 0.15) break;
      run.unshift(sorted[i]);
    }
    if (run.length < 3) continue;

    const gaps = run.slice(1).map((t, i) => (new Date(t.date).getTime() - new Date(run[i].date).getTime()) / DAY_MS);
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    const cadence = CADENCES.find((c) => median >= c.min && median <= c.max);
    if (!cadence) continue;
    const regular = gaps.filter((g) => g >= cadence.min && g <= cadence.max).length;
    if (regular / gaps.length < 0.75) continue;

    const lastDate = new Date(latest.date);
    if ((until.getTime() - lastDate.getTime()) / DAY_MS > cadence.days * 1.5) continue; // stopped

    // A price change: the amount differs from the charge before, and either the old
    // or the new price held for at least two charges (so variable bills don't count).
    let previous: number | null = null;
    let changedOn: string | null = null;
    const amounts = run.map((t) => t.amount);
    let j = amounts.length - 1;
    while (j >= 0 && amounts[j] === latest.amount) j--;
    if (j >= 0) {
      const newHeld = amounts.length - 1 - j >= 2;
      const oldHeld = j >= 1 && amounts[j - 1] === amounts[j];
      if (newHeld || oldHeld) {
        previous = amounts[j];
        changedOn = localDay(run[j + 1].date);
      }
    }

    const next = new Date(lastDate);
    if (cadence.months) next.setMonth(next.getMonth() + cadence.months);
    else next.setDate(next.getDate() + cadence.days);

    found.push({
      merchant_key,
      description: latest.description,
      category_id: latest.category_id,
      cadence: cadence.cadence,
      amount: latest.amount,
      previous_amount: previous,
      last_date: localDay(latest.date),
      next_date: dateKey(next),
      annual_cost: round2(latest.amount * cadence.perYear),
      occurrences: run.length,
      changed_on: changedOn,
      fixed: new Set(amounts).size <= 2,
    });
  }
  return found.sort((a, b) => b.annual_cost - a.annual_cost);
}

const isSubscription = (r: Detected) => r.fixed && r.annual_cost / 12 < SUBSCRIPTION_LIMIT;

export function recurringPayments(): RecurringPayment[] {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return detectRecurring(new Date()).map(({ changed_on, fixed, ...payment }) => payment);
}

// ---------------- Investing ----------------

// The mock has no SIP transactions: statement imports skip SIP debits as transfers
// (D-9), and the seeded funds came from a CAS without their history. So we estimate
// a plausible monthly SIP for each imported, non-liquid mutual fund as what's been
// invested in it spread over 3 years, rounded to ₹500. The backend will read real
// SIP amounts from the CAS transaction history instead.
export function estimatedMonthlySip() {
  return db.holdings
    .filter((h) => h.source === "import" && h.asset_type === "mutual_fund" && !isLiquidFund(h))
    .reduce((total, h) => total + Math.max(500, Math.round(holdingInvested(h) / 36 / 500) * 500), 0);
}

export function allocation() {
  const byClass = new Map<AssetClass, number>();
  let total = 0;
  for (const h of db.holdings) {
    const v = holdingValue(h);
    byClass.set(h.asset_class, (byClass.get(h.asset_class) ?? 0) + v);
    total += v;
  }
  return { byClass, total };
}

export const CLASS_LABELS: Record<AssetClass, string> = {
  equity: "Equity",
  debt: "Debt",
  hybrid: "Hybrid",
  gold: "Gold",
  real_estate: "Real estate",
  cash: "Cash",
  crypto: "Crypto",
  other: "Other",
};

// ---------------- Health checklist ----------------

const statusFor = (value: number, good: number, fair: number): HealthStatus => (value >= good ? "good" : value >= fair ? "fair" : "poor");

function unknownCheck(base: Omit<HealthCheck, "status" | "value" | "breakdown" | "summary">, summary: string): HealthCheck {
  return { ...base, status: "unknown", value: null, breakdown: null, summary };
}

// Rounds percentages so they add up to exactly 100 (largest remainder).
function wholePercents(parts: number[]) {
  const total = parts.reduce((a, b) => a + b, 0);
  if (total <= 0) return parts.map(() => 0);
  const raw = parts.map((p) => (p / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => ({ i, rest: r - Math.floor(r) }))
    .sort((a, b) => b.rest - a.rest)
    .forEach(({ i }) => {
      if (left > 0) {
        floors[i]++;
        left--;
      }
    });
  return floors;
}

interface Context {
  m: Month;
  first: string | null;
  income: number;
  expenses: number;
  byCategory: Map<number, number>;
  recent: Month[]; // the selected month and the two before it that are on record
  avgSavings: number | null; // 3-month average of income − expenses
  // From the advice snapshot (B-65), so this check and every advice view show the same
  // emergency-fund months. The backend builds insights on top of the snapshot too.
  reserve: { liquid: number; essential: number } | null;
}

function savingsRateCheck(c: Context): HealthCheck {
  const base = {
    key: "savings_rate" as const,
    label: "Savings rate",
    unit: "pct" as const,
    target: 20,
    why: "Spending less than you earn is the base of every other money goal. Keeping a fifth of your income leaves room for emergencies, goals and investing.",
    how: "Income minus spending, divided by income, for the month. Transfers between your own accounts and SIPs don't count as spending.",
  };
  if (c.income <= 0) {
    return unknownCheck(base, c.expenses > 0 ? "No income recorded this month, so there's no rate to work out." : "Nothing recorded for this month.");
  }
  const rate = ((c.income - c.expenses) / c.income) * 100;
  const recentIncome = c.recent.reduce((n, m) => n + totals(m.key).income, 0);
  const recentSpend = c.recent.reduce((n, m) => n + totals(m.key).expenses, 0);
  const avg = c.recent.length > 1 && recentIncome > 0 ? ((recentIncome - recentSpend) / recentIncome) * 100 : null;
  const summary =
    rate >= 0
      ? `You kept ${Math.round(rate)}% of what you earned${avg !== null ? `. Your 3-month average is ${Math.round(avg)}%` : ""}.`
      : `You spent ${formatINR(Math.round(c.expenses - c.income))} more than you earned.`;
  return { ...base, status: statusFor(rate, 20, 10), value: round1(rate), breakdown: null, summary };
}

function emergencyFundCheck(c: Context): HealthCheck {
  const base = {
    key: "emergency_fund" as const,
    label: "Emergency fund",
    unit: "months" as const,
    // From the financial profile (6 by default), so Insights and advice agree.
    target: db.financialProfile.emergency_months_target,
    why: "An emergency fund gets you through a job loss or a big bill without borrowing. Six months of essential spending is the usual rule of thumb.",
    how: "Money in bank, cash and wallet accounts plus liquid funds, divided by your average monthly spend in Essential categories (rent, groceries, bills, health) over the 3 full months before this one.",
  };
  if (c.reserve) {
    const { liquid, essential } = c.reserve;
    if (!hasData(c.m, c.first) || essential <= 0) {
      return unknownCheck(base, "Import a few months of transactions to see how long your savings would last.");
    }
    const months = liquid / essential;
    return {
      ...base,
      status: statusFor(months, base.target, base.target / 2),
      value: round1(months),
      breakdown: null,
      summary: `${formatINR(Math.round(liquid))} you can reach quickly would cover about ${round1(months)} months of essential spending (${formatINR(Math.round(essential))} a month).`,
    };
  }
  const essentialIds = new Set(db.categories.filter((cat) => cat.type === "expense" && cat.necessity === "high").map((cat) => cat.id));
  const essentialByMonth = c.recent.map((m) => {
    let n = 0;
    totals(m.key).byCategory.forEach((amount, id) => {
      if (essentialIds.has(id)) n += amount;
    });
    return n;
  });
  const essential = essentialByMonth.reduce((a, b) => a + b, 0) / Math.max(1, essentialByMonth.length);
  if (!hasData(c.m, c.first) || essential <= 0) {
    return unknownCheck(base, "Import a few months of transactions to see how long your savings would last.");
  }
  const cash = db.accounts.filter((a) => a.type === "bank" || a.type === "cash").reduce((n, a) => n + balanceAt(a.id, c.m.end), 0);
  const funds = db.holdings.filter(isLiquidFund).reduce((n, h) => n + holdingValue(h), 0);
  const liquid = Math.max(0, cash + funds);
  const months = liquid / essential;
  return {
    ...base,
    status: statusFor(months, base.target, base.target / 2),
    value: round1(months),
    breakdown: null,
    summary: `${formatINR(Math.round(liquid))} you can reach quickly would cover about ${round1(months)} months of essential spending (${formatINR(Math.round(essential))} a month).`,
  };
}

function needsWantsCheck(c: Context): HealthCheck {
  const base = {
    key: "needs_wants_savings" as const,
    label: "Needs, wants, savings",
    unit: "pct" as const,
    target: 20,
    why: "The 50/30/20 split is a quick sanity check: about half of your income on things you must pay for, under a third on things you choose, and a fifth kept.",
    how: "Spending in categories marked Essential counts as needs. Regular and Optional categories count as wants. What's left of your income is savings. You can change a category's level in Settings.",
  };
  if (c.income <= 0) return unknownCheck(base, "Add this month's income to see how it splits.");
  const necessity = new Map(db.categories.map((cat) => [cat.id, cat.necessity]));
  let needs = 0;
  let wants = 0;
  c.byCategory.forEach((amount, id) => {
    if (necessity.get(id) === "high") needs += amount;
    else wants += amount;
  });
  const saved = Math.max(0, c.income - c.expenses);
  const [n, w, s] = wholePercents([needs, wants, saved]);
  const off = Math.max(n - 50, w - 30, 20 - s, 0);
  return {
    ...base,
    status: off <= 10 ? "good" : off <= 20 ? "fair" : "poor",
    value: s,
    breakdown: [
      { label: "Needs", value: n, target: 50 },
      { label: "Wants", value: w, target: 30 },
      { label: "Savings", value: s, target: 20 },
    ],
    summary:
      c.expenses > c.income
        ? `Spending went past income this month: needs were ${n}% and wants ${w}% of the total.`
        : `Needs took ${n}% of your income and wants ${w}%. You kept ${s}%.`,
  };
}

function cardInterest(months: Month[]) {
  const cards = new Set(db.accounts.filter((a) => a.type === "credit_card").map((a) => a.id));
  const keys = new Set(months.map((m) => m.key));
  return db.transactions.filter(
    (t) => t.type === "expense" && keys.has(localMonth(t.date)) && CARD_INTEREST.test(text(t)) && (t.account_id === null || cards.has(t.account_id) || /card/i.test(text(t)))
  );
}

function creditCardCheck(c: Context): HealthCheck {
  const base = {
    key: "credit_cards" as const,
    label: "Credit cards",
    unit: "inr" as const,
    target: 0,
    why: "Card interest in India runs at about 36–42% a year, more than any investment earns. Paying the full bill by the due date keeps a card free.",
    how: "We look for finance charges, interest and late fees in the last 3 months, and compare what you owe on cards with your bank balance.",
  };
  const cards = db.accounts.filter((a) => a.type === "credit_card");
  if (cards.length === 0) {
    return { ...base, status: "good", value: 0, breakdown: null, summary: "No credit cards added, so no card interest to watch for." };
  }
  if (!hasData(c.m, c.first)) return unknownCheck(base, "Import your card statements to check for interest and fees.");
  const charges = cardInterest(c.recent);
  const paid = sum(charges);
  const owed = cards.reduce((n, a) => n + Math.max(0, -balanceAt(a.id, c.m.end)), 0);
  const bank = db.accounts.filter((a) => a.type === "bank").reduce((n, a) => n + balanceAt(a.id, c.m.end), 0);
  let status: HealthStatus = "good";
  let summary = `No interest or late fees in the last 3 months.${owed > 0 ? ` Card dues of ${formatINR(Math.round(owed))} are covered by your bank balance.` : ""}`;
  if (paid > 0) {
    status = "poor";
    const when = [...new Set(charges.map((t) => monthName(monthAt(Number(localMonth(t.date).slice(5)), Number(localMonth(t.date).slice(0, 4))))))];
    summary = `${formatINR(round2(paid))} in card interest and fees in the last 3 months (${when.join(", ")}).`;
  } else if (owed > bank) {
    status = "fair";
    summary = `Card dues of ${formatINR(Math.round(owed))} are more than your bank balance of ${formatINR(Math.round(bank))}.`;
  }
  return { ...base, status, value: round2(paid), breakdown: null, summary };
}

function investingCheck(c: Context): HealthCheck {
  const base = {
    key: "investing_rate" as const,
    label: "Investing",
    unit: "pct" as const,
    target: 15,
    why: "Money left in a savings account slowly loses value to inflation. Investing a steady share of income every month is how savings grow.",
    how: "Your monthly SIPs divided by the month's income. Until SIP debits come in from your bank statement, we estimate each fund's SIP from what you've put into it, spread over 3 years.",
  };
  if (db.holdings.length === 0) return unknownCheck(base, "Add your investments or import a CAS statement to see this.");
  if (c.income <= 0) return unknownCheck(base, "Add this month's income to see what share of it you invest.");
  const sip = estimatedMonthlySip();
  const rate = (sip / c.income) * 100;
  return {
    ...base,
    status: statusFor(rate, 15, 5),
    value: round1(rate),
    breakdown: null,
    summary: sip > 0 ? `About ${formatINR(sip)} a month goes into SIPs, ${Math.round(rate)}% of this month's income.` : "We didn't find any SIPs.",
  };
}

// Same formula as the Goals page, so "needed each month" matches.
export function goalNeed(goal: (typeof db.goals)[number], today: Date) {
  const remaining = Math.max(0, goal.target_amount - goal.saved_amount);
  const [y, mo, d] = goal.target_date.split("-").map(Number);
  const target = new Date(y, mo - 1, d);
  const overdue = remaining > 0 && dateKey(target) < dateKey(today);
  const monthsLeft = Math.max(1, (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth()) + 1);
  return { remaining, target, overdue, perMonth: overdue ? remaining : Math.ceil(remaining / monthsLeft) };
}

function goalPaceCheck(c: Context): HealthCheck {
  const base = {
    key: "goal_pace" as const,
    label: "Goals",
    unit: "count" as const,
    why: "A goal with a date needs a monthly number. Checking it against what you actually save shows early whether the date is realistic.",
    how: "For each goal we compare what you've saved with where an even pace from its start date would put you today. At or ahead is on pace, within 20% is close.",
  };
  const today = new Date();
  const active = db.goals.filter((g) => g.saved_amount < g.target_amount);
  if (active.length === 0) return { ...unknownCheck({ ...base, target: null }, "No goals in progress. Add one on the Goals page.") };

  const rows = active.map((g) => {
    const need = goalNeed(g, today);
    const start = new Date(g.created_at).getTime();
    const span = need.target.getTime() - start;
    const elapsed = span > 0 ? Math.min(1, Math.max(0, (today.getTime() - start) / span)) : 1;
    const expected = g.target_amount * elapsed;
    const ratio = expected > 0 ? g.saved_amount / expected : 1;
    return { goal: g, ...need, ratio: need.overdue ? 0 : ratio };
  });
  const onPace = rows.filter((r) => r.ratio >= 1).length;
  const behind = rows.filter((r) => r.ratio < 0.8);
  const needed = rows.reduce((n, r) => n + r.perMonth, 0);

  let status: HealthStatus = onPace === rows.length ? "good" : behind.length > rows.length / 2 ? "poor" : "fair";
  if (c.avgSavings !== null && needed > c.avgSavings) status = "poor";

  const worst = [...behind].sort((a, b) => a.ratio - b.ratio)[0];
  let summary = `${onPace} of ${rows.length} on pace. Together they need ${formatINR(needed)} a month`;
  summary += c.avgSavings !== null ? `, and you've saved about ${formatINR(Math.round(Math.max(0, c.avgSavings) / 100) * 100)} a month lately.` : ".";
  if (worst) summary += ` ${worst.goal.name} is behind: it needs ${formatINR(worst.perMonth)} a month from here.`;

  return {
    ...base,
    target: rows.length,
    status,
    value: onPace,
    breakdown: rows.map((r) => ({ label: r.goal.name, value: Math.round(Math.min(r.ratio, 2) * 100), target: 100 })),
    summary,
  };
}

// ---------------- Insight cards ----------------

const SEVERITY_ORDER: Record<InsightSeverity, number> = { critical: 0, warning: 1, info: 2, positive: 3 };

function insightCards(c: Context): Insight[] {
  const out: Insight[] = [];
  const { m, first } = c;
  const catName = new Map(db.categories.map((cat) => [cat.id, cat.name]));
  const isCurrent = m.key === monthKey(new Date().getMonth() + 1, new Date().getFullYear());
  const inMonth = isCurrent ? "this month" : `in ${monthName(m)}`;
  const monthRange = rangeQuery(m.start, m.end);
  const until = isCurrent ? new Date() : m.end;

  // Category spike: this month vs the 3 months before it.
  const prev3 = [1, 2, 3].map((i) => monthAt(m.month, m.year, -i));
  if (prev3.every((p) => hasData(p, first))) {
    const prevTotals = prev3.map((p) => totals(p.key).byCategory);
    const spikes = [...c.byCategory]
      .map(([id, amount]) => {
        const avg = prevTotals.reduce((n, t) => n + (t.get(id) ?? 0), 0) / 3;
        return { id, amount, avg, diff: amount - avg, pct: avg > 0 ? ((amount - avg) / avg) * 100 : 0 };
      })
      // Only categories you regularly spend in (₹1,000+ a month), so a one-off charge in
      // a quiet category doesn't read as a 900% jump.
      .filter((s) => s.avg >= 1000 && s.diff >= 1000 && s.pct >= 25)
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 2);
    for (const s of spikes) {
      const name = catName.get(s.id) ?? "A category";
      out.push({
        id: `category_spike:${s.id}:${m.key}`,
        rule: "category_spike",
        area: "spending",
        severity: "warning",
        title: `${name} is up ${Math.round(s.pct)}%`,
        body: `${formatINR(Math.round(s.amount))} ${inMonth}, which is ${formatINR(Math.round(s.diff))} above your 3-month average of ${formatINR(Math.round(s.avg))}.`,
        metric: { value: Math.round(s.pct), unit: "pct", target: null },
        action: { label: "See transactions", to: `/transactions?category_id=${s.id}&${monthRange}` },
      });
    }
  }

  // Lifestyle creep: average spend and income, first 3 vs last 3 of the last 6 months.
  const six = [5, 4, 3, 2, 1, 0].map((i) => monthAt(m.month, m.year, -i));
  if (six.every((p) => hasData(p, first))) {
    const t = six.map((p) => totals(p.key));
    const avg = (rows: typeof t, key: "income" | "expenses") => rows.reduce((n, r) => n + r[key], 0) / rows.length;
    const spendBefore = avg(t.slice(0, 3), "expenses");
    const incomeBefore = avg(t.slice(0, 3), "income");
    const spendGrowth = spendBefore > 0 ? ((avg(t.slice(3), "expenses") - spendBefore) / spendBefore) * 100 : 0;
    const incomeGrowth = incomeBefore > 0 ? ((avg(t.slice(3), "income") - incomeBefore) / incomeBefore) * 100 : 0;
    if (spendGrowth >= 10 && spendGrowth - incomeGrowth >= 5) {
      const incomeText = incomeGrowth >= 0 ? `income grew ${Math.round(incomeGrowth)}%` : `income fell ${Math.round(-incomeGrowth)}%`;
      out.push({
        id: `lifestyle_creep:${m.key}`,
        rule: "lifestyle_creep",
        area: "spending",
        severity: "warning",
        title: "Spending is growing faster than income",
        body: `Comparing the last 3 months with the 3 before them, your monthly spending grew ${Math.round(spendGrowth)}% while ${incomeText}.`,
        metric: { value: Math.round(spendGrowth), unit: "pct", target: null },
        action: { label: "See your year", to: `/insights?tab=year&year=${m.year}` },
      });
    }
  }

  // Card interest: finance charges or late fees in the last 3 months.
  const interest = cardInterest(c.recent);
  if (interest.length > 0) {
    const latest = [...interest].sort((a, b) => b.date.localeCompare(a.date))[0];
    const account = db.accounts.find((a) => a.id === latest.account_id);
    const card = account?.institution ? `${account.institution.replace(/ Bank$/, "")} card` : "credit card";
    const when = monthName(monthAt(Number(localMonth(latest.date).slice(5)), Number(localMonth(latest.date).slice(0, 4))));
    const total = sum(interest);
    out.push({
      id: `card_interest:${localMonth(latest.date)}`,
      rule: "card_interest",
      area: "debt",
      severity: "critical",
      title: `${formatINR(round2(total))} in card interest`,
      body: `${interest.length === 1 ? "Finance charges" : "Interest and fees"} on your ${card} in ${when}. Paying the full bill by the due date avoids them.`,
      metric: { value: round2(total), unit: "inr", target: 0 },
      action: {
        label: "See the charge",
        to: `/transactions?${latest.account_id ? `account_id=${latest.account_id}&` : ""}search=${encodeURIComponent(latest.description)}`,
      },
    });
  }

  // Subscriptions, and any whose price went up in the last 3 months.
  const subs = detectRecurring(until).filter(isSubscription);
  if (subs.length >= 3) {
    const annual = subs.reduce((n, s) => n + s.annual_cost, 0);
    const threeMonthsAgo = dateKey(monthAt(m.month, m.year, -2).start);
    const raised = subs.find((s) => s.previous_amount !== null && s.previous_amount < s.amount && (s.changed_on ?? "") >= threeMonthsAgo);
    out.push({
      id: `subscriptions:${m.key}`,
      rule: "subscriptions",
      area: "subscriptions",
      severity: "info",
      title: `${subs.length} subscriptions cost ${formatINR(Math.round(annual))} a year`,
      body: raised
        ? `${raised.description} went up from ${formatINR(raised.previous_amount!)} to ${formatINR(raised.amount)} in ${monthName(monthAt(Number(raised.changed_on!.slice(5, 7)), Number(raised.changed_on!.slice(0, 4))))}.`
        : `${subs
            .slice(0, 3)
            .map((s) => s.description)
            .join(", ")} and others charge you every ${subs[0].cadence === "monthly" ? "month" : "cycle"}.`,
      metric: { value: Math.round(annual), unit: "inr", target: null },
      action: raised
        ? { label: `See ${raised.description} payments`, to: `/transactions?search=${encodeURIComponent(raised.description)}` }
        : { label: "See recurring payments", to: "/insights#recurring" },
    });
  }

  // Bank fees over the last 12 months.
  const yearAgo = monthAt(m.month, m.year, -11).start;
  const fees = db.transactions.filter((t) => {
    const d = new Date(t.date);
    return t.type === "expense" && d >= yearAgo && d <= m.end && BANK_FEE.test(text(t)) && !CARD_INTEREST.test(text(t));
  });
  const feeTotal = sum(fees);
  if (feeTotal >= 100) {
    const kinds = [...new Set(fees.map((t) => FEE_KINDS.find(([re]) => re.test(text(t)))?.[1] ?? "service charges"))];
    const list = kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} and ${kinds[kinds.length - 1]}` : kinds[0];
    const feeCategory = fees[0].category_id;
    out.push({
      id: `bank_fees:${m.key}`,
      rule: "bank_fees",
      area: "fees",
      severity: "info",
      title: `${formatINR(round2(feeTotal))} in bank charges`,
      body: `For ${list} over the last 12 months. Some banks waive these on request or with a different account type.`,
      metric: { value: round2(feeTotal), unit: "inr", target: null },
      action: { label: "See charges", to: `/transactions?category_id=${feeCategory}&${rangeQuery(yearAgo, m.end)}` },
    });
  }

  // Small leaks: food deliveries this month.
  const deliveries = db.transactions.filter((t) => t.type === "expense" && localMonth(t.date) === m.key && FOOD_DELIVERY.test(t.description));
  if (deliveries.length >= 10) {
    const total = sum(deliveries);
    const topCategory = deliveries[0].category_id;
    out.push({
      id: `small_leaks:${m.key}`,
      rule: "small_leaks",
      area: "spending",
      severity: "info",
      title: `${deliveries.length} food deliveries ${inMonth}`,
      body: `${formatINR(Math.round(total))} in total, about ${formatINR(Math.round(total / deliveries.length))} an order.`,
      metric: { value: deliveries.length, unit: "count", target: null },
      action: { label: `See ${catName.get(topCategory) ?? "these orders"}`, to: `/transactions?category_id=${topCategory}&${monthRange}` },
    });
  }

  // Idle cash: bank and cash beyond 6 months of total spending.
  if (c.recent.length >= 3) {
    const avgSpend = c.recent.reduce((n, r) => n + totals(r.key).expenses, 0) / c.recent.length;
    const cash = db.accounts.filter((a) => a.type === "bank" || a.type === "cash").reduce((n, a) => n + balanceAt(a.id, m.end), 0);
    const spare = cash - avgSpend * 6;
    if (avgSpend > 0 && spare >= 50000) {
      out.push({
        id: `idle_cash:${m.key}`,
        rule: "idle_cash",
        area: "saving",
        severity: "info",
        title: `About ${formatINR(Math.round(spare / 1000) * 1000)} is sitting idle`,
        body: `Your bank and cash balance is ${formatINR(Math.round(cash))}, more than 6 months of spending (${formatINR(Math.round(avgSpend * 6))}). A liquid fund keeps the extra just as easy to reach and usually earns more.`,
        metric: { value: Math.round(spare), unit: "inr", target: null },
        action: { label: "See accounts", to: "/accounts" },
      });
    }
  }

  out.push(...portfolioInsights(m.key));

  // Something good, when it's earned: a streak of 20%+ months, or the best month of the year.
  if (c.income > 0) {
    const rate = ((c.income - c.expenses) / c.income) * 100;
    let streak = 0;
    for (let i = 0; ; i++) {
      const p = monthAt(m.month, m.year, -i);
      if (!hasData(p, first)) break;
      const t = totals(p.key);
      if (t.income <= 0 || (t.income - t.expenses) / t.income < 0.2) break;
      streak++;
    }
    const yearRates = Array.from({ length: m.month }, (_, i) => totals(monthKey(i + 1, m.year)))
      .filter((t) => t.income > 0)
      .map((t) => ((t.income - t.expenses) / t.income) * 100);
    const best = yearRates.length >= 3 && rate >= Math.max(...yearRates) - 0.05;
    if (best || streak >= 3) {
      out.push({
        id: `positive:${m.key}`,
        rule: best ? "best_month" : "savings_streak",
        area: "saving",
        severity: "positive",
        title: best ? `Your best savings month this year: ${Math.round(rate)}%` : `${streak} months in a row saving over 20%`,
        body: best
          ? `You kept ${formatINR(Math.round(c.income - c.expenses))} of ${formatINR(Math.round(c.income))} ${inMonth}.`
          : `You kept ${Math.round(rate)}% of your income ${inMonth}. A steady habit matters more than any single month.`,
        metric: { value: Math.round(rate), unit: "pct", target: 20 },
        action: { label: "See your year", to: `/insights?tab=year&year=${m.year}` },
      });
    }
  }

  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

// Portfolio checks: regular plans, single-stock concentration, drift from target.
// Ids carry the month so a dismissed card comes back next month if it still applies.
function portfolioInsights(period: string): Insight[] {
  const out: Insight[] = [];
  const holdingsLink = { label: "See holdings", to: "/investments?tab=holdings" };

  const regular = db.holdings.filter((h) => h.asset_type === "mutual_fund" && h.plan === "regular");
  if (regular.length > 0) {
    const value = regular.reduce((n, h) => n + holdingValue(h), 0);
    // Regular plans typically cost 0.5–1% a year more than direct; 0.75% is the midpoint.
    const cost = Math.max(100, Math.round((value * 0.0075) / 100) * 100);
    out.push({
      id: `regular_plans:${period}`,
      rule: "regular_plans",
      area: "investing",
      severity: "info",
      title: `${regular.length} of your funds ${regular.length === 1 ? "is a regular plan" : "are regular plans"}`,
      body: `Regular plans pay a distributor commission. The direct plan of the same fund could save about ${formatINR(cost)} a year, before any exit load or tax on switching.`,
      metric: { value: cost, unit: "inr", target: null },
      action: holdingsLink,
    });
  }

  const equity = db.holdings.filter((h) => h.asset_class === "equity");
  const equityTotal = equity.reduce((n, h) => n + holdingValue(h), 0);
  const top = equity.filter((h) => h.asset_type === "stock").sort((a, b) => holdingValue(b) - holdingValue(a))[0];
  if (top && equityTotal > 0 && holdingValue(top) / equityTotal > 0.1) {
    const share = (holdingValue(top) / equityTotal) * 100;
    out.push({
      id: `concentration:${top.id}:${period}`,
      rule: "concentration",
      area: "investing",
      severity: "warning",
      title: `${top.name} is ${Math.round(share)}% of your equity`,
      body: "Most guides suggest keeping any one stock under 10%, so a bad year for one company doesn't weigh on everything else.",
      metric: { value: round1(share), unit: "pct", target: 10 },
      action: holdingsLink,
    });
  }

  const { byClass, total } = allocation();
  if (total > 0) {
    const target = portfolio.target;
    const drifts = (Object.keys(target) as AssetClass[])
      .map((cls) => ({ cls, actual: ((byClass.get(cls) ?? 0) / total) * 100, target: target[cls] }))
      .map((d) => ({ ...d, drift: d.actual - d.target }))
      .filter((d) => Math.abs(d.drift) > 5)
      .sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift));
    if (drifts.length > 0) {
      const [main, second] = drifts;
      const pts = Math.round(Math.abs(main.drift));
      out.push({
        id: `allocation_drift:${period}`,
        rule: "allocation_drift",
        area: "investing",
        severity: pts > 10 ? "warning" : "info",
        title: `${CLASS_LABELS[main.cls]} is ${pts} points ${main.drift > 0 ? "above" : "below"} target`,
        body:
          `${CLASS_LABELS[main.cls]} is ${Math.round(main.actual)}% of your portfolio against a ${main.target}% target.` +
          (second ? ` ${CLASS_LABELS[second.cls]} is ${Math.round(second.actual)}% against ${second.target}%.` : "") +
          " Putting new money into what's under target closes the gap without selling.",
        metric: { value: round1(main.actual), unit: "pct", target: main.target },
        action: { label: "See allocation", to: "/investments" },
      });
    }
  }
  return out;
}

// ---------------- Report ----------------

export function insightsReport(month: number, year: number, reserve: Context["reserve"] = null): InsightsReport {
  const m = monthAt(month, year);
  const first = firstDataMonth();
  const { income, expenses, byCategory } = totals(m.key);
  const recent = [0, 1, 2].map((i) => monthAt(month, year, -i)).filter((p) => hasData(p, first));
  const recentTotals = recent.map((p) => totals(p.key));
  const avgSavings = recent.length > 0 && hasData(m, first) ? recentTotals.reduce((n, t) => n + t.income - t.expenses, 0) / recent.length : null;
  const c: Context = { m, first, income, expenses, byCategory, recent, avgSavings, reserve };

  const checks = [savingsRateCheck(c), emergencyFundCheck(c), needsWantsCheck(c), creditCardCheck(c), investingCheck(c), goalPaceCheck(c)];
  // A month with nothing recorded gets the portfolio checks only.
  const insights = (hasData(m, first) && (income > 0 || expenses > 0) ? insightCards(c) : portfolioInsights(m.key)).filter((i) => !dismissed.has(i.id));
  return { month, year, checks, insights, generated_at: new Date().toISOString() };
}

// ---------------- Year in review ----------------

export function yearReview(year: number): YearReview {
  const rows = db.transactions.filter((t) => localMonth(t.date).startsWith(`${year}-`));
  const expenses = rows.filter((t) => t.type === "expense");
  const income = sum(rows.filter((t) => t.type === "income"));
  const spent = sum(expenses);

  const months: CashFlowPoint[] = Array.from({ length: 12 }, (_, i) => {
    const t = totals(monthKey(i + 1, year));
    return { month: monthKey(i + 1, year), income: round2(t.income), expenses: round2(t.expenses) };
  });

  const byCategory = new Map<number, number>();
  for (const t of expenses) byCategory.set(t.category_id, (byCategory.get(t.category_id) ?? 0) + t.amount);

  const merchants = new Map<string, { description: string; amount: number; count: number }>();
  for (const t of expenses) {
    const key = t.description.trim().toLowerCase();
    const m = merchants.get(key) ?? { description: t.description, amount: 0, count: 0 };
    m.amount += t.amount;
    m.count += 1;
    merchants.set(key, m);
  }

  // "Biggest expense" leaves out recurring payments (rent would win every year) and
  // reports the largest one-off.
  const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);
  const until = endOfYear < new Date() ? endOfYear : new Date();
  const recurring = detectRecurring(until);
  const recurringKeys = new Set(recurring.map((r) => r.merchant_key));
  const oneOff = expenses.filter((t) => !recurringKeys.has(t.description.trim().toLowerCase()));
  const biggest = [...oneOff].sort((a, b) => b.amount - a.amount)[0] ?? null;

  const best = months
    .filter((p) => p.income > 0)
    .map((p) => ({ month: p.month, savings_rate: round1(((p.income - p.expenses) / p.income) * 100) }))
    .sort((a, b) => b.savings_rate - a.savings_rate)[0];

  // Days with no spending, counted from the first day on record (or 1 Jan) to today
  // (or 31 Dec), so months before you started don't count as frugal.
  const spendDays = new Set(expenses.map((t) => localDay(t.date)));
  const firstAll = db.transactions.reduce<string | null>((min, t) => (!min || localDay(t.date) < min ? localDay(t.date) : min), null);
  let noSpend = 0;
  if (rows.length > 0 && firstAll) {
    const [fy, fm, fd] = firstAll.split("-").map(Number);
    const from = new Date(Math.max(new Date(year, 0, 1).getTime(), new Date(fy, fm - 1, fd).getTime()));
    for (let d = new Date(from); d <= until; d.setDate(d.getDate() + 1)) {
      if (!spendDays.has(dateKey(d))) noSpend++;
    }
  }

  const subscriptionKeys = new Set(recurring.filter(isSubscription).map((r) => r.merchant_key));
  const subscriptionsTotal = sum(expenses.filter((t) => subscriptionKeys.has(t.description.trim().toLowerCase())));

  return {
    year,
    income: round2(income),
    expenses: round2(spent),
    savings_rate: income > 0 ? round1(((income - spent) / income) * 100) : null,
    months,
    by_category: [...byCategory].map(([category_id, amount]) => ({ category_id, amount: round2(amount) })).sort((a, b) => b.amount - a.amount),
    top_merchants: [...merchants.values()]
      .map((m) => ({ ...m, amount: round2(m.amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10),
    biggest_expense: biggest,
    best_month: best ?? null,
    no_spend_days: noSpend,
    subscriptions_total: round2(subscriptionsTotal),
  };
}
