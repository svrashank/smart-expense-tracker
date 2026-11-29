// Portfolio maths shared by the Investments page, its panels and the Overview.
import type { AssetClass, Holding } from "../../api/types";
import { ASSET_CLASSES } from "../../lib/categories";
import { OTHER_COLOR } from "../../theme";

export interface HoldingRow extends Holding {
  invested: number;
  value: number;
  gain: number;
  gainPct: number;
}

export function withFigures(h: Holding): HoldingRow {
  const invested = h.units * h.avg_buy_price;
  const value = h.units * h.current_price;
  return { ...h, invested, value, gain: value - invested, gainPct: invested ? ((value - invested) / invested) * 100 : 0 };
}

export function sumFigures(rows: HoldingRow[]) {
  const invested = rows.reduce((n, r) => n + r.invested, 0);
  const value = rows.reduce((n, r) => n + r.value, 0);
  return { invested, value, gain: value - invested, gainPct: invested ? ((value - invested) / invested) * 100 : 0 };
}

// XIRR averaged across the holdings that have one, weighted by current value. It's
// only as complete as those holdings' histories, so callers say how many it covers.
export function weightedXirr(rows: HoldingRow[]) {
  const covered = rows.filter((r) => r.xirr !== null && r.value > 0);
  const weight = covered.reduce((n, r) => n + r.value, 0);
  return {
    xirr: weight > 0 ? covered.reduce((n, r) => n + r.value * (r.xirr ?? 0), 0) / weight : null,
    count: covered.length,
  };
}

export const classMeta = new Map(ASSET_CLASSES.map((a) => [a.type, a]));
export const classColor = (c: AssetClass) => classMeta.get(c)?.color ?? OTHER_COLOR;
export const classLabel = (c: AssetClass) => classMeta.get(c)?.label ?? "Other";

// Value per asset class in the fixed ASSET_CLASSES order, so colours never move.
export function byAssetClass(rows: HoldingRow[]) {
  const total = rows.reduce((n, r) => n + r.value, 0);
  return ASSET_CLASSES.map((a) => {
    const value = rows.filter((r) => r.asset_class === a.type).reduce((n, r) => n + r.value, 0);
    return { ...a, value, pct: total ? (value / total) * 100 : 0 };
  });
}

// Market-cap bucket for equity. Stocks carry the AMFI bucket in sub_category; funds
// carry their SEBI category. Nifty 50 / Sensex index funds and ETFs hold large caps;
// flexi, multi-cap and similar funds hold a mix.
export type CapBucket = "Large cap" | "Mid cap" | "Small cap" | "Across sizes";
export const CAP_BUCKETS: CapBucket[] = ["Large cap", "Mid cap", "Small cap", "Across sizes"];

export function capBucket(h: Holding): CapBucket {
  const sub = (h.sub_category ?? "").toLowerCase();
  if (sub === "large cap") return "Large cap";
  if (sub === "mid cap") return "Mid cap";
  if (sub === "small cap") return "Small cap";
  if ((sub === "index" || h.asset_type === "etf") && /nifty 50|nifty50|sensex|niftybees/i.test(`${h.name} ${h.symbol ?? ""}`)) return "Large cap";
  return "Across sizes";
}

export const SEBI_CATEGORIES = [
  "Large Cap",
  "Mid Cap",
  "Small Cap",
  "Large & Mid Cap",
  "Multi Cap",
  "Flexi Cap",
  "ELSS",
  "Index",
  "Focused",
  "Value",
  "Sectoral",
  "Aggressive Hybrid",
  "Balanced Advantage",
  "Liquid",
  "Overnight",
  "Short Duration",
  "Corporate Bond",
  "Gilt",
];

export const SUB_CATEGORY_OPTIONS: Record<Holding["asset_type"], string[]> = {
  stock: ["Large Cap", "Mid Cap", "Small Cap"],
  mutual_fund: SEBI_CATEGORIES,
  etf: ["Index", "Gold ETF", "Sectoral", "International"],
  gold: ["Sovereign Gold Bond", "Digital gold", "Physical gold"],
  fixed_deposit: ["Fixed Deposit", "Recurring Deposit"],
  crypto: [],
  other: ["PPF", "EPF", "NPS", "Bonds", "Real estate"],
};

export const COMMON_PLATFORMS = ["Zerodha", "Groww", "Kuvera", "Coin", "Upstox", "INDmoney", "Paytm Money"];
