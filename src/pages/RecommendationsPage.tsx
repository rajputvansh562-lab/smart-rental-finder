import React, { useState } from 'react';
import {
  Check,
  Crosshair,
  GitCompareArrows,
  Heart,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PropertyImage } from '../components/PropertyImage';
import { useApp } from '../context/AppContext';
import { authFetch } from '../lib/firebase';
import {
  ALL_FACILITIES,
  DESTINATION_HUBS,
  SUPPORTED_CITIES,
} from '../data/mockProperties';
import {
  Facility,
  PropertyType,
  RecommendationPreferences,
  RecommendationResponse,
  RoomType,
} from '../types/rental';
import { calculateDistanceKm, findMatchingDestination, formatINR } from '../utils/distance';

export const RecommendationsPage: React.FC = () => {
  const {
    properties,
    selectedDestination,
    user,
    navigate,
    favorites,
    toggleFavorite,
    compareIds,
    toggleCompare,
    showToast,
  } = useApp();

  const [prefs, setPrefs] = useState<RecommendationPreferences>({
    city: user?.preferredCity || 'Bhopal',
    locality: '',
    maxBudget: user?.monthlyBudget || 9500,
    maxDistanceKm: 5,
    propertyType: 'Any',
    roomType: 'Any',
    requiredFacilities: ['Wi-Fi', 'Food Included', 'Security'],
    foodPreference: 'Food Included',
    genderPreference: 'Any',
    destinationName: user?.collegeOrCompany || selectedDestination.shortName,
    destinationLat: selectedDestination.lat,
    destinationLng: selectedDestination.lng,
  });

  const [usingCustomGps, setUsingCustomGps] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RecommendationResponse | null>(null);

  const toggleFacility = (fac: Facility) => {
    setPrefs((prev) => ({
      ...prev,
      requiredFacilities: prev.requiredFacilities.includes(fac)
        ? prev.requiredFacilities.filter((f) => f !== fac)
        : [...prev.requiredFacilities, fac],
    }));
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation is unavailable. Pick a college or hub below.', 'info');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setUsingCustomGps(true);
        setPrefs((prev) => ({
          ...prev,
          city: 'All',
          destinationName: `My Current Location (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`,
          destinationLat: latitude,
          destinationLng: longitude,
        }));
        setLocatingGps(false);
        showToast('Current GPS coordinates locked for distance ranking.', 'success');
      },
      () => {
        setLocatingGps(false);
        showToast('Location permission denied. Select a campus or IT hub instead.', 'error');
      },
      { timeout: 8000 }
    );
  };

  const handleDestinationInputChange = (val: string) => {
    setUsingCustomGps(false);
    const matched = findMatchingDestination(val, DESTINATION_HUBS, properties);
    setPrefs((prev) => ({
      ...prev,
      destinationName: val,
      ...(matched
        ? {
            city: prev.city === 'All' ? 'All' : matched.city,
            destinationLat: matched.lat,
            destinationLng: matched.lng,
          }
        : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    let destLat = prefs.destinationLat ?? selectedDestination.lat;
    let destLng = prefs.destinationLng ?? selectedDestination.lng;
    let destLabel = prefs.destinationName || selectedDestination.shortName;
    let effectiveCity = prefs.city;

    if (!usingCustomGps) {
      const matchedHub =
        findMatchingDestination(prefs.destinationName, DESTINATION_HUBS, properties) ||
        (prefs.city !== 'All' ? DESTINATION_HUBS.find((h) => h.city === prefs.city) : undefined) ||
        selectedDestination;

      destLat = matchedHub.lat;
      destLng = matchedHub.lng;
      destLabel = matchedHub.shortName;
      if (effectiveCity !== 'All' && matchedHub.city && matchedHub.city !== effectiveCity) {
        effectiveCity = matchedHub.city;
        setPrefs((prev) => ({ ...prev, city: matchedHub.city }));
      }
    }

    const payloadPrefs: RecommendationPreferences = {
      ...prefs,
      city: effectiveCity,
      destinationName: destLabel,
      destinationLat: destLat,
      destinationLng: destLng,
    };

    const enrichedProps = properties.map((p) => ({
      ...p,
      computedDistanceKm: calculateDistanceKm(destLat, destLng, p.lat, p.lng),
    }));

    try {
      const res = await authFetch('/api/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({
          preferences: payloadPrefs,
          properties: enrichedProps,
        }),
      });
      if (!res.ok) {
        throw new Error('Recommendation request failed');
      }
      const data = (await res.json()) as RecommendationResponse;
      setResult(data);
      if (data.recommendations.length === 0) {
        showToast('No strict matches found. Try increasing budget or distance.', 'info');
      } else {
        showToast(
          `Generated ${data.recommendations.length} personalized recommendations.`,
          'success'
        );
      }
    } catch {
      showToast('Unable to reach recommendation service. Please retry.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="max-w-3xl mb-8 animate-fade-up">
        <p className="text-xs font-semibold text-sky-700 tracking-wide">
          AI Smart Recommendations
        </p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold text-[#0F1E36] tracking-tight [text-wrap:balance]">
          Personalized Rental Matches Powered by Gemini
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600">
          Evaluates every stay transparently across monthly budget, lat/lng commute distance,
          locality fit, room-sharing type, and must-have facilities—with clear explanations for
          every pick.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Preference Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F1E36] pb-3 border-b border-slate-100">
            Your Stay Requirements
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred City
              </label>
              <select
                value={prefs.city}
                onChange={(e) => {
                  const nextCity = e.target.value;
                  setUsingCustomGps(false);
                  const cityHub = DESTINATION_HUBS.find((h) => h.city === nextCity);
                  setPrefs((prev) => ({
                    ...prev,
                    city: nextCity,
                    destinationName: cityHub ? cityHub.shortName : prev.destinationName,
                    destinationLat: cityHub ? cityHub.lat : prev.destinationLat,
                    destinationLng: cityHub ? cityHub.lng : prev.destinationLng,
                  }));
                }}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All Cities</option>
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Locality (Optional)
              </label>
              <input
                type="text"
                value={prefs.locality}
                onChange={(e) => setPrefs((prev) => ({ ...prev, locality: e.target.value }))}
                placeholder="e.g. MP Nagar, Kothrud"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                College / Workplace Destination
              </label>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locatingGps}
                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Crosshair className="w-3 h-3" />
                <span>{locatingGps ? 'Locating...' : 'Use GPS Location'}</span>
              </button>
            </div>
            <input
              type="text"
              list="ai-hubs"
              value={prefs.destinationName}
              onChange={(e) => handleDestinationInputChange(e.target.value)}
              placeholder="e.g. MANIT Bhopal, Hinjewadi IT Park"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="ai-hubs">
              {DESTINATION_HUBS.map((h) => (
                <option key={h.id} value={h.shortName} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">Monthly Budget</label>
                <span className="text-xs font-mono font-bold text-[#0F1E36] tabular-nums">
                  {formatINR(prefs.maxBudget)}
                </span>
              </div>
              <input
                type="range"
                min={2500}
                max={20000}
                step={250}
                value={prefs.maxBudget}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, maxBudget: Number(e.target.value) }))
                }
                className="w-full accent-[#0F1E36] cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Max Acceptable Distance
              </label>
              <select
                value={prefs.maxDistanceKm}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, maxDistanceKm: Number(e.target.value) }))
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value={1}>Within 1 km</option>
                <option value={2}>Within 2 km</option>
                <option value={3}>Within 3 km</option>
                <option value={5}>Within 5 km</option>
                <option value={10}>Within 10 km</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Property Type
              </label>
              <select
                value={prefs.propertyType}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    propertyType: e.target.value as 'Any' | PropertyType,
                  }))
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Any">Any Type</option>
                <option value="PG">PG</option>
                <option value="Hostel">Hostel</option>
                <option value="Rental Room">Rental Room</option>
                <option value="Apartment">Apartment</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Room Sharing
              </label>
              <select
                value={prefs.roomType}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    roomType: e.target.value as 'Any' | RoomType,
                  }))
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Any">Any Sharing</option>
                <option value="Single Sharing">Single Sharing</option>
                <option value="Double Sharing">Double Sharing</option>
                <option value="Triple Sharing">Triple Sharing</option>
                <option value="Private Room">Private Room</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Food Preference
              </label>
              <select
                value={prefs.foodPreference}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    foodPreference: e.target.value as RecommendationPreferences['foodPreference'],
                  }))
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Any">No Preference</option>
                <option value="Food Included">Food / Mess Included</option>
                <option value="Self-Cooking / Optional">Self-Cooking / Optional</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Gender Preference
              </label>
              <select
                value={prefs.genderPreference}
                onChange={(e) =>
                  setPrefs((prev) => ({
                    ...prev,
                    genderPreference: e.target.value as RecommendationPreferences['genderPreference'],
                  }))
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Any">Any / Co-Living</option>
                <option value="Female">Girls / Women Accommodation</option>
                <option value="Male">Boys / Men Accommodation</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Required Facilities
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_FACILITIES.map((fac) => {
                const selected = prefs.requiredFacilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0F1E36] text-white border-[#0F1E36]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{fac}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-5 bg-[#0F1E36] hover:bg-[#162b4d] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-sky-300" />
            <span>{loading ? 'Analyzing Properties...' : 'Generate Smart Recommendations'}</span>
          </button>
        </form>

        {/* Results Column */}
        <div className="lg:col-span-7 space-y-5">
          {loading && (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse flex gap-4"
                >
                  <div className="w-36 h-28 bg-slate-200 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 bg-slate-200 rounded w-1/3" />
                    <div className="h-5 bg-slate-200 rounded w-2/3" />
                    <div className="h-4 bg-slate-100 rounded w-full" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && !result && (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <Sparkles className="w-10 h-10 text-sky-600 mx-auto" />
              <h3 className="mt-4 text-lg font-bold text-[#0F1E36]">
                Ready to rank your best stays
              </h3>
              <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                Adjust your city, commute destination, budget, room type, and must-have amenities on
                the left, then click <strong>Generate Smart Recommendations</strong>.
              </p>
            </div>
          )}

          {!loading && result && (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#0F1E36]">
                    Recommended Matches ({result.recommendations.length})
                  </h2>
                  <span className="text-xs font-semibold text-sky-700">
                    {result.source === 'gemini'
                      ? 'Powered by Gemini AI'
                      : 'Weighted Scoring Engine'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{result.summary}</p>
              </div>

              {result.recommendations.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                  <p className="text-base font-bold text-[#0F1E36]">No exact matches found</p>
                  <p className="mt-1.5 text-sm text-slate-600">
                    No available properties satisfied all constraints. Try increasing your budget
                    ceiling or choosing “All Cities”.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {result.recommendations.map((rec, idx) => {
                    const prop = properties.find((p) => p.id === rec.propertyId);
                    if (!prop) return null;
                    const isFav = favorites.includes(prop.id);
                    const isComp = compareIds.includes(prop.id);

                    const metrics = rec.breakdown
                      ? [
                          { label: 'Budget', score: rec.breakdown.budgetScore, max: 28 },
                          { label: 'Distance', score: rec.breakdown.distanceScore, max: 25 },
                          { label: 'Facilities', score: rec.breakdown.facilityScore, max: 22 },
                          { label: 'Room Type', score: rec.breakdown.typeScore, max: 15 },
                          { label: 'Location & Food', score: rec.breakdown.preferenceScore, max: 10 },
                        ]
                      : [];

                    return (
                      <article
                        key={rec.propertyId}
                        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-5 hover:shadow-lg hover:border-sky-200 transition-all duration-200 animate-fade-up"
                      >
                        <div className="sm:w-48 aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 shrink-0 relative">
                          <PropertyImage
                            src={prop.images[0]}
                            alt={prop.name}
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#0F1E36]/90 text-white text-[10px] font-bold">
                              #1 Top Pick
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-sky-700 tabular-nums">
                                {rec.matchPercentage}% Match
                              </span>
                              {prop.verificationStatus === 'verified' && prop.ownerVerified && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Verified
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-base font-extrabold text-[#0F1E36] tabular-nums">
                              {formatINR(prop.monthlyRent)}/mo
                            </span>
                          </div>

                          <h3 className="mt-1 text-lg font-bold text-[#0F1E36] truncate">
                            {prop.name}
                          </h3>

                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-sky-700" />
                              {prop.locality}, {prop.city}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Navigation className="w-3.5 h-3.5 text-[#0F1E36]" />
                              ~{rec.distanceKm} km away
                            </span>
                            <span className="text-slate-500">
                              {prop.propertyType} · {prop.roomTypes.join(' / ')}
                            </span>
                          </div>

                          {/* Clear AI Explanation */}
                          <div className="mt-3 p-3 rounded-xl bg-sky-50/70 border border-sky-100">
                            <p className="text-[11px] font-bold text-sky-900 uppercase tracking-wide mb-1">
                              Why this matches your requirements
                            </p>
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                              {rec.reason}
                            </p>
                            {rec.highlights && rec.highlights.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[#0F1E36]">
                                {rec.highlights.map((hl, i) => (
                                  <span key={i} className="inline-flex items-center gap-1">
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>{hl}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 5-Pillar Score Breakdown */}
                          {metrics.length > 0 && (
                            <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
                              {metrics.map((m) => {
                                const pct = Math.min(100, Math.round((m.score / m.max) * 100));
                                return (
                                  <div key={m.label} className="bg-slate-50 rounded-lg px-2 py-1.5 border border-slate-100">
                                    <div className="flex items-center justify-between text-[10px] text-slate-600">
                                      <span className="truncate">{m.label}</span>
                                      <span className="font-mono font-bold text-[#0F1E36] tabular-nums">
                                        {pct}%
                                      </span>
                                    </div>
                                    <div className="mt-1 h-1 bg-slate-200 rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-sky-600 rounded-full"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <p className="mt-2.5 text-xs text-slate-500">
                            <strong>Facilities:</strong> {prop.facilities.slice(0, 6).join(' · ')}
                          </p>

                          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate('property', prop.id)}
                              className="px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] cursor-pointer"
                            >
                              View Details
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare(prop.id)}
                              className={`px-3 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 cursor-pointer ${
                                isComp
                                  ? 'bg-sky-50 border-sky-400 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <GitCompareArrows className="w-3.5 h-3.5" />
                              <span>{isComp ? 'Comparing' : 'Compare'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavorite(prop.id)}
                              className={`px-3 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 cursor-pointer ${
                                isFav
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-600' : ''}`} />
                              <span>{isFav ? 'Saved' : 'Save'}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
