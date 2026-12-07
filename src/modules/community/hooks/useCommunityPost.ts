import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchCommunityComments, fetchCommunityPost } from '../api/posts';
import type { CommentKind, CommunityComment, CommunityPost } from '../types';

export type CommunityPostState =
  | { status: 'loading' }
  | { status: 'error'; message: string; code: string | null }
  | { status: 'ready'; post: CommunityPost };

/** Refetches when the screen regains focus (edits/comments made on another screen), keeping
 * what's shown until the new copy arrives. `reload()` starts over with a loading state. */
export function useCommunityPost(postId: string) {
  const [state, setState] = useState<CommunityPostState>({ status: 'loading' });
  const generation = useRef(0);
  const fetchPost = useCallback(
    async (quiet: boolean) => {
      const mine = ++generation.current;
      if (!quiet) {
        setState({ status: 'loading' });
      }
      try {
        const { data } = await fetchCommunityPost(postId);
        if (generation.current === mine) setState({ status: 'ready', post: data });
      } catch (err) {
        if (generation.current !== mine) return;
        const failure = { status: 'error' as const, message: err instanceof Error ? err.message : String(err), code: (err as { code?: string }).code ?? null };
        // A failed background refresh keeps the post on screen; only a deleted post replaces it.
        setState(prev => (quiet && prev.status === 'ready' && failure.code !== 'RESOURCE_NOT_FOUND' ? prev : failure));
      }
    },
    [postId],
  );

  const firstFocus = useRef(true);
  useEffect(() => {
    firstFocus.current = true;
    fetchPost(false);
  }, [fetchPost]);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      fetchPost(true);
    }, [fetchPost]),
  );

  const reload = useCallback(() => fetchPost(false), [fetchPost]);
  /** Refetch keeping the shown post (pull-to-refresh). */
  const refresh = useCallback(() => fetchPost(true), [fetchPost]);
  return { state, reload, refresh };
}

export type CommunityCommentsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; comments: CommunityComment[]; nextCursor: string | null; loadingMore: boolean };

/** Comments + sightings of a post, oldest first. `kind` narrows to one of the two.
 * Refetches the first page on focus (sighting written on another screen); `refresh()` does the
 * same for pull-to-refresh, keeping the list on screen meanwhile. */
export function useCommunityComments(postId: string, kind: CommentKind | null) {
  const [state, setState] = useState<CommunityCommentsState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);

  const fetchFirst = useCallback(
    async (quiet: boolean) => {
      const mine = ++generation.current;
      if (!quiet) setState({ status: 'loading' });
      try {
        const page = await fetchCommunityComments(postId, { kind: kind ?? undefined });
        if (generation.current === mine) setState({ status: 'ready', comments: page.data, nextCursor: page.nextCursor, loadingMore: false });
      } catch (err) {
        if (generation.current !== mine) return;
        setState(prev => (quiet && prev.status === 'ready' ? prev : { status: 'error', message: err instanceof Error ? err.message : String(err) }));
      }
    },
    [kind, postId],
  );

  const firstFocus = useRef(true);
  useEffect(() => {
    firstFocus.current = true;
    fetchFirst(false);
  }, [fetchFirst]);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      fetchFirst(true);
    }, [fetchFirst]),
  );

  const loadMore = useCallback(async () => {
    if (state.status !== 'ready' || !state.nextCursor || state.loadingMore) {
      return;
    }
    const mine = generation.current;
    const cursor = state.nextCursor;
    setState({ ...state, loadingMore: true });
    try {
      const page = await fetchCommunityComments(postId, { kind: kind ?? undefined, cursor });
      if (generation.current !== mine) return;
      setState(prev =>
        prev.status === 'ready' ? { status: 'ready', comments: [...prev.comments, ...page.data], nextCursor: page.nextCursor, loadingMore: false } : prev,
      );
    } catch {
      setState(prev => (prev.status === 'ready' ? { ...prev, loadingMore: false } : prev));
    }
  }, [kind, postId, state]);

  const reload = useCallback(() => fetchFirst(false), [fetchFirst]);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await fetchFirst(true);
    setRefreshing(false);
  }, [fetchFirst]);

  return { state, loadMore, reload, refresh, refreshing };
}
