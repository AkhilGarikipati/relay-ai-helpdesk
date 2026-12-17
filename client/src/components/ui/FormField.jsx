// TextField with our form conventions: full width, the error message replaces the hint, and a
// character counter when there is a limit. MUI links the label, hint and error for screen readers.
//
//   <FormField
//     name="subject"
//     label="Subject"
//     value={form.subject}
//     onChange={handleChange}
//     error={errors.subject}          // string from your validation, or the server's error details
//     helperText="A short summary of the problem"
//     maxLength={150}                 // match the backend limit
//     required
//   />
//
// Everything else (multiline, minRows, type, select...) goes straight to MUI TextField.
import { Box, TextField } from '@mui/material';

export default function FormField({
  error,
  helperText,
  maxLength,
  value,
  slotProps,
  ...textFieldProps
}) {
  const hint = error || helperText;
  const counter = maxLength ? `${String(value ?? '').length} / ${maxLength}` : null;

  return (
    <TextField
      fullWidth
      value={value}
      error={Boolean(error)}
      helperText={
        counter ? (
          <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <span>{hint}</span>
            <span aria-hidden>{counter}</span>
          </Box>
        ) : (
          hint
        )
      }
      slotProps={
        maxLength ? { ...slotProps, htmlInput: { maxLength, ...slotProps?.htmlInput } } : slotProps
      }
      {...textFieldProps}
    />
  );
}
