import { Fragment, useMemo, useState } from "react";
import { Box, Button, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import RowMenu from "../RowMenu";
import CategoryDot from "../CategoryDot";
import Badge from "../Badge";
import { tableSx } from "../styles";
import { sumFigures, weightedXirr, type HoldingRow } from "./figures";
import type { AssetClass } from "../../api/types";
import { ASSET_CLASSES, ASSET_TYPES } from "../../lib/categories";
import { formatDate, formatINR, formatPct, formatRupees, formatRupeesSigned } from "../../lib/format";
import { DURATION, transition } from "../../lib/motion";
import { COLORS } from "../../theme";

const units = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 });
const instrumentLabel = new Map(ASSET_TYPES.map((a) => [a.type, a.label]));
const ALL = "all";

const gainColor = (n: number) => (n >= 0 ? COLORS.positive : COLORS.negative);

// "Index · Kuvera · Direct plan · Imported 23 Dec". The date says how fresh the price is.
function details(h: HoldingRow) {
  const updated = `${h.source === "import" ? "Imported" : "Entered"} ${formatDate(h.updated_at)}`;
  return [h.sub_category ?? instrumentLabel.get(h.asset_type), h.platform, h.symbol, h.plan === "direct" && "Direct plan", updated].filter(Boolean).join(" · ");
}

function Xirr({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <Tooltip title="Needs the holding's purchase history. Import a CAS statement to get it.">
        <Box component="span" tabIndex={0} color={COLORS.muted}>
          —
        </Box>
      </Tooltip>
    );
  }
  return (
    <Box component="span" color={gainColor(value)}>
      {formatPct(value, { sign: true })}
    </Box>
  );
}

// Holdings grouped by asset class. Each group header shows its subtotal and can be
// collapsed; platform and asset-class filters narrow the whole table.
export default function HoldingsTable({
  rows,
  classFor,
  onEdit,
  onDelete,
}: {
  rows: HoldingRow[];
  classFor: (id: number) => string | undefined; // tints the holding that was just saved
  onEdit: (row: HoldingRow) => void;
  onDelete: (row: HoldingRow) => void;
}) {
  const [platform, setPlatform] = useState(ALL);
  const [assetClass, setAssetClass] = useState<AssetClass | typeof ALL>(ALL);
  const [collapsed, setCollapsed] = useState<ReadonlySet<AssetClass>>(new Set());

  const platforms = useMemo(() => [...new Set(rows.map((r) => r.platform ?? ""))].filter(Boolean).sort(), [rows]);
  const presentClasses = ASSET_CLASSES.filter((a) => rows.some((r) => r.asset_class === a.type));
  const filtered = rows.filter((r) => (platform === ALL || r.platform === platform) && (assetClass === ALL || r.asset_class === assetClass));
  const groups = ASSET_CLASSES.map((a) => ({ ...a, items: filtered.filter((r) => r.asset_class === a.type) })).filter((g) => g.items.length > 0);
  const filtering = platform !== ALL || assetClass !== ALL;

  const toggle = (type: AssetClass) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  return (
    <>
      <Stack direction="row" gap={1.5} mb={2.5} flexWrap="wrap" alignItems="center">
        <TextField select size="small" label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)} sx={{ minWidth: 170, flex: { xs: 1, sm: "0 0 auto" } }}>
          <MenuItem value={ALL}>All platforms</MenuItem>
          {platforms.map((p) => (
            <MenuItem key={p} value={p}>
              {p}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Asset class"
          value={assetClass}
          onChange={(e) => setAssetClass(e.target.value as AssetClass | typeof ALL)}
          sx={{ minWidth: 170, flex: { xs: 1, sm: "0 0 auto" } }}
        >
          <MenuItem value={ALL}>All asset classes</MenuItem>
          {presentClasses.map((a) => (
            <MenuItem key={a.type} value={a.type}>
              <Stack direction="row" alignItems="center" gap={1.25}>
                <CategoryDot color={a.color} />
                {a.label}
              </Stack>
            </MenuItem>
          ))}
        </TextField>
        {filtering && (
          <Button
            size="small"
            onClick={() => {
              setPlatform(ALL);
              setAssetClass(ALL);
            }}
          >
            Clear filters
          </Button>
        )}
      </Stack>

      {groups.length === 0 ? (
        <Typography fontSize={14} color={COLORS.muted} py={3} textAlign="center">
          No holdings match these filters.
        </Typography>
      ) : (
        <Box sx={{ overflowX: "auto", mx: { xs: -2.5, md: -3 }, mb: { xs: -2.5, md: -3 } }}>
          <Table size="small" sx={tableSx}>
            <TableHead>
              <TableRow>
                <TableCell>Holding</TableCell>
                <TableCell className="num wide">Units</TableCell>
                <TableCell className="num wide">Avg price</TableCell>
                <TableCell className="num wide">Price</TableCell>
                <TableCell className="num">Value</TableCell>
                <TableCell className="num wide">Returns</TableCell>
                <TableCell className="num wide">XIRR</TableCell>
                <TableCell padding="none" />
              </TableRow>
            </TableHead>
            <TableBody>
              {groups.map((g) => {
                const open = !collapsed.has(g.type);
                const sub = sumFigures(g.items);
                const xirr = weightedXirr(g.items);
                return (
                  <Fragment key={g.type}>
                    <TableRow
                      onClick={() => toggle(g.type)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggle(g.type);
                        }
                      }}
                      tabIndex={0}
                      aria-expanded={open}
                      sx={{
                        cursor: "pointer",
                        background: COLORS.bg,
                        "& td": { py: 1.25 },
                        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
                      }}
                    >
                      <TableCell>
                        <Stack direction="row" alignItems="center" gap={1}>
                          <ExpandMoreRoundedIcon
                            sx={{ fontSize: 16, color: COLORS.muted, ml: -0.5, transform: open ? "none" : "rotate(-90deg)", transition: transition("transform", DURATION.move) }}
                          />
                          <CategoryDot color={g.color} size={8} />
                          <Typography fontSize={14} fontWeight={600} color={COLORS.ink}>
                            {g.label}
                          </Typography>
                          <Typography fontSize={13} color={COLORS.muted}>
                            {g.items.length}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell className="wide" />
                      <TableCell className="wide" />
                      <TableCell className="wide" />
                      <TableCell className="num" sx={{ fontWeight: 600, color: COLORS.ink }}>
                        {formatRupees(sub.value)}
                        <Box fontSize={12} fontWeight={400} color={gainColor(sub.gain)} sx={{ display: { md: "none" } }}>
                          {formatPct(sub.gainPct, { sign: true })}
                        </Box>
                      </TableCell>
                      <TableCell className="num wide" sx={{ color: gainColor(sub.gain) }}>
                        <Box fontWeight={600}>{formatRupeesSigned(sub.gain)}</Box>
                        <Box fontSize={12}>{formatPct(sub.gainPct, { sign: true })}</Box>
                      </TableCell>
                      <TableCell className="num wide">{xirr.xirr !== null ? <Xirr value={Math.round(xirr.xirr * 10) / 10} /> : ""}</TableCell>
                      <TableCell padding="none" />
                    </TableRow>
                    {open &&
                      g.items.map((h) => (
                        <TableRow key={h.id} className={classFor(h.id)} hover onClick={() => onEdit(h)} sx={{ cursor: "pointer" }}>
                          <TableCell>
                            <Typography fontWeight={600} fontSize={14} color={COLORS.ink}>
                              {h.name}
                            </Typography>
                            <Stack direction="row" alignItems="center" gap={0.75} mt={0.5} flexWrap="wrap" rowGap={0.5}>
                              <Typography fontSize={13} color={COLORS.muted}>
                                {details(h)}
                              </Typography>
                              {h.plan === "regular" && (
                                <Badge tone="warning" tip="Regular plans pay a distributor commission, usually 0.5–1% a year.">
                                  Regular plan
                                </Badge>
                              )}
                            </Stack>
                          </TableCell>
                          <TableCell className="num wide">{units.format(h.units)}</TableCell>
                          <TableCell className="num wide">{formatINR(h.avg_buy_price)}</TableCell>
                          <TableCell className="num wide">{formatINR(h.current_price)}</TableCell>
                          <TableCell className="num" sx={{ fontWeight: 600, color: COLORS.ink }}>
                            {formatRupees(h.value)}
                            {/* Phones drop the Returns column, so the % rides under the value. */}
                            <Box fontSize={12} fontWeight={400} color={gainColor(h.gain)} sx={{ display: { md: "none" } }}>
                              {formatPct(h.gainPct, { sign: true })}
                            </Box>
                          </TableCell>
                          <TableCell className="num wide" sx={{ color: gainColor(h.gain) }}>
                            <Box fontWeight={600}>{formatRupeesSigned(h.gain)}</Box>
                            <Box fontSize={12}>{formatPct(h.gainPct, { sign: true })}</Box>
                          </TableCell>
                          <TableCell className="num wide">
                            <Xirr value={h.xirr} />
                          </TableCell>
                          <TableCell padding="none" onClick={(e) => e.stopPropagation()}>
                            <RowMenu
                              label={`Actions for ${h.name}`}
                              items={[
                                { label: "Edit", icon: <EditOutlinedIcon />, onClick: () => onEdit(h) },
                                { label: "Delete", icon: <DeleteOutlineRoundedIcon />, onClick: () => onDelete(h), danger: true },
                              ]}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
    </>
  );
}

