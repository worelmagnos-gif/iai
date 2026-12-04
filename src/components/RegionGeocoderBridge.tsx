import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useEffect, useRef } from 'react';
import type { UserCoordinates } from '../types';

export interface DetectedRegionInfo {
  label: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  formattedAddress?: string;
  latitude: number;
  longitude: number;
  updatedAt: string;
}

interface RegionGeocoderBridgeProps {
  enabled: boolean;
  userLocation: UserCoordinates | null;
  forceRefreshToken: number;
  onRegionResolved: (info: DetectedRegionInfo) => void;
  onRegionError?: (message: string | null) => void;
}

function isMapsQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OVERQUOTAMAPERROR') ||
    msg.includes('QUOTA')
  );
}

function formatRegionFromResults(
  results: google.maps.GeocoderResult[],
  lat: number,
  lng: number
): DetectedRegionInfo | null {
  if (!Array.isArray(results) || results.length === 0) return null;

  let neighborhood: string | undefined;
  let city: string | undefined;
  let state: string | undefined;
  let formattedAddress: string | undefined;

  for (const res of results) {
    if (!formattedAddress && res.formatted_address) {
      formattedAddress = res.formatted_address;
    }
    const components = res.address_components ?? [];
    for (const comp of components) {
      const types = comp.types ?? [];
      if (
        !neighborhood &&
        (types.includes('sublocality_level_1') ||
          types.includes('sublocality') ||
          types.includes('neighborhood'))
      ) {
        neighborhood = comp.long_name;
      }
      if (
        !city &&
        (types.includes('administrative_area_level_2') || types.includes('locality'))
      ) {
        city = comp.long_name;
      }
      if (!state && types.includes('administrative_area_level_1')) {
        state = comp.short_name || comp.long_name;
      }
    }
    if (neighborhood && city && state) break;
  }

  let label = '';
  if (neighborhood && city && state) {
    label = `${neighborhood}, ${city} - ${state}`;
  } else if (city && state) {
    label = `${city} - ${state}`;
  } else if (city) {
    label = city;
  } else if (neighborhood && state) {
    label = `${neighborhood} - ${state}`;
  } else if (formattedAddress) {
    label = formattedAddress;
  }

  if (!label) return null;

  return {
    label,
    neighborhood,
    city,
    state,
    formattedAddress,
    latitude: lat,
    longitude: lng,
    updatedAt: new Date().toISOString(),
  };
}

export function RegionGeocoderBridge({
  enabled,
  userLocation,
  forceRefreshToken,
  onRegionResolved,
  onRegionError,
}: RegionGeocoderBridgeProps) {
  const geocodingLib = useMapsLibrary('geocoding');
  const lastKeyRef = useRef<string | null>(null);
  const seqRef = useRef(0);

  const onRegionResolvedRef = useRef(onRegionResolved);
  onRegionResolvedRef.current = onRegionResolved;
  const onRegionErrorRef = useRef(onRegionError);
  onRegionErrorRef.current = onRegionError;

  const geocodingReady = Boolean(geocodingLib);
  const latKey = userLocation ? userLocation.latitude.toFixed(3) : '';
  const lngKey = userLocation ? userLocation.longitude.toFixed(3) : '';

  useEffect(() => {
    if (!enabled || !geocodingReady || !geocodingLib || !userLocation) return;

    const reqKey = `${latKey}|${lngKey}|${forceRefreshToken}`;
    if (lastKeyRef.current === reqKey) return;
    lastKeyRef.current = reqKey;

    const seq = ++seqRef.current;
    let cancelled = false;
    const lat = userLocation.latitude;
    const lng = userLocation.longitude;

    const geocoder = new geocodingLib.Geocoder();
    geocoder
      .geocode({
        location: { lat, lng },
        language: 'pt-BR',
        region: 'BR',
      })
      .then((response) => {
        if (cancelled || seq !== seqRef.current) return;
        const parsed = formatRegionFromResults(response.results ?? [], lat, lng);
        if (parsed) {
          onRegionErrorRef.current?.(null);
          onRegionResolvedRef.current(parsed);
        }
      })
      .catch((err) => {
        if (cancelled || seq !== seqRef.current) return;
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRegionErrorRef.current?.(
          err instanceof Error
            ? `Não foi possível identificar o nome da região: ${err.message}`
            : 'Não foi possível identificar o nome da região atual.'
        );
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, geocodingReady, latKey, lngKey, forceRefreshToken]);

  return null;
}
