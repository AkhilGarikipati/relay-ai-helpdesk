// What to show when there is nothing yet. Always tell the user what to do next.
//
//   <EmptyState
//     icon={<InboxOutlinedIcon />}
//     title="You have no tickets yet"
//     message="When you ask for help, your tickets show up here."
//     action={{ label: 'Get help', to: '/tickets/new' }}   // or { label, onClick }
//   />
//
// action can also be your own element, e.g. action={<Button ...>Upload a document</Button>}.
import { isValidElement } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';

export default function EmptyState({ icon, title, message, action }) {
  let actionNode = null;
  if (isValidElement(action)) {
    actionNode = action;
  } else if (action?.label) {
    const linkProps = action.to ? { component: RouterLink, to: action.to } : {};
    actionNode = (
      <Button variant="contained" onClick={action.onClick} {...linkProps}>
        {action.label}
      </Button>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        py: { xs: 5, md: 7 },
        px: 2,
      }}
    >
      {icon && (
        <Box
          aria-hidden
          sx={(theme) => ({
            display: 'grid',
            placeItems: 'center',
            width: theme.spacing(7),
            height: theme.spacing(7),
            mb: 2,
            borderRadius: '50%',
            bgcolor: 'action.hover',
            color: 'text.secondary',
            '& svg': { fontSize: theme.spacing(3.5) },
          })}
        >
          {icon}
        </Box>
      )}
      <Typography variant="h6" component="h2" sx={{ overflowWrap: 'anywhere' }}>
        {title}
      </Typography>
      {message && (
        <Typography
          color="text.secondary"
          sx={{ mt: 1, maxWidth: '45ch', overflowWrap: 'anywhere' }}
        >
          {message}
        </Typography>
      )}
      {actionNode && <Box sx={{ mt: 3 }}>{actionNode}</Box>}
    </Box>
  );
}
