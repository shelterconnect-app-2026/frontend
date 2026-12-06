import { createShelterDogLoader } from './useShelterDogs';
import { fetchAllShelterDogs, fetchDogAssets, fetchDogBehavior } from '../api/shelters';
import { ApiError } from '../../../shared/lib/apiClient';
import type { DogSummary } from '../types';

jest.mock('../api/shelters', () => ({ fetchAllShelterDogs: jest.fn(), fetchDogAssets: jest.fn(), fetchDogBehavior: jest.fn() }));
jest.mock('../../../shared/lib/supabase', () => ({ supabase: null }));
const dog = (id: string): DogSummary => ({ id, shelterId: 's', species: 'DOG', name: id, adoptionStatus: 'AVAILABLE', avatarKey: id, traitLabels: [] });
const signal = () => new AbortController().signal;

beforeEach(() => {
  jest.resetAllMocks();
  (fetchDogBehavior as jest.Mock).mockResolvedValue({ data: { basis: 'CONFIRMED', settings: {} } });
  (fetchDogAssets as jest.Mock).mockImplementation(async (id: string) => ({ data: { id: `art-${id}` } }));
});

test('addition/removal updates the roster while existing metadata and art remain reusable', async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValueOnce([dog('a'), dog('b')]).mockResolvedValueOnce([dog('b'), dog('c')]);
  const first = await load(signal()); const next = await load(signal());
  expect(next.dogs.map(item => item.id)).toEqual(['b', 'c']);
  expect(next.dogs[0]).toBe(first.dogs[1]);
  expect((fetchDogAssets as jest.Mock).mock.calls.map(call => call[0])).toEqual(['a', 'b', 'c']);
  expect(fetchDogBehavior).toHaveBeenCalledTimes(3);
});

test('an unchanged snapshot retains its array identity instead of restarting the map effect', async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValue([dog('a')]);
  expect((await load(signal())).dogs).toBe((await load(signal())).dogs);
  expect(fetchDogAssets).toHaveBeenCalledTimes(1);
});

test('temporary new-dog asset failure offers retry and never uses an unrelated fallback', async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValue([dog('a')]);
  (fetchDogAssets as jest.Mock).mockRejectedValueOnce(new ApiError('UNAVAILABLE', '오류', '', 503));
  const failed = await load(signal());
  expect(failed.incomplete).toBe(true); expect(failed.dogs).toEqual([]);
  expect((await load(signal())).dogs[0].manifest).toMatchObject({ id: 'art-a' });
});

test('a 404-only fallback is checked again so newly approved dog art can appear', async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValue([dog('a')]);
  (fetchDogAssets as jest.Mock).mockRejectedValueOnce(new ApiError('NOT_FOUND', '', '', 404));
  expect((await load(signal())).dogs[0].manifest).toBeNull();
  expect((await load(signal())).dogs[0].manifest).toMatchObject({ id: 'art-a' });
});

test('a failed collection leaves the prior cache intact for the next retry', async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValueOnce([dog('a')]).mockRejectedValueOnce(new Error('page failed')).mockResolvedValueOnce([dog('a')]);
  const first = await load(signal());
  await expect(load(signal())).rejects.toThrow('page failed');
  expect((await load(signal())).dogs).toBe(first.dogs);
});

test("behavior and art for a dog are requested together, not one after the other", async () => {
  const load = createShelterDogLoader('s');
  (fetchAllShelterDogs as jest.Mock).mockResolvedValue([dog('a')]);
  let releaseBehavior!: () => void;
  (fetchDogBehavior as jest.Mock).mockReturnValue(new Promise(resolve => {
    releaseBehavior = () => resolve({ data: { basis: 'CONFIRMED', settings: {} } });
  }));
  const pending = load(signal());
  await new Promise<void>(resolve => setImmediate(() => resolve()));
  expect(fetchDogAssets).toHaveBeenCalledWith('a', expect.anything()); // started while behavior is still in flight
  releaseBehavior();
  expect((await pending).dogs[0].manifest).toMatchObject({ id: 'art-a' });
});
