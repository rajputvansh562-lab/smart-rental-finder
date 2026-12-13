import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  GitCompareArrows,
  Heart,
  LogOut,
  Search,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { PropertyCard } from '../components/PropertyCard';
import { useApp } from '../context/AppContext';
import { DESTINATION_HUBS, SUPPORTED_CITIES } from '../data/mockProperties';
import { calculateDistanceKm, findMatchingDestination, formatINR } from '../utils/distance';

export const ProfilePage: React.FC = () => {
  const {
    user,
    updateUserProfile,
    logout,
    navigate,
    properties,
    favorites,
    recentlyViewed,
    compareIds,
    searchHistory,
    clearSearchHistory,
    selectedDestination,
    setSelectedDestination,
    setFilters,
    visitRequests,
    roommateConnections,
    showToast,
  } = useApp();

  const [name, setName] = useState(user?.name || '');
  const [city, setCity] = useState(user?.preferredCity || 'Bhopal');
  const [org, setOrg] = useState(user?.collegeOrCompany || 'MANIT Bhopal');
  const [budget, setBudget] = useState(user?.monthlyBudget || 9500);
  const [phone, setPhone] = useState(user?.phone || '');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setCity(user.preferredCity || 'Bhopal');
      setOrg(user.collegeOrCompany || 'MANIT Bhopal');
      setBudget(user.monthlyBudget || 9500);
      setPhone(user.phone || '');
    }
  }, [user?.id, user?.name, user?.preferredCity, user?.collegeOrCompany, user?.monthlyBudget, user?.phone]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <User className="w-10 h-10 text-sky-700 mx-auto" />
          <h1 className="mt-3 text-2xl font-bold text-[#0F1E36]">Sign in to view your dashboard</h1>
          <p className="mt-2 text-sm text-slate-600">
            Access your saved favorite stays, recently explored listings, search history, and AI
            match preferences.
          </p>
          <button
            type="button"
            onClick={() => navigate('auth')}
            className="mt-5 px-5 py-2.5 bg-[#0F1E36] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            Go to Login / Sign Up
          </button>
        </div>
      </div>
    );
  }

  const favoriteProps = properties.filter((p) => favorites.includes(p.id));
  const recentProps = recentlyViewed
    .map((id) => properties.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast('Please enter a valid display name (at least 2 characters).', 'error');
      return;
    }
    updateUserProfile({
      name: name.trim(),
      preferredCity: city,
      collegeOrCompany: org.trim() || city,
      monthlyBudget: budget,
      phone: phone.trim(),
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-700">
            {user.role === 'owner'
              ? 'Property Owner Account'
              : user.role === 'admin'
                ? 'Admin / Moderator Account'
                : 'Student / Tenant Account'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0F1E36]">{user.name}</h1>
          <p className="text-sm text-slate-600">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('recommendations')}
            className="px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-300" />
            <span>AI Recommendations</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('compare')}
            className="px-4 py-2 text-xs font-semibold bg-sky-50 text-[#0F1E36] border border-sky-200 rounded-lg hover:bg-sky-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>Compare ({compareIds.length}/3)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('home');
            }}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Preferences + Search History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSavePrefs}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-[#0F1E36]">Profile & Rental Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone (Sample)
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preferred City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                College / Workplace
              </label>
              <input
                type="text"
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Budget Ceiling: {formatINR(budget)}
              </label>
              <input
                type="range"
                min={4000}
                max={20000}
                step={500}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full accent-[#0F1E36] cursor-pointer"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] cursor-pointer"
          >
            Update Preferences
          </button>
        </form>

        {/* Search History */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#0F1E36] flex items-center gap-2">
              <Search className="w-4 h-4 text-sky-700" />
              <span>Search History</span>
            </h2>
            {searchHistory.length > 0 && (
              <button
                type="button"
                onClick={clearSearchHistory}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          {searchHistory.length === 0 ? (
            <p className="text-sm text-slate-500">
              Your recent city and college searches will appear here for quick replay.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {searchHistory.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const matched = findMatchingDestination(h.destination, DESTINATION_HUBS);
                      if (matched) setSelectedDestination(matched);
                      setFilters((prev) => ({
                        ...prev,
                        city: h.city,
                        maxBudget: h.maxBudget,
                      }));
                      navigate('explore');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-100 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#0F1E36]">{h.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Destination: {h.destination}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Scheduled Visits + Roommate Connections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-[#0F1E36] flex items-center gap-2 mb-4">
            <Calendar className="w-5 h-5 text-sky-700" />
            <span>My Scheduled Property Visits ({visitRequests.length})</span>
          </h2>
          {visitRequests.length === 0 ? (
            <p className="text-sm text-slate-500">
              No visits scheduled yet. Open any property listing to pick a date and time slot.
            </p>
          ) : (
            <div className="space-y-3">
              {visitRequests.slice(0, 6).map((v) => (
                <div
                  key={v.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate('property', v.propertyId)}
                      className="text-sm font-bold text-[#0F1E36] hover:text-sky-700 cursor-pointer text-left"
                    >
                      {v.propertyName}
                    </button>
                    <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      {v.visitDate} · {v.timeSlot}
                    </p>
                    {v.notes && <p className="text-xs text-slate-500 mt-1">{v.notes}</p>}
                  </div>
                  <span
                    className={`text-xs font-bold capitalize shrink-0 ${
                      v.status === 'approved'
                        ? 'text-emerald-700'
                        : v.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {v.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-lg font-bold text-[#0F1E36] flex items-center gap-2">
              <Users className="w-5 h-5 text-sky-700" />
              <span>Roommate Safe Intro Requests ({roommateConnections.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('roommates')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Find Roommates
            </button>
          </div>
          {roommateConnections.length === 0 ? (
            <p className="text-sm text-slate-500">
              No roommate intro requests sent yet. Browse compatible roommate profiles to connect safely.
            </p>
          ) : (
            <div className="space-y-3">
              {roommateConnections.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0F1E36]">To: {c.targetName}</span>
                    <span className="font-semibold text-emerald-700">{c.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{c.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Saved Favorites */}
      <section>
        <h2 className="text-xl font-bold text-[#0F1E36] flex items-center gap-2 mb-4">
          <Heart className="w-5 h-5 text-rose-600" />
          <span>Saved Favorite Properties ({favoriteProps.length})</span>
        </h2>
        {favoriteProps.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="text-sm text-slate-600">
              You haven’t saved any properties yet. Click the heart icon on any listing to save it
              here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {favoriteProps.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                distanceKm={calculateDistanceKm(
                  selectedDestination.lat,
                  selectedDestination.lng,
                  prop.lat,
                  prop.lng
                )}
                destinationLabel={selectedDestination.shortName}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Viewed */}
      {recentProps.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-[#0F1E36] flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-sky-700" />
            <span>Recently Explored Properties</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentProps.slice(0, 3).map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                distanceKm={calculateDistanceKm(
                  selectedDestination.lat,
                  selectedDestination.lng,
                  prop.lat,
                  prop.lng
                )}
                destinationLabel={selectedDestination.shortName}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
