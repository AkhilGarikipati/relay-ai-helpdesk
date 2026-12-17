
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Box,
  Button,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material';

import { useTheme } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import { useAuth } from '../context/AuthContext';
import { NAV_BY_ROLE } from '../constants';
import ApiStatus from './ApiStatus';

export default function Layout() {
  const { user, signOut } = useAuth();

  const theme = useTheme();
  const isMobile = useMediaQuery(
    theme.breakpoints.down('md')
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  // Display navigation links based on the authenticated role.
  const links = user ? NAV_BY_ROLE[user.role] : [];

  function handleSignOut() {
    signOut();
    navigate('/login', { replace: true });
  }

  const activeLinkStyle = {
    '&.active': {
      color: 'primary.main',
      bgcolor: 'action.selected',
    },
  };

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <AppBar
        position="sticky"
        color="inherit"
        sx={{
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Toolbar sx={{ gap: 1 }}>
          {isMobile && (
            <IconButton
              edge="start"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </IconButton>
          )}

          <Typography
            variant="h6"
            component="span"
            sx={{ color: 'primary.main', mr: 3 }}
          >
            Relay
          </Typography>

          {!isMobile && links.map((link) => (
            <Button
              key={link.to}
              component={NavLink}
              to={link.to}
              end
              color="inherit"
              sx={activeLinkStyle}
            >
              {link.label}
            </Button>
          ))}

          <Box sx={{ flexGrow: 1 }} />

          <Typography
            variant="body2"
            sx={{
              display: { xs: 'none', md: 'block' },
              textTransform: 'capitalize',
            }}
          >
            {user?.role}
          </Typography>

          <Button color="inherit" onClick={handleSignOut}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      >
        <Box sx={{ width: 270, pt: 2 }}>
          <Typography
            variant="h6"
            sx={{ px: 2, pb: 1, color: 'primary.main' }}
          >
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
        </Box>
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1 }}>
        <Outlet />
      </Box>

      <Box
        component="footer"
        sx={{
          borderTop: 1,
          borderColor: 'divider',
          py: 1.5,
          px: 2,
        }}
      >
        <ApiStatus />
      </Box>
    </Box>
  );
}
