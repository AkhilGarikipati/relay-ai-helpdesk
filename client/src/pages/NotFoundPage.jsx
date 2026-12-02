import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';

export default function NotFoundPage() {
  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', textAlign: 'center', p: 2 }}>
      <Box>
        <Typography variant="h4" component="h1" gutterBottom>
          This page doesn&apos;t exist
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Check the address, or go back to your home page.
        </Typography>
        <Button variant="contained" component={RouterLink} to="/">
          Go to home page
        </Button>
      </Box>
    </Box>
  );
}
