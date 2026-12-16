'use client';

import { Pin } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { useNavPinsContext } from '../hooks/useNavPins';
import { MAX_NAV_PINS } from '../constants/navigation.constants';

/**
 * Pin toggle for a sidebar page or category (expanded sidebar only), by its
 * pin key (utils/nav-pins.ts). Its row must carry `relative group/pin`;
 * sits at the right edge unless `className` places it.
 A pinned item keeps a
 * filled pin visible; others show an outline pin on hover or focus, and
 * always on touch screens, where there is no hover.
 */
export function PinButton({ pinKey, label, className }: { pinKey: string; label: string; className?: string }) {
  const pins = useNavPinsContext();
  if (!pins) return null;
  const pinned = pins.isPinned(pinKey);
  const blocked = !pinned && !pins.canPin;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pins.toggle(pinKey);
      }}
      disabled={blocked}
      aria-pressed={pinned}
      aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
      title={blocked ? `Up to ${MAX_NAV_PINS} items can be pinned` : pinned ? 'Unpin' : 'Pin to top'}
      className={cx(
        'absolute top-1/2 -translate-y-1/2 rounded-lg p-1 transition-opacity',
        className ?? 'right-1.5',
        'hover:bg-surface hover:text-fg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tt-ring)]',
        'disabled:cursor-not-allowed',
        pinned
          ? 'text-fg opacity-100'
          : cx(
              'text-fg-subtle opacity-0 [@media(hover:none)]:opacity-100',
              blocked ? 'group-hover/pin:opacity-40' : 'group-hover/pin:opacity-100'
            )
      )}
    >
      <Pin size={13} className="shrink-0" fill={pinned ? 'currentColor' : 'none'} />
    </button>
  );
}
