import axios from "axios";
import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Avatar, Box, Drawer, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import SpaceDashboardOutlinedIcon from "@mui/icons-material/SpaceDashboardOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import AccountBalanceOutlinedIcon from "@mui/icons-material/AccountBalanceOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import type { SvgIconComponent } from "@mui/icons-material";
import { getMe, logout } from "../api";
import { useApi } from "../hooks/useApi";
import { useMarker } from "../hooks/useMarker";
import { UserContext, displayName, useUser } from "../context/user";
import { COLORS } from "../theme";
import { DURATION, transition } from "../lib/motion";
import { forgetData } from "../lib/queryClient";
import { PageTransition } from "./motion";
import { SkeletonPage } from "./Skeletons";
import { inOut } from "./styles";

type NavItem = { label: string; path: string; icon: SvgIconComponent };

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", path: "/home", icon: SpaceDashboardOutlinedIcon },
  { label: "Transactions", path: "/transactions", icon: ReceiptLongOutlinedIcon },
  { label: "Budgets", path: "/budgets", icon: DonutLargeOutlinedIcon },
  { label: "Goals", path: "/goals", icon: FlagOutlinedIcon },
  { label: "Investments", path: "/investments", icon: ShowChartOutlinedIcon },
  { label: "Accounts", path: "/accounts", icon: AccountBalanceOutlinedIcon },
  { label: "Insights", path: "/insights", icon: InsightsOutlinedIcon },
];

const BOTTOM_ITEMS: NavItem[] = [
  { label: "Import", path: "/import", icon: FileUploadOutlinedIcon },
  { label: "Settings", path: "/settings", icon: SettingsOutlinedIcon },
];

const SIDEBAR_WIDTH = 224;

function NavLink({
  label,
  icon: Icon,
  active,
  onClick,
  buttonRef,
}: {
  label: string;
  icon: SvgIconComponent;
  active?: boolean;
  onClick: () => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <Box
      component="button"
      ref={buttonRef}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        width: "100%",
        minHeight: 40,
        pl: 1.75,
        pr: 1.5,
        py: 1,
        border: "none",
        background: "none",
        textAlign: "left",
        cursor: "pointer",
        color: active ? COLORS.ink : COLORS.muted,
        fontWeight: active ? 600 : 500,
        transition: transition("color"),
        "&:hover": { color: COLORS.ink },
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
      }}
    >
      <Icon sx={{ fontSize: 20 }} />
      <Typography fontSize={14} fontWeight="inherit" color="inherit">
        {label}
      </Typography>
    </Box>
  );
}

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activePath = [...NAV_ITEMS, ...BOTTOM_ITEMS].find((i) => pathname.startsWith(i.path))?.path ?? null;
  const { container, box, register } = useMarker(activePath);

  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  async function handleLogout() {
    await logout();
    forgetData();
    navigate("/login");
  }

  const link = ({ label, path, icon }: NavItem) => (
    <NavLink key={path} label={label} icon={icon} active={activePath === path} onClick={() => go(path)} buttonRef={register(path)} />
  );

  return (
    <Box ref={container} sx={{ position: "relative", display: "flex", flexDirection: "column", height: "100%", py: 3.5, px: 2.5 }}>
      <Typography fontWeight={600} fontSize={20} color={COLORS.ink} letterSpacing="-0.01em" px={0.5} mb={5}>
        Centsible
      </Typography>

      {/* One marker for the whole nav. It slides to the page you open, from the top list
          to the bottom group too, and covers the middle 60% of the item. */}
      {box && (
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 2,
            height: box.height * 0.6,
            background: COLORS.accent,
            transform: `translate(${box.left}px, ${box.top + box.height * 0.2}px)`,
            transition: transition("transform", DURATION.move),
            pointerEvents: "none",
          }}
        />
      )}

      <Stack spacing={0.5} flex={1} component="nav" aria-label="Main">
        {NAV_ITEMS.map(link)}
      </Stack>

      <Stack spacing={0.5}>
        {BOTTOM_ITEMS.map(link)}
        <NavLink label="Log out" icon={LogoutOutlinedIcon} onClick={handleLogout} />
      </Stack>
    </Box>
  );
}

// Layout route for every signed-in page. Loads the current user once and shares
// it through UserContext. A 401 means the session cookie is missing or expired, so
// the user goes to /login and comes back here after signing in. Other failures
// (server down, network) don't redirect: the pages show their own errors.
export default function DashboardLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const me = useApi(getMe, []);
  const signedOut = axios.isAxiosError(me.cause) && me.cause.response?.status === 401;

  useEffect(() => {
    if (signedOut) navigate("/login", { replace: true, state: { from: pathname + search } });
  }, [signedOut, navigate, pathname, search]);

  // A new page starts at the top (query-string changes, like tabs, keep the scroll).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <UserContext.Provider value={me.data ?? null}>
      <Box sx={{ display: "flex", minHeight: "100vh", background: COLORS.bg }}>
        {/* ---------------- SIDEBAR (md+) ---------------- */}
        <Box
          sx={{
            width: SIDEBAR_WIDTH,
            flexShrink: 0,
            borderRight: `1px solid ${COLORS.border}`,
            background: COLORS.bg,
            display: { xs: "none", md: "block" },
            position: "fixed",
            top: 0,
            bottom: 0,
            left: 0,
          }}
        >
          <NavContent />
        </Box>

        {/* ---------------- TOP BAR + DRAWER (mobile) ---------------- */}
        <Box
          sx={{
            display: { xs: "flex", md: "none" },
            alignItems: "center",
            gap: 1,
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            height: 56,
            px: 1,
            zIndex: 10,
            background: COLORS.bg,
            borderBottom: `1px solid ${COLORS.border}`,
          }}
        >
          <IconButton aria-label="Open menu" onClick={() => setDrawerOpen(true)} sx={{ color: COLORS.ink }}>
            <MenuRoundedIcon />
          </IconButton>
          <Typography fontWeight={600} fontSize={20} color={COLORS.ink}>
            Centsible
          </Typography>
        </Box>
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          transitionDuration={inOut}
          sx={{ display: { md: "none" } }}
          slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH + 16, background: COLORS.bg } } }}
        >
          <NavContent onNavigate={() => setDrawerOpen(false)} />
        </Drawer>

        {/* ---------------- CONTENT ---------------- */}
        <Box component="main" sx={{ flex: 1, ml: { xs: 0, md: `${SIDEBAR_WIDTH}px` }, mt: { xs: "56px", md: 0 }, minWidth: 0 }}>
          <Box sx={{ px: { xs: 2, md: 5 }, py: { xs: 3, md: 5 }, maxWidth: 1280, mx: "auto" }}>
            <PageTransition fallback={<SkeletonPage />}>
              <Outlet />
            </PageTransition>
          </Box>
        </Box>
      </Box>
    </UserContext.Provider>
  );
}

export function ProfileAvatar() {
  const navigate = useNavigate();
  const user = useUser();
  const name = displayName(user);
  return (
    <Tooltip title="Profile & settings">
      <Avatar
        component="button"
        aria-label="Profile and settings"
        onClick={() => navigate("/settings")}
        sx={{
          width: 38,
          height: 38,
          border: "none",
          cursor: "pointer",
          bgcolor: COLORS.ink,
          color: COLORS.bg,
          fontWeight: 600,
          fontSize: 16,
          transition: transition("opacity"),
          "&:hover": { opacity: 0.85 },
        }}
      >
        {name ? name.charAt(0).toUpperCase() : ""}
      </Avatar>
    </Tooltip>
  );
}
