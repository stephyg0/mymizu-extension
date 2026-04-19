# mymizu Smart Refill Network

Live site: https://mymizu-extension.vercel.app/

This project is a demo/prototype web app for a mymizu refill experience. It combines a consumer-facing refill map with a gamified refill journey and an admin dashboard for red-zone diagnostics, refill station expansion suggestions, and example notification prompts.

The site has two main modes:

- Consumer: discover refill stations, open nearby station details, track daily refills, grow a sprout companion, and share a screenshot of the growth journey.
- Admin: inspect red zones on a map, review suggested locations for new refill stations, preview notification copy, and open detailed zone diagnostics.

## Requirements

Install these before running the project:

- Node.js 18 or newer. The app has also been run with Node.js 25.
- npm, included with Node.js.
- Git, for cloning the repository.
- A modern browser with JavaScript enabled.
- A Google Maps API key for map rendering.
- Optional mymizu API credentials for live refill station data.

The npm packages are declared in `package.json` and installed with `npm install`.

Runtime dependencies:

- `@turf/turf`
- `axios`
- `classnames`
- `dotenv`
- `esbuild`
- `express`
- `google-map-react`
- `intl`
- `lodash.debounce`
- `query-string`
- `react`
- `react-dom`
- `react-intl`
- `use-debounce`

Development dependency:

- `nodemon`

The static pages also load some browser-side assets from CDNs:

- Tailwind CSS CDN on the static HTML pages
- Bootstrap/Bootstrap Icons
- Google Fonts and Material Symbols
- `html2canvas`, loaded only when the growth screenshot share button is clicked

## Run From A Fresh Clone

Clone the repository:

```bash
git clone <repo-url>
cd mymizu-extension
```

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.sample .env
```

Fill in the values you have:

```bash
API_KEY=
USER_TOKEN=
GM_API_KEY=
GA_TAG=
```

At minimum, set `GM_API_KEY` if you want Google Maps to render. Live mymizu data needs `API_KEY` and `USER_TOKEN`; without them, the app can still use fallback Tokyo demo data for many flows.

Build the client and server:

```bash
npm run build
```

Start the server:

```bash
npm start
```

Open:

```text
http://127.0.0.1:3001
```

Admin dashboard:

```text
http://127.0.0.1:3001/admin.html
```

Refill/growth page:

```text
http://127.0.0.1:3001/refill.html
```

## Quick Start

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.sample .env
```

Fill in the values you have:

```bash
API_KEY=
USER_TOKEN=
GM_API_KEY=
GA_TAG=
```

Build the app:

```bash
npm run build
```

Start the server:

```bash
npm start
```

The default start script runs the app on:

```text
http://127.0.0.1:3001
```

Port `3001` is used by default because `3000` is commonly occupied during local demos. You can still override the port manually:

```bash
PORT=3002 npm start
```

## Main Routes

### Consumer Map

```text
/
/index.html
```

The main consumer map is a React app rendered through `src/App.jsx` and served through the Express server. It uses Google Maps and mymizu tap data to show refill stations around Tokyo.

Key features:

- Google Maps refill station view
- Current location button
- Search box backed by Google Places
- Refill station markers
- Station detail modal
- Walking route to nearest refill station
- Consumer/Admin mode switch
- Language switcher for English/Japanese
- Bottom nav with Map, Refill, and Profile
- Temporary red-zone notification autoprompt on map load

### Refill Page

```text
/refill.html
```

The refill page is a static Tailwind page wired by `ui.js`. It tracks a user’s hydration/refill progress in `localStorage` and updates the sprout/growth UI.

Key features:

- Daily hydration card
- `Refill & Feed Sprout` button
- `Reset Refill Progress` button
- Sprout status text
- Growth journey section
- Impact metrics
- Journey roadmap
- Share Your Growth Journey screenshot function
- Temporary red-zone notification autoprompt on page load

The share function captures the `#growth-journey` section with `html2canvas`. If the browser supports native file sharing, it opens the native share sheet. Otherwise it downloads `mymizu-growth-journey.png`.

### Growth Page

```text
/growth.html
```

This page currently redirects to:

```text
/refill.html#growth-journey
```

The real growth experience now lives inside the refill page so the refill action and growth story stay together.

### Profile Page

```text
/profile.html
```

The profile page is a static consumer page wired by `ui.js`. It currently shows placeholder profile messaging plus local refill and hydration totals.

### Admin Dashboard

```text
/admin.html
```

The admin dashboard is a Google Maps based admin view. It is wired by `wireAdminMap()` in `ui.js` and pulls data from `/admin/analytics`.

Admin tabs:

- Red Zones: shows current red-zone clusters and a map overlay for each zone.
- Suggestions: ranks potential new refill station locations based on lower station coverage, lower density, longer walking distance, and nearby cafe partner potential.
- Notifications: previews example red-zone notification messages and includes a `Send Sample` button for each message.

Map controls:

- Reset map
- Focus current zone or selected suggestion
- Zoom in
- Zoom out

### Admin Zone Detail

```text
/zone.html?zone=<zone-id>
```

The zone detail page shows diagnostics for a single red zone.

It includes:

- Zone map
- Refill spot count
- Partner cafe count
- Retention, success, and discovery metrics
- Nudge preview
- Estimated monthly impact
- Primary action recommendation

## Scripts

```bash
npm run build:client
```

Bundles the React client from `src/index.js` into `dist/bundle.js`.

```bash
npm run build:server
```

Bundles the Express server from `server/server.jsx` into `build/server.js`.

```bash
npm run build
```

Builds both the client and server.

```bash
npm run build:prod
```

Builds minified client and server bundles.

```bash
npm start
```

Starts the built server on port `3001` by default.

```bash
npm run restart
```

Rebuilds the client and server, then starts the bundled server with `nodemon`.

## Environment Variables

The main environment variables are:

```text
API_KEY
USER_TOKEN
GM_API_KEY
GA_TAG
```

Aliases also supported:

```text
MYMIZU_USER_TOKEN
GOOGLE_MAPS_API_KEY
```

What they do:

- `API_KEY`: mymizu API key used by server-side API calls.
- `USER_TOKEN`: mymizu user token used to fetch taps and community data.
- `GM_API_KEY`: Google Maps API key used by the consumer and admin maps.
- `GA_TAG`: Google Analytics tag injected into the React app shell.

If live mymizu data is unavailable, many parts of the demo fall back to generated Tokyo sample data so the experience remains usable.

## Project Structure

```text
.
├── admin.html              # Admin red-zone dashboard
├── refill.html             # Refill and growth journey page
├── growth.html             # Redirects to refill.html#growth-journey
├── profile.html            # Consumer profile placeholder page
├── zone.html               # Admin zone detail page
├── ui.js                   # Static page behavior for admin/refill/profile pages
├── styles.css              # Shared global styles for static pages
├── public/
│   ├── index.html          # React app HTML shell
│   ├── styles/             # React app and metric styles
│   └── images/             # Icons, logos, sprout, map assets
├── src/
│   ├── App.jsx             # Main React consumer map app
│   ├── components/         # React map/detail/search components
│   ├── translations/       # English and Japanese copy
│   └── utils/              # Slug, language, date, card transform helpers
├── server/
│   ├── server.jsx          # Express server source
│   ├── config.js           # Environment config loader
│   └── myMizuClient.js     # mymizu API client wrapper
├── dist/
│   └── bundle.js           # Built React client bundle
└── build/
    └── server.js           # Built Express server bundle
```

There is also a `server.mjs` file. It is a standalone Node HTTP server with similar static/API behavior. The normal app path uses `server/server.jsx` and `build/server.js`.

## Data Flow

### Consumer Map Data

The React app requests:

```text
/api/authorize
/get-initial-markers
/get-marker-moving-map?c1=...&c2=...&c3=...&c4=...
/get-refill-spot/:slug
```

The server proxies these to the mymizu API through `server/myMizuClient.js`.

If no markers are returned, the server returns fallback Tokyo refill stations generated from the same fallback analytics used by the admin dashboard.

### Admin Analytics Data

The admin dashboard requests:

```text
/admin/config
/admin/analytics
```

`/admin/config` returns the Google Maps key.

`/admin/analytics` fetches refill taps across Tokyo bounds, deduplicates stations, clusters them by density, and returns red-zone summaries.

The analytics payload includes:

- `fetchedAt`
- `refillAmount`
- `totalStations`
- `cafeLikeStations`
- `activeZones`
- `topZone`
- `taps`
- `clusters`
- `source`

Clusters include:

- `id`
- `name`
- `center`
- `radiusMeters`
- `stationCount`
- `nearbyCafeCount`
- `avgWalkMeters`
- `densityScore`
- `usageScore`
- `impactEstimate`
- `summary`
- `diagnosis`
- `actions`
- `nudgePreview`
- `topStations`

## Red Zones

In this prototype, red zones are generated by clustering refill stations. A zone is considered active when it has one or more stations. The admin view draws each active zone as a red circular overlay.

Red-zone behavior powers:

- Admin zone cards
- Admin map circles
- Admin zone detail page
- Consumer red-zone notifications
- Notification examples
- Suggested refill station locations

## Suggested Refill Locations

The Suggestions admin tab builds candidate refill station suggestions from the analytics clusters.

The ranking looks at:

- Existing station count
- Density score
- Average walking distance
- Nearby cafe count

Areas with fewer stations, lower density, longer walks, and cafe partner potential rank higher.

The suggestion marker is offset slightly from the zone center to represent a candidate install/partner point rather than an existing station.

## Notifications

Notifications are handled in `ui.js`.

The app supports:

- Browser notifications through the Web Notifications API
- Toast fallback when browser notifications are unavailable or not granted
- Red-zone notification copy with a flag emoji
- Admin notification examples
- Admin `Send Sample` buttons
- Temporary automatic red-zone prompts on the consumer map and refill pages

Example notification titles:

```text
🚩 Save money and refill
🚩 Don't forget to refill
🚩 Refill nearby
```

For demo purposes, the map and refill pages currently autoprompt once per browser tab session using:

```text
sessionStorage["mymizu_red_zone_autoprompt_sent"]
```

This prevents repeated prompts during the same demo session.

Other notification storage keys:

```text
localStorage["mymizu_last_zone_notification"]
localStorage["mymizu_notification_permission_asked"]
```

## Local Storage

The consumer refill/growth experience uses browser storage.

Keys:

```text
mymizu_refills
mymizu_daily_hydration
userLanguage
userToken
userTokenSetAt
userTokenExpiresAt
mymizu_last_zone_notification
mymizu_notification_permission_asked
```

`mymizu_daily_hydration` resets by day and stores:

```json
{
  "date": "YYYY-MM-DD",
  "consumed": 0,
  "target": 2000,
  "refills": 0
}
```

## Language Support

The React consumer map uses `react-intl` with translations in:

```text
src/translations/en.json
src/translations/ja.json
```

The static pages use the language switch in `ui.js`, which stores the current language in:

```text
localStorage["userLanguage"]
```

The React map stores its language preference using the constant in `src/constants/index.js`.

## Styling

The project uses a mix of:

- Tailwind via CDN on the static pages
- Shared handcrafted CSS in `styles.css`
- React app styling in `public/styles/main.css`
- Metrics styling in `public/styles/metrics.css`
- Bootstrap icons
- Google Material Symbols

Most static page behavior is page-scoped by:

```html
<body data-page="...">
```

`ui.js` reads `document.body.dataset.page` to decide which page wiring to run.

## Important Files

### `src/App.jsx`

Main React consumer map app.

Responsibilities:

- Token setup
- Locale setup
- Google Maps rendering
- Refill station fetching
- Map movement fetching
- Search and search result handling
- Marker click handling
- Station detail modal
- Current location and nearest station route

### `ui.js`

Static page behavior.

Responsibilities:

- Consumer bottom nav on static pages
- Global Consumer/Admin and language controls
- Refill page hydration/refill logic
- Growth summary rendering
- Growth screenshot sharing
- Profile placeholder values
- Red-zone notifications
- Admin map, suggestions, notification examples, and zone detail wiring

### `server/server.jsx`

Express server source.

Responsibilities:

- Serve the React app shell
- Serve static HTML pages
- Serve built client bundle
- Proxy mymizu API requests
- Generate fallback consumer station data
- Generate admin red-zone analytics
- Serve admin config and analytics routes

### `server/myMizuClient.js`

Small axios wrapper for mymizu API calls.

### `utils/googlemaps.js`

Google Maps helper used by the React map for places search and related map utilities.

## API Endpoints

### App Shell and Static Assets

```text
GET /
GET /index.html
GET /bundle.js
GET /styles.css
GET /ui.js
GET /public/*
```

### Static Pages

```text
GET /admin.html
GET /refill.html
GET /growth.html
GET /profile.html
GET /zone.html
```

### Consumer API

```text
GET /api/authorize
GET /get-initial-markers
GET /get-marker-moving-map?c1=...&c2=...&c3=...&c4=...
GET /get-refill-spot/:slug
GET /community
GET /refill/:language/:slug
```

### Admin API

```text
GET /admin/config
GET /admin/analytics
```

## Demo Notes

This repo currently includes several demo-oriented behaviors:

- `growth.html` redirects to the growth section in `refill.html`.
- The map and refill pages autoprompt a red-zone refill notification once per tab session.
- Admin analytics falls back to generated Tokyo data when live API data is unavailable.
- The refill growth state is local to the browser and not persisted server-side.
- The profile page is a placeholder that reads local refill/hydration totals.
- The admin Suggestions tab creates candidate points from analytics rather than saving them to a backend.

## Resetting Demo State

From the refill page, use:

```text
Reset Refill Progress
```

This resets:

- daily hydration
- daily refill count
- total refill count used by growth metrics

To fully clear browser demo state, clear site data in the browser or remove the local/session storage keys listed above.

## Troubleshooting

### Vercel Says No Entrypoint Found

The deployment entrypoint is:

```text
server.js
```

`server.js` loads the built server bundle:

```text
build/server.js
```

The relevant `package.json` fields are:

```json
{
  "main": "server.js",
  "scripts": {
    "build": "npm run build:client && npm run build:server",
    "start": "node server.js"
  }
}
```

Use these Vercel settings:

```text
Framework Preset: Other
Install Command: npm install
Build Command: npm run build
Output Directory: leave blank
Root Directory: repository root, the folder containing package.json and server.js
```

If Vercel still reports no entrypoint, confirm the deployed Git branch includes both `package.json` and `server.js` at the repository root. Also make sure the Vercel project Root Directory is not pointed at `src`, `public`, `server`, or another subfolder.

### Port Already in Use

If you see:

```text
EADDRINUSE: address already in use 127.0.0.1:3000
```

Run the normal start script:

```bash
npm start
```

It uses port `3001` by default.

You can also choose another port:

```bash
PORT=3002 npm start
```

### Admin Map Does Not Render

Check:

- `GM_API_KEY` is set in `.env`
- the Google Maps JavaScript API is enabled
- the app is served through the Node server, not opened directly as a file

### No Live Stations

Check:

- `API_KEY`
- `USER_TOKEN`
- network access to `https://api.mymizu.co`

If the live API is unavailable, fallback Tokyo data should still appear in most demo flows.

### Browser Notifications Do Not Appear

Check:

- the browser supports the Notifications API
- notification permission is granted for the local site
- the page is served over `localhost`/`127.0.0.1`

Even without browser notification permission, the app should still show toast prompts.

### Screenshot Sharing Does Not Open the Share Sheet

Some desktop browsers do not support sharing files through `navigator.share`. In that case, the app downloads the screenshot PNG instead.

## Development Workflow

For React map changes:

```bash
npm run build:client
npm start
```

For server route changes:

```bash
npm run build:server
npm start
```

For both:

```bash
npm run build
npm start
```

For static page changes in `admin.html`, `refill.html`, `profile.html`, `zone.html`, `styles.css`, or `ui.js`, rebuilding is usually not required because the server serves those files directly. Restarting the server may be enough if the browser cache gets sticky.

## Verification Checklist

After making changes, check:

- `npm run build:client` for React changes
- `npm run build:server` for server changes
- `node --check ui.js` for static page JavaScript changes
- `npm start` and open `http://127.0.0.1:3001`
- `/admin.html` loads the Red Zones, Suggestions, and Notifications tabs
- `/refill.html` can feed/reset the sprout and share the growth screenshot
- `/profile.html` shows the current local totals
