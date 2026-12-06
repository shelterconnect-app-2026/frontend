import { useMemo } from 'react';
import { fetchAllShelterDogs, fetchDogAssets, fetchDogBehavior } from '../api/shelters';
import { normalizeBehavior } from '../behaviorSettings';
import { ApiError } from '../../../shared/lib/apiClient';
import { mapConcurrent } from '../../../shared/lib/collectPages';
import { useForegroundResource } from '../../../shared/lib/useForegroundResource';
import type { DogAssetManifest, DogBehavior, DogSummary } from '../types';

const DEMO_BALL_PLAY = true;

export interface DogWithBehavior extends DogSummary {
  behavior: DogBehavior;
  /** Only a confirmed 404 uses bundled art. Other asset failures offer retry. */
  manifest: DogAssetManifest | null;
}

export type ShelterDogsState =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'ready'; dogs: DogWithBehavior[]; refreshError: boolean; retry: () => void };

export function createShelterDogLoader(shelterId: string) {
  let cached = new Map<string, DogWithBehavior>();
  let previous: DogWithBehavior[] = [];
  return async (signal: AbortSignal) => {
    const summaries = await fetchAllShelterDogs(shelterId, signal);
    let incomplete = false;
    const results = await mapConcurrent(summaries, async dog => {
      const existing = cached.get(dog.id);
      try {
        // Keep decoded approved art; recheck missing art so a newly approved sprite can appear.
        // Behavior and art are independent, so fetch them together.
        const [behavior, manifest] = await Promise.all([
          existing?.behavior ?? fetchDogBehavior(dog.id, signal).then(res => normalizeBehavior(res.data, { demoBallPlay: DEMO_BALL_PLAY })),
          existing?.manifest ?? fetchDogAssets(dog.id, signal).then(
            res => res.data,
            error => { if (error instanceof ApiError && error.status === 404) return null; throw error; },
          ),
        ]);
        if (existing && existing.manifest === manifest && existing.name === dog.name
          && existing.adoptionStatus === dog.adoptionStatus && existing.avatarKey === dog.avatarKey
          && JSON.stringify(existing.traitLabels) === JSON.stringify(dog.traitLabels)) return existing;
        return { ...dog, behavior, manifest };
      } catch {
        incomplete = true;
        return existing ? { ...existing, ...dog } : null;
      }
    }, signal);
    const dogs = results.filter((dog): dog is DogWithBehavior => dog !== null);
    cached = new Map(dogs.map(dog => [dog.id, dog]));
    // An unchanged catalog must not restart animation or reload every sprite sheet.
    if (dogs.length !== previous.length || dogs.some((dog, index) => dog !== previous[index])) previous = dogs;
    return { dogs: previous, incomplete };
  };
}

export function useShelterDogs(shelterId: string): ShelterDogsState {
  const load = useMemo(() => createShelterDogLoader(shelterId), [shelterId]);
  const resource = useForegroundResource(shelterId, load);
  if (resource.data !== undefined) return {
    status: 'ready', dogs: resource.data.dogs,
    refreshError: !!resource.error || resource.data.incomplete, retry: resource.refresh,
  };
  if (resource.error) return { status: 'error', message: resource.error.message, retry: resource.refresh };
  return { status: 'loading' };
}
