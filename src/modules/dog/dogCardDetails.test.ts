import { cachedDogCardDetails, loadDogCardDetails } from './dogCardDetails';
import { fetchDog } from './api/shelters';

jest.mock('./api/shelters', () => ({
  fetchDog: jest.fn(async (id: string) => ({ data: { name: '보리', traitLabels: ['순해요'], introduction: `${id} 소개` } })),
}));

test('cards for the same dog share one profile request', async () => {
  const [a, b] = await Promise.all([loadDogCardDetails('d1'), loadDogCardDetails('d1')]);
  await loadDogCardDetails('d1');
  expect(fetchDog).toHaveBeenCalledTimes(1);
  expect(a).toBe(b);
  expect(cachedDogCardDetails('d1')?.trait).toBe('순해요');
});

test('a failed request is retried next time', async () => {
  (fetchDog as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await expect(loadDogCardDetails('d2')).rejects.toThrow('offline');
  await expect(loadDogCardDetails('d2')).resolves.toMatchObject({ trait: '순해요' });
});
