import { Tab, Tabs } from "@mui/material";
import { transition } from "../lib/motion";
import { COLORS } from "../theme";

// The tabs inside a page: muted labels, ink when selected, and the marker sliding along
// the bottom rule. The caller keeps the tab in the URL (?tab=) and puts the content in a
// <Sheet>, so it arrives from the side the user is heading to. Scrolls sideways on phones.
export default function PageTabs<T extends string>({ value, tabs, onChange }: { value: T; tabs: { key: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <Tabs
      value={value}
      onChange={(_, v: T) => onChange(v)}
      variant="scrollable"
      scrollButtons={false}
      sx={{
        mb: 3,
        borderBottom: `1px solid ${COLORS.border}`,
        "& .MuiTab-root": { color: COLORS.muted, transition: transition("color") },
        "& .MuiTab-root:hover, & .MuiTab-root.Mui-selected": { color: COLORS.ink },
      }}
    >
      {tabs.map((t) => (
        <Tab key={t.key} value={t.key} label={t.label} />
      ))}
    </Tabs>
  );
}
