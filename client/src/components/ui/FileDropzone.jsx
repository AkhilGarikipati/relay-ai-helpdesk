// Drag-and-drop or "Choose file" upload area that checks file type and size before anything is sent.
//
//   <FileDropzone
//     accept=".pdf,.md"                  // extensions (most reliable), MIME types, or "image/*"
//     maxSizeMb={10}
//     onSelect={(files) => setFile(files[0])}
//     onReject={(rejections) => {}}      // optional: [{ file, reason }]; reasons also show inline
//   />
//
// Screenshots: accept="image/png,image/jpeg,image/webp" maxSizeMb={5}. Add multiple for several files.
// It does not keep the files: show what was chosen yourself, and check again on the server.
import { useId, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';

const parseAccept = (accept = '') =>
  accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);

function isAccepted(file, rules) {
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

// ".pdf,.md" -> "PDF or MD", "image/*" -> "Images"
function describeAccept(rules) {
  const names = rules.map((rule) => {
    if (rule.startsWith('.')) return rule.slice(1).toUpperCase();
    if (rule.endsWith('/*')) return `${rule.charAt(0).toUpperCase()}${rule.slice(1, -2)}s`;
    return (rule.split('/')[1] ?? rule).toUpperCase();
  });
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

export default function FileDropzone({
  accept,
  maxSizeMb,
  multiple = false,
  disabled = false,
  onSelect,
  onReject,
  label = multiple ? 'Drag files here, or' : 'Drag a file here, or',
  helperText,
}) {
  const [dragging, setDragging] = useState(false);
  const [problems, setProblems] = useState([]);
  const inputRef = useRef(null);
  const hintId = useId();
  const rules = parseAccept(accept);

  const hint =
    helperText ??
    [describeAccept(rules), maxSizeMb && `up to ${maxSizeMb} MB`].filter(Boolean).join(', ');

  const handleFiles = (fileList) => {
    const files = Array.from(fileList ?? []).slice(0, multiple ? undefined : 1);
    if (files.length === 0) return;

    const accepted = [];
    const rejected = [];
    for (const file of files) {
      if (!isAccepted(file, rules)) {
        rejected.push({ file, reason: `${file.name} is not an accepted file type.` });
      } else if (maxSizeMb && file.size > maxSizeMb * 1024 * 1024) {
        rejected.push({ file, reason: `${file.name} is larger than ${maxSizeMb} MB.` });
      } else {
        accepted.push(file);
      }
    }

    setProblems(rejected.map((r) => r.reason));
    if (rejected.length) onReject?.(rejected);
    if (accepted.length) onSelect?.(accepted);
  };

  const dragProps = disabled
    ? {}
    : {
        onDragEnter: (event) => {
          event.preventDefault();
          setDragging(true);
        },
        onDragOver: (event) => event.preventDefault(),
        onDragLeave: (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        },
        onDrop: (event) => {
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer.files);
        },
      };

  return (
    <Box>
      <Box
        {...dragProps}
        sx={(theme) => ({
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 1,
          p: { xs: 2, sm: 3 },
          textAlign: 'center',
          borderRadius: 1,
          border: `${theme.spacing(0.25)} dashed`,
          borderColor: dragging ? 'primary.main' : problems.length ? 'error.main' : 'divider',
          bgcolor: dragging ? alpha(theme.palette.primary.main, 0.06) : 'transparent',
          opacity: disabled ? theme.palette.action.disabledOpacity : 1,
          transition: theme.transitions.create(['border-color', 'background-color']),
        })}
      >
        <CloudUploadOutlinedIcon color="action" fontSize="large" aria-hidden />
        <Typography>{label}</Typography>
        <Button
          variant="outlined"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          aria-describedby={hint ? hintId : undefined}
        >
          {multiple ? 'Choose files' : 'Choose file'}
        </Button>
        <input
          ref={inputRef}
          type="file"
          hidden
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = ''; // lets the same file be chosen again
          }}
        />
        {hint && (
          <Typography id={hintId} variant="body2" color="text.secondary">
            {hint}
          </Typography>
        )}
      </Box>

      {problems.length > 0 && (
        <Box role="alert" sx={{ mt: 1 }}>
          {problems.map((problem) => (
            <Typography
              key={problem}
              variant="body2"
              color="error"
              sx={{ overflowWrap: 'anywhere' }}
            >
              {problem}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
}
