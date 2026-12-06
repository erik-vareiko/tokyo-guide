import './style.css';
import placesJson from './data/places.json';
import { CATS, CLOSED, DAYS, DISHES, PAY_LABEL, PLAN, POI, POI_ORDER, PRICE_CHIPS, PRICE_LABEL, RATE, SPLIT, TRIP_DAYS, TRIP_START, TYPES } from './content';
import { status, tokyoNow } from './hours';
import { PHRASES, PICKS, type Phrase } from './phrases';
import { forgetHome, loadHome, takeInvite } from './home';
import { analyticsAvailable, debounced, initAnalytics, isOptedOut, setOptOut, setProps, track, whenReady } from './analytics';
import { TripMap } from './map';
import type { Cat, Dish, Home, LatLng, Place, PoiKind, PoiRow } from './types';
import { $, copy, dist, esc, gmapsDir, gmapsSearch, km, plural, store, toast, walkMin, yen } from './util';

const places = placesJson as Place[];
const byName = new Map(places.map((p) => [p.name, p]));
const planIds = PLAN.map((d) => d[2].map((n) => byName.get(n)).filter((p): p is Place => !!p).map((p) => p.id));
const typeOf = (p: Place) => TYPES[p.type] ?? p.type;

let home: Home | null = null;
const favs = new Set<number>(store.get<number[]>('tg-fav', []));
const F = { cats: new Set<Cat>(), q: '', fav: false, open: false, dishes: new Set<Dish>(), price: 0, noCash: false };
let sel: number | null = null;
let route: number | null = null;

// ---------- trip day ----------
const today = new Date();
today.setHours(0, 0, 0, 0);
const dayIdx = Math.round((today.getTime() - TRIP_START.getTime()) / 864e5);
const inTrip = dayIdx >= 0 && dayIdx < TRIP_DAYS;
const daysLeft = () => Math.min(TRIP_DAYS, Math.max(1, TRIP_DAYS - Math.max(0, dayIdx)));

// ---------- map ----------
let locating = false;
const sheet = $('sheet');
const sheetBody = $('sheet-body');
const sheetPx = () => (sheet.classList.contains('on') && innerWidth < 900 ? sheet.offsetHeight : 0);

const tm = new TripMap($('map'), places, {
  place: (id) => openPlace(id, false, 'map'),
  poi: (kind, row) => openPoi(kind, row, false, 'map'),
  empty: () => closeSheet(),
  located: (pos, denied) => {
    $('f-me').classList.remove('wait');
    $('f-me').classList.toggle('on', !!pos);
    if (!pos && denied) toast('Нет доступа к геопозиции — разрешите его в настройках браузера');
    if (locating) { track('locate', { ok: !!pos, denied: !!denied }); locating = false; }
    setProps({ gps: !!pos });
    if (pos) renderList();
  },
});

// ---------- views ----------
type View = 'map' | 'places' | 'plan' | 'phrases' | 'budget' | 'info';
function go(v: View): void {
  document.querySelectorAll<HTMLElement>('.view').forEach((s) => s.classList.toggle('on', s.id === `v-${v}`));
  document.querySelectorAll<HTMLElement>('.tabs [data-v]').forEach((b) => {
    if (b.dataset.v === v) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (v === 'map') requestAnimationFrame(() => tm.map.resize());
  if (v === 'places') renderList();
}
document.querySelector('.tabs')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]');
  if (b) { go(b.dataset.v as View); track('view', { v: b.dataset.v }); }
});

// ---------- filters ----------
let now = tokyoNow();
const match = (p: Place) =>
  (F.dishes.size ? !!p.dishes?.some((d) => F.dishes.has(d)) : !F.cats.size || F.cats.has(p.cat)) &&
  (!F.price || (!!p.pl && p.pl <= F.price)) &&
  (!F.noCash || (!!p.pay && p.pay !== 'cash')) &&
  (!F.open || status(p, now)?.open === true) &&
  (!F.fav || favs.has(p.id)) &&
  (!F.q || F.q.split(/\s+/).every((w) => `${p.name} ${p.jp} ${p.area} ${p.desc} ${typeOf(p)} ${CATS[p.cat].label}`.toLowerCase().includes(w)));

function catChips(): string {
  return (Object.keys(CATS) as Cat[])
    .map((c) => `<button class="chip" data-cat="${c}" aria-pressed="${F.cats.has(c)}" style="--c:${CATS[c].color}"><i></i>${esc(CATS[c].label)}</button>`)
    .join('');
}
// Only dishes that some place actually serves, in the DISHES order.
const usedDishes = (Object.keys(DISHES) as Dish[]).filter((d) => places.some((p) => p.dishes?.includes(d)));
type ChipFn = (attr: string, on: boolean, label: string) => string;
const dishChips = (chip: ChipFn) => usedDishes.map((d) => chip(`data-dish="${d}"`, F.dishes.has(d), DISHES[d])).join('');
const priceChips = (chip: ChipFn) => PRICE_CHIPS.map(([v, l]) => chip(`data-price="${v}"`, F.price === v, l)).join('');
function subChips(): string {
  const chip = (attr: string, on: boolean, label: string) => `<button class="chip" ${attr} aria-pressed="${on}">${esc(label)}</button>`;
  return dishChips(chip) + '<span class="sep"></span>' + priceChips(chip) +
    chip('data-nocash', F.noCash, 'Можно без наличных');
}
function syncFilters(): void {
  const fav = `<button class="chip" data-fav aria-pressed="${F.fav}">★ Мои${favs.size ? ' ' + favs.size : ''}</button>`;
  const open = `<button class="chip" data-open aria-pressed="${F.open}">Открыто сейчас</button>`;
  $('lchips').innerHTML = fav + open + catChips();
  const showSub = F.cats.has('food') || F.dishes.size > 0;
  $('lsub').hidden = !showSub;
  if (showSub) $('lsub').innerHTML = subChips();
  const n = F.cats.size + F.dishes.size + +F.fav + +F.open + +!!F.price + +F.noCash;
  $('fcount').hidden = !n;
  $('fcount').textContent = String(n);
  $('f-filter').classList.toggle('on', n > 0);
  const filtered = n || F.q;
  tm.setVisible(filtered ? places.filter(match).map((p) => p.id) : null);
  renderList();
  if (filtersOpen) renderFilterSheet();
}
// Map filters live in a bottom sheet: chips wrap instead of scrolling sideways over the map.
let filtersOpen = false;
function renderFilterSheet(): void {
  const keep = sheet.scrollTop;
  const count = places.filter(match).length;
  const chip = (attr: string, on: boolean, label: string) => `<button class="chip" ${attr} aria-pressed="${on}">${esc(label)}</button>`;
  const food = F.cats.has('food') || F.dishes.size > 0;
  sheetBody.innerHTML = `<div class="fsheet">
    <div class="sk"><span>Фильтры · ${count} ${plural(count, 'место', 'места', 'мест')}</span><button class="x" aria-label="Закрыть">×</button></div>
    <h4>Показать</h4><div class="chips">${chip('data-open', F.open, 'Открыто сейчас')}${chip('data-fav', F.fav, `★ Мои${favs.size ? ' ' + favs.size : ''}`)}</div>
    <h4>Категории</h4><div class="chips">${catChips()}</div>
    ${food ? `<h4>Блюда</h4><div class="chips">${dishChips(chip)}</div>
    <h4>Цена на человека и оплата</h4><div class="chips">${priceChips(chip)}${chip('data-nocash', F.noCash, 'Можно без наличных')}</div>`
    : '<p class="muted">Выберите «Еда», чтобы появились фильтры по блюдам, цене и оплате.</p>'}
    <div class="foot"><button class="btn" data-freset>Сбросить</button><button class="btn light" data-fdone>Показать ${count}</button></div></div>`;
  sheet.scrollTop = keep;
}
function openFilters(): void {
  openSheet('', true);
  filtersOpen = true;
  renderFilterSheet();
}
$('f-filter').addEventListener('click', () => { openFilters(); track('filter_open'); });
function onChip(e: Event): void {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.chip');
  if (!b) return;
  if (b.dataset.cat) {
    const c = b.dataset.cat as Cat;
    if (F.cats.has(c)) F.cats.delete(c); else F.cats.add(c);
  } else if ('fav' in b.dataset) F.fav = !F.fav;
  else if ('open' in b.dataset) F.open = !F.open;
  else if (b.dataset.dish) {
    const d = b.dataset.dish as Dish;
    if (F.dishes.has(d)) F.dishes.delete(d); else F.dishes.add(d);
  } else if (b.dataset.price) F.price = F.price === +b.dataset.price ? 0 : +b.dataset.price;
  else if ('nocash' in b.dataset) F.noCash = !F.noCash;
  if (!F.cats.has('food') && !F.dishes.size) { F.price = 0; F.noCash = false; }
  const d = b.dataset;
  const [kind, value] = d.cat ? ['cat', d.cat] : d.dish ? ['dish', d.dish] : d.price ? ['price', d.price] : ['fav' in d ? 'fav' : 'open' in d ? 'open' : 'nocash', ''];
  track('filter_change', { kind, value, on: b.getAttribute('aria-pressed') !== 'true', where: b.closest('.fsheet') ? 'map' : 'list' });
  syncFilters();
}
$('lchips').addEventListener('click', onChip);
$('lsub').addEventListener('click', onChip);

const filterState = () => ({ count: places.filter(match).length, cats: [...F.cats], dishes: [...F.dishes], price: F.price, open: F.open, fav: F.fav, no_cash: F.noCash });

// ---------- sheet ----------
function openSheet(html: string, full = false): void {
  filtersOpen = false;
  sheetBody.innerHTML = html;
  sheet.classList.toggle('full', full);
  sheet.scrollTop = 0;
  sheet.classList.add('on');
}
function closeSheet(): void {
  filtersOpen = false;
  sheet.classList.remove('on', 'full');
  if (sel !== null) {
    sel = null;
    tm.select(null, false);
  }
  tm.clearPoiSel();
}
sheet.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('.x')) closeSheet();
  else if (t.closest('[data-more]')) { sheet.classList.add('full'); if (sel !== null) track('place_more', pinfo(sel)); }
});
$('grab').addEventListener('click', () => sheet.classList.toggle('full'));
let touchY: number | null = null;
sheet.addEventListener('touchstart', (e) => { touchY = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
sheet.addEventListener('touchend', (e) => {
  if (touchY === null) return;
  const dy = e.changedTouches[0].clientY - touchY;
  touchY = null;
  if (dy < -40) sheet.classList.add('full');
  else if (dy > 60) {
    if (sheet.classList.contains('full')) sheet.classList.remove('full');
    else closeSheet();
  }
}, { passive: true });

// ---------- distance origin ----------
function origin(): { pos: LatLng; label: string } | null {
  if (tm.me) return { pos: tm.me, label: 'от вас' };
  if (home) return { pos: home, label: 'от дома' };
  return null;
}
const distTxt = (p: LatLng) => {
  const o = origin();
  return o ? `<span class="ph-mask">${dist(km(o.pos, p))} ${o.label}</span>` : '';
};

// ---------- open status ----------
function stHTML(p: Place): string {
  const st = status(p, now);
  return st ? `<span class="st${st.soon ? ' soon' : st.open ? ' open' : ''}">${esc(st.text)}</span>` : '';
}
const stDD = (p: Place) => (status(p, now) ? `<dt>Сейчас</dt><dd>${stHTML(p)}</dd>` : '');
const tagsHTML = (p: Place) => (p.dishes?.length || p.pl ? `<div class="tags">${(p.dishes ?? []).map((d) => `<span>${DISHES[d]}</span>`).join('')}${p.pl ? `<span>${PRICE_LABEL[p.pl]}</span>` : ''}</div>` : '');
// Re-evaluate "open now" every minute.
setInterval(() => {
  now = tokyoNow();
  if (F.open) syncFilters();
  else if ($('v-places').classList.contains('on')) renderList();
}, 60_000);

// ---------- place sheet ----------
const favBtn = (id: number) => `<button class="star" data-favid="${id}" aria-pressed="${favs.has(id)}" aria-label="В мои места">${favs.has(id) ? '★' : '☆'}</button>`;

const pinfo = (id: number) => ({ id, name: places[id].name, cat: places[id].cat });
function openPlace(id: number, fly: boolean, from: string): void {
  sel = id;
  track('place_open', { ...pinfo(id), from });
  const p = places[id];
  const d = distTxt(p);
  openSheet(`
    <div class="sk"><span class="dot" style="--c:${CATS[p.cat].color}"></span><span>${esc(typeOf(p))} · ${esc(p.area)}${d ? ' · ' + d : ''}</span><button class="x" aria-label="Закрыть">×</button></div>
    <h3>${esc(p.name)}</h3>${p.jp ? `<div class="jp">${esc(p.jp)}</div>` : ''}
    <dl class="facts">${stDD(p)}${p.price ? `<dt>Цена</dt><dd>${esc(p.price)}</dd>` : ''}${p.hours ? `<dt>Часы</dt><dd>${esc(p.hours)}</dd>` : ''}${p.dates ? `<dt>Даты</dt><dd>${esc(p.dates)}</dd>` : ''}${p.pay ? `<dt>Оплата</dt><dd>${PAY_LABEL[p.pay]}</dd>` : ''}</dl>
    ${tagsHTML(p)}<p class="desc clamp">${esc(p.desc)}</p>
    <button class="mbtn" data-more>Подробнее</button>
    <div class="acts"><a class="btn primary grow" data-act="route" data-pid="${id}" href="${gmapsDir(`${p.name}, ${p.addr}`)}" target="_blank" rel="noopener">Маршрут</a><a class="btn grow" data-act="gmaps" data-pid="${id}" href="${gmapsSearch(p.name, p.addr)}" target="_blank" rel="noopener">Google Maps</a>${favBtn(id)}</div>
    <div class="more">${p.tip ? `<p class="tip">${esc(p.tip)}</p>` : ''}<div class="addr"><span>${esc(p.addr)}</span><button class="btn sm" data-copy="${esc(p.addr)}" data-act="copy" data-pid="${id}">Копировать</button></div>${p.url ? `<a class="btn sm" data-act="site" data-pid="${id}" href="${esc(p.url)}" target="_blank" rel="noopener">Официальный сайт</a>` : ''}</div>`);
  tm.select(id, fly, sheetPx());
}

function poiTitle(kind: PoiKind, row: PoiRow): string {
  return row[2] || POI[kind].one;
}
function poiFacts(kind: PoiKind, row: PoiRow): string {
  const f: string[] = [];
  if (kind === 'toilets') {
    const flags = row[3] ?? '';
    if (flags.includes('w')) f.push('доступен на коляске');
    if (flags.includes('f')) f.push('платный');
    if (flags.includes('c')) f.push('для посетителей');
    if (row[4]) f.push(`часы: ${row[4]}`);
  }
  if (kind === 'bins') f.push(row[3] === 'r' ? 'бутылки и банки' : 'урна');
  if (kind === 'smoking' && row[3]) f.push(`в заведении (${row[3]})`);
  if (kind === 'exchange') {
    if (row[3]) f.push(`часы: ${row[3]}`);
    if (row[4]) f.push(row[4]);
  }
  return f.join(' · ');
}
function openPoi(kind: PoiKind, row: PoiRow, fly: boolean, from: string): void {
  track('poi_open', { kind, from });
  sel = null;
  tm.select(null, false);
  const p = { lng: row[0], lat: row[1] };
  const d = distTxt(p);
  const k = tm.me ? km(tm.me, p) : null;
  const facts = poiFacts(kind, row);
  openSheet(`
    <div class="sk"><span class="dot" style="--c:${POI[kind].color}"></span><span>${esc(POI[kind].one)}${d ? ' · ' + d : ''}${k !== null ? ` · ~${walkMin(k)} мин пешком` : ''}</span><button class="x" aria-label="Закрыть">×</button></div>
    <h3>${esc(poiTitle(kind, row))}</h3>
    ${facts ? `<p class="desc">${esc(facts)}</p>` : ''}
    <p class="desc" style="color:var(--mute)">${esc(POI[kind].note)}</p>
    <div class="acts"><a class="btn primary grow" data-act="poi_route" data-kind="${kind}" href="${gmapsDir(`${p.lat},${p.lng}`, 'walking')}" target="_blank" rel="noopener">Маршрут пешком</a></div>`);
  if (fly) void tm.focusPoi(kind, row, sheetPx());
}

// ---------- nearby ----------
async function openNearby(): Promise<void> {
  const o = tm.origin();
  track('nearby_open', { gps: o.gps });
  openSheet(`<div class="sk"><span>${o.gps ? 'Рядом с вами' : 'Рядом с центром карты — включите геопозицию для точности'}</span><button class="x" aria-label="Закрыть">×</button></div>
    <div class="near-grid">${POI_ORDER.map((k) => `<button data-near="${k}"><b><span class="dot" style="--c:${POI[k].color}"></span>${POI[k].one}</b><span id="nd-${k}">ищу…</span></button>`).join('')}</div>`);
  for (const k of POI_ORDER) {
    try {
      const [n] = await tm.nearest(k, o.pos, 1);
      const el = document.getElementById(`nd-${k}`);
      if (el) el.textContent = n ? `${dist(n.d)} · ~${walkMin(n.d)} мин` : 'нет данных';
    } catch {
      const el = document.getElementById(`nd-${k}`);
      if (el) el.textContent = 'не загрузилось';
    }
  }
}
async function openNearList(kind: PoiKind): Promise<void> {
  const o = tm.origin();
  track('nearby_kind', { kind, gps: o.gps });
  const list = await tm.nearest(kind, o.pos, 6);
  await tm.togglePoi(kind, true);
  syncLayerFab();
  openSheet(`<div class="sk"><span class="dot" style="--c:${POI[kind].color}"></span><span>${POI[kind].label}: ближайшие ${o.gps ? 'к вам' : 'к центру карты'}</span><button class="x" aria-label="Закрыть">×</button></div>
    <div class="nlist">${list.map((n, i) => `<button data-nk="${kind}" data-ni="${i}"><span>${esc(poiTitle(kind, n.row))}<small>${esc(poiFacts(kind, n.row) || POI[kind].one)}</small></span><em>${dist(n.d)} · ${walkMin(n.d)} мин</em></button>`).join('')}</div>
    <p class="muted">${esc(POI[kind].note)}</p>`);
  nearCache = list.map((n) => n.row);
}
let nearCache: PoiRow[] = [];
sheetBody.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('.fsheet')) {
    if (t.closest('[data-fdone]')) {
      track('filter_apply', filterState());
      closeSheet();
      // Frame the results, ignoring far-away day trips unless they are all that is left.
      const r = places.filter(match);
      const city = r.filter((p) => km({ lat: 35.69, lng: 139.75 }, p) < 25);
      if (r.length < places.length) tm.fitTo(city.length ? city : r);
    }
    else if (t.closest('[data-freset]')) {
      F.cats.clear(); F.dishes.clear(); F.fav = false; F.open = false; F.price = 0; F.noCash = false;
      track('filter_reset');
      syncFilters();
    } else onChip(e);
    return;
  }
  const n = t.closest<HTMLElement>('[data-near]');
  if (n) { void openNearList(n.dataset.near as PoiKind); return; }
  const ni = t.closest<HTMLElement>('[data-ni]');
  if (ni) { const kind = ni.dataset.nk as PoiKind; openPoi(kind, nearCache[+ni.dataset.ni!], true, 'nearby'); return; }
  const lt = t.closest<HTMLInputElement>('[data-layer]');
  if (lt) { track('layer_toggle', { kind: lt.dataset.layer, on: lt.checked }); void tm.togglePoi(lt.dataset.layer as PoiKind, lt.checked).then(syncLayerFab); }
});
$('f-near').addEventListener('click', () => void openNearby());

// ---------- layers ----------
function syncLayerFab(): void {
  $('f-layers').classList.toggle('on', POI_ORDER.some((k) => tm.isPoiOn(k)));
}
$('f-layers').addEventListener('click', () => {
  track('layers_open');
  openSheet(`<div class="sk"><span>Слои карты</span><button class="x" aria-label="Закрыть">×</button></div>
    ${POI_ORDER.map((k) => `<label class="switch"><span class="dot" style="--c:${POI[k].color}"></span><span>${POI[k].label}<small>${esc(POI[k].note)}</small></span><input type="checkbox" data-layer="${k}" ${tm.isPoiOn(k) ? 'checked' : ''}></label>`).join('')}
    <p class="muted">Значки появляются при приближении. Данные OpenStreetMap — неполные, но точек тысячи.</p>`, true);
});

// ---------- me / home ----------
$('f-me').addEventListener('click', () => {
  if (!tm.me) $('f-me').classList.add('wait');
  locating = true;
  tm.locate();
});
$('f-home').addEventListener('click', () => { if (home) { tm.flyTo(home, 0, 15); track('home_fly'); } });

// ---------- shared clicks: favourite, copy ----------
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const f = t.closest<HTMLElement>('[data-favid]');
  if (f) {
    const id = +f.dataset.favid!;
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    track('place_fav', { ...pinfo(id), on: favs.has(id) });
    setProps({ favs: favs.size });
    store.set('tg-fav', [...favs]);
    document.querySelectorAll<HTMLElement>(`[data-favid="${id}"]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(favs.has(id)));
      b.textContent = favs.has(id) ? '★' : '☆';
    });
    syncFilters();
    return;
  }
  const a = t.closest<HTMLElement>('[data-act]');
  if (a) track('place_action', { action: a.dataset.act, ...(a.dataset.pid ? pinfo(+a.dataset.pid) : { kind: a.dataset.kind }), view: document.querySelector('.view.on')?.id });
  const c = t.closest<HTMLElement>('[data-copy]');
  if (c) void copy(c.dataset.copy!);
  const tel = t.closest<HTMLAnchorElement>('a[href^="tel:"]');
  if (tel) track('tel_click', { n: tel.getAttribute('href') });
});

// ---------- places list ----------
const open = new Set<number>();
function showOnMap(id: number, from: string): void {
  if (route !== null) endRoute();
  go('map');
  requestAnimationFrame(() => openPlace(id, true, from));
}
function rowHTML(p: Place): string {
  const x = open.has(p.id);
  const d = distTxt(p);
  return `<article class="pc"><button class="pc-main" data-x="${p.id}" aria-expanded="${x}"><span class="dot" style="--c:${CATS[p.cat].color}"></span><span class="pc-t">${esc(p.name)}</span><span class="pc-k ph-mask">${d ? dist(km(origin()!.pos, p)) : ''}</span><span class="pc-d">${esc(typeOf(p))} · ${esc(p.area)}${p.price ? ' · ' + esc(p.price) : ''}</span>${p.oh ? `<span class="pc-s">${stHTML(p)}</span>` : ''}</button>
    <div class="pc-more"${x ? '' : ' hidden'}>${tagsHTML(p)}<p class="desc">${esc(p.desc)}</p><dl class="facts" style="margin-top:0">${p.hours ? `<dt>Часы</dt><dd>${esc(p.hours)}</dd>` : ''}${p.dates ? `<dt>Даты</dt><dd>${esc(p.dates)}</dd>` : ''}${p.pay ? `<dt>Оплата</dt><dd>${PAY_LABEL[p.pay]}</dd>` : ''}</dl>${p.tip ? `<p class="tip">${esc(p.tip)}</p>` : ''}
    <div class="acts"><button class="btn sm light" data-show="${p.id}">На карте</button><a class="btn sm" data-act="route" data-pid="${p.id}" href="${gmapsDir(`${p.name}, ${p.addr}`)}" target="_blank" rel="noopener">Маршрут</a><a class="btn sm" data-act="gmaps" data-pid="${p.id}" href="${gmapsSearch(p.name, p.addr)}" target="_blank" rel="noopener">Google Maps</a>${favBtn(p.id)}</div></div></article>`;
}
let sortTouched = false;
function renderSortOptions(): void {
  const s = $<HTMLSelectElement>('sort');
  const cur = sortTouched ? s.value : '';
  const opts: [string, string][] = [];
  if (tm.me) opts.push(['me', 'Ближе ко мне']);
  if (home) opts.push(['home', 'Ближе к дому']);
  opts.push(['cat', 'По типу'], ['name', 'По названию']);
  s.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  s.value = opts.some(([v]) => v === cur) ? cur : opts[0][0];
}
function renderList(): void {
  renderSortOptions();
  const r = places.filter(match);
  $('count').textContent = `${r.length} ${plural(r.length, 'место', 'места', 'мест')}`;
  const mode = $<HTMLSelectElement>('sort').value;
  const from = mode === 'me' ? tm.me : mode === 'home' ? home : null;
  if (from) r.sort((a, b) => km(from, a) - km(from, b));
  else if (mode === 'cat') { const order = Object.keys(CATS); r.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat) || a.name.localeCompare(b.name)); }
  else r.sort((a, b) => a.name.localeCompare(b.name));
  $('list').innerHTML = r.length ? r.map(rowHTML).join('') : `<div class="empty">${F.fav && !favs.size ? 'Отмечайте места звёздочкой — они соберутся здесь.' : F.open ? 'Сейчас ничего не открыто под эти фильтры. Снимите «Открыто сейчас» или часть фильтров.' : 'Ничего не нашлось. Снимите часть фильтров.'}</div>`;
}
const trackSearch = debounced(() => { if (F.q) track('search', { q: F.q, results: places.filter(match).length }); }, 1200);
$('q').addEventListener('input', (e) => { F.q = (e.target as HTMLInputElement).value.trim().toLowerCase(); syncFilters(); trackSearch(); });
$('sort').addEventListener('change', () => { sortTouched = true; renderList(); track('sort', { mode: $<HTMLSelectElement>('sort').value }); });
$('list').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const x = t.closest<HTMLElement>('[data-x]');
  if (x) {
    const id = +x.dataset.x!;
    if (open.has(id)) open.delete(id); else { open.add(id); track('place_open', { ...pinfo(id), from: 'list' }); }
    x.setAttribute('aria-expanded', String(open.has(id)));
    (x.nextElementSibling as HTMLElement).hidden = !open.has(id);
    return;
  }
  const s = t.closest<HTMLElement>('[data-show]');
  if (s) showOnMap(+s.dataset.show!, 'list');
});

// ---------- plan ----------
let curDay = inTrip ? dayIdx : 0;
function renderPlan(): void {
  $('days').innerHTML = DAYS.map((d, i) => {
    const [w, n] = d.split(' ');
    return `<button class="dp${i === dayIdx ? ' today' : ''}" data-d="${i}" aria-pressed="${i === curDay}"><b>${n}</b><span>${w}</span></button>`;
  }).join('');
  const [title, text, , warn] = PLAN[curDay];
  const ids = planIds[curDay];
  $('day').innerHTML = `<p class="muted" style="margin:0 0 4px">${DAYS[curDay]} декабря${curDay === dayIdx ? ' · сегодня' : ''}</p>
    <h2 style="margin-top:0">${esc(title)}</h2><p class="desc">${esc(text)}</p>
    <button class="btn light wide" data-route="${curDay}">Маршрут дня на карте · ${ids.length}</button>
    <ol class="stops">${ids.map((id, i) => { const p = places[id]; return `<li><span class="n" style="--c:${CATS[p.cat].color}">${i + 1}</span><button class="t" data-show="${id}">${esc(p.name)}<small>${esc(typeOf(p))} · ${esc(p.area)}${p.hours ? ' · ' + esc(p.hours) : ''}</small></button><a class="btn sm" data-act="route" data-pid="${id}" href="${gmapsDir(`${p.name}, ${p.addr}`)}" target="_blank" rel="noopener">Путь</a></li>`; }).join('')}</ol>
    <p class="note">${esc(warn)}</p>`;
}
$('days').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
  if (!b) return;
  curDay = +b.dataset.d!;
  track('plan_day', { day: curDay });
  renderPlan();
  $('v-plan').scrollTop = 0;
});
$('day').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const s = t.closest<HTMLElement>('[data-show]');
  if (s) { showOnMap(+s.dataset.show!, 'plan'); return; }
  const r = t.closest<HTMLElement>('[data-route]');
  if (r) startRoute(+r.dataset.route!);
});
function startRoute(i: number): void {
  track('route_start', { day: i });
  route = i;
  closeSheet();
  go('map');
  const rb = $('routebar');
  rb.innerHTML = `<div><b>${esc(DAYS[i])} · ${esc(PLAN[i][0])}</b><span>Нажмите на номер — откроется карточка</span></div><button class="btn sm" id="rb-x">Все места</button>`;
  rb.hidden = false;
  $('f-filter').hidden = true;
  $('rb-x').addEventListener('click', endRoute);
  requestAnimationFrame(() => tm.showRoute(planIds[i]));
}
function endRoute(): void {
  if (route !== null) track('route_end', { day: route });
  route = null;
  $('routebar').hidden = true;
  $('f-filter').hidden = false;
  tm.showRoute(null);
  closeSheet();
}

// ---------- budget ----------
interface Expense { a: number; n: string; c: string; t: number }
let exp = store.get<Expense[]>('tg-exp', []);
let total = store.get<number>('tg-total', 550);
let bcat = SPLIT[0][0];
$<HTMLInputElement>('btotal').value = String(total);
const maxSplit = Math.max(...SPLIT.map((s) => s[2]));
$('bbars').innerHTML = SPLIT.map(([l, c, v]) => `<div class="brow" style="--c:${CATS[c].color}"><span>${esc(l)}</span><div class="t"><i style="width:${(v / maxSplit) * 100}%"></i></div><b>${yen(v)}</b></div>`).join('');
$('bquick').innerHTML = [500, 1000, 3000, 5000].map((v) => `<button type="button" class="chip" data-add="${v}">+${yen(v)}</button>`).join('');
function renderCats(): void {
  $('bcats').innerHTML = SPLIT.map(([l, c]) => `<button type="button" class="chip" data-bc="${esc(l)}" aria-pressed="${l === bcat}" style="--c:${CATS[c].color}"><i></i>${esc(l)}</button>`).join('');
}
function renderBudget(): void {
  const budget = total * RATE;
  const spent = exp.reduce((s, e) => s + e.a, 0);
  const left = budget - spent;
  $('bfig').innerHTML = `<div><b>${yen(left)}</b>осталось · €${Math.round(left / RATE)}</div><div><b>${yen(Math.max(0, left) / daysLeft())}</b>в день · ${daysLeft()} дн.</div><div><b>${yen(spent)}</b>потрачено</div>`;
  $('bmeter').style.width = `${Math.min(100, (spent / budget) * 100)}%`;
  $('blist').innerHTML = exp.map((e, i) => `<li><span>${esc(e.n || e.c)}<small>${esc(new Date(e.t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }))} · ${esc(e.c)}</small></span><b>${yen(e.a)}</b><button type="button" data-del="${i}" aria-label="Удалить">×</button></li>`).reverse().join('');
}
$('bquick').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-add]');
  if (!b) return;
  const i = $<HTMLInputElement>('bamt');
  i.value = String((+i.value || 0) + +b.dataset.add!);
});
$('bcats').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-bc]');
  if (b) { bcat = b.dataset.bc!; renderCats(); track('budget_cat', { cat: bcat }); }
});
$('bform').addEventListener('submit', (e) => {
  e.preventDefault();
  const amt = $<HTMLInputElement>('bamt');
  const a = +amt.value;
  if (!(a > 0)) { amt.focus(); return; }
  exp.push({ a, n: $<HTMLInputElement>('bnote').value.trim(), c: bcat, t: Date.now() });
  track('budget_add', { cat: bcat, amount: a, n: exp.length });
  store.set('tg-exp', exp);
  amt.value = '';
  $<HTMLInputElement>('bnote').value = '';
  amt.blur();
  renderBudget();
  toast(`Добавлено: ${yen(a)}`);
});
$('blist').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-del]');
  if (!b) return;
  exp.splice(+b.dataset.del!, 1);
  track('budget_delete');
  store.set('tg-exp', exp);
  renderBudget();
});
$('btotal').addEventListener('change', () => {
  const v = +$<HTMLInputElement>('btotal').value;
  if (v > 0) { total = v; store.set('tg-total', v); renderBudget(); track('budget_total', { eur: v }); }
});
let armed = false;
$('bclear').addEventListener('click', (e) => {
  const b = e.currentTarget as HTMLElement;
  if (!armed) {
    armed = true;
    b.textContent = 'Точно?';
    setTimeout(() => { armed = false; b.textContent = 'Очистить траты'; }, 3000);
    return;
  }
  track('budget_clear', { n: exp.length });
  exp = [];
  store.set('tg-exp', exp);
  armed = false;
  b.textContent = 'Очистить траты';
  renderBudget();
});
const cy = $<HTMLInputElement>('cy');
const ce = $<HTMLInputElement>('ce');
const trackConv = debounced((dir: string) => track('converter', { dir }), 1500);
cy.addEventListener('input', () => {
  trackConv('jpy'); ce.value = cy.value === '' ? '' : String(Math.round((+cy.value / RATE) * 100) / 100); });
ce.addEventListener('input', () => {
  trackConv('eur'); cy.value = ce.value === '' ? '' : String(Math.round(+ce.value * RATE)); });
ce.value = String(Math.round((1000 / RATE) * 100) / 100);

// ---------- info ----------
function renderHome(): void {
  $('f-home').hidden = !home;
  tm.setHome(home);
  if (!home) {
    $('homebox').innerHTML = `<div class="card"><b>Дом не задан</b><p class="muted">Откройте личную ссылку-приглашение — появятся дом на карте, маршруты от дома и адрес для такси. Адрес хранится только на этом телефоне.</p></div>`;
    return;
  }
  const s = home.station;
  $('homebox').innerHTML = `${s ? `<div class="sign"><div class="k">${esc(s.k)}</div><div class="r">${esc(s.r)}</div><div class="ln"><span>${esc(s.prev)}</span><span>${esc(s.line)}</span><span>${esc(s.next)}</span></div></div>` : ''}
    <div class="acts"><button class="btn primary grow" id="taxi-open">Адрес для таксиста</button><button class="btn" data-copy="${esc(home.addr)}">Копировать адрес</button></div>
    ${home.routes?.length ? `<h2>Как добраться от дома</h2><ul class="rows">${home.routes.map(([a, b, c]) => `<li><b>${esc(a)}</b>${esc(b)}<div class="m">${esc(c)}</div></li>`).join('')}</ul>` : ''}
    <button class="btn sm" id="home-forget" style="margin-top:14px">Забыть дом на этом телефоне</button>`;
}
$('homebox').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('#taxi-open') && home) track('taxi_show');
  if (t.closest('#taxi-open') && home) showBig(`<p>この住所までお願いします。</p><div class="ja">${esc(home.ja)}</div><p class="ro">${esc(home.addr)}</p>`, true);
  if (t.closest('#home-forget')) { track('home_forget'); forgetHome(); home = null; renderHome(); renderList(); toast('Дом удалён с этого телефона'); }
});
// ---------- show big (taxi, phrases) ----------
function showBig(html: string, priv = false): void {
  $('show').classList.toggle('ph-no-capture', priv);
  $('show-body').innerHTML = html;
  $('show').hidden = false;
}
$('show-close').addEventListener('click', () => { $('show').hidden = true; });

// ---------- phrases ----------
const fill = (s: string, v: string) => s.replace('{x}', v);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const flat: Phrase[] = PHRASES.flatMap(([, list]) => list);
$('phrases').innerHTML = PHRASES.map(([title, list]) => `<h2>${esc(title)}</h2><ul class="ph">${list.map((ph) => {
  const i = flat.indexOf(ph);
  const ex = ph.pick ? PICKS[ph.pick][0] : null;
  return `<li><button data-ph="${i}"><b>${esc(ex ? fill(ph.ru, ex[0]) : ph.ru)}${ph.pick ? ' …' : ''}</b><span>${esc(cap(ex ? fill(ph.ro, ex[2]) : ph.ro))}</span></button></li>`;
}).join('')}</ul>`).join('');
function showPhrase(i: number, pick = 0): void {
  const ph = flat[i];
  track(pick ? 'phrase_pick' : 'phrase_show', { i, ru: ph.ru, pick });
  const opts = ph.pick ? PICKS[ph.pick] : null;
  const v = opts?.[pick];
  showBig(`<div class="roma">${esc(cap(v ? fill(ph.ro, v[2]) : ph.ro))}</div><p class="ru">${esc(v ? fill(ph.ru, v[0]) : ph.ru)}</p>
    ${opts ? `<div class="chips">${opts.map((o, k) => `<button class="chip" data-phi="${i}" data-pk="${k}" aria-pressed="${k === pick}">${esc(o[0])}</button>`).join('')}</div>` : ''}`);
}
$('phrases').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]');
  if (b) showPhrase(+b.dataset.ph!);
});
$('show-body').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pk]');
  if (b) showPhrase(+b.dataset.phi!, +b.dataset.pk!);
});
$('events').innerHTML = places.filter((p) => p.cat === 'event').map((p) => `<li><b>${esc(p.name)}</b><span class="m">${esc(p.dates || 'весь декабрь')} · ${esc(p.hours)}</span><div class="desc" style="margin:4px 0 0">${esc(p.desc)}</div><div class="acts"><button class="btn sm light" data-show="${p.id}">На карте</button></div></li>`).join('');
$('events').addEventListener('click', (e) => {
  const s = (e.target as HTMLElement).closest<HTMLElement>('[data-show]');
  if (s) showOnMap(+s.dataset.show!, 'events');
});
$('closed').innerHTML = CLOSED.map(([d, t]) => `<li><b>${esc(d)}</b><span class="m">${esc(t)}</span></li>`).join('');

// ---------- analytics ----------
const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
initAnalytics({ standalone, trip_day: inTrip ? dayIdx + 1 : null, has_home: !!store.get('tg-home', null), favs: favs.size, expenses: exp.length, w: innerWidth });
document.querySelector('#v-info')!.addEventListener('toggle', (e) => {
  const d = e.target as HTMLDetailsElement;
  if (d.open) track('info_open', { s: d.querySelector('summary')?.textContent });
}, true);
function renderStats(): void {
  const box = $('statsbox');
  box.innerHTML = `<label class="switch"><span>Анонимная статистика<small>Помогает понять, какие функции полезны. Без адреса дома и координат.</small></span><input type="checkbox" id="stats-on" ${isOptedOut() ? '' : 'checked'}></label>`;
}
$('statsbox').addEventListener('change', (e) => setOptOut(!(e.target as HTMLInputElement).checked));
whenReady(renderStats);
if (!analyticsAvailable()) $('statsbox').hidden = true;

// ---------- boot ----------
syncFilters();
renderPlan();
renderCats();
renderBudget();
function applyHome(): void {
  void loadHome().then((h) => {
    home = h;
    setProps({ has_home: !!h });
    renderHome();
    renderList();
  });
}
applyHome();
// The invite link may be opened while the app is already on screen.
addEventListener('hashchange', () => { if (takeInvite()) applyHome(); });
