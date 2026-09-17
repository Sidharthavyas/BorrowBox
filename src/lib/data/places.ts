/**
 * Approximate locality centroids for Mumbai Metropolitan Region.
 * Used only to estimate rough distances between localities — never exact addresses.
 * Server APIs use these centroids for privacy-conscious geospatial search.
 */
export const AREA_COORDS: Record<string, readonly [number, number]> = {
  "Andheri West": [19.1364, 72.8296],
  "Andheri East": [19.1136, 72.8697],
  "Bandra West": [19.0596, 72.8295],
  Powai: [19.1176, 72.906],
  Borivali: [19.2307, 72.8567],
  Goregaon: [19.1663, 72.8526],
  Malad: [19.1874, 72.8484],
  "Vile Parle": [19.099, 72.844],
  Ghatkopar: [19.079, 72.908],
  Kurla: [19.0728, 72.8826],
  Dadar: [19.0178, 72.8478],
  "Lower Parel": [18.995, 72.83],
  Worli: [19.0, 72.815],
  BKC: [19.066, 72.868],
  Thane: [19.2183, 72.9781],
  Vashi: [19.0771, 72.9986],
  Nerul: [19.033, 73.0297],
  Kandivali: [19.2041, 72.852],
  Dombivli: [19.2094, 73.0939],
};

/** Localities a member can pick as their pickup area. */
export const AREAS = Object.keys(AREA_COORDS);

const CITY_COORDS: Record<string, readonly [number, number]> = {
  Mumbai: [19.076, 72.8777],
  "Navi Mumbai": [19.033, 73.0297],
};

/** Places a person can browse around. BorrowBox launches in the Mumbai region first. */
export const LOCATIONS = ["Mumbai", "Andheri West", "Powai", "Bandra West", "Thane", "Navi Mumbai"];

export function cityForArea(area: string): string {
  return area === "Vashi" || area === "Nerul" ? "Navi Mumbai" : "Mumbai";
}

export function coordsFor(place: string): readonly [number, number] | null {
  return AREA_COORDS[place] ?? CITY_COORDS[place] ?? null;
}

/** Straight-line distance in km, rounded to one decimal. */
export function distanceBetween(a: string, b: string): number | null {
  const p = coordsFor(a);
  const q = coordsFor(b);
  if (!p || !q) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(q[0] - p[0]);
  const dLng = rad(q[1] - p[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(p[0])) * Math.cos(rad(q[0])) * Math.sin(dLng / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h));
  return Math.max(0.3, Math.round(km * 10) / 10);
}
