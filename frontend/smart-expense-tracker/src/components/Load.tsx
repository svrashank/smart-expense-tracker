import { useState, type ReactNode } from "react";
import { Box, type SxProps, type Theme } from "@mui/material";
import type { ApiState } from "../hooks/useApi";
import { ErrorNotice } from "./LoadState";
import { staleSx } from "./styles";

// One way to show anything that comes from the API, so every panel waits, fails and
// arrives the same way:
//   nothing yet    the placeholder (it only appears if the wait is longer than a blink)
//   it failed      the message with a Retry button, above whatever we already had
//   it arrived     a short fade if it replaced a placeholder, nothing if we had it
//   other filter   the old content stays and dims until the new content is here
//
//   <Load of={goals} skeleton={<SkeletonRows />}>
//     {(goals) => …}
//   </Load>
export default function Load<T>({
  of: query,
  skeleton,
  sx,
  children,
}: {
  of: Pick<ApiState<T>, "data" | "error" | "loading" | "stale" | "reload">;
  skeleton: ReactNode;
  sx?: SxProps<Theme>;
  children: (data: T) => ReactNode;
}) {
  const [waited] = useState(query.data === undefined);
  return (
    <>
      {query.error && (
        <Box mb={query.data === undefined ? 0 : 2}>
          <ErrorNotice message={query.error} onRetry={query.reload} />
        </Box>
      )}
      {query.data === undefined && query.loading && skeleton}
      {query.data !== undefined && (
        <Box className={waited ? "cs-fade" : undefined} sx={[staleSx(query.stale), ...(Array.isArray(sx) ? sx : [sx])]}>
          {children(query.data)}
        </Box>
      )}
    </>
  );
}
