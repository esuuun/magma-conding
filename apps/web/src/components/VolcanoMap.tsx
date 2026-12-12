import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { CheckpointAssessment } from '../types';

interface VolcanoMapProps {
  craterLat: number;
  craterLng: number;
  volcanoName: string;
  checkpoints: CheckpointAssessment[];
  illustrativeRadiusKm: number | null;
  isSectoral: boolean;
}

function createCircleGeoJson(lng: number, lat: number, radiusKm: number) {
  const points = 64;
  const coords: [number, number][] = [];
  const kmPerDegLat = 110.574;
  const kmPerDegLng = 111.32 * Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    coords.push([
      lng + (radiusKm * Math.cos(angle)) / kmPerDegLng,
      lat + (radiusKm * Math.sin(angle)) / kmPerDegLat,
    ]);
  }
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [coords] },
      },
    ],
  };
}

export function VolcanoMap({
  craterLat,
  craterLng,
  volcanoName,
  checkpoints,
  illustrativeRadiusKm,
  isSectoral,
}: VolcanoMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const [showGaRek, setShowGaRek] = useState(true);
  const [showKrb, setShowKrb] = useState(true);
  const [showZkgt, setShowZkgt] = useState(false);
  const [showIllustrativeRing, setShowIllustrativeRing] = useState(
    Boolean(illustrativeRadiusKm && !isSectoral)
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors (ODbL)',
          },
        },
        layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }],
      },
      center: [craterLng, craterLat],
      zoom: 12,
    });

    map.on('load', () => {
      const addWms = (id: string, layerName: string, visible: boolean) => {
        map.addSource(id, {
          type: 'raster',
          tiles: [
            `${window.location.origin}/api/wms?service=WMS&request=GetMap&version=1.1.1&tiled=true&layers=${encodeURIComponent(
              layerName
            )}&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&styles=&transparent=true`,
          ],
          tileSize: 256,
        });
        map.addLayer({
          id: `${id}-layer`,
          type: 'raster',
          source: id,
          paint: { 'raster-opacity': 0.55 },
          layout: { visibility: visible ? 'visible' : 'none' },
        });
      };

      addWms('wms-garek', 'pmbgi:ga_rek', showGaRek);
      addWms('wms-krb', 'pmbgi:KRB_GA_2023_KSP', showKrb);
      addWms('wms-zkgt', 'pmbgi:zkgt_indonesia', showZkgt);

      if (checkpoints.length > 0) {
        map.addSource('trail-line', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: checkpoints.map((c) => [c.lng, c.lat]),
            },
          },
        });
        map.addLayer({
          id: 'trail-line-layer',
          type: 'line',
          source: 'trail-line',
          paint: { 'line-color': '#71482c', 'line-width': 4 },
        });
      }

      if (illustrativeRadiusKm && !isSectoral) {
        map.addSource('illustrative-ring', {
          type: 'geojson',
          data: createCircleGeoJson(craterLng, craterLat, illustrativeRadiusKm),
        });
        map.addLayer({
          id: 'illustrative-ring-line',
          type: 'line',
          source: 'illustrative-ring',
          paint: { 'line-color': '#d4561f', 'line-width': 2.5, 'line-dasharray': [4, 3] },
          layout: { visibility: showIllustrativeRing ? 'visible' : 'none' },
        });
      }

      new maplibregl.Marker({ color: '#1d1712' })
        .setLngLat([craterLng, craterLat])
        .setPopup(new maplibregl.Popup().setHTML(`<strong>Kawah ${volcanoName}</strong>`))
        .addTo(map);

      for (const cp of checkpoints) {
        const color = cp.riskTier === 'danger' ? '#b42318' : cp.riskTier === 'caution' ? '#d4561f' : '#3f622c';
        new maplibregl.Marker({ color })
          .setLngLat([cp.lng, cp.lat])
          .setPopup(
            new maplibregl.Popup().setHTML(
              `<strong>Pos ${cp.order}: ${cp.name}</strong><br/>` +
                `KRB Resmi: ${cp.officialLayer.krbLevel ?? '-'} | Longsor: ${cp.officialLayer.groundMovementLevel ?? '-'}<br/>` +
                `Ilustrasi jarak kawah: ${cp.referenceLayer.distanceToCraterKm} km`
            )
          )
          .addTo(map);
      }
    });

    mapRef.current = map;
    return () => map.remove();
  }, [craterLat, craterLng, volcanoName, checkpoints, illustrativeRadiusKm, isSectoral]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer('wms-garek-layer')) map.setLayoutProperty('wms-garek-layer', 'visibility', showGaRek ? 'visible' : 'none');
    if (map.getLayer('wms-krb-layer')) map.setLayoutProperty('wms-krb-layer', 'visibility', showKrb ? 'visible' : 'none');
    if (map.getLayer('wms-zkgt-layer')) map.setLayoutProperty('wms-zkgt-layer', 'visibility', showZkgt ? 'visible' : 'none');
    if (map.getLayer('illustrative-ring-line'))
      map.setLayoutProperty('illustrative-ring-line', 'visibility', showIllustrativeRing ? 'visible' : 'none');
  }, [showGaRek, showKrb, showZkgt, showIllustrativeRing]);

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 8, fontSize: 13 }}>
        <label><input type="checkbox" checked={showGaRek} onChange={(e) => setShowGaRek(e.target.checked)} /> Zona Rekomendasi Resmi (<code>pmbgi:ga_rek</code>)</label>
        <label><input type="checkbox" checked={showKrb} onChange={(e) => setShowKrb(e.target.checked)} /> KRB Gunungapi (<code>pmbgi:KRB_GA_2023_KSP</code>)</label>
        <label><input type="checkbox" checked={showZkgt} onChange={(e) => setShowZkgt(e.target.checked)} /> Kerentanan Longsor (<code>pmbgi:zkgt_indonesia</code>)</label>
        {illustrativeRadiusKm && !isSectoral && (
          <label><input type="checkbox" checked={showIllustrativeRing} onChange={(e) => setShowIllustrativeRing(e.target.checked)} /> Ilustrasi jarak {illustrativeRadiusKm} km (bukan peta resmi)</label>
        )}
      </div>
      <div ref={containerRef} className="map-box" />
    </div>
  );
}
