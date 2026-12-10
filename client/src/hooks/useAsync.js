// Run an api/client.js call and track its state, so every page handles loading, error and empty
// the same way.
//
//   const { data, meta, loading, error, reload } = useAsync(
//     () => api.get('/tickets', { params: { status, page } }),
//     [status, page], // runs again when these change
//   );
//
//   <DataTable rows={data ?? []} loading={loading} error={error} onRetry={reload} ... />
//
// data/meta come from the server body { success, data, meta }. A function that returns anything
// else (not an api call) gets its result as data. Old data stays visible while a reload runs.
// Pass { immediate: false } to run it only when you call reload() yourself (e.g. a search button).
import { useCallback, useEffect, useRef, useState } from 'react';

const isEnvelope = (body) =>
  body !== null && typeof body === 'object' && 'success' in body && 'data' in body;

export default function useAsync(asyncFn, deps = [], { immediate = true } = {}) {
  const [state, setState] = useState({ data: null, meta: null, loading: immediate, error: null });
  const fnRef = useRef(asyncFn);
  const latestCall = useRef(0);
  fnRef.current = asyncFn;

  const reload = useCallback(async () => {
    const callId = ++latestCall.current;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const body = await fnRef.current();
      if (callId !== latestCall.current) return; // a newer call started, or the page closed
      setState({
        data: isEnvelope(body) ? body.data : body,
        meta: isEnvelope(body) ? (body.meta ?? null) : null,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (callId !== latestCall.current) return;
      setState((prev) => ({ ...prev, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    if (immediate) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Ignore responses that arrive after the page closed
  useEffect(
    () => () => {
      latestCall.current += 1;
    },
    [],
  );

  return { ...state, reload };
}
