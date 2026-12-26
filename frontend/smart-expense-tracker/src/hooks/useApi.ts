import { useCallback } from "react";
import { hashKey, keepPreviousData, useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { errorMessage } from "../api/errors";

export interface ApiState<T> {
  data: T | undefined;
  error: string | null;
  /** The raw error, for code that needs its status. */
  cause: unknown;
  /** Waiting for something not on screen yet: a first load, or a new month or filter.
   *  Background checks don't count, so nothing dims or flashes for them. */
  loading: boolean;
  /** `data` still belongs to the previous arguments, until the new data arrives. */
  stale: boolean;
  reload: () => void;
}

// Each API function gets one id, so the cache key is "this function with these
// arguments" and can't drift out of step with the call.
const ids = new WeakMap<object, string>();
let count = 0;
function idOf(fetcher: object & { name: string }) {
  let id = ids.get(fetcher);
  if (!id) ids.set(fetcher, (id = `${fetcher.name}#${++count}`));
  return id;
}

// Loads data for a page and remembers it (lib/queryClient.ts), so components can ask
// for the same thing without fetching it twice:
//   const budgets = useApi(listBudgets, [month, year]);
// Pass the API function itself, never `() => listBudgets(month, year)`: a new arrow
// on every render would be a new key every time (eslint.config.js forbids it).
// After saving something, call refreshData().
//
// `shown` is the arguments `data` belongs to. While November loads it still says
// October, so a page can label what's really on screen and turn the sheet when the
// new month is ready:
//   const [month, year] = budgets.shown;
//
// `edit` changes what's on screen straight away, before the server has confirmed it.
// The caller sends the change and puts the old value back if that fails (the import
// review does this for its rows).
export function useApi<Args extends unknown[], T>(
  fetcher: (...args: Args) => Promise<T>,
  args: [...Args],
  { enabled = true }: { enabled?: boolean } = {}
): ApiState<T> & { shown: [...Args]; edit: (change: (data: T) => T) => void } {
  const queryKey = [idOf(fetcher), ...args];
  const hash = hashKey(queryKey);
  const client = useQueryClient();
  const edit = useCallback(
    (change: (data: T) => T) => {
      const mine = { predicate: (query: Query) => query.queryHash === hash };
      void client.cancelQueries(mine); // an answer already on its way would undo the edit
      client.setQueriesData<{ args: [...Args]; data: T }>(mine, (old) => old && { ...old, data: change(old.data) });
    },
    [client, hash]
  );
  const query = useQuery({
    queryKey,
    queryFn: async () => ({ args, data: await fetcher(...args) }),
    placeholderData: keepPreviousData,
    enabled,
  });
  return {
    data: query.data?.data,
    shown: query.data?.args ?? args,
    error: query.isError ? errorMessage(query.error) : null,
    cause: query.error,
    loading: query.isLoading || query.isPlaceholderData,
    stale: query.isPlaceholderData,
    reload: () => void query.refetch(),
    edit,
  };
}

// Several loads shown as one, for a panel that needs all of them:
//   const spending = combine({ spend, categories });
//   <Load of={spending} skeleton={…}>{({ spend, categories }) => …}</Load>
// Things that belong to one month should load in one function instead, so two months
// can never mix (see loadMonth in pages/Budgets.tsx).
export function combine<T extends Record<string, unknown>>(states: { [K in keyof T]: ApiState<T[K]> }): ApiState<T> {
  const entries = Object.entries(states) as [string, ApiState<unknown>][];
  const all = entries.map(([, state]) => state);
  const failed = all.find((state) => state.error);
  return {
    data: all.every((state) => state.data !== undefined) ? (Object.fromEntries(entries.map(([name, state]) => [name, state.data])) as T) : undefined,
    error: failed?.error ?? null,
    cause: failed?.cause ?? null,
    loading: all.some((state) => state.loading),
    stale: all.some((state) => state.stale),
    reload: () => all.forEach((state) => state.reload()),
  };
}
