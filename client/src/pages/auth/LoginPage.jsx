
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';

import { useAuth } from '../../context/AuthContext';
import { HOME_BY_ROLE } from '../../constants';
import {
  PageContainer,
  PageHeader,
  FormField,
  LoadingState,
} from '../../components/ui';
import ApiStatus from '../../components/ApiStatus';

export default function LoginPage() {
  const { user, loading, signIn, register } = useAuth();

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Wait until the previous session has been checked.
  if (loading) {
    return (
      <PageContainer>
        <LoadingState />
      </PageContainer>
    );
  }

  // Redirect authenticated users based on their role.
  if (user) {
    return (
      <Navigate
        to={HOME_BY_ROLE[user.role]}
        replace
      />
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    // Frontend validation.
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }

    if (isRegister && !name.trim()) {
      setError('Name is required.');
      return;
    }

    if (isRegister && password.length < 12) {
      setError('Use at least 12 characters for your password.');
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setError('Password must not exceed 72 bytes.');
      return;
    }

    setSubmitting(true);

    try {
      if (isRegister) {
        await register(name.trim(), email.trim(), password);
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function toggleMode() {
    setIsRegister(!isRegister);
    setError('');
    setPassword('');
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <PageContainer maxWidth="sm">
        <Paper
          variant="outlined"
          sx={{ p: { xs: 3, sm: 5 } }}
        >
          <Typography
            variant="h5"
            color="primary.main"
            sx={{ mb: 2 }}
          >
            Relay
          </Typography>

          <PageHeader
            title={isRegister ? 'Create account' : 'Sign in'}
          />

          <Typography
            color="text.secondary"
            sx={{ mb: 3 }}
          >
            {isRegister
              ? 'Create your customer account to get help.'
              : 'Sign in to get help or answer tickets.'}
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2}>
              {error && (
                <Alert severity="error">{error}</Alert>
              )}

              {isRegister && (
                <FormField
                  label="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  autoComplete="name"
                  required
                />
              )}

              <FormField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />

              <FormField
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  isRegister ? 'new-password' : 'current-password'
                }
                helperText={
                  isRegister ? 'At least 12 characters' : undefined
                }
                required
              />

              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={submitting}
                fullWidth
              >
                {submitting ? (
                  <CircularProgress size={24} color="inherit" />
                ) : isRegister ? (
                  'Create account'
                ) : (
                  'Sign in'
                )}
              </Button>

              <Button
                onClick={toggleMode}
                disabled={submitting}
              >
                {isRegister
                  ? 'Already have an account? Sign in'
                  : 'New to Relay? Create account'}
              </Button>
            </Stack>
          </Box>

          <Box sx={{ mt: 3 }}>
            <ApiStatus />
          </Box>
        </Paper>
      </PageContainer>
    </Box>
  );
}
