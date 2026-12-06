import ReactTestRenderer from 'react-test-renderer';
import { useImage } from '@shopify/react-native-skia';
import { useCachedImage } from './useCachedImage';

jest.mock('@shopify/react-native-skia', () => ({ useImage: jest.fn((source: unknown) => (source ? { decoded: source } : null)) }));

test('cards drawing the same bundled image share one decode', async () => {
  function Card() {
    useCachedImage(7);
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<><Card /></>); });
  (useImage as jest.Mock).mockClear();
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<><Card /><Card /><Card /></>); });
  expect((useImage as jest.Mock).mock.calls.every(([source]) => source === null)).toBe(true);
});
