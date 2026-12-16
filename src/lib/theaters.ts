// Types, labels and colours shared by the theater filters, list and map. Kept free
// of the map library and the raw dataset so importing it costs almost nothing.
import type { ScreenCategory } from "@/lib/screens";
import type { Feature, FeatureCollection, Point } from "geojson";

/** Properties baked into each feature by scripts/build-geojson.mjs. */
export interface ImaxFeatureProps {
  id: string;
  name: string;
  description: string;
  category: ScreenCategory;
  giant: boolean;
  screenType: string;
  screenSizeFt: string;
  formats: string;
  opened: string;
  /** True when only the city could be located, not the building. */
  approximate?: boolean;
}

export type ImaxFeature = Feature<Point, ImaxFeatureProps>;
export type ImaxCollection = FeatureCollection<Point, ImaxFeatureProps>;

/** Where the finder wants the camera to go. A new object means a new move. */
export interface Focus {
  center: [number, number];
  zoom: number;
}

export const LABELS: Record<ScreenCategory, string> = {
  Film: "Film · 70mm",
  Digital: "Digital",
  Other: "Other",
};

export const COLORS: Record<ScreenCategory, string> = {
  Film: "#1E90FF", // blue — 15/70mm film
  Digital: "#FF4500", // orange — digital IMAX
  Other: "#FFD700", // gold — non-standard
};

// Giant-screen marker colour (amber ring), independent of projection type.
export const GIANT_COLOR = "#FBBF24";

/**
 * Google Maps search link for a venue. Uses name + location text so Maps
 * resolves the real place (with its canonical name, showtimes & ticket links),
 * even when our stored name isn't a perfect match. Opens in a new tab.
 */
export function mapsUrl(p: ImaxFeatureProps): string {
  const q = [p.name, p.description].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
