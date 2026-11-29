import { useCallback, useState } from "react";
import { dismissAlert, restoreAlert } from "../../api";
import { errorMessage } from "../../api/errors";
import type { TransactionAlert } from "../../api/types";
import { useToast } from "../../context/toast";

// Dismissing an alert hides it straight away, then tells the API. The toast's Undo
// restores it and brings it back. Used by AlertsPanel (Overview) and the
// Transactions row menu ("Looks fine"), so both behave the same.
export function useAlertDismiss() {
  const toast = useToast();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());

  const setHiddenFor = useCallback((id: string, isHidden: boolean) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (isHidden) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const dismiss = useCallback(
    async (alert: TransactionAlert) => {
      setHiddenFor(alert.id, true);
      try {
        await dismissAlert(alert.id);
      } catch (e) {
        setHiddenFor(alert.id, false);
        toast(errorMessage(e), { tone: "error" });
        return;
      }
      toast("Dismissed.", {
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await restoreAlert(alert.id);
              setHiddenFor(alert.id, false);
            } catch (e) {
              toast(errorMessage(e), { tone: "error" });
            }
          },
        },
      });
    },
    [setHiddenFor, toast]
  );

  return { hidden, dismiss };
}
