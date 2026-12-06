import { Skia } from '@shopify/react-native-skia';
import { loadDogIdleArt } from './dogAssetPreviewCache';
import { fetchDogAssets } from './shelters';

jest.mock('./shelters', () => ({ fetchDogAssets: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({
  Skia: { Data: { fromURI: jest.fn(async () => 'bytes') }, Image: { MakeImageFromEncoded: jest.fn(() => ({ id: 'image' })) } },
}));

const clip = { spritesheetUrl: 'https://x/idle.png', frames: [{ x: 0, y: 0, width: 1, height: 1 }] };

test('concurrent and later callers share one download of the idle sprite', async () => {
  (fetchDogAssets as jest.Mock).mockResolvedValue({ data: { animations: { IDLE: clip } } });
  const [a, b] = await Promise.all([loadDogIdleArt('d1'), loadDogIdleArt('d1')]);
  const c = await loadDogIdleArt('d1');
  expect(a).toBe(b);
  expect(c).toBe(a);
  expect(fetchDogAssets).toHaveBeenCalledTimes(1);
  expect(Skia.Data.fromURI).toHaveBeenCalledTimes(1);
});
