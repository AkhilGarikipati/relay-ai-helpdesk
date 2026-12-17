import { Stack, TextField } from '@mui/material';

export default function TicketFields({ values, onChange }) {
  return (
    <Stack spacing={2} sx={{ pt: 1 }}>
      <TextField autoFocus required label="Subject" value={values.subject}
        onChange={(event) => onChange({ ...values, subject: event.target.value })}
        inputProps={{ maxLength: 150 }} />
      <TextField required multiline minRows={3} label="Description" value={values.description}
        onChange={(event) => onChange({ ...values, description: event.target.value })}
        inputProps={{ maxLength: 5000 }} />
    </Stack>
  );
}
