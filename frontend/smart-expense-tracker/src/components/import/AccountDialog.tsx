import { useState } from "react";
import { MenuItem, TextField } from "@mui/material";
import FormDialog from "../FormDialog";
import { createAccount } from "../../api";
import { ApiError } from "../../api/errors";
import type { Account, AccountType, ImportSource } from "../../api/types";
import { ACCOUNT_TYPE_LABELS } from "../../lib/categories";
import { required } from "../../lib/validation";

const institutionOf = (source: ImportSource) => source.name.replace(/ credit card$/i, "");

function defaultType(source: ImportSource): AccountType {
  if (source.kind === "credit_card") return "credit_card";
  return "bank";
}

// A quick "add the account this statement belongs to" form, so the upload step
// never sends anyone away to the Accounts page.
export default function AccountDialog({
  open,
  source,
  onClose,
  onCreated,
}: {
  open: boolean;
  source: ImportSource;
  onClose: () => void;
  onCreated: (account: Account) => void;
}) {
  const type0 = defaultType(source);
  const generic = source.kind === "generic" || source.kind === "upi";
  const [name, setName] = useState(generic ? "" : `${institutionOf(source).split(" ")[0]} ${type0 === "credit_card" ? "Card" : "Savings"}`);
  const [type, setType] = useState<AccountType>(type0);
  const [last4, setLast4] = useState("");

  async function submit() {
    const digits = last4.trim();
    if (digits && !/^\d{4}$/.test(digits)) throw new ApiError("Enter the last 4 digits, or leave it empty.", 422);
    const account = await createAccount({
      name: required(name, "Give the account a name."),
      type,
      institution: generic ? null : institutionOf(source),
      last4: digits || null,
      opening_balance: 0,
    });
    onCreated(account);
  }

  return (
    <FormDialog
      open={open}
      title="New account"
      subtitle="The statement's transactions go into this account. You can set its balance later on the Accounts page."
      submitLabel="Add account"
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField label="Name" placeholder="e.g. HDFC Savings" value={name} onChange={(e) => setName(e.target.value)} autoFocus required fullWidth slotProps={{ htmlInput: { maxLength: 50 } }} />
      <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as AccountType)} fullWidth>
        {(Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((t) => (
          <MenuItem key={t} value={t}>
            {ACCOUNT_TYPE_LABELS[t]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="Last 4 digits (optional)"
        value={last4}
        onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
        helperText="Helps you tell accounts apart."
        fullWidth
        slotProps={{ htmlInput: { inputMode: "numeric" } }}
      />
    </FormDialog>
  );
}
