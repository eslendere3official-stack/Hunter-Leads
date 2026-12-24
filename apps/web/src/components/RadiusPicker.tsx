import { radiusOptions } from '@hunter-leads/shared';

export type Radius = (typeof radiusOptions)[number];

export function RadiusPicker({
  value,
  onChange,
}: {
  value: Radius;
  onChange: (radius: Radius) => void;
}) {
  return (
    <div aria-label="Radio de búsqueda" className="seg radius" role="group">
      {radiusOptions.map((radius) => (
        <button
          aria-pressed={radius === value}
          key={radius}
          onClick={() => onChange(radius)}
          type="button"
        >
          {radius} km
        </button>
      ))}
    </div>
  );
}
