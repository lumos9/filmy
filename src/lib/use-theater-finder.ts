"use client";

import { searchTheaters, type LatLng } from "@/lib/theater-search";
import type { ImaxFeature } from "@/lib/theaters";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const UNAVAILABLE = "Your location isn't available right now. Search for your city instead.";
const LOCATION_ERRORS: Record<number, string> = {
  1: "Location is blocked for this site. Search for your city instead.",
  2: UNAVAILABLE,
  3: "Finding your location took too long. Try again, or search for your city.",
};

/**
 * Search text, the user's location and the resulting lists. Lives above the side
 * panel and the phone popup so closing the popup keeps the search.
 */
export function useTheaterFinder(
  features: ImaxFeature[],
  all: ImaxFeature[],
  onLocate: (at: LatLng) => void
) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onLocateRef = useRef(onLocate);
  onLocateRef.current = onLocate;

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setProblem(UNAVAILABLE);
      return;
    }
    setLocating(true);
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const at = { lat: coords.latitude, lng: coords.longitude };
        setFrom(at);
        setQuery("");
        setLocating(false);
        onLocateRef.current(at);
      },
      (err) => {
        setProblem(LOCATION_ERRORS[err.code] ?? UNAVAILABLE);
        setLocating(false);
      },
      { timeout: 10_000, maximumAge: 300_000 }
    );
  }, []);

  // The home page's "Find IMAX near me" button lands here with ?near=1.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("near")) locate();
  }, [locate]);

  const active = query.trim() !== "" || from !== null;
  const { matches, nearby } = useMemo(
    () =>
      active ? searchTheaters(features, query, from, all) : { matches: [], nearby: [] },
    [active, features, all, query, from]
  );

  return {
    query,
    setQuery: (q: string) => {
      setQuery(q);
      setProblem(null);
    },
    located: from !== null,
    locating,
    locate,
    problem,
    active,
    matches,
    nearby,
  };
}

export type Finder = ReturnType<typeof useTheaterFinder>;
