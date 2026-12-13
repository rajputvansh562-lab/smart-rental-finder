import React from 'react';
import {
  Calculator,
  Check,
  Clock,
  GitCompareArrows,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { PropertyImage } from '../components/PropertyImage';
import { useApp } from '../context/AppContext';
import { DESTINATION_HUBS } from '../data/mockProperties';
import { calculateDistanceKm, formatINR } from '../utils/distance';

export const ComparePage: React.FC = () => {
  const {
    properties,
    compareIds,
    toggleCompare,
    removeFromCompare,
    clearCompare,
    selectedDestination,
    setSelectedDestination,
    setDestinationQuery,
    navigate,
  } = useApp();

  const compared = compareIds
    .map((id) => properties.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const availableToAdd = properties.filter((p) => !compareIds.includes(p.id));

  const minRent =
    compared.length > 0 ? Math.min(...compared.map((p) => p.monthlyRent)) : null;

  const distances = compared.map((p) =>
    calculateDistanceKm(selectedDestination.lat, selectedDestination.lng, p.lat, p.lng)
  );
  const minDist = distances.length > 0 ? Math.min(...distances) : null;

  const amenityRows: { label: string; facility: string }[] = [
    { label: 'Wi-Fi', facility: 'Wi-Fi' },
    { label: 'AC', facility: 'AC' },
    { label: 'Laundry', facility: 'Laundry' },
    { label: '24/7 Security', facility: 'Security' },
    { label: 'Parking', facility: 'Parking' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-[#0F1E36] tracking-tight">
            Compare Rental Properties
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare up to 3 stays side by side. Distances measured from{' '}
            <strong>{selectedDestination.shortName}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedDestination.id}
            onChange={(e) => {
              const nextHub = DESTINATION_HUBS.find((h) => h.id === e.target.value);
              if (nextHub) {
                setSelectedDestination(nextHub);
                setDestinationQuery(nextHub.shortName);
              }
            }}
            aria-label="Measure distance from destination"
            className="h-9 px-3 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#0F1E36]"
          >
            {DESTINATION_HUBS.map((h) => (
              <option key={h.id} value={h.id}>
                Distance from: {h.shortName}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => navigate('calculator')}
            className="h-9 px-3.5 text-xs font-semibold text-[#0F1E36] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 text-sky-700" />
            <span>Cost Calculator</span>
          </button>

          {compared.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="h-9 px-3.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Comparison</span>
            </button>
          )}
        </div>
      </div>

      {/* Add Property Quick Picker if < 3 */}
      {compared.length < 3 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-700">
            Select up to {3 - compared.length} more{' '}
            {3 - compared.length === 1 ? 'property' : 'properties'} to compare:
          </p>
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) {
                toggleCompare(e.target.value);
              }
            }}
            className="h-9 px-3 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="" disabled>
              + Add a property to compare...
            </option>
            {availableToAdd.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.city} · {formatINR(p.monthlyRent)}/mo)
              </option>
            ))}
          </select>
        </div>
      )}

      {compared.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <GitCompareArrows className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="mt-4 text-lg font-bold text-[#0F1E36]">
            No properties selected for comparison
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Add up to 3 PGs, hostels, or rooms from Explore or the dropdown above to compare rent,
            distance, and facilities side by side.
          </p>
          <button
            type="button"
            onClick={() => navigate('explore')}
            className="mt-5 px-5 py-2.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Explore Properties</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="p-5 w-48 text-xs font-bold text-slate-500 align-top">
                  Property Overview
                </th>
                {compared.map((prop) => (
                  <th key={prop.id} className="p-5 align-top border-l border-slate-100">
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 mb-3">
                      <PropertyImage
                        src={prop.images[0]}
                        alt={prop.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <h3 className="text-base font-bold text-[#0F1E36] leading-snug">
                      {prop.name}
                    </h3>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('property', prop.id)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] cursor-pointer"
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCompare(prop.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              <tr>
                <td className="p-4 font-semibold text-slate-700">Monthly Rent</td>
                {compared.map((prop) => {
                  const isCheapest = minRent !== null && prop.monthlyRent === minRent;
                  return (
                    <td
                      key={prop.id}
                      className={`p-4 border-l border-slate-100 tabular-nums ${
                        isCheapest ? 'bg-emerald-50/70' : ''
                      }`}
                    >
                      <span className="text-base font-bold text-[#0F1E36]">
                        {formatINR(prop.monthlyRent)}/mo
                      </span>
                      {isCheapest && (
                        <span className="block text-xs font-semibold text-emerald-700 mt-0.5">
                          Lowest Rent
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">Location</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100 text-slate-700">
                    {prop.locality}, {prop.city}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">
                  Distance ({selectedDestination.shortName})
                </td>
                {compared.map((prop, idx) => {
                  const dist = distances[idx];
                  const isClosest = minDist !== null && dist === minDist;
                  return (
                    <td
                      key={prop.id}
                      className={`p-4 border-l border-slate-100 tabular-nums ${
                        isClosest ? 'bg-sky-50/80' : ''
                      }`}
                    >
                      <span className="font-semibold text-[#0F1E36]">~{dist} km</span>
                      {isClosest && (
                        <span className="block text-xs font-semibold text-sky-700 mt-0.5">
                          Closest to Destination
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">Room Types</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100 text-slate-700">
                    {prop.roomTypes.join(', ')}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">Food Availability</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100">
                    {prop.foodIncluded ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                        <Check className="w-4 h-4" />
                        Food Included
                      </span>
                    ) : (
                      <span className="text-slate-500">Self-Cooking / Optional</span>
                    )}
                  </td>
                ))}
              </tr>

              {amenityRows.map((row) => (
                <tr key={row.label}>
                  <td className="p-4 font-semibold text-slate-700">{row.label}</td>
                  {compared.map((prop) => {
                    const has = prop.facilities.some((f) => f === row.facility);
                    return (
                      <td key={prop.id} className="p-4 border-l border-slate-100">
                        {has ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                            <Check className="w-4 h-4" />
                            Included
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <Minus className="w-4 h-4" />
                            Not Listed
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              <tr>
                <td className="p-4 font-semibold text-slate-700">Resident Rating</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100 tabular-nums">
                    <span className="inline-flex items-center gap-1 font-bold text-[#0F1E36]">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                      {prop.rating.toFixed(1)} ({prop.reviewCount})
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">Verification Status</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100">
                    {prop.verificationStatus === 'verified' && prop.ownerVerified ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <ShieldCheck className="w-4 h-4" />
                        Verified Property & Owner
                      </span>
                    ) : prop.verificationStatus === 'rejected' ? (
                      <span className="inline-flex items-center gap-1.5 text-rose-700 font-semibold">
                        <Minus className="w-4 h-4" />
                        Unverified / Declined
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                        <Clock className="w-4 h-4" />
                        Pending Verification
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-slate-700">Availability</td>
                {compared.map((prop) => (
                  <td key={prop.id} className="p-4 border-l border-slate-100">
                    <span
                      className={`font-semibold ${
                        prop.availability === 'Available'
                          ? 'text-emerald-700'
                          : prop.availability === 'Limited Rooms'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {prop.availability} ({prop.availableBeds} beds)
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
