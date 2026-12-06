import { useMemo } from 'react';
import { useImage } from '@shopify/react-native-skia';
import type { SkImage } from '@shopify/react-native-skia';

/**
 * Loads every prop image for a map in one fixed-size pass. `propImages` comes from a
 * generated, module-level constant (see scripts/gen-map-assets.mjs) so its key count
 * never changes across renders — calling useImage in this loop is safe even though
 * react-hooks/rules-of-hooks can't prove that statically.
 */
export function usePropImages(propImages: Record<string, number>, onError?: (error: Error) => void): Record<string, SkImage | null> {
  const ids = Object.keys(propImages);
  // eslint-disable-next-line react-hooks/rules-of-hooks -- see doc comment above
  const images = ids.map(id => useImage(propImages[id], onError));
  // Same object until an image actually changes, so the game can keep its prop layer memoized.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fixed-length list, see above
  return useMemo(() => Object.fromEntries(ids.map((id, i) => [id, images[i]])), images);
}
