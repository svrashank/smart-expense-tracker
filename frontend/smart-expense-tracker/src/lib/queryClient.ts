import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/errors";

// A network blip or a server error is worth one quiet retry. A 4xx would only fail
// the same way again.
function worthRetrying(error: unknown) {
  if (error instanceof ApiError) return false;
  return !axios.isAxiosError(error) || (error.response?.status ?? 500) >= 500;
}

// What the app remembers between pages. A page shows what's here at once and checks
// for changes in the background each time it opens (staleTime is 0), so coming back
// to a page never means waiting for it again. Read through useApi().
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      gcTime: 30 * 60 * 1000,
      retry: (failures, error) => failures < 1 && worthRetrying(error),
      // Always try, even when the browser says it's offline: the API may be on this
      // machine, and a clear error beats a page that waits forever.
      networkMode: "always",
    },
  },
});

// Call after anything that changes data. Everything on screen is checked again, so
// two numbers that depend on each other can't disagree. Other pages catch up when
// they're next opened.
export const refreshData = () => void queryClient.invalidateQueries();

// Call at login, at logout and when an account goes away, so nobody is ever shown
// the previous person's money.
export const forgetData = () => queryClient.clear();
