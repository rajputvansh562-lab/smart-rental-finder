import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  GitCompareArrows,
  Heart,
  MapPin,
  Navigation,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { Property } from '../types/rental';
import { computeLocalityPriceInsight, formatINR } from '../utils/distance';
import { PropertyImage } from './PropertyImage';

interface PropertyCardProps {
  property: Property;
  distanceKm: number;
  destinationLabel?: string;
  rankIndex?: number;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  distanceKm,
  destinationLabel,
  rankIndex,
}) => {
  const { navigate, favorites, toggleFavorite, compareIds, toggleCompare, properties, language } =
    useApp();
  const t = getT(language);

  const isFav = favorites.includes(property.id);
  const isCompared = compareIds.includes(property.id);
  const isOfficiallyVerified =
    property.verificationStatus === 'verified' && property.ownerVerified;
  const priceInsight = computeLocalityPriceInsight(property, properties);

  return (
    <article className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-sky-200">
      {/* Property Photograph */}
      <div
        onClick={() => navigate('property', property.id)}
        className="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer"
      >
        <PropertyImage
          src={property.images[0]}
          alt={`${property.name} in ${property.locality}, ${property.city}`}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent pointer-events-none" />

        {/* Top-left rank / distance highlight when sorted nearest */}
        {typeof rankIndex === 'number' && rankIndex === 0 && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-sky-600/95 backdrop-blur-xs text-white text-[11px] font-bold shadow-sm tabular-nums">
            Nearest · {distanceKm} km
          </div>
        )}

        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between text-white">
          <div>
            <p className="text-xl font-extrabold tracking-tight tabular-nums leading-none">
              {formatINR(property.monthlyRent)}
              <span className="text-xs font-medium text-slate-200 ml-0.5">{t.card.perMonth}</span>
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs font-bold bg-slate-950/75 backdrop-blur-xs px-2.5 py-1 rounded-lg border border-white/10 tabular-nums">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>{property.rating.toFixed(1)}</span>
          </div>
        </div>

        {/* Save Favorite icon button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(property.id);
          }}
          aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
          className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer ${
            isFav
              ? 'bg-rose-600 text-white shadow-md scale-105'
              : 'bg-white/95 text-slate-700 hover:bg-white hover:scale-105 shadow-xs'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-white' : ''}`} />
        </button>
      </div>

      {/* Card Body — Clean hierarchy & balanced spacing */}
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate font-medium">
            {property.propertyType} · {property.genderAllowed}
          </span>
          <span
            className={`shrink-0 font-semibold ${
              property.availability === 'Available'
                ? 'text-emerald-700'
                : property.availability === 'Limited Rooms'
                  ? 'text-amber-700'
                  : 'text-rose-700'
            }`}
          >
            {property.availability}
          </span>
        </div>

        <h3
          onClick={() => navigate('property', property.id)}
          className="mt-1.5 text-lg font-bold text-[#0F1E36] leading-snug line-clamp-1 group-hover:text-sky-700 transition-colors cursor-pointer"
        >
          {property.name}
        </h3>

        {/* Verification status indicator (never shows unverified as verified) */}
        <div className="mt-1 flex items-center gap-2 text-xs">
          {isOfficiallyVerified ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t.card.verified}</span>
            </span>
          ) : property.verificationStatus === 'rejected' ? (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t.card.rejectedVerification}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-amber-700">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{t.card.pendingVerification}</span>
            </span>
          )}
          {property.duplicateSuspected && (
            <span className="text-[11px] font-semibold text-rose-600">· Duplicate Check</span>
          )}
        </div>

        <p className="mt-2 text-xs text-slate-600 flex items-center gap-1.5 line-clamp-1">
          <MapPin className="w-3.5 h-3.5 text-sky-700 shrink-0" />
          <span>
            {property.locality}, {property.city}
          </span>
        </p>

        <p className="mt-1.5 text-xs text-slate-700 flex items-center gap-1.5 tabular-nums">
          <Navigation className="w-3.5 h-3.5 text-[#0F1E36] shrink-0" />
          <span>
            <strong className="text-[#0F1E36]">{distanceKm} km</strong> from{' '}
            {destinationLabel || property.nearbyHub}
          </span>
        </p>

        {/* Compact Smart Price Insight */}
        <p className="mt-1.5 text-[11px] flex items-center gap-1.5 tabular-nums">
          {priceInsight.status === 'below' ? (
            <>
              <TrendingDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="font-semibold text-emerald-700">
                {Math.abs(priceInsight.diffPercent)}% below local sample avg (
                {formatINR(priceInsight.avgRent)})
              </span>
            </>
          ) : priceInsight.status === 'above' ? (
            <>
              <TrendingUp className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="font-medium text-amber-700">
                {priceInsight.diffPercent}% above local sample avg (
                {formatINR(priceInsight.avgRent)})
              </span>
            </>
          ) : (
            <span className="text-slate-500">
              Near local sample avg ({formatINR(priceInsight.avgRent)})
            </span>
          )}
        </p>

        <div className="mt-3.5 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
          <p className="line-clamp-1">
            <span className="font-semibold text-slate-800">Rooms:</span>{' '}
            {property.roomTypes.join(' · ')}
          </p>
          <p className="line-clamp-1">
            <span className="font-semibold text-slate-800">Amenities:</span>{' '}
            {property.facilities.slice(0, 4).join(' · ')}
            {property.facilities.length > 4 ? ` +${property.facilities.length - 4} more` : ''}
          </p>
        </div>

        {/* Actions */}
        <div className="mt-auto pt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('property', property.id)}
            className="flex-1 py-2.5 px-3 text-xs font-semibold text-white bg-[#0F1E36] rounded-xl hover:bg-[#162b4d] transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>{t.card.viewDetails}</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(property.id)}
            className={`py-2.5 px-3 text-xs font-semibold rounded-xl border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              isCompared
                ? 'bg-sky-50 border-sky-600 text-sky-900'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>{isCompared ? t.card.comparing : t.card.compare}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
