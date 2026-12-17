// DEV ONLY: every shared UI component in every state, at /ui-kit while running npm run dev.
// Production builds leave this page out (see App.jsx). Add an example here when you add a component.
//
// ?mode=light|dark switches the theme. The phone preview embeds this page at 375px (?frame=1),
// so phone layouts (DataTable cards, wrapped PageHeader buttons) render for real.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Button,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import { getTheme } from '../../theme';
import {
  AiChip,
  AiMessageBlock,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FileDropzone,
  FormField,
  LoadingState,
  PageContainer,
  PageHeader,
  PriorityChip,
  RelativeTime,
  StatusChip,
  ToastProvider,
  useToast,
} from '../../components/ui';
import useAsync from '../../hooks/useAsync';
import { formatDate, formatRelative } from '../../utils/format';

const PHONE_WIDTH = 375; // the narrowest screen we support
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = Date.now();

const LONG_TEXT =
  'Every page shows an error after the latest update, and our whole support team has been locked out of the dashboard since this morning. We tried clearing the cache, signing in from another browser and resetting passwords: https://example.com/a/very/long/link/that/should/wrap/instead/of/overflowing';

const TICKETS = [
  {
    _id: 't1',
    subject: 'Charged twice for my March invoice',
    status: 'open',
    priority: 'high',
    aiTriage: { category: 'billing', sentiment: 'negative' },
    updatedAt: now - 2 * HOUR,
  },
  {
    _id: 't2',
    subject: "Can't connect the mobile app to my account",
    status: 'in_progress',
    priority: 'medium',
    aiTriage: { category: 'account access', sentiment: 'neutral' },
    updatedAt: now - 26 * HOUR,
  },
  {
    _id: 't3',
    subject: 'How do I export my data?',
    status: 'resolved',
    priority: 'low',
    aiTriage: { category: 'how-to', sentiment: 'positive' },
    updatedAt: now - 5 * DAY,
  },
  {
    _id: 't4',
    subject: LONG_TEXT,
    status: 'open',
    priority: 'urgent',
    aiTriage: { category: 'outage', sentiment: 'negative' },
    updatedAt: now - 20 * MINUTE,
  },
  {
    _id: 't5',
    subject: 'Close my account',
    status: 'closed',
    priority: 'low',
    aiTriage: { category: 'account', sentiment: 'neutral' },
    updatedAt: now - 40 * DAY,
  },
];

const COLUMNS = [
  { field: 'subject', label: 'Subject' },
  { field: 'status', label: 'Status', render: (t) => <StatusChip status={t.status} /> },
  { field: 'priority', label: 'Priority', render: (t) => <PriorityChip priority={t.priority} /> },
  {
    field: 'aiTriage',
    label: 'AI triage',
    hideOnMobile: true,
    render: (t) => (
      <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }}>
        <AiChip kind="category" value={t.aiTriage.category} />
        <AiChip kind="sentiment" value={t.aiTriage.sentiment} />
      </Stack>
    ),
  },
  { field: 'updatedAt', label: 'Updated', render: (t) => <RelativeTime value={t.updatedAt} /> },
];

const EMPTY_TICKETS = {
  icon: <InboxOutlinedIcon />,
  title: 'You have no tickets yet',
  message: 'When you ask for help, your tickets show up here.',
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Stands in for api.get('/tickets') so the kit works without the backend
async function fakeTicketsRequest(outcome) {
  await wait(900);
  if (outcome === 'error') {
    throw new Error('Cannot reach the server. Check that the API is running on port 5000.');
  }
  const data = outcome === 'empty' ? [] : TICKETS.slice(0, 3);
  return { success: true, data, meta: { page: 1, limit: 10, total: data.length, totalPages: 1 } };
}

function Section({ title, description, children }) {
  return (
    <Box component="section" sx={{ mb: { xs: 5, md: 7 } }}>
      <Typography variant="h5" component="h2">
        {title}
      </Typography>
      {description && (
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: '65ch' }}>
          {description}
        </Typography>
      )}
      <Stack spacing={3} sx={{ mt: 2.5 }}>
        {children}
      </Stack>
    </Box>
  );
}

function Example({ label, children }) {
  return (
    <Box>
      <Typography variant="subtitle2" component="h3" color="text.secondary" sx={{ mb: 1 }}>
        {label}
      </Typography>
      {children}
    </Box>
  );
}

function Row({ children }) {
  return (
    <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      {children}
    </Stack>
  );
}

function AsyncDemo() {
  const [outcome, setOutcome] = useState('success');
  const { data, meta, loading, error, reload } = useAsync(
    () => fakeTicketsRequest(outcome),
    [outcome],
  );

  return (
    <Example label="useAsync + DataTable: pick a result, then reload">
      <Stack spacing={2}>
        <Row>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={outcome}
            onChange={(_e, value) => value && setOutcome(value)}
            aria-label="Request result"
          >
            <ToggleButton value="success">Returns tickets</ToggleButton>
            <ToggleButton value="empty">Returns nothing</ToggleButton>
            <ToggleButton value="error">Fails</ToggleButton>
          </ToggleButtonGroup>
          <Button variant="outlined" onClick={reload} disabled={loading}>
            Reload tickets
          </Button>
        </Row>
        <Typography variant="body2" color="text.secondary">
          {loading ? 'Loading…' : `meta.total: ${meta?.total ?? '—'}`}
        </Typography>
        <DataTable
          label="Demo tickets"
          columns={COLUMNS}
          rows={data ?? []}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyState={EMPTY_TICKETS}
        />
      </Stack>
    </Example>
  );
}

function KitContent({ framed, mode, onModeChange }) {
  const toast = useToast();
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'));
  const [dialog, setDialog] = useState('close'); // which example dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const openDialog = (name) => {
    setDialog(name);
    setDialogOpen(true);
  };
  const [form, setForm] = useState({ subject: '', email: 'casey@', description: '' });
  const [files, setFiles] = useState([]);

  const handleChange = (event) =>
    setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  const emailError =
    form.email && !/^\S+@\S+\.\S+$/.test(form.email) ? 'Enter an email like name@example.com' : '';

  const dialogs = {
    close: {
      title: 'Close this ticket?',
      message: 'The customer is told the ticket is closed and can no longer reply to it.',
      confirmLabel: 'Close ticket',
      onConfirm: async () => {
        await wait(600);
        setDialogOpen(false);
        toast.success('Ticket closed');
      },
    },
    delete: {
      title: 'Delete this document?',
      message: "The AI stops answering from it straight away. This can't be undone.",
      confirmLabel: 'Delete document',
      danger: true,
      onConfirm: async () => {
        await wait(900);
        setDialogOpen(false);
        toast.success('Document deleted');
      },
    },
    fail: {
      title: 'Deactivate this user?',
      message: 'They will be signed out and can no longer sign in.',
      confirmLabel: 'Deactivate user',
      danger: true,
      onConfirm: async () => {
        await wait(600);
        throw new Error('You cannot deactivate the last admin.');
      },
    },
  };

  return (
    <PageContainer>
      <PageHeader
        title="UI kit"
        description="Every shared component in every state. Only available while running npm run dev."
        actions={
          !framed && (
            <ToggleButtonGroup
              size="small"
              exclusive
              value={mode}
              onChange={(_e, value) => value && onModeChange(value)}
              aria-label="Colour mode"
            >
              <ToggleButton value="light">Light</ToggleButton>
              <ToggleButton value="dark">Dark</ToggleButton>
            </ToggleButtonGroup>
          )
        }
      />

      <Section
        title="Page header"
        description="Buttons sit on the right, and wrap under the title on phones."
      >
        <Paper variant="outlined" sx={{ p: 2 }}>
          <PageHeader
            sx={{ mb: 0 }}
            title="Ticket queue"
            description="Unclaimed and in-progress tickets, most urgent first."
            actions={
              <>
                <Button variant="contained">Claim next ticket</Button>
                <Button variant="outlined">Refresh queue</Button>
              </>
            }
          />
        </Paper>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <PageHeader
            sx={{ mb: 0 }}
            title={LONG_TEXT}
            description={LONG_TEXT}
            actions={<Button variant="outlined">Close ticket</Button>}
          />
        </Paper>
      </Section>

      <Section
        title="Status and priority"
        description="Fixed labels and colours. Unknown values fall back to grey."
      >
        <Example label="StatusChip">
          <Row>
            <StatusChip status="open" />
            <StatusChip status="in_progress" />
            <StatusChip status="resolved" />
            <StatusChip status="closed" />
            <StatusChip status="archived" />
          </Row>
        </Example>
        <Example label="PriorityChip">
          <Row>
            <PriorityChip priority="low" />
            <PriorityChip priority="medium" />
            <PriorityChip priority="high" />
            <PriorityChip priority="urgent" />
          </Row>
        </Example>
      </Section>

      <Section title="AI content" description="Amber is only for what the AI wrote or decided.">
        <Example label="AiChip">
          <Row>
            <AiChip kind="category" value="billing" />
            <AiChip kind="priority" value="high" />
            <AiChip kind="sentiment" value="negative" />
            <AiChip kind="drafted" />
            <AiChip kind="source" label="Reset your password" />
          </Row>
        </Example>
        <Example label="AiChip with long text (truncates, full text on hover)">
          <Box sx={{ maxWidth: (theme) => theme.spacing(35) }}>
            <AiChip kind="source" label={LONG_TEXT} />
          </Box>
        </Example>
        <Example label="AiMessageBlock: chat answer with sources">
          <AiMessageBlock
            sources={[
              { title: 'Reset your password', href: '#reset' },
              'Two-step verification',
              'Account recovery when you lose your phone',
            ]}
          >
            {
              'You can reset your password from the sign-in page: choose "Forgot password" and follow the link we email you.\n\nIf the email does not arrive within five minutes, check your spam folder.'
            }
          </AiMessageBlock>
        </Example>
        <Example label="AiMessageBlock: drafted reply with actions">
          <AiMessageBlock
            label="AI-drafted reply"
            actions={
              <>
                <Button variant="contained">Use this reply</Button>
                <Button variant="outlined">Edit before sending</Button>
              </>
            }
          >
            Hi Casey, sorry about the double charge. I have refunded the second payment, and it
            should reach your card within five working days.
          </AiMessageBlock>
        </Example>
        <Example label="AiMessageBlock: writing an answer, and long text">
          <Stack spacing={2}>
            <AiMessageBlock loading />
            <AiMessageBlock>{LONG_TEXT}</AiMessageBlock>
          </Stack>
        </Example>
      </Section>

      <Section title="Loading, error and empty">
        <Example label="LoadingState: spinner with label">
          <LoadingState label="Loading your tickets…" />
        </Example>
        <Example label="LoadingState: list skeleton">
          <LoadingState variant="list" rows={2} />
        </Example>
        <Example label="LoadingState: table skeleton">
          <LoadingState variant="table" rows={3} columns={4} />
        </Example>
        <Example label="ErrorState with retry">
          <ErrorState
            error={
              new Error('Cannot reach the server. Check that the API is running on port 5000.')
            }
            onRetry={() => toast.info('Trying again')}
          />
        </Example>
        <Example label="ErrorState with title and long message">
          <ErrorState
            title="Couldn't load the queue"
            error={LONG_TEXT}
            onRetry={() => toast.info('Trying again')}
          />
        </Example>
        <Example label="EmptyState with action">
          <Paper variant="outlined">
            <EmptyState
              {...EMPTY_TICKETS}
              action={{ label: 'Get help', onClick: () => toast.info('This would open Get help') }}
            />
          </Paper>
        </Example>
      </Section>

      <Section
        title="Data table"
        description="A table from medium screens up, cards on phones (see the phone preview). Click a row."
      >
        <Example label="Populated, with long text">
          <DataTable
            label="Tickets"
            columns={COLUMNS}
            rows={TICKETS}
            onRowClick={(t) => toast.info(`Opened: ${t.subject.slice(0, 40)}`)}
          />
        </Example>
        <Example label="Loading">
          <DataTable label="Tickets" columns={COLUMNS} rows={[]} loading />
        </Example>
        <Example label="Reloading (keeps rows visible)">
          <DataTable label="Tickets" columns={COLUMNS} rows={TICKETS.slice(0, 2)} loading />
        </Example>
        <Example label="Empty">
          <DataTable
            label="Tickets"
            columns={COLUMNS}
            rows={[]}
            emptyState={{
              ...EMPTY_TICKETS,
              action: { label: 'Get help', onClick: () => toast.info('This would open Get help') },
            }}
          />
        </Example>
        <Example label="Error">
          <DataTable
            label="Tickets"
            columns={COLUMNS}
            rows={[]}
            error={new Error('You do not have access to these tickets.')}
            onRetry={() => toast.info('Trying again')}
          />
        </Example>
        <AsyncDemo />
      </Section>

      <Section title="Dialogs and toasts">
        <Example label="ConfirmDialog">
          <Row>
            <Button variant="outlined" onClick={() => openDialog('close')}>
              Close ticket
            </Button>
            <Button variant="outlined" color="error" onClick={() => openDialog('delete')}>
              Delete document
            </Button>
            <Button variant="outlined" color="error" onClick={() => openDialog('fail')}>
              Deactivate user (fails)
            </Button>
          </Row>
          <ConfirmDialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            {...dialogs[dialog]}
          />
        </Example>
        <Example label="useToast">
          <Row>
            <Button variant="outlined" onClick={() => toast.success('Ticket claimed')}>
              Show success
            </Button>
            <Button
              variant="outlined"
              onClick={() => toast.error('Another agent already claimed this ticket')}
            >
              Show error
            </Button>
            <Button
              variant="outlined"
              onClick={() => toast.info('The document is still processing')}
            >
              Show info
            </Button>
            <Button
              variant="outlined"
              onClick={() => {
                toast.success('First of three');
                toast.info('Second of three');
                toast.error('Third of three');
              }}
            >
              Show three in a row
            </Button>
          </Row>
        </Example>
      </Section>

      <Section title="Forms">
        <Example label="FormField: hint, character count, error, multiline">
          <Stack spacing={2} sx={{ maxWidth: 'sm' }}>
            <FormField
              name="subject"
              label="Subject"
              value={form.subject}
              onChange={handleChange}
              helperText="A short summary of the problem"
              maxLength={150}
              required
            />
            <FormField
              name="email"
              label="Email"
              type="email"
              value={form.email}
              onChange={handleChange}
              error={emailError}
            />
            <FormField
              name="description"
              label="Describe the problem"
              value={form.description}
              onChange={handleChange}
              multiline
              minRows={3}
              maxLength={5000}
            />
          </Stack>
        </Example>
        <Example label="FileDropzone: screenshots (images, up to 5 MB, several)">
          <Box sx={{ maxWidth: 'sm' }}>
            <FileDropzone
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              multiple
              onSelect={setFiles}
              onReject={(rejected) =>
                toast.error(
                  `${rejected.length} ${rejected.length === 1 ? 'file' : 'files'} rejected`,
                )
              }
            />
          </Box>
        </Example>
        <Example label="FileDropzone: knowledge base (PDF or Markdown, up to 10 MB)">
          <Box sx={{ maxWidth: 'sm' }}>
            <FileDropzone accept=".pdf,.md" maxSizeMb={10} onSelect={setFiles} />
          </Box>
        </Example>
        {files.length > 0 && (
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            Selected: {files.map((f) => f.name).join(', ')}
          </Typography>
        )}
        <Example label="Disabled">
          <Box sx={{ maxWidth: 'sm' }}>
            <FileDropzone accept=".pdf" maxSizeMb={10} disabled />
          </Box>
        </Example>
      </Section>

      <Section title="Dates">
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Box
            component="dl"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'max-content minmax(0, 1fr)',
              columnGap: 3,
              rowGap: 1,
              m: 0,
            }}
          >
            {[
              ['Just now', now - 20 * 1000],
              ['2 hours ago', now - 2 * HOUR],
              ['Yesterday', now - 26 * HOUR],
              ['Last month', now - 40 * DAY],
              ['SLA due in 3 hours', now + 3 * HOUR],
              ['Missing date', null],
            ].map(([label, value]) => (
              <Box key={label} sx={{ display: 'contents' }}>
                <Typography component="dt" color="text.secondary">
                  {label}
                </Typography>
                <Typography component="dd" sx={{ m: 0 }}>
                  <RelativeTime value={value} /> · {formatDate(value)} ·{' '}
                  {formatDate(value, { time: true })}
                </Typography>
              </Box>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            formatRelative(now + 90 seconds) = {formatRelative(now + 90 * 1000)}
          </Typography>
        </Paper>
      </Section>

      {!framed && isDesktop && (
        <Section
          title="Phone width"
          description="This page at 375px wide, in the same colour mode."
        >
          <Paper variant="outlined" sx={{ width: 'fit-content', overflow: 'hidden' }}>
            <Box
              component="iframe"
              title="UI kit at phone width"
              src={`/ui-kit?frame=1&mode=${mode}`}
              sx={{ display: 'block', border: 0, width: PHONE_WIDTH, height: '80vh' }}
            />
          </Paper>
        </Section>
      )}
    </PageContainer>
  );
}

export default function UiKitPage() {
  const [params, setParams] = useSearchParams();
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true });
  const mode = params.get('mode') ?? (prefersDark ? 'dark' : 'light');
  const framed = params.get('frame') === '1';
  const theme = useMemo(() => getTheme(mode === 'dark' ? 'dark' : 'light'), [mode]);

  const handleModeChange = (value) =>
    setParams((prev) => {
      prev.set('mode', value);
      return prev;
    });

  return (
    <ThemeProvider theme={theme}>
      <ToastProvider>
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
          <KitContent framed={framed} mode={mode} onModeChange={handleModeChange} />
        </Box>
      </ToastProvider>
    </ThemeProvider>
  );
}
