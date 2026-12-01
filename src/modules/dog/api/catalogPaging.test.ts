import { apiFetch } from '../../../shared/lib/apiClient';
import { fetchAllShelterDiscovery } from './discovery';
import { fetchAllShelterDogs } from './shelters';

jest.mock('../../../shared/lib/apiClient', () => ({ apiFetch: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

test('discovery follows its nextCursor and carries search, region and coordinates to every page', async () => {
  const signal = new AbortController().signal;
  (apiFetch as jest.Mock).mockResolvedValueOnce({ data: Array.from({ length: 50 }, (_, i) => ({ id: `s${i}` })), nextCursor: 'next' })
    .mockResolvedValueOnce({ data: [{ id: 's50' }], nextCursor: null });
  const shelters = await fetchAllShelterDiscovery({ q: '보호소', region: '강원', latitude: 37, longitude: 127 }, signal);
  expect(shelters).toHaveLength(51);
  const [path, options] = (apiFetch as jest.Mock).mock.calls[1];
  const query = new URL(`https://api.invalid${path}`).searchParams;
  expect(query.get('q')).toBe('보호소'); expect(query.get('region')).toBe('강원');
  expect(query.get('latitude')).toBe('37'); expect(query.get('longitude')).toBe('127');
  expect(query.get('cursor')).toBe('next'); expect(options.signal).toBe(signal);
});

test('dogs beyond the former first-20 cap and beyond the first server page are included', async () => {
  (apiFetch as jest.Mock).mockResolvedValueOnce({ data: Array.from({ length: 50 }, (_, i) => ({ id: `d${i}`, name: '믹스견' })), nextCursor: 'page2' })
    .mockResolvedValueOnce({ data: [{ id: 'd50', name: '비글' }], nextCursor: null });
  const dogs = await fetchAllShelterDogs('shelter', new AbortController().signal);
  expect(dogs).toHaveLength(51); expect(dogs[20].id).toBe('d20'); expect(dogs[50].id).toBe('d50');
  expect((apiFetch as jest.Mock).mock.calls[1][0]).toContain('cursor=page2');
});
