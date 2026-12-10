import {
  APILoadingStatus,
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
  ChevronDown,
  ChevronUp,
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
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Pill,
  Radar,
  Radio,
  RefreshCw,
  RotateCw,
  Route as RouteIcon,
  Satellite,
  Search,
  ShieldAlert,
  Siren,
  Star,
  Store,
  TrainFront,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildVerifiedGoogleMapsUrl } from '../services/atlasNetworkService';
import { formatDemandRemaining, isDemandExpired } from '../services/sectorNetworkService';
import type {
  AtlasAccessNode,
  AtlasNodeKind,
  CommunicationComposerPrefill,
  ContactHubEntry,
  NetworkPost,
  SectorNetwork,
  SectorRecord,
  UrgencyModalPrefill,
  UrgentItem,
  UserCoordinates,
} from '../types';
import { buildWhatsappUrl, extractWhatsappFromText } from '../utils/whatsapp';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';
const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const DEFAULT_ANCHOR: google.maps.LatLngLiteral = { lat: -23.55052, lng: -46.633308 };
const SRT_SALOMAO_STORAGE_KEY = 'iai_magnos_srtsalomao_gps_v1';

interface SrtSalomaoAllocationState {
  followGps: boolean;
  pinnedCoords: google.maps.LatLngLiteral | null;
  visible: boolean;
}

function loadSrtSalomaoAllocation(): SrtSalomaoAllocationState {
  try {
    if (typeof window === 'undefined') {
      return { followGps: true, pinnedCoords: null, visible: true };
    }
    const raw = window.localStorage.getItem(SRT_SALOMAO_STORAGE_KEY);
    if (!raw) {
      return { followGps: true, pinnedCoords: null, visible: true };
    }
    const parsed = JSON.parse(raw) as Partial<SrtSalomaoAllocationState>;
    const validCoords =
      parsed.pinnedCoords &&
      typeof parsed.pinnedCoords.lat === 'number' &&
      typeof parsed.pinnedCoords.lng === 'number'
        ? { lat: parsed.pinnedCoords.lat, lng: parsed.pinnedCoords.lng }
        : null;
    return {
      followGps: typeof parsed.followGps === 'boolean' ? parsed.followGps : true,
      pinnedCoords: validCoords,
      visible: typeof parsed.visible === 'boolean' ? parsed.visible : true,
    };
  } catch {
    return { followGps: true, pinnedCoords: null, visible: true };
  }
}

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
  todayHours?: string;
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
  liveTrackingEnabled?: boolean;
  detectedRegionLabel?: string | null;
  activeSurface?: 'site' | 'mobile';
  onOpenContactsHub?: () => void;
  onLocateMyRegion?: () => void;
  onToggleLiveTracking?: () => void;
  networkPosts?: NetworkPost[];
  focusedNetworkPost?: NetworkPost | null;
  sectorNetworks?: SectorNetwork[];
  sectorRecords?: SectorRecord[];
  requestedSectorFilter?: {
    networkId?: string;
    ramo?: string;
    setor?: string;
    focusRecord?: SectorRecord;
  } | null;
  onClearRequestedSectorFilter?: () => void;
  urgentItems?: UrgentItem[];
  focusedUrgentItem?: UrgentItem | null;
  onClearFocusedUrgentItem?: () => void;
  onOpenUrgencyModal?: (prefill?: UrgencyModalPrefill) => void;
  onOpenBusinessSectorTab?: () => void;
  onOpenUrgencyTab?: () => void;
  requestedCategory?: string | null;
  requestedSearchQuery?: string | null;
  onClearRequestedCategory?: () => void;
  onClearRequestedSearchQuery?: () => void;
  onClearFocusedNetworkPost?: () => void;
  onOpenNetworkLaunch?: () => void;
  onRequestLocation: () => void;
  onUpdateCoordinates: (coords: UserCoordinates) => void;
  onAddContact: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onAskInChat: (prompt: string) => void;
  atlasNodes?: AtlasAccessNode[];
  focusedAtlasNode?: AtlasAccessNode | null;
  onClearFocusedAtlasNode?: () => void;
  onOpenAtlasWorkspace?: () => void;
  onAskAtlas?: (prompt: string) => void;
  onPublishPlaceToAtlas?: (input: {
    title: string;
    nodeKind: AtlasNodeKind;
    accessCategory: string;
    googleMapsUri?: string;
    placeId?: string;
    regionLabel?: string;
    latitude: number;
    longitude: number;
    notes: string;
  }) => Promise<void>;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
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

  let todayHours: string | undefined;
  const weekdayDescriptions = place.regularOpeningHours?.weekdayDescriptions;
  if (Array.isArray(weekdayDescriptions) && weekdayDescriptions.length > 0) {
    const weekdayTokens = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    const token = weekdayTokens[new Date().getDay()];
    const matched = weekdayDescriptions.find((line) => line.toLowerCase().startsWith(token));
    todayHours = matched ?? weekdayDescriptions[0];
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
    todayHours,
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
            'regularOpeningHours',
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
  liveTrackingEnabled,
  detectedRegionLabel,
  activeSurface = 'site',
  onOpenContactsHub,
  onLocateMyRegion,
  onToggleLiveTracking,
  networkPosts = [],
  focusedNetworkPost,
  sectorNetworks = [],
  sectorRecords = [],
  requestedSectorFilter,
  onClearRequestedSectorFilter,
  urgentItems = [],
  focusedUrgentItem,
  onClearFocusedUrgentItem,
  onOpenUrgencyModal,
  onOpenBusinessSectorTab,
  onOpenUrgencyTab,
  requestedCategory,
  requestedSearchQuery,
  onClearRequestedCategory,
  onClearRequestedSearchQuery,
  onClearFocusedNetworkPost,
  onOpenNetworkLaunch,
  onRequestLocation,
  onUpdateCoordinates,
  onAddContact,
  onAskInChat,
  atlasNodes = [],
  focusedAtlasNode,
  onClearFocusedAtlasNode,
  onOpenAtlasWorkspace,
  onAskAtlas,
  onPublishPlaceToAtlas,
  onOpenCommunicationArea,
}: RegionalGpsMapViewProps) {
  const isMobileSurface = activeSurface === 'mobile';
  const [sitePanelCollapsed, setSitePanelCollapsed] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<'split' | 'map' | 'controls'>('split');
  const [mobileFiltersExpanded, setMobileFiltersExpanded] = useState(false);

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
  const [localWatchEnabled, setLocalWatchEnabled] = useState(false);
  const isControlledWatch = typeof liveTrackingEnabled === 'boolean' && Boolean(onToggleLiveTracking);
  const watchEnabled = isControlledWatch ? Boolean(liveTrackingEnabled) : localWatchEnabled;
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

  // Places real-time search within 20 km
  const [activeCategory, setActiveCategory] = useState<string>(requestedCategory || 'hospital');
  const [customQuery, setCustomQuery] = useState(requestedSearchQuery || '');
  const [searchMode, setSearchMode] = useState<'category' | 'text'>(
    requestedSearchQuery?.trim() ? 'text' : 'category'
  );
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [liveTypingSearch, setLiveTypingSearch] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceSearchResult[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(null);
  const [selectedNetworkPost, setSelectedNetworkPost] = useState<
    (NetworkPost & { distanceKm: number; location: google.maps.LatLngLiteral }) | null
  >(null);
  const [selectedSectorRecord, setSelectedSectorRecord] = useState<
    (SectorRecord & { distanceKm: number; location: google.maps.LatLngLiteral }) | null
  >(null);
  const [selectedUrgentPin, setSelectedUrgentPin] = useState<
    (UrgentItem & { distanceKm: number; location: google.maps.LatLngLiteral }) | null
  >(null);
  const [selectedAtlasNode, setSelectedAtlasNode] = useState<
    (AtlasAccessNode & { distanceKm: number; location: google.maps.LatLngLiteral }) | null
  >(null);
  const [showSectorLayer, setShowSectorLayer] = useState(true);
  const [sectorRamoFilter, setSectorRamoFilter] = useState<string>('todos');
  const [sectorNetworkIdFilter, setSectorNetworkIdFilter] = useState<string>('all');
  const [showUrgencyLayer, setShowUrgencyLayer] = useState(true);
  const [showAtlasLayer, setShowAtlasLayer] = useState(true);
  const [showCurrentLocationInfo, setShowCurrentLocationInfo] = useState(false);
  const [srtSalomaoState, setSrtSalomaoState] = useState<SrtSalomaoAllocationState>(() =>
    loadSrtSalomaoAllocation()
  );
  const [showSrtSalomaoInfo, setShowSrtSalomaoInfo] = useState(false);
  const [markerElements, setMarkerElements] = useState<
    Record<string, google.maps.marker.AdvancedMarkerElement>
  >({});
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savedHubIds, setSavedHubIds] = useState<Record<string, boolean>>({});
  const [atlasSavedIds, setAtlasSavedIds] = useState<Record<string, boolean>>({});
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
  const activeSearchSeqRef = useRef(0);
  const watchIdRef = useRef<number | null>(null);
  const markerRefCallbacksRef = useRef<
    Map<string, (el: google.maps.marker.AdvancedMarkerElement | null) => void>
  >(new Map());
  const onUpdateCoordinatesRef = useRef(onUpdateCoordinates);
  onUpdateCoordinatesRef.current = onUpdateCoordinates;
  const onClearRequestedCategoryRef = useRef(onClearRequestedCategory);
  onClearRequestedCategoryRef.current = onClearRequestedCategory;
  const onClearRequestedSearchQueryRef = useRef(onClearRequestedSearchQuery);
  onClearRequestedSearchQueryRef.current = onClearRequestedSearchQuery;
  const onClearFocusedNetworkPostRef = useRef(onClearFocusedNetworkPost);
  onClearFocusedNetworkPostRef.current = onClearFocusedNetworkPost;
  const onClearRequestedSectorFilterRef = useRef(onClearRequestedSectorFilter);
  onClearRequestedSectorFilterRef.current = onClearRequestedSectorFilter;
  const onClearFocusedUrgentItemRef = useRef(onClearFocusedUrgentItem);
  onClearFocusedUrgentItemRef.current = onClearFocusedUrgentItem;
  const onClearFocusedAtlasNodeRef = useRef(onClearFocusedAtlasNode);
  onClearFocusedAtlasNodeRef.current = onClearFocusedAtlasNode;

  const radiusMeters = radiusKm * 1000;

  const currentGpsLatLng = useMemo(
    () =>
      userLocation
        ? { lat: userLocation.latitude, lng: userLocation.longitude }
        : null,
    [userLocation]
  );

  const isCurrentGpsSeparateFromAnchor = useMemo(() => {
    if (!currentGpsLatLng) return false;
    return haversineDistanceKm(currentGpsLatLng, anchor) > 0.03;
  }, [currentGpsLatLng, anchor]);

  const currentLocationMapsUrl = useMemo(() => {
    const targetPoint = currentGpsLatLng ?? anchor;
    return `https://www.google.com/maps/search/?api=1&query=${targetPoint.lat},${targetPoint.lng}`;
  }, [currentGpsLatLng, anchor]);

  const activeGpsPoint = useMemo<google.maps.LatLngLiteral>(
    () => currentGpsLatLng ?? anchor,
    [currentGpsLatLng, anchor]
  );

  const srtSalomaoPosition = useMemo<google.maps.LatLngLiteral>(() => {
    if (!srtSalomaoState.followGps && srtSalomaoState.pinnedCoords) {
      return srtSalomaoState.pinnedCoords;
    }
    return activeGpsPoint;
  }, [srtSalomaoState.followGps, srtSalomaoState.pinnedCoords, activeGpsPoint]);

  const srtSalomaoIsAtActiveGps = useMemo(
    () => haversineDistanceKm(srtSalomaoPosition, activeGpsPoint) <= 0.02,
    [srtSalomaoPosition, activeGpsPoint]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(SRT_SALOMAO_STORAGE_KEY, JSON.stringify(srtSalomaoState));
    } catch {
      // Ignore storage quota errors
    }
  }, [srtSalomaoState]);

  const handleAllocateSrtSalomaoAtGps = useCallback(() => {
    const target = currentGpsLatLng ?? anchor;
    setSrtSalomaoState({
      followGps: true,
      pinnedCoords: target,
      visible: true,
    });
    setSelectedPlace(null);
    setSelectedNetworkPost(null);
    setSelectedSectorRecord(null);
    setSelectedUrgentPin(null);
    setSelectedAtlasNode(null);
    setShowCurrentLocationInfo(false);
    setShowSrtSalomaoInfo(true);
    if (!currentGpsLatLng && !isLocating) {
      if (onLocateMyRegion) {
        onLocateMyRegion();
      } else {
        onRequestLocation();
      }
    }
    if (isMobileSurface && mobileViewMode === 'controls') {
      setMobileViewMode('split');
    }
    if (map) {
      map.panTo(target);
      if ((map.getZoom() ?? 11) < 15) {
        map.setZoom(15);
      }
    }
  }, [
    currentGpsLatLng,
    anchor,
    isLocating,
    onLocateMyRegion,
    onRequestLocation,
    isMobileSurface,
    mobileViewMode,
    map,
  ]);

  const handleFocusSrtSalomao = useCallback(() => {
    setSrtSalomaoState((prev) => (prev.visible ? prev : { ...prev, visible: true }));
    setSelectedPlace(null);
    setSelectedNetworkPost(null);
    setSelectedSectorRecord(null);
    setSelectedUrgentPin(null);
    setSelectedAtlasNode(null);
    setShowCurrentLocationInfo(false);
    setShowSrtSalomaoInfo(true);
    if (isMobileSurface && mobileViewMode === 'controls') {
      setMobileViewMode('split');
    }
    if (map) {
      map.panTo(srtSalomaoPosition);
      if ((map.getZoom() ?? 11) < 15) {
        map.setZoom(15);
      }
    }
  }, [isMobileSurface, mobileViewMode, map, srtSalomaoPosition]);

  const [demandClockMs, setDemandClockMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setDemandClockMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const nearbyNetworkPosts = useMemo(() => {
    return networkPosts
      .filter(
        (post) =>
          post.status === 'ativo' &&
          !isDemandExpired(post.expiresAt, demandClockMs) &&
          typeof post.latitude === 'number' &&
          typeof post.longitude === 'number'
      )
      .map((post) => {
        const location = { lat: post.latitude!, lng: post.longitude! };
        const distanceKm = haversineDistanceKm(anchor, location);
        return { ...post, location, distanceKm };
      })
      .filter((post) => post.distanceKm <= radiusKm + 0.5);
  }, [networkPosts, demandClockMs, anchor, radiusKm]);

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
      setSelectedSectorRecord(null);
      setSelectedUrgentPin(null);
      setSelectedNetworkPost({ ...focusedNetworkPost, location, distanceKm });
      if (map) {
        map.panTo(location);
        map.setZoom(14);
      }
      onClearFocusedNetworkPostRef.current?.();
    }
  }, [focusedNetworkPost, anchor, map]);

  const mapSectorRecords = useMemo(() => {
    if (!showSectorLayer) return [];
    return sectorRecords
      .filter((rec) => {
        if (rec.status !== 'ativo') return false;
        if (isDemandExpired(rec.expiresAt, demandClockMs)) return false;
        if (typeof rec.latitude !== 'number' || typeof rec.longitude !== 'number') return false;
        if (sectorNetworkIdFilter !== 'all' && rec.networkId !== sectorNetworkIdFilter) {
          return false;
        }
        if (sectorRamoFilter !== 'todos' && rec.ramo !== sectorRamoFilter) {
          return false;
        }
        return true;
      })
      .map((rec) => {
        const location = { lat: rec.latitude!, lng: rec.longitude! };
        const distanceKm = haversineDistanceKm(anchor, location);
        return { ...rec, location, distanceKm };
      });
  }, [sectorRecords, demandClockMs, showSectorLayer, sectorNetworkIdFilter, sectorRamoFilter, anchor]);

  const mapOpenUrgentItems = useMemo(() => {
    if (!showUrgencyLayer) return [];
    return urgentItems
      .filter(
        (item) =>
          item.status === 'em_aberto' &&
          typeof item.latitude === 'number' &&
          typeof item.longitude === 'number'
      )
      .map((item) => {
        const location = { lat: item.latitude!, lng: item.longitude! };
        const distanceKm = haversineDistanceKm(anchor, location);
        return { ...item, location, distanceKm };
      });
  }, [urgentItems, showUrgencyLayer, anchor]);

  useEffect(() => {
    if (!requestedSectorFilter) return;
    setShowSectorLayer(true);
    setSectorNetworkIdFilter(requestedSectorFilter.networkId || 'all');
    setSectorRamoFilter(requestedSectorFilter.ramo || 'todos');
    const targetRec = requestedSectorFilter.focusRecord;
    if (
      targetRec &&
      typeof targetRec.latitude === 'number' &&
      typeof targetRec.longitude === 'number'
    ) {
      const location = { lat: targetRec.latitude, lng: targetRec.longitude };
      const distanceKm = haversineDistanceKm(anchor, location);
      setSelectedPlace(null);
      setSelectedNetworkPost(null);
      setSelectedUrgentPin(null);
      setSelectedSectorRecord({ ...targetRec, location, distanceKm });
      map?.panTo(location);
      map?.setZoom(14);
    } else {
      const firstMatch = sectorRecords.find(
        (r) =>
          r.status === 'ativo' &&
          !isDemandExpired(r.expiresAt) &&
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number' &&
          (!requestedSectorFilter.networkId || r.networkId === requestedSectorFilter.networkId) &&
          (!requestedSectorFilter.ramo || r.ramo === requestedSectorFilter.ramo)
      );
      if (firstMatch && firstMatch.latitude != null && firstMatch.longitude != null) {
        const location = { lat: firstMatch.latitude, lng: firstMatch.longitude };
        const distanceKm = haversineDistanceKm(anchor, location);
        setSelectedSectorRecord({ ...firstMatch, location, distanceKm });
        map?.panTo(location);
      }
    }
    onClearRequestedSectorFilterRef.current?.();
  }, [requestedSectorFilter, sectorRecords, anchor, map]);

  const mapAtlasNodes = useMemo(() => {
    if (!showAtlasLayer) return [];
    return atlasNodes
      .filter(
        (node) =>
          node.status === 'ativo' &&
          typeof node.latitude === 'number' &&
          typeof node.longitude === 'number'
      )
      .map((node) => {
        const location = { lat: node.latitude!, lng: node.longitude! };
        const distanceKm = haversineDistanceKm(anchor, location);
        return { ...node, location, distanceKm };
      });
  }, [atlasNodes, showAtlasLayer, anchor]);

  useEffect(() => {
    if (!focusedUrgentItem) return;
    setShowUrgencyLayer(true);
    if (
      typeof focusedUrgentItem.latitude === 'number' &&
      typeof focusedUrgentItem.longitude === 'number'
    ) {
      const location = {
        lat: focusedUrgentItem.latitude,
        lng: focusedUrgentItem.longitude,
      };
      const distanceKm = haversineDistanceKm(anchor, location);
      setSelectedPlace(null);
      setSelectedNetworkPost(null);
      setSelectedSectorRecord(null);
      setSelectedAtlasNode(null);
      setSelectedUrgentPin({ ...focusedUrgentItem, location, distanceKm });
      map?.panTo(location);
      map?.setZoom(14);
    }
    onClearFocusedUrgentItemRef.current?.();
  }, [focusedUrgentItem, anchor, map]);

  useEffect(() => {
    if (!focusedAtlasNode) return;
    setShowAtlasLayer(true);
    if (
      typeof focusedAtlasNode.latitude === 'number' &&
      typeof focusedAtlasNode.longitude === 'number'
    ) {
      const location = {
        lat: focusedAtlasNode.latitude,
        lng: focusedAtlasNode.longitude,
      };
      const distanceKm = haversineDistanceKm(anchor, location);
      setSelectedPlace(null);
      setSelectedNetworkPost(null);
      setSelectedSectorRecord(null);
      setSelectedUrgentPin(null);
      setSelectedAtlasNode({ ...focusedAtlasNode, location, distanceKm });
      map?.panTo(location);
      map?.setZoom(14);
    }
    onClearFocusedAtlasNodeRef.current?.();
  }, [focusedAtlasNode, anchor, map]);

  // Sync userLocation when obtained or updated by shared live tracking
  useEffect(() => {
    if (!userLocation) return;
    const next = { lat: userLocation.latitude, lng: userLocation.longitude };
    if (!hasAnchoredToGps) {
      setAnchor((prev) => (prev.lat === next.lat && prev.lng === next.lng ? prev : next));
      setHasAnchoredToGps(true);
      if (map) {
        map.panTo(next);
        map.setZoom(11);
      }
    } else if (isControlledWatch && watchEnabled) {
      setAnchor((prev) => (prev.lat === next.lat && prev.lng === next.lng ? prev : next));
    }
  }, [userLocation, hasAnchoredToGps, map, isControlledWatch, watchEnabled]);

  // Auto-request GPS once on mount if not yet known
  useEffect(() => {
    if (!userLocation && !isLocating && !locationError) {
      onRequestLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Local fallback watchPosition when not controlled by App.tsx
  useEffect(() => {
    if (isControlledWatch || !localWatchEnabled || !('geolocation' in navigator)) {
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
        onUpdateCoordinatesRef.current({ latitude: next.lat, longitude: next.lng });
      },
      () => {
        setLocalWatchEnabled(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isControlledWatch, localWatchEnabled]);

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

  const registerMarkerRef = useCallback((id: string) => {
    let cb = markerRefCallbacksRef.current.get(id);
    if (!cb) {
      cb = (el: google.maps.marker.AdvancedMarkerElement | null) => {
        setMarkerElements((prev) => {
          if (!el) {
            if (!(id in prev)) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          }
          if (prev[id] === el) return prev;
          return { ...prev, [id]: el };
        });
      };
      markerRefCallbacksRef.current.set(id, cb);
    }
    return cb;
  }, []);

  const stampSyncTime = () => {
    setLastSyncedAt(
      new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  // Execute Nearby / Open-Now Search (New) constrained to the 20 km radius circle
  const runNearbyCategorySearch = useCallback(
    async (
      catId: string,
      centerPoint: google.maps.LatLngLiteral,
      rKm: number,
      openNowFilter: boolean,
      force = false
    ) => {
      if (!placesLib) return;
      const cat = NEARBY_CATEGORIES.find((c) => c.id === catId) ?? NEARBY_CATEGORIES[0];
      const clampedMeters = Math.min(Math.max(rKm * 1000, 500), 50000);
      const reqKey = `nearby|${cat.id}|${centerPoint.lat.toFixed(4)}|${centerPoint.lng.toFixed(4)}|${clampedMeters}|open:${openNowFilter}`;
      if (!force && lastSearchKeyRef.current === reqKey) return;
      lastSearchKeyRef.current = reqKey;

      const seq = ++activeSearchSeqRef.current;
      setSearchMode('category');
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
        'regularOpeningHours',
        'websiteURI',
        'googleMapsURI',
        'accessibilityOptions',
        'parkingOptions',
        'photos',
      ];

      try {
        let combinedRaw: google.maps.places.Place[] = [];

        if (openNowFilter) {
          const queryTerm = cat.textQuery || cat.label;
          const { places: openFound } = await placesLib.Place.searchByText({
            textQuery: referenceRegion.trim()
              ? `${queryTerm} ${referenceRegion.trim()}`
              : queryTerm,
            fields,
            locationBias: {
              center: centerPoint,
              radius: clampedMeters,
            },
            isOpenNow: true,
            maxResultCount: 15,
            language: 'pt-BR',
            region: 'BR',
            internalUsageAttributionIds: [ATTRIBUTION_ID],
          });
          combinedRaw = openFound;
        } else {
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

          combinedRaw = [
            ...(nearbySettled.status === 'fulfilled' ? nearbySettled.value.places : []),
            ...(textSettled.status === 'fulfilled' ? textSettled.value.places : []),
          ];
        }

        if (seq !== activeSearchSeqRef.current) return;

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
        setSelectedPlace(parsed[0] ?? null);
        stampSyncTime();
      } catch (err) {
        if (seq !== activeSearchSeqRef.current) return;
        triggerQuotaWarningIfNeeded(err);
        setSearchError(
          err instanceof Error
            ? `Erro na busca regional (${cat.label}): ${err.message}`
            : `Não foi possível buscar ${cat.label} no raio de ${rKm} km.`
        );
      } finally {
        if (seq === activeSearchSeqRef.current) {
          setIsSearchingPlaces(false);
        }
      }
    },
    [placesLib, geometryLib, referenceRegion]
  );

  // Execute Real-Time Text Search (New) constrained within radius
  const runTextSearch = useCallback(
    async (
      rawQuery: string,
      centerPoint: google.maps.LatLngLiteral,
      rKm: number,
      openNowFilter: boolean,
      force = false
    ) => {
      const q = rawQuery.trim();
      if (!q || !placesLib) return;
      const clampedMeters = Math.min(Math.max(rKm * 1000, 500), 50000);
      const reqKey = `text|${q.toLowerCase()}|${centerPoint.lat.toFixed(4)}|${centerPoint.lng.toFixed(4)}|${clampedMeters}|open:${openNowFilter}`;
      if (!force && lastSearchKeyRef.current === reqKey) return;
      lastSearchKeyRef.current = reqKey;

      const seq = ++activeSearchSeqRef.current;
      setSearchMode('text');
      setIsSearchingPlaces(true);
      setSearchError(null);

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
            'regularOpeningHours',
            'websiteURI',
            'googleMapsURI',
            'accessibilityOptions',
            'parkingOptions',
            'photos',
          ],
          locationBias: {
            center: centerPoint,
            radius: clampedMeters,
          },
          isOpenNow: openNowFilter || undefined,
          maxResultCount: 15,
          language: 'pt-BR',
          region: 'BR',
          internalUsageAttributionIds: [ATTRIBUTION_ID],
        });

        if (seq !== activeSearchSeqRef.current) return;

        const parsed = found
          .map((p) => normalizePlaceToResult(p, centerPoint, 'Busca Google Maps', geometryLib))
          .filter((item): item is PlaceSearchResult => Boolean(item))
          .filter((item) => item.distanceKm <= rKm + 0.5)
          .sort((a, b) => a.distanceKm - b.distanceKm);

        setPlaces(parsed);
        if (parsed.length > 0) {
          setSelectedPlace(parsed[0]);
          map?.panTo(parsed[0].location);
        } else {
          setSelectedPlace(null);
          setSearchError(
            `Nenhum resultado encontrado para "${q}"${
              openNowFilter ? ' aberto agora' : ''
            } dentro do raio de ${rKm} km.`
          );
        }
        stampSyncTime();
      } catch (err) {
        if (seq !== activeSearchSeqRef.current) return;
        triggerQuotaWarningIfNeeded(err);
        setSearchError(
          err instanceof Error
            ? `Falha na pesquisa em tempo real: ${err.message}`
            : 'Não foi possível executar a busca em tempo real no Google Maps.'
        );
      } finally {
        if (seq === activeSearchSeqRef.current) {
          setIsSearchingPlaces(false);
        }
      }
    },
    [placesLib, geometryLib, referenceRegion, map]
  );

  const handleCustomTextSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = customQuery.trim();
    if (!q) return;
    void runTextSearch(q, anchor, radiusKm, onlyOpenNow, true);
  };

  // External category jump (from Chat / Business / Órgãos & Cultura)
  useEffect(() => {
    if (!requestedCategory) return;
    setSearchMode('category');
    setActiveCategory(requestedCategory);
    if (placesLib) {
      void runNearbyCategorySearch(requestedCategory, anchor, radiusKm, onlyOpenNow, true);
    }
    onClearRequestedCategoryRef.current?.();
  }, [requestedCategory, placesLib, anchor, radiusKm, onlyOpenNow, runNearbyCategorySearch]);

  // External free-text search jump (from Chat / Business / Órgãos & Cultura)
  useEffect(() => {
    const incoming = requestedSearchQuery?.trim();
    if (!incoming) return;
    setCustomQuery(incoming);
    setSearchMode('text');
    if (placesLib) {
      void runTextSearch(incoming, anchor, radiusKm, onlyOpenNow, true);
    }
    onClearRequestedSearchQueryRef.current?.();
  }, [requestedSearchQuery, placesLib, anchor, radiusKm, onlyOpenNow, runTextSearch]);

  // Debounced live real-time search while typing (>= 500 ms, primitive deps only, no error retries)
  const trimmedQuery = customQuery.trim();
  const anchorLatKey = anchor.lat.toFixed(4);
  const anchorLngKey = anchor.lng.toFixed(4);
  const placesReady = Boolean(placesLib);

  useEffect(() => {
    if (!placesReady || !liveTypingSearch || trimmedQuery.length < 3) return;
    const timer = window.setTimeout(() => {
      void runTextSearch(trimmedQuery, anchor, radiusKm, onlyOpenNow);
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesReady, liveTypingSearch, trimmedQuery, anchorLatKey, anchorLngKey, radiusKm, onlyOpenNow]);

  // Sync results on GPS movement, radius, or open-now toggle in active search mode
  useEffect(() => {
    if (!placesReady) return;
    if (searchMode === 'text' && trimmedQuery.length > 0) {
      void runTextSearch(trimmedQuery, anchor, radiusKm, onlyOpenNow);
      return;
    }
    void runNearbyCategorySearch(activeCategory, anchor, radiusKm, onlyOpenNow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesReady, searchMode, activeCategory, anchorLatKey, anchorLngKey, radiusKm, onlyOpenNow]);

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

  const showAside = isMobileSurface ? mobileViewMode !== 'map' : !sitePanelCollapsed;
  const showMapSection = isMobileSurface ? mobileViewMode !== 'controls' : true;

  return (
    <div
      className={`flex h-full min-h-0 overflow-hidden bg-slate-50 ${
        isMobileSurface ? 'flex-col' : 'flex-col lg:flex-row'
      }`}
    >
      {isMobileSurface && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <div
            role="tablist"
            aria-label="Modo de exibição do mapa mobile"
            className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium"
          >
            {(
              [
                { id: 'split', label: 'Dividido' },
                { id: 'map', label: 'Só Mapa' },
                { id: 'controls', label: 'Controles & Lista' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={mobileViewMode === opt.id}
                onClick={() => setMobileViewMode(opt.id)}
                className={`min-h-[32px] rounded-md px-2.5 transition-colors whitespace-nowrap ${
                  mobileViewMode === opt.id
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (currentGpsLatLng) {
                  setAnchor(currentGpsLatLng);
                  setHasAnchoredToGps(true);
                  map?.panTo(currentGpsLatLng);
                }
                if (onLocateMyRegion) {
                  onLocateMyRegion();
                } else {
                  onRequestLocation();
                }
              }}
              disabled={isLocating}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white disabled:opacity-50"
              title="Centralizar na localização atual"
            >
              <Crosshair className="h-3 w-3" aria-hidden="true" />
              <span>GPS</span>
            </button>
            {onOpenContactsHub && (
              <button
                type="button"
                onClick={onOpenContactsHub}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700"
                title="Abrir Hub de Contatos"
              >
                <Users className="h-3 w-3 text-blue-700" aria-hidden="true" />
                <span>Hub</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Painel lateral de controles GPS 20 km + Atributos Google Maps + Resultados */}
      {showAside && (
        <aside
          className={
            isMobileSurface
              ? mobileViewMode === 'controls'
                ? 'w-full flex-1 min-h-0 bg-white flex flex-col overflow-y-auto'
                : 'w-full h-[46%] min-h-[200px] shrink-0 border-b border-slate-200 bg-white flex flex-col overflow-y-auto'
              : 'w-full lg:w-[390px] xl:w-[410px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col max-h-[45vh] lg:max-h-full overflow-y-auto'
          }
        >
        {isMobileSurface && mobileViewMode === 'split' && (
          <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white">
            <form onSubmit={handleCustomTextSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={customQuery}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setCustomQuery(nextVal);
                    if (!nextVal.trim()) {
                      setSearchMode('category');
                    }
                  }}
                  placeholder={`Buscar no mapa (${radiusKm} km)...`}
                  aria-label="Pesquisar no mapa em tempo real"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                {customQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomQuery('');
                      setSearchMode('category');
                    }}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!customQuery.trim() || isSearchingPlaces}
                className="min-h-[42px] rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 shrink-0"
              >
                Buscar
              </button>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {NEARBY_CATEGORIES.map((cat) => {
                const IconComp = cat.icon;
                const isSelected = searchMode === 'category' && activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      void runNearbyCategorySearch(cat.id, anchor, radiusKm, onlyOpenNow, true)
                    }
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setMobileFiltersExpanded((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-semibold text-slate-700"
              >
                <Layers className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Camadas, Raio ({radiusKm} km) e Rede</span>
                {mobileFiltersExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <span className="text-slate-500 tabular-nums shrink-0">
                {isSearchingPlaces ? 'Buscando...' : `${places.length} locais`}
              </span>
            </div>
          </div>
        )}

        {(!isMobileSurface || mobileViewMode === 'controls' || mobileFiltersExpanded) && (
        <>
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <Radar className="h-4 w-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Mapa GPS Regional ({radiusKm} km)</span>
              </h1>
              {(detectedRegionLabel || referenceRegion.trim()) && (
                <p className="mt-0.5 text-xs font-medium text-blue-800 truncate max-w-[240px]">
                  Minha região: {detectedRegionLabel || referenceRegion.trim()}
                </p>
              )}
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Âncora: {anchor.lat.toFixed(5)}, {anchor.lng.toFixed(5)}
                {gpsAccuracyMeters !== null ? ` · ±${gpsAccuracyMeters} m` : ''}
                {gpsSpeedKmh !== null ? ` · ${gpsSpeedKmh} km/h` : ''}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => fitRadiusToViewport(anchor, radiusKm)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0"
                title="Enquadrar círculo regional no mapa"
              >
                <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Enquadrar {radiusKm} km</span>
              </button>
              {!isMobileSurface && (
                <button
                  type="button"
                  onClick={() => setSitePanelCollapsed(true)}
                  className="hidden lg:inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  title="Recolher painel para ampliar o mapa"
                  aria-label="Recolher painel do mapa"
                >
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Controles de GPS em tempo real e raio de 20 km */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (currentGpsLatLng) {
                  setAnchor(currentGpsLatLng);
                  setHasAnchoredToGps(true);
                  setShowCurrentLocationInfo(true);
                  if (map) {
                    map.panTo(currentGpsLatLng);
                    if ((map.getZoom() ?? 11) < 14) {
                      map.setZoom(15);
                    }
                  }
                } else {
                  setHasAnchoredToGps(false);
                }
                if (onLocateMyRegion) {
                  onLocateMyRegion();
                } else {
                  onRequestLocation();
                }
              }}
              disabled={isLocating}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isLocating ? 'Localizando...' : 'Localização Atual'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isControlledWatch) {
                  onToggleLiveTracking?.();
                } else {
                  setLocalWatchEnabled((prev) => !prev);
                }
              }}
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

          <a
            href={currentLocationMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!userLocation && !isLocating) {
                onRequestLocation();
              }
            }}
            className="flex w-full min-h-[38px] items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/80"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Crosshair className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {currentGpsLatLng
                  ? `Abrir localização atual no Google Maps (${currentGpsLatLng.lat.toFixed(4)}, ${currentGpsLatLng.lng.toFixed(4)})`
                  : 'Abrir ponto do mapa no Google Maps'}
              </span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>

          {/* Alocação de SRTSalomão no ponto onde está localizado o GPS */}
          <div className="rounded-lg border border-amber-300 bg-amber-50/75 p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <MapPin className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span className="truncate">SRTSalomão · GPS</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-700 tabular-nums">
                  {srtSalomaoPosition.lat.toFixed(5)}, {srtSalomaoPosition.lng.toFixed(5)}
                </p>
                <p className="text-[11px] font-medium text-amber-900">
                  {srtSalomaoState.followGps
                    ? currentGpsLatLng
                      ? 'Alocado automaticamente no GPS atual'
                      : 'Alocado no ponto GPS da âncora'
                    : 'Fixado manualmente no mapa'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSrtSalomaoState((prev) => ({
                    ...prev,
                    visible: !prev.visible,
                  }))
                }
                className="shrink-0 rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-amber-100/60"
              >
                {srtSalomaoState.visible ? 'Visível' : 'Oculto'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handleFocusSrtSalomao}
                className="inline-flex min-h-[30px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Eye className="h-3 w-3 text-amber-700" aria-hidden="true" />
                <span>Focar SRTSalomão</span>
              </button>
              <button
                type="button"
                onClick={handleAllocateSrtSalomaoAtGps}
                className="inline-flex min-h-[30px] items-center gap-1 rounded bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                <Crosshair className="h-3 w-3" aria-hidden="true" />
                <span>Alocar no GPS Atual</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSrtSalomaoState((prev) =>
                    prev.followGps
                      ? {
                          followGps: false,
                          pinnedCoords: srtSalomaoPosition,
                          visible: true,
                        }
                      : {
                          followGps: true,
                          pinnedCoords: activeGpsPoint,
                          visible: true,
                        }
                  )
                }
                className="inline-flex min-h-[30px] items-center gap-1 rounded border border-amber-300 bg-white px-2 text-[11px] font-medium text-amber-900 hover:bg-amber-100/60"
              >
                <span>{srtSalomaoState.followGps ? 'Fixar Ponto' : 'Seguir GPS'}</span>
              </button>
            </div>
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

          {onOpenContactsHub && !isMobileSurface && (
            <button
              type="button"
              onClick={onOpenContactsHub}
              className="flex w-full min-h-[36px] items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Hub de Contatos Salvos</span>
              </span>
              <span className="text-[11px] text-blue-700 underline">Abrir</span>
            </button>
          )}

          {/* Camadas do Mapa: Rede Setorial (Apenas Contato) e Pontos de Urgência em Aberto */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-800">
                Rede Setorial & Pontos de Urgência
              </span>
              {onOpenUrgencyModal && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenUrgencyModal({
                      sourceContext: 'mapa_gps',
                      regionLabel: detectedRegionLabel || referenceRegion || undefined,
                      latitude: (currentGpsLatLng ?? anchor).lat,
                      longitude: (currentGpsLatLng ?? anchor).lng,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                >
                  <Siren className="h-3 w-3" aria-hidden="true" />
                  <span>+ Urgência</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setShowSectorLayer((prev) => !prev)}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded border px-2 font-medium ${
                  showSectorLayer
                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Building2 className="h-3 w-3" aria-hidden="true" />
                <span>Rede Setorial ({mapSectorRecords.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUrgencyLayer((prev) => !prev)}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded border px-2 font-medium ${
                  showUrgencyLayer
                    ? 'border-red-600 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Siren className="h-3 w-3" aria-hidden="true" />
                <span>Urgência em aberto ({mapOpenUrgentItems.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAtlasLayer((prev) => !prev)}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded border px-2 font-medium ${
                  showAtlasLayer
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Compass className="h-3 w-3" aria-hidden="true" />
                <span>Rede IAI Atlas ({mapAtlasNodes.length})</span>
              </button>

              {onOpenUrgencyTab && (
                <button
                  type="button"
                  onClick={onOpenUrgencyTab}
                  className="inline-flex min-h-[30px] items-center rounded border border-slate-200 bg-white px-2 font-medium text-red-700 hover:bg-red-50"
                >
                  Abrir Aba Urgência
                </button>
              )}
            </div>

            {showSectorLayer && (sectorNetworks.length > 0 || sectorRecords.length > 0) && (
              <div className="flex items-center gap-1.5">
                <select
                  value={sectorRamoFilter}
                  onChange={(e) => {
                    setSectorRamoFilter(e.target.value);
                    setSectorNetworkIdFilter('all');
                  }}
                  aria-label="Filtrar rede setorial no mapa por ramo"
                  className="flex-1 min-h-[30px] rounded border border-slate-200 bg-white px-2 text-[11px] text-slate-800"
                >
                  <option value="todos">Todos os ramos no mapa</option>
                  {Array.from(new Set(sectorRecords.map((r) => r.ramo))).map((ramo) => (
                    <option key={ramo} value={ramo}>
                      {ramo}
                    </option>
                  ))}
                </select>
                {onOpenBusinessSectorTab && (
                  <button
                    type="button"
                    onClick={onOpenBusinessSectorTab}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 shrink-0"
                  >
                    Empresas
                  </button>
                )}
              </div>
            )}
          </div>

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

          {/* Busca em tempo real via Google Maps (com debounce e filtro Aberto Agora) */}
          <div className="space-y-2">
            <form onSubmit={handleCustomTextSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={customQuery}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setCustomQuery(nextVal);
                    if (!nextVal.trim()) {
                      setSearchMode('category');
                    }
                  }}
                  placeholder={`Pesquisa Google Maps em ${radiusKm} km...`}
                  aria-label="Pesquisar no Google Maps em tempo real"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                {customQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomQuery('');
                      setSearchMode('category');
                    }}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!customQuery.trim() || isSearchingPlaces}
                className="min-h-[40px] rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 shrink-0"
              >
                Buscar
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={onlyOpenNow}
                    onChange={(e) => setOnlyOpenNow(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Aberto agora</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                  <input
                    type="checkbox"
                    checked={liveTypingSearch}
                    onChange={(e) => setLiveTypingSearch(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Tempo real ao digitar</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (searchMode === 'text' && customQuery.trim()) {
                    void runTextSearch(customQuery, anchor, radiusKm, onlyOpenNow, true);
                  } else {
                    void runNearbyCategorySearch(activeCategory, anchor, radiusKm, onlyOpenNow, true);
                  }
                }}
                disabled={isSearchingPlaces}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isSearchingPlaces ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{lastSyncedAt ? `Atualizado ${lastSyncedAt}` : 'Atualizar agora'}</span>
              </button>
            </div>
          </div>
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
              const isSelected = searchMode === 'category' && activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    void runNearbyCategorySearch(cat.id, anchor, radiusKm, onlyOpenNow, true)
                  }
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
        </>
        )}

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
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedPlace(place);
                    if (isMobileSurface && mobileViewMode === 'controls') {
                      setMobileViewMode('split');
                    }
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
                  {place.todayHours && (
                    <div className="mt-1 text-[11px] text-slate-500 truncate tabular-nums">
                      {place.todayHours}
                    </div>
                  )}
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
                      {(() => {
                        const waUrl = buildWhatsappUrl(
                          place.phone,
                          `Olá ${place.name}! Encontrei este local no Mapa GPS do IAI Magnos.`
                        );
                        return waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                          >
                            <MessageCircle className="h-3 w-3" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        ) : null;
                      })()}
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
                      if (isMobileSurface && mobileViewMode === 'controls') {
                        setMobileViewMode('split');
                      }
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

                  {onOpenUrgencyModal && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUrgencyModal({
                          kind: 'servico',
                          title: place.name,
                          priority: 'critica',
                          details: `${place.address}${place.todayHours ? ` · ${place.todayHours}` : ''}`,
                          contactInfo: place.phone,
                          regionLabel: referenceRegion || undefined,
                          latitude: place.location.lat,
                          longitude: place.location.lng,
                          sourceContext: 'mapa_gps',
                        })
                      }
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Siren className="h-3 w-3" aria-hidden="true" />
                      <span>Urgência</span>
                    </button>
                  )}

                  {onPublishPlaceToAtlas && (
                    <button
                      type="button"
                      disabled={Boolean(atlasSavedIds[place.id])}
                      onClick={() => {
                        void onPublishPlaceToAtlas({
                          title: place.name,
                          nodeKind: 'ponto_acesso',
                          accessCategory: place.categoryLabel || 'Logística & Rotas',
                          googleMapsUri: place.googleMapsUri || place.websiteUri,
                          placeId: place.id,
                          regionLabel: place.address || referenceRegion || undefined,
                          latitude: place.location.lat,
                          longitude: place.location.lng,
                          notes: `${place.address}${
                            place.phone ? ` · Tel: ${place.phone}` : ''
                          }`,
                        }).then(() => {
                          setAtlasSavedIds((prev) => ({ ...prev, [place.id]: true }));
                        });
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                    >
                      <Compass className="h-3 w-3" aria-hidden="true" />
                      <span>{atlasSavedIds[place.id] ? 'Na Rede Atlas' : 'Rede Atlas'}</span>
                    </button>
                  )}

                  {onOpenCommunicationArea && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenCommunicationArea({
                          area: 'mapa',
                          subject: place.name,
                          message: `${place.address}${place.todayHours ? ` (${place.todayHours})` : ''}.`,
                          regionLabel: detectedRegionLabel || referenceRegion || undefined,
                          whatsappPhone: place.phone,
                          referenceTab: 'Mapa GPS',
                        })
                      }
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      <span>Comunicar</span>
                    </button>
                  )}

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
      )}

      {/* Área do Mapa Interativo + Street View */}
      <section
        className={
          showMapSection
            ? 'relative flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden'
            : 'hidden'
        }
      >
        {!isMobileSurface && sitePanelCollapsed && (
          <div className="absolute left-3 top-3 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSitePanelCollapsed(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm backdrop-blur-xs hover:bg-white"
            >
              <PanelLeftOpen className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Mostrar Painel do Mapa</span>
            </button>
          </div>
        )}
        <div className="relative flex-1 min-h-0 w-full">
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
                      'regularOpeningHours',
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

            {/* Marcador da Âncora GPS / Localização Atual do Usuário */}
            <AdvancedMarker
              ref={registerMarkerRef('gps-anchor')}
              position={anchor}
              draggable={true}
              onClick={() => {
                setSelectedPlace(null);
                setSelectedNetworkPost(null);
                setSelectedSectorRecord(null);
                setSelectedUrgentPin(null);
                setSelectedAtlasNode(null);
                setShowSrtSalomaoInfo(false);
                setShowCurrentLocationInfo(true);
              }}
              onDragEnd={(ev) => {
                if (!ev.latLng) return;
                const next = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
                setAnchor(next);
                onUpdateCoordinates({ latitude: next.lat, longitude: next.lng });
              }}
              title="Sua localização GPS (clique para detalhes ou arraste para ajustar centro de 20 km)"
            >
              <Pin
                background="#1d4ed8"
                borderColor="#ffffff"
                glyphColor="#ffffff"
                scale={1.15}
                glyphText="GPS"
              />
            </AdvancedMarker>

            {/* Marcador separado da localização atual quando o centro do raio foi movido */}
            {currentGpsLatLng && isCurrentGpsSeparateFromAnchor && (
              <AdvancedMarker
                ref={registerMarkerRef('current-gps')}
                position={currentGpsLatLng}
                onClick={() => {
                  setSelectedPlace(null);
                  setSelectedNetworkPost(null);
                  setSelectedSectorRecord(null);
                  setSelectedUrgentPin(null);
                  setSelectedAtlasNode(null);
                  setShowSrtSalomaoInfo(false);
                  setShowCurrentLocationInfo(true);
                }}
                title="Sua localização atual em tempo real"
              >
                <Pin
                  background="#059669"
                  borderColor="#ffffff"
                  glyphColor="#ffffff"
                  scale={1.05}
                  glyphText="EU"
                />
              </AdvancedMarker>
            )}

            {/* Marcador dedicado de SRTSalomão alocado no ponto do GPS */}
            {srtSalomaoState.visible && (
              <AdvancedMarker
                ref={registerMarkerRef('srt-salomao')}
                position={srtSalomaoPosition}
                zIndex={1200}
                draggable={true}
                onClick={() => {
                  setSelectedPlace(null);
                  setSelectedNetworkPost(null);
                  setSelectedSectorRecord(null);
                  setSelectedUrgentPin(null);
                  setSelectedAtlasNode(null);
                  setShowCurrentLocationInfo(false);
                  setShowSrtSalomaoInfo(true);
                }}
                onDragEnd={(ev) => {
                  if (!ev.latLng) return;
                  const next = { lat: ev.latLng.lat(), lng: ev.latLng.lng() };
                  setSrtSalomaoState({
                    followGps: false,
                    pinnedCoords: next,
                    visible: true,
                  });
                  setShowCurrentLocationInfo(false);
                  setShowSrtSalomaoInfo(true);
                }}
                title={`SRTSalomão — ${
                  srtSalomaoIsAtActiveGps
                    ? 'Alocado no ponto do GPS'
                    : 'Ponto fixado no mapa'
                } (${srtSalomaoPosition.lat.toFixed(5)}, ${srtSalomaoPosition.lng.toFixed(5)})`}
              >
                <div className="flex flex-col items-center cursor-pointer select-none">
                  <div className="flex items-center gap-1 rounded-md border border-slate-950 bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow-md whitespace-nowrap">
                    <MapPin className="h-3 w-3 shrink-0 text-slate-950" aria-hidden="true" />
                    <span>SRTSalomão</span>
                  </div>
                  <div
                    className={`w-0.5 bg-slate-950 ${
                      srtSalomaoIsAtActiveGps ? 'h-10' : 'h-2.5'
                    }`}
                  />
                  {!srtSalomaoIsAtActiveGps && (
                    <div className="h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500 shadow-xs" />
                  )}
                </div>
              </AdvancedMarker>
            )}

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
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedNetworkPost(null);
                    setSelectedSectorRecord(null);
                    setSelectedUrgentPin(null);
                    setSelectedAtlasNode(null);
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
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedPlace(null);
                    setSelectedSectorRecord(null);
                    setSelectedUrgentPin(null);
                    setSelectedAtlasNode(null);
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

            {/* Marcadores da Rede Setorial do Mapa (Apenas Contato — Zero Marketing) */}
            {mapSectorRecords.map((rec) => {
              const markerKey = `sec-${rec.id}`;
              const isSelected = selectedSectorRecord?.id === rec.id;
              return (
                <AdvancedMarker
                  key={markerKey}
                  ref={registerMarkerRef(markerKey)}
                  position={rec.location}
                  title={`${rec.entityName} (${rec.ramo} · ${rec.setor})`}
                  onClick={() => {
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedPlace(null);
                    setSelectedNetworkPost(null);
                    setSelectedUrgentPin(null);
                    setSelectedAtlasNode(null);
                    setSelectedSectorRecord(rec);
                  }}
                >
                  <Pin
                    background={rec.isUrgent ? '#b91c1c' : '#0f766e'}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.22 : 1.02}
                    glyphText="RS"
                  />
                </AdvancedMarker>
              );
            })}

            {/* Marcadores dos Pontos de Urgência em Aberto */}
            {mapOpenUrgentItems.map((item) => {
              const markerKey = `urg-${item.id}`;
              const isSelected = selectedUrgentPin?.id === item.id;
              return (
                <AdvancedMarker
                  key={markerKey}
                  ref={registerMarkerRef(markerKey)}
                  position={item.location}
                  title={`URGÊNCIA (${item.kind}): ${item.title}`}
                  onClick={() => {
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedPlace(null);
                    setSelectedNetworkPost(null);
                    setSelectedSectorRecord(null);
                    setSelectedAtlasNode(null);
                    setSelectedUrgentPin(item);
                  }}
                >
                  <Pin
                    background={item.priority === 'critica' ? '#dc2626' : '#d97706'}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.25 : 1.08}
                    glyphText="URG"
                  />
                </AdvancedMarker>
              );
            })}

            {/* Marcadores da Rede IAI Atlas (Rede de Acesso ao Google Maps) */}
            {mapAtlasNodes.map((node) => {
              const markerKey = `atlas-${node.id}`;
              const isSelected = selectedAtlasNode?.id === node.id;
              return (
                <AdvancedMarker
                  key={markerKey}
                  ref={registerMarkerRef(markerKey)}
                  position={node.location}
                  title={`IAI Atlas: ${node.title} (${node.accessCategory})`}
                  onClick={() => {
                    setShowCurrentLocationInfo(false);
                    setShowSrtSalomaoInfo(false);
                    setSelectedPlace(null);
                    setSelectedNetworkPost(null);
                    setSelectedSectorRecord(null);
                    setSelectedUrgentPin(null);
                    setSelectedAtlasNode(node);
                  }}
                >
                  <Pin
                    background="#4338ca"
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.24 : 1.04}
                    glyphText="AT"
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
                  {selectedPlace.todayHours && (
                    <div className="text-[11px] text-slate-600 tabular-nums">
                      {selectedPlace.todayHours}
                    </div>
                  )}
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
                    {(() => {
                      const waUrl = buildWhatsappUrl(
                        selectedPlace.phone,
                        `Olá ${selectedPlace.name}! Encontrei no Mapa GPS do IAI Magnos.`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          WhatsApp
                        </a>
                      ) : null;
                    })()}
                    {onOpenCommunicationArea && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCommunicationArea({
                            area: 'mapa',
                            subject: selectedPlace.name,
                            message: selectedPlace.address,
                            regionLabel: detectedRegionLabel || referenceRegion || undefined,
                            whatsappPhone: selectedPlace.phone,
                            referenceTab: 'Mapa GPS',
                          })
                        }
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Comunicar
                      </button>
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
                    {(selectedNetworkPost.postKind === 'demanda' || selectedNetworkPost.expiresAt) && (
                      <span className="font-medium text-emerald-700">
                        {formatDemandRemaining(
                          selectedNetworkPost.expiresAt,
                          selectedNetworkPost.durationHours,
                          demandClockMs
                        )}
                      </span>
                    )}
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
                    {(() => {
                      const waUrl = buildWhatsappUrl(
                        extractWhatsappFromText(selectedNetworkPost.contactChannel),
                        `Olá ${selectedNetworkPost.groupName || selectedNetworkPost.authorName}! Vi "${selectedNetworkPost.title}" no Mapa GPS do IAI Magnos.`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          WhatsApp
                        </a>
                      ) : null;
                    })()}
                    {onOpenCommunicationArea && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCommunicationArea({
                            area: 'rede',
                            subject: selectedNetworkPost.title,
                            message: selectedNetworkPost.description,
                            regionLabel: selectedNetworkPost.regionLabel || referenceRegion || undefined,
                            whatsappPhone:
                              extractWhatsappFromText(selectedNetworkPost.contactChannel) || undefined,
                            referenceTab: 'Mapa GPS',
                          })
                        }
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Comunicar
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}

            {selectedSectorRecord && markerElements[`sec-${selectedSectorRecord.id}`] && (
              <InfoWindow
                anchor={markerElements[`sec-${selectedSectorRecord.id}`]}
                onCloseClick={() => setSelectedSectorRecord(null)}
                maxWidth={300}
              >
                <div className="space-y-2 p-0.5 text-slate-900">
                  <div className="text-[11px] font-semibold text-teal-800">
                    Rede Setorial · Apenas Contato ({selectedSectorRecord.ramo})
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {selectedSectorRecord.entityName}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                      Setor: {selectedSectorRecord.setor}
                      {(selectedSectorRecord.recordType === 'demanda' ||
                        selectedSectorRecord.expiresAt) &&
                        ` · ${formatDemandRemaining(
                          selectedSectorRecord.expiresAt,
                          selectedSectorRecord.durationHours,
                          demandClockMs
                        )}`}
                    </div>
                    {selectedSectorRecord.strengtheningGoal && (
                      <div className="text-[11px] font-medium text-slate-700 mt-0.5">
                        Fortalecimento: {selectedSectorRecord.strengtheningGoal}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-700 mt-1 line-clamp-3">
                      {selectedSectorRecord.itemOrActivity}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {selectedSectorRecord.distanceKm.toFixed(1)} km do GPS
                    </span>
                    {selectedSectorRecord.contactPhone && (
                      <a
                        href={`tel:${selectedSectorRecord.contactPhone.replace(/[^\d+]/g, '')}`}
                        className="font-semibold text-emerald-700 underline"
                      >
                        {selectedSectorRecord.contactPhone}
                      </a>
                    )}
                    {selectedSectorRecord.contactChannel && (
                      <span>{selectedSectorRecord.contactChannel}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleComputeRoute({
                          name: selectedSectorRecord.entityName,
                          location: selectedSectorRecord.location,
                        })
                      }
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                    >
                      Traçar Rota
                    </button>
                    {onOpenUrgencyModal && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenUrgencyModal({
                            kind: selectedSectorRecord.recordType === 'capacidade' ? 'produto' : 'servico',
                            title: `${selectedSectorRecord.entityName}: ${selectedSectorRecord.itemOrActivity.slice(0, 80)}`,
                            priority: selectedSectorRecord.isUrgent ? 'critica' : 'hoje',
                            ramo: selectedSectorRecord.ramo,
                            setor: selectedSectorRecord.setor,
                            details: selectedSectorRecord.itemOrActivity,
                            contactInfo:
                              selectedSectorRecord.contactPhone ||
                              selectedSectorRecord.contactChannel,
                            regionLabel: selectedSectorRecord.regionLabel,
                            latitude: selectedSectorRecord.location.lat,
                            longitude: selectedSectorRecord.location.lng,
                            sourceContext: 'rede_setorial',
                          })
                        }
                        className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                      >
                        + Urgência
                      </button>
                    )}
                    {onOpenBusinessSectorTab && (
                      <button
                        type="button"
                        onClick={onOpenBusinessSectorTab}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Empresas
                      </button>
                    )}
                    {(() => {
                      const waUrl = buildWhatsappUrl(
                        selectedSectorRecord.contactPhone ||
                          extractWhatsappFromText(selectedSectorRecord.contactChannel),
                        `Olá ${selectedSectorRecord.entityName}! Vi seu registro (${selectedSectorRecord.setor}) no Mapa do IAI Magnos.`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          WhatsApp
                        </a>
                      ) : null;
                    })()}
                    {onOpenCommunicationArea && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCommunicationArea({
                            area: 'empresa',
                            subject: `${selectedSectorRecord.entityName} (${selectedSectorRecord.setor})`,
                            message: selectedSectorRecord.itemOrActivity,
                            regionLabel: selectedSectorRecord.regionLabel || referenceRegion || undefined,
                            whatsappPhone:
                              selectedSectorRecord.contactPhone ||
                              extractWhatsappFromText(selectedSectorRecord.contactChannel) ||
                              undefined,
                            referenceTab: 'Mapa GPS',
                          })
                        }
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Comunicar
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}

            {selectedUrgentPin && markerElements[`urg-${selectedUrgentPin.id}`] && (
              <InfoWindow
                anchor={markerElements[`urg-${selectedUrgentPin.id}`]}
                onCloseClick={() => setSelectedUrgentPin(null)}
                maxWidth={290}
              >
                <div className="space-y-2 p-0.5 text-slate-900">
                  <div className="text-[11px] font-bold text-red-700">
                    Ponto de Urgência em Aberto ({selectedUrgentPin.kind === 'servico' ? 'Serviço' : 'Produto'})
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {selectedUrgentPin.title}
                    </div>
                    {selectedUrgentPin.details && (
                      <p className="text-[11px] text-slate-700 mt-1 line-clamp-3">
                        {selectedUrgentPin.details}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {selectedUrgentPin.distanceKm.toFixed(1)} km do GPS
                    </span>
                    {selectedUrgentPin.contactInfo && (
                      <span className="font-medium">{selectedUrgentPin.contactInfo}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleComputeRoute({
                          name: selectedUrgentPin.title,
                          location: selectedUrgentPin.location,
                        })
                      }
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                    >
                      Traçar Rota
                    </button>
                    {onOpenUrgencyTab && (
                      <button
                        type="button"
                        onClick={onOpenUrgencyTab}
                        className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                      >
                        Ver na Aba Urgência
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}

            {selectedAtlasNode && markerElements[`atlas-${selectedAtlasNode.id}`] && (
              <InfoWindow
                anchor={markerElements[`atlas-${selectedAtlasNode.id}`]}
                onCloseClick={() => setSelectedAtlasNode(null)}
                maxWidth={300}
              >
                <div className="space-y-2 p-0.5 text-slate-900">
                  <div className="text-[11px] font-bold text-indigo-800">
                    Rede IAI Atlas · {selectedAtlasNode.accessCategory}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {selectedAtlasNode.title}
                    </div>
                    {selectedAtlasNode.regionLabel && (
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {selectedAtlasNode.regionLabel}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-700 mt-1 line-clamp-3">
                      {selectedAtlasNode.notes}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {selectedAtlasNode.distanceKm.toFixed(1)} km do GPS
                    </span>
                    <span>Por {selectedAtlasNode.authorName}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleComputeRoute({
                          name: selectedAtlasNode.title,
                          location: selectedAtlasNode.location,
                        })
                      }
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                    >
                      Traçar Rota
                    </button>
                    <a
                      href={buildVerifiedGoogleMapsUrl({
                        uri: selectedAtlasNode.googleMapsUri,
                        query: selectedAtlasNode.regionLabel
                          ? `${selectedAtlasNode.title} ${selectedAtlasNode.regionLabel}`
                          : selectedAtlasNode.title,
                        latitude: selectedAtlasNode.location.lat,
                        longitude: selectedAtlasNode.location.lng,
                        placeId: selectedAtlasNode.placeId,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setStreetViewTarget(selectedAtlasNode.location)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Street View
                    </button>
                    {onAskAtlas && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAtlas(
                            `Articule com a Rede IAI Atlas sobre "${selectedAtlasNode.title}" (${selectedAtlasNode.accessCategory}${
                              selectedAtlasNode.regionLabel
                                ? `, ${selectedAtlasNode.regionLabel}`
                                : ''
                            }) e mapeie serviços e vias próximas no Google Maps.`
                          )
                        }
                        className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                      >
                        IAI Atlas
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}
            {showCurrentLocationInfo &&
              markerElements[
                isCurrentGpsSeparateFromAnchor && currentGpsLatLng ? 'current-gps' : 'gps-anchor'
              ] && (
                <InfoWindow
                  anchor={
                    markerElements[
                      isCurrentGpsSeparateFromAnchor && currentGpsLatLng
                        ? 'current-gps'
                        : 'gps-anchor'
                    ]
                  }
                  onCloseClick={() => setShowCurrentLocationInfo(false)}
                  maxWidth={280}
                >
                  <div className="space-y-2 p-0.5 text-slate-900">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {currentGpsLatLng ? 'Sua localização atual' : 'Centro do raio no mapa'}
                      </div>
                      {(detectedRegionLabel || referenceRegion.trim()) && (
                        <div className="mt-0.5 text-[11px] font-medium text-blue-800">
                          {detectedRegionLabel || referenceRegion.trim()}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                        {(currentGpsLatLng ?? anchor).lat.toFixed(5)},{' '}
                        {(currentGpsLatLng ?? anchor).lng.toFixed(5)}
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-amber-800">
                        {srtSalomaoIsAtActiveGps
                          ? 'SRTSalomão alocado neste ponto GPS.'
                          : 'SRTSalomão está fixado em outro ponto do mapa.'}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <a
                        href={currentLocationMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                      >
                        <span>Abrir no Google Maps</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      {!srtSalomaoIsAtActiveGps && (
                        <button
                          type="button"
                          onClick={handleAllocateSrtSalomaoAtGps}
                          className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          Alocar SRTSalomão aqui
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setStreetViewTarget(currentGpsLatLng ?? anchor);
                          setShowCurrentLocationInfo(false);
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Street View
                      </button>
                    </div>
                  </div>
                </InfoWindow>
              )}

            {srtSalomaoState.visible &&
              showSrtSalomaoInfo &&
              markerElements['srt-salomao'] && (
                <InfoWindow
                  anchor={markerElements['srt-salomao']}
                  onCloseClick={() => setShowSrtSalomaoInfo(false)}
                  maxWidth={290}
                >
                  <div className="space-y-2 p-0.5 text-slate-900">
                    <div>
                      <div className="text-[11px] font-bold text-amber-800">
                        {srtSalomaoState.followGps
                          ? 'Alocado no ponto do GPS'
                          : 'Ponto fixado no mapa'}
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-0.5">
                        SRTSalomão
                      </div>
                      {(detectedRegionLabel || referenceRegion.trim()) && (
                        <div className="mt-0.5 text-[11px] font-medium text-blue-800">
                          {detectedRegionLabel || referenceRegion.trim()}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                        {srtSalomaoPosition.lat.toFixed(5)},{' '}
                        {srtSalomaoPosition.lng.toFixed(5)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={handleAllocateSrtSalomaoAtGps}
                        className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        Atualizar com GPS
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleComputeRoute({
                            name: 'SRTSalomão',
                            location: srtSalomaoPosition,
                          })
                        }
                        className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                      >
                        Traçar Rota
                      </button>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${srtSalomaoPosition.lat},${srtSalomaoPosition.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        <span>Maps</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setStreetViewTarget(srtSalomaoPosition);
                          setShowSrtSalomaoInfo(false);
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Street View
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAskInChat(
                            `Analise a alocação de SRTSalomão nas coordenadas GPS ${srtSalomaoPosition.lat.toFixed(
                              5
                            )}, ${srtSalomaoPosition.lng.toFixed(5)}${
                              detectedRegionLabel || referenceRegion.trim()
                                ? ` (${detectedRegionLabel || referenceRegion.trim()})`
                                : ''
                            } e informe referências e acessos próximos no raio de ${radiusKm} km.`
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        IAI
                      </button>
                    </div>
                  </div>
                </InfoWindow>
              )}
          </GoogleMap>
        </div>

        {/* Cartão de ação rápida no polegar no modo Só Mapa (Versão Mobile) */}
        {isMobileSurface && mobileViewMode === 'map' && selectedPlace && !streetViewTarget && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900">
                {selectedPlace.name}
              </div>
              <div className="truncate text-[11px] text-slate-500 tabular-nums">
                {selectedPlace.distanceKm.toFixed(1)} km · {selectedPlace.address}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {selectedPlace.phone && (
                <a
                  href={`tel:${selectedPlace.phone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ligar</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleComputeRoute(selectedPlace)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white"
              >
                <RouteIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rota</span>
              </button>
            </div>
          </div>
        )}

        {/* Painel Street View 360° acoplado quando ativado */}
        {streetViewTarget && (
          <div className="shrink-0 max-h-[45%] overflow-y-auto border-t border-slate-200 bg-white p-3">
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

  return <RegionalGpsInner {...props} />;
}
