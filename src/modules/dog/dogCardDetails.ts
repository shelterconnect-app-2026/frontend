import { fetchDog } from './api/shelters';
import { displayDogIntroduction } from './displayDogIntroduction';

export type DogCardDetails = { trait: string | null; intro: string };

// The saved-dogs list has no trait/intro, so list cards fetch `/v1/dogs/{id}`. Cards mount and
// unmount as lists scroll and the same dog shows up in several lists — fetch each dog once.
const details = new Map<string, DogCardDetails>();
const inflight = new Map<string, Promise<DogCardDetails>>();

export function cachedDogCardDetails(dogId: string): DogCardDetails | undefined {
  return details.get(dogId);
}

export function loadDogCardDetails(dogId: string): Promise<DogCardDetails> {
  const known = details.get(dogId);
  if (known) return Promise.resolve(known);
  let request = inflight.get(dogId);
  if (!request) {
    request = fetchDog(dogId).then(
      ({ data }) => {
        const value = { trait: data.traitLabels[0] ?? null, intro: displayDogIntroduction(data.introduction, data.name) };
        details.set(dogId, value);
        inflight.delete(dogId);
        return value;
      },
      err => {
        inflight.delete(dogId);
        throw err;
      },
    );
    inflight.set(dogId, request);
  }
  return request;
}
