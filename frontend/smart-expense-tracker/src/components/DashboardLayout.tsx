import axios from "axios";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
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
import type { User } from "../api/types";
import { useApi } from "../hooks/useApi";
import { UserContext, displayName, useUser } from "../context/user";
import { COLORS, FONT_SERIF } from "../theme";
import { DURATION, transition } from "../lib/motion";
import { PageTransition } from "./motion";
import { SkeletonPage } from "./Skeletons";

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
  danger,
  onClick,
  buttonRef,
}: {
  label: string;
  icon: SvgIconComponent;
  active?: boolean;
  danger?: boolean;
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
        fontFamily: "inherit",
        textAlign: "left",
        cursor: "pointer",
        color: danger ? COLORS.negative : active ? COLORS.ink : COLORS.muted,
        fontWeight: active ? 600 : 500,
        transition: transition("color, opacity", DURATION.instant),
        "&:hover": danger ? { opacity: 0.75 } : { color: COLORS.ink },
        "&:focus-visible": { outline: `2px solid ${COLORS.accent}`, outlineOffset: -2 },
      }}
    >
      <Icon sx={{ fontSize: 19 }} />
      <Typography fontSize={14} fontWeight="inherit" color="inherit">
        {label}
      </Typography>
    </Box>
  );
}

// One accent bar for the whole nav that slides to the active item, instead of
// each item drawing its own (DESIGN.md §2 rule 6). It's measured against the nav
// box, so it also travels between the top list and the bottom group. It mounts
// already in place, so only moves between items animate.
function useActiveBar(activePath: string | null) {
  const navRef = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLElement>());
  const [bar, setBar] = useState<{ top: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = activePath ? items.current.get(activePath) : undefined;
      if (!el) return setBar(null);
      // The bar covers the middle 60% of the item, like the old per-item marker.
      const height = el.offsetHeight * 0.6;
      const top = el.getBoundingClientRect().top - nav.getBoundingClientRect().top + el.offsetHeight * 0.2;
      setBar((prev) => (prev && prev.top === top && prev.height === height ? prev : { top, height }));
    };
    measure();
    // The bottom group sits at the foot of the sidebar, so it moves when the window does.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activePath]);

  const register = (path: string) => (el: HTMLElement | null) => {
    if (el) items.current.set(path, el);
    else items.current.delete(path);
  };
  return { navRef, bar, register };
}

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activePath = [...NAV_ITEMS, ...BOTTOM_ITEMS].find((i) => pathname.startsWith(i.path))?.path ?? null;
  const { navRef, bar, register } = useActiveBar(activePath);

  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  const link = ({ label, path, icon }: NavItem) => (
    <NavLink key={path} label={label} icon={icon} active={activePath === path} onClick={() => go(path)} buttonRef={register(path)} />
  );

  return (
    <Box ref={navRef} sx={{ position: "relative", display: "flex", flexDirection: "column", height: "100%", py: 3.5, px: 2.5 }}>
      <Typography fontFamily={FONT_SERIF} fontWeight={600} fontSize={21} color={COLORS.ink} letterSpacing="-0.01em" px={0.5} mb={5}>
        Centsible
      </Typography>

      {bar && (
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            left: 20, // the nav's px: 2.5, so it sits on the items' left edge
            top: 0,
            width: 2,
            height: bar.height,
            background: COLORS.accent,
            transform: `translateY(${bar.top}px)`,
            transition: transition("transform, height", DURATION.base),
            pointerEvents: "none",
          }}
        />
      )}

      <Stack spacing={0.5} flex={1} component="nav" aria-label="Main">
        {NAV_ITEMS.map(link)}
      </Stack>

      <Stack spacing={0.5}>
        {BOTTOM_ITEMS.map(link)}
        <NavLink label="Log out" icon={LogoutOutlinedIcon} danger onClick={handleLogout} />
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
  const me = useApi(
    () =>
      getMe().catch((error) => {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          navigate("/login", { replace: true, state: { from: pathname + search } });
        }
        throw error;
      }),
    []
  );
  const [updatedUser, setUpdatedUser] = useState<User | null>(null);
  const user = updatedUser ?? me.data ?? null;

  // A new page starts at the top (query-string changes, like tabs, keep the scroll).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <UserContext.Provider value={{ user, setUser: setUpdatedUser }}>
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
          <Typography fontFamily={FONT_SERIF} fontWeight={600} fontSize={19} color={COLORS.ink}>
            Centsible
          </Typography>
        </Box>
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          transitionDuration={{ enter: DURATION.base, exit: DURATION.fast }}
          sx={{ display: { md: "none" } }}
          slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH + 16, background: COLORS.bg } } }}
        >
          <NavContent onNavigate={() => setDrawerOpen(false)} />
        </Drawer>

        {/* ---------------- CONTENT ---------------- */}
        <Box component="main" sx={{ flex: 1, ml: { xs: 0, md: `${SIDEBAR_WIDTH}px` }, mt: { xs: "56px", md: 0 }, minWidth: 0 }}>
          <Box sx={{ px: { xs: 2, md: 5 }, py: { xs: 3, md: 5 }, maxWidth: 1280, mx: "auto" }}>
            <PageTransition>
              {/* Pages are lazy-loaded (App.tsx); this shows while a page's code arrives. */}
              <Suspense fallback={<SkeletonPage />}>
                <Outlet />
              </Suspense>
            </PageTransition>
          </Box>
        </Box>
      </Box>
    </UserContext.Provider>
  );
}

export function ProfileAvatar() {
  const navigate = useNavigate();
  const { user } = useUser();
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
          fontFamily: FONT_SERIF,
          fontWeight: 600,
          fontSize: 15,
          transition: transition("opacity", DURATION.instant),
          "&:hover": { opacity: 0.85 },
        }}
      >
        {name ? name.charAt(0).toUpperCase() : ""}
      </Avatar>
    </Tooltip>
  );
}
