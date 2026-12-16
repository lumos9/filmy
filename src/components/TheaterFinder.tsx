"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMiles, type Result } from "@/lib/theater-search";
import { COLORS, mapsUrl, type ImaxFeature } from "@/lib/theaters";
import type { Finder } from "@/lib/use-theater-finder";
import { cn } from "@/lib/utils";
import { ExternalLink, Loader2, LocateFixed, Search } from "lucide-react";

const MAX_RESULTS = 50;

function Row({
  result: { feature, miles },
  selected,
  onSelect,
}: {
  result: Result<ImaxFeature>;
  selected: boolean;
  onSelect: (f: ImaxFeature) => void;
}) {
  const p = feature.properties;
  return (
    <li className={cn("flex items-stretch hover:bg-muted/60", selected && "bg-muted")}>
      <button
        type="button"
        onClick={() => onSelect(feature)}
        className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          className="mt-1.5 size-2 shrink-0 rounded-full"
          style={{ background: COLORS[p.category] }}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium leading-snug">{p.name}</span>
          <span className="block text-xs leading-relaxed text-muted-foreground">
            {p.description}
            {p.category === "Film" && " · 15/70mm film"}
            {p.giant && " · Giant screen"}
          </span>
        </span>
        {miles !== null && (
          <span className="shrink-0 text-xs leading-5 tabular-nums text-muted-foreground">
            {p.approximate && "about "}
            {formatMiles(miles)}
          </span>
        )}
      </button>
      <a
        href={mapsUrl(p)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${p.name} in Google Maps`}
        className="flex w-11 shrink-0 items-center justify-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ExternalLink className="size-4" />
      </a>
    </li>
  );
}

/**
 * Search box, "near me" and the results. Shown beside the map on wide screens and
 * inside a full-screen popup on phones. Works without the map.
 */
export default function TheaterFinder({
  finder,
  selectedId,
  onSelect,
  onSubmit,
  className,
}: {
  finder: Finder;
  selectedId?: string;
  onSelect: (f: ImaxFeature) => void;
  /** Enter key: show the top result on the map. */
  onSubmit: () => void;
  className?: string;
}) {
  const { query, setQuery, located, locating, locate, problem, active, matches, nearby } = finder;
  const shown = matches.slice(0, MAX_RESULTS);
  const more = nearby.slice(0, MAX_RESULTS);

  let status = problem;
  if (!status && active) {
    status = matches.length === 0 && more.length > 0
      ? "None in that city. Here is what is close by."
      : `${matches.length.toLocaleString("en-US")} ${matches.length === 1 ? "theater" : "theaters"}`;
    if (located && matches.length > 1) status += ", nearest first";
    if (matches.length > MAX_RESULTS) status += `. Showing ${MAX_RESULTS}.`;
  }
  const row = (r: Result<ImaxFeature>) => (
    <Row
      key={r.feature.properties.id}
      result={r}
      selected={r.feature.properties.id === selectedId}
      onSelect={onSelect}
    />
  );

  return (
    <section
      aria-label="Find a theater"
      className={cn("flex min-h-0 flex-col overflow-hidden text-left", className)}
    >
      <form
        role="search"
        className="flex flex-col gap-2 border-b p-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="City, state or theater"
            aria-label="Search by city, state or theater"
            className="h-11 pl-9"
          />
        </div>
        <Button type="button" onClick={locate} disabled={locating} className="h-11 w-full">
          {locating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
          {locating ? "Finding you…" : "Near me"}
        </Button>
        <p role="status" className="text-xs leading-relaxed text-muted-foreground empty:hidden">
          {status}
        </p>
      </form>

      {!active ? (
        <p className="p-4 text-sm leading-relaxed text-muted-foreground">
          Search for a city, or use your location to see the closest IMAX
          screens. Filmy never stores your location.
        </p>
      ) : shown.length + more.length === 0 ? (
        <p className="p-4 text-sm leading-relaxed text-muted-foreground">
          No theaters match. Try a larger city nearby, or a different filter.
        </p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="divide-y">{shown.map(row)}</ul>
          {more.length > 0 && (
            <>
              <h2 className="border-y bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground">
                Close by
              </h2>
              <ul className="divide-y">{more.map(row)}</ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
