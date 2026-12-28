import { useCallback, useEffect, useRef, useState } from 'react';

export function useFetch(fetcher, deps = [], options = {}) {
  const { enabled = true } = options;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const controllerRef = useRef(null);
  const runIdRef = useRef(0);

  const run = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const runId = ++runIdRef.current;

    setLoading(true);
    setError('');
    try {
      const result = await fetcher({ signal: controller.signal });
      if (controller.signal.aborted || runId !== runIdRef.current) return;
      setData(result);
    } catch (err) {
      if (
        controller.signal.aborted ||
        runId !== runIdRef.current ||
        err?.code === 'ERR_CANCELED' ||
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError'
      ) {
        return;
      }
      setError(err.message || 'Failed to load data.');
    } finally {
      if (!controller.signal.aborted && runId === runIdRef.current) {
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!enabled) {
      controllerRef.current?.abort();
      setLoading(false);
      return undefined;
    }
    run();
    return () => {
      controllerRef.current?.abort();
    };
  }, [enabled, run]);

  return { data, loading, error, refetch: run };
}
