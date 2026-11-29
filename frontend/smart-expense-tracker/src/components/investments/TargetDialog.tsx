import { useState } from "react";
import { Box, InputAdornment, Stack, TextField, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import FormDialog from "../FormDialog";
import CategoryDot from "../CategoryDot";
import { setAllocationTarget } from "../../api";
import { ApiError } from "../../api/errors";
import type { AllocationTarget, AssetClass } from "../../api/types";
import { ASSET_CLASSES } from "../../lib/categories";
import { COLORS, FONT_MONO } from "../../theme";

// One whole-number % per asset class; the live total has to reach 100.
export default function TargetDialog({
  open,
  target,
  onClose,
  onSaved,
}: {
  open: boolean;
  target: AllocationTarget | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<Record<AssetClass, string>>(
    () => Object.fromEntries(ASSET_CLASSES.map((a) => [a.type, target && target[a.type] ? String(target[a.type]) : ""])) as Record<AssetClass, string>
  );
  const parsed = ASSET_CLASSES.map((a) => Number(values[a.type] || 0));
  const total = parsed.reduce((n, v) => n + (Number.isFinite(v) ? v : 0), 0);
  const complete = total === 100;

  async function submit() {
    const next = {} as AllocationTarget;
    ASSET_CLASSES.forEach((a, i) => {
      const v = parsed[i];
      if (!Number.isInteger(v) || v < 0 || v > 100) throw new ApiError(`Enter a whole number from 0 to 100 for ${a.label.toLowerCase()}.`, 422);
      next[a.type] = v;
    });
    if (total !== 100) throw new ApiError(`Your targets add up to ${total}%. Make them add up to 100%.`, 422);
    await setAllocationTarget(next);
    onSaved();
  }

  return (
    <FormDialog
      open={open}
      title="Target mix"
      subtitle="The share of your portfolio you want in each asset class. Drift is measured against this."
      submitLabel="Save target"
      onSubmit={submit}
      onClose={onClose}
    >
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
        {ASSET_CLASSES.map((a) => (
          <TextField
            key={a.type}
            label={a.label}
            value={values[a.type]}
            placeholder="0"
            onChange={(e) => setValues((v) => ({ ...v, [a.type]: e.target.value.replace(/[^\d]/g, "").slice(0, 3) }))}
            size="small"
            slotProps={{
              htmlInput: { inputMode: "numeric", "aria-label": `${a.label} target, percent` },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <CategoryDot color={a.color} size={8} />
                  </InputAdornment>
                ),
                endAdornment: <InputAdornment position="end">%</InputAdornment>,
              },
            }}
          />
        ))}
      </Box>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        role="status"
        sx={{
          px: 1.5,
          py: 1,
          borderRadius: "4px",
          background: complete ? COLORS.accentSoft : COLORS.warningSoft,
          color: complete ? COLORS.accent : COLORS.warning,
        }}
      >
        <Typography fontSize={13.5} fontWeight={600} color="inherit">
          {complete ? "Adds up to 100%" : total < 100 ? `${100 - total}% left to place` : `${total - 100}% too much`}
        </Typography>
        <Stack direction="row" alignItems="center" gap={0.5}>
          {complete && <CheckRoundedIcon sx={{ fontSize: 17 }} />}
          <Typography fontFamily={FONT_MONO} fontSize={14} fontWeight={600} color="inherit" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {total}%
          </Typography>
        </Stack>
      </Stack>
    </FormDialog>
  );
}
