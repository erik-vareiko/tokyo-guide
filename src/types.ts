export type Cat = 'food' | 'shop' | 'anime' | 'bars' | 'karaoke' | 'act' | 'event' | 'trip';

export interface Place {
  id: number;
  cat: Cat;
  name: string;
  jp: string;
  type: string;
  area: string;
  addr: string;
  lat: number;
  lng: number;
  price: string;
  hours: string;
  dates: string;
  url: string;
  desc: string;
  tip: string;
}

/** Private data that only travels inside the invite link fragment, never in the repo. */
export interface Home {
  lat: number;
  lng: number;
  addr: string;
  ja: string;
  station?: { k: string; r: string; line: string; prev: string; next: string };
  routes?: [string, string, string][];
}

export type PoiKind = 'toilets' | 'bins' | 'smoking' | 'konbini';

/** [lng, lat, label, ...extra] as written by scripts/fetch_poi.py */
export type PoiRow = [number, number, string, ...string[]];

export interface LatLng {
  lat: number;
  lng: number;
}
