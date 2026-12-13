import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  Eye,
  Heart,
  Inbox,
  Lock,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUPPORTED_CITIES } from '../data/mockProperties';
import { RoomType, RoommateProfile } from '../types/rental';
import { formatINR } from '../utils/distance';

interface CompatibilityPrefs {
  city: string;
  preferredLocality: string;
  maxBudget: number;
  roomSharingPreference: RoomType;
  dietPreference: 'Vegetarian' | 'Non-Vegetarian' | 'Flexible';
  sleepSchedule: 'Early Bird' | 'Night Owl' | 'Flexible';
  cleanliness: 'Very Neat' | 'Organized' | 'Relaxed';
  hobbies: string[];
}

interface CompatibilityResult {
  percentage: number;
  reasons: string[];
}

function computeRoommateCompatibility(
  candidate: RoommateProfile,
  prefs: CompatibilityPrefs
): CompatibilityResult {
  let score = 0;
  const reasons: string[] = [];

  // 1. City & Locality (25 pts)
  if (prefs.city === 'All' || candidate.city.toLowerCase() === prefs.city.toLowerCase()) {
    score += 18;
    if (
      prefs.preferredLocality.trim() &&
      candidate.preferredLocality
        .toLowerCase()
        .includes(prefs.preferredLocality.trim().toLowerCase())
    ) {
      score += 7;
      reasons.push(`Same preferred locality (${candidate.preferredLocality})`);
    } else if (prefs.city !== 'All') {
      reasons.push(`Same city (${candidate.city})`);
    }
  } else {
    score += 4;
  }

  // 2. Budget Fit (25 pts)
  const budgetDiff = Math.abs(candidate.maxBudget - prefs.maxBudget);
  if (budgetDiff <= 1000) {
    score += 25;
    reasons.push('Aligned monthly budget');
  } else if (budgetDiff <= 2500) {
    score += 18;
    reasons.push('Close budget range');
  } else if (budgetDiff <= 4500) {
    score += 10;
  } else {
    score += 4;
  }

  // 3. Room-Sharing Preference (15 pts)
  if (candidate.roomSharingPreference === prefs.roomSharingPreference) {
    score += 15;
    reasons.push(`Matches ${candidate.roomSharingPreference}`);
  } else {
    score += 6;
  }

  // 4. Diet, Study/Sleep & Cleanliness Habits (25 pts)
  if (
    candidate.dietPreference === prefs.dietPreference ||
    candidate.dietPreference === 'Flexible' ||
    prefs.dietPreference === 'Flexible'
  ) {
    score += 8;
  }
  if (
    candidate.sleepSchedule === prefs.sleepSchedule ||
    candidate.sleepSchedule === 'Flexible' ||
    prefs.sleepSchedule === 'Flexible'
  ) {
    score += 9;
    reasons.push(`${candidate.sleepSchedule} routine match`);
  }
  if (candidate.cleanliness === prefs.cleanliness) {
    score += 8;
    reasons.push(`${candidate.cleanliness} cleanliness standard`);
  } else if (
    (candidate.cleanliness === 'Very Neat' && prefs.cleanliness === 'Organized') ||
    (candidate.cleanliness === 'Organized' && prefs.cleanliness === 'Very Neat')
  ) {
    score += 5;
  } else {
    score += 2;
  }

  // 5. Shared Hobbies & Interests (10 pts)
  const candHobbies = (candidate.hobbies || []).map((h) => h.toLowerCase());
  const sharedHobbies = prefs.hobbies.filter((h) =>
    candHobbies.some((ch) => ch.includes(h.toLowerCase()) || h.toLowerCase().includes(ch))
  );
  if (sharedHobbies.length > 0) {
    score += Math.min(10, 5 + sharedHobbies.length * 3);
    reasons.push(`Shared interest: ${sharedHobbies[0]}`);
  } else {
    score += 3;
  }

  const percentage = Math.min(99, Math.max(42, Math.round(score)));
  return { percentage, reasons };
}

function getInitials(name: string) {
  return name
    .replace('(Demo)', '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const RoommateFinderPage: React.FC = () => {
  const {
    roommateProfiles,
    myRoommateProfile,
    saveMyRoommateProfile,
    shortlistedRoommates,
    toggleShortlistRoommate,
    roommateConnections,
    sendRoommateRequest,
    respondRoommateRequest,
    user,
    language,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'discover' | 'shortlisted' | 'requests'>('discover');
  const [cityFilter, setCityFilter] = useState('All');
  const [maxBudgetFilter, setMaxBudgetFilter] = useState(15000);
  const [genderFilter, setGenderFilter] = useState<'All' | 'Male' | 'Female'>('All');
  const [sharingFilter, setSharingFilter] = useState<'All' | RoomType>('All');
  const [lifestyleQuery, setLifestyleQuery] = useState('');
  const [sortByCompatibility, setSortByCompatibility] = useState(true);

  const [connectTargetId, setConnectTargetId] = useState<string | null>(null);
  const [connectMsg, setConnectMsg] = useState(
    'Hi! Our budget, locality, and study routines look very compatible. Would you like to connect safely here?'
  );
  const [selectedProfile, setSelectedProfile] = useState<RoommateProfile | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // 10-field Roommate Profile & Compatibility Matcher Form State
  const [displayName, setDisplayName] = useState(
    myRoommateProfile?.displayName || user?.name?.split(' ')[0] || ''
  );
  const [collegeOrWorkplace, setCollegeOrWorkplace] = useState(
    myRoommateProfile?.institutionOrCompany || user?.collegeOrCompany || 'TIT College Bhopal'
  );
  const [preferredCity, setPreferredCity] = useState(
    myRoommateProfile?.city || user?.preferredCity || 'Bhopal'
  );
  const [preferredLocality, setPreferredLocality] = useState(
    myRoommateProfile?.preferredLocality || 'Anand Nagar / MP Nagar'
  );
  const [monthlyBudget, setMonthlyBudget] = useState(
    myRoommateProfile?.maxBudget || user?.monthlyBudget || 7500
  );
  const [sharingType, setSharingType] = useState<RoomType>(
    myRoommateProfile?.roomSharingPreference || 'Double Sharing'
  );
  const [moveInDate, setMoveInDate] = useState(
    myRoommateProfile?.moveInMonth || '2027-01-15'
  );
  const [foodPreference, setFoodPreference] = useState<'Vegetarian' | 'Non-Vegetarian' | 'Flexible'>(
    myRoommateProfile?.dietPreference || 'Vegetarian'
  );
  const [studySleepPref, setStudySleepPref] = useState<'Early Bird' | 'Night Owl' | 'Flexible'>(
    myRoommateProfile?.sleepSchedule || 'Early Bird'
  );
  const [cleanlinessPref, setCleanlinessPref] = useState<'Very Neat' | 'Organized' | 'Relaxed'>(
    myRoommateProfile?.cleanliness || 'Very Neat'
  );
  const [hobbiesInput, setHobbiesInput] = useState(
    myRoommateProfile?.hobbies?.join(', ') || 'Coding, Badminton, Music, Reading'
  );
  const [genderPref, setGenderPref] = useState<'Male' | 'Female' | 'Any'>(
    myRoommateProfile?.gender || 'Any'
  );
  const [bioInput, setBioInput] = useState(
    myRoommateProfile?.bio ||
      'Looking for a respectful, tidy roommate with matching study hours and shared monthly budget.'
  );

  const activeMatchingPrefs: CompatibilityPrefs = useMemo(
    () => ({
      city: myRoommateProfile?.city || preferredCity,
      preferredLocality: myRoommateProfile?.preferredLocality || preferredLocality,
      maxBudget: myRoommateProfile?.maxBudget || monthlyBudget,
      roomSharingPreference: myRoommateProfile?.roomSharingPreference || sharingType,
      dietPreference: myRoommateProfile?.dietPreference || foodPreference,
      sleepSchedule: myRoommateProfile?.sleepSchedule || studySleepPref,
      cleanliness: myRoommateProfile?.cleanliness || cleanlinessPref,
      hobbies:
        myRoommateProfile?.hobbies ||
        hobbiesInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    }),
    [
      myRoommateProfile,
      preferredCity,
      preferredLocality,
      monthlyBudget,
      sharingType,
      foodPreference,
      studySleepPref,
      cleanlinessPref,
      hobbiesInput,
    ]
  );

  const scoredProfiles = useMemo(() => {
    return roommateProfiles
      .filter((rm) => rm.id !== myRoommateProfile?.id)
      .map((rm) => ({
        profile: rm,
        compatibility: computeRoommateCompatibility(rm, activeMatchingPrefs),
      }));
  }, [roommateProfiles, myRoommateProfile, activeMatchingPrefs]);

  const displayedProfiles = useMemo(() => {
    const base = scoredProfiles.filter(({ profile: rm }) => {
      if (activeTab === 'shortlisted' && !shortlistedRoommates.includes(rm.id)) return false;
      if (activeTab === 'discover') {
        if (cityFilter !== 'All' && rm.city !== cityFilter) return false;
        if (rm.maxBudget > maxBudgetFilter) return false;
        if (genderFilter !== 'All' && rm.gender !== genderFilter && rm.gender !== 'Any') return false;
        if (sharingFilter !== 'All' && rm.roomSharingPreference !== sharingFilter) return false;
        if (lifestyleQuery.trim()) {
          const q = lifestyleQuery.trim().toLowerCase();
          const hay = `${rm.displayName} ${rm.preferredLocality} ${rm.institutionOrCompany} ${rm.lifestyleTags.join(' ')} ${(rm.hobbies || []).join(' ')} ${rm.dietPreference} ${rm.sleepSchedule} ${rm.cleanliness}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
      }
      return true;
    });

    return sortByCompatibility
      ? [...base].sort((a, b) => b.compatibility.percentage - a.compatibility.percentage)
      : base;
  }, [
    scoredProfiles,
    activeTab,
    shortlistedRoommates,
    cityFilter,
    maxBudgetFilter,
    genderFilter,
    sharingFilter,
    lifestyleQuery,
    sortByCompatibility,
  ]);

  const incomingRequests = roommateConnections.filter((c) => c.direction === 'incoming');
  const sentRequests = roommateConnections.filter((c) => c.direction !== 'incoming');
  const pendingIncomingCount = incomingRequests.filter((c) => c.status === 'pending').length;

  const handleFindCompatibleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !collegeOrWorkplace.trim() || !preferredLocality.trim()) {
      showToast('Please enter your display name, college/workplace, and preferred location.', 'error');
      return;
    }
    if (!monthlyBudget || monthlyBudget < 2000 || monthlyBudget > 100000) {
      showToast('Please enter a valid monthly budget between ₹2,000 and ₹1,00,000.', 'error');
      return;
    }

    const parsedHobbies = hobbiesInput
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean)
      .slice(0, 6);

    const maskedDisplay = displayName.trim().includes(' ')
      ? `${displayName.trim().split(' ')[0]} ${displayName.trim().split(' ')[1][0]}.`
      : displayName.trim();

    saveMyRoommateProfile({
      displayName: maskedDisplay,
      age: 21,
      gender: genderPref,
      occupation: 'Student / Young Professional',
      institutionOrCompany: collegeOrWorkplace.trim(),
      city: preferredCity,
      preferredLocality: preferredLocality.trim(),
      maxBudget: monthlyBudget,
      roomSharingPreference: sharingType,
      lifestyleTags: [foodPreference, studySleepPref, cleanlinessPref],
      dietPreference: foodPreference,
      sleepSchedule: studySleepPref,
      cleanliness: cleanlinessPref,
      hobbies: parsedHobbies.length > 0 ? parsedHobbies : ['Reading', 'Music'],
      bio: bioInput.trim() || 'Looking for a compatible roommate.',
      moveInMonth: moveInDate || 'Flexible',
      avatarBg: 'from-[#0F1E36] to-sky-700',
    });

    setCityFilter(preferredCity);
    setMaxBudgetFilter(Math.max(monthlyBudget + 2500, 10000));
    setSortByCompatibility(true);
    setActiveTab('discover');
    setFormOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-sky-700">
            {language === 'hi'
              ? 'गोपनीयता-सुरक्षित रूममेट मैचिंग'
              : 'Smart Lifestyle Compatibility · Privacy Protected'}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-[#0F1E36] tracking-tight">
            {language === 'hi' ? 'अपना रूममेट खोजें (Find Your Roommate)' : 'Find Your Roommate'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Discover compatible roommates matched by college or workplace, monthly budget,
            room-sharing preference, diet, study schedule, cleanliness, and hobbies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="px-4 py-2.5 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {formOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{myRoommateProfile ? 'Update My Roommate Profile' : 'Create Roommate Profile'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSortByCompatibility(true);
              setActiveTab('discover');
              showToast('Sorted roommates by highest compatibility percentage.', 'info');
            }}
            className="px-4 py-2.5 bg-sky-50 hover:bg-sky-100 text-[#0F1E36] border border-sky-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-sky-700" />
            <span>Find Compatible Roommates</span>
          </button>
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="mb-6 bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex items-center gap-3 text-xs text-slate-700">
        <Lock className="w-4 h-4 text-sky-700 shrink-0" />
        <span>
          <strong>Privacy First:</strong> Personal phone numbers, emails, and exact street addresses
          are never exposed. Use the in-app connection request workflow to introduce yourself safely.
        </span>
      </div>

      {/* Full 10-Field Roommate Profile & Matching Form */}
      {formOpen && (
        <form
          onSubmit={handleFindCompatibleSubmit}
          className="mb-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F1E36]">
                Your Roommate Profile & Matching Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Used to calculate real compatibility % across all demo and student profiles.
              </p>
            </div>
            <span className="text-xs font-medium text-sky-700">Contact Protected</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                First Name or Display Name *
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ananya K."
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                College or Workplace *
              </label>
              <input
                type="text"
                value={collegeOrWorkplace}
                onChange={(e) => setCollegeOrWorkplace(e.target.value)}
                placeholder="e.g. TIT College Bhopal, MANIT, Infosys"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preferred City
              </label>
              <select
                value={preferredCity}
                onChange={(e) => setPreferredCity(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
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
                Preferred Location / Locality *
              </label>
              <input
                type="text"
                value={preferredLocality}
                onChange={(e) => setPreferredLocality(e.target.value)}
                placeholder="e.g. Anand Nagar, MP Nagar, Kothrud"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Budget (₹)
              </label>
              <input
                type="number"
                min={3000}
                max={30000}
                step={500}
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(Number(e.target.value) || 6000)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preferred Room-Sharing Type
              </label>
              <select
                value={sharingType}
                onChange={(e) => setSharingType(e.target.value as RoomType)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="Double Sharing">Double Sharing</option>
                <option value="Triple Sharing">Triple Sharing</option>
                <option value="Single Sharing">Single Sharing (Shared Flat)</option>
                <option value="Private Room">Private Room</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preferred Move-In Date
              </label>
              <input
                type="date"
                value={moveInDate.match(/^\d{4}-\d{2}-\d{2}$/) ? moveInDate : '2027-01-15'}
                onChange={(e) => setMoveInDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Food Preferences
              </label>
              <select
                value={foodPreference}
                onChange={(e) =>
                  setFoodPreference(e.target.value as 'Vegetarian' | 'Non-Vegetarian' | 'Flexible')
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="Vegetarian">Vegetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Flexible">Flexible (Both OK)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Study & Sleep Schedule
              </label>
              <select
                value={studySleepPref}
                onChange={(e) =>
                  setStudySleepPref(e.target.value as 'Early Bird' | 'Night Owl' | 'Flexible')
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="Early Bird">Early Bird (Morning Study)</option>
                <option value="Night Owl">Night Owl (Late Night Study)</option>
                <option value="Flexible">Flexible Schedule</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cleanliness Preferences
              </label>
              <select
                value={cleanlinessPref}
                onChange={(e) =>
                  setCleanlinessPref(e.target.value as 'Very Neat' | 'Organized' | 'Relaxed')
                }
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="Very Neat">Very Neat & Tidy</option>
                <option value="Organized">Organized Common Areas</option>
                <option value="Relaxed">Relaxed / Casual</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gender Preference
              </label>
              <select
                value={genderPref}
                onChange={(e) => setGenderPref(e.target.value as 'Male' | 'Female' | 'Any')}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="Any">Any / Open</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hobbies & Interests (comma-separated)
              </label>
              <input
                type="text"
                value={hobbiesInput}
                onChange={(e) => setHobbiesInput(e.target.value)}
                placeholder="Coding, Badminton, Music, Reading"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Short Roommate Intro Bio
            </label>
            <textarea
              rows={2}
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              placeholder="Share what kind of living environment works best for you..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold bg-[#0F1E36] hover:bg-[#162b4d] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              <span>Save Profile & Find Compatible Roommates</span>
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold bg-slate-100 text-slate-700 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Navigation Tabs: Discover / Shortlisted / Connection Requests */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'discover'
                ? 'bg-[#0F1E36] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Discover Matches ({scoredProfiles.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shortlisted')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'shortlisted'
                ? 'bg-[#0F1E36] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Shortlisted ({shortlistedRoommates.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#0F1E36] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>
              Connection Requests
              {pendingIncomingCount > 0 ? ` (${pendingIncomingCount} pending)` : ''}
            </span>
          </button>
        </div>

        {activeTab === 'discover' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sortByCompatibility}
              onChange={(e) => setSortByCompatibility(e.target.checked)}
              className="accent-[#0F1E36]"
            />
            <span>Sort by highest compatibility %</span>
          </label>
        )}
      </div>

      {/* Connection Requests Tab (Incoming Accept/Reject + Sent Status) */}
      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Incoming Requests */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#0F1E36]">
              Incoming Connection Requests ({incomingRequests.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accept or reject requests from students looking for shared accommodation.
            </p>

            {incomingRequests.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">No incoming requests yet.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0F1E36]">{req.senderName}</p>
                        <p className="text-xs text-slate-600">
                          {req.senderCollege || 'Campus Student'} ·{' '}
                          {req.senderLocality || 'Preferred Area'}
                          {req.senderBudget ? ` · Budget ${formatINR(req.senderBudget)}/mo` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wide ${
                          req.status === 'accepted'
                            ? 'text-emerald-700'
                            : req.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-lg p-2.5">
                      “{req.message}”
                    </p>

                    {req.status === 'pending' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => respondRoommateRequest(req.id, 'accepted')}
                          className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Request</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => respondRoommateRequest(req.id, 'rejected')}
                          className="flex-1 py-2 px-3 bg-white border border-slate-300 hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject Request</span>
                        </button>
                      </div>
                    ) : req.status === 'accepted' ? (
                      <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4" />
                        <span>Connected via moderated in-app intro (phone & address stay private).</span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">Request declined.</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Sent Requests */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#0F1E36]">
              Sent Requests ({sentRequests.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track your safe intro messages without sharing personal contact details prematurely.
            </p>

            {sentRequests.length === 0 ? (
              <div className="mt-6 border border-dashed border-slate-300 rounded-xl p-6 text-center">
                <p className="text-sm text-slate-600">You haven&apos;t sent any roommate requests yet.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('discover')}
                  className="mt-3 px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg cursor-pointer"
                >
                  Browse Compatible Roommates
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {sentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#0F1E36]">To: {req.targetName}</p>
                      <span className="text-[11px] font-semibold text-sky-700 uppercase">
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">“{req.message}”</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Discover & Shortlisted Views */}
      {activeTab !== 'requests' && (
        <>
          {activeTab === 'discover' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="h-10 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All Cities</option>
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as 'All' | 'Male' | 'Female')}
                className="h-10 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">Any Gender</option>
                <option value="Female">Female Roommates</option>
                <option value="Male">Male Roommates</option>
              </select>

              <select
                value={sharingFilter}
                onChange={(e) => setSharingFilter(e.target.value as 'All' | RoomType)}
                className="h-10 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">Any Sharing Preference</option>
                <option value="Double Sharing">Double Sharing</option>
                <option value="Single Sharing">Single Sharing (Shared Flat)</option>
                <option value="Triple Sharing">Triple Sharing</option>
              </select>

              <div>
                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                  <span>Max Budget</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatINR(maxBudgetFilter)}
                  </span>
                </div>
                <input
                  type="range"
                  min={5000}
                  max={16000}
                  step={500}
                  value={maxBudgetFilter}
                  onChange={(e) => setMaxBudgetFilter(Number(e.target.value))}
                  className="w-full accent-[#0F1E36] cursor-pointer"
                />
              </div>

              <input
                type="text"
                value={lifestyleQuery}
                onChange={(e) => setLifestyleQuery(e.target.value)}
                placeholder="Search college, hobby, veg..."
                className="h-10 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          )}

          {displayedProfiles.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="mt-3 text-lg font-bold text-[#0F1E36]">
                {activeTab === 'shortlisted'
                  ? 'No shortlisted roommates yet'
                  : 'No matching roommate profiles'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {activeTab === 'shortlisted'
                  ? 'Click the Shortlist button on any roommate profile card to save finalists here.'
                  : 'Try increasing your budget ceiling or clearing city/lifestyle filters.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {displayedProfiles.map(({ profile: rm, compatibility }) => {
                const existingSent = roommateConnections.find(
                  (c) => c.targetProfileId === rm.id && c.direction !== 'incoming'
                );
                const isConnecting = connectTargetId === rm.id;
                const isShortlisted = shortlistedRoommates.includes(rm.id);
                const scoreColor =
                  compatibility.percentage >= 80
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    : compatibility.percentage >= 65
                      ? 'text-sky-700 bg-sky-50 border-sky-200'
                      : 'text-slate-700 bg-slate-50 border-slate-200';

                return (
                  <article
                    key={rm.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between hover:border-sky-300 transition-colors"
                  >
                    <div>
                      {/* Card Top: Avatar + Name + Compatibility % */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${
                              rm.avatarBg || 'from-[#0F1E36] to-sky-700'
                            } text-white font-bold text-sm flex items-center justify-center shrink-0`}
                          >
                            {getInitials(rm.displayName)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-[#0F1E36] flex items-center gap-1 truncate">
                              <span className="truncate">{rm.displayName}</span>
                              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                            </h3>
                            <p className="text-xs text-slate-600 truncate">
                              {rm.institutionOrCompany}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {rm.occupation} · {rm.gender}
                            </p>
                          </div>
                        </div>

                        <div
                          className={`px-2.5 py-1 rounded-lg border text-right shrink-0 ${scoreColor}`}
                        >
                          <p className="text-xs font-extrabold tabular-nums">
                            {compatibility.percentage}%
                          </p>
                          <p className="text-[10px] font-medium">Match</p>
                        </div>
                      </div>

                      {/* Budget + Location */}
                      <div className="mt-4 flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
                        <span className="text-slate-700 flex items-center gap-1.5 min-w-0 truncate">
                          <MapPin className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                          <span className="truncate">
                            {rm.preferredLocality}, {rm.city}
                          </span>
                        </span>
                        <span className="font-mono font-extrabold text-[#0F1E36] tabular-nums shrink-0">
                          {formatINR(rm.maxBudget)}/mo
                        </span>
                      </div>

                      <p className="mt-3 text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {rm.bio}
                      </p>

                      {/* Lifestyle Details */}
                      <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
                        <p>
                          <strong className="text-slate-800">Sharing:</strong>{' '}
                          {rm.roomSharingPreference} · Move-in: {rm.moveInMonth}
                        </p>
                        <p>
                          <strong className="text-slate-800">Lifestyle:</strong>{' '}
                          {rm.dietPreference} · {rm.sleepSchedule} · {rm.cleanliness || 'Organized'}
                        </p>
                        {rm.hobbies && rm.hobbies.length > 0 && (
                          <p className="text-[11px] text-slate-500 truncate">
                            <strong className="text-slate-700">Hobbies:</strong>{' '}
                            {rm.hobbies.join(', ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions: Shortlist, View Profile, Send Connection Request */}
                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProfile(rm)}
                          className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-[#0F1E36] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Profile</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleShortlistRoommate(rm.id)}
                          className={`py-2 px-3 text-xs font-semibold rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            isShortlisted
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-rose-600 text-rose-600' : ''}`}
                          />
                          <span>{isShortlisted ? 'Shortlisted' : 'Shortlist'}</span>
                        </button>
                      </div>

                      {existingSent ? (
                        <div className="py-2 px-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center justify-center gap-1.5">
                          <UserCheck className="w-4 h-4" />
                          <span>Connection Request Sent (Contact Protected)</span>
                        </div>
                      ) : isConnecting ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!connectMsg.trim()) {
                              showToast('Please include a short intro message before sending.', 'error');
                              return;
                            }
                            sendRoommateRequest(rm.id, rm.displayName, connectMsg.trim());
                            setConnectTargetId(null);
                          }}
                          className="space-y-2 pt-1"
                        >
                          <textarea
                            rows={2}
                            value={connectMsg}
                            onChange={(e) => setConnectMsg(e.target.value)}
                            className="w-full p-2 text-xs border border-slate-300 rounded-lg"
                          />
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="flex-1 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Send Request</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConnectTargetId(null)}
                              className="px-3 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConnectTargetId(rm.id)}
                          className="w-full py-2.5 px-4 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Connection Request</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* View Full Roommate Profile Modal */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-[#0F1E36]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            {(() => {
              const comp = computeRoommateCompatibility(selectedProfile, activeMatchingPrefs);
              const isShortlisted = shortlistedRoommates.includes(selectedProfile.id);
              const alreadySent = roommateConnections.some(
                (c) => c.targetProfileId === selectedProfile.id && c.direction !== 'incoming'
              );
              return (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${
                          selectedProfile.avatarBg || 'from-[#0F1E36] to-sky-700'
                        } text-white font-bold text-lg flex items-center justify-center shrink-0`}
                      >
                        {getInitials(selectedProfile.displayName)}
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-[#0F1E36] flex items-center gap-1.5">
                          <span>{selectedProfile.displayName}</span>
                          <ShieldCheck className="w-4 h-4 text-sky-600" />
                        </h3>
                        <p className="text-xs text-slate-600">
                          {selectedProfile.occupation} · {selectedProfile.institutionOrCompany}
                        </p>
                        <p className="text-xs font-semibold text-emerald-700 mt-0.5 tabular-nums">
                          {comp.percentage}% Lifestyle & Budget Compatibility
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div>
                      <p className="text-slate-500">Monthly Budget</p>
                      <p className="font-mono font-bold text-[#0F1E36] text-sm tabular-nums">
                        {formatINR(selectedProfile.maxBudget)}/month
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Preferred Location</p>
                      <p className="font-semibold text-[#0F1E36]">
                        {selectedProfile.preferredLocality}, {selectedProfile.city}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Room Sharing</p>
                      <p className="font-semibold text-slate-800">
                        {selectedProfile.roomSharingPreference}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Preferred Move-In</p>
                      <p className="font-semibold text-slate-800 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-sky-700" />
                        <span>{selectedProfile.moveInMonth}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Food & Sleep Schedule</p>
                      <p className="font-semibold text-slate-800">
                        {selectedProfile.dietPreference} · {selectedProfile.sleepSchedule}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Cleanliness</p>
                      <p className="font-semibold text-slate-800">
                        {selectedProfile.cleanliness || 'Organized'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">About</p>
                    <p className="text-sm text-slate-700 leading-relaxed">{selectedProfile.bio}</p>
                  </div>

                  {selectedProfile.hobbies && selectedProfile.hobbies.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1.5">
                        Hobbies & Interests
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedProfile.hobbies.map((hobby) => (
                          <span
                            key={hobby}
                            className="px-2.5 py-1 text-xs bg-sky-50 text-[#0F1E36] border border-sky-200 rounded-lg"
                          >
                            {hobby}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {comp.reasons.length > 0 && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
                      <p className="font-semibold mb-1">Why you match:</p>
                      <p>{comp.reasons.join(' · ')}</p>
                    </div>
                  )}

                  <div className="bg-slate-100 rounded-xl px-3 py-2 text-[11px] text-slate-600 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      Phone number and exact street address remain hidden until both parties accept
                      an in-app connection request.
                    </span>
                  </div>

                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => toggleShortlistRoommate(selectedProfile.id)}
                      className="px-4 py-2.5 text-xs font-semibold border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                    >
                      {isShortlisted ? 'Remove Shortlist' : 'Shortlist Roommate'}
                    </button>
                    {!alreadySent ? (
                      <button
                        type="button"
                        onClick={() => {
                          const msg =
                            connectMsg.trim() ||
                            'Hi! Our budget and study schedule look compatible. Would you like to connect?';
                          sendRoommateRequest(
                            selectedProfile.id,
                            selectedProfile.displayName,
                            msg
                          );
                          setSelectedProfile(null);
                        }}
                        className="flex-1 py-2.5 px-4 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-xs font-semibold rounded-xl cursor-pointer"
                      >
                        Send Connection Request
                      </button>
                    ) : (
                      <span className="flex-1 py-2.5 px-4 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold rounded-xl text-center">
                        Request Already Sent
                      </span>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
