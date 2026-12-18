import { PLACE_NEAR_M } from '../constants/dc.constants';
import type { PlaceItem, PlaceValue } from '../types/dc.types';

/** Metres between two points on the earth (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The place the device is at: the closest place whose radius (plus the fix accuracy) holds the device, else the
 * closest one within 3000 m. Places without coordinates are never picked. Null when nothing is near.
 */
export function nearestPlace(items: PlaceItem[], geo: { lat: number; lng: number; accuracy: number | null }): PlaceValue | null {
  let inside: { p: PlaceItem; d: number } | null = null;
  let near: { p: PlaceItem; d: number } | null = null;
  for (const p of items) {
    if (p.lat === null || p.lng === null || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    const d = distanceM(geo, { lat: p.lat, lng: p.lng });
    if (p.radius !== null && p.radius > 0 && d <= p.radius + (geo.accuracy || 0) && (!inside || d < inside.d)) inside = { p, d };
    if (d <= PLACE_NEAR_M && (!near || d < near.d)) near = { p, d };
  }
  const hit = inside || near;
  return hit ? { type: hit.p.type, id: hit.p.id, name: hit.p.name, auto: true, distance_m: Math.round(hit.d) } : null;
}

/** The list entry of a chosen place, if it is offered. */
export const findPlace = (items: PlaceItem[] | undefined, v: PlaceValue | null | undefined) =>
  v ? items?.find((p) => p.type === v.type && p.id === Number(v.id)) : undefined;

/** "Found by GPS · 41 m away" for a kept GPS pick. */
export const gpsNote = (v: PlaceValue) => `Found by GPS${typeof v.distance_m === 'number' ? ` · ${v.distance_m.toLocaleString()} m away` : ''}`;
