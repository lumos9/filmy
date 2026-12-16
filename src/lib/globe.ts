// Orthographic globe maths shared by the home-page canvas and the share image.

export interface GlobeData {
  /** Flat [lng, lat, lng, lat, …] list of land dots. */
  land: number[];
  /** [lng, lat, isFilm] per theater. */
  theaters: [number, number, 0 | 1][];
}

const RAD = Math.PI / 180;

/**
 * Project a point onto a unit globe centred on (centerLng, centerLat).
 * x grows right, y grows down; `depth` is 1 facing the viewer, 0 at the edge
 * and negative on the hidden side.
 */
export function project(
  lng: number,
  lat: number,
  centerLng: number,
  centerLat: number
): { x: number; y: number; depth: number } {
  const dLng = (lng - centerLng) * RAD;
  const phi = lat * RAD;
  const phi0 = centerLat * RAD;
  const cosPhi = Math.cos(phi);
  return {
    x: cosPhi * Math.sin(dLng),
    y: -(Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * cosPhi * Math.cos(dLng)),
    depth: Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * cosPhi * Math.cos(dLng),
  };
}
