import type { BusinessKind, Skill } from './business.js';
import { businessKinds, skills } from './business.js';

const skillPatterns: Record<Skill, RegExp> = {
  web: /dise[nñ]o web|p[aá]ginas? web|sitios? web|wordpress|webflow|\bwix\b|html|front-?end|desarroll\w+ web/i,
  shop: /e-?commerce|shopify|woocommerce|prestashop|tiendas? (online|virtual|en l[ií]nea)/i,
  book: /reservas?\b|citas? (en l[ií]nea|online)|booking|agenda (online|en l[ií]nea|digital)|calendly/i,
  speed: /rendimiento web|web vitals|velocidad web|pagespeed|\bssl\b|https|optimizaci[oó]n web/i,
  social: /redes sociales|community manage|instagram|tiktok|social media/i,
  seo: /\bseo\b|posicionamiento/i,
  brand: /branding|identidad (visual|corporativa)|dise[nñ]o gr[aá]fico|illustrator|figma|logotipo/i,
  ads: /google ads|meta ads|facebook ads|publicidad digital|campa[nñ]as (de pago|digitales)/i,
};

const sectorPatterns: Record<BusinessKind, RegExp> = {
  food: /restaurante|gastronom|hosteler[ií]a/i,
  cafe: /cafeter[ií]a|panader[ií]a|pasteler[ií]a/i,
  hair: /peluquer|barber[ií]a|sal[oó]n(es)? de belleza|est[eé]tica/i,
  tooth: /dental|dentista|odontol/i,
  car: /taller(es)? mec|automotriz|automoci[oó]n|mec[aá]nica/i,
  gym: /gimnasio|fitness|crossfit|pilates/i,
  shop: /tiendas? de ropa|boutique|\bmoda\b|retail/i,
  vet: /veterinari|mascotas/i,
  flower: /florister/i,
  bed: /hotel|hostal|alojamiento|turismo/i,
};

/** Primera lectura de un CV. La persona siempre confirma el resultado. */
export function readCv(text: string) {
  const name = text
    .split('\n')
    .map((line) => line.trim())
    .find(
      (line) =>
        line.length <= 60 &&
        /^\p{Lu}[\p{L}'’.-]+(\s+[\p{L}'’.-]+){1,3}$/u.test(line) &&
        !/curr[ií]culum|vitae|perfil|experiencia/i.test(line),
    );
  return {
    name: name ?? '',
    skills: skills.filter((skill) => skillPatterns[skill].test(text)),
    sectors: businessKinds.filter((kind) => sectorPatterns[kind].test(text)),
  };
}
