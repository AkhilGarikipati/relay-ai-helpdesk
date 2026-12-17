
import { useState } from 'react';
import TicketAnalytics from './TicketAnalytics';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Pagination,
  Stack,
} from '@mui/material';

import api from '../../api/client';
import useAsync from '../../hooks/useAsync';

import {
  PageContainer,
  PageHeader,
  DataTable,
  FormField,
  ConfirmDialog,
  useToast,
} from '../../components/ui';

const initialForm = {
  name: '',
  email: '',
  password: '',
};

export default function UsersAnalyticsPage() {
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(null);

  // Load users from the backend.
  const {
    data,
    meta,
    loading,
    error,
    reload,
  } = useAsync(
    () => api.get('/users', {
      params: { search, page, limit: 10 },
    }),
    [search, page]
  );

  // Add a new support agent.
  async function createAgent(event) {
    event.preventDefault();
    setFormError('');

    if (!form.name.trim() ||
        !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setFormError('Enter a valid name and email.');
      return;
    }

    if (form.password.length < 12 ||
        new TextEncoder().encode(form.password).length > 72) {
      setFormError('Use at least 12 characters and at most 72 bytes.');
      return;
    }

    setSaving(true);

    try {
      await api.post('/users', {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });

      setAddOpen(false);
      setForm(initialForm);
      toast.success('Support agent created');
      await reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Apply a confirmed role or account status change.
  async function confirmUpdate() {
    await api.patch(
      `/users/${pending.user.id}`,
      pending.updates
    );

    setPending(null);
    toast.success('User updated');
    await reload();
  }

  const columns = [
    {
      field: 'name',
      label: 'Name',
    },
    {
      field: 'email',
      label: 'Email',
    },
    {
      field: 'role',
      label: 'Role',
      render: (user) =>
        user.role === 'admin' ? (
          <Chip label="Admin" color="primary" size="small" />
        ) : (
          <FormField
            select
            size="small"
            value={user.role}
            disabled={loading}
            onChange={(event) =>
              setPending({
                user,
                updates: { role: event.target.value },
                title: 'Change user role?',
                message: `Change ${user.name} to ${event.target.value}?`,
                label: 'Change role',
              })
            }
          >
            <MenuItem value="customer">Customer</MenuItem>
            <MenuItem value="agent">Agent</MenuItem>
          </FormField>
        ),
    },
    {
      field: 'isActive',
      label: 'Status',
      render: (user) => (
        <Chip
          label={user.isActive ? 'Active' : 'Inactive'}
          color={user.isActive ? 'success' : 'default'}
          size="small"
        />
      ),
    },
    {
      field: 'actions',
      label: 'Actions',
      render: (user) =>
        user.role === 'admin' ? (
          'Protected'
        ) : (
          <Button
            size="small"
            disabled={loading}
            color={user.isActive ? 'error' : 'primary'}
            onClick={() =>
              setPending({
                user,
                updates: { isActive: !user.isActive },
                title: user.isActive
                  ? 'Deactivate account?'
                  : 'Activate account?',
                message: user.isActive
                  ? `${user.name} will no longer be able to sign in.`
                  : `${user.name} will be able to sign in again.`,
                label: user.isActive
                  ? 'Deactivate'
                  : 'Activate',
              })
            }
          >
            {user.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Users and analytics"
        description="Manage user accounts and access to Relay."
        actions={
          <Button
            variant="contained"
            onClick={() => {
              setForm(initialForm);
              setFormError('');
              setAddOpen(true);
            }}
          >
            Add agent
          </Button>
        }
      />

      <Stack spacing={3}>
        <TicketAnalytics />
        <FormField
          label="Search users"
          value={search}
          maxLength={100}
          placeholder="Search by name or email"
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />

        <DataTable
          label="Users"
          columns={columns}
          rows={data ?? []}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyState={{
            title: 'No users found',
            description: 'Try a different search.',
          }}
        />

        {!error && meta?.totalPages > 1 && (
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Pagination
              count={meta.totalPages}
              page={page}
              disabled={loading}
              onChange={(_, value) => setPage(value)}
            />
          </Box>
        )}
      </Stack>

      <Dialog
        open={addOpen}
        fullWidth
        maxWidth="sm"
        onClose={saving ? undefined : () => setAddOpen(false)}
      >
        <Box component="form" onSubmit={createAgent}>
          <DialogTitle>Add support agent</DialogTitle>

          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {formError && (
                <Alert severity="error">{formError}</Alert>
              )}

              {[
                ['name', 'Full name', 'text'],
                ['email', 'Email', 'email'],
                ['password', 'Password', 'password'],
              ].map(([field, label, type]) => (
                <FormField
                  key={field}
                  label={label}
                  type={type}
                  value={form[field]}
                  maxLength={field === 'name' ? 80 : undefined}
                  autoComplete={
                    field === 'password' ? 'new-password' : undefined
                  }
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      [field]: event.target.value,
                    }))
                  }
                  required
                />
              ))}
            </Stack>
          </DialogContent>

          <DialogActions>
            <Button
              disabled={saving}
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="contained"
              disabled={saving}
            >
              {saving ? 'Creating agent...' : 'Create agent'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending?.title}
        message={pending?.message}
        confirmLabel={pending?.label}
        danger={pending?.updates?.isActive === false}
        onConfirm={confirmUpdate}
        onClose={() => setPending(null)}
      />
    </PageContainer>
  );
}
