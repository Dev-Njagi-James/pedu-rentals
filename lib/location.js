export const BOUNDS = { south: -1.70, north: -0.90, west: 36.50, east: 37.35 };

const COORDS = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const GOOGLE_HOSTS = ["www.google.com", "google.com", "maps.google.com"];

export function isInBounds({ lat, lng }) {
  return (
    lat >= BOUNDS.south && lat <= BOUNDS.north &&
    lng >= BOUNDS.west && lng <= BOUNDS.east
  );
}

function isGoogleMapsUrl(text) {
  try {
    const url = new URL(text);
    return (
      url.protocol === "https:" &&
      GOOGLE_HOSTS.includes(url.hostname) &&
      url.pathname.startsWith("/maps")
    );
  } catch {
    return false;
  }
}

// Returns { type: "empty" | "coords" | "url" | "invalid", ... }
export function parseLocation(value) {
  const text = (value ?? "").trim();
  if (!text) return { type: "empty" };

  const match = text.match(COORDS);
  if (match) {
    return { type: "coords", lat: Number(match[1]), lng: Number(match[2]) };
  }

  if (isGoogleMapsUrl(text)) return { type: "url", url: text };
  return { type: "invalid" };
}

// Empty passes here; whether the field is required is decided by the caller.
export function isValidLocation(value) {
  const location = parseLocation(value);
  if (location.type === "coords") return isInBounds(location);
  return location.type !== "invalid";
}

export function formatCoords({ lat, lng }) {
  return `${lat.toFixed(6)},${lng.toFixed(6)}`;
}

// Value for an <iframe src>, or null when there is nothing to show.
export function toEmbedUrl(value) {
  const location = parseLocation(value);
  if (location.type === "url") return location.url;
  if (location.type !== "coords") return null;

  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) return null;
  return `https://www.google.com/maps/embed/v1/place?key=${key}&q=${location.lat},${location.lng}`;
}
