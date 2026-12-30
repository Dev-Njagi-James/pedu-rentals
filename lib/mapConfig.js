export const ARCGIS_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY;

export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export const SATELLITE_STYLE = ARCGIS_KEY
  ? `https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery?token=${ARCGIS_KEY}`
  : null;
