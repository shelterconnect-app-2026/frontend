import { apiFetch } from '../../../shared/lib/apiClient';
import type { Page, ShelterDiscoveryItem } from '../types';
import { collectPages } from '../../../shared/lib/collectPages';

// docs/personal-discovery-api.md — public, no login. Both coordinates together sort by
// distance; otherwise id order with distanceMeters null. The server never stores them.
export function fetchShelterDiscovery(params?: {
  q?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  limit?: number;
  cursor?: string;
}, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (params?.q) query.set('q', params.q);
  if (params?.region) query.set('region', params.region);
  if (params?.cursor) query.set('cursor', params.cursor);
  if (params?.latitude !== undefined && params?.longitude !== undefined) {
    query.set('latitude', String(params.latitude));
    query.set('longitude', String(params.longitude));
  }
  query.set('limit', String(params?.limit ?? 50));
  return apiFetch<Page<ShelterDiscoveryItem>>(`/v1/shelter-discovery?${query.toString()}`, { signal });
}

export function fetchAllShelterDiscovery(params: Parameters<typeof fetchShelterDiscovery>[0], signal: AbortSignal) {
  return collectPages(cursor => fetchShelterDiscovery({ ...params, cursor, limit: 50 }, signal), signal);
}
