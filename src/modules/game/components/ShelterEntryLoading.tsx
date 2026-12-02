import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Atlas, Canvas, FilterMode, Group, Skia, useImage } from '@shopify/react-native-skia';
import { useReducedMotion } from 'react-native-reanimated';
import { ArrowLeft } from 'lucide-react-native';
import { fonts } from '../../../shared/lib/fonts';
import { playerWalkSheet, PLAYER_FRAME_SIZE } from '../core/assets/character/playerWalk';

const FRAME_COUNT = 120;
const COLUMNS = 12;
const FRAME_WIDTH = 240;
const FRAME_HEIGHT = 188;
const SAMPLING = { filter: FilterMode.Nearest };

/** The former garden travel scene now belongs to shelter entry, before a dog is selected. */
export function ShelterEntryLoading({ shelterName, failed, onBack, onRetry }: {
  shelterName: string; failed: boolean; onBack: () => void; onRetry: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [frame, setFrame] = useState(0);
  const back = useImage(require('../assets/entry-loading/garden-back.png'));
  const front = useImage(require('../assets/entry-loading/garden-front.png'));
  const paws = useImage(require('../assets/entry-loading/paws.png'));
  const player = useImage(playerWalkSheet);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => setActive(next === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!focused || !active || reduceMotion || failed) return;
    const timer = setInterval(() => setFrame(value => (value + 1) % FRAME_COUNT), 50);
    return () => clearInterval(timer);
  }, [focused, active, reduceMotion, failed]);

  const scale = Math.min(width / 720, height / 1280);
  const originX = (width - 720 * scale) / 2;
  const originY = (height - 1280 * scale) / 2;
  const sceneY = originY + 352 * scale;
  const sceneScale = 3 * scale;
  const sprite = Skia.XYWHRect(frame % COLUMNS * FRAME_WIDTH,
    Math.floor(frame / COLUMNS) * FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT);
  const playerScale = 40 * sceneScale / PLAYER_FRAME_SIZE;
  const playerX = reduceMotion ? 120 : frame < 84 ? 66.2 + frame * 2.45 : -22 + (frame - 84) * 2.45;
  const walkFrame = reduceMotion || failed ? 0 : Math.floor(frame / 2) % 8;

  return (
    <View style={styles.root} testID="shelter-entry-loading">
      <Canvas style={StyleSheet.absoluteFill} accessible={false}>
        <Group clip={Skia.XYWHRect(originX, sceneY, 720 * scale, FRAME_HEIGHT * sceneScale)}>
        {back && <Atlas image={back} sprites={[sprite]}
          transforms={[Skia.RSXform(sceneScale, 0, originX, sceneY)]} sampling={SAMPLING} />}
        {player && <Atlas image={player}
          sprites={[Skia.XYWHRect(walkFrame * PLAYER_FRAME_SIZE, 0, PLAYER_FRAME_SIZE, PLAYER_FRAME_SIZE)]}
          transforms={[Skia.RSXform(playerScale, 0,
            originX + playerX * sceneScale - PLAYER_FRAME_SIZE * playerScale / 2,
            sceneY + 120 * sceneScale - PLAYER_FRAME_SIZE * playerScale * 0.875)]} sampling={SAMPLING} />}
        {front && <Atlas image={front} sprites={[sprite]}
          transforms={[Skia.RSXform(sceneScale, 0, originX, sceneY)]} sampling={SAMPLING} />}
        </Group>
        {!failed && paws && <Atlas image={paws}
          sprites={[Skia.XYWHRect(Math.floor(frame / 10) % 3 * 85, 0, 85, 18)]}
          transforms={[Skia.RSXform(scale, 0, originX + 319 * scale, originY + 1027 * scale)]} sampling={SAMPLING} />}
      </Canvas>
      <Pressable style={[styles.back, { top: insets.top + 12 }]} onPress={onBack}
        accessibilityRole="button" accessibilityLabel="보호소로 돌아가기">
        <ArrowLeft size={24} color="#4d5a3a" />
      </Pressable>
      <View style={[styles.heading, { top: originY + 216 * scale }]}>
        <Text style={[styles.title, { fontSize: Math.max(23, 46 * scale) }]}>보호소로 가는 중</Text>
        <Text style={styles.shelterName} numberOfLines={2}>{shelterName}</Text>
      </View>
      <View style={[styles.status, { top: originY + 962 * scale }]}>
        <Text style={styles.statusText} accessibilityLiveRegion="polite">
          {failed ? '운동장을 불러오지 못했어요.' : '친구들과 운동장을 준비하고 있어요.'}
        </Text>
        {failed && <Pressable style={styles.retry} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retryText}>다시 불러오기</Text>
        </Pressable>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#f7f5e9' },
  back: { position: 'absolute', left: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { position: 'absolute', left: 24, right: 24, alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.pixelBold, color: '#435c42', textAlign: 'center' },
  shelterName: { fontFamily: fonts.pixel, fontSize: 14, lineHeight: 21, color: '#586849', textAlign: 'center' },
  status: { position: 'absolute', left: 24, right: 24, alignItems: 'center', gap: 14 },
  statusText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 22, color: '#586849', textAlign: 'center' },
  retry: { minHeight: 44, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 22, backgroundColor: '#64774b' },
  retryText: { fontFamily: fonts.pixel, fontSize: 14, color: '#fff9e8' },
});
