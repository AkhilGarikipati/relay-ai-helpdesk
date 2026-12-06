// App shell for every signed-in page: top bar, role-based navigation, footer.
// Desktop shows links in the top bar; phones get a menu button and a drawer.
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import { useAuth } from '../context/AuthContext';
import { HOME_BY_ROLE, NAV_BY_ROLE, ROLES } from '../constants';
import ApiStatus from './ApiStatus';

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

export default function Layout() {
  const { user, isMockAuth, signInAs, signOut } = useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  const links = user ? NAV_BY_ROLE[user.role] : [];

  const switchRole = (role) => {
    signInAs(role);
    setDrawerOpen(false);
    navigate(HOME_BY_ROLE[role]);
  };

  const handleSignOut = () => {
    signOut();
    navigate('/login');
  };

  // TEMPORARY dev control: jump between roles without logging out (mock auth only)
  const roleSwitcher = isMockAuth && user && (
    <TextField
      select
      size="small"
      label="Viewing as"
      value={user.role}
      onChange={(e) => switchRole(e.target.value)}
      sx={{ minWidth: 140 }}
    >
      {Object.values(ROLES).map((role) => (
        <MenuItem key={role} value={role}>
          {capitalize(role)}
        </MenuItem>
      ))}
    </TextField>
  );

  const activeLinkStyle = { '&.active': { color: 'primary.main', bgcolor: 'action.selected' } };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        color="inherit"
        sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
      >
        <Toolbar sx={{ gap: 1 }}>
          {isMobile && (
            <IconButton edge="start" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="span" sx={{ color: 'primary.main', mr: 3 }}>
            Relay
          </Typography>

          {!isMobile &&
            links.map((link) => (
              <Button key={link.to} component={NavLink} to={link.to} end color="inherit" sx={activeLinkStyle}>
                {link.label}
              </Button>
            ))}

          <Box sx={{ flexGrow: 1 }} />

          {!isMobile && roleSwitcher}
          <Button color="inherit" onClick={handleSignOut}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 270, pt: 2 }}>
          <Typography variant="h6" sx={{ px: 2, pb: 1, color: 'primary.main' }}>
            Relay
          </Typography>
          <List>
            {links.map((link) => (
              <ListItemButton
                key={link.to}
                component={NavLink}
                to={link.to}
                end
                onClick={() => setDrawerOpen(false)}
                sx={activeLinkStyle}
              >
                <ListItemText primary={link.label} />
              </ListItemButton>
            ))}
          </List>
          {roleSwitcher && (
            <>
              <Divider />
              <Stack sx={{ p: 2 }}>{roleSwitcher}</Stack>
            </>
          )}
        </Box>
      </Drawer>

      {/* Each page wraps itself in <PageContainer> (components/ui), which sets width and padding */}
      <Box component="main" sx={{ flexGrow: 1 }}>
        <Outlet />
      </Box>

      <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', py: 1.5, px: 2 }}>
        <ApiStatus />
      </Box>
    </Box>
  );
}
