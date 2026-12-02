// Owner: Ziang (feature/user-authentication, feature/google-oauth)
// TEMPORARY: the three buttons below fake a login so the team can work on their pages.
// Replace with: email + password form, "Create account" link, "Sign in with Google".
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { useAuth } from '../../context/AuthContext';
import { HOME_BY_ROLE, ROLES } from '../../constants';
import ApiStatus from '../../components/ApiStatus';

export default function LoginPage() {
  const { user, signInAs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (user) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;

  const continueAs = (role) => {
    signInAs(role);
    // Go back to the page they tried to open, if it suits their role
    navigate(location.state?.from?.pathname || HOME_BY_ROLE[role], { replace: true });
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Paper variant="outlined" sx={{ p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 420 }}>
        <Typography variant="h4" component="h1" sx={{ color: 'primary.main' }}>
          Relay
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 4 }}>
          Sign in to get help or answer tickets.
        </Typography>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Development sign-in (temporary, until real auth is built):
        </Typography>
        <Stack spacing={1.5}>
          <Button variant="contained" onClick={() => continueAs(ROLES.CUSTOMER)}>
            Continue as customer
          </Button>
          <Button variant="outlined" onClick={() => continueAs(ROLES.AGENT)}>
            Continue as agent
          </Button>
          <Button variant="outlined" onClick={() => continueAs(ROLES.ADMIN)}>
            Continue as admin
          </Button>
        </Stack>

        <Box sx={{ mt: 4 }}>
          <ApiStatus />
        </Box>
      </Paper>
    </Box>
  );
}
