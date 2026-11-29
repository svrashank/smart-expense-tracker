import { useMemo, useState, type ReactNode } from "react";
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@mui/material";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import PageHeader from "../PageHeader";
import Panel from "../Panel";
import { ErrorNotice } from "../LoadState";
import { Reveal } from "../motion";
import ImportSteps from "./ImportSteps";
import { submitColumnMapping } from "../../api";
import { errorMessage } from "../../api/errors";
import type { ColumnMapping, ColumnRole, DateFormat, ImportBatch } from "../../api/types";
import { useToast } from "../../context/toast";
import { formatDate, formatINR } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";
import { DATE_FORMATS, ROLE_OPTIONS, applyMapping, guessDateFormat, guessMapping, guessRoles, mappingProblem } from "./mapping";
import { plural } from "./labels";

const PREVIEW_ROWS = 5;

const cellText = (value: string | undefined) => (value ?? "").trim();

// Generic CSV/Excel: the user says which line is the header and what each column
// holds. The preview re-reads the first lines on every change, in the browser.
export default function ColumnMapper({ batch, subtitle, onDiscard, onMapped }: { batch: ImportBatch; subtitle: ReactNode; onDiscard: () => void; onMapped: () => void }) {
  const toast = useToast();
  const table = useMemo(() => batch.raw_preview ?? [], [batch.raw_preview]);
  const guess = useMemo(() => guessMapping(table), [table]);
  const [headerRow, setHeaderRow] = useState(guess.header_row);
  const [columns, setColumns] = useState<ColumnRole[]>(guess.columns);
  const [dateFormat, setDateFormat] = useState<DateFormat>(guess.date_format);
  const [amountSign, setAmountSign] = useState<ColumnMapping["amount_sign"]>(guess.amount_sign);
  const [save, setSave] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const width = Math.max(...table.map((r) => r.length), 1);
  const header = table[headerRow] ?? [];
  const roles = Array.from({ length: width }, (_, i) => columns[i] ?? "ignore");
  const problem = mappingProblem({ columns: roles });
  const preview = useMemo(
    () => (problem ? null : applyMapping(table, { header_row: headerRow, columns: roles, date_format: dateFormat, amount_sign: amountSign })),
    // roles is derived from columns + width
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, headerRow, columns, width, dateFormat, amountSign, problem]
  );
  const usesAmount = roles.includes("amount");
  const body = table.slice(headerRow + 1, headerRow + 1 + PREVIEW_ROWS);

  function chooseHeader(index: number) {
    setHeaderRow(index);
    const next = guessRoles(table[index] ?? []);
    setColumns(next);
    const dateCol = next.indexOf("date");
    if (dateCol !== -1) setDateFormat(guessDateFormat(table.slice(index + 1).map((r) => r[dateCol] ?? "")));
    setError(null);
  }

  async function submit() {
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const result = await submitColumnMapping(batch.id, {
        header_row: headerRow,
        columns: roles,
        date_format: dateFormat,
        amount_sign: amountSign,
        save_as: save ? templateName : null,
      });
      toast(`Columns mapped. ${plural(result.counts.total, "row")} read${save ? `, and “${templateName.trim()}” saved as a template` : ""}.`);
      onMapped();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Map your columns"
        subtitle={subtitle}
        actions={
          <>
            <Button variant="outlined" onClick={onDiscard} disabled={busy}>
              Discard
            </Button>
            <Button variant="contained" onClick={submit} disabled={busy}>
              {busy ? "Reading…" : "Continue"}
            </Button>
          </>
        }
      />
      <Reveal index={0} sx={{ mb: 3 }}>
        <ImportSteps step={3} />
      </Reveal>
      <Reveal index={1} sx={{ mb: 3 }}>
        <Typography fontSize={14} color={COLORS.muted} maxWidth={640}>
          We couldn't recognise this file's layout. Tell us what each column is once, and save it as a template for next time.
        </Typography>
      </Reveal>

      <Stack spacing={3}>
        <Reveal index={2}>
          <Panel title="Columns" subtitle="Pick what each column holds. The first rows below the header are shown.">
            <Stack direction={{ xs: "column", sm: "row" }} gap={2} mb={2.5} flexWrap="wrap" sx={{ "& > *": { minWidth: 0 } }}>
              <TextField select size="small" label="Header row" value={headerRow} onChange={(e) => chooseHeader(Number(e.target.value))} sx={{ minWidth: 150, maxWidth: { xs: "100%", sm: 380 } }}>
                {table.map((cells, i) => (
                  <MenuItem key={i} value={i} sx={{ maxWidth: 420 }}>
                    <Typography component="span" fontSize={14} noWrap>
                      Row {i + 1}
                      <Box component="span" color={COLORS.muted} ml={1}>
                        {cells.filter((c) => c.trim()).slice(0, 3).join(", ") || "(empty)"}
                      </Box>
                    </Typography>
                  </MenuItem>
                ))}
              </TextField>
              <TextField select size="small" label="Date format" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormat)} sx={{ minWidth: 170, maxWidth: "100%" }}>
                {DATE_FORMATS.map((f) => (
                  <MenuItem key={f} value={f} sx={{ fontFamily: FONT_MONO, fontSize: 13.5 }}>
                    {f}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Amount sign"
                value={amountSign}
                onChange={(e) => setAmountSign(e.target.value as ColumnMapping["amount_sign"])}
                disabled={!usesAmount}
                helperText={usesAmount ? undefined : "Only for a single Amount column."}
                sx={{ minWidth: { sm: 220 }, maxWidth: "100%" }}
              >
                <MenuItem value="negative_is_expense">Negative = money spent</MenuItem>
                <MenuItem value="negative_is_income">Negative = money in</MenuItem>
              </TextField>
            </Stack>

            <Box sx={{ overflowX: "auto", mx: { xs: -2.5, md: -3 }, px: { xs: 2.5, md: 3 } }}>
              <Box
                component="table"
                sx={{
                  borderCollapse: "collapse",
                  minWidth: "100%",
                  "& td, & th": { borderBottom: `1px solid ${COLORS.border}`, px: 1.25, py: 1, textAlign: "left", verticalAlign: "top" },
                  "& td:first-of-type, & th:first-of-type": { pl: 0 },
                }}
              >
                <thead>
                  <tr>
                    {roles.map((role, i) => (
                      <Box component="th" key={i} sx={{ minWidth: 150, fontWeight: 500 }}>
                        <Typography fontSize={12} color={COLORS.muted} noWrap mb={0.75} title={cellText(header[i])}>
                          {cellText(header[i]) || `Column ${i + 1}`}
                        </Typography>
                        <TextField
                          select
                          size="small"
                          fullWidth
                          value={role}
                          onChange={(e) => {
                            const next = [...roles];
                            next[i] = e.target.value as ColumnRole;
                            setColumns(next);
                            setError(null);
                          }}
                          slotProps={{ htmlInput: { "aria-label": `What column ${i + 1} holds` } }}
                          sx={{ "& .MuiSelect-select": { fontSize: 13.5, color: role === "ignore" ? COLORS.faint : COLORS.ink } }}
                        >
                          {ROLE_OPTIONS.map((o) => (
                            <MenuItem key={o.role} value={o.role}>
                              {o.label}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((cells, r) => (
                    <tr key={r}>
                      {roles.map((role, i) => (
                        <Box
                          component="td"
                          key={i}
                          sx={{
                            fontFamily: FONT_MONO,
                            fontSize: 12.5,
                            color: role === "ignore" ? COLORS.faint : COLORS.ink,
                            whiteSpace: "nowrap",
                            maxWidth: role === "description" ? 320 : 180,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            transition: transition("color", DURATION.fast),
                          }}
                          title={cellText(cells[i])}
                        >
                          {cellText(cells[i]) || "—"}
                        </Box>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Panel>
        </Reveal>

        <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start" }}>
          <Reveal index={3}>
            <Panel title="Top of the file" subtitle="Click the line that holds the column names. Lines above it are skipped.">
              <Stack sx={{ mx: { xs: -1, md: -1.5 } }}>
                {table.slice(0, Math.max(headerRow + 4, 10)).map((cells, i) => {
                  const active = i === headerRow;
                  return (
                    <Stack
                      key={i}
                      component="button"
                      type="button"
                      direction="row"
                      gap={1.5}
                      onClick={() => chooseHeader(i)}
                      aria-pressed={active}
                      sx={{
                        alignItems: "center",
                        border: "none",
                        borderRadius: "4px",
                        px: { xs: 1, md: 1.5 },
                        py: 0.75,
                        textAlign: "left",
                        cursor: "pointer",
                        fontFamily: FONT_MONO,
                        fontSize: 12,
                        background: active ? COLORS.accentSoft : "transparent",
                        color: i < headerRow ? COLORS.faint : COLORS.ink,
                        transition: transition("background-color", DURATION.instant),
                        "&:hover": { background: active ? COLORS.accentSoft : COLORS.bg },
                        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
                      }}
                    >
                      <Box component="span" sx={{ width: 22, flexShrink: 0, textAlign: "right", color: COLORS.faint }}>
                        {i + 1}
                      </Box>
                      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: active ? 600 : 400 }}>
                        {cells.filter((c) => c.trim()).join(" · ") || " "}
                      </Box>
                      {active && (
                        <Box component="span" sx={{ fontFamily: "inherit", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: COLORS.accent, flexShrink: 0 }}>
                          HEADER
                        </Box>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            </Panel>
          </Reveal>

          <Reveal index={4}>
            <Panel title="Preview" subtitle="How the first rows will be read, live from your choices.">
              {problem && (
                <Stack direction="row" gap={1} alignItems="center" sx={{ color: COLORS.warning, fontSize: 13.5, mb: 1 }}>
                  <WarningAmberRoundedIcon sx={{ fontSize: 18 }} />
                  {problem}
                </Stack>
              )}
              {preview && preview.rows.length === 0 && preview.errors.length === 0 && (
                <Typography fontSize={13.5} color={COLORS.muted}>
                  No transactions below this header row yet. Check the header row.
                </Typography>
              )}
              {preview && (
                <Stack>
                  {preview.rows.slice(0, PREVIEW_ROWS).map((r) => (
                    <Stack key={r.line} direction="row" alignItems="baseline" gap={1.5} sx={{ py: 1, borderBottom: `1px solid ${COLORS.border}`, "&:last-of-type": { borderBottom: "none" } }}>
                      <Typography fontFamily={FONT_MONO} fontSize={12.5} color={COLORS.muted} sx={{ width: 56, flexShrink: 0 }}>
                        {formatDate(r.date)}
                      </Typography>
                      <Typography fontSize={13.5} color={COLORS.ink} noWrap flex={1} minWidth={0} title={r.description}>
                        {r.description}
                      </Typography>
                      <Typography fontFamily={FONT_MONO} fontSize={13.5} fontWeight={600} color={r.type === "income" ? COLORS.accent : COLORS.ink} sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                        {formatINR(r.type === "income" ? r.amount : -r.amount, { sign: true })}
                      </Typography>
                    </Stack>
                  ))}
                  {preview.errors.slice(0, 3).map((e) => (
                    <Stack key={e.line} direction="row" gap={1} alignItems="flex-start" sx={{ py: 1, color: COLORS.warning, fontSize: 13 }}>
                      <WarningAmberRoundedIcon sx={{ fontSize: 17, mt: "1px" }} />
                      <span>
                        Row {e.line + 1}: {e.message} Try another date format.
                      </span>
                    </Stack>
                  ))}
                </Stack>
              )}

              <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${COLORS.border}` }}>
                <FormControlLabel
                  control={<Checkbox checked={save} onChange={(e) => setSave(e.target.checked)} />}
                  label={<Typography fontSize={14}>Save as a template</Typography>}
                />
                {save && (
                  <TextField
                    size="small"
                    label="Template name"
                    placeholder="My bank"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    autoFocus
                    fullWidth
                    helperText="It shows up as a source next time, and skips this step."
                    sx={{ mt: 1 }}
                  />
                )}
              </Box>
              {error && (
                <Box mt={2}>
                  <ErrorNotice message={error} />
                </Box>
              )}
            </Panel>
          </Reveal>
        </Box>
      </Stack>
    </>
  );
}
