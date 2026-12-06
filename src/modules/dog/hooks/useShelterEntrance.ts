import { useMemo } from 'react';
import { fetchDogAssets, fetchShelterDetail, fetchShelterDogs } from '../api/shelters';
import { useCurrentShelter } from './useCurrentShelter';
import { ApiError } from '../../../shared/lib/apiClient';
import { useForegroundResource } from '../../../shared/lib/useForegroundResource';
import type { DogAssetManifest } from '../types';

export interface EntranceDog { id: string; manifest: DogAssetManifest }

export function createShelterEntranceLoader(shelterId: string | null) {
  const manifests = new Map<string, DogAssetManifest>();
  let previous: EntranceDog[] = [];
  return async (signal: AbortSignal) => {
    if (!shelterId) throw new Error('보호소를 선택해 주세요.');
    const [detail, page] = await Promise.all([
      fetchShelterDetail(shelterId, signal), fetchShelterDogs(shelterId, { limit: 2 }, signal),
    ]);
    const loaded = await Promise.all(page.data.map(async dog => {
      let manifest = manifests.get(dog.id);
      if (!manifest) {
        try { manifest = (await fetchDogAssets(dog.id, signal)).data; }
        catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
      }
      return { id: dog.id, manifest };
    }));
    if (signal.aborted) throw new Error('조회가 취소됐어요.');
    const dogs = loaded.filter((dog): dog is EntranceDog => dog !== null);
    manifests.clear();
    for (const dog of dogs) manifests.set(dog.id, dog.manifest);
    if (dogs.length !== previous.length || dogs.some((dog, i) => dog.id !== previous[i].id || dog.manifest !== previous[i].manifest)) previous = dogs;
    return { shelter: detail.data, dogs: previous };
  };
}

export function useShelterEntrance() {
  const { state, retry: retrySelection } = useCurrentShelter();
  const shelterId = state.status === 'ready' ? state.shelterId : null;
  const load = useMemo(() => createShelterEntranceLoader(shelterId), [shelterId]);
  const resource = useForegroundResource(shelterId ?? 'none', load, { enabled: !!shelterId });
  return { ...resource, shelterId, selectionLoading: state.status === 'loading', selectionError: state.status === 'error', retrySelection };
}
