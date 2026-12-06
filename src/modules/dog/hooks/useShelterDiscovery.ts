import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchShelterDiscovery } from '../api/discovery';
import { collectPages } from '../../../shared/lib/collectPages';
import type { ShelterDiscoveryItem } from '../types';

const PAGE_SIZE = 50;

export type ShelterDiscoveryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
    status: 'ready'; shelters: ShelterDiscoveryItem[]; hasMore: boolean;
    refreshing: boolean; loadingMore: boolean; refreshError: boolean;
  };

export interface DiscoveryQuery {
  q: string;
  region: string | null;
  coords: { latitude: number; longitude: number } | null;
  /** The server can't sort by name, so name order needs the whole catalog. */
  all?: boolean;
}

type Mode = 'reset' | 'refresh' | 'more';

/** One page at a time (infinite scroll); no background polling — pull to refresh instead. */
export function useShelterDiscovery({ q, region, coords, all = false }: DiscoveryQuery) {
  const search = q.trim();
  const latitude = coords?.latitude;
  const longitude = coords?.longitude;
  const params = useMemo(
    () => ({ q: search || undefined, region: region ?? undefined, latitude, longitude }),
    [search, region, latitude, longitude],
  );
  const [state, setState] = useState<ShelterDiscoveryState>({ status: 'loading' });
  const cursor = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const load = useCallback((mode: Mode) => {
    if (mode === 'more' && (!cursor.current || request.current)) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState(prev => mode === 'reset' || prev.status !== 'ready'
      ? { status: 'loading' }
      : { ...prev, refreshing: mode === 'refresh', loadingMore: mode === 'more' });

    const page = all && mode !== 'more'
      ? collectPages(next => fetchShelterDiscovery({ ...params, cursor: next, limit: PAGE_SIZE }, controller.signal), controller.signal)
        .then(data => ({ data, nextCursor: null }))
      : fetchShelterDiscovery({ ...params, cursor: mode === 'more' ? cursor.current ?? undefined : undefined, limit: PAGE_SIZE }, controller.signal);

    page.then(result => {
      if (controller.signal.aborted) return;
      cursor.current = result.nextCursor;
      setState(prev => {
        const before = mode === 'more' && prev.status === 'ready' ? prev.shelters : [];
        const seen = new Set(before.map(shelter => shelter.id));
        return {
          status: 'ready', shelters: [...before, ...result.data.filter(shelter => !seen.has(shelter.id))],
          hasMore: !!result.nextCursor, refreshing: false, loadingMore: false, refreshError: false,
        };
      });
    }, (error: unknown) => {
      if (controller.signal.aborted) return;
      setState(prev => prev.status === 'ready'
        ? { ...prev, refreshing: false, loadingMore: false, refreshError: true }
        : { status: 'error', message: error instanceof Error ? error.message : '보호소 목록을 불러오지 못했어요.' });
    }).finally(() => {
      if (request.current === controller) request.current = null;
    });
  }, [params, all]);

  useEffect(() => {
    // Debounce typing only; other changes load right away.
    if (!search) load('reset');
    const timer = search ? setTimeout(() => load('reset'), 300) : undefined;
    return () => {
      clearTimeout(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [load, search]);

  const reload = useCallback(() => load('refresh'), [load]);
  const loadMore = useCallback(() => load('more'), [load]);
  return { state, reload, loadMore };
}
