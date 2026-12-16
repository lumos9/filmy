import { project, type GlobeData } from "@/lib/globe";
import { classifyType, loadScreens } from "@/lib/screens";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Filmy: a globe of IMAX theaters worldwide";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const R = 290;

function globeSvg({ land, theaters }: GlobeData): string {
  const dot = (lng: number, lat: number, r: number, fill: string, opacity = 1) => {
    const p = project(lng, lat, -100, 28);
    if (p.depth <= 0.02) return "";
    const o = (opacity * Math.min(1, 0.25 + p.depth)).toFixed(2);
    return `<circle cx="${(300 + p.x * R).toFixed(1)}" cy="${(300 + p.y * R).toFixed(1)}" r="${r}" fill="${fill}" fill-opacity="${o}"/>`;
  };
  let dots = "";
  for (let i = 0; i < land.length; i += 2) dots += dot(land[i], land[i + 1], 1.5, "#64748b", 0.7);
  for (const [lng, lat, film] of theaters) if (!film) dots += dot(lng, lat, 3, "#FF4500", 0.9);
  for (const [lng, lat, film] of theaters) {
    if (film) dots += dot(lng, lat, 9, "#1E90FF", 0.3) + dot(lng, lat, 4.2, "#8cc8ff");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><circle cx="300" cy="300" r="${R}" fill="#111827" stroke="#334155"/>${dots}</svg>`;
}

export default async function OpengraphImage() {
  const globe = JSON.parse(
    await readFile(join(process.cwd(), "public/globe.json"), "utf8")
  ) as GlobeData;
  const screens = loadScreens();
  const film = screens.filter((s) => classifyType(s.formats) === "Film").length;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "#07090d",
          color: "#fff",
          padding: "0 20px 0 64px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 500 }}>
          <div style={{ fontSize: 34, color: "#94a3b8" }}>Filmy</div>
          <div style={{ fontSize: 68, lineHeight: 1.08, marginTop: 20 }}>
            Find a true IMAX screen near you
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.4, color: "#94a3b8", marginTop: 28 }}>
            {`${screens.length.toLocaleString("en-US")} theaters mapped, ${film} with 15/70mm film`}
          </div>
        </div>
        <img
          alt=""
          width={600}
          height={600}
          src={`data:image/svg+xml;base64,${Buffer.from(globeSvg(globe)).toString("base64")}`}
        />
      </div>
    ),
    size
  );
}
