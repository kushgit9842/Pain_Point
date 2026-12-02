import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { loadGoogleMaps } from "./utils/loadGoogleMaps";
import escapeHtml from "./utils/escapeHtml";
import VenueCard from "./components/VenueCard";
import Header from "./components/header";
import LocationSelector from "./components/location-selector";
import ParticipantCard from "./components/ParticipantCard";
import VenueTypeSelector from "./components/VenueTypeSelector";
import SegmentedControl from "./components/SegmentedControl";
import SearchRadiusSlider from "./components/SearchRadiusSlider";
import TimeDifferenceSlider from "./components/TimeDifferenceSlider";
import TravelModeSelector from "./components/TravelModeSelector";
import VenueResultsSidebar from "./components/VenueResultsSidebar";
import { Navigation, SlidersHorizontal, Calendar } from "lucide-react";
import MapControls from "./components/MapControls";
import "./MapOverlay.css";
import useTheme from "./hooks/useTheme";
import useMediaQuery from "./hooks/useMediaQuery";
import useDocumentTitle from "./hooks/useDocumentTitle";
import { searchErrorMessage, networkErrorMessage } from "./utils/apiErrors";
import { track } from "./utils/analytics";
import { useAuth } from "./auth/AuthProvider";
import { apiFetch } from "./auth/session";
import { saveTopPicks } from "./utils/topPicks";
import { VENUE_TYPES, CUSTOM_TYPE } from "./constants/searchOptions";
import { PERSON_COLORS } from "./constants/people";
import {
  applyVenueView, DEFAULT_SORT, parseSort, anyPriceAvailable, isPriceSort,
} from "./utils/venueView";
import { customMapStyle } from "./placeCard/mapStyles";

// Main App component
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

const App = (props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();

  // ALL HOOKS AT THE TOP - NEVER AFTER CONDITIONAL RETURNS
  // State variables for input locations, search results, loading status, and errors
  const [showFilters, setShowFilters] = useState(true);
  const [location1, setLocation1] = useState(() => location.state?.loc1 || new URLSearchParams(window.location.search).get('loc1') || "");
  const [location2, setLocation2] = useState(() => location.state?.loc2 || new URLSearchParams(window.location.search).get('loc2') || "");
  // People C and D (optional), from a shared link or the landing page
  const [extraLocations] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const list = Array.isArray(location.state?.extras) ? location.state.extras : [q.get("loc3"), q.get("loc4")];
    return list.filter(Boolean).slice(0, 2);
  });
  const [location1Coords, setLocation1Coords] = useState(null);
  const [location2Coords, setLocation2Coords] = useState(null);
  const [allVenues, setMidwayRestaurants] = useState([]); // everything the server returned
  // The sort can come from a shared link (?sort=price_asc)
  const [sortBy, setSortBy] = useState(() => parseSort(new URLSearchParams(window.location.search).get("sort")));
  const [shareToast, setShareToast] = useState("");
  // Do these places have prices at all? (cafes and restaurants mostly do; hotels and parks do not)
  const priceAvailable = useMemo(() => anyPriceAvailable(allVenues), [allVenues]);

  // The sorted and filtered list that the sidebar and the map both use
  const midwayRestaurants = useMemo(
    () => applyVenueView(allVenues, sortBy),
    [allVenues, sortBy]
  );
  const [loading, setLoading] = useState(false);
  const [noResults, setNoResults] = useState(false); // the search worked but nothing matched
  const [error, setError] = useState("");
  const [invitationDraft, setInvitationDraft] = useState("");
  const [generatingInvitation, setGeneratingInvitation] = useState(false);
  const [invitationError, setInvitationError] = useState("");
  const [searchMode, setSearchMode] = useState(() => location.state?.searchMode || new URLSearchParams(window.location.search).get('searchMode') || "distance");
  const [searchRadius, setSearchRadius] = useState(() => parseInt(location.state?.radius || new URLSearchParams(window.location.search).get('radius') || "2", 10));
  const [timeDifferenceMargin, setTimeDifferenceMargin] = useState(() => parseInt(location.state?.margin || new URLSearchParams(window.location.search).get('margin') || "10", 10));
  const [userLocation, setUserLocation] = useState(null);
  const [showGeolocationPrompt, setShowGeolocationPrompt] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => {
    const queryDate = location.state?.date || new URLSearchParams(window.location.search).get('date');
    if (queryDate) return queryDate;
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [selectedTime, setSelectedTime] = useState(() => {
    const queryTime = location.state?.time || new URLSearchParams(window.location.search).get('time');
    if (queryTime) return queryTime;
    const now = new Date();
    now.setHours(now.getHours() + 1);
    now.setMinutes(0);
    return now.toTimeString().slice(0, 5);
  });
  const [placeType, setPlaceType] = useState(() => location.state?.placeType || new URLSearchParams(window.location.search).get('placeType') || "restaurant");
  // The text typed for "Something else" (only used when placeType is "custom")
  const [searchQuery, setSearchQuery] = useState(() => location.state?.searchQuery || new URLSearchParams(window.location.search).get("q") || "");

  // Browser tab title, e.g. "17 cafes halfway · Midway"
  const venueTypeInfo = placeType === "custom" ? CUSTOM_TYPE : VENUE_TYPES.find((v) => v.id === placeType);
  useDocumentTitle(
    loading
      ? (placeType === "custom" ? "Searching… · Midway" : `Finding ${venueTypeInfo?.plural || "places"}… · Midway`)
      : allVenues.length > 0
        ? (placeType === "custom" ? `${midwayRestaurants.length} results halfway · Midway` : `${midwayRestaurants.length} ${venueTypeInfo?.plural || "places"} halfway · Midway`)
        : "Find places halfway · Midway"
  );
  const [travelMode, setTravelMode] = useState(() => {
    const m = location.state?.travelMode || new URLSearchParams(window.location.search).get('travelMode');
    return ["driving", "walking", "bicycling"].includes(m) ? m : "driving"; // transit is no longer supported
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  const { isDark, toggleTheme } = useTheme();
  const isMobile = useMediaQuery("(max-width: 768px)");

  // Phones: the results open as a full list; this switches to the map and back
  const [mobileView, setMobileView] = useState("list"); // "list" | "map"

  // Width of the results panel on desktop. null = automatic (30% of the screen, 320 to 550px).
  // People can drag the panel's right edge to change it; the choice is remembered.
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("midway-sidebar-width"));
      return saved >= 320 ? saved : null;
    } catch {
      return null;
    }
  });
  const getSidebarPx = () =>
    sidebarWidth
      ? Math.min(sidebarWidth, Math.round(window.innerWidth * 0.8))
      : Math.max(320, Math.min(window.innerWidth * 0.3, 550));
  const commitSidebarWidth = (w) => {
    setSidebarWidth(w);
    try {
      if (w) localStorage.setItem("midway-sidebar-width", String(Math.round(w)));
      else localStorage.removeItem("midway-sidebar-width");
    } catch { /* private mode: the width just resets next visit */ }
  };

  // On mount, if URL has parameters, auto-trigger a search once places wrap loads
  const autoSearchFired = useRef(false);


  // Refs
  const mapRef = useRef(null);
  const location1InputRef = useRef(null);
  const location2InputRef = useRef(null);

  // Map state
  const [map, setMap] = useState(null);
  const [markers, setMarkers] = useState([]);
  const [polylines, setPolylines] = useState([]);
  const [directionsService, setDirectionsService] = useState(null);
  const [directionsRenderer, setDirectionsRenderer] = useState(null);

  // Image viewer state
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [viewerImages, setViewerImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // Library loading state
  const [placesLoaded, setPlacesLoaded] = useState(false);
  const [mapsLoaded, setMapsLoaded] = useState(false);
  const [isDetailedView, setIsDetailedView] = useState(false);
  const [detailedPlaceId, setDetailedPlaceId] = useState(null);

  // Sidebar state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [hoveredVenueId, setHoveredVenueId] = useState(null);

  // Custom Map Controls State
  const [mapType, setMapType] = useState('roadmap');
  const [is3D, setIs3D] = useState(false);

  // Track initial mount to avoid triggering search on first render
  const isInitialMount = useRef(true);

  // Searching: only one search runs at a time, an answer that arrives late is ignored, and a
  // change made while a search is running is searched once that one has finished.
  const searchSeq = useRef(0);
  const searchRunning = useRef(false);
  const searchQueued = useRef(false);
  const handleSearchRef = useRef(null);
  // If Google Maps cannot load we say so (with a Try again button) instead of spinning forever
  const [mapsFailed, setMapsFailed] = useState(false);
  const [mapsAttempt, setMapsAttempt] = useState(0);

  // Load Google Maps once, when this page opens (the landing page does not load it).
  // No GPS prompt here: the landing page only asks when someone taps "Use my current location".
  useEffect(() => {
    let cancelled = false;
    setMapsFailed(false);
    loadGoogleMaps(import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
      .then(async (google) => {
        if (cancelled) return;
        if (google?.maps?.importLibrary) await google.maps.importLibrary("places");
        if (cancelled) return;
        setPlacesLoaded(true);
        setMapsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setMapsFailed(true);
      });
    return () => { cancelled = true; };
  }, [mapsAttempt]);

  // Initialize map when mapsLoaded is true
  useEffect(() => {
    if (mapsLoaded) {
      initMap();
    }

    return () => {
      markers.forEach((marker) => marker.setMap(null));
      polylines.forEach((polyline) => polyline.setMap(null));
      if (directionsRenderer) {
        directionsRenderer.setMap(null);
      }
    };
  }, [mapsLoaded, userLocation]);


  // A changed filter (distance, time margin, place type, travel mode) searches again, but only after
  // the person has stopped changing it for a moment. Dragging a slider is one search, not one per step.
  // If a search is already running, the newest settings are searched as soon as it finishes.
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return undefined;
    }

    const hasValidLocations = location1 && location2;
    if (!hasValidLocations || location.pathname !== '/venues') return undefined;

    const timer = setTimeout(() => {
      if (searchRunning.current) {
        searchQueued.current = true;
        return;
      }
      handleSearchRef.current?.({ preventDefault: () => { } });
    }, 800);
    return () => clearTimeout(timer);
  }, [searchMode, searchRadius, timeDifferenceMargin, placeType, searchQuery, travelMode]);

  // Auto-search logic when loaded directly with URL params
  useEffect(() => {
    if (placesLoaded && mapsLoaded && !autoSearchFired.current) {
      const hasParams = location1 && location2;
      if (hasParams && location.pathname === '/venues') {
        autoSearchFired.current = true;
        handleSearch({ preventDefault: () => { } });
      }
    }
  }, [placesLoaded, mapsLoaded]);

  const cleanMapStyles = customMapStyle;

  const initMap = async () => {
    if (mapRef.current && window.google?.maps?.Map) {
      let initialCenter = { lat: 20.5937, lng: 78.9629 }; // Default to India center
      let initialZoom = 5;

      // Manual city center coordinates that align with Google Maps labels
      const cityCenters = {
        'Bengaluru': { lat: 12.9716, lng: 77.5946, zoom: 11 },
        'Bangalore': { lat: 12.9716, lng: 77.5946, zoom: 11 },
        'Mumbai': { lat: 19.0760, lng: 72.8777, zoom: 11 },
        'Delhi': { lat: 28.7041, lng: 77.1025, zoom: 11 },
        'Hyderabad': { lat: 17.3850, lng: 78.4867, zoom: 11 },
        'Chennai': { lat: 13.0827, lng: 80.2707, zoom: 11 },
        'Kolkata': { lat: 22.5726, lng: 88.3639, zoom: 11 },
        'Pune': { lat: 18.5204, lng: 73.8567, zoom: 11 }
      };

      // If user location is available, get the city center
      if (userLocation && window.google?.maps?.Geocoder) {
        try {
          const geocoder = new window.google.maps.Geocoder();
          const response = await geocoder.geocode({
            location: { lat: userLocation.lat, lng: userLocation.lng }
          });

          if (response.results && response.results.length > 0) {
            // Find the locality (city) component
            const cityResult = response.results.find(result =>
              result.types.includes('locality') || result.types.includes('administrative_area_level_2')
            );

            if (cityResult) {
              // Extract city name
              const cityName = cityResult.address_components?.find(
                comp => comp.types.includes('locality')
              )?.long_name;

              console.log('Detected city:', cityName);

              // Check if we have manual coordinates for this city
              if (cityName && cityCenters[cityName]) {
                console.log('Using manual coordinates for', cityName);
                initialCenter = { lat: cityCenters[cityName].lat, lng: cityCenters[cityName].lng };
                initialZoom = cityCenters[cityName].zoom;
              } else if (cityName && cityResult.geometry && cityResult.geometry.location) {
                // Use Places API as fallback for cities not in our manual list


                // Create a temporary map to use PlacesService
                const tempMap = new window.google.maps.Map(mapRef.current, {
                  center: { lat: userLocation.lat, lng: userLocation.lng },
                  zoom: 11
                });

                const service = new window.google.maps.places.PlacesService(tempMap);

                // Search for the city to get better centered coordinates
                const searchPromise = new Promise((resolve) => {
                  service.textSearch(
                    {
                      query: cityName,
                      type: 'locality'
                    },
                    (results, status) => {
                      if (status === window.google.maps.places.PlacesServiceStatus.OK && results && results[0]) {
                        resolve({
                          lat: results[0].geometry.location.lat(),
                          lng: results[0].geometry.location.lng()
                        });
                      } else {
                        // Fallback to geocoder result
                        resolve({
                          lat: cityResult.geometry.location.lat(),
                          lng: cityResult.geometry.location.lng()
                        });
                      }
                    }
                  );
                });

                initialCenter = await searchPromise;
                initialZoom = 11;
              } else if (cityResult.geometry && cityResult.geometry.location) {
                initialCenter = {
                  lat: cityResult.geometry.location.lat(),
                  lng: cityResult.geometry.location.lng()
                };
                initialZoom = 11;
              } else {
                // Fallback to user location if city not found
                initialCenter = { lat: userLocation.lat, lng: userLocation.lng };
                initialZoom = 11;
              }
            } else {
              // Fallback to user location if city not found
              initialCenter = { lat: userLocation.lat, lng: userLocation.lng };
              initialZoom = 11;
            }
          }
        } catch (error) {
          console.warn('Geocoding failed, using user location:', error);
          initialCenter = { lat: userLocation.lat, lng: userLocation.lng };
          initialZoom = 11;
        }
      }

      const googleMap = new window.google.maps.Map(mapRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        // clickableIcons: false,
        styles: cleanMapStyles,
        disableDefaultUI: true
      });

      setMap(googleMap);
      setDirectionsService(new window.google.maps.DirectionsService());
      setDirectionsRenderer(
        new window.google.maps.DirectionsRenderer({
          map: googleMap,
          suppressMarkers: true,
        })
      );
    }
  };


  // Map pin used for venues; the highlighted one is bigger and red
  const makePinIcon = (fill, width, height) => ({
    url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
      `<svg width="24" height="34" viewBox="0 0 24 34" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C5.373 0 0 5.373 0 12c0 8.5 12 22 12 22s12-13.5 12-22C24 5.373 18.627 0 12 0z" fill="${fill}"/><circle cx="12" cy="12" r="8.5" fill="#ffffff"/></svg>`
    ),
    scaledSize: new window.google.maps.Size(width, height),
    anchor: new window.google.maps.Point(width / 2, height),
    labelOrigin: new window.google.maps.Point(width / 2, width / 2)
  });

  // Keep markers clear of the results sidebar (left) and the controls (right)
  const getMapPadding = () => {
    // Phones: the results sheet covers the bottom, so keep the markers in the top half
    if (window.innerWidth <= 768) return { top: 70, right: 24, bottom: 230, left: 24 };
    return { top: 70, right: 90, bottom: 60, left: getSidebarPx() + 40 };
  };

  // Zoom the map so every point in `bounds` is visible, but never closer than maxZoom
  const fitMapToBounds = (bounds, maxZoom = 17) => {
    map.fitBounds(bounds, getMapPadding());
    window.google.maps.event.addListenerOnce(map, "idle", () => {
      if (map.getZoom() > maxZoom) map.setZoom(maxZoom);
    });
  };

  // People C and D (if any) come with each venue as `participants`
  const getExtraPeople = (venue) => (venue?.participants || []).slice(2);
  const makePersonMarker = (position, letter) => new window.google.maps.Marker({
    position,
    map,
    title: `Location ${letter}`,
    icon: {
      path: window.google.maps.SymbolPath.CIRCLE,
      fillColor: PERSON_COLORS["ABCD".indexOf(letter)] || PERSON_COLORS[0],
      fillOpacity: 1,
      strokeColor: "#FFFFFF",
      strokeWeight: 2,
      scale: 18
    },
    label: { text: letter, color: "white", fontWeight: "bold", fontSize: "14px" }
  });

  // Helper function to show all markers and routes
  const showMarkersForAllPlaces = () => {
    if (!map || !directionsService || !directionsRenderer) return;

    // Use specific coordinates if available, fallback to restaurants[0] for backward compatibility
    let loc1 = location1Coords;
    let loc2 = location2Coords;

    if (midwayRestaurants.length > 0) {
      const first = midwayRestaurants[0];
      if (!loc1) loc1 = { lat: first.loc1_lat, lng: first.loc1_lon };
      if (!loc2) loc2 = { lat: first.loc2_lat, lng: first.loc2_lon };
    }

    if (!loc1 || !loc2) return;

    // Clear old markers
    markers.forEach((m) => m.setMap(null));
    polylines.forEach((p) => p.setMap(null));
    setPolylines([]);
    // directionsRenderer.setDirections({ routes: [] }); // Prevent flickering by not clearing routes before redrawing

    const newMarkers = [];
    const loc1Marker = new window.google.maps.Marker({
      position: loc1,
      map,
      title: "Location 1",
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        fillColor: "#0B57D0",
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 2,
        scale: 18
      },
      label: {
        text: "A",
        color: "white",
        fontWeight: "bold",
        fontSize: "14px"
      }
    });
    const loc2Marker = new window.google.maps.Marker({
      position: loc2,
      map,
      title: "Location 2",
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        fillColor: PERSON_COLORS[1],
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 2,
        scale: 18
      },
      label: {
        text: "B",
        color: "white",
        fontWeight: "bold",
        fontSize: "14px"
      }
    });

    newMarkers.push(loc1Marker, loc2Marker);

    const bounds = new window.google.maps.LatLngBounds();
    bounds.extend(loc1);
    bounds.extend(loc2);

    const extraPeople = getExtraPeople(midwayRestaurants[0]);
    extraPeople.forEach((p, i) => {
      newMarkers.push(makePersonMarker({ lat: p.lat, lng: p.lng }, 'CD'[i]));
      bounds.extend({ lat: p.lat, lng: p.lng });
    });

    const infoWindow = new window.google.maps.InfoWindow();
    // A phone or tablet with no mouse cannot hover, so it uses a two-step tap
    const isTouchOnly = window.matchMedia("(hover: none)").matches;
    const cardOwner = { current: null }; // the pin whose card is open
    infoWindow.addListener("closeclick", () => { cardOwner.current = null; });
    map.addListener("click", () => { infoWindow.close(); cardOwner.current = null; });

    midwayRestaurants.forEach((restaurant, index) => {

      const coords = { lat: restaurant.lat, lng: restaurant.lon };
      // const marker = new window.google.maps.Marker({
      //   position: coords,
      //   map,
      //   title: restaurant.name,
      //   label: String.fromCharCode(65 + index),
      //   icon: { url: "http://maps.google.com/mapfiles/ms/icons/red-dot.png" }
      // });

      //new marker
      const marker = new window.google.maps.Marker({
        position: coords,
        map,
        title: restaurant.name,
        icon: makePinIcon("#994100", 24, 34)
      });

      marker.placeId = restaurant.place_id;

      // Remove global state update to prevent sidebar re-rendering
      // marker.addListener("mouseover", () => {
      //   setHoveredVenueId(restaurant.place_id);
      // });
      // marker.addListener("mouseout", () => {
      //   setHoveredVenueId(null);
      // });    

      const setInfoWindowContent = () => {
        const imageUrl = restaurant.photo_references && restaurant.photo_references.length > 0
          ? `${API_BASE_URL}/api/place_photo?maxwidth=400&photoreference=${encodeURIComponent(restaurant.photo_references[0])}`
          : "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=400&q=80"; // fallback if no photo exists

        const content = `
          <div style="max-width: 200px; font-family: 'Inter', sans-serif; overflow: hidden;">
            <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(restaurant.name)}" style="width: 100%; height: 100px; object-fit: cover; border-radius: 8px; margin-bottom: 8px;" />
            <h3 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 600; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(restaurant.name)}</h3>
            <p style="margin: 0 0 4px 0; font-size: 12px; color: #4B5563; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(restaurant.address || "")}</p>
            ${restaurant.rating ? `<div style="display: flex; align-items: center; gap: 4px;"><span style="color: #F59E0B; font-size: 12px;">★</span><span style="font-size: 12px; font-weight: 500; color: #374151;">${escapeHtml(restaurant.rating)}</span></div>` : ""}
          </div>
        `;
        const box = document.createElement("div");
        box.innerHTML = content;
        if (isTouchOnly) {
          // A phone has no hover: the card carries its own button for the details
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = "View details";
          btn.style.cssText = "margin-top:8px;width:100%;padding:9px 12px;border:0;border-radius:999px;background:#1d4ed8;color:#fff;font:600 13px 'Inter',sans-serif;cursor:pointer;";
          btn.addEventListener("click", openDetails);
          box.appendChild(btn);
        }
        infoWindow.setContent(box);
      };

      const openDetails = () => {
        setDetailedPlaceId(restaurant.place_id);
        setIsDetailedView(true);
      };

      const showCard = () => {
        setInfoWindowContent();
        infoWindow.open({ anchor: marker, map, shouldFocus: false });
      };

      if (!isTouchOnly) {
        marker.addListener("mouseover", showCard);
        marker.addListener("mouseout", () => infoWindow.close());
      }

      marker.addListener("click", () => {
        if (!isTouchOnly) {
          // Computer: the hover card is already showing, a click opens the details
          showCard();
          openDetails();
          return;
        }
        // Phone: first tap shows which place it is, a second tap on the same pin opens the details
        if (cardOwner.current === marker) {
          openDetails();
        } else {
          cardOwner.current = marker;
          showCard();
        }
      });

      newMarkers.push(marker);
      bounds.extend(coords);
    });

    setMarkers(newMarkers);
    fitMapToBounds(bounds);

    window.google.maps.event.trigger(map, "resize");

    // With three or more people there is no single A to B route to draw
    if (extraPeople.length > 0) {
      directionsRenderer.setDirections({ routes: [] });
      return;
    }

    // Display route
    const routeOptions = {
      origin: loc1,
      destination: loc2,
      travelMode: "DRIVING",
    };

    directionsRenderer.setOptions({
      polylineOptions: {
        strokeColor: "#0B57D0",
        strokeOpacity: 0.8,
        strokeWeight: 6,
      }
    });

    if (midwayRestaurants.length > 0) {
      routeOptions.waypoints = [{
        location: { lat: midwayRestaurants[0].lat, lng: midwayRestaurants[0].lon },
        stopover: true
      }];
    }

    directionsService.route(routeOptions, (res, status) => {
      if (status === "OK") {
        directionsRenderer.setDirections(res);
      } else {
        console.error("Directions request failed due to " + status);
        setError("Could not display route on map: " + status);
      }
    });
  };

  // // Helper function to show only the selected place marker
  // const showMarkerForPlace = (placeId) => {
  //   const selected = midwayRestaurants.find((p) => p.place_id === placeId);
  //   if (!map || !selected) return;

  //   // Clear existing markers and routes
  //   markers.forEach((m) => m.setMap(null));
  //   if (directionsRenderer) directionsRenderer.setDirections({ routes: [] });

  //   const marker = new window.google.maps.Marker({
  //     position: { lat: selected.lat, lng: selected.lon },
  //     map,
  //     title: selected.name,
  //     icon: { url: "http://maps.google.com/mapfiles/ms/icons/red-dot.png" }
  //   });

  //   setMarkers([marker]);
  //   map.setCenter({ lat: selected.lat, lng: selected.lon });
  //   map.setZoom(16);
  // };

  // Helper function to show only the selected place marker with route
  const showMarkerForPlace = (placeId) => {
    const selected = midwayRestaurants.find((p) => p.place_id === placeId);
    if (!map || !selected || !directionsService || !directionsRenderer) return;

    // Clear existing markers and routes
    markers.forEach((m) => m.setMap(null));
    polylines.forEach((p) => p.setMap(null));
    setPolylines([]);
    if (directionsRenderer) directionsRenderer.setDirections({ routes: [] });

    const newMarkers = [];

    // Coordinates for the locations
    const loc1Coords = {
      lat: selected.loc1_lat,
      lng: selected.loc1_lon
    };
    const loc2Coords = {
      lat: selected.loc2_lat,
      lng: selected.loc2_lon
    };
    const selectedPlaceCoords = {
      lat: selected.lat,
      lng: selected.lon
    };

    const loc1Marker = new window.google.maps.Marker({
      position: loc1Coords,
      map,
      title: "Location 1",
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        fillColor: "#0B57D0",
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 2,
        scale: 18
      },
      label: {
        text: "A",
        color: "white",
        fontWeight: "bold",
        fontSize: "14px"
      }
    });

    const loc2Marker = new window.google.maps.Marker({
      position: loc2Coords,
      map,
      title: "Location 2",
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        fillColor: PERSON_COLORS[1],
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 2,
        scale: 18
      },
      label: {
        text: "B",
        color: "white",
        fontWeight: "bold",
        fontSize: "14px"
      }
    });

    const selectedMarker = new window.google.maps.Marker({
      position: selectedPlaceCoords,
      map,
      title: selected.name,
      icon: {
        url: "data:image/svg+xml;charset=UTF-8,%3Csvg%20width%3D%2224%22%20height%3D%2234%22%20viewBox%3D%220%200%2024%2034%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M12%200C5.373%200%200%205.373%200%2012c0%208.5%2012%2022%2012%2022s12-13.5%2012-22C24%205.373%2018.627%200%2012%200zm0%2016c-2.209%200-4-1.791-4-4s1.791-4%204-4%204%201.791%204%204-1.791%204-4%204z%22%20fill%3D%22%23b31b25%22%2F%3E%3C%2Fsvg%3E",
        scaledSize: new window.google.maps.Size(28, 40),
        anchor: new window.google.maps.Point(14, 40)
      }
    });

    if (window.innerWidth <= 640) {
      const infoWindow = new window.google.maps.InfoWindow();
      const imageUrl = selected.photo_references && selected.photo_references.length > 0
        ? `${API_BASE_URL}/api/place_photo?maxwidth=400&photoreference=${encodeURIComponent(selected.photo_references[0])}`
        : "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=400&q=80";

      const content = `
        <div style="max-width: 200px; font-family: 'Inter', sans-serif; overflow: hidden;">
          <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(selected.name)}" style="width: 100%; height: 100px; object-fit: cover; border-radius: 8px; margin-bottom: 8px;" />
          <h3 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 600; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(selected.name)}</h3>
          <p style="margin: 0 0 4px 0; font-size: 12px; color: #4B5563; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHtml(selected.address || "")}</p>
          ${selected.rating ? `<div style="display: flex; align-items: center; gap: 4px;"><span style="color: #F59E0B; font-size: 12px;">★</span><span style="font-size: 12px; font-weight: 500; color: #374151;">${escapeHtml(selected.rating)}</span></div>` : ""}
        </div>
      `;
      infoWindow.setContent(content);
      infoWindow.open({
        anchor: selectedMarker,
        map,
        shouldFocus: false,
      });
    }

    const extraPeople = getExtraPeople(selected);
    newMarkers.push(
      loc1Marker, loc2Marker, selectedMarker,
      ...extraPeople.map((p, i) => makePersonMarker({ lat: p.lat, lng: p.lng }, 'CD'[i]))
    );
    setMarkers(newMarkers);
    // Show the place and everyone's starting point together
    const detailBounds = new window.google.maps.LatLngBounds();
    detailBounds.extend(selectedPlaceCoords);
    detailBounds.extend(loc1Coords);
    detailBounds.extend(loc2Coords);
    extraPeople.forEach((p) => detailBounds.extend({ lat: p.lat, lng: p.lng }));
    fitMapToBounds(detailBounds, 16);

    // Display dotted and solid routes to the selected place using Directions API
    const lineSymbol = {
      path: 'M 0,-1 0,1',
      strokeOpacity: 1,
      scale: 3
    };

    const getRoutePath = (origin, destination) => {
      return new Promise((resolve) => {
        directionsService.route({
          origin,
          destination,
          travelMode: window.google.maps.TravelMode.DRIVING
        }, (result, status) => {
          if (status === "OK" && result.routes && result.routes.length > 0) {
            resolve(result.routes[0].overview_path);
          } else {
            console.error("Directions request failed due to " + status);
            resolve([origin, destination]); // Fallback to straight line
          }
        });
      });
    };

    Promise.all([
      getRoutePath(loc1Coords, selectedPlaceCoords),
      getRoutePath(loc2Coords, selectedPlaceCoords),
      ...extraPeople.map((p) => getRoutePath({ lat: p.lat, lng: p.lng }, selectedPlaceCoords))
    ]).then(([path1, path2, ...extraPaths]) => {
      const loc1Polyline = new window.google.maps.Polyline({
        path: path1,
        geodesic: true,
        strokeColor: PERSON_COLORS[0],
        strokeOpacity: 0.9,
        strokeWeight: 5,
        map: map
      });

      const loc2Polyline = new window.google.maps.Polyline({
        path: path2,
        geodesic: true,
        strokeColor: PERSON_COLORS[1],
        strokeOpacity: 0.9,
        strokeWeight: 5,
        map: map
      });

      const extraColors = [PERSON_COLORS[2], PERSON_COLORS[3]];
      const extraPolylines = extraPaths.map((path, i) => new window.google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: extraColors[i],
        strokeOpacity: 0.9,
        strokeWeight: 5,
        map: map
      }));

      setPolylines(prev => {
        prev.forEach(p => p.setMap(null));
        return [loc1Polyline, loc2Polyline, ...extraPolylines];
      });
    });
  };

  // Highlight the pin of the venue card the mouse is over
  useEffect(() => {
    if (!window.google?.maps) return;
    markers.forEach((m) => {
      if (!m.placeId) return;
      const on = m.placeId === hoveredVenueId;
      m.setIcon(on ? makePinIcon("#b31b25", 34, 48) : makePinIcon("#994100", 24, 34));
      m.setZIndex(on ? 1000 : undefined);
    });
  }, [hoveredVenueId, markers]);

  // Phones: when the map is shown again, let it resize and fit the results
  useEffect(() => {
    if (!isMobile || mobileView !== "map" || !map) return undefined;
    const t = setTimeout(() => {
      window.google.maps.event.trigger(map, "resize");
      if (isDetailedView && detailedPlaceId) showMarkerForPlace(detailedPlaceId);
      else if (midwayRestaurants.length > 0) showMarkersForAllPlaces();
    }, 150);
    return () => clearTimeout(t);
  }, [mobileView]);

  // After the panel is resized, fit the map again so nothing hides under it
  const skipFirstResizeFit = useRef(true);
  useEffect(() => {
    if (skipFirstResizeFit.current) { skipFirstResizeFit.current = false; return undefined; }
    if (isMobile || !map) return undefined;
    const t = setTimeout(() => {
      if (isDetailedView && detailedPlaceId) showMarkerForPlace(detailedPlaceId);
      else if (midwayRestaurants.length > 0) showMarkersForAllPlaces();
    }, 300);
    return () => clearTimeout(t);
  }, [sidebarWidth]);

  // Update map based on detailed view state
  useEffect(() => {
    if (isDetailedView && detailedPlaceId) {
      showMarkerForPlace(detailedPlaceId);
    } else if (!isDetailedView && (midwayRestaurants.length > 0 || (location1Coords && location2Coords))) {
      showMarkersForAllPlaces();
    } else if (map && midwayRestaurants.length === 0 && userLocation) {
      // Show user's city when no search results
      map.setCenter({ lat: userLocation.lat, lng: userLocation.lng });
      map.setZoom(12);
      // Clear any existing markers and routes
      markers.forEach((m) => m.setMap(null));
      // if (directionsRenderer) {
      //   directionsRenderer.setDirections({ routes: [] });
      // }
    }
  }, [isDetailedView, detailedPlaceId, midwayRestaurants, location1Coords, location2Coords, map, directionsService, directionsRenderer, userLocation]);

  // Image viewer functions
  const openImageViewer = (images, index = 0) => {
    setViewerImages(images);
    setCurrentImageIndex(index);
    setIsViewerOpen(true);
  };

  const closeImageViewer = () => {
    setIsViewerOpen(false);
  };

  const handlePrevImage = (placeIndex) => {
    setCurrentImageIndex((prev) => ({
      ...prev,
      [placeIndex]: Math.max((prev[placeIndex] || 0) - 1, 0),
    }));
  };

  const handleNextImage = (placeIndex) => {
    const place = midwayRestaurants[placeIndex];
    const maxIndex = place.photo_references
      ? place.photo_references.length - 1
      : 0;
    setCurrentImageIndex((prev) => ({
      ...prev,
      [placeIndex]: Math.min((prev[placeIndex] || 0) + 1, maxIndex),
    }));
  };

  // Search function
  const handleSearch = async (e) => {
    e.preventDefault();
    const mySearch = ++searchSeq.current;
    searchRunning.current = true;
    // Show that something is happening straight away: checking the sign-in can take a while
    // when the server is waking up, and an empty map with no message looks broken.
    setLoading(true);
    setError("");
    setNoResults(false);

    // With accounts switched on, searching needs a Google sign-in (and credits).
    // If they close the sign-in window, nothing is searched and nothing is charged.
    if (!(await auth.requireSignIn("search"))) {
      if (mySearch === searchSeq.current) {
        setLoading(false);
        searchRunning.current = false;
        setError("Sign in with Google to see results for this search.");
      }
      return;
    }
    if (mySearch !== searchSeq.current) return; // a newer search has taken over

    const loc1Val = location1InputRef.current?.value || location1;
    const loc2Val = location2InputRef.current?.value || location2;

    const searchState = {
      loc1: loc1Val,
      loc2: loc2Val,
      extras: extraLocations,
      searchMode,
      travelMode,
      placeType,
      searchQuery,
      radius: searchRadius,
      margin: timeDifferenceMargin
    };

    if (location.pathname !== '/venues') {
      navigate('/venues', { state: searchState });
      // return to let the navigate trigger re-render, 
      // but we wait for it to process the next step or we can perform search immediately
    } else {
      // we are on venues page but parameters might have updated
      navigate('/venues', { replace: true, state: searchState });
    }

    setLoading(true);
    setError("");
    setNoResults(false);
    // setMidwayRestaurants([]); // Preserve markers while loading
    setInvitationDraft("");
    setInvitationError("");
    setCurrentPage(1);
    setIsDetailedView(false);
    setDetailedPlaceId(null);

    // if (directionsRenderer) {
    //   directionsRenderer.setDirections({ routes: [] });
    // }

    let departureTime = null;
    if (travelMode === "driving" && selectedDate && selectedTime) {
      const dateTimeString = `${selectedDate}T${selectedTime}:00`;
      const selectedDateTime = new Date(dateTimeString);
      if (selectedDateTime.getTime() > Date.now()) {
        departureTime = Math.floor(selectedDateTime.getTime() / 1000);
      } else {
        departureTime = Math.floor(Date.now() / 1000);
      }
    }

    let retryAfterPurchase = null;
    try {
      // Build the request payload conditionally based on searchMode
      const requestPayload = {
        location1: location1InputRef.current?.value || location1,
        location2: location2InputRef.current?.value || location2,
        extraLocations,
        searchMode,
        travelMode,
        departureTime,
        placeType,
        searchQuery: placeType === "custom" ? searchQuery : undefined,
      };

      // Add the appropriate parameter based on searchMode
      if (searchMode === 'time') {
        requestPayload.timeDifferenceMargin = timeDifferenceMargin;
      } else {
        requestPayload.searchRadius = searchRadius;
      }

      const response = await apiFetch("/api/find_midway_restaurant", {
        method: "POST",
        body: JSON.stringify(requestPayload),
      });

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (mySearch !== searchSeq.current) return; // newer search started: this answer is out of date

      if (response.ok && Array.isArray(data)) {
        track("search_results", { type: placeType, count: data.length, people: 2 + extraLocations.length, mode: searchMode, travel: travelMode });
        setMidwayRestaurants(data);
        saveTopPicks({ placeType, query: placeType === "custom" ? searchQuery : "", venues: data });
        auth.refresh(); // the credit counter in the corner
        setIsSidebarOpen(true); // Automatically open sidebar when results are loaded
        // setShowFilters(false);
      } else if (data?.code === "NO_RESULTS") {
        track("search_no_results", { type: placeType, people: 2 + extraLocations.length });
        setMidwayRestaurants([]); // nothing matched, so do not keep the old pins
        setNoResults(true);
      } else if (data?.code === "PAYMENT_REQUIRED") {
        // out of free searches: show the plans, and search again if they buy one
        track("search_blocked", { reason: "no_credits" });
        setError(searchErrorMessage(response.status, data));
        retryAfterPurchase = auth.openPaywall("out_of_credits");
        auth.refresh();
      } else if (data?.code === "AUTH_REQUIRED") {
        // the sign-in ran out: ask again, then retry
        retryAfterPurchase = auth.requireSignIn("search");
      } else {
        track("search_error", { code: data?.code || `status_${response.status}` });
        setError(searchErrorMessage(response.status, data));
      }
    } catch (err) {
      console.error("Fetch error:", err);
      // the server could not be reached at all (offline, asleep or down)
      track("search_error", { code: "network" });
      setError(networkErrorMessage());
    } finally {
      if (mySearch === searchSeq.current) {
        setLoading(false);
        searchRunning.current = false;
      }
    }

    // Settings changed while this search was running: search again with the newest ones
    if (mySearch === searchSeq.current && searchQueued.current) {
      searchQueued.current = false;
      handleSearchRef.current?.({ preventDefault: () => { } });
      return;
    }

    if (retryAfterPurchase && (await retryAfterPurchase)) {
      setError("");
      handleSearch({ preventDefault: () => {} });
    }
  };

  handleSearchRef.current = handleSearch;

  // Generate invitation function
  const generateInvitation = async (place) => {
    setGeneratingInvitation(true);
    setInvitationDraft("");
    setInvitationError("");

    if (!place) {
      setInvitationError("No place selected to generate an invitation.");
      setGeneratingInvitation(false);
      return;
    }

    try {
      const payload = {
        place_name: place.name,
        place_address: place.address,
        travel_time_from_loc1: place.travel_time_from_loc1_min,
        travel_time_from_loc2: place.travel_time_from_loc2_min,
        location1_name: location1,
        location2_name: location2,
      };

      const response = await fetch(
        `${API_BASE_URL}/api/generate_invitation`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (response.ok) {
        setInvitationDraft(data.invitation);
      } else {
        setInvitationError(
          data.error ||
          `Failed to generate invitation: ${response.status} ${response.statusText}`
        );
      }
    } catch (err) {
      console.error("Fetch error for invitation generation:", err);
      setInvitationError(
        "Failed to connect to the LLM server. Please ensure the backend is running."
      );
    } finally {
      setGeneratingInvitation(false);
    }
  };

  // Keep the address bar in sync with the current search so the link can be shared.
  useEffect(() => {
    if (location.pathname !== '/venues' || !location1 || !location2) return;
    const p = new URLSearchParams();
    p.set('loc1', location1);
    p.set('loc2', location2);
    extraLocations.forEach((l, i) => p.set(`loc${i + 3}`, l));
    p.set('travelMode', travelMode);
    p.set('placeType', placeType);
    if (placeType === 'custom' && searchQuery) p.set('q', searchQuery);
    p.set('searchMode', searchMode);
    p.set('radius', String(searchRadius));
    p.set('margin', String(timeDifferenceMargin));
    if (sortBy !== DEFAULT_SORT) p.set('sort', sortBy);
    // Only keep the meeting time while it is still in the future
    const when = new Date(`${selectedDate}T${selectedTime}:00`);
    if (!isNaN(when.getTime()) && when.getTime() > Date.now()) {
      p.set('date', selectedDate);
      p.set('time', selectedTime);
    }
    window.history.replaceState(window.history.state, '', `${location.pathname}?${p.toString()}`);
  }, [location1, location2, travelMode, placeType, searchQuery, searchMode, searchRadius, timeDifferenceMargin, sortBy, selectedDate, selectedTime, extraLocations, location.key]);

  const showToast = (message) => {
    setShareToast(message);
    setTimeout(() => setShareToast(""), 2600);
  };

  const handleShareSearch = async () => {
    track("share_results");
    const url = window.location.href;
    // Phones get the native share sheet; desktops copy the link.
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      try {
        await navigator.share({ title: 'Places halfway between us', text: 'Here are places we could meet halfway:', url });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied. Send it to your friend.');
    } catch {
      window.prompt('Copy this link to share', url);
    }
  };

  // Price sorting needs price data. If the new results have none (for example after
  // switching to hotels), fall back to the default order.
  useEffect(() => {
    if (allVenues.length === 0 || priceAvailable) return;
    if (isPriceSort(sortBy)) setSortBy(DEFAULT_SORT);
  }, [allVenues, priceAvailable, sortBy]);

  // Go back to the first page when the sort changes
  useEffect(() => { setCurrentPage(1); }, [sortBy]);

  // Pagination logic
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = midwayRestaurants.slice(
    indexOfFirstItem,
    indexOfLastItem
  );
  const totalPages = Math.ceil(midwayRestaurants.length / itemsPerPage);

  const handleNextPage = () => {
    setCurrentPage((prevPage) => Math.min(prevPage + 1, totalPages));
  };

  const handlePrevPage = () => {
    setCurrentPage((prevPage) => Math.max(prevPage - 1, 1));
  };

  // Auto-switch page when hovering over a map marker
  useEffect(() => {
    if (hoveredVenueId) {
      const index = midwayRestaurants.findIndex(v => v.place_id === hoveredVenueId);
      if (index !== -1) {
        const pageOfVenue = Math.floor(index / itemsPerPage) + 1;
        if (pageOfVenue !== currentPage) {
          setCurrentPage(pageOfVenue);
        }
      }
    }
  }, [hoveredVenueId, midwayRestaurants, itemsPerPage, currentPage]);

  // Don't render until libraries are loaded
  if (!placesLoaded || !mapsLoaded) {
    if (mapsFailed) {
      return (
        <div className="mm-loading-screen" role="alert">
          <p className="mm-loading-title">The map could not load</p>
          <p className="mm-loading-sub">Check your connection. If you use an ad blocker, allow Google Maps for this site, then try again.</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="mm-btn mm-btn-primary" onClick={() => setMapsAttempt((n) => n + 1)}>Try again</button>
            <button type="button" className="mm-btn mm-btn-outline" onClick={() => navigate('/dashboard')}>Back to search</button>
          </div>
        </div>
      );
    }
    return (
      <div className="mm-loading-screen" role="status">
        <div className="mm-spinner" />
        <p className="mm-loading-title">Loading the map…</p>
        <p className="mm-loading-sub">Just a moment while we get everything ready</p>
      </div>
    );
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-50">
      {/* FULL MAP PANEL */}
      <div
        className="relative w-full h-full shadow-inner"
        style={{
          zIndex: 1,
        }}
      >
        <MapControls
          isSatellite={mapType === 'satellite'}
          is3D={is3D}
          onToggleMapType={() => {
            const nextType = mapType === 'roadmap' ? 'satellite' : 'roadmap';
            setMapType(nextType);
            map?.setMapTypeId(nextType);
          }}
          onFullscreen={() => {
            if (mapRef.current.requestFullscreen) mapRef.current.requestFullscreen();
            else if (mapRef.current.webkitRequestFullscreen) mapRef.current.webkitRequestFullscreen();
            else if (mapRef.current.msRequestFullscreen) mapRef.current.msRequestFullscreen();
          }}
          onFitAll={() => {
            if (isDetailedView) {
              setIsDetailedView(false);
              setDetailedPlaceId(null);
            } else {
              showMarkersForAllPlaces();
            }
          }}
          onZoomIn={() => map?.setZoom(map.getZoom() + 1)}
          onZoomOut={() => map?.setZoom(map.getZoom() - 1)}
          onToggle3D={() => {
            const next3D = !is3D;
            setIs3D(next3D);
            map?.setTilt(next3D ? 45 : 0);
          }}
        />
        <div
          ref={mapRef}
          className="w-full h-full"
          style={{
            minHeight: "100vh",
            height: "100vh",
            width: "100%",
          }}
        >
          {/* Map loads here - CRITICAL: Both width and height must be set */}
        </div>

        {/* Venue Results Sidebar */}
        {(allVenues.length > 0 || loading) && (
          <VenueResultsSidebar
            venues={currentItems}
            isOpen={isSidebarOpen}
            onToggle={() => navigate('/dashboard', {
              state: {
                loc1: location1,
                loc2: location2,
                extras: extraLocations,
                travelMode: travelMode,
                placeType: placeType,
                searchQuery: searchQuery
              }
            })}
            onVenueHover={(placeId) => setHoveredVenueId(placeId)}
            onVenueClick={(placeId) => {
              console.log('Venue clicked in App.jsx:', placeId);
              setDetailedPlaceId(placeId);
              setIsDetailedView(true);
              track("place_opened", { type: placeType });
              if (isMobile) setMobileView('map'); // phones: show where it is
            }}
            selectedVenueId={detailedPlaceId}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={(page) => setCurrentPage(page)}
            totalResults={midwayRestaurants.length}
            totalAll={allVenues.length}
            sortBy={sortBy}
            onSortChange={(value) => { setSortBy(value); track("sort_changed", { sort: value }); }}
            priceAvailable={priceAvailable}
            onShare={handleShareSearch}
            extraLocations={extraLocations}
            isMobile={isMobile}
            mobileView={mobileView}
            onMobileViewChange={(view) => { setMobileView(view); track("map_view_toggled", { view }); }}
            width={sidebarWidth}
            onWidthChange={setSidebarWidth}
            onWidthCommit={commitSidebarWidth}
            hoveredVenueId={hoveredVenueId}
            itemsPerPage={itemsPerPage}
            loading={loading}
            searchMode={searchMode}
            onSearchModeChange={setSearchMode}
            searchRadius={searchRadius}
            onSearchRadiusChange={setSearchRadius}
            timeDifferenceMargin={timeDifferenceMargin}
            onTimeDifferenceMarginChange={setTimeDifferenceMargin}
            isDark={isDark}
            onToggleDark={toggleTheme}
            location1={location1}
            location2={location2}
            placeType={placeType}
            onPlaceTypeChange={setPlaceType}
            searchQuery={searchQuery}
            onApplyCustomSearch={(q) => { setSearchQuery(q); setPlaceType("custom"); }}
            travelMode={travelMode}
            onTravelModeChange={setTravelMode}
          />
        )}
      </div>

      {/* Share confirmation */}
      {shareToast && (
        <div role="status" style={{ position: "fixed", bottom: "28px", left: "50%", transform: "translateX(-50%)", zIndex: 10010, background: "#0f172a", color: "#fff", padding: "10px 18px", borderRadius: "999px", fontSize: "14px", fontWeight: 600, boxShadow: "0 8px 24px rgba(0,0,0,0.25)" }}>
          {shareToast}
        </div>
      )}

      {/* Floating error banner: what went wrong, and what to do next */}
      {error && (
        <div className="mm-error-wrap">
          <div className="mm-error" role="alert">
            <svg className="mm-error-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div className="mm-error-body">
              <p className="mm-error-title">We couldn&apos;t finish your search</p>
              <p className="mm-error-text">{error}</p>
              <div className="mm-error-actions">
                <button
                  type="button"
                  className="mm-error-btn mm-error-btn--primary"
                  onClick={() => handleSearch({ preventDefault() {} })}
                  disabled={loading}
                >
                  {loading ? "Trying…" : "Try again"}
                </button>
                <button
                  type="button"
                  className="mm-error-btn"
                  onClick={() => navigate('/dashboard', {
                    state: {
                      loc1: location1,
                      loc2: location2,
                      extras: extraLocations,
                      travelMode: travelMode,
                      placeType: placeType,
                      searchQuery: searchQuery
                    }
                  })}
                >
                  Change search
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Nothing matched: say why and offer a way forward */}
      {noResults && !loading && !error && (
        <div className="mm-error-wrap">
          <div className="mm-error mm-error--info" role="status">
            <svg className="mm-error-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <div className="mm-error-body">
              <p className="mm-error-title">No places found here</p>
              <p className="mm-error-text">
                {searchMode === "distance"
                  ? `Nothing matched within ${searchRadius} km of the middle point.`
                  : "Nothing matched with that travel-time difference."}
                {" "}Try a wider search, or a different kind of place.
              </p>
              <div className="mm-error-actions">
                {searchMode === "distance" && searchRadius < 10 && (
                  <button
                    type="button"
                    className="mm-error-btn mm-error-btn--primary"
                    onClick={() => setSearchRadius(Math.min(searchRadius + 3, 10))}
                  >
                    Search up to {Math.min(searchRadius + 3, 10)} km
                  </button>
                )}
                {searchMode === "time" && timeDifferenceMargin < 30 && (
                  <button
                    type="button"
                    className="mm-error-btn mm-error-btn--primary"
                    onClick={() => setTimeDifferenceMargin(Math.min(timeDifferenceMargin + 10, 30))}
                  >
                    Allow {Math.min(timeDifferenceMargin + 10, 30)} min difference
                  </button>
                )}
                <button
                  type="button"
                  className="mm-error-btn"
                  onClick={() => navigate('/dashboard', {
                    state: {
                      loc1: location1,
                      loc2: location2,
                      extras: extraLocations,
                      travelMode: travelMode,
                      placeType: placeType,
                      searchQuery: searchQuery
                    }
                  })}
                >
                  Try another place type
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating empty state backup */}
      {allVenues.length === 0 && !loading && !error && !noResults && (
        <div style={{ position: "fixed", top: "24px", left: "24px", zIndex: 10000 }}>
          <button
            onClick={() => navigate('/dashboard', {
              state: {
                loc1: location1,
                loc2: location2,
                extras: extraLocations,
                travelMode: travelMode,
                placeType: placeType,
                searchQuery: searchQuery
              }
            })}
            className="mm-pill-btn"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6"/>
            </svg>
            Start New Search
          </button>
        </div>
      )}

      {/* Modal/Detail Overlays */}
      {isDetailedView && (
        <div style={{ position: "fixed", top: "24px", left: isMobile ? "16px" : `${getSidebarPx() + 24}px`, zIndex: 10000 }}>
          <button
            onClick={() => {
              console.log('Resetting view');
              setIsDetailedView(false);
              setDetailedPlaceId(null);
              if (isMobile) setMobileView('list'); // phones: back to the list
            }}
            className="mm-pill-btn"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12.5 15L8 10.5L12.5 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to all venues
          </button>
        </div>
      )}

    </div>
  );
};

export default App;