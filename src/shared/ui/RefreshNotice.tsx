import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts } from '../lib/fonts';

/** A refresh failure should explain stale content without replacing the screen being used. */
export function RefreshNotice({ onRetry }: { onRetry: () => void }) {
  return <View style={styles.notice} accessibilityLiveRegion="polite">
    <Text style={styles.text}>최신 정보를 불러오지 못해 이전 내용을 표시하고 있어요.</Text>
    <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button" accessibilityLabel="최신 정보 다시 불러오기">
      <Text style={styles.link}>다시 시도</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginVertical: 8, backgroundColor: '#fff7e2', borderRadius: 12 },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: '#574b35' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontFamily: fonts.body, fontSize: 13, color: '#574b35', textDecorationLine: 'underline' },
});
