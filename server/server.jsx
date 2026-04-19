import path from "path";
import fs from "fs";
import React from "react";
import ReactDOMServer from "react-dom/server";
import express from "express";

import config from "./config";
import {App} from "../src/App";
import {myMizuClient} from "./myMizuClient";
import i18nConfig from "../src/i18nConfig";

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || "127.0.0.1";
const gmapApiKey = config.gmApiKey;
const gaTag = config.gaTag;
const app = express();
const crypto = require('crypto');
const ROOT_DIR = path.resolve(__dirname, "..");
const fromRoot = (...segments) => path.join(ROOT_DIR, ...segments);

const TOKYO_BOUNDS = {
  c1: 35.823,
  c2: 139.988,
  c3: 35.523,
  c4: 139.552,
};

const TOKYO_FALLBACK_BOUNDS = [
  TOKYO_BOUNDS,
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

const getLanguage = (req) => {
  const lang = req.acceptsLanguages("en", "ja");
  if (lang) {
    return lang;
  }
  return "en";
};


const getToken = (req) => {
  if (req.headers.authorization && req.headers.authorization.split(' ')[0] === 'Bearer') {
    return req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    return req.query.token;
  }
  return config.userToken || null;
};

const toNumber = (value) => Number(value || 0);

const toRadians = (value) => (value * Math.PI) / 180;

const distanceBetween = (from, to) => {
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
};

const normalizeTap = (tap) => ({
  ...tap,
  id: tap.id || tap.slug || `${tap.name}-${tap.latitude}-${tap.longitude}`,
  latitude: toNumber(tap.latitude),
  longitude: toNumber(tap.longitude),
});

const isCafeLike = (tap) => {
  const source = `${tap.name || ""} ${tap.address || ""}`.toLowerCase();
  return /(cafe|coffee|roastery|espresso|tea|bakery)/.test(source);
};

const summarizeCluster = (cluster) => {
  const stationCount = cluster.stations.length;
  const cafeCount = cluster.stations.filter(isCafeLike).length;
  const avgRadius = Math.round(cluster.radiusMeters);
  const densityScore = Math.min(99, Math.round((stationCount / Math.max(avgRadius, 200)) * 1500));
  const usageScore = Math.max(12, 100 - densityScore);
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
    usageScore,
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
        ? `Refill ${Math.max(20, Math.round(cluster.radiusMeters / 25))}s away -> save \u00a5150`
        : "A refill station is nearby. Bring your bottle and top up for free.",
    topStations: cluster.stations.slice(0, 3).map((station) => station.name).filter(Boolean),
  };
};

const clusterTapsByDensity = (rawTaps, maxClusterSize = 10, radiusMeters = 900) => {
  const taps = rawTaps
    .map(normalizeTap)
    .filter((tap) => tap.latitude && tap.longitude);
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
            {lat: seed.latitude, lng: seed.longitude},
            {lat: candidate.latitude, lng: candidate.longitude},
          ),
        }))
        .filter(({distance}) => distance <= radiusMeters)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, maxClusterSize);

      if (neighbors.length > bestNeighbors.length) {
        bestSeedIndex = seedIndex;
        bestNeighbors = neighbors;
      }
    });

    const fallbackSeed = remaining[bestSeedIndex];
    const selected = (bestNeighbors.length ? bestNeighbors : [{tap: fallbackSeed, distance: 0}])
      .slice(0, maxClusterSize);
    const selectedIds = new Set(selected.map(({tap}) => tap.id));
    const stations = selected.map(({tap}) => tap);
    const center = {
      lat: stations.reduce((sum, tap) => sum + tap.latitude, 0) / stations.length,
      lng: stations.reduce((sum, tap) => sum + tap.longitude, 0) / stations.length,
    };
    const radius = stations.reduce((maxDistance, tap) => {
      const distance = distanceBetween(center, {lat: tap.latitude, lng: tap.longitude});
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
};

const buildFallbackZoneAnalytics = () => {
  const fallbackZoneSeeds = [
    {name: "Shibuya Central", center: {lat: 35.6595, lng: 139.7005}, stationCount: 9, cafeCount: 4},
    {name: "Shinjuku Core", center: {lat: 35.6938, lng: 139.7034}, stationCount: 7, cafeCount: 3},
    {name: "Minato Waterfront", center: {lat: 35.6581, lng: 139.7516}, stationCount: 6, cafeCount: 2},
  ];

  const taps = fallbackZoneSeeds.flatMap((zone, zoneIndex) => {
    return Array.from({length: zone.stationCount}, (_, tapIndex) => {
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
};

const buildFallbackConsumerStations = () => {
  const analytics = buildFallbackZoneAnalytics();
  return (analytics.taps || []).slice(0, 8).map((tap, index) => ({
    ...tap,
    distance_meters: 140 + index * 90,
    category: isCafeLike(tap) ? "recommended" : "station",
    note: isCafeLike(tap) ? "Cafe Partner" : "Public Refill",
    rating: isCafeLike(tap) ? "4.9" : "4.8",
  }));
};

const fetchTokyoAdminAnalytics = async (token, language) => {
  const client = myMizuClient(token, language);
  const markerResponses = await Promise.allSettled(
    TOKYO_FALLBACK_BOUNDS.map((bounds) => client.get("/api/taps/nearby", bounds)),
  );
  const [community] = await Promise.allSettled([
    client.get("/api/community"),
  ]);

  const dedupedTaps = new Map();
  markerResponses
    .filter((result) => result.status === "fulfilled")
    .forEach((result) => {
      (result.value.taps || []).map(normalizeTap).forEach((tap) => {
        dedupedTaps.set(tap.id, tap);
      });
    });

  const taps = Array.from(dedupedTaps.values());
  const refillAmount = community.status === "fulfilled" ? Number(community.value.refill_amount || 0) : 0;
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
};

const renderAppPage = (res, gmApiKey, gaTag) => {
  fs.readFile(fromRoot("public", "index.html"), "utf8", (err, data) => {
    if (err) {
      console.error(err);
      return res.status(500).send("An error occurred");
    }

    return res.send(
      data.replace(
        '<div id="root"></div>',
        `
        <script>window.__GM_API_KEY__=${JSON.stringify(gmapApiKey)}</script>
        <script>window.__GA_TAG__=${JSON.stringify(gaTag)}</script>
        <div id="root">${ReactDOMServer.renderToString(
          <App gmApiKey={gmapApiKey} gaTag={gaTag}/>
        )}</div>
        `
      ).replace(
        '<div id="ga"></div>',
        `
        <!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${gaTag}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){window.dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', '${gaTag}');
</script>
        `
      )
    );
  });
};


app.get("/bundle.js", (req, res) => {
  res.sendFile(fromRoot("dist", "bundle.js"));
});

app.use("/public", express.static(fromRoot("public")));

app.get("/styles.css", (req, res) => {
  res.sendFile(fromRoot("styles.css"));
});

app.get("/ui.js", (req, res) => {
  res.sendFile(fromRoot("ui.js"));
});

app.get("/admin.html", (req, res) => {
  res.sendFile(fromRoot("admin.html"));
});

app.get("/refill.html", (req, res) => {
  res.sendFile(fromRoot("refill.html"));
});

app.get("/growth.html", (req, res) => {
  res.sendFile(fromRoot("growth.html"));
});

app.get("/profile.html", (req, res) => {
  res.sendFile(fromRoot("profile.html"));
});

app.get("/zone.html", (req, res) => {
  res.sendFile(fromRoot("zone.html"));
});

app.get("/admin/config", (req, res) => {
  res.status(200).json({
    gmApiKey: gmapApiKey || "",
  });
});

app.get("/admin/analytics", async (req, res) => {
  try {
    const analytics = await fetchTokyoAdminAnalytics(getToken(req), getLanguage(req));
    res.status(200).json(analytics);
  } catch (error) {
    res.status(400).json({
      message: "Unable to fetch admin analytics",
      error,
    });
  }
});

app.get("/api/authorize", async (req, res) => {
  const params = {
    l: getLanguage(req),
    platform: 'web',
    client_version: '1.0',
    client_build: '100',
    uuid: crypto.randomUUID(),
  };

  try {
    const token = await myMizuClient(null, null).get("/api/start", params);

    res.status(200).send(token);
  } catch (e) {
    res.status(400).json({
      message: "Unable to complete authorization",
      error: e,
    });
  }
});

app.get("/get-initial-markers", async (req, res) => {
  const initialPos = TOKYO_BOUNDS;

  try {
    const markers = await myMizuClient(getToken(req), getLanguage(req)).get("/api/taps/nearby", initialPos);
    if (!markers?.taps?.length) {
      return res.status(200).send({
        taps: buildFallbackConsumerStations(),
        source: "fallback",
      });
    }

    res.status(200).send(markers);
  } catch (e) {
    res.status(200).json({
      taps: buildFallbackConsumerStations(),
      source: "fallback",
    });
  }
});

app.get("/community", async (req, res) => {
  try {
    const data = await myMizuClient(getToken(req), getLanguage(req)).get("/api/community");
    res.status(200).send(data);
  } catch (error) {
    res.status(400).json({
      message: "Unable to fetch community",
      error,
    });
  }
});

app.get("/get-marker-moving-map?", async (req, res) => {
  try {
    const {c1, c2, c3, c4} = req.query;

    const pos = {
      c1,
      c2,
      c3,
      c4,
    };

    const markers = await myMizuClient(getToken(req), getLanguage(req)).get("/api/taps/nearby", pos);
    if (!markers?.taps?.length) {
      return res.status(200).send({
        taps: buildFallbackConsumerStations(),
        source: "fallback",
      });
    }

    res.status(200).send(markers);
  } catch (e) {
    res.status(200).json({
      taps: buildFallbackConsumerStations(),
      source: "fallback",
    });
  }
});

app.get("/get-refill-spot/:slug", async (req, res) => {
  try {
    const info = await myMizuClient(getToken(req), getLanguage(req)).get(`/api/taps/${req.params.slug}/`);
    res.status(200).send(info);
  } catch (e) {
    res.status(400).json({
      message: "Unable to fetch refill spot",
      error: e,
    });
  }
});

app.get("/refill/:language/:slug", (req, res) => {
  renderAppPage(res, gmapApiKey, gaTag);
});

app.get("/", (req, res) => {
  renderAppPage(res, gmapApiKey, gaTag);
});

app.get("/index.html", (req, res) => {
  renderAppPage(res, gmapApiKey, gaTag);
});

app.get("/get-marker-moving-map?", async (req, res) => {
  try {
    const {c1, c2, c3, c4} = req.query;

    const pos = {
      c1,
      c2,
      c3,
      c4,
    };

    const markers = await myMizuClient(getToken(req), getLanguage(req)).get("/api/taps/nearby", pos);

    res.status(200).send(markers);
  } catch (e) {
    res.status(400).json({
      message: "Unable to fetch initial markers",
      error: e,
    });
  }
});

const startServer = (port) => {
  const server = app.listen(port, HOST, () => {
    console.log(`Server is listening on http://${HOST}:${port}`);
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && !process.env.PORT) {
      const nextPort = Number(port) + 1;
      console.warn(`Port ${port} is in use. Trying ${nextPort}...`);
      startServer(nextPort);
      return;
    }

    throw error;
  });
};

startServer(Number(PORT));
