import { randomUUID } from 'node:crypto';
import type {
  Lead,
  SearchLeadsRequest,
  SearchLeadsResponse,
} from '@hunter-leads/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';

interface GooglePlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  websiteUri?: string;
}

interface GooglePlacesResponse {
  places?: GooglePlace[];
}

const demoBusinesses = [
  ['Clínica Dental Horizonte', 4.8, 186, true],
  ['Norte Studio Dental', 4.9, 94, false],
  ['Centro Odontológico Central', 4.6, 241, true],
  ['Sonrisa Local', 4.5, 128, true],
  ['Dental Prado', 4.8, 67, false],
  ['Smile Lab', 4.7, 153, true],
] as const;

function demoSearch(input: SearchLeadsRequest): SearchLeadsResponse {
  const leads: Lead[] = demoBusinesses.map(
    ([fallbackName, rating, reviewCount, hasWebsite], index) => ({
      id: `demo-${randomUUID()}`,
      name: index === 0 ? `${input.query} Horizonte` : fallbackName,
      category: hasWebsite
        ? index % 2 === 0
          ? 'active_presence'
          : 'to_contact'
        : 'golden_opportunity',
      address: `Calle ${12 + index * 7}, ${input.location}`,
      rating,
      reviewCount,
      phone: `+34 910 24 5${70 + index}`,
      ...(hasWebsite
        ? { website: `https://example.com/negocio-${index + 1}` }
        : {}),
      status: 'new',
    }),
  );

  return { leads, provider: 'demo', searchedAt: new Date().toISOString() };
}

function normalizePlace(place: GooglePlace, index: number): Lead {
  const website = place.websiteUri?.startsWith('http')
    ? place.websiteUri
    : undefined;

  return {
    id: place.id ?? `google-${randomUUID()}`,
    name: place.displayName?.text ?? `Negocio local ${index + 1}`,
    category: website ? 'active_presence' : 'golden_opportunity',
    address: place.formattedAddress ?? 'Dirección no disponible',
    rating: Math.min(5, Math.max(0, place.rating ?? 0)),
    reviewCount: Math.max(0, place.userRatingCount ?? 0),
    ...(place.nationalPhoneNumber ? { phone: place.nationalPhoneNumber } : {}),
    ...(website ? { website } : {}),
    status: 'new',
  };
}

export async function searchLeads(
  input: SearchLeadsRequest,
): Promise<SearchLeadsResponse> {
  if (
    env.INTEGRATIONS_MODE !== 'live' ||
    !env.GOOGLE_MAPS_API_KEY
  ) {
    return demoSearch(input);
  }

  const response = await fetch(
    'https://places.googleapis.com/v1/places:searchText',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.rating',
          'places.userRatingCount',
          'places.nationalPhoneNumber',
          'places.websiteUri',
        ].join(','),
      },
      body: JSON.stringify({
        textQuery: `${input.query} en ${input.location}`,
        languageCode: 'es',
        maxResultCount: 20,
      }),
      signal: AbortSignal.timeout(env.EXTERNAL_REQUEST_TIMEOUT_MS),
    },
  );

  if (!response.ok) {
    throw new AppError(
      'No se pudo completar la búsqueda con Google Places.',
      502,
      'PLACES_PROVIDER_ERROR',
    );
  }

  const payload = (await response.json()) as GooglePlacesResponse;
  const leads = (payload.places ?? []).map(normalizePlace);

  return {
    leads,
    provider: 'google_places',
    searchedAt: new Date().toISOString(),
  };
}
