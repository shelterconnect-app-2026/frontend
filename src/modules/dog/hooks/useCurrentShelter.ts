import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthSession } from '../../../shared/lib/useAuthSession';
import { fetchCurrentShelterPreference, updateCurrentShelterPreference } from '../api/preferences';

const ANON_STORAGE_KEY = 'anonCurrentShelterId';

export type CurrentShelterState = { status: 'loading' } | { status: 'ready'; shelterId: string | null };

/** "현재 보호소" — logged-in users keep it server-side (/v1/me/preferences), signed-out
 * users keep a device-local stand-in (docs/personal-discovery-api.md: "비로그인 사용자의
 * 임시 보호소 선택은 기기에 보관한다"). Home's shelter-entrance card and ShelterTabScreen's
 * card tap both read/write through this one hook. */
// One value shared by every screen that uses the hook (home card, shelter tab), so a focus
// triggers one request instead of one per instance, and a change shows up everywhere at once.
type SessionStatus = ReturnType<typeof useAuthSession>['status'];
let shared: CurrentShelterState = { status: 'loading' };
let sharedSession: SessionStatus | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<(state: CurrentShelterState) => void>();

function publish(next: CurrentShelterState) {
  shared = next;
  listeners.forEach(listener => listener(next));
}

function refresh(session: SessionStatus): Promise<void> {
  if (sharedSession !== session) {
    // Signed in or out: the old value belongs to another account.
    sharedSession = session;
    inflight = null;
    publish({ status: 'loading' });
  }
  if (inflight) return inflight;
  const request = (async () => {
    try {
      const shelterId =
        session === 'signedIn'
          ? (await fetchCurrentShelterPreference()).data?.currentShelterId ?? null
          : await AsyncStorage.getItem(ANON_STORAGE_KEY);
      if (sharedSession === session) publish({ status: 'ready', shelterId });
    } catch {
      // A temporary preference request failure should not erase the last known selection.
      if (sharedSession === session && shared.status !== 'ready') publish({ status: 'ready', shelterId: null });
    }
  })();
  inflight = request;
  request.then(() => { if (inflight === request) inflight = null; }); // never rejects: errors are caught above
  return request;
}

export function useCurrentShelter() {
  const session = useAuthSession();
  const [state, setState] = useState<CurrentShelterState>(shared);

  useEffect(() => {
    listeners.add(setState);
    setState(shared);
    return () => { listeners.delete(setState); };
  }, []);

  useFocusEffect(useCallback(() => {
    if (session.status !== 'loading') refresh(session.status);
  }, [session.status]));

  const setCurrentShelter = useCallback(
    async (shelterId: string) => {
      if (session.status === 'signedIn') {
        await updateCurrentShelterPreference(shelterId);
      } else {
        await AsyncStorage.setItem(ANON_STORAGE_KEY, shelterId);
      }
      publish({ status: 'ready', shelterId });
    },
    [session.status],
  );

  return { state, setCurrentShelter };
}
