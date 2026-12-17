// A table on medium screens and up, stacked cards on phones. Handles loading, error and empty itself.
//
//   const columns = [
//     { field: 'subject', label: 'Subject' },                     // first column = card title on phones
//     { field: 'status', label: 'Status', render: (t) => <StatusChip status={t.status} /> },
//     { field: 'updatedAt', label: 'Updated', render: (t) => <RelativeTime value={t.updatedAt} />,
//       hideOnMobile: true },
//   ];
//
//   <DataTable
//     label="My tickets"                       // read by screen readers
//     columns={columns}
//     rows={data ?? []}
//     onRowClick={(t) => navigate(`/tickets/${t._id}`)}
//     loading={loading}
//     error={error}
//     onRetry={reload}
//     emptyState={{ title: 'You have no tickets yet', action: { label: 'Get help', to: '/tickets/new' } }}
//   />
//
// Column options: field, label, render(row), hideOnMobile, align ('left' | 'right' | 'center').
// Rows are keyed by _id, then id. A button inside a clickable row must call event.stopPropagation().
import { isValidElement } from 'react';
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import LoadingState from './LoadingState';

const cellValue = (column, row) =>
  column.render ? column.render(row) : (row[column.field] ?? '—');
const columnKey = (column) => column.field ?? column.label;
const rowKey = (row, index) => row._id ?? row.id ?? index;

export default function DataTable({
  columns,
  rows = [],
  onRowClick,
  loading = false,
  error = null,
  onRetry,
  emptyState,
  label,
}) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });
  const visibleColumns = isDesktop ? columns : columns.filter((column) => !column.hideOnMobile);

  if (error) return <ErrorState error={error} onRetry={onRetry} />;

  if (loading && rows.length === 0) {
    const loadingLabel = label ? `Loading ${label.toLowerCase()}` : undefined;
    return isDesktop ? (
      <LoadingState variant="table" columns={visibleColumns.length} label={loadingLabel} />
    ) : (
      <LoadingState variant="list" rows={3} label={loadingLabel} />
    );
  }

  if (rows.length === 0) {
    return (
      <Paper variant="outlined" sx={{ borderStyle: 'dashed' }}>
        {isValidElement(emptyState) ? (
          emptyState
        ) : (
          <EmptyState title="Nothing here yet" {...emptyState} />
        )}
      </Paper>
    );
  }

  // Shown above existing rows while a reload runs
  const refreshing = loading && <LinearProgress aria-label="Refreshing" />;

  if (!isDesktop) {
    const [titleColumn, ...detailColumns] = visibleColumns;
    return (
      <Box aria-busy={loading}>
        {refreshing}
        <Stack
          component="ul"
          aria-label={label}
          spacing={1.5}
          sx={{ listStyle: 'none', m: 0, p: 0 }}
        >
          {rows.map((row, index) => {
            const content = (
              <CardContent>
                <Typography
                  component="div"
                  variant="subtitle1"
                  sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}
                >
                  {cellValue(titleColumn, row)}
                </Typography>
                {detailColumns.length > 0 && (
                  <Box
                    component="dl"
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'max-content minmax(0, 1fr)',
                      columnGap: 2,
                      rowGap: 1,
                      alignItems: 'center',
                      m: 0,
                      mt: 1.5,
                    }}
                  >
                    {detailColumns.map((column) => (
                      <Box key={columnKey(column)} sx={{ display: 'contents' }}>
                        <Typography component="dt" variant="body2" color="text.secondary">
                          {column.label}
                        </Typography>
                        <Typography
                          component="dd"
                          variant="body2"
                          sx={{ m: 0, overflowWrap: 'anywhere' }}
                        >
                          {cellValue(column, row)}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                )}
              </CardContent>
            );
            return (
              <Card component="li" key={rowKey(row, index)}>
                {onRowClick ? (
                  // A div, not a button, so cells may contain their own buttons
                  <CardActionArea component="div" onClick={() => onRowClick(row)}>
                    {content}
                  </CardActionArea>
                ) : (
                  content
                )}
              </Card>
            );
          })}
        </Stack>
      </Box>
    );
  }

  const handleRowKeyDown = (row) => (event) => {
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <TableContainer component={Paper} variant="outlined" aria-busy={loading}>
      {refreshing}
      <Table aria-label={label}>
        <TableHead>
          <TableRow>
            {visibleColumns.map((column) => (
              <TableCell key={columnKey(column)} align={column.align}>
                {column.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow
              key={rowKey(row, index)}
              {...(onRowClick && {
                hover: true,
                tabIndex: 0,
                onClick: () => onRowClick(row),
                onKeyDown: handleRowKeyDown(row),
                sx: { cursor: 'pointer' },
              })}
            >
              {visibleColumns.map((column) => (
                <TableCell
                  key={columnKey(column)}
                  align={column.align}
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {cellValue(column, row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
