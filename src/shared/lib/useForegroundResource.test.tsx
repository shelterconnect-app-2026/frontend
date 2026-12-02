import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';
import { ApiError } from './apiClient';
import { CATALOG_REFRESH_MS, useForegroundResource } from './useForegroundResource';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('./supabase', () => ({ supabase: null }));

type Load = (signal: AbortSignal) => Promise<string[]>;
let current!: ReturnType<typeof useForegroundResource<string[]>>;
let tree: ReturnType<typeof ReactTestRenderer.create> | undefined;
const listeners = new Set<(state: AppStateStatus) => void>();

function Probe({ resourceKey = 'shelter', load }: { resourceKey?: string; load: Load }) {
  current = useForegroundResource(resourceKey, load);
  return null;
}
async function advance(ms = 0) { await ReactTestRenderer.act(async () => { jest.advanceTimersByTime(ms); }); }
async function mount(load: Load) {
  await ReactTestRenderer.act(async () => { tree = ReactTestRenderer.create(<Probe load={load} />); });
  await advance();
}
async function appState(state: AppStateStatus) {
  await ReactTestRenderer.act(async () => { listeners.forEach(listener => listener(state)); });
  await advance();
}

beforeEach(() => {
  jest.useFakeTimers(); mockFocused = true; listeners.clear();
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener as (state: AppStateStatus) => void);
    return { remove: () => { listeners.delete(listener as (state: AppStateStatus) => void); } };
  });
});
afterEach(async () => {
  await ReactTestRenderer.act(async () => { tree?.unmount(); });
  tree = undefined; jest.restoreAllMocks(); jest.useRealTimers();
});

test('a visible catalog gets additions and removals without switching to the loading screen', async () => {
  const load = jest.fn().mockResolvedValueOnce(['a', 'b']).mockResolvedValueOnce(['b', 'c']);
  await mount(load);
  expect(current.data).toEqual(['a', 'b']);
  await advance(CATALOG_REFRESH_MS);
  expect(current.data).toEqual(['b', 'c']);
  expect(current.loading).toBe(false);
  expect(current.refreshing).toBe(false);
});

test('blur stops polling; returning to the same screen immediately revalidates', async () => {
  const load = jest.fn().mockResolvedValue(['a']);
  await mount(load);
  mockFocused = false;
  await ReactTestRenderer.act(async () => { tree!.update(<Probe load={load} />); });
  await advance(CATALOG_REFRESH_MS * 3);
  expect(load).toHaveBeenCalledTimes(1);
  mockFocused = true;
  await ReactTestRenderer.act(async () => { tree!.update(<Probe load={load} />); });
  await advance();
  expect(load).toHaveBeenCalledTimes(2);
});

test('background requests stop and resuming revalidates even without a tab change', async () => {
  const load = jest.fn().mockResolvedValue(['a']);
  await mount(load);
  await appState('background');
  await advance(CATALOG_REFRESH_MS * 3);
  expect(load).toHaveBeenCalledTimes(1);
  await appState('active');
  expect(load).toHaveBeenCalledTimes(2);
});

test('background failure keeps the previous result and manual retry recovers', async () => {
  const load = jest.fn().mockResolvedValueOnce(['a']).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(['b']);
  await mount(load);
  await advance(CATALOG_REFRESH_MS);
  expect(current.data).toEqual(['a']);
  expect(current.error?.message).toBe('offline');
  expect(current.loading).toBe(false);
  await ReactTestRenderer.act(async () => { await current.refresh(); });
  expect(current.data).toEqual(['b']);
  expect(current.error).toBeNull();
});

test('a confirmed unavailable shelter clears the stale public data', async () => {
  const load = jest.fn().mockResolvedValueOnce(['a']).mockRejectedValueOnce(new ApiError('NOT_FOUND', '비공개', '', 404));
  await mount(load); await advance(CATALOG_REFRESH_MS);
  expect(current.data).toBeUndefined();
  expect(current.error).toBeInstanceOf(ApiError);
});

test('a late response from a previous shelter cannot overwrite the new shelter', async () => {
  let finishOld!: (items: string[]) => void;
  const oldLoad = jest.fn((_signal: AbortSignal) => new Promise<string[]>(resolve => { finishOld = resolve; }));
  await mount(oldLoad);
  const oldSignal = oldLoad.mock.calls[0][0];
  const nextLoad = jest.fn().mockResolvedValue(['new']);
  await ReactTestRenderer.act(async () => { tree!.update(<Probe resourceKey="next" load={nextLoad} />); });
  await advance();
  await ReactTestRenderer.act(async () => { finishOld(['old']); });
  expect(oldSignal.aborted).toBe(true);
  expect(current.data).toEqual(['new']);
});

test('poll and repeated manual refresh never overlap an in-flight request', async () => {
  let finish!: (items: string[]) => void;
  const load = jest.fn(() => new Promise<string[]>(resolve => { finish = resolve; }));
  await mount(load); await advance(CATALOG_REFRESH_MS);
  let first!: Promise<void>; let second!: Promise<void>;
  await ReactTestRenderer.act(async () => { first = current.refresh(); second = current.refresh(); });
  expect(first).toBe(second); expect(load).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async () => { finish(['a']); await first; });
  expect(current.data).toEqual(['a']);
});

test('a loader that ignores abort still times out and can recover on the next poll', async () => {
  const load = jest.fn().mockImplementationOnce(() => new Promise(() => {})).mockResolvedValue(['recovered']);
  await mount(load); await advance(45_000);
  expect(current.error?.message).toContain('조회 시간');
  await advance(15_000);
  expect(current.data).toEqual(['recovered']);
});

test('unmount cancels pending requests, timers and app-state listeners', async () => {
  const load = jest.fn((_signal: AbortSignal) => new Promise<string[]>(() => {}));
  await mount(load);
  const signal = load.mock.calls[0][0];
  await ReactTestRenderer.act(async () => { tree!.unmount(); }); tree = undefined;
  await advance(CATALOG_REFRESH_MS * 3);
  expect(signal.aborted).toBe(true); expect(listeners.size).toBe(0); expect(load).toHaveBeenCalledTimes(1);
});
