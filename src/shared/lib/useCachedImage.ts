import { useImage, type SkImage } from '@shopify/react-native-skia';

const decoded = new Map<number, SkImage>();

/** useImage for bundled (`require`) art drawn in many list items: decoded once, then shared,
 * instead of every card decoding its own copy. */
export function useCachedImage(source: number): SkImage | null {
  const cached = decoded.get(source) ?? null;
  const image = useImage(cached ? null : source);
  if (image && !cached) decoded.set(source, image);
  return cached ?? image;
}
