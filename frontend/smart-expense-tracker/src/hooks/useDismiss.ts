import { useCallback, useState } from "react";
import { errorMessage } from "../api/errors";
import { useToast } from "../context/toast";
import { refreshData } from "../lib/queryClient";

// Hides something straight away (its row folds up), tells the API, and offers Undo in
// the toast. Used for insights and for unusual-charge alerts:
//   const { hidden, dismiss } = useDismiss(dismissInsight, restoreInsight);
export function useDismiss(send: (id: string) => Promise<void>, restore: (id: string) => Promise<void>) {
  const toast = useToast();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const dismiss = useCallback(
    async (id: string) => {
      const setHiddenTo = (isHidden: boolean) =>
        setHidden((current) => {
          const next = new Set(current);
          if (isHidden) next.add(id);
          else next.delete(id);
          return next;
        });

      async function undo() {
        try {
          await restore(id);
          setHiddenTo(false);
          refreshData();
        } catch (e) {
          toast(errorMessage(e), { tone: "error" });
        }
      }

      setHiddenTo(true);
      try {
        await send(id);
        refreshData();
        toast("Hidden", { action: { label: "Undo", onClick: undo } });
      } catch (e) {
        setHiddenTo(false);
        toast(errorMessage(e), { tone: "error" });
      }
    },
    [send, restore, toast]
  );

  return { hidden, dismiss };
}
