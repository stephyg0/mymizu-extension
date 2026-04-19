const stations = [
  {
    id: "shibuya-stream",
    name: "Shibuya Stream Fountain",
    type: "Recommended",
    subtype: "Transit hub fountain",
    distance: "150m",
    distanceValue: 150,
    x: 52,
    y: 50,
    recommended: true,
    imageCaption: "Main entrance fountain",
    imageTheme: "linear-gradient(135deg, rgba(100, 194, 252, 0.42), rgba(255, 255, 255, 0.14))",
    instructions: [
      "Walk to the lower plaza beside the escalator.",
      "Use the blue touchless sensor to start the flow.",
      "Tilt your bottle slightly for the cleanest refill."
    ],
    tags: ["Filtered", "Cold water", "Accessible", "Indoor"],
    gallery: ["Main entrance", "Sensor tap", "Wayfinding sign"],
    saveYen: 150
  },
  {
    id: "green-bean",
    name: "Green Bean Sanctuary",
    type: "Recommended",
    subtype: "Cafe partner",
    distance: "250m",
    distanceValue: 250,
    x: 42,
    y: 38,
    recommended: true,
    imageCaption: "Cafe refill bar",
    imageTheme: "linear-gradient(135deg, rgba(255, 200, 128, 0.44), rgba(255, 255, 255, 0.12))",
    instructions: [
      "Ask the front counter for the refill tap.",
      "Refill at the self-service stainless dispenser.",
      "Enjoy the station unlock after your first visit."
    ],
    tags: ["Cafe partner", "Chilled", "Great reviews"],
    gallery: ["Counter refill tap", "Cafe seating", "Street entrance"],
    saveYen: 150
  },
  {
    id: "ueno-hub",
    name: "Ueno Park Hydration Hub",
    type: "Nearby",
    subtype: "Public station",
    distance: "400m",
    distanceValue: 400,
    x: 63,
    y: 30,
    recommended: false,
    imageCaption: "Park-side station",
    imageTheme: "linear-gradient(135deg, rgba(0, 98, 140, 0.24), rgba(255, 200, 128, 0.2))",
    instructions: [
      "Follow the park pathway toward the central lawn.",
      "Press the silver button once to start the refill.",
      "Use the side tray if you need to rest your bottle."
    ],
    tags: ["Free access", "Outdoor", "Family friendly"],
    gallery: ["Park path", "Station close-up", "Shade canopy"],
    saveYen: 140
  },
  {
    id: "ginza-loop",
    name: "Ginza Loop Bottle Spot",
    type: "Nearby",
    subtype: "Retail refill counter",
    distance: "520m",
    distanceValue: 520,
    x: 70,
    y: 60,
    recommended: false,
    imageCaption: "Retail lobby refill point",
    imageTheme: "linear-gradient(135deg, rgba(255, 255, 255, 0.22), rgba(100, 194, 252, 0.34))",
    instructions: [
      "Enter the lobby and head to the eco information desk.",
      "The refill spout is next to the bottle-cleaning station."
    ],
    tags: ["Indoor", "Bottle rinse", "Quiet"],
    gallery: ["Lobby view", "Refill counter", "Bottle rinse"],
    saveYen: 160
  }
];

const zones = [
  {
    id: "shibuya-crossing",
    name: "Shibuya Crossing",
    severity: "High priority",
    summary: "High consumption, low refill usage, and short dwell time around convenience clusters.",
    signals: [
      { label: "Refill stations", value: "4" },
      { label: "Nearby cafes", value: "12" },
      { label: "Avg. refill rate", value: "18%" },
      { label: "Foot traffic", value: "Very high" }
    ],
    diagnosis:
      "Users pass through quickly, buy bottled drinks nearby, and often do not realize the closest refill point is inside the station concourse.",
    actions: ["Send timed nudges during commute peaks", "Add one visible plaza refill point"],
    impact: "~5,000 bottles/month reduction",
    preview: "Refill 30s away in Shibuya Station. Skip a bottle and save ¥150.",
    x: 48,
    y: 40,
    w: 180,
    h: 140
  },
  {
    id: "asakusa-riverside",
    name: "Asakusa Riverside",
    severity: "Medium priority",
    summary: "Tourist-heavy zone with seasonal spikes and too few refill prompts near waterfront routes.",
    signals: [
      { label: "Refill stations", value: "3" },
      { label: "Nearby cafes", value: "7" },
      { label: "Avg. refill rate", value: "26%" },
      { label: "Foot traffic", value: "High" }
    ],
    diagnosis:
      "Tourists tend to purchase drinks before boarding routes. Wayfinding is weak and the nearest refill point feels off-path.",
    actions: ["Push walking-route nudges near the river", "Partner with two cafe counters"],
    impact: "~3,100 bottles/month reduction",
    preview: "Passing Senso-ji? Refill on the river route in 1 minute and save ¥150.",
    x: 72,
    y: 28,
    w: 160,
    h: 120
  },
  {
    id: "minato-office",
    name: "Minato Office Belt",
    severity: "High priority",
    summary: "Dense weekday demand with office workers relying on vending machines despite nearby refill access.",
    signals: [
      { label: "Refill stations", value: "5" },
      { label: "Nearby cafes", value: "10" },
      { label: "Avg. refill rate", value: "21%" },
      { label: "Foot traffic", value: "High weekdays" }
    ],
    diagnosis:
      "The refill network exists, but office workers default to vending machines because the stations are tucked inside private lobbies and not promoted at street level.",
    actions: ["Send lunch-hour reminders", "Install a street-facing refill point"],
    impact: "~4,400 bottles/month reduction",
    preview: "Lunch break refill nearby. One stop now saves ¥150 and one bottle today.",
    x: 66,
    y: 66,
    w: 190,
    h: 130
  }
];

const rewardUnlocks = [
  { threshold: 1, name: "Dew Drop Accent" },
  { threshold: 3, name: "Aqua Badge" },
  { threshold: 5, name: "Leaf Charm" },
  { threshold: 7, name: "Golden Pot" }
];

const state = {
  mode: "consumer",
  selectedStationId: stations[0].id,
  selectedZoneId: zones[0].id,
  refills: 3,
  visitedStations: new Set(["shibuya-stream", "green-bean"]),
  userPosition: { x: 48, y: 54 }
};

const els = {
  modeButtons: document.querySelectorAll(".mode-button"),
  views: document.querySelectorAll(".view"),
  stationMarkers: document.getElementById("station-markers"),
  stationStrip: document.getElementById("station-strip"),
  detailName: document.getElementById("detail-name"),
  detailDistance: document.getElementById("detail-distance"),
  detailImage: document.getElementById("detail-image"),
  detailImageCaption: document.getElementById("detail-image-caption"),
  instructionList: document.getElementById("instruction-list"),
  detailTags: document.getElementById("detail-tags"),
  galleryRow: document.getElementById("gallery-row"),
  refillCount: document.getElementById("refill-count"),
  moneySaved: document.getElementById("money-saved"),
  unlockCount: document.getElementById("unlock-count"),
  rewardLevel: document.getElementById("reward-level"),
  rewardProgress: document.getElementById("reward-progress"),
  progressCopy: document.getElementById("progress-copy"),
  unlockList: document.getElementById("unlock-list"),
  plantStage: document.getElementById("plant-stage"),
  liveNudge: document.getElementById("live-nudge"),
  notificationStatus: document.getElementById("notification-status"),
  userPulse: document.getElementById("user-pulse"),
  simulateNudge: document.getElementById("simulate-nudge"),
  simulateWalk: document.getElementById("simulate-walk"),
  centerMap: document.getElementById("center-map"),
  directionsButton: document.getElementById("directions-button"),
  feedButton: document.getElementById("feed-button"),
  zoneOverlays: document.getElementById("zone-overlays"),
  adminStationPoints: document.getElementById("admin-station-points"),
  zoneName: document.getElementById("zone-name"),
  zoneSeverity: document.getElementById("zone-severity"),
  zoneSummary: document.getElementById("zone-summary"),
  zoneSignals: document.getElementById("zone-signals"),
  zoneDiagnosis: document.getElementById("zone-diagnosis"),
  zoneActions: document.getElementById("zone-actions"),
  zoneImpact: document.getElementById("zone-impact"),
  zoneNudgePreview: document.getElementById("zone-nudge-preview")
};

function currentStation() {
  return stations.find((station) => station.id === state.selectedStationId);
}

function currentZone() {
  return zones.find((zone) => zone.id === state.selectedZoneId);
}

function renderMode() {
  els.modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === state.mode);
  });

  els.views.forEach((view) => {
    view.classList.toggle("active", view.dataset.view === state.mode);
  });
}

function renderStations() {
  els.stationMarkers.innerHTML = "";
  els.stationStrip.innerHTML = "";

  stations.forEach((station) => {
    const marker = document.createElement("button");
    marker.className = `station-marker${station.recommended ? " recommended" : ""}${
      station.id === state.selectedStationId ? " active" : ""
    }`;
    marker.style.left = `${station.x}%`;
    marker.style.top = `${station.y}%`;
    marker.title = station.name;
    marker.innerHTML = '<span class="marker-dot"></span>';
    marker.addEventListener("click", () => {
      state.selectedStationId = station.id;
      renderStations();
      renderStationDetail();
    });
    els.stationMarkers.appendChild(marker);

    const card = document.createElement("button");
    card.className = `station-card${station.recommended ? " recommended" : ""}${
      station.id === state.selectedStationId ? " active" : ""
    }`;
    card.innerHTML = `
      <div class="station-badge">
        <span class="material-symbols-outlined fill-icon">water_drop</span>
        ${station.distance}
      </div>
      <p class="station-type">${station.subtype}</p>
      <p class="station-name">${station.name}</p>
      <div class="station-meta">
        <span>${station.type}</span>
        <span>•</span>
        <span>Save ¥${station.saveYen}</span>
      </div>
    `;
    card.addEventListener("click", () => {
      state.selectedStationId = station.id;
      renderStations();
      renderStationDetail();
    });
    els.stationStrip.appendChild(card);
  });
}

function renderStationDetail() {
  const station = currentStation();
  els.detailName.textContent = station.name;
  els.detailDistance.textContent = `${station.distance} away`;
  els.detailImage.style.background = station.imageTheme;
  els.detailImageCaption.textContent = station.imageCaption;

  els.instructionList.innerHTML = "";
  station.instructions.forEach((instruction) => {
    const li = document.createElement("li");
    li.textContent = instruction;
    els.instructionList.appendChild(li);
  });

  els.detailTags.innerHTML = "";
  station.tags.forEach((tag) => {
    const tagEl = document.createElement("div");
    tagEl.className = "tag";
    tagEl.textContent = tag;
    els.detailTags.appendChild(tagEl);
  });

  els.galleryRow.innerHTML = "";
  station.gallery.forEach((label, index) => {
    const tile = document.createElement("div");
    tile.className = "gallery-tile";
    tile.style.background = index % 2 === 0 ? station.imageTheme : "linear-gradient(135deg, rgba(255, 200, 128, 0.36), rgba(255,255,255,0.14))";
    tile.innerHTML = `<div class="gallery-label">${label}</div>`;
    els.galleryRow.appendChild(tile);
  });
}

function renderRewards() {
  const level = Math.min(4, Math.floor(state.refills / 2) + 1);
  const nextUnlock = rewardUnlocks.find((unlock) => unlock.threshold > state.refills);
  const unlocked = rewardUnlocks.filter((unlock) => unlock.threshold <= state.refills);
  const previousThreshold = rewardUnlocks
    .filter((unlock) => unlock.threshold <= state.refills)
    .slice(-1)[0]?.threshold ?? 0;
  const upcomingThreshold = nextUnlock?.threshold ?? rewardUnlocks[rewardUnlocks.length - 1].threshold;
  const span = Math.max(1, upcomingThreshold - previousThreshold);
  const progressValue = Math.min(100, ((state.refills - previousThreshold) / span) * 100);

  els.refillCount.textContent = `${state.refills}`;
  els.moneySaved.textContent = `¥${state.refills * 150}`;
  els.unlockCount.textContent = `${unlocked.length} items`;
  els.rewardLevel.textContent = `Level ${level}`;
  els.rewardProgress.style.width = `${progressValue}%`;
  els.progressCopy.textContent = nextUnlock
    ? `${nextUnlock.threshold - state.refills} refill${nextUnlock.threshold - state.refills === 1 ? "" : "s"} to ${nextUnlock.name}`
    : "All lightweight rewards unlocked";
  els.plantStage.className = `plant-stage level-${level}`;

  els.unlockList.innerHTML = "";
  rewardUnlocks.forEach((unlock) => {
    const pill = document.createElement("div");
    pill.className = "unlock-pill";
    pill.textContent = unlock.threshold <= state.refills ? `Unlocked: ${unlock.name}` : `Next: ${unlock.name}`;
    pill.style.background =
      unlock.threshold <= state.refills ? "rgba(100, 194, 252, 0.14)" : "var(--surface-low)";
    els.unlockList.appendChild(pill);
  });
}

function renderZones() {
  els.zoneOverlays.innerHTML = "";
  zones.forEach((zone) => {
    const hotspot = document.createElement("button");
    hotspot.className = `zone-hotspot${zone.id === state.selectedZoneId ? " active" : ""}`;
    hotspot.style.left = `${zone.x}%`;
    hotspot.style.top = `${zone.y}%`;
    hotspot.style.width = `${zone.w}px`;
    hotspot.style.height = `${zone.h}px`;
    hotspot.style.opacity = zone.id === state.selectedZoneId ? "1" : "0.8";
    hotspot.title = zone.name;
    hotspot.addEventListener("click", () => {
      state.selectedZoneId = zone.id;
      renderZones();
      renderZonePanel();
    });
    els.zoneOverlays.appendChild(hotspot);
  });
}

function renderAdminStations() {
  els.adminStationPoints.innerHTML = "";
  stations.forEach((station, index) => {
    const point = document.createElement("div");
    point.className = `admin-station-point${index === 1 ? " cafe" : ""}`;
    point.style.left = `${station.x}%`;
    point.style.top = `${station.y}%`;
    point.title = station.name;
    els.adminStationPoints.appendChild(point);
  });
}

function renderZonePanel() {
  const zone = currentZone();
  els.zoneName.textContent = zone.name;
  els.zoneSeverity.textContent = zone.severity;
  els.zoneSummary.textContent = zone.summary;
  els.zoneDiagnosis.textContent = zone.diagnosis;
  els.zoneImpact.textContent = zone.impact;

  els.zoneSignals.innerHTML = "";
  zone.signals.forEach((signal) => {
    const card = document.createElement("div");
    card.className = "signal-card";
    card.innerHTML = `<span>${signal.label}</span><strong>${signal.value}</strong>`;
    els.zoneSignals.appendChild(card);
  });

  els.zoneActions.innerHTML = "";
  zone.actions.forEach((action) => {
    const actionEl = document.createElement("div");
    actionEl.className = "action-pill";
    actionEl.textContent = action;
    els.zoneActions.appendChild(actionEl);
  });

  els.zoneNudgePreview.innerHTML = `
    <div class="preview-icon">
      <span class="material-symbols-outlined fill-icon">notifications</span>
    </div>
    <div>
      <p class="banner-title">User-facing example</p>
      <p class="banner-copy">${zone.preview}</p>
    </div>
  `;
}

function pushNotification(message, subcopy) {
  els.liveNudge.querySelector(".banner-title").textContent = message;
  els.liveNudge.querySelector(".banner-copy").textContent = subcopy;
  els.notificationStatus.querySelector("span:last-child").textContent = "Mock notification triggered";
}

function moveUserNearStation(station) {
  const offsetX = Math.max(6, station.x - 4);
  const offsetY = Math.min(90, station.y + 6);
  state.userPosition = { x: offsetX, y: offsetY };
  els.userPulse.style.left = `${state.userPosition.x}%`;
  els.userPulse.style.top = `${state.userPosition.y}%`;
}

function simulateNearestNotification() {
  const station = currentStation();
  moveUserNearStation(station);
  pushNotification(`Refill ${Math.round(station.distanceValue / 5)}s away`, `Save ¥${station.saveYen} at ${station.name}`);
}

function simulateAreaNotification() {
  const zone = currentZone();
  pushNotification("High-impact area reached", `Backend trigger matched ${zone.name}. Nudge preview updated for admins only.`);
}

function feedCharacter() {
  const station = currentStation();
  state.refills += 1;
  state.visitedStations.add(station.id);
  renderRewards();
  pushNotification("Sprout fed", `${station.name} added one refill and a lightweight unlock.`);
}

function attachEvents() {
  els.modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      renderMode();
    });
  });

  els.simulateNudge.addEventListener("click", simulateNearestNotification);
  els.simulateWalk.addEventListener("click", simulateAreaNotification);
  els.centerMap.addEventListener("click", () => moveUserNearStation(currentStation()));
  els.feedButton.addEventListener("click", feedCharacter);
  els.directionsButton.addEventListener("click", () => {
    const station = currentStation();
    pushNotification("Directions opened", `Routing to ${station.name}.`);
  });
}

function init() {
  renderMode();
  renderStations();
  renderStationDetail();
  renderRewards();
  renderZones();
  renderAdminStations();
  renderZonePanel();
  attachEvents();

  setInterval(() => {
    const nearestRecommended = stations.find((station) => station.recommended) ?? stations[0];
    pushNotification(
      `Refill ${Math.max(20, Math.round(nearestRecommended.distanceValue / 6))}s away`,
      `Save ¥${nearestRecommended.saveYen} near ${nearestRecommended.name}`
    );
  }, 12000);
}

init();
