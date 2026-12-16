"use client";

import ErrorBoundary from "@/components/ErrorBoundary";
import TheaterFinder from "@/components/TheaterFinder";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ShimmerSkeleton } from "@/components/unlumen-ui/shimmer-skeleton";
import { GIANT_MIN_FT, type ScreenCategory } from "@/lib/screens";
import {
  COLORS,
  GIANT_COLOR,
  LABELS,
  type Focus,
  type ImaxCollection,
  type ImaxFeature,
} from "@/lib/theaters";
import { formatMiles, zoomForMiles, type LatLng } from "@/lib/theater-search";
import { useTheaterFinder } from "@/lib/use-theater-finder";
import { cn } from "@/lib/utils";
import { List, Loader2, LocateFixed, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const TheaterMap = dynamic(() => import("@/components/TheaterMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <ShimmerSkeleton className="size-40 rounded-full md:size-64" />
    </div>
  ),
});

const CATEGORIES = ["All", "Film", "Digital", "Other"] as const;
type Category = (typeof CATEGORIES)[number];

const CAT_DESCRIPTIONS: Record<ScreenCategory, string> = {
  Film: "Has a 15/70mm film projector. Film runs only for some releases, so check what is showing.",
  Digital: "Digital IMAX, with laser or xenon projection",
  Other: "No recognized IMAX format: legacy, dome, or non-IMAX setups",
};

/** Shown in place of the map when WebGL is missing or the map fails to start. */
function MapUnavailable() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/30 p-6 text-center">
      <p className="font-medium">The map can&apos;t be shown on this device</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        It may be offline, or WebGL may be turned off. You can still search
        every theater by city or distance.
      </p>
    </div>
  );
}


/** Neutral text with a colour dot, so every filter stays readable in both themes. */
function FilterChip({
  active,
  color,
  ring = false,
  label,
  count,
  onClick,
}: {
  active: boolean;
  color?: string;
  ring?: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium outline-none before:absolute before:-inset-y-1.5 before:inset-x-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:h-9 lg:gap-2 lg:px-3.5 lg:text-sm",
        active ? "border-foreground bg-foreground text-background" : "hover:bg-muted"
      )}
    >
      {color && (
        <span
          className="size-2 rounded-full lg:size-2.5"
          style={ring ? { border: `2px solid ${color}` } : { background: color }}
        />
      )}
      {label}
      <span className="tabular-nums opacity-70">{count.toLocaleString("en-US")}</span>
    </button>
  );
}

export default function ImaxMap({ data }: { data: ImaxCollection }) {
  const [activeFilter, setActiveFilter] = useState<Category>("All");
  const [giantOnly, setGiantOnly] = useState(false);
  const [selected, setSelected] = useState<ImaxFeature | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [user, setUser] = useState<LatLng | null>(null);

  const { counts, giantCount } = useMemo(() => {
    const c: Record<Category, number> = {
      All: data.features.length,
      Film: 0,
      Digital: 0,
      Other: 0,
    };
    let g = 0;
    for (const f of data.features) {
      c[f.properties.category]++;
      if (f.properties.giant) g++;
    }
    return { counts: c, giantCount: g };
  }, [data]);

  const filtered = useMemo<ImaxCollection>(() => {
    let feats = data.features;
    if (activeFilter !== "All") {
      feats = feats.filter((f) => f.properties.category === activeFilter);
    }
    if (giantOnly) feats = feats.filter((f) => f.properties.giant);
    return { type: "FeatureCollection", features: feats };
  }, [data, activeFilter, giantOnly]);

  const onLocate = useCallback((at: LatLng) => {
    setSelected(null);
    setSearchOpen(false);
    setUser(at);
  }, []);
  const finder = useTheaterFinder(filtered.features, data.features, onLocate);
  const top = finder.matches[0] ?? finder.nearby[0];

  // Once we know where the user is, keep the three nearest matches in view, also
  // after a filter change, so a filter never leaves them looking at an empty map.
  const matchesRef = useRef(finder.matches);
  matchesRef.current = finder.matches;
  useEffect(() => {
    if (!user) return;
    const reach = matchesRef.current.slice(0, 3).at(-1)?.miles;
    if (reach != null) {
      setFocus({ center: [user.lng, user.lat], zoom: zoomForMiles(reach) });
    }
  }, [user, filtered]);

  const show = (f: ImaxFeature) => {
    const [lng, lat] = f.geometry.coordinates;
    setSelected(f);
    setFocus({ center: [lng, lat], zoom: 11 });
    setSearchOpen(false);
  };
  const showTop = () => {
    if (!top) return;
    const [lng, lat] = top.feature.geometry.coordinates;
    setSelected(null);
    setFocus({ center: [lng, lat], zoom: 9 });
    setSearchOpen(false);
  };
  const changeFilter = (change: () => void) => {
    setSelected(null);
    change();
  };

  const caption =
    activeFilter === "All"
      ? "Tap a point for details. An amber ring marks a giant screen."
      : CAT_DESCRIPTIONS[activeFilter];
  const panel = { finder, selectedId: selected?.properties.id, onSelect: show, onSubmit: showTop };

  return (
    // On phones everything that reacts to a tap fits in one screen, map included.
    <div className="flex h-[calc(100svh-6rem)] min-h-[440px] w-full flex-col gap-3 lg:h-auto">
      <div className="flex items-center gap-2 lg:justify-center">
        <Button
          variant="outline"
          aria-label="Search theaters"
          onClick={() => setSearchOpen(true)}
          className="size-10 shrink-0 rounded-full lg:hidden"
        >
          <Search className="size-5" />
        </Button>
        {/* Filters: projection type (exclusive) + a giant-screen toggle */}
        <div
          role="group"
          aria-label="Filter theaters"
          className="-my-1.5 -mr-4 flex min-w-0 gap-1.5 overflow-x-auto py-1.5 pr-4 [scrollbar-width:none] lg:mr-0 lg:gap-2 lg:pr-0 [&::-webkit-scrollbar]:hidden"
        >
          {CATEGORIES.filter((cat) => counts[cat] > 0).map((cat) => (
            <FilterChip
              key={cat}
              active={activeFilter === cat}
              color={cat === "All" ? undefined : COLORS[cat]}
              label={cat === "All" ? "All" : LABELS[cat]}
              count={counts[cat]}
              onClick={() => changeFilter(() => setActiveFilter(cat))}
            />
          ))}
          <FilterChip
            active={giantOnly}
            color={GIANT_COLOR}
            ring
            label={`Giant, ${GIANT_MIN_FT}ft+`}
            count={giantCount}
            onClick={() => changeFilter(() => setGiantOnly((v) => !v))}
          />
        </div>
      </div>

      <p className="hidden px-2 text-center text-xs text-muted-foreground lg:block">{caption}</p>

      <div className="grid min-h-0 w-full flex-1 gap-3 lg:h-[650px] lg:flex-none lg:grid-cols-[1fr_340px] lg:grid-rows-[minmax(0,1fr)]">
        <div className="relative min-h-0 w-full overflow-hidden rounded-lg border border-border/20">
          <ErrorBoundary fallback={<MapUnavailable />}>
            <TheaterMap
              data={filtered}
              focus={focus}
              selected={selected}
              onSelect={setSelected}
            />
          </ErrorBoundary>
        </div>
        <TheaterFinder
          {...panel}
          className="hidden rounded-lg border bg-card text-card-foreground lg:flex"
        />
      </div>

      {/* Phones: what the map is showing, and the way to the full list */}
      <div className="flex min-h-14 items-center gap-3 rounded-lg border bg-card p-1.5 pl-3 text-left text-card-foreground lg:hidden">
        {finder.active && top && !finder.problem ? (
          <button
            type="button"
            onClick={() => show(top.feature)}
            className="min-w-0 flex-1 cursor-pointer py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="block truncate text-sm font-medium">{top.feature.properties.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {top.miles !== null
                ? `Nearest, ${top.feature.properties.approximate ? "about " : ""}${formatMiles(top.miles)} away`
                : top.feature.properties.description}
            </span>
          </button>
        ) : (
          <p role="status" className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
            {finder.problem ?? (finder.active ? "No theaters match this search and filter." : caption)}
          </p>
        )}
        {finder.active || finder.problem ? (
          <Button
            variant="secondary"
            onClick={() => setSearchOpen(true)}
            className="h-11 shrink-0"
          >
            {finder.active ? <List /> : <Search />}
            {finder.active ? "List" : "Search"}
          </Button>
        ) : (
          <Button onClick={finder.locate} disabled={finder.locating} className="h-11 shrink-0">
            {finder.locating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
            Near me
          </Button>
        )}
      </div>

      <Sheet open={searchOpen} onOpenChange={setSearchOpen}>
        <SheetContent side="bottom" className="h-[100dvh] gap-0 border-0 lg:hidden">
          <SheetTitle className="flex h-15 shrink-0 items-center px-4 text-lg">
            Find a theater
          </SheetTitle>
          <SheetDescription className="sr-only">
            Search by city, state or theater, then pick one to see it on the map.
          </SheetDescription>
          <TheaterFinder {...panel} className="flex-1" />
        </SheetContent>
      </Sheet>
    </div>
  );
}
