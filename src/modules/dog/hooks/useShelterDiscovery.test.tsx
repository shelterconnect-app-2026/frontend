import { useEffect, useState } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { useShelterDiscovery } from './useShelterDiscovery';

const mockShelters = [{ id: 's', region: '강원' }];
jest.mock('../../../shared/lib/useForegroundResource', () => ({
  useForegroundResource: () => ({ data: mockShelters, refreshing: false, error: null, refresh: jest.fn() }),
}));
jest.mock('../api/discovery', () => ({ fetchAllShelterDiscovery: jest.fn() }));

test('region derivation does not loop when the parent updates state after a ready result', async () => {
  let renders = 0;
  function Probe() {
    const { state } = useShelterDiscovery({ q: '', region: null, coords: null });
    const [_regions, setRegions] = useState<string[]>([]);
    renders++;
    if (renders > 10) throw new Error('unstable catalog state caused a render loop');
    useEffect(() => {
      if (state.status === 'ready') setRegions(state.shelters.map(shelter => shelter.region));
    }, [state]);
    return null;
  }
  let tree!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(async () => { tree = ReactTestRenderer.create(<Probe />); });
  expect(renders).toBe(2);
  await ReactTestRenderer.act(async () => { tree.unmount(); });
});
