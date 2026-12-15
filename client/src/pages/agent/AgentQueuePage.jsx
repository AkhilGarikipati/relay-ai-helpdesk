
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  ButtonGroup,
  Pagination,
  Stack,
  Typography,
} from '@mui/material';

import api from '../../api/client';
import useAsync from '../../hooks/useAsync';
import { useToast } from '../../components/ui/Toast';

import PageContainer from '../../components/ui/PageContainer';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/ui/DataTable';
import StatusChip from '../../components/ui/StatusChip';
import PriorityChip from '../../components/ui/PriorityChip';
import AiChip from '../../components/ui/AiChip';

function formatTimeRemaining(deadline) {
  if (!deadline) return 'No SLA set';

  const difference = new Date(deadline).getTime() - Date.now();

  if (Number.isNaN(difference)) return 'Unknown';

  const absolute = Math.abs(difference);
  const hours = Math.floor(absolute / (1000 * 60 * 60));
  const minutes = Math.floor((absolute % (1000 * 60 * 60)) / (1000 * 60));

  if (difference < 0) {
    return `Overdue by ${hours}h ${minutes}m`;
  }

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h left`;
  }

  return `${hours}h ${minutes}m left`;
}

function TicketAiDetails({ triage }) {
  if (!triage) {
    return <Typography variant="body2" color="text.secondary">Not available</Typography>;
  }

  return (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      {triage.category && (
        <AiChip kind="category" value={triage.category} />
      )}
      {triage.priority && (
        <AiChip kind="priority" value={triage.priority} />
      )}
      {triage.sentiment && (
        <AiChip kind="sentiment" value={triage.sentiment} />
      )}
    </Stack>
  );
}

export default function AgentQueuePage() {
  const [filter, setFilter] = useState('unclaimed');
  const [page, setPage] = useState(1);
  const [claimingId, setClaimingId] = useState(null);

  const navigate = useNavigate();
  const toast = useToast();

  const {
    data,
    meta,
    loading,
    error,
    reload,
  } = useAsync(
    () => api.get('/queue', { params: { filter, page, limit: 10 } }),
    [filter, page],
  );

  const tickets = Array.isArray(data) ? data : [];

  const handleClaim = async (ticketId) => {
    setClaimingId(ticketId);

    try {
      await api.post(`/queue/${ticketId}/claim`);

      toast.success('Ticket claimed successfully.');
      await reload();
    } catch (err) {
      if (err.status === 409) {
        toast.error('Another agent already claimed this ticket.');
        await reload();
      } else {
        toast.error(err.message || 'Could not claim this ticket.');
      }
    } finally {
      setClaimingId(null);
    }
  };

  const columns = [
    {
      field: 'subject',
      label: 'Ticket',
      render: (ticket) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>
            {ticket.subject || 'Untitled ticket'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {ticket._id}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'status',
      label: 'Status',
      render: (ticket) => <StatusChip status={ticket.status} />,
    },
    {
      field: 'priority',
      label: 'Priority',
      render: (ticket) => <PriorityChip priority={ticket.priority} />,
    },
    {
      field: 'aiTriage',
      label: 'AI triage',
      render: (ticket) => <TicketAiDetails triage={ticket.aiTriage} />,
    },
    {
      field: 'slaDueAt',
      label: 'SLA',
      render: (ticket) => {
        const overdue = ticket.slaDueAt &&
          new Date(ticket.slaDueAt).getTime() < Date.now();

        return (
          <Typography
            variant="body2"
            color={overdue ? 'error.main' : 'text.secondary'}
            fontWeight={overdue ? 700 : 400}
          >
            {formatTimeRemaining(ticket.slaDueAt)}
          </Typography>
        );
      },
    },
    {
      field: 'claim',
      label: 'Action',
      align: 'right',
      render: (ticket) => (
        filter === 'unclaimed' || filter === 'overdue' && !ticket.assignedAgent ? (
          <Button
            size="small"
            variant="contained"
            disabled={claimingId !== null}
            onClick={(event) => {
              event.stopPropagation();
              handleClaim(ticket._id);
            }}
          >
            {claimingId === ticket._id ? 'Claiming...' : 'Claim'}
          </Button>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Assigned
          </Typography>
        )
      ),
    },
  ];

  const filters = [
    { value: 'unclaimed', label: 'Unclaimed' },
    { value: 'mine', label: 'Mine' },
    { value: 'overdue', label: 'Overdue' },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Agent Queue"
        description="Review incoming tickets, prioritize urgent issues, and claim tickets to work on."
      />

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ mb: 3, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
      >
        <ButtonGroup
          variant="outlined"
          aria-label="Ticket queue filters"
          sx={{ flexWrap: 'wrap' }}
        >
          {filters.map((item) => (
            <Button
              key={item.value}
              variant={filter === item.value ? 'contained' : 'outlined'}
              onClick={() => { setFilter(item.value); setPage(1); }}
            >
              {item.label}
            </Button>
          ))}
        </ButtonGroup>

        <Button
          variant="outlined"
          onClick={reload}
          disabled={loading}
        >
          Refresh
        </Button>
      </Stack>

      <DataTable
        label="Agent ticket queue"
        columns={columns}
        rows={tickets}
        loading={loading}
        error={error}
        onRetry={reload}
        onRowClick={(ticket) => navigate(`/agent/tickets/${ticket._id}`)}
        emptyState={{
          title: 'No tickets found',
          description: filter === 'unclaimed'
            ? 'There are currently no unclaimed tickets.'
            : filter === 'mine'
              ? 'You have not claimed any tickets yet.'
              : 'There are no overdue tickets in your queue.',
        }}
      />

      {!error && meta?.totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination
            count={meta.totalPages}
            page={page}
            disabled={loading}
            onChange={(_, value) => setPage(value)}
          />
        </Box>
      )}

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: 'block', mt: 2 }}
      >
        Select a ticket to open its workspace. Use Claim to assign an unclaimed ticket to yourself.
      </Typography>
    </PageContainer>
  );
}
