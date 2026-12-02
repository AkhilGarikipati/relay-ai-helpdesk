// Relay design tokens (MUI theme).
//
// One colour rule carries meaning across the whole app:
//   indigo (primary) = people: customers and agents
//   amber  (ai)      = anything the AI wrote: answers, drafted replies, citations, triage badges
// Use color="ai" on Chip/Button/Alert (or sx={{ color: 'ai.main' }}) for AI content,
// so a user can always tell who wrote what.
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
  },
  dark: {
    primary: '#A9B4F0',
    ai: '#F0B35A',
    background: '#151823',
    paper: '#1D2130',
    text: '#E8EAF2',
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
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiButton: { defaultProps: { disableElevation: true } },
    },
  });

  // Register the custom "ai" colour so components accept color="ai"
  return createTheme(base, {
    palette: {
      ai: base.palette.augmentColor({ color: { main: t.ai }, name: 'ai' }),
    },
  });
}
