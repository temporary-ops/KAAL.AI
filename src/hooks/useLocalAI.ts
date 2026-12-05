import { useEffect, useState, useCallback } from 'react';
import {
  subscribe,
  getStatus,
  getSettings,
  saveSettings,
  refresh,
  type AIStatus,
  type AISettings,
} from '../services/local-ai';

/** Live status + settings of KAAL's local AI. */
export function useLocalAI() {
  const [status, setStatus] = useState<AIStatus>(getStatus());
  const [settings, setSettings] = useState<AISettings>(getSettings());

  useEffect(
    () =>
      subscribe((s) => {
        setStatus(s);
        setSettings(getSettings()); // the engine may have picked a model itself
      }),
    [],
  );

  const update = useCallback((patch: Partial<AISettings>) => {
    setSettings(saveSettings(patch));
  }, []);

  return { status, settings, update, refresh };
}
