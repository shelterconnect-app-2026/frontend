import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuthSession } from '../../../shared/lib/useAuthSession';
import { fetchCommunityPosts, fetchCommunityRegion } from '../api/posts';
import type { CommunityPost } from '../types';

export type CommunityPreviewState =
  | { status: 'anon' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; post: CommunityPost | null; regionLabel: string | null };

/** Home's "우리 동네 찾기·발견" card — just the single newest post. Refetches when home regains
 * focus and when `refreshKey` changes (home's pull-to-refresh), keeping the shown post meanwhile. */
export function useCommunityPreview(refreshKey = 0): CommunityPreviewState {
  const session = useAuthSession();
  const [state, setState] = useState<CommunityPreviewState>({ status: 'loading' });
  const [focusKey, setFocusKey] = useState(0);
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
      } else {
        setFocusKey(k => k + 1);
      }
    }, []),
  );

  useEffect(() => {
    if (session.status !== 'signedIn') {
      setState(session.status === 'anon' ? { status: 'anon' } : { status: 'loading' });
      return;
    }
    let cancelled = false;
    setState(prev => (prev.status === 'ready' || prev.status === 'error' ? prev : { status: 'loading' }));

    (async () => {
      try {
        const { data: region } = await fetchCommunityRegion();
        const regionLabel = region.regionLabel;
        const { data } = await fetchCommunityPosts({ limit: 1, region: regionLabel ?? undefined });
        if (!cancelled) {
          setState({ status: 'ready', post: data[0] ?? null, regionLabel });
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setState(prev => (prev.status === 'ready' ? prev : { status: 'error', message }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session.status, refreshKey, focusKey]);

  return state;
}
