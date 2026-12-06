// Ask before anything that is hard to undo: delete, deactivate, close ticket.
//
//   <ConfirmDialog
//     open={open}
//     title="Delete this document?"
//     message="The AI stops answering from it straight away. This can't be undone."
//     confirmLabel="Delete document"          // say exactly what happens, never "OK"
//     danger                                  // red confirm button for destructive actions
//     onConfirm={async () => { await api.delete(`/kb/${id}`); setOpen(false); }}
//     onClose={() => setOpen(false)}
//   />
//
// If onConfirm returns a promise, the buttons wait for it. If it throws, the error shows in the
// dialog and it stays open, so the user can try again or cancel.
import { useEffect, useId, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        {message && <DialogContentText id={messageId}>{message}</DialogContentText>}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error.message || 'Something went wrong. Please try again.'}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} color="inherit">
          {cancelLabel}
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={busy}
          variant="contained"
          color={danger ? 'error' : 'primary'}
          startIcon={busy ? <CircularProgress size="1em" color="inherit" /> : null}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
