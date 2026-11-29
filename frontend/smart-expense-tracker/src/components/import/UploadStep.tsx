import { useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, IconButton, LinearProgress, MenuItem, Skeleton, Stack, TextField, Typography } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import Panel from "../Panel";
import { ErrorNotice } from "../LoadState";
import { Reveal } from "../motion";
import AccountDialog from "./AccountDialog";
import { SourceMonogram } from "./SourceTile";
import { listAccounts, uploadHoldingsStatement, uploadStatement } from "../../api";
import { errorMessage } from "../../api/errors";
import type { Account, ImportSource } from "../../api/types";
import { useApi } from "../../hooks/useApi";
import { useDialog } from "../../hooks/useDialog";
import { useToast } from "../../context/toast";
import { ACCOUNT_TYPE_LABELS } from "../../lib/categories";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO, FONT_SERIF } from "../../theme";
import { acceptAttr, fileSize, formatList, plural } from "./labels";

const MAX_BYTES = 10 * 1024 * 1024;

// Best guess for which account a statement belongs to: same bank, right type.
function suggestAccount(source: ImportSource, accounts: Account[]) {
  const wanted = source.kind === "credit_card" ? "credit_card" : "bank";
  const bank = source.name.toLowerCase().split(" ")[0];
  const scored = accounts
    .map((a) => ({
      a,
      score: (a.type === wanted ? 2 : 0) + (a.institution && a.institution.toLowerCase().split(" ")[0] === bank ? 3 : 0),
    }))
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score);
  return scored[0]?.a.id ?? null;
}

function HowTo({ source }: { source: ImportSource }) {
  return (
    <Panel title="How to get this file">
      <Stack component="ol" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
        {source.how_to.map((line, i) => (
          <Stack key={line} component="li" direction="row" gap={1.5} alignItems="flex-start">
            <Box
              sx={{
                width: 22,
                height: 22,
                flexShrink: 0,
                borderRadius: "50%",
                background: COLORS.bg,
                border: `1px solid ${COLORS.border}`,
                display: "grid",
                placeItems: "center",
                fontFamily: FONT_MONO,
                fontSize: 11.5,
                fontWeight: 600,
                color: COLORS.muted,
                mt: "1px",
              }}
            >
              {i + 1}
            </Box>
            <Typography fontSize={14} color={COLORS.ink} lineHeight={1.55}>
              {line}
            </Typography>
          </Stack>
        ))}
      </Stack>
      {source.password_hint && (
        <Typography fontSize={13} color={COLORS.muted} mt={2.5} pt={2} sx={{ borderTop: `1px solid ${COLORS.border}` }}>
          <Box component="span" fontWeight={600} color={COLORS.ink}>
            Password-protected?{" "}
          </Box>
          {source.password_hint}
        </Typography>
      )}
    </Panel>
  );
}

export default function UploadStep({ source, preferredAccountId, onBack }: { source: ImportSource; preferredAccountId: number | null; onBack: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const investment = source.kind === "investment";
  const accounts = useApi(listAccounts, []);
  const adder = useDialog<null>();
  const input = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [chosenAccount, setChosenAccount] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggested = useMemo(() => {
    const list = accounts.data ?? [];
    if (preferredAccountId && list.some((a) => a.id === preferredAccountId)) return preferredAccountId;
    return suggestAccount(source, list);
  }, [accounts.data, preferredAccountId, source]);
  const accountId = chosenAccount ?? suggested;

  const isPdf = Boolean(file?.name.toLowerCase().endsWith(".pdf")) || source.formats.every((f) => f === "pdf");
  const needsPassword = Boolean(source.password_hint) && isPdf;

  function pick(next: File | undefined | null) {
    if (!next) return;
    setError(next.size > MAX_BYTES ? "This file is over 10 MB. Download a shorter date range and try again." : null);
    setFile(next);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files?.[0]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setError("Choose the statement file first.");
    if (!investment && !accountId) return setError("Pick the account this statement belongs to.");
    setBusy(true);
    setError(null);
    try {
      if (investment) {
        const result = await uploadHoldingsStatement({ source_id: source.id, file, password: needsPassword ? password : undefined });
        toast(`Statement read. ${plural(result.rows.length, "holding")} to review.`);
        navigate(`/import/holdings/${result.id}`);
      } else {
        const batch = await uploadStatement({ source_id: source.id, account_id: accountId, file, password: needsPassword ? password : undefined });
        toast(batch.status === "needs_mapping" ? "File uploaded. Tell us what each column holds." : `Statement read. ${plural(batch.counts.total, "row")} to review.`);
        navigate(`/import/${batch.id}`);
      }
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <>
      <Reveal index={0}>
        <Button startIcon={<ArrowBackRoundedIcon />} onClick={onBack} sx={{ ml: -1, mb: 2 }}>
          Back to sources
        </Button>
        <Stack direction="row" alignItems="center" gap={1.75} mb={3}>
          <SourceMonogram source={source} size={44} />
          <Box minWidth={0}>
            <Typography component="h2" fontFamily={FONT_SERIF} fontSize={{ xs: 19, md: 21 }} fontWeight={500} color={COLORS.ink} lineHeight={1.25}>
              {source.name} {source.kind === "investment" || source.kind === "generic" ? "file" : "statement"}
            </Typography>
            <Typography fontFamily={FONT_MONO} fontSize={12} color={COLORS.muted} mt={0.25}>
              {formatList(source.formats)} · up to 10 MB
            </Typography>
          </Box>
        </Stack>
      </Reveal>

      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "minmax(0, 2fr) minmax(0, 3fr)" }, alignItems: "start" }}>
        <Reveal index={1} sx={{ order: { xs: 2, md: 1 } }}>
          <HowTo source={source} />
        </Reveal>

        <Reveal index={2} sx={{ order: { xs: 1, md: 2 } }}>
          <Panel>
            <form onSubmit={submit} noValidate>
              <input
                ref={input}
                type="file"
                hidden
                accept={acceptAttr(source)}
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {file ? (
                <Stack
                  direction="row"
                  alignItems="center"
                  gap={1.5}
                  sx={{ border: `1px solid ${COLORS.border}`, borderRadius: "6px", px: 2, py: 1.75, background: COLORS.bg }}
                >
                  <InsertDriveFileOutlinedIcon sx={{ color: COLORS.muted, fontSize: 22 }} />
                  <Box flex={1} minWidth={0}>
                    <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap title={file.name}>
                      {file.name}
                    </Typography>
                    <Typography fontFamily={FONT_MONO} fontSize={12} color={COLORS.muted}>
                      {fileSize(file.size)}
                    </Typography>
                  </Box>
                  <IconButton aria-label="Remove file" size="small" disabled={busy} onClick={() => setFile(null)} sx={{ color: COLORS.muted }}>
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                </Stack>
              ) : (
                <Box
                  role="button"
                  tabIndex={0}
                  aria-label="Choose a statement file"
                  onClick={() => input.current?.click()}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  sx={{
                    border: `1.5px dashed ${dragging ? COLORS.accent : COLORS.border}`,
                    background: dragging ? COLORS.accentSoft : COLORS.surface,
                    borderRadius: "6px",
                    minHeight: { xs: 150, md: 176 },
                    display: "grid",
                    placeItems: "center",
                    textAlign: "center",
                    px: 2,
                    cursor: "pointer",
                    transition: transition("border-color, background-color", DURATION.fast),
                    "&:hover": { borderColor: dragging ? COLORS.accent : COLORS.faint },
                    "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 },
                  }}
                >
                  <Stack alignItems="center" gap={0.75}>
                    <Box sx={{ width: 40, height: 40, borderRadius: "50%", background: COLORS.bg, display: "grid", placeItems: "center", color: dragging ? COLORS.accent : COLORS.muted, mb: 0.5 }}>
                      <FileUploadOutlinedIcon sx={{ fontSize: 21 }} />
                    </Box>
                    <Typography fontSize={15} fontWeight={600} color={COLORS.ink}>
                      Drop your {source.kind === "generic" ? "file" : "statement"} here
                    </Typography>
                    <Typography fontSize={13} color={COLORS.muted}>
                      or{" "}
                      <Box component="span" color={COLORS.accent} fontWeight={600}>
                        browse
                      </Box>{" "}
                      · {formatList(source.formats)} · 10 MB
                    </Typography>
                  </Stack>
                </Box>
              )}
              <Box sx={{ height: 2, mt: 1, overflow: "hidden", borderRadius: 1 }}>
                {busy && <LinearProgress aria-label="Reading the statement" sx={{ height: 2, background: COLORS.bg, "& .MuiLinearProgress-bar": { background: COLORS.accent } }} />}
              </Box>

              <Stack spacing={2.25} mt={2}>
                {!investment &&
                  (accounts.data ? (
                    <Stack direction="row" gap={1} alignItems="flex-start">
                      <TextField
                        select
                        label="Account"
                        value={accountId ?? ""}
                        onChange={(e) => setChosenAccount(Number(e.target.value))}
                        fullWidth
                        disabled={busy}
                        helperText="The transactions are added to this account."
                        slotProps={{ select: { displayEmpty: false } }}
                      >
                        {accounts.data.map((a) => (
                          <MenuItem key={a.id} value={a.id}>
                            <Box minWidth={0}>
                              <Typography fontSize={14} noWrap>
                                {a.name}
                                {a.last4 && (
                                  <Box component="span" fontFamily={FONT_MONO} fontSize={12} color={COLORS.muted} ml={1}>
                                    ··{a.last4}
                                  </Box>
                                )}
                              </Typography>
                              <Typography fontSize={12} color={COLORS.muted} noWrap sx={{ display: "none", ".MuiMenu-list &": { display: "block" } }}>
                                {ACCOUNT_TYPE_LABELS[a.type]}
                                {a.institution && ` · ${a.institution}`}
                              </Typography>
                            </Box>
                          </MenuItem>
                        ))}
                      </TextField>
                      <Button startIcon={<AddRoundedIcon />} onClick={() => adder.show(null)} disabled={busy} sx={{ flexShrink: 0, height: 56, whiteSpace: "nowrap" }}>
                        New
                      </Button>
                    </Stack>
                  ) : (
                    <Skeleton variant="rounded" height={56} />
                  ))}
                {needsPassword && (
                  <TextField
                    label="PDF password"
                    type="password"
                    autoComplete="off"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    helperText="Used once to open the file, never stored."
                    fullWidth
                  />
                )}
                {error && <ErrorNotice message={error} />}
                <Stack direction="row" justifyContent="flex-end">
                  <Button type="submit" variant="contained" disabled={busy || !file} sx={{ minWidth: { xs: "100%", sm: 168 }, height: 42 }}>
                    {busy ? "Reading…" : "Read statement"}
                  </Button>
                </Stack>
              </Stack>
            </form>
          </Panel>
        </Reveal>
      </Box>

      <AccountDialog
        key={adder.key}
        open={adder.open}
        source={source}
        onClose={adder.close}
        onCreated={(account) => {
          setChosenAccount(account.id);
          accounts.reload();
          toast(`${account.name} added`);
        }}
      />
    </>
  );
}
