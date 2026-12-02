import { createShelterEntranceLoader } from './useShelterEntrance';
import { fetchDogAssets, fetchShelterDetail, fetchShelterDogs } from '../api/shelters';

jest.mock('../api/shelters', () => ({ fetchDogAssets: jest.fn(), fetchShelterDetail: jest.fn(), fetchShelterDogs: jest.fn() }));
jest.mock('./useCurrentShelter', () => ({ useCurrentShelter: jest.fn() }));
jest.mock('../../../shared/lib/supabase', () => ({ supabase: null }));

test('the same selected shelter gets a new dog count and preview membership without repeated old-art requests', async () => {
  (fetchShelterDetail as jest.Mock).mockResolvedValueOnce({ data: { id: 's', dogCount: 2 } }).mockResolvedValueOnce({ data: { id: 's', dogCount: 3 } });
  (fetchShelterDogs as jest.Mock).mockResolvedValueOnce({ data: [{ id: 'a' }, { id: 'b' }] }).mockResolvedValueOnce({ data: [{ id: 'b' }, { id: 'c' }] });
  (fetchDogAssets as jest.Mock).mockImplementation(async (id: string) => ({ data: { id: `art-${id}` } }));
  const load = createShelterEntranceLoader('s');
  const first = await load(new AbortController().signal); const next = await load(new AbortController().signal);
  expect(first.shelter.dogCount).toBe(2); expect(next.shelter.dogCount).toBe(3);
  expect(next.dogs.map(dog => dog.id)).toEqual(['b', 'c']);
  expect((fetchDogAssets as jest.Mock).mock.calls.map(call => call[0])).toEqual(['a', 'b', 'c']);
  expect(fetchShelterDetail).toHaveBeenCalledTimes(2);
});
