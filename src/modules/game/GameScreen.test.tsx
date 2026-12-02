import ReactTestRenderer, { act } from 'react-test-renderer';
import { AppState } from 'react-native';
import { GameScreen } from './GameScreen';
import { DogSprite } from './core/entities/DogSprite';
import type { DogWithBehavior } from '../dog/hooks/useShelterDogs';

let mockFocused = true;
let mockCatalog: { status: 'ready'; dogs: DogWithBehavior[]; refreshError?: boolean; retry?: () => void };
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
  useNavigation: () => ({ goBack: jest.fn() }),
  useRoute: () => ({ params: { shelterId: 'shelter', shelterName: '보호소' } }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@shopify/react-native-skia', () => {
  const { View, Text } = require('react-native');
  return { Canvas: View, Group: View, Image: View, RoundedRect: View, Text,
    FilterMode: { Nearest: 0 }, useImage: () => 'decoded', matchFont: () => ({ measureText: () => ({ width: 60 }) }) };
});
jest.mock('./core/assets/maps/sunnyMeadow', () => ({
  groundImage: 1, grassSheet: 1, reedsSheet: 1, waterFullMapFrames: Array(8).fill(1), propImages: {},
  mapLayout: { spawn: { x: 320, y: 384 }, slots: [{ x: 240, y: 340 }], width: 640, height: 640,
    bounds: { left: 0, top: 0, right: 640, bottom: 640 }, obstacles: [], objects: [], environment: { plants: [] } },
}));
jest.mock('./core/assets/character/playerWalk', () => ({ PLAYER_FRAME_SIZE: 32, PLAYER_SHEET_COLS: 8, PLAYER_WALK_ROW: 0, playerWalkSheet: 1 }));
jest.mock('./core/assets/character/playerActions', () => ({ PLAYER_ACTION_CELL: 32, PLAYER_ACTION_FRAMES: 8, PLAYER_ACTION_MS: {}, PLAYER_ACTION_ROW: {}, playerActionsSheet: 1 }));
jest.mock('./core/assets/dog/dogWalkAtlas', () => ({ DOG_IDENTITY_COUNT: 1 }));
jest.mock('./core/assets/dog/real-v1/localManifest', () => ({ localDogAssetManifest: {} }));
jest.mock('./core/assets/usePropImages', () => ({ usePropImages: () => ({}) }));
jest.mock('./core/assets/loadDogSheets', () => ({ loadFreshDogSheets: async (manifest: unknown) => ({ manifest, sheets: { 'test:atlas': {} } }) }));
jest.mock('./core/entities/DogSprite', () => ({ DogSprite: () => null }));
jest.mock('./core/entities/SpriteFrame', () => ({ SpriteFrame: () => null }));
jest.mock('./core/entities/BallSprite', () => ({ BallSprite: () => null }));
jest.mock('./input/Joystick', () => ({ Joystick: () => null }));
jest.mock('./components/ShelterEntryLoading', () => ({ ShelterEntryLoading: () => null }));
jest.mock('../dog/hooks/useShelterDogs', () => ({ useShelterDogs: () => mockCatalog }));
jest.mock('../dog/api/dogAssetPreviewCache', () => ({ cacheDogPreviewArt: jest.fn() }));
jest.mock('../dog/api/shelters', () => ({ fetchDogAssets: jest.fn() }));

let renderer: ReturnType<typeof ReactTestRenderer.create>;
let frames: Map<number, (timestamp: number) => void>;
let appStateChanged: (value: string) => void;
let frameNumber = 0;

beforeEach(() => {
  mockFocused = true;
  frames = new Map();
  jest.useFakeTimers();
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    appStateChanged = listener as (value: string) => void;
    return { remove: jest.fn() };
  });
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => {
    frames.set(++frameNumber, callback);
    return frameNumber;
  });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(id => { if (id != null) frames.delete(id); });
  const frame = { x: 0, y: 0, width: 40, height: 40, durationMs: 100 };
  const clip = { spritesheetUrl: 'test:atlas', frameCount: 1, loop: true, holdLastFrame: false, returnToIdle: 'DIRECT' as const, frames: [frame] };
  mockCatalog = { status: 'ready', dogs: [{ id: 'dog', shelterId: 'shelter', name: '강아지', species: 'DOG', adoptionStatus: 'AVAILABLE', avatarKey: 'avatar', traitLabels: [],
    behavior: { dogId: 'dog', basis: 'CONFIRMED', schemaVersion: 1, revision: 1,
      settings: { actions: Object.fromEntries(['IDLE', 'WALK', 'RUN', 'SNIFF', 'TAIL_WAG', 'BACK_OFF', 'SIT', 'LIE_DOWN'].map(key => [key, {
        weight: key === 'IDLE' ? 100 : 0, speedTilesPerSecond: 0, minDurationMs: 5000, maxDurationMs: 5000, cooldownMs: 0,
      }])) as DogWithBehavior['behavior']['settings']['actions'],
      approachDistanceTiles: 4, personalSpaceTiles: 1, reactionDelayMs: 500, ballPlay: { chaseEnabled: false, returnEnabled: false, reactionDelayMs: 500 } } },
    manifest: { id: 'manifest', availableActions: ['IDLE'], fallbackAction: 'IDLE', frameSize: { width: 40, height: 40 }, anchorPixels: { x: 20, y: 38 },
      baseUrl: 'test:atlas', expiresAt: '2099-01-01', animations: { IDLE: clip } },
  }] };
});
afterEach(() => {
  act(() => renderer?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function advanceFrame() {
  act(() => {
    jest.advanceTimersByTime(50);
    const queued = [...frames.values()];
    frames.clear();
    queued.forEach(callback => callback(Date.now()));
  });
}

test('loaded dogs survive the first simulation tick and keep their own clip clock', async () => {
  await act(async () => { renderer = ReactTestRenderer.create(<GameScreen />); });
  expect(renderer.root.findAllByType(DogSprite)).toHaveLength(1);
  advanceFrame();
  advanceFrame();
  const renderedDogs = renderer.root.findAllByType(DogSprite);
  expect(renderedDogs).toHaveLength(1);
  expect(renderedDogs[0].props.dog.clockMs).toBe(100);
  expect(renderedDogs[0].props.dog.clipElapsedMs).toBe(50);
});

test('hidden routes and background apps stop the simulation; resuming does not jump time', async () => {
  await act(async () => { renderer = ReactTestRenderer.create(<GameScreen />); });
  advanceFrame();
  mockFocused = false;
  act(() => renderer.update(<GameScreen />));
  expect(frames.size).toBe(0);
  act(() => jest.advanceTimersByTime(60000));
  mockFocused = true;
  act(() => renderer.update(<GameScreen />));
  advanceFrame();
  expect(renderer.root.findByType(DogSprite).props.dog.clockMs).toBe(100);
  act(() => appStateChanged('background'));
  expect(frames.size).toBe(0);
  act(() => appStateChanged('active'));
  advanceFrame();
  expect(renderer.root.findByType(DogSprite).props.dog.clockMs).toBe(150);
});

test('catalog additions, reorder and removals preserve each retained dog animation clock', async () => {
  await act(async () => { renderer = ReactTestRenderer.create(<GameScreen />); });
  advanceFrame();
  advanceFrame();
  const first = mockCatalog.dogs[0];
  const second = { ...first, id: 'second-dog', manifest: { ...first.manifest!, id: 'second-manifest' } };
  mockCatalog = { ...mockCatalog, dogs: [second, first] };
  await act(async () => { renderer.update(<GameScreen />); });
  let dogs = renderer.root.findAllByType(DogSprite);
  expect(dogs).toHaveLength(2);
  expect(dogs.find(dog => dog.props.manifest.id === 'manifest')!.props.dog.clockMs).toBe(100);
  expect(dogs.find(dog => dog.props.manifest.id === 'second-manifest')!.props.dog.clockMs).toBe(0);
  advanceFrame();
  mockCatalog = { ...mockCatalog, dogs: [first] };
  await act(async () => { renderer.update(<GameScreen />); });
  dogs = renderer.root.findAllByType(DogSprite);
  expect(dogs).toHaveLength(1);
  expect(dogs[0].props.dog.clockMs).toBe(150);
});

test('a failed catalog refresh keeps the existing dog and does not cover the playground again', async () => {
  await act(async () => { renderer = ReactTestRenderer.create(<GameScreen />); });
  advanceFrame();
  mockCatalog = { ...mockCatalog, refreshError: true, retry: jest.fn() };
  await act(async () => { renderer.update(<GameScreen />); });
  expect(renderer.root.findByType(DogSprite).props.dog.clockMs).toBe(50);
  advanceFrame();
  expect(renderer.root.findByType(DogSprite).props.dog.clockMs).toBe(100);
});
