# Shared UI components

**Use these instead of writing your own.** They keep all eight pages looking and behaving like one app, and they already handle phone width, dark mode, loading, errors and the amber AI colour.

```jsx
import { PageContainer, PageHeader, DataTable, StatusChip, useToast } from '../../components/ui';
```

See every component in every state at **http://localhost:5173/ui-kit** while `npm run dev` is running (development only, no sign-in needed). It has a light/dark switch and a 375px phone preview.

## Components

| Component | Props | Use it for |
|---|---|---|
| `PageContainer` | `maxWidth` (`'lg'` default, `'md'`, `'sm'`), `sx` | The outer wrapper of every page. Sets the width and padding, so don't add your own. |
| `PageHeader` | `title`, `description`, `actions`, `sx` | The page's `h1`, a one-line description, and its main buttons (on the right, wrapping under the title on phones). |
| `LoadingState` | `variant` (`'spinner'`, `'list'`, `'table'`), `label`, `rows`, `columns` | Anything loading that isn't a `DataTable`. Use skeletons for lists and tables, and the spinner for everything else. |
| `ErrorState` | `error` (Error or string), `onRetry`, `title`, `retryLabel` | A request that failed. Shows `err.message` with a "Try again" button. |
| `EmptyState` | `icon`, `title`, `message`, `action` (`{ label, to }`, `{ label, onClick }` or an element) | Nothing to show yet. Always say what to do next ("You have no tickets yet" + "Get help"). |
| `StatusChip` | `status` (`open`, `in_progress`, `resolved`, `closed`) | Ticket status. The label and colour are fixed, so never style your own. |
| `PriorityChip` | `priority` (`low`, `medium`, `high`, `urgent`) | The priority a person set. It has an arrow icon, so it doesn't rely on colour alone. |
| `AiChip` | `kind` (`category`, `priority`, `sentiment`, `drafted`, `source`), `value`, `label`, plus any MUI Chip prop | Anything the AI decided: triage badges, the "AI-drafted" badge, cited sources. It's amber with a sparkle icon. |
| `AiMessageBlock` | `label`, `children`, `sources` (strings or `{ title, href, onClick }`), `actions`, `loading` | Text the AI wrote: chat answers, drafted replies, summaries. It has an amber border and tint. |
| `DataTable` | `columns` (`field`, `label`, `render`, `hideOnMobile`, `align`), `rows`, `onRowClick`, `loading`, `error`, `onRetry`, `emptyState`, `label` | Any list of records. It shows a table from `md` up and cards on phones, and handles loading, error and empty itself. |
| `ConfirmDialog` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `danger`, `onConfirm`, `onClose` | Before anything hard to undo: delete, deactivate, close ticket. If `onConfirm` is async, the dialog waits for it, and shows the error if it throws. |
| `useToast()` | returns `{ success, error, info }` | A short confirmation after an action ("Ticket claimed"). `ToastProvider` already wraps the app. |
| `FormField` | `error`, `helperText`, `maxLength`, plus any MUI TextField prop | Every text input. It's full width, the error replaces the hint, and it shows a character count when there's a limit. |
| `FileDropzone` | `accept`, `maxSizeMb`, `multiple`, `disabled`, `onSelect`, `onReject`, `label`, `helperText` | Screenshot and knowledge-base uploads. It checks type and size before anything is sent. |
| `RelativeTime` | `value`, plus any Typography prop | "2 hours ago" or "in 3 hours" (SLA due times). It updates itself every minute, and hovering shows the exact time. |

## Hooks and helpers

| Name | Where | Use it for |
|---|---|---|
| `useAsync(fn, deps, { immediate })` | `src/hooks/useAsync.js` | Running an `api/client.js` call. Returns `{ data, meta, loading, error, reload }` and ignores out-of-date responses. |
| `formatDate(value, { time })` | `src/utils/format.js` | A fixed date format: "Mar 12, 2026" or "Mar 12, 2026, 2:05 PM". |
| `formatRelative(value)` | `src/utils/format.js` | "2 hours ago" as a plain string (for exports and tooltips). |
| `TICKET_STATUS_LABELS`, `TICKET_PRIORITY_LABELS` | `src/constants.js` | Labels for filter menus, so they match the chips. |

## A list page, start to finish

```jsx
const { data, loading, error, reload } = useAsync(() => api.get('/tickets'), []);

return (
  <PageContainer>
    <PageHeader
      title="My tickets"
      description="Every ticket you have opened, newest first."
      actions={<Button variant="contained" component={RouterLink} to="/tickets/new">Get help</Button>}
    />
    <DataTable
      label="My tickets"
      columns={[
        { field: 'subject', label: 'Subject' },
        { field: 'status', label: 'Status', render: (t) => <StatusChip status={t.status} /> },
        { field: 'updatedAt', label: 'Updated', render: (t) => <RelativeTime value={t.updatedAt} /> },
      ]}
      rows={data ?? []}
      loading={loading}
      error={error}
      onRetry={reload}
      onRowClick={(t) => navigate(`/tickets/${t._id}`)}
      emptyState={{ title: 'You have no tickets yet', action: { label: 'Get help', to: '/tickets/new' } }}
    />
  </PageContainer>
);
```

## Rules

- **Amber (`color="ai"`) means the AI wrote or decided it.** Use `AiChip` and `AiMessageBlock`, never amber for anything else. Buttons next to AI text ("Use this reply") use the default colours, because a person clicks them.
- **No hard-coded colours or pixel sizes.** Use theme values (`'primary.main'`, `'text.secondary'`, `p: 2`). Status and priority colours live in `theme.js`.
- **Sentence case, and buttons say exactly what happens:** "Claim ticket", "Delete document", not "Submit" or "OK".
- **Check 375px and dark mode** before opening a pull request. The `/ui-kit` page shows both.
- **A button inside a clickable `DataTable` row** must call `event.stopPropagation()`, or the row click fires too.
- **Missing something?** Add it here (component + README row + `/ui-kit` example) in its own pull request, rather than building a one-off inside your page.
