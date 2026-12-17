// TEMPORARY: shows who owns a page and what it needs, until the owner builds it.
// Replace the whole page body when you start; delete this file before submission.
import { List, ListItem, ListItemIcon, ListItemText, Paper, Typography } from '@mui/material';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import PageContainer from './ui/PageContainer';
import PageHeader from './ui/PageHeader';

export default function PagePlaceholder({ title, description, owner, branch, todos = [] }) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} />

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, maxWidth: 'md' }}>
        <Typography variant="h6" component="h2">
          To build
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Owner: {owner}. Branch: <code>{branch}</code>
        </Typography>
        <List dense sx={{ mt: 1 }}>
          {todos.map((todo) => (
            <ListItem key={todo} disableGutters alignItems="flex-start">
              <ListItemIcon sx={{ minWidth: 34, mt: 0.25 }}>
                <CheckBoxOutlineBlankIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={todo} />
            </ListItem>
          ))}
        </List>
      </Paper>
    </PageContainer>
  );
}
