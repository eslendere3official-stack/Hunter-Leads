import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import type { City } from '@hunter-leads/shared';
import { findCities } from '../lib/api';
import { countryName } from '../lib/labels';
import { RadiusPicker, type Radius } from './RadiusPicker';

const cityLabel = (city: City) => `${city.name}, ${countryName(city.country)}`;

// Algunas regiones solo constan en su alfabeto original.
const isLatin = (text: string) => !/[^\p{Script=Latin}\P{L}]/u.test(text);

interface HomeSearchProps {
  hidden: boolean;
  city: City | undefined;
  radius: Radius;
  onCity: (city: City | undefined) => void;
  onRadius: (radius: Radius) => void;
  onExplore: (city: City) => void;
}

export function HomeSearch({ hidden, city, radius, onCity, onRadius, onExplore }: HomeSearchProps) {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<City[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const query = text.trim();

  useEffect(() => {
    if (city || query.length < 2) {
      setOptions([]);
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      findCities(query)
        .then((cities) => {
          if (!current) return;
          setOptions(cities);
          setActive(-1);
          setNote(cities.length ? '' : 'No encontramos ese lugar. Prueba con la ciudad más cercana.');
        })
        .catch(() => current && setNote('No pudimos buscar ciudades. Inténtalo de nuevo.'));
    }, 180);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [city, query]);

  const choose = (choice: City) => {
    setText(cityLabel(choice));
    setOpen(false);
    setNote('');
    onCity(choice);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    let choice = city;
    if (!choice && query) {
      try {
        choice = options[0] ?? (await findCities(query))[0];
      } catch {
        setNote('No pudimos buscar ciudades. Inténtalo de nuevo.');
        return;
      }
      if (choice) choose(choice);
    }
    if (choice) {
      input.current?.blur();
      onExplore(choice);
    } else {
      input.current?.focus();
      setNote(
        query
          ? 'No encontramos ese lugar. Prueba con la ciudad más cercana.'
          : 'Escribe una ciudad para continuar.',
      );
    }
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setOpen(false);
    if (!open || options.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) =>
        current < 0 && step < 0
          ? options.length - 1
          : (current + step + options.length) % options.length,
      );
    }
    if (event.key === 'Enter' && options[active]) {
      event.preventDefault();
      choose(options[active]);
    }
  };

  const listed = open && !city && options.length > 0;

  return (
    <main className={`home ${hidden ? 'home--hidden' : ''}`} inert={hidden}>
      <h1>¿Dónde deseas buscar clientes hoy?</h1>
      <form autoComplete="off" className="search" onSubmit={(event) => void submit(event)}>
        <div className="place-box">
          <MapPin aria-hidden className="place-icon" size={20} />
          <input
            aria-activedescendant={listed && active >= 0 ? `city-${active}` : undefined}
            aria-autocomplete="list"
            aria-controls="city-options"
            aria-expanded={listed}
            aria-label="Ciudad"
            className="place"
            onBlur={() => window.setTimeout(() => setOpen(false), 120)}
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
              if (city) onCity(undefined);
            }}
            onFocus={(event) => {
              event.target.select();
              setOpen(true);
            }}
            onKeyDown={handleKey}
            placeholder="Escribe una ciudad"
            ref={input}
            role="combobox"
            spellCheck={false}
            value={text}
          />
          {listed ? (
            <ul className="options" id="city-options" role="listbox">
              {options.map((option, index) => (
                <li
                  aria-selected={index === active}
                  id={`city-${index}`}
                  key={`${option.name}-${option.lat}-${option.lng}`}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                  role="option"
                >
                  {option.name}
                  <span>
                    {[
                      option.region !== option.name && isLatin(option.region) ? option.region : '',
                      countryName(option.country),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <RadiusPicker onChange={onRadius} value={radius} />
        <button className="primary go" type="submit">
          Explorar <ArrowRight aria-hidden size={18} />
        </button>
      </form>
      <p className="place-note" role="status">{note}</p>
    </main>
  );
}
