// Admin knowledge base: upload help articles, watch them get processed, delete them. Owner: Akhil.
import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  Pagination,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';

import api from '../../api/client';
import useAsync from '../../hooks/useAsync';
import { KB_DOC_STATUS } from '../../constants';
import { formatDate } from '../../utils/format';
import {
  ConfirmDialog,
  DataTable,
  FileDropzone,
  FormField,
  PageContainer,
  PageHeader,
  useToast,
} from '../../components/ui';

// Keep in step with server/src/services/ingestion.service.js
const ACCEPT = '.pdf,.md,.markdown,.txt';
const MAX_SIZE_MB = 5;
const TITLE_MAX_LENGTH = 150;

const PAGE_SIZE = 10;
const POLL_MS = 3000; // how often to refresh while a document is processing

const STATUS_CHIPS = {
  [KB_DOC_STATUS.PROCESSING]: { label: 'Processing', color: 'info', variant: 'outlined' },
  [KB_DOC_STATUS.READY]: { label: 'Ready', color: 'success', variant: 'filled' },
  [KB_DOC_STATUS.FAILED]: { label: 'Failed', color: 'error', variant: 'filled' },
};

function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentStatus({ doc }) {
  const chip = STATUS_CHIPS[doc.status] ?? { label: doc.status, color: 'default' };
  const processing = doc.status === KB_DOC_STATUS.PROCESSING;
  return (
    <Box>
      <Chip
        size="small"
        label={chip.label}
        color={chip.color}
        variant={chip.variant}
        icon={processing ? <CircularProgress size="1em" color="inherit" aria-hidden /> : undefined}
        sx={{ fontWeight: 700 }}
      />
      {doc.status === KB_DOC_STATUS.FAILED && doc.errorMessage && (
        <Typography
          variant="body2"
          color="error"
          sx={{ mt: 0.5, maxWidth: '40ch', overflowWrap: 'anywhere' }}
        >
          {doc.errorMessage}
        </Typography>
      )}
    </Box>
  );
}

export default function KnowledgeBasePage() {
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [polling, setPolling] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const { data, meta, loading, error, reload } = useAsync(
    () => api.get('/kb/documents', { params: { page, limit: PAGE_SIZE } }),
    [page],
  );
  const documents = data ?? [];
  const hasProcessing = documents.some((doc) => doc.status === KB_DOC_STATUS.PROCESSING);

  // While anything is processing, refresh quietly until it is ready or failed
  useEffect(() => {
    if (!hasProcessing || error) return undefined;
    const timer = setTimeout(async () => {
      setPolling(true);
      await reload();
      setPolling(false);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [data, hasProcessing, error, reload]);

  const busy = loading && !polling; // a quiet poll should not grey out the page

  async function handleUpload() {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    if (title.trim()) form.append('title', title.trim());

    setUploading(true);
    setProgress(0);
    try {
      await api.post('/kb/documents', form, {
        onUploadProgress: (event) =>
          setProgress(event.total ? Math.round((event.loaded / event.total) * 100) : null),
      });
      toast.success('Document uploaded. Processing has started.');
      setFile(null);
      setTitle('');
      if (page === 1) await reload();
      else setPage(1); // the newest document is on page 1
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function confirmDelete() {
    await api.delete(`/kb/documents/${pendingDelete.id}`);
    setPendingDelete(null);
    toast.success('Document deleted');
    if (documents.length === 1 && page > 1) setPage(page - 1);
    else await reload();
  }

  const columns = [
    {
      field: 'title',
      label: 'Title',
      render: (doc) => (
        <>
          {doc.title}
          {doc.originalFileName && doc.originalFileName !== doc.title && (
            <Typography
              component="span"
              variant="body2"
              color="text.secondary"
              sx={{ display: 'block', fontWeight: 400, overflowWrap: 'anywhere' }}
            >
              {doc.originalFileName}
            </Typography>
          )}
        </>
      ),
    },
    { field: 'status', label: 'Status', render: (doc) => <DocumentStatus doc={doc} /> },
    {
      field: 'chunkCount',
      label: 'Chunks',
      align: 'right',
      render: (doc) => (doc.status === KB_DOC_STATUS.READY ? doc.chunkCount : '—'),
    },
    {
      field: 'size',
      label: 'Size',
      align: 'right',
      hideOnMobile: true,
      render: (doc) => <Box sx={{ whiteSpace: 'nowrap' }}>{formatSize(doc.size)}</Box>,
    },
    {
      field: 'createdAt',
      label: 'Uploaded',
      render: (doc) => (
        <>
          {formatDate(doc.createdAt)}
          {doc.uploadedBy?.name && (
            <Typography
              component="span"
              variant="body2"
              color="text.secondary"
              sx={{ display: 'block' }}
            >
              by {doc.uploadedBy.name}
            </Typography>
          )}
        </>
      ),
    },
    {
      field: 'actions',
      label: 'Actions',
      render: (doc) => (
        <Button
          size="small"
          color="error"
          disabled={busy}
          onClick={() => setPendingDelete(doc)}
          aria-label={`Delete ${doc.title}`}
        >
          Delete
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Knowledge base"
        description="The documents the assistant answers from. Upload help articles and check they are ready to use."
      />

      <Stack spacing={4}>
        <Box
          sx={{
            display: 'grid',
            gap: 3,
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 3fr) minmax(0, 2fr)' },
            alignItems: 'start',
          }}
        >
          <Paper
            variant="outlined"
            component="section"
            aria-labelledby="kb-upload-heading"
            sx={{ p: { xs: 2, sm: 3 } }}
          >
            <Typography id="kb-upload-heading" variant="h6" component="h2">
              Upload a document
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
              The assistant can use a document once its status is Ready. Scanned PDFs without
              selectable text can&apos;t be read.
            </Typography>

            <Stack spacing={2}>
              <FileDropzone
                accept={ACCEPT}
                maxSizeMb={MAX_SIZE_MB}
                disabled={uploading}
                helperText={`PDF, Markdown or plain text, up to ${MAX_SIZE_MB} MB`}
                onSelect={(files) => setFile(files[0])}
              />

              {file && (
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <DescriptionOutlinedIcon color="action" aria-hidden />
                  <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    {file.name}{' '}
                    <Typography component="span" variant="body2" color="text.secondary">
                      ({formatSize(file.size)})
                    </Typography>
                  </Typography>
                  <Button
                    size="small"
                    color="inherit"
                    disabled={uploading}
                    onClick={() => setFile(null)}
                  >
                    Remove
                  </Button>
                </Stack>
              )}

              <FormField
                label="Title (optional)"
                value={title}
                maxLength={TITLE_MAX_LENGTH}
                helperText="Leave blank to use the file name"
                disabled={uploading}
                onChange={(event) => setTitle(event.target.value)}
              />

              {uploading && (
                <LinearProgress
                  variant={progress === null ? 'indeterminate' : 'determinate'}
                  value={progress ?? 0}
                  aria-label="Upload progress"
                />
              )}

              <Box>
                <Button variant="contained" disabled={!file || uploading} onClick={handleUpload}>
                  {uploading ? 'Uploading document...' : 'Upload document'}
                </Button>
              </Box>
            </Stack>
          </Paper>

          {/* PLACEHOLDER: the "Test the assistant" box arrives with feature/rag-chat (branch 2). */}
          <Paper
            variant="outlined"
            component="section"
            aria-labelledby="kb-test-heading"
            sx={{ p: { xs: 2, sm: 3 }, borderStyle: 'dashed' }}
          >
            <Typography id="kb-test-heading" variant="h6" component="h2">
              Test the assistant
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              Coming soon: ask a question and see the answer the assistant gives, with the documents
              it used.
            </Typography>
          </Paper>
        </Box>

        <Box component="section" aria-labelledby="kb-documents-heading">
          <Typography id="kb-documents-heading" variant="h6" component="h2" sx={{ mb: 2 }}>
            Documents
          </Typography>
          <DataTable
            label="Knowledge-base documents"
            columns={columns}
            rows={documents}
            loading={busy}
            error={error}
            onRetry={reload}
            emptyState={{
              icon: <DescriptionOutlinedIcon />,
              title: 'No documents yet',
              message: 'Upload your first help article.',
            }}
          />
          {!error && meta?.totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <Pagination
                count={meta.totalPages}
                page={page}
                disabled={busy}
                onChange={(_, value) => setPage(value)}
              />
            </Box>
          )}
        </Box>
      </Stack>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this document?"
        message="The assistant will stop using it."
        confirmLabel="Delete document"
        danger
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </PageContainer>
  );
}
