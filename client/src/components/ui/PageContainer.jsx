// Standard wrapper for every page: centred, max width, responsive padding.
//
//   <PageContainer>
//     <PageHeader title="My tickets" />
//     ...
//   </PageContainer>
//
// maxWidth: 'lg' (default) for tables and dashboards, 'md' for forms and reading, 'sm' for narrow forms.
import { Container } from '@mui/material';

export default function PageContainer({ maxWidth = 'lg', children, sx }) {
  return (
    <Container
      maxWidth={maxWidth}
      disableGutters
      sx={[{ p: { xs: 2, md: 4 } }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}
    </Container>
  );
}
