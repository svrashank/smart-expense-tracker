import { memo, useState, type KeyboardEvent } from "react";
import { Box, Button, Checkbox, Collapse, InputBase, Stack, Tooltip, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CategoryDot from "../CategoryDot";
import { TransitionGroup } from "../motion";
import Badge from "./Badge";
import type { Category, ImportRow, Transaction } from "../../api/types";
import { formatDate, formatINR, formatRupees } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS, FONT_MONO } from "../../theme";
import { reasonLabel } from "./labels";

const COLUMNS = { xs: "34px minmax(0, 1fr) auto", md: "40px 64px minmax(0, 1fr) minmax(170px, 216px) 112px 68px" };
const wide = { display: { xs: "none", md: "block" } };

export interface RowCallbacks {
  onToggle: (id: number) => void;
  onPickCategory: (anchor: HTMLElement, row: ImportRow) => void;
  onRename: (row: ImportRow, name: string) => void;
  onInclude: (row: ImportRow, include: boolean) => void;
}

function duplicateTip(match: Transaction | undefined) {
  if (!match) return "Matches a transaction already in Centsible, so it's skipped and isn't counted twice.";
  return `Same amount and date as ${match.description} (${formatINR(match.amount)}) on ${formatDate(match.date)}, already in your transactions. Skipped so it isn't counted twice.`;
}

function CategoryControl({ row, category, color, onPick }: { row: ImportRow; category: Category | undefined; color: string | undefined; onPick: RowCallbacks["onPickCategory"] }) {
  if (!row.include && !category) {
    return (
      <Typography fontSize={13} color={COLORS.faint}>
        — Skipped
      </Typography>
    );
  }
  const needs = !category;
  const label = reasonLabel(row);
  return (
    <Box minWidth={0} maxWidth="100%">
      <Box
        component="button"
        type="button"
        aria-haspopup="menu"
        aria-label={`Category for ${row.description}: ${category?.name ?? "none yet"}. Change`}
        onClick={(e) => onPick(e.currentTarget, row)}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          maxWidth: "100%",
          minHeight: 26,
          px: 0.75,
          ml: -0.75,
          border: "none",
          borderRadius: "4px",
          fontFamily: "inherit",
          cursor: "pointer",
          background: needs ? COLORS.warningSoft : "transparent",
          color: needs ? COLORS.warning : COLORS.ink,
          fontSize: needs ? 12.5 : 13.5,
          fontWeight: needs ? 600 : 500,
          transition: transition("background-color", DURATION.instant),
          "&:hover": { background: needs ? COLORS.warningSoft : COLORS.bg, filter: needs ? "brightness(0.97)" : "none" },
          "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 1 },
        }}
      >
        {category && <CategoryDot color={color} />}
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {category?.name ?? "Needs a category"}
        </Box>
        <ExpandMoreRoundedIcon sx={{ fontSize: 16, color: needs ? COLORS.warning : COLORS.faint, flexShrink: 0 }} />
      </Box>
      {label && (
        <Tooltip title={row.reason ?? ""} placement="bottom-start" enterTouchDelay={0}>
          <Typography fontSize={11.5} color={COLORS.muted} mt={0.25} noWrap tabIndex={0} sx={{ width: "fit-content", maxWidth: "100%", cursor: "help", "&:focus-visible": { outline: `2px solid ${COLORS.accent}` } }}>
            {label}
          </Typography>
        </Tooltip>
      )}
    </Box>
  );
}

function Name({ row, onRename }: { row: ImportRow; onRename: RowCallbacks["onRename"] }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(row.description);

  function save() {
    setEditing(false);
    const name = draft.trim();
    if (name && name !== row.description) onRename(row, name);
    else setDraft(row.description);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter") save();
    if (e.key === "Escape") {
      setDraft(row.description);
      setEditing(false);
    }
  }

  if (editing) {
    return (
      <InputBase
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={onKey}
        onFocus={(e) => e.target.select()}
        inputProps={{ "aria-label": "Description", maxLength: 80 }}
        sx={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 600, color: COLORS.ink, borderBottom: `1.5px solid ${COLORS.accent}`, "& input": { p: "1px 0" } }}
      />
    );
  }
  return (
    <Box
      component="button"
      type="button"
      onClick={() => {
        setDraft(row.description);
        setEditing(true);
      }}
      aria-label={`Rename ${row.description}`}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        minWidth: 0,
        p: 0,
        border: "none",
        background: "none",
        fontFamily: "inherit",
        fontSize: 14.5,
        fontWeight: 600,
        color: COLORS.ink,
        cursor: "text",
        textAlign: "left",
        "& .edit": { opacity: 0, transition: transition("opacity", DURATION.instant) },
        "&:hover .edit, &:focus-visible .edit": { opacity: 1 },
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2, borderRadius: "2px" },
      }}
    >
      <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {row.description}
      </Box>
      <EditOutlinedIcon className="edit" sx={{ fontSize: 14, color: COLORS.faint, flexShrink: 0 }} />
    </Box>
  );
}

const ReviewRow = memo(function ReviewRow({
  row,
  selected,
  category,
  color,
  match,
  yearHint,
  callbacks,
}: {
  row: ImportRow;
  selected: boolean;
  category: Category | undefined;
  color: string | undefined;
  match: Transaction | undefined;
  yearHint: boolean;
  callbacks: RowCallbacks;
}) {
  const income = row.type === "income";
  const dim = { opacity: row.include ? 1 : 0.55, transition: transition("opacity", DURATION.fast) };
  const duplicate = row.flags.includes("duplicate");
  const transfer = row.flags.includes("transfer");
  const sub = row.time ?? (yearHint ? row.date.slice(0, 4) : null);
  const toggleInclude = (
    <Button
      size="small"
      className={row.include ? "row-skip" : undefined}
      onClick={() => callbacks.onInclude(row, !row.include)}
      aria-label={`${row.include ? "Skip" : "Include"} ${row.description}`}
      sx={{ minWidth: 0, px: 1, py: 0.25, fontSize: 13, color: row.include ? COLORS.muted : COLORS.accent, "&:hover": { background: COLORS.bg, color: row.include ? COLORS.ink : COLORS.accent } }}
    >
      {row.include ? "Skip" : "Include"}
    </Button>
  );

  return (
    <Box
      role="row"
      data-row={row.id}
      aria-selected={selected}
      sx={{
        display: "grid",
        gridTemplateColumns: COLUMNS,
        columnGap: { xs: 1, md: 2 },
        alignItems: "center",
        pl: { xs: 1.25, md: 2.25 },
        pr: { xs: 1.5, md: 2 },
        py: 1.25,
        minHeight: 64,
        borderBottom: `1px solid ${COLORS.border}`,
        background: selected ? COLORS.accentSoft : "transparent",
        transition: transition("background-color", DURATION.instant),
        "&:hover": { background: selected ? COLORS.accentSoft : COLORS.bg },
        "& .row-skip": { opacity: { md: 0 }, transition: transition("opacity", DURATION.instant) },
        "&:hover .row-skip, &:focus-within .row-skip": { opacity: 1 },
        "@media (hover: none)": { "& .row-skip": { opacity: 1 } },
      }}
    >
      <Box role="cell">
        <Checkbox
          size="small"
          checked={selected}
          onChange={() => callbacks.onToggle(row.id)}
          slotProps={{ input: { "aria-label": `Select ${row.description}, ${formatDate(row.date)}` } }}
          sx={{ p: 0.75, color: COLORS.faint }}
        />
      </Box>

      <Box role="cell" sx={{ ...wide, ...dim }}>
        <Typography fontFamily={FONT_MONO} fontSize={12.5} color={COLORS.muted} noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
          {formatDate(row.date)}
        </Typography>
        {sub && (
          <Typography fontFamily={FONT_MONO} fontSize={11} color={COLORS.faint}>
            {sub}
          </Typography>
        )}
      </Box>

      <Box role="cell" minWidth={0}>
        <Stack direction="row" alignItems="center" gap={1} minWidth={0} sx={dim}>
          <Name row={row} onRename={callbacks.onRename} />
          {duplicate && (
            <Badge tone="warning" tip={duplicateTip(match)}>
              Duplicate
            </Badge>
          )}
          {transfer && (
            <Badge tone="neutral" tip={`${row.reason ?? "Looks like money moving between your own accounts."} Transfers aren't spending, so they're skipped.`}>
              Transfer
            </Badge>
          )}
        </Stack>
        <Tooltip title={row.raw_description} placement="bottom-start" enterDelay={400} slotProps={{ tooltip: { sx: { fontFamily: FONT_MONO, fontSize: 11.5, maxWidth: 520 } } }}>
          <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.faint} noWrap mt={0.25} sx={dim}>
            {row.raw_description}
          </Typography>
        </Tooltip>
        {/* Phones: the category and date ride under the description. */}
        <Box mt={0.75} sx={{ display: { xs: "block", md: "none" }, ...dim }}>
          <CategoryControl row={row} category={category} color={color} onPick={callbacks.onPickCategory} />
        </Box>
      </Box>

      <Box role="cell" sx={{ ...wide, ...dim }} minWidth={0}>
        <CategoryControl row={row} category={category} color={color} onPick={callbacks.onPickCategory} />
      </Box>

      <Box role="cell" textAlign="right" sx={{ alignSelf: { xs: "start", md: "center" } }}>
        <Box sx={dim}>
          <Typography fontFamily={FONT_MONO} fontSize={14} fontWeight={600} color={income ? COLORS.accent : COLORS.ink} noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
            {formatINR(income ? row.amount : -row.amount, { sign: true })}
          </Typography>
          <Typography fontFamily={FONT_MONO} fontSize={11.5} color={COLORS.faint} noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
            <Box component="span" sx={{ display: { md: "none" } }}>
              {formatDate(row.date, { year: yearHint })}
            </Box>
            {row.balance !== null && (
              <Box component="span" sx={wide} title="Balance after this row, from the statement">
                bal {formatRupees(row.balance)}
              </Box>
            )}
          </Typography>
        </Box>
        <Box sx={{ display: { md: "none" }, mt: 0.5, mr: -1 }}>{toggleInclude}</Box>
      </Box>

      <Box role="cell" textAlign="right" sx={wide}>
        {toggleInclude}
      </Box>
    </Box>
  );
});

export default function ReviewRows({
  rows,
  groupKey,
  selected,
  allState,
  onToggleAll,
  categories,
  colors,
  matches,
  endYear,
  callbacks,
}: {
  rows: ImportRow[];
  groupKey: string;
  selected: Set<number>;
  allState: "all" | "some" | "none";
  onToggleAll: () => void;
  categories: Map<number, Category>;
  colors: Map<number, string>;
  matches: Map<number, Transaction>;
  endYear: string;
  callbacks: RowCallbacks;
}) {
  return (
    <Box role="table" aria-label="Rows read from the statement" aria-rowcount={rows.length} sx={{ mx: { xs: -2.5, md: -3 } }}>
      <Box
        role="row"
        sx={{
          display: "grid",
          gridTemplateColumns: COLUMNS,
          columnGap: { xs: 1, md: 2 },
          alignItems: "center",
          pl: { xs: 1.25, md: 2.25 },
          pr: { xs: 1.5, md: 2 },
          py: 0.25,
          borderBottom: `1px solid ${COLORS.border}`,
          color: COLORS.muted,
          fontSize: 12.5,
          fontWeight: 500,
        }}
      >
        <Box role="columnheader">
          <Checkbox
            size="small"
            checked={allState === "all"}
            indeterminate={allState === "some"}
            onChange={onToggleAll}
            disabled={rows.length === 0}
            slotProps={{ input: { "aria-label": "Select every row in this view" } }}
            sx={{ p: 0.75, color: COLORS.faint }}
          />
        </Box>
        <Box role="columnheader" sx={wide}>
          Date
        </Box>
        <Box role="columnheader">
          <Box component="span" sx={wide}>
            Description
          </Box>
          <Box component="span" sx={{ display: { md: "none" } }}>
            Transaction
          </Box>
        </Box>
        <Box role="columnheader" sx={wide}>
          Category
        </Box>
        <Box role="columnheader" textAlign="right">
          Amount
        </Box>
        <Box sx={wide} />
      </Box>
      {/* Keyed on the filter: switching filters swaps the list without animating
          every row; rows leaving or joining the current view collapse in and out. */}
      <TransitionGroup key={groupKey} component={null}>
        {rows.map((row) => (
          <Collapse key={row.id}>
            <ReviewRow
              row={row}
              selected={selected.has(row.id)}
              category={row.category_id !== null ? categories.get(row.category_id) : undefined}
              color={row.category_id !== null ? colors.get(row.category_id) : undefined}
              match={row.duplicate_of !== null ? matches.get(row.duplicate_of) : undefined}
              yearHint={row.date.slice(0, 4) !== endYear}
              callbacks={callbacks}
            />
          </Collapse>
        ))}
      </TransitionGroup>
    </Box>
  );
}
