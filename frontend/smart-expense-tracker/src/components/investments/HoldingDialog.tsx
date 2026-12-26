import { useState } from "react";
import { Autocomplete, MenuItem, Stack, TextField } from "@mui/material";
import FormDialog from "../FormDialog";
import MoneyField from "../MoneyField";
import CategoryDot from "../CategoryDot";
import { COMMON_PLATFORMS, SUB_CATEGORY_OPTIONS } from "./figures";
import { createHolding, updateHolding } from "../../api";
import { ApiError } from "../../api/errors";
import type { AssetClass, AssetType, FundPlan, Holding, HoldingIn } from "../../api/types";
import { ASSET_CLASSES, ASSET_TYPES, DEFAULT_ASSET_CLASS } from "../../lib/categories";
import { parseAmount, required } from "../../lib/validation";

// Add or edit a holding. Asset class follows the instrument (an equity fund is
// equity, an FD is debt) until the user picks one themselves.
export default function HoldingDialog({
  open,
  holding,
  platforms,
  onClose,
  onSaved,
}: {
  open: boolean;
  holding: Holding | null;
  platforms: string[]; // ones already in use, offered first
  onClose: () => void;
  onSaved: (saved: Holding, action: "created" | "updated") => void;
}) {
  const [name, setName] = useState(holding?.name ?? "");
  const [symbol, setSymbol] = useState(holding?.symbol ?? "");
  const [assetType, setAssetType] = useState<AssetType>(holding?.asset_type ?? "stock");
  const [assetClass, setAssetClass] = useState<AssetClass>(holding?.asset_class ?? DEFAULT_ASSET_CLASS.stock);
  const [classTouched, setClassTouched] = useState(Boolean(holding));
  const [subCategory, setSubCategory] = useState(holding?.sub_category ?? "");
  const [platform, setPlatform] = useState(holding?.platform ?? "");
  const [plan, setPlan] = useState<FundPlan | "">(holding?.plan ?? "");
  const [qty, setQty] = useState(holding ? String(holding.units) : "");
  const [avg, setAvg] = useState(holding ? String(holding.avg_buy_price) : "");
  const [price, setPrice] = useState(holding ? String(holding.current_price) : "");

  // FDs and similar have no units: one unit, priced at the deposit amount.
  const singleUnit = assetType === "fixed_deposit" || assetType === "other";
  const isFund = assetType === "mutual_fund";
  const platformOptions = [...new Set([...platforms, ...COMMON_PLATFORMS])];

  function changeType(next: AssetType) {
    setAssetType(next);
    if (!classTouched) setAssetClass(DEFAULT_ASSET_CLASS[next]);
  }

  async function submit() {
    const unitCount = singleUnit ? 1 : Number(qty);
    if (!singleUnit && (!qty.trim() || !Number.isFinite(unitCount) || unitCount <= 0)) throw new ApiError("Enter how many units you hold.", 422);
    const input: HoldingIn = {
      name: required(name, "Give the holding a name."),
      symbol: symbol.trim().toUpperCase() || null,
      isin: holding?.isin ?? null,
      asset_type: assetType,
      asset_class: assetClass,
      sub_category: subCategory.trim() || null,
      platform: platform.trim() || null,
      plan: isFund && plan ? plan : null,
      units: unitCount,
      avg_buy_price: parseAmount(avg, singleUnit ? "the amount invested" : "the average buy price"),
      current_price: parseAmount(price, singleUnit ? "the current value" : "the current price"),
    };
    if (holding) onSaved(await updateHolding(holding.id, input), "updated");
    else onSaved(await createHolding(input), "created");
  }

  return (
    <FormDialog
      open={open}
      title={holding ? "Edit holding" : "Add holding"}
      subtitle={
        holding?.source === "import"
          ? "This came from a statement. Your next import updates its units and price."
          : "Prices are entered by hand for now. Update them whenever you check."
      }
      submitLabel={holding ? "Save changes" : "Add holding"}
      onSubmit={submit}
      onClose={onClose}
    >
      <Stack direction={{ xs: "column", sm: "row" }} gap={2.25}>
        <TextField select label="Instrument" value={assetType} onChange={(e) => changeType(e.target.value as AssetType)} fullWidth helperText="What you bought">
          {ASSET_TYPES.map((a) => (
            <MenuItem key={a.type} value={a.type}>
              {a.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Asset class"
          value={assetClass}
          onChange={(e) => {
            setAssetClass(e.target.value as AssetClass);
            setClassTouched(true);
          }}
          fullWidth
          helperText="What it behaves like"
        >
          {ASSET_CLASSES.map((a) => (
            <MenuItem key={a.type} value={a.type}>
              <Stack direction="row" alignItems="center" gap={1.25}>
                <CategoryDot color={a.color} />
                {a.label}
              </Stack>
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Stack direction={{ xs: "column", sm: "row" }} gap={2.25}>
        <TextField label="Name" placeholder="e.g. Infosys" value={name} onChange={(e) => setName(e.target.value)} required fullWidth autoFocus={!holding} />
        <TextField label="Symbol" placeholder="INFY" value={symbol} onChange={(e) => setSymbol(e.target.value)} sx={{ maxWidth: { sm: 130 } }} fullWidth />
      </Stack>
      <Stack direction={{ xs: "column", sm: "row" }} gap={2.25}>
        <Autocomplete
          freeSolo
          fullWidth
          options={SUB_CATEGORY_OPTIONS[assetType]}
          inputValue={subCategory}
          onInputChange={(_, v) => setSubCategory(v)}
          renderInput={(params) => <TextField {...params} label={isFund ? "Fund category" : "Sub-category"} placeholder={isFund ? "Flexi Cap" : "Large Cap"} />}
        />
        <Autocomplete
          freeSolo
          fullWidth
          options={platformOptions}
          inputValue={platform}
          onInputChange={(_, v) => setPlatform(v)}
          renderInput={(params) => <TextField {...params} label="Platform" placeholder="Zerodha" />}
        />
      </Stack>
      {isFund && (
        <TextField
          select
          label="Plan"
          value={plan}
          onChange={(e) => setPlan(e.target.value as FundPlan | "")}
          fullWidth
          helperText={plan === "regular" ? "Regular plans pay a distributor commission, usually 0.5–1% a year." : "It's in the fund's name or your statement."}
        >
          <MenuItem value="direct">Direct</MenuItem>
          <MenuItem value="regular">Regular</MenuItem>
          <MenuItem value="">Not sure</MenuItem>
        </TextField>
      )}
      {!singleUnit && (
        <TextField label="Units" value={qty} onChange={(e) => setQty(e.target.value)} required fullWidth slotProps={{ htmlInput: { inputMode: "decimal" } }} />
      )}
      <Stack direction={{ xs: "column", sm: "row" }} gap={2.25}>
        <MoneyField label={singleUnit ? "Amount invested" : "Avg buy price"} value={avg} onChange={(e) => setAvg(e.target.value)} required fullWidth />
        <MoneyField
          label={singleUnit ? "Current value" : "Current price"}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          required
          fullWidth
          autoFocus={Boolean(holding)}
        />
      </Stack>
    </FormDialog>
  );
}
