import { useCallback, useState } from "react";
import { dismissInsight, restoreInsight } from "../../api";
import { errorMessage } from "../../api/errors";
import type { Insight } from "../../api/types";
import { useToast } from "../../context/toast";

// Hides an insight straight away (its card collapses), tells the API, and offers
// Undo in the toast. `onRestored` should refetch, in case the list was reloaded
// while the card was hidden.
export function useInsightDismiss(onRestored: () => void) {
  const toast = useToast();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const setShown = (id: string, shown: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (shown) next.delete(id);
      else next.add(id);
      return next;
    });

  const dismiss = useCallback(
    async (insight: Insight) => {
      setShown(insight.id, false);
      try {
        await dismissInsight(insight.id);
      } catch (e) {
        setShown(insight.id, true);
        toast(errorMessage(e), { tone: "error" });
        return;
      }
      toast("Hidden", {
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await restoreInsight(insight.id);
              setShown(insight.id, true);
              onRestored();
            } catch (e) {
              toast(errorMessage(e), { tone: "error" });
            }
          },
        },
      });
    },
    [toast, onRestored]
  );

  return { hidden, dismiss };
}
