import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, Collapse, MenuItem, Skeleton, Stack, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import AccountBalanceOutlinedIcon from "@mui/icons-material/AccountBalanceOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import type { SvgIconComponent } from "@mui/icons-material";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import Load from "../components/Load";
import Stat from "../components/Stat";
import EmptyState from "../components/EmptyState";
import RowMenu from "../components/RowMenu";
import FormDialog from "../components/FormDialog";
import ConfirmDialog from "../components/ConfirmDialog";
import MoneyField from "../components/MoneyField";
import { SkeletonRows, SkeletonStat } from "../components/Skeletons";
import { AnimatedNumber, TransitionGroup } from "../components/motion";
import { statStripSx } from "../components/styles";
import { createAccount, deleteAccount, listAccounts, listHoldings, updateAccount } from "../api";
import { ApiError } from "../api/errors";
import type { Account, AccountType } from "../api/types";
import { combine, useApi } from "../hooks/useApi";
import { useDialog } from "../hooks/useDialog";
import { useLanded } from "../hooks/useLanded";
import { useToast } from "../context/toast";
import { ACCOUNT_TYPE_LABELS } from "../lib/categories";
import { formatINR, formatRupees } from "../lib/format";
import { parseAmount, required } from "../lib/validation";
import { COLORS } from "../theme";

const GROUPS: { type: AccountType; title: string; icon: SvgIconComponent }[] = [
  { type: "bank", title: "Bank accounts", icon: AccountBalanceOutlinedIcon },
  { type: "wallet", title: "Wallets", icon: AccountBalanceWalletOutlinedIcon },
  { type: "cash", title: "Cash", icon: PaymentsOutlinedIcon },
  { type: "credit_card", title: "Credit cards", icon: CreditCardOutlinedIcon },
];

// Rows sit in Collapse wrappers (for add/remove), so "last row" is the last wrapper.
const listSx = {
  "& .account-row": { borderBottom: `1px solid ${COLORS.border}` },
  "& > .MuiCollapse-root:last-child .account-row": { borderBottom: "none", pb: 0.5 },
};

function AccountDialog({
  open,
  account,
  onClose,
  onSaved,
}: {
  open: boolean;
  account: Account | null;
  onClose: () => void;
  onSaved: (saved: Account, action: "created" | "updated") => void;
}) {
  const [type, setType] = useState<AccountType>(account?.type ?? "bank");
  const [name, setName] = useState(account?.name ?? "");
  const [institution, setInstitution] = useState(account?.institution ?? "");
  const [last4, setLast4] = useState(account?.last4 ?? "");
  // Credit cards are entered as a positive "amount owed" and stored negative.
  const [opening, setOpening] = useState(
    account ? String(account.type === "credit_card" ? -account.opening_balance : account.opening_balance) : ""
  );
  const isCard = type === "credit_card";
  const hasNumber = type === "bank" || isCard;

  async function submit() {
    if (hasNumber && last4 && !/^\d{4}$/.test(last4)) throw new ApiError("Last 4 digits should be exactly 4 numbers.", 422);
    const amount = opening.trim() ? parseAmount(opening, isCard ? "the amount owed" : "a balance", { allowZero: true }) : 0;
    const input = {
      name: required(name, "Give the account a name."),
      type,
      institution: type === "cash" ? null : institution.trim() || null,
      last4: hasNumber ? last4 || null : null,
      opening_balance: isCard ? -amount : amount,
    };
    if (account) onSaved(await updateAccount(account.id, input), "updated");
    else onSaved(await createAccount(input), "created");
  }

  return (
    <FormDialog open={open} title={account ? "Edit account" : "Add account"} submitLabel={account ? "Save changes" : "Add account"} onSubmit={submit} onClose={onClose}>
      <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as AccountType)} fullWidth>
        {GROUPS.map((g) => (
          <MenuItem key={g.type} value={g.type}>
            {ACCOUNT_TYPE_LABELS[g.type]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="Name"
        placeholder={isCard ? "e.g. Amazon Pay ICICI Card" : type === "wallet" ? "e.g. Paytm" : "e.g. HDFC Savings"}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        fullWidth
        autoFocus
        slotProps={{ htmlInput: { maxLength: 50 } }}
      />
      {type !== "cash" && (
        <Stack direction={{ xs: "column", sm: "row" }} gap={2.25}>
          <TextField
            label={type === "wallet" ? "Provider" : "Bank"}
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 50 } }}
          />
          {hasNumber && (
            <TextField
              label="Last 4 digits"
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              sx={{ maxWidth: { sm: 140 } }}
              fullWidth
              slotProps={{ htmlInput: { inputMode: "numeric" } }}
            />
          )}
        </Stack>
      )}
      <MoneyField
        label={isCard ? "Amount owed when added" : "Balance when added"}
        value={opening}
        onChange={(e) => setOpening(e.target.value)}
        fullWidth
        helperText="Transactions on this account move the balance from here."
      />
    </FormDialog>
  );
}

function AccountRow({
  account: a,
  className = "",
  icon: Icon,
  onEdit,
  onDelete,
  onViewTransactions,
  onImport,
}: {
  account: Account;
  className?: string;
  icon: SvgIconComponent;
  onEdit: () => void;
  onDelete: () => void;
  onViewTransactions: () => void;
  onImport: () => void;
}) {
  const isCard = a.type === "credit_card";
  const owed = isCard ? Math.max(0, -a.balance) : 0;
  return (
    <Stack className={`account-row ${className}`} direction="row" alignItems="center" gap={1.75} sx={{ py: 1.5 }}>
      <Box
        sx={{
          width: 38,
          height: 38,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: COLORS.bg,
          border: `1px solid ${COLORS.border}`,
          color: COLORS.muted,
          flexShrink: 0,
        }}
      >
        <Icon sx={{ fontSize: 20 }} />
      </Box>
      <Box flex={1} minWidth={0}>
        <Typography fontWeight={600} fontSize={14} color={COLORS.ink} noWrap>
          {a.name}
        </Typography>
        {/* Wraps on phones: the last 4 digits are what tells two accounts apart. */}
        <Typography fontSize={13} color={COLORS.muted}>
          {[a.institution, a.last4 && `•••• ${a.last4}`].filter(Boolean).join(" · ") || ACCOUNT_TYPE_LABELS[a.type]}
        </Typography>
      </Box>
      <Box textAlign="right">
        <Typography
          fontWeight={600}
          fontSize={14}
          color={a.balance < 0 && !isCard ? COLORS.negative : COLORS.ink}
        >
          <AnimatedNumber value={isCard ? owed : a.balance} format={formatINR} />
        </Typography>
        {isCard && (
          <Typography fontSize={12} color={COLORS.muted}>
            {owed > 0 ? "due" : "no dues"}
          </Typography>
        )}
      </Box>
      <RowMenu
        label={`Actions for ${a.name}`}
        items={[
          { label: "View transactions", icon: <ReceiptLongOutlinedIcon />, onClick: onViewTransactions },
          { label: "Import statement", icon: <FileUploadOutlinedIcon />, onClick: onImport },
          { label: "Edit", icon: <EditOutlinedIcon />, onClick: onEdit },
          { label: "Delete", icon: <DeleteOutlineRoundedIcon />, onClick: onDelete, danger: true },
        ]}
      />
    </Stack>
  );
}

const mastheadSx = { display: "flex", flexDirection: { xs: "column", md: "row" }, gap: { xs: 3, md: 6 }, alignItems: { md: "flex-end" } } as const;
const groupsSx = { display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, alignItems: "start" } as const;

function PageSkeleton() {
  return (
    <>
      <Panel sx={{ mb: 3 }}>
        <Box sx={mastheadSx}>
          <SkeletonStat hero />
          <Box sx={statStripSx}>
            <SkeletonStat />
            <SkeletonStat />
            <SkeletonStat />
          </Box>
        </Box>
      </Panel>
      <Box sx={groupsSx}>
        {[3, 2].map((rows) => (
          <Panel key={rows}>
            <Skeleton variant="rounded" width={140} height={16} sx={{ mb: 2.5 }} />
            <SkeletonRows rows={rows} />
          </Panel>
        ))}
      </Box>
    </>
  );
}

export default function Accounts() {
  const navigate = useNavigate();
  const toast = useToast();
  const page = combine({ accounts: useApi(listAccounts, []), holdings: useApi(listHoldings, []) });
  const editor = useDialog<Account>();
  const remover = useDialog<Account>();
  const landed = useLanded();

  return (
    <>
      <PageHeader
        title="Accounts"
        subtitle="Where your money sits, and what you owe."
        actions={
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
            Add account
          </Button>
        }
      />

      <Load of={page} skeleton={<PageSkeleton />}>
        {({ accounts, holdings }) => {
          if (accounts.length === 0) {
            return (
              <Panel>
                <EmptyState
                  icon={<AccountBalanceOutlinedIcon />}
                  title="No accounts yet"
                  body="Add your bank accounts, cards, wallets and cash so every transaction has a home and your balances add up."
                  action={
                    <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => editor.show(null)}>
                      Add account
                    </Button>
                  }
                />
              </Panel>
            );
          }

          const cash = accounts.filter((a) => a.type !== "credit_card").reduce((n, a) => n + a.balance, 0);
          const dues = accounts.filter((a) => a.type === "credit_card").reduce((n, a) => n + Math.max(0, -a.balance), 0);
          const invested = holdings.reduce((n, h) => n + h.units * h.current_price, 0);
          const groups = GROUPS.map((g) => ({ ...g, items: accounts.filter((a) => a.type === g.type) })).filter((g) => g.items.length > 0);

          return (
            <>
              <Panel sx={{ mb: 3 }}>
                <Box sx={mastheadSx}>
                  <Stat size="hero" label="Net worth" value={cash + invested - dues} format={formatRupees} caption="Accounts and investments, minus card dues." />
                  <Box sx={statStripSx}>
                    <Stat label="Cash and bank" value={cash} format={formatRupees} />
                    <Stat label="Investments" value={invested} format={formatRupees} />
                    <Stat label="Card dues" value={dues} format={formatRupees} />
                  </Box>
                </Box>
              </Panel>

              <Box sx={groupsSx}>
                {groups.map((group) => {
                  const total = group.items.reduce((n, a) => n + a.balance, 0);
                  const isCard = group.type === "credit_card";
                  return (
                    <Panel
                      key={group.type}
                      title={group.title}
                      action={
                        <Typography fontSize={14} fontWeight={600} color={COLORS.muted}>
                          <AnimatedNumber value={isCard ? Math.max(0, -total) : total} format={formatINR} />
                          {isCard && " due"}
                        </Typography>
                      }
                    >
                      <Box sx={listSx}>
                        <TransitionGroup component={null}>
                          {group.items.map((a) => (
                            <Collapse key={a.id}>
                              <AccountRow
                                account={a}
                                className={landed.classFor(a.id)}
                                icon={group.icon}
                                onViewTransactions={() => navigate(`/transactions?account_id=${a.id}&period=all`)}
                                onImport={() => navigate(`/import?account_id=${a.id}`)}
                                onEdit={() => editor.show(a)}
                                onDelete={() => remover.show(a)}
                              />
                            </Collapse>
                          ))}
                        </TransitionGroup>
                      </Box>
                    </Panel>
                  );
                })}
              </Box>
            </>
          );
        }}
      </Load>

      <AccountDialog
        key={editor.key}
        open={editor.open}
        account={editor.value}
        onClose={editor.close}
        onSaved={(saved, action) => {
          landed.mark(saved.id);
          toast(action === "created" ? "Account added" : "Account updated");
        }}
      />
      <ConfirmDialog
        open={remover.open}
        title="Delete account?"
        message={remover.value && `${remover.value.name} will be removed. Its transactions stay, they just won't be linked to an account any more.`}
        onConfirm={async () => {
          await deleteAccount(remover.value!.id);
          toast("Account deleted");
        }}
        onClose={remover.close}
      />
    </>
  );
}
