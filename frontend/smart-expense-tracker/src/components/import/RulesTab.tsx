import { useMemo, useState } from "react";
import { Box, Button, Checkbox, Collapse, FormControlLabel, Skeleton, Stack, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RuleOutlinedIcon from "@mui/icons-material/RuleOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import Panel from "../Panel";
import EmptyState from "../EmptyState";
import RowMenu from "../RowMenu";
import FormDialog from "../FormDialog";
import ConfirmDialog from "../ConfirmDialog";
import CategoryDot from "../CategoryDot";
import Load from "../Load";
import { TransitionGroup } from "../motion";
import { createRule, deleteRule, listCategories, listRules, matchRule, updateRule } from "../../api";
import type { Category, CategoryRule } from "../../api/types";
import { combine, useApi } from "../../hooks/useApi";
import { useDebounced } from "../../hooks/useDebounced";
import { useDialog } from "../../hooks/useDialog";
import { useLanded } from "../../hooks/useLanded";
import { useToast } from "../../context/toast";
import { categoryColors } from "../../lib/categories";
import { required } from "../../lib/validation";
import { COLORS } from "../../theme";
import { plural, reasonLabel } from "./labels";
import { categoryOptions } from "./categoryOptions";

const COLUMNS = { xs: "minmax(0, 1fr) auto 36px", md: "minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) 84px 40px" };
const wide = { display: { xs: "none", md: "flex" } };

interface RuleDraft {
  rule: CategoryRule | null;
  pattern?: string;
  category_id?: number | null;
  rename_to?: string | null;
}

function RuleDialog({
  open,
  draft,
  categories,
  colors,
  onClose,
  onSaved,
}: {
  open: boolean;
  draft: RuleDraft | null;
  categories: Category[];
  colors: Map<number, string>;
  onClose: () => void;
  onSaved: (rule: CategoryRule, message: string) => void;
}) {
  const rule = draft?.rule ?? null;
  const [pattern, setPattern] = useState(rule?.pattern ?? draft?.pattern ?? "");
  const [categoryId, setCategoryId] = useState<number | "">(rule?.category_id ?? draft?.category_id ?? "");
  const [rename, setRename] = useState(rule?.rename_to ?? draft?.rename_to ?? "");
  const [apply, setApply] = useState(true);

  async function submit() {
    const input = {
      pattern: required(pattern, "Enter the text to look for, like SWIGGY."),
      category_id: categoryId === "" ? 0 : categoryId,
      rename_to: rename.trim() || null,
    };
    if (rule) {
      onSaved(await updateRule(rule.id, input), "Rule updated");
    } else {
      const { rule: created, updated } = await createRule(input, { applyToExisting: apply });
      onSaved(created, apply && updated > 0 ? `Rule added. ${plural(updated, "transaction")} updated.` : "Rule added");
    }
  }

  return (
    <FormDialog open={open} title={rule ? "Edit rule" : "New rule"} submitLabel={rule ? "Save changes" : "Add rule"} onSubmit={submit} onClose={onClose}>
      <TextField
        label="When the narration contains"
        placeholder="SWIGGY"
        value={pattern}
        onChange={(e) => setPattern(e.target.value.toUpperCase())}
        helperText="Any bank narration with this text matches. Capitals don't matter."
        autoFocus
        required
        fullWidth
      />
      <TextField select label="Put it in" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} required fullWidth>
        {categoryOptions(categories, colors)}
      </TextField>
      <TextField
        label="Show as (optional)"
        placeholder="Swiggy"
        value={rename}
        onChange={(e) => setRename(e.target.value)}
        helperText="A clean name instead of the bank's text."
        fullWidth
      />
      {!rule && (
        <FormControlLabel
          control={<Checkbox checked={apply} onChange={(e) => setApply(e.target.checked)} />}
          label={<Typography fontSize={14}>Also apply to my existing transactions</Typography>}
        />
      )}
    </FormDialog>
  );
}

function TestNarration({ categories, colors, onMakeRule }: { categories: Category[]; colors: Map<number, string>; onMakeRule: (draft: RuleDraft) => void }) {
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 250);
  const longEnough = query.length >= 3 && text.trim().length >= 3;
  const { data, error } = useApi(matchRule, [query], { enabled: longEnough });
  const match = longEnough ? data : undefined;
  const category = match?.category_id ? categories.find((c) => c.id === match.category_id) : undefined;
  const reason = match ? reasonLabel({ category_source: match.category_source, confidence: null }) : null;

  return (
    <Box sx={{ pb: 2.5 }}>
      <TextField
        size="small"
        fullWidth
        label="Test a narration"
        placeholder="UPI-ZOMATO-zomato@hdfcbank-HDFC0000001-412345678901-UPI"
        value={text}
        onChange={(e) => setText(e.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
        }}
      />
      <Box sx={{ minHeight: 24, mt: 1.25 }} aria-live="polite">
        {error && <Typography fontSize={13} color={COLORS.negative}>{error}</Typography>}
        {!error && !match && (
          <Typography fontSize={13} color={COLORS.muted}>
            Paste a line from a bank statement to see what an import would do with it.
          </Typography>
        )}
        {!error && match && (
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" fontSize={14}>
            {match.rule ? (
              <>
                <Typography fontSize={14} color={COLORS.muted}>
                  Matches
                </Typography>
                <Typography fontSize={13} fontWeight={600} color={COLORS.ink}>
                  {match.rule.pattern}
                </Typography>
              </>
            ) : (
              <Typography fontSize={14} color={COLORS.muted}>
                {category ? "No rule matches. We'd guess" : "Nothing matches, so this row would need a category."}
              </Typography>
            )}
            {category && (
              <>
                {match.rule && <ArrowForwardRoundedIcon sx={{ fontSize: 16, color: COLORS.faint }} />}
                <Stack direction="row" alignItems="center" gap={0.75}>
                  <CategoryDot color={colors.get(category.id)} size={8} />
                  <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
                    {category.name}
                  </Typography>
                </Stack>
                {!match.rule && reason && (
                  <Typography fontSize={13} color={COLORS.muted}>
                    ({reason.toLowerCase()})
                  </Typography>
                )}
              </>
            )}
            <Typography fontSize={13} color={COLORS.muted}>
              {category ? `· shown as “${match.description}”` : `It would show as “${match.description}”.`}
            </Typography>
            {!match.rule && (
              <Button size="small" onClick={() => onMakeRule({ rule: null, pattern: match.description.toUpperCase(), category_id: match.category_id, rename_to: match.description })} sx={{ ml: { sm: "auto" }, py: 0 }}>
                Make it a rule
              </Button>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}

function RulesSkeleton() {
  return (
    <Stack>
      {Array.from({ length: 5 }, (_, i) => (
        <Stack key={i} direction="row" alignItems="center" gap={2} sx={{ py: 1.75, borderTop: `1px solid ${COLORS.border}` }}>
          <Skeleton variant="rounded" width={`${18 + ((i * 7) % 12)}%`} height={14} />
          <Skeleton variant="rounded" width="20%" height={14} />
          <Box flex={1} />
          <Skeleton variant="rounded" width={32} height={14} />
        </Stack>
      ))}
    </Stack>
  );
}

function RuleRow({ rule, category, color, className, onEdit, onDelete }: { rule: CategoryRule; category?: Category; color?: string; className?: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <Box
      role="row"
      className={className}
      sx={{ display: "grid", gridTemplateColumns: COLUMNS, gap: { xs: 1.5, md: 2 }, alignItems: "center", px: { xs: 2.5, md: 3 }, py: 1.5, minHeight: 56, borderBottom: `1px solid ${COLORS.border}` }}
    >
      <Box role="cell" minWidth={0}>
        <Stack direction="row" alignItems="baseline" gap={1} minWidth={0}>
          <Typography fontSize={12} color={COLORS.muted} sx={{ display: { md: "none" } }}>
            contains
          </Typography>
          <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
            {rule.pattern}
          </Typography>
        </Stack>
        <Stack direction="row" alignItems="center" gap={0.75} mt={0.5} sx={{ display: { md: "none" } }} minWidth={0}>
          <CategoryDot color={color} />
          <Typography fontSize={13} color={COLORS.muted} noWrap>
            {category?.name ?? "Deleted category"}
            {rule.rename_to && ` · shown as “${rule.rename_to}”`}
          </Typography>
        </Stack>
      </Box>
      <Stack role="cell" direction="row" alignItems="center" gap={0.75} minWidth={0} sx={wide}>
        <CategoryDot color={color} size={8} />
        <Typography fontSize={14} color={COLORS.ink} noWrap>
          {category?.name ?? "Deleted category"}
        </Typography>
      </Stack>
      <Typography role="cell" fontSize={14} color={rule.rename_to ? COLORS.ink : COLORS.muted} noWrap sx={wide}>
        {rule.rename_to ?? "—"}
      </Typography>
      <Typography role="cell" fontSize={14} color={COLORS.muted} textAlign="right" title={`${plural(rule.match_count, "transaction")} so far`}>
        {rule.match_count.toLocaleString("en-IN")}
      </Typography>
      <Box role="cell">
        <RowMenu
          label={`Actions for ${rule.pattern}`}
          items={[
            { label: "Edit", icon: <EditOutlinedIcon />, onClick: onEdit },
            { label: "Delete", icon: <DeleteOutlineRoundedIcon />, onClick: onDelete, danger: true },
          ]}
        />
      </Box>
    </Box>
  );
}

export default function RulesTab() {
  const toast = useToast();
  const rules = useApi(listRules, []);
  const categories = useApi(listCategories, []);
  const editor = useDialog<RuleDraft>();
  const remover = useDialog<CategoryRule>();
  const landed = useLanded();
  const colors = useMemo(() => categoryColors(categories.data ?? []), [categories.data]);
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);

  return (
    <>
      <Panel
        title="Rules"
        subtitle="Rules run on every import, before any guessing. The first match wins."
        action={
          <Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => editor.show({ rule: null })} sx={{ flexShrink: 0 }}>
            Add rule
          </Button>
        }
      >
        <Load of={combine({ rules, categories })} skeleton={<RulesSkeleton />}>
          {({ rules, categories }) => (
            <>
              <TestNarration categories={categories} colors={colors} onMakeRule={(draft) => editor.show(draft)} />
              {rules.length === 0 ? (
                <EmptyState
                  icon={<RuleOutlinedIcon />}
                  title="No rules yet"
                  body="A rule puts every matching narration in the same category, so you never fix the same row twice."
                  action={
                    <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show({ rule: null })}>
                      Add rule
                    </Button>
                  }
                />
              ) : (
                <Box role="table" aria-label="Rules" sx={{ mx: { xs: -2.5, md: -3 }, mb: { xs: -1, md: -1.5 }, "& > :last-child [role=row]": { borderBottom: "none" }, borderTop: { xs: `1px solid ${COLORS.border}`, md: "none" } }}>
                  <Box
                    role="row"
                    sx={{ display: { xs: "none", md: "grid" }, gridTemplateColumns: COLUMNS.md, gap: 2, px: 3, pb: 1.25, borderBottom: `1px solid ${COLORS.border}`, color: COLORS.muted, fontSize: 13, fontWeight: 500 }}
                  >
                    <span role="columnheader">Narration contains</span>
                    <span role="columnheader">Category</span>
                    <span role="columnheader">Shown as</span>
                    <span role="columnheader" style={{ textAlign: "right" }}>
                      Matched
                    </span>
                    <span />
                  </Box>
                  <TransitionGroup component={null}>
                    {rules.map((rule) => (
                      <Collapse key={rule.id}>
                        <RuleRow
                          rule={rule}
                          category={categoryById.get(rule.category_id)}
                          color={colors.get(rule.category_id)}
                          className={landed.classFor(rule.id)}
                          onEdit={() => editor.show({ rule })}
                          onDelete={() => remover.show(rule)}
                        />
                      </Collapse>
                    ))}
                  </TransitionGroup>
                </Box>
              )}
            </>
          )}
        </Load>
      </Panel>

      <RuleDialog
        key={editor.key}
        open={editor.open}
        draft={editor.value}
        categories={categories.data ?? []}
        colors={colors}
        onClose={editor.close}
        onSaved={(rule, message) => {
          landed.mark(rule.id);
          toast(message);
        }}
      />
      <ConfirmDialog
        open={remover.open}
        title="Delete this rule?"
        message={remover.value && `Future imports won't use “${remover.value.pattern}” any more. Transactions it already categorised keep their category.`}
        onConfirm={async () => {
          await deleteRule(remover.value!.id);
          toast("Rule deleted");
        }}
        onClose={remover.close}
      />
    </>
  );
}
