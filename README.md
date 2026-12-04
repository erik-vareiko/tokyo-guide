# Tokyo guide

Mobile-first trip guide for 4–11 December 2026: a dark OpenStreetMap-based map with live location,
160 curated places, toilets / bins / smoking areas / konbini layers, a day plan, a budget tracker and practical info.

## Develop

```bash
npm install
npm run dev
```

## Private invite link

The home address is **not** in the repository or the built site. Put it in `home.local.json`
(git-ignored), then generate a link to share with friends:

```bash
npm run link -- https://<user>.github.io/tokyo-guide/
```

The data travels in the URL fragment (`#h=…`), which browsers never send to the server.
The app stores it in `localStorage` and removes it from the address bar.

## Update toilets, bins, smoking areas, konbini

```bash
uv run scripts/fetch_poi.py
```

Data © OpenStreetMap contributors, map tiles by OpenFreeMap.
