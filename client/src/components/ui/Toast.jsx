// Short confirmations after an action. <ToastProvider> already wraps the app in App.jsx.
//
//   const toast = useToast();
//   toast.success('Ticket claimed');
//   toast.error(err.message);
//   toast.info('The AI is still processing this document');
//
// For a failed page load, use <ErrorState> on the page instead of a toast.
// Toasts queue: a new one waits for the current one to close.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';

const ToastContext = createContext(null);

const DURATION = { success: 4000, info: 5000, error: 7000 };

export default function ToastProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const [current, setCurrent] = useState(null);
  const [open, setOpen] = useState(false);

  // Show the next toast once the current one has closed
  useEffect(() => {
    if (queue.length > 0 && !current) {
      setCurrent(queue[0]);
      setQueue((prev) => prev.slice(1));
      setOpen(true);
    } else if (queue.length > 0 && current && open) {
      setOpen(false);
    }
  }, [queue, current, open]);

  const show = useCallback((message, severity = 'info') => {
    setQueue((prev) => [...prev, { message, severity, key: Date.now() + Math.random() }]);
  }, []);

  const value = useMemo(
    () => ({
      show,
      success: (message) => show(message, 'success'),
      error: (message) => show(message, 'error'),
      info: (message) => show(message, 'info'),
    }),
    [show],
  );

  const handleClose = (_event, reason) => {
    if (reason === 'clickaway') return;
    setOpen(false);
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        key={current?.key}
        open={open}
        autoHideDuration={DURATION[current?.severity] ?? DURATION.info}
        onClose={handleClose}
        slotProps={{ transition: { onExited: () => setCurrent(null) } }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {current ? (
          <Alert
            severity={current.severity}
            variant="filled"
            onClose={handleClose}
            sx={{ width: '100%', overflowWrap: 'anywhere' }}
          >
            {current.message}
          </Alert>
        ) : (
          <span />
        )}
      </Snackbar>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
