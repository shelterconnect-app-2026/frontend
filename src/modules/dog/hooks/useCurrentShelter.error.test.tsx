import ReactTestRenderer from 'react-test-renderer';
import { useCurrentShelter } from './useCurrentShelter';
import { fetchCurrentShelterPreference } from '../api/preferences';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]) }));
jest.mock('../../../shared/lib/useAuthSession', () => ({ useAuthSession: () => ({ status: 'signedIn' }) }));
jest.mock('../api/preferences', () => ({ fetchCurrentShelterPreference: jest.fn(), updateCurrentShelterPreference: jest.fn() }));

test('a failed first lookup is an unknown selection, not "no shelter", and can be retried', async () => {
  (fetchCurrentShelterPreference as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { currentShelterId: 's9' } });
  let seen!: ReturnType<typeof useCurrentShelter>;
  function Probe() {
    seen = useCurrentShelter();
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<Probe />); });
  expect(seen.state).toEqual({ status: 'error' });

  await ReactTestRenderer.act(async () => { seen.retry(); });
  expect(seen.state).toEqual({ status: 'ready', shelterId: 's9' });
});
