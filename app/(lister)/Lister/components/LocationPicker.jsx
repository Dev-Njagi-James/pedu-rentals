"use client";

import { setWorkerUrl } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import MapGL, { AttributionControl, Marker, NavigationControl } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";


import { BOUNDS, parseLocation, isInBounds, formatCoords } from "@/lib/location";
import { ARCGIS_KEY, MAP_STYLE, SATELLITE_STYLE as esriStyle } from "@/lib/mapConfig";
import { getMapStyle, ensureShieldImage } from "@/lib/mapStyle";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

const FALLBACK = { lat: -1.2864, lng: 36.8172, zoom: 12 };

function collapseAttribution() {
  if (typeof document === "undefined") return;
  const el = document.querySelector(".maplibregl-ctrl-attrib");
  if (el) el.classList.remove("maplibregl-compact-show");
}

function classifyFeature(f) {
  const k = f?.properties?.osm_key;
  if (k === "highway") return "road";
  if (k === "building") return "building";
  if (["amenity", "tourism", "leisure", "shop", "office", "historic", "man_made"].includes(k)) return "landmark";
  return "area";
}

function featureIcon(cat) {
  if (cat === "road") return "🛣️";
  if (cat === "building") return "🏢";
  if (cat === "landmark") return "📌";
  return "🗺️";
}

function readableLabel(f) {
  const p = f?.properties || {};
  const key = p.osm_key;
  const val = p.osm_value;
  if (key === "highway") return "Road";
  if (key === "building") return "Building";
  if (key === "amenity") return val ? val.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Amenity";
  if (key === "tourism") return "Landmark";
  if (key === "leisure") return "Leisure";
  if (key === "shop") return "Shop";
  if (key === "office") return "Office";
  if (key === "historic") return "Historic";
  if (key === "man_made") return "Landmark";
  if (val === "suburb" || val === "neighbourhood" || val === "quarter") return "Neighbourhood";
  if (val === "city" || val === "town" || val === "village") return "City";
  if (val === "county" || val === "state") return "Area";
  return val ? val.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Place";
}

function stripSuffix(name) {
  return (name || "").replace(/\s+(division|ward|location|sublocation)$/i, "").trim();
}

function isAdministrativeBoundary(f) {
  const p = f?.properties || {};
  const val = (p.osm_value || "").toLowerCase();
  if (["division", "ward", "location", "sublocation"].includes(val)) return true;
  const name = p.name || p.street || "";
  return /\s+(division|ward|location|sublocation)$/i.test(name);
}

function isSuburbOrNeighbourhood(f) {
  const val = ((f?.properties?.osm_value) || "").toLowerCase();
  return ["suburb", "neighbourhood", "quarter"].includes(val);
}

function mergeFeatures(features) {
  // group by base name
  const groups = new Map();
  for (const f of features) {
    const name = f.properties?.name || f.properties?.street || "";
    const base = stripSuffix(name);
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(f);
  }
  const out = [];
  for (const [base, group] of groups) {
    const hasSuburb = group.some(isSuburbOrNeighbourhood);
    let filtered = group;
    if (hasSuburb) {
      filtered = group.filter((f) => !isAdministrativeBoundary(f));
    } else {
      // keep one (prefer non-administrative)
      const nonAdmin = group.filter((f) => !isAdministrativeBoundary(f));
      filtered = nonAdmin.length ? [nonAdmin[0]] : [group[0]];
      // also merge close ones
    }
    // merge close administrative duplicates
    const merged = [];
    for (const f of filtered) {
      const existing = merged.find((o) => distanceMeters(o, f) < 300);
      if (existing) continue;
      merged.push(f);
    }
    out.push(...merged);
  }
  return out;
}

function featureSecondLine(f) {
  const p = f?.properties || {};
  const type = readableLabel(f);
  const name = (p.name || p.street || "").toLowerCase();
  const place = p.district || p.locality || p.street || "";
  const raw = [type, place, p.city].filter(Boolean);
  const filtered = raw.filter((part) => {
    if (/\s+(division|ward|location|sublocation)$/i.test(part)) return false;
    if (part.toLowerCase() === name) return false;
    if (name && part.toLowerCase().includes(name) && part.toLowerCase() !== type.toLowerCase()) {
      // drop if it just repeats the result name
      if (part.toLowerCase().replace(/\s+/g, "") === name.replace(/\s+/g, "")) return false;
    }
    return true;
  });
  return filtered.join(" · ");
}

function distanceMeters(a, b) {
  const [lng1, lat1] = a.geometry.coordinates;
  const [lng2, lat2] = b.geometry.coordinates;
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export default function LocationPicker({ open, value, onConfirm, onClose }) {
  const location = parseLocation(value);
  const hasCoords = location.type === "coords";

  const mapRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const initialCenter = hasCoords ? { lat: location.lat, lng: location.lng } : { lat: FALLBACK.lat, lng: FALLBACK.lng };
  const initialZoom = hasCoords ? 16 : FALLBACK.zoom;
  const centerRef = useRef(initialCenter);
  const zoomRef = useRef(initialZoom);

  const [draft, setDraft] = useState(value || "");
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState("map");
  const [center, setCenter] = useState(() =>
    hasCoords ? { lat: location.lat, lng: location.lng } : { lat: FALLBACK.lat, lng: FALLBACK.lng }
  );
  const [tileUrl, setTileUrl] = useState(null);
  const [mapSnapshot, setMapSnapshot] = useState(null);
  const [baseMapStyle, setBaseMapStyle] = useState(MAP_STYLE);
  const [zoom, setZoom] = useState(hasCoords ? 16 : FALLBACK.zoom);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const timeoutRef = useRef(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [noResults, setNoResults] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [searchExpanded, setSearchExpanded] = useState(false);

  const cacheRef = useRef(new Map());
  const abortRef = useRef(null);
  const skipSearchRef = useRef(false);
  const manualSearchRef = useRef(false);

  const maxBounds = [
    [BOUNDS.west, BOUNDS.south],
    [BOUNDS.east, BOUNDS.north],
  ];

  const initialViewState = hasCoords
    ? { longitude: location.lng, latitude: location.lat, zoom: 16 }
    : { longitude: FALLBACK.lng, latitude: FALLBACK.lat, zoom: FALLBACK.zoom };

  const draftLocation = parseLocation(draft);
  const draftHasCoords = draftLocation.type === "coords";
  const markerPosition = draftHasCoords ? [draftLocation.lng, draftLocation.lat] : null;

  const canConfirm = !!draft && draft !== (value || "");

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (triggerRef.current && typeof triggerRef.current.focus === "function") {
        triggerRef.current.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      if (mapRef.current && typeof mapRef.current.resize === "function") {
        mapRef.current.resize();
      }
    }, 50);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (open) {
      setDraft(value || "");
      setMessage("");
      setQuery("");
      setResults([]);
      setNoResults(false);
      setSearchError("");
      setListOpen(false);
      cacheRef.current.clear();
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    if (skipSearchRef.current) {
      skipSearchRef.current = false;
      return;
    }
    if (manualSearchRef.current) {
      manualSearchRef.current = false;
      return;
    }
    const q = query.trim();
    if (parseLocation(q).type === "coords") {
      setResults([]);
      setNoResults(false);
      setSearchError("");
      setListOpen(false);
      return;
    }
    if (q.length < 3) {
      setResults([]);
      setNoResults(false);
      setSearchError("");
      setListOpen(false);
      return;
    }
    const key = `${q}|${center.lat.toFixed(3)},${center.lng.toFixed(3)}`;
    if (cacheRef.current.has(key)) {
      const cached = cacheRef.current.get(key);
      setResults(cached);
      setNoResults(cached.length === 0);
      setListOpen(cached.length > 0);
      setHighlight(0);
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      setNoResults(false);
      try {
        const url = `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=5&bbox=${BOUNDS.west},${BOUNDS.south},${BOUNDS.east},${BOUNDS.north}&lat=${center.lat}&lon=${center.lng}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error("unavailable");
        const json = await res.json();
        const features = mergeFeatures((json.features || []).filter((f) => {
          const coords = f.geometry?.coordinates;
          if (!coords) return false;
          const [lng, lat] = coords;
          return isInBounds({ lat, lng });
        }));
        cacheRef.current.set(key, features);
        setResults(features);
        setNoResults(features.length === 0);
        setListOpen(features.length > 0);
        setHighlight(0);
      } catch (e) {
        if (e && e.name === "AbortError") return;
        setSearchError("Search unavailable");
        setListOpen(false);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, center, open]);

  const handleClick = useCallback(
    (event) => {
      setListOpen(false);
      let lng, lat;
      if (event.lngLat) {
        lng = event.lngLat.lng;
        lat = event.lngLat.lat;
      } else {
        const ll = event.detail?.latLng;
        if (typeof ll?.lat === "function") {
          lat = ll.lat();
          lng = ll.lng();
        } else {
          lat = ll?.lat;
          lng = ll?.lng;
        }
      }
      if (lng == null || lat == null) return;
      if (!isInBounds({ lat, lng })) return;
      const next = formatCoords({ lat, lng });
      setDraft(next);
    },
    []
  );

  const handleDragEnd = useCallback(
    (event) => {
      if (!draftHasCoords) return;
      let lng, lat;
      const ll = event.lngLat || event.detail?.latLng;
      if (typeof ll?.lat === "function") {
        lat = ll.lat();
        lng = ll.lng();
      } else {
        lat = ll?.lat;
        lng = ll?.lng;
      }
      if (lng == null || lat == null) return;
      if (!isInBounds({ lat, lng })) return;
      const next = formatCoords({ lat, lng });
      setDraft(next);
    },
    [draftHasCoords]
  );

  const handleUseMyLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setMessage("Geolocation is not available in this browser.");
      return;
    }
    setLocating(true);
    setMessage("");
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setLocating(false);
      setMessage("Location request timed out. Please try again.");
    }, 10000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocating(false);
        if (!isInBounds({ lat, lng })) {
          setMessage("You appear to be outside Greater Nairobi. Please pin manually.");
          return;
        }
        const next = formatCoords({ lat, lng });
        setDraft(next);
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 17 });
      },
      (err) => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setLocating(false);
        if (err.code === 1) {
          setMessage("Location permission denied. Please pin manually.");
        } else if (err.code === 2) {
          setMessage("Location unavailable. Please pin manually.");
        } else {
          setMessage("Location request timed out. Please try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const switchToSatellite = useCallback(() => {
    if (ARCGIS_KEY) {
      const map = mapRef.current;
      if (map) {
        try {
          map.once("render", () => {
            try {
              const canvas = map.getCanvas();
              setMapSnapshot(canvas.toDataURL("image/png"));
            } catch (e) {
              setMapSnapshot(null);
            }
          });
          map.triggerRepaint();
        } catch (e) {
          setMapSnapshot(null);
        }
      }
      setMode("satellite");
    }
  }, []);

  const switchToMap = useCallback(() => {
    setMode("map");
  }, []);

  const runSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    const typed = parseLocation(q);
    if (typed.type === "coords") {
      if (abortRef.current) abortRef.current.abort();
      setResults([]);
      setListOpen(false);
      setNoResults(false);
      if (!isInBounds(typed)) {
        setSearchError("Coordinates are outside Greater Nairobi");
        return;
      }
      setSearchError("");
      setDraft(formatCoords(typed));
      mapRef.current?.flyTo({ center: [typed.lng, typed.lat], zoom: 17 });
      return;
    }
    manualSearchRef.current = true;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setSearchError("");
    setNoResults(false);
    setResults([]);
    try {
      const url = `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=5&bbox=${BOUNDS.west},${BOUNDS.south},${BOUNDS.east},${BOUNDS.north}&lat=${center.lat}&lon=${center.lng}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error("unavailable");
      const json = await res.json();
      const features = mergeFeatures((json.features || []).filter((f) => {
        const coords = f.geometry?.coordinates;
        if (!coords) return false;
        const [lng, lat] = coords;
        return isInBounds({ lat, lng });
      }));
      if (features.length === 0) {
        setNoResults(true);
      } else {
        setResults(features);
        setListOpen(true);
        setHighlight(0);
      }
    } catch (e) {
      if (e && e.name === "AbortError") return;
      setSearchError("Search unavailable");
      setListOpen(false);
    } finally {
      setSearching(false);
    }
  }, [query, center]);

  const handleSelectResult = useCallback((feature) => {
    const [lng, lat] = feature.geometry.coordinates;
    const cat = classifyFeature(feature);
    const zoom = cat === "area" ? 14 : cat === "road" ? 16 : 17;
    skipSearchRef.current = true;
    setQuery(feature.properties?.name || feature.properties?.street || "");
    setListOpen(false);
    setDraft(formatCoords({ lat, lng }));
    mapRef.current?.flyTo({ center: [lng, lat], zoom });
  }, []);

  const handleConfirm = useCallback(() => {
    if (!canConfirm) return;
    onConfirm(draft);
  }, [canConfirm, draft, onConfirm]);

  const handleCancel = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Escape") {
        if (document.fullscreenElement) {
          e.preventDefault();
          document.exitFullscreen();
          return;
        }
        e.preventDefault();
        if (listOpen) {
          setListOpen(false);
        } else if (searchExpanded) {
          setSearchExpanded(false);
        } else {
          onClose();
        }
      }
    },
    [listOpen, onClose]
  );

  const handleListKeyDown = useCallback(
    (e) => {
      if (!listOpen || results.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => Math.min(h + 1, results.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleSelectResult(results[highlight]);
      }
    },
    [listOpen, results, highlight, handleSelectResult]
  );

  useEffect(() => {
    const handler = () => {
      setTimeout(() => {
        if (mapRef.current && typeof mapRef.current.resize === "function") mapRef.current.resize();
      }, 50);
    };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  useEffect(() => {
    getMapStyle()
      .then(setBaseMapStyle)
      .catch(() => setBaseMapStyle(MAP_STYLE));
  }, []);

  useEffect(() => {
    if (searchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchExpanded]);

  const buttonStyle = {
    fontSize: "0.8125rem",
    fontWeight: 500,
    color: "#111827",
    background: "#fff",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    padding: "7px 14px",
    cursor: "pointer",
    fontFamily: "var(--font-geist-sans)",
    whiteSpace: "nowrap",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "6px",
  };

  const toggleStyle = (active) => ({
    ...buttonStyle,
    background: active ? "#1a1a2e" : "#fff",
    color: active ? "#fff" : "#111827",
  });

  if (!open) return null;

  return (
    <>
      <style>{`
        .lp-overlay { position: fixed; inset: 0; background: rgba(17,24,39,0.45); display: flex; align-items: center; justify-content: center; z-index: 1000; }
         .lp-modal { background: #fff; border-radius: 5px; width: 800px; max-width: 95vw; max-height: 90vh; display: flex; flex-direction: column; overflow: visible; box-shadow: 0 8px 32px rgba(0,0,0,0.18); position: relative; }
         .lp-map { position: relative; height: min(78dvh, calc(100dvh - 40px)); min-height: 320px; overflow: visible; border-radius: 5px; }
         .lp-map-inner { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 5px; overflow: hidden; }
         .lp-map .maplibregl-ctrl-top-right { top: 48px !important; }
         .lp-map:fullscreen { height: 100vh; width: 100vw; border-radius: 0; }
         .lp-map:-webkit-full-screen { height: 100vh; width: 100vw; border-radius: 0; }
        .lp-map-inner { position: absolute; inset: 0; width: 100%; height: 100%; }
        .lp-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; flex-shrink: 0; }
        .lp-footer { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid #e5e7eb; flex-shrink: 0; }
         .lp-searchbox { position: absolute; top: 14px; left: 10px; z-index: 5; box-shadow: 0 1px 2px rgba(0,0,0,0.3), 0 2px 6px 2px rgba(0,0,0,0.15); border-radius: 18px; background: #fff; overflow: visible; transition: width 200ms ease, border-radius 200ms ease, opacity 200ms ease; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; }
        .lp-searchbox.expanded { width: 280px; max-width: calc(100% - 120px); height: auto; border-radius: 6px; display: block; justify-content: flex-start; }
        .lp-searchtrigger { width: 36px; height: 36px; border: none; background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: center; color: #111827; font-size: 18px; padding: 0; }
        .lp-searchtrigger:focus { outline: none; }
         .lp-closebadge { position: absolute; top: -16px; right: -16px; width: 32px; height: 32px; padding: 0; border: none; background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: center; z-index: 7; }
        .lp-closebadge-circle { width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 1px solid #9ca3af; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; color: #111827; line-height: 1; }
         .lp-searchrow { display: flex; gap: 4px; padding: 6px 14px 6px 6px; }
        .lp-searchrow input { flex: 1; min-width: 0; border: none; outline: none; font-size: 0.875rem; font-family: var(--font-geist-sans); color: #111827; background: transparent; }
        .lp-clearchip { border: none; background: transparent; cursor: pointer; color: #9ca3af; font-size: 1rem; padding: 0 4px; }
        .lp-resultsdropdown { position: absolute; top: 100%; left: 0; right: 0; background: #fff; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 6px 6px; max-height: none; overflow: visible; z-index: 6; }
        .lp-resultrow { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; cursor: pointer; border-bottom: 1px solid #f3f4f6; }
        .lp-resultrow:last-child { border-bottom: none; }
        .lp-resultrow:hover, .lp-resultrow:focus { background: #f9fafb; outline: none; }
        .lp-resultname { font-weight: 600; font-size: 0.8125rem; color: #111827; }
        .lp-resultarea { font-size: 0.6875rem; color: #6b7280; }
        .lp-resultpin { color: #9ca3af; margin-top: 2px; }
        .lp-locbtn { position: absolute; bottom: 36px; right: 10px; z-index: 5; }
        .lp-msg { position: absolute; bottom: 10px; right: 10px; z-index: 5; max-width: 220px; }
        .lp-osm { font-size: 0.6875rem; color: #9ca3af; padding: 4px 10px 6px; }
        @media (prefers-reduced-motion: reduce) {
          .lp-searchbox { transition: none; }
        }
        @media (max-width: 780px) {
          .lp-overlay { align-items: stretch; justify-content: stretch; }
           .lp-modal { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; border-radius: 0; }
           .lp-map { height: 100dvh; border-radius: 0; }
          .lp-searchbox { width: 36px; }
          .lp-searchbox.expanded { width: calc(100% - 120px); max-width: calc(100% - 120px); }
        }
        @media (max-width: 360px) {
          .lp-searchbox.expanded { width: calc(100% - 90px); max-width: calc(100% - 90px); }
        }
      `}</style>
      <div
        className="lp-overlay"
        onClick={handleCancel}
        onKeyDown={handleKeyDown}>
        <div
          className="lp-modal"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label="Pin location">
          <div
            className="lp-map"
            id="lp-map-container"
            onClick={() => {
              setListOpen(false);
              if (searchExpanded && !query.trim()) setSearchExpanded(false);
            }}>
            <div className="lp-map-inner">
              <MapGL
                ref={mapRef}
                initialViewState={initialViewState}
                style={{ width: "100%", height: "100%" }}
                mapStyle={
                  mode === "satellite" && ARCGIS_KEY ? esriStyle : baseMapStyle
                }
                attributionControl={false}
                maxBounds={maxBounds}
                onClick={handleClick}
                onError={(e) => {
                  if (mode === "satellite" && ARCGIS_KEY) {
                    setMode("map");
                    setMessage(
                      "Satellite imagery unavailable. Using Map view.",
                    );
                  }
                  if (baseMapStyle !== MAP_STYLE) setBaseMapStyle(MAP_STYLE);
                }}
                onLoad={() => {
                  collapseAttribution();
                  ensureShieldImage(mapRef.current);
                }}
                onStyleData={() => {
                  collapseAttribution();
                  ensureShieldImage(mapRef.current);
                }}
                onMove={(e) => {
                  const vs = e.viewState;
                  centerRef.current = { lat: vs.latitude, lng: vs.longitude };
                  zoomRef.current = Math.round(vs.zoom);
                }}
                onMoveEnd={(e) => {
                  const vs = e.viewState;
                  setCenter({ lat: vs.latitude, lng: vs.longitude });
                  const z = Math.round(vs.zoom);
                  const n = Math.pow(2, z);
                  const x = Math.floor(((vs.longitude + 180) / 360) * n);
                  const latRad = (vs.latitude * Math.PI) / 180;
                  const y = Math.floor(
                    ((1 -
                      Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) /
                        Math.PI) /
                      2) *
                      n,
                  );
                  setTileUrl(
                    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                  );
                }}>
                {markerPosition && (
                  <Marker
                    longitude={markerPosition[0]}
                    latitude={markerPosition[1]}
                    draggable
                    onDragStart={() => setDragging(true)}
                    onDragEnd={handleDragEnd}
                  />
                )}
                <NavigationControl position="top-right" />
                <AttributionControl compact />
              </MapGL>
            </div>

            <div
              className={`lp-searchbox ${searchExpanded ? "expanded" : "collapsed"}`}
              onClick={(e) => e.stopPropagation()}>
              {!searchExpanded && (
                <button
                  type="button"
                  className="lp-searchtrigger"
                  aria-label="Search a place"
                  title="Search a place"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchExpanded(true);
                  }}>
                  <i className="hgi-stroke hgi-search-01" aria-hidden="true" />
                </button>
              )}
              {searchExpanded && (
                <>
                  <div className="lp-searchrow">
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          runSearch();
                        } else {
                          handleListKeyDown(e);
                        }
                      }}
                      placeholder="Search map"
                    />
                    <button
                      type="button"
                      style={{
                        ...buttonStyle,
                        padding: "4px 10px",
                        opacity: searching || !query.trim() ? 0.5 : 1,
                        cursor:
                          searching || !query.trim()
                            ? "not-allowed"
                            : "pointer",
                      }}
                      onClick={runSearch}
                      disabled={searching || !query.trim()}>
                      {searching ? "…" : "Search"}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="lp-closebadge"
                    aria-label="Close search"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQuery("");
                      setResults([]);
                      setListOpen(false);
                      setNoResults(false);
                      setSearchError("");
                      setSearchExpanded(false);
                    }}>
                    <span className="lp-closebadge-circle">×</span>
                  </button>
                  {listOpen && results.length > 0 && (
                    <div className="lp-resultsdropdown">
                      {results.map((f, i) => {
                        const name =
                          f.properties?.name ||
                          f.properties?.street ||
                          "Unnamed";
                        const area =
                          f.properties?.city ||
                          f.properties?.state ||
                          f.properties?.county ||
                          "";
                        return (
                          <div
                            key={i}
                            className="lp-resultrow"
                            tabIndex={0}
                            onClick={() => handleSelectResult(f)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSelectResult(f);
                              }
                            }}
                            style={{
                              background:
                                i === highlight ? "#f1f5f9" : undefined,
                            }}
                            onMouseEnter={() => setHighlight(i)}>
                            <span className="lp-resultpin">
                              {featureIcon(classifyFeature(f))}
                            </span>
                            <div>
                              <div className="lp-resultname">{name}</div>
                              {featureSecondLine(f) && (
                                <div className="lp-resultarea">
                                  {featureSecondLine(f)}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div className="lp-osm">© OpenStreetMap</div>
                    </div>
                  )}
                  {searching && (
                    <div
                      style={{
                        padding: "4px 10px",
                        fontSize: "0.75rem",
                        color: "#6b7280",
                      }}>
                      Loading…
                    </div>
                  )}
                  {noResults && !searching && !listOpen && (
                    <div
                      style={{
                        padding: "4px 10px",
                        fontSize: "0.75rem",
                        color: "#6b7280",
                      }}>
                      No results
                    </div>
                  )}
                  {searchError && !searching && !listOpen && (
                    <div
                      style={{
                        padding: "4px 10px",
                        fontSize: "0.75rem",
                        color: "#b91c1c",
                      }}>
                      {searchError}
                    </div>
                  )}
                </>
              )}
            </div>

            {mode === "satellite" && ARCGIS_KEY && (
              <div
                style={{
                  position: "absolute",
                  bottom: 4,
                  left: 10,
                  zIndex: 5,
                  fontSize: "0.625rem",
                  color: "#6b7280",
                  background: "rgba(255,255,255,0.7)",
                  padding: "2px 6px",
                  borderRadius: 4,
                }}>
                Powered by Esri
              </div>
            )}

            <button
              type="button"
              aria-label="Close"
              onClick={(e) => {
                e.stopPropagation();
                if (document.fullscreenElement) document.exitFullscreen?.();
                handleCancel();
              }}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                zIndex: 5,
                width: 29,
                height: 29,
                padding: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#fff",
                border: "none",
                borderRadius: 4,
                boxShadow: "0 0 0 2px rgba(0,0,0,0.1)",
                cursor: "pointer",
                color: "#111827",
              }}>
              ✕
            </button>

            <div
              style={{
                position: "absolute",
                top: 156,
                right: 10,
                zIndex: 5,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
              onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                aria-label="Use my location"
                onClick={handleUseMyLocation}
                disabled={locating}
                style={{
                  width: 29,
                  height: 29,
                  padding: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#fff",
                  border: "none",
                  borderRadius: 4,
                  boxShadow: "0 0 0 2px rgba(0,0,0,0.1)",
                  cursor: locating ? "wait" : "pointer",
                  color: "#111827",
                }}>
                {locating ? (
                  "…"
                ) : (
                  <i className="hgi-stroke hgi-gps-01" aria-hidden="true" />
                )}
              </button>

              {canConfirm && (
                <button
                  type="button"
                  aria-label="Confirm location"
                  title="Confirm location"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConfirm();
                  }}
                  style={{
                    width: 29,
                    height: 29,
                    padding: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#1a1a2e",
                    border: "none",
                    borderRadius: 4,
                    boxShadow: "0 0 0 2px rgba(0,0,0,0.1)",
                    cursor: "pointer",
                    color: "#fff",
                  }}>
                  <i className="hgi-stroke hgi-tick-02" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                aria-label="Full screen"
                title="Full screen"
                onClick={() => {
                  const el = document.getElementById("lp-map-container");
                  if (!document.fullscreenElement) el?.requestFullscreen?.();
                  else document.exitFullscreen?.();
                }}
                style={{
                  width: 29,
                  height: 29,
                  padding: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#fff",
                  border: "none",
                  borderRadius: 4,
                  boxShadow: "0 0 0 2px rgba(0,0,0,0.1)",
                  cursor: "pointer",
                  color: "#111827",
                }}>
                <i className="hgi-stroke hgi-full-screen" aria-hidden="true" />
              </button>
            </div>

            {ARCGIS_KEY && (
              <div
                style={{
                  position: "absolute",
                  bottom: 12,
                  left: 12,
                  zIndex: 5,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
                onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={mode === "map" ? switchToSatellite : switchToMap}
                  aria-label={mode === "map" ? "Satellite" : "Map"}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 12,
                    border: "2px solid #fff",
                    overflow: "hidden",
                    padding: 0,
                    cursor: "pointer",
                    position: "relative",
                    background:
                      mode === "map"
                        ? tileUrl
                          ? `url(${tileUrl}) center/cover`
                          : "#94a3b8"
                        : "linear-gradient(135deg,#e2e8f0,#cbd5e1)",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
                  }}>
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(to bottom, transparent 40%, rgba(0,0,0,0.7) 100%)",
                    }}
                  />
                  {mode === "satellite" &&
                    (mapSnapshot ? (
                      <img
                        src={mapSnapshot}
                        alt=""
                        style={{
                          position: "absolute",
                          inset: 0,
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#fff",
                          fontSize: "1.25rem",
                        }}>
                        🗺️
                      </div>
                    ))}
                  <span
                    style={{
                      position: "absolute",
                      bottom: 6,
                      left: 6,
                      right: 6,
                      display: "flex",
                      alignItems: "center",
                      gap: 3,
                      fontSize: "0.625rem",
                      fontWeight: 600,
                      color: "#fff",
                      textShadow: "0 1px 2px rgba(0,0,0,0.6)",
                    }}>
                    <i
                      className="hgi-stroke hgi-layers-01"
                      aria-hidden="true"
                    />
                    {mode === "map" ? "Satellite" : "Map"}
                  </span>
                </button>
              </div>
            )}

            {(message || searchError) && (
              <div className="lp-msg" onClick={(e) => e.stopPropagation()}>
                {message && (
                  <span
                    style={{
                      fontSize: "0.6875rem",
                      color: "#b91c1c",
                      fontFamily: "var(--font-geist-mono)",
                      background: "#fff",
                      padding: "2px 6px",
                      borderRadius: 4,
                      border: "1px solid #fecaca",
                      display: "block",
                      marginBottom: 4,
                    }}>
                    {message}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
