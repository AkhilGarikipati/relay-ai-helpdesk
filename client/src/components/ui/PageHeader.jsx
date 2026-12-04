// Page title, one-line description and the page's main buttons.
// Buttons sit on the right on wide screens and wrap under the title on phones.
//
//   <PageHeader
//     title="My tickets"
//     description="Every ticket you have opened, newest first."
//     actions={<Button variant="contained" component={RouterLink} to="/tickets/new">Get help</Button>}
//   />
import { Box, Stack, Typography } from '@mui/material';

export default function PageHeader({ title, description, actions, sx }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      sx={[
        {
          mb: { xs: 3, md: 4 },
          justifyContent: 'space-between',
          alignItems: { sm: 'flex-start' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="h4"
          component="h1"
          sx={{ typography: { xs: 'h5', md: 'h4' }, overflowWrap: 'anywhere' }}
        >
          {title}
        </Typography>
        {description && (
          <Typography
            color="text.secondary"
            sx={{ mt: 1, maxWidth: '65ch', overflowWrap: 'anywhere' }}
          >
            {description}
          </Typography>
        )}
      </Box>

      {actions && (
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', flexShrink: 0 }}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
