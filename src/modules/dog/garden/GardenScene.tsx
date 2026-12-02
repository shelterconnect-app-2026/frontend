import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Atlas, Canvas, FilterMode, Skia, useImage, type SkImage } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import type { DogAssetClip } from '../types';

const layout = require('./assets/garden-layout.json') as {
  width: number;
  height: number;
  sprites: [number, number, number, number, number, number][];
};
const nearest = { filter: FilterMode.Nearest };
const PLAYER_FRAME_SIZE = 24;
const PLAYER_WALK_SEQUENCE = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1];

export interface GardenDogArt { image: SkImage; clip: DogAssetClip }

/** Compose the approved garden from its original sprites, then place this dog's own atlas above it. */
export function GardenScene({ width, height, dog, frameIndex, arriving, arrivalProgress }: {
  width: number; height: number; dog: GardenDogArt | null;
  frameIndex: number; arriving: boolean; arrivalProgress: SharedValue<number>;
}) {
  const atlas = useImage(require('./assets/garden-atlas.png'));
  const playerAtlas = useImage(require('../../game/core/assets/character/player-walk.png'));
  const scenery = useMemo(() => {
    const scale = Math.max(width / layout.width, height / layout.height);
    const offsetX = (width - layout.width * scale) / 2;
    const offsetY = (height - layout.height * scale) / 2;
    return {
      sprites: layout.sprites.map(([x, y, w, h]) => Skia.XYWHRect(x, y, w, h)),
      transforms: layout.sprites.map(([, , , , x, y]) => Skia.RSXform(scale, 0, offsetX + x * scale, offsetY + y * scale)),
    };
  }, [width, height]);
  const frame = dog?.clip.frames[frameIndex % dog.clip.frames.length];
  const size = Math.min(width * 0.15, 62);
  const scale = frame ? size / frame.width : 1;
  const dogHeight = frame ? frame.height * scale : size;
  const playerSize = Math.min(width * 0.21, 82);
  const playerStartY = height * 0.73 - playerSize / 2;
  const playerEndCenterY = height * 0.45 + dogHeight / 2 + playerSize / 2 + 3;
  const playerEndY = playerEndCenterY - playerSize / 2;
  const playerSprites = useDerivedValue(() => {
    const walkFrameIndex = arriving
      ? PLAYER_WALK_SEQUENCE[Math.min(PLAYER_WALK_SEQUENCE.length - 1,
        Math.floor(arrivalProgress.value * PLAYER_WALK_SEQUENCE.length))]
      : 0;
    return [Skia.XYWHRect(walkFrameIndex * PLAYER_FRAME_SIZE, 0, PLAYER_FRAME_SIZE, PLAYER_FRAME_SIZE)];
  });
  const playerTransforms = useDerivedValue(() => {
    const progress = Math.max(0, Math.min(1, arrivalProgress.value));
    const easedProgress = progress * progress * (3 - 2 * progress);
    const playerX = width * (0.4 + 0.1 * easedProgress) - playerSize / 2;
    const playerY = playerStartY + (playerEndY - playerStartY) * easedProgress;
    return [Skia.RSXform(playerSize / PLAYER_FRAME_SIZE, 0, playerX, playerY)];
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        {atlas && <Atlas image={atlas} sprites={scenery.sprites} transforms={scenery.transforms} sampling={nearest} />}
        {dog && frame && <Atlas image={dog.image} sprites={[Skia.XYWHRect(frame.x, frame.y, frame.width, frame.height)]}
          transforms={[Skia.RSXform(scale, 0, (width - frame.width * scale) / 2, height * 0.45 - frame.height * scale / 2)]}
          sampling={nearest} />}
        {dog && playerAtlas && <Atlas image={playerAtlas} sprites={playerSprites}
          transforms={playerTransforms} sampling={nearest} />}
      </Canvas>
    </View>
  );
}
