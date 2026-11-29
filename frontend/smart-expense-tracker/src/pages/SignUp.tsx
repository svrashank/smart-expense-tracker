import { Input, InputLabel, FormControl, Button, InputAdornment, IconButton, Typography, Box, FormHelperText, Collapse } from '@mui/material';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import LockIcon from '@mui/icons-material/Lock';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios'
import { http } from '../api/client'
import { errorMessage } from '../api/errors'
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import AuthLayout from '../components/AuthLayout';
import { ErrorNotice } from '../components/LoadState';
import { authButtonSx, authFieldSx } from '../components/styles';
import { useToast } from '../context/toast';
import { DURATION, transition } from '../lib/motion';
import { COLORS } from '../theme';

function SignUp() {
    const navigate = useNavigate()
    const toast = useToast()
    const [email,setEmail] = useState("")
    const [password,setPassword] = useState("")
    const [error, setError] = useState<string | null>(null);
    const [confirmPassword, setConfirmPassword] = useState("")
    const [submitting, setSubmitting] = useState(false)
    const [showPassword,setShowPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)
    const [showLoginRedirect, setShowLoginRedirect] = useState(false);
    const HandleClickShowPassword  = () => setShowPassword((show) => !show);
    const HandleClickShowConfirmPassword = () => setShowConfirmPassword((show) => !show)
    function HandleEmailChange (event: React.ChangeEvent<HTMLInputElement>){
        setEmail(event.target.value)
    }
    const handleConfirmPasswordChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setConfirmPassword(event.target.value)
    }
    const HandlePasswordChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setPassword(event.target.value)
    }
    const handleMouseDownPassword = (event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
    };

    async function HandleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        // Mirrors PasswordField in backend/app/schemas/users.py (12 chars min, 72 bytes max).
        setShowLoginRedirect(false);
        if (password.length < 12) {
            setError('Password must be at least 12 characters.');
            return;
        }
        if (new TextEncoder().encode(password).length > 72) {
            setError('That password is too long. Try a shorter one.');
            return;
        }
        if (!matchPassword()){
            setError("The passwords don't match.");
            return;
        }
        const formData = { email, password };
        setSubmitting(true)
        try {
            await http.post("/auth/signup", formData);
            setError(null)
            // The toast outlives the route change, so it greets you on the login page.
            toast("Account created. Log in to get started.")
            navigate('/login')
        } catch (error) {
                const data = axios.isAxiosError(error) ? error.response?.data : undefined;
                if (data?.code === "USER_EXISTS") {
                    setError(data.detail);
                    setShowLoginRedirect(true);
                } else {
                    setError(errorMessage(error));
                }
        } finally {
            setSubmitting(false)
        }
    }
    const matchPassword = () => {
        return Boolean(password && confirmPassword && password === confirmPassword)
    }

  return (
    <AuthLayout title="Create your account" subtitle="Start keeping track of where it all goes.">
      {/* Errors open above the fields, as on the login page. */}
      <Collapse in={Boolean(error)}>
        <Box mb={2.5}>
          <ErrorNotice
            message={
              showLoginRedirect ? (
                <>
                  An account with this email already exists.{" "}
                  <Box
                    component="span"
                    onClick={() => navigate('/login')}
                    sx={{ cursor: 'pointer', textDecoration: 'underline', fontWeight: 600, transition: transition('opacity', DURATION.instant), '&:hover': { opacity: 0.75 } }}
                  >
                    Log in instead
                  </Box>
                </>
              ) : (
                error
              )
            }
          />
        </Box>
      </Collapse>
      <form onSubmit={HandleSubmit}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <FormControl fullWidth variant="standard" sx={authFieldSx}>
            <InputLabel htmlFor="email-input">Email address</InputLabel>
            <Input
              id="email-input"
              startAdornment={
                <InputAdornment position="start">
                  <MailOutlineIcon />
                </InputAdornment>
              }
              onChange={HandleEmailChange}
            />
          </FormControl>

          <FormControl fullWidth variant="standard" sx={authFieldSx}>
            <InputLabel htmlFor="password-input">Password</InputLabel>
            <Input
              id="password-input"
              type={showPassword ? "text" : "password"}
              startAdornment={
                <InputAdornment position="start">
                  <LockIcon />
                </InputAdornment>
              }
              endAdornment={
                <IconButton
                  aria-label={showPassword ? 'hide the password' : 'display the password'}
                  onClick={HandleClickShowPassword}
                  onMouseDown={handleMouseDownPassword}
                  edge="end"
                >
                  {showPassword ? <Visibility /> : <VisibilityOff />}
                </IconButton>
              }
              onChange={HandlePasswordChange}
            />
            <FormHelperText>At least 12 characters</FormHelperText>
          </FormControl>

          <FormControl fullWidth variant="standard" sx={authFieldSx}>
            <InputLabel htmlFor="confirm-password-input">Confirm password</InputLabel>
            <Input
              id="confirm-password-input"
              type={showConfirmPassword ? "text" : "password"}
              startAdornment={
                <InputAdornment position="start">
                  <LockIcon sx={{ color: matchPassword() ? COLORS.accent : COLORS.negative }} />
                </InputAdornment>
              }
              endAdornment={
                <IconButton
                  aria-label={showConfirmPassword ? 'hide the password' : 'display the password'}
                  onClick={HandleClickShowConfirmPassword}
                  onMouseDown={handleMouseDownPassword}
                  edge="end"
                >
                  {showConfirmPassword ? <Visibility /> : <VisibilityOff />}
                </IconButton>
              }
              onChange={handleConfirmPasswordChange}
            />
          </FormControl>

          <Button
            fullWidth
            variant="contained"
            type="submit"
            disabled={submitting || !email || !password || !confirmPassword || !matchPassword()}
            sx={authButtonSx}
          >
            {submitting ? 'Creating account…' : 'Sign up'}
          </Button>


          <Typography align="center" variant="body2" color={COLORS.muted}>
            Already have an account?{' '}
            <Box
              component="span"
              onClick={() => navigate('/login')}
              sx={{ color: COLORS.accent, fontWeight: 600, cursor: 'pointer', transition: transition('opacity', DURATION.instant), '&:hover': { opacity: 0.75 } }}
            >
              Log in
            </Box>
          </Typography>
        </Box>
      </form>
    </AuthLayout>
  );
}
export default SignUp
