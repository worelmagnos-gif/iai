import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Circle,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  BedDouble,
  Bike,
  BookmarkPlus,
  Building2,
  Bus,
  Car,
  CarTaxiFront,
  Check,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  Footprints,
  Fuel,
  GraduationCap,
  Hospital,
  Landmark,
  Layers,
  Map as MapIcon,
  MessageSquare,
  Navigation,
  Palette,
  Phone,
  Pill,
  Radar,
  Radio,
  RotateCw,
  Route as RouteIcon,
  Satellite,
  Search,
  ShieldAlert,
  Star,
  Store,
  TrainFront,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ContactHubEntry, NetworkPost, UserCoordinates } from '../types';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';
const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const DEFAULT_ANCHOR: google.maps.LatLngLiteral = { lat: -23.55052, lng: -46.633308 };

type MapBaseType = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';
type TravelModeOption = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TWO_WHEELER';

interface PlaceSearchResult {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  distanceKm: number;
  categoryLabel: string;
  primaryType?: string;
  phone?: string;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  wheelchairAccessible?: boolean;
  hasParking?: boolean;
  photoUri?: string;
  photoAttribution?: string;
}

interface RouteStepSummary {
  instruction: string;
  distanceText: string;
  durationText: string;
  maneuver?: string;
}

interface ComputedRouteSummary {
  destinationName: string;
  distanceKm: number;
  durationMinutes: number;
  distanceText: string;
  durationText: string;
  travelMode: TravelModeOption;
  steps: RouteStepSummary[];
}

interface RegionalGpsMapViewProps {
  userLocation: UserCoordinates | null;
  referenceRegion: string;
  isLocating: boolean;
  locationError: string | null;
  networkPosts?: NetworkPost[];
  focusedNetworkPost?: NetworkPost | null;
  requestedCategory?: string | null;
  onClearRequestedCategory?: () => void;
  onClearFocusedNetworkPost?: () => void;
  onOpenNetworkLaunch?: () => void;
  onRequestLocation: () => void;
  onUpdateCoordinates: (coords: UserCoordinates) => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onAskInChat: (prompt: string) => void;
}

const NEARBY_CATEGORIES: Array<{
  id: string;
  label: string;
  hubCategory: string;
  includedPrimaryTypes: string[];
  textQuery?: string;
  icon: typeof Hospital;
}> = [
  {
    id: 'taxi',
    label: 'Táxis na Área',
    hubCategory: 'Táxis e Transporte',
    includedPrimaryTypes: ['taxi_stand'],
    textQuery: 'ponto de táxi rádio táxi cooperativa de táxi',
    icon: CarTaxiFront,
  },
  {
    id: 'hospital',
    label: 'Hospitais',
    hubCategory: 'Hospitais',
    includedPrimaryTypes: ['hospital'],
    icon: Hospital,
  },
  {
    id: 'pharmacy',
    label: 'Farmácias',
    hubCategory: 'Farmácias',
    includedPrimaryTypes: ['pharmacy'],
    icon: Pill,
  },
  {
    id: 'socorro',
    label: 'Socorro e Segurança',
    hubCategory: 'Socorro',
    includedPrimaryTypes: ['police', 'fire_station'],
    icon: ShieldAlert,
  },
  {
    id: 'gas_station',
    label: 'Abastecimento',
    hubCategory: 'Abastecimento',
    includedPrimaryTypes: ['gas_station'],
    icon: Fuel,
  },
  {
    id: 'school',
    label: 'Escolas',
    hubCategory: 'Escolas',
    includedPrimaryTypes: ['school', 'university'],
    icon: GraduationCap,
  },
  {
    id: 'hotel',
    label: 'Hotéis',
    hubCategory: 'Hotéis',
    includedPrimaryTypes: ['hotel', 'lodging'],
    icon: BedDouble,
  },
  {
    id: 'restaurant',
    label: 'Alimentação',
    hubCategory: 'Serviços Gerais',
    includedPrimaryTypes: ['restaurant'],
    icon: Utensils,
  },
  {
    id: 'civic',
    label: 'Órgãos Públicos',
    hubCategory: 'Órgãos Públicos',
    includedPrimaryTypes: ['city_hall', 'courthouse', 'post_office', 'local_government_office'],
    textQuery: 'prefeitura poupatempo defensoria órgão público atendimento cidadão',
    icon: Landmark,
  },
  {
    id: 'cultural',
    label: 'Cultura e Lazer',
    hubCategory: 'Cultura e Eventos',
    includedPrimaryTypes: ['museum', 'art_gallery', 'library', 'performing_arts_theater'],
    textQuery: 'centro cultural museu biblioteca teatro evento cultural',
    icon: Palette,
  },
  {
    id: 'business',
    label: 'Empresas e Bancos',
    hubCategory: 'Empresarial B2B',
    includedPrimaryTypes: ['bank', 'supermarket', 'store'],
    icon: Building2,
  },
];

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();
  return (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('OVERQUOTAMAPERROR') ||
    upper.includes('QUOTAEXCEEDEDERROR') ||
    upper.includes('QUOTA')
  );
}

function triggerQuotaWarningIfNeeded(err: unknown): boolean {
  if (isQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function haversineDistanceKm(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    2 *
    Math.atan2(
      Math.sqrt(
        sinDLat * sinDLat +
          Math.cos((a.lat * Math.PI) / 180) *
            Math.cos((b.lat * Math.PI) / 180) *
            sinDLng *
            sinDLng
      ),
      Math.sqrt(
        1 -
          (sinDLat * sinDLat +
            Math.cos((a.lat * Math.PI) / 180) *
              Math.cos((b.lat * Math.PI) / 180) *
              sinDLng *
              sinDLng)
      )
    );
  return R * c;
}

function formatBusinessStatus(status?: string): string {
  if (!status) return '';
  switch (status) {
    case 'OPERATIONAL':
      return 'Em funcionamento';
    case 'CLOSED_TEMPORARILY':
      return 'Fechado temporariamente';
    case 'CLOSED_PERMANENTLY':
      return 'Fechado permanentemente';
    default:
      return status;
  }
}

function normalizePlaceToResult(
  place: google.maps.places.Place,
  anchor: google.maps.LatLngLiteral,
  categoryLabel: string,
  geometryLib: google.maps.GeometryLibrary | null
): PlaceSearchResult | null {
  if (!place.location) return null;
  const lat = place.location.lat();
  const lng = place.location.lng();
  const point = { lat, lng };
  const distanceMeters = geometryLib
    ? geometryLib.spherical.computeDistanceBetween(anchor, place.location)
    : haversineDistanceKm(anchor, point) * 1000;

  let photoUri: string | undefined;
  let photoAttribution: string | undefined;
  if (place.photos && place.photos.length > 0) {
    try {
      photoUri = place.photos[0].getURI({ maxWidth: 420, maxHeight: 260 });
      const attr = place.photos[0].authorAttributions?.[0];
      if (attr?.displayName) {
        photoAttribution = attr.displayName;
      }
    } catch {
      // Ignore photo URI errors
    }
  }

  return {
    id: place.id || `${lat}-${lng}-${place.displayName || 'place'}`,
    name: place.displayName || 'Local encontrado',
    address: place.formattedAddress || 'Endereço não informado',
    location: point,
    distanceKm: distanceMeters / 1000,
    categoryLabel,
    primaryType: place.primaryTypeDisplayName ?? undefined,
    phone: place.nationalPhoneNumber ?? undefined,
    rating: place.rating ?? undefined,
    userRatingCount: place.userRatingCount ?? undefined,
    businessStatus: place.businessStatus ?? undefined,
    websiteUri: place.websiteURI ?? undefined,
    googleMapsUri: place.googleMapsURI ?? undefined,
    wheelchairAccessible:
      place.accessibilityOptions?.hasWheelchairAccessibleEntrance ?? undefined,
    hasParking:
      Boolean(
        place.parkingOptions?.hasFreeParkingLot ||
          place.parkingOptions?.hasPaidParkingLot ||
          place.parkingOptions?.hasFreeStreetParking
      ) || undefined,
    photoUri,
    photoAttribution,
  };
}

function MapLayersController({
  trafficEnabled,
  transitEnabled,
  bicyclingEnabled,
  mapTypeId,
  tilt,
  heading,
}: {
  trafficEnabled: boolean;
  transitEnabled: boolean;
  bicyclingEnabled: boolean;
  mapTypeId: MapBaseType;
  tilt: number;
  heading: number;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  const trafficLayerRef = useRef<google.maps.TrafficLayer | null>(null);
  const transitLayerRef = useRef<google.maps.TransitLayer | null>(null);
  const bicyclingLayerRef = useRef<google.maps.BicyclingLayer | null>(null);

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapTypeId);
  }, [map, mapTypeId]);

  useEffect(() => {
    if (!map) return;
    map.setTilt(tilt);
    map.setHeading(heading);
  }, [map, tilt, heading]);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!trafficLayerRef.current) {
      trafficLayerRef.current = new mapsLib.TrafficLayer();
    }
    trafficLayerRef.current.setMap(trafficEnabled ? map : null);
    return () => {
      trafficLayerRef.current?.setMap(null);
    };
  }, [map, mapsLib, trafficEnabled]);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!transitLayerRef.current) {
      transitLayerRef.current = new mapsLib.TransitLayer();
    }
    transitLayerRef.current.setMap(transitEnabled ? map : null);
    return () => {
      transitLayerRef.current?.setMap(null);
    };
  }, [map, mapsLib, transitEnabled]);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!bicyclingLayerRef.current) {
      bicyclingLayerRef.current = new mapsLib.BicyclingLayer();
    }
    bicyclingLayerRef.current.setMap(bicyclingEnabled ? map : null);
    return () => {
      bicyclingLayerRef.current?.setMap(null);
    };
  }, [map, mapsLib, bicyclingEnabled]);

  return null;
}

function PlaceAutocompleteInput({
  anchor,
  radiusMeters,
  onPlaceChosen,
  onSearchError,
}: {
  anchor: google.maps.LatLngLiteral;
  radiusMeters: number;
  onPlaceChosen: (result: PlaceSearchResult) => void;
  onSearchError: (msg: string) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const geometryLib = useMapsLibrary('geometry');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const autocompleteElRef = useRef<google.maps.places.PlaceAutocompleteElement | null>(null);

  const onPlaceChosenRef = useRef(onPlaceChosen);
  const onSearchErrorRef = useRef(onSearchError);
  const anchorRef = useRef(anchor);
  const geometryRef = useRef(geometryLib);

  onPlaceChosenRef.current = onPlaceChosen;
  onSearchErrorRef.current = onSearchError;
  anchorRef.current = anchor;
  geometryRef.current = geometryLib;

  useEffect(() => {
    if (!placesLib || !containerRef.current) return;

    const el = new placesLib.PlaceAutocompleteElement({
      includedRegionCodes: ['br'],
      locationBias: {
        center: anchorRef.current,
        radius: Math.min(Math.max(radiusMeters, 500), 50000),
      },
    });
    el.setAttribute('internal-usage-attribution-ids', ATTRIBUTION_ID);
    el.setAttribute('placeholder', 'Buscar endereço, bairro ou local no raio de 20 km...');
    el.style.width = '100%';
    el.style.display = 'block';

    const handleSelect = async (event: Event) => {
      const selectEv = event as unknown as {
        placePrediction?: google.maps.places.PlacePrediction;
      };
      if (!selectEv.placePrediction) return;
      try {
        const place = selectEv.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'primaryTypeDisplayName',
            'nationalPhoneNumber',
            'rating',
            'userRatingCount',
            'businessStatus',
            'websiteURI',
            'googleMapsURI',
            'accessibilityOptions',
            'parkingOptions',
            'photos',
          ],
        });
        const normalized = normalizePlaceToResult(
          place,
          anchorRef.current,
          'Busca por Endereço',
          geometryRef.current
        );
        if (normalized) {
          onPlaceChosenRef.current(normalized);
        }
      } catch (err) {
        triggerQuotaWarningIfNeeded(err);
        onSearchErrorRef.current('Não foi possível carregar os detalhes do endereço selecionado.');
      }
    };

    el.addEventListener('gmp-select', handleSelect);
    containerRef.current.replaceChildren(el);
    autocompleteElRef.current = el;

    return () => {
      el.removeEventListener('gmp-select', handleSelect);
      el.remove();
      autocompleteElRef.current = null;
    };
  }, [placesLib, radiusMeters]);

  useEffect(() => {
    if (!autocompleteElRef.current) return;
    autocompleteElRef.current.locationBias = {
      center: anchor,
      radius: Math.min(Math.max(radiusMeters, 500), 50000),
    };
  }, [anchor, radiusMeters]);

  return (
    <div
      ref={containerRef}
      className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white overflow-hidden"
    />
  );
}

function StreetViewViewer({
  target,
  onClose,
}: {
  target: google.maps.LatLngLiteral;
  onClose: () => void;
}) {
  const streetViewLib = useMapsLibrary('streetView');
  const panoContainerRef = useRef<HTMLDivElement | null>(null);
  const panoramaRef = useRef<google.maps.StreetViewPanorama | null>(null);
  const [svStatus, setSvStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [svDescription, setSvDescription] = useState<string>('');

  useEffect(() => {
    if (!streetViewLib || !panoContainerRef.current) return;
    let cancelled = false;
    setSvStatus('loading');

    const service = new streetViewLib.StreetViewService();
    service
      .getPanorama({
        location: target,
        radius: 150,
        preference: streetViewLib.StreetViewPreference.NEAREST,
        source: streetViewLib.StreetViewSource.DEFAULT,
      })
      .then(({ data }) => {
        if (cancelled || !panoContainerRef.current) return;
        const panoId = data?.location?.pano;
        if (!panoId) {
          setSvStatus('unavailable');
          return;
        }
        setSvDescription(data.location?.description || 'Visão 360° disponível');
        if (!panoramaRef.current) {
          panoramaRef.current = new streetViewLib.StreetViewPanorama(panoContainerRef.current, {
            pano: panoId,
            pov: { heading: 0, pitch: 5 },
            addressControl: true,
            linksControl: true,
            panControl: true,
            zoomControl: true,
            fullscreenControl: true,
            enableCloseButton: false,
            visible: true,
          });
        } else {
          panoramaRef.current.setPano(panoId);
          panoramaRef.current.setVisible(true);
        }
        setSvStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        triggerQuotaWarningIfNeeded(err);
        setSvStatus('unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [streetViewLib, target.lat, target.lng]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900">Google Street View 360°</div>
            <div className="truncate text-[11px] text-slate-500 tabular-nums">
              {svStatus === 'ready'
                ? svDescription
                : `${target.lat.toFixed(5)}, ${target.lng.toFixed(5)}`}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar Street View"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="relative h-[240px] w-full min-w-[200px] bg-slate-900">
        <div ref={panoContainerRef} className="h-full w-full" />
        {svStatus === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/75 text-xs font-medium text-white">
            Carregando panorama Street View 360°...
          </div>
        )}
        {svStatus === 'unavailable' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900 px-4 text-center text-xs text-slate-200">
            <Eye className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="font-medium">Sem cobertura Street View neste ponto exato.</p>
            <p className="text-[11px] text-slate-400">
              Toque em uma via próxima no mapa ou selecione outro local no raio de 20 km.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function RegionalGpsInner({
  userLocation,
  referenceRegion,
  isLocating,
  locationError,
  networkPosts = [],
  focusedNetworkPost,
  requestedCategory,
  onClearRequestedCategory,
  onClearFocusedNetworkPost,
  onOpenNetworkLaunch,
  onRequestLocation,
  onUpdateCoordinates,
  onAddContact,
  onAskInChat,
}: RegionalGpsMapViewProps) {
  const apiStatus = useApiLoadingStatus();
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const geometryLib = useMapsLibrary('geometry');

  const [anchor, setAnchor] = useState<google.maps.LatLngLiteral>(() =>
    userLocation
      ? { lat: userLocation.latitude, lng: userLocation.longitude }
      : DEFAULT_ANCHOR
  );
  const [hasAnchoredToGps, setHasAnchoredToGps] = useState(Boolean(userLocation));
  const [radiusKm, setRadiusKm] = useState<number>(20);
  const [watchEnabled, setWatchEnabled] = useState(false);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number | null>(null);

  // Full Google Maps attributes
  const [mapTypeId, setMapTypeId] = useState<MapBaseType>('roadmap');
  const [tilt, setTilt] = useState<number>(0);
  const [heading, setHeading] = useState<number>(0);
  const [colorScheme, setColorScheme] = useState<ColorScheme>(ColorScheme.LIGHT);
  const [trafficEnabled, setTrafficEnabled] = useState(true);
  const [transitEnabled, setTransitEnabled] = useState(false);
  const [bicyclingEnabled, setBicyclingEnabled] = useState(false);

  // Places search within 20 km
  const [activeCategory, setActiveCategory] = useState<string>(requestedCategory || 'hospital');
  const [customQuery, setCustomQuery] = useState('');
  const [places, setPlaces] = useState<PlaceSearchResult[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(null);
  const [selectedNetworkPost, setSelectedNetworkPost] = useState<
    (NetworkPost & { distanceKm: number; location: google.maps.LatLngLiteral }) | null
  >(null);
  const [markerElements, setMarkerElements] = useState<
    Record<string, google.maps.marker.AdvancedMarkerElement>
  >({});
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savedHubIds, setSavedHubIds] = useState<Record<string, boolean>>({});
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  // Routes API state
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVING');
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);
  const [avoidFerries, setAvoidFerries] = useState(false);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [isRouting, setIsRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);

  // Street View state
  const [streetViewTarget, setStreetViewTarget] = useState<google.maps.LatLngLiteral | null>(null);

  const lastSearchKeyRef = useRef<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const radiusMeters = radiusKm * 1000;

  const nearbyNetworkPosts = useMemo(() => {
    return networkPosts
      .filter(
        (post) =>
          post.status === 'ativo' &&
          typeof post.latitude === 'number' &&
          typeof post.longitude === 'number'
      )
      .map((post) => {
        const location = { lat: post.latitude!, lng: post.longitude! };
        const distanceKm = haversineDistanceKm(anchor, location);
        return { ...post, location, distanceKm };
      })
      .filter((post) => post.distanceKm <= radiusKm + 0.5);
  }, [networkPosts, anchor, radiusKm]);

  useEffect(() => {
    if (
      focusedNetworkPost &&
      typeof focusedNetworkPost.latitude === 'number' &&
      typeof focusedNetworkPost.longitude === 'number'
    ) {
      const location = {
        lat: focusedNetworkPost.latitude,
        lng: focusedNetworkPost.longitude,
      };
      const distanceKm = haversineDistanceKm(anchor, location);
      setSelectedPlace(null);
      setSelectedNetworkPost({ ...focusedNetworkPost, location, distanceKm });
      if (map) {
        map.panTo(location);
        map.setZoom(14);
      }
      onClearFocusedNetworkPost?.();
    }
  }, [focusedNetworkPost, anchor, map, onClearFocusedNetworkPost]);

  // Sync initial userLocation when obtained
  useEffect(() => {
    if (userLocation && !hasAnchoredToGps) {
      const next = { lat: userLocation.latitude, lng: userLocation.longitude };
      setAnchor(next);
      setHasAnchoredToGps(true);
      if (map) {
        map.panTo(next);
        map.setZoom(11);
      }
    }
  }, [userLocation, hasAnchoredToGps, map]);

  // Auto-request GPS once on mount if not yet known
  useEffect(() => {
    if (!userLocation && !isLocating && !locationError) {
      onRequestLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time GPS watchPosition
  useEffect(() => {
    if (!watchEnabled || !('geolocation' in navigator)) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setAnchor(next);
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));
        setGpsSpeedKmh(
          pos.coords.speed != null && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 3.6)
            : null
        );
        onUpdateCoordinates({ latitude: next.lat, longitude: next.lng });
      },
      () => {
        setWatchEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [watchEnabled, onUpdateCoordinates]);

  // Fit 20 km radius circle cleanly on demand
  const fitRadiusToViewport = useCallback(
    (centerPoint: google.maps.LatLngLiteral, rKm: number) => {
      if (!map) return;
      const latDelta = rKm / 111.32;
      const cosLat = Math.max(Math.cos((centerPoint.lat * Math.PI) / 180), 0.2);
      const lngDelta = rKm / (111.32 * cosLat);
      map.fitBounds({
        north: centerPoint.lat + latDelta,
        south: centerPoint.lat - latDelta,
        east: centerPoint.lng + lngDelta,
        west: centerPoint.lng - lngDelta,
      });
    },
    [map]
  );

  // Clear rendered route polylines
  const clearRoutePolylines = useCallback(() => {
    routePolylinesRef.current.forEach((p) => p.setMap(null));
    routePolylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearRoutePolylines();
    };
  }, [clearRoutePolylines]);

  const registerMarkerRef = useCallback(
    (id: string) => (el: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerElements((prev) => {
        if (!el && !prev[id]) return prev;
        if (el && prev[id] === el) return prev;
        const next = { ...prev };
        if (el) {
          next[id] = el;
        } else {
          delete next[id];
        }
        return next;
      });
    },
    []
  );

  // Execute Nearby Search (New) constrained to the 20 km radius circle
  const runNearbyCategorySearch = useCallback(
    async (
      catId: string,
      centerPoint: google.maps.LatLngLiteral,
      rKm: number,
      force = false
    ) => {
      if (!placesLib) return;
      const cat = NEARBY_CATEGORIES.find((c) => c.id === catId) ?? NEARBY_CATEGORIES[0];
      const clampedMeters = Math.min(Math.max(rKm * 1000, 500), 50000);
      const reqKey = `nearby|${cat.id}|${centerPoint.lat.toFixed(4)}|${centerPoint.lng.toFixed(4)}|${clampedMeters}`;
      if (!force && lastSearchKeyRef.current === reqKey) return;
      lastSearchKeyRef.current = reqKey;

      setActiveCategory(cat.id);
      setIsSearchingPlaces(true);
      setSearchError(null);

      const fields = [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'primaryTypeDisplayName',
        'nationalPhoneNumber',
        'rating',
        'userRatingCount',
        'businessStatus',
        'websiteURI',
        'googleMapsURI',
        'accessibilityOptions',
        'parkingOptions',
        'photos',
      ];

      try {
        const nearbyPromise = placesLib.Place.searchNearby({
          fields,
          locationRestriction: {
            center: centerPoint,
            radius: clampedMeters,
          },
          includedPrimaryTypes: cat.includedPrimaryTypes,
          maxResultCount: 15,
          rankPreference: placesLib.SearchNearbyRankPreference.DISTANCE,
          language: 'pt-BR',
          region: 'BR',
          internalUsageAttributionIds: [ATTRIBUTION_ID],
        });

        const textPromise = cat.textQuery
          ? placesLib.Place.searchByText({
              textQuery: referenceRegion.trim()
                ? `${cat.textQuery} ${referenceRegion.trim()}`
                : cat.textQuery,
              fields,
              locationBias: {
                center: centerPoint,
                radius: clampedMeters,
              },
              maxResultCount: 15,
              language: 'pt-BR',
              region: 'BR',
              internalUsageAttributionIds: [ATTRIBUTION_ID],
            })
          : null;

        const [nearbySettled, textSettled] = await Promise.allSettled([
          nearbyPromise,
          textPromise ?? Promise.resolve({ places: [] as google.maps.places.Place[] }),
        ]);

        if (nearbySettled.status === 'rejected' && textSettled.status === 'rejected') {
          throw nearbySettled.reason;
        }

        const combinedRaw: google.maps.places.Place[] = [
          ...(nearbySettled.status === 'fulfilled' ? nearbySettled.value.places : []),
          ...(textSettled.status === 'fulfilled' ? textSettled.value.places : []),
        ];

        const deduped: Record<string, PlaceSearchResult> = {};
        for (const rawPlace of combinedRaw) {
          const norm = normalizePlaceToResult(rawPlace, centerPoint, cat.hubCategory, geometryLib);
          if (!norm) continue;
          if (norm.distanceKm > rKm + 0.5) continue;
          if (!deduped[norm.id]) {
            deduped[norm.id] = norm;
          }
        }

        const parsed = Object.values(deduped).sort((a, b) => {
          if (cat.id === 'taxi') {
            const aHasPhone = a.phone ? 0 : 1;
            const bHasPhone = b.phone ? 0 : 1;
            if (aHasPhone !== bHasPhone) return aHasPhone - bHasPhone;
          }
          return a.distanceKm - b.distanceKm;
        });

        setPlaces(parsed);
        if (parsed.length > 0) {
          setSelectedPlace(parsed[0]);
        } else {
          setSelectedPlace(null);
        }
      } catch (err) {
        triggerQuotaWarningIfNeeded(err);
        setSearchError(
          err instanceof Error
            ? `Erro na busca regional (${cat.label}): ${err.message}`
            : `Não foi possível buscar ${cat.label} no raio de ${rKm} km.`
        );
      } finally {
        setIsSearchingPlaces(false);
      }
    },
    [placesLib, geometryLib, referenceRegion]
  );

  // Execute Text Search (New) constrained within 20 km
  const handleCustomTextSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = customQuery.trim();
    if (!q || !placesLib) return;

    setIsSearchingPlaces(true);
    setSearchError(null);
    lastSearchKeyRef.current = `text|${q}|${anchor.lat.toFixed(4)}|${anchor.lng.toFixed(4)}|${radiusMeters}`;

    try {
      const { places: found } = await placesLib.Place.searchByText({
        textQuery: referenceRegion.trim() ? `${q} ${referenceRegion.trim()}` : q,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'primaryTypeDisplayName',
          'nationalPhoneNumber',
          'rating',
          'userRatingCount',
          'businessStatus',
          'websiteURI',
          'googleMapsURI',
          'accessibilityOptions',
          'parkingOptions',
          'photos',
        ],
        locationBias: {
          center: anchor,
          radius: Math.min(Math.max(radiusMeters, 500), 50000),
        },
        maxResultCount: 15,
        language: 'pt-BR',
        region: 'BR',
        internalUsageAttributionIds: [ATTRIBUTION_ID],
      });

      const parsed = found
        .map((p) => normalizePlaceToResult(p, anchor, 'Busca Regional', geometryLib))
        .filter((item): item is PlaceSearchResult => Boolean(item))
        .filter((item) => item.distanceKm <= radiusKm + 0.5)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      setPlaces(parsed);
      if (parsed.length > 0) {
        setSelectedPlace(parsed[0]);
        map?.panTo(parsed[0].location);
      } else {
        setSelectedPlace(null);
        setSearchError(
          `Nenhum resultado encontrado para "${q}" dentro do raio de ${radiusKm} km.`
        );
      }
    } catch (err) {
      triggerQuotaWarningIfNeeded(err);
      setSearchError(
        err instanceof Error
          ? `Falha na pesquisa por texto: ${err.message}`
          : 'Não foi possível executar a busca por texto.'
      );
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  useEffect(() => {
    if (!requestedCategory) return;
    setActiveCategory(requestedCategory);
    if (placesLib) {
      void runNearbyCategorySearch(requestedCategory, anchor, radiusKm, true);
    }
    onClearRequestedCategory?.();
  }, [requestedCategory, placesLib, anchor, radiusKm, runNearbyCategorySearch, onClearRequestedCategory]);

  // Initial search when places library becomes ready
  useEffect(() => {
    if (!placesLib) return;
    void runNearbyCategorySearch(activeCategory, anchor, radiusKm);
  }, [placesLib, activeCategory, anchor, radiusKm, runNearbyCategorySearch]);

  // Compute route via Routes API (modern Route.computeRoutes)
  const handleComputeRoute = useCallback(
    async (
      destinationTarget: { name: string; location: google.maps.LatLngLiteral },
      modeOverride?: TravelModeOption
    ) => {
      if (!routesLib || !map) return;
      const modeToUse = modeOverride ?? travelMode;
      setIsRouting(true);
      setRouteError(null);
      clearRoutePolylines();

      try {
        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: anchor,
          destination: destinationTarget.location,
          travelMode: modeToUse as google.maps.TravelModeString,
          routingPreference:
            modeToUse === 'DRIVING' || modeToUse === 'TWO_WHEELER'
              ? 'TRAFFIC_AWARE'
              : undefined,
          routeModifiers:
            modeToUse === 'DRIVING' || modeToUse === 'TWO_WHEELER'
              ? {
                  avoidTolls,
                  avoidHighways,
                  avoidFerries,
                }
              : undefined,
          fields: ['path', 'distanceMeters', 'durationMillis', 'localizedValues', 'viewport', 'legs'],
          language: 'pt-BR',
          region: 'BR',
          internalUsageAttributionIds: [ATTRIBUTION_ID],
        };

        const response = await routesLib.Route.computeRoutes(request);
        const primaryRoute = response.routes?.[0];
        if (!primaryRoute) {
          setRouteError(
            `Nenhuma rota encontrada no modo selecionado até ${destinationTarget.name}.`
          );
          setRouteSummary(null);
          return;
        }

        const polylines = primaryRoute.createPolylines();
        polylines.forEach((poly) => {
          poly.setOptions({
            strokeColor: modeToUse === 'WALKING' ? '#059669' : '#1d4ed8',
            strokeOpacity: 0.9,
            strokeWeight: 6,
          });
          poly.setMap(map);
        });
        routePolylinesRef.current = polylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        const leg = primaryRoute.legs?.[0];
        const steps: RouteStepSummary[] = (leg?.steps ?? [])
          .filter((s) => Boolean(s.instructions || s.localizedValues?.distance))
          .slice(0, 12)
          .map((s) => ({
            instruction: s.instructions || 'Siga pela via indicada',
            distanceText:
              s.localizedValues?.distance || `${Math.round(s.distanceMeters)} m`,
            durationText: s.localizedValues?.staticDuration || '',
            maneuver: s.maneuver ?? undefined,
          }));

        const distMeters = primaryRoute.distanceMeters ?? leg?.distanceMeters ?? 0;
        const durMillis = primaryRoute.durationMillis ?? leg?.durationMillis ?? 0;

        setRouteSummary({
          destinationName: destinationTarget.name,
          distanceKm: distMeters / 1000,
          durationMinutes: Math.max(1, Math.round(durMillis / 60000)),
          distanceText:
            primaryRoute.localizedValues?.distance ||
            `${(distMeters / 1000).toFixed(1)} km`,
          durationText:
            primaryRoute.localizedValues?.duration ||
            `${Math.max(1, Math.round(durMillis / 60000))} min`,
          travelMode: modeToUse,
          steps,
        });
      } catch (err) {
        triggerQuotaWarningIfNeeded(err);
        setRouteError(
          err instanceof Error
            ? `Erro ao calcular rota: ${err.message}`
            : 'Não foi possível calcular a rota até o destino.'
        );
      } finally {
        setIsRouting(false);
      }
    },
    [routesLib, map, anchor, travelMode, avoidTolls, avoidHighways, avoidFerries, clearRoutePolylines]
  );

  const handleSavePlaceToHub = useCallback(
    (place: PlaceSearchResult) => {
      onAddContact({
        name: place.name,
        category: place.categoryLabel || 'Serviços Gerais',
        intent: 'oferta',
        scale: 'menor',
        phone: place.phone,
        websiteOrMap: place.googleMapsUri || place.websiteUri,
        region: `${radiusKm} km GPS (${place.distanceKm.toFixed(1)} km)`,
        notes: `${place.address}${
          place.rating ? ` · Avaliação ${place.rating.toFixed(1)}★` : ''
        }`,
      });
      setSavedHubIds((prev) => ({ ...prev, [place.id]: true }));
    },
    [onAddContact, radiusKm]
  );

  const handleCopyPlacePhone = useCallback((placeId: string, phone: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(phone).then(() => {
        setCopiedPhoneId(placeId);
        window.setTimeout(() => {
          setCopiedPhoneId((prev) => (prev === placeId ? null : prev));
        }, 1800);
      });
    }
  }, []);

  const handleAutocompleteChosen = useCallback(
    (result: PlaceSearchResult) => {
      setAnchor(result.location);
      setHasAnchoredToGps(true);
      setSelectedPlace(result);
      setPlaces((prev) => [result, ...prev.filter((p) => p.id !== result.id)]);
      if (map) {
        map.panTo(result.location);
        map.setZoom(13);
      }
    },
    [map]
  );

  const activeCategoryObj = useMemo(
    () => NEARBY_CATEGORIES.find((c) => c.id === activeCategory) ?? NEARBY_CATEGORIES[0],
    [activeCategory]
  );

  if (apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-amber-200 bg-white p-6 text-center shadow-xs">
          <AlertTriangle className="mx-auto h-7 w-7 text-amber-600 mb-3" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            Falha ao carregar Google Maps Platform
          </h2>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Verifique a chave <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span>, as
            restrições de domínio HTTP e a cota ativa no Google Cloud.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden bg-slate-50">
      {/* Painel lateral de controles GPS 20 km + Atributos Google Maps + Resultados */}
      <aside className="w-full lg:w-[410px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col max-h-[48vh] lg:max-h-full overflow-y-auto">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <Radar className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>GPS Regional ({radiusKm} km)</span>
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Âncora: {anchor.lat.toFixed(5)}, {anchor.lng.toFixed(5)}
                {gpsAccuracyMeters !== null ? ` · ±${gpsAccuracyMeters} m` : ''}
                {gpsSpeedKmh !== null ? ` · ${gpsSpeedKmh} km/h` : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={() => fitRadiusToViewport(anchor, radiusKm)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0"
              title="Enquadrar círculo regional no mapa"
            >
              <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Enquadrar {radiusKm} km</span>
            </button>
          </div>

          {/* Controles de GPS em tempo real e raio de 20 km */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setHasAnchoredToGps(false);
                onRequestLocation();
              }}
              disabled={isLocating}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isLocating ? 'Localizando...' : 'Meu GPS Atual'}</span>
            </button>

            <button
              type="button"
              onClick={() => setWatchEnabled((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                watchEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{watchEnabled ? 'Rastreio Ativo' : 'Rastrear ao Vivo'}</span>
            </button>
          </div>

          {onOpenNetworkLaunch && (
            <button
              type="button"
              onClick={onOpenNetworkLaunch}
              className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100/70"
            >
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Lançar na Rede ({nearbyNetworkPosts.length} ativos no raio)</span>
              </span>
              <span className="text-[11px] underline">Publicar</span>
            </button>
          )}

          {locationError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              {locationError} Você pode buscar qualquer cidade ou clicar no mapa para centralizar
              o raio de {radiusKm} km.
            </div>
          )}

          {/* Controle do Raio Regional (padrão 20 km, até 50 km) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="radius-range" className="font-semibold text-slate-800">
                Raio de cobertura regional
              </label>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-blue-700 tabular-nums">{radiusKm} km</span>
                {radiusKm !== 20 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRadiusKm(20);
                      fitRadiusToViewport(anchor, 20);
                    }}
                    className="rounded border border-blue-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                  >
                    Fixar 20 km
                  </button>
                )}
              </div>
            </div>
            <input
              id="radius-range"
              type="range"
              min={1}
              max={50}
              step={1}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
            <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>1 km</span>
              <span>20 km (padrão regional)</span>
              <span>50 km</span>
            </div>
          </div>

          {/* Autocomplete Places API (New) montado imperativamente */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-700">
              Autocomplete de endereços e lugares (Places API New)
            </span>
            <PlaceAutocompleteInput
              anchor={anchor}
              radiusMeters={radiusMeters}
              onPlaceChosen={handleAutocompleteChosen}
              onSearchError={(msg) => setSearchError(msg)}
            />
          </div>

          {/* Busca textual dentro do raio de 20 km */}
          <form onSubmit={handleCustomTextSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder={`Ex: UPA, autopeças, cartório em ${radiusKm} km...`}
                aria-label="Pesquisar texto no raio regional"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!customQuery.trim() || isSearchingPlaces}
              className="min-h-[40px] rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 shrink-0"
            >
              Buscar
            </button>
          </form>
        </div>

        {/* Todos os Atributos Google Maps (Camadas, Tipo, 3D/Tilt, Rotação, Tema) */}
        <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Atributos do Google Maps</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setColorScheme((prev) =>
                  prev === ColorScheme.LIGHT ? ColorScheme.DARK : ColorScheme.LIGHT
                )
              }
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              Tema: {colorScheme === ColorScheme.DARK ? 'Escuro' : 'Claro'}
            </button>
          </div>

          {/* Tipo de Mapa */}
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'roadmap', label: 'Mapa', icon: MapIcon },
                { id: 'satellite', label: 'Satélite', icon: Satellite },
                { id: 'hybrid', label: 'Híbrido', icon: Layers },
                { id: 'terrain', label: 'Terreno', icon: Compass },
              ] as const
            ).map((opt) => {
              const IconComp = opt.icon;
              const active = mapTypeId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMapTypeId(opt.id)}
                  className={`flex min-h-[36px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Camadas ao Vivo: Trânsito, Transporte Público, Ciclovias + 3D + Rotação */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTrafficEnabled((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                trafficEnabled
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Car className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trânsito</span>
            </button>

            <button
              type="button"
              onClick={() => setTransitEnabled((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                transitEnabled
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Transporte</span>
            </button>

            <button
              type="button"
              onClick={() => setBicyclingEnabled((prev) => !prev)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                bicyclingEnabled
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bike className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ciclovias</span>
            </button>

            <button
              type="button"
              onClick={() => setTilt((prev) => (prev === 0 ? 45 : 0))}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                tilt > 0
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>3D ({tilt}°)</span>
            </button>

            <button
              type="button"
              onClick={() => setHeading((prev) => (prev + 90) % 360)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 tabular-nums"
              title="Girar câmera em 90°"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{heading}°</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStreetViewTarget((prev) =>
                  prev ? null : selectedPlace?.location ?? anchor
                )
              }
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                streetViewTarget
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Street View</span>
            </button>
          </div>
        </div>

        {/* Categorias Regionais no Raio de 20 km (Places API New) */}
        <div className="p-4 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Explorar no raio de {radiusKm} km
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {isSearchingPlaces ? 'Buscando...' : `${places.length} locais`}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {NEARBY_CATEGORIES.map((cat) => {
              const IconComp = cat.icon;
              const isSelected = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => void runNearbyCategorySearch(cat.id, anchor, radiusKm, true)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {activeCategory === 'taxi' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
              <span className="font-medium tabular-nums">
                {places.filter((p) => Boolean(p.phone)).length} com telefone direto neste raio de{' '}
                {radiusKm} km
              </span>
              <button
                type="button"
                onClick={() =>
                  onAskInChat(
                    `Liste telefones reais de pontos de táxi, rádio táxi e cooperativas de táxi em um raio de ${radiusKm} km das coordenadas (${anchor.lat.toFixed(
                      5
                    )}, ${anchor.lng.toFixed(5)})${
                      referenceRegion.trim() ? ` (${referenceRegion.trim()})` : ''
                    }.`
                  )
                }
                className="font-semibold text-blue-700 underline hover:text-blue-800"
              >
                Consultar táxis no Chat
              </button>
            </div>
          )}
        </div>

        {/* Resumo de Rota Ativa (Routes API) */}
        {(routeSummary || routeError || isRouting) && (
          <div className="p-4 border-b border-slate-200 bg-blue-50/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <RouteIcon className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <span>Rota (Routes API)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearRoutePolylines();
                  setRouteSummary(null);
                  setRouteError(null);
                }}
                className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                Limpar rota
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'DRIVING', label: 'Carro', icon: Car },
                  { id: 'WALKING', label: 'A pé', icon: Footprints },
                  { id: 'TRANSIT', label: 'Ônibus/Metrô', icon: Bus },
                  { id: 'BICYCLING', label: 'Bike', icon: Bike },
                ] as const
              ).map((m) => {
                const IconComp = m.icon;
                const active = travelMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setTravelMode(m.id);
                      if (selectedPlace) {
                        void handleComputeRoute(selectedPlace, m.id);
                      }
                    }}
                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                      active
                        ? 'border-blue-600 bg-white text-blue-800'
                        : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <IconComp className="h-3 w-3" aria-hidden="true" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {(travelMode === 'DRIVING' || travelMode === 'TWO_WHEELER') && (
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-700">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidTolls}
                    onChange={(e) => setAvoidTolls(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Evitar pedágios</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidHighways}
                    onChange={(e) => setAvoidHighways(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Evitar rodovias</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidFerries}
                    onChange={(e) => setAvoidFerries(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Evitar balsas</span>
                </label>
              </div>
            )}

            {isRouting && (
              <div className="text-xs text-blue-800 font-medium">
                Calculando melhor trajeto com trânsito em tempo real...
              </div>
            )}
            {routeError && (
              <div className="text-xs text-red-700 font-medium">{routeError}</div>
            )}
            {routeSummary && !isRouting && (
              <div className="rounded-lg border border-blue-200 bg-white p-3 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-900">
                    Para: {routeSummary.destinationName}
                  </span>
                  <span className="text-xs font-bold text-blue-700 tabular-nums shrink-0">
                    {routeSummary.distanceText} · {routeSummary.durationText}
                  </span>
                </div>
                {routeSummary.steps.length > 0 && (
                  <ol className="max-h-36 overflow-y-auto space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600 list-decimal pl-4">
                    {routeSummary.steps.map((st, idx) => (
                      <li key={idx} className="leading-snug">
                        <span className="text-slate-800">{st.instruction}</span>{' '}
                        <span className="text-slate-400 tabular-nums">({st.distanceText})</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        )}

        {/* Lista de Resultados no Raio de 20 km */}
        <div className="p-4 space-y-2.5 flex-1">
          {searchError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {searchError}
            </div>
          )}

          {!isSearchingPlaces && places.length === 0 && !searchError && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-600">
              Nenhum resultado de {activeCategoryObj.label.toLowerCase()} encontrado no raio de{' '}
              <span className="font-semibold tabular-nums">{radiusKm} km</span>. Tente ampliar o
              raio ou pesquisar outro termo.
            </div>
          )}

          {places.map((place) => {
            const isSelected = selectedPlace?.id === place.id;
            const isSaved = Boolean(savedHubIds[place.id]);
            return (
              <div
                key={place.id}
                className={`rounded-xl border p-3 transition-colors ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlace(place);
                    map?.panTo(place.location);
                    if ((map?.getZoom() ?? 11) < 13) {
                      map?.setZoom(14);
                    }
                  }}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {place.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                        {place.address}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums">
                      {place.distanceKm.toFixed(1)} km
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    {place.rating != null && (
                      <span className="inline-flex items-center gap-0.5 font-medium text-amber-700 tabular-nums">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                        {place.rating.toFixed(1)}
                        {place.userRatingCount ? ` (${place.userRatingCount})` : ''}
                      </span>
                    )}
                    {place.phone && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {place.phone}
                      </span>
                    )}
                    {place.businessStatus && (
                      <span className="text-slate-500">
                        {formatBusinessStatus(place.businessStatus)}
                      </span>
                    )}
                    {place.wheelchairAccessible && (
                      <span className="text-emerald-700 font-medium">Acessível</span>
                    )}
                  </div>
                </button>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                  {place.phone && (
                    <>
                      <a
                        href={`tel:${place.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 tabular-nums"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        <span>Ligar {place.phone}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPlacePhone(place.id, place.phone!)}
                        aria-label={`Copiar telefone de ${place.name}`}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {copiedPhoneId === place.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-700">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlace(place);
                      void handleComputeRoute(place);
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-blue-700 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-800"
                  >
                    <RouteIcon className="h-3 w-3" aria-hidden="true" />
                    <span>Rota</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlace(place);
                      setStreetViewTarget(place.location);
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    <span>Street View</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSavePlaceToHub(place)}
                    disabled={isSaved}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                  >
                    {isSaved ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Salvo</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                        <span>Hub</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onAskInChat(
                        `Analise o local "${place.name}" (${place.address}, a ${place.distanceKm.toFixed(
                          1
                        )} km do meu GPS${
                          place.phone ? `, telefone ${place.phone}` : ''
                        }) e informe detalhes úteis e alternativas próximas no raio de ${radiusKm} km.`
                      )
                    }
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <MessageSquare className="h-3 w-3" aria-hidden="true" />
                    <span>IAI</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Área do Mapa Interativo + Street View */}
      <section className="flex-1 flex flex-col min-w-0 min-h-[380px] overflow-hidden">
        <div className="relative flex-1 min-h-[360px] w-full">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={anchor}
            defaultZoom={11}
            gestureHandling="greedy"
            colorScheme={colorScheme}
            mapTypeControl={true}
            streetViewControl={true}
            fullscreenControl={true}
            zoomControl={true}
            scaleControl={true}
            rotateControl={true}
            internalUsageAttributionIds={[ATTRIBUTION_ID]}
            onClick={(ev) => {
              const clicked = ev.detail.latLng;
              if (!clicked) return;
              if (ev.detail.placeId && placesLib) {
                const p = new placesLib.Place({ id: ev.detail.placeId });
                void p
                  .fetchFields({
                    fields: [
                      'id',
                      'displayName',
                      'formattedAddress',
                      'location',
                      'primaryTypeDisplayName',
                      'nationalPhoneNumber',
                      'rating',
                      'userRatingCount',
                      'businessStatus',
                      'websiteURI',
                      'googleMapsURI',
                      'accessibilityOptions',
                      'parkingOptions',
                      'photos',
                    ],
                  })
                  .then(() => {
                    const norm = normalizePlaceToResult(p, anchor, 'Ponto do Mapa', geometryLib);
                    if (norm) {
                      setSelectedPlace(norm);
                      setPlaces((prev) => [norm, ...prev.filter((item) => item.id !== norm.id)]);
                    }
                  })
                  .catch((err) => {
                    triggerQuotaWarningIfNeeded(err);
                  });
              }
            }}
            style={{ width: '100%', height: '100%' }}
          >
            <MapLayersController
              trafficEnabled={trafficEnabled}
              transitEnabled={transitEnabled}
              bicyclingEnabled={bicyclingEnabled}
              mapTypeId={mapTypeId}
              tilt={tilt}
              heading={heading}
            />

            {/* Círculo Regional de 20 km */}
            <Circle
              center={anchor}
              radius={radiusMeters}
              strokeColor="#1d4ed8"
              strokeOpacity={0.85}
              strokeWeight={2}
              fillColor="#3b82f6"
              fillOpacity={0.08}
              clickable={false}
            />

            {/* Marcador da Âncora GPS do Usuário */}
            <AdvancedMarker
              position={anchor}
              draggable={true}
              onDragEnd={(ev) => {
                if (!ev.latLng) return;
                const next = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
                setAnchor(next);
                onUpdateCoordinates({ latitude: next.lat, longitude: next.lng });
              }}
              title="Sua localização GPS (arraste para ajustar centro de 20 km)"
            >
              <Pin
                background="#1d4ed8"
                borderColor="#ffffff"
                glyphColor="#ffffff"
                scale={1.15}
                glyphText="GPS"
              />
            </AdvancedMarker>

            {/* Marcadores dos Locais Encontrados no Raio */}
            {places.map((place, index) => {
              const isSelected = selectedPlace?.id === place.id;
              return (
                <AdvancedMarker
                  key={place.id}
                  ref={registerMarkerRef(place.id)}
                  position={place.location}
                  title={`${place.name} (${place.distanceKm.toFixed(1)} km)`}
                  onClick={() => {
                    setSelectedNetworkPost(null);
                    setSelectedPlace(place);
                  }}
                >
                  <Pin
                    background={isSelected ? '#0f172a' : '#dc2626'}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.2 : 0.95}
                    glyphText={String(index + 1)}
                  />
                </AdvancedMarker>
              );
            })}

            {/* Marcadores de Grupos Empresariais e Pessoas Próximas lançados na Rede */}
            {nearbyNetworkPosts.map((post) => {
              const markerKey = `net-${post.id}`;
              const isSelected = selectedNetworkPost?.id === post.id;
              const isGroup = post.senderType === 'grupo_empresarial';
              return (
                <AdvancedMarker
                  key={markerKey}
                  ref={registerMarkerRef(markerKey)}
                  position={post.location}
                  title={`${post.title} — ${isGroup ? 'Grupo Empresarial' : 'Pessoa Próxima'} (${post.distanceKm.toFixed(1)} km)`}
                  onClick={() => {
                    setSelectedPlace(null);
                    setSelectedNetworkPost(post);
                  }}
                >
                  <Pin
                    background={isGroup ? '#047857' : '#6d28d9'}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.22 : 1.0}
                    glyphText={isGroup ? 'GE' : 'PP'}
                  />
                </AdvancedMarker>
              );
            })}

            {selectedPlace && markerElements[selectedPlace.id] && (
              <InfoWindow
                anchor={markerElements[selectedPlace.id]}
                onCloseClick={() => setSelectedPlace(null)}
                maxWidth={290}
              >
                <div className="space-y-2 p-0.5 text-slate-900">
                  {selectedPlace.photoUri && (
                    <div>
                      <img
                        src={selectedPlace.photoUri}
                        alt={selectedPlace.name}
                        className="h-28 w-full rounded-md object-cover"
                      />
                      {selectedPlace.photoAttribution && (
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          Foto: {selectedPlace.photoAttribution}
                        </div>
                      )}
                    </div>
                  )}
                  <div>
                    <div className="text-xs font-bold text-slate-900">{selectedPlace.name}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {selectedPlace.address}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {selectedPlace.distanceKm.toFixed(1)} km do GPS
                    </span>
                    {selectedPlace.rating != null && (
                      <span>★ {selectedPlace.rating.toFixed(1)}</span>
                    )}
                    {selectedPlace.phone && (
                      <a
                        href={`tel:${selectedPlace.phone.replace(/[^\d+]/g, '')}`}
                        className="font-semibold text-emerald-700 underline"
                      >
                        {selectedPlace.phone}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleComputeRoute(selectedPlace)}
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                    >
                      Traçar Rota
                    </button>
                    <button
                      type="button"
                      onClick={() => setStreetViewTarget(selectedPlace.location)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Street View
                    </button>
                    {selectedPlace.googleMapsUri && (
                      <a
                        href={selectedPlace.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        <span>Maps</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}

            {selectedNetworkPost && markerElements[`net-${selectedNetworkPost.id}`] && (
              <InfoWindow
                anchor={markerElements[`net-${selectedNetworkPost.id}`]}
                onCloseClick={() => setSelectedNetworkPost(null)}
                maxWidth={290}
              >
                <div className="space-y-2 p-0.5 text-slate-900">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    {selectedNetworkPost.senderType === 'grupo_empresarial'
                      ? 'Grupo Empresarial na Rede'
                      : 'Pessoa Próxima na Rede'}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {selectedNetworkPost.title}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {selectedNetworkPost.groupName
                        ? `${selectedNetworkPost.groupName} · ${selectedNetworkPost.authorName}`
                        : selectedNetworkPost.authorName}
                    </div>
                    <p className="text-[11px] text-slate-700 mt-1 line-clamp-3">
                      {selectedNetworkPost.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {selectedNetworkPost.distanceKm.toFixed(1)} km do GPS
                    </span>
                    {selectedNetworkPost.contactChannel && (
                      <span>{selectedNetworkPost.contactChannel}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleComputeRoute({
                          name: selectedNetworkPost.title,
                          location: selectedNetworkPost.location,
                        })
                      }
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                    >
                      Traçar Rota
                    </button>
                    {onOpenNetworkLaunch && (
                      <button
                        type="button"
                        onClick={onOpenNetworkLaunch}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Abrir Rede
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        {/* Painel Street View 360° acoplado quando ativado */}
        {streetViewTarget && (
          <div className="border-t border-slate-200 bg-white p-3">
            <StreetViewViewer
              target={streetViewTarget}
              onClose={() => setStreetViewTarget(null)}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export function RegionalGpsMapView(props: RegionalGpsMapViewProps) {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-amber-200 bg-white p-6 text-center shadow-xs">
          <AlertTriangle className="mx-auto h-7 w-7 text-amber-600 mb-3" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            Chave Google Maps não configurada
          </h2>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Configure <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> nos segredos do
            ambiente para ativar o GPS regional de 20 km com Google Maps, Street View, Places e
            Routes API.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="pt-BR"
      region="BR"
      libraries={['maps', 'marker', 'places', 'routes', 'streetView', 'geometry']}
    >
      <RegionalGpsInner {...props} />
    </APIProvider>
  );
}
