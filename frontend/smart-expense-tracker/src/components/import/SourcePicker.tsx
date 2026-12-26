import { useNavigate } from "react-router-dom";
import { Box, Chip, Skeleton, Stack, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import Panel from "../Panel";
import { rowHoverSx } from "../styles";
import SourceTile, { SourceMonogram } from "./SourceTile";
import type { Account, ImportSource } from "../../api/types";
import { COLORS } from "../../theme";
import { SOURCE_GROUPS, type WaitingImport } from "./labels";

const tileGrid = { display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } };

function PrivacyNote() {
  return (
    <Stack direction="row" gap={1.25} alignItems="flex-start">
      <LockOutlinedIcon aria-hidden sx={{ fontSize: 18, color: COLORS.muted, mt: "1.5px" }} />
      <Typography fontSize={14} color={COLORS.muted} maxWidth={720}>
        <Box component="span" fontWeight={600} color={COLORS.ink}>
          Your files stay with you.
        </Box>{" "}
        Statements are read on your own server and deleted right after. Nothing is sent to banks, apps or AI services.
      </Typography>
    </Stack>
  );
}

function WaitingList({ items }: { items: WaitingImport[] }) {
  const navigate = useNavigate();
  return (
    <Panel title={items.length === 1 ? "1 import is waiting for you" : `${items.length} imports are waiting for you`} subtitle="Nothing is saved until you finish reviewing.">
      <Stack>
        {items.map((item) => (
          <Stack
            key={item.key}
            component="button"
            type="button"
            direction="row"
            alignItems="center"
            gap={1.5}
            onClick={() => navigate(item.to)}
            sx={{
              px: 0,
              py: 1.5,
              border: "none",
              borderTop: `1px solid ${COLORS.border}`,
              background: "none",
              textAlign: "left",
              ...rowHoverSx,
            }}
          >
            <SourceMonogram source={item.source} size={36} icon={item.investment ? "chart" : undefined} />
            <Box flex={1} minWidth={0}>
              <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                {item.title}
              </Typography>
              <Typography fontSize={13} color={COLORS.muted} noWrap>
                {item.detail}
              </Typography>
            </Box>
            <Typography fontSize={13} fontWeight={600} color={COLORS.accent} whiteSpace="nowrap">
              Continue
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Panel>
  );
}

export function SourcePickerSkeleton() {
  return (
    <Stack spacing={3}>
      {[5, 3, 3].map((tiles, group) => (
        <Box key={group}>
          <Skeleton variant="rounded" width={120} height={16} sx={{ mb: 1.75 }} />
          <Box sx={tileGrid}>
            {Array.from({ length: tiles }, (_, i) => (
              <Skeleton key={i} variant="rounded" height={76} sx={{ borderRadius: "6px" }} />
            ))}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

// Step 1: where is the file from? Someone who came from Investments (?kind=investment)
// sees the investment statements first.
export default function SourcePicker({
  sources,
  onPick,
  investmentsFirst,
  account,
  onClearAccount,
  waiting,
}: {
  sources: ImportSource[];
  onPick: (source: ImportSource) => void;
  investmentsFirst: boolean;
  account: Account | null;
  onClearAccount: () => void;
  waiting: WaitingImport[];
}) {
  const groups = investmentsFirst ? [...SOURCE_GROUPS].sort((a, b) => Number(b.kind === "investment") - Number(a.kind === "investment")) : SOURCE_GROUPS;

  return (
    <Stack spacing={3}>
      <PrivacyNote />
      {waiting.length > 0 && <WaitingList items={waiting} />}
      {account && (
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Typography fontSize={14} color={COLORS.muted}>
            Importing into
          </Typography>
          <Chip label={account.name} size="small" onDelete={onClearAccount} sx={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, color: COLORS.ink }} />
          <Typography fontSize={14} color={COLORS.muted}>
            Pick where the file comes from.
          </Typography>
        </Stack>
      )}
      {groups.map((group) => {
        const items = sources.filter((s) => s.kind === group.kind);
        if (items.length === 0) return null;
        return (
          <Box key={group.kind} component="section" aria-labelledby={`group-${group.id}`}>
            <Typography id={`group-${group.id}`} component="h2" fontSize={16} fontWeight={600} color={COLORS.ink} mb={1.25}>
              {group.label}
            </Typography>
            <Box sx={tileGrid}>
              {items.map((s) => (
                <SourceTile key={s.id} source={s} onClick={() => onPick(s)} />
              ))}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}
