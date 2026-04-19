import React, { useEffect, useMemo, useRef, useState } from "react";
import GoogleMapReact from "google-map-react";
import axios from "axios";
import debounce from "lodash.debounce";
import classnames from "classnames";
import { IntlProvider } from "react-intl";

import i18nConfig from "./i18nConfig";
import { transformCardData } from "./utils/transformCardData";
import { Modal } from "./components/Modal";
import { Marker } from "./components/Marker";
import { CurrentLocationIcon } from "./components/CurrentLocationIcon";
import { Search } from "./components/Search";
import { SearchResults } from "./components/SearchResults";
import googleMapAPI from "../utils/googlemaps";
import CurrentLocationButton from "./components/Buttons/CurrentLocationButton";
import getSlug from "./utils/getSlug";
import { LANG_PREF_KEY } from "./constants";

const translations = {
  en: require("./translations/en.json"),
  ja: require("./translations/ja.json"),
};

const USER_TOKEN_KEY = "userToken";
const USER_TOKEN_SET_AT = "userTokenSetAt";
const USER_TOKEN_EXPIRES_AT = "userTokenExpiresAt";
const REFILL_SPOT_ROUTE = "/refill/";

function getStoredRefillCount() {
  if (typeof window === "undefined") {
    return 3;
  }

  const value = window.localStorage.getItem("mymizu_refills");
  return Number(value || "3");
}

export function App({ gmApiKey }) {
  const gmDefaultProps = {
    center: {
      lat: 35.662,
      lng: 139.7038,
    },
    zoom: 11,
  };

  const [loading, setLoading] = useState(false);
  const [initialLoad, setInitialLoad] = useState(false);
  const [taps, setTaps] = useState([]);
  const [locale, setLocale] = useState("ja");
  const [detectedLocale, setDetectedLocale] = useState(false);
  const [center, setCenter] = useState(gmDefaultProps.center);
  const [zoom, setZoom] = useState(gmDefaultProps.zoom);
  const [cardData, setCardData] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [results, setResults] = useState([]);
  const [googleMapFn, setGoogleMapFn] = useState();
  const [isSlideUp, setIsSlideUp] = useState(true);
  const [userToken, setUserToken] = useState(null);
  const [showCopyCheck, setShowCopyCheck] = useState(true);
  const [userLatitude, setUserLatitude] = useState(0);
  const [userLongitude, setUserLongitude] = useState(0);
  const [currentLocationLoaded, setCurrentLocationLoaded] = useState(false);

  const queuedTapsRequestRef = useRef(null);
  const ongoingTapsRequestRef = useRef(null);
  const directionsRendererRef = useRef(null);

  const updateLanguage = (language, reload = false) => {
    setDetectedLocale(true);
    setLocale(language);
    axios.defaults.headers.common["Accept-Language"] = language;
    if (reload) {
      location.reload();
    }
  };

  const getUserToken = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/api/authorize");
      const token = res.data.new_token;
      setUserToken(token);
      localStorage.setItem(USER_TOKEN_KEY, token);
      localStorage.setItem(
        USER_TOKEN_EXPIRES_AT,
        new Date(Date.now() + 3600 * 1000 * 24 * 365).toString()
      );
      localStorage.setItem(USER_TOKEN_SET_AT, new Date().toString());
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      setLoading(false);
    } catch (error) {
      setLoading(false);
      console.log("error", error);
    }
  };

  const getInitialTaps = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/get-initial-markers");
      const newTaps = (res.data.taps || []).map((tap) => ({
        ...tap,
        isSearch: false,
      }));
      setTaps(newTaps);
      setInitialLoad(true);
      setLoading(false);
    } catch (error) {
      setInitialLoad(true);
      setLoading(false);
      console.log("error", error);
    }
  };

  const getTapsWhenMapsMoved = async (bounds) => {
    try {
      if (!initialLoad) return;

      setLoading(true);
      const { nw, se } = bounds;
      const res = await axios.get(
        `/get-marker-moving-map?c1=${nw.lat}&c2=${nw.lng}&c3=${se.lat}&c4=${se.lng}`
      );

      const incomingTaps = res.data.taps || [];
      const knownTapIds = new Set(taps.map((tap) => tap.id));
      const newTaps = incomingTaps.filter((tap) => !knownTapIds.has(tap.id));
      setTaps((currentTaps) => [...currentTaps, ...newTaps]);
      setLoading(false);
    } catch (error) {
      setLoading(false);
      console.log(error);
    }
  };

  const fetchQueuedTapsRequestIfAllowed = () => {
    if (queuedTapsRequestRef.current && !ongoingTapsRequestRef.current) {
      ongoingTapsRequestRef.current = queuedTapsRequestRef.current;
      queuedTapsRequestRef.current = null;
      getTapsWhenMapsMoved(ongoingTapsRequestRef.current).then(() => {
        ongoingTapsRequestRef.current = null;
        fetchQueuedTapsRequestIfAllowed();
      });
    }
  };

  const distanceBetween = (from, to) => {
    const toRadians = (value) => (value * Math.PI) / 180;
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

  const findNearestTap = (origin) => {
    if (!taps.length) return null;

    return taps.reduce((closestTap, tap) => {
      const currentDistance = distanceBetween(origin, {
        lat: Number(tap.latitude),
        lng: Number(tap.longitude),
      });

      if (!closestTap || currentDistance < closestTap.distance) {
        return { tap, distance: currentDistance };
      }

      return closestTap;
    }, null);
  };

  const clearDirections = () => {
    if (directionsRendererRef.current) {
      directionsRendererRef.current.setDirections({ routes: [] });
    }
  };

  const drawRouteToTap = (origin, tap) => {
    if (!googleMapFn?.maps || !googleMapFn?.map) return;

    const directionsService = new googleMapFn.maps.DirectionsService();
    const destination = {
      lat: Number(tap.latitude),
      lng: Number(tap.longitude),
    };

    if (!directionsRendererRef.current) {
      directionsRendererRef.current = new googleMapFn.maps.DirectionsRenderer({
        suppressMarkers: false,
        polylineOptions: {
          strokeColor: "#00628c",
          strokeOpacity: 0.9,
          strokeWeight: 5,
        },
      });
      directionsRendererRef.current.setMap(googleMapFn.map);
    }

    directionsService.route(
      {
        origin,
        destination,
        travelMode: googleMapFn.maps.TravelMode.WALKING,
      },
      (result, status) => {
        if (status === "OK" && result) {
          directionsRendererRef.current.setDirections(result);
          const bounds = new googleMapFn.maps.LatLngBounds();
          bounds.extend(origin);
          bounds.extend(destination);
          googleMapFn.map.fitBounds(bounds, 80);
        } else {
          clearDirections();
          googleMapFn.map.panTo(origin);
          googleMapFn.map.setZoom(16);
        }
      }
    );
  };

  const enqueueTapsRequest = (region) => {
    queuedTapsRequestRef.current = region.bounds;
    fetchQueuedTapsRequestIfAllowed();
  };

  const openTap = (tap) => {
    const path = `/refill/${locale}/${tap.slug}`;
    document.title = `${tap.name} - mymizu`;
    window.history.pushState(`refillSpot${tap.id}`, "", path);
    setCardData(transformCardData(tap, locale));
    setShowCopyCheck(true);
    setCenter({ lat: tap.latitude, lng: tap.longitude });
  };

  const onMarkerClick = (key, childProps) => {
    if (childProps.id === "current_location_icon") return;
    openTap(childProps.tap);
  };

  const handleCloseModal = () => {
    setCardData(null);
    window.history.pushState({}, "", "/");
  };

  const searchResultCallback = (nextResults) => {
    setResults(nextResults || []);
  };

  const handleSearchQuery = (query) => {
    if (googleMapFn) {
      googleMapFn.search(query, searchResultCallback);
    }
  };

  const handleReset = () => {
    setResults([]);
  };

  const handleResultClick = (result) => {
    const { location } = result.geometry;
    googleMapFn.map.setCenter(result.geometry.location);
    setCenter({ lat: location.lat(), lng: location.lng() });
    setResults([]);
  };

  const getGeoLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((position) => {
        const slug = getSlug(REFILL_SPOT_ROUTE);
        if (slug !== "") {
          setCenter({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          setZoom(16);
        }
        setUserLatitude(position.coords.latitude);
        setUserLongitude(position.coords.longitude);
        setCurrentLocationLoaded(true);
      });
    }
  };

  const buttonResetLocation = () => {
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition((position) => {
      const origin = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };

      setUserLatitude(origin.lat);
      setUserLongitude(origin.lng);
      setCurrentLocationLoaded(true);
      setCenter(origin);
      setZoom(16);

      const nearest = findNearestTap(origin);
      if (nearest?.tap) {
        openTap(nearest.tap);
        drawRouteToTap(origin, nearest.tap);
      } else {
        clearDirections();
      }
    });
  };

  const featuredTaps = useMemo(() => {
    const sorted = [...taps].sort((a, b) => {
      if ((a.category_id === 4) !== (b.category_id === 4)) {
        return a.category_id === 4 ? -1 : 1;
      }
      const aName = a?.name || "";
      const bName = b?.name || "";
      return aName.localeCompare(bName);
    });
    return sorted.slice(0, 6);
  }, [taps]);

  const highlightTap = featuredTaps[0];

  const handleMapTab = () => {
    clearDirections();
    setCardData(null);
    setCenter(gmDefaultProps.center);
    setZoom(gmDefaultProps.zoom);
    window.history.pushState({}, "", "/");
  };

  const handleRefillTab = () => {
    window.location.href = "/refill.html";
  };

  useEffect(() => {
    getGeoLocation();
  }, []);

  useEffect(() => {
    return () => {
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null);
      }
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(USER_TOKEN_KEY);
    if (token) {
      setUserToken(token);
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      return;
    }
    getUserToken();
  }, []);

  useEffect(() => {
    const language = window.navigator.userLanguage || window.navigator.language;
    const preferredLanguage = localStorage.getItem(LANG_PREF_KEY);
    if (preferredLanguage) {
      updateLanguage(preferredLanguage);
      return;
    }
    if (language.includes("en")) {
      updateLanguage("en");
    } else if (language.includes("ja")) {
      updateLanguage("ja");
    } else {
      updateLanguage(i18nConfig.defaultLocale);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(LANG_PREF_KEY, locale);
  }, [locale]);

  useEffect(() => {
    if (!taps.length && !initialLoad && locale && userToken) {
      getInitialTaps();
    }
  }, [taps.length, initialLoad, locale, userToken]);

  useEffect(() => {
    if (!userToken) return;

    const slug = getSlug(REFILL_SPOT_ROUTE);
    if (!slug) return;

    const loadRefillSpot = async () => {
      const res = await axios.get(`/get-refill-spot/${slug}`);
      setCardData(transformCardData(res.data, locale));
      document.title = `${res.data.name} - mymizu`;
      setTaps((currentTaps) => {
        if (currentTaps.some((tap) => tap.id === res.data.id)) {
          return currentTaps;
        }
        return [...currentTaps, res.data];
      });
      setInitialLoad(true);
      setCenter({
        lat: res?.data?.latitude ?? gmDefaultProps.center.lat,
        lng: res?.data?.longitude ?? gmDefaultProps.center.lng,
      });
      setZoom(16);
    };

    loadRefillSpot();
  }, [userToken, locale]);

  return (
    <IntlProvider
      messages={translations[locale]}
      locale={locale}
      defaultLocale={i18nConfig.defaultLocale}
    >
      <div className="mymizu-fluid-app">
        <div className="mode-toggle">
          <a className="active" href="/">
            Consumer
          </a>
          <a href="/admin.html">Admin</a>
        </div>
        <div className="consumer-language">
          {locale !== "ja" && (
            <button onClick={() => updateLanguage("ja", true)}>日本語</button>
          )}
          {locale !== "en" && (
            <button onClick={() => updateLanguage("en", true)}>English</button>
          )}
        </div>

        <div className="fluid-map-stage">
          <div className="fluid-map-bg" />

          <div className="consumer-topbar">
            <div className="consumer-brand">
              <div className="consumer-brand-mark">
                <img alt="mymizu" src="/public/images/logo.svg" />
              </div>
            </div>
          </div>

          <Search results={results} onSearch={handleSearchQuery} onReset={handleReset} />
          {results.length > 0 && (
            <SearchResults results={results} onSearchResultClick={handleResultClick} />
          )}

          <CurrentLocationButton onClick={buttonResetLocation} />

          <div className="consumer-map-frame">
            {detectedLocale && userToken && (
              <GoogleMapReact
                bootstrapURLKeys={{
                  key: gmApiKey,
                  language: locale,
                  region: locale,
                  libraries: ["places"],
                }}
                center={center}
                zoom={zoom}
                onChange={enqueueTapsRequest}
                defaultCenter={gmDefaultProps.center}
                defaultZoom={gmDefaultProps.zoom}
                onGoogleApiLoaded={({ map, maps }) => {
                  setGoogleMapFn(googleMapAPI(map, maps));
                }}
                yesIWantToUseGoogleMapApiInternals
                onChildClick={onMarkerClick}
                options={{
                  fullscreenControl: false,
                }}
              >
                {taps.map((tap) => (
                  <Marker
                    key={tap.id}
                    lat={tap.latitude}
                    lng={tap.longitude}
                    category={tap.category_id}
                    tap={tap}
                    isSearch={tap.isSearch}
                  />
                ))}
                {currentLocationLoaded && (
                  <CurrentLocationIcon
                    lat={userLatitude}
                    lng={userLongitude}
                    id="current_location_icon"
                  />
                )}
              </GoogleMapReact>
            )}
          </div>

          <nav className="mymizu-consumer-nav" aria-label="Primary">
            <button className="mymizu-consumer-nav__item is-active" onClick={handleMapTab} type="button">
              <span className="bi bi-map mymizu-consumer-nav__icon" />
              <span className="mymizu-consumer-nav__label">Map</span>
            </button>
            <button className="mymizu-consumer-nav__item" onClick={handleRefillTab} type="button">
              <span className="bi bi-cup-straw mymizu-consumer-nav__icon" />
              <span className="mymizu-consumer-nav__label">Refill</span>
            </button>
            <a className="mymizu-consumer-nav__item" href="/profile.html">
              <span className="bi bi-person mymizu-consumer-nav__icon" />
              <span className="mymizu-consumer-nav__label">Profile</span>
            </a>
          </nav>

          {cardData && (
            <div
              className={classnames("modal-container", {
                ["modal-container-slide-up"]: isSlideUp,
              })}
            >
              <Modal
                cardData={cardData}
                onClose={handleCloseModal}
                isSlideUp={isSlideUp}
                setIsSlideUp={setIsSlideUp}
                setShareModal={setShowShareModal}
              />
              {showShareModal ? (
                <div className="share-modal-container">
                  <ShareModal
                    data={cardData}
                    setShareModal={setShowShareModal}
                    setShowCopyCheck={setShowCopyCheck}
                    showCopyCheck={showCopyCheck}
                  />
                </div>
              ) : null}
            </div>
          )}

          {loading && (
            <div className="loading-container">
              <div className="loading-indicator">&nbsp;</div>
            </div>
          )}
        </div>
      </div>
    </IntlProvider>
  );
}

function ShareModal(props) {
  const RealShareModal = require("./components/ShareModal").ShareModal;
  return <RealShareModal {...props} />;
}
