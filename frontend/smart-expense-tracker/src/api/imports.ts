// Statement and investment-statement imports (B-40 … B-51).
// Endpoints and shapes: docs/SCREENS.md and ./types.ts. Today every function is
// backed by the in-memory store in ./mock-imports.ts; swap each body for the real
// call (the endpoint is in the comment above it) and keep the signature.
import * as db from "./mock";
import * as store from "./mock-imports";
import { ApiError } from "./errors";
import { mappingProblem } from "../components/import/mapping";
import type {
  CategoryRule,
  CategoryRuleIn,
  ColumnMapping,
  HoldingImport,
  HoldingImportCommitResult,
  HoldingImportRow,
  ImportBatch,
  ImportCommitResult,
  ImportCounts,
  ImportFileFormat,
  ImportRow,
  ImportRowsUpdate,
  ImportSource,
  RuleMatch,
  Transaction,
} from "./types";

const LATENCY_MS = 250;
const PARSE_MS = 1100; // reading a statement takes a moment on the real backend too
const MAX_BYTES = 10 * 1024 * 1024;

function respond<T>(value: T, ms = LATENCY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
}

function fail(message: string, status = 400, ms = LATENCY_MS): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(message, status)), ms));
}

function findBatch(id: number) {
  const stored = store.batches.find((b) => b.batch.id === id);
  if (!stored) throw new ApiError("We couldn't find that import. It may have been discarded.", 404);
  return stored;
}

function findHoldingImport(id: number) {
  const found = store.holdingImports.find((h) => h.id === id);
  if (!found) throw new ApiError("We couldn't find that statement. It may have been discarded.", 404);
  return found;
}

const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
const formatList = (formats: string[]) => {
  const upper = formats.map((f) => f.toUpperCase());
  return upper.length > 1 ? `${upper.slice(0, -1).join(", ")} or ${upper[upper.length - 1]}` : upper[0];
};

const BANK_WORDS: Record<string, string> = { hdfc: "hdfc", sbi: "sbi", icici: "icici", axis: "axis", kotak: "kotak" };

// The checks the backend runs before parsing: size, type, password, right template.
function checkFile(source: ImportSource, file: File, password?: string): ApiError | null {
  const ext = extension(file.name);
  if (file.size > MAX_BYTES) return new ApiError("This file is over 10 MB. Download a shorter date range and try again.", 413);
  const accepts = (f: string) => source.formats.includes(f as ImportFileFormat) || (f === "xlsx" && source.formats.includes("xls"));
  if (!accepts(ext)) {
    return new ApiError(
      `${source.name} files come as ${formatList(source.formats)}. This one is ${ext ? `a .${ext} file` : "a different type"}. Download it again in one of those formats.`,
      415
    );
  }
  if (file.size === 0) return new ApiError("This file is empty. Download it again and try once more.", 422);
  if (ext === "pdf" && source.password_hint) {
    if (!password) return new ApiError("This PDF is password protected. Enter its password and try again.", 422);
    if (password.trim().toLowerCase() === "wrong") return new ApiError("That password didn't open the file. Check it and try again.", 422);
  }
  if (source.kind === "bank" || source.kind === "credit_card") {
    const name = file.name.toLowerCase();
    const own = Object.keys(BANK_WORDS).find((w) => source.id.startsWith(w));
    const other = Object.keys(BANK_WORDS).find((w) => w !== own && name.includes(w));
    if (other && !(own && name.includes(own))) {
      return new ApiError(`This doesn't look like ${/^[AEIOU]/.test(source.name) ? "an" : "a"} ${source.name} statement. Check you picked the right bank.`, 422);
    }
  }
  return null;
}

const withoutPreview = (batch: ImportBatch): ImportBatch => ({ ...batch, raw_preview: null });

// ---------------- Statement import (B-40 … B-46) ----------------

// GET /api/v1/imports/sources
export const listImportSources = (): Promise<ImportSource[]> => respond(store.allSources());

// POST /api/v1/imports  (multipart: source_id, account_id, password, file)
export async function uploadStatement(input: { source_id: string; account_id: number | null; file: File; password?: string }): Promise<ImportBatch> {
  const source = store.findSource(input.source_id);
  if (!source) return fail("Pick where this statement comes from.", 422);
  if (source.kind === "investment") return fail("Investment statements are read on their own page. Pick the source again.", 422);
  const account = db.accounts.find((a) => a.id === input.account_id);
  if (!account) return fail("Pick the account this statement belongs to.", 422);
  const problem = checkFile(source, input.file, input.password);
  if (problem) return fail(problem.message, problem.status, PARSE_MS / 2);

  const seed = store.hashText(`${input.file.name}:${input.file.size}:${source.id}:${account.id}`);

  // A personal template: we already know the columns.
  const saved = store.userMappings.get(source.id);
  if (saved) {
    const parsed = store.applyMapping(store.genericTable(account, seed), saved);
    if (parsed.rows.length === 0) return fail(`This file doesn't match your “${source.name}” template. Use “Any CSV or Excel” to map it again.`, 422, PARSE_MS);
    const batch = store.makeBatch({ source_id: source.id, account_id: account.id, file_name: input.file.name });
    store.batches.push(store.readyBatch(batch, store.linesFromMapping(parsed.rows), account.id));
    return respond(batch, PARSE_MS);
  }

  if (source.kind === "generic") {
    const table = store.genericTable(account, seed);
    const batch = store.makeBatch({ source_id: source.id, account_id: account.id, file_name: input.file.name, status: "needs_mapping", raw_preview: table.slice(0, 25) });
    store.batches.push({ batch, rows: [], table });
    return respond(batch, PARSE_MS);
  }

  const batch = store.makeBatch({ source_id: source.id, account_id: account.id, file_name: input.file.name });
  store.batches.push(store.readyBatch(batch, store.parseStatement(source, account, input.file.name, seed), account.id));
  return respond(batch, PARSE_MS);
}

// GET /api/v1/imports/{id}
export async function getImport(id: number): Promise<ImportBatch> {
  try {
    return respond(findBatch(id).batch);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
}

// GET /api/v1/imports/{id}/rows
export async function listImportRows(id: number): Promise<ImportRow[]> {
  try {
    return respond(findBatch(id).rows);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
}

// PATCH /api/v1/imports/{id}/rows  body ImportRowsUpdate
export async function updateImportRows(id: number, update: ImportRowsUpdate): Promise<{ rows: ImportRow[]; counts: ImportCounts }> {
  let stored: store.StoredBatch;
  try {
    stored = findBatch(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  if (stored.batch.status !== "ready") return fail("This import can't be changed any more.", 409);
  const category = update.category_id !== undefined ? db.categories.find((c) => c.id === update.category_id) : undefined;
  if (update.category_id !== undefined && !category) return fail("That category no longer exists. Pick another one.", 422);
  const description = update.description?.trim();
  if (update.description !== undefined && !description) return fail("Give the transaction a name.", 422);

  const ids = new Set(update.row_ids);
  const changed: ImportRow[] = [];
  for (const row of stored.rows) {
    if (!ids.has(row.id)) continue;
    // A category only applies to rows of its own type (an expense category on an
    // expense row); other rows are left as they were.
    if (category && category.type === row.type) {
      Object.assign(row, { category_id: category.id, category_source: "manual", confidence: null, reason: "You picked this." });
    }
    if (description) row.description = description;
    if (update.include !== undefined) row.include = update.include;
    changed.push(row);
  }
  stored.batch.counts = store.countRows(stored.rows);
  return respond({ rows: changed, counts: stored.batch.counts });
}

// POST /api/v1/imports/{id}/mapping  body ColumnMapping
export async function submitColumnMapping(id: number, mapping: ColumnMapping): Promise<ImportBatch> {
  let stored: store.StoredBatch;
  try {
    stored = findBatch(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  if (stored.batch.status !== "needs_mapping" || !stored.table) return fail("This file has already been read.", 409);
  const problem = mappingProblem(mapping);
  if (problem) return fail(problem, 422);
  if (mapping.header_row < 0 || mapping.header_row >= stored.table.length) return fail("Pick the row that holds the column names.", 422);
  const saveAs = mapping.save_as?.trim();
  if (mapping.save_as !== null && !saveAs) return fail("Give the template a name, or untick “Save as a template”.", 422);
  if (saveAs && store.allSources().some((s) => s.name.toLowerCase() === saveAs.toLowerCase())) {
    return fail(`You already have a template called “${saveAs}”. Pick another name.`, 409);
  }

  const parsed = store.applyMapping(stored.table, mapping);
  if (parsed.rows.length === 0) return fail(`No transactions were found below row ${mapping.header_row + 1}. Check the header row and the date format.`, 422);
  if (parsed.errors.length > parsed.rows.length * 0.2) {
    const first = parsed.errors[0];
    return fail(`Row ${first.line + 1}: ${first.message} Try another date format.`, 422);
  }

  const batch = stored.batch;
  if (saveAs) {
    const source: ImportSource = {
      id: `user_${db.nextId()}`,
      name: saveAs,
      kind: "generic",
      formats: [extension(batch.file_name) as ImportFileFormat],
      password_hint: null,
      how_to: ["Download the statement the same way as last time.", "Upload it here. Your saved columns are used, so it goes straight to review."],
      owner: "user",
    };
    store.userSources.push(source);
    store.userMappings.set(source.id, { header_row: mapping.header_row, columns: mapping.columns, date_format: mapping.date_format, amount_sign: mapping.amount_sign });
    batch.source_id = source.id;
  }
  const ready = store.readyBatch(batch, store.linesFromMapping(parsed.rows), batch.account_id);
  stored.rows = ready.rows;
  stored.table = null;
  return respond(batch, PARSE_MS / 2);
}

// POST /api/v1/imports/{id}/commit
export async function commitImport(id: number): Promise<ImportCommitResult> {
  let stored: store.StoredBatch;
  try {
    stored = findBatch(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  const { batch, rows } = stored;
  if (batch.status === "committed") return fail("This statement has already been imported.", 409);
  if (batch.status !== "ready") return fail("Map the columns before importing.", 409);
  const missing = rows.filter((r) => r.include && r.category_id === null).length;
  if (missing) return fail(`${missing} row${missing === 1 ? " still needs" : "s still need"} a category. Pick one, or skip ${missing === 1 ? "it" : "them"}.`, 409);

  const included = rows.filter((r) => r.include);
  for (const row of included) {
    const [y, m, d] = row.date.split("-").map(Number);
    const [hh, mm] = (row.time ?? "12:00").split(":").map(Number);
    const transaction: Transaction = {
      id: db.nextId(),
      type: row.type,
      amount: row.amount,
      description: row.description,
      category_id: row.category_id!,
      account_id: batch.account_id,
      date: new Date(y, m - 1, d, hh, mm).toISOString(),
      mode_of_purchase: row.mode_of_purchase,
      note: null,
      import_id: batch.id,
    };
    db.transactions.push(transaction);
    if (row.category_source === "rule") {
      const rule = store.rules.find((r) => row.raw_description.toUpperCase().includes(r.pattern));
      if (rule) rule.match_count += 1;
    }
  }
  Object.assign(batch, { status: "committed", imported_count: included.length, committed_at: new Date().toISOString() });
  // Staging rows are deleted after commit (D-12); the batch keeps its counts.
  stored.rows = [];
  return respond({ imported: included.length, skipped: rows.length - included.length }, 600);
}

// DELETE /api/v1/imports/{id}: discards a batch before commit, undoes it after.
export async function undoImport(id: number): Promise<void> {
  let stored: store.StoredBatch;
  try {
    stored = findBatch(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  const { batch } = stored;
  if (batch.status === "undone") return fail("This import was already undone.", 409);
  if (batch.status === "committed") {
    for (let i = db.transactions.length - 1; i >= 0; i--) {
      if (db.transactions[i].import_id === batch.id) db.transactions.splice(i, 1);
    }
    batch.status = "undone";
  } else {
    store.batches.splice(store.batches.indexOf(stored), 1);
  }
  return respond(undefined, 400);
}

// GET /api/v1/imports  (newest first, without raw_preview)
export const listImports = (): Promise<ImportBatch[]> =>
  respond(store.batches.map((b) => withoutPreview(b.batch)).sort((a, b) => b.created_at.localeCompare(a.created_at)));

// ---------------- Rules ----------------

// GET /api/v1/rules
export const listRules = (): Promise<CategoryRule[]> => respond(store.rules);

function checkRule(input: CategoryRuleIn, ignoreId?: number): ApiError | CategoryRuleIn {
  const pattern = input.pattern.trim().toUpperCase().replace(/\s+/g, " ");
  if (pattern.length < 3) return new ApiError("Use at least 3 characters, so the rule doesn't match everything.", 422);
  if (!db.categories.some((c) => c.id === input.category_id)) return new ApiError("Pick a category for this rule.", 422);
  if (store.rules.some((r) => r.id !== ignoreId && r.pattern === pattern)) return new ApiError(`You already have a rule for “${pattern}”.`, 409);
  return { pattern, category_id: input.category_id, rename_to: input.rename_to?.trim() || null };
}

// POST /api/v1/rules?apply_to_existing=true  body CategoryRuleIn
export async function createRule(input: CategoryRuleIn, opts: { applyToExisting: boolean }): Promise<{ rule: CategoryRule; updated: number }> {
  const checked = checkRule(input);
  if (checked instanceof ApiError) return fail(checked.message, checked.status);
  const category = db.categories.find((c) => c.id === checked.category_id)!;
  const matches = (text: string) => text.toUpperCase().includes(checked.pattern);
  const rule: CategoryRule = { id: store.nextRuleId(), ...checked, match_count: 0, created_at: new Date().toISOString() };

  let updated = 0;
  if (opts.applyToExisting) {
    for (const t of db.transactions) {
      if (t.type !== category.type || !(matches(t.description) || (checked.rename_to && t.description === checked.rename_to))) continue;
      rule.match_count += 1;
      if (t.category_id !== category.id || (checked.rename_to && t.description !== checked.rename_to)) {
        t.category_id = category.id;
        if (checked.rename_to) t.description = checked.rename_to;
        updated += 1;
      }
    }
  }
  // Rows waiting for review pick the rule up too, unless the user set them by hand.
  for (const stored of store.batches.filter((b) => b.batch.status === "ready")) {
    for (const row of stored.rows) {
      if (row.type !== category.type || row.flags.includes("transfer") || row.category_source === "manual" || row.category_source === "rule" || !matches(row.raw_description)) continue;
      Object.assign(row, {
        category_id: category.id,
        category_source: "rule",
        confidence: null,
        reason: `Your rule: the narration contains “${checked.pattern}”.`,
        description: checked.rename_to ?? row.description,
      });
    }
    stored.batch.counts = store.countRows(stored.rows);
  }
  store.rules.push(rule);
  return respond({ rule, updated });
}

// PATCH /api/v1/rules/{id}
export async function updateRule(id: number, input: CategoryRuleIn): Promise<CategoryRule> {
  const rule = store.rules.find((r) => r.id === id);
  if (!rule) return fail("That rule no longer exists.", 404);
  const checked = checkRule(input, id);
  if (checked instanceof ApiError) return fail(checked.message, checked.status);
  Object.assign(rule, checked);
  return respond(rule);
}

// DELETE /api/v1/rules/{id}
export async function deleteRule(id: number): Promise<void> {
  const index = store.rules.findIndex((r) => r.id === id);
  if (index === -1) return fail("That rule no longer exists.", 404);
  store.rules.splice(index, 1);
  return respond(undefined);
}

// GET /api/v1/rules/match?text=
export async function matchRule(text: string): Promise<RuleMatch> {
  const upper = text.toUpperCase();
  const { name } = store.extractMerchant(text);
  const rule = store.rules.find((r) => upper.includes(r.pattern)) ?? null;
  if (rule) return respond({ rule, category_id: rule.category_id, category_source: "rule", description: rule.rename_to ?? name }, 150);
  // Credits read as income, everything else as spending.
  const type = /\bCR\b|NEFT CR|BY TRANSFER|RECEIVED|SALARY|INTEREST|REFUND|CASHBACK/.test(upper) ? "income" : "expense";
  const guess = store.categorise(text, name, type);
  return respond({ rule: null, category_id: guess.category_id, category_source: guess.category_source, description: name }, 150);
}

// ---------------- Investment statement import (B-51) ----------------

// POST /api/v1/holdings/imports  (multipart: source_id, password, file)
export async function uploadHoldingsStatement(input: { source_id: string; file: File; password?: string }): Promise<HoldingImport> {
  const source = store.findSource(input.source_id);
  if (!source || source.kind !== "investment") return fail("Pick which investment statement this is.", 422);
  const problem = checkFile(source, input.file, input.password);
  if (problem) return fail(problem.message, problem.status, PARSE_MS / 2);
  const rows = store.parseHoldings(source);
  const today = new Date();
  const statementDate = source.id === "zerodha_holdings" ? today : new Date(today.getFullYear(), today.getMonth(), 0);
  const found: HoldingImport = {
    id: store.nextHoldingImportId(),
    source_id: source.id,
    file_name: input.file.name,
    statement_date: `${statementDate.getFullYear()}-${String(statementDate.getMonth() + 1).padStart(2, "0")}-${String(statementDate.getDate()).padStart(2, "0")}`,
    status: "ready",
    rows,
    created_at: today.toISOString(),
    committed_at: null,
  };
  store.holdingImports.push(found);
  return respond(found, PARSE_MS);
}

// GET /api/v1/holdings/imports/{id}
export async function getHoldingImport(id: number): Promise<HoldingImport> {
  try {
    return respond(findHoldingImport(id));
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
}

// PATCH /api/v1/holdings/imports/{id}/rows/{row_id}  body { include }
export async function updateHoldingImportRow(id: number, rowId: number, include: boolean): Promise<HoldingImportRow> {
  let found: HoldingImport;
  try {
    found = findHoldingImport(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  if (found.status !== "ready") return fail("This statement has already been applied.", 409);
  const row = found.rows.find((r) => r.id === rowId);
  if (!row) return fail("That holding isn't in this statement.", 404);
  row.include = include;
  return respond(row, 150);
}

// POST /api/v1/holdings/imports/{id}/commit
export async function commitHoldingImport(id: number): Promise<HoldingImportCommitResult> {
  let found: HoldingImport;
  try {
    found = findHoldingImport(id);
  } catch (e) {
    return fail((e as ApiError).message, 404);
  }
  if (found.status === "committed") return fail("This statement has already been applied.", 409);
  const now = new Date().toISOString();
  const result: HoldingImportCommitResult = { created: 0, updated: 0, removed: 0 };
  for (const row of found.rows.filter((r) => r.include)) {
    const fields = {
      name: row.name,
      symbol: row.symbol,
      isin: row.isin,
      asset_type: row.asset_type,
      asset_class: row.asset_class,
      sub_category: row.sub_category,
      platform: row.platform,
      plan: row.plan,
      units: row.units,
      avg_buy_price: row.avg_buy_price,
      current_price: row.current_price,
    };
    const index = db.holdings.findIndex((h) => h.id === row.holding_id);
    if (row.match === "new") {
      db.holdings.push({ ...fields, id: db.nextId(), source: "import", xirr: store.estimateXirr(row), updated_at: now });
      result.created += 1;
    } else if (row.match === "update" && index !== -1) {
      Object.assign(db.holdings[index], fields, { source: "import", updated_at: now });
      result.updated += 1;
    } else if (row.match === "unchanged" && index !== -1) {
      db.holdings[index].updated_at = now;
    } else if (row.match === "missing" && index !== -1) {
      db.holdings.splice(index, 1);
      result.removed += 1;
    }
  }
  Object.assign(found, { status: "committed", committed_at: now });
  return respond(result, 600);
}

// DELETE /api/v1/holdings/imports/{id}: discards a statement that wasn't applied.
// Not in SCREENS.md yet; the review page's Discard button needs it.
export async function discardHoldingImport(id: number): Promise<void> {
  const index = store.holdingImports.findIndex((h) => h.id === id);
  if (index === -1) return fail("We couldn't find that statement.", 404);
  if (store.holdingImports[index].status === "committed") return fail("This statement has already been applied.", 409);
  store.holdingImports.splice(index, 1);
  return respond(undefined);
}

// GET /api/v1/holdings/imports  (newest first)
export const listHoldingImports = (): Promise<HoldingImport[]> => respond([...store.holdingImports].sort((a, b) => b.created_at.localeCompare(a.created_at)));
