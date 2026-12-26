import { useEffect, useState, type FormEvent } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { Box, Button, Collapse, Stack, TextField, Typography } from "@mui/material";
import { http } from "../api/client";
import { errorMessage, retryAfterSeconds } from "../api/errors";
import AuthLayout from "../components/AuthLayout";
import { ErrorNotice } from "../components/LoadState";
import PasswordField from "../components/PasswordField";
import { authButtonSx } from "../components/styles";
import { forgetData } from "../lib/queryClient";
import { COLORS } from "../theme";

// 900 -> "15:00", 42 -> "0:42"
function formatWait(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Login() {
  const navigate = useNavigate();
  // Where the session expired, if the dashboard sent us here (only in-app paths).
  const from = (useLocation().state as { from?: string } | null)?.from;
  const returnTo = from && from.startsWith("/") && !from.startsWith("//") ? from : "/home";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false);
  // `open` and the text are separate, so the text stays put while the notice closes.
  const [error, setError] = useState({ open: false, message: "" });
  // Set when the backend throttles us (429): when we may try again, and the seconds
  // left, ticking down once a second. The button stays off until then.
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const blocked = blockedUntil !== null && secondsLeft > 0;

  useEffect(() => {
    if (blockedUntil === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        setBlockedUntil(null);
        setError((e) => ({ ...e, open: false }));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [blockedUntil]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (blocked) return;
    setLoading(true);
    try {
      // The backend reads a form (OAuth2PasswordRequestForm), with the email as `username`.
      await http.post("/auth/login", new URLSearchParams({ username: email, password }));
      forgetData();
      navigate(returnTo, { replace: true });
    } catch (e) {
      setError({ open: true, message: errorMessage(e) });
      const wait = retryAfterSeconds(e);
      if (wait) setBlockedUntil(Date.now() + wait * 1000);
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to see where things stand.">
      <Collapse in={error.open}>
        <Box mb={2.5}>
          <ErrorNotice message={error.message} />
        </Box>
      </Collapse>
      <form onSubmit={handleSubmit}>
        <Stack spacing={2.5}>
          <TextField
            label="Email address"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            fullWidth
          />
          <PasswordField
            label="Password"
            shown={shown}
            onToggle={() => setShown((s) => !s)}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            fullWidth
          />
          <Button type="submit" fullWidth variant="contained" disabled={loading || blocked} sx={authButtonSx}>
            {loading ? "Logging in…" : blocked ? `Try again in ${formatWait(secondsLeft)}` : "Log in"}
          </Button>
          <Typography align="center" fontSize={14} color={COLORS.muted}>
            Don't have an account? <RouterLink to="/signup">Sign up</RouterLink>
          </Typography>
        </Stack>
      </form>
    </AuthLayout>
  );
}
