import { Tab, Tabs } from "@mui/material";
import { tabsSx } from "../styles";

// In-page tabs with the shared page-tab style (styles.ts tabsSx), kept in the URL by the caller.
export default function PageTabs<T extends string>({
  value,
  tabs,
  onChange,
}: {
  value: T;
  tabs: { key: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Tabs
      value={value}
      onChange={(_, v: T) => onChange(v)}
      sx={tabsSx}
    >
      {tabs.map((t) => (
        <Tab key={t.key} value={t.key} label={t.label} />
      ))}
    </Tabs>
  );
}
