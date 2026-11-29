import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Chip, Skeleton, Stack, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import Panel from "../Panel";
import { ErrorNotice } from "../LoadState";
import { Reveal } from "../motion";
import SourceTile, { SourceMonogram } from "./SourceTile";
import type { Account, ImportSource } from "../../api/types";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { rowHoverSx } from "../styles";
import { COLORS } from "../../theme";
import { SOURCE_GROUPS, type WaitingImport } from "./labels";

const tileGrid = { display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } };

function GroupLabel({ children, id }: { children: string; id: string }) {
  return (
    <Typography id={id} component="h3" fontSize={11.5} fontWeight={600} letterSpacing="0.08em" textTransform="uppercase" color={COLORS.muted} mb={1.25}>
      {children}
    </Typography>
  );
}

export function PrivacyNote() {
  return (
    <Stack direction="row" gap={1.75} alignItems="flex-start" sx={{ border: `1px solid ${COLORS.border}`, background: COLORS.surface, borderRadius: "6px", px: { xs: 2, md: 2.5 }, py: 2 }}>
      <Box sx={{ width: 32, height: 32, flexShrink: 0, borderRadius: "50%", background: COLORS.accentSoft, color: COLORS.accent, display: "grid", placeItems: "center" }}>
        <LockOutlinedIcon sx={{ fontSize: 17 }} />
      </Box>
      <Box>
        <Typography fontSize={14.5} fontWeight={600} color={COLORS.ink}>
          Your files stay with you
        </Typography>
        <Typography fontSize={13.5} color={COLORS.muted} mt={0.25} lineHeight={1.5}>
          Statements are read on your own server and deleted right after. Nothing is sent to banks, apps or AI services.
        </Typography>
      </Box>
    </Stack>
  );
}

function WaitingList({ items }: { items: WaitingImport[] }) {
  const navigate = useNavigate();
  if (items.length === 0) return null;
  return (
    <Panel title={items.length === 1 ? "1 import is waiting for you" : `${items.length} imports are waiting for you`} subtitle="Nothing is saved until you finish reviewing.">
      <Stack sx={{ mx: { xs: -2.5, md: -3 }, mb: { xs: -2.5, md: -3 }, mt: -1 }}>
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
              px: { xs: 2.5, md: 3 },
              py: 1.5,
              border: "none",
              borderTop: `1px solid ${COLORS.border}`,
              background: "none",
              textAlign: "left",
              fontFamily: "inherit",
              ...rowHoverSx,
            }}
          >
            <SourceMonogram source={item.source} size={32} icon={item.investment ? "chart" : undefined} />
            <Box flex={1} minWidth={0}>
              <Typography fontSize={14} fontWeight={600} color={COLORS.ink} noWrap>
                {item.title}
              </Typography>
              <Typography fontSize={12.5} color={COLORS.muted} noWrap>
                {item.detail}
              </Typography>
            </Box>
            <Typography fontSize={13} fontWeight={600} color={COLORS.accent} sx={{ display: { xs: "none", sm: "block" }, whiteSpace: "nowrap" }}>
              Continue review
            </Typography>
            <ArrowForwardRoundedIcon sx={{ fontSize: 17, color: COLORS.accent }} />
          </Stack>
        ))}
      </Stack>
    </Panel>
  );
}

export default function SourcePicker({
  sources,
  error,
  onRetry,
  onPick,
  highlightInvestments,
  account,
  onClearAccount,
  waiting,
}: {
  sources: ImportSource[] | undefined;
  error: string | null;
  onRetry: () => void;
  onPick: (source: ImportSource) => void;
  highlightInvestments: boolean;
  account: Account | null;
  onClearAccount: () => void;
  waiting: WaitingImport[];
}) {
  const reduced = useReducedMotion();
  const investmentsRef = useRef<HTMLDivElement>(null);
  const [glow, setGlow] = useState(highlightInvestments);

  // ?kind=investment: bring the Investments group into view and light it up once.
  useEffect(() => {
    if (!highlightInvestments || !sources) return;
    // Wait a beat for the lists above to load, so the target doesn't move mid-scroll.
    const scroll = setTimeout(() => investmentsRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }), 400);
    setGlow(true);
    const timer = setTimeout(() => setGlow(false), 2200);
    return () => {
      clearTimeout(scroll);
      clearTimeout(timer);
    };
  }, [highlightInvestments, sources, reduced]);

  if (error) return <ErrorNotice message={error} onRetry={onRetry} />;

  return (
    <Stack spacing={3}>
      <Reveal index={1}>
        <PrivacyNote />
      </Reveal>
      {waiting.length > 0 && (
        <Reveal index={2}>
          <WaitingList items={waiting} />
        </Reveal>
      )}
      {account && (
        <Reveal index={2}>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Typography fontSize={13.5} color={COLORS.muted}>
              Importing into
            </Typography>
            <Chip label={account.name} size="small" onDelete={onClearAccount} sx={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, color: COLORS.ink }} />
            <Typography fontSize={13.5} color={COLORS.muted}>
              Pick where the file comes from.
            </Typography>
          </Stack>
        </Reveal>
      )}
      {!sources
        ? [0, 1, 2].map((g) => (
            <Box key={g}>
              <Skeleton variant="rounded" width={110} height={11} sx={{ mb: 1.75 }} />
              <Box sx={tileGrid}>
                {Array.from({ length: g === 0 ? 5 : 3 }, (_, i) => (
                  <Skeleton key={i} variant="rounded" height={76} sx={{ borderRadius: "6px" }} />
                ))}
              </Box>
            </Box>
          ))
        : SOURCE_GROUPS.map((group, gi) => {
            const items = sources.filter((s) => s.kind === group.kind || (group.kind === "generic" && s.owner === "user" && s.kind === "generic"));
            if (items.length === 0) return null;
            const isInvestments = group.kind === "investment";
            return (
              <Reveal key={group.kind} index={gi + 2}>
                <Box ref={isInvestments ? investmentsRef : undefined} component="section" aria-labelledby={`group-${group.id}`} sx={{ scrollMarginTop: 80 }}>
                  <GroupLabel id={`group-${group.id}`}>{group.label}</GroupLabel>
                  <Box sx={tileGrid}>
                    {items.map((s) => (
                      <SourceTile key={s.id} source={s} highlighted={isInvestments && glow} onClick={() => onPick(s)} />
                    ))}
                  </Box>
                </Box>
              </Reveal>
            );
          })}
    </Stack>
  );
}
