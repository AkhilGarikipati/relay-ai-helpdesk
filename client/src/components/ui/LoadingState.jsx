// What to show while data loads.
//
//   <LoadingState />                                  centred spinner
//   <LoadingState label="Loading your tickets…" />    spinner with text
//   <LoadingState variant="list" rows={4} />          card-shaped skeletons (lists, phones)
//   <LoadingState variant="table" rows={5} columns={4} />  table-shaped skeletons
//
// DataTable shows the right one for you; use this directly for anything else.
import { Box, CircularProgress, Paper, Skeleton, Stack, Typography } from '@mui/material';

export default function LoadingState({ variant = 'spinner', label, rows = 5, columns = 4 }) {
  if (variant === 'list') {
    return (
      <Stack spacing={1.5} role="status" aria-label={label || 'Loading'}>
        {Array.from({ length: rows }, (_, i) => (
          <Paper key={i} variant="outlined" sx={{ p: 2 }}>
            <Skeleton variant="text" width="60%" sx={{ typography: 'subtitle1' }} />
            <Skeleton variant="text" width="90%" />
            <Skeleton variant="text" width="40%" />
          </Paper>
        ))}
      </Stack>
    );
  }

  if (variant === 'table') {
    return (
      <Paper variant="outlined" role="status" aria-label={label || 'Loading'} sx={{ p: 2 }}>
        {Array.from({ length: rows + 1 }, (_, row) => (
          <Stack key={row} direction="row" spacing={2} sx={{ py: 1 }}>
            {Array.from({ length: columns }, (_, col) => (
              <Skeleton
                key={col}
                variant="text"
                sx={{ flex: col === 0 ? 2 : 1, typography: row === 0 ? 'subtitle2' : 'body2' }}
              />
            ))}
          </Stack>
        ))}
      </Paper>
    );
  }

  return (
    <Box
      role="status"
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 6 }}
    >
      <CircularProgress aria-label={label || 'Loading'} />
      {label && <Typography color="text.secondary">{label}</Typography>}
    </Box>
  );
}
