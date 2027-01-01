"use client";
import { useRef, useState } from "react";
import { parseLocation, isInBounds, formatCoords } from "@/lib/location";

function readInput(text) {
  const src = text.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  const raw = (src ? src[1] : text).trim().replace(/&amp;/g, "&");
  if (!raw) return { value: "" };
  const location = parseLocation(raw);
  if (location.type === "coords") {
    return isInBounds(location)
      ? { value: formatCoords(location) }
      : { error: "These coordinates are outside Greater Nairobi." };
  }
  if (location.type === "url" && new URL(raw).pathname.startsWith("/maps/embed")) {
    return { value: raw };
  }
  return { error: "Paste a Google Maps embed code or coordinates like -1.293377,36.772147. Share links do not work." };
}

export default function LocationPasteField({ value, onChange }) {
  const [text, setText] = useState(null);
  const [error, setError] = useState("");
  const original = useRef(null);
  const location = parseLocation(value);
  const preview =
    location.type === "url" ? value
    : location.type === "coords"
      ? `https://maps.google.com/maps?q=${location.lat},${location.lng}&z=17&output=embed`
      : null;

  function handleChange(e) {
    if (original.current === null) original.current = value || "";
    setText(e.target.value);
    const result = readInput(e.target.value);
    setError(result.error || "");
    onChange(result.error ? original.current : result.value);
  }

  return (
    <div style={{ width: "100%" }}>
      <textarea rows={3} value={text ?? value ?? ""} onChange={handleChange}
        placeholder="Paste embed code or lat,lng"
        style={{ width: "100%", padding: 8, border: "1px solid #d1d5db", borderRadius: 6 }} />
      <p style={{ fontSize: 12, color: "#6b7280" }}>
        Computer: Google Maps, Share, Embed a map, Copy HTML.
        Phone: long-press the spot and copy the coordinates.
      </p>
      {error && <p role="alert" style={{ fontSize: 12, color: "#b91c1c" }}>{error} Your entry was not applied.</p>}
      {!error && preview && (
        <iframe src={preview} title="Location preview" loading="lazy"
          style={{ width: "100%", height: 220, border: 0, borderRadius: 6 }} />
      )}
    </div>
  );
}