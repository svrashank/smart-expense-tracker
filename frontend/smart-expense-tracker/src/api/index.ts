// Every screen talks to the backend through these functions. Today they're backed
// by the in-memory store in ./mock.ts. As each backend task lands, replace the body
// with the real call (the endpoint is in the comment above each function) and keep
// the signature, so no page has to change.
import * as db from "./mock";

// Feature areas live in their own modules and are re-exported here, so pages
// still import everything from "../api".
export * from "./imports";
export * from "./insights";
export * from "./advice";
import { http } from "./client";
import { ApiError } from "./errors";
import type {
  Account,
  AccountIn,
  Budget,
  BudgetIn,
  CashFlowPoint,
  Category,
  CategoryIn,
  CategorySpend,
  DashboardSummary,
  Goal,
  GoalIn,
  Holding,
  HoldingIn,
  Transaction,
  TransactionFilters,
  TransactionIn,
  TransactionPage,
  User,
  UserUpdate,
} from "./types";

const LATENCY_MS = 250;

function respond<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));
}

function fail(message: string, status = 400): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(message, status)), LATENCY_MS));
}

function findOr404<T extends { id: number }>(rows: T[], id: number): T {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new ApiError("Not found", 404);
  return row;
}

function remove<T extends { id: number }>(rows: T[], id: number) {
  const index = rows.findIndex((r) => r.id === id);
  if (index === -1) throw new ApiError("Not found", 404);
  rows.splice(index, 1);
}

const localDateKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const monthKey = (iso: string) => localDateKey(iso).slice(0, 7);
const sum = (rows: Transaction[]) => rows.reduce((total, t) => total + t.amount, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const pctChange = (current: number, previous: number) =>
  previous === 0 ? null : Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;

function monthSpend(month: number, year: number): Map<number, number> {
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const totals = new Map<number, number>();
  for (const t of db.transactions) {
    if (t.type === "expense" && monthKey(t.date) === key) {
      totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + t.amount);
    }
  }
  return totals;
}

function accountBalance(account: (typeof db.accounts)[number]): Account {
  const rows = db.transactions.filter((t) => t.account_id === account.id);
  const income = sum(rows.filter((t) => t.type === "income"));
  const expense = sum(rows.filter((t) => t.type === "expense"));
  return { ...account, balance: round2(account.opening_balance + income - expense) };
}

// ---------------- Auth & user ----------------

// GET /api/v1/users/me (B-12)
export async function getMe(): Promise<User> {
  const { data } = await http.get<User>("/users/me");
  return data;
}

// PATCH /api/v1/users/me (B-12)
export async function updateMe(input: UserUpdate): Promise<User> {
  const { data } = await http.patch<User>("/users/me", input);
  return data;
}

// POST /api/v1/users/me/password (B-12)
export async function changePassword(current: string, next: string): Promise<void> {
  if (!current) return fail("Enter your current password.");
  // Same policy as the backend (B-14): 12 characters minimum, 72 bytes maximum (bcrypt's limit).
  if (next.length < 12) return fail("New password must be at least 12 characters.");
  if (new TextEncoder().encode(next).length > 72) return fail("New password is too long. Use at most 72 bytes.");
  return respond(undefined);
}

// POST /api/v1/users/me/delete. Becomes DELETE /api/v1/users/me with B-18.
// The backend clears the auth cookie in the same response.
export async function deleteMe(password: string): Promise<void> {
  if (!password) throw new ApiError("Enter your password to confirm.");
  await http.post("/users/me/delete", { password });
}

// POST /api/v1/auth/logout clears the auth cookie
export async function logout(): Promise<void> {
  await http.post("/auth/logout");
}

// ---------------- Categories (B-20) ----------------

// The rules from BACKEND_TASKS.md B-20, so the mock fails the same way the backend will.
function checkCategory(input: CategoryIn, id: number | null): Promise<never> | null {
  const name = input.name.trim();
  if (!name || name.length > 30) return fail("Category names are 1 to 30 characters.", 422);
  if (db.categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
    return fail(`You already have a category called "${name}".`, 409);
  }
  return null;
}

const inUseMessage = (used: number) => `${used} transaction${used === 1 ? " uses" : "s use"} this category. Move them to another category first.`;

// GET /api/v1/categories (by type, then name)
export const listCategories = (): Promise<Category[]> =>
  respond([...db.categories].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name)));

// POST /api/v1/categories
export async function createCategory(input: CategoryIn): Promise<Category> {
  const problem = checkCategory(input, null);
  if (problem) return problem;
  const category: Category = {
    ...input,
    name: input.name.trim(),
    necessity: input.type === "expense" ? input.necessity : null,
    id: db.nextId(),
  };
  db.categories.push(category);
  return respond(category);
}

// PATCH /api/v1/categories/{id}
export async function updateCategory(id: number, input: CategoryIn): Promise<Category> {
  const category = findOr404(db.categories, id);
  const problem = checkCategory(input, id);
  if (problem) return problem;
  // Changing the type would turn every transaction in it from expense to income (D-8).
  const used = db.transactions.filter((t) => t.category_id === id).length;
  if (input.type !== category.type && used > 0) return fail(inUseMessage(used), 409);
  Object.assign(category, input, { name: input.name.trim(), necessity: input.type === "expense" ? input.necessity : null });
  return respond(category);
}

// DELETE /api/v1/categories/{id}
export async function deleteCategory(id: number): Promise<void> {
  findOr404(db.categories, id);
  const used = db.transactions.filter((t) => t.category_id === id).length;
  if (used > 0) return fail(inUseMessage(used), 409);
  remove(db.categories, id);
  return respond(undefined);
}

// ---------------- Accounts (B-23) ----------------

// The rules from BACKEND_TASKS.md B-23.
function checkAccount(input: AccountIn, id: number | null): Promise<never> | null {
  const name = input.name.trim();
  if (!name || name.length > 50) return fail("Account names are 1 to 50 characters.", 422);
  if ((input.institution ?? "").length > 50) return fail("Keep the bank or app name under 50 characters.", 422);
  if (input.last4 !== null && !/^\d{4}$/.test(input.last4)) return fail("Last 4 digits should be exactly 4 numbers.", 422);
  if (db.accounts.some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) {
    return fail(`You already have an account called "${name}".`, 409);
  }
  return null;
}

// GET /api/v1/accounts (oldest first)
export const listAccounts = (): Promise<Account[]> => respond(db.accounts.map(accountBalance));

// POST /api/v1/accounts
export async function createAccount(input: AccountIn): Promise<Account> {
  const problem = checkAccount(input, null);
  if (problem) return problem;
  const account = { ...input, name: input.name.trim(), id: db.nextId() };
  db.accounts.push(account);
  return respond(accountBalance(account));
}

// PATCH /api/v1/accounts/{id}
export async function updateAccount(id: number, input: AccountIn): Promise<Account> {
  const account = findOr404(db.accounts, id);
  const problem = checkAccount(input, id);
  if (problem) return problem;
  Object.assign(account, input, { name: input.name.trim() });
  return respond(accountBalance(account));
}

// DELETE /api/v1/accounts/{id}: transactions stay, their account_id becomes null
export async function deleteAccount(id: number): Promise<void> {
  findOr404(db.accounts, id);
  remove(db.accounts, id);
  db.transactions.forEach((t) => {
    if (t.account_id === id) t.account_id = null;
  });
  return respond(undefined);
}

// ---------------- Transactions (B-21) ----------------

// GET /api/v1/transactions?search=&type=&category_id=&account_id=&date_from=&date_to=&page=&page_size=
export async function listTransactions(filters: TransactionFilters): Promise<TransactionPage> {
  if (filters.page < 1 || filters.page_size < 1 || filters.page_size > 100) return fail("page_size must be between 1 and 100.", 422);
  const search = filters.search?.trim().toLowerCase();
  const rows = db.transactions
    .filter((t) => {
      if (filters.type && t.type !== filters.type) return false;
      if (filters.category_id && t.category_id !== filters.category_id) return false;
      if (filters.account_id && t.account_id !== filters.account_id) return false;
      if (filters.import_id && t.import_id !== filters.import_id) return false;
      const day = localDateKey(t.date);
      if (filters.date_from && day < filters.date_from) return false;
      if (filters.date_to && day > filters.date_to) return false;
      if (search && !`${t.description} ${t.note ?? ""}`.toLowerCase().includes(search)) return false;
      return true;
    })
    // Newest first, with id as the tie-break so pages never overlap (B-21).
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const start = (filters.page - 1) * filters.page_size;
  return respond({
    items: rows.slice(start, start + filters.page_size),
    total: rows.length,
    page: filters.page,
    page_size: filters.page_size,
    totals: {
      income: round2(sum(rows.filter((t) => t.type === "income"))),
      expense: round2(sum(rows.filter((t) => t.type === "expense"))),
    },
  });
}

// The rules from BACKEND_TASKS.md B-21. A missing id and someone else's id get the
// same 422, so the mock can't tell them apart either.
function checkTransaction(input: TransactionIn): Promise<never> | null {
  if (!(input.amount > 0)) return fail("Enter an amount above zero.", 422);
  const description = input.description.trim();
  if (!description || description.length > 100) return fail("Keep the payee between 1 and 100 characters.", 422);
  if ((input.note ?? "").length > 1000) return fail("Keep the note under 1,000 characters.", 422);
  if (!db.categories.some((c) => c.id === input.category_id)) return fail("Pick one of your categories.", 422);
  if (input.account_id !== null && !db.accounts.some((a) => a.id === input.account_id)) return fail("Pick one of your accounts.", 422);
  return null;
}

// Not an endpoint: walks GET /transactions 100 rows at a time (the backend's page_size
// cap) for the rare screen that needs every match. Stops after `maxPages` pages.
export async function listAllTransactions(filters: Omit<TransactionFilters, "page" | "page_size">, maxPages = 10): Promise<Transaction[]> {
  const items: Transaction[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const result = await listTransactions({ ...filters, page, page_size: 100 });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) break;
  }
  return items;
}

// POST /api/v1/transactions
export async function createTransaction(input: TransactionIn): Promise<Transaction> {
  const problem = checkTransaction(input);
  if (problem) return problem;
  const transaction: Transaction = { ...input, description: input.description.trim(), id: db.nextId(), import_id: null };
  db.transactions.push(transaction);
  return respond(transaction);
}

// PATCH /api/v1/transactions/{id}
export async function updateTransaction(id: number, input: TransactionIn): Promise<Transaction> {
  const transaction = findOr404(db.transactions, id);
  const problem = checkTransaction(input);
  if (problem) return problem;
  Object.assign(transaction, input, { description: input.description.trim() });
  return respond(transaction);
}

// DELETE /api/v1/transactions/{id}
export async function deleteTransaction(id: number): Promise<void> {
  findOr404(db.transactions, id);
  remove(db.transactions, id);
  return respond(undefined);
}

// ---------------- Budgets (B-33) ----------------

// GET /api/v1/budgets?month=&year=
export async function listBudgets(month: number, year: number): Promise<Budget[]> {
  const spend = monthSpend(month, year);
  return respond(
    db.budgets
      .filter((b) => b.month === month && b.year === year)
      .map((b) => ({ ...b, spent: round2(spend.get(b.category_id) ?? 0) }))
  );
}

// POST /api/v1/budgets
export async function createBudget(input: BudgetIn): Promise<Budget> {
  if (!(input.amount > 0)) return fail("Enter a limit above zero.", 422);
  if (db.categories.find((c) => c.id === input.category_id)?.type !== "expense") return fail("Pick one of your expense categories.", 422);
  const clash = db.budgets.some((b) => b.category_id === input.category_id && b.month === input.month && b.year === input.year);
  if (clash) return fail("This category already has a budget for that month.", 409);
  const budget = { ...input, id: db.nextId() };
  db.budgets.push(budget);
  return respond({ ...budget, spent: round2(monthSpend(input.month, input.year).get(input.category_id) ?? 0) });
}

// PATCH /api/v1/budgets/{id} (only the amount is editable)
export async function updateBudget(id: number, amount: number): Promise<Budget> {
  const budget = findOr404(db.budgets, id);
  if (!(amount > 0)) return fail("Enter a limit above zero.", 422);
  budget.amount = amount;
  return respond({ ...budget, spent: round2(monthSpend(budget.month, budget.year).get(budget.category_id) ?? 0) });
}

// DELETE /api/v1/budgets/{id}
export async function deleteBudget(id: number): Promise<void> {
  remove(db.budgets, id);
  return respond(undefined);
}

// ---------------- Goals (B-34) ----------------

// The rules from BACKEND_TASKS.md B-34.
function checkGoal(input: GoalIn, isNew: boolean): Promise<never> | null {
  const name = input.name.trim();
  if (!name || name.length > 50) return fail("Goal names are 1 to 50 characters.", 422);
  if ((input.description ?? "").length > 500) return fail("Keep the description under 500 characters.", 422);
  if (!(input.target_amount > 0)) return fail("Enter a target above zero.", 422);
  if (isNew && input.target_date <= localDateKey(new Date().toISOString())) return fail("Pick a target date in the future.", 422);
  return null;
}

// GET /api/v1/goals (nearest target date first)
export const listGoals = (): Promise<Goal[]> => respond([...db.goals].sort((a, b) => a.target_date.localeCompare(b.target_date)));

// POST /api/v1/goals
export async function createGoal(input: GoalIn): Promise<Goal> {
  const problem = checkGoal(input, true);
  if (problem) return problem;
  const goal: Goal = { ...input, id: db.nextId(), saved_amount: 0, created_at: new Date().toISOString() };
  db.goals.push(goal);
  return respond(goal);
}

// PATCH /api/v1/goals/{id}
export async function updateGoal(id: number, input: GoalIn): Promise<Goal> {
  const goal = findOr404(db.goals, id);
  const problem = checkGoal(input, false);
  if (problem) return problem;
  Object.assign(goal, input);
  return respond(goal);
}

// POST /api/v1/goals/{id}/contributions  { amount }  (negative amount = withdraw)
export async function contributeToGoal(id: number, amount: number): Promise<Goal> {
  const goal = findOr404(db.goals, id);
  if (amount === 0) return fail("Enter an amount.", 422);
  if (goal.saved_amount + amount < 0) return fail("You can't withdraw more than you've saved.");
  goal.saved_amount = round2(goal.saved_amount + amount);
  return respond(goal);
}

// DELETE /api/v1/goals/{id}
export async function deleteGoal(id: number): Promise<void> {
  remove(db.goals, id);
  return respond(undefined);
}

// ---------------- Investments (pending D-4) ----------------

// GET /api/v1/holdings
export const listHoldings = (): Promise<Holding[]> => respond(db.holdings);

// POST /api/v1/holdings
export async function createHolding(input: HoldingIn): Promise<Holding> {
  const holding: Holding = { ...input, id: db.nextId(), source: "manual", xirr: null, updated_at: new Date().toISOString() };
  db.holdings.push(holding);
  return respond(holding);
}

// PATCH /api/v1/holdings/{id}
export async function updateHolding(id: number, input: HoldingIn): Promise<Holding> {
  const holding = findOr404(db.holdings, id);
  Object.assign(holding, input, { updated_at: new Date().toISOString() });
  return respond(holding);
}

// DELETE /api/v1/holdings/{id}
export async function deleteHolding(id: number): Promise<void> {
  remove(db.holdings, id);
  return respond(undefined);
}

// ---------------- Dashboard aggregates (B-30 … B-32) ----------------

// GET /api/v1/dashboard/summary
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const today = new Date();
  const thisMonth = monthKey(today.toISOString());
  const lastMonth = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1).toISOString());
  const inMonth = (key: string, type: Transaction["type"]) =>
    sum(db.transactions.filter((t) => t.type === type && monthKey(t.date) === key));

  const income = inMonth(thisMonth, "income");
  const expenses = inMonth(thisMonth, "expense");
  const balance = db.accounts.map(accountBalance).reduce((total, a) => total + a.balance, 0);
  const balanceLastMonth = balance - (income - expenses);

  return respond({
    balance: round2(balance),
    income: round2(income),
    expenses: round2(expenses),
    balance_change_pct: pctChange(balance, balanceLastMonth),
    income_change_pct: pctChange(income, inMonth(lastMonth, "income")),
    expenses_change_pct: pctChange(expenses, inMonth(lastMonth, "expense")),
  });
}

// GET /api/v1/dashboard/cash-flow?months=
export async function getCashFlow(months: number): Promise<CashFlowPoint[]> {
  const today = new Date();
  const points: CashFlowPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const key = monthKey(new Date(today.getFullYear(), today.getMonth() - i, 1).toISOString());
    const rows = db.transactions.filter((t) => monthKey(t.date) === key);
    points.push({
      month: key,
      income: round2(sum(rows.filter((t) => t.type === "income"))),
      expenses: round2(sum(rows.filter((t) => t.type === "expense"))),
    });
  }
  return respond(points);
}

// GET /api/v1/dashboard/spend-by-category?month=&year=
export async function getSpendByCategory(month: number, year: number): Promise<CategorySpend[]> {
  const rows = Array.from(monthSpend(month, year), ([category_id, amount]) => ({ category_id, amount: round2(amount) }));
  return respond(rows.sort((a, b) => b.amount - a.amount));
}
