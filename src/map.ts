import * as maplibregl from 'maplibre-gl';
import type { ExpressionSpecification, GeoJSONSource, MapGeoJSONFeature } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { CATS, POI } from './content';
import type { Home, LatLng, Place, PoiKind, PoiRow } from './types';
import { km } from './util';

// Vite pre-bundles MapLibre away from its worker file, so point at the emitted asset explicitly.
maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
const FONT = ['Noto Sans Regular'];
const BG = '#0b0b0c';
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const POI_KINDS: PoiKind[] = ['konbini', 'bins', 'smoking', 'toilets', 'exchange'];

export interface MapEvents {
  place(id: number): void;
  poi(kind: PoiKind, row: PoiRow): void;
  empty(): void;
  located(pos: LatLng | null, denied: boolean): void;
}

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[] = []): FC => ({ type: 'FeatureCollection', features });
const pt = (lng: number, lat: number, props: Record<string, unknown> = {}): GeoJSON.Feature => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: props,
});

export class TripMap {
  readonly map: maplibregl.Map;
  me: LatLng | null = null;
  private readonly geo: maplibregl.GeolocateControl;
  private readonly poiRows: Partial<Record<PoiKind, PoiRow[]>> = {};
  private readonly poiOn = new Set<PoiKind>();
  private homeMarker: maplibregl.Marker | null = null;
  private ready: Promise<void>;
  private routeIds: number[] | null = null;

  constructor(el: HTMLElement, private readonly places: Place[], private readonly ev: MapEvents) {
    this.map = new maplibregl.Map({
      container: el,
      style: STYLE_URL,
      center: [139.778, 35.699],
      zoom: 11.7,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    this.map.touchZoomRotate.disableRotation();
    this.geo = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
      showAccuracyCircle: true,
      fitBoundsOptions: { maxZoom: 16 },
    });
    this.map.addControl(this.geo, 'bottom-right');
    this.geo.on('geolocate', (e) => {
      this.me = { lat: e.coords.latitude, lng: e.coords.longitude };
      this.ev.located(this.me, false);
    });
    this.geo.on('error', (e) => this.ev.located(null, (e as { code?: number }).code === 1));
    this.ready = new Promise((resolve) => this.map.once('load', () => { this.setup(); resolve(); }));
  }

  /** Ask for the position (first call) or re-centre on it. */
  locate(): void {
    void this.ready.then(() => this.geo.trigger());
  }

  private setup(): void {
    this.restyle();
    this.addIcons();
    const m = this.map;

    m.addSource('places', {
      type: 'geojson',
      data: fc(this.places.filter((p) => p.lat).map((p) => pt(p.lng, p.lat, { id: p.id, cat: p.cat, name: p.name }))),
    });
    const catColor = ['match', ['get', 'cat'], ...Object.entries(CATS).flatMap(([k, v]) => [k, v.color]), '#999'] as unknown as ExpressionSpecification;
    m.addLayer({ id: 'pl-sel', type: 'circle', source: 'places', filter: ['==', ['get', 'id'], -1],
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 9, 16, 15], 'circle-color': 'rgba(255,255,255,0.14)', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    m.addLayer({ id: 'pl', type: 'circle', source: 'places',
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.5, 14, 6, 17, 9], 'circle-color': catColor, 'circle-stroke-color': BG, 'circle-stroke-width': 1.5 } });
    m.addLayer({ id: 'pl-label', type: 'symbol', source: 'places', minzoom: 14.2,
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#e4e4e8', 'text-halo-color': BG, 'text-halo-width': 1.6 } });

    m.addSource('route', { type: 'geojson', data: fc() });
    m.addLayer({ id: 'rt-line', type: 'line', source: 'route', filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': '#f2f2f5', 'line-width': 2, 'line-dasharray': [2, 2], 'line-opacity': 0.7 } });
    m.addLayer({ id: 'rt-num', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-radius': 12, 'circle-color': catColor, 'circle-stroke-color': BG, 'circle-stroke-width': 2 } });
    m.addLayer({ id: 'rt-num-t', type: 'symbol', source: 'route', filter: ['==', ['geometry-type'], 'Point'],
      layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': FONT, 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#0b0b0c' } });

    m.addSource('poi-sel', { type: 'geojson', data: fc() });
    m.addLayer({ id: 'poi-sel', type: 'circle', source: 'poi-sel',
      paint: { 'circle-radius': 17, 'circle-color': 'rgba(255,255,255,0.12)', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });

    m.on('click', (e) => this.onClick(e.point));
    const hoverable = ['pl', 'rt-num', ...POI_KINDS.map((k) => `poi-${k}`)];
    m.on('mousemove', (e) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: hoverable.filter((l) => m.getLayer(l)) });
      m.getCanvas().style.cursor = hit.length ? 'pointer' : '';
    });
  }

  /** Quiet, high-contrast dark base: legible in daylight, nothing competes with our markers. */
  private restyle(): void {
    const m = this.map;
    const set = (id: string, prop: string, v: unknown) => { if (m.getLayer(id)) m.setPaintProperty(id, prop as never, v as never); };
    set('background', 'background-color', BG);
    set('water', 'fill-color', '#122330');
    set('waterway', 'line-color', '#122330');
    set('landuse_residential', 'fill-color', '#111113');
    set('landuse_park', 'fill-color', '#0f1712');
    set('landcover_wood', 'fill-color', '#0f1712');
    set('building', 'fill-color', '#19191c');
    set('building', 'fill-outline-color', '#26262a');
    set('highway_path', 'line-color', '#2a2a2f');
    set('highway_minor', 'line-color', '#2e2e33');
    set('highway_major_inner', 'line-color', '#3b3b42');
    set('highway_major_casing', 'line-color', '#3b3b42');
    set('highway_major_subtle', 'line-color', '#3b3b42');
    set('highway_motorway_inner', 'line-color', '#4a4a52');
    set('highway_motorway_casing', 'line-color', '#4a4a52');
    set('highway_motorway_subtle', 'line-color', '#3b3b42');
    for (const id of ['railway', 'railway_transit', 'railway_minor']) set(id, 'line-color', '#55555f');
    for (const id of ['railway_dashline', 'railway_transit_dashline', 'railway_minor_dashline']) set(id, 'line-color', BG);
    set('highway_name_other', 'text-color', '#82828a');
    set('highway_name_other', 'text-halo-color', BG);
    for (const l of m.getStyle().layers) {
      if (l.id.startsWith('place_')) {
        set(l.id, 'text-color', '#8e8e95');
        set(l.id, 'text-halo-color', BG);
      }
      if (l.id === 'ne2_shaded') m.setLayoutProperty(l.id, 'visibility', 'none');
    }
    // Stations are how Tokyo is navigated: show them clearly.
    const station: maplibregl.FilterSpecification = ['==', ['get', 'class'], 'railway'];
    m.addLayer({ id: 'st-dot', type: 'circle', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 13, filter: station,
      paint: { 'circle-radius': 3, 'circle-color': '#d7d7dc', 'circle-stroke-color': BG, 'circle-stroke-width': 1.5 } });
    m.addLayer({ id: 'st-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 12.5, filter: station,
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 11, 16, 13], 'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-optional': true },
      paint: { 'text-color': '#b9b9c0', 'text-halo-color': BG, 'text-halo-width': 1.5 } });
  }

  private addIcons(): void {
    const draw = (kind: PoiKind, glyph: (c: CanvasRenderingContext2D) => void) => {
      const s = 48;
      const cv = document.createElement('canvas');
      cv.width = cv.height = s;
      const c = cv.getContext('2d')!;
      c.fillStyle = POI[kind].color;
      c.beginPath();
      c.roundRect(4, 4, s - 8, s - 8, 12);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = BG;
      c.stroke();
      c.fillStyle = c.strokeStyle = '#0b0b0c';
      glyph(c);
      this.map.addImage(`ic-${kind}`, c.getImageData(0, 0, s, s), { pixelRatio: 2 });
    };
    const text = (t: string, size: number) => (c: CanvasRenderingContext2D) => {
      c.font = `700 ${size}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(t, 24, 25);
    };
    draw('toilets', text('WC', 17));
    draw('konbini', text('24', 17));
    draw('exchange', text('¥', 22));
    draw('bins', (c) => {
      c.fillRect(15, 15, 18, 3);
      c.fillRect(21, 12, 6, 3);
      c.beginPath();
      c.moveTo(17, 20); c.lineTo(31, 20); c.lineTo(29.5, 35); c.lineTo(18.5, 35); c.closePath();
      c.fill();
    });
    draw('smoking', (c) => {
      c.fillRect(11, 25, 20, 6);
      c.fillRect(33, 25, 4, 6);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(33, 22); c.bezierCurveTo(33, 18, 37, 18, 37, 14);
      c.stroke();
    });
  }

  private onClick(p: maplibregl.Point): void {
    const m = this.map;
    const r = 14;
    const box: [maplibregl.PointLike, maplibregl.PointLike] = [[p.x - r, p.y - r], [p.x + r, p.y + r]];
    const layers = ['rt-num', 'pl', ...POI_KINDS.map((k) => `poi-${k}`)].filter((l) => m.getLayer(l));
    const hits = m.queryRenderedFeatures(box, { layers });
    if (!hits.length) { this.ev.empty(); return; }
    const d = (f: MapGeoJSONFeature) => {
      const [x, y] = (f.geometry as GeoJSON.Point).coordinates;
      const q = m.project([x, y]);
      return Math.hypot(q.x - p.x, q.y - p.y);
    };
    const places = hits.filter((f) => f.layer.id === 'pl');
    if (!this.routeIds && places.length >= 3 && m.getZoom() < 14) {
      m.easeTo({ center: m.unproject(p), zoom: m.getZoom() + 2 });
      return;
    }
    hits.sort((a, b) => d(a) - d(b));
    const f = hits[0];
    const id = f.layer.id;
    if (id === 'pl' || id === 'rt-num') this.ev.place(f.properties.id as number);
    else {
      const kind = id.slice(4) as PoiKind;
      this.ev.poi(kind, JSON.parse(f.properties.row as string) as PoiRow);
    }
  }

  // ---------- places ----------
  setVisible(ids: number[] | null): void {
    void this.ready.then(() => {
      const f: maplibregl.FilterSpecification | null = ids ? ['in', ['get', 'id'], ['literal', ids]] : null;
      this.map.setFilter('pl', f);
      this.map.setFilter('pl-label', f);
    });
  }

  select(id: number | null, fly: boolean, sheetPx = 0): void {
    void this.ready.then(() => {
      this.map.setFilter('pl-sel', ['==', ['get', 'id'], id ?? -1]);
      this.clearPoiSel();
      const p = id === null ? null : this.places[id];
      if (p && fly) this.flyTo(p, sheetPx);
    });
  }

  flyTo(p: LatLng, sheetPx = 0, zoom = 15.5): void {
    this.map.easeTo({ center: [p.lng, p.lat], zoom: Math.max(this.map.getZoom(), zoom), offset: [0, -sheetPx / 2], duration: 700 });
  }

  showRoute(ids: number[] | null, sheetPx = 0): void {
    void this.ready.then(() => {
      this.routeIds = ids;
      const src = this.map.getSource('route') as GeoJSONSource;
      if (!ids) {
        src.setData(fc());
        this.map.setPaintProperty('pl', 'circle-opacity', 1);
        this.map.setPaintProperty('pl', 'circle-stroke-opacity', 1);
        return;
      }
      const ps = ids.map((i) => this.places[i]);
      src.setData(fc([
        { type: 'Feature', geometry: { type: 'LineString', coordinates: ps.map((p) => [p.lng, p.lat]) }, properties: {} },
        ...ps.map((p, i) => pt(p.lng, p.lat, { id: p.id, cat: p.cat, n: i + 1 })),
      ]));
      this.map.setPaintProperty('pl', 'circle-opacity', 0.18);
      this.map.setPaintProperty('pl', 'circle-stroke-opacity', 0.18);
      const b = new maplibregl.LngLatBounds();
      ps.forEach((p) => b.extend([p.lng, p.lat]));
      this.map.fitBounds(b, { padding: { top: 150, bottom: 110 + sheetPx, left: 50, right: 80 }, maxZoom: 16, duration: 700 });
    });
  }

  /** Frame a set of places, leaving room for the bottom controls. */
  fitTo(points: LatLng[]): void {
    if (!points.length) return;
    const b = new maplibregl.LngLatBounds();
    points.forEach((p) => b.extend([p.lng, p.lat]));
    this.map.fitBounds(b, { padding: { top: 60, bottom: 110, left: 40, right: 80 }, maxZoom: 15.5, duration: 700 });
  }

  // ---------- home ----------
  setHome(home: Home | null): void {
    this.homeMarker?.remove();
    this.homeMarker = null;
    if (!home) return;
    const el = document.createElement('div');
    el.className = 'home-pin ph-no-capture';
    el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5V20H4z"/></svg>';
    el.title = 'Дом';
    this.homeMarker = new maplibregl.Marker({ element: el }).setLngLat([home.lng, home.lat]).addTo(this.map);
  }

  // ---------- POI layers ----------
  async rows(kind: PoiKind): Promise<PoiRow[]> {
    if (!this.poiRows[kind]) {
      const res = await fetch(`${import.meta.env.BASE_URL}poi/${kind}.json`);
      if (!res.ok) throw new Error(`poi ${kind}: ${res.status}`);
      this.poiRows[kind] = (await res.json()) as PoiRow[];
    }
    return this.poiRows[kind]!;
  }

  isPoiOn(kind: PoiKind): boolean {
    return this.poiOn.has(kind);
  }

  async togglePoi(kind: PoiKind, on: boolean): Promise<void> {
    await this.ready;
    const m = this.map;
    const id = `poi-${kind}`;
    if (on) this.poiOn.add(kind); else this.poiOn.delete(kind);
    if (!m.getSource(id)) {
      if (!on) return;
      const rows = await this.rows(kind);
      m.addSource(id, { type: 'geojson', data: fc(rows.map((r) => pt(r[0], r[1], { row: JSON.stringify(r) }))) });
      // Smaller kinds above denser ones; all below our places.
      const before = POI_KINDS.slice(POI_KINDS.indexOf(kind) + 1).map((k) => `poi-${k}`).find((l) => m.getLayer(l)) ?? 'pl-sel';
      m.addLayer({ id, type: 'symbol', source: id, minzoom: kind === 'konbini' ? 14 : 12.5,
        layout: { 'icon-image': `ic-${kind}`, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.6, 16, 1], 'icon-allow-overlap': ['step', ['zoom'], false, 15.5, true], 'icon-padding': 1 } }, before);
    }
    m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  }

  async nearest(kind: PoiKind, from: LatLng, n = 5): Promise<{ row: PoiRow; d: number }[]> {
    const rows = await this.rows(kind);
    return rows
      .map((row) => ({ row, d: km(from, { lat: row[1], lng: row[0] }) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n);
  }

  async focusPoi(kind: PoiKind, row: PoiRow, sheetPx = 0): Promise<void> {
    await this.togglePoi(kind, true);
    (this.map.getSource('poi-sel') as GeoJSONSource).setData(fc([pt(row[0], row[1])]));
    this.map.setFilter('pl-sel', ['==', ['get', 'id'], -1]);
    this.flyTo({ lng: row[0], lat: row[1] }, sheetPx, 16.5);
  }

  clearPoiSel(): void {
    (this.map.getSource('poi-sel') as GeoJSONSource | undefined)?.setData(fc());
  }

  /** Where "nearby" is measured from: GPS if known, else the map centre. */
  origin(): { pos: LatLng; gps: boolean } {
    if (this.me) return { pos: this.me, gps: true };
    const c = this.map.getCenter();
    return { pos: { lat: c.lat, lng: c.lng }, gps: false };
  }
}
