import { useCallback, useMemo } from 'react';
import { fetchAllShelterDiscovery } from '../api/discovery';
import { useForegroundResource } from '../../../shared/lib/useForegroundResource';
import type { ShelterDiscoveryItem } from '../types';

export type ShelterDiscoveryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; shelters: ShelterDiscoveryItem[]; refreshing: boolean; refreshError: boolean };

export interface DiscoveryQuery {
  q: string;
  region: string | null;
  coords: { latitude: number; longitude: number } | null;
}

export function useShelterDiscovery({ q, region, coords }: DiscoveryQuery) {
  const latitude = coords?.latitude;
  const longitude = coords?.longitude;
  const search = q.trim();
  const key = JSON.stringify([search, region, latitude, longitude]);
  const load = useCallback((signal: AbortSignal) => fetchAllShelterDiscovery({
    q: search || undefined, region: region ?? undefined, latitude, longitude,
  }, signal), [search, region, latitude, longitude]);
  const resource = useForegroundResource(key, load, { debounceMs: search ? 300 : 0 });
  const state = useMemo<ShelterDiscoveryState>(() => resource.data !== undefined
    ? { status: 'ready', shelters: resource.data, refreshing: resource.refreshing, refreshError: !!resource.error }
    : resource.error ? { status: 'error', message: resource.error.message } : { status: 'loading' },
  [resource.data, resource.refreshing, resource.error]);
  return { state, reload: resource.refresh };
}
