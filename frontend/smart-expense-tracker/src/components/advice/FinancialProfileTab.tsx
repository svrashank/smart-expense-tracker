import { useState, type FormEvent, type ReactNode } from "react";
import { Box, Button, Collapse, IconButton, InputAdornment, MenuItem, Skeleton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import Panel from "../Panel";
import MoneyField from "../MoneyField";
import { ErrorNotice } from "../LoadState";
import { Reveal } from "../motion";
import { getFinancialProfile, updateFinancialProfile } from "../../api/advice";
import { errorMessage } from "../../api/errors";
import type { EmploymentType, FinancialProfile, FinancialProfileIn, RiskComfort, TaxRegime } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/toast";
import { formatDate } from "../../lib/format";
import { COLORS, FONT_MONO } from "../../theme";

// Settings → Financial profile, DESIGN.md §4.10 feature 3. A form in one Panel:
// the things transactions can't show. Every question is optional.

const EMPLOYMENT: { value: EmploymentType; label: string }[] = [
  { value: "salaried", label: "Salaried" },
  { value: "self_employed", label: "Self-employed" },
  { value: "business", label: "Business owner" },
  { value: "student", label: "Student" },
  { value: "retired", label: "Retired" },
  { value: "other", label: "Other" },
];

const RISK: { value: RiskComfort; label: string; meaning: string }[] = [
  { value: "low", label: "Low", meaning: "I'd rather grow slowly than see a fall." },
  { value: "medium", label: "Medium", meaning: "Some ups and downs are fine for better growth." },
  { value: "high", label: "High", meaning: "I can sit through big falls for the most growth over many years." },
];

const TAX: { value: TaxRegime; label: string }[] = [
  { value: "new", label: "New" },
  { value: "old", label: "Old" },
];

const MAX_DEPENDENTS = 20;

// Same rule as the backend: 9 months for irregular income, 6 for everyone else.
const defaultTarget = (employment: EmploymentType | "") => (employment === "self_employed" || employment === "business" ? 9 : 6);

const toggleSx = {
  flexWrap: "wrap",
  "& .MuiToggleButton-root": { minHeight: 40, px: 2 },
  "& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover": { background: COLORS.accentSoft, color: COLORS.accent },
} as const;

const helperSx = { fontSize: 12.5, color: COLORS.muted, mt: 0.75, lineHeight: 1.5 } as const;

type Field = "birth_year" | "dependents" | "emergency_months_target" | "monthly_income_override";
type Errors = Partial<Record<Field, string>>;

// One row: a 220px label column at md+, stacked on phones. `labelFor` ties the
// label to a text input; groups pass `labelId` and point aria-labelledby at it.
function Row({
  label,
  labelFor,
  labelId,
  helper,
  error,
  children,
}: {
  label: string;
  labelFor?: string;
  labelId?: string;
  helper?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "220px 1fr" },
        columnGap: 3,
        rowGap: 0.75,
        py: 2,
        borderBottom: `1px solid ${COLORS.border}`,
      }}
    >
      <Typography
        component="label"
        id={labelId}
        htmlFor={labelFor}
        fontSize={14}
        fontWeight={500}
        color={COLORS.ink}
        sx={{ pt: { md: 1.25 } }}
      >
        {label}
      </Typography>
      <Box minWidth={0}>
        {children}
        {error ? (
          <Typography sx={{ ...helperSx, color: COLORS.negative }} role="alert">
            {error}
          </Typography>
        ) : (
          helper && <Typography sx={helperSx}>{helper}</Typography>
        )}
      </Box>
    </Box>
  );
}

function FormSkeleton() {
  return (
    <Stack>
      <Skeleton variant="rounded" width="min(420px, 90%)" height={14} />
      <Skeleton variant="rounded" width={160} height={12} sx={{ mt: 1, mb: 1.5 }} />
      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Box
          key={i}
          sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "220px 1fr" }, columnGap: 3, rowGap: 1, py: 2, borderBottom: `1px solid ${COLORS.border}` }}
        >
          <Skeleton variant="rounded" width={`${50 + ((i * 13) % 35)}%`} height={14} sx={{ mt: { md: 1.5 } }} />
          <Box>
            <Skeleton variant="rounded" width={i % 2 ? 200 : 160} height={40} />
            <Skeleton variant="rounded" width="55%" height={11} sx={{ mt: 1 }} />
          </Box>
        </Box>
      ))}
      <Skeleton variant="rounded" width={120} height={36} sx={{ mt: 3, ml: "auto" }} />
    </Stack>
  );
}

const PANEL_SX = { maxWidth: 820 };

export default function FinancialProfileTab() {
  const profile = useApi(getFinancialProfile, []);
  // The saved profile replaces the fetched one, so the form starts clean from it.
  const [saved, setSaved] = useState<FinancialProfile | null>(null);
  const current = saved ?? profile.data;

  return (
    <Reveal>
      <Panel title="Financial profile" sx={PANEL_SX}>
        {!current && profile.error && <ErrorNotice message={profile.error} onRetry={profile.reload} />}
        {!current && !profile.error && <FormSkeleton />}
        {current && <ProfileForm key={current.updated_at ?? "new"} profile={current} onSaved={setSaved} />}
      </Panel>
    </Reveal>
  );
}

function ProfileForm({ profile, onSaved }: { profile: FinancialProfile; onSaved: (p: FinancialProfile) => void }) {
  const toast = useToast();
  const [birthYear, setBirthYear] = useState(profile.birth_year === null ? "" : String(profile.birth_year));
  const [dependents, setDependents] = useState(profile.dependents);
  const [employment, setEmployment] = useState<EmploymentType | "">(profile.employment ?? "");
  const [risk, setRisk] = useState<RiskComfort | null>(profile.risk_comfort);
  const [tax, setTax] = useState<TaxRegime | null>(profile.tax_regime);
  const [target, setTarget] = useState(String(profile.emergency_months_target));
  // A saved target that differs from the employment default counts as the user's own.
  const [customTarget, setCustomTarget] = useState(
    profile.updated_at !== null && profile.emergency_months_target !== defaultTarget(profile.employment ?? "")
  );
  const [takeHome, setTakeHome] = useState(profile.monthly_income_override === null ? "" : String(profile.monthly_income_override));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const maxYear = new Date().getFullYear() - 16;

  const initial = {
    birthYear: profile.birth_year === null ? "" : String(profile.birth_year),
    dependents: profile.dependents,
    employment: profile.employment ?? "",
    risk: profile.risk_comfort,
    tax: profile.tax_regime,
    target: String(profile.emergency_months_target),
    takeHome: profile.monthly_income_override === null ? "" : String(profile.monthly_income_override),
  };
  const dirty =
    birthYear.trim() !== initial.birthYear ||
    dependents !== initial.dependents ||
    employment !== initial.employment ||
    risk !== initial.risk ||
    tax !== initial.tax ||
    target.trim() !== initial.target ||
    takeHome.replace(/,/g, "").trim() !== initial.takeHome;

  const clearError = (field: Field) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  // Mirrors updateFinancialProfile's 422 rules and messages (src/api/advice.ts).
  function validate(): { input: FinancialProfileIn | null; errors: Errors } {
    const found: Errors = {};
    const year = birthYear.trim() === "" ? null : Number(birthYear.trim());
    if (year !== null && (!Number.isInteger(year) || year < 1930 || year > maxYear)) found.birth_year = `Enter a birth year between 1930 and ${maxYear}.`;
    if (!Number.isInteger(dependents) || dependents < 0 || dependents > MAX_DEPENDENTS) found.dependents = "People who rely on you must be between 0 and 20.";
    const months = Number(target.trim());
    if (!target.trim() || !Number.isInteger(months) || months < 1 || months > 24) found.emergency_months_target = "The emergency fund target must be between 1 and 24 months.";
    const rawIncome = takeHome.replace(/,/g, "").trim();
    const income = rawIncome === "" ? null : Number(rawIncome);
    if (income !== null && !Number.isFinite(income)) found.monthly_income_override = "Enter an amount, or leave it empty.";
    else if (income !== null && income < 0) found.monthly_income_override = "Monthly take-home can't be negative.";
    if (Object.keys(found).length) return { input: null, errors: found };
    return {
      input: {
        birth_year: year,
        dependents,
        employment: employment || null,
        risk_comfort: risk,
        tax_regime: tax,
        emergency_months_target: months,
        monthly_income_override: income,
      },
      errors: {},
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { input, errors: found } = validate();
    setErrors(found);
    if (!input) return;
    setBusy(true);
    try {
      const result = await updateFinancialProfile(input);
      setServerError(null);
      toast("Profile saved. Advice now uses it.");
      onSaved(result); // the form restarts from the saved values
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function changeEmployment(value: EmploymentType | "") {
    setEmployment(value);
    if (!customTarget) {
      setTarget(String(defaultTarget(value)));
      clearError("emergency_months_target");
    }
  }

  const riskMeaning = RISK.find((r) => r.value === risk)?.meaning;

  return (
    <form onSubmit={submit} noValidate>
      <Typography fontSize={14} color={COLORS.ink} lineHeight={1.55}>
        Some advice depends on things your transactions can't show. Every question is optional.
      </Typography>
      <Typography fontSize={12.5} color={COLORS.muted} mt={0.5} mb={1} sx={{ fontVariantNumeric: "tabular-nums" }}>
        {profile.updated_at ? `Last saved ${formatDate(profile.updated_at)}` : "Not filled in yet, so advice uses defaults."}
      </Typography>

      <Collapse in={Boolean(serverError)} unmountOnExit>
        <Box mt={1.5} mb={0.5}>
          <ErrorNotice message={serverError ?? ""} />
        </Box>
      </Collapse>

      <Row label="Year you were born" labelFor="fp-birth-year" helper="Used for how long your money has to grow." error={errors.birth_year}>
        <TextField
          id="fp-birth-year"
          size="small"
          value={birthYear}
          placeholder="e.g. 1994"
          onChange={(e) => {
            setBirthYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4));
            clearError("birth_year");
          }}
          error={Boolean(errors.birth_year)}
          slotProps={{ htmlInput: { inputMode: "numeric", autoComplete: "bday-year", style: { fontVariantNumeric: "tabular-nums" } } }}
          sx={{ width: 140, "& input": { minHeight: 23 } }}
        />
      </Row>

      <Row label="People who rely on you" labelId="fp-dependents-label" helper="Children, parents or anyone you support." error={errors.dependents}>
        <Stack
          direction="row"
          alignItems="center"
          role="group"
          aria-labelledby="fp-dependents-label"
          sx={{ border: `1px solid ${COLORS.border}`, borderRadius: "4px", width: "fit-content", background: COLORS.surface }}
        >
          <IconButton
            aria-label="One fewer"
            onClick={() => {
              setDependents((n) => Math.max(0, n - 1));
              clearError("dependents");
            }}
            disabled={dependents <= 0}
            sx={{ width: 40, height: 40, borderRadius: "4px", color: COLORS.ink }}
          >
            <RemoveRoundedIcon fontSize="small" />
          </IconButton>
          <Typography
            aria-live="polite"
            fontFamily={FONT_MONO}
            fontSize={15}
            fontWeight={600}
            color={COLORS.ink}
            sx={{ minWidth: 36, textAlign: "center", fontVariantNumeric: "tabular-nums" }}
          >
            {dependents}
          </Typography>
          <IconButton
            aria-label="One more"
            onClick={() => {
              setDependents((n) => Math.min(MAX_DEPENDENTS, n + 1));
              clearError("dependents");
            }}
            disabled={dependents >= MAX_DEPENDENTS}
            sx={{ width: 40, height: 40, borderRadius: "4px", color: COLORS.ink }}
          >
            <AddRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Row>

      <Row label="How you earn" labelFor="fp-employment" labelId="fp-employment-label">
        <TextField
          id="fp-employment"
          select
          size="small"
          value={employment}
          onChange={(e) => changeEmployment(e.target.value as EmploymentType | "")}
          sx={{ width: "100%", maxWidth: 260 }}
          // A select renders a div, which <label for> can't name, so point aria-labelledby at the label.
          slotProps={{ select: { displayEmpty: true, labelId: "fp-employment-label" } }}
        >
          <MenuItem value="">
            <Typography component="span" fontSize={14} color={COLORS.muted}>
              Not set
            </Typography>
          </MenuItem>
          {EMPLOYMENT.map((o) => (
            <MenuItem key={o.value} value={o.value}>
              {o.label}
            </MenuItem>
          ))}
        </TextField>
      </Row>

      <Row label="Comfort with ups and downs" labelId="fp-risk-label" helper={riskMeaning ?? "How much your long-term money can swing on the way."}>
        <ToggleButtonGroup exclusive size="small" value={risk} onChange={(_, v: RiskComfort | null) => setRisk(v)} aria-labelledby="fp-risk-label" sx={toggleSx}>
          {RISK.map((r) => (
            <ToggleButton key={r.value} value={r.value}>
              {r.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Row>

      <Row label="Tax regime" labelId="fp-tax-label" helper="Only used for tax-saving tips.">
        <ToggleButtonGroup exclusive size="small" value={tax} onChange={(_, v: TaxRegime | null) => setTax(v)} aria-labelledby="fp-tax-label" sx={toggleSx}>
          {TAX.map((t) => (
            <ToggleButton key={t.value} value={t.value}>
              {t.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Row>

      <Row
        label="Emergency fund target"
        labelFor="fp-target"
        helper="We suggest 6 for a salary, 9 for self-employed or business."
        error={errors.emergency_months_target}
      >
        <TextField
          id="fp-target"
          size="small"
          value={target}
          onChange={(e) => {
            setTarget(e.target.value.replace(/[^\d]/g, "").slice(0, 2));
            setCustomTarget(true);
            clearError("emergency_months_target");
          }}
          error={Boolean(errors.emergency_months_target)}
          slotProps={{
            htmlInput: { inputMode: "numeric", style: { fontVariantNumeric: "tabular-nums" } },
            input: { endAdornment: <InputAdornment position="end">months</InputAdornment> },
          }}
          sx={{ width: 150, "& input": { minHeight: 23 } }}
        />
      </Row>

      <Row
        label="Monthly take-home"
        labelFor="fp-take-home"
        helper="Leave empty and we'll work it out from your salary credits."
        error={errors.monthly_income_override}
      >
        <MoneyField
          id="fp-take-home"
          size="small"
          value={takeHome}
          onChange={(e) => {
            setTakeHome(e.target.value);
            clearError("monthly_income_override");
          }}
          error={Boolean(errors.monthly_income_override)}
          slotProps={{ htmlInput: { style: { fontVariantNumeric: "tabular-nums" } } }}
          sx={{ width: "100%", maxWidth: 260, "& input": { minHeight: 23 } }}
        />
      </Row>

      <Stack direction="row" justifyContent="flex-end" mt={3}>
        <Button type="submit" variant="contained" disabled={!dirty || busy} sx={{ minHeight: 40 }}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
      </Stack>
    </form>
  );
}
