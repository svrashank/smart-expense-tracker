import { Input, InputLabel, FormControl, Button, Typography, Box, InputAdornment, Fade, Collapse } from '@mui/material';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import LockIcon from '@mui/icons-material/Lock';
import { useLocation, useNavigate } from 'react-router-dom';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import { useEffect, useState } from 'react';
import { http } from '../api/client';
import { errorMessage, retryAfterSeconds } from '../api/errors';
import AuthLayout from '../components/AuthLayout';
import { ErrorNotice } from '../components/LoadState';
import { authButtonSx, authFieldSx } from '../components/styles';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { DURATION, transition } from '../lib/motion';
import { COLORS } from '../theme';

// On a successful login the field fills with a soft green and the lock opens,
// over one count-up's length, before we move on to the app.
function AnimatedPassword({ success, onChange, disabled }: { success?: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; disabled?: boolean }) {
  return (
    <Box sx={{ position: 'relative', width: '100%' }}>
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: success ? '100%' : 0,
          bgcolor: COLORS.accent,
          opacity: 0.15,
          transition: success ? transition('width', DURATION.count) : 'none',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />
      <FormControl fullWidth variant="standard" sx={{ position: 'relative', zIndex: 2, ...authFieldSx }}>
        <InputLabel
          sx={{
            color: success ? COLORS.accent : undefined,
            transition: transition('color', DURATION.base),
          }}
        >
          Password
        </InputLabel>
        <Input
          type="password"
          disabled={disabled}
          onChange={onChange}
          startAdornment={
            <InputAdornment position="start" sx={{ position: 'relative', zIndex: 3 }}>
              {/* Both locks share one spot and cross-fade, so the text never shifts. */}
              <Box sx={{ position: 'relative', width: 20, height: 20 }}>
                <Fade in={!success} timeout={DURATION.fast}>
                  <LockIcon sx={{ position: 'absolute', inset: 0 }} />
                </Fade>
                <Fade in={success} timeout={DURATION.base}>
                  <LockOpenIcon sx={{ position: 'absolute', inset: 0, color: `${COLORS.accent} !important` }} />
                </Fade>
              </Box>
            </InputAdornment>
          }
          sx={{
            color: success ? 'transparent' : undefined,
            transition: transition('color', DURATION.base),
            position: 'relative',
            zIndex: 3,
          }}
        />
      </FormControl>
    </Box>
  )
}

// 900 -> "15:00", 42 -> "0:42"
function formatWait(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function Login() {
    const navigate = useNavigate()
  // Where the session expired, if the dashboard sent us here (only in-app paths).
  const from = (useLocation().state as { from?: string } | null)?.from;
  const returnTo = from && from.startsWith('/') && !from.startsWith('//') ? from : '/home';
    const reduced = useReducedMotion()
    const [password,setPassword] = useState('')
    const [email,setEmail] = useState('')
    const [success, setSuccess] = useState<boolean | undefined>(undefined)
    const [loading,setLoading] = useState(false)
    const [error,setError] = useState('')
    const [nudge, setNudge] = useState(false);
    // Set when the backend throttles us (429): when we may try again, and the
    // seconds left, ticking down once a second. The button stays off until then.
    const [blockedUntil, setBlockedUntil] = useState<number | null>(null)
    const [secondsLeft, setSecondsLeft] = useState(0)
    const blocked = blockedUntil !== null && secondsLeft > 0

    useEffect(() => {
      if (blockedUntil === null) return
      const tick = () => {
        const left = Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000))
        setSecondsLeft(left)
        if (left === 0) {
          setBlockedUntil(null)
          setError('')
        }
      }
      tick()
      const id = setInterval(tick, 1000)
      return () => clearInterval(id)
    }, [blockedUntil])

    function handleEmailChange(event: React.ChangeEvent<HTMLInputElement>) {
        setEmail(event.target.value)
    }
    function handlePasswordChange(event: React.ChangeEvent<HTMLInputElement>){
        setPassword(event.target.value)
    }
    function handleSubmit (event : React.FormEvent<HTMLFormElement>) {

        const data = new URLSearchParams()
        data.append("username",email)
        data.append("password",password)
        event.preventDefault();
        if (blocked) return
        setLoading(true)
        http.post("/auth/login",
                    data,
                    {
                        headers :{
                                'Content-Type': "application/x-www-form-urlencoded",
                        },
                    }
            )
             .then(() => {
                setSuccess(true);
                setError('');
                // Let the unlock play once, then go in.
                setTimeout(() => navigate(returnTo, { replace: true }), reduced ? 0 : DURATION.count + DURATION.fast)
             })
             .catch((error) =>  {
                setSuccess(false)
                setLoading(false)
                setError(errorMessage(error))
                const wait = retryAfterSeconds(error)
                if (wait) setBlockedUntil(Date.now() + wait * 1000)
                setNudge(true);
                setTimeout(() => setNudge(false), DURATION.base);
             })

    }
  return (
    <AuthLayout title="Welcome back" subtitle="Log in to see where things stand.">
      <Box className={nudge && !reduced ? 'cs-nudge' : undefined}>
        <Collapse in={Boolean(error)}>
          <Box mb={2.5}>
            <ErrorNotice message={error} />
          </Box>
        </Collapse>

        <form onSubmit={handleSubmit}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Fade in={!success} timeout={DURATION.base}>
              <FormControl fullWidth variant="standard" sx={authFieldSx}>
                <InputLabel htmlFor="email-input">Email address</InputLabel>
                <Input
                  id="email-input"
                  onChange={handleEmailChange}
                  startAdornment={
                    <InputAdornment position="start">
                      <MailOutlineIcon />
                    </InputAdornment>
                  }
                />
              </FormControl>
            </Fade>

            <AnimatedPassword success={success} onChange={handlePasswordChange} disabled={loading} />

            <Fade in={!success} timeout={DURATION.base}>
              <Button type="submit" fullWidth variant="contained" disabled={loading || blocked} sx={authButtonSx}>
                {loading && !success ? 'Logging in…' : blocked ? `Try again in ${formatWait(secondsLeft)}` : 'Log in'}
              </Button>
            </Fade>

            <Fade in={!success} timeout={DURATION.base}>
              <Typography align="center" variant="body2" color={COLORS.muted}>
                Don't have an account?{' '}
                <Box
                  component="span"
                  onClick={() => navigate('/signup')}
                  sx={{ color: COLORS.accent, fontWeight: 600, cursor: 'pointer', transition: transition('opacity', DURATION.instant), '&:hover': { opacity: 0.75 } }}
                >
                  Sign up
                </Box>
              </Typography>
            </Fade>
          </Box>
        </form>
      </Box>
    </AuthLayout>
  );
}

export default Login;
