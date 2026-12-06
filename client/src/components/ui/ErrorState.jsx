// Shows a failed request's message, with an optional "Try again" button.
// api/client.js already turns failures into an Error whose message is safe to show.
//
//   if (error) return <ErrorState error={error} onRetry={reload} />;
//   <ErrorState title="Couldn't load the queue" error={error} onRetry={reload} />
import { Alert, AlertTitle, Button } from '@mui/material';

export default function ErrorState({ error, title, onRetry, retryLabel = 'Try again' }) {
  const message =
    (typeof error === 'string' ? error : error?.message) ||
    'Something went wrong. Please try again.';

  return (
    <Alert
      severity="error"
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry} sx={{ whiteSpace: 'nowrap' }}>
            {retryLabel}
          </Button>
        )
      }
      sx={{ overflowWrap: 'anywhere' }}
    >
      {title && <AlertTitle>{title}</AlertTitle>}
      {message}
    </Alert>
  );
}
