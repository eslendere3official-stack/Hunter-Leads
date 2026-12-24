import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import type { City } from '@hunter-leads/shared';

// Localidades de Overture Maps (datos de OpenStreetMap), de mayor a menor población.
// Cada fila: nombre, región, país, latitud, longitud, población y otros nombres.
type Row = [string, string, string, number, number, number, string[]?];
interface IndexedCity {
  city: City;
  names: string[];
  context: string;
}

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

let index: Promise<IndexedCity[]> | undefined;

async function loadCities(): Promise<IndexedCity[]> {
  const file = await readFile(new URL('../../data/cities.json.gz', import.meta.url));
  const rows = JSON.parse(String(await promisify(gunzip)(file))) as Row[];
  const countries = new Intl.DisplayNames(['es'], { type: 'region' });
  return rows.map(([name, region, country, lat, lng, , others = []]) => ({
    city: { name, region, country, lat, lng },
    names: [name, ...others].map(normalize),
    context: normalize(`${region} ${countries.of(country) ?? ''}`),
  }));
}

export async function findCities(query: string, limit = 6): Promise<City[]> {
  index ??= loadCities().catch((error: unknown) => {
    index = undefined;
    throw error;
  });
  const [first = '', ...rest] = query.split(',').map(normalize);
  const context = rest.join(' ').trim();
  if (!first) return [];
  const exact: City[] = [];
  const partial: City[] = [];
  for (const { city, names, context: where } of await index) {
    if (context && !where.includes(context)) continue;
    if (names.includes(first)) exact.push(city);
    else if (names.some((name) => name.startsWith(first))) partial.push(city);
    if (exact.length >= limit) break;
  }
  return [...exact, ...partial].slice(0, limit);
}
