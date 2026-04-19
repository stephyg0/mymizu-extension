import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.trim().startsWith("#")) continue;
    const firstEquals = line.indexOf("=");
    if (firstEquals === -1) continue;
    const key = line.slice(0, firstEquals).trim();
    const value = line.slice(firstEquals + 1).trim();
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": MIME_TYPES[".json"] });
  res.end(JSON.stringify(payload));
}

function getRuntimeConfig() {
  return {
    baseUrl: process.env.BASE_URL || "https://api.mymizu.co/api/",
    apiKey: process.env.API_KEY || "",
    userToken: process.env.USER_TOKEN || process.env.MYMIZU_USER_TOKEN || "",
    googleMapsApiKey: process.env.GM_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "",
    uuid: process.env.MYMIZU_UUID || "test-user-001",
    platform: process.env.MYMIZU_PLATFORM || "ios",
    clientVersion: process.env.MYMIZU_CLIENT_VERSION || "1.0.0",
    clientBuild: process.env.MYMIZU_CLIENT_BUILD || "12345",
    mapPath: process.env.MYMIZU_MAP_PATH || ""
  };
}

function normalizeBaseUrl(baseUrl) {
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

async function callMymizu(relativePath, extraQuery = {}) {
  const config = getRuntimeConfig();
  const url = new URL(relativePath.replace(/^\//, ""), normalizeBaseUrl(config.baseUrl));

  if (config.apiKey) {
    url.searchParams.set("api_key", config.apiKey);
  }

  if (config.userToken) {
    url.searchParams.set("token", config.userToken);
    url.searchParams.set("user_token", config.userToken);
  }

  for (const [key, value] of Object.entries(extraQuery)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url, {
    headers: {
      Accept: "application/json,text/plain,*/*"
    }
  });

  const text = await response.text();
  let data = null;

  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  return {
    ok: response.ok,
    status: response.status,
    url: url.toString(),
    data
  };
}

let resolvedUserTokenPromise = null;

async function resolveUserToken() {
  const config = getRuntimeConfig();
  if (config.userToken) {
    return config.userToken;
  }

  if (!config.apiKey) {
    return "";
  }

  if (!resolvedUserTokenPromise) {
    resolvedUserTokenPromise = callMymizu("start", {
      platform: config.platform,
      client_version: config.clientVersion,
      client_build: config.clientBuild,
      uuid: config.uuid
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to bootstrap user token (${response.status})`);
        }

        const token =
          response.data?.new_token ||
          response.data?.token ||
          response.data?.user_token ||
          "";

        if (!token) {
          throw new Error("User token bootstrap returned no token");
        }

        process.env.USER_TOKEN = token;
        return token;
      })
      .catch((error) => {
        resolvedUserTokenPromise = null;
        throw error;
      });
  }

  return resolvedUserTokenPromise;
}

async function callMymizuWithResolvedToken(relativePath, extraQuery = {}) {
  const token = await resolveUserToken();
  const requestQuery = token
    ? {
        ...extraQuery,
        token,
        user_token: token
      }
    : extraQuery;

  return callMymizu(relativePath, requestQuery);
}

function fallbackStations() {
  return [
    {
      id: "shibuya-stream",
      name: "Shibuya Stream Fountain",
      distance_meters: 150,
      category: "recommended",
      note: "Best nearby option"
    },
    {
      id: "green-bean",
      name: "The Green Bean Sanctuary",
      distance_meters: 250,
      category: "recommended",
      note: "Cafe & Roastery"
    },
    {
      id: "ueno-hub",
      name: "Ueno Park Hydration Hub",
      distance_meters: 400,
      category: "station",
      note: "Public Station"
    }
  ];
}

const TOKYO_FALLBACK_BOUNDS = [
  {
    c1: 35.823,
    c2: 139.988,
    c3: 35.523,
    c4: 139.552,
  },
  {
    c1: 35.762,
    c2: 139.845,
    c3: 35.618,
    c4: 139.628,
  },
  {
    c1: 35.732,
    c2: 139.805,
    c3: 35.632,
    c4: 139.67,
  },
];

const TOKYO_ZONE_LABELS = [
  "Shibuya Central",
  "Shinjuku Core",
  "Minato Waterfront",
  "Chiyoda Axis",
  "Ueno Corridor",
  "Setagaya Greenway",
  "Nakano Hub",
  "Koto Bayfront",
];

function toNumber(value) {
  return Number(value || 0);
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function distanceBetween(from, to) {
  const earthRadiusMeters = 6371000;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

function normalizeTap(tap) {
  return {
    ...tap,
    id: tap.id || tap.slug || `${tap.name}-${tap.latitude}-${tap.longitude}`,
    latitude: toNumber(tap.latitude),
    longitude: toNumber(tap.longitude),
  };
}

function isCafeLike(tap) {
  const source = `${tap.name || ""} ${tap.address || ""}`.toLowerCase();
  return /(cafe|coffee|roastery|espresso|tea|bakery)/.test(source);
}

function summarizeCluster(cluster) {
  const stationCount = cluster.stations.length;
  const cafeCount = cluster.stations.filter(isCafeLike).length;
  const avgRadius = Math.round(cluster.radiusMeters);
  const densityScore = Math.min(99, Math.round((stationCount / Math.max(avgRadius, 200)) * 1500));
  const estimatedMonthlyReduction = Math.round(stationCount * 420 + cafeCount * 180);

  return {
    id: cluster.id,
    name: cluster.name,
    center: cluster.center,
    radiusMeters: Math.max(220, Math.round(cluster.radiusMeters)),
    stationCount,
    nearbyCafeCount: cafeCount,
    avgWalkMeters: Math.max(140, Math.round(cluster.radiusMeters * 0.72)),
    densityScore,
    usageScore: Math.max(12, 100 - densityScore),
    impactEstimate: estimatedMonthlyReduction,
    summary: `${stationCount} refill stations form one of the strongest live clusters in Tokyo.`,
    diagnosis:
      stationCount >= 8
        ? "High station density suggests this area is ready for nudge campaigns and clearer on-street wayfinding."
        : "Station coverage exists, but the cluster is still sparse enough that discovery likely drops between blocks.",
    actions:
      stationCount >= 8
        ? ["Send nudges here", "Highlight the busiest stations in-app"]
        : ["Add refill point", "Improve discovery signage"],
    nudgePreview:
      stationCount >= 8
        ? `Refill ${Math.max(20, Math.round(cluster.radiusMeters / 25))}s away -> save ¥150`
        : "A refill station is nearby. Bring your bottle and top up for free.",
    topStations: cluster.stations.slice(0, 3).map((station) => station.name).filter(Boolean),
  };
}

function clusterTapsByDensity(rawTaps, maxClusterSize = 10, radiusMeters = 900) {
  const taps = rawTaps.map(normalizeTap).filter((tap) => tap.latitude && tap.longitude);
  const remaining = [...taps];
  const clusters = [];

  while (remaining.length) {
    let bestSeedIndex = 0;
    let bestNeighbors = [];

    remaining.forEach((seed, seedIndex) => {
      const neighbors = remaining
        .map((candidate) => ({
          tap: candidate,
          distance: distanceBetween(
            { lat: seed.latitude, lng: seed.longitude },
            { lat: candidate.latitude, lng: candidate.longitude },
          ),
        }))
        .filter(({ distance }) => distance <= radiusMeters)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, maxClusterSize);

      if (neighbors.length > bestNeighbors.length) {
        bestSeedIndex = seedIndex;
        bestNeighbors = neighbors;
      }
    });

    const fallbackSeed = remaining[bestSeedIndex];
    const selected = (bestNeighbors.length ? bestNeighbors : [{ tap: fallbackSeed, distance: 0 }]).slice(0, maxClusterSize);
    const selectedIds = new Set(selected.map(({ tap }) => tap.id));
    const stations = selected.map(({ tap }) => tap);
    const center = {
      lat: stations.reduce((sum, tap) => sum + tap.latitude, 0) / stations.length,
      lng: stations.reduce((sum, tap) => sum + tap.longitude, 0) / stations.length,
    };
    const radius = stations.reduce((maxDistance, tap) => {
      const distance = distanceBetween(center, { lat: tap.latitude, lng: tap.longitude });
      return Math.max(maxDistance, distance);
    }, 0);

    clusters.push({
      id: `zone-${clusters.length + 1}`,
      name: TOKYO_ZONE_LABELS[clusters.length] || `Tokyo Cluster ${clusters.length + 1}`,
      center,
      radiusMeters: radius,
      stations,
    });

    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (selectedIds.has(remaining[i].id)) {
        remaining.splice(i, 1);
      }
    }
  }

  return clusters
    .map(summarizeCluster)
    .sort((a, b) => b.stationCount - a.stationCount || a.avgWalkMeters - b.avgWalkMeters);
}

function buildFallbackZoneAnalytics() {
  const fallbackZoneSeeds = [
    { name: "Shibuya Central", center: { lat: 35.6595, lng: 139.7005 }, stationCount: 9, cafeCount: 4, radiusMeters: 380 },
    { name: "Shinjuku Core", center: { lat: 35.6938, lng: 139.7034 }, stationCount: 7, cafeCount: 3, radiusMeters: 420 },
    { name: "Minato Waterfront", center: { lat: 35.6581, lng: 139.7516 }, stationCount: 6, cafeCount: 2, radiusMeters: 360 },
  ];

  const taps = fallbackZoneSeeds.flatMap((zone, zoneIndex) => {
    return Array.from({ length: zone.stationCount }, (_, tapIndex) => {
      const ring = 0.004 + (tapIndex % 3) * 0.0012;
      const angle = ((tapIndex + 1) / zone.stationCount) * Math.PI * 2;
      const isCafe = tapIndex < zone.cafeCount;
      return {
        id: `fallback-zone-${zoneIndex + 1}-tap-${tapIndex + 1}`,
        name: isCafe
          ? `${zone.name} Cafe ${tapIndex + 1}`
          : `${zone.name} Refill ${tapIndex + 1}`,
        latitude: zone.center.lat + Math.sin(angle) * ring,
        longitude: zone.center.lng + Math.cos(angle) * ring,
        address: isCafe ? "Cafe Partner" : "Public Refill",
      };
    });
  });

  const clusters = clusterTapsByDensity(taps, 10, 900);
  return {
    fetchedAt: new Date().toISOString(),
    refillAmount: 445392381,
    totalStations: taps.length,
    cafeLikeStations: taps.filter(isCafeLike).length,
    activeZones: clusters.length,
    topZone: clusters[0] || null,
    taps,
    clusters,
    source: "fallback",
  };
}

async function fetchTokyoAdminAnalytics() {
  const markerResponses = await Promise.allSettled(
    TOKYO_FALLBACK_BOUNDS.map((bounds) => callMymizuWithResolvedToken("/taps/nearby", bounds)),
  );
  const community = await callMymizuWithResolvedToken("/community");

  const dedupedTaps = new Map();
  markerResponses
    .filter((result) => result.status === "fulfilled" && result.value.ok)
    .forEach((result) => {
      (result.value.data.taps || []).map(normalizeTap).forEach((tap) => {
        dedupedTaps.set(tap.id, tap);
      });
    });

  const taps = Array.from(dedupedTaps.values());
  const refillAmount = community.ok ? Number(community.data.refill_amount || 0) : 0;
  const clusters = clusterTapsByDensity(taps, 10, 900);
  const topZone = clusters[0] || null;

  if (!clusters.length) {
    return buildFallbackZoneAnalytics();
  }

  return {
    fetchedAt: new Date().toISOString(),
    refillAmount,
    totalStations: taps.length,
    cafeLikeStations: taps.filter(isCafeLike).length,
    activeZones: clusters.length,
    topZone,
    taps,
    clusters,
    source: "live",
  };
}

async function handleApi(req, res, url) {
  const config = getRuntimeConfig();

  if (url.pathname === "/api/runtime") {
    return sendJson(res, 200, {
      ok: true,
      configured: Boolean(config.apiKey && config.userToken),
      hasGoogleMapsKey: Boolean(config.googleMapsApiKey),
      mapPathConfigured: Boolean(config.mapPath),
      baseUrl: config.baseUrl
    });
  }

  if (url.pathname === "/api/mymizu/start") {
    if (!config.apiKey) {
      return sendJson(res, 400, { ok: false, error: "Missing API_KEY in .env" });
    }

    const startResponse = await callMymizu("start", {
      platform: url.searchParams.get("platform") || config.platform,
      client_version: url.searchParams.get("client_version") || config.clientVersion,
      client_build: url.searchParams.get("client_build") || config.clientBuild,
      uuid: url.searchParams.get("uuid") || config.uuid
    });

    return sendJson(res, startResponse.ok ? 200 : startResponse.status, startResponse);
  }

  if (url.pathname === "/api/mymizu/map-data") {
    const bootstrap = {
      configured: Boolean(config.apiKey && config.userToken),
      stations: fallbackStations(),
      source: "fallback"
    };

    if (!config.apiKey || !config.userToken || !config.mapPath) {
      return sendJson(res, 200, bootstrap);
    }

    const mapResponse = await callMymizu(config.mapPath, {
      platform: config.platform,
      client_version: config.clientVersion,
      client_build: config.clientBuild,
      uuid: config.uuid
    });

    return sendJson(res, 200, {
      configured: true,
      source: mapResponse.ok ? "mymizu" : "fallback",
      upstreamStatus: mapResponse.status,
      upstreamUrl: mapResponse.url,
      stations: mapResponse.ok ? mapResponse.data : fallbackStations(),
      fallbackUsed: !mapResponse.ok
    });
  }

  if (url.pathname === "/admin/config") {
    return sendJson(res, 200, {
      gmApiKey: config.googleMapsApiKey || "",
    });
  }

  if (url.pathname === "/admin/analytics") {
    if (!config.apiKey) {
      return sendJson(res, 400, {
        message: "Missing API key",
      });
    }

    try {
      const analytics = await fetchTokyoAdminAnalytics();
      return sendJson(res, 200, analytics);
    } catch (error) {
      return sendJson(res, 400, {
        message: "Unable to fetch admin analytics",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: "Unknown API route" });
}

function serveStatic(req, res, url) {
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = path.normalize(path.join(__dirname, pathname));

  if (!safePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(safePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream"
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost:3000");

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      error: error instanceof Error ? error.message : "Unknown server error"
    });
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
  console.log(`mymizu smart network running at http://localhost:${port}`);
});
