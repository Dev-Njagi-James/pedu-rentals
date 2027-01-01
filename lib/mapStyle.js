import { MAP_STYLE } from "./mapConfig.js";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

let cached = null;
let promise = null;

function sourceLayerOf(layer) {
  return layer.sourceLayer || layer["source-layer"] || "";
}

function isSourceLayer(layer, candidates) {
  const sl = sourceLayerOf(layer).toLowerCase();
  if (!sl) return false;
  return candidates.some((c) => sl.includes(c) || c.includes(sl));
}

const LAND = ["land", "naturalearth", "natural_earth", "landuse", "glaciated"];
const BUILTUP = ["builtup", "built_up", "built-up", "urban", "urban_area"];
const PARK = ["park", "green", "vegetation", "grass", "forest", "meadow"];
const WATER = ["water", "ocean", "river", "lake", "stream", "sea"];
const ROAD = ["road", "transportation", "transport"];
const BUILDING = ["building"];
const PLACE = ["place", "settlement", "place_label"];
const ROAD_LABEL = ["road_label", "road_name", "street"];

const MAIN_ROAD_CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary"];
const MINOR_ROAD_CLASSES = ["minor", "service", "track", "path", "pedestrian", "link"];

function isMainRoadLayer(layer) {
  const id = (layer.id || "").toLowerCase();
  return MAIN_ROAD_CLASSES.some((c) => id.includes(c));
}

function isMinorRoadLayer(layer) {
  const id = (layer.id || "").toLowerCase();
  return MINOR_ROAD_CLASSES.some((c) => id.includes(c));
}

const ROAD_LINE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  10, 1,
  13, 1.4,
  16, 2.2,
  20, 3,
];

const MINOR_ROAD_COLOR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0, "#ffffff",
  14, "#ffffff",
  15, "#aab9cc",
  22, "#aab9cc",
];

const MINOR_ROAD_WIDTH = [
  "interpolate",
  ["exponential", 1.2],
  ["zoom"],
  0, 0.5,
  14, 0.8,
  15, 1.4,
  22, 2,
];

function isLineCasing(layer) {
  const id = (layer.id || "").toLowerCase();
  return /casing|outline|shadow|stroke/.test(id);
}

function setPaint(layer, paint) {
  if (!layer) return;
  layer.paint = { ...(layer.paint || {}), ...paint };
}

export function transformStyle(style) {
  const modified = JSON.parse(JSON.stringify(style));
  const layers = modified.layers || [];

  for (const layer of layers) {
    const type = layer.type;
    const sl = sourceLayerOf(layer);

    if (type === "fill") {
      if (isSourceLayer(layer, LAND)) {
        setPaint(layer, { "fill-color": "#f8f7f5" });
      } else if (isSourceLayer(layer, BUILTUP)) {
        setPaint(layer, { "fill-color": "#f1f1f3" });
      } else if (isSourceLayer(layer, PARK)) {
        setPaint(layer, { "fill-color": "#d3f2dc" });
      } else if (isSourceLayer(layer, WATER)) {
        setPaint(layer, { "fill-color": "#a5daf3" });
      } else if (isSourceLayer(layer, BUILDING)) {
        setPaint(layer, { "fill-color": "#e9eaed" });
      }
    } else if (type === "line") {
      if (isSourceLayer(layer, ROAD)) {
        if (isLineCasing(layer)) {
          setPaint(layer, { "line-color": "#9fb0c5" });
        } else if (isMainRoadLayer(layer)) {
          setPaint(layer, { "line-color": "#aab9cc" });
        } else if (isMinorRoadLayer(layer)) {
          setPaint(layer, {
            "line-color": MINOR_ROAD_COLOR,
            "line-width": MINOR_ROAD_WIDTH,
          });
        }
      }
    } else if (type === "symbol") {
      if (layer.id === "highway-shield-non-us") {
        layer.layout = layer.layout || {};
        layer.layout["icon-image"] = "shield-green";
        layer.layout["icon-text-fit"] = "both";
        layer.layout["icon-text-fit-padding"] = [1, 3, 1, 3];
        layer.layout["text-size"] = 10;
        layer.layout["icon-rotation-alignment"] = "viewport";
        layer.layout["text-rotation-alignment"] = "viewport";
        layer.paint = layer.paint || {};
        layer.paint["text-color"] = "#ffffff";
        delete layer.paint["text-halo-color"];
        delete layer.paint["text-halo-width"];
        delete layer.paint["text-halo-blur"];
      } else {
        const layout = layer.layout || {};
        if (layout["text-font"]) {
          layout["text-font"] = ["Noto Sans Regular"];
          layout["text-transform"] = "none";
          layout["text-letter-spacing"] = 0;
        }
        setPaint(layer, {
          "text-halo-color": "#ffffff",
          "text-halo-width": 1,
          "text-halo-blur": 0.4,
        });
        if (sourceLayerOf(layer) === "place") {
          setPaint(layer, { "text-color": "#3c4043" });
        }
      }
    }
  }

  return modified;
}

export async function getMapStyle() {
  if (cached) return cached;
  if (promise) return promise;
  promise = (async () => {
    const res = await fetch(MAP_STYLE);
    if (!res.ok) throw new Error("style fetch failed");
    const style = await res.json();
    const modified = transformStyle(style);
    const errors = validateStyleMin(modified);
    if (errors && errors.length) {
      console.warn("[mapStyle] validation failed:", errors.slice(0, 5).map((e) => e.message));
      return null;
    }
    cached = modified;
    return modified;
  })();
  return promise;
}

export function resetMapStyleCache() {
  cached = null;
  promise = null;
}
export function ensureShieldImage(map) {
  if (!map || map.hasImage("shield-green")) return;
  const canvas = document.createElement("canvas");
  canvas.width = 20;
  canvas.height = 20;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#5b8f3a";
  const r = 4;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(20 - r, 0);
  ctx.quadraticCurveTo(20, 0, 20, r);
  ctx.lineTo(20, 20 - r);
  ctx.quadraticCurveTo(20, 20, 20 - r, 20);
  ctx.lineTo(r, 20);
  ctx.quadraticCurveTo(0, 20, 0, 20 - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();
  map.addImage("shield-green", ctx.getImageData(0, 0, 20, 20), {
    stretchX: [[6, 14]],
    stretchY: [[6, 14]],
    content: [4, 4, 16, 16],
  });
}
