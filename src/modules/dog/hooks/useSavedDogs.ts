import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuthSession } from '../../../shared/lib/useAuthSession';
import { fetchSavedDogs } from '../api/savedDogs';
import type { SavedDog } from '../types';

export type SavedDogsState =
  | { status: 'anon' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; dogs: SavedDog[] };

/** Saved-dogs is login-gated server-side — don't call it while signed out. Refreshes each
 * time the screen regains focus, so a dog saved/unsaved elsewhere shows up on return. */
export function useSavedDogsList(limit: number) {
  const session = useAuthSession();
  const [state, setState] = useState<SavedDogsState>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  // Pull-to-refresh: refetch like a focus refetch (list stays on screen) and show the spinner until it lands.
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => setVersion(v => v + 1), []));

  useEffect(() => {
    if (session.status !== 'signedIn') {
      setState(session.status === 'anon' ? { status: 'anon' } : { status: 'loading' });
      setRefreshing(false);
      return;
    }
    let cancelled = false;

    (async () => {
      try {
        const { data } = await fetchSavedDogs({ limit });
        if (!cancelled) {
          setState({ status: 'ready', dogs: data });
          setRefreshing(false);
        }
      } catch (err) {
        if (!cancelled) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
          setRefreshing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session.status, limit, version]);

  const removeLocally = useCallback((dogId: string) => {
    setState(prev => (prev.status === 'ready' ? { status: 'ready', dogs: prev.dogs.filter(d => d.dogId !== dogId) } : prev));
  }, []);

  return { state, removeLocally, reload: () => setVersion(v => v + 1), refresh: () => {
    setRefreshing(true);
    setVersion(v => v + 1);
  }, refreshing };
}

export function useSavedDogs(limit: number): SavedDogsState {
  return useSavedDogsList(limit).state;
}
