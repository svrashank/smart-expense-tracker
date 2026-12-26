import { type ReactNode } from "react";
import { Button, Stack } from "@mui/material";
import { COLORS } from "../theme";

// Something went wrong: what happened, and a way to try again if there is one.
export function ErrorNotice({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      gap={2}
      role="alert"
      sx={{ background: COLORS.negativeSoft, color: COLORS.negative, borderRadius: 1, fontSize: 14, px: 1.75, py: 1.25 }}
    >
      <span>{message}</span>
      {onRetry && (
        <Button size="small" onClick={onRetry} sx={{ color: COLORS.negative, minWidth: 0, flexShrink: 0 }}>
          Retry
        </Button>
      )}
    </Stack>
  );
}
