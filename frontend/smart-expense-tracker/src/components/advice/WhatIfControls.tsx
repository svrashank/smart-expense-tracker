import { type ReactNode } from "react";
import { Box, Button, Checkbox, Chip, Collapse, FormControlLabel, IconButton, MenuItem, Slider, Stack, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import MoneyField from "../MoneyField";
import CategoryDot from "../CategoryDot";
import type { Category } from "../../api/types";
import { formatINR } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";
import {
  HORIZONS,
  MAX_CUTS,
  SIP_CHIPS,
  anyTicked,
  draftErrors,
  horizonLabel,
  incomeLabel,
  newCut,
  nextMonthKey,
  untickAll,
  type CutDraft,
  type WhatIfDraft,
} from "./WhatIfDraft";

// The "Change something" column of Insights → What if (DESIGN.md §4.10 feature 4).
// Each change is a checkbox row; ticking it opens its inputs.

const valueSx = { fontSize: 13, color: COLORS.ink, fontVariantNumeric: "tabular-nums" } as const;

const sliderSx = {
  "& .MuiSlider-markLabel": { fontSize: 11.5, color: COLORS.muted, fontFamily: FONT_MONO },
  // Keep the end labels inside the panel instead of centring them on the end marks.
  "& .MuiSlider-markLabel[data-index='0']": { transform: "translateX(-4px)" },
} as const;

function ChangeRow({ label, checked, onToggle, disabled, children }: { label: string; checked: boolean; onToggle: (on: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <Box sx={{ borderBottom: `1px solid ${COLORS.border}` }}>
      <FormControlLabel
        control={<Checkbox size="small" checked={checked} onChange={(e) => onToggle(e.target.checked)} disabled={disabled} />}
        label={
          <Typography fontSize={14} fontWeight={500} color={COLORS.ink}>
            {label}
          </Typography>
        }
        sx={{ m: 0, ml: -1, minHeight: 44, width: "calc(100% + 8px)" }}
      />
      <Collapse in={checked}>
        <Box sx={{ pl: 3.5, pb: 2, pt: 0.5 }}>{children}</Box>
      </Collapse>
    </Box>
  );
}

function CutRow({
  cut,
  categories,
  colors,
  taken,
  removable,
  onChange,
  onRemove,
}: {
  cut: CutDraft;
  categories: Category[];
  colors: Map<number, string>;
  taken: Set<number>;
  removable: boolean;
  onChange: (cut: CutDraft) => void;
  onRemove: () => void;
}) {
  const name = categories.find((c) => c.id === cut.categoryId)?.name ?? "this category";
  return (
    <Box>
      <Stack direction="row" alignItems="center" gap={0.5}>
        <TextField
          select
          size="small"
          label="Category"
          value={cut.categoryId}
          onChange={(e) => onChange({ ...cut, categoryId: Number(e.target.value) })}
          fullWidth
          slotProps={{
            select: {
              renderValue: (v) => {
                const c = categories.find((x) => x.id === v);
                return c ? (
                  <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
                    <CategoryDot color={colors.get(c.id)} size={8} />
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c.name}
                    </Box>
                  </Stack>
                ) : (
                  ""
                );
              },
            },
          }}
        >
          {categories.map((c) => (
            <MenuItem key={c.id} value={c.id} disabled={taken.has(c.id)}>
              <Stack direction="row" alignItems="center" gap={1}>
                <CategoryDot color={colors.get(c.id)} size={8} />
                {c.name}
              </Stack>
            </MenuItem>
          ))}
        </TextField>
        {removable && (
          <IconButton aria-label={`Stop cutting ${name}`} onClick={onRemove} sx={{ width: 40, height: 40, color: COLORS.muted, flexShrink: 0 }}>
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      <Stack direction="row" alignItems="center" gap={2} sx={{ px: 1, mt: 0.5 }}>
        <Slider
          value={cut.pct}
          min={5}
          max={50}
          step={5}
          onChange={(_, v) => onChange({ ...cut, pct: v as number })}
          aria-label={`How much less to spend on ${name}`}
          getAriaValueText={(v) => `${v}% less`}
          sx={{ flex: 1 }}
        />
        <Typography sx={{ ...valueSx, fontFamily: FONT_MONO, minWidth: 40, textAlign: "right" }}>−{cut.pct}%</Typography>
      </Stack>
    </Box>
  );
}

export default function WhatIfControls({
  draft,
  onChange,
  categories,
  colors,
  incomeMonthly,
  horizon,
  onHorizon,
}: {
  draft: WhatIfDraft;
  onChange: (draft: WhatIfDraft) => void;
  categories: Category[] | undefined;
  colors: Map<number, string>;
  incomeMonthly: number | null;
  horizon: number;
  onHorizon: (months: number) => void;
}) {
  const errors = draftErrors(draft);
  const expense = (categories ?? []).filter((c) => c.type === "expense");
  const set = (patch: Partial<WhatIfDraft>) => onChange({ ...draft, ...patch });
  const sipValue = Number(draft.sipAmount.replace(/,/g, "").trim());

  function tickCut(on: boolean) {
    if (!on) return set({ cut: false });
    // Start with a category picked, so ticking the box changes the result straight away.
    const cuts = draft.cuts.map((c, i) => (i === 0 && c.categoryId === "" && expense.length ? { ...c, categoryId: expense[0].id } : c));
    set({ cut: true, cuts });
  }

  function addCut() {
    const used = new Set(draft.cuts.map((c) => c.categoryId));
    const next = expense.find((c) => !used.has(c.id));
    set({ cuts: [...draft.cuts, newCut(next?.id ?? "")] });
  }

  return (
    <Box>
      <TextField
        select
        size="small"
        label="Look ahead"
        value={horizon}
        onChange={(e) => onHorizon(Number(e.target.value))}
        sx={{ width: 160, mb: 1.5 }}
      >
        {HORIZONS.map((h) => (
          <MenuItem key={h} value={h}>
            {horizonLabel(h)}
          </MenuItem>
        ))}
      </TextField>

      <Box sx={{ borderTop: `1px solid ${COLORS.border}` }}>
        <ChangeRow label="Spend less on" checked={draft.cut} onToggle={tickCut} disabled={!categories}>
          <Stack spacing={2}>
            {draft.cuts.map((cut, i) => (
              <CutRow
                key={cut.key}
                cut={cut}
                categories={expense}
                colors={colors}
                taken={new Set(draft.cuts.filter((_, j) => j !== i).flatMap((c) => (c.categoryId === "" ? [] : [c.categoryId])))}
                removable={draft.cuts.length > 1}
                onChange={(next) => set({ cuts: draft.cuts.map((c) => (c.key === cut.key ? next : c)) })}
                onRemove={() => set({ cuts: draft.cuts.filter((c) => c.key !== cut.key) })}
              />
            ))}
          </Stack>
          {draft.cuts.length < MAX_CUTS && expense.length > draft.cuts.length && (
            <Button size="small" startIcon={<AddRoundedIcon />} onClick={addCut} sx={{ mt: 1, ml: -0.75, minHeight: 40 }}>
              Another category
            </Button>
          )}
        </ChangeRow>

        <ChangeRow label="Income changes" checked={draft.income} onToggle={(on) => set({ income: on })}>
          <Typography sx={valueSx}>
            {incomeLabel(draft.incomePct, incomeMonthly)}
          </Typography>
          <Box sx={{ px: 1, mt: 0.5, mb: 1 }}>
            <Slider
              value={draft.incomePct}
              min={-100}
              max={50}
              step={5}
              marks={[
                { value: -100, label: "Job loss" },
                { value: 0, label: "0" },
              ]}
              onChange={(_, v) => set({ incomePct: v as number })}
              aria-label="Change in monthly income"
              getAriaValueText={(v) => incomeLabel(v, incomeMonthly)}
              sx={sliderSx}
            />
          </Box>
        </ChangeRow>

        <ChangeRow label="Invest more each month" checked={draft.sip} onToggle={(on) => set({ sip: on })}>
          <MoneyField
            size="small"
            label="Extra each month"
            value={draft.sipAmount}
            onChange={(e) => set({ sipAmount: e.target.value })}
            error={Boolean(errors.sipAmount)}
            helperText={errors.sipAmount}
            fullWidth
            slotProps={{ htmlInput: { style: { fontVariantNumeric: "tabular-nums" } } }}
          />
          <Stack direction="row" gap={1} mt={1} flexWrap="wrap">
            {SIP_CHIPS.map((amount) => {
              const selected = sipValue === amount;
              return (
                <Chip
                  key={amount}
                  label={formatINR(amount)}
                  variant="outlined"
                  onClick={() => set({ sipAmount: String(amount) })}
                  aria-pressed={selected}
                  sx={{
                    height: { xs: 40, md: 32 },
                    fontSize: 12.5,
                    fontVariantNumeric: "tabular-nums",
                    borderColor: selected ? COLORS.accent : COLORS.border,
                    background: selected ? COLORS.accentSoft : "transparent",
                    color: selected ? COLORS.accent : COLORS.ink,
                    transition: transition("background-color, border-color, color", DURATION.instant),
                  }}
                />
              );
            })}
          </Stack>
        </ChangeRow>

        <ChangeRow label="Raise SIPs every year" checked={draft.stepUp} onToggle={(on) => set({ stepUp: on })}>
          <Stack direction="row" alignItems="center" gap={2} sx={{ px: 1 }}>
            <Slider
              value={draft.stepUpPct}
              min={0}
              max={20}
              step={1}
              onChange={(_, v) => set({ stepUpPct: v as number })}
              aria-label="Yearly raise for every SIP"
              getAriaValueText={(v) => `${v}% a year`}
              sx={{ flex: 1 }}
            />
            <Typography sx={{ ...valueSx, fontFamily: FONT_MONO, minWidth: 76, textAlign: "right", whiteSpace: "nowrap" }}>{draft.stepUpPct}% a year</Typography>
          </Stack>
        </ChangeRow>

        <ChangeRow label="A big one-off purchase" checked={draft.purchase} onToggle={(on) => set({ purchase: on })}>
          <Stack spacing={1.75}>
            <MoneyField
              size="small"
              label="Amount"
              value={draft.purchaseAmount}
              onChange={(e) => set({ purchaseAmount: e.target.value })}
              error={Boolean(errors.purchaseAmount)}
              helperText={errors.purchaseAmount ?? (draft.purchaseAmount.trim() ? undefined : "Enter an amount to see it.")}
              fullWidth
              slotProps={{ htmlInput: { style: { fontVariantNumeric: "tabular-nums" } } }}
            />
            <TextField
              size="small"
              type="month"
              label="Month"
              value={draft.purchaseMonth}
              onChange={(e) => set({ purchaseMonth: e.target.value })}
              error={Boolean(errors.purchaseMonth)}
              helperText={errors.purchaseMonth}
              fullWidth
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: nextMonthKey() } }}
            />
          </Stack>
        </ChangeRow>
      </Box>

      <Button onClick={() => onChange(untickAll(draft))} disabled={!anyTicked(draft)} sx={{ mt: 1.5, ml: -1, minHeight: 40 }}>
        Reset
      </Button>
    </Box>
  );
}
