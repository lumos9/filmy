import ScreensDisplay from "@/components/ScreensDisplay";
import meta from "@/data/screens.meta.json";
import type { Metadata } from "next";
import { preload } from "react-dom";

export const metadata: Metadata = { title: "IMAX screens map" };

export default function ScreensPage() {
  // Start the data download with the HTML instead of after the JavaScript runs.
  preload("/screens.geojson", { as: "fetch", crossOrigin: "anonymous" });

  const updated = new Date(meta.updated).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const link = "underline underline-offset-2";

  return (
    <div className="w-full flex flex-col items-center text-center p-4">
      <ScreensDisplay />
      <p className="mt-4 max-w-2xl text-xs leading-relaxed text-muted-foreground">
        Theater list updated {updated}, from the{" "}
        <a className={link} href="https://github.com/r-imax/imaxguide">
          r/IMAX community list
        </a>
        . Locations and map ©{" "}
        <a className={link} href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>
        , ©{" "}
        <a className={link} href="https://carto.com/attributions">
          CARTO
        </a>{" "}
        and Esri. Filmy is not affiliated with IMAX. Check with the theater
        before you travel.
      </p>
    </div>
  );
}
