import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  DEMO_ROOMMATE_PROFILES,
  DESTINATION_HUBS,
  INITIAL_PROPERTIES,
  INITIAL_ROOMMATE_REQUESTS,
} from '../data/mockProperties';
import {
  auth,
  authFetch,
  logOutFirebase,
  setMemorySessionToken,
  signInWithGoogle,
} from '../lib/firebase';
import {
  DestinationHub,
  LanguageCode,
  PageRoute,
  Property,
  PropertyReport,
  PropertyReview,
  RoommateConnectionRequest,
  RoommateProfile,
  SearchFilters,
  SearchHistoryEntry,
  UserProfile,
  UserRole,
  VerificationStatus,
  VisitRequest,
} from '../types/rental';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  route: PageRoute;
  selectedPropertyId: string | null;
  navigate: (route: PageRoute, propertyId?: string) => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  properties: Property[];
  refreshProperties: (customParams?: URLSearchParams) => Promise<void>;
  addProperty: (
    prop: Omit<
      Property,
      | 'id'
      | 'createdAt'
      | 'rating'
      | 'reviewCount'
      | 'reviews'
      | 'ownerVerified'
      | 'verificationStatus'
      | 'duplicateSuspected'
    >
  ) => Promise<{ property: Property | null; duplicateFound: boolean }>;
  updateProperty: (id: string, patch: Partial<Property>) => Promise<void>;
  deleteProperty: (id: string) => Promise<void>;
  uploadPropertyImage: (file: File) => Promise<string>;
  verifyProperty: (id: string, status: VerificationStatus, notes?: string) => Promise<void>;
  addPropertyReview: (
    propertyId: string,
    review: Omit<PropertyReview, 'id' | 'date' | 'status'>
  ) => Promise<void>;
  moderateReview: (
    propertyId: string,
    reviewId: string,
    decision: 'approved' | 'rejected'
  ) => Promise<void>;
  filters: SearchFilters;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilters>>;
  resetFilters: () => void;
  selectedDestination: DestinationHub;
  setSelectedDestination: (hub: DestinationHub) => void;
  destinationQuery: string;
  setDestinationQuery: (q: string) => void;
  favorites: string[];
  toggleFavorite: (propertyId: string) => Promise<void>;
  compareIds: string[];
  toggleCompare: (propertyId: string) => void;
  removeFromCompare: (propertyId: string) => void;
  clearCompare: () => void;
  recentlyViewed: string[];
  markViewed: (propertyId: string) => void;
  searchHistory: SearchHistoryEntry[];
  addSearchHistory: (entry: Omit<SearchHistoryEntry, 'id' | 'timestamp'>) => void;
  clearSearchHistory: () => void;
  visitRequests: VisitRequest[];
  scheduleVisit: (req: Omit<VisitRequest, 'id' | 'status' | 'createdAt'>) => Promise<void>;
  updateVisitStatus: (visitId: string, status: 'approved' | 'rejected') => Promise<void>;
  reports: PropertyReport[];
  submitPropertyReport: (
    report: Omit<PropertyReport, 'id' | 'status' | 'createdAt'>
  ) => Promise<void>;
  resolveReport: (reportId: string) => Promise<void>;
  roommateProfiles: RoommateProfile[];
  addRoommateProfile: (profile: Omit<RoommateProfile, 'id' | 'isDemo'>) => Promise<void>;
  myRoommateProfile: RoommateProfile | null;
  saveMyRoommateProfile: (profile: Omit<RoommateProfile, 'id' | 'isDemo'>) => Promise<void>;
  shortlistedRoommates: string[];
  toggleShortlistRoommate: (profileId: string) => void;
  roommateConnections: RoommateConnectionRequest[];
  sendRoommateRequest: (targetProfileId: string, targetName: string, message: string) => Promise<void>;
  respondRoommateRequest: (requestId: string, decision: 'accepted' | 'rejected') => Promise<void>;
  aiAssistantOpen: boolean;
  setAiAssistantOpen: (open: boolean) => void;
  registeredUsers: UserProfile[];
  user: UserProfile | null;
  adminConfigured: boolean;
  loginDemoUser: (role: UserRole, name?: string, email?: string) => Promise<boolean>;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  loginWithGoogle: (requestedRole?: 'student' | 'owner') => Promise<UserProfile | null>;
  loginAdminWithPasscode: (passcode: string) => Promise<boolean>;
  registerUser: (profile: Omit<UserProfile, 'id'> & { password?: string }) => Promise<boolean>;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  query: '',
  city: 'All',
  locality: '',
  minBudget: 2000,
  maxBudget: 20000,
  maxDistanceKm: null,
  propertyTypes: [],
  roomTypes: [],
  genderFilter: 'All',
  facilities: [],
  verifiedOnly: false,
  sortBy: 'nearest',
};

const UI_STORAGE_KEYS = {
  compare: 'srf_compare_v1',
  recent: 'srf_recent_v1',
  history: 'srf_history_v1',
  rmShortlist: 'srf_rm_shortlist_v1',
  lang: 'srf_lang_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<PageRoute>('home');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [language, setLanguage] = useState<LanguageCode>(() =>
    readJson<LanguageCode>(UI_STORAGE_KEYS.lang, 'en')
  );

  const [properties, setProperties] = useState<Property[]>(INITIAL_PROPERTIES);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [selectedDestination, setSelectedDestination] = useState<DestinationHub>(
    DESTINATION_HUBS[0]
  );
  const [destinationQuery, setDestinationQuery] = useState<string>(DESTINATION_HUBS[0].shortName);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readJson<string[]>(UI_STORAGE_KEYS.compare, ['prop-bpl-01', 'prop-bpl-02'])
  );
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() =>
    readJson<string[]>(UI_STORAGE_KEYS.recent, [])
  );
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(() =>
    readJson<SearchHistoryEntry[]>(UI_STORAGE_KEYS.history, [])
  );
  const [visitRequests, setVisitRequests] = useState<VisitRequest[]>([]);
  const [reports, setReports] = useState<PropertyReport[]>([]);
  const [roommateProfiles, setRoommateProfiles] = useState<RoommateProfile[]>(
    DEMO_ROOMMATE_PROFILES
  );
  const [myRoommateProfile, setMyRoommateProfile] = useState<RoommateProfile | null>(null);
  const [shortlistedRoommates, setShortlistedRoommates] = useState<string[]>(() =>
    readJson<string[]>(UI_STORAGE_KEYS.rmShortlist, ['rm-01'])
  );
  const [roommateConnections, setRoommateConnections] = useState<RoommateConnectionRequest[]>(
    INITIAL_ROOMMATE_REQUESTS
  );
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORAGE_KEYS.lang, JSON.stringify(language));
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORAGE_KEYS.compare, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORAGE_KEYS.recent, JSON.stringify(recentlyViewed));
    } catch {
      // ignore
    }
  }, [recentlyViewed]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORAGE_KEYS.history, JSON.stringify(searchHistory));
    } catch {
      // ignore
    }
  }, [searchHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_STORAGE_KEYS.rmShortlist, JSON.stringify(shortlistedRoommates));
    } catch {
      // ignore
    }
  }, [shortlistedRoommates]);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshProperties = useCallback(async (customParams?: URLSearchParams) => {
    try {
      const qs = customParams && customParams.toString() ? `?${customParams.toString()}` : '';
      const res = await authFetch(`/api/properties${qs}`);
      if (res.ok) {
        const data = (await res.json()) as { properties?: Property[] };
        if (Array.isArray(data.properties)) {
          setProperties(data.properties);
        }
      }
    } catch {
      // Keep current list on transient network error
    }
  }, []);

  const refreshRoommates = useCallback(async () => {
    try {
      const res = await authFetch('/api/roommates');
      if (res.ok) {
        const data = (await res.json()) as {
          roommates?: RoommateProfile[];
          myRoommateProfile?: RoommateProfile | null;
          connections?: RoommateConnectionRequest[];
        };
        if (Array.isArray(data.roommates)) setRoommateProfiles(data.roommates);
        if (data.myRoommateProfile !== undefined) setMyRoommateProfile(data.myRoommateProfile);
        if (Array.isArray(data.connections)) setRoommateConnections(data.connections);
      }
    } catch {
      // ignore
    }
  }, []);

  const hydrateUserData = useCallback(
    async (activeUser: UserProfile | null) => {
      await Promise.all([refreshProperties(), refreshRoommates()]);
      if (!activeUser) {
        setFavorites([]);
        setVisitRequests([]);
        setReports([]);
        setRegisteredUsers([]);
        return;
      }

      try {
        const [favRes, visitRes] = await Promise.all([
          authFetch('/api/favorites'),
          authFetch('/api/visits'),
        ]);
        if (favRes.ok) {
          const favData = (await favRes.json()) as { favorites?: string[] };
          if (Array.isArray(favData.favorites)) setFavorites(favData.favorites);
        }
        if (visitRes.ok) {
          const visitData = (await visitRes.json()) as { visits?: VisitRequest[] };
          if (Array.isArray(visitData.visits)) setVisitRequests(visitData.visits);
        }
        if (activeUser.role === 'admin') {
          const admRes = await authFetch('/api/admin/bootstrap');
          if (admRes.ok) {
            const adm = (await admRes.json()) as {
              registeredUsers?: UserProfile[];
              reports?: PropertyReport[];
              visitRequests?: VisitRequest[];
              properties?: Property[];
            };
            if (Array.isArray(adm.registeredUsers)) setRegisteredUsers(adm.registeredUsers);
            if (Array.isArray(adm.reports)) setReports(adm.reports);
            if (Array.isArray(adm.visitRequests)) setVisitRequests(adm.visitRequests);
            if (Array.isArray(adm.properties)) setProperties(adm.properties);
          }
        }
      } catch {
        // ignore
      }
    },
    [refreshProperties, refreshRoommates]
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const meRes = await authFetch('/api/auth/me');
        if (meRes.ok && active) {
          const meData = (await meRes.json()) as {
            user?: UserProfile | null;
            adminConfigured?: boolean;
          };
          setAdminConfigured(Boolean(meData.adminConfigured));
          if (meData.user) {
            setUser(meData.user);
            await hydrateUserData(meData.user);
            return;
          }
        }
      } catch {
        // ignore
      }
      if (active) {
        await hydrateUserData(null);
      }
    };
    bootstrap();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active || !fbUser) return;
      try {
        const res = await authFetch('/api/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({}),
        });
        if (res.ok && active) {
          const data = (await res.json()) as { user?: UserProfile };
          if (data.user) {
            setUser(data.user);
            await hydrateUserData(data.user);
          }
        }
      } catch {
        // ignore
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [hydrateUserData]);

  const navigate = (nextRoute: PageRoute, propertyId?: string) => {
    setRoute(nextRoute);
    if (propertyId) {
      setSelectedPropertyId(propertyId);
      setRecentlyViewed((prev) => [propertyId, ...prev.filter((id) => id !== propertyId)].slice(0, 8));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const markViewed = (propertyId: string) => {
    setRecentlyViewed((prev) => [propertyId, ...prev.filter((id) => id !== propertyId)].slice(0, 8));
  };

  const uploadPropertyImage = async (file: File): Promise<string> => {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read image'));
      };
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(file);
    });

    const res = await authFetch('/api/storage/property-images', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type || 'image/jpeg',
        dataBase64,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Failed to upload image to storage.');
    }
    return data.url;
  };

  const addProperty: AppContextValue['addProperty'] = async (prop) => {
    try {
      const res = await authFetch('/api/properties', {
        method: 'POST',
        body: JSON.stringify(prop),
      });
      const data = (await res.json()) as {
        property?: Property;
        duplicateFound?: boolean;
        error?: string;
      };
      if (!res.ok || !data.property) {
        showToast(data.error || 'Failed to publish property listing.', 'error');
        return { property: null, duplicateFound: false };
      }

      setProperties((prev) => [data.property!, ...prev]);
      if (data.duplicateFound) {
        showToast(
          `"${data.property.name}" saved as Pending Verification (duplicate alert flagged for Admin review).`,
          'info'
        );
      } else {
        showToast(
          `"${data.property.name}" saved to PostgreSQL as Pending Verification!`,
          'success'
        );
      }
      return { property: data.property, duplicateFound: Boolean(data.duplicateFound) };
    } catch {
      showToast('Network error publishing property.', 'error');
      return { property: null, duplicateFound: false };
    }
  };

  const updateProperty = async (id: string, patch: Partial<Property>) => {
    try {
      const res = await authFetch(`/api/properties/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { property?: Property; error?: string };
      if (!res.ok || !data.property) {
        showToast(data.error || 'Failed to update property.', 'error');
        return;
      }
      setProperties((prev) => prev.map((p) => (p.id === id ? data.property! : p)));
      showToast('Property listing updated.', 'success');
    } catch {
      showToast('Network error updating property.', 'error');
    }
  };

  const deleteProperty = async (id: string) => {
    try {
      const res = await authFetch(`/api/properties/${id}`, { method: 'DELETE' });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Unable to delete property.', 'error');
        return;
      }
      setProperties((prev) => prev.filter((p) => p.id !== id));
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      setFavorites((prev) => prev.filter((fid) => fid !== id));
      showToast('Property listing removed.', 'info');
    } catch {
      showToast('Network error deleting property.', 'error');
    }
  };

  const verifyProperty = async (id: string, status: VerificationStatus, notes?: string) => {
    try {
      const res = await authFetch(`/api/admin/properties/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes }),
      });
      const data = (await res.json()) as { property?: Property; error?: string };
      if (!res.ok || !data.property) {
        showToast(data.error || 'Admin verification failed.', 'error');
        return;
      }
      setProperties((prev) => prev.map((p) => (p.id === id ? data.property! : p)));
      showToast(
        status === 'verified'
          ? 'Property & Owner marked as Verified.'
          : 'Property verification status updated.',
        status === 'verified' ? 'success' : 'info'
      );
    } catch {
      showToast('Network error updating verification status.', 'error');
    }
  };

  const addPropertyReview = async (
    propertyId: string,
    review: Omit<PropertyReview, 'id' | 'date' | 'status'>
  ) => {
    if (!user) {
      showToast('Please sign in to submit a verified student review.', 'error');
      navigate('auth');
      return;
    }
    try {
      const res = await authFetch(`/api/properties/${propertyId}/reviews`, {
        method: 'POST',
        body: JSON.stringify(review),
      });
      const data = (await res.json()) as { review?: PropertyReview; error?: string };
      if (!res.ok || !data.review) {
        showToast(data.error || 'Failed to submit review.', 'error');
        return;
      }
      setProperties((prev) =>
        prev.map((p) =>
          p.id === propertyId ? { ...p, reviews: [data.review!, ...p.reviews] } : p
        )
      );
      showToast('Review submitted to database and queued for Admin moderation.', 'success');
    } catch {
      showToast('Network error submitting review.', 'error');
    }
  };

  const moderateReview = async (
    propertyId: string,
    reviewId: string,
    decision: 'approved' | 'rejected'
  ) => {
    try {
      const res = await authFetch(`/api/admin/reviews/${reviewId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        showToast(errData.error || 'Failed to moderate review.', 'error');
        return;
      }
      await refreshProperties();
      showToast(
        decision === 'approved' ? 'Review approved and published.' : 'Review rejected.',
        decision === 'approved' ? 'success' : 'info'
      );
    } catch {
      showToast('Network error moderating review.', 'error');
    }
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const toggleFavorite = async (propertyId: string) => {
    if (!user) {
      showToast('Please sign in to save favorite properties to your account.', 'info');
      navigate('auth');
      return;
    }
    try {
      const res = await authFetch('/api/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ propertyId }),
      });
      const data = (await res.json()) as {
        favorited?: boolean;
        favorites?: string[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.favorites)) {
        showToast(data.error || 'Unable to update favorites.', 'error');
        return;
      }
      setFavorites(data.favorites);
      showToast(
        data.favorited ? 'Saved to your favorites!' : 'Removed from saved favorites.',
        data.favorited ? 'success' : 'info'
      );
    } catch {
      showToast('Network error saving favorite.', 'error');
    }
  };

  const toggleCompare = (propertyId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(propertyId)) {
        showToast('Removed from comparison list.', 'info');
        return prev.filter((id) => id !== propertyId);
      }
      if (prev.length >= 3) {
        showToast('You can compare up to 3 properties at once. Remove one first.', 'error');
        return prev;
      }
      showToast('Added to side-by-side comparison.', 'success');
      return [...prev, propertyId];
    });
  };

  const removeFromCompare = (propertyId: string) => {
    setCompareIds((prev) => prev.filter((id) => id !== propertyId));
  };

  const clearCompare = () => {
    setCompareIds([]);
    showToast('Comparison list cleared.', 'info');
  };

  const addSearchHistory = (entry: Omit<SearchHistoryEntry, 'id' | 'timestamp'>) => {
    const next: SearchHistoryEntry = {
      ...entry,
      id: `hist-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    setSearchHistory((prev) => [next, ...prev].slice(0, 10));
  };

  const clearSearchHistory = () => {
    setSearchHistory([]);
  };

  const scheduleVisit = async (req: Omit<VisitRequest, 'id' | 'status' | 'createdAt'>) => {
    try {
      const res = await authFetch('/api/visits', {
        method: 'POST',
        body: JSON.stringify(req),
      });
      const data = (await res.json()) as { visit?: VisitRequest; error?: string };
      if (!res.ok || !data.visit) {
        showToast(data.error || 'Failed to schedule property visit.', 'error');
        return;
      }
      setVisitRequests((prev) => [data.visit!, ...prev]);
      showToast(`Visit requested for ${req.visitDate} (${req.timeSlot}).`, 'success');
    } catch {
      showToast('Network error scheduling property visit.', 'error');
    }
  };

  const updateVisitStatus = async (visitId: string, status: 'approved' | 'rejected') => {
    try {
      const res = await authFetch(`/api/visits/${visitId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { visit?: VisitRequest; error?: string };
      if (!res.ok || !data.visit) {
        showToast(data.error || 'Unable to update visit request.', 'error');
        return;
      }
      setVisitRequests((prev) => prev.map((v) => (v.id === visitId ? data.visit! : v)));
      showToast(
        status === 'approved' ? 'Property visit approved!' : 'Property visit declined.',
        status === 'approved' ? 'success' : 'info'
      );
    } catch {
      showToast('Network error updating visit status.', 'error');
    }
  };

  const submitPropertyReport = async (
    report: Omit<PropertyReport, 'id' | 'status' | 'createdAt'>
  ) => {
    try {
      const res = await authFetch(`/api/properties/${report.propertyId}/report`, {
        method: 'POST',
        body: JSON.stringify(report),
      });
      const data = (await res.json()) as { report?: PropertyReport; error?: string };
      if (!res.ok || !data.report) {
        showToast(data.error || 'Unable to submit listing report.', 'error');
        return;
      }
      setReports((prev) => [data.report!, ...prev]);
      showToast('Suspicious listing report submitted to Admin safety team.', 'success');
    } catch {
      showToast('Network error submitting report.', 'error');
    }
  };

  const resolveReport = async (reportId: string) => {
    try {
      const res = await authFetch(`/api/admin/reports/${reportId}/resolve`, {
        method: 'PATCH',
      });
      const data = (await res.json()) as { report?: PropertyReport; error?: string };
      if (!res.ok || !data.report) {
        showToast(data.error || 'Unable to resolve report.', 'error');
        return;
      }
      setReports((prev) => prev.map((r) => (r.id === reportId ? data.report! : r)));
      showToast('Report marked as resolved.', 'success');
    } catch {
      showToast('Network error resolving report.', 'error');
    }
  };

  const saveMyRoommateProfile = async (profile: Omit<RoommateProfile, 'id' | 'isDemo'>) => {
    if (!user) {
      showToast('Please sign in to publish your roommate profile.', 'info');
      navigate('auth');
      return;
    }
    try {
      const res = await authFetch('/api/roommates', {
        method: 'POST',
        body: JSON.stringify(profile),
      });
      const data = (await res.json()) as { roommate?: RoommateProfile; error?: string };
      if (!res.ok || !data.roommate) {
        showToast(data.error || 'Unable to save roommate profile.', 'error');
        return;
      }
      setMyRoommateProfile(data.roommate);
      setRoommateProfiles((prev) => {
        const exists = prev.some((p) => p.id === data.roommate!.id);
        return exists
          ? prev.map((p) => (p.id === data.roommate!.id ? data.roommate! : p))
          : [data.roommate!, ...prev];
      });
      showToast('Roommate matching preferences saved! Compatibility scores updated.', 'success');
    } catch {
      showToast('Network error saving roommate profile.', 'error');
    }
  };

  const addRoommateProfile = saveMyRoommateProfile;

  const toggleShortlistRoommate = (profileId: string) => {
    setShortlistedRoommates((prev) => {
      const exists = prev.includes(profileId);
      showToast(
        exists ? 'Removed roommate from shortlist.' : 'Roommate added to your shortlist.',
        exists ? 'info' : 'success'
      );
      return exists ? prev.filter((id) => id !== profileId) : [profileId, ...prev];
    });
  };

  const sendRoommateRequest = async (
    targetProfileId: string,
    targetName: string,
    message: string
  ) => {
    if (!user) {
      showToast('Please sign in to send roommate connection requests.', 'info');
      navigate('auth');
      return;
    }
    try {
      const res = await authFetch('/api/roommate-requests', {
        method: 'POST',
        body: JSON.stringify({ targetProfileId, message }),
      });
      const data = (await res.json()) as {
        request?: RoommateConnectionRequest;
        error?: string;
      };
      if (!res.ok || !data.request) {
        showToast(data.error || 'Unable to send connection request.', 'error');
        return;
      }
      setRoommateConnections((prev) => [data.request!, ...prev]);
      showToast(
        `Connection request sent to ${targetName}. Personal contact stays private.`,
        'success'
      );
    } catch {
      showToast('Network error sending connection request.', 'error');
    }
  };

  const respondRoommateRequest = async (
    requestId: string,
    decision: 'accepted' | 'rejected'
  ) => {
    if (!user) {
      showToast('Please sign in to respond to roommate requests.', 'info');
      navigate('auth');
      return;
    }
    try {
      const res = await authFetch(`/api/roommate-requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      const data = (await res.json()) as {
        request?: RoommateConnectionRequest;
        error?: string;
      };
      if (!res.ok || !data.request) {
        showToast(data.error || 'Unable to update request status.', 'error');
        return;
      }
      setRoommateConnections((prev) =>
        prev.map((req) => (req.id === requestId ? data.request! : req))
      );
      showToast(
        decision === 'accepted'
          ? 'Connection request accepted! Safe in-app intro unlocked.'
          : 'Connection request declined.',
        decision === 'accepted' ? 'success' : 'info'
      );
    } catch {
      showToast('Network error updating roommate request.', 'error');
    }
  };

  const loginDemoUser = async (role: UserRole): Promise<boolean> => {
    if (role === 'admin') {
      navigate('admin');
      return false;
    }
    try {
      const res = await authFetch('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Unable to sign in.', 'error');
        return false;
      }
      if (data.sessionToken) setMemorySessionToken(data.sessionToken);
      setUser(data.user);
      await hydrateUserData(data.user);
      showToast(
        `Signed in as ${data.user.name} (${data.user.role === 'owner' ? 'Property Owner' : 'Student / Tenant'}).`,
        'success'
      );
      return true;
    } catch {
      showToast('Network error signing into demo account.', 'error');
      return false;
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await authFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Invalid email or password.', 'error');
        return false;
      }
      if (data.sessionToken) setMemorySessionToken(data.sessionToken);
      setUser(data.user);
      await hydrateUserData(data.user);
      showToast(`Welcome back, ${data.user.name}!`, 'success');
      return true;
    } catch {
      showToast('Network error signing in.', 'error');
      return false;
    }
  };

  const loginWithGoogle = async (
    requestedRole: 'student' | 'owner' = 'student'
  ): Promise<UserProfile | null> => {
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/firebase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ requestedRole }),
        credentials: 'include',
      });
      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Google sign-in failed.', 'error');
        return null;
      }
      setUser(data.user);
      await hydrateUserData(data.user);
      showToast(`Signed in with Google as ${data.user.name} (${data.user.role}).`, 'success');
      return data.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in cancelled.';
      showToast(msg, 'info');
      return null;
    }
  };

  const loginAdminWithPasscode = async (passcode: string): Promise<boolean> => {
    try {
      const res = await authFetch('/api/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Admin verification failed.', 'error');
        return false;
      }
      if (data.sessionToken) setMemorySessionToken(data.sessionToken);
      setAdminConfigured(true);
      setUser(data.user);
      await hydrateUserData(data.user);
      showToast(`Admin console unlocked for ${data.user.name}.`, 'success');
      return true;
    } catch {
      showToast('Network error verifying admin passcode.', 'error');
      return false;
    }
  };

  const registerUser = async (
    profileData: Omit<UserProfile, 'id'> & { password?: string }
  ): Promise<boolean> => {
    try {
      const res = await authFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(profileData),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Registration failed.', 'error');
        return false;
      }
      if (data.sessionToken) setMemorySessionToken(data.sessionToken);
      setUser(data.user);
      await hydrateUserData(data.user);
      showToast(`Welcome, ${data.user.name}! Your account is saved.`, 'success');
      return true;
    } catch {
      showToast('Network error creating account.', 'error');
      return false;
    }
  };

  const updateUserProfile = async (patch: Partial<UserProfile>) => {
    try {
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Unable to save profile preferences.', 'error');
        return;
      }
      setUser(data.user);
      showToast('Profile preferences saved to database.', 'success');
    } catch {
      showToast('Network error updating profile.', 'error');
    }
  };

  const logout = async () => {
    try {
      setMemorySessionToken(null);
      await Promise.all([
        logOutFirebase().catch(() => {}),
        authFetch('/api/auth/logout', { method: 'POST' }).catch(() => {}),
      ]);
    } finally {
      setUser(null);
      await hydrateUserData(null);
      showToast('You have been signed out.', 'info');
    }
  };

  return (
    <AppContext.Provider
      value={{
        route,
        selectedPropertyId,
        navigate,
        language,
        setLanguage,
        properties,
        refreshProperties,
        addProperty,
        updateProperty,
        deleteProperty,
        uploadPropertyImage,
        verifyProperty,
        addPropertyReview,
        moderateReview,
        filters,
        setFilters,
        resetFilters,
        selectedDestination,
        setSelectedDestination,
        destinationQuery,
        setDestinationQuery,
        favorites,
        toggleFavorite,
        compareIds,
        toggleCompare,
        removeFromCompare,
        clearCompare,
        recentlyViewed,
        markViewed,
        searchHistory,
        addSearchHistory,
        clearSearchHistory,
        visitRequests,
        scheduleVisit,
        updateVisitStatus,
        reports,
        submitPropertyReport,
        resolveReport,
        roommateProfiles,
        addRoommateProfile,
        myRoommateProfile,
        saveMyRoommateProfile,
        shortlistedRoommates,
        toggleShortlistRoommate,
        roommateConnections,
        sendRoommateRequest,
        respondRoommateRequest,
        aiAssistantOpen,
        setAiAssistantOpen,
        registeredUsers,
        user,
        adminConfigured,
        loginDemoUser,
        loginWithEmail,
        loginWithGoogle,
        loginAdminWithPasscode,
        registerUser,
        updateUserProfile,
        logout,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
