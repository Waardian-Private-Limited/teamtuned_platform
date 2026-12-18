// Loads the Google Maps JavaScript API once per page. A bad or restricted key makes Google call
// window.gm_authFailure, possibly after the map was drawn: listeners hear it, so the map can say it
// failed instead of greying out.
let loading: Promise<void> | null = null;
const authListeners = new Set<() => void>();

export function onGoogleAuthFailure(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

type GoogleWindow = Window & { google?: { maps?: { Map?: unknown } }; __ttGoogleMapsReady?: () => void; gm_authFailure?: () => void };

export function loadGoogleMaps(key: string): Promise<void> {
  const w = window as GoogleWindow;
  if (w.google?.maps?.Map) return Promise.resolve();
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      w.__ttGoogleMapsReady = () => resolve();
      w.gm_authFailure = () => {
        reject(new Error('Google Maps refused the key'));
        authListeners.forEach((l) => l());
      };
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&callback=__ttGoogleMapsReady`;
      script.async = true;
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(new Error('Google Maps could not load'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

/** The web uses Google Maps when a browser key is configured; otherwise the free MapLibre map. */
export const GOOGLE_MAPS_ON = !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
