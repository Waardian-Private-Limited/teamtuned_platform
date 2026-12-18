'use client';

import dynamic from 'next/dynamic';
import { GOOGLE_MAPS_ON } from './googleMapsLoader';

const loading = () => <div className="flex h-full w-full items-center justify-center bg-bg-subtle text-xs text-fg-muted">Loading map…</div>;

// Both maps need the browser; load them only on the client. Google when the web has a key, else MapLibre.
export const TrackingMapLazy = GOOGLE_MAPS_ON
  ? dynamic(() => import('./GoogleTrackingMap'), { ssr: false, loading })
  : dynamic(() => import('./TrackingMap'), { ssr: false, loading });
