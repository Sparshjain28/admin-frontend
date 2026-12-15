import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pinIcon = L.divIcon({
  className: '',
  iconSize: [30, 42],
  iconAnchor: [15, 41],
  popupAnchor: [0, -38],
  html: '<svg width="30" height="42" viewBox="0 0 30 42" xmlns="http://www.w3.org/2000/svg"><path d="M15 1C7.3 1 1 7.2 1 14.8 1 25.4 15 41 15 41s14-15.6 14-26.2C29 7.2 22.7 1 15 1z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/><circle cx="15" cy="14.5" r="5.5" fill="#fff"/></svg>',
});
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; OpenStreetMap contributors';

// A small read-only map of a location that is already saved.
export function SavedLocationMap({ lat, lng, accuracy }: { lat: number; lng: number; accuracy?: number | null }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return undefined;
    const m = L.map(el.current, { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, zoomControl: false }).setView([lat, lng], 17);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    L.marker([lat, lng], { icon: pinIcon }).bindPopup('<b>Saved location</b>').addTo(m);
    if (accuracy) L.circle([lat, lng], { radius: Math.max(accuracy, 5), weight: 1, fillOpacity: 0.12 }).addTo(m);
    setTimeout(() => m.invalidateSize(), 150);
    return () => { m.remove(); };
  }, [lat, lng, accuracy]);
  return <div style={{ position: 'relative', zIndex: 0 }}><div ref={el} className="h-[260px] w-full rounded-lg border border-border" /></div>;
}
