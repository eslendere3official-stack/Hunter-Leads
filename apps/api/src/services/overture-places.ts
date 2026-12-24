import {
  asyncBufferFromUrl,
  parquetMetadataAsync,
  parquetReadObjects,
  type FileMetaData,
} from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import type { BusinessKind } from '@hunter-leads/shared';
import { env } from '../config/env.js';

// Overture Maps publica su catálogo cada mes como archivos Parquet públicos. Están
// ordenados por zona, así que basta con leer los bloques que tocan el área buscada.
const BUCKET = 'https://overturemaps-us-west-2.s3.amazonaws.com/';
const INDEX_TTL_MS = 24 * 60 * 60 * 1_000;
const MAX_CACHED_BLOCKS = 40;
const CONCURRENT_READS = 3;
const MIN_CONFIDENCE = 0.6;

export interface Place {
  id: string;
  name: string;
  kind: BusinessKind;
  lat: number;
  lng: number;
  confidence: number;
  address: string;
  country: string | undefined;
  phone: string | undefined;
  website: string | undefined;
  email: string | undefined;
  socials: string[];
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

interface Block extends Bounds {
  key: string;
  url: string;
  byteLength: number;
  /** Metadatos mínimos para leer solo este bloque. */
  metadata: () => FileMetaData;
}

interface PlaceRow {
  id: string;
  names: { primary?: string | null } | null;
  basic_category: string | null;
  taxonomy: { hierarchy?: string[] | null } | null;
  confidence: number | null;
  operating_status: string | null;
  brand: { names?: { primary?: string | null } | null } | null;
  websites: string[] | null;
  socials: string[] | null;
  emails: string[] | null;
  phones: string[] | null;
  addresses:
    | { freeform?: string | null; locality?: string | null; country?: string | null }[]
    | null;
  bbox: { xmin: number; ymin: number };
}

const columns = [
  'id',
  'names',
  'basic_category',
  'taxonomy',
  'confidence',
  'operating_status',
  'brand',
  'websites',
  'socials',
  'emails',
  'phones',
  'addresses',
  'bbox',
];

const categoryKinds: Record<string, BusinessKind> = {
  restaurant: 'food', casual_eatery: 'food', fast_food_restaurant: 'food',
  cafe: 'cafe', coffee_shop: 'cafe', bakery: 'cafe', smoothie_juice_bar: 'cafe',
  personal_or_beauty_service: 'hair', hair_salon: 'hair', barber_shop: 'hair', beauty_salon: 'hair',
  dental_clinic: 'tooth',
  automotive_service: 'car', vehicle_service: 'car',
  gym: 'gym', fitness_studio: 'gym',
  fashion_and_apparel_store: 'shop', specialty_store: 'shop', sporting_goods_store: 'shop',
  toys_and_games_store: 'shop', arts_crafts_and_hobby_store: 'shop',
  animal_or_pet_service: 'vet', animal_and_pet_store: 'vet', veterinarian: 'vet',
  flowers_and_gifts_store: 'flower',
  hotel: 'bed', lodging: 'bed', hostel: 'bed', bed_and_breakfast: 'bed',
};

const socialHosts = /(^|\.)(facebook|instagram|tiktok|x|twitter|linkedin|youtube|wa|whatsapp)\.(com|me)$/;

function httpUrl(value: string): URL | undefined {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.includes('.') ? url : undefined;
  } catch {
    return undefined;
  }
}

export function toPlace(row: PlaceRow): Place | undefined {
  const name = row.names?.primary?.trim();
  const kind = [row.basic_category, ...(row.taxonomy?.hierarchy ?? []).toReversed()]
    .map((category) => (category ? categoryKinds[category] : undefined))
    .find(Boolean);
  if (!name || !kind || (row.confidence ?? 0) < MIN_CONFIDENCE) return undefined;
  if (row.operating_status && row.operating_status !== 'open') return undefined;
  // Las cadenas deciden su web de forma centralizada: no son clientes locales.
  if (row.brand?.names?.primary) return undefined;

  const sites = (row.websites ?? []).map(httpUrl).filter((url) => url !== undefined);
  const isSocial = (url: URL) => socialHosts.test(url.hostname);
  const socials = [...sites, ...(row.socials ?? []).map(httpUrl)]
    .filter((url): url is URL => url !== undefined && isSocial(url))
    .map((url) => url.href);
  const address = row.addresses?.[0];
  const email = row.emails?.find((value) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value));

  return {
    id: row.id,
    name: name.slice(0, 200),
    kind,
    lat: row.bbox.ymin,
    lng: row.bbox.xmin,
    confidence: row.confidence ?? 0,
    address: [address?.freeform, address?.locality].filter(Boolean).join(', '),
    country: address?.country ?? undefined,
    phone: row.phones?.[0] ?? undefined,
    website: sites.find((url) => !isSocial(url))?.href,
    email,
    socials: [...new Set(socials)].slice(0, 5),
  };
}

async function inBatches<T, R>(items: T[], size: number, task: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    results.push(...(await Promise.all(items.slice(start, start + size).map(task))));
  }
  return results;
}

function requestInit(): RequestInit {
  return { signal: AbortSignal.timeout(env.EXTERNAL_REQUEST_TIMEOUT_MS * 3) };
}

async function listKeys(query: string) {
  const response = await fetch(`${BUCKET}?list-type=2&${query}`, requestInit());
  if (!response.ok) throw new Error(`Overture Maps respondió ${response.status}.`);
  return response.text();
}

type ColumnData = NonNullable<FileMetaData['row_groups'][number]['columns'][number]['meta_data']>;

// Los 16 archivos suman más de 200.000 fragmentos de columna. Se guardan solo sus
// posiciones, en una matriz numérica, y el resto se toma del primer bloque del archivo.
const POSITIONS = 4;
const ABSENT = -1;

// Función aparte a propósito: si esta clausura se creara dentro del bucle, retendría en
// memoria los metadatos completos del archivo.
function blockMetadata({
  version,
  schema,
  template,
  rows,
  positions,
}: {
  version: number;
  schema: FileMetaData['schema'];
  template: ColumnData[];
  rows: number;
  positions: Float64Array;
}) {
  return (): FileMetaData => ({
    version,
    schema,
    num_rows: BigInt(rows),
    metadata_length: 0,
    row_groups: [
      {
        num_rows: BigInt(rows),
        total_byte_size: 0n,
        columns: template.map((column, item) => {
          const [values, size, data, dictionary] = positions.subarray(
            item * POSITIONS,
            (item + 1) * POSITIONS,
          );
          const meta_data: ColumnData = {
            ...column,
            num_values: BigInt(values!),
            total_compressed_size: BigInt(size!),
            data_page_offset: BigInt(data!),
          };
          if (dictionary === ABSENT) delete meta_data.dictionary_page_offset;
          else meta_data.dictionary_page_offset = BigInt(dictionary!);
          return { file_offset: 0n, meta_data };
        }),
      },
    ],
  });
}

async function readFileIndex(source: { url: string; byteLength: number }): Promise<Block[]> {
  const file = await asyncBufferFromUrl({ ...source, requestInit: requestInit() });
  const { version, schema, row_groups: groups } = await parquetMetadataAsync(file, {
    initialFetchSize: 3_500_000,
  });
  const wanted = (group: (typeof groups)[number]) =>
    group.columns
      .map((column) => column.meta_data!)
      .filter((column) => columns.includes(column.path_in_schema[0]!));
  const template = wanted(groups[0]!).map(({ statistics: _statistics, ...column }) => column);
  const positions = new Float64Array(groups.length * template.length * POSITIONS);

  return groups.map((group, position): Block => {
    const base = position * template.length * POSITIONS;
    wanted(group).forEach((column, item) => {
      const expected = template[item];
      if (
        expected?.path_in_schema.join('.') !== column.path_in_schema.join('.') ||
        expected.codec !== column.codec
      ) {
        throw new Error('Overture Maps cambió de formato.');
      }
      positions.set(
        [
          Number(column.num_values),
          Number(column.total_compressed_size),
          Number(column.data_page_offset),
          column.dictionary_page_offset === undefined
            ? ABSENT
            : Number(column.dictionary_page_offset),
        ],
        base + item * POSITIONS,
      );
    });
    const limit = (name: string, side: 'min_value' | 'max_value') => {
      const value = group.columns.find(
        (item) => item.meta_data?.path_in_schema.join('.') === `bbox.${name}`,
      )?.meta_data?.statistics?.[side];
      if (typeof value !== 'number') throw new Error('Overture Maps cambió de formato.');
      return value;
    };
    return {
      ...source,
      key: `${source.url}#${position}`,
      west: limit('xmin', 'min_value'),
      east: limit('xmax', 'max_value'),
      south: limit('ymin', 'min_value'),
      north: limit('ymax', 'max_value'),
      metadata: blockMetadata({
        version,
        schema,
        template,
        rows: Number(group.num_rows),
        positions: positions.subarray(base, base + template.length * POSITIONS),
      }),
    };
  });
}

async function loadIndex(): Promise<Block[]> {
  const releases = [
    ...(await listKeys('prefix=release/&delimiter=/')).matchAll(/<Prefix>(release\/[^<]+\/)<\/Prefix>/g),
  ].map((match) => match[1]!);
  const latest = releases.sort().at(-1);
  if (!latest) throw new Error('Overture Maps no tiene ninguna versión publicada.');

  const listing = await listKeys(
    `prefix=${encodeURIComponent(`${latest}theme=places/type=place/`)}`,
  );
  const files = [...listing.matchAll(/<Key>([^<]+\.parquet)<\/Key>.*?<Size>(\d+)<\/Size>/gs)].map(
    (match) => ({ url: BUCKET + match[1]!, byteLength: Number(match[2]) }),
  );
  if (files.length === 0) throw new Error('Overture Maps no incluye lugares en esta versión.');

  const blocks: Block[][] = [];
  // De uno en uno: los metadatos completos de cada archivo ocupan mucha memoria.
  for (const file of files) blocks.push(await readFileIndex(file));
  return blocks.flat();
}

let index: { blocks: Promise<Block[]>; loadedAt: number } | undefined;

export function warmPlacesIndex(): Promise<Block[]> {
  if (!index || Date.now() - index.loadedAt > INDEX_TTL_MS) {
    const blocks = loadIndex();
    const entry = { blocks, loadedAt: Date.now() };
    index = entry;
    blocks.catch(() => {
      if (index === entry) index = undefined;
    });
  }
  return index.blocks;
}

const cache = new Map<string, Promise<Place[]>>();

function readBlock(block: Block): Promise<Place[]> {
  const cached = cache.get(block.key);
  if (cached) {
    cache.delete(block.key);
    cache.set(block.key, cached);
    return cached;
  }
  const places = (async () => {
    const file = await asyncBufferFromUrl({
      url: block.url,
      byteLength: block.byteLength,
      requestInit: requestInit(),
    });
    const rows = (await parquetReadObjects({
      file,
      metadata: block.metadata(),
      columns,
      compressors,
    })) as unknown as PlaceRow[];
    return rows.map(toPlace).filter((place) => place !== undefined);
  })();
  cache.set(block.key, places);
  places.catch(() => cache.delete(block.key));
  while (cache.size > MAX_CACHED_BLOCKS) cache.delete(cache.keys().next().value!);
  return places;
}

export async function placesWithin(bounds: Bounds): Promise<Place[]> {
  const blocks = (await warmPlacesIndex()).filter(
    (block) =>
      block.west <= bounds.east &&
      block.east >= bounds.west &&
      block.south <= bounds.north &&
      block.north >= bounds.south,
  );
  const places = await inBatches(blocks, CONCURRENT_READS, async (block) =>
    (await readBlock(block)).filter(
      ({ lat, lng }) =>
        lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east,
    ),
  );
  return places.flat();
}
