// Pure search + distance logic for the theater finder. No DOM, no React.
import type { Feature, Point } from "geojson";

export interface LatLng {
  lat: number;
  lng: number;
}

/** `description` is "City, State, COUNTRY"; the state may be missing. */
type Searchable = Feature<Point, { name: string; description: string }>;

export interface Result<T> {
  feature: T;
  /** Miles from the user, or null when their location is unknown. */
  miles: number | null;
}

export interface SearchResults<T> {
  matches: Result<T>[];
  /** Other theaters around the city that was searched for. */
  nearby: Result<T>[];
}

const RAD = Math.PI / 180;
const EARTH_MILES = 3958.8;
export const NEARBY_MILES = 40;

// What people type -> what the data says.
const QUERY_ALIASES: Record<string, string> = {
  la: "los angeles",
  nyc: "new york",
  sf: "san francisco",
  america: "usa",
  us: "usa",
  "united states": "usa",
  britain: "uk",
  "united kingdom": "uk",
};

const REGIONS: Record<string, Record<string, string>> = {
  USA: {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
    CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
    FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
    IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
    ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
    MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
    NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
    NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
    PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
    TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
    WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  },
  CANADA: {
    AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick",
    NL: "Newfoundland", NS: "Nova Scotia", ON: "Ontario", PE: "Prince Edward Island",
    QC: "Quebec", SK: "Saskatchewan",
  },
};

/** Great-circle distance in miles. */
export function distanceMiles(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatMiles(miles: number): string {
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles).toLocaleString("en-US")} mi`;
}

/** Map zoom that keeps a point this many miles from the center in view. */
export function zoomForMiles(miles: number): number {
  return Math.max(1, Math.min(10, 8.5 - Math.log2(Math.max(miles, 1) / 20)));
}

/** Lower-case words without accents or punctuation: "Montréal, QC" -> montreal qc. */
function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ'’]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

interface Indexed {
  city: string;
  words: string[];
}
const index = new WeakMap<object, Indexed>();

function indexed(f: Searchable): Indexed {
  let entry = index.get(f);
  if (!entry) {
    const parts = f.properties.description.split(", ");
    const region = parts.length > 2 ? REGIONS[parts[parts.length - 1]]?.[parts[1]] : undefined;
    entry = {
      city: fold(parts[0]),
      words: fold(`${f.properties.name} ${f.properties.description} ${region ?? ""}`).split(" "),
    };
    index.set(f, entry);
  }
  return entry;
}

const at = (f: Searchable): LatLng => {
  const [lng, lat] = f.geometry.coordinates;
  return { lat, lng };
};

/**
 * Theaters where every query word starts a word of the name or place, so "la"
 * never finds Dallas. Searching for a city also returns what is close to it.
 * Nearest first when the user's location is known; otherwise theaters in the
 * searched city lead.
 */
export function searchTheaters<T extends Searchable>(
  features: T[],
  query: string,
  from: LatLng | null,
  /** Everything, including filtered-out theaters: used to work out where a city is. */
  all: T[] = features
): SearchResults<T> {
  const typed = fold(query);
  const q = QUERY_ALIASES[typed] ?? typed;
  const words = q.split(" ").filter(Boolean);
  const withMiles = (feature: T): Result<T> => ({
    feature,
    miles: from ? distanceMiles(from, at(feature)) : null,
  });

  const found = words.length
    ? features.filter((f) => {
        const text = indexed(f).words;
        return words.every((w) => text.some((t) => t.startsWith(w)));
      })
    : features;
  const matches = found.map(withMiles);
  if (from) matches.sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0));

  // "los angeles" and "los angeles ca" both name the city.
  const inCity = (f: T) => {
    const { city } = indexed(f);
    return city !== "" && (q === city || q.startsWith(`${city} `));
  };
  const city = words.length ? all.filter(inCity) : [];
  if (!city.length) return { matches, nearby: [] };

  const ordered = from
    ? matches
    : [
        ...matches.filter((r) => inCity(r.feature)),
        ...matches.filter((r) => !inCity(r.feature)),
      ];
  const seen = new Set(found);
  const nearby = features
    .filter((f) => !seen.has(f))
    .map((feature) => ({
      feature,
      gap: Math.min(...city.map((c) => distanceMiles(at(c), at(feature)))),
    }))
    .filter((n) => n.gap <= NEARBY_MILES)
    .sort((a, b) => a.gap - b.gap)
    .map((n) => withMiles(n.feature));
  return { matches: ordered, nearby };
}
