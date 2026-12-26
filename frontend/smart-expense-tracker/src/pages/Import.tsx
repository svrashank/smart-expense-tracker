import { useSearchParams } from "react-router-dom";
import { Box, Button, Skeleton } from "@mui/material";
import PageHeader from "../components/PageHeader";
import PageTabs from "../components/PageTabs";
import Load from "../components/Load";
import { ErrorNotice } from "../components/LoadState";
import { Sheet } from "../components/motion";
import ImportSteps from "../components/import/ImportSteps";
import SourcePicker, { SourcePickerSkeleton } from "../components/import/SourcePicker";
import UploadStep from "../components/import/UploadStep";
import HistoryTab from "../components/import/HistoryTab";
import RulesTab from "../components/import/RulesTab";
import { waitingImports } from "../components/import/labels";
import { listAccounts, listHoldingImports, listImportSources, listImports } from "../api";
import { combine, useApi } from "../hooks/useApi";

type TabKey = "new" | "history" | "rules";

const TABS: { key: TabKey; label: string }[] = [
  { key: "new", label: "New import" },
  { key: "history", label: "History" },
  { key: "rules", label: "Rules" },
];

function UploadSkeleton() {
  return (
    <>
      <Skeleton variant="rounded" width={140} height={20} sx={{ mb: 3 }} />
      <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "2fr 3fr" } }}>
        <Skeleton variant="rounded" height={240} sx={{ borderRadius: "6px" }} />
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: "6px" }} />
      </Box>
    </>
  );
}

// Step 1 picks the source, step 2 (?source=…) uploads the file. Steps 3 and 4 have
// their own page, ImportReview.
function NewImport() {
  const [params, setParams] = useSearchParams();
  const sourceId = params.get("source");
  const accountId = Number(params.get("account_id")) || null;
  const step = sourceId ? 2 : 1;
  const hub = combine({
    sources: useApi(listImportSources, []),
    accounts: useApi(listAccounts, []),
    batches: useApi(listImports, []),
    holdingImports: useApi(listHoldingImports, []),
  });

  const setQuery = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
      return next;
    });
  const back = () => setQuery({ source: null });

  return (
    <>
      <Box sx={{ mb: 3 }}>
        <ImportSteps step={step} />
      </Box>
      <Sheet at={step}>
        <Load of={hub} skeleton={sourceId ? <UploadSkeleton /> : <SourcePickerSkeleton />}>
          {({ sources, accounts, batches, holdingImports }) => {
            const source = sources.find((s) => s.id === sourceId);
            if (source) return <UploadStep key={source.id} source={source} preferredAccountId={accountId} onBack={back} />;
            if (sourceId)
              return (
                <>
                  <ErrorNotice message="We don't know that statement type." />
                  <Button onClick={back} sx={{ mt: 2 }}>
                    Back to sources
                  </Button>
                </>
              );
            return (
              <SourcePicker
                sources={sources}
                onPick={(s) => {
                  setQuery({ source: s.id, kind: null });
                  window.scrollTo({ top: 0 });
                }}
                investmentsFirst={params.get("kind") === "investment"}
                account={accounts.find((a) => a.id === accountId) ?? null}
                onClearAccount={() => setQuery({ account_id: null })}
                waiting={waitingImports(batches, holdingImports, sources, accounts)}
              />
            );
          }}
        </Load>
      </Sheet>
    </>
  );
}

export default function Import() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get("tab"))?.key ?? "new";

  return (
    <>
      <PageHeader title="Import" subtitle="Bring in a year of transactions from your bank or UPI app." />
      <PageTabs value={tab} tabs={TABS} onChange={(t) => setParams(t === "new" ? {} : { tab: t }, { replace: true })} />
      <Sheet at={TABS.findIndex((t) => t.key === tab)} name={`import:${tab}`}>
        {tab === "new" && <NewImport />}
        {tab === "history" && <HistoryTab onNew={() => setParams({}, { replace: true })} />}
        {tab === "rules" && <RulesTab />}
      </Sheet>
    </>
  );
}
