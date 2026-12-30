'use client';

import { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Compass,
  Home,
  PawPrint,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Tag,
  Tractor,
  Wrench,
} from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PriceDisplay } from '@/components/PriceDisplay';
import { CATEGORY_MAP_STYLES } from '@/lib/category-map-style';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import './search-map.css';

export interface MapListing {
  id: string;
  slug: string;
  title: string;
  city: string;
  priceType: string | null;
  priceLabel: string;
  thumbnail: string;
  categoryId: string;
  categoryLabel: string;
  icon: string;
  color: string;
  lat: number;
  lng: number;
}

const ICONS: Record<string, typeof Car> = {
  Car,
  Wrench,
  Home,
  Smartphone,
  Sofa,
  Shirt,
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Sparkles,
  PawPrint,
  Tractor,
  Compass,
  Tag,
};

function iconMarkup(name: string): string {
  const Icon = ICONS[name] || Tag;
  return renderToStaticMarkup(<Icon size={16} color="#ffffff" strokeWidth={2.2} aria-hidden="true" />);
}

export default function SearchMap({
  query,
  categorySlug,
  dark,
}: {
  query: string;
  categorySlug: string;
  dark: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const clusterRef = useRef<import('leaflet').MarkerClusterGroup | null>(null);
  const tileRef = useRef<import('leaflet').TileLayer | null>(null);
  const rootsRef = useRef<Root[]>([]);
  const [items, setItems] = useState<MapListing[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    const params = new URLSearchParams(query);
    if (categorySlug) params.set('categorie', categorySlug);
    fetch('/api/search/map?' + params.toString(), { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as { ok?: boolean; items?: MapListing[]; error?: string };
        if (!res.ok || !data.ok || !Array.isArray(data.items)) {
          throw new Error(data.error || 'Nu am putut încărca harta.');
        }
        if (!cancelled) {
          setItems(data.items);
          setStatus('ready');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStatus('error');
          setMessage(err instanceof Error ? err.message : 'Nu am putut încărca harta.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, categorySlug]);

  useEffect(() => {
    let disposed = false;
    void (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet.markercluster');
      if (disposed || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, {
        scrollWheelZoom: false,
        attributionControl: true,
      }).setView([45.9432, 24.9668], 7);
      mapRef.current = map;
      setMapReady(true);
      window.setTimeout(() => map.invalidateSize(), 80);
    })();
    return () => {
      disposed = true;
      rootsRef.current.forEach((root) => root.unmount());
      rootsRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      clusterRef.current = null;
      tileRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet.markercluster');
      const map = mapRef.current;
      if (cancelled || !map) return;

      if (tileRef.current) {
        map.removeLayer(tileRef.current);
      }
      const url = dark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
      tileRef.current = L.tileLayer(url, {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 18,
      }).addTo(map);

      if (clusterRef.current) {
        map.removeLayer(clusterRef.current);
      }
      rootsRef.current.forEach((root) => root.unmount());
      rootsRef.current = [];

      const clusterColor = categorySlug
        ? Object.values(CATEGORY_MAP_STYLES).length && items[0]
          ? items.find((item) => item.categoryId)?.color || '#334155'
          : '#334155'
        : '#334155';

      const cluster = new (await import('leaflet.markercluster')).MarkerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 52,
        iconCreateFunction: (group) => {
          const count = group.getChildCount();
          return L.divIcon({
            html:
              '<span class="zoona-map-cluster" style="background:' +
              clusterColor +
              '">' +
              count +
              '</span>',
            className: 'zoona-map-cluster-wrap',
            iconSize: L.point(44, 44),
          });
        },
      });

      const bounds: import('leaflet').LatLngExpression[] = [];
      for (const item of items) {
        const marker = L.marker([item.lat, item.lng], {
          icon: L.divIcon({
            className: 'zoona-map-pin-wrap',
            html:
              '<span class="zoona-map-pin" style="background:' +
              item.color +
              '">' +
              iconMarkup(item.icon) +
              '</span>',
            iconSize: L.point(44, 44),
            iconAnchor: L.point(22, 22),
            popupAnchor: L.point(0, -18),
          }),
          title: item.title,
          keyboard: true,
        });
        const popupNode = document.createElement('div');
        marker.bindPopup(popupNode, { minWidth: 210, maxWidth: 260, className: 'zoona-map-popup' });
        marker.on('popupopen', () => {
          const root = createRoot(popupNode);
          rootsRef.current.push(root);
          root.render(
            <a href={'/anunt/' + item.slug + '-' + item.id} className="zoona-map-card">
              {item.thumbnail ? (
                <img src={item.thumbnail} alt="" className="zoona-map-card-img" />
              ) : (
                <span className="zoona-map-card-img zoona-map-card-empty" />
              )}
              <span className="zoona-map-card-body">
                <span className="zoona-map-card-title">{item.title}</span>
                <span className="zoona-map-card-price">
                  {item.priceType === 'on_request' ? (
                    <PriceDisplay priceType="on_request" size="compact" />
                  ) : (
                    item.priceLabel
                  )}
                </span>
                <span className="zoona-map-card-city">{item.city}</span>
              </span>
            </a>
          );
        });
        cluster.addLayer(marker);
        bounds.push([item.lat, item.lng]);
      }

      map.addLayer(cluster as unknown as import('leaflet').Layer);
      clusterRef.current = cluster as unknown as import('leaflet').MarkerClusterGroup;
      if (bounds.length === 1) {
        map.setView(bounds[0], 12);
      } else if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [28, 28], maxZoom: 13 });
      } else {
        map.setView([45.9432, 24.9668], 7);
      }
      window.setTimeout(() => map.invalidateSize(), 60);
    })();
    return () => {
      cancelled = true;
    };
  }, [items, dark, categorySlug, status, mapReady]);

  const legend = categorySlug
    ? Object.entries(CATEGORY_MAP_STYLES).filter(([id]) => items.some((item) => item.categoryId === id))
    : Object.entries(CATEGORY_MAP_STYLES);

  return (
    <div className="zoona-search-map">
      <div className="relative h-[420px] w-full overflow-hidden bg-[var(--surface-muted)] sm:h-[520px]">
        <div ref={containerRef} className="h-full w-full" />
        {status === 'loading' && (
          <p className="pointer-events-none absolute left-3 top-3 z-[500] rounded-full bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow">
            Se încarcă harta…
          </p>
        )}
        {status === 'error' && (
          <p className="absolute left-3 top-3 z-[500] rounded-xl bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] shadow">
            {message}
          </p>
        )}
        {status === 'ready' && items.length === 0 && (
          <p className="absolute left-3 top-3 z-[500] rounded-xl bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] shadow">
            Niciun anunț pe hartă pentru filtrele curente.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 p-3">
        {legend.map(([id, style]) => (
          <span
            key={id}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)]"
          >
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-white"
              style={{ background: style.color }}
              dangerouslySetInnerHTML={{ __html: iconMarkup(style.icon) }}
            />
            {style.label}
          </span>
        ))}
        <span className="inline-flex min-h-[32px] items-center text-[11px] text-[var(--text-muted)]">
          Poziții aproximative, în jurul localității.
        </span>
      </div>
    </div>
  );
}
