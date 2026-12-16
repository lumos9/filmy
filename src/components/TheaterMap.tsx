"use client";

// The WebGL globe. Loaded on demand by ImaxMap because the map library is by far
// the largest script on the site.
import { Map, MapControls, MapPopup, useMap } from "@/components/ui/map";
import { Tilt } from "@/components/unlumen-ui/tilt";
import {
  COLORS,
  GIANT_COLOR,
  LABELS,
  mapsUrl,
  type Focus,
  type ImaxCollection,
  type ImaxFeature,
} from "@/lib/theaters";
import { CalendarDays, ExternalLink, MapPin, Ruler, Sparkles, X } from "lucide-react";
import type * as maplibre from "maplibre-gl";
import { useEffect, useRef, type ReactNode } from "react";

// Esri raster basemaps — satellite in light mode, dark-gray canvas in dark mode.
// Full StyleSpecification objects handed straight to mapcn's <Map styles=...>.
const LIGHT_STYLE: maplibre.StyleSpecification = {
  version: 8,
  sources: {
    base: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "© Esri, Maxar, Earthstar Geographics",
    },
    labels: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "© Esri",
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#000000" } },
    { id: "base", type: "raster", source: "base", paint: { "raster-opacity": 1 } },
    { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.8 } },
  ],
};

// CARTO "dark matter": a near-black vector basemap with crisp country/admin
// boundaries and subtle place labels — far darker and better-defined than the
// grey Esri canvas. A vector style, so it stays sharp at every zoom on the globe.
const DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const COLOR_MATCH: maplibre.ExpressionSpecification = [
  "match",
  ["get", "category"],
  "Film",
  COLORS.Film,
  "Digital",
  COLORS.Digital,
  COLORS.Other, // default
];

/**
 * Renders the theater dots as a single GeoJSON circle layer (fast for thousands
 * of points — one layer, not per-point markers). Uses the raw MapLibre instance
 * via mapcn's `useMap()` escape hatch. Re-adds itself after theme/style reloads.
 */
const SOURCE = "imax-points";
const LAYER = "imax-points-circles";
const GIANT_LAYER = "imax-giant-rings";

function ImaxPointsLayer({
  data,
  onSelect,
}: {
  data: ImaxCollection;
  onSelect: (f: ImaxFeature) => void;
}) {
  const { map, isLoaded } = useMap();
  const dataRef = useRef(data);
  dataRef.current = data;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Add the source + circle layer + interactions once the map/style is ready.
  // Keyed on `isLoaded` so it re-adds itself after a theme switch reloads the
  // style (MapLibre drops custom layers on setStyle).
  useEffect(() => {
    if (!map || !isLoaded) return;
    if (map.getSource(SOURCE)) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

    map.addSource(SOURCE, { type: "geojson", data: dataRef.current });

    // Grow markers as you zoom in; slightly smaller base on mobile.
    const dotRadius: maplibre.ExpressionSpecification = [
      "interpolate",
      ["linear"],
      ["zoom"],
      1,
      isMobile ? 3 : 4,
      5,
      isMobile ? 5 : 6,
      10,
      9,
    ];

    // Giant-screen halo: an amber ring drawn under the dots, only for >= 80ft
    // venues — marks flagship large-format halls regardless of film/digital.
    map.addLayer({
      id: GIANT_LAYER,
      type: "circle",
      source: SOURCE,
      filter: ["==", ["get", "giant"], true],
      paint: {
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          1,
          isMobile ? 6 : 7,
          5,
          isMobile ? 8 : 9,
          10,
          13,
        ],
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-width": 2,
        "circle-stroke-color": GIANT_COLOR,
        "circle-stroke-opacity": 0.95,
      },
    });

    map.addLayer({
      id: LAYER,
      type: "circle",
      source: SOURCE,
      paint: {
        "circle-radius": dotRadius,
        "circle-color": COLOR_MATCH,
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-opacity": 0.85,
        "circle-opacity": 0.9,
      },
    });

    const handleClick = (
      e: maplibre.MapMouseEvent & { features?: maplibre.MapGeoJSONFeature[] }
    ) => {
      const feature = e.features?.[0];
      if (feature) onSelectRef.current?.(feature as unknown as ImaxFeature);
    };
    const enter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const leave = () => {
      map.getCanvas().style.cursor = "";
    };

    map.on("click", LAYER, handleClick);
    map.on("mouseenter", LAYER, enter);
    map.on("mouseleave", LAYER, leave);

    return () => {
      map.off("click", LAYER, handleClick);
      map.off("mouseenter", LAYER, enter);
      map.off("mouseleave", LAYER, leave);
      try {
        if (map.getLayer(LAYER)) map.removeLayer(LAYER);
        if (map.getLayer(GIANT_LAYER)) map.removeLayer(GIANT_LAYER);
        if (map.getSource(SOURCE)) map.removeSource(SOURCE);
      } catch {
        // style may be mid-reload
      }
    };
  }, [map, isLoaded]);

  // Push new data into the source when the filter changes.
  useEffect(() => {
    if (!map || !isLoaded) return;
    const source = map.getSource(SOURCE) as maplibre.GeoJSONSource | undefined;
    source?.setData(data);
  }, [map, isLoaded, data]);

  return null;
}

/** Flies the map to the latest focus, including one set before the map loaded. */
function FlyTo({ focus }: { focus: Focus | null }) {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (map && isLoaded && focus) map.flyTo(focus);
  }, [map, isLoaded, focus]);
  return null;
}

/** A pretty, tilt-animated theater info card shown inside the map popup. */
function InfoCard({
  feature,
  onClose,
}: {
  feature: ImaxFeature;
  onClose: () => void;
}) {
  const p = feature.properties;
  const color = COLORS[p.category];
  return (
    <Tilt rotationFactor={5} className="w-64 [transform-style:preserve-3d]">
      <div className="relative overflow-hidden rounded-xl border border-border/60 bg-popover text-popover-foreground text-left shadow-2xl ring-1 ring-black/5">
        {/* category accent bar */}
        <div className="h-1 w-full" style={{ background: color }} />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2.5 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>

        <div className="flex flex-col gap-2 p-3.5">
          <div className="flex flex-col gap-1 pr-6">
            <a
              href={mapsUrl(p)}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in Google Maps for showtimes & tickets"
              className="group inline-flex items-start gap-1 text-sm font-semibold leading-snug hover:underline"
            >
              <span>{p.name}</span>
              <ExternalLink className="mt-0.5 size-3 shrink-0 opacity-50 transition-opacity group-hover:opacity-100" />
            </a>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
              <span
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ background: color }}
              />
              <span className="font-medium">
                {LABELS[p.category]}
              </span>
              {p.formats && (
                <span className="text-muted-foreground">{p.formats}</span>
              )}
              {p.giant && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    background: `${GIANT_COLOR}33`,
                    boxShadow: `inset 0 0 0 1px ${GIANT_COLOR}`,
                  }}
                >
                  <Sparkles className="size-2.5" />
                  Giant screen
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <InfoRow icon={MapPin}>{p.description}</InfoRow>
            {p.approximate && (
              <InfoRow icon={MapPin}>Pin shows the city, not the exact address</InfoRow>
            )}
            {p.screenSizeFt && <InfoRow icon={Ruler}>{p.screenSizeFt}</InfoRow>}
            {p.opened && (
              <InfoRow icon={CalendarDays}>Opened {p.opened}</InfoRow>
            )}
          </div>
        </div>
      </div>
    </Tilt>
  );
}

function InfoRow({
  icon: Icon,
  children,
}: {
  icon: typeof MapPin;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-1.5">
      <Icon className="mt-0.5 size-3.5 shrink-0 opacity-70" />
      <span className="leading-snug">{children}</span>
    </div>
  );
}

export default function TheaterMap({
  data,
  focus,
  selected,
  onSelect,
}: {
  data: ImaxCollection;
  focus: Focus | null;
  selected: ImaxFeature | null;
  onSelect: (f: ImaxFeature | null) => void;
}) {
  return (
    <>
      {/* Strip MapLibre's default popup chrome so our own card is the surface */}
      <style>{`
        .maplibregl-popup-content { background: transparent !important; box-shadow: none !important; border: none !important; padding: 0 !important; }
        .maplibregl-popup-tip { display: none !important; }
        .maplibregl-ctrl-logo { display: none !important; }
      `}</style>
      <Map
        className="h-full w-full"
        styles={{ light: LIGHT_STYLE, dark: DARK_STYLE }}
        projection={{ type: "globe" }}
        center={[-98.5795, 39.8283]}
        zoom={window.innerWidth < 768 ? 1 : 1.75}
        minZoom={0.5}
        maxZoom={16}
        attributionControl={false}
      >
        <ImaxPointsLayer data={data} onSelect={onSelect} />
        <FlyTo focus={focus} />
        <MapControls position="bottom-right" showZoom showCompass showFullscreen />
        {selected && (
          <MapPopup
            longitude={selected.geometry.coordinates[0]}
            latitude={selected.geometry.coordinates[1]}
            offset={14}
            onClose={() => onSelect(null)}
            className="!max-w-none !border-0 !bg-transparent !p-0 !shadow-none"
          >
            <InfoCard feature={selected} onClose={() => onSelect(null)} />
          </MapPopup>
        )}
      </Map>
    </>
  );
}
