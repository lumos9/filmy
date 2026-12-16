import HeroGlobe from "@/components/HeroGlobe";
import { Button } from "@/components/ui/button";
import { classifyType, GIANT_MIN_FT, isGiant, loadScreens } from "@/lib/screens";
import { ArrowRight, LocateFixed } from "lucide-react";
import Link from "next/link";

// Camera negative areas in mm, drawn to scale below (same figures as /sensors).
const FRAMES = [
  { name: "IMAX 70mm (15-perf)", w: 70.41, h: 56.62, color: "#1E90FF" },
  { name: "Regular 70mm (5-perf)", w: 52.15, h: 23.07, color: "#94a3b8" },
  { name: "35mm (4-perf)", w: 24.9, h: 18.7, color: "#FF4500" },
];

export default function Home() {
  const screens = loadScreens();
  const total = screens.length.toLocaleString("en-US");
  const film = screens.filter((s) => classifyType(s.formats) === "Film").length;
  const giant = screens.filter((s) => isGiant(s.screen_size_ft)).length;
  const countries = new Set(screens.map((s) => s.country).filter(Boolean)).size;
  const stats = [
    { value: film, label: "with a 15/70mm film projector", color: "#1E90FF" },
    { value: giant, label: `screens ${GIANT_MIN_FT}ft or larger`, color: "#FBBF24" },
    { value: countries, label: "countries and regions", color: "#e2e8f0" },
  ];

  return (
    // Always dark, like the theater it is about.
    <div className="dark w-full overflow-hidden bg-[#07090d] text-foreground">
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 pb-12 pt-10 md:min-h-[calc(100svh-4rem)] md:grid-cols-[1.05fr_1fr] md:gap-6 md:py-10">
        <div className="flex flex-col items-start gap-6">
          <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Find a true IMAX screen near you
          </h1>
          <p className="max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground">
            Not every IMAX is the same. Filmy maps {total} theaters and shows
            which ones have 15/70mm film projectors, which are digital, and
            which have a giant screen.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link href="/screens?near=1">
                <LocateFixed className="size-5" /> Find IMAX near me
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <Link href="/screens">Explore the map</Link>
            </Button>
          </div>
          <dl className="mt-2 grid w-full max-w-lg grid-cols-3 gap-4 border-t border-border pt-6">
            {stats.map(({ value, label, color }) => (
              <div key={label} className="flex flex-col-reverse justify-end gap-1">
                <dt className="text-sm leading-snug text-muted-foreground">{label}</dt>
                <dd className="text-3xl font-semibold tabular-nums" style={{ color }}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <figure className="mx-auto w-full max-w-[560px]">
          <HeroGlobe
            label={`Globe showing ${total} IMAX theaters, ${film} of them with 15/70mm film`}
          />
          <figcaption className="mt-3 flex justify-center gap-5 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[#1E90FF]" /> 15/70mm film
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-[#FF4500]" /> Digital and other
            </span>
          </figcaption>
        </figure>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 md:grid-cols-2 md:py-20">
          <svg
            viewBox="-1 -1 72.41 58.62"
            role="img"
            aria-label="IMAX 70mm, regular 70mm and 35mm film frames drawn to the same scale"
            className="mx-auto w-full max-w-md"
          >
            {FRAMES.map((f) => (
              <g key={f.name}>
                <rect
                  y={56.62 - f.h}
                  width={f.w}
                  height={f.h}
                  rx={0.8}
                  fill={f.color}
                  fillOpacity={0.1}
                  stroke={f.color}
                  strokeWidth={0.4}
                />
                <text x={f.w - 2} y={56.62 - f.h + 3.3} fontSize={2.6} textAnchor="end" fill={f.color}>
                  {f.name}
                </text>
              </g>
            ))}
          </svg>
          <div className="flex flex-col items-start gap-4">
            <h2 className="text-balance text-3xl font-semibold tracking-tight">
              One IMAX 70mm frame holds 8.5 times the area of 35mm
            </h2>
            <p className="max-w-md text-pretty leading-relaxed text-muted-foreground">
              It is also 3.3 times the area of regular 70mm, which is why it
              stays sharp on a screen several stories tall.
              Compare film and digital sensors side by side, at the same scale.
            </p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
              Frames are shown as shot in the camera. Both 70mm formats are shot
              on 65mm film and printed on 70mm for projection.
            </p>
            <Button asChild variant="outline" size="lg">
              <Link href="/sensors">
                Compare sensors <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
