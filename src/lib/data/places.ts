/**
 * Approximate locality centroids for Mumbai Metropolitan Region.
 * Used only to estimate rough distances between known localities — never exact addresses.
 * Custom localities remain fully usable for city/locality filtering even when no centroid is known.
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

export interface PlaceOption {
  city: string;
  area: string;
}

/** Existing launch locations, now grouped so more localities can be added per city. */
export const DEFAULT_PLACES: readonly PlaceOption[] = [
  { city: "Mumbai", area: "Andheri West" },
  { city: "Mumbai", area: "Andheri East" },
  { city: "Mumbai", area: "Bandra West" },
  { city: "Mumbai", area: "Powai" },
  { city: "Mumbai", area: "Borivali" },
  { city: "Mumbai", area: "Goregaon" },
  { city: "Mumbai", area: "Malad" },
  { city: "Mumbai", area: "Vile Parle" },
  { city: "Mumbai", area: "Ghatkopar" },
  { city: "Mumbai", area: "Kurla" },
  { city: "Mumbai", area: "Dadar" },
  { city: "Mumbai", area: "Lower Parel" },
  { city: "Mumbai", area: "Worli" },
  { city: "Mumbai", area: "BKC" },
  { city: "Mumbai", area: "Thane" },
  { city: "Mumbai", area: "Kandivali" },
  { city: "Mumbai", area: "Dombivli" },
  { city: "Navi Mumbai", area: "Vashi" },
  { city: "Navi Mumbai", area: "Nerul" },
];

export const AREAS = [...new Set(DEFAULT_PLACES.map((place) => place.area))];
export const CITIES = [...new Set(DEFAULT_PLACES.map((place) => place.city))];
/** Backward-compatible browse choices. */
export const LOCATIONS = [...new Set([...CITIES, ...["Andheri West", "Powai", "Bandra West", "Thane"]])];

const CITY_COORDS: Record<string, readonly [number, number]> = {
  Mumbai: [19.076, 72.8777],
  "Navi Mumbai": [19.033, 73.0297],
};

export function normalisePlacePart(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 80);
}

export function cityForArea(area: string): string {
  return DEFAULT_PLACES.find((place) => place.area === area)?.city ?? "Mumbai";
}

export function areasForCity(city: string, places: readonly PlaceOption[] = DEFAULT_PLACES): string[] {
  return [...new Set(places.filter((place) => place.city === city).map((place) => place.area))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function mergePlaces(extra: readonly PlaceOption[] = []): PlaceOption[] {
  const seen = new Set<string>();
  return [...DEFAULT_PLACES, ...extra]
    .map((place) => ({ city: normalisePlacePart(place.city), area: normalisePlacePart(place.area) }))
    .filter((place) => {
      if (!place.city || !place.area) return false;
      const key = `${place.city.toLowerCase()}\u0000${place.area.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.city.localeCompare(b.city) || a.area.localeCompare(b.area));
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
