import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import { DestinationHub, Property } from '../types/rental';
import { calculateDistanceKm, formatINR } from '../utils/distance';
import { PropertyImage } from './PropertyImage';

interface RentalMapProps {
  properties: Property[];
  destination: DestinationHub;
  onSelectProperty: (id: string) => void;
  heightClass?: string;
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

const MapViewportSync: React.FC<{
  destLat: number;
  destLng: number;
  propCoordsKey: string;
  properties: Property[];
}> = ({ destLat, destLng, propCoordsKey, properties }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (properties.length === 0) {
      map.panTo({ lat: destLat, lng: destLng });
      map.setZoom(13);
      return;
    }

    const nearby = properties.filter(
      (p) => calculateDistanceKm(destLat, destLng, p.lat, p.lng) <= 35
    );
    const scope = nearby.length > 0 ? nearby : properties.slice(0, 1);

    const points = [{ lat: destLat, lng: destLng }, ...scope.map((p) => ({ lat: p.lat, lng: p.lng }))];
    const lats = points.map((pt) => pt.lat);
    const lngs = points.map((pt) => pt.lng);
    const north = Math.max(...lats);
    const south = Math.min(...lats);
    const east = Math.max(...lngs);
    const west = Math.min(...lngs);

    if (north === south && east === west) {
      map.panTo({ lat: destLat, lng: destLng });
      map.setZoom(14);
      return;
    }

    map.fitBounds({ north, south, east, west }, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, destLat, destLng, propCoordsKey, properties]);

  return null;
};

const PropertyMarkerWithInfo: React.FC<{
  property: Property;
  distanceKm: number;
  isNearest: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onOpenDetails: () => void;
}> = ({ property, distanceKm, isNearest, isSelected, onSelect, onOpenDetails }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: property.lat, lng: property.lng }}
        onClick={onSelect}
        title={`${property.name} — ${formatINR(property.monthlyRent)}/mo (~${distanceKm} km)`}
      >
        <div
          className={`px-2.5 py-1 rounded-lg text-xs font-bold shadow-md border tabular-nums transition-transform flex items-center gap-1 ${
            isSelected
              ? 'bg-[#0F1E36] text-white border-sky-300 scale-110'
              : isNearest
                ? 'bg-sky-600 text-white border-white hover:bg-sky-700'
                : 'bg-white text-[#0F1E36] border-slate-300 hover:bg-sky-50'
          }`}
        >
          <span>{formatINR(property.monthlyRent)}</span>
          <span className={`text-[10px] font-medium ${isSelected || isNearest ? 'text-sky-100' : 'text-slate-500'}`}>
            · {distanceKm} km
          </span>
        </div>
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onSelect} maxWidth={256}>
          <div className="p-1 text-slate-900 space-y-1.5">
            <div className="w-full h-24 rounded-lg overflow-hidden bg-slate-100">
              <PropertyImage
                src={property.images[0]}
                alt={property.name}
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-sm font-bold leading-snug">{property.name}</p>
            <p className="text-xs text-slate-600">
              {property.locality}, {property.city}
            </p>
            <p className="text-xs font-semibold text-sky-700 tabular-nums">
              {formatINR(property.monthlyRent)}/mo · ~{distanceKm} km away
            </p>
            <button
              type="button"
              onClick={onOpenDetails}
              className="w-full py-1.5 px-2.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-md hover:bg-[#162b4d] cursor-pointer"
            >
              View Property
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const InteractiveFallbackMap: React.FC<
  RentalMapProps & { activeId: string | null; onFocusId: (id: string) => void }
> = ({
  properties,
  destination,
  onSelectProperty,
  heightClass = 'h-[400px]',
  activeId,
  onFocusId,
}) => {
  const nearestId = useMemo(() => {
    if (properties.length === 0) return null;
    return [...properties].sort(
      (a, b) =>
        calculateDistanceKm(destination.lat, destination.lng, a.lat, a.lng) -
        calculateDistanceKm(destination.lat, destination.lng, b.lat, b.lng)
    )[0].id;
  }, [properties, destination.lat, destination.lng]);

  const lats = [destination.lat, ...properties.map((p) => p.lat)];
  const lngs = [destination.lng, ...properties.map((p) => p.lng)];
  const minLat = Math.min(...lats) - 0.015;
  const maxLat = Math.max(...lats) + 0.015;
  const minLng = Math.min(...lngs) - 0.015;
  const maxLng = Math.max(...lngs) + 0.015;

  const projectCoords = (lat: number, lng: number) => {
    const xNum = ((lng - minLng) / Math.max(0.01, maxLng - minLng)) * 82 + 9;
    const yNum = (1 - (lat - minLat) / Math.max(0.01, maxLat - minLat)) * 74 + 13;
    return { xNum, yNum, x: `${xNum}%`, y: `${yNum}%` };
  };

  const destPos = projectCoords(destination.lat, destination.lng);
  const activeProp = properties.find((p) => p.id === activeId) || properties[0] || null;
  const activePos = activeProp ? projectCoords(activeProp.lat, activeProp.lng) : null;
  const activeDist = activeProp
    ? calculateDistanceKm(destination.lat, destination.lng, activeProp.lat, activeProp.lng)
    : 0;

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100`}
    >
      {/* Subtle coordinate grid backdrop */}
      <div
        className="absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to bottom, #cbd5e1 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Distance vector SVG connecting destination and focused property */}
      {activePos && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
          <line
            x1={destPos.x}
            y1={destPos.y}
            x2={activePos.x}
            y2={activePos.y}
            stroke="#0284C7"
            strokeWidth="2"
            strokeDasharray="5 5"
            strokeOpacity="0.75"
          />
        </svg>
      )}

      <div className="absolute top-3 left-3 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 px-3 py-1.5 rounded-lg text-xs text-slate-700 shadow-sm flex items-center gap-2 max-w-[calc(100%-24px)]">
        <Navigation className="w-3.5 h-3.5 text-sky-700 shrink-0" />
        <span className="truncate">
          Coordinate Proximity View · Hub: <strong>{destination.shortName}</strong>
        </span>
      </div>

      {/* Destination Marker */}
      <div
        style={{ left: destPos.x, top: destPos.y }}
        className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
      >
        <div className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-xs font-bold shadow-lg border border-white flex items-center gap-1 whitespace-nowrap">
          <MapPin className="w-3.5 h-3.5" />
          <span>{destination.shortName}</span>
        </div>
      </div>

      {/* Property Pins */}
      {properties.map((p) => {
        const pos = projectCoords(p.lat, p.lng);
        const isSelected = activeProp?.id === p.id;
        const isNearest = p.id === nearestId;
        const distKm = calculateDistanceKm(destination.lat, destination.lng, p.lat, p.lng);

        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onFocusId(p.id)}
            title={`${p.name} · ${distKm} km`}
            style={{ left: pos.x, top: pos.y }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg text-xs font-bold shadow border tabular-nums transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
              isSelected
                ? 'bg-[#0F1E36] text-white border-sky-300 scale-110 z-30 shadow-lg'
                : isNearest
                  ? 'bg-sky-50 text-[#0F1E36] border-sky-500 z-20 hover:bg-sky-100'
                  : 'bg-white text-[#0F1E36] border-slate-300 z-10 hover:bg-sky-50'
            }`}
          >
            <span>{formatINR(p.monthlyRent)}</span>
            <span className={`text-[10px] font-medium ${isSelected ? 'text-sky-200' : 'text-slate-500'}`}>
              {distKm} km
            </span>
          </button>
        );
      })}

      {/* Bottom Info Card */}
      {activeProp && (
        <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:w-96 z-30 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-3 shadow-xl flex items-center justify-between gap-3">
          <div className="w-14 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
            <PropertyImage
              src={activeProp.images[0]}
              alt={activeProp.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-[#0F1E36] truncate">
              {activeProp.name}
            </p>
            <p className="text-[11px] text-slate-600 truncate tabular-nums">
              {activeProp.locality} · <strong className="text-sky-700">{activeDist} km</strong> away
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectProperty(activeProp.id)}
            className="px-3 py-1.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] whitespace-nowrap shrink-0 cursor-pointer"
          >
            View
          </button>
        </div>
      )}
    </div>
  );
};

const GoogleMapInner: React.FC<
  RentalMapProps & {
    onFallback: () => void;
    selectedId: string | null;
    onSelectMarker: (id: string | null) => void;
  }
> = ({
  properties,
  destination,
  onSelectProperty,
  heightClass = 'h-[400px]',
  onFallback,
  selectedId,
  onSelectMarker,
}) => {
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onFallback();
    }
  }, [status, onFallback]);

  const nearestId = useMemo(() => {
    if (properties.length === 0) return null;
    return [...properties].sort(
      (a, b) =>
        calculateDistanceKm(destination.lat, destination.lng, a.lat, a.lng) -
        calculateDistanceKm(destination.lat, destination.lng, b.lat, b.lng)
    )[0].id;
  }, [properties, destination.lat, destination.lng]);

  const propCoordsKey = properties.map((p) => `${p.id}:${p.lat}:${p.lng}`).join('|');

  return (
    <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: destination.lat, lng: destination.lng }}
        defaultZoom={12}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MapViewportSync
          destLat={destination.lat}
          destLng={destination.lng}
          propCoordsKey={propCoordsKey}
          properties={properties}
        />

        {/* Selected Destination Pin */}
        <AdvancedMarker
          position={{ lat: destination.lat, lng: destination.lng }}
          title={destination.name}
        >
          <Pin background="#0284C7" borderColor="#0F1E36" glyphColor="#FFFFFF" scale={1.2} />
        </AdvancedMarker>

        {/* Property Markers */}
        {properties.map((p) => {
          const dist = calculateDistanceKm(destination.lat, destination.lng, p.lat, p.lng);
          return (
            <PropertyMarkerWithInfo
              key={p.id}
              property={p}
              distanceKm={dist}
              isNearest={p.id === nearestId}
              isSelected={selectedId === p.id}
              onSelect={() => onSelectMarker(selectedId === p.id ? null : p.id)}
              onOpenDetails={() => onSelectProperty(p.id)}
            />
          );
        })}
      </GoogleMap>
    </div>
  );
};

export const RentalMap: React.FC<RentalMapProps> = (props) => {
  const [useFallback, setUseFallback] = useState(!MAPS_API_KEY);
  const [focusedId, setFocusedId] = useState<string | null>(props.properties[0]?.id || null);

  useEffect(() => {
    const handleQuota = () => setUseFallback(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const nearbySorted = useMemo(
    () =>
      [...props.properties]
        .map((p) => ({
          property: p,
          distanceKm: calculateDistanceKm(
            props.destination.lat,
            props.destination.lng,
            p.lat,
            p.lng
          ),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm),
    [props.properties, props.destination.lat, props.destination.lng]
  );

  useEffect(() => {
    if (nearbySorted.length > 0 && !nearbySorted.some((x) => x.property.id === focusedId)) {
      setFocusedId(nearbySorted[0].property.id);
    }
  }, [nearbySorted, focusedId]);

  const within5Km = nearbySorted.filter((x) => x.distanceKm <= 5);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
        <div className="flex items-center gap-2">
          <span
            className={`font-semibold ${
              useFallback || !MAPS_API_KEY ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {useFallback || !MAPS_API_KEY
              ? 'Demo Coordinate Map Fallback'
              : 'Google Maps API Active'}
          </span>
          <span>·</span>
          <span className="tabular-nums">
            <strong className="text-[#0F1E36]">{within5Km.length}</strong> nearby within 5 km of{' '}
            {props.destination.shortName}
          </span>
        </div>
        {nearbySorted.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            <span className="text-slate-500 shrink-0">Nearest:</span>
            {nearbySorted.slice(0, 3).map(({ property, distanceKm }) => {
              const active = focusedId === property.id;
              return (
                <button
                  key={property.id}
                  type="button"
                  onClick={() => setFocusedId(property.id)}
                  className={`px-2 py-0.5 rounded font-medium whitespace-nowrap cursor-pointer tabular-nums transition-colors ${
                    active
                      ? 'bg-[#0F1E36] text-white'
                      : 'bg-slate-100 hover:bg-sky-100 text-[#0F1E36]'
                  }`}
                >
                  {property.locality} ({distanceKm} km)
                </button>
              );
            })}
          </div>
        )}
      </div>

      {useFallback || !MAPS_API_KEY ? (
        <InteractiveFallbackMap
          {...props}
          activeId={focusedId}
          onFocusId={(id) => setFocusedId(id)}
        />
      ) : (
        <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="IN">
          <GoogleMapInner
            {...props}
            selectedId={focusedId}
            onSelectMarker={(id) => setFocusedId(id)}
            onFallback={() => setUseFallback(true)}
          />
        </APIProvider>
      )}
    </div>
  );
};
