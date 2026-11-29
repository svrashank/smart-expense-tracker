import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Skeleton, Tab, Tabs } from "@mui/material";
import PageHeader from "../components/PageHeader";
import { ErrorNotice } from "../components/LoadState";
import { Reveal } from "../components/motion";
import ImportSteps from "../components/import/ImportSteps";
import SourcePicker from "../components/import/SourcePicker";
import UploadStep from "../components/import/UploadStep";
import HistoryTab from "../components/import/HistoryTab";
import RulesTab from "../components/import/RulesTab";
import { waitingImports } from "../components/import/labels";
import { listAccounts, listHoldingImports, listImportSources, listImports } from "../api";
import { useApi } from "../hooks/useApi";
import { tabsSx } from "../components/styles";

type TabKey = "new" | "history" | "rules";

const TABS: { key: TabKey; label: string }[] = [
  { key: "new", label: "New import" },
  { key: "history", label: "History" },
  { key: "rules", label: "Rules" },
];

function NewImport() {
  const [params, setParams] = useSearchParams();
  const sourceId = params.get("source");
  const accountId = Number(params.get("account_id")) || null;
  const sources = useApi(listImportSources, []);
  const accounts = useApi(listAccounts, []);
  const batches = useApi(listImports, []);
  const holdingImports = useApi(listHoldingImports, []);

  const source = sourceId ? sources.data?.find((s) => s.id === sourceId) : undefined;
  const account = accountId ? (accounts.data?.find((a) => a.id === accountId) ?? null) : null;
  const waiting = useMemo(
    () => (batches.data && holdingImports.data && sources.data && accounts.data ? waitingImports(batches.data, holdingImports.data, sources.data, accounts.data) : []),
    [batches.data, holdingImports.data, sources.data, accounts.data]
  );

  const setQuery = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
      return next;
    });

  const steps = (
    <Reveal index={0} sx={{ mb: 3 }}>
      <ImportSteps step={sourceId ? 2 : 1} />
    </Reveal>
  );

  if (sourceId) {
    if (sources.error) return <ErrorNotice message={sources.error} onRetry={sources.reload} />;
    if (!sources.data)
      return (
        <>
          {steps}
          <Skeleton variant="rounded" width={140} height={20} sx={{ mb: 3 }} />
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "2fr 3fr" } }}>
            <Skeleton variant="rounded" height={240} sx={{ borderRadius: "6px" }} />
            <Skeleton variant="rounded" height={320} sx={{ borderRadius: "6px" }} />
          </Box>
        </>
      );
    if (!source) return <ErrorNotice message="We don't know that statement type. Go back and pick one from the list." onRetry={() => setQuery({ source: null })} />;
    return (
      <>
        {steps}
        <UploadStep key={source.id} source={source} preferredAccountId={accountId} onBack={() => setQuery({ source: null })} />
      </>
    );
  }

  return (
    <>
      {steps}
      <SourcePicker
        sources={sources.data}
        error={sources.error}
        onRetry={sources.reload}
        onPick={(s) => {
          setQuery({ source: s.id, kind: null });
          window.scrollTo({ top: 0 });
        }}
        highlightInvestments={params.get("kind") === "investment"}
        account={account}
        onClearAccount={() => setQuery({ account_id: null })}
        waiting={waiting}
      />
    </>
  );
}

export default function Import() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.key === params.get("tab"))?.key ?? "new") as TabKey;

  return (
    <>
      <PageHeader title="Import" subtitle="Bring in a year of transactions from your bank or UPI app." />
      <Tabs
        value={tab}
        onChange={(_, v: TabKey) => setParams(v === "new" ? {} : { tab: v }, { replace: true })}
        variant="scrollable"
        scrollButtons={false}
        sx={tabsSx}
      >
        {TABS.map((t) => (
          <Tab key={t.key} value={t.key} label={t.label} />
        ))}
      </Tabs>
      {tab === "new" && <NewImport />}
      {tab === "history" && <HistoryTab onNew={() => setParams({}, { replace: true })} />}
      {tab === "rules" && <RulesTab />}
    </>
  );
}
