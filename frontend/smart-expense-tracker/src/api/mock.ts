// In-memory stand-in for the backend. Seeded so every reload shows the same data,
// and generated relative to today so "this month" always has activity. Delete this
// file once every function in ./index.ts calls the real API.
import type { AccountIn, Budget, Category, FinancialProfile, Goal, Holding, Transaction, User } from "./types";

type StoredAccount = AccountIn & { id: number };
type StoredBudget = Omit<Budget, "spent">;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261010);
const between = (min: number, max: number) => Math.round(min + rand() * (max - min));
const pick = <T,>(items: T[]) => items[Math.floor(rand() * items.length)];

const now = new Date();
const monthsFromNow = (n: number, day: number) => new Date(now.getFullYear(), now.getMonth() + n, day);
const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const user: User = {
  id: 1,
  email: "vrashank@example.com",
  name: "Vrashank",
  fullname: null,
  created_at: "2025-07-21T10:00:00+05:30",
  updated_at: "2025-07-21T10:00:00+05:30",
};

export const categories: Category[] = [
  { id: 1, name: "Food & Dining", type: "expense", necessity: "medium", is_system: true },
  { id: 2, name: "Groceries", type: "expense", necessity: "high", is_system: true },
  { id: 3, name: "Transport", type: "expense", necessity: "medium", is_system: true },
  { id: 4, name: "Shopping", type: "expense", necessity: "low", is_system: true },
  { id: 5, name: "Bills & Utilities", type: "expense", necessity: "high", is_system: true },
  { id: 6, name: "Rent", type: "expense", necessity: "high", is_system: true },
  { id: 7, name: "Entertainment", type: "expense", necessity: "low", is_system: false },
  { id: 8, name: "Health & Fitness", type: "expense", necessity: "high", is_system: true },
  { id: 9, name: "Salary", type: "income", necessity: null, is_system: true },
  { id: 10, name: "Freelance", type: "income", necessity: null, is_system: false },
  { id: 11, name: "Interest", type: "income", necessity: null, is_system: true },
  // Added last so the categories above keep their palette slots.
  { id: 12, name: "Fees & Charges", type: "expense", necessity: "medium", is_system: true },
];

export const accounts: StoredAccount[] = [
  { id: 1, name: "HDFC Savings", type: "bank", institution: "HDFC Bank", last4: "4821", opening_balance: 85000 },
  { id: 2, name: "Cash", type: "cash", institution: null, last4: null, opening_balance: 4000 },
  { id: 3, name: "Amazon Pay", type: "wallet", institution: "Amazon", last4: null, opening_balance: 2000 },
  { id: 4, name: "Amazon Pay ICICI Card", type: "credit_card", institution: "ICICI Bank", last4: "7703", opening_balance: 0 },
];

function generateTransactions(): Transaction[] {
  const rows: Omit<Transaction, "id">[] = [];
  const MONTHS_BACK = 8;

  const add = (
    monthOffset: number,
    day: number,
    category_id: number,
    description: string,
    amount: number,
    opts: Partial<Pick<Transaction, "account_id" | "mode_of_purchase" | "note">> = {}
  ) => {
    const d = monthsFromNow(monthOffset, day);
    if (d.getMonth() !== (now.getMonth() + monthOffset + 120) % 12) return; // day overflowed the month
    d.setHours(between(8, 22), between(0, 59));
    if (d > now) return;
    const category = categories.find((c) => c.id === category_id)!;
    // Cards, cash and wallets only see recent activity, so their balances stay
    // realistic without modelling bill payments and top-ups.
    const recent = monthOffset >= -1;
    const accountId = opts.account_id && opts.account_id !== 1 && monthOffset < 0 ? 1 : opts.account_id;
    rows.push({
      type: category.type,
      amount,
      description,
      category_id,
      account_id: accountId ?? (category.type === "expense" && recent && rand() < 0.45 ? 4 : 1),
      date: d.toISOString(),
      mode_of_purchase: opts.mode_of_purchase ?? null,
      note: opts.note ?? null,
      import_id: null,
    });
  };

  for (let m = -MONTHS_BACK; m <= 0; m++) {
    add(m, 1, 9, "Acme Corp", 95000, { account_id: 1, note: "Monthly salary" });
    if (rand() < 0.5) add(m, between(8, 26), 10, pick(["Upwork client", "Design retainer", "Toptal"]), between(12, 40) * 1000, { account_id: 1 });
    if ((m + MONTHS_BACK) % 3 === 2) add(m, 28, 11, "HDFC Bank", between(1500, 2200), { account_id: 1, note: "Savings interest" });

    add(m, 3, 6, "Landlord", 25000, { account_id: 1, mode_of_purchase: "online" });
    add(m, 10, 5, "BESCOM", between(1400, 2300), { account_id: 1, mode_of_purchase: "online", note: "Electricity" });
    add(m, 15, 5, "ACT Fibernet", 999, { mode_of_purchase: "online" });
    add(m, 20, 5, "Jio", 599, { mode_of_purchase: "online" });
    add(m, 5, 7, "Netflix", 649, { mode_of_purchase: "online" });
    // Spotify raised its price two months ago (an insight looks for this).
    add(m, 12, 7, "Spotify", m >= -2 ? 139 : 119, { mode_of_purchase: "online" });
    add(m, 2, 8, "cult.fit", 1500, { mode_of_purchase: "online" });

    for (const day of [4, 11, 18, 25]) {
      const store = pick(["BigBasket", "Zepto", "DMart", "Blinkit"]);
      add(m, day + between(0, 2), 2, store, between(9, 35) * 100, { mode_of_purchase: store === "DMart" ? "offline" : "online" });
    }
    for (let i = 0; i < between(7, 12); i++) {
      const place = pick(["Swiggy", "Zomato", "Starbucks", "Third Wave Coffee", "Meghana Foods", "Chai Point"]);
      const online = place === "Swiggy" || place === "Zomato";
      add(m, between(1, 28), 1, place, between(18, 120) * 10, {
        mode_of_purchase: online ? "online" : "offline",
        account_id: !online && rand() < 0.3 ? 2 : undefined,
      });
    }
    for (let i = 0; i < between(6, 10); i++) {
      const ride = pick(["Uber", "Ola", "Rapido", "Namma Metro"]);
      add(m, between(1, 28), 3, ride, between(8, 60) * 10, { mode_of_purchase: "online", account_id: ride === "Namma Metro" ? 3 : undefined });
    }
    add(m, between(5, 25), 3, "Indian Oil", between(20, 30) * 100, { mode_of_purchase: "offline", note: "Fuel" });
    for (let i = 0; i < between(1, 4); i++) {
      add(m, between(1, 28), 4, pick(["Amazon", "Myntra", "Zara", "Decathlon", "IKEA"]), between(8, 45) * 100, { mode_of_purchase: "online" });
    }
    for (let i = 0; i < between(0, 2); i++) {
      add(m, between(1, 28), 7, "BookMyShow", between(40, 90) * 10, { mode_of_purchase: "online" });
    }
    if (rand() < 0.7) add(m, between(1, 28), 8, "Apollo Pharmacy", between(30, 150) * 10, { mode_of_purchase: "offline" });
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows.map((r, i) => ({ ...r, id: i + 1 }));
}

// Rows the insight rules look for: bank charges, one month of card interest and a
// food-delivery habit growing over the last two months. They use their own random
// stream and come after the rows above, so those keep their ids and amounts.
function generateInsightExtras(firstId: number): Transaction[] {
  const r = mulberry32(20261129);
  const within = (min: number, max: number) => Math.round(min + r() * (max - min));
  const rows: Omit<Transaction, "id">[] = [];
  const add = (monthOffset: number, day: number, category_id: number, description: string, amount: number, account_id: number, note: string | null = null) => {
    const d = monthsFromNow(monthOffset, day);
    if (d.getMonth() !== (now.getMonth() + monthOffset + 120) % 12) return;
    d.setHours(within(9, 21), within(0, 59));
    if (d > now) return;
    rows.push({ type: "expense", amount, description, category_id, account_id, date: d.toISOString(), mode_of_purchase: "online", note, import_id: null });
  };

  add(-5, 30, 12, "SMS alert charges", 17.7, 1, "Quarterly, incl. GST");
  add(-2, 30, 12, "SMS alert charges", 17.7, 1, "Quarterly, incl. GST");
  add(-4, 7, 12, "Debit card annual fee", 590, 1, "₹500 + GST");
  add(-3, 18, 12, "ATM withdrawal charges", 23.6, 1, "Over the free limit");
  add(-1, 14, 12, "Finance charges", 2140, 4, "Interest on the unpaid card balance");

  for (let i = 0; i < 4; i++) add(-1, within(3, 28), 1, r() < 0.5 ? "Swiggy" : "Zomato", within(24, 60) * 10, r() < 0.5 ? 4 : 1);
  const today = now.getDate();
  for (let i = 0; i < 13; i++) add(0, within(1, Math.max(1, today)), 1, r() < 0.55 ? "Swiggy" : "Zomato", within(24, 65) * 10, r() < 0.5 ? 4 : 1);

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows.map((row, i) => ({ ...row, id: firstId + i }));
}

// Rows the unusual-charge alerts look for (docs/FEATURES.md Track D #6), all within
// the last 45 days: a double charge minutes apart, an amount far above a merchant's
// usual, a large first payment to a new merchant and a bank fee. Like the extras
// above, they use their own random stream and come last, so no earlier row changes.
function generateAdviceExtras(firstId: number, history: Transaction[]): Transaction[] {
  const r = mulberry32(20261201);
  const rows: Omit<Transaction, "id">[] = [];
  const add = (d: Date, category_id: number, description: string, amount: number, account_id: number, note: string | null = null) => {
    if (d > now) return;
    rows.push({ type: "expense", amount, description, category_id, account_id, date: d.toISOString(), mode_of_purchase: "online", note, import_id: null });
  };
  const daysAgo = (n: number, hour: number, minute: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, hour, minute);

  // Two identical Swiggy charges 4 minutes apart, earlier this month when possible.
  const doubleDay = now.getDate() > 3 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3, 13, 5) : daysAgo(3, 13, 5);
  add(doubleDay, 1, "Swiggy", 486, 1);
  add(new Date(doubleDay.getTime() + 4 * 60_000), 1, "Swiggy", 486, 1);

  // A party order far above the usual at a restaurant: over 3× the median of its past
  // charges and over ₹1,000. Food & Dining, so it doesn't start a new category spike.
  const past = history.filter((t) => t.description === "Meghana Foods").map((t) => t.amount).sort((a, b) => a - b);
  const usual = past.length ? past[Math.floor(past.length / 2)] : 600;
  add(daysAgo(11, 20, 20 + Math.floor(r() * 30)), 1, "Meghana Foods", Math.max(1600, Math.ceil((usual * 3.6) / 10) * 10), 1, "Party order");

  // A first payment to an electronics store, in the previous month (so this month's
  // Shopping budget keeps its story) and at most 45 days ago.
  const back = daysAgo(25, 18, 40);
  const bigBuy = back.getMonth() === now.getMonth() ? new Date(now.getFullYear(), now.getMonth(), 0, 18, 40) : back;
  add(bigBuy, 4, "Croma", 24990, 1, "Noise-cancelling headphones");

  // An ATM fee a week ago.
  add(daysAgo(7, 11, 10 + Math.floor(r() * 40)), 12, "ATM withdrawal charges", 23.6, 1, "Over the free limit");

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows.map((row, i) => ({ ...row, id: firstId + i }));
}

const baseTransactions = generateTransactions();
const insightExtras = generateInsightExtras(baseTransactions.length + 1);
export const transactions: Transaction[] = [
  ...baseTransactions,
  ...insightExtras,
  ...generateAdviceExtras(baseTransactions.length + insightExtras.length + 1, [...baseTransactions, ...insightExtras]),
];

export const budgets: StoredBudget[] = [-1, 0].flatMap((offset, i) => {
  const d = monthsFromNow(offset, 1);
  // Tuned so this month shows a realistic mix against the seeded spend: Food &
  // Dining clearly over (the food-delivery story in Insights), Groceries and
  // Transport near their limits, the rest on track.
  const limits: [number, number][] = [
    [1, 9000],
    [2, 12000],
    [3, 7000],
    [4, 8000],
    [5, 6000],
    [7, 2500],
  ];
  return limits.map(([category_id, amount], j) => ({
    id: i * limits.length + j + 1,
    category_id,
    month: d.getMonth() + 1,
    year: d.getFullYear(),
    amount,
  }));
});

export const goals: Goal[] = [
  {
    id: 1,
    name: "Emergency fund",
    description: "Six months of expenses, parked in a liquid fund.",
    target_amount: 300000,
    saved_amount: 185000,
    target_date: isoDate(monthsFromNow(9, 0)),
    created_at: "2026-01-04T09:00:00+05:30",
  },
  {
    id: 2,
    name: "Goa trip",
    description: "December, with the college group.",
    target_amount: 60000,
    saved_amount: 42000,
    target_date: isoDate(monthsFromNow(2, 15)),
    created_at: "2026-05-12T09:00:00+05:30",
  },
  {
    id: 3,
    name: "Bike down payment",
    description: null,
    target_amount: 80000,
    saved_amount: 12000,
    target_date: isoDate(monthsFromNow(6, 0)),
    created_at: "2026-08-20T09:00:00+05:30",
  },
  {
    id: 4,
    name: "New laptop",
    description: "Replace the 2019 machine.",
    target_amount: 120000,
    saved_amount: 120000,
    target_date: isoDate(monthsFromNow(-1, 1)),
    created_at: "2025-11-02T09:00:00+05:30",
  },
];

const updated = monthsFromNow(0, Math.max(1, now.getDate() - 2)).toISOString();

// A realistic Indian portfolio: index + active funds (two on regular plans), a few
// large-cap stocks, gold, a liquid fund, an FD and PPF. Mutual funds look as if they
// came from a CAS import; the rest were added by hand.
const manual = { source: "manual" as const, isin: null };
const fromCas = { source: "import" as const };

export const holdings: Holding[] = [
  { id: 1, name: "UTI Nifty 50 Index Fund", symbol: null, ...fromCas, isin: "INF789F01XA0", asset_type: "mutual_fund", asset_class: "equity", sub_category: "Index", platform: "Kuvera", plan: "direct", units: 1520.4, avg_buy_price: 142.3, current_price: 161.8, xirr: 12.4, updated_at: updated },
  { id: 2, name: "Parag Parikh Flexi Cap Fund", symbol: null, ...fromCas, isin: "INF879O01027", asset_type: "mutual_fund", asset_class: "equity", sub_category: "Flexi Cap", platform: "Groww", plan: "direct", units: 820.5, avg_buy_price: 68.2, current_price: 84.9, xirr: 16.8, updated_at: updated },
  { id: 8, name: "HDFC Mid-Cap Opportunities Fund", symbol: null, ...fromCas, isin: "INF179K01CR2", asset_type: "mutual_fund", asset_class: "equity", sub_category: "Mid Cap", platform: "HDFC Bank", plan: "regular", units: 410, avg_buy_price: 142.1, current_price: 178.4, xirr: 19.2, updated_at: updated },
  { id: 9, name: "Axis Small Cap Fund", symbol: null, ...fromCas, isin: "INF846K01K35", asset_type: "mutual_fund", asset_class: "equity", sub_category: "Small Cap", platform: "Groww", plan: "direct", units: 600, avg_buy_price: 82.4, current_price: 98.6, xirr: 14.1, updated_at: updated },
  { id: 10, name: "ICICI Prudential Equity & Debt Fund", symbol: null, ...fromCas, isin: "INF109K01Y72", asset_type: "mutual_fund", asset_class: "hybrid", sub_category: "Aggressive Hybrid", platform: "HDFC Bank", plan: "regular", units: 300, avg_buy_price: 290.5, current_price: 352.2, xirr: 15.6, updated_at: updated },
  { id: 11, name: "ICICI Prudential Liquid Fund", symbol: null, ...fromCas, isin: "INF109K01VQ1", asset_type: "mutual_fund", asset_class: "debt", sub_category: "Liquid", platform: "Kuvera", plan: "direct", units: 120, avg_buy_price: 352.1, current_price: 361.4, xirr: 6.9, updated_at: updated },
  { id: 3, name: "Reliance Industries", symbol: "RELIANCE", ...manual, asset_type: "stock", asset_class: "equity", sub_category: "Large Cap", platform: "Zerodha", plan: null, units: 25, avg_buy_price: 2480, current_price: 2912, xirr: null, updated_at: updated },
  { id: 4, name: "Infosys", symbol: "INFY", ...manual, asset_type: "stock", asset_class: "equity", sub_category: "Large Cap", platform: "Zerodha", plan: null, units: 40, avg_buy_price: 1610, current_price: 1488, xirr: null, updated_at: updated },
  { id: 5, name: "HDFC Bank", symbol: "HDFCBANK", ...manual, asset_type: "stock", asset_class: "equity", sub_category: "Large Cap", platform: "Zerodha", plan: null, units: 30, avg_buy_price: 1540, current_price: 1702, xirr: null, updated_at: updated },
  { id: 6, name: "Nippon India Gold BeES", symbol: "GOLDBEES", ...manual, asset_type: "etf", asset_class: "gold", sub_category: "Gold ETF", platform: "Zerodha", plan: null, units: 300, avg_buy_price: 52.1, current_price: 71.4, xirr: null, updated_at: updated },
  { id: 7, name: "SBI Fixed Deposit", symbol: null, ...manual, asset_type: "fixed_deposit", asset_class: "debt", sub_category: "Fixed Deposit", platform: "SBI", plan: null, units: 1, avg_buy_price: 100000, current_price: 104250, xirr: null, updated_at: updated },
  { id: 12, name: "Public Provident Fund", symbol: null, ...manual, asset_type: "other", asset_class: "debt", sub_category: "PPF", platform: "SBI", plan: null, units: 1, avg_buy_price: 150000, current_price: 168400, xirr: null, updated_at: updated },
];

// The financial profile (B-66). Nothing is filled in until the user saves it once;
// advice uses defaults until then. Read by ./mock-advice.ts and ./mock-insights.ts.
export const financialProfile: FinancialProfile = {
  birth_year: null,
  dependents: 0,
  employment: null,
  risk_comfort: null,
  tax_regime: null,
  emergency_months_target: 6,
  monthly_income_override: null,
  updated_at: null,
};

let lastId = 1000;
export const nextId = () => ++lastId;
