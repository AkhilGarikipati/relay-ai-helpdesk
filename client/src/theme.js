// Relay design tokens (MUI theme).
//
// One colour rule carries meaning across the whole app:
//   indigo (primary) = people: customers and agents
//   amber  (ai)      = anything the AI wrote: answers, drafted replies, citations, triage badges
// Use color="ai" on Chip/Button/Alert (or sx={{ color: 'ai.main' }}) for AI content,
// so a user can always tell who wrote what.
//
// Ticket status and priority have their own fixed colours (palette.status, palette.priority),
// used only by StatusChip and PriorityChip. None of them is amber, so amber always means AI.
// Every pair below is at least 6:1 text contrast (WCAG AA needs 4.5:1) in its mode.
//
// Font: Atkinson Hyperlegible, designed for legibility, which suits a support tool.
import { createTheme } from '@mui/material/styles';

const tokens = {
  light: {
    primary: '#2B3A7A',
    ai: '#A35A0D',
    background: '#F5F6FA',
    paper: '#FFFFFF',
    text: '#1C2033',
    // { fg: text colour, bg: chip background }
    status: {
      open: { fg: '#0B4F8A', bg: '#E1EDFA' },
      in_progress: { fg: '#5A2D82', bg: '#EEE5F7' },
      resolved: { fg: '#1B6630', bg: '#DFF2E4' },
      closed: { fg: '#474C59', bg: '#E9EAEF' },
    },
    priority: {
      low: { fg: '#474C59', bg: '#E9EAEF' },
      medium: { fg: '#0E5A5F', bg: '#DBF0F1' },
      high: { fg: '#9C1C1C', bg: '#FBE3E1' },
      urgent: { fg: '#FFFFFF', bg: '#B3261E' },
    },
  },
  dark: {
    primary: '#A9B4F0',
    ai: '#F0B35A',
    background: '#151823',
    paper: '#1D2130',
    text: '#E8EAF2',
    status: {
      open: { fg: '#A8CDF5', bg: '#17324F' },
      in_progress: { fg: '#D7BDF2', bg: '#36264D' },
      resolved: { fg: '#A6DDB4', bg: '#193A24' },
      closed: { fg: '#C5C8D3', bg: '#2D3242' },
    },
    priority: {
      low: { fg: '#C5C8D3', bg: '#2D3242' },
      medium: { fg: '#9EDDE0', bg: '#153B3E' },
      high: { fg: '#F5B5AF', bg: '#4A1D1B' },
      urgent: { fg: '#2B0806', bg: '#F2B8B5' },
    },
  },
};

export function getTheme(mode = 'light') {
  const t = tokens[mode];

  const base = createTheme({
    palette: {
      mode,
      primary: { main: t.primary },
      background: { default: t.background, paper: t.paper },
      text: { primary: t.text },
      status: t.status,
      priority: t.priority,
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: '"Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      h4: { fontWeight: 700, letterSpacing: '-0.01em' },
      h5: { fontWeight: 700 },
      h6: { fontWeight: 700 },
      button: { textTransform: 'none', fontWeight: 700 }, // sentence-case buttons, no ALL CAPS
    },
    components: {
      MuiAppBar: { defaultProps: { elevation: 0 } },
      // Flat surfaces everywhere. Paper also sits under AppBar, Drawer, Menu and Alert, so it is not
      // outlined globally: add variant="outlined" to a Paper you use as a panel (Card does it for you).
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiCard: { defaultProps: { variant: 'outlined' } },

      // Buttons: medium by default; heights line up with small text fields (40px)
      MuiButton: {
        defaultProps: { disableElevation: true, size: 'medium' },
        styleOverrides: {
          sizeSmall: ({ theme }) => ({ minHeight: theme.spacing(4) }),
          sizeMedium: ({ theme }) => ({ minHeight: theme.spacing(5) }),
          sizeLarge: ({ theme }) => ({ minHeight: theme.spacing(6) }),
        },
      },

      // Forms: outlined, small. Wrap fields in FormField (components/ui) for full width and errors.
      MuiTextField: { defaultProps: { variant: 'outlined', size: 'small' } },

      MuiChip: { defaultProps: { size: 'small' } },

      // Tables: compact rows, quieter bold headers
      MuiTable: { defaultProps: { size: 'small' } },
      MuiTableCell: {
        styleOverrides: {
          head: ({ theme }) => ({ fontWeight: 700, color: theme.palette.text.secondary }),
        },
      },

      MuiDialog: {
        styleOverrides: {
          paper: ({ theme }) => ({ borderRadius: theme.shape.borderRadius * 1.6 }),
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: ({ theme }) => ({ padding: theme.spacing(1.5, 3, 2.5) }),
        },
      },
    },
  });

  // Register the custom "ai" colour so components accept color="ai"
  return createTheme(base, {
    palette: {
      ai: base.palette.augmentColor({ color: { main: t.ai }, name: 'ai' }),
    },
  });
}
