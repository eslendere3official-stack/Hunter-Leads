import { prisma, LeadCategory } from '@hunter-leads/database';
import type {
  Business,
  BusinessContactRequest,
  Lead,
  SearchBusinessesRequest,
  SearchBusinessesResponse,
} from '@hunter-leads/shared';
import { kindInfo } from '@hunter-leads/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';
import { demoPlacesWithin } from './demo-places.js';
import { serializeLead } from './lead-service.js';
import { placesWithin, type Bounds, type Place } from './overture-places.js';

const KM_PER_DEGREE = 111.32;
// Más puntos no ayudan a elegir: saturan el mapa.
const mapLimit = { 2: 40, 5: 60, 10: 90, 25: 140 } as const;

function kmPerLngDegree(lat: number) {
  return KM_PER_DEGREE * Math.max(0.05, Math.cos((lat * Math.PI) / 180));
}

export function distanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
) {
  return Math.hypot(
    (to.lat - from.lat) * KM_PER_DEGREE,
    (to.lng - from.lng) * kmPerLngDegree(from.lat),
  );
}

function boundsAround(center: { lat: number; lng: number }, km: number): Bounds {
  const lat = km / KM_PER_DEGREE;
  const lng = km / kmPerLngDegree(center.lat);
  return {
    south: center.lat - lat,
    north: center.lat + lat,
    west: center.lng - lng,
    east: center.lng + lng,
  };
}

async function findPlaces(bounds: Bounds): Promise<Place[]> {
  if (env.INTEGRATIONS_MODE !== 'live') return demoPlacesWithin(bounds);
  try {
    return await placesWithin(bounds);
  } catch (error) {
    throw new AppError(
      'No pudimos consultar los negocios de esta zona. Inténtalo de nuevo.',
      502,
      'PLACES_PROVIDER_ERROR',
      { cause: error },
    );
  }
}

/** Reparte los puntos por la zona y entre tipos, en lugar de amontonarlos en el centro. */
export function spread<T extends Pick<Place, 'lat' | 'lng' | 'kind' | 'confidence' | 'id'>>(
  places: T[],
  center: { lat: number; lng: number },
  radiusKm: number,
  limit: number,
): T[] {
  const cell = radiusKm / 4;
  const groups = new Map<string, T[]>();
  const ordered = places.toSorted(
    (a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id),
  );
  for (const place of ordered) {
    const row = Math.floor(((place.lat - center.lat) * KM_PER_DEGREE) / cell);
    const column = Math.floor(((place.lng - center.lng) * kmPerLngDegree(center.lat)) / cell);
    const key = `${row}:${column}`;
    const group = groups.get(key);
    if (group) group.push(place);
    else groups.set(key, [place]);
  }

  const chosen: T[] = [];
  const perKind = new Map<string, number>();
  while (chosen.length < limit && groups.size > 0) {
    for (const [key, group] of groups) {
      // El tipo menos representado hasta ahora entre los candidatos de esta celda.
      let best = 0;
      for (let position = 1; position < group.length; position += 1) {
        const count = perKind.get(group[position]!.kind) ?? 0;
        if (count < (perKind.get(group[best]!.kind) ?? 0)) best = position;
      }
      const [place] = group.splice(best, 1);
      if (group.length === 0) groups.delete(key);
      chosen.push(place!);
      perKind.set(place!.kind, (perKind.get(place!.kind) ?? 0) + 1);
      if (chosen.length >= limit) break;
    }
  }
  return chosen;
}

export async function searchBusinesses(
  input: SearchBusinessesRequest,
  workspaceId: string,
): Promise<SearchBusinessesResponse> {
  const center = { lat: input.lat, lng: input.lng };
  const matching = (await findPlaces(boundsAround(center, input.radiusKm))).filter(
    (place) =>
      (!input.kind || place.kind === input.kind) &&
      distanceKm(center, place) <= input.radiusKm,
  );
  const businesses: Business[] = spread(
    matching,
    center,
    input.radiusKm,
    mapLimit[input.radiusKm],
  ).map(({ id, name, kind, lat, lng }) => ({
    id,
    name,
    kind,
    lat,
    lng,
    distanceKm: Number(distanceKm(center, { lat, lng }).toFixed(2)),
  }));
  const provider = env.INTEGRATIONS_MODE === 'live' ? 'overture' : 'demo';

  await prisma.searchRun.create({
    data: {
      workspaceId,
      query: input.kind ? kindInfo[input.kind].plural : 'Negocios',
      location: `${input.place} (${input.radiusKm} km)`,
      provider,
      resultCount: matching.length,
    },
  });
  return { provider, total: matching.length, businesses };
}

/** Obtiene los datos de contacto y guarda el negocio en el espacio de trabajo. */
export async function saveBusinessContact(
  input: BusinessContactRequest,
  workspaceId: string,
): Promise<Lead> {
  const place = (await findPlaces(boundsAround(input, 0.05))).find(({ id }) => id === input.id);
  if (!place) {
    throw new AppError('Este negocio ya no está disponible.', 404, 'BUSINESS_NOT_FOUND');
  }
  const provider = env.INTEGRATIONS_MODE === 'live' ? 'overture' : 'demo';
  const key = { workspaceId, externalProvider: provider, externalId: place.id };
  const lead = await prisma.lead.upsert({
    where: { workspaceId_externalProvider_externalId: key },
    create: {
      ...key,
      name: place.name,
      category: place.website ? LeadCategory.ACTIVE_PRESENCE : LeadCategory.GOLDEN_OPPORTUNITY,
      address: place.address || 'Dirección no disponible',
      phone: place.phone,
      website: place.website,
      email: place.email,
      socials: place.socials,
      kind: place.kind,
      latitude: place.lat,
      longitude: place.lng,
      country: place.country,
    },
    // Se conserva lo que la persona ya haya corregido o trabajado.
    update: {},
  });
  return serializeLead(lead);
}
