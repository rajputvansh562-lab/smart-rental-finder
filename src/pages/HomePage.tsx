import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { ExpenseCalculator } from '../components/ExpenseCalculator';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyImage } from '../components/PropertyImage';
import { VoiceSearchButton } from '../components/VoiceSearchButton';
import { useApp } from '../context/AppContext';
import {
  DESTINATION_HUBS,
  IMG_HERO,
  SUPPORTED_CITIES,
} from '../data/mockProperties';
import { getT } from '../i18n/translations';
import { PropertyType } from '../types/rental';
import {
  calculateDistanceKm,
  findMatchingDestination,
  formatINR,
  parseSearchTranscript,
} from '../utils/distance';

export const HomePage: React.FC = () => {
  const {
    properties,
    navigate,
    setFilters,
    resetFilters,
    selectedDestination,
    setSelectedDestination,
    setDestinationQuery,
    addSearchHistory,
    language,
  } = useApp();
  const t = getT(language);

  const [cityInput, setCityInput] = useState<string>('All');
  const [collegeInput, setCollegeInput] = useState<string>('MANIT Bhopal');
  const [maxBudgetInput, setMaxBudgetInput] = useState<number>(12000);
  const [propertyTypeInput, setPropertyTypeInput] = useState<'All' | PropertyType>('All');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedHub = findMatchingDestination(collegeInput, DESTINATION_HUBS, properties);
    if (matchedHub) {
      setSelectedDestination(matchedHub);
      setDestinationQuery(matchedHub.shortName);
    } else if (collegeInput.trim()) {
      setDestinationQuery(collegeInput.trim());
    }

    const effectiveCity =
      cityInput !== 'All'
        ? cityInput
        : matchedHub
          ? matchedHub.city
          : 'All';

    resetFilters();
    setFilters((prev) => ({
      ...prev,
      city: effectiveCity,
      maxBudget: maxBudgetInput,
      propertyTypes: propertyTypeInput === 'All' ? [] : [propertyTypeInput],
      sortBy: 'nearest',
    }));

    addSearchHistory({
      label: `${effectiveCity === 'All' ? 'All Cities' : effectiveCity} · Up to ${formatINR(maxBudgetInput)}`,
      city: effectiveCity,
      destination: matchedHub?.shortName || collegeInput || selectedDestination.shortName,
      maxBudget: maxBudgetInput,
    });

    navigate('explore');
  };

  const handleVoiceSearch = (transcript: string) => {
    const parsed = parseSearchTranscript(transcript, DESTINATION_HUBS, SUPPORTED_CITIES, properties);

    resetFilters();
    if (parsed.matchedHub) {
      setSelectedDestination(parsed.matchedHub);
      setDestinationQuery(parsed.matchedHub.shortName);
    } else if (parsed.city) {
      const cityHub = DESTINATION_HUBS.find((h) => h.city === parsed.city);
      if (cityHub) {
        setSelectedDestination(cityHub);
        setDestinationQuery(cityHub.shortName);
      }
    }

    setFilters((prev) => ({
      ...prev,
      city: parsed.city || 'All',
      maxBudget: parsed.maxBudget ?? 20000,
      query: parsed.residualQuery,
      propertyTypes: parsed.propertyTypes,
      facilities: parsed.facilities,
      genderFilter: parsed.genderFilter,
      sortBy: 'nearest',
    }));

    navigate('explore');
  };

  const applyQuickCategory = (category: string) => {
    resetFilters();
    if (category === 'PG Accommodation') {
      setFilters((prev) => ({ ...prev, propertyTypes: ['PG'] }));
    } else if (category === 'Girls PG') {
      setFilters((prev) => ({ ...prev, propertyTypes: ['PG'], genderFilter: 'Girls Only' }));
    } else if (category === 'Boys PG') {
      setFilters((prev) => ({ ...prev, propertyTypes: ['PG'], genderFilter: 'Boys Only' }));
    } else if (category === 'Hostels') {
      setFilters((prev) => ({ ...prev, propertyTypes: ['Hostel'] }));
    } else if (category === 'Single Rooms') {
      setFilters((prev) => ({ ...prev, roomTypes: ['Single Sharing', 'Private Room'] }));
    } else if (category === 'Shared Rooms') {
      setFilters((prev) => ({ ...prev, roomTypes: ['Double Sharing', 'Triple Sharing'] }));
    } else if (category === 'Apartments') {
      setFilters((prev) => ({ ...prev, propertyTypes: ['Apartment'] }));
    }
    navigate('explore');
  };

  const applyCity = (city: string) => {
    resetFilters();
    const cityHub = DESTINATION_HUBS.find((h) => h.city === city);
    if (cityHub) {
      setSelectedDestination(cityHub);
      setDestinationQuery(cityHub.shortName);
    }
    setFilters((prev) => ({ ...prev, city }));
    navigate('explore');
  };

  const featuredProperties = properties.filter((p) => p.featured).slice(0, 6);

  const quickCategories = [
    'PG Accommodation',
    'Girls PG',
    'Boys PG',
    'Hostels',
    'Single Rooms',
    'Shared Rooms',
    'Apartments',
  ];

  const cityStats = SUPPORTED_CITIES.map((city) => ({
    city,
    count: properties.filter((p) => p.city === city).length,
    minRent: Math.min(...properties.filter((p) => p.city === city).map((p) => p.monthlyRent)),
  }));

  const testimonials = [
    {
      name: 'Ananya Verma',
      role: 'B.Tech 2nd Year, MANIT Bhopal',
      quote:
        'Spent three weekends visiting overpriced PGs before using Smart Rental Finder. The AI match ranked Lakeview Scholar PG at 94% within 1 km of campus—moved in within two days.',
    },
    {
      name: 'Pratik Kulkarni',
      role: 'Software Engineer, Hinjewadi Phase 1, Pune',
      quote:
        'Comparing rent, Wi-Fi, food, and commute distance side-by-side saved me ₹2,500 a month and cut my daily Hinjewadi commute down to an 8-minute walk.',
    },
    {
      name: 'Sneha Nair',
      role: 'Product Manager, Koramangala, Bengaluru',
      quote:
        'Being able to filter for zero-curfew private rooms with power backup and dual-ISP fiber made remote work effortless from day one.',
    },
  ];

  const verifiedCount = properties.filter(
    (p) => p.verificationStatus === 'verified' && p.ownerVerified
  ).length;

  return (
    <div>
      {/* Hero Section */}
      <section className="relative bg-[#0F1E36] text-white overflow-hidden">
        <div className="absolute inset-0">
          <PropertyImage
            src={IMG_HERO}
            alt="Modern sunlit student co-living lounge and furnished study space"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#091426]/85 via-[#0F1E36]/80 to-[#0F1E36]" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 lg:py-24">
          <div className="max-w-3xl animate-fade-up">
            <p className="text-xs sm:text-sm font-semibold text-sky-300 tracking-wide">
              {t.hero.badge}
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              {t.hero.title}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
              {t.hero.subtitle}
            </p>
          </div>

          {/* Search Bar Card */}
          <form
            onSubmit={handleHeroSearch}
            className="mt-10 bg-white text-slate-900 rounded-2xl p-4 sm:p-5 shadow-2xl border border-slate-200/90 animate-fade-up stagger-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {t.hero.cityLabel}
                </label>
                <select
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-sky-600 transition-colors"
                >
                  <option value="All">{t.hero.allCities}</option>
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {t.hero.collegeLabel}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    list="hero-hubs"
                    value={collegeInput}
                    onChange={(e) => setCollegeInput(e.target.value)}
                    placeholder="e.g. MANIT Bhopal, Hinjewadi"
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-sky-600 transition-colors"
                  />
                  <VoiceSearchButton onTranscript={handleVoiceSearch} className="h-11 w-11 shrink-0" />
                </div>
                <datalist id="hero-hubs">
                  {DESTINATION_HUBS.map((h) => (
                    <option key={h.id} value={h.shortName} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {t.hero.budgetLabel}
                </label>
                <select
                  value={maxBudgetInput}
                  onChange={(e) => setMaxBudgetInput(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white tabular-nums focus:outline-none focus:border-sky-600 transition-colors"
                >
                  <option value={3500}>Up to ₹3,500 (Super Budget)</option>
                  <option value={5000}>Up to ₹5,000 (Budget)</option>
                  <option value={7000}>Up to ₹7,000</option>
                  <option value={9000}>Up to ₹9,000</option>
                  <option value={12000}>Up to ₹12,000</option>
                  <option value={15000}>Up to ₹15,000</option>
                  <option value={20000}>Up to ₹20,000</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {t.hero.typeLabel}
                </label>
                <select
                  value={propertyTypeInput}
                  onChange={(e) => setPropertyTypeInput(e.target.value as 'All' | PropertyType)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-sky-600 transition-colors"
                >
                  <option value="All">{t.hero.allTypes}</option>
                  <option value="PG">PG Accommodation</option>
                  <option value="Hostel">Student Hostel</option>
                  <option value="Rental Room">Rental Room</option>
                  <option value="Apartment">Apartment</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full h-11 px-5 bg-[#0F1E36] hover:bg-[#162b4d] text-white font-semibold text-sm rounded-xl transition-all hover:shadow-md inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{t.hero.searchBtn}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Quick Categories + Live Platform Trust Strip */}
          <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 animate-fade-up stagger-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-300 mr-1">
                {t.hero.quickCategories}
              </span>
              {quickCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => applyQuickCategory(cat)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-sky-500/35 text-white border border-white/15 transition-all whitespace-nowrap cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300 tabular-nums shrink-0">
              <span>
                <strong className="text-white">{verifiedCount}</strong> Verified Stays
              </span>
              <span>·</span>
              <span>
                <strong className="text-white">{DESTINATION_HUBS.length}</strong> Campus & IT Hubs
              </span>
              <span>·</span>
              <span>Zero Brokerage</span>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Locations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tracking-tight">
              {t.homeSections.popularCities}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {t.homeSections.popularCitiesSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('explore')}
            className="text-sm font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>
              {t.homeSections.browseAll} ({properties.length})
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {cityStats.map((item) => (
            <button
              key={item.city}
              type="button"
              onClick={() => applyCity(item.city)}
              className="text-left p-5 bg-white border border-slate-200 rounded-2xl hover:border-sky-500 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <MapPin className="w-4 h-4 text-sky-700" />
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {item.count} stays
                </span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-[#0F1E36] group-hover:text-sky-700 transition-colors">
                {item.city}
              </h3>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                From {formatINR(item.minRent)}/month
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Properties */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tracking-tight">
              {t.homeSections.featured}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.homeSections.featuredSub}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('compare')}
            className="px-4 py-2 text-xs font-semibold text-[#0F1E36] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            {t.homeSections.openCompare}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredProperties.map((prop) => {
            const dist = calculateDistanceKm(
              selectedDestination.lat,
              selectedDestination.lng,
              prop.lat,
              prop.lng
            );
            return (
              <PropertyCard
                key={prop.id}
                property={prop}
                distanceKm={dist}
                destinationLabel={selectedDestination.shortName}
              />
            );
          })}
        </div>
      </section>

      {/* Relocation Tools: Monthly Expense Calculator + Roommate Finder */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
        <div className="mb-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tracking-tight">
            {t.homeSections.toolsHeading}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t.homeSections.toolsSub}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <ExpenseCalculator initialRent={8500} showFullPageLink />
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center gap-2 text-sky-700 text-xs font-semibold">
                <Users className="w-4 h-4" />
                <span>Roommate Discovery (Privacy Protected)</span>
              </div>
              <h3 className="mt-2 text-xl font-bold text-[#0F1E36]">
                Find Compatible Roommates Near Your Campus
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Match with verified student demo profiles by city, monthly budget, room sharing,
                study schedule, and dietary preferences—without exposing personal phone numbers.
              </p>
              <button
                type="button"
                onClick={() => navigate('roommates')}
                className="mt-4 px-4 py-2.5 text-xs font-semibold bg-[#0F1E36] hover:bg-[#162b4d] text-white rounded-xl inline-flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4 text-sky-300" />
                <span>Browse Roommate Profiles</span>
              </button>
            </div>

            <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-6">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Verified Listings & Scam Protection</span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#0F1E36]">
                Transparent Verification & Safety Alerts
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Every newly submitted listing enters Pending Verification until reviewed by an Admin.
                Report suspicious listings or duplicate posts directly from any property page.
              </p>

            </div>
          </div>
        </div>
      </section>

      {/* AI Smart Recommendations Preview + How It Works */}
      <section className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold text-sky-700 tracking-wide">
              How Smart Rental Finder Works
            </p>
            <h2 className="mt-2 text-3xl font-bold text-[#0F1E36] tracking-tight [text-wrap:balance]">
              Stop scrolling endless listings. Get matched to your exact priorities.
            </h2>
            <div className="mt-8 space-y-6">
              <div>
                <h3 className="text-base font-bold text-[#0F1E36]">
                  01. Set your college, workplace, and budget ceiling
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Enter where you study or work to calculate real-world proximity and sort stays by
                  shortest daily commute.
                </p>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F1E36]">
                  02. Let Gemini AI evaluate every amenity and trade-off
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Our AI engine scores properties transparently across rent, distance, food, Wi-Fi,
                  and safety so you see true match percentages.
                </p>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F1E36]">
                  03. Compare up to 3 finalists and contact owners directly
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Spot the cheapest and closest options instantly in our comparison table and reach
                  owners with zero brokerage.
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('recommendations')}
                className="px-5 py-3 text-sm font-semibold text-white bg-[#0F1E36] hover:bg-[#162b4d] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-sky-300" />
                <span>Try AI Smart Recommendations</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('owner')}
                className="px-5 py-3 text-sm font-semibold text-[#0F1E36] bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                List Your Property
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">AI Recommendation Sample Output</p>
                  <p className="text-base font-bold text-[#0F1E36]">
                    Near MANIT Bhopal · Budget ₹9,000/mo
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-sky-700 tabular-nums">
                  94% Match
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-[#0F1E36]">Lakeview Scholar Girls PG</h4>
                    <span className="font-mono text-sm font-bold text-[#0F1E36] tabular-nums">
                      ₹7,200/mo
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    94% Match — Fits ₹1,800 under your monthly budget, sits just 1.4 km from MANIT
                    Bhopal, and includes Wi-Fi, 4 daily meals, laundry, and 24/7 CCTV security.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <SlidersHorizontal className="w-4 h-4 text-sky-700 mx-auto" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-800">Multi-Filter</p>
                    <p className="text-[11px] text-slate-500">10+ amenities</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <Building2 className="w-4 h-4 text-sky-700 mx-auto" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-800">Zero Brokerage</p>
                    <p className="text-[11px] text-slate-500">Direct owner info</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <ShieldCheck className="w-4 h-4 text-sky-700 mx-auto" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-800">Safety First</p>
                    <p className="text-[11px] text-slate-500">Verified rules</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F1E36] tracking-tight">
            Trusted by Students & Young Professionals
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Real outcomes from renters across Bhopal, Pune, and Bengaluru.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((t) => (
            <blockquote
              key={t.name}
              className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
            >
              <p className="text-sm text-slate-700 leading-relaxed">“{t.quote}”</p>
              <footer className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-sm font-bold text-[#0F1E36]">{t.name}</p>
                <p className="text-xs text-slate-500">{t.role}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>
    </div>
  );
};
