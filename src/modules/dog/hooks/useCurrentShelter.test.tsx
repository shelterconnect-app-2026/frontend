import ReactTestRenderer from 'react-test-renderer';
import { useCurrentShelter } from './useCurrentShelter';
import { fetchCurrentShelterPreference, updateCurrentShelterPreference } from '../api/preferences';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]) }));
jest.mock('../../../shared/lib/useAuthSession', () => ({ useAuthSession: () => ({ status: 'signedIn' }) }));
jest.mock('../api/preferences', () => ({
  fetchCurrentShelterPreference: jest.fn(async () => ({ data: { currentShelterId: 's1' } })),
  updateCurrentShelterPreference: jest.fn(async () => undefined),
}));

test('screens share one current-shelter request and see a change at once', async () => {
  const seen: Record<string, ReturnType<typeof useCurrentShelter>> = {};
  function Probe({ name }: { name: string }) {
    seen[name] = useCurrentShelter();
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<><Probe name="home" /><Probe name="tab" /></>); });
  expect(fetchCurrentShelterPreference).toHaveBeenCalledTimes(1);
  expect(seen.home.state).toEqual({ status: 'ready', shelterId: 's1' });

  await ReactTestRenderer.act(async () => { await seen.tab.setCurrentShelter('s2'); });
  expect(updateCurrentShelterPreference).toHaveBeenCalledWith('s2');
  expect(seen.home.state).toEqual({ status: 'ready', shelterId: 's2' });
});
