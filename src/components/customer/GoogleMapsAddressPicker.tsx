import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Crosshair,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';

const MAP_INSTANCE_ID = 'take-it-lab-courier-map';
const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const INDONESIA_CENTER: google.maps.LatLngLiteral = { lat: -2.5, lng: 118.0 };
const RAW_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();
const HAS_API_KEY = RAW_API_KEY.length > 0 && RAW_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY';

// Session-only in-memory store center lookup (never persisted to storage or retried on error).
let cachedStoreLookup: { query: string; coords: google.maps.LatLngLiteral | null } | null = null;
let storeLookupInFlight: Promise<google.maps.LatLngLiteral | null> | null = null;

export interface SelectedMapLocation {
  address?: string;
  label?: string;
  mapsUrl: string;
  lat: number;
  lng: number;
  source: 'search' | 'pin' | 'gps';
}

interface GoogleMapsAddressPickerProps {
  selectedMapsUrl: string;
  storeAddress: string;
  onSelectLocation: (location: SelectedMapLocation) => void;
}

function roundCoord(value: number): number {
  return Number(value.toFixed(6));
}

function toLatLngLiteral(
  point: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): google.maps.LatLngLiteral | null {
  if (!point) return null;
  const lat = typeof point.lat === 'function' ? point.lat() : point.lat;
  const lng = typeof point.lng === 'function' ? point.lng() : point.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat: roundCoord(lat), lng: roundCoord(lng) };
}

function buildMapsQueryUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${roundCoord(lat)},${roundCoord(lng)}`;
}

export function parseCoordsFromMapsUrl(rawUrl: string): google.maps.LatLngLiteral | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const patterns = [
    /[?&]query=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat: roundCoord(lat), lng: roundCoord(lng) };
      }
    }
  }
  return null;
}

function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const record = err as { status?: unknown; code?: unknown; message?: unknown };
  const status = String(record.status ?? '');
  const code = String(record.code ?? '');
  const message = err instanceof Error ? err.message : String(record.message ?? err);
  const combined = `${status} ${code} ${message}`;
  return (
    combined.includes('429') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('OVER_QUERY_LIMIT') ||
    combined.includes('QuotaExceeded') ||
    combined.includes('OverQuotaMapError')
  );
}

function emitQuotaExceeded() {
  const gmpWindow = window as unknown as { __gmpQuotaExceeded?: boolean };
  gmpWindow.__gmpQuotaExceeded = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

function formatPlaceAddress(displayName?: string | null, formattedAddress?: string | null): string {
  const name = (displayName ?? '').trim();
  const formatted = (formattedAddress ?? '').trim();
  if (name && formatted) {
    if (formatted.toLowerCase().startsWith(name.toLowerCase())) {
      return formatted;
    }
    return `${name}, ${formatted}`;
  }
  return formatted || name;
}

function PickerContent({
  selectedMapsUrl,
  storeAddress,
  onSelectLocation,
  quotaExceeded,
}: GoogleMapsAddressPickerProps & { quotaExceeded: boolean }) {
  const map = useMap(MAP_INSTANCE_ID);
  const placesLib = useMapsLibrary('places');

  const [pin, setPin] = useState<google.maps.LatLngLiteral | null>(() =>
    parseCoordsFromMapsUrl(selectedMapsUrl)
  );
  const [storeCoords, setStoreCoords] = useState<google.maps.LatLngLiteral | null>(() => {
    const normalized = storeAddress.trim();
    return cachedStoreLookup && cachedStoreLookup.query === normalized
      ? cachedStoreLookup.coords
      : null;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSelectingPlace, setIsSelectingPlace] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchErrorIsQuota, setSearchErrorIsQuota] = useState(false);
  const [hasSearchedEmpty, setHasSearchedEmpty] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const onSelectLocationRef = useRef(onSelectLocation);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const hasCenteredInitialRef = useRef(false);
  const pinRef = useRef(pin);

  useEffect(() => {
    onSelectLocationRef.current = onSelectLocation;
  }, [onSelectLocation]);

  useEffect(() => {
    pinRef.current = pin;
  }, [pin]);

  // Keep pin synchronized when customer pastes or clears a link outside the map.
  useEffect(() => {
    const trimmed = selectedMapsUrl.trim();
    if (!trimmed) {
      setPin(null);
      return;
    }
    const parsed = parseCoordsFromMapsUrl(trimmed);
    if (!parsed) return;
    setPin((prev) => {
      if (prev && prev.lat === parsed.lat && prev.lng === parsed.lng) return prev;
      return parsed;
    });
  }, [selectedMapsUrl]);

  // Resolve store address once per session to frame the map near the shop (no hardcoded coords).
  const trimmedStoreAddress = storeAddress.trim();
  useEffect(() => {
    if (!placesLib || !trimmedStoreAddress || quotaExceeded) return;
    if (cachedStoreLookup && cachedStoreLookup.query === trimmedStoreAddress) {
      if (cachedStoreLookup.coords) {
        setStoreCoords(cachedStoreLookup.coords);
      }
      return;
    }

    let cancelled = false;
    const runLookup = async () => {
      if (!storeLookupInFlight) {
        storeLookupInFlight = placesLib.Place.searchByText({
          textQuery: trimmedStoreAddress,
          fields: ['location'],
          maxResultCount: 1,
          region: 'ID',
          language: 'id',
        })
          .then((res) => {
            const coords = toLatLngLiteral(res?.places?.[0]?.location);
            cachedStoreLookup = { query: trimmedStoreAddress, coords };
            return coords;
          })
          .catch((err: unknown) => {
            // Latch null result so failed lookups never auto-retry.
            cachedStoreLookup = { query: trimmedStoreAddress, coords: null };
            if (isQuotaError(err)) {
              emitQuotaExceeded();
            }
            return null;
          })
          .finally(() => {
            storeLookupInFlight = null;
          });
      }

      const resolved = await storeLookupInFlight;
      if (!cancelled && resolved) {
        setStoreCoords(resolved);
      }
    };

    void runLookup();
    return () => {
      cancelled = true;
    };
  }, [placesLib, trimmedStoreAddress, quotaExceeded]);

  // Perform initial map framing once the map instance is ready.
  useEffect(() => {
    if (!map || hasCenteredInitialRef.current) return;
    if (pinRef.current) {
      map.panTo(pinRef.current);
      map.setZoom(16);
      hasCenteredInitialRef.current = true;
      return;
    }
    if (storeCoords) {
      map.panTo(storeCoords);
      map.setZoom(14);
      hasCenteredInitialRef.current = true;
    }
  }, [map, storeCoords]);

  // Debounced Places API (New) Autocomplete with session token & request-key deduplication.
  const trimmedQuery = searchQuery.trim();
  const biasKey = storeCoords ? `${storeCoords.lat},${storeCoords.lng}` : '';

  useEffect(() => {
    if (!placesLib || quotaExceeded) return;

    if (trimmedQuery.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setSearchError(null);
      setSearchErrorIsQuota(false);
      setHasSearchedEmpty(false);
      setIsSearching(false);
      return;
    }

    const requestKey = `${trimmedQuery}::${biasKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmedQuery,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['id'],
        language: 'id',
        region: 'ID',
        ...(biasKey
          ? {
              locationBias: {
                center: {
                  lat: Number(biasKey.split(',')[0]),
                  lng: Number(biasKey.split(',')[1]),
                },
                radius: 25000,
              },
            }
          : {}),
      };

      setIsSearching(true);
      setSearchError(null);
      setSearchErrorIsQuota(false);
      setHasSearchedEmpty(false);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          const items = res?.suggestions ?? [];
          setSuggestions(items);
          setHasSearchedEmpty(items.length === 0);
          setIsSearching(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Keep lastFetchedKeyRef latched so failed requests never auto-retry.
          completed = true;
          setSuggestions([]);
          setHasSearchedEmpty(false);
          setIsSearching(false);
          if (isQuotaError(err)) {
            emitQuotaExceeded();
            setSearchErrorIsQuota(true);
            setSearchError('Kuota pencarian Google Maps sedang penuh. Tempel link atau ketuk peta.');
          } else {
            setSearchErrorIsQuota(false);
            setSearchError('Pencarian alamat gagal dimuat. Coba lagi atau ketuk titik di peta.');
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsSearching(false);
      }
    };
  }, [placesLib, trimmedQuery, biasKey, retryCount, quotaExceeded]);

  const handleRetrySearch = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setSearchError(null);
    setSearchErrorIsQuota(false);
    setRetryCount((count) => count + 1);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const prediction = suggestion.placePrediction;
      if (!prediction || isSelectingPlace) return;

      setIsSelectingPlace(true);
      setSearchError(null);
      setSearchErrorIsQuota(false);
      setHasSearchedEmpty(false);

      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['location', 'displayName', 'formattedAddress', 'googleMapsURI'],
        });

        const coords = toLatLngLiteral(place.location);
        if (!coords) {
          setSearchError('Koordinat lokasi tidak tersedia. Coba pilih saran lain.');
          return;
        }

        const fullAddress = formatPlaceAddress(place.displayName, place.formattedAddress);
        const mapsUrl =
          typeof place.googleMapsURI === 'string' && place.googleMapsURI.startsWith('http')
            ? place.googleMapsURI
            : buildMapsQueryUrl(coords.lat, coords.lng);

        setPin(coords);
        if (map) {
          map.panTo(coords);
          map.setZoom(17);
          hasCenteredInitialRef.current = true;
        }

        sessionTokenRef.current = null;
        lastFetchedKeyRef.current = null;
        setSuggestions([]);
        setSearchQuery('');

        onSelectLocationRef.current({
          address: fullAddress || undefined,
          label: place.displayName?.trim() || prediction.text.text,
          mapsUrl,
          lat: coords.lat,
          lng: coords.lng,
          source: 'search',
        });
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          emitQuotaExceeded();
          setSearchErrorIsQuota(true);
          setSearchError('Kuota Google Maps sedang penuh. Tempel link atau gunakan Alamat Manual.');
        } else {
          setSearchError('Gagal mengambil detail lokasi. Silakan ketuk titik langsung di peta.');
        }
      } finally {
        setIsSelectingPlace(false);
      }
    },
    [isSelectingPlace, map]
  );

  const commitPinCoords = useCallback(
    (rawPoint: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined, source: 'pin' | 'gps', zoom?: number) => {
      const coords = toLatLngLiteral(rawPoint);
      if (!coords) return;
      setPin(coords);
      setGeoError(null);
      if (map) {
        map.panTo(coords);
        if (typeof zoom === 'number') {
          map.setZoom(zoom);
        }
        hasCenteredInitialRef.current = true;
      }
      onSelectLocationRef.current({
        label: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        mapsUrl: buildMapsQueryUrl(coords.lat, coords.lng),
        lat: coords.lat,
        lng: coords.lng,
        source,
      });
    },
    [map]
  );

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      if (!event.detail.latLng) return;
      const currentZoom = map?.getZoom() ?? 0;
      commitPinCoords(event.detail.latLng, 'pin', currentZoom < 15 ? 16 : undefined);
    },
    [commitPinCoords, map]
  );

  const handleMarkerDragEnd = useCallback(
    (event: google.maps.MapMouseEvent) => {
      commitPinCoords(event.latLng, 'pin');
    },
    [commitPinCoords]
  );

  const handleUseCurrentLocation = useCallback(() => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Browser Anda tidak mendukung deteksi lokasi otomatis.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        commitPinCoords(
          { lat: position.coords.latitude, lng: position.coords.longitude },
          'gps',
          17
        );
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Izin lokasi ditolak. Aktifkan izin lokasi browser atau ketuk titik di peta.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Waktu deteksi lokasi habis. Coba lagi atau pilih titik langsung di peta.');
        } else {
          setGeoError('Lokasi saat ini tidak dapat dideteksi. Pilih titik langsung di peta.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [commitPinCoords]);

  return (
    <div className="space-y-2.5">
      {quotaExceeded && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Peta/pencarian Google Maps sedang mencapai batas kuota. Anda tetap bisa menempel link
            Google Maps di bawah atau beralih ke <strong>Tulis Manual</strong>.
          </span>
        </div>
      )}

      {/* Kolom pencarian alamat */}
      <div className="relative">
        <label htmlFor="cart-maps-search" className="sr-only">
          Cari alamat atau tempat di Google Maps
        </label>
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-muted"
            aria-hidden="true"
          />
          <input
            id="cart-maps-search"
            type="text"
            value={searchQuery}
            disabled={quotaExceeded || isSelectingPlace}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (suggestions[0]) {
                  void handleSelectSuggestion(suggestions[0]);
                }
              }
            }}
            placeholder={pin ? 'Cari alamat atau tempat lain...' : 'Cari nama jalan, perumahan, atau tempat...'}
            autoComplete="off"
            className="w-full rounded-xl border border-line bg-surface pl-8 pr-8 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none disabled:opacity-60"
          />
          {(isSearching || isSelectingPlace) ? (
            <Loader2
              className="absolute right-3 h-3.5 w-3.5 animate-spin text-muted"
              aria-hidden="true"
            />
          ) : searchQuery.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSuggestions([]);
                setSearchError(null);
                setHasSearchedEmpty(false);
                lastFetchedKeyRef.current = null;
              }}
              aria-label="Hapus pencarian"
              className="absolute right-2 rounded-full p-1 text-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Daftar saran Places API (New) */}
        {suggestions.length > 0 && (
          <ul
            role="listbox"
            aria-label="Saran lokasi Google Maps"
            className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-line bg-surface shadow-card divide-y divide-line/70"
          >
            {suggestions.map((suggestion) => {
              const prediction = suggestion.placePrediction;
              if (!prediction) return null;
              const mainText = prediction.mainText?.text || prediction.text.text;
              const secondaryText = prediction.secondaryText?.text;
              return (
                <li key={prediction.placeId || prediction.text.text}>
                  <button
                    type="button"
                    disabled={isSelectingPlace}
                    onClick={() => {
                      void handleSelectSuggestion(suggestion);
                    }}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-subtle/80 transition-colors disabled:opacity-60"
                  >
                    <MapPin className="h-3.5 w-3.5 text-pandan shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-ink truncate">
                        {mainText}
                      </span>
                      {secondaryText && (
                        <span className="block text-[11px] text-muted truncate">
                          {secondaryText}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {hasSearchedEmpty && !isSearching && !searchError && trimmedQuery.length >= 3 && (
          <p className="mt-1.5 text-[11px] text-muted">
            Lokasi tidak ditemukan. Coba kata kunci lain atau ketuk langsung pada peta.
          </p>
        )}

        {searchError && (
          <div role="alert" className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-alert">
            <span>{searchError}</span>
            {!searchErrorIsQuota && (
              <button
                type="button"
                onClick={handleRetrySearch}
                className="inline-flex items-center gap-1 font-semibold underline shrink-0"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Coba lagi
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tombol deteksi lokasi GPS (hanya saat diklik pengguna) */}
      <button
        type="button"
        onClick={handleUseCurrentLocation}
        disabled={isLocating}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:border-pandan hover:bg-subtle/60 transition-colors disabled:opacity-60"
      >
        {isLocating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{isLocating ? 'Mendeteksi lokasi...' : 'Gunakan Lokasi Saya Saat Ini'}</span>
      </button>

      {geoError && (
        <p role="alert" className="text-[11px] leading-relaxed text-alert">
          {geoError}
        </p>
      )}

      {/* Peta interaktif dengan tinggi eksplisit */}
      <div className="h-56 w-full overflow-hidden rounded-xl border border-line bg-subtle">
        <GoogleMap
          id={MAP_INSTANCE_ID}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={[ATTRIBUTION_ID]}
          defaultCenter={INDONESIA_CENTER}
          defaultZoom={4}
          gestureHandling="greedy"
          disableDefaultUI
          zoomControl
          clickableIcons={false}
          onClick={handleMapClick}
          className="h-full w-full"
        >
          {pin && (
            <AdvancedMarker
              position={pin}
              draggable
              onDragEnd={handleMarkerDragEnd}
              title="Titik pengantaran kurir"
            >
              <Pin background="#EA580C" borderColor="#ffffff" glyphColor="#ffffff" scale={1.1} />
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>

      <p className="text-[11px] text-muted leading-relaxed">
        {pin
          ? 'Geser pin oranye atau ketuk area lain di peta untuk menyesuaikan titik antar.'
          : 'Ketuk peta untuk menaruh pin, cari alamat di atas, atau gunakan lokasi Anda saat ini.'}
      </p>

      <p className="text-[10px] text-muted/85 leading-relaxed">
        Fitur peta & pencarian menggunakan Google Maps (
        <a
          href={`https://maps.google.com/help/terms_maps/?utm_campaign=${ATTRIBUTION_ID}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-ink"
        >
          Ketentuan
        </a>
        {' & '}
        <a
          href={`https://policies.google.com/privacy?utm_campaign=${ATTRIBUTION_ID}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-ink"
        >
          Privasi
        </a>
        ).
      </p>
    </div>
  );
}

export function GoogleMapsAddressPicker(props: GoogleMapsAddressPickerProps) {
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(() =>
    Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded)
  );
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  if (!HAS_API_KEY) {
    return (
      <div className="rounded-xl border border-line bg-surface px-3 py-2.5 text-[11px] leading-relaxed text-muted">
        Peta interaktif belum aktif. Silakan tempel link Google Maps di bawah atau beralih ke mode{' '}
        <strong className="text-ink">Tulis Manual</strong>.
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-alert/30 bg-alert-soft px-3 py-2.5 text-[11px] leading-relaxed text-alert"
      >
        Peta Google Maps gagal dimuat. Silakan tempel link Google Maps di bawah atau gunakan mode{' '}
        <strong>Tulis Manual</strong>.
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={RAW_API_KEY}
      libraries={['marker']}
      language="id"
      region="ID"
      onError={(err) => {
        if (isQuotaError(err)) {
          emitQuotaExceeded();
          setQuotaExceeded(true);
        } else {
          setLoadFailed(true);
        }
      }}
    >
      <PickerContent {...props} quotaExceeded={quotaExceeded} />
    </APIProvider>
  );
}
