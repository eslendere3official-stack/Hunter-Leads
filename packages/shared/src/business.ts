import { z } from 'zod';
import type { Audit } from './audit.js';

/** Tipos de negocio que la app sabe diagnosticar. */
export const businessKinds = [
  'food',
  'cafe',
  'hair',
  'tooth',
  'car',
  'gym',
  'shop',
  'vet',
  'flower',
  'bed',
] as const;
export const businessKindSchema = z.enum(businessKinds);
export type BusinessKind = z.infer<typeof businessKindSchema>;

interface KindInfo {
  plural: string;
  singular: string;
  feature: { title: string; why: string; price: number };
}

export const kindInfo: Record<BusinessKind, KindInfo> = {
  food: { plural: 'Restaurantes', singular: 'Restaurante', feature: { title: 'Carta y reservas en línea', why: 'Muchos clientes miran la carta y reservan antes de ir.', price: 350 } },
  cafe: { plural: 'Cafeterías', singular: 'Cafetería', feature: { title: 'Pedidos para recoger', why: 'Permite encargar sin esperar en el local.', price: 300 } },
  hair: { plural: 'Peluquerías y belleza', singular: 'Peluquería o belleza', feature: { title: 'Agenda de citas en línea', why: 'Permite pedir cita a cualquier hora, sin llamar.', price: 320 } },
  tooth: { plural: 'Dentistas', singular: 'Clínica dental', feature: { title: 'Cita previa en línea', why: 'Permite pedir cita fuera del horario de consulta.', price: 420 } },
  car: { plural: 'Talleres', singular: 'Taller o servicio del automóvil', feature: { title: 'Formulario de presupuesto', why: 'Permite pedir precio de una reparación sin desplazarse.', price: 260 } },
  gym: { plural: 'Gimnasios', singular: 'Gimnasio', feature: { title: 'Horarios y alta en línea', why: 'Reúne horarios, tarifas e inscripción en un solo lugar.', price: 380 } },
  shop: { plural: 'Tiendas', singular: 'Tienda', feature: { title: 'Catálogo con pedidos', why: 'Muestra los productos a quien aún no conoce el local.', price: 480 } },
  vet: { plural: 'Veterinarias y mascotas', singular: 'Veterinaria o mascotas', feature: { title: 'Citas y recordatorios', why: 'Facilita pedir cita y volver a tiempo.', price: 340 } },
  flower: { plural: 'Floristerías y regalos', singular: 'Floristería o regalos', feature: { title: 'Encargos con entrega', why: 'Permite encargar a distancia, a cualquier hora.', price: 360 } },
  bed: { plural: 'Alojamientos', singular: 'Alojamiento', feature: { title: 'Reserva directa', why: 'Permite reservar sin pasar por un intermediario.', price: 520 } },
};

export const radiusOptions = [2, 5, 10, 25] as const;

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const citySchema = z.object({
  name: z.string(),
  region: z.string(),
  country: z.string().length(2),
  lat: latitude,
  lng: longitude,
});
export const listCitiesQuerySchema = z.object({ q: z.string().trim().min(1).max(80) });
export const listCitiesResponseSchema = z.object({ cities: z.array(citySchema) });

/** Lo único que se sabe de un negocio al verlo en el mapa. */
export const businessSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: businessKindSchema,
  lat: latitude,
  lng: longitude,
  distanceKm: z.number().nonnegative(),
});
export const searchBusinessesRequestSchema = z.object({
  lat: latitude,
  lng: longitude,
  radiusKm: z.union([z.literal(2), z.literal(5), z.literal(10), z.literal(25)]),
  kind: businessKindSchema.optional(),
  place: z.string().trim().min(1).max(120),
});
export const searchBusinessesResponseSchema = z.object({
  provider: z.enum(['demo', 'overture']),
  /** Negocios que cumplen la búsqueda, aunque el mapa muestre solo una parte. */
  total: z.number().int().nonnegative(),
  businesses: z.array(businessSchema),
});
export const businessContactRequestSchema = z.object({
  id: z.string().min(1).max(100),
  lat: latitude,
  lng: longitude,
});

export const skills = ['web', 'shop', 'book', 'speed', 'social', 'seo', 'brand', 'ads'] as const;
export const skillSchema = z.enum(skills);
export type Skill = z.infer<typeof skillSchema>;

export const skillInfo: Record<Skill, { label: string; phrase: string }> = {
  web: { label: 'Diseño web', phrase: 'diseño de páginas web' },
  shop: { label: 'Tiendas en línea', phrase: 'tiendas en línea' },
  book: { label: 'Reservas y citas', phrase: 'sistemas de reservas y citas' },
  speed: { label: 'Velocidad y seguridad web', phrase: 'rendimiento y seguridad web' },
  social: { label: 'Redes sociales', phrase: 'redes sociales' },
  seo: { label: 'Posicionamiento en buscadores', phrase: 'posicionamiento en buscadores' },
  brand: { label: 'Marca y diseño gráfico', phrase: 'marca y diseño gráfico' },
  ads: { label: 'Publicidad digital', phrase: 'publicidad digital' },
};

const featureSkill: Record<BusinessKind, Skill> = {
  food: 'book', hair: 'book', tooth: 'book', gym: 'book', vet: 'book', bed: 'book',
  cafe: 'shop', shop: 'shop', flower: 'shop',
  car: 'web',
};

export interface Expertise {
  skills: Skill[];
  sectors: BusinessKind[];
}

/** Encaje de un perfil con un tipo de negocio. No afirma que el negocio necesite nada. */
export function businessFit(profile: Expertise | null, kind: BusinessKind) {
  if (!profile) return null;
  const sector = profile.sectors.includes(kind);
  const skill = profile.skills.includes(featureSkill[kind]) ? featureSkill[kind] : null;
  // Si la persona indicó sectores, solo se recomiendan esos.
  if (!sector && (profile.sectors.length > 0 || !skill)) return null;
  const plural = kindInfo[kind].plural.toLowerCase();
  const reason = sector
    ? `Tienes experiencia con ${plural}${skill ? ` y en ${skillInfo[skill].phrase}` : ''}.`
    : `Tu experiencia en ${skillInfo[skill!].phrase} les puede servir.`;
  return { score: (sector ? 2 : 0) + (skill ? 1 : 0), reason };
}

export const serviceIds = ['website', 'feature', 'social', 'speed', 'mobile', 'seo', 'contact'] as const;
export const serviceIdSchema = z.enum(serviceIds);
export type ServiceId = z.infer<typeof serviceIdSchema>;

export interface Opportunity {
  id: ServiceId;
  title: string;
  why: string;
  price: number;
  suggested: boolean;
  skill: Skill;
}
export interface Diagnosis {
  level: 'alta' | 'media' | 'baja';
  summary: string;
  opportunities: Opportunity[];
}

interface DiagnosisInput {
  kind: BusinessKind;
  website?: string | undefined;
  phone?: string | undefined;
  socials: string[];
}

/** Convierte los datos ya obtenidos en mejoras que se pueden ofrecer. */
export function diagnose(
  lead: DiagnosisInput,
  audit?: Pick<Audit, 'scores'> | null,
): Diagnosis {
  const { feature } = kindInfo[lead.kind];
  const featureItem = (suggested: boolean): Opportunity => ({
    id: 'feature',
    ...feature,
    suggested,
    skill: featureSkill[lead.kind],
  });

  if (!lead.website) {
    return {
      level: lead.socials.length > 0 ? 'alta' : 'media',
      summary: lead.socials.length > 0
        ? 'Ya se mueve en redes, pero no consta que tenga web.'
        : 'No constan ni web ni redes. Confirma primero que sigue abierto.',
      opportunities: [
        { id: 'website', title: 'Crear su sitio web', why: 'No consta una página propia donde encontrarlo.', price: 650, suggested: true, skill: 'web' },
        featureItem(true),
        lead.socials.length > 0
          ? { id: 'social', title: 'Conectar sus redes con la web', why: 'Tiene redes, pero no un sitio al que llevar a quien le sigue.', price: 120, suggested: false, skill: 'social' }
          : { id: 'social', title: 'Abrir un perfil en redes', why: 'No consta ningún perfil público.', price: 180, suggested: false, skill: 'social' },
      ],
    };
  }

  const scores = audit?.scores;
  if (!scores) {
    return {
      level: 'media',
      summary: 'Tiene web, pero no la hemos medido. Revísala antes de proponer mejoras.',
      opportunities: [featureItem(true)],
    };
  }

  const opportunities: Opportunity[] = [];
  if (scores.performance < 90) {
    opportunities.push({ id: 'speed', title: 'Acelerar la web', why: `Obtiene ${scores.performance} de 100 en velocidad móvil.`, price: 280, suggested: scores.performance < 70, skill: 'speed' });
  }
  if (scores.mobile < 90) {
    opportunities.push({ id: 'mobile', title: 'Mejorar su uso en el móvil', why: `Obtiene ${scores.mobile} de 100 en facilidad de uso móvil.`, price: 420, suggested: scores.mobile < 70, skill: 'web' });
  }
  if (scores.seo < 90) {
    opportunities.push({ id: 'seo', title: 'Ayudar a que la encuentren', why: `Obtiene ${scores.seo} de 100 en preparación para buscadores.`, price: 240, suggested: scores.seo < 70, skill: 'seo' });
  }
  if (scores.conversion < 60) {
    opportunities.push({ id: 'contact', title: 'Aclarar botones y formularios', why: 'Algunos botones, enlaces o formularios son difíciles de usar.', price: 190, suggested: false, skill: 'web' });
  }
  const weak = opportunities.filter((item) => item.suggested).length;
  opportunities.push(featureItem(weak === 0));

  if (weak >= 2 || scores.performance < 40) {
    return { level: 'alta', summary: 'Tiene web, con problemas claros que se pueden resolver.', opportunities };
  }
  return weak === 1
    ? { level: 'media', summary: 'Su web cumple, con margen de mejora.', opportunities }
    : { level: 'baja', summary: 'Su web ya funciona bien. Quizá no sea la prioridad.', opportunities };
}

const euroCountries = new Set([
  'AD', 'AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT',
  'LU', 'LV', 'MC', 'ME', 'MT', 'NL', 'PT', 'SI', 'SK', 'SM', 'VA', 'XK',
]);

/** Moneda con la que se presupuesta en cada país. */
export function currencyFor(country: string | undefined): 'EUR' | 'USD' {
  return country && !euroCountries.has(country) ? 'USD' : 'EUR';
}

export type City = z.infer<typeof citySchema>;
export type Business = z.infer<typeof businessSchema>;
export type SearchBusinessesRequest = z.infer<typeof searchBusinessesRequestSchema>;
export type SearchBusinessesResponse = z.infer<typeof searchBusinessesResponseSchema>;
export type BusinessContactRequest = z.infer<typeof businessContactRequestSchema>;
