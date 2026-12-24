import { createHash } from 'node:crypto';
import { businessKinds, type BusinessKind } from '@hunter-leads/shared';
import type { Bounds, Place } from './overture-places.js';

const names: Record<BusinessKind, string[]> = {
  food: ['La Brasa', 'El Fogón', 'Casa Olivo', 'Mar y Leña', 'Raíz'],
  cafe: ['Café Tostado', 'La Molienda', 'Grano Lento', 'Dulce Masa'],
  hair: ['Tijera Fina', 'Salón Lirio', 'Barbería Norte', 'Estudio Rizo'],
  tooth: ['Dental Sonríe', 'Clínica Molar', 'Dental Aurora', 'Odonto Vida'],
  car: ['Taller Motor Sur', 'Frenos Rivera', 'AutoTaller Vega'],
  gym: ['Fuerza Base', 'Gimnasio Impulso', 'Box Central'],
  shop: ['Modas Alondra', 'Hilo y Lino', 'La Percha', 'Trama'],
  vet: ['Patitas', 'Vet Roble', 'Mundo Animal', 'Huellas'],
  flower: ['Flor de Mayo', 'Pétalo', 'La Orquídea'],
  bed: ['Hostal Mirador', 'Casa Azotea', 'Posada del Sol'],
};

const STEP = 0.006;

function demoPlace(row: number, column: number): Place {
  const hash = createHash('sha256').update(`${row}:${column}`).digest();
  const random = (position: number) => hash.readUInt16BE(position * 2) / 65_536;
  const pick = <T>(items: readonly T[], position: number) =>
    items[Math.floor(random(position) * items.length)]!;
  const kind = pick(businessKinds, 0);
  const number = hash.readUInt16BE(20) % 10_000;
  const slug = `negocio-${row}-${column}`.replaceAll('--', '-');
  return {
    id: `demo_${row}_${column}`,
    name: `${pick(names[kind], 1)} ${(number % 90) + 10}`,
    kind,
    lat: (row + random(2)) * STEP,
    lng: (column + random(3)) * STEP,
    confidence: random(4),
    address: `Calle ${(number % 80) + 1}`,
    country: undefined,
    phone: random(5) < 0.88 ? `+1 555 555 ${String(number).padStart(4, '0')}` : undefined,
    website: random(6) < 0.5 ? `https://example.com/${slug}` : undefined,
    email: random(7) < 0.4 ? `${slug}@example.com` : undefined,
    socials: random(8) < 0.7 ? [`https://instagram.com/${slug}`] : [],
  };
}

/** Negocios ficticios, siempre iguales para las mismas coordenadas. */
export function demoPlacesWithin(bounds: Bounds): Place[] {
  const places: Place[] = [];
  for (let row = Math.floor(bounds.south / STEP); row <= bounds.north / STEP; row += 1) {
    for (let column = Math.floor(bounds.west / STEP); column <= bounds.east / STEP; column += 1) {
      places.push(demoPlace(row, column));
    }
  }
  return places.filter(
    ({ lat, lng }) =>
      lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east,
  );
}
