import type { HealthCheck, HealthStatus } from "../../api/types";
import { formatINR } from "../../lib/format";
import { COLORS } from "../../theme";

// Display rules for health checks, shared by the Insights checklist and the
// Overview's Insights panel.
export const STATUS: Record<HealthStatus, { color: string; label: string }> = {
  good: { color: COLORS.accent, label: "Good" },
  fair: { color: COLORS.warning, label: "Fair" },
  poor: { color: COLORS.negative, label: "Needs attention" },
  unknown: { color: COLORS.faint, label: "Not enough data" },
};

// Needs/wants/savings colours: neutral inks for spending, the accent for what's kept.
export const SPLIT_COLORS = [COLORS.muted, COLORS.faint, COLORS.accent];

export function checkValue(c: HealthCheck): string {
  if (c.status === "unknown" || c.value === null) return "—";
  switch (c.key) {
    case "savings_rate":
      return `${Math.round(c.value)}%`;
    case "emergency_fund":
      return `${c.value.toFixed(1)} months`;
    case "needs_wants_savings":
      return (c.breakdown ?? []).map((b) => b.value).join(" · ");
    case "credit_cards":
      return c.value > 0 ? `${formatINR(c.value)} paid` : "No interest paid";
    case "investing_rate":
      return `${Math.round(c.value)}% of income`;
    case "goal_pace":
      return `${c.value} of ${c.target} on pace`;
  }
}

export function targetText(c: HealthCheck): string {
  switch (c.key) {
    case "savings_rate":
      return "target 20%+";
    case "emergency_fund":
      return `target ${c.target ?? 6} months`;
    case "needs_wants_savings":
      return "target 50 · 30 · 20";
    case "credit_cards":
      return "target ₹0";
    case "investing_rate":
      return "target 15%+";
    case "goal_pace":
      return "target all on pace";
  }
}

