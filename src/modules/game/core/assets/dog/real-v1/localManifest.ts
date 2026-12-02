// A stand-in DogAssetManifest built from this bundle's own manifest.json + sheets/*.png —
// GameScreen.tsx uses it for dogs whose GET /v1/dogs/{dogId}/assets 404s (no approved
// per-dog art yet, e.g. the demo dogs).
import { Image } from 'react-native';
import type { DogActionKey, LegacyDogActionKey, DogAssetClip, DogAssetManifest } from '../../../../../dog/types';
import rawManifest from './manifest.json';

const animationsById = rawManifest.animations as Record<string, any>;

const SHEET_SOURCES: Record<LegacyDogActionKey, number> = {
  IDLE: require('./sheets/idle.png'),
  WALK: require('./sheets/walk.png'),
  RUN: require('./sheets/run.png'),
  SNIFF: require('./sheets/sniff.png'),
  TAIL_WAG: require('./sheets/tail_wag.png'),
  BACK_OFF: require('./sheets/back_off.png'),
  SIT: require('./sheets/sit.png'),
  LIE_DOWN: require('./sheets/lie_down.png'),
};

function resolveUri(source: number): string {
  return Image.resolveAssetSource(source)?.uri ?? '';
}

const animations: Partial<Record<DogActionKey, DogAssetClip>> = {};
for (const code of Object.keys(animationsById) as LegacyDogActionKey[]) {
  const raw = animationsById[code];
  animations[code] = {
    spritesheetUrl: resolveUri(SHEET_SOURCES[code]),
    frameCount: raw.frameCount,
    loop: raw.loop,
    holdLastFrame: raw.holdLastFrame,
    returnToIdle: raw.returnToIdle as DogAssetClip['returnToIdle'],
    frames: raw.frames,
    movement: raw.movement as DogAssetClip['movement'],
  };
}

// docs/map-dog-sprites.md — DOWN/UP idle+walk art, added 2026.09.28. Frame layout is
// fixed/known (single row, 64px steps) rather than parsed from a bundled manifest.json,
// since there's no such file to parse here — this is our own local test stand-in, not a
// copy of the delivered ZIP's manifest.
function directionalFrames(count: number, durationMs: number): DogAssetClip['frames'] {
  return Array.from({ length: count }, (_, i) => ({ x: i * 64, y: 0, width: 64, height: 64, durationMs }));
}

function directionalClip(source: number, frameCount: number, durationMs: number): DogAssetClip {
  return {
    spritesheetUrl: resolveUri(source),
    frameCount,
    loop: true,
    holdLastFrame: false,
    returnToIdle: 'DIRECT',
    frames: directionalFrames(frameCount, durationMs),
  };
}

export const localDogAssetManifest: DogAssetManifest = {
  id: 'local-real-v1',
  availableActions: rawManifest.availableActions as DogActionKey[],
  fallbackAction: rawManifest.fallbackAction as DogActionKey,
  frameSize: rawManifest.frameSize,
  anchorPixels: rawManifest.anchorPixels,
  baseUrl: rawManifest.baseUrl,
  expiresAt: '2099-01-01T00:00:00Z', // local bundle, never expires
  animations,
  mapDirections: {
    DOWN: {
      IDLE: directionalClip(require('../real-map-v1/idle-south.png'), 1, 1440),
      WALK: directionalClip(require('../real-map-v1/walk-south.png'), 16, 90),
    },
    UP: {
      IDLE: directionalClip(require('../real-map-v1/idle-north.png'), 1, 1440),
      WALK: directionalClip(require('../real-map-v1/walk-north.png'), 16, 90),
    },
  },
};
