import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

interface MapPost {
  id: string;
  seq: number;
  name: string;
  lat: number;
  lon: number;
  state: 'flagged' | 'unchecked' | 'unflagged';
  permitted: boolean;
}

function createPostMarkerElement(
  post: MapPost,
  isLimit: boolean,
  isOverride: boolean
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;pointer-events:auto;';

  if (isLimit) {
    const badge = document.createElement('div');
    badge.textContent = isOverride ? `Dibuka sampai ${post.name}` : 'Batas izin';
    badge.style.cssText = `background:${isOverride ? '#631B08' : '#E2480C'};color:#fff;font-family:"Plus Jakarta Sans",sans-serif;font-size:11px;font-weight:700;padding:3px 9px;border-radius:9999px;margin-bottom:5px;white-space:nowrap;box-shadow:0 4px 10px rgba(17,28,36,0.22);`;
    wrap.appendChild(badge);
  }

  const dot = document.createElement('div');
  const isFlagged = post.state === 'flagged';
  const dotColor = isLimit
    ? isOverride
      ? '#631B08'
      : '#E2480C'
    : isFlagged
      ? '#E2480C'
      : '#111C24';

  dot.style.cssText = isLimit
    ? `width:14px;height:14px;border-radius:9999px;background:${dotColor};border:2.5px solid #fff;box-shadow:0 0 0 2px ${dotColor};`
    : isFlagged
      ? 'width:10px;height:10px;border-radius:9999px;background:#E2480C;border:2px solid #fff;'
      : 'width:11px;height:11px;border-radius:9999px;background:#fff;border:3px solid #111C24;';
  wrap.appendChild(dot);

  const label = document.createElement('div');
  label.textContent = post.seq === 1 ? `${post.name} (basecamp)` : post.name;
  label.style.cssText =
    'margin-top:4px;font-family:"Plus Jakarta Sans",sans-serif;font-size:11.5px;font-weight:600;color:#111C24;background:rgba(255,255,255,0.88);padding:1px 6px;border-radius:6px;white-space:nowrap;';
  wrap.appendChild(label);

  return wrap;
}

function createCraterMarkerElement(volcanoName: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;align-items:center;gap:6px;';
  const dot = document.createElement('div');
  dot.style.cssText =
    'width:12px;height:12px;border-radius:9999px;background:#631B08;border:2.5px solid #fff;box-shadow:0 0 0 2px #E2480C;';
  const label = document.createElement('span');
  label.textContent = `Kawah ${volcanoName}`;
  label.style.cssText =
    'font-family:"Plus Jakarta Sans",sans-serif;font-size:11.5px;font-weight:700;color:#631B08;background:rgba(255,255,255,0.9);padding:1px 6px;border-radius:6px;white-space:nowrap;';
  wrap.appendChild(dot);
  wrap.appendChild(label);
  return wrap;
}

export function RouteMap({
  posts,
  limitPostId,
  craterLat,
  craterLon,
  volcanoName,
  isOverride = false,
  showGaRek = false,
  showKrb = false,
}: {
  posts: MapPost[];
  limitPostId: string | null;
  craterLat: number;
  craterLon: number;
  volcanoName: string;
  isOverride?: boolean;
  showGaRek?: boolean;
  showKrb?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!ref.current || posts.length === 0) return;

    const map = new maplibregl.Map({
      container: ref.current,
      style: 'https://tiles.openfreemap.org/styles/positron',
      center: [posts[Math.min(1, posts.length - 1)].lon, posts[Math.min(1, posts.length - 1)].lat],
      zoom: 12,
    });

    map.on('load', () => {
      const addWms = (id: string, layer: string, visible: boolean) => {
        map.addSource(id, {
          type: 'raster',
          tiles: [
            `${window.location.origin}/api/tiles/wms?service=WMS&request=GetMap&version=1.1.1&tiled=true&layers=${encodeURIComponent(
              layer
            )}&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&styles=&transparent=true`,
          ],
          tileSize: 256,
        });
        map.addLayer({
          id: `${id}-layer`,
          type: 'raster',
          source: id,
          paint: {
            'raster-opacity': 0.72,
            'raster-hue-rotate': -18,
            'raster-saturation': 0.45,
            'raster-contrast': 0.15,
          },
          layout: { visibility: visible ? 'visible' : 'none' },
        });
      };

      addWms('wms-garek', 'pmbgi:ga_rek', showGaRek);
      addWms('wms-krb', 'pmbgi:KRB_GA_2023_KSP', showKrb);

      const limitIdx = posts.findIndex((p) => p.id === limitPostId);
      const splitIdx = limitIdx >= 0 ? limitIdx : 0;

      const permittedCoords = posts.slice(0, splitIdx + 1).map((p) => [p.lon, p.lat]);
      const beyondCoords = [...posts.slice(splitIdx).map((p) => [p.lon, p.lat]), [craterLon, craterLat]];

      if (permittedCoords.length >= 2) {
        map.addSource('route-ok', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: permittedCoords } },
        });
        map.addLayer({
          id: 'route-ok-line',
          type: 'line',
          source: 'route-ok',
          paint: { 'line-color': '#111C24', 'line-width': 3.5 },
        });
      }

      if (beyondCoords.length >= 2) {
        map.addSource('route-beyond', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: beyondCoords } },
        });
        map.addLayer({
          id: 'route-beyond-line',
          type: 'line',
          source: 'route-beyond',
          paint: { 'line-color': '#E2480C', 'line-width': 2.5, 'line-dasharray': [4, 4] },
        });
      }

      new maplibregl.Marker({ element: createCraterMarkerElement(volcanoName), anchor: 'left' })
        .setLngLat([craterLon, craterLat])
        .addTo(map);

      for (const p of posts) {
        const isLimit = p.id === limitPostId;
        new maplibregl.Marker({
          element: createPostMarkerElement(p, isLimit, isOverride),
          anchor: 'center',
        })
          .setLngLat([p.lon, p.lat])
          .setPopup(new maplibregl.Popup().setHTML(`<strong>${p.name}</strong><br/>${p.permitted ? 'Termasuk izin' : 'Tidak termasuk izin'}`))
          .addTo(map);
      }

      const bounds = new maplibregl.LngLatBounds([craterLon, craterLat], [craterLon, craterLat]);
      for (const p of posts) bounds.extend([p.lon, p.lat]);
      map.fitBounds(bounds, { padding: { top: 56, bottom: 56, left: 72, right: 72 }, maxZoom: 12.2, duration: 0 });
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    mapRef.current = map;
    return () => map.remove();
  }, [posts, limitPostId, craterLat, craterLon, volcanoName, isOverride]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer('wms-garek-layer')) map.setLayoutProperty('wms-garek-layer', 'visibility', showGaRek ? 'visible' : 'none');
    if (map.getLayer('wms-krb-layer')) map.setLayoutProperty('wms-krb-layer', 'visibility', showKrb ? 'visible' : 'none');
  }, [showGaRek, showKrb]);

  return <div ref={ref} style={{ width: '100%', height: 320, borderRadius: 16, overflow: 'hidden' }} />;
}
