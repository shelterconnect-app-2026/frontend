import ReactTestRenderer, { act } from 'react-test-renderer';
import { useSceneEntry } from './useSceneEntry';

let renderer: ReturnType<typeof ReactTestRenderer.create>;
let result: ReturnType<typeof useSceneEntry>;

function Probe({ ready = false, failed = false, focused = true }) {
  result = useSceneEntry(ready, failed, focused);
  return null;
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => {
  act(() => renderer.unmount());
  jest.useRealTimers();
});

test('waits for scene readiness, then keeps the playground visible during later refreshes', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe />); });
  expect(result).toEqual({ visible: true, failed: false });
  act(() => renderer.update(<Probe ready />));
  expect(result.visible).toBe(false);
  act(() => renderer.update(<Probe failed />));
  expect(result.visible).toBe(false);
});

test('does not add a minimum delay when all assets are already decoded', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe ready />); });
  expect(result.visible).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

test('a failed request exposes recovery immediately', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe failed />); });
  expect(result).toEqual({ visible: true, failed: true });
  expect(jest.getTimerCount()).toBe(0);
});

test('a stalled scene times out and still accepts assets that arrive later', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe />); });
  act(() => jest.advanceTimersByTime(44_999));
  expect(result.failed).toBe(false);
  act(() => jest.advanceTimersByTime(1));
  expect(result).toEqual({ visible: true, failed: true });
  act(() => renderer.update(<Probe ready />));
  expect(result.visible).toBe(false);
});

test('does not time out a scene while its route is hidden', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe focused={false} />); });
  act(() => jest.advanceTimersByTime(90_000));
  expect(result.failed).toBe(false);
  act(() => renderer.update(<Probe />));
  act(() => jest.advanceTimersByTime(45_000));
  expect(result.failed).toBe(true);
});

test('unmounting cancels the pending entry timer', () => {
  act(() => { renderer = ReactTestRenderer.create(<Probe />); });
  expect(jest.getTimerCount()).toBe(1);
  act(() => renderer.unmount());
  expect(jest.getTimerCount()).toBe(0);
});
