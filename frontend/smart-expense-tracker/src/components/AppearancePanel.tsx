import { type ReactNode } from "react";
import { Typography } from "@mui/material";
import { useColorScheme } from "@mui/material/styles";
import ContrastRoundedIcon from "@mui/icons-material/ContrastRounded";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import Panel from "./Panel";
import Segmented from "./Segmented";
import { COLORS } from "../theme";

type Mode = "system" | "light" | "dark";

const label = (Icon: typeof ContrastRoundedIcon, text: string) => (
  <>
    <Icon />
    {text}
  </>
);

const OPTIONS: { value: Mode; label: ReactNode }[] = [
  { value: "system", label: label(ContrastRoundedIcon, "System") },
  { value: "light", label: label(LightModeOutlinedIcon, "Light") },
  { value: "dark", label: label(DarkModeOutlinedIcon, "Dark") },
];

// Light / dark / follow the device. MUI's ThemeProvider stores the choice in
// localStorage (MODE_STORAGE_KEY), so it's per browser, not per account.
export default function AppearancePanel() {
  const { mode, systemMode, setMode } = useColorScheme();
  const current: Mode = mode ?? "system";

  return (
    <Panel title="Appearance" subtitle="Saved on this device." sx={{ maxWidth: 640 }}>
      <Segmented label="Colour theme" value={current} options={OPTIONS} onChange={setMode} fullWidth />
      {current === "system" && systemMode && (
        <Typography fontSize={13} color={COLORS.muted} mt={1.5}>
          Following your device, which is set to {systemMode} right now.
        </Typography>
      )}
    </Panel>
  );
}
