import { useEffect, useRef } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Minus, Plus } from 'lucide-react';
import type { Business, City } from '@hunter-leads/shared';
import { kindInfo } from '@hunter-leads/shared';
import { kindIconMarkup } from './KindIcon';
import {
  circleRing,
  emptyCollection,
  mapStyle,
  zoomForGlobe,
  zoomForRadius,
} from '../lib/map-style';

setWorkerUrl(workerUrl);

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => window.innerWidth <= 760;

export type PinTone = 'plain' | 'web' | 'noweb' | 'sent';

interface MapSceneProps {
  screen: 'home' | 'map';
  city: City | undefined;
  radiusKm: number;
  businesses: Business[];
  selected: Business | undefined;
  wide: boolean;
  /** Al cambiar, vuelve a encuadrar todo el radio. */
  overview: number;
  tones: Map<string, PinTone>;
  recommended: Set<string>;
  onSelect: (business: Business) => void;
  /** Avisa cuando termina el vuelo hacia la ciudad. */
  onArrive: () => void;
}

function homeCamera() {
  const { innerWidth: width, innerHeight: height } = window;
  const globe = narrow() ? Math.min(width * 0.74, height * 0.5) : Math.min(height * 0.62, width * 0.46);
  return {
    zoom: (lat: number) => zoomForGlobe(globe, lat),
    padding: { top: height * (narrow() ? 0.54 : 0.64), bottom: 0, left: 0, right: 0 },
  };
}

function panelPadding(open: boolean, wide: boolean) {
  const none = { top: 0, bottom: 0, left: 0, right: 0 };
  if (!open) return none;
  return narrow()
    ? { ...none, bottom: window.innerHeight * (wide ? 0.7 : 0.58) }
    : { ...none, right: (wide ? 560 : 400) + 20 };
}

export function MapScene({
  screen,
  city,
  radiusKm,
  businesses,
  selected,
  wide,
  overview,
  tones,
  recommended,
  onSelect,
  onArrive,
}: MapSceneProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap>(undefined);
  const pins = useRef(new Map<string, HTMLButtonElement>());
  const touched = useRef(false);
  const flying = useRef(false);
  const handlers = useRef({ onSelect, onArrive });
  handlers.current = { onSelect, onArrive };
  const view = useRef({ screen, selected, wide });
  view.current = { screen, selected, wide };

  useEffect(() => {
    if (!container.current) return;
    const home = homeCamera();
    const map = new MapLibreMap({
      container: container.current,
      style: mapStyle,
      center: [narrow() ? -66 : -48, 14],
      zoom: home.zoom(14),
      maxZoom: 17,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
      renderWorldCopies: false,
    });
    map.setPadding(home.padding);
    map.touchZoomRotate.disableRotation();
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution:
          '<a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps</a>',
      }),
      'bottom-left',
    );
    mapRef.current = map;
    const stop = () => {
      touched.current = true;
    };
    map.on('mousedown', stop);
    map.on('touchstart', stop);
    map.on('wheel', stop);

    let frame = 0;
    let last = performance.now();
    const spin = (now: number) => {
      frame = requestAnimationFrame(spin);
      const elapsed = Math.min(60, now - last);
      last = now;
      if (touched.current || view.current.screen !== 'home' || map.isMoving()) return;
      const center = map.getCenter();
      map.jumpTo({ center: [center.lng - elapsed * 0.0022, center.lat] });
    };
    if (!calm()) frame = requestAnimationFrame(spin);

    // El tamaño de los pines acompaña al zoom: puntos de lejos, iconos de cerca.
    const resizePins = () => {
      const size = Math.max(14, Math.min(34, 14 + (map.getZoom() - 9.5) * 5));
      container.current?.style.setProperty('--s', `${size}px`);
      container.current?.classList.toggle('pins-small', size < 22);
    };
    map.on('zoom', resizePins);
    resizePins();

    return () => {
      cancelAnimationFrame(frame);
      map.remove();
      mapRef.current = undefined;
    };
  }, []);

  // Deja el negocio elegido a la vista, sin que lo tape la ficha.
  const focusSelected = () => {
    const map = mapRef.current;
    if (!map || view.current.screen !== 'map' || flying.current) return;
    const { selected: target, wide: isWide } = view.current;
    const duration = calm() ? 0 : 600;
    if (!target) {
      map.easeTo({ padding: panelPadding(false, false), duration });
      return;
    }
    map.easeTo({
      center: [target.lng, target.lat],
      zoom: Math.max(map.getZoom(), 13),
      padding: panelPadding(true, isWide),
      duration,
    });
  };

  // Inicio: gira hacia la ciudad elegida. Mapa: vuela hasta que el radio cabe en pantalla.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (city) touched.current = true;

    if (screen === 'home') {
      const home = homeCamera();
      const lat = city ? Math.max(-50, Math.min(55, city.lat + (narrow() ? 0 : 8))) : 14;
      if (!city && !touched.current) return;
      map.easeTo({
        center: [city?.lng ?? map.getCenter().lng, lat],
        zoom: home.zoom(lat),
        padding: home.padding,
        duration: calm() ? 0 : 1_200,
      });
      return;
    }
    if (!city) return;
    const room = Math.min(
      window.innerWidth - (narrow() ? 28 : 90),
      window.innerHeight - (narrow() ? 190 : 170),
    );
    const target = {
      center: [city.lng, city.lat] as [number, number],
      zoom: zoomForRadius(radiusKm, city.lat, room),
      padding: panelPadding(false, false),
    };
    let current = true;
    flying.current = true;
    const arrive = () => {
      if (!current) return;
      flying.current = false;
      handlers.current.onArrive();
      focusSelected();
    };
    if (calm()) {
      map.jumpTo(target);
      queueMicrotask(arrive);
    } else {
      map.easeTo({ ...target, duration: map.getZoom() < 6 ? 3_200 : 900 });
      map.once('moveend', arrive);
    }
    return () => {
      current = false;
      map.off('moveend', arrive);
    };
  }, [screen, city, radiusKm, overview]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const draw = () => {
      const visible = screen === 'map' && city;
      const ring = visible ? circleRing(city.lat, city.lng, radiusKm) : [];
      const around = visible ? circleRing(city.lat, city.lng, 900) : [];
      const polygon = (coordinates: [number, number][][]) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates },
      });
      void map.getSource<GeoJSONSource>('radius')?.setData(visible ? polygon([ring]) : emptyCollection);
      void map
        .getSource<GeoJSONSource>('outside')
        ?.setData(visible ? polygon([around, ring.toReversed()]) : emptyCollection);
    };
    if (map.isStyleLoaded() || map.getSource('radius')) draw();
    else map.once('style.load', draw);
    return () => {
      map.off('style.load', draw);
    };
  }, [screen, city, radiusKm]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const elements = pins.current;
    const markers = businesses.map((business) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'pin';
      element.setAttribute('aria-label', `${business.name}, ${kindInfo[business.kind].singular}`);
      const face = document.createElement('i');
      face.style.setProperty('--d', `${Math.round((business.distanceKm / radiusKm) * 900)}ms`);
      face.innerHTML = kindIconMarkup(business.kind);
      const name = document.createElement('span');
      name.className = 'pin-name';
      name.textContent = business.name;
      element.append(face, name);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        handlers.current.onSelect(business);
      });
      elements.set(business.id, element);
      return new Marker({ element, subpixelPositioning: true })
        .setLngLat([business.lng, business.lat])
        .addTo(map);
    });
    return () => {
      for (const marker of markers) marker.remove();
      elements.clear();
    };
    // El radio solo escalona la entrada de este mismo grupo de pines.
  }, [businesses]);

  useEffect(() => {
    for (const [id, element] of pins.current) {
      element.classList.remove('web', 'noweb', 'sent');
      const tone = tones.get(id);
      if (tone && tone !== 'plain') element.classList.add(tone);
      element.classList.toggle('best', recommended.has(id));
      element.classList.toggle('sel', selected?.id === id);
    }
    container.current?.classList.toggle('pins-dim', Boolean(selected));
    container.current?.classList.toggle('pins-ranked', recommended.size > 0);
  }, [businesses, tones, recommended, selected]);

  const selectedId = selected?.id;
  useEffect(() => focusSelected(), [selectedId, wide]);

  const zoomBy = (delta: number) => mapRef.current?.zoomTo(mapRef.current.getZoom() + delta);

  return (
    <>
      <div aria-label="Mapa" className="scene" ref={container} role="region" />
      {screen === 'map' ? (
        <div className="zoom">
          <button aria-label="Acercar" onClick={() => zoomBy(1)} type="button"><Plus size={19} /></button>
          <button aria-label="Alejar" onClick={() => zoomBy(-1)} type="button"><Minus size={19} /></button>
        </div>
      ) : null}
    </>
  );
}
