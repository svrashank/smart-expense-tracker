import { useMemo, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  Checkbox,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import CategoryDot from "../CategoryDot";
import EmptyState from "../EmptyState";
import MoneyField from "../MoneyField";
import { ErrorNotice } from "../LoadState";
import { SkeletonRows } from "../Skeletons";
import DialogSlideUp from "../motion/DialogSlideUp";
import { createBudget, getSnapshot, listBudgetSuggestions, updateBudget } from "../../api";
import { errorMessage } from "../../api/errors";
import type { Budget, BudgetSuggestion, Category } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../context/toast";
import { categoryColors } from "../../lib/categories";
import { formatINR } from "../../lib/format";
import { parseAmount } from "../../lib/validation";
import { COLORS, FONT_MONO } from "../../theme";

const plural = (n: number) => `${n} budget${n === 1 ? "" : "s"}`;

function monthName(month: number, year: number) {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString("en-IN", { month: "long", year: year === new Date().getFullYear() ? undefined : "numeric" });
}

// Checkbox | label + numbers | amount | reason. On phones the field and the reason
// move under the label.
const rowGridSx = {
  display: "grid",
  alignItems: "center",
  columnGap: 1.5,
  rowGap: 0.75,
  py: 1.25,
  borderBottom: `1px solid ${COLORS.border}`,
  gridTemplateColumns: { xs: "42px minmax(0, 1fr)", md: "42px minmax(0, 1fr) 150px 170px" },
  gridTemplateAreas: { xs: `"check label" ". field" ". reason"`, md: `"check label field reason"` },
} as const;

function SuggestionRow({
  s,
  name,
  color,
  checked,
  amount,
  error,
  disabled,
  onCheck,
  onAmount,
}: {
  s: BudgetSuggestion;
  name: string;
  color?: string;
  checked: boolean;
  amount: string;
  error?: string;
  disabled: boolean;
  onCheck: (checked: boolean) => void;
  onAmount: (value: string) => void;
}) {
  return (
    <Box sx={rowGridSx}>
      <Box sx={{ gridArea: "check" }}>
        <Checkbox
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
          disabled={disabled}
          slotProps={{ input: { "aria-label": `Set a budget for ${name}` } }}
        />
      </Box>
      <Box sx={{ gridArea: "label", minWidth: 0 }}>
        <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
          <CategoryDot color={color} size={8} />
          <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink} noWrap>
            {name}
          </Typography>
        </Stack>
        <Typography fontFamily={FONT_MONO} fontSize={12.5} color={COLORS.muted} mt={0.25} sx={{ fontVariantNumeric: "tabular-nums" }}>
          typical {formatINR(s.median_3m)} · last month {formatINR(s.last_month)}
          {s.current_budget !== null && ` · now ${formatINR(s.current_budget)}`}
        </Typography>
      </Box>
      <Box sx={{ gridArea: "field", maxWidth: { xs: 220, md: "none" } }}>
        <MoneyField
          size="small"
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
          disabled={disabled}
          error={Boolean(error)}
          fullWidth
          slotProps={{ htmlInput: { "aria-label": `Monthly limit for ${name}` } }}
        />
      </Box>
      <Box sx={{ gridArea: "reason", minWidth: 0 }}>
        <Typography fontSize={12} color={error ? COLORS.negative : COLORS.muted} lineHeight={1.4}>
          {error ?? s.reason}
        </Typography>
      </Box>
    </Box>
  );
}

// Budget suggestions (DESIGN.md §4.10 feature 5). Ticked rows become budgets:
// createBudget for new ones, updateBudget for ones that exist. If some calls fail,
// the dialog stays open on just those rows with their errors.
export default function SuggestBudgetsDialog({
  open,
  month,
  year,
  categories,
  budgets,
  onClose,
  onSaved,
}: {
  open: boolean;
  month: number;
  year: number;
  categories: Category[];
  budgets: Budget[]; // this month's, to find the ids to update
  onClose: () => void;
  onSaved: () => void; // refetch the page (also after a partial save)
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const toast = useToast();
  const suggestions = useApi(() => listBudgetSuggestions(month, year), [month, year]);
  // Only for the "your average income is" note; left out if it fails.
  const snapshot = useApi(() => getSnapshot(month, year), [month, year]);

  // Rows keep their defaults (ticked when there's no budget yet, the suggested
  // amount) until the user changes them.
  const [checkedEdits, setCheckedEdits] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  const [amountEdits, setAmountEdits] = useState<ReadonlyMap<number, string>>(() => new Map());
  const [rowErrors, setRowErrors] = useState<ReadonlyMap<number, string>>(() => new Map());
  const [failedOnly, setFailedOnly] = useState<ReadonlySet<number> | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const colors = useMemo(() => categoryColors(categories), [categories]);
  const nameOf = (id: number) => categories.find((c) => c.id === id)?.name ?? "Unknown category";
  const budgetByCategory = useMemo(() => new Map(budgets.map((b) => [b.category_id, b])), [budgets]);

  const all = suggestions.data ?? [];
  const rows = failedOnly ? all.filter((s) => failedOnly.has(s.category_id)) : all;
  const isChecked = (s: BudgetSuggestion) => checkedEdits.get(s.category_id) ?? s.current_budget === null;
  const amountOf = (s: BudgetSuggestion) => amountEdits.get(s.category_id) ?? String(s.suggested);
  const ticked = rows.filter(isChecked);
  const total = ticked.reduce((n, s) => {
    const v = Number(amountOf(s).replace(/,/g, ""));
    return n + (Number.isFinite(v) && v > 0 ? v : 0);
  }, 0);
  const income = snapshot.data && snapshot.data.income_monthly > 0 ? snapshot.data.income_monthly : null;
  const hasRows = rows.length > 0;

  const edit = <T,>(set: (fn: (m: ReadonlyMap<number, T>) => ReadonlyMap<number, T>) => void, id: number, value: T) =>
    set((m) => new Map(m).set(id, value));
  const clearRowError = (id: number) =>
    setRowErrors((m) => {
      if (!m.has(id)) return m;
      const next = new Map(m);
      next.delete(id);
      return next;
    });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (ticked.length === 0) return;

    const values = new Map<number, number>();
    const invalid = new Map<number, string>();
    for (const s of ticked) {
      try {
        values.set(s.category_id, parseAmount(amountOf(s), "a monthly limit"));
      } catch (e) {
        invalid.set(s.category_id, errorMessage(e));
      }
    }
    if (invalid.size > 0) {
      setRowErrors(invalid);
      setError(invalid.size === 1 ? "One amount needs fixing." : `${invalid.size} amounts need fixing.`);
      return;
    }

    setSubmitting(true);
    const results = await Promise.allSettled(
      ticked.map((s) => {
        const amount = values.get(s.category_id)!;
        const existing = budgetByCategory.get(s.category_id);
        return existing ? updateBudget(existing.id, amount) : createBudget({ category_id: s.category_id, month, year, amount });
      })
    );
    setSubmitting(false);

    const failures = new Map<number, string>();
    results.forEach((r, i) => r.status === "rejected" && failures.set(ticked[i].category_id, errorMessage(r.reason)));
    const done = savedCount + results.length - failures.size;

    if (failures.size === 0) {
      onSaved();
      onClose();
      toast(`${plural(done)} set for ${monthName(month, year)}.`);
      return;
    }
    if (done > savedCount) onSaved();
    setSavedCount(done);
    setRowErrors(failures);
    setFailedOnly(new Set(failures.keys()));
    setError(
      done > 0
        ? `${plural(done)} set. ${failures.size === 1 ? "This one" : `These ${failures.size}`} couldn't be set. Check ${failures.size === 1 ? "it" : "them"} and try again.`
        : "These budgets couldn't be set. Check them and try again."
    );
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="md"
      fullScreen={fullScreen}
      slots={{ transition: fullScreen ? DialogSlideUp : undefined }}
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>Suggested budgets for {monthName(month, year)}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color={COLORS.muted} mb={2}>
            Based on your last 3 full months. Untick any you don't want, and change any amount.
          </Typography>
          <Collapse in={Boolean(error)} unmountOnExit>
            <Box mb={2}>
              <ErrorNotice message={error ?? ""} />
            </Box>
          </Collapse>

          {suggestions.error && <ErrorNotice message={suggestions.error} onRetry={suggestions.reload} />}
          {!suggestions.data && suggestions.loading && <SkeletonRows rows={4} />}
          {suggestions.data && all.length === 0 && (
            <EmptyState
              icon={<HistoryRoundedIcon />}
              title="Not enough history yet"
              body="Suggestions need at least one full month of spending."
            />
          )}
          {hasRows && (
            <Box sx={{ borderTop: `1px solid ${COLORS.border}` }}>
              {rows.map((s) => (
                <SuggestionRow
                  key={s.category_id}
                  s={s}
                  name={nameOf(s.category_id)}
                  color={colors.get(s.category_id)}
                  checked={isChecked(s)}
                  amount={amountOf(s)}
                  error={rowErrors.get(s.category_id)}
                  disabled={submitting}
                  onCheck={(v) => edit(setCheckedEdits, s.category_id, v)}
                  onAmount={(v) => {
                    edit(setAmountEdits, s.category_id, v);
                    // Typing an amount means you want it.
                    if (!isChecked(s)) edit(setCheckedEdits, s.category_id, true);
                    clearRowError(s.category_id);
                  }}
                />
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, pt: 1.5, flexWrap: "wrap", gap: 1, "& > :not(style) ~ :not(style)": { ml: 0 } }}>
          {hasRows && (
            <Typography fontSize={13} color={COLORS.muted} sx={{ fontVariantNumeric: "tabular-nums", flex: { xs: "1 1 100%", sm: "1 1 auto" } }}>
              Total{" "}
              <Box component="span" fontFamily={FONT_MONO} fontWeight={600} color={COLORS.ink}>
                {formatINR(total)}
              </Box>
              {income !== null && ` · your average income is ${formatINR(Math.round(income))}`}
            </Typography>
          )}
          <Box flex={hasRows ? { xs: 1, sm: "0 0 auto" } : 1} />
          <Button onClick={onClose} disabled={submitting} sx={{ color: COLORS.muted }}>
            {hasRows ? "Cancel" : "Close"}
          </Button>
          {hasRows && (
            <Button type="submit" variant="contained" disabled={submitting || ticked.length === 0}>
              {submitting ? "Saving…" : `Set ${plural(ticked.length)}`}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
