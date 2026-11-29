// In-memory stand-in for the import backend (B-40 … B-51). It never reads the
// uploaded file: it "parses" by generating a year of realistic Indian bank, card
// and UPI narrations, then runs the same pipeline the backend will:
//   extract merchant → transfer check → categorise (rules → history → keywords)
//   → duplicate check → running balances and reconciliation.
// Seeded so every import screen is reachable by URL. Delete it with ./mock.ts.
import * as db from "./mock";
import { applyMapping, type MappedRow } from "../components/import/mapping";
import { parseDateKey, toDateKey } from "../lib/format";
import type {
  AccountIn,
  CategoryRule,
  CategorySource,
  ColumnMapping,
  HoldingImport,
  HoldingImportRow,
  ImportBatch,
  ImportCounts,
  ImportRow,
  ImportSource,
  ModeOfPurchase,
  Transaction,
  TransactionType,
} from "./types";

type Account = AccountIn & { id: number };

// ---------------- Deterministic randomness ----------------

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashText(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRand(seed: number) {
  const next = mulberry32(seed);
  const between = (min: number, max: number) => Math.round(min + next() * (max - min));
  return {
    next,
    between,
    chance: (p: number) => next() < p,
    pick: <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    digits: (n: number) => Array.from({ length: n }, () => between(0, 9)).join(""),
    letters: (n: number) => Array.from({ length: n }, () => String.fromCharCode(65 + between(0, 25))).join(""),
  };
}
type Rand = ReturnType<typeof makeRand>;

// ---------------- Dates ----------------

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const localKey = (iso: string) => toDateKey(new Date(iso));
const dayDiff = (a: string, b: string) => Math.round((parseDateKey(a).getTime() - parseDateKey(b).getTime()) / 86400000);
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const round2 = (n: number) => Math.round(n * 100) / 100;

// Statements are downloaded up to a couple of days ago; rows newer than this many
// days are checked against transactions already in Centsible.
const OVERLAP_DAYS = 35;

// ---------------- Sources ----------------

const step = (...lines: string[]) => lines;

export const SYSTEM_SOURCES: ImportSource[] = [
  {
    id: "hdfc_bank",
    name: "HDFC Bank",
    kind: "bank",
    formats: ["xls", "txt"],
    password_hint: null,
    how_to: step(
      "Log in to NetBanking on a computer.",
      "Open your account statement and pick a date range of up to 12 months.",
      "Download it as XLS, or as delimited text."
    ),
    owner: "system",
  },
  {
    id: "sbi_bank",
    name: "State Bank of India",
    kind: "bank",
    formats: ["xls", "pdf"],
    password_hint: null,
    how_to: step(
      "Log in to SBI online banking on a computer.",
      "Open the account statement and choose a date range of up to a year.",
      "Download it as Excel (preferred) or PDF."
    ),
    owner: "system",
  },
  {
    id: "icici_bank",
    name: "ICICI Bank",
    kind: "bank",
    formats: ["xls", "pdf"],
    password_hint: null,
    how_to: step(
      "Log in to internet banking.",
      "Open the detailed statement for your savings account.",
      "Pick the last 12 months and download it as XLS or PDF."
    ),
    owner: "system",
  },
  {
    id: "axis_bank",
    name: "Axis Bank",
    kind: "bank",
    formats: ["csv", "xls"],
    password_hint: null,
    how_to: step("Log in to internet banking.", "Open the account statement and choose a date range.", "Download it as CSV or XLS."),
    owner: "system",
  },
  {
    id: "kotak_bank",
    name: "Kotak Mahindra Bank",
    kind: "bank",
    formats: ["csv", "pdf"],
    password_hint: null,
    how_to: step("Log in to net banking.", "Open the account statement and pick the last 12 months.", "Download it as CSV or PDF."),
    owner: "system",
  },
  {
    id: "hdfc_card",
    name: "HDFC Bank credit card",
    kind: "credit_card",
    formats: ["pdf"],
    password_hint: "Your bank's statement email says what the password is. It's usually built from your name and date of birth.",
    how_to: step(
      "Open the monthly statement email from your bank, or download the statement from net banking.",
      "Save the PDF. Each statement covers one billing month.",
      "Upload one month at a time."
    ),
    owner: "system",
  },
  {
    id: "icici_card",
    name: "ICICI Bank credit card",
    kind: "credit_card",
    formats: ["pdf"],
    password_hint: "Your bank's statement email says what the password is. It's usually built from your name and date of birth.",
    how_to: step(
      "Open the monthly statement email from your bank, or download the statement from net banking.",
      "Save the PDF. Each statement covers one billing month.",
      "Upload one month at a time."
    ),
    owner: "system",
  },
  {
    id: "sbi_card",
    name: "SBI Card",
    kind: "credit_card",
    formats: ["pdf"],
    password_hint: "The statement email says what the password is. It's usually your date of birth and part of your card number.",
    how_to: step(
      "Open the monthly statement email, or download the statement from the SBI Card website.",
      "Save the PDF. Each statement covers one billing month.",
      "Upload one month at a time."
    ),
    owner: "system",
  },
  {
    id: "gpay",
    name: "Google Pay",
    kind: "upi",
    formats: ["html"],
    password_hint: null,
    how_to: step(
      "On a computer, open Google Takeout and select only Google Pay.",
      "Create the export and download the zip file when it's ready.",
      "Unzip it and upload the activity file (it ends in .html)."
    ),
    owner: "system",
  },
  {
    id: "phonepe",
    name: "PhonePe",
    kind: "upi",
    formats: ["pdf"],
    password_hint: null,
    how_to: step("In the app, open History.", "Tap Download statement and pick a date range.", "Upload the PDF you receive."),
    owner: "system",
  },
  {
    id: "paytm",
    name: "Paytm",
    kind: "upi",
    formats: ["xlsx"],
    password_hint: null,
    how_to: step("In the app, open Balance & history.", "Request a statement for a date range.", "Upload the Excel file you receive by email."),
    owner: "system",
  },
  {
    id: "cams_cas",
    name: "CAMS + KFintech CAS",
    kind: "investment",
    formats: ["pdf"],
    password_hint: "The password you chose when you requested the statement.",
    how_to: step(
      "Go to the CAMS or KFintech website and request a Consolidated Account Statement (CAS).",
      "Choose the detailed version, for the full period, and set a password.",
      "Upload the PDF that arrives by email, usually within minutes."
    ),
    owner: "system",
  },
  {
    id: "nsdl_cas",
    name: "NSDL / CDSL e-CAS",
    kind: "investment",
    formats: ["pdf"],
    password_hint: "Usually your PAN in capitals, like ABCDE1234F.",
    how_to: step(
      "Find the monthly e-CAS email from NSDL or CDSL.",
      "Save the attached PDF. It lists every demat holding across brokers.",
      "Upload it here."
    ),
    owner: "system",
  },
  {
    id: "zerodha_holdings",
    name: "Zerodha holdings",
    kind: "investment",
    formats: ["csv", "xlsx"],
    password_hint: null,
    how_to: step("Log in to Console on a computer.", "Open your holdings.", "Download them as CSV or XLSX."),
    owner: "system",
  },
  {
    id: "generic_csv",
    name: "Any CSV or Excel",
    kind: "generic",
    formats: ["csv", "xls", "xlsx"],
    password_hint: null,
    how_to: step(
      "Download the statement from your bank as CSV or Excel.",
      "Upload it, then tell us which column is which.",
      "Save the layout as a template so next time is one step."
    ),
    owner: "system",
  },
];

// Personal templates saved from a column mapping, and their mappings.
export const userSources: ImportSource[] = [];
export const userMappings = new Map<string, Omit<ColumnMapping, "save_as">>();

export const allSources = () => [...SYSTEM_SOURCES, ...userSources];
export const findSource = (id: string) => allSources().find((s) => s.id === id);

// ---------------- Merchants and keywords ----------------

type Channel =
  | "upi"
  | "pos"
  | "billpay"
  | "neft"
  | "imps"
  | "atm"
  | "nach"
  | "autopay"
  | "self"
  | "interest"
  | "charges"
  | "fee"
  | "card"
  | "card_payment"
  | "cashback";

interface Merchant {
  token: string; // as it appears in narrations
  name: string; // clean display name
  category: string; // built-in keyword category
  confidence: number;
  vpa: string;
  channel: "upi" | "pos" | "billpay";
  card?: string; // how card statements print it
}

const mk = (token: string, name: string, category: string, confidence: number, vpa: string, channel: Merchant["channel"] = "upi", card?: string): Merchant => ({
  token,
  name,
  category,
  confidence,
  vpa,
  channel,
  card,
});

const MERCHANTS: Merchant[] = [
  mk("SWIGGY", "Swiggy", "Food & Dining", 0.96, "swiggy8@ybl", "upi", "SWIGGY BANGALORE"),
  mk("ZOMATO", "Zomato", "Food & Dining", 0.96, "zomato-order@paytm", "upi", "ZOMATO LTD GURGAON"),
  mk("STARBUCKS", "Starbucks", "Food & Dining", 0.92, "tatastarbucks@hdfcbank", "upi", "TATA STARBUCKS BANGALORE"),
  mk("THIRD WAVE", "Third Wave Coffee", "Food & Dining", 0.9, "thirdwavecoffee@icici", "upi", "THIRD WAVE COFFEE BANGALORE"),
  mk("CHAI POINT", "Chai Point", "Food & Dining", 0.88, "chaipoint@axisbank"),
  mk("MEGHANA", "Meghana Foods", "Food & Dining", 0.84, "meghanafoods@sbi", "pos"),
  mk("DOMINOS", "Domino's", "Food & Dining", 0.9, "dominos@hdfcbank", "upi", "DOMINOS PIZZA BANGALORE"),
  mk("BIGBASKET", "BigBasket", "Groceries", 0.95, "bigbasket@hdfcbank", "upi", "BIGBASKET BANGALORE"),
  mk("ZEPTO", "Zepto", "Groceries", 0.92, "zeptomarketplace@ybl"),
  mk("BLINKIT", "Blinkit", "Groceries", 0.92, "blinkit.payu@hdfcbank"),
  mk("DMART", "DMart", "Groceries", 0.9, "dmart@hdfcbank", "pos", "AVENUE SUPERMARTS DMART BANGALORE"),
  mk("LICIOUS", "Licious", "Groceries", 0.82, "licious@icici"),
  mk("UBER", "Uber", "Transport", 0.95, "uber.rides@hdfcbank", "upi", "UBER INDIA SYSTEMS PVT LTD BANGALORE"),
  mk("OLA", "Ola", "Transport", 0.9, "olacabs@ybl"),
  mk("RAPIDO", "Rapido", "Transport", 0.9, "rapido.bike@axisbank"),
  mk("BMRCL", "Namma Metro", "Transport", 0.86, "bmrcl.qr@sbi"),
  mk("IRCTC", "IRCTC", "Transport", 0.92, "irctc.ticket@sbi", "upi", "IRCTC WEB NEW DELHI"),
  mk("INDIAN OIL", "Indian Oil", "Transport", 0.8, "iocl@sbi", "pos", "INDIAN OIL PETROL PUMP BANGALORE"),
  mk("AMAZON", "Amazon", "Shopping", 0.7, "amazon@apl", "upi", "AMAZON PAY INDIA PRIVATE LIMITED BANGALORE"),
  mk("MYNTRA", "Myntra", "Shopping", 0.9, "myntra@icici", "upi", "MYNTRA DESIGNS PVT LTD BANGALORE"),
  mk("DECATHLON", "Decathlon", "Shopping", 0.86, "decathlon@hdfcbank", "pos"),
  mk("CROMA", "Croma", "Shopping", 0.84, "croma@icici", "pos"),
  mk("IKEA", "IKEA", "Shopping", 0.86, "ikea@hdfcbank", "pos"),
  mk("BESCOM", "BESCOM", "Bills & Utilities", 0.97, "bescom@sbi", "billpay"),
  mk("ACT FIBERNET", "ACT Fibernet", "Bills & Utilities", 0.94, "actfibernet@icici"),
  mk("JIO", "Jio", "Bills & Utilities", 0.9, "jiomobility@hdfcbank"),
  mk("AIRTEL", "Airtel", "Bills & Utilities", 0.9, "airtelpayments@airtel"),
  mk("NETFLIX", "Netflix", "Entertainment", 0.97, "netflix@hdfcbank", "upi", "NETFLIX.COM MUMBAI"),
  mk("SPOTIFY", "Spotify", "Entertainment", 0.95, "spotify@hdfcbank", "upi", "SPOTIFY INDIA MUMBAI"),
  mk("BOOKMYSHOW", "BookMyShow", "Entertainment", 0.92, "bookmyshow@icici", "upi", "BOOKMYSHOW MUMBAI"),
  mk("PVR", "PVR Cinemas", "Entertainment", 0.86, "pvrcinemas@hdfcbank", "pos"),
  mk("CULTFIT", "cult.fit", "Health & Fitness", 0.9, "cultfit@icici"),
  mk("APOLLO", "Apollo Pharmacy", "Health & Fitness", 0.86, "apollopharmacy@hdfcbank", "pos"),
  mk("TATA 1MG", "Tata 1mg", "Health & Fitness", 0.85, "tata1mg@icici"),
  mk("ACME CORP", "Acme Corp", "Salary", 0.93, ""),
  mk("UPWORK", "Upwork", "Freelance", 0.85, ""),
  mk("TOPTAL", "Toptal", "Freelance", 0.82, ""),
];

// Plain words that hint at a category when no merchant is recognised.
const KEYWORDS: { pattern: RegExp; word: string; category: string; confidence: number }[] = [
  { pattern: /\bRENT\b/, word: "RENT", category: "Rent", confidence: 0.74 },
  { pattern: /MAINTENANCE/, word: "MAINTENANCE", category: "Bills & Utilities", confidence: 0.62 },
  { pattern: /\bSTORES?\b|KIRANA/, word: "STORES", category: "Groceries", confidence: 0.58 },
  { pattern: /PHARMA|MEDICAL|CHEMIST/, word: "PHARMA", category: "Health & Fitness", confidence: 0.68 },
  { pattern: /PETROL|FUEL/, word: "PETROL", category: "Transport", confidence: 0.78 },
  { pattern: /RESTAURANT|CAFE|BAKERY/, word: "CAFE", category: "Food & Dining", confidence: 0.7 },
  { pattern: /SALARY/, word: "SALARY", category: "Salary", confidence: 0.9 },
  { pattern: /INTEREST|INT\.PD/, word: "INTEREST", category: "Interest", confidence: 0.95 },
  { pattern: /SMS (CHG|CHARGE|ALERT)/, word: "SMS CHARGES", category: "Bills & Utilities", confidence: 0.55 },
];

const wordMatch = (upper: string, token: string) => new RegExp(`(^|[^A-Z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Z0-9]|$)`).test(upper);

export function findMerchant(text: string): Merchant | undefined {
  const upper = text.toUpperCase();
  return MERCHANTS.find((m) => wordMatch(upper, m.token) || upper.includes(m.name.toUpperCase()));
}

interface Party {
  token: string; // as printed in the narration
  name: string; // clean description
  vpa: string;
  merchant?: Merchant;
}

const merchantParty = (m: Merchant): Party => ({ token: m.token, name: m.name, vpa: m.vpa, merchant: m });

const SMALL_WORDS = new Set(["OF", "AND", "THE", "FOR", "TO"]);
const ACRONYMS = new Set(["LIC", "LLP", "SBI", "HDFC", "ICICI", "MF", "SIP", "ICCL", "BSE", "ATM", "UPI", "ACT", "IRCTC", "BESCOM", "PSU", "NEFT", "IMPS"]);
export function titleCase(text: string) {
  return text
    .trim()
    .split(/\s+/)
    .map((word, i) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      if (i > 0 && SMALL_WORDS.has(upper)) return word.toLowerCase();
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(" ");
}

const person = (token: string, vpa: string): Party => ({ token, name: titleCase(token), vpa });

const FRIENDS = [
  person("RAMESH KUMAR", "ramesh.kumar@okaxis"),
  person("ANKIT SHARMA", "ankitsharma92@ybl"),
  person("PRIYA NAIR", "priyanair@okicici"),
  person("SNEHA IYER", "sneha.iyer@okhdfcbank"),
  person("RAHUL VERMA", "9845012345@paytm"),
  person("KIRAN HEGDE", "kiranhegde@oksbi"),
];
const LANDLORD = person("SURESH REDDY", "sureshreddy@okicici");
const MOM = person("SUNITA RAO", "sunitarao@oksbi");
const SOCIETY = person("MANTRI ESPANA OWNERS ASSN", "mantriespana@icici");
const LOCAL_STORE = person("SRI LAKSHMI STORES", "srilakshmistores@ybl");
const PIXEL = person("PIXEL STUDIO LLP", "");
const LIC = person("LIC OF INDIA", "");

const M = Object.fromEntries(MERCHANTS.map((m) => [m.token, merchantParty(m)])) as Record<string, Party>;

// ---------------- Statement events ----------------

interface Ev {
  date: string; // YYYY-MM-DD
  time: string | null;
  channel: Channel;
  type: TransactionType;
  amount: number;
  party: Party;
  note: string;
}

type Profile = "bank_primary" | "bank_secondary" | "card" | "upi";

function profileFor(source: ImportSource, account: Account): Profile {
  if (source.kind === "credit_card" || account.type === "credit_card") return "card";
  if (source.kind === "upi" || account.type === "wallet" || account.type === "cash") return "upi";
  const salaried = db.transactions.some((t) => t.account_id === account.id && t.description === "Acme Corp");
  return salaried ? "bank_primary" : "bank_secondary";
}

function generateEvents(profile: Profile, rand: Rand, start: string, end: string): Ev[] {
  const events: Ev[] = [];
  const first = parseDateKey(start);
  const last = parseDateKey(end);
  const add = (y: number, m: number, day: number, channel: Channel, type: TransactionType, amount: number, party: Party, note = "") => {
    const d = new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
    if (d < first || d > last) return;
    const time = `${String(rand.between(7, 22)).padStart(2, "0")}:${String(rand.between(0, 59)).padStart(2, "0")}`;
    events.push({ date: toDateKey(d), time, channel, type, amount, party, note });
  };
  const spend = (y: number, m: number, parties: Party[], count: number, min: number, max: number, step = 1) => {
    for (let i = 0; i < count; i++) {
      const party = rand.pick(parties);
      const amount = Math.round(rand.between(min, max) / step) * step;
      add(y, m, rand.between(1, 28), party.merchant?.channel ?? "upi", "expense", amount, party, rand.pick(["PAYMENT FROM PHONE", "UPI", "PAY TO MERCHANT"]));
    }
  };

  const food = [M.SWIGGY, M.ZOMATO, M.STARBUCKS, M["THIRD WAVE"], M["CHAI POINT"], M.MEGHANA, M.DOMINOS];
  const groceries = [M.BIGBASKET, M.ZEPTO, M.BLINKIT, M.DMART];
  const rides = [M.UBER, M.OLA, M.RAPIDO, M.BMRCL];
  const shops = [M.AMAZON, M.AMAZON, M.MYNTRA, M.DECATHLON, M.CROMA, M.IKEA];

  for (let cursor = new Date(first.getFullYear(), first.getMonth(), 1); cursor <= last; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) {
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const quarterEnd = m % 3 === 2;
    const mon = MON[m];

    if (profile === "bank_primary") {
      const appraised = new Date(y, m, 1) >= addDays(last, -240);
      add(y, m, 1, "neft", "income", appraised ? 95000 : 88000, merchantParty(MERCHANTS.find((x) => x.token === "ACME CORP")!), `SALARY ${mon}`);
      add(y, m, 3, "imps", "expense", 25000, LANDLORD, `RENT ${mon}`);
      add(y, m, rand.between(9, 11), "billpay", "expense", rand.between(1400, 2300), M.BESCOM);
      add(y, m, 15, "upi", "expense", 999, M["ACT FIBERNET"], "MANDATE");
      add(y, m, 20, "upi", "expense", 599, M.JIO, "RECHARGE");
      add(y, m, 5, "upi", "expense", 649, M.NETFLIX, "MANDATE");
      add(y, m, 12, "upi", "expense", new Date(y, m, 1) >= addDays(last, -80) ? 139 : 119, M.SPOTIFY, "MANDATE");
      add(y, m, 2, "upi", "expense", 1500, M.CULTFIT, "MEMBERSHIP");
      add(y, m, 18, "autopay", "expense", rand.between(12, 42) * 1000 + rand.between(0, 999), M.AMAZON);
      add(y, m, 7, "nach", "expense", 10000, person("ZERODHA BROKING", ""));
      spend(y, m, groceries, rand.between(2, 3), 900, 3500, 10);
      spend(y, m, food, rand.between(4, 7), 180, 1200, 1);
      spend(y, m, rides, rand.between(3, 6), 80, 600, 1);
      add(y, m, rand.between(5, 25), "pos", "expense", rand.between(20, 30) * 100, M["INDIAN OIL"]);
      spend(y, m, shops, rand.between(0, 2), 800, 4500, 1);
      if (rand.chance(0.6)) spend(y, m, [M.BOOKMYSHOW, M.PVR], 1, 400, 900, 10);
      if (rand.chance(0.5)) spend(y, m, [M.APOLLO, M["TATA 1MG"]], 1, 300, 1500, 1);
      if (rand.chance(0.25)) spend(y, m, [M.LICIOUS], 1, 450, 1100, 1);
      if (rand.chance(0.25)) spend(y, m, [M.IRCTC], 1, 450, 2400, 5);
      for (let i = rand.between(0, 2); i > 0; i--) add(y, m, rand.between(1, 28), "upi", "expense", rand.between(2, 15) * 100, rand.pick(FRIENDS), rand.pick(["SENT FROM PHONE", "DINNER", "CAB SPLIT", "UPI"]));
      if (rand.chance(0.5)) add(y, m, rand.between(1, 28), "upi", "income", rand.between(3, 20) * 100, rand.pick(FRIENDS), rand.pick(["SPLIT", "UPI", "RETURN"]));
      if (rand.chance(0.45)) add(y, m, rand.between(1, 28), "atm", "expense", rand.between(4, 10) * 500, M.AMAZON);
      if (rand.chance(0.4)) add(y, m, rand.between(8, 26), "neft", "income", rand.between(12, 40) * 1000, rand.pick([M.UPWORK, M.TOPTAL, PIXEL]), "INV PAYMENT");
      if (rand.chance(0.3)) add(y, m, rand.between(4, 8), "self", "expense", 15000, person("SELF", ""), "OWN ACCOUNT");
      if (rand.chance(0.15)) add(y, m, rand.between(1, 28), "upi", "income", rand.between(300, 2500), M.AMAZON, "REFUND");
      if (quarterEnd) {
        add(y, m, 31, "interest", "income", rand.between(1500, 2200), person("INTEREST", ""));
        add(y, m, 30, "charges", "expense", 17.7, person("SMS CHARGES", ""));
      }
      if (m === 6) add(y, m, 14, "fee", "expense", 590, person("DEBIT CARD FEE", ""));
    }

    if (profile === "bank_secondary") {
      add(y, m, 2, "self", "income", 15000, person("SELF", ""), "OWN ACCOUNT");
      add(y, m, 5, "nach", "expense", 5000, person("ICCL MF SIP", ""));
      add(y, m, 10, "nach", "expense", 3000, person("BSE STAR MF", ""));
      add(y, m, 6, "upi", "expense", 3200, SOCIETY, "MAINTENANCE");
      add(y, m, 8, "imps", "expense", 5000, MOM, "FAMILY");
      spend(y, m, [LOCAL_STORE, LOCAL_STORE, M.LICIOUS, M.ZEPTO], rand.between(1, 3), 250, 1800, 1);
      spend(y, m, [M.SWIGGY, M.ZOMATO, M.DOMINOS], rand.between(1, 3), 200, 900, 1);
      spend(y, m, [M.UBER, M.RAPIDO, M.IRCTC], rand.between(1, 2), 90, 1400, 1);
      if (rand.chance(0.7)) add(y, m, rand.between(18, 24), "upi", "expense", 499, M.AIRTEL, "RECHARGE");
      if (rand.chance(0.5)) spend(y, m, [M.APOLLO, M.AMAZON, M.BOOKMYSHOW], 1, 300, 2400, 1);
      if (rand.chance(0.6)) add(y, m, rand.between(1, 28), "upi", "expense", rand.between(2, 12) * 100, rand.pick(FRIENDS), rand.pick(["SENT FROM PHONE", "UPI"]));
      if (rand.chance(0.35)) add(y, m, rand.between(1, 28), "upi", "income", rand.between(3, 15) * 100, rand.pick(FRIENDS), "UPI");
      if (rand.chance(0.3)) add(y, m, rand.between(1, 28), "atm", "expense", rand.between(4, 8) * 500, M.AMAZON);
      if (rand.chance(0.35)) add(y, m, rand.between(8, 26), "neft", "income", rand.between(10, 30) * 1000, M.UPWORK, "INV PAYMENT");
      if (quarterEnd) {
        add(y, m, 30, "interest", "income", rand.between(300, 650), person("INTEREST", ""));
        add(y, m, 29, "charges", "expense", 17.7, person("SMS CHARGES", ""));
        add(y, m, 15, "billpay", "expense", 4850, LIC, "PREMIUM");
      }
    }

    if (profile === "card") {
      const cardSpend = (parties: Party[], count: number, min: number, max: number) => {
        for (let i = 0; i < count; i++) add(y, m, rand.between(1, 28), "card", "expense", rand.between(min, max), rand.pick(parties));
      };
      cardSpend([M.AMAZON, M.AMAZON, M.AMAZON, M.MYNTRA], rand.between(3, 6), 300, 4800);
      cardSpend([M.SWIGGY, M.ZOMATO, M.STARBUCKS, M.DOMINOS], rand.between(4, 7), 180, 1100);
      cardSpend([M.UBER, M.IRCTC], rand.between(2, 4), 120, 1600);
      cardSpend([M.BIGBASKET], rand.between(1, 2), 900, 3200);
      cardSpend([M.NETFLIX, M.SPOTIFY, M.BOOKMYSHOW], rand.between(1, 2), 139, 900);
      add(y, m, 18, "card_payment", "income", rand.between(9, 30) * 1000 + rand.between(0, 999), person("PAYMENT RECEIVED", ""));
      add(y, m, 22, "cashback", "income", rand.between(60, 420), person("CASHBACK", ""));
      if (rand.chance(0.12)) add(y, m, 21, "fee", "expense", rand.between(400, 2200), person("FINANCE CHARGES", ""));
    }

    if (profile === "upi") {
      spend(y, m, food, rand.between(4, 8), 150, 1100, 1);
      spend(y, m, groceries.filter((p) => p !== M.DMART), rand.between(2, 4), 300, 2800, 1);
      spend(y, m, rides, rand.between(3, 6), 60, 520, 1);
      add(y, m, 20, "upi", "expense", 599, M.JIO, "RECHARGE");
      if (rand.chance(0.5)) spend(y, m, [M.AMAZON, M.BOOKMYSHOW], 1, 300, 2500, 1);
      for (let i = rand.between(1, 3); i > 0; i--) add(y, m, rand.between(1, 28), "upi", "expense", rand.between(2, 15) * 100, rand.pick(FRIENDS), "UPI");
      if (rand.chance(0.6)) add(y, m, rand.between(1, 28), "upi", "income", rand.between(3, 20) * 100, rand.pick(FRIENDS), "UPI");
    }
  }
  return events;
}

// Transactions already in Centsible become statement events again, so the
// overlap window really does contain duplicates of them.
const DESCRIPTION_PARTIES: Record<string, Party> = {
  Landlord: LANDLORD,
  "Society maintenance": SOCIETY,
  Mom: MOM,
  "Upwork client": M.UPWORK,
  Toptal: M.TOPTAL,
  "Design retainer": PIXEL,
  "Namma Metro": M.BMRCL,
};

function eventFromTransaction(t: Transaction): Ev {
  const d = new Date(t.date);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const base = { date: localKey(t.date), time, type: t.type, amount: t.amount, note: "" };
  if (t.description === "HDFC Bank" && t.type === "income") return { ...base, channel: "interest", party: person("INTEREST", "") };
  const aliased = DESCRIPTION_PARTIES[t.description];
  const merchant = findMerchant(t.description);
  const party = aliased ?? (merchant ? merchantParty(merchant) : person(t.description.toUpperCase(), `${t.description.toLowerCase().replace(/[^a-z0-9]/g, "")}@ybl`));
  if (t.type === "income") return { ...base, channel: "neft", party, note: party.token === "ACME CORP" ? `SALARY ${MON[d.getMonth()]}` : "INV PAYMENT" };
  if (party === LANDLORD) return { ...base, channel: "imps", party, note: `RENT ${MON[d.getMonth()]}` };
  if (party === MOM) return { ...base, channel: "imps", party, note: "FAMILY" };
  if (party === SOCIETY) return { ...base, channel: "upi", party, note: "MAINTENANCE" };
  return { ...base, channel: party.merchant?.channel ?? "upi", party, note: t.mode_of_purchase === "online" ? "PAYMENT FROM PHONE" : "UPI" };
}

// ---------------- Narrations, one family per bank/app ----------------

type Family = "hdfc" | "sbi" | "icici" | "axis" | "kotak" | "card" | "gpay" | "phonepe" | "paytm";

function familyOf(sourceId: string): Family {
  if (sourceId.endsWith("_card")) return "card";
  if (sourceId.startsWith("hdfc")) return "hdfc";
  if (sourceId.startsWith("sbi")) return "sbi";
  if (sourceId.startsWith("axis")) return "axis";
  if (sourceId.startsWith("kotak")) return "kotak";
  if (sourceId === "gpay" || sourceId === "phonepe" || sourceId === "paytm") return sourceId;
  return "icici";
}

const IFSC: Record<string, [string, string]> = {
  ybl: ["YESB0YBLUPI", "YESB"],
  paytm: ["PYTM0123456", "PYTM"],
  okaxis: ["UTIB0000000", "UTIB"],
  axisbank: ["UTIB0000100", "UTIB"],
  okicici: ["ICIC0DC0099", "ICIC"],
  icici: ["ICIC0DC0099", "ICIC"],
  okhdfcbank: ["HDFC0000001", "HDFC"],
  hdfcbank: ["HDFC0000001", "HDFC"],
  oksbi: ["SBIN0000001", "SBIN"],
  sbi: ["SBIN0000001", "SBIN"],
  apl: ["UTIB0000553", "UTIB"],
  airtel: ["AIRP0000001", "AIRP"],
};
const BANK_NAMES: Record<string, string> = { YESB: "YES BANK LIMITED YBL", UTIB: "AXIS BANK", ICIC: "ICICI BANK", HDFC: "HDFC BANK", SBIN: "STATE BANK OF INDIA", PYTM: "PAYTM PAYMENTS BANK", AIRP: "AIRTEL PAYMENTS BANK" };

interface NarrationCtx {
  rand: Rand;
  card: string; // masked debit card on the account, "512345XXXXXX1234"
  accountLast4: string;
  ownOther: string; // the user's other account, for self transfers: "HDFC XX4821"
}

function narrate(ev: Ev, family: Family, ctx: NarrationCtx): { text: string; reference: string | null } {
  const { rand } = ctx;
  const p = ev.party;
  const ref = `${rand.pick(["4", "5", "6"])}${rand.digits(11)}`;
  const domain = p.vpa.split("@")[1] ?? "ybl";
  const [ifsc, bank4] = IFSC[domain] ?? ["YESB0YBLUPI", "YESB"];
  const cr = ev.type === "income";
  const neftRef = `${rand.pick(["CITIN", "N", "SBIN"])}${rand.digits(11)}`;
  const quarter = `${MON[parseDateKey(ev.date).getMonth()]}${String(parseDateKey(ev.date).getFullYear()).slice(2)}`;
  const amount = ev.amount.toLocaleString("en-IN", { minimumFractionDigits: 2 });
  const pos = p.merchant?.card?.replace(/ (BANGALORE|MUMBAI|GURGAON|NEW DELHI)$/, "") ?? p.token;

  if (family === "card") {
    switch (ev.channel) {
      case "card_payment":
        return { text: `BBPS PAYMENT RECEIVED - THANK YOU ${rand.digits(10)}`, reference: null };
      case "cashback":
        return { text: "CASHBACK CREDIT", reference: null };
      case "fee":
        return { text: p.token, reference: null };
      default:
        return { text: p.merchant?.card ?? `${p.token} BANGALORE`, reference: rand.digits(11) };
    }
  }
  if (family === "gpay") {
    return { text: cr ? `Received ₹${amount} from ${p.name}` : `Paid ₹${amount} to ${p.name} using Bank Account XXXXXX${ctx.accountLast4}`, reference: ref };
  }
  if (family === "phonepe") return { text: cr ? `Received from ${p.name}` : `Paid to ${p.name}`, reference: ref };
  if (family === "paytm") return { text: cr ? `Received from ${p.name}` : p.merchant ? `Paid to ${p.name}` : `Money sent to ${p.name}`, reference: ref };

  const upi = (): string => {
    switch (family) {
      case "hdfc":
        return `UPI-${p.token}-${p.vpa.toUpperCase()}-${ifsc}-${ref}-${ev.note || "UPI"}`;
      case "sbi":
        return `${cr ? "BY" : "TO"} TRANSFER-UPI/${cr ? "CR" : "DR"}/${ref}/${p.token}/${bank4}/${p.vpa}/${titleCase(ev.note || "Payment")}--`;
      case "axis":
        return `UPI/${p.merchant ? "P2M" : "P2A"}/${ref}/${p.token}/${titleCase(ev.note || "UPI")}/${BANK_NAMES[bank4]}`;
      case "kotak":
        return `UPI/${p.token}/${ref}/${titleCase(ev.note || "UPI")}`;
      default:
        return `UPI/${ref}/${p.token}/${p.vpa}/${titleCase(ev.note || "Payment")}/${BANK_NAMES[bank4]}`;
    }
  };

  switch (ev.channel) {
    case "upi":
      return { text: upi(), reference: ref };
    case "neft":
      if (family === "hdfc") return { text: `NEFT CR-CITI0000002-${p.token}-${ev.note}`, reference: neftRef };
      if (family === "sbi") return { text: `BY TRANSFER-NEFT*CITI0000002*${neftRef}*${p.token}*--`, reference: neftRef };
      if (family === "kotak") return { text: `NEFT ${neftRef} ${p.token} ${ev.note}`, reference: neftRef };
      return { text: `NEFT-${neftRef}-${p.token}-${ev.note}`, reference: neftRef };
    case "imps":
      if (family === "sbi") return { text: `TO TRANSFER-IMPS/${ref}/${p.token}/${ev.note}--`, reference: ref };
      if (family === "axis") return { text: `IMPS/P2A/${ref}/${p.token}/${ev.note}`, reference: ref };
      if (family === "icici") return { text: `MMT/IMPS/${ref}/${ev.note}/${p.token}/ICICI Bank`, reference: ref };
      return { text: `IMPS-${ref}-${p.token}-ICIC-XXXXXXXX3391-${ev.note}`, reference: ref };
    case "pos":
      if (family === "sbi") return { text: `POS PURCH ${ctx.card} ${pos}`, reference: null };
      if (family === "icici" || family === "axis") return { text: `POS/${pos}/${ctx.card}`, reference: null };
      if (family === "kotak") return { text: `PCD/${ctx.card.slice(-4)}/${pos}/BANGALORE`, reference: null };
      return { text: `POS ${ctx.card} ${pos}`, reference: null };
    case "billpay":
      if (family === "sbi") return { text: `TO TRANSFER-INB BILLDESK/${p.token}/${rand.digits(10)}--`, reference: null };
      if (family === "hdfc") return { text: `BILLPAY ${p.token} ${rand.digits(10)}`, reference: null };
      return { text: `BIL/BPAY/${rand.digits(12)}/${p.token}/${ev.note || "BILL"}`, reference: null };
    case "atm": {
      const terminal = `S1A${rand.letters(3)}${rand.digits(2)}`;
      if (family === "hdfc") return { text: `ATW-${ctx.card}-${terminal}-BANGALORE`, reference: null };
      if (family === "sbi") return { text: `ATM WDL-ATM CASH ${rand.digits(4)} MG ROAD BANGALORE`, reference: null };
      if (family === "kotak") return { text: `ATL/${ctx.card.slice(-4)}/${rand.digits(6)}/BANGALORE`, reference: null };
      return { text: `ATM/CASH WDL/${rand.digits(6)}/BANGALORE`, reference: null };
    }
    case "nach":
      if (family === "hdfc") return { text: `ACH D- NACH-${p.token}`, reference: `${rand.letters(4)}${rand.digits(7)}` };
      if (family === "sbi") return { text: `DEBIT-ACHDr ${p.token} ${rand.digits(9)}`, reference: null };
      return { text: `NACH-DR-${p.token}-${rand.digits(8)}`, reference: null };
    case "autopay":
      return { text: `CC 000512345XXXXXX7703 AUTOPAY SI-TAD`, reference: null };
    case "self":
      if (family === "sbi") return { text: `${cr ? "BY" : "TO"} TRANSFER-INB IMPS${ref}/SELF/${ctx.ownOther}--`, reference: ref };
      return { text: `IMPS-${ref}-SELF-${ctx.ownOther}-OWN ACCOUNT TRANSFER`, reference: ref };
    case "interest":
      if (family === "sbi") return { text: "CREDIT INTEREST CAPITALISED", reference: null };
      if (family === "hdfc") return { text: `INTEREST PAID TILL ${parseDateKey(ev.date).getDate()}-${MON[parseDateKey(ev.date).getMonth()]}-${parseDateKey(ev.date).getFullYear()}`, reference: null };
      return { text: `${rand.digits(12)}:Int.Pd:${quarter}`, reference: null };
    case "charges":
      if (family === "sbi") return { text: "SMS CHARGES", reference: null };
      if (family === "hdfc") return { text: `SMS CHGS FOR QTR ENDED ${quarter} INCL GST`, reference: null };
      return { text: `SMS ALERT CHARGES ${quarter}`, reference: null };
    case "fee":
      return { text: family === "sbi" ? "ATM CARD AMC CHGS INCL GST" : `DC ANNUAL FEE ${ctx.card} INCL GST`, reference: null };
    default:
      return { text: p.token, reference: null };
  }
}

// ---------------- Merchant extraction (free text) ----------------

const FAMILY_PATTERNS: RegExp[] = [
  /^UPI-([^-]+)-/, // HDFC
  /UPI\/(?:DR|CR)\/\d+\/([^/]+)\//, // SBI
  /^UPI\/P2[AM]\/\d+\/([^/]+)\//, // Axis
  /^UPI\/\d+\/([^/]+)\//, // ICICI
  /^UPI\/([^/\d][^/]*)\/\d+/, // Kotak
  /^PAID (?:₹[\d,.]+ )?TO (.+?)(?: USING .*)?$/, // UPI apps
  /^(?:RECEIVED (?:₹[\d,.]+ )?FROM|MONEY SENT TO) (.+)$/,
  /^NEFT CR-[A-Z0-9]+-([^-]+)-/,
  /NEFT\*[A-Z0-9]+\*[A-Z0-9]+\*([^*]+)\*/,
  /^NEFT[-/ ][A-Z0-9]+[-/ ]([^-/]+)/,
  /^IMPS-\d+-([^-]+)-/,
  /IMPS\/(?:P2A\/)?\d+\/([^/]+)\//,
  /^MMT\/IMPS\/\d+\/[^/]*\/([^/]+)\//,
  /^POS (?:PURCH )?\S+ (.+)$/,
  /^POS\/([^/]+)\//,
];

export function extractMerchant(text: string): { name: string; key: string; reference: string | null } {
  const upper = text.toUpperCase().trim();
  const reference = upper.match(/(?:^|[^0-9])(\d{12})(?:[^0-9]|$)/)?.[1] ?? null;
  if (/CC 000|AUTOPAY SI|CC AUTOPAY|PAYMENT RECEIVED|BILLDESK.*CARD/.test(upper)) return { name: "Credit card bill", key: "credit card bill", reference };
  if (/ANNUAL FEE|AMC CHGS/.test(upper)) return { name: "Card annual fee", key: "annual fee", reference };
  if (/FINANCE CHARGES/.test(upper)) return { name: "Finance charges", key: "finance charges", reference };
  if (/ATW-|ATM WDL|ATM\/CASH|ATM-CASH|^ATL\//.test(upper)) return { name: "ATM withdrawal", key: "atm", reference };
  if (/\bSELF\b|OWN ACCOUNT/.test(upper)) return { name: "Self transfer", key: "self", reference };
  const merchant = findMerchant(upper);
  if (merchant) return { name: merchant.name, key: merchant.token.toLowerCase(), reference };
  if (/INTEREST|INT\.PD/.test(upper)) return { name: "Interest", key: "interest", reference };
  if (/SMS (CHG|CHARGE|ALERT)/.test(upper)) return { name: "SMS charges", key: "sms charges", reference };
  if (/CASHBACK/.test(upper)) return { name: "Cashback", key: "cashback", reference };
  for (const pattern of FAMILY_PATTERNS) {
    const match = upper.match(pattern);
    if (match) {
      const token = match[1].replace(/\s+(PVT|PRIVATE)?\s*(LTD|LIMITED|LLP)\.?$/, "").trim();
      return { name: titleCase(token), key: token.toLowerCase(), reference };
    }
  }
  const nach = upper.match(/(?:NACH-|ACHDR |NACH-DR-)([A-Z ]+?)(?:\s*\d|-|$)/);
  if (nach) return { name: titleCase(nach[1]), key: nach[1].trim().toLowerCase(), reference };
  const words = upper
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !/\d{3,}/.test(w) && !/^X+\d*$/.test(w));
  const token = words.slice(0, 3).join(" ") || "Unknown";
  return { name: titleCase(token), key: token.toLowerCase(), reference };
}

// ---------------- Transfers ----------------

const TRANSFER_RULES: { pattern: RegExp; reason: string }[] = [
  { pattern: /CC 000|AUTOPAY SI|CC AUTOPAY|PAYMENT RECEIVED|BILLDESK.*CARD/, reason: "Looks like a credit card bill payment." },
  { pattern: /NACH|ACH ?D|ACHDR|ICCL|BSE STAR MF|ZERODHA|GROWW/, reason: "Looks like an SIP or a transfer to your broker." },
  { pattern: /\bSELF\b|OWN ACCOUNT|OWN A\/C/, reason: "Looks like a transfer between your own accounts." },
];

export function transferReason(text: string) {
  const upper = text.toUpperCase();
  return TRANSFER_RULES.find((r) => r.pattern.test(upper))?.reason ?? null;
}

// ---------------- Categorisation: rules → history → keywords ----------------

export const rules: CategoryRule[] = [];
let ruleSeq = 0;
export const nextRuleId = () => ++ruleSeq;

const categoryByName = (name: string) => db.categories.find((c) => c.name === name);

interface Guess {
  category_id: number | null;
  category_source: CategorySource;
  confidence: number | null;
  reason: string | null;
  rename?: string;
  rule?: CategoryRule;
}

const NO_GUESS: Guess = { category_id: null, category_source: "none", confidence: null, reason: null };

// Earlier transactions by description, for the "used before" stage.
function historyIndex() {
  const index = new Map<string, Map<number, number>>();
  for (const t of db.transactions) {
    const key = t.description.toLowerCase();
    const counts = index.get(key) ?? new Map<number, number>();
    counts.set(t.category_id, (counts.get(t.category_id) ?? 0) + 1);
    index.set(key, counts);
  }
  return index;
}
type History = ReturnType<typeof historyIndex>;

export function categorise(raw: string, name: string, type: TransactionType, history: History = historyIndex()): Guess {
  const upper = raw.toUpperCase();
  for (const rule of rules) {
    const category = db.categories.find((c) => c.id === rule.category_id);
    if (category && category.type === type && upper.includes(rule.pattern)) {
      return { category_id: category.id, category_source: "rule", confidence: null, reason: `Your rule: the narration contains “${rule.pattern}”.`, rename: rule.rename_to ?? undefined, rule };
    }
  }

  const past = history.get(name.toLowerCase());
  if (past) {
    const [categoryId, count] = [...past.entries()].sort((a, b) => b[1] - a[1])[0];
    const category = db.categories.find((c) => c.id === categoryId);
    if (category && category.type === type) {
      return {
        category_id: category.id,
        category_source: "history",
        confidence: null,
        reason: `You put ${count} earlier ${name} transaction${count === 1 ? "" : "s"} in ${category.name}.`,
      };
    }
  }

  const merchant = findMerchant(upper);
  if (merchant) {
    const category = categoryByName(merchant.category);
    if (category && category.type === type) {
      return { category_id: category.id, category_source: "keyword", confidence: merchant.confidence, reason: `${merchant.name} is a known ${category.name} merchant.` };
    }
  }
  const keyword = KEYWORDS.find((k) => k.pattern.test(upper));
  if (keyword) {
    const category = categoryByName(keyword.category);
    if (category && category.type === type) {
      return { category_id: category.id, category_source: "keyword", confidence: keyword.confidence, reason: `The narration mentions “${keyword.word}”, which usually means ${category.name}. Worth a check.` };
    }
  }
  return NO_GUESS;
}

// ---------------- Building review rows ----------------

let rowSeq = 0;

export interface ParsedLine {
  date: string;
  time: string | null;
  text: string;
  reference: string | null;
  amount: number;
  type: TransactionType;
  balance: number | null;
  name?: string; // known from the template parser; extracted otherwise
  key?: string;
  mode?: ModeOfPurchase | null;
}

function modeFor(text: string): ModeOfPurchase | null {
  const upper = text.toUpperCase();
  if (/^POS|POS\/|PCD\/|ATW-|ATM/.test(upper)) return "offline";
  if (/UPI|PAID|BILLPAY|BIL\/|BILLDESK/.test(upper)) return "online";
  return null;
}

export function buildRows(lines: ParsedLine[], accountId: number | null, statementEnd: string): ImportRow[] {
  const history = historyIndex();
  const used = new Set<number>();
  const overlapFrom = toDateKey(addDays(parseDateKey(statementEnd), -OVERLAP_DAYS));
  const candidates = db.transactions.filter((t) => t.account_id === accountId && localKey(t.date) >= toDateKey(addDays(parseDateKey(overlapFrom), -1)));

  return lines.map((line, i) => {
    const extracted = extractMerchant(line.text);
    const name = line.name ?? extracted.name;
    const key = line.key ?? extracted.key;
    const guess = categorise(line.text, name, line.type, history);
    const transfer = transferReason(line.text);

    let duplicateOf: number | null = null;
    if (!transfer && line.date >= overlapFrom) {
      const match = candidates.find(
        (t) => !used.has(t.id) && t.type === line.type && Math.abs(t.amount - line.amount) < 0.005 && Math.abs(dayDiff(localKey(t.date), line.date)) <= 1
      );
      if (match) {
        used.add(match.id);
        duplicateOf = match.id;
      }
    }

    const flags: ImportRow["flags"] = [];
    if (duplicateOf) flags.push("duplicate");
    if (transfer) flags.push("transfer");
    const isTransfer = Boolean(transfer);

    return {
      id: ++rowSeq,
      row_number: i + 2,
      date: line.date,
      time: line.time,
      raw_description: line.text,
      description: guess.rename ?? name,
      merchant_key: key,
      reference: line.reference ?? extracted.reference,
      amount: round2(line.amount),
      type: line.type,
      balance: line.balance,
      // A transfer isn't spending, so it gets no category; the reason explains the flag.
      category_id: isTransfer ? null : guess.category_id,
      category_source: isTransfer ? "none" : guess.category_source,
      confidence: isTransfer ? null : guess.confidence,
      reason: isTransfer ? transfer : guess.reason,
      mode_of_purchase: line.mode ?? modeFor(line.text),
      flags,
      duplicate_of: duplicateOf,
      include: flags.length === 0,
    };
  });
}

export function countRows(rows: ImportRow[]): ImportCounts {
  return {
    total: rows.length,
    included: rows.filter((r) => r.include).length,
    duplicates: rows.filter((r) => r.flags.includes("duplicate")).length,
    transfers: rows.filter((r) => r.flags.includes("transfer")).length,
    uncategorized: rows.filter((r) => r.include && r.category_id === null).length,
  };
}

// ---------------- Statement "parsing" ----------------

export interface StoredBatch {
  batch: ImportBatch;
  rows: ImportRow[];
  table: string[][] | null; // the whole generic file while it waits for a mapping
}

export const batches: StoredBatch[] = [];
let batchSeq = 0;
export const nextBatchId = () => ++batchSeq;

const EMPTY_COUNTS: ImportCounts = { total: 0, included: 0, duplicates: 0, transfers: 0, uncategorized: 0 };

function statementRange() {
  const end = addDays(startOfToday(), -2);
  const start = new Date(end.getFullYear() - 1, end.getMonth(), end.getDate() + 1);
  return { start: toDateKey(start), end: toDateKey(end) };
}

function otherAccountLabel(account: Account) {
  const other = db.accounts.find((a) => a.id !== account.id && a.type === "bank");
  if (!other) return "OWN A/C";
  const bank = other.institution === "State Bank of India" ? "SBI" : (other.institution ?? other.name).split(" ")[0].toUpperCase();
  return `${bank} XX${other.last4 ?? "0000"}`;
}

// Events for a statement: synthetic history, plus the overlap window rebuilt from
// transactions already in Centsible (those become the duplicates).
function statementEvents(source: ImportSource, account: Account, rand: Rand, range: { start: string; end: string }) {
  const profile = profileFor(source, account);
  const overlapFrom = toDateKey(addDays(parseDateKey(range.end), -OVERLAP_DAYS));
  const keepInOverlap = (e: Ev) => ["atm", "nach", "autopay", "self", "interest", "charges", "fee", "card_payment", "cashback"].includes(e.channel) || !e.party.merchant;
  const synthetic = generateEvents(profile, rand, range.start, range.end).filter((e) => e.date < overlapFrom || (keepInOverlap(e) && e.party !== LANDLORD && e.party !== SOCIETY && e.party !== MOM && e.channel !== "neft"));
  const existing = db.transactions
    .filter((t) => t.account_id === account.id && localKey(t.date) >= overlapFrom && localKey(t.date) <= range.end)
    .filter((t) => profile !== "upi" || t.mode_of_purchase !== "offline")
    .map(eventFromTransaction)
    .map((e) => (profile === "card" ? { ...e, channel: "card" as Channel } : e));
  const events = [...synthetic, ...existing].sort((a, b) => (a.date === b.date ? (a.type === b.type ? 0 : a.type === "income" ? -1 : 1) : a.date.localeCompare(b.date)));
  return { events, profile };
}

interface Statement {
  lines: ParsedLine[];
  opening: number | null;
  closing: number | null;
  reconciled: boolean | null;
  range: { start: string; end: string };
}

function runningBalances(lines: ParsedLine[], preferredOpening: number) {
  let running = 0;
  let lowest = 0;
  for (const l of lines) {
    running += l.type === "income" ? l.amount : -l.amount;
    lowest = Math.min(lowest, running);
  }
  const opening = Math.max(preferredOpening, Math.ceil((-lowest + 6000) / 1000) * 1000);
  let balance = opening;
  for (const l of lines) {
    balance = round2(balance + (l.type === "income" ? l.amount : -l.amount));
    l.balance = balance;
  }
  return { opening, closing: balance };
}

export function parseStatement(source: ImportSource, account: Account, fileName: string, seed: number): Statement {
  const rand = makeRand(seed);
  const range = statementRange();
  const { events, profile } = statementEvents(source, account, rand, range);
  const family = familyOf(source.id);
  const ctx: NarrationCtx = { rand, card: `512345XXXXXX${rand.digits(4)}`, accountLast4: account.last4 ?? "0000", ownOther: otherAccountLabel(account) };
  const withTimes = source.kind === "upi";
  const lines: ParsedLine[] = events.map((e) => {
    const { text, reference } = narrate(e, family, ctx);
    const special = ["atm", "interest", "charges", "fee", "autopay", "nach", "self", "card_payment", "cashback"].includes(e.channel);
    return {
      date: e.date,
      time: withTimes ? e.time : null,
      text,
      reference,
      amount: e.amount,
      type: e.type,
      balance: null,
      name: special ? undefined : e.party.name,
      key: special ? undefined : e.party.token.toLowerCase(),
      mode: e.channel === "pos" || e.channel === "atm" ? "offline" : ["upi", "billpay", "card"].includes(e.channel) ? "online" : null,
    };
  });

  // Bank statements carry a running balance; cards and UPI apps don't.
  if (profile === "card" || source.kind === "upi") return { lines, opening: null, closing: null, reconciled: null, range };
  const { opening, closing } = runningBalances(lines, account.opening_balance > 0 ? account.opening_balance : 25000);
  // A file whose name says "mismatch" shows the loud reconciliation failure.
  const off = /mismatch/i.test(fileName) ? 1250 : 0;
  return { lines, opening, closing: closing + off, reconciled: off === 0, range };
}

// ---------------- Generic files (column mapping) ----------------

const fmtDDMMYY = (key: string) => {
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};
const fmtDDMMMYYYY = (key: string) => {
  const [y, m, d] = key.split("-");
  return `${d}-${MON[Number(m) - 1].charAt(0)}${MON[Number(m) - 1].slice(1).toLowerCase()}-${y}`;
};
const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// A realistic export: a few lines of account details, the header, the rows, a footer.
export function genericTable(account: Account, seed: number): string[][] {
  const source = account.type === "credit_card" ? SYSTEM_SOURCES.find((s) => s.id === "icici_card")! : SYSTEM_SOURCES.find((s) => s.id === "icici_bank")!;
  const statement = parseStatement(source, account, "", seed);
  const { lines, range } = statement;
  const institution = account.institution ?? account.name;

  if (account.type === "credit_card") {
    const from = addDays(parseDateKey(range.end), -182);
    const recent = lines.filter((l) => l.date >= toDateKey(from)).reverse();
    return [
      [`${account.name}`],
      ["Card number", `XXXX XXXX XXXX ${account.last4 ?? "0000"}`],
      ["Statement period", `${fmtDDMMYY(toDateKey(from))} to ${fmtDDMMYY(range.end)}`],
      ["Credit limit", "2,40,000.00"],
      ["Available credit", "1,96,512.40"],
      [""],
      ["Transaction date", "Transaction details", "Reference no.", "Amount (INR)"],
      ...recent.map((l) => [fmtDDMMMYYYY(l.date), l.text, l.reference ?? "", money(l.type === "expense" ? l.amount : -l.amount)]),
      [""],
      ["Reward points earned this period", "1,284"],
      ["This is a system generated statement."],
    ];
  }

  return [
    [`${institution} - Statement of account`],
    ["Account number", `XXXXXXXX${account.last4 ?? "0000"}`],
    ["Account type", "Savings"],
    ["Statement period", `${fmtDDMMYY(range.start)} to ${fmtDDMMYY(range.end)}`],
    ["Currency", "INR"],
    [""],
    ["Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance"],
    ...lines.map((l) => [
      fmtDDMMYY(l.date),
      fmtDDMMYY(l.date),
      l.text,
      l.reference ?? "",
      l.type === "expense" ? money(l.amount) : "",
      l.type === "income" ? money(l.amount) : "",
      l.balance === null ? "" : money(l.balance),
    ]),
    [""],
    ["*** End of statement ***"],
    ["This is a computer generated statement and does not require a signature."],
  ];
}

// Turns mapped generic rows into a ready batch's rows and balance check.
export function linesFromMapping(mapped: MappedRow[]): Omit<Statement, "range"> & { range: { start: string; end: string } } {
  const lines: ParsedLine[] = [...mapped]
    .sort((a, b) => (a.date === b.date ? 0 : a.date.localeCompare(b.date)))
    .map((r) => ({ date: r.date, time: null, text: r.description, reference: r.reference, amount: r.amount, type: r.type, balance: r.balance }));
  const range = { start: lines[0]?.date ?? "", end: lines[lines.length - 1]?.date ?? "" };
  const withBalance = lines.filter((l) => l.balance !== null);
  if (withBalance.length < lines.length || lines.length === 0) return { lines, opening: null, closing: null, reconciled: null, range };
  const first = lines[0];
  const opening = round2(first.balance! - (first.type === "income" ? first.amount : -first.amount));
  const net = lines.reduce((n, l) => n + (l.type === "income" ? l.amount : -l.amount), 0);
  const closing = lines[lines.length - 1].balance!;
  return { lines, opening, closing, reconciled: Math.abs(opening + net - closing) < 0.5, range };
}

export function makeBatch(fields: Partial<ImportBatch> & Pick<ImportBatch, "source_id" | "account_id" | "file_name">): ImportBatch {
  return {
    id: nextBatchId(),
    status: "ready",
    period_start: null,
    period_end: null,
    opening_balance: null,
    closing_balance: null,
    reconciled: null,
    counts: EMPTY_COUNTS,
    imported_count: 0,
    created_at: new Date().toISOString(),
    committed_at: null,
    raw_preview: null,
    ...fields,
  };
}

export function readyBatch(batch: ImportBatch, statement: Omit<Statement, "range"> & { range: { start: string; end: string } }, accountId: number | null): StoredBatch {
  const rows = buildRows(statement.lines, accountId, statement.range.end);
  Object.assign(batch, {
    status: "ready",
    period_start: statement.range.start || null,
    period_end: statement.range.end || null,
    opening_balance: statement.opening,
    closing_balance: statement.closing,
    reconciled: statement.reconciled,
    counts: countRows(rows),
    raw_preview: null,
  });
  return { batch, rows, table: null };
}

export { applyMapping };

// ---------------- Investment statements ----------------

export const holdingImports: HoldingImport[] = [];
let holdingImportSeq = 0;
export const nextHoldingImportId = () => ++holdingImportSeq;
let holdingRowSeq = 0;

type Fund = Omit<HoldingImportRow, "id" | "match" | "holding_id" | "previous_units" | "include">;

const fund = (name: string, isin: string, asset_class: Fund["asset_class"], sub_category: string, platform: string, plan: Fund["plan"], units: number, avg: number, price: number): Fund => ({
  name,
  symbol: null,
  isin,
  asset_type: "mutual_fund",
  asset_class,
  sub_category,
  platform,
  plan,
  units,
  avg_buy_price: avg,
  current_price: price,
});

const stock = (name: string, symbol: string, isin: string, asset_type: Fund["asset_type"], asset_class: Fund["asset_class"], sub_category: string, units: number, avg: number, price: number): Fund => ({
  name,
  symbol,
  isin,
  asset_type,
  asset_class,
  sub_category,
  platform: null,
  plan: null,
  units,
  avg_buy_price: avg,
  current_price: price,
});

// How the CAS reports each fund the user already holds: extra units from SIPs, or
// the same as last time.
const CAS_CHANGES: Record<string, { units: number; price: number } | "same"> = {
  INF789F01XA0: { units: 42.4, price: 163.2 }, // UTI Nifty 50: two SIP instalments
  INF879O01027: { units: 30.7, price: 86.1 }, // Parag Parikh Flexi Cap
  INF109K01Y72: { units: 0, price: 349.8 }, // ICICI Equity & Debt: NAV moved
  INF179K01CR2: "same",
  INF846K01K35: "same",
};

const CAS_NEW: Fund[] = [
  fund("Mirae Asset ELSS Tax Saver Fund", "INF769K01DM9", "equity", "ELSS", "Groww", "direct", 412.6, 38.9, 46.2),
  fund("ICICI Prudential Nifty Next 50 Index Fund", "INF109KC1NT3", "equity", "Index", "Kuvera", "direct", 1840.2, 52.4, 58.75),
  fund("SBI Banking & PSU Fund", "INF200K01TU5", "debt", "Banking and PSU", "Kuvera", "direct", 14.31, 2780.5, 2954.1),
  fund("Kotak Gold Fund", "INF174K01LS2", "gold", "Gold Fund of Funds", "Groww", "direct", 920.4, 24.6, 31.85),
  fund("Nippon India Small Cap Fund", "INF204K01HY3", "equity", "Small Cap", "HDFC Bank", "regular", 160.8, 124.3, 156.9),
];

const DEMAT: Fund[] = [
  stock("Reliance Industries", "RELIANCE", "INE002A01018", "stock", "equity", "Large Cap", 25, 2480, 2912),
  stock("Infosys", "INFY", "INE009A01021", "stock", "equity", "Large Cap", 45, 1594.2, 1488),
  stock("HDFC Bank", "HDFCBANK", "INE040A01034", "stock", "equity", "Large Cap", 30, 1540, 1702),
  stock("Nippon India Gold BeES", "GOLDBEES", "INF204KB17I5", "etf", "gold", "Gold ETF", 300, 52.1, 71.4),
  stock("ITC", "ITC", "INE154A01025", "stock", "equity", "Large Cap", 120, 418.5, 436.2),
  stock("Tata Motors", "TATAMOTORS", "INE155A01022", "stock", "equity", "Large Cap", 40, 712.8, 688.4),
  stock("Nippon India ETF Nifty 50 BeES", "NIFTYBEES", "INF204KB14I2", "etf", "equity", "Index", 210, 241.6, 268.3),
  stock("SGB 2023-24 Series IV", "SGBFEB32IV", "IN0020230184", "other", "gold", "Sovereign Gold Bond", 10, 6263, 9840),
];

function matchHolding(f: Fund) {
  return (
    db.holdings.find((h) => f.isin && h.isin === f.isin) ??
    db.holdings.find((h) => (f.symbol && h.symbol === f.symbol) || h.name.toLowerCase() === f.name.toLowerCase())
  );
}

export function parseHoldings(source: ImportSource): HoldingImportRow[] {
  const rows: HoldingImportRow[] = [];
  const push = (f: Fund, match: HoldingImportRow["match"], holdingId: number | null, previous: number | null) =>
    rows.push({ ...f, id: ++holdingRowSeq, match, holding_id: holdingId, previous_units: previous, include: match !== "missing" });

  if (source.id === "cams_cas") {
    const seen = new Set<number>();
    for (const holding of db.holdings.filter((h) => h.asset_type === "mutual_fund")) {
      const change = holding.isin ? CAS_CHANGES[holding.isin] : undefined;
      if (!change) continue;
      seen.add(holding.id);
      const base: Fund = {
        name: holding.name,
        symbol: holding.symbol,
        isin: holding.isin,
        asset_type: holding.asset_type,
        asset_class: holding.asset_class,
        sub_category: holding.sub_category,
        platform: holding.platform,
        plan: holding.plan,
        units: holding.units,
        avg_buy_price: holding.avg_buy_price,
        current_price: holding.current_price,
      };
      if (change === "same") push(base, "unchanged", holding.id, null);
      else {
        const units = round2(holding.units + change.units);
        // Average cost moves towards the price the new units were bought at.
        const avg = change.units ? round2((holding.units * holding.avg_buy_price + change.units * change.price) / units) : holding.avg_buy_price;
        push({ ...base, units, avg_buy_price: avg, current_price: change.price }, "update", holding.id, holding.units);
      }
    }
    for (const f of CAS_NEW) {
      const existing = matchHolding(f);
      if (existing) {
        seen.add(existing.id);
        push(f, existing.units === f.units ? "unchanged" : "update", existing.id, existing.units === f.units ? null : existing.units);
      } else push(f, "new", null, null);
    }
    // Funds from an earlier import that this statement no longer lists (redeemed).
    for (const holding of db.holdings.filter((h) => h.asset_type === "mutual_fund" && h.source === "import" && !seen.has(h.id))) {
      push(
        {
          name: holding.name,
          symbol: holding.symbol,
          isin: holding.isin,
          asset_type: holding.asset_type,
          asset_class: holding.asset_class,
          sub_category: holding.sub_category,
          platform: holding.platform,
          plan: holding.plan,
          units: 0,
          avg_buy_price: holding.avg_buy_price,
          current_price: holding.current_price,
        },
        "missing",
        holding.id,
        holding.units
      );
    }
  } else {
    const platform = source.id === "zerodha_holdings" ? "Zerodha" : null;
    const list = source.id === "zerodha_holdings" ? DEMAT.filter((f) => f.asset_type !== "other") : DEMAT;
    for (const f of list) {
      const existing = matchHolding(f);
      const row = { ...f, platform: platform ?? existing?.platform ?? "Zerodha" };
      if (!existing) push(row, "new", null, null);
      else if (existing.units === f.units && existing.current_price === f.current_price) push(row, "unchanged", existing.id, null);
      else push(row, "update", existing.id, existing.units === f.units ? null : existing.units);
    }
  }
  const order = { new: 0, update: 1, missing: 2, unchanged: 3 };
  return rows.sort((a, b) => order[a.match] - order[b.match]);
}

// Rough annualised return for a newly imported fund (the backend computes the
// real XIRR from the CAS transactions).
export const estimateXirr = (row: HoldingImportRow) =>
  row.asset_type === "mutual_fund" && row.avg_buy_price > 0 ? Math.round(((row.current_price / row.avg_buy_price) ** (1 / 1.8) - 1) * 1000) / 10 : null;

// ---------------- Seed ----------------

function seed() {
  const now = new Date();
  const monthsAgo = (iso: string) => {
    const d = new Date(iso);
    return (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  };
  const at = (date: Date, h: number, m: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m).toISOString();

  // Rules the user made on earlier imports. match_count = transactions they cover.
  const seedRules: [string, string, string | null][] = [
    ["SWIGGY", "Food & Dining", "Swiggy"],
    ["ZOMATO", "Food & Dining", "Zomato"],
    ["BESCOM", "Bills & Utilities", "BESCOM"],
    ["UBER", "Transport", "Uber"],
    ["NETFLIX", "Entertainment", "Netflix"],
    ["BIGBASKET", "Groceries", "BigBasket"],
    ["ACT FIBERNET", "Bills & Utilities", "ACT Fibernet"],
    ["ACME CORP", "Salary", "Acme Corp"],
  ];
  seedRules.forEach(([pattern, categoryName, rename], i) => {
    const category = categoryByName(categoryName);
    if (!category) return;
    rules.push({
      id: nextRuleId(),
      pattern,
      category_id: category.id,
      rename_to: rename,
      match_count: db.transactions.filter((t) => t.description.toUpperCase().includes(pattern) || t.description === rename).length,
      created_at: at(addDays(now, -150 + i * 3), 21, 10 + i),
    });
  });

  // A second bank account (SBI) with a few transactions typed in by hand last month.
  // The waiting SBI statement overlaps them, so its review shows real duplicates.
  const sbi: Account = { id: db.nextId(), name: "SBI Savings", type: "bank", institution: "State Bank of India", last4: "0917", opening_balance: 36500 };
  db.accounts.push(sbi);
  const today = startOfToday();
  const handEntered: [number, string, string, number][] = [
    [31, "Swiggy", "Food & Dining", 412],
    [27, "Airtel", "Bills & Utilities", 499],
    [19, "Apollo Pharmacy", "Health & Fitness", 860],
    [15, "Licious", "Groceries", 740],
    [11, "IRCTC", "Transport", 1245],
    [8, "Zepto", "Groceries", 615],
    [4, "Uber", "Transport", 286],
  ];
  for (const [daysAgo, description, categoryName, amount] of handEntered) {
    const category = categoryByName(categoryName);
    if (!category) continue;
    db.transactions.push({
      id: db.nextId(),
      type: "expense",
      amount,
      description,
      category_id: category.id,
      account_id: sbi.id,
      date: at(addDays(today, -daysAgo), 13 + (daysAgo % 8), (daysAgo * 7) % 60),
      mode_of_purchase: "online",
      note: null,
      import_id: null,
    });
  }

  // 1. A committed HDFC import that brought in months 8 to 3 ago.
  const hdfcAccount = db.accounts.find((a) => a.id === 1);
  if (hdfcAccount) {
    const imported = db.transactions.filter((t) => t.account_id === 1 && monthsAgo(t.date) >= 3 && monthsAgo(t.date) <= 8);
    const batch = makeBatch({ source_id: "hdfc_bank", account_id: 1, file_name: "" });
    imported.forEach((t) => (t.import_id = batch.id));
    const keys = imported.map((t) => localKey(t.date)).sort();
    const periodEnd = toDateKey(new Date(now.getFullYear(), now.getMonth() - 2, 0));
    const committed = addDays(parseDateKey(periodEnd), 4);
    const startMonth = parseDateKey(keys[0] ?? periodEnd);
    Object.assign(batch, {
      file_name: `Acct_Statement_XXXXXXXX4821_${MON[startMonth.getMonth()].charAt(0)}${MON[startMonth.getMonth()].slice(1).toLowerCase()}-${MON[parseDateKey(periodEnd).getMonth()].charAt(0)}${MON[parseDateKey(periodEnd).getMonth()].slice(1).toLowerCase()}.xls`,
      status: "committed",
      period_start: toDateKey(new Date(startMonth.getFullYear(), startMonth.getMonth(), 1)),
      period_end: periodEnd,
      opening_balance: 85000,
      closing_balance: null,
      reconciled: true,
      counts: { total: imported.length + 14, included: imported.length, duplicates: 2, transfers: 12, uncategorized: 0 },
      imported_count: imported.length,
      created_at: at(committed, 20, 41),
      committed_at: at(committed, 20, 52),
    });
    batches.push({ batch, rows: [], table: null });
  }

  // 2. An SBI statement read this morning, waiting for review.
  const sbiSource = SYSTEM_SOURCES.find((s) => s.id === "sbi_bank")!;
  const sbiBatch = makeBatch({ source_id: sbiSource.id, account_id: sbi.id, file_name: "SBI_Statement_XXXXXXX0917.xls", created_at: at(today, 9, 12) });
  batches.push(readyBatch(sbiBatch, parseStatement(sbiSource, sbi, sbiBatch.file_name, 20261129), sbi.id));

  // 3. A card export with an unknown layout, waiting for its columns to be mapped.
  const card = db.accounts.find((a) => a.type === "credit_card");
  if (card) {
    const table = genericTable(card, 4417);
    const batch = makeBatch({
      source_id: "generic_csv",
      account_id: card.id,
      file_name: "CC_Transactions_Last6Months.csv",
      status: "needs_mapping",
      raw_preview: table.slice(0, 25),
      created_at: at(addDays(today, -1), 22, 5),
    });
    batches.push({ batch, rows: [], table });
  }

  // 4. A CAS read yesterday, waiting for review.
  const cas = SYSTEM_SOURCES.find((s) => s.id === "cams_cas")!;
  const statementDate = toDateKey(new Date(now.getFullYear(), now.getMonth(), 0));
  holdingImports.push({
    id: nextHoldingImportId(),
    source_id: cas.id,
    file_name: `CAS_01Apr2023_${statementDate.slice(8, 10)}${MON[parseDateKey(statementDate).getMonth()].charAt(0)}${MON[parseDateKey(statementDate).getMonth()].slice(1).toLowerCase()}${statementDate.slice(0, 4)}.pdf`,
    statement_date: statementDate,
    status: "ready",
    rows: parseHoldings(cas),
    created_at: at(addDays(today, -1), 19, 30),
    committed_at: null,
  });
}

seed();
