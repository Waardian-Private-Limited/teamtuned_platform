'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '@/lib/datetime';
import { STATE_COLOR, stateText } from '../../constants/tracking.constants';
import { routeBreaks } from '../../utils/routeGaps';
import type { TrackingMapProps, MapEmployee } from './mapTypes';
import { loadGoogleMaps, onGoogleAuthFailure } from './googleMapsLoader';

// Muted, non-blue palette; a site keeps its colour by id (same as the MapLibre map).
const SITE_COLORS = ['#e11d48', '#16a34a', '#d97706', '#9333ea', '#0f766e', '#c2410c', '#be185d', '#4d7c0f', '#854d0e', '#7c3aed'];
const siteColor = (id: number) => SITE_COLORS[Math.abs(id) % SITE_COLORS.length];

// A quiet grey base map: the black route and the coloured places stand out, and nothing is blue.
const GREY_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#f2f2f2' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#616161' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f5f5f5' }] },
  // Buildings show at street zoom: a light fill and a hairline, never the dark default blocks.
  { featureType: 'landscape.man_made', elementType: 'geometry.fill', stylers: [{ color: '#e9e9e9' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#dcdcdc' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#e8e8e8' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#e2e6df' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#dadada' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d6d6d6' }] },
];

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const popupHtml = (title: string, rows: Array<[string, string | null | undefined]>) =>
  `<div style="font-family:inherit;min-width:150px"><div style="font-weight:700;font-size:13px;margin-bottom:4px">${esc(title)}</div>${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:12px;font-size:12px;color:#4b5563"><span>${esc(k)}</span><span style="color:#111;font-weight:600">${esc(v as string)}</span></div>`)
    .join('')}</div>`;

const dot = (scale: number, fill: string, stroke = '#ffffff', weight = 2, opacity = 1): google.maps.Symbol => ({
  path: google.maps.SymbolPath.CIRCLE, scale, fillColor: fill, fillOpacity: opacity, strokeColor: stroke, strokeWeight: weight,
});
const POINTS_MIN_ZOOM = 15;
// Below these zooms the names pile on top of each other (a whole country of places): hidden.
const PLACE_LABEL_MIN_ZOOM = 11;
const NAME_LABEL_MIN_ZOOM = 9;
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * The tracking map on Google Maps: live pins, places, the day's route and the replay playhead. Used when
 * the web has a Google key. The timeline draws `legs` from the server: drives on the roads driven, dashed
 * estimates where nothing was recorded, numbered stops. Names show only once zoomed in.
 */
export default function GoogleTrackingMap({ employees = [], sites = [], route = [], gaps = [], stops = [], legs, playhead = null, selectedId = null, onSelect, fitKey, focus = null }: TrackingMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const info = useRef<google.maps.InfoWindow | null>(null);
  const layers = useRef<{ employees: google.maps.Marker[]; sites: Array<google.maps.Circle | google.maps.Marker>; route: Array<google.maps.Polyline | google.maps.Marker>; playhead: google.maps.Marker | null }>({ employees: [], sites: [], route: [], playhead: null });
  const lastFit = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ employees, route });
  latest.current = { employees, route };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
    if (!key || !container.current) return;
    let cancelled = false;
    const stopListening = onGoogleAuthFailure(() => setFailed(true));
    loadGoogleMaps(key)
      .then(() => {
        if (cancelled || !container.current) return;
        const map = new google.maps.Map(container.current, {
          center: { lat: 20.59, lng: 78.96 }, zoom: 4, styles: GREY_STYLE, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, clickableIcons: false, gestureHandling: 'greedy',
        });
        mapRef.current = map;
        info.current = new google.maps.InfoWindow();
        // Route dots only once zoomed in: a whole day of dots hides the line.
        map.addListener('zoom_changed', () => {
          const zoom = map.getZoom() ?? 0;
          for (const m of layers.current.route) if (m instanceof google.maps.Marker && m.get('routeDot')) m.setVisible(zoom >= POINTS_MIN_ZOOM);
          for (const m of layers.current.sites) if (m instanceof google.maps.Marker && m.get('placeLabel')) m.setVisible(zoom >= PLACE_LABEL_MIN_ZOOM);
          for (const m of layers.current.employees) m.setLabel(zoom >= NAME_LABEL_MIN_ZOOM || m.get('selected') ? (m.get('nameLabel') as google.maps.MarkerLabel) : null);
        });
        setReady(true);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      stopListening();
    };
  }, []);

  const show = (position: google.maps.LatLngLiteral, html: string) => {
    if (!mapRef.current || !info.current) return;
    info.current.setContent(html);
    info.current.setPosition(position);
    info.current.open({ map: mapRef.current });
  };

  // Places.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    layers.current.sites.forEach((x) => x.setMap(null));
    layers.current.sites = sites.flatMap((s) => {
      const color = siteColor(s.id);
      const c = new google.maps.Circle({ map, center: { lat: s.lat, lng: s.lng }, radius: s.radius, fillColor: color, fillOpacity: 0.16, strokeColor: color, strokeWeight: 2, zIndex: 1 });
      c.addListener('click', (ev: google.maps.MapMouseEvent) => show(ev.latLng?.toJSON() ?? { lat: s.lat, lng: s.lng }, popupHtml(s.name, [['Type', s.kind === 'other' ? 'Other location' : 'Site'], ['Radius', `${Math.round(s.radius)} m`]])));
      const label = new google.maps.Marker({ map, position: { lat: s.lat, lng: s.lng }, icon: dot(0, color, color, 0, 0), label: { text: s.name, color: '#374151', fontSize: '11px', fontWeight: '600' }, clickable: false, zIndex: 2, visible: (map.getZoom() ?? 0) >= PLACE_LABEL_MIN_ZOOM });
      label.set('placeLabel', true);
      return [c, label];
    });
  }, [ready, sites]);

  // The day's route: faint raw track, bold road-snapped stretches, dashed gaps, dots, stops.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    layers.current.route.forEach((x) => x.setMap(null));
    const items: Array<google.maps.Polyline | google.maps.Marker> = [];
    if (legs) {
      // The day as the server lays it out: stops are the numbered pins, drives run between them (on the
      // road with Google: a white casing under black), estimates are dashed grey.
      for (const leg of legs) {
        if (leg.path.length < 2) continue;
        if (leg.kind === 'drive') {
          items.push(new google.maps.Polyline({ map, path: leg.path, strokeColor: '#ffffff', strokeOpacity: 1, strokeWeight: 7, zIndex: 3 }));
          items.push(new google.maps.Polyline({ map, path: leg.path, strokeColor: '#111111', strokeOpacity: leg.road ? 0.95 : 0.8, strokeWeight: 4, zIndex: 4 }));
        } else {
          items.push(new google.maps.Polyline({ map, path: leg.path, strokeOpacity: 0, zIndex: 3, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#6b7280', strokeWeight: 3, scale: 2 }, offset: '0', repeat: '12px' }] }));
        }
      }
    } else {
      const breaks = routeBreaks(route, gaps);
      let piece: google.maps.LatLngLiteral[] = [];
      const flush = () => {
        if (piece.length > 1) items.push(new google.maps.Polyline({ map, path: piece, strokeColor: '#111111', strokeOpacity: 0.85, strokeWeight: 3, zIndex: 3 }));
        piece = [];
      };
      route.forEach((p, i) => {
        const prev = route[i - 1];
        if (breaks[i] && prev) {
          flush();
          items.push(new google.maps.Polyline({ map, path: [{ lat: prev.lat, lng: prev.lng }, { lat: p.lat, lng: p.lng }], strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#9ca3af', scale: 2 }, offset: '0', repeat: '10px' }], zIndex: 3 }));
        }
        piece.push({ lat: p.lat, lng: p.lng });
      });
      flush();
    }
    const dotsVisible = (map.getZoom() ?? 0) >= POINTS_MIN_ZOOM;
    route.forEach((p, i) => {
      const m = new google.maps.Marker({ map, position: { lat: p.lat, lng: p.lng }, icon: dot(2.5, '#ffffff', '#6b7280', 1), visible: dotsVisible, zIndex: 5 });
      m.set('routeDot', true);
      m.addListener('click', () => {
        const ext = p as { acc?: number | null; battery?: number | null };
        show({ lat: p.lat, lng: p.lng }, popupHtml(p.at ? formatDateTime(p.at) : `Point ${i + 1}`, [
          ['Point', `${i + 1} of ${latest.current.route.length}`],
          ['Accuracy', ext.acc != null ? `±${Math.round(ext.acc)} m` : null],
          ['Battery', ext.battery != null ? `${ext.battery}%` : null],
        ]));
      });
      items.push(m);
    });
    stops.forEach((s, i) => items.push(new google.maps.Marker({
      map, position: { lat: s.lat, lng: s.lng }, title: s.label, zIndex: 6,
      icon: dot(9, '#111111', '#ffffff', 2), label: { text: String(i + 1), color: '#ffffff', fontSize: '10px', fontWeight: '700' },
    })));
    layers.current.route = items;
  }, [ready, route, gaps, stops, legs]);

  // Live pins.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    layers.current.employees.forEach((x) => x.setMap(null));
    layers.current.employees = employees.map((x: MapEmployee) => {
      const selected = x.id === selectedId;
      const nameLabel: google.maps.MarkerLabel = { text: firstName(x.name), color: '#111111', fontSize: '11px', fontWeight: '700' };
      const m = new google.maps.Marker({
        map, position: { lat: x.lat, lng: x.lng }, title: x.name, zIndex: selected ? 9 : 8,
        // The name sits under the pin (labelOrigin is in the symbol's own units, times its scale).
        icon: { ...dot(selected ? 10 : 8, STATE_COLOR[x.state] ?? '#111111', selected ? '#111111' : '#ffffff', selected ? 3 : 2, x.stale ? 0.4 : 1), labelOrigin: new google.maps.Point(0, 2.6) },
        label: (map.getZoom() ?? 0) >= NAME_LABEL_MIN_ZOOM || selected ? nameLabel : null,
      });
      m.set('nameLabel', nameLabel);
      m.set('selected', selected);
      m.addListener('click', () => {
        selectRef.current?.(x.id);
        show({ lat: x.lat, lng: x.lng }, popupHtml(x.name, [
          ['Code', x.code],
          ['Status', stateText(x.state, x.workStatus)],
          ['Site', x.siteName],
          ['Last fix', x.recordedAt ? formatDateTime(x.recordedAt) : 'none'],
          ['Accuracy', x.accuracy != null && x.recordedAt ? `±${Math.round(x.accuracy)} m` : null],
          ['Battery', x.battery != null ? `${x.battery}%` : null],
        ]));
      });
      return m;
    });
  }, [ready, employees, selectedId]);

  // Replay position.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!playhead) {
      layers.current.playhead?.setMap(null);
      layers.current.playhead = null;
      return;
    }
    if (!layers.current.playhead) layers.current.playhead = new google.maps.Marker({ map, icon: dot(7, '#111111', '#ffffff', 3), zIndex: 10, clickable: false });
    layers.current.playhead.setPosition({ lat: playhead.lat, lng: playhead.lng });
  }, [ready, playhead]);

  // Fits once per fitKey, and only when there is data.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || fitKey === lastFit.current) return;
    const coords: google.maps.LatLngLiteral[] = [...route, ...employees, ...stops].map((x) => ({ lat: x.lat, lng: x.lng }));
    if (!coords.length) sites.forEach((x) => coords.push({ lat: x.lat, lng: x.lng }));
    if (!coords.length) return;
    lastFit.current = fitKey;
    const bounds = new google.maps.LatLngBounds();
    coords.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, 60);
    google.maps.event.addListenerOnce(map, 'idle', () => {
      if ((map.getZoom() ?? 0) > 16) map.setZoom(16);
    });
  }, [ready, fitKey, employees, route, stops, sites]);

  const focusSeq = focus?.seq;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focus) return;
    map.panTo({ lat: focus.lat, lng: focus.lng });
    map.setZoom(Math.max(map.getZoom() ?? 0, 15));
    // Only a new request moves the map, not a refreshed position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focusSeq]);

  return (
    <div className="relative h-full w-full">
      <div ref={container} className="h-full w-full" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-subtle p-4 text-center text-xs text-fg-muted">
          The map could not load. Check the connection and reload the page; the list still works.
        </div>
      )}
    </div>
  );
}
