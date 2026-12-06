import ReactTestRenderer from 'react-test-renderer';
import { useShelterDiscovery, type DiscoveryQuery } from './useShelterDiscovery';
import { fetchShelterDiscovery } from '../api/discovery';

jest.mock('../api/discovery', () => ({ fetchShelterDiscovery: jest.fn() }));

const shelter = (id: string) => ({ id, name: id, region: '강원' });
const pages: Record<string, { data: ReturnType<typeof shelter>[]; nextCursor: string | null }> = {
  first: { data: [shelter('a'), shelter('b')], nextCursor: 'c2' },
  c2: { data: [shelter('b'), shelter('c')], nextCursor: null },
};

beforeEach(() => {
  (fetchShelterDiscovery as jest.Mock).mockReset().mockImplementation(async (params: { cursor?: string }) => pages[params.cursor ?? 'first']);
});

async function render(query: DiscoveryQuery) {
  let result!: ReturnType<typeof useShelterDiscovery>;
  function Probe() {
    result = useShelterDiscovery(query);
    return null;
  }
  let tree!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(async () => { tree = ReactTestRenderer.create(<Probe />); });
  return { get: () => result, tree };
}

test('loads only the first page, then appends the next page on demand without duplicates', async () => {
  const view = await render({ q: '', region: null, coords: null });
  const first = view.get().state;
  expect(first.status === 'ready' && first.shelters.map(s => s.id)).toEqual(['a', 'b']);
  expect(first.status === 'ready' && first.hasMore).toBe(true);
  expect(fetchShelterDiscovery).toHaveBeenCalledTimes(1);

  await ReactTestRenderer.act(async () => { view.get().loadMore(); });
  const next = view.get().state;
  expect(next.status === 'ready' && next.shelters.map(s => s.id)).toEqual(['a', 'b', 'c']);
  expect(next.status === 'ready' && next.hasMore).toBe(false);

  await ReactTestRenderer.act(async () => { view.get().loadMore(); });
  expect(fetchShelterDiscovery).toHaveBeenCalledTimes(2); // no more pages to ask for
  await ReactTestRenderer.act(async () => { view.tree.unmount(); });
});

test('name order fetches the whole catalog because the server cannot sort by name', async () => {
  const view = await render({ q: '', region: null, coords: null, all: true });
  const state = view.get().state;
  expect(state.status === 'ready' && state.shelters.map(s => s.id)).toEqual(['a', 'b', 'c']);
  expect(state.status === 'ready' && state.hasMore).toBe(false);
  await ReactTestRenderer.act(async () => { view.tree.unmount(); });
});
