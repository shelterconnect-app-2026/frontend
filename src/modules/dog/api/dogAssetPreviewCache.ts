import { Skia, type SkImage } from '@shopify/react-native-skia';
import type { DogAssetClip, DogAssetManifest } from '../types';
import { fetchDogAssets } from './shelters';

export interface DogArtFrame { image: SkImage; clip: DogAssetClip }

export interface DogPreviewArt {
  idle: DogArtFrame | null;
  travel: DogArtFrame | null;
}

const MAX_CACHED_DOGS = 24;
const previews = new Map<string, DogPreviewArt>();

/** Keep only the selected dog's idle and travel sheets for the immediate chat transition. */
export function cacheDogPreviewArt(
  dogId: string,
  manifest: DogAssetManifest,
  sheets: Record<string, SkImage | null>,
) {
  const idleClip = manifest.mapDirections?.DOWN?.IDLE ?? manifest.animations.IDLE;
  const travelClip = manifest.mapDirections?.RIGHT?.RUN ?? manifest.mapDirections?.RIGHT?.WALK
    ?? manifest.animations.RUN ?? manifest.animations.WALK;
  const idleImage = idleClip ? sheets[idleClip.spritesheetUrl] : null;
  const travelImage = travelClip ? sheets[travelClip.spritesheetUrl] : null;

  remember(dogId, {
    idle: idleClip && idleImage ? { image: idleImage, clip: idleClip } : null,
    travel: travelClip && travelImage ? { image: travelImage, clip: travelClip } : null,
  });
}

/** Home's entrance card decodes the idle sheet itself; share it with chat and profile. */
export function cacheDogIdleArt(dogId: string, idle: DogArtFrame) {
  remember(dogId, { idle, travel: previews.get(dogId)?.travel ?? null });
}

const pendingIdle = new Map<string, Promise<DogArtFrame | null>>();

/** The dog's idle sprite for chat and profile: reused from the cache, otherwise downloaded and
 * decoded once (concurrent callers share the same request). Throws when the art can't load. */
export function loadDogIdleArt(dogId: string): Promise<DogArtFrame | null> {
  const cached = getDogPreviewArt(dogId)?.idle;
  if (cached) return Promise.resolve(cached);
  let pending = pendingIdle.get(dogId);
  if (!pending) {
    pending = (async () => {
      const { data: manifest } = await fetchDogAssets(dogId);
      const clip = manifest.mapDirections?.DOWN?.IDLE ?? manifest.animations.IDLE;
      if (!clip?.frames.length) return null;
      const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(clip.spritesheetUrl));
      if (!image) return null;
      const idle = { image, clip };
      cacheDogIdleArt(dogId, idle);
      return idle;
    })().finally(() => pendingIdle.delete(dogId));
    pendingIdle.set(dogId, pending);
  }
  return pending;
}

function remember(dogId: string, art: DogPreviewArt) {
  previews.delete(dogId);
  previews.set(dogId, art);
  while (previews.size > MAX_CACHED_DOGS) {
    const oldestDogId = previews.keys().next().value;
    if (!oldestDogId) break;
    previews.delete(oldestDogId);
  }
}

export function getDogPreviewArt(dogId: string): DogPreviewArt | null {
  const cached = previews.get(dogId);
  if (!cached) return null;
  previews.delete(dogId);
  previews.set(dogId, cached);
  return cached;
}
