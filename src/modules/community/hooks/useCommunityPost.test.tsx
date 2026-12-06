import ReactTestRenderer from 'react-test-renderer';
import { useCommunityPost } from './useCommunityPost';
import { fetchCommunityPost } from '../api/posts';

let focus: () => void = () => {};
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    focus = effect;
    require('react').useEffect(effect, [effect]);
  },
}));
jest.mock('../api/posts', () => ({ fetchCommunityPost: jest.fn(), fetchCommunityComments: jest.fn() }));
const fetchPost = fetchCommunityPost as jest.Mock;

test('refetches on return to the screen without dropping the shown post', async () => {
  fetchPost.mockResolvedValueOnce({ data: { id: 'p1', title: '처음' } });
  const seen: ReturnType<typeof useCommunityPost>['state'][] = [];
  function Probe() {
    seen.push(useCommunityPost('p1').state);
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<Probe />); });
  expect(fetchPost).toHaveBeenCalledTimes(1);
  expect(seen.at(-1)).toEqual({ status: 'ready', post: { id: 'p1', title: '처음' } });

  let resolve: (value: unknown) => void = () => {};
  fetchPost.mockReturnValueOnce(new Promise(r => (resolve = r)));
  await ReactTestRenderer.act(async () => focus());
  expect(seen.at(-1)).toEqual({ status: 'ready', post: { id: 'p1', title: '처음' } });

  await ReactTestRenderer.act(async () => resolve({ data: { id: 'p1', title: '수정됨' } }));
  expect(seen.at(-1)).toEqual({ status: 'ready', post: { id: 'p1', title: '수정됨' } });
});

test('a failed background refetch keeps the post on screen', async () => {
  fetchPost.mockReset();
  fetchPost.mockResolvedValueOnce({ data: { id: 'p2' } }).mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'NETWORK' }));
  let state: ReturnType<typeof useCommunityPost>['state'] = { status: 'loading' };
  function Probe() {
    state = useCommunityPost('p2').state;
    return null;
  }
  await ReactTestRenderer.act(async () => { ReactTestRenderer.create(<Probe />); });
  await ReactTestRenderer.act(async () => focus());
  expect(fetchPost).toHaveBeenCalledTimes(2);
  expect(state).toEqual({ status: 'ready', post: { id: 'p2' } });
});
