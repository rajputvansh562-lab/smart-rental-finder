import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  Clock,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PropertyImage } from '../components/PropertyImage';
import { useApp } from '../context/AppContext';
import {
  ALL_FACILITIES,
  CITY_COORDS,
  DESTINATION_HUBS,
  IMG_APARTMENT,
  IMG_BOYS_PG,
  IMG_GIRLS_PG,
  IMG_HERO,
  IMG_HOSTEL,
  IMG_PG_STUDIO,
  SUPPORTED_CITIES,
} from '../data/mockProperties';
import {
  AvailabilityStatus,
  Facility,
  GenderPolicy,
  Property,
  PropertyType,
  RoomType,
} from '../types/rental';
import { findMatchingDestination, formatINR } from '../utils/distance';

const ROOM_OPTIONS: RoomType[] = [
  'Single Sharing',
  'Double Sharing',
  'Triple Sharing',
  'Private Room',
];

const PRESET_PHOTOS = [
  { label: 'PG Studio', src: IMG_PG_STUDIO },
  { label: 'Girls PG', src: IMG_GIRLS_PG },
  { label: 'Boys PG', src: IMG_BOYS_PG },
  { label: 'Hostel Exterior', src: IMG_HOSTEL },
  { label: '1BHK Flat', src: IMG_APARTMENT },
  { label: 'Co-Living Lounge', src: IMG_HERO },
];

export const OwnerDashboardPage: React.FC = () => {
  const {
    user,
    loginDemoUser,
    properties,
    addProperty,
    updateProperty,
    deleteProperty,
    uploadPropertyImage,
    visitRequests,
    updateVisitStatus,
    navigate,
    showToast,
  } = useApp();

  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState<string>('Bhopal');
  const [locality, setLocality] = useState('');
  const [address, setAddress] = useState('');
  const [monthlyRent, setMonthlyRent] = useState<string>('8500');
  const [securityDeposit, setSecurityDeposit] = useState<string>('8500');
  const [propertyType, setPropertyType] = useState<PropertyType>('PG');
  const [genderAllowed, setGenderAllowed] = useState<GenderPolicy>('Co-Living / Any');
  const [roomTypes, setRoomTypes] = useState<RoomType[]>(['Single Sharing', 'Double Sharing']);
  const [facilities, setFacilities] = useState<Facility[]>(['Wi-Fi', 'Security', 'Furnished Room']);
  const [availability, setAvailability] = useState<AvailabilityStatus>('Available');
  const [availableBeds, setAvailableBeds] = useState<string>('4');
  const [nearbyHub, setNearbyHub] = useState('MANIT Bhopal');
  const [foodDetails, setFoodDetails] = useState(
    '3 nutritious daily meals included with RO drinking water.'
  );
  const [description, setDescription] = useState('');
  const [ownerName, setOwnerName] = useState(user?.name || 'Sunita Deshmukh');
  const [ownerPhone, setOwnerPhone] = useState('+91 98260 00888 (Sample)');
  const [ownerEmail, setOwnerEmail] = useState(user?.email || 'owner.listing@example.com');
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([IMG_PG_STUDIO, IMG_HERO]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user && !editingId) {
      setOwnerName(user.name);
      setOwnerEmail(user.email);
    }
  }, [user?.id, user?.name, user?.email, editingId]);

  if (!user || user.role !== 'owner') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <Building2 className="w-10 h-10 text-sky-700 mx-auto" />
          <h1 className="mt-4 text-2xl font-bold text-[#0F1E36]">
            Property Owner Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-lg mx-auto">
            Sign in or register as a Property Owner to publish new PG, hostel, or rental room
            listings, upload photos, and manage room availability.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => loginDemoUser('owner')}
              className="px-5 py-2.5 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Continue as Demo Owner
            </button>
            <button
              type="button"
              onClick={() => navigate('auth')}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#0F1E36] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Register Owner Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const ownerListings = properties.filter(
    (p) => user.role === 'admin' || p.ownerId === user.id
  );
  const ownerPropertyIds = new Set(ownerListings.map((p) => p.id));
  const incomingVisits = visitRequests.filter((v) => ownerPropertyIds.has(v.propertyId));

  const toggleRoom = (room: RoomType) => {
    setRoomTypes((prev) =>
      prev.includes(room) ? prev.filter((r) => r !== room) : [...prev, room]
    );
  };

  const toggleFacility = (fac: Facility) => {
    setFacilities((prev) =>
      prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingPhoto(true);
    try {
      for (const file of Array.from(files).slice(0, 3)) {
        if (file.size > 1.5 * 1024 * 1024) {
          showToast(`${file.name} exceeds 1.5MB storage limit.`, 'error');
          continue;
        }
        try {
          const uploadedUrl = await uploadPropertyImage(file);
          setSelectedPhotos((prev) => [uploadedUrl, ...prev].slice(0, 4));
          showToast(`Uploaded ${file.name} to property storage.`, 'success');
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : `Failed to upload ${file.name}.`,
            'error'
          );
        }
      }
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCity('Bhopal');
    setLocality('');
    setAddress('');
    setMonthlyRent('8500');
    setSecurityDeposit('8500');
    setPropertyType('PG');
    setGenderAllowed('Co-Living / Any');
    setRoomTypes(['Single Sharing', 'Double Sharing']);
    setFacilities(['Wi-Fi', 'Security', 'Furnished Room']);
    setAvailability('Available');
    setAvailableBeds('4');
    setNearbyHub('MANIT Bhopal');
    setDescription('');
    setSelectedPhotos([IMG_PG_STUDIO, IMG_HERO]);
    setErrors({});
  };

  const startEdit = (prop: Property) => {
    setEditingId(prop.id);
    setName(prop.name);
    setCity(prop.city);
    setLocality(prop.locality);
    setAddress(prop.address);
    setMonthlyRent(String(prop.monthlyRent));
    setSecurityDeposit(String(prop.securityDeposit));
    setPropertyType(prop.propertyType);
    setGenderAllowed(prop.genderAllowed);
    setRoomTypes(prop.roomTypes);
    setFacilities(prop.facilities);
    setAvailability(prop.availability);
    setAvailableBeds(String(prop.availableBeds));
    setNearbyHub(prop.nearbyHub);
    setFoodDetails(prop.foodDetails);
    setDescription(prop.description);
    setOwnerName(prop.ownerName);
    setOwnerPhone(prop.ownerPhone);
    setOwnerEmail(prop.ownerEmail);
    setSelectedPhotos(prop.images);
    setErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (name.trim().length < 3) next.name = 'Property name must be at least 3 characters.';
    if (!locality.trim()) next.locality = 'Locality is required.';
    if (address.trim().length < 8) next.address = 'Please provide a complete address.';
    const rentNum = Number(monthlyRent);
    if (!rentNum || rentNum < 2000 || rentNum > 100000) {
      next.monthlyRent = 'Enter valid rent between ₹2,000 and ₹1,00,000.';
    }
    const depositNum = Number(securityDeposit);
    if (securityDeposit.trim() !== '' && (Number.isNaN(depositNum) || depositNum < 0)) {
      next.securityDeposit = 'Security deposit cannot be negative.';
    }
    const bedsNum = Number(availableBeds);
    if (availableBeds.trim() !== '' && (Number.isNaN(bedsNum) || bedsNum < 0)) {
      next.availableBeds = 'Open beds cannot be negative.';
    }
    if (roomTypes.length === 0) next.roomTypes = 'Select at least one room option.';
    if (description.trim().length < 15) {
      next.description = 'Description must be at least 15 characters.';
    }
    if (!ownerName.trim() || !ownerPhone.trim()) {
      next.owner = 'Owner name and contact phone are required.';
    }
    if (ownerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      next.ownerEmail = 'Enter a valid email address.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCityChange = (nextCity: string) => {
    setCity(nextCity);
    if (!editingId) {
      const cityHub = DESTINATION_HUBS.find((h) => h.city.toLowerCase() === nextCity.toLowerCase());
      setNearbyHub(cityHub ? cityHub.shortName : `${nextCity} Center`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      showToast('Please fix the highlighted form errors.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const matchedHub = findMatchingDestination(nearbyHub, DESTINATION_HUBS, properties);
      const baseCoords =
        matchedHub && matchedHub.city.toLowerCase() === city.toLowerCase()
          ? { lat: matchedHub.lat, lng: matchedHub.lng }
          : CITY_COORDS[city] || CITY_COORDS.Bhopal;
      const jitterLat = baseCoords.lat + (Math.random() - 0.5) * 0.008;
      const jitterLng = baseCoords.lng + (Math.random() - 0.5) * 0.008;

      if (editingId) {
        const existingProp = properties.find((p) => p.id === editingId);
        const locationChanged =
          existingProp &&
          (existingProp.city !== city ||
            existingProp.nearbyHub.toLowerCase() !== nearbyHub.trim().toLowerCase());

        await updateProperty(editingId, {
          name: name.trim(),
          city,
          locality: locality.trim(),
          address: address.trim(),
          ...(locationChanged
            ? { lat: Number(jitterLat.toFixed(4)), lng: Number(jitterLng.toFixed(4)) }
            : {}),
          monthlyRent: Number(monthlyRent),
          securityDeposit:
            securityDeposit.trim() !== '' ? Math.max(0, Number(securityDeposit)) : Number(monthlyRent),
          propertyType,
          genderAllowed,
          roomTypes,
          facilities,
          foodIncluded: facilities.includes('Food Included'),
          foodDetails: foodDetails.trim(),
          availability,
          availableBeds:
            availableBeds.trim() !== '' ? Math.max(0, Number(availableBeds)) : 1,
          nearbyHub: nearbyHub.trim() || `${city} Center`,
          description: description.trim(),
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim(),
          ownerEmail: ownerEmail.trim(),
          images: selectedPhotos.length > 0 ? selectedPhotos : [IMG_PG_STUDIO],
        });
        resetForm();
        return;
      }

      const { property, duplicateFound } = await addProperty({
        name: name.trim(),
        city,
        locality: locality.trim(),
        address: address.trim(),
        lat: Number(jitterLat.toFixed(4)),
        lng: Number(jitterLng.toFixed(4)),
        monthlyRent: Number(monthlyRent),
        securityDeposit: Number(securityDeposit) || Number(monthlyRent),
        propertyType,
        roomTypes,
        genderAllowed,
        foodIncluded: facilities.includes('Food Included'),
        foodDetails: foodDetails.trim(),
        facilities,
        images: selectedPhotos.length > 0 ? selectedPhotos : [IMG_PG_STUDIO],
        ownerId: user.id,
        ownerName: ownerName.trim(),
        ownerPhone: ownerPhone.trim(),
        ownerWhatsapp: ownerPhone.replace(/\D/g, '') || '919826000888',
        ownerEmail: ownerEmail.trim(),
        availability,
        availableBeds: Number(availableBeds) || 3,
        nearbyHub: nearbyHub.trim() || `${city} Center`,
        description: description.trim(),
        houseRules: ['Valid student or employment ID required at check-in', '1-month prior move-out notice'],
        securityDetails: 'CCTV at building entrance and verified caretaker support.',
        featured: false,
      });
      if (property) {
        setDuplicateAlert(
          duplicateFound
            ? `Duplicate Alert: "${name.trim()}" matches an existing listing name or address in ${city}. It has been queued for Admin verification.`
            : null
        );
        resetForm();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold text-sky-700">Owner Portal · {user.name}</p>
          <h1 className="mt-1 text-3xl font-bold text-[#0F1E36] tracking-tight">
            List & Manage Your Rental Properties
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            New listings publish as Pending Verification until reviewed by an Admin, and undergo automatic duplicate checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('explore')}
          className="px-4 py-2 text-xs font-semibold text-[#0F1E36] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap cursor-pointer"
        >
          View Live Marketplace
        </button>
      </div>

      {duplicateAlert && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{duplicateAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setDuplicateAlert(null)}
            className="text-amber-700 hover:text-amber-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Add / Edit Property Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-lg font-bold text-[#0F1E36]">
              {editingId ? 'Edit Property Listing' : 'Add New Property'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Property Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lakeview Executive PG"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
              <select
                value={city}
                onChange={(e) => handleCityChange(e.target.value)}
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
                Locality / Area *
              </label>
              <input
                type="text"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="e.g. MP Nagar Zone II"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
              {errors.locality && <p className="mt-1 text-xs text-rose-600">{errors.locality}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Complete Address *
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Plot/House number, Street, Landmark, PIN"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
              {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Rent (₹) *
              </label>
              <input
                type="number"
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
              {errors.monthlyRent && (
                <p className="mt-1 text-xs text-rose-600">{errors.monthlyRent}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Security Deposit (₹)
              </label>
              <input
                type="number"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
              {errors.securityDeposit && (
                <p className="mt-1 text-xs text-rose-600">{errors.securityDeposit}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Property Type
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PG">PG</option>
                <option value="Hostel">Hostel</option>
                <option value="Rental Room">Rental Room</option>
                <option value="Apartment">Apartment</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resident Policy
              </label>
              <select
                value={genderAllowed}
                onChange={(e) => setGenderAllowed(e.target.value as GenderPolicy)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Co-Living / Any">Co-Living / Any</option>
                <option value="Girls Only">Girls Only</option>
                <option value="Boys Only">Boys Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nearby College / IT Hub
              </label>
              <input
                type="text"
                list="owner-hub-options"
                value={nearbyHub}
                onChange={(e) => setNearbyHub(e.target.value)}
                placeholder="e.g. MANIT Bhopal"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
              <datalist id="owner-hub-options">
                {DESTINATION_HUBS.map((h) => (
                  <option key={h.id} value={h.shortName}>
                    {h.city}
                  </option>
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Availability
                </label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                  className="w-full h-10 px-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Available">Available</option>
                  <option value="Limited Rooms">Limited Rooms</option>
                  <option value="Full">Full</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Open Beds
                </label>
                <input
                  type="number"
                  min={0}
                  value={availableBeds}
                  onChange={(e) => setAvailableBeds(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
                {errors.availableBeds && (
                  <p className="mt-1 text-xs text-rose-600">{errors.availableBeds}</p>
                )}
              </div>
            </div>
          </div>

          {/* Room Sharing Options */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Room-Sharing Options *
            </label>
            <div className="flex flex-wrap gap-2">
              {ROOM_OPTIONS.map((room) => {
                const active = roomTypes.includes(room);
                return (
                  <button
                    key={room}
                    type="button"
                    onClick={() => toggleRoom(room)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1 cursor-pointer ${
                      active
                        ? 'bg-[#0F1E36] text-white border-[#0F1E36]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{room}</span>
                  </button>
                );
              })}
            </div>
            {errors.roomTypes && <p className="mt-1 text-xs text-rose-600">{errors.roomTypes}</p>}
          </div>

          {/* Facilities */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Available Facilities
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_FACILITIES.map((fac) => {
                const active = facilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1 cursor-pointer ${
                      active
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{fac}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photos */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Property Photographs (Upload or Choose Sample Gallery)
            </label>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <label className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingPhoto ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <span className="text-xs text-slate-500">or pick sample room photos:</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PRESET_PHOTOS.map((item) => {
                const active = selectedPhotos.includes(item.src);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      setSelectedPhotos((prev) =>
                        prev.includes(item.src)
                          ? prev.filter((s) => s !== item.src)
                          : [...prev, item.src].slice(0, 4)
                      )
                    }
                    className={`rounded-lg overflow-hidden border-2 text-left cursor-pointer ${
                      active ? 'border-[#0F1E36]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <div className="aspect-[4/3]">
                      <PropertyImage src={item.src} alt={item.label} className="w-full h-full object-cover" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Property Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe room layout, commute distance, study environment, and nearby amenities..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-rose-600">{errors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Owner Name *
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sample Contact *
              </label>
              <input
                type="text"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Owner Email
              </label>
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
              {errors.ownerEmail && (
                <p className="mt-1 text-xs text-rose-600">{errors.ownerEmail}</p>
              )}
            </div>
          </div>
          {errors.owner && <p className="text-xs text-rose-600">{errors.owner}</p>}

          <button
            type="submit"
            disabled={submitting || uploadingPhoto}
            className="w-full py-3 px-5 bg-[#0F1E36] hover:bg-[#162b4d] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {submitting
                ? 'Saving...'
                : editingId
                  ? 'Save Listing Changes'
                  : 'Publish Property Listing'}
            </span>
          </button>
        </form>

        {/* Owner's Active Listings */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <h2 className="text-lg font-bold text-[#0F1E36]">
              Your Active Listings ({ownerListings.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update availability status, edit details, or remove listings anytime.
            </p>
          </div>

          {ownerListings.map((prop) => (
            <div
              key={prop.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3"
            >
              <div className="flex gap-3.5">
                <div className="w-24 aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 shrink-0">
                  <PropertyImage src={prop.images[0]} alt={prop.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-bold text-[#0F1E36] truncate">{prop.name}</h3>
                  <p className="text-xs text-slate-500 truncate">
                    {prop.locality}, {prop.city}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#0F1E36] tabular-nums">
                    {formatINR(prop.monthlyRent)}/mo
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    {prop.verificationStatus === 'verified' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    ) : prop.verificationStatus === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Unverified / Declined
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Verification
                      </span>
                    )}
                    {prop.duplicateSuspected && (
                      <span className="font-semibold text-rose-600">· Duplicate Flagged</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <select
                  value={prop.availability}
                  onChange={(e) =>
                    updateProperty(prop.id, {
                      availability: e.target.value as AvailabilityStatus,
                    })
                  }
                  aria-label={`Availability for ${prop.name}`}
                  className="h-8 px-2.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Available">Available</option>
                  <option value="Limited Rooms">Limited Rooms</option>
                  <option value="Full">Full</option>
                </select>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(prop)}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProperty(prop.id)}
                    className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Incoming Visit Requests Panel */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#0F1E36] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-700" />
              <span>Property Visit Requests ({incomingVisits.length})</span>
            </h2>

            {incomingVisits.length === 0 ? (
              <p className="text-xs text-slate-500">
                No scheduled visits for your properties yet.
              </p>
            ) : (
              <div className="space-y-3">
                {incomingVisits.map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#0F1E36]">{v.propertyName}</p>
                        <p className="text-[11px] text-slate-600">
                          {v.tenantName} · {v.visitDate} ({v.timeSlot})
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold capitalize ${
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
                    {v.notes && <p className="text-[11px] text-slate-600">{v.notes}</p>}
                    {v.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => updateVisitStatus(v.id, 'approved')}
                          className="px-3 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer"
                        >
                          Approve Visit
                        </button>
                        <button
                          type="button"
                          onClick={() => updateVisitStatus(v.id, 'rejected')}
                          className="px-3 py-1 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
