'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { showError } from '@/lib/toast';
import { getNavPins, saveNavPins } from '../api/navPins.api';
import { MAX_NAV_PINS } from '../constants/navigation.constants';

/** Keys are pin keys from utils/nav-pins.ts: a page's href or `group:<id>`. */
export interface NavPins {
  keys: string[];
  isPinned: (key: string) => boolean;
  /** False once the pin limit is reached (unpinning always allowed). */
  canPin: boolean;
  toggle: (key: string) => void;
}

/**
 * The signed-in person's pinned sidebar pages and categories for one area, kept on the
 * server (/me/nav-pins) so they come back on the next sign-in, on any
 * browser. Toggles show at once; saves run one after another so an older
 * list never lands after a newer one, and a failed save reloads the
 * server's list.
 */
export function useNavPins(area: string): NavPins {
  const [keys, setKeys] = useState<string[]>([]);
  const keysRef = useRef<string[]>([]);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());

  const apply = useCallback((next: string[]) => {
    keysRef.current = next;
    setKeys(next);
  }, []);

  useEffect(() => {
    let live = true;
    getNavPins(area)
      .then((res) => { if (live) apply(res.pins || []); })
      .catch(() => { /* Sidebar still works without pins. */ });
    return () => { live = false; };
  }, [area, apply]);

  const toggle = useCallback((key: string) => {
    const prev = keysRef.current;
    const pinned = prev.includes(key);
    if (!pinned && prev.length >= MAX_NAV_PINS) return;
    const next = pinned ? prev.filter((k) => k !== key) : [...prev, key];
    apply(next);
    saveChain.current = saveChain.current.then(() =>
      saveNavPins(area, next).catch(async () => {
        showError('Could not save pins');
        const res = await getNavPins(area).catch(() => null);
        if (res) apply(res.pins || []);
      })
    );
  }, [area, apply]);

  const isPinned = useCallback((key: string) => keys.includes(key), [keys]);

  return { keys, isPinned, canPin: keys.length < MAX_NAV_PINS, toggle };
}

export const NavPinsContext = createContext<NavPins | null>(null);

export function useNavPinsContext(): NavPins | null {
  return useContext(NavPinsContext);
}
