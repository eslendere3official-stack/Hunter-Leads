import { renderToStaticMarkup } from 'react-dom/server';
import {
  BedDouble,
  Car,
  Coffee,
  Dumbbell,
  Flower2,
  PawPrint,
  Scissors,
  ShoppingBag,
  Smile,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { BusinessKind } from '@hunter-leads/shared';

const icons: Record<BusinessKind, LucideIcon> = {
  food: Utensils,
  cafe: Coffee,
  hair: Scissors,
  tooth: Smile,
  car: Car,
  gym: Dumbbell,
  shop: ShoppingBag,
  vet: PawPrint,
  flower: Flower2,
  bed: BedDouble,
};

export function KindIcon({ kind }: { kind: BusinessKind | undefined }) {
  const Icon = icons[kind ?? 'shop'];
  return <Icon aria-hidden size="1.1em" />;
}

const markup = new Map<BusinessKind, string>();

/** El mismo icono como texto, para los pines que dibuja MapLibre fuera de React. */
export function kindIconMarkup(kind: BusinessKind) {
  let svg = markup.get(kind);
  if (!svg) {
    svg = renderToStaticMarkup(<KindIcon kind={kind} />);
    markup.set(kind, svg);
  }
  return svg;
}
