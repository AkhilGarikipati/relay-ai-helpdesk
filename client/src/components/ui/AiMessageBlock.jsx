// Container for text the AI wrote: chat answers, drafted replies, summaries.
// Amber left border and tint so readers always know the AI wrote it.
//
//   <AiMessageBlock
//     label="AI answer"                         // heading, e.g. "AI-drafted reply"
//     sources={[{ title: 'Reset your password', href: '/kb/123' }]}   // or plain strings
//     actions={<Button>Use this reply</Button>} // buttons are people's actions: default colours
//   >
//     {answer.text}
//   </AiMessageBlock>
//
// loading shows placeholder lines while the answer is being written.
import { Box, Skeleton, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AiChip from './AiChip';

export default function AiMessageBlock({
  label = 'AI answer',
  children,
  sources = [],
  actions,
  loading,
  sx,
}) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={[
        (theme) => {
          // Amber tint over the paper colour, so amber text stays above 4.5:1 contrast
          // wherever the block sits. A stronger light-mode tint would drop below it.
          const tint = alpha(theme.palette.ai.main, theme.palette.mode === 'dark' ? 0.12 : 0.08);
          return {
            borderLeft: `${theme.spacing(0.5)} solid ${theme.palette.ai.main}`,
            bgcolor: 'background.paper',
            backgroundImage: `linear-gradient(${tint}, ${tint})`,
            borderRadius: 1,
            p: 2,
          };
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'ai.main', mb: 1 }}>
        <AutoAwesomeIcon fontSize="small" aria-hidden />
        <Typography variant="subtitle2" component="p">
          {label}
        </Typography>
      </Stack>

      {loading && !children ? (
        <Box role="status" aria-label="Writing an answer">
          <Skeleton variant="text" width="95%" />
          <Skeleton variant="text" width="85%" />
          <Skeleton variant="text" width="60%" />
        </Box>
      ) : (
        <Typography component="div" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {children}
        </Typography>
      )}

      {sources.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="caption" component="p" color="text.secondary" sx={{ mb: 0.75 }}>
            Sources
          </Typography>
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
            {sources.map((source, index) => {
              const { title, href, onClick } =
                typeof source === 'string' ? { title: source } : source;
              const linkProps = href
                ? {
                    component: 'a',
                    href,
                    clickable: true,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                  }
                : {};
              return (
                <AiChip
                  key={source.id ?? `${title}-${index}`}
                  kind="source"
                  label={title}
                  onClick={onClick}
                  sx={{ maxWidth: '100%' }}
                  {...linkProps}
                />
              );
            })}
          </Stack>
        </Box>
      )}

      {actions && (
        <Stack direction="row" useFlexGap spacing={1} sx={{ mt: 2, flexWrap: 'wrap' }}>
          {actions}
        </Stack>
      )}
    </Box>
  );
}
