import type { TimelineLeg } from '../../types/tracking.dto';
import type { FenceDto, TrackingState, WorkStatus } from '../../types/tracking.dto';

export interface MapEmployee {
  id: number;
  name: string;
  lat: number;
  lng: number;
  state: TrackingState;
  workStatus?: WorkStatus | null;
  /** The last fix is too old to trust; drawn faded. */
  stale?: boolean;
  /** Tracking is on and the fix is fresh: the pin pulses. */
  live?: boolean;
  code?: string | null;
  siteName?: string | null;
  battery?: number | null;
  recordedAt?: string | null;
  accuracy?: number | null;
}

export interface MapStop {
  lat: number;
  lng: number;
  label: string;
}

export interface TrackingMapProps {
  employees?: MapEmployee[];
  sites?: FenceDto[];
  route?: Array<{ lat: number; lng: number; at?: string }>;
  /** Stretches with no track (timeline gap segments); the route is not joined across them. */
  gaps?: Array<{ from: string; to: string }>;
  stops?: MapStop[];
  /** Moving stretches along the roads driven (Google only: its terms keep this data on Google maps). */
  /** The day as drawn: drives and dashed estimates (see TimelineLeg); without it the raw route is drawn. */
  legs?: TimelineLeg[];
  playhead?: { lat: number; lng: number } | null;
  selectedId?: number | null;
  onSelect?: (id: number) => void;
  /**
   * Changes when the view should refit to the data (a new filter, employee or date). Pass the key of the
   * data actually shown, not of the request in flight: the map fits once there is something to fit.
   */
  fitKey?: string;
  /** Pans and zooms to this point whenever `seq` changes (a click on a list row). */
  focus?: { lat: number; lng: number; seq: number } | null;
}
