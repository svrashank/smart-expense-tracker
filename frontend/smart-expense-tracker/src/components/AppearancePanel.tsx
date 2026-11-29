import { ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useColorScheme } from "@mui/material/styles";
import ContrastRoundedIcon from "@mui/icons-material/ContrastRounded";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import Panel from "./Panel";
import { COLORS } from "../theme";

type Mode = "system" | "light" | "dark";

const OPTIONS: { mode: Mode; label: string; icon: typeof ContrastRoundedIcon }[] = [
  { mode: "system", label: "System", icon: ContrastRoundedIcon },
  { mode: "light", label: "Light", icon: LightModeOutlinedIcon },
  { mode: "dark", label: "Dark", icon: DarkModeOutlinedIcon },
];

// Light / dark / follow the device. MUI's ThemeProvider stores the choice in
// localStorage (MODE_STORAGE_KEY), so it's per browser, not per account.
export default function AppearancePanel() {
  const { mode, systemMode, setMode } = useColorScheme();
  const current: Mode = mode ?? "system";

  return (
    <Panel title="Appearance" subtitle="Saved on this device." sx={{ maxWidth: 640 }}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={current}
        onChange={(_, next: Mode | null) => next && setMode(next)}
        aria-label="Colour theme"
      >
        {OPTIONS.map(({ mode: m, label, icon: Icon }) => (
          <ToggleButton key={m} value={m} sx={{ gap: 1 }}>
            <Icon sx={{ fontSize: 18 }} />
            {label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {current === "system" && systemMode && (
        <Typography fontSize={13} color={COLORS.muted} mt={1.5}>
          Following your device, which is set to {systemMode} right now.
        </Typography>
      )}
    </Panel>
  );
}
