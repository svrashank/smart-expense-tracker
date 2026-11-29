// Reads a generic CSV/Excel table with a user-chosen column mapping. The column
// mapping screen uses it for its live preview. The backend does the same parse
// for real in POST /imports/{id}/mapping (the mock reuses this file).
import type { ColumnMapping, ColumnRole, DateFormat, TransactionType } from "../../api/types";

export const DATE_FORMATS: DateFormat[] = ["DD/MM/YYYY", "DD-MM-YYYY", "DD/MM/YY", "DD-MMM-YYYY", "YYYY-MM-DD", "MM/DD/YYYY"];

export const ROLE_OPTIONS: { role: ColumnRole; label: string }[] = [
  { role: "date", label: "Date" },
  { role: "description", label: "Description" },
  { role: "debit", label: "Debit (money out)" },
  { role: "credit", label: "Credit (money in)" },
  { role: "amount", label: "Amount (+ and −)" },
  { role: "balance", label: "Balance" },
  { role: "reference", label: "Reference" },
  { role: "ignore", label: "Ignore" },
];

export const ROLE_LABELS = Object.fromEntries(ROLE_OPTIONS.map((o) => [o.role, o.label])) as Record<ColumnRole, string>;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// "01/04/25" + "DD/MM/YY" → "2025-04-01". null when the text doesn't fit the format.
export function parseDate(raw: string, format: DateFormat): string | null {
  const value = raw.trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[AaPp][Mm])?$/, "");
  let d: number, m: number, y: number;
  let match: RegExpMatchArray | null;
  switch (format) {
    case "DD/MM/YYYY":
      if (!(match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return null;
      [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case "DD-MM-YYYY":
      if (!(match = value.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/))) return null;
      [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case "DD/MM/YY":
      if (!(match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/))) return null;
      [d, m, y] = [Number(match[1]), Number(match[2]), 2000 + Number(match[3])];
      break;
    case "DD-MMM-YYYY": {
      if (!(match = value.match(/^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})$/))) return null;
      const month = MONTHS.indexOf(match[2].toUpperCase());
      if (month === -1) return null;
      [d, m, y] = [Number(match[1]), month + 1, Number(match[3])];
      break;
    }
    case "YYYY-MM-DD":
      if (!(match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return null;
      [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
    case "MM/DD/YYYY":
      if (!(match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return null;
      [m, d, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
      break;
  }
  if (m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// "1,24,500.00", "-486.00", "(486.00)", "486.00 Dr", "₹ 486" → signed number.
// null for an empty cell, NaN for text that isn't a number.
export function parseAmount(raw: string | undefined): number | null {
  let value = (raw ?? "").trim();
  if (!value || value === "-") return null;
  let sign = 1;
  if (/\s*(dr|cr)\.?$/i.test(value)) {
    sign = /dr\.?$/i.test(value) ? -1 : 1;
    value = value.replace(/\s*(dr|cr)\.?$/i, "");
  }
  if (/^\(.*\)$/.test(value)) {
    sign = -sign;
    value = value.slice(1, -1);
  }
  const n = Number(value.replace(/[₹,\s]|INR|Rs\.?/gi, ""));
  return Number.isFinite(n) ? n * sign : NaN;
}

export interface MappedRow {
  line: number; // 0-based index into the table
  date: string;
  description: string;
  reference: string | null;
  amount: number; // positive
  type: TransactionType;
  balance: number | null;
}

export interface MappingResult {
  rows: MappedRow[];
  errors: { line: number; message: string }[];
}

type MappingShape = Omit<ColumnMapping, "save_as">;

// What's missing from a mapping before it can be read, as a sentence. null = fine.
export function mappingProblem(mapping: Pick<MappingShape, "columns">): string | null {
  const count = (role: ColumnRole) => mapping.columns.filter((c) => c === role).length;
  if (count("date") === 0) return "Pick the column that holds the date.";
  if (count("date") > 1) return "Only one column can be the date.";
  if (count("description") === 0) return "Pick the column that describes each transaction.";
  const split = count("debit") + count("credit");
  if (count("amount") === 0 && split === 0) return "Pick an Amount column, or Debit and Credit columns.";
  if (count("amount") > 0 && split > 0) return "Use one Amount column or Debit and Credit columns, not both.";
  if (count("amount") > 1) return "Only one column can be the amount.";
  return null;
}

export function applyMapping(table: string[][], mapping: MappingShape): MappingResult {
  const rows: MappedRow[] = [];
  const errors: MappingResult["errors"] = [];
  const at = (role: ColumnRole) => mapping.columns.flatMap((c, i) => (c === role ? [i] : []));
  const [dateCol] = at("date");
  const descCols = at("description");
  const [amountCol] = at("amount");
  const [debitCol] = at("debit");
  const [creditCol] = at("credit");
  const [balanceCol] = at("balance");
  const [refCol] = at("reference");

  for (let line = mapping.header_row + 1; line < table.length; line++) {
    const cells = table[line] ?? [];
    if (cells.every((c) => !c.trim())) continue;
    const dateText = (cells[dateCol] ?? "").trim();

    let signed: number | null = null;
    let bad = false;
    if (amountCol !== undefined) {
      const n = parseAmount(cells[amountCol]);
      if (n !== null && Number.isNaN(n)) bad = true;
      else if (n !== null) signed = mapping.amount_sign === "negative_is_expense" ? n : -n;
    } else {
      const debit = debitCol !== undefined ? parseAmount(cells[debitCol]) : null;
      const credit = creditCol !== undefined ? parseAmount(cells[creditCol]) : null;
      if ((debit !== null && Number.isNaN(debit)) || (credit !== null && Number.isNaN(credit))) bad = true;
      else if (debit) signed = -Math.abs(debit);
      else if (credit) signed = Math.abs(credit);
    }

    // Footers ("*** End of statement ***") and notes have neither a date nor an amount.
    const date = dateText ? parseDate(dateText, mapping.date_format) : null;
    if (!date) {
      if (dateText && (signed !== null || bad)) errors.push({ line, message: `“${dateText}” isn't a ${mapping.date_format} date.` });
      continue;
    }
    if (bad) {
      errors.push({ line, message: "The amount on this line isn't a number." });
      continue;
    }
    if (!signed) continue; // opening-balance lines and zero rows

    const description = descCols
      .map((i) => (cells[i] ?? "").trim())
      .filter(Boolean)
      .join(" ");
    const balance = balanceCol !== undefined ? parseAmount(cells[balanceCol]) : null;
    rows.push({
      line,
      date,
      description: description || "(no description)",
      reference: refCol !== undefined ? (cells[refCol] ?? "").trim() || null : null,
      amount: Math.round(Math.abs(signed) * 100) / 100,
      type: signed < 0 ? "expense" : "income",
      balance: balance === null || Number.isNaN(balance) ? null : balance,
    });
  }
  return { rows, errors };
}

// ---------- First guesses, so most files need only a glance ----------

// The header is the first line that names a date column and a description column.
export function guessHeaderRow(table: string[][]): number {
  const index = table.findIndex(
    (cells) =>
      cells.filter((c) => c.trim()).length >= 3 &&
      cells.some((c) => /date/i.test(c)) &&
      cells.some((c) => /narration|description|details|particulars|remarks/i.test(c))
  );
  if (index !== -1) return index;
  let best = 0;
  table.forEach((cells, i) => {
    if (cells.filter((c) => c.trim()).length > table[best].filter((c) => c.trim()).length) best = i;
  });
  return best;
}

export function guessRoles(header: string[]): ColumnRole[] {
  let haveDate = false;
  return header.map((raw) => {
    const h = raw.toLowerCase();
    if (/balance/.test(h)) return "balance";
    if (/value\s*d(ate|t)/.test(h)) return "ignore";
    if (/date/.test(h)) {
      if (haveDate) return "ignore";
      haveDate = true;
      return "date";
    }
    if (/ref|chq|cheque|utr|\bid\b/.test(h)) return "reference";
    if (/withdrawal|debit|\bdr\b|paid out/.test(h)) return "debit";
    if (/deposit|credit|\bcr\b|paid in/.test(h)) return "credit";
    if (/amount|amt/.test(h)) return "amount";
    if (/narration|description|details|particulars|remarks/.test(h)) return "description";
    return "ignore";
  });
}

export function guessDateFormat(values: string[]): DateFormat {
  const sample = values.filter((v) => v.trim()).slice(0, 30);
  let best: DateFormat = "DD/MM/YYYY";
  let bestScore = -1;
  for (const format of DATE_FORMATS) {
    const score = sample.filter((v) => parseDate(v, format)).length;
    if (score > bestScore) {
      best = format;
      bestScore = score;
    }
  }
  return best;
}

// Card exports usually list spending as positive numbers; bank exports as negative.
export function guessAmountSign(values: string[]): ColumnMapping["amount_sign"] {
  const numbers = values.map(parseAmount).filter((n): n is number => n !== null && !Number.isNaN(n));
  const positive = numbers.filter((n) => n > 0).length;
  return positive > numbers.length * 0.7 ? "negative_is_income" : "negative_is_expense";
}

export function guessMapping(table: string[][]): Omit<ColumnMapping, "save_as"> {
  const header_row = guessHeaderRow(table);
  const columns = guessRoles(table[header_row] ?? []);
  const body = table.slice(header_row + 1);
  const dateCol = columns.indexOf("date");
  const amountCol = columns.indexOf("amount");
  return {
    header_row,
    columns,
    date_format: guessDateFormat(dateCol === -1 ? [] : body.map((r) => r[dateCol] ?? "")),
    amount_sign: amountCol === -1 ? "negative_is_expense" : guessAmountSign(body.map((r) => r[amountCol] ?? "")),
  };
}
