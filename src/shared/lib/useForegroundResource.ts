import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { ApiError } from './apiClient';

export const CATALOG_REFRESH_MS = 30_000;
const REQUEST_TIMEOUT_MS = 45_000;

interface Snapshot<T> {
  key: string;
  data: T | undefined;
  error: Error | null;
  refreshing: boolean;
}

/** Focus/resume + foreground polling. Refresh keeps the last good screen visible. */
export function useForegroundResource<T>(
  key: string, load: (signal: AbortSignal) => Promise<T>,
  { enabled = true, debounceMs = 0 }: { enabled?: boolean; debounceMs?: number } = {},
) {
  const focused = useIsFocused();
  const [appState, setAppState] = useState(AppState.currentState);
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ key, data: undefined, error: null, refreshing: false });
  const active = enabled && focused && (appState === 'active' || appState === null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const sequence = useRef(0);
  const pending = useRef<{ controller: AbortController; promise: Promise<void> } | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  const run = useCallback((manual = false): Promise<void> => {
    if (!activeRef.current) return Promise.resolve();
    if (pending.current) return pending.current.promise;
    const controller = new AbortController();
    const request = ++sequence.current;
    setSnapshot(previous => ({ key, data: previous.key === key ? previous.data : undefined, error: null, refreshing: manual }));
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
    let onAbort: () => void = () => {};
    const promise = (async () => {
      try {
        const cancelled = new Promise<never>((_, reject) => {
          onAbort = () => reject(new Error('조회가 취소됐어요.'));
          controller.signal.addEventListener('abort', onAbort, { once: true });
        });
        const data = await Promise.race([load(controller.signal), cancelled]);
        if (!controller.signal.aborted && request === sequence.current) setSnapshot({ key, data, error: null, refreshing: false });
      } catch (failure) {
        if (request !== sequence.current || (controller.signal.aborted && !timedOut)) return;
        const error = timedOut ? new Error('조회 시간이 길어지고 있어요. 다시 시도해 주세요.')
          : failure instanceof Error ? failure : new Error('최신 정보를 불러오지 못했어요.');
        const unavailable = error instanceof ApiError && (error.status === 403 || error.status === 404);
        setSnapshot(previous => ({ key, data: !unavailable && previous.key === key ? previous.data : undefined, error, refreshing: false }));
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort', onAbort);
        if (request === sequence.current) pending.current = null;
      }
    })();
    pending.current = { controller, promise };
    return promise;
  }, [key, load]);

  const cancel = useCallback(() => {
    sequence.current++;
    pending.current?.controller.abort();
    pending.current = null;
  }, []);

  useEffect(() => {
    if (!active) return;
    const initial = setTimeout(() => { run(); }, debounceMs);
    const timer = setInterval(() => { run(); }, CATALOG_REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      cancel();
    };
  }, [active, run, debounceMs, cancel]);

  const refresh = useCallback(() => run(true), [run]);
  const current = snapshot.key === key ? snapshot : { key, data: undefined, error: null, refreshing: false };
  return { ...current, loading: enabled && current.data === undefined && current.error === null, refresh };
}
