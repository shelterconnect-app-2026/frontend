import { useEffect, useState } from 'react';

const ENTRY_TIMEOUT_MS = 45_000;

/** Only initial entry blocks the scene. Later catalog refreshes keep the playground visible. */
export function useSceneEntry(ready: boolean, loadFailed: boolean, focused: boolean) {
  const [entered, setEntered] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (ready) {
      setEntered(true);
      return;
    }
    if (entered || loadFailed || !focused) return;
    const timer = setTimeout(() => setTimedOut(true), ENTRY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [ready, entered, loadFailed, focused]);
  return { visible: !entered, failed: loadFailed || timedOut };
}
