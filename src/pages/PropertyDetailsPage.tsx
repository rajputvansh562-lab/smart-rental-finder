import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  GitCompareArrows,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { ExpenseCalculator } from '../components/ExpenseCalculator';
import { PropertyImage } from '../components/PropertyImage';
import { RentalMap } from '../components/RentalMap';
import { useApp } from '../context/AppContext';
import {
  calculateDistanceKm,
  computeLocalityPriceInsight,
  formatINR,
} from '../utils/distance';

const TIME_SLOTS = [
  '10:00 AM - 12:00 PM',
  '12:30 PM - 02:30 PM',
  '03:00 PM - 05:00 PM',
  '05:30 PM - 07:00 PM',
];

const REPORT_REASONS = [
  'Suspected Scam / Advance Booking Fee Demand',
  'Misleading Photos or Pricing',
  'Duplicate Listing',
  'Safety or Security Concern',
  'Listing Unavailable / Wrong Address',
];

export const PropertyDetailsPage: React.FC = () => {
  const {
    properties,
    selectedPropertyId,
    navigate,
    selectedDestination,
    favorites,
    toggleFavorite,
    compareIds,
    toggleCompare,
    addPropertyReview,
    scheduleVisit,
    submitPropertyReport,
    user,
    showToast,
  } = useApp();

  const property = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  // Visit Scheduling State
  const tomorrowIso = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitName, setVisitName] = useState(user?.name || '');
  const [visitEmail, setVisitEmail] = useState(user?.email || '');
  const [visitDate, setVisitDate] = useState(tomorrowIso);
  const [visitSlot, setVisitSlot] = useState(TIME_SLOTS[0]);
  const [visitNotes, setVisitNotes] = useState(
    'Interested in viewing rooms and checking food/Wi-Fi availability.'
  );

  // Report Listing State
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');

  // Categorized Review State (authenticated users only)
  const [cleanliness, setCleanliness] = useState(5);
  const [foodRating, setFoodRating] = useState(4);
  const [facilitiesRating, setFacilitiesRating] = useState(5);
  const [ownerRating, setOwnerRating] = useState(5);
  const [overallRating, setOverallRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    setActivePhotoIdx(0);
  }, [property?.id]);

  useEffect(() => {
    if (user) {
      setVisitName(user.name);
      setVisitEmail(user.email);
    }
  }, [user?.id, user?.name, user?.email]);

  if (!property) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-[#0F1E36]">Property not found</h2>
        <button
          type="button"
          onClick={() => navigate('explore')}
          className="mt-4 px-5 py-2.5 bg-[#0F1E36] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Browse Properties
        </button>
      </div>
    );
  }

  const distanceKm = calculateDistanceKm(
    selectedDestination.lat,
    selectedDestination.lng,
    property.lat,
    property.lng
  );
  const isFav = favorites.includes(property.id);
  const isCompared = compareIds.includes(property.id);
  const isOfficiallyVerified =
    property.verificationStatus === 'verified' && property.ownerVerified;
  const priceInsight = computeLocalityPriceInsight(property, properties);

  const visibleReviews = property.reviews.filter(
    (r) =>
      r.status !== 'rejected' &&
      (r.status !== 'pending' || (user && r.author === user.name))
  );

  const handleShare = async () => {
    const shareText = `${property.name} (${property.locality}, ${property.city}) — ${formatINR(property.monthlyRent)}/month on Smart Rental Finder`;
    try {
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      showToast('Property details copied to clipboard!', 'success');
    } catch {
      showToast(shareText, 'info');
    }
  };

  const handleScheduleVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = (user?.name || visitName).trim();
    const finalEmail = (user?.email || visitEmail).trim();
    const todayIso = new Date().toISOString().slice(0, 10);

    if (finalName.length < 2 || !visitDate) {
      showToast('Please enter your full name and choose a visit date.', 'error');
      return;
    }
    if (visitDate < todayIso) {
      showToast('Please choose today or an upcoming date for your visit.', 'error');
      return;
    }
    if (finalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    scheduleVisit({
      propertyId: property.id,
      propertyName: property.name,
      ownerId: property.ownerId,
      tenantId: user?.id || 'guest-tenant',
      tenantName: finalName,
      tenantEmail: finalEmail || 'guest.visitor@example.com',
      visitDate,
      timeSlot: visitSlot,
      notes: visitNotes.trim(),
    });
    setVisitOpen(false);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (reportDetails.trim().length < 10) {
      showToast('Please describe the issue (at least 10 characters).', 'error');
      return;
    }
    submitPropertyReport({
      propertyId: property.id,
      propertyName: property.name,
      reason: reportReason,
      details: reportDetails.trim(),
      reportedBy: user?.name || 'Anonymous Visitor',
    });
    setReportDetails('');
    setReportOpen(false);
  };

  const handleAddReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Please sign in to submit a verified student review.', 'error');
      navigate('auth');
      return;
    }
    if (reviewComment.trim().length < 10) {
      showToast('Please write at least 10 characters in your review.', 'error');
      return;
    }
    addPropertyReview(property.id, {
      author: user.name,
      role: user.collegeOrCompany || 'Verified Student',
      rating: overallRating,
      categories: {
        cleanliness,
        food: foodRating,
        facilities: facilitiesRating,
        ownerBehaviour: ownerRating,
        overall: overallRating,
      },
      comment: reviewComment.trim(),
    });
    setReviewComment('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={() => navigate('explore')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F1E36] hover:text-sky-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Explore Listings</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReportOpen((prev) => !prev)}
            className="px-3.5 py-2 text-xs font-semibold border border-rose-200 bg-rose-50/70 rounded-lg text-rose-700 hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report Listing</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="px-3.5 py-2 text-xs font-semibold border border-slate-200 bg-white rounded-lg text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => toggleFavorite(property.id)}
            className={`px-3.5 py-2 text-xs font-semibold border rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
              isFav
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-600 text-rose-600' : ''}`} />
            <span>{isFav ? 'Saved' : 'Save Property'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(property.id)}
            className={`px-3.5 py-2 text-xs font-semibold border rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
              isCompared
                ? 'bg-sky-50 border-sky-300 text-sky-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>{isCompared ? 'In Compare' : 'Add to Compare'}</span>
          </button>
        </div>
      </div>

      {/* Report Listing Inline Panel */}
      {reportOpen && (
        <form
          onSubmit={handleSubmitReport}
          className="mb-6 bg-rose-50 border border-rose-200 rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-700" />
              <span>Report Suspicious or Inaccurate Listing</span>
            </h2>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="h-10 px-3 text-xs border border-rose-200 rounded-lg bg-white text-slate-800"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain the issue (e.g. duplicate post, advance fee demand)..."
              className="sm:col-span-2 h-10 px-3 text-xs border border-rose-200 rounded-lg bg-white"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white rounded-lg cursor-pointer"
          >
            Submit Report to Safety Team
          </button>
        </form>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Details Column */}
        <div className="lg:col-span-8 space-y-8">
          {/* Gallery */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden p-3">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100">
              <PropertyImage
                src={property.images[activePhotoIdx] || property.images[0]}
                alt={`${property.name} photo ${activePhotoIdx + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
            {property.images.length > 1 && (
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {property.images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      activePhotoIdx === idx
                        ? 'border-[#0F1E36] opacity-100'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <PropertyImage
                      src={img}
                      alt={`${property.name} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Core Property Summary */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {property.propertyType} · {property.genderAllowed} · {property.availableBeds} beds
                open
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                {property.rating.toFixed(1)} ({property.reviewCount} reviews)
              </span>
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#0F1E36] tracking-tight">
              {property.name}
            </h1>

            {/* Verification & Duplicate Status Banner */}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              {isOfficiallyVerified ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Verified Property & Verified Owner</span>
                </span>
              ) : property.verificationStatus === 'rejected' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 font-semibold text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-700" />
                  <span>Unverified / Verification Declined</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 font-semibold text-amber-800">
                  <Clock className="w-4 h-4 text-amber-700" />
                  <span>Pending Admin Verification — Inspect carefully before paying</span>
                </span>
              )}

              {property.duplicateSuspected && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 font-semibold text-rose-700">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Potential Duplicate Flagged</span>
                </span>
              )}
            </div>

            <p className="mt-3 text-sm text-slate-600 flex items-start gap-2">
              <MapPin className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <span>{property.address}</span>
            </p>

            <p className="mt-2 text-sm text-[#0F1E36] font-medium flex items-center gap-2 tabular-nums">
              <Navigation className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                ~{distanceKm} km from {selectedDestination.name} (sample estimate)
              </span>
            </p>

            <p className="mt-5 text-sm sm:text-base text-slate-700 leading-relaxed">
              {property.description}
            </p>

            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500">Room Options</p>
                <p className="mt-1 text-sm font-semibold text-[#0F1E36]">
                  {property.roomTypes.join(', ')}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Security Deposit</p>
                <p className="mt-1 text-sm font-semibold text-[#0F1E36] tabular-nums">
                  {formatINR(property.securityDeposit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p
                  className={`mt-1 text-sm font-semibold ${
                    property.availability === 'Available'
                      ? 'text-emerald-700'
                      : property.availability === 'Limited Rooms'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {property.availability}
                </p>
              </div>
            </div>
          </div>

          {/* Smart Price Insights Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F1E36] flex items-center gap-2">
                {priceInsight.status === 'below' ? (
                  <TrendingDown className="w-5 h-5 text-emerald-700" />
                ) : (
                  <TrendingUp className="w-5 h-5 text-sky-700" />
                )}
                <span>Smart Price Insights</span>
              </h2>
              <span className="text-[11px] font-medium text-slate-500">
                Demo Statistics · {priceInsight.sampleSize} sample listings
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
              <div>
                <p className="text-xs text-slate-500">This Listing</p>
                <p className="mt-0.5 text-xl font-bold text-[#0F1E36] tabular-nums">
                  {formatINR(property.monthlyRent)}/mo
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{priceInsight.scopeLabel} Avg</p>
                <p className="mt-0.5 text-xl font-bold text-slate-800 tabular-nums">
                  {formatINR(priceInsight.avgRent)}/mo
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Price Position</p>
                <p
                  className={`mt-0.5 text-sm font-bold tabular-nums ${
                    priceInsight.status === 'below'
                      ? 'text-emerald-700'
                      : priceInsight.status === 'above'
                        ? 'text-amber-700'
                        : 'text-sky-700'
                  }`}
                >
                  {priceInsight.status === 'below'
                    ? `${Math.abs(priceInsight.diffPercent)}% Below Sample Avg (${formatINR(Math.abs(priceInsight.diffAmount))} less)`
                    : priceInsight.status === 'above'
                      ? `${priceInsight.diffPercent}% Above Sample Avg (+${formatINR(priceInsight.diffAmount)})`
                      : `Near Local Sample Average`}
                </p>
              </div>
            </div>
          </div>

          {/* Amenities & Facilities */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-[#0F1E36]">Amenities & Facilities</h2>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {property.facilities.map((fac) => (
                <div
                  key={fac}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-800"
                >
                  <CheckCircle2 className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>{fac}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Monthly Expense Calculator */}
          <ExpenseCalculator
            initialRent={property.monthlyRent}
            foodIncluded={property.foodIncluded}
            compact
          />

          {/* Food, Security, House Rules */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <h3 className="text-base font-bold text-[#0F1E36] flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-sky-700" />
                  <span>Food & Dining</span>
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {property.foodDetails}
                </p>
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F1E36] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-700" />
                  <span>Safety & Security</span>
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {property.securityDetails}
                </p>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-100">
              <h3 className="text-base font-bold text-[#0F1E36]">House Rules</h3>
              <ul className="mt-2.5 space-y-1.5 text-sm text-slate-600 list-disc pl-5">
                {property.houseRules.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>

            {/* Anti-Scam Safety Advisory */}
            <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Tenant Safety & Anti-Scam Advisory</span>
              </p>
              <p className="leading-relaxed">
                Never transfer booking tokens, ID proofs, or security deposits online before visiting
                the property in person and verifying the caretaker or owner’s identity. Use the
                Report Listing button if anyone asks for advance UPI payments before a visit.
              </p>
            </div>
          </div>

          {/* Location Map */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-[#0F1E36] mb-1">Location & Commute Map</h2>
            <p className="text-xs text-slate-500 mb-4">
              Showing {property.name} relative to {selectedDestination.name}.
            </p>
            <RentalMap
              properties={[property]}
              destination={selectedDestination}
              onSelectProperty={() => {}}
              heightClass="h-[300px]"
            />
          </div>

          {/* Student Reviews + Moderation */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F1E36]">
                Student Reviews ({visibleReviews.length})
              </h2>
              <span className="text-xs text-slate-500">Moderated for authenticity</span>
            </div>

            <div className="mt-4 space-y-5">
              {visibleReviews.map((rev) => (
                <div key={rev.id} className="pb-4 border-b border-slate-100 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[#0F1E36]">{rev.author}</p>
                        {rev.status === 'pending' && (
                          <span className="text-[11px] font-semibold text-amber-700">
                            · Pending Admin Moderation
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {rev.role} · {rev.date}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      {rev.rating.toFixed(1)}
                    </span>
                  </div>

                  {rev.categories && (
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                      <span>Cleanliness: {rev.categories.cleanliness}/5</span>
                      <span>Food: {rev.categories.food}/5</span>
                      <span>Facilities: {rev.categories.facilities}/5</span>
                      <span>Owner: {rev.categories.ownerBehaviour}/5</span>
                    </div>
                  )}

                  <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>
                </div>
              ))}
            </div>

            {/* Review Submission (Authenticated Users Only) */}
            <div className="mt-6 pt-5 border-t border-slate-200">
              <h3 className="text-sm font-bold text-[#0F1E36] mb-3">
                Write a Student Review
              </h3>
              {!user ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>
                      Only signed-in users can submit categorized reviews (queued for moderation).
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('auth')}
                    className="px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] whitespace-nowrap cursor-pointer"
                  >
                    Sign In to Review
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAddReview} className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: 'Cleanliness', val: cleanliness, set: setCleanliness },
                      { label: 'Food', val: foodRating, set: setFoodRating },
                      { label: 'Facilities', val: facilitiesRating, set: setFacilitiesRating },
                      { label: 'Owner', val: ownerRating, set: setOwnerRating },
                      { label: 'Overall', val: overallRating, set: setOverallRating },
                    ].map((cat) => (
                      <div key={cat.label}>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {cat.label}
                        </label>
                        <select
                          value={cat.val}
                          onChange={(e) => cat.set(Number(e.target.value))}
                          className="w-full h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value={5}>5 — Great</option>
                          <option value={4}>4 — Good</option>
                          <option value={3}>3 — Fair</option>
                          <option value={2}>2 — Poor</option>
                          <option value={1}>1 — Bad</option>
                        </select>
                      </div>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={`Reviewing as ${user.name}: Share your experience on cleanliness, food, facilities, and owner behaviour...`}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] cursor-pointer"
                  >
                    Submit Review for Moderation
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Right Owner Contact & Visit Scheduling Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <p className="text-xs text-slate-500">Monthly Rent</p>
            <p className="mt-1 text-3xl font-extrabold text-[#0F1E36] tabular-nums">
              {formatINR(property.monthlyRent)}
              <span className="text-sm font-normal text-slate-500">/month</span>
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Deposit: {formatINR(property.securityDeposit)} · Zero Brokerage
            </p>

            <div className="mt-5 pt-5 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-500">Owner Details (Sample Data)</p>
                {property.ownerVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Owner
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                    <Clock className="w-3.5 h-3.5" />
                    Unverified
                  </span>
                )}
              </div>
              <p className="mt-1 text-base font-bold text-[#0F1E36]">{property.ownerName}</p>
              <p className="mt-0.5 text-xs text-slate-600 tabular-nums">{property.ownerPhone}</p>
              <p className="text-xs text-slate-500">{property.ownerEmail}</p>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setVisitOpen((prev) => !prev)}
                className="w-full py-3 px-4 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-sky-300" />
                <span>Schedule Property Visit</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${property.ownerWhatsapp}`}
                  onClick={(e) => {
                    e.preventDefault();
                    showToast(`Sample call dialer: ${property.ownerPhone}`, 'info');
                  }}
                  className="py-2.5 px-3 bg-sky-50 hover:bg-sky-100 text-[#0F1E36] border border-sky-200 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Owner</span>
                </a>
                <a
                  href={`https://wa.me/${property.ownerWhatsapp}?text=${encodeURIComponent(
                    `Hi, I am interested in ${property.name} listed on Smart Rental Finder.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            {visitOpen && (
              <form
                onSubmit={handleScheduleVisit}
                className="mt-5 pt-5 border-t border-slate-200 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F1E36]">Request Date & Time Slot</p>
                {!user && (
                  <>
                    <input
                      type="text"
                      value={visitName}
                      onChange={(e) => setVisitName(e.target.value)}
                      placeholder="Your Full Name"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="email"
                      value={visitEmail}
                      onChange={(e) => setVisitEmail(e.target.value)}
                      placeholder="Your Email (optional)"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Visit Date</label>
                    <input
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Time Slot</label>
                    <select
                      value={visitSlot}
                      onChange={(e) => setVisitSlot(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-[#0F1E36] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Confirm Visit Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitOpen(false)}
                    className="px-3 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
