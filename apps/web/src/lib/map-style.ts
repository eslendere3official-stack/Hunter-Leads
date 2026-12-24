import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';

const TILES = 'https://tiles.openfreemap.org';

const ocean = '#123757';
const land = '#2d5a70';
const mapLand = '#151922';
const mapWater = '#0e2a45';

/** Al acercarse, los colores del globo se funden con los del mapa de calles. */
const fade = (from: string, to: string): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  5.5,
  from,
  8,
  to,
];

const width = (at10: number, at16: number): ExpressionSpecification => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  10,
  at10,
  16,
  at16,
];

const road = (
  id: string,
  classes: string[],
  color: string,
  size: ExpressionSpecification,
  minzoom: number,
) => ({
  id,
  type: 'line' as const,
  source: 'streets',
  'source-layer': 'transportation',
  minzoom,
  filter: ['match', ['get', 'class'], classes, true, false] as ExpressionSpecification,
  layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
  paint: { 'line-color': color, 'line-width': size },
});

const placeName: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:es'],
  ['get', 'name:latin'],
  ['get', 'name'],
];

export const emptyCollection = { type: 'FeatureCollection' as const, features: [] };

export const mapStyle: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  sky: {
    'sky-color': '#0b0d13',
    'horizon-color': '#1d8fe0',
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 5, 0.4, 7, 0],
  },
  sources: {
    land: { type: 'geojson', data: '/map/land.json' },
    borders: { type: 'geojson', data: '/map/borders.json' },
    lights: { type: 'geojson', data: '/map/lights.json' },
    streets: { type: 'vector', url: `${TILES}/planet` },
    outside: { type: 'geojson', data: emptyCollection },
    radius: { type: 'geojson', data: emptyCollection },
  },
  layers: [
    { id: 'ocean', type: 'background', paint: { 'background-color': fade(ocean, mapLand) } },
    { id: 'land', type: 'fill', source: 'land', maxzoom: 9, paint: { 'fill-color': fade(land, mapLand) } },
    {
      id: 'borders',
      type: 'line',
      source: 'borders',
      maxzoom: 9,
      paint: { 'line-color': fade('#0c2537', '#303a4d'), 'line-width': 0.8 },
    },
    {
      id: 'lights',
      type: 'circle',
      source: 'lights',
      maxzoom: 8,
      paint: {
        'circle-color': '#ffe3b5',
        'circle-radius': ['interpolate', ['linear'], ['get', 'p'], 5.3, 0.7, 7.4, 2.4],
        'circle-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.75, 7.5, 0],
        'circle-blur': 0.3,
      },
    },
    {
      id: 'park',
      type: 'fill',
      source: 'streets',
      'source-layer': 'park',
      minzoom: 8,
      paint: { 'fill-color': '#19302c', 'fill-opacity': 0.8 },
    },
    {
      id: 'green',
      type: 'fill',
      source: 'streets',
      'source-layer': 'landcover',
      minzoom: 9,
      filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false],
      paint: { 'fill-color': '#19302c', 'fill-opacity': 0.55 },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'streets',
      'source-layer': 'water',
      minzoom: 6,
      paint: { 'fill-color': fade(ocean, mapWater) },
    },
    road('minor', ['minor', 'service', 'pedestrian'], '#303a4d', width(0.2, 7), 12),
    road('tertiary', ['tertiary'], '#3a455b', width(0.5, 9), 10),
    road('secondary', ['secondary'], '#47546e', width(0.8, 11), 9),
    road('primary', ['primary'], '#566786', width(1.1, 13), 8),
    road('motorway', ['motorway', 'trunk'], '#7187ac', width(1.6, 15), 7),
    { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#090b10', 'fill-opacity': 0.6 } },
    { id: 'radius', type: 'line', source: 'radius', paint: { 'line-color': '#00a8ff', 'line-width': 1.6 } },
    {
      id: 'places',
      type: 'symbol',
      source: 'streets',
      'source-layer': 'place',
      minzoom: 8,
      filter: ['match', ['get', 'class'], ['city', 'town', 'village', 'suburb', 'neighbourhood'], true, false],
      layout: {
        'text-field': placeName,
        'text-font': ['Noto Sans Regular'],
        'text-size': ['match', ['get', 'class'], ['city', 'town'], 14, 12.5],
        'text-max-width': 9,
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 20],
      },
      paint: { 'text-color': '#aeb8c9', 'text-halo-color': '#11151d', 'text-halo-width': 1.6 },
    },
  ],
};

const EARTH_KM = 40_075.017;

/** Zoom con el que un círculo de ese radio ocupa los píxeles indicados. */
export function zoomForRadius(radiusKm: number, lat: number, pixels: number) {
  const kmPerPixel = (radiusKm * 2) / Math.max(160, pixels);
  return Math.log2((EARTH_KM * Math.cos((lat * Math.PI) / 180)) / (512 * kmPerPixel));
}

/** Zoom con el que el globo tiene ese radio en pantalla. */
export function zoomForGlobe(globePixels: number, lat: number) {
  return Math.log2((globePixels * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
}

export function circleRing(lat: number, lng: number, radiusKm: number) {
  const degrees = (radiusKm / EARTH_KM) * 360;
  const ring: [number, number][] = [];
  for (let step = 0; step <= 96; step += 1) {
    const angle = (step / 96) * 2 * Math.PI;
    ring.push([
      lng + (degrees * Math.cos(angle)) / Math.cos((lat * Math.PI) / 180),
      lat + degrees * Math.sin(angle),
    ]);
  }
  return ring;
}
