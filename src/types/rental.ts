export type PropertyType = 'PG' | 'Hostel' | 'Rental Room' | 'Apartment';

export type RoomType =
  | 'Single Sharing'
  | 'Double Sharing'
  | 'Triple Sharing'
  | 'Private Room';

export type GenderPolicy = 'Boys Only' | 'Girls Only' | 'Co-Living / Any';

export type AvailabilityStatus = 'Available' | 'Limited Rooms' | 'Full';

export type VerificationStatus = 'verified' | 'pending' | 'rejected';

export type LanguageCode = 'en' | 'hi';

export type Facility =
  | 'Wi-Fi'
  | 'Food Included'
  | 'AC'
  | 'Laundry'
  | 'Parking'
  | 'Security'
  | 'CCTV'
  | 'Power Backup'
  | 'Attached Bathroom'
  | 'Furnished Room';

export interface ReviewCategoryRatings {
  cleanliness: number;
  food: number;
  facilities: number;
  ownerBehaviour: number;
  overall: number;
}

export interface PropertyReview {
  id: string;
  author: string;
  authorId?: string;
  role: string;
  rating: number;
  categories?: ReviewCategoryRatings;
  comment: string;
  date: string;
  status?: 'approved' | 'pending' | 'rejected';
}

export interface Property {
  id: string;
  name: string;
  city: string;
  locality: string;
  address: string;
  lat: number;
  lng: number;
  monthlyRent: number;
  securityDeposit: number;
  propertyType: PropertyType;
  roomTypes: RoomType[];
  genderAllowed: GenderPolicy;
  foodIncluded: boolean;
  foodDetails: string;
  facilities: Facility[];
  images: string[];
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  ownerWhatsapp: string;
  ownerEmail: string;
  ownerVerified: boolean;
  verificationStatus: VerificationStatus;
  verificationNotes?: string;
  duplicateSuspected?: boolean;
  rating: number;
  reviewCount: number;
  availability: AvailabilityStatus;
  availableBeds: number;
  nearbyHub: string;
  description: string;
  houseRules: string[];
  securityDetails: string;
  reviews: PropertyReview[];
  featured?: boolean;
  createdAt: string;
}

export interface DestinationHub {
  id: string;
  name: string;
  shortName: string;
  city: string;
  category: 'College' | 'Workplace' | 'Transit Hub';
  lat: number;
  lng: number;
}

export type SortOption = 'nearest' | 'rent-asc' | 'rent-desc' | 'rating-desc';

export interface SearchFilters {
  query: string;
  city: string;
  locality: string;
  minBudget: number;
  maxBudget: number;
  maxDistanceKm: number | null;
  propertyTypes: PropertyType[];
  roomTypes: RoomType[];
  genderFilter: 'All' | GenderPolicy;
  facilities: Facility[];
  verifiedOnly: boolean;
  sortBy: SortOption;
}

export interface RecommendationPreferences {
  city: string;
  locality: string;
  maxBudget: number;
  maxDistanceKm: number;
  propertyType: 'Any' | PropertyType;
  roomType: 'Any' | RoomType;
  requiredFacilities: Facility[];
  foodPreference: 'Any' | 'Food Included' | 'Self-Cooking / Optional';
  genderPreference: 'Any' | 'Male' | 'Female';
  destinationName: string;
  destinationLat?: number;
  destinationLng?: number;
}

export interface RecommendationResultItem {
  propertyId: string;
  matchPercentage: number;
  distanceKm: number;
  reason: string;
  highlights: string[];
  breakdown: {
    budgetScore: number;
    distanceScore: number;
    facilityScore: number;
    typeScore: number;
    preferenceScore: number;
  };
}

export interface RecommendationResponse {
  source: 'gemini' | 'rule-based' | 'rule-based-fallback';
  model?: string;
  fallbackReason?: string;
  summary: string;
  recommendations: RecommendationResultItem[];
}

export type UserRole = 'student' | 'owner' | 'admin';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  preferredCity: string;
  collegeOrCompany: string;
  monthlyBudget: number;
}

export interface SearchHistoryEntry {
  id: string;
  label: string;
  city: string;
  destination: string;
  maxBudget: number;
  timestamp: string;
}

export interface RoommateProfile {
  id: string;
  displayName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Any';
  occupation: string;
  institutionOrCompany: string;
  city: string;
  preferredLocality: string;
  maxBudget: number;
  roomSharingPreference: RoomType;
  lifestyleTags: string[];
  dietPreference: 'Vegetarian' | 'Non-Vegetarian' | 'Flexible';
  sleepSchedule: 'Early Bird' | 'Night Owl' | 'Flexible';
  cleanliness: 'Very Neat' | 'Organized' | 'Relaxed';
  hobbies: string[];
  bio: string;
  moveInMonth: string;
  avatarBg?: string;
  isDemo: boolean;
}

export interface RoommateConnectionRequest {
  id: string;
  targetProfileId: string;
  targetName: string;
  senderProfileId?: string;
  senderName: string;
  senderCollege?: string;
  senderLocality?: string;
  senderBudget?: number;
  direction: 'sent' | 'incoming';
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface RentMateMatchedItem {
  propertyId: string;
  reason: string;
}

export interface RentMateMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  matchedItems?: RentMateMatchedItem[];
  followUpQuestion?: string;
  source?: string;
  timestamp: string;
}

export interface ExpenseBreakdown {
  rent: number;
  food: number;
  electricity: number;
  wifi: number;
  laundry: number;
  transport: number;
  maintenance: number;
  other: number;
}

export interface VisitRequest {
  id: string;
  propertyId: string;
  propertyName: string;
  ownerId: string;
  tenantId: string;
  tenantName: string;
  tenantEmail: string;
  visitDate: string;
  timeSlot: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface PropertyReport {
  id: string;
  propertyId: string;
  propertyName: string;
  reason: string;
  details: string;
  reportedBy: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export type PageRoute =
  | 'home'
  | 'explore'
  | 'property'
  | 'compare'
  | 'recommendations'
  | 'roommates'
  | 'calculator'
  | 'owner'
  | 'admin'
  | 'auth'
  | 'profile'
  | 'about'
  | 'contact';
