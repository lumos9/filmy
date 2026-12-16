"use client";

import { project, type GlobeData } from "@/lib/globe";
import { useEffect, useRef } from "react";

const START = { lng: -100, lat: 28 };
const DEGREES_PER_SECOND = 4;
const FRAME_MS = 1000 / 30; // it turns slowly, so 30 fps looks the same as 60

/**
 * One dot drawn once and then stamped, instead of tracing thousands of circles on
 * every frame.
 */
function makeDot(color: string): HTMLCanvasElement {
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const ctx = dot.getContext("2d");
  if (ctx) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  return dot;
}

/**
 * Slowly turning globe of every theater in the dataset, drawn on a 2D canvas so
 * the landing page needs neither WebGL nor the map library. Drag to spin it.
 */
export default function HeroGlobe({ label }: { label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const abort = new AbortController();
    const view = { ...START };
    const dots = {
      digital: makeDot("#FF4500"),
      glow: makeDot("#1E90FF"),
      film: makeDot("#8cc8ff"),
    };
    let data: GlobeData | null = null;
    let size = 0;
    let frame = 0;
    let last = 0;
    let visible = true;
    let drag: { x: number; y: number; lng: number; lat: number } | null = null;

    const draw = () => {
      if (!size) return;
      const r = size * 0.47;
      const c = size / 2;
      ctx.clearRect(0, 0, size, size);

      const shade = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
      shade.addColorStop(0, "#1b2436");
      shade.addColorStop(1, "#0a0d14");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(148,163,184,0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (!data) return;

      const unit = size / 560;
      // Without an image the dot is a plain square: at land-dot size it looks the same.
      const dot = (
        lng: number,
        lat: number,
        radius: number,
        alpha: number,
        image?: HTMLCanvasElement
      ) => {
        const p = project(lng, lat, view.lng, view.lat);
        if (p.depth <= 0.02) return;
        // Fade and shrink towards the edge so the sphere reads as round.
        ctx.globalAlpha = alpha * Math.min(1, 0.25 + p.depth);
        const half = radius * unit * (0.6 + 0.4 * p.depth);
        const x = c + p.x * r - half;
        const y = c + p.y * r - half;
        if (image) ctx.drawImage(image, x, y, half * 2, half * 2);
        else ctx.fillRect(x, y, half * 2, half * 2);
      };

      ctx.fillStyle = "#64748b";
      for (let i = 0; i < data.land.length; i += 2) dot(data.land[i], data.land[i + 1], 1.1, 0.6);
      for (const [lng, lat, film] of data.theaters) if (!film) dot(lng, lat, 2.2, 0.85, dots.digital);
      // Film last, so the rare ones are never buried.
      for (const [lng, lat, film] of data.theaters) {
        if (!film) continue;
        dot(lng, lat, 8, 0.28, dots.glow);
        dot(lng, lat, 3.4, 1, dots.film);
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // Half a refresh of slack, so a 60 Hz screen does not drop to 20 fps.
      if (last && !drag && now - last < FRAME_MS - 8) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (!drag) view.lng += DEGREES_PER_SECOND * dt;
      draw();
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !still.matches) frame = requestAnimationFrame(tick);
      else draw();
    };

    const resize = new ResizeObserver(([entry]) => {
      size = entry.contentRect.width;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    });
    resize.observe(canvas);
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    onScreen.observe(canvas);

    const on = { signal: abort.signal };
    still.addEventListener("change", sync, on);
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        drag = { x: e.clientX, y: e.clientY, ...view };
        canvas.setPointerCapture(e.pointerId);
      },
      on
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        if (!drag) return;
        view.lng = drag.lng - (e.clientX - drag.x) * 0.3;
        view.lat = Math.max(-60, Math.min(60, drag.lat + (e.clientY - drag.y) * 0.3));
        if (still.matches) draw();
      },
      on
    );
    const release = () => {
      drag = null;
    };
    canvas.addEventListener("pointerup", release, on);
    canvas.addEventListener("pointercancel", release, on);

    fetch("/globe.json", on)
      .then((res) => {
        if (!res.ok) throw new Error(`globe.json: ${res.status}`);
        return res.json();
      })
      .then((json: GlobeData) => {
        data = json;
        draw();
      })
      .catch((err) => {
        // Decorative: the plain sphere stays and the page works without it.
        if (!abort.signal.aborted) console.error("HeroGlobe:", err);
      });

    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      resize.disconnect();
      onScreen.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className="block aspect-square w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
    />
  );
}
