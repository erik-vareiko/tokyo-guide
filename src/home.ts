import type { Home } from './types';
import { store } from './util';

const KEY = 'tg-home';

/**
 * The home address never ships with the site: it arrives once in the invite link
 * (`#h=<base64url(deflate-raw(json))>`, made by `npm run link`), is kept in this
 * browser's localStorage and is then removed from the address bar.
 */
export async function loadHome(): Promise<Home | null> {
  const m = location.hash.match(/[#&]h=([A-Za-z0-9_-]+)/);
  if (m) {
    try {
      const home = await decode(m[1]);
      store.set(KEY, home);
      history.replaceState(null, '', location.pathname + location.search);
      return home;
    } catch (e) {
      console.warn('Invite link is damaged', e);
    }
  }
  return store.get<Home | null>(KEY, null);
}

export function forgetHome(): void {
  store.del(KEY);
}

async function decode(b64url: string): Promise<Home> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const home = JSON.parse(await new Response(stream).text()) as Home;
  if (typeof home.lat !== 'number' || typeof home.lng !== 'number') throw new Error('bad home payload');
  return home;
}
