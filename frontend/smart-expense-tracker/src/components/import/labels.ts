// Copy and small helpers shared by the import screens.
import type { Account, HoldingImport, ImportBatch, ImportRow, ImportSource, ImportSourceKind, ImportStatus } from "../../api/types";
import { formatDate } from "../../lib/format";

export const SOURCE_GROUPS: { kind: ImportSourceKind; label: string; id: string }[] = [
  { kind: "bank", label: "Bank accounts", id: "bank" },
  { kind: "credit_card", label: "Credit cards", id: "credit-cards" },
  { kind: "upi", label: "UPI apps", id: "upi" },
  { kind: "investment", label: "Investments", id: "investments" },
  { kind: "generic", label: "Other", id: "other" },
];

// One line under a tile, where the formats alone don't say enough.
export const SOURCE_BLURBS: Record<string, string> = {
  cams_cas: "All your mutual funds, from every app",
  nsdl_cas: "Stocks, ETFs and bonds across brokers",
  zerodha_holdings: "One broker's current holdings",
  generic_csv: "Map the columns yourself",
};

const MONOGRAMS: Record<string, string> = {
  hdfc_bank: "HD",
  sbi_bank: "SB",
  icici_bank: "IC",
  axis_bank: "AX",
  kotak_bank: "KO",
  hdfc_card: "HD",
  icici_card: "IC",
  sbi_card: "SB",
  gpay: "GP",
  phonepe: "PP",
  paytm: "PT",
  cams_cas: "CA",
  nsdl_cas: "NS",
  zerodha_holdings: "ZE",
};

// Two letters instead of a logo: we don't use other companies' branding.
export function monogram(source: Pick<ImportSource, "id" | "name">) {
  if (MONOGRAMS[source.id]) return MONOGRAMS[source.id];
  const words = source.name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : source.name.slice(0, 2)).toUpperCase();
}

export const formatList = (formats: string[]) => formats.map((f) => f.toUpperCase()).join(" · ");

export function acceptAttr(source: ImportSource) {
  const exts = source.formats.flatMap((f) => (f === "xls" ? [".xls", ".xlsx"] : [`.${f}`]));
  return exts.join(",");
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatPeriod(start: string | null, end: string | null) {
  if (!start || !end) return "—";
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, { year: !sameYear })} – ${formatDate(end, { year: true })}`;
}

export const STATUS_LABELS: Record<ImportStatus, string> = {
  needs_mapping: "Waiting for review",
  ready: "Waiting for review",
  committed: "Imported",
  undone: "Undone",
};

// The short line under a row's category: why we picked it.
export function reasonLabel(row: Pick<ImportRow, "category_source" | "confidence">) {
  switch (row.category_source) {
    case "rule":
      return "Your rule";
    case "history":
      return "Used before";
    case "keyword":
    case "model":
      return row.confidence !== null && row.confidence < 0.8 ? `Guess · ${Math.round(row.confidence * 100)}%` : "Keyword";
    case "manual":
      return "You picked";
    default:
      return null;
  }
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

// ["2 duplicates", "1 transfer"] → "2 duplicates and 1 transfer"
export const listOf = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? ""));

// Imports read but not finished, newest first, for the hub's "waiting" list.
export interface WaitingImport {
  key: string;
  to: string;
  source: Pick<ImportSource, "id" | "name" | "kind">;
  title: string;
  detail: string;
  investment: boolean;
}

export function waitingImports(batches: ImportBatch[], holdingImports: HoldingImport[], sources: ImportSource[], accounts: Account[]): WaitingImport[] {
  const sourceOf = (id: string) => sources.find((s) => s.id === id) ?? { id, name: "Statement", kind: "generic" as const };
  const statementRows = batches
    .filter((b) => b.status === "ready" || b.status === "needs_mapping")
    .map((b) => ({
      key: `s${b.id}`,
      to: `/import/${b.id}`,
      source: sourceOf(b.source_id),
      title: `${sourceOf(b.source_id).name} · ${accounts.find((a) => a.id === b.account_id)?.name ?? "No account"}`,
      detail: b.status === "needs_mapping" ? "Columns need mapping" : `${plural(b.counts.total, "row")} · read ${formatDate(b.created_at)}`,
      investment: false,
      at: b.created_at,
    }));
  const holdingRows = holdingImports
    .filter((h) => h.status === "ready")
    .map((h) => ({
      key: `h${h.id}`,
      to: `/import/holdings/${h.id}`,
      source: sourceOf(h.source_id),
      title: sourceOf(h.source_id).name,
      detail: `${plural(h.rows.length, "holding")} · read ${formatDate(h.created_at)}`,
      investment: true,
      at: h.created_at,
    }));
  return [...statementRows, ...holdingRows].sort((a, b) => b.at.localeCompare(a.at));
}

