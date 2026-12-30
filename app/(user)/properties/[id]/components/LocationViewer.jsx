"use client";

import { useCallback, useRef, useState, useEffect } from "react";
import MapGL, { Marker, NavigationControl } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";

import { setWorkerUrl } from "maplibre-gl";

import { ARCGIS_KEY, MAP_STYLE, SATELLITE_STYLE } from "@/lib/mapConfig";
import { getMapStyle, ensureShieldImage } from "@/lib/mapStyle";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export default function LocationViewer({ lat, lng }) {
  const mapRef = useRef(null);
  const [satelliteFailed, setSatelliteFailed] = useState(false);
  const [useSatellite, setUseSatellite] = useState(Boolean(SATELLITE_STYLE));
  const [baseMapStyle, setBaseMapStyle] = useState(MAP_STYLE);

  useEffect(() => {
    const t = setTimeout(() => {
      if (mapRef.current && typeof mapRef.current.resize === "function") {
        mapRef.current.resize();
      }
    }, 100);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    getMapStyle()
      .then(setBaseMapStyle)
      .catch(() => setBaseMapStyle(MAP_STYLE));
  }, []);

  const currentStyle = useSatellite ? SATELLITE_STYLE : baseMapStyle;

  const handleError = useCallback(() => {
    if (SATELLITE_STYLE && useSatellite && !satelliteFailed) {
      setSatelliteFailed(true);
      setUseSatellite(false);
    }
    if (baseMapStyle !== MAP_STYLE) setBaseMapStyle(MAP_STYLE);
  }, [useSatellite, SATELLITE_STYLE, satelliteFailed, baseMapStyle]);

  const toggleStyle = useCallback(() => {
    setUseSatellite((s) => !s);
  }, []);

  return (
    <div style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden" }}>
      <MapGL
        ref={mapRef}
        initialViewState={{
          longitude: lng,
          latitude: lat,
          zoom: 17,
        }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={currentStyle}
        attributionControl={false}
        gestureHandling="cooperative"
         onError={handleError}
         onLoad={() => ensureShieldImage(mapRef.current)}
         onStyleData={() => ensureShieldImage(mapRef.current)}
      >
        <Marker longitude={lng} latitude={lat}>
          <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#2563eb", border: "2px solid #fff", boxShadow: "0 0 0 2px #2563eb" }} />
        </Marker>
        <NavigationControl position="top-right" />
      </MapGL>

      <div style={{ position: "absolute", bottom: 12, left: 12, zIndex: 5, gap: 6, display: "flex", alignItems: "center" }}>
        <button
          type="button"
          style={{
            width: 72,
            height: 72,
            borderRadius: 12,
            border: "2px solid #fff",
            overflow: "hidden",
            padding: 0,
            cursor: "pointer",
            position: "relative",
            background: !useSatellite ? "linear-gradient(135deg,#e2e8f0,#cbd5e1)" : "url(https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/36150/65535) center/cover",
          }}
          onClick={toggleStyle}
          aria-label={useSatellite ? "Map" : "Satellite"}
        >
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 40%, rgba(0,0,0,0.7) 100%)" }} />
          <span style={{ position: "absolute", bottom: 6, left: 6, right: 6, display: "flex", alignItems: "center", gap: 3, fontSize: "0.625rem", fontWeight: 600, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,0.6)" }}>
            <i className="hgi-stroke hgi-layers-01" aria-hidden="true" />
            {useSatellite ? "Map" : "Satellite"}
          </span>
        </button>
        {useSatellite && SATELLITE_STYLE && <span style={{ fontSize: "0.625rem", color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,0.6)", whiteSpace: "nowrap" }}>Powered by Esri</span>}
      </div>

      <a
        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`}
        target="_blank"
        rel="noopener noreferrer"
        style={{ position: "absolute", bottom: 12, right: 12, zIndex: 5, background: "rgba(255,255,255,0.9)", color: "#111827", padding: "6px 10px", borderRadius: 6, fontSize: "0.75rem", boxShadow: "0 2px 8px rgba(0,0,0,0.18)", textDecoration: "none", fontWeight: 600 }}
      >
        Open in Google Maps
      </a>
    </div>
  );
}
