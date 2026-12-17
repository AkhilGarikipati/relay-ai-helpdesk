import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import api from '../../api/client';
import useAsync from '../../hooks/useAsync';

import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '../../components/ui';

export default function TicketAnalytics() {
  // Fetch analytics from the backend.
  const { data, loading, error, reload } = useAsync(
    () => api.get('/analytics'),
    []
  );

  const metrics = [
    ['Total tickets', data?.total],
    ['Open tickets', data?.open],
    ['In progress', data?.inProgress],
    ['Resolved', data?.resolved],
    ['Closed', data?.closed],
    ['Resolved by AI', data?.resolvedByAI],
    ['Escalated', data?.escalated],
    ['AI resolution rate', `${data?.aiResolutionRate ?? 0}%`],
    ['SLA breaches', data?.slaBreaches],
  ];

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
      >
        <Typography variant="h6">
          Ticket analytics
        </Typography>

        <Button onClick={reload} disabled={loading}>
          Refresh
        </Button>
      </Stack>

      {loading ? (
        <LoadingState label="Loading analytics..." />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(4, minmax(0, 1fr))',
              },
              gap: 2,
            }}
          >
            {metrics.map(([label, value]) => (
              <Paper
                key={label}
                variant="outlined"
                sx={{ p: 2 }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  {label}
                </Typography>

                <Typography
                  variant="h4"
                  color="primary.main"
                  fontWeight={700}
                  sx={{ mt: 1 }}
                >
                  {value}
                </Typography>
              </Paper>
            ))}
          </Box>

          {data.total === 0 && (
            <EmptyState
              title="No tickets yet"
              message="Analytics will update when tickets are created."
            />
          )}
        </>
      ) : (
        <EmptyState title="No analytics available" />
      )}
    </Stack>
  );
}