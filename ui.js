const page = document.body.dataset.page || "";
let adminAnalyticsPromise;
let adminConfigPromise;
const CONSUMER_PAGES = new Set(["consumer-map", "consumer-refill", "consumer-growth", "consumer-profile"]);
const LANGUAGE_STORAGE_KEY = "userLanguage";
const NOTIFICATION_COOLDOWN_MS = 60 * 60 * 1000;
const NOTIFICATION_STORAGE_KEY = "mymizu_last_zone_notification";
const NOTIFICATION_PERMISSION_ASKED_KEY = "mymizu_notification_permission_asked";
const RED_ZONE_AUTOPROMPT_SESSION_KEY = "mymizu_red_zone_autoprompt_sent";
const PROFILE_PLACEHOLDER_MESSAGE = "Profile features are coming soon. Your refill journey will live here.";
let notificationPermissionRequestInFlight = false;

function injectModeSwitch() {
  const wrapper = document.createElement("div");
  wrapper.className = "global-controls-shell";
  wrapper.innerHTML = `
    <div class="mode-switch-shell">
      <a href="/" class="${page.startsWith("consumer") ? "active" : ""}">Consumer</a>
      <a href="admin.html" class="${page.startsWith("admin") ? "active" : ""}">Admin</a>
    </div>
    <div class="language-switch-shell" aria-label="Language selector">
      <button data-language="ja" type="button">日本語</button>
      <button data-language="en" type="button">English</button>
    </div>
  `;

  const currentLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY) || "ja";
  wrapper.querySelectorAll("[data-language]").forEach((button) => {
    const isActive = button.dataset.language === currentLanguage;
    button.classList.toggle("active", isActive);
    button.addEventListener("click", () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, button.dataset.language || "ja");
      window.location.reload();
    });
  });

  document.body.appendChild(wrapper);
}

function toast(message) {
  let el = document.querySelector(".mock-toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "mock-toast";
    document.body.appendChild(el);
  }

  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.__mymizuToast);
  window.__mymizuToast = setTimeout(() => el.classList.remove("show"), 2400);
}

function getConsumerNavItems() {
  return [
    {id: "consumer-map", href: "index.html", label: "Map", iconClass: "bi bi-map"},
    {id: "consumer-refill", href: "refill.html", label: "Refill", iconClass: "bi bi-cup-straw"},
    {id: "consumer-profile", href: "profile.html", label: "Profile", iconClass: "bi bi-person"},
  ];
}

function renderConsumerNav() {
  if (!CONSUMER_PAGES.has(page)) return;

  let existingNav = document.body.querySelector("nav");
  if (!existingNav) {
    existingNav = document.createElement("nav");
    document.body.appendChild(existingNav);
  }

  existingNav.className = "mymizu-consumer-nav";
  existingNav.setAttribute("aria-label", "Primary");
  existingNav.innerHTML = getConsumerNavItems()
    .map((item) => {
      const active = item.id === page;
      return `
        <a class="mymizu-consumer-nav__item${active ? " is-active" : ""}" href="${item.href}" aria-current="${active ? "page" : "false"}">
          <span class="${item.iconClass} mymizu-consumer-nav__icon"></span>
          <span class="mymizu-consumer-nav__label">${item.label}</span>
        </a>
      `;
    })
    .join("");
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed for ${url}`);
  }
  return response.json();
}

function getAdminAnalytics() {
  if (!adminAnalyticsPromise) {
    adminAnalyticsPromise = fetchJson("/admin/analytics");
  }
  return adminAnalyticsPromise;
}

function getAdminConfig() {
  if (!adminConfigPromise) {
    adminConfigPromise = fetchJson("/admin/config");
  }
  return adminConfigPromise;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatPercent(value) {
  return `${Math.round(Number(value || 0))}%`;
}

function getNotificationsEnabled() {
  return "Notification" in window;
}

function readLastZoneNotification() {
  try {
    const raw = localStorage.getItem(NOTIFICATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.timestamp !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLastZoneNotification(value) {
  localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(value));
}

function shouldSendZoneNotification(zone) {
  const last = readLastZoneNotification();
  if (!last) return true;
  if (last.zoneId !== zone.id) return true;
  const elapsed = Date.now() - last.timestamp;
  if (elapsed >= NOTIFICATION_COOLDOWN_MS) return true;
  return false;
}

function showBrowserNotification(title, body) {
  if (!getNotificationsEnabled()) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, {body, icon: "/public/mymizu-logo.png"});
  } catch {
    // Ignore browser notification failures and fall back to toast only.
  }
}

function hasAskedForNotificationPermission() {
  return localStorage.getItem(NOTIFICATION_PERMISSION_ASKED_KEY) === "true";
}

function markNotificationPermissionAsked() {
  localStorage.setItem(NOTIFICATION_PERMISSION_ASKED_KEY, "true");
}

async function requestNotificationPermissionIfNeeded({ userGesture = false } = {}) {
  if (!getNotificationsEnabled()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  if (!userGesture) return Notification.permission;
  if (notificationPermissionRequestInFlight) return "default";

  notificationPermissionRequestInFlight = true;
  markNotificationPermissionAsked();
  try {
    return await Notification.requestPermission();
  } catch {
    return "default";
  } finally {
    notificationPermissionRequestInFlight = false;
  }
}

function loadGoogleMaps(apiKey) {
  if (!apiKey) {
    return Promise.reject(new Error("Missing Google Maps API key"));
  }

  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (window.__mymizuGoogleMapsPromise) {
    return window.__mymizuGoogleMapsPromise;
  }

  window.__mymizuGoogleMapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-maps-loader="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.google.maps));
      existing.addEventListener("error", reject);
      return;
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = "true";
    script.onload = () => resolve(window.google.maps);
    script.onerror = () => reject(new Error("Unable to load Google Maps"));
    document.head.appendChild(script);
  });

  return window.__mymizuGoogleMapsPromise;
}

function getZoneStatus(zone, index) {
  if (index === 0) return "Highest Density";
  if (zone.stationCount >= 8) return "High Impact";
  if (zone.stationCount >= 5) return "Stable";
  return "Growth Area";
}

function getZoneFromQuery() {
  const search = new URLSearchParams(window.location.search);
  return search.get("zone");
}

function updateZoneQuery(zoneId) {
  const url = new URL(window.location.href);
  url.searchParams.set("zone", zoneId);
  window.history.replaceState({}, "", url);
}

function focusMapOnZone(map, zone) {
  if (!map || !zone) return;
  map.panTo(zone.center);
  const nextZoom = zone.stationCount >= 8 ? 14 : 13;
  map.setZoom(nextZoom);
}

function isRedZone(zone) {
  return Number(zone?.stationCount || 0) > 0;
}

function buildZoneNotificationMessage(zone) {
  const walkSeconds = Math.max(20, Math.round(Number(zone.avgWalkMeters || zone.radiusMeters || 250) / 1.4));
  const variants = [
    {
      title: "🚩 Save money and refill",
      body: `🚩 ${zone.name} is active now. A refill spot is about ${walkSeconds}s away.`,
      toast: `Save money and refill near ${zone.name}.`,
    },
    {
      title: "🚩 Don't forget to refill",
      body: `🚩 You are in ${zone.name}. Refill nearby in about ${walkSeconds}s.`,
      toast: `Don't forget to refill near ${zone.name}.`,
    },
    {
      title: "🚩 Refill nearby",
      body: `🚩 ${zone.name} has refill stations close by. Top up and skip the bottle spend.`,
      toast: `Refill nearby and skip buying a bottle.`,
    },
  ];

  const variantIndex = Math.abs(String(zone.id || zone.name || "zone").length + zone.stationCount) % variants.length;
  const variant = variants[variantIndex];
  return {
    title: variant.title,
    body: variant.body,
    toast: variant.toast,
  };
}

function buildZoneNotificationExamples(zone) {
  const walkSeconds = Math.max(20, Math.round(Number(zone.avgWalkMeters || zone.radiusMeters || 250) / 1.4));
  return [
    {
      id: `${zone.id}-save`,
      tone: "Savings",
      title: "🚩 Save money and refill",
      body: `🚩 ${zone.name} is active now. A refill spot is about ${walkSeconds}s away.`,
      toast: `Save money and refill near ${zone.name}.`,
    },
    {
      id: `${zone.id}-reminder`,
      tone: "Reminder",
      title: "🚩 Don't forget to refill",
      body: `🚩 You are in ${zone.name}. Refill nearby in about ${walkSeconds}s.`,
      toast: `Don't forget to refill near ${zone.name}.`,
    },
    {
      id: `${zone.id}-nearby`,
      tone: "Nearby",
      title: "🚩 Refill nearby",
      body: `🚩 ${zone.name} has refill stations close by. Top up and skip the bottle spend.`,
      toast: "Refill nearby and skip buying a bottle.",
    },
  ];
}

function pointInZone(zone, position) {
  if (!zone?.center || !position) return false;
  const zoneRadius = Math.max(260, Number(zone.radiusMeters || 0));
  return haversineDistance(zone.center, position) <= zoneRadius;
}

async function maybeNotifyForRedZone(position) {
  try {
    const analytics = await getAdminAnalytics();
    const zones = getAnalyticsZones(analytics).filter(isRedZone);
    const activeZone = zones.find((zone) => pointInZone(zone, position));
    if (!activeZone || !shouldSendZoneNotification(activeZone)) return;

    const message = buildZoneNotificationMessage(activeZone);
    writeLastZoneNotification({
      zoneId: activeZone.id,
      zoneName: activeZone.name,
      timestamp: Date.now(),
    });
    toast(message.toast);
    if (Notification.permission === "granted") {
      showBrowserNotification(message.title, message.body);
    }
  } catch {
    // Red-zone notifications are best effort.
  }
}

async function autoPromptRedZoneNotification() {
  if (page !== "consumer-map" && page !== "consumer-refill") return;
  if (sessionStorage.getItem(RED_ZONE_AUTOPROMPT_SESSION_KEY) === "true") return;

  sessionStorage.setItem(RED_ZONE_AUTOPROMPT_SESSION_KEY, "true");

  const fallbackZone = {
    id: "current-red-zone",
    name: "this red zone",
    stationCount: 1,
    radiusMeters: 280,
    avgWalkMeters: 220,
  };

  try {
    const analytics = await getAdminAnalytics();
    const zones = getAnalyticsZones(analytics).filter(isRedZone);
    const activeZone = analytics.topZone || zones[0] || fallbackZone;
    const message = buildZoneNotificationMessage(activeZone);

    writeLastZoneNotification({
      zoneId: activeZone.id,
      zoneName: activeZone.name,
      timestamp: Date.now(),
    });
    toast(message.toast);

    if (!getNotificationsEnabled()) return;

    let permission = Notification.permission;
    if (permission === "default" && !notificationPermissionRequestInFlight) {
      notificationPermissionRequestInFlight = true;
      markNotificationPermissionAsked();
      try {
        permission = await Notification.requestPermission();
      } finally {
        notificationPermissionRequestInFlight = false;
      }
    }

    if (permission === "granted") {
      showBrowserNotification(message.title, message.body);
    }
  } catch {
    const message = buildZoneNotificationMessage(fallbackZone);
    toast(message.toast);
    if (getNotificationsEnabled() && Notification.permission === "granted") {
      showBrowserNotification(message.title, message.body);
    }
  }
}

function setupNotificationPermissionPrompt() {
  if (!CONSUMER_PAGES.has(page) || !getNotificationsEnabled()) return;
  if (Notification.permission === "granted" || Notification.permission === "denied") return;
  if (hasAskedForNotificationPermission()) return;

  const promptForPermission = async () => {
    window.removeEventListener("pointerdown", promptForPermission);
    window.removeEventListener("keydown", promptForPermission);
    const permission = await requestNotificationPermissionIfNeeded({ userGesture: true });
    if (permission === "granted") {
      toast("Notifications enabled. We'll remind you when you're near a refill zone.");
    }
  };

  window.addEventListener("pointerdown", promptForPermission, { once: true });
  window.addEventListener("keydown", promptForPermission, { once: true });
}

function monitorRedZones() {
  if (!CONSUMER_PAGES.has(page) || !navigator.geolocation) return;

  const onPosition = (geoPosition) => {
    const coords = geoPosition?.coords;
    if (!coords) return;
    maybeNotifyForRedZone({lat: coords.latitude, lng: coords.longitude});
  };

  navigator.geolocation.getCurrentPosition(onPosition, () => {}, {
    enableHighAccuracy: false,
    maximumAge: 5 * 60 * 1000,
    timeout: 8000,
  });

  const watchId = navigator.geolocation.watchPosition(onPosition, () => {}, {
    enableHighAccuracy: false,
    maximumAge: 10 * 60 * 1000,
    timeout: 12000,
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    navigator.geolocation.getCurrentPosition(onPosition, () => {}, {
      enableHighAccuracy: false,
      maximumAge: 2 * 60 * 1000,
      timeout: 8000,
    });
  });

  window.addEventListener("beforeunload", () => {
    navigator.geolocation.clearWatch(watchId);
  });
}

function getFallbackZone() {
  return {
    id: "zone-fallback",
    name: "Tokyo Central",
    center: {lat: 35.6762, lng: 139.6503},
    stationCount: 0,
    densityScore: 0,
    radiusMeters: 320,
    nearbyCafeCount: 0,
    avgWalkMeters: 0,
    impactEstimate: 0,
    diagnosis: "Live zone analytics are still loading. The admin map is ready, but station density data has not arrived yet.",
    summary: "Live refill station data is not available yet.",
    actions: ["Refresh station data", "Check API access"],
    nudgePreview: "Refill nearby when live station data is available.",
  };
}

function getAnalyticsZones(analytics) {
  return analytics?.clusters?.length ? analytics.clusters : [getFallbackZone()];
}

function createAdminMarkerIcon(googleMaps) {
  return {
    path: googleMaps.SymbolPath.CIRCLE,
    fillColor: "#64c2fc",
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 2,
    scale: 6,
  };
}

function getZoneCardStatus(zone, index) {
  if (index === 0) return "Highest Density";
  if (zone.stationCount >= 8) return "High Impact";
  if (zone.stationCount >= 5) return "Stable Coverage";
  return "Needs Expansion";
}

function buildStationSuggestions(zones) {
  return zones
    .map((zone, index) => {
      const stationCount = Number(zone.stationCount || 0);
      const densityScore = Number(zone.densityScore || 0);
      const walkMeters = Number(zone.avgWalkMeters || zone.radiusMeters || 300);
      const cafeCount = Number(zone.nearbyCafeCount || 0);
      const gapScore = Math.round(
        Math.max(0, 12 - stationCount) * 9 +
        Math.max(0, 65 - densityScore) +
        Math.max(0, walkMeters - 220) / 8 +
        Math.min(12, cafeCount * 2)
      );
      const offset = 0.0016 + index * 0.00035;
      const candidatePosition = zone.center
        ? {
            lat: zone.center.lat + offset,
            lng: zone.center.lng - offset,
          }
        : null;
      const partnerType = cafeCount > 0 ? "cafe partner" : "public facility";
      const stationGap = Math.max(1, 8 - stationCount);

      return {
        id: `${zone.id}-suggestion`,
        zoneId: zone.id,
        zoneName: zone.name,
        title: `${zone.name} ${partnerType}`,
        stationGap,
        gapScore,
        position: candidatePosition,
        walkMeters,
        densityScore,
        partnerType,
        priority: stationCount <= 3 || densityScore < 35 ? "High priority" : "Medium priority",
        reason: `${formatNumber(stationCount)} stations and ${Math.round(walkMeters)}m average walk leave a visible coverage gap.`,
        nextStep:
          cafeCount > 0
            ? `Approach ${formatNumber(cafeCount)} nearby cafe partners for a counter refill point.`
            : "Scout a station entrance, park edge, or community facility for a public refill point.",
      };
    })
    .sort((a, b) => b.gapScore - a.gapScore)
    .slice(0, 6);
}

function createSuggestionMarkerIcon(googleMaps) {
  return {
    path: googleMaps.SymbolPath.CIRCLE,
    fillColor: "#ffc880",
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 2,
    scale: 8,
  };
}

function readRefills() {
  return Number(localStorage.getItem("mymizu_refills") || "0");
}

function writeRefills(value) {
  localStorage.setItem("mymizu_refills", String(value));
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function readDailyHydration() {
  const fallback = { date: todayKey(), consumed: 0, target: 2000, refills: 0 };
  try {
    const raw = localStorage.getItem("mymizu_daily_hydration");
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed.date !== todayKey()) {
      return fallback;
    }
    return {
      date: parsed.date || todayKey(),
      consumed: Number(parsed.consumed || 0),
      target: Number(parsed.target || 2000),
      refills: Number(parsed.refills || 0),
    };
  } catch {
    return fallback;
  }
}

function writeDailyHydration(state) {
  localStorage.setItem("mymizu_daily_hydration", JSON.stringify(state));
}

function loadHtml2Canvas() {
  if (window.html2canvas) {
    return Promise.resolve(window.html2canvas);
  }

  if (window.__mymizuHtml2CanvasPromise) {
    return window.__mymizuHtml2CanvasPromise;
  }

  window.__mymizuHtml2CanvasPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
    script.async = true;
    script.onload = () => resolve(window.html2canvas);
    script.onerror = () => reject(new Error("Unable to load screenshot tool"));
    document.head.appendChild(script);
  });

  return window.__mymizuHtml2CanvasPromise;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      reject(new Error("Unable to create screenshot"));
    }, "image/png");
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function shareGrowthScreenshot(button) {
  const target = document.getElementById("growth-journey");
  if (!target) return;

  const originalLabel = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = "Preparing screenshot...";
  }

  try {
    const html2canvas = await loadHtml2Canvas();
    const canvas = await html2canvas(target, {
      backgroundColor: "#f5f7fa",
      scale: Math.min(2, window.devicePixelRatio || 1),
      useCORS: true,
      scrollY: -window.scrollY,
    });
    const blob = await canvasToBlob(canvas);
    const file = new File([blob], "mymizu-growth-journey.png", { type: "image/png" });

    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      await navigator.share({
        title: "My mymizu Growth Journey",
        text: "My refill habit is growing.",
        files: [file],
      });
      toast("Growth screenshot ready to share.");
      return;
    }

    downloadBlob(blob, "mymizu-growth-journey.png");
    toast("Growth screenshot downloaded.");
  } catch {
    toast("Could not capture the growth page screenshot.");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalLabel || "Share Your Growth Journey";
    }
  }
}

function buildConsumerStationCard(station) {
  const distanceMeters = Number(
    station.distance_meters ||
    station.distance ||
    station.distanceMeters ||
    0
  );
  const distanceLabel = distanceMeters > 0 ? `${Math.round(distanceMeters)}m away` : "Nearby";
  const typeLabel =
    station.category === "recommended"
      ? "Recommended Stop"
      : station.address || station.category || "Refill Station";
  const noteLabel = station.note || (station.is_free ? "Free Access" : "Open Now");

  return `
    <a class="min-w-[280px] snap-center bg-surface-container-lowest/95 backdrop-blur-md rounded-lg p-4 shadow-xl flex flex-col gap-3 transition-transform active:scale-95 no-underline text-current" href="refill.html">
      <div class="relative h-32 w-full rounded-md overflow-hidden bg-surface-container-low">
        <img
          class="w-full h-full object-cover"
          alt="${station.name || "Refill station"}"
          src="/public/images/sprout-character.png"
        />
        <div class="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-[10px] font-bold text-primary shadow-sm">
          ${distanceLabel}
        </div>
      </div>
      <div class="flex flex-col">
        <span class="text-xs font-medium text-on-surface-variant">${typeLabel}</span>
        <h4 class="text-lg font-bold text-on-surface leading-tight">${station.name || "Refill Station"}</h4>
        <div class="flex items-center gap-2 mt-1">
          <div class="flex items-center">
            <span class="material-symbols-outlined text-secondary text-sm" style="font-variation-settings: 'FILL' 1;">star</span>
            <span class="text-xs font-bold ml-1">${station.rating || "4.8"}</span>
          </div>
          <span class="w-1 h-1 rounded-full bg-outline-variant/30"></span>
          <span class="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">${noteLabel}</span>
        </div>
      </div>
    </a>
  `;
}

async function loadConsumerStations() {
  const response = await fetch("/get-initial-markers");
  if (response.ok) {
    const data = await response.json();
    return data.taps || [];
  }

  const fallbackResponse = await fetch("/api/mymizu/map-data");
  if (!fallbackResponse.ok) {
    throw new Error("Unable to fetch nearby refill stations");
  }

  const fallbackData = await fallbackResponse.json();
  return fallbackData.stations || [];
}

function renderGrowthSummary() {
  const refills = readRefills();
  const bottlesAvoided = refills * 416;
  const moneySaved = refills * 10800;
  const carbonSaved = refills * 28.1;
  const nextTierTarget = 1500;
  const percentToNextTier = Math.min(100, Math.round((refills / nextTierTarget) * 100));

  const bottlesEl = document.getElementById("growth-bottles-saved");
  const moneyEl = document.getElementById("growth-money-saved");
  const carbonEl = document.getElementById("growth-carbon-saved");
  const progressValueEl = document.getElementById("growth-progress-value");
  const progressBarEl = document.getElementById("growth-progress-bar");
  const progressRingEl = document.getElementById("growth-progress-ring");
  const roadmapProgressEl = document.getElementById("growth-roadmap-progress");
  const milestoneProgressEl = document.getElementById("growth-milestone-progress");
  const levelLabelEl = document.getElementById("growth-level-label");
  const milestoneTitleEl = document.getElementById("growth-milestone-title");
  const milestoneCopyEl = document.getElementById("growth-milestone-copy");
  const milestoneBarEl = document.getElementById("growth-milestone-bar");

  if (bottlesEl) bottlesEl.textContent = formatNumber(bottlesAvoided);
  if (moneyEl) moneyEl.textContent = `¥${formatNumber(moneySaved)}`;
  if (carbonEl) carbonEl.textContent = `${carbonSaved.toFixed(1)} kg`;
  if (progressValueEl) progressValueEl.textContent = `${percentToNextTier}%`;
  if (progressBarEl) progressBarEl.style.width = `${percentToNextTier}%`;
  if (milestoneBarEl) milestoneBarEl.style.width = `${percentToNextTier}%`;
  if (roadmapProgressEl) roadmapProgressEl.textContent = `${formatNumber(refills)} / ${formatNumber(nextTierTarget)} refills`;
  if (milestoneProgressEl) milestoneProgressEl.textContent = `${formatNumber(refills)} / ${formatNumber(nextTierTarget)}`;

  if (progressRingEl) {
    const offset = Math.max(0, 100 - percentToNextTier);
    progressRingEl.setAttribute("stroke-dashoffset", String(offset));
  }

  if (levelLabelEl) {
    if (refills >= 5000) {
      levelLabelEl.textContent = "Level 20 Ancient Grove";
    } else if (refills >= 1500) {
      levelLabelEl.textContent = "Level 12 Forest Guardian";
    } else if (refills >= 250) {
      levelLabelEl.textContent = "Level 6 Sapling Guardian";
    } else {
      levelLabelEl.textContent = "Level 1 Sprout Starter";
    }
  }

  if (milestoneTitleEl && milestoneCopyEl) {
    if (refills >= nextTierTarget) {
      milestoneTitleEl.textContent = "Forest Guardian";
      milestoneCopyEl.textContent = "You unlocked the next tree tier. Keep going toward Ancient Grove.";
    } else {
      milestoneTitleEl.textContent = "Sapling Guardian";
      milestoneCopyEl.textContent = "Reach 1,500 total refills to unlock the next tree tier.";
    }
  }
}

function wireConsumerMap() {
  const goNow = document.getElementById("go-now-button");
  const stationsEl = document.getElementById("nearby-stations");
  if (goNow) {
    goNow.addEventListener("click", () => {
      window.location.href = "refill.html";
    });
  }

  if (!stationsEl) return;

  loadConsumerStations()
    .then((stations) => {
      if (!stations.length) {
        throw new Error("No refill stations returned");
      }

      stationsEl.innerHTML = stations
        .slice(0, 8)
        .map(buildConsumerStationCard)
        .join("");
    })
    .catch(() => {
      toast("Nearby refill stations could not be loaded.");
    });
}

function wireRefillPage() {
  const feed = document.getElementById("feed-sprout-button");
  const reset = document.getElementById("reset-refill-button");
  const shareGrowth = document.getElementById("share-growth-button");
  const consumedEl = document.getElementById("daily-consumed");
  const targetEl = document.getElementById("daily-target");
  const progressEl = document.getElementById("daily-progress-bar");
  const refillsEl = document.getElementById("daily-refills");
  const statusTitleEl = document.getElementById("sprout-status-title");
  const statusCopyEl = document.getElementById("sprout-status-copy");
  const stageLabelEl = document.getElementById("sprout-stage-label");

  const renderHydration = () => {
    const hydration = readDailyHydration();
    const percent = Math.min(100, Math.round((hydration.consumed / hydration.target) * 100));

    if (consumedEl) consumedEl.textContent = `${hydration.consumed}`;
    if (targetEl) targetEl.textContent = `${hydration.target}`;
    if (progressEl) progressEl.style.width = `${percent}%`;
    if (refillsEl) refillsEl.textContent = `${hydration.refills}`;

    if (hydration.consumed >= hydration.target) {
      if (statusTitleEl) statusTitleEl.textContent = "I'm thriving!";
      if (statusCopyEl) statusCopyEl.textContent = "Today's water goal is complete.";
      if (stageLabelEl) stageLabelEl.textContent = "Fully hydrated sprout";
    } else if (hydration.consumed >= hydration.target * 0.6) {
      if (statusTitleEl) statusTitleEl.textContent = "I'm growing!";
      if (statusCopyEl) statusCopyEl.textContent = "A few more refills and I'll be full for today.";
      if (stageLabelEl) stageLabelEl.textContent = "Healthy daily rhythm";
    } else if (hydration.consumed > 0) {
      if (statusTitleEl) statusTitleEl.textContent = "Thanks for the water!";
      if (statusCopyEl) statusCopyEl.textContent = "Keep refilling to help me grow through the day.";
      if (stageLabelEl) stageLabelEl.textContent = "Sprout is waking up";
    } else {
      if (statusTitleEl) statusTitleEl.textContent = "I'm thirsty!";
      if (statusCopyEl) statusCopyEl.textContent = "Feed me to save the planet";
      if (stageLabelEl) stageLabelEl.textContent = "Sprout needs water";
    }

    renderGrowthSummary();
  };

  renderHydration();

  if (feed) {
    feed.addEventListener("click", () => {
      const hydration = readDailyHydration();
      const nextHydration = {
        ...hydration,
        consumed: Math.min(hydration.target, hydration.consumed + 250),
        refills: hydration.refills + 1,
      };
      writeDailyHydration(nextHydration);
      writeRefills(readRefills() + 1);
      renderHydration();
      toast("Refill added. Your sprout has been fed.");
    });
  }

  if (reset) {
    reset.addEventListener("click", () => {
      writeDailyHydration({ date: todayKey(), consumed: 0, target: 2000, refills: 0 });
      writeRefills(0);
      renderHydration();
      toast("Refill progress reset.");
    });
  }

  if (shareGrowth) {
    shareGrowth.addEventListener("click", () => {
      shareGrowthScreenshot(shareGrowth);
    });
  }
}

function wireGrowthPage() {
  renderGrowthSummary();
}

function wireProfilePage() {
  const messageEl = document.getElementById("profile-placeholder-copy");
  const refillsEl = document.getElementById("profile-refill-total");
  const hydrationEl = document.getElementById("profile-hydration-today");
  const statusEl = document.getElementById("profile-placeholder-status");
  const hydration = readDailyHydration();
  const refills = readRefills();

  if (messageEl) messageEl.textContent = PROFILE_PLACEHOLDER_MESSAGE;
  if (refillsEl) refillsEl.textContent = formatNumber(refills);
  if (hydrationEl) hydrationEl.textContent = `${hydration.consumed} ml`;
  if (statusEl) {
    statusEl.textContent =
      hydration.consumed >= hydration.target
        ? "Daily goal complete"
        : `${Math.max(0, hydration.target - hydration.consumed)} ml to today’s goal`;
  }
}

function wireAdminMap() {
  const mapNode = document.getElementById("admin-map-canvas");
  const zoneNavEl = document.getElementById("admin-zone-nav");
  const suggestionListEl = document.getElementById("admin-suggestion-list");
  const notificationListEl = document.getElementById("admin-notification-list");
  const tabButtons = document.querySelectorAll("[data-admin-tab]");
  const tabPanels = document.querySelectorAll("[data-admin-panel]");
  const zoomInButton = document.getElementById("admin-map-zoom-in");
  const zoomOutButton = document.getElementById("admin-map-zoom-out");
  const resetButton = document.getElementById("admin-map-reset");
  const focusButton = document.getElementById("admin-map-focus-zone");

  if (!mapNode || !zoneNavEl) return;

  const setAdminTab = (tabName) => {
    tabButtons.forEach((button) => {
      const active = button.dataset.adminTab === tabName;
      button.classList.toggle("bg-primary", active);
      button.classList.toggle("text-on-primary", active);
      button.classList.toggle("shadow-sm", active);
      button.classList.toggle("text-on-surface-variant", !active);
    });

    tabPanels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.adminPanel !== tabName);
    });
  };

  tabButtons.forEach((button) => {
    button.addEventListener("click", () => setAdminTab(button.dataset.adminTab || "red-zones"));
  });

  Promise.all([getAdminConfig(), getAdminAnalytics()])
    .then(async ([config, analytics]) => {
      const googleMaps = await loadGoogleMaps(config.gmApiKey);
      const zones = getAnalyticsZones(analytics);
      const topZone = analytics.topZone || zones[0];
      let selectedZone = topZone;
      let selectedSuggestion = null;

      const map = new googleMaps.Map(mapNode, {
        center: topZone?.center || {lat: 35.6762, lng: 139.6503},
        zoom: 11,
        disableDefaultUI: true,
      });

      const infoWindow = new googleMaps.InfoWindow();

      const renderSummary = (zone) => {
        selectedZone = zone;
        selectedSuggestion = null;
        Array.from(zoneNavEl.children).forEach((child) => {
          child.classList.toggle("ring-2", child.dataset.zoneId === zone.id);
          child.classList.toggle("ring-primary", child.dataset.zoneId === zone.id);
          child.classList.toggle("bg-sky-50", child.dataset.zoneId === zone.id);
        });
        if (suggestionListEl) {
          Array.from(suggestionListEl.children).forEach((child) => {
            child.classList.remove("ring-2", "ring-secondary", "bg-amber-50");
          });
        }
      };

      const renderSuggestionSummary = (suggestion) => {
        selectedSuggestion = suggestion;
        selectedZone = zones.find((zone) => zone.id === suggestion.zoneId) || selectedZone;
        Array.from(zoneNavEl.children).forEach((child) => {
          child.classList.remove("ring-2", "ring-primary", "bg-sky-50");
        });
        if (suggestionListEl) {
          Array.from(suggestionListEl.children).forEach((child) => {
            const active = child.dataset.suggestionId === suggestion.id;
            child.classList.toggle("ring-2", active);
            child.classList.toggle("ring-secondary", active);
            child.classList.toggle("bg-amber-50", active);
          });
        }
      };

      (analytics.taps || []).forEach((tap) => {
        new googleMaps.Marker({
          map,
          position: {lat: Number(tap.latitude), lng: Number(tap.longitude)},
          icon: createAdminMarkerIcon(googleMaps),
          title: tap.name || "Refill station",
        });
      });

      zones
        .filter((zone) => zone.stationCount > 0)
        .forEach((zone) => {
        const circle = new googleMaps.Circle({
          strokeColor: "#fb5151",
          strokeOpacity: 0.85,
          strokeWeight: 2,
          fillColor: "#fb5151",
          fillOpacity: 0.18 + Math.min(zone.stationCount, 10) * 0.018,
          map,
          center: zone.center,
          radius: Math.max(260, zone.radiusMeters),
        });

        const marker = new googleMaps.Marker({
          map,
          position: zone.center,
          icon: {
            path: googleMaps.SymbolPath.CIRCLE,
            scale: 0,
          },
          title: zone.name,
        });

        marker.addListener("click", () => {
          renderSummary(zone);
          focusMapOnZone(map, zone);
          infoWindow.setContent(
            `<div style="min-width:180px"><strong>${zone.name}</strong><br>${zone.stationCount} refill stations<br>${zone.summary}</div>`
          );
          infoWindow.open({anchor: marker, map});
          window.setTimeout(() => {
            window.location.href = `zone.html?zone=${encodeURIComponent(zone.id)}`;
          }, 250);
        });

        circle.addListener("click", () => {
          renderSummary(zone);
          focusMapOnZone(map, zone);
          window.location.href = `zone.html?zone=${encodeURIComponent(zone.id)}`;
        });
        });

      zoneNavEl.innerHTML = zones
        .slice(0, 6)
        .map((zone, index) => `
          <button
            class="w-full rounded-[1.5rem] bg-surface-container-low p-4 text-left transition-all cursor-pointer border border-slate-200/70 ${index === 0 ? "ring-2 ring-primary bg-sky-50" : ""}"
            data-zone-id="${zone.id}"
            type="button"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-on-surface-variant">${zone.name}</span>
              <span class="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">${getZoneCardStatus(zone, index)}</span>
            </div>
            <h4 class="mt-2 text-lg font-bold text-on-surface leading-tight">${formatNumber(zone.stationCount)} refill stations</h4>
            <div class="mt-3 flex items-center gap-2">
              <span class="text-xs font-bold text-on-surface">${formatPercent(zone.densityScore)}</span>
              <span class="w-1 h-1 rounded-full bg-outline-variant/30"></span>
              <span class="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">${formatNumber(zone.nearbyCafeCount)} cafes</span>
            </div>
            <p class="mt-2 text-xs text-on-surface-variant">${zone.summary}</p>
            <div class="mt-3 inline-flex items-center gap-2 text-xs font-bold text-primary">
              <span>Open Zone</span>
              <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </div>
          </button>
        `)
        .join("");

      zoneNavEl.querySelectorAll("[data-zone-id]").forEach((button) => {
        button.addEventListener("click", () => {
          const zone = zones.find((item) => item.id === button.dataset.zoneId);
          if (!zone) return;
          setAdminTab("red-zones");
          renderSummary(zone);
          focusMapOnZone(map, zone);
        });
      });

      const suggestions = buildStationSuggestions(zones);
      if (suggestionListEl) {
        suggestionListEl.innerHTML = suggestions
          .map((suggestion, index) => `
            <button
              class="w-full rounded-[1.5rem] bg-surface-container-low p-4 text-left transition-all cursor-pointer border border-slate-200/70"
              data-suggestion-id="${suggestion.id}"
              type="button"
            >
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-medium text-on-surface-variant">${suggestion.zoneName}</span>
                <span class="text-[10px] font-bold uppercase tracking-[0.12em] text-secondary">${suggestion.priority}</span>
              </div>
              <h4 class="mt-2 text-lg font-bold text-on-surface leading-tight">${suggestion.title}</h4>
              <div class="mt-3 grid grid-cols-2 gap-2">
                <div class="rounded-lg bg-white/70 px-3 py-2">
                  <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">Gap</p>
                  <p class="text-sm font-black text-on-surface">${formatNumber(suggestion.stationGap)} stations</p>
                </div>
                <div class="rounded-lg bg-white/70 px-3 py-2">
                  <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">Score</p>
                  <p class="text-sm font-black text-on-surface">${formatNumber(suggestion.gapScore)}</p>
                </div>
              </div>
              <p class="mt-3 text-xs text-on-surface-variant">${suggestion.reason}</p>
              <p class="mt-2 text-xs font-bold text-primary">${suggestion.nextStep}</p>
            </button>
          `)
          .join("");

        suggestionListEl.querySelectorAll("[data-suggestion-id]").forEach((button) => {
          button.addEventListener("click", () => {
            const suggestion = suggestions.find((item) => item.id === button.dataset.suggestionId);
            if (!suggestion) return;
            renderSuggestionSummary(suggestion);
            if (suggestion.position) {
              map.panTo(suggestion.position);
              map.setZoom(14);
            }
          });
        });
      }

      const notificationExamples = zones
        .slice(0, 4)
        .flatMap((zone) => buildZoneNotificationExamples(zone).map((message) => ({...message, zone})));

      if (notificationListEl) {
        notificationListEl.innerHTML = notificationExamples
          .map((message) => `
            <article class="rounded-[1.5rem] bg-surface-container-low p-4 border border-slate-200/70">
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-medium text-on-surface-variant">${message.zone.name}</span>
                <span class="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">${message.tone}</span>
              </div>
              <h4 class="mt-3 text-base font-black text-on-surface">${message.title}</h4>
              <p class="mt-2 text-sm text-on-surface-variant">${message.body}</p>
              <div class="mt-3 rounded-lg bg-white/70 px-3 py-2">
                <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">Toast</p>
                <p class="mt-1 text-xs font-bold text-on-surface">${message.toast}</p>
              </div>
              <button
                class="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary transition-all active:scale-95"
                data-notification-example-id="${message.id}"
                type="button"
              >
                <span class="material-symbols-outlined text-sm">notifications</span>
                Send Sample
              </button>
            </article>
          `)
          .join("");

        notificationListEl.querySelectorAll("[data-notification-example-id]").forEach((button) => {
          button.addEventListener("click", () => {
            const message = notificationExamples.find((item) => item.id === button.dataset.notificationExampleId);
            if (!message) return;
            toast(message.toast);
            if (getNotificationsEnabled() && Notification.permission === "granted") {
              showBrowserNotification(message.title, message.body);
            }
          });
        });
      }

      suggestions.forEach((suggestion) => {
        if (!suggestion.position) return;
        const marker = new googleMaps.Marker({
          map,
          position: suggestion.position,
          icon: createSuggestionMarkerIcon(googleMaps),
          title: suggestion.title,
        });

        marker.addListener("click", () => {
          setAdminTab("suggestions");
          renderSuggestionSummary(suggestion);
          map.panTo(suggestion.position);
          map.setZoom(14);
          infoWindow.setContent(
            `<div style="min-width:190px"><strong>${suggestion.title}</strong><br>${suggestion.reason}<br><br>${suggestion.nextStep}</div>`
          );
          infoWindow.open({anchor: marker, map});
        });
      });

      renderSummary(topZone);

      zoomInButton?.addEventListener("click", () => map.setZoom(map.getZoom() + 1));
      zoomOutButton?.addEventListener("click", () => map.setZoom(map.getZoom() - 1));
      resetButton?.addEventListener("click", () => {
        map.panTo({lat: 35.6762, lng: 139.6503});
        map.setZoom(11);
      });
      focusButton?.addEventListener("click", () => {
        if (selectedSuggestion?.position) {
          map.panTo(selectedSuggestion.position);
          map.setZoom(14);
          return;
        }
        focusMapOnZone(map, selectedZone);
      });
    })
    .catch(() => {
      zoneNavEl.innerHTML = `
        <div class="rounded-[1.5rem] bg-surface-container-low p-4 border border-slate-200/70">
          <p class="text-xs font-semibold text-on-surface-variant">Admin map ready</p>
          <p class="mt-2 text-sm font-bold text-on-surface">Live zone data could not be loaded.</p>
          <p class="mt-2 text-xs text-on-surface-variant">Check API key or user token.</p>
        </div>
      `;
      if (suggestionListEl) {
        suggestionListEl.innerHTML = `
          <div class="rounded-[1.5rem] bg-surface-container-low p-4 border border-slate-200/70">
            <p class="text-xs font-semibold text-on-surface-variant">Suggestions unavailable</p>
            <p class="mt-2 text-sm font-bold text-on-surface">Low-coverage suggestions need live zone data.</p>
            <p class="mt-2 text-xs text-on-surface-variant">Check API key or user token.</p>
          </div>
        `;
      }
      if (notificationListEl) {
        notificationListEl.innerHTML = `
          <div class="rounded-[1.5rem] bg-surface-container-low p-4 border border-slate-200/70">
            <p class="text-xs font-semibold text-on-surface-variant">Messages unavailable</p>
            <p class="mt-2 text-sm font-bold text-on-surface">Notification examples need live zone data.</p>
            <p class="mt-2 text-xs text-on-surface-variant">Check API key or user token.</p>
          </div>
        `;
      }
      toast("Admin map loaded without live zone data.");
    });
}

function wireAdminZone() {
  const mapNode = document.getElementById("zone-map-canvas");
  if (!mapNode) return;

  const subtitleEl = document.getElementById("zone-subtitle");
  const titleEl = document.getElementById("zone-title");
  const sectorEl = document.getElementById("zone-sector");
  const summaryEl = document.getElementById("zone-summary");
  const refillSpotsEl = document.getElementById("zone-refill-spots");
  const refillDeltaEl = document.getElementById("zone-refill-delta");
  const partnerCafesEl = document.getElementById("zone-partner-cafes");
  const partnerDeltaEl = document.getElementById("zone-partner-delta");
  const retentionValueEl = document.getElementById("zone-retention-value");
  const retentionBarEl = document.getElementById("zone-retention-bar");
  const successValueEl = document.getElementById("zone-success-value");
  const successBarEl = document.getElementById("zone-success-bar");
  const discoveryValueEl = document.getElementById("zone-discovery-value");
  const discoveryBarEl = document.getElementById("zone-discovery-bar");
  const nudgePreviewEl = document.getElementById("zone-nudge-preview");
  const nudgeImpactEl = document.getElementById("zone-nudge-impact");
  const impactEstimateEl = document.getElementById("zone-impact-estimate");
  const primaryActionEl = document.getElementById("zone-primary-action");
  const closeButton = document.getElementById("zone-close-button");

  Promise.all([getAdminConfig(), getAdminAnalytics()])
    .then(async ([config, analytics]) => {
      const googleMaps = await loadGoogleMaps(config.gmApiKey);
      const requestedZoneId = getZoneFromQuery();
      const zones = getAnalyticsZones(analytics);
      const zone = zones.find((item) => item.id === requestedZoneId) || analytics.topZone || zones[0];
      if (!zone) return;

      updateZoneQuery(zone.id);

      const map = new googleMaps.Map(mapNode, {
        center: zone.center,
        zoom: 13,
        disableDefaultUI: true,
      });

      new googleMaps.Circle({
        strokeColor: "#fb5151",
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: "#fb5151",
        fillOpacity: 0.2,
        map,
        center: zone.center,
        radius: Math.max(260, zone.radiusMeters),
      });

      (analytics.taps || []).forEach((tap) => {
        const position = {lat: Number(tap.latitude), lng: Number(tap.longitude)};
        const withinZone = zone.radiusMeters
          ? haversineDistance(zone.center, position) <= Math.max(320, zone.radiusMeters * 1.15)
          : false;

        if (!withinZone) return;

        new googleMaps.Marker({
          map,
          position,
          icon: createAdminMarkerIcon(googleMaps),
          title: tap.name || "Refill station",
        });
      });

      const retention = Math.max(20, Math.round(zone.stationCount * 4 + zone.nearbyCafeCount * 2));
      const success = Math.max(12, Math.min(88, Math.round(100 - zone.avgWalkMeters / 8)));
      const discovery = Math.max(22, Math.min(95, Math.round(zone.densityScore * 0.9)));

      if (subtitleEl) subtitleEl.textContent = `${zone.name} • Live Diagnostics`;
      if (titleEl) titleEl.textContent = zone.name;
      if (sectorEl) sectorEl.textContent = `Grid Sector ${zone.id.toUpperCase()}`;
      if (summaryEl) summaryEl.textContent = zone.diagnosis;
      if (refillSpotsEl) refillSpotsEl.textContent = formatNumber(zone.stationCount);
      if (refillDeltaEl) refillDeltaEl.innerHTML = `<span class="material-symbols-outlined text-xs" data-icon="arrow_downward">arrow_downward</span> live`;
      if (partnerCafesEl) partnerCafesEl.textContent = formatNumber(zone.nearbyCafeCount);
      if (partnerDeltaEl) partnerDeltaEl.innerHTML = `<span class="material-symbols-outlined text-xs" data-icon="arrow_upward">arrow_upward</span> live`;
      if (retentionValueEl) retentionValueEl.textContent = formatPercent(retention);
      if (retentionBarEl) retentionBarEl.style.width = `${retention}%`;
      if (successValueEl) successValueEl.textContent = formatPercent(success);
      if (successBarEl) successBarEl.style.width = `${success}%`;
      if (discoveryValueEl) discoveryValueEl.textContent = formatPercent(discovery);
      if (discoveryBarEl) discoveryBarEl.style.width = `${discovery}%`;
      if (nudgePreviewEl) nudgePreviewEl.textContent = `"${zone.nudgePreview}"`;
      if (nudgeImpactEl) nudgeImpactEl.textContent = `Impacting ${formatNumber(zone.stationCount * 120)} users currently`;
      if (impactEstimateEl) impactEstimateEl.textContent = `~${formatNumber(zone.impactEstimate)}`;
      if (primaryActionEl) primaryActionEl.textContent = zone.actions[0] || "Implement Strategic Expansion";

      closeButton?.addEventListener("click", () => {
        window.location.href = "/admin.html";
      });

      primaryActionEl?.addEventListener("click", () => {
        toast(zone.actions.join(" • "));
      });
    })
    .catch(() => {
      toast("Zone page loaded without live diagnostics.");
    });
}

function haversineDistance(from, to) {
  const earthRadiusMeters = 6371000;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

injectModeSwitch();
renderConsumerNav();
window.addEventListener("hashchange", renderConsumerNav);
setupNotificationPermissionPrompt();
monitorRedZones();
autoPromptRedZoneNotification();

if (page === "consumer-map") wireConsumerMap();
if (page === "consumer-refill") wireRefillPage();
if (page === "consumer-growth") wireGrowthPage();
if (page === "consumer-profile") wireProfilePage();
if (page === "admin-map") wireAdminMap();
if (page === "admin-zone") wireAdminZone();
