import { useState, type FormEvent } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Box, Button, Collapse, Stack, TextField, Typography } from "@mui/material";
import axios from "axios";
import { http } from "../api/client";
import { errorMessage } from "../api/errors";
import AuthLayout from "../components/AuthLayout";
import { ErrorNotice } from "../components/LoadState";
import PasswordField from "../components/PasswordField";
import { authButtonSx } from "../components/styles";
import { useToast } from "../context/toast";
import { COLORS } from "../theme";

// Mirrors PasswordField in backend/app/schemas/users.py.
const MIN_CHARACTERS = 12;
const MAX_BYTES = 72;

export default function SignUp() {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [shown, setShown] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState({ open: false, message: "", exists: false });
  const mismatch = confirm !== "" && password !== confirm;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem =
      password.length < MIN_CHARACTERS
        ? `Password must be at least ${MIN_CHARACTERS} characters.`
        : new TextEncoder().encode(password).length > MAX_BYTES
          ? "That password is too long. Try a shorter one."
          : password !== confirm
            ? "The passwords don't match."
            : null;
    if (problem) return setError({ open: true, message: problem, exists: false });

    setSubmitting(true);
    try {
      await http.post("/auth/signup", { email, password });
      // The toast outlives the route change, so it greets you on the login page.
      toast("Account created. Log in to get started.");
      navigate("/login");
    } catch (e) {
      const exists = axios.isAxiosError(e) && e.response?.data?.code === "USER_EXISTS";
      setError({ open: true, message: exists ? "An account with this email already exists." : errorMessage(e), exists });
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start keeping track of where it all goes.">
      <Collapse in={error.open}>
        <Box mb={2.5}>
          <ErrorNotice
            message={
              <>
                {error.message}{" "}
                {error.exists && (
                  <Box component={RouterLink} to="/login" sx={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px" }}>
                    Log in instead
                  </Box>
                )}
              </>
            }
          />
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
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            helperText={`At least ${MIN_CHARACTERS} characters.`}
            required
            fullWidth
          />
          <PasswordField
            label="Confirm password"
            shown={shown}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={mismatch}
            // Always a line of text, so the button below doesn't jump.
            helperText={mismatch ? "Doesn't match yet." : "The same one again."}
            required
            fullWidth
          />
          <Button
            type="submit"
            fullWidth
            variant="contained"
            disabled={submitting || !email || !password || password !== confirm}
            sx={authButtonSx}
          >
            {submitting ? "Creating account…" : "Sign up"}
          </Button>
          <Typography align="center" fontSize={14} color={COLORS.muted}>
            Already have an account? <RouterLink to="/login">Log in</RouterLink>
          </Typography>
        </Stack>
      </form>
    </AuthLayout>
  );
}
