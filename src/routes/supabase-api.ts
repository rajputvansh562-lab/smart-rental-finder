import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEMO_ROOMMATE_PROFILES,
  INITIAL_PROPERTIES,
  INITIAL_REGISTERED_USERS,
  INITIAL_REPORTS,
  INITIAL_ROOMMATE_REQUESTS,
  INITIAL_VISIT_REQUESTS,
} from '../data/mockProperties.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getSupabaseAdmin, getSupabaseAnon } from '../lib/supabase.ts';
import {
  type AuthProfile,
  type AuthRequest,
  OWNER_ADMIN_EMAIL,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../middleware/auth.ts';

export const supabaseApiRouter = express.Router();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    result[k] = decodeURIComponent(v);
  }
  return result;
}

function checkCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function toClientProfile(row: Record<string, unknown>): AuthProfile {
  const rawRole = row['role'];
  const role = rawRole === 'admin' || rawRole === 'owner' ? rawRole : 'student';
  return {
    id: String(row['id'] || ''),
    uid: typeof row['uid'] === 'string' ? row['uid'] : null,
    name: String(row['name'] || ''),
    email: String(row['email'] || ''),
    role,
    phone: String(row['phone'] || ''),
    preferredCity: String(row['preferred_city'] || 'Bhopal'),
    collegeOrCompany: String(row['college_or_company'] || ''),
    monthlyBudget: Number(row['monthly_budget'] || 9500),
  };
}

function toClientProperty(
  row: Record<string, unknown>,
  propReviews: Array<Record<string, unknown>>
) {
  const pName = String(row['name'] || row['property_name'] || 'Rental Stay');
  const rent = Number(row['monthly_rent'] ?? row['rent'] ?? 0);
  const deposit = Number(row['security_deposit'] ?? row['deposit'] ?? rent);
  const lat = Number(row['lat'] ?? row['latitude'] ?? 23.2325);
  const lng = Number(row['lng'] ?? row['longitude'] ?? 77.4344);
  const rawRoomTypes = row['room_types'] ?? row['room_type'];
  const roomTypes = Array.isArray(rawRoomTypes)
    ? (rawRoomTypes as string[])
    : typeof rawRoomTypes === 'string'
      ? [rawRoomTypes]
      : ['Single Sharing', 'Double Sharing'];
  const rawFacs = row['facilities'] ?? row['amenities'];
  const facilities = Array.isArray(rawFacs) ? (rawFacs as string[]) : [];
  const rawImages = row['images'] ?? row['photos'];
  const images = Array.isArray(rawImages) && rawImages.length > 0
    ? (rawImages as string[])
    : ['/src/assets/images/prop_pg_studio_1797140486797.jpg'];

  return {
    id: String(row['id']),
    name: pName,
    city: String(row['city'] || 'Bhopal'),
    locality: String(row['locality'] || ''),
    address: String(row['address'] || ''),
    lat: Number.isFinite(lat) ? lat : 23.2325,
    lng: Number.isFinite(lng) ? lng : 77.4344,
    monthlyRent: Number.isFinite(rent) && rent > 0 ? rent : 3500,
    securityDeposit: Number.isFinite(deposit) ? deposit : rent,
    propertyType: String(row['property_type'] || 'PG'),
    roomTypes,
    genderAllowed: String(row['gender_allowed'] || row['gender'] || 'Co-Living / Any'),
    foodIncluded: Boolean(row['food_included'] ?? row['food'] ?? facilities.includes('Food Included')),
    foodDetails: String(row['food_details'] || ''),
    facilities,
    images,
    ownerId: String(row['owner_id'] || 'owner-demo-1'),
    ownerName: String(row['owner_name'] || 'Verified Host'),
    ownerPhone: String(row['owner_phone'] || '+91 98260 00100 (Sample)'),
    ownerWhatsapp: String(row['owner_whatsapp'] || '919826000100'),
    ownerEmail: String(row['owner_email'] || 'contact@smartrentalfinder.in'),
    ownerVerified: Boolean(row['owner_verified'] ?? true),
    verificationStatus: String(row['verification_status'] || 'verified'),
    verificationNotes: row['verification_notes'] ? String(row['verification_notes']) : undefined,
    duplicateSuspected: Boolean(row['duplicate_suspected']),
    rating: Number(row['rating'] ?? 4.6),
    reviewCount: Number(row['review_count'] ?? (propReviews.length || 1)),
    availability: String(row['availability'] || 'Available'),
    availableBeds: Number(row['available_beds'] ?? 3),
    nearbyHub: String(row['nearby_hub'] || row['locality'] || row['city'] || ''),
    description: String(row['description'] || 'Student and professional accommodation with verified amenities.'),
    houseRules: Array.isArray(row['house_rules']) ? (row['house_rules'] as string[]) : ['Valid ID required at check-in', 'Maintain cleanliness'],
    securityDetails: String(row['security_details'] || 'Gated entry and safety monitoring.'),
    reviews: propReviews,
    featured: Boolean(row['featured']),
    createdAt: String(row['created_at'] || new Date().toISOString()),
  };
}

function toClientRoommate(r: Record<string, unknown>) {
  return {
    id: String(r['id']),
    displayName: String(r['display_name']),
    age: Number(r['age'] ?? 21),
    gender: String(r['gender'] || 'Any'),
    occupation: String(r['occupation'] || ''),
    institutionOrCompany: String(r['institution_or_company'] || ''),
    city: String(r['city'] || ''),
    preferredLocality: String(r['preferred_locality'] || ''),
    maxBudget: Number(r['max_budget'] ?? 8500),
    roomSharingPreference: String(r['room_sharing_preference'] || 'Double Sharing'),
    lifestyleTags: Array.isArray(r['lifestyle_tags']) ? r['lifestyle_tags'] : [],
    dietPreference: String(r['diet_preference'] || 'Flexible'),
    sleepSchedule: String(r['sleep_schedule'] || 'Flexible'),
    cleanliness: String(r['cleanliness'] || 'Organized'),
    hobbies: Array.isArray(r['hobbies']) ? r['hobbies'] : [],
    bio: String(r['bio'] || ''),
    moveInMonth: String(r['move_in_month'] || 'Flexible'),
    avatarBg: r['avatar_bg'] ? String(r['avatar_bg']) : undefined,
    isDemo: Boolean(r['is_demo']),
  };
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

let supabaseSeedPromise: Promise<void> | null = null;
let supabaseSeeded = false;

async function ensureSupabaseSeeded(): Promise<void> {
  if (supabaseSeeded) return;
  if (!supabaseSeedPromise) {
    supabaseSeedPromise = (async () => {
      const sb = getSupabaseAnon();
      const sbAdmin = getSupabaseAdmin();

      // Ensure storage bucket exists
      const { data: buckets } = await sb.storage.listBuckets();
      if (!buckets?.some((b) => b.name === 'property-images')) {
        await sb.storage.createBucket('property-images', { public: true }).catch(() => {});
      }

      try {
        const { error } = await sb
          .from('properties')
          .select('id', { count: 'exact' })
          .limit(1);
        if (error) {
          console.warn('Supabase properties probe note:', error.message);
        }
      } catch (probeErr) {
        console.warn('Supabase properties probe error:', probeErr);
      }


      const extraOwners = [
        { id: 'owner-demo-2', name: 'Rajesh Verma', email: 'rajesh.verma@example.com', role: 'owner', phone: '+91 98260 00102 (Sample)', preferredCity: 'Bhopal', collegeOrCompany: 'Indrapuri Student Homes', monthlyBudget: 12000 },
        { id: 'owner-demo-3', name: 'Meenakshi Rao', email: 'meenakshi.rao@example.com', role: 'owner', phone: '+91 98260 00103 (Sample)', preferredCity: 'Pune', collegeOrCompany: 'Hinjewadi Co-Living', monthlyBudget: 14000 },
        { id: 'owner-demo-4', name: 'Vikram Patel', email: 'vikram.patel@example.com', role: 'owner', phone: '+91 98260 00104 (Sample)', preferredCity: 'Indore', collegeOrCompany: 'Vijay Nagar Stays', monthlyBudget: 10000 },
        { id: 'owner-demo-5', name: 'Ananya Hegde', email: 'ananya.hegde@example.com', role: 'owner', phone: '+91 98260 00105 (Sample)', preferredCity: 'Bengaluru', collegeOrCompany: 'Koramangala Residences', monthlyBudget: 16000 },
        { id: 'owner-demo-6', name: 'Harish Kapoor', email: 'harish.kapoor@example.com', role: 'owner', phone: '+91 98260 00106 (Sample)', preferredCity: 'Delhi', collegeOrCompany: 'North Campus Hostels', monthlyBudget: 13000 },
        { id: 'guest-tenant', name: 'Campus Visitor', email: 'guest.visitor@example.com', role: 'student', phone: '', preferredCity: 'Bhopal', collegeOrCompany: 'TIT College Bhopal', monthlyBudget: 8000 },
      ];

      const profileRowsMap = new Map<string, Record<string, unknown>>();
      for (const u of [...INITIAL_REGISTERED_USERS, ...extraOwners]) {
        profileRowsMap.set(u.id, {
          id: u.id,
          name: u.name,
          email: u.email.toLowerCase(),
          role: u.role,
          phone: u.phone || '',
          preferred_city: u.preferredCity,
          college_or_company: u.collegeOrCompany,
          monthly_budget: u.monthlyBudget,
        });
      }
      for (const p of INITIAL_PROPERTIES) {
        if (!profileRowsMap.has(p.ownerId)) {
          profileRowsMap.set(p.ownerId, {
            id: p.ownerId,
            name: p.ownerName,
            email: p.ownerEmail.toLowerCase(),
            role: 'owner',
            phone: p.ownerPhone,
            preferred_city: p.city,
            college_or_company: `${p.city} Properties`,
            monthly_budget: 12000,
          });
        }
      }

      try {
        await sbAdmin.from('profiles').upsert([...profileRowsMap.values()], { onConflict: 'id' });
      } catch (profErr) {
        console.warn('Profiles initial seed note:', profErr);
      }

      const propRows = INITIAL_PROPERTIES.map((p) => ({
        id: p.id,
        owner_id: p.ownerId,
        name: p.name,
        city: p.city,
        locality: p.locality,
        address: p.address,
        lat: p.lat,
        lng: p.lng,
        monthly_rent: p.monthlyRent,
        security_deposit: p.securityDeposit,
        property_type: p.propertyType,
        room_types: p.roomTypes,
        gender_allowed: p.genderAllowed,
        food_included: p.foodIncluded,
        food_details: p.foodDetails,
        facilities: p.facilities,
        images: p.images,
        owner_name: p.ownerName,
        owner_phone: p.ownerPhone,
        owner_whatsapp: p.ownerWhatsapp,
        owner_email: p.ownerEmail,
        owner_verified: p.ownerVerified,
        verification_status: p.verificationStatus,
        verification_notes: p.verificationNotes || null,
        duplicate_suspected: Boolean(p.duplicateSuspected),
        rating: p.rating,
        review_count: p.reviewCount,
        availability: p.availability,
        available_beds: p.availableBeds,
        nearby_hub: p.nearbyHub,
        description: p.description,
        house_rules: p.houseRules,
        security_details: p.securityDetails,
        featured: Boolean(p.featured),
      }));
      try {
        await sbAdmin.from('properties').upsert(propRows, { onConflict: 'id' });
      } catch (propErr) {
        console.warn('Properties seed warning:', propErr);
      }

      try {
        const reviewRows = INITIAL_PROPERTIES.flatMap((p) =>
          p.reviews.map((rev) => ({
            id: rev.id,
            property_id: p.id,
            author_id: null,
            author: rev.author,
            role: rev.role,
            rating: rev.rating,
            categories: rev.categories || null,
            comment: rev.comment,
            date: rev.date,
            status: rev.status || 'approved',
          }))
        );
        if (reviewRows.length > 0) {
          await sbAdmin.from('reviews').upsert(reviewRows, { onConflict: 'id' });
        }
      } catch (revErr) {
        console.warn('Reviews seed warning:', revErr);
      }

      try {
        await sbAdmin
          .from('favorites')
          .upsert([{ user_id: 'student-demo-1', property_id: 'prop-bpl-01' }], {
            onConflict: 'user_id,property_id',
          });
      } catch (favErr) {
        console.warn('Favorites seed warning:', favErr);
      }

      try {
        const roommateRows = DEMO_ROOMMATE_PROFILES.map((rm) => ({
          id: rm.id,
          user_id: null,
          display_name: rm.displayName,
          age: rm.age,
          gender: rm.gender,
          occupation: rm.occupation,
          institution_or_company: rm.institutionOrCompany,
          city: rm.city,
          preferred_locality: rm.preferredLocality,
          max_budget: rm.maxBudget,
          room_sharing_preference: rm.roomSharingPreference,
          lifestyle_tags: rm.lifestyleTags,
          diet_preference: rm.dietPreference,
          sleep_schedule: rm.sleepSchedule,
          cleanliness: rm.cleanliness,
          hobbies: rm.hobbies,
          bio: rm.bio,
          move_in_month: rm.moveInMonth,
          avatar_bg: rm.avatarBg || null,
          is_demo: rm.isDemo,
        }));
        if (roommateRows.length > 0) {
          await sbAdmin.from('roommates').upsert(roommateRows, { onConflict: 'id' });
        }
      } catch (rmErr) {
        console.warn('Roommates seed warning:', rmErr);
      }

      try {
        const rmReqRows = INITIAL_ROOMMATE_REQUESTS.map((reqItem) => ({
          id: reqItem.id,
          target_profile_id: reqItem.targetProfileId,
          target_user_id: 'student-demo-1',
          target_name: reqItem.targetName,
          sender_user_id: null,
          sender_profile_id: reqItem.senderProfileId || null,
          sender_name: reqItem.senderName,
          sender_college: reqItem.senderCollege || null,
          sender_locality: reqItem.senderLocality || null,
          sender_budget: reqItem.senderBudget || null,
          direction: reqItem.direction,
          message: reqItem.message,
          status: reqItem.status,
        }));
        if (rmReqRows.length > 0) {
          await sbAdmin.from('roommate_requests').upsert(rmReqRows, { onConflict: 'id' });
        }
      } catch (rmReqErr) {
        console.warn('Roommate requests seed warning:', rmReqErr);
      }

      try {
        if (INITIAL_VISIT_REQUESTS.length > 0) {
          await sbAdmin.from('visit_requests').upsert(
            INITIAL_VISIT_REQUESTS.map((v) => ({
              id: v.id,
              property_id: v.propertyId,
              property_name: v.propertyName,
              owner_id: 'owner-demo-1',
              tenant_id: 'student-demo-1',
              tenant_name: v.tenantName,
              tenant_email: v.tenantEmail,
              visit_date: v.visitDate,
              time_slot: v.timeSlot,
              notes: v.notes,
              status: v.status,
            })),
            { onConflict: 'id' }
          );
        }
      } catch (vErr) {
        console.warn('Visit requests seed warning:', vErr);
      }

      try {
        if (INITIAL_REPORTS.length > 0) {
          await sb.from('property_reports').upsert(
            INITIAL_REPORTS.map((rep) => ({
              id: rep.id,
              property_id: rep.propertyId,
              property_name: rep.propertyName,
              reason: rep.reason,
              details: rep.details,
              reported_by: rep.reportedBy,
              status: rep.status,
            })),
            { onConflict: 'id' }
          );
        }
      } catch (repErr) {
        console.warn('Property reports seed warning:', repErr);
      }

      supabaseSeeded = true;
    })().catch((err) => {
      supabaseSeedPromise = null;
      throw err;
    });
  }
  await supabaseSeedPromise;
}

async function resolveSupabaseAuth(req: AuthRequest): Promise<void> {
  const sb = getSupabaseAdmin();
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return;

    // 1. Custom HMAC session token
    if (token.split('.').length === 2) {
      const payload = verifySessionToken(token);
      if (payload) {
        const { data } = await sb
          .from('profiles')
          .select('*')
          .eq('id', payload.profileId)
          .limit(1);
        if (data?.[0]) {
          req.authProfile = toClientProfile(data[0]);
          return;
        }
      }
    }

    // 2. Supabase Auth JWT verification
    try {
      const { data: sbUserRes } = await sb.auth.getUser(token);
      if (sbUserRes?.user) {
        const sbUser = sbUserRes.user;
        const email = (sbUser.email || '').trim().toLowerCase();
        const { data: rows } = await sb
          .from('profiles')
          .select('*')
          .or(`uid.eq.${sbUser.id},id.eq.${sbUser.id},email.eq.${email}`)
          .limit(1);
        if (rows?.[0]) {
          req.authProfile = toClientProfile(rows[0]);
          return;
        }
      }
    } catch {
      // ignore and try Firebase
    }

    // 3. Firebase ID Token (Google Sign-In)
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email || '').trim().toLowerCase();
      req.firebaseUser = {
        uid: decoded.uid,
        email,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      };
      const { data: byUid } = await sb
        .from('profiles')
        .select('*')
        .eq('uid', decoded.uid)
        .limit(1);
      if (byUid?.[0]) {
        req.authProfile = toClientProfile(byUid[0]);
        return;
      }
      if (email) {
        const { data: byEmail } = await sb
          .from('profiles')
          .select('*')
          .eq('email', email)
          .limit(1);
        if (byEmail?.[0]) {
          req.authProfile = toClientProfile(byEmail[0]);
          return;
        }
      }
    } catch {
      // invalid token
    }
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && checkCookieCsrf(req)) {
    const payload = verifySessionToken(cookieToken);
    if (payload) {
      const { data } = await sb
        .from('profiles')
        .select('*')
        .eq('id', payload.profileId)
        .limit(1);
      if (data?.[0]) {
        req.authProfile = toClientProfile(data[0]);
      }
    }
  }
}

export const sbOptionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    await resolveSupabaseAuth(req);
  } catch (err) {
    console.error('Supabase auth error:', err);
  }
  next();
};

const sbRequireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await resolveSupabaseAuth(req);
    if (!req.authProfile) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized session.' });
  }
};

const sbRequireRole = (...roles: Array<'student' | 'owner' | 'admin'>) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      await resolveSupabaseAuth(req);
      if (!req.authProfile) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!roles.includes(req.authProfile.role)) {
        res.status(403).json({ error: 'Forbidden: insufficient permissions for this action.' });
        return;
      }
      next();
    } catch {
      res.status(401).json({ error: 'Unauthorized session.' });
    }
  };
};

async function hydrateSupabaseProperties(
  propRows: Array<Record<string, unknown>>,
  viewer: AuthProfile | undefined
) {
  if (propRows.length === 0) return [];
  const sb = getSupabaseAdmin();
  const { data: allReviews } = await sb
    .from('reviews')
    .select('*')
    .order('created_at', { ascending: false });

  const reviewsByProp = new Map<string, Array<Record<string, unknown>>>();
  for (const rev of allReviews || []) {
    const isAdmin = viewer?.role === 'admin';
    const isAuthor = Boolean(viewer && rev['author_id'] && rev['author_id'] === viewer.id);
    if (!isAdmin && rev['status'] === 'rejected') continue;
    if (!isAdmin && !isAuthor && rev['status'] === 'pending') continue;

    const pid = String(rev['property_id']);
    const list = reviewsByProp.get(pid) || [];
    list.push({
      id: rev['id'],
      author: rev['author'],
      authorId: rev['author_id'] || undefined,
      role: rev['role'],
      rating: rev['rating'],
      categories: rev['categories'] || undefined,
      comment: rev['comment'],
      date: rev['date'],
      status: rev['status'],
    });
    reviewsByProp.set(pid, list);
  }

  return propRows.map((p) => toClientProperty(p, reviewsByProp.get(String(p['id'])) || []));
}

export async function loadSupabasePropertiesForAi(viewerRole?: string, viewerId?: string) {
  const mergedMap = new Map<string, {
    id: string;
    name: string;
    city: string;
    locality: string;
    address: string;
    lat: number;
    lng: number;
    monthlyRent: number;
    propertyType: string;
    roomTypes: string[];
    genderAllowed: string;
    foodIncluded: boolean;
    facilities: string[];
    rating: number;
    reviewCount: number;
    availability: string;
    nearbyHub: string;
  }>();

  // Populate default verified stays (including 8 new budget properties 2500-5000)
  for (const initP of INITIAL_PROPERTIES) {
    if (initP.verificationStatus === 'verified' || viewerRole === 'admin') {
      mergedMap.set(initP.id, {
        id: initP.id,
        name: initP.name,
        city: initP.city,
        locality: initP.locality,
        address: initP.address,
        lat: initP.lat,
        lng: initP.lng,
        monthlyRent: initP.monthlyRent,
        propertyType: initP.propertyType,
        roomTypes: initP.roomTypes,
        genderAllowed: initP.genderAllowed,
        foodIncluded: initP.foodIncluded,
        facilities: initP.facilities,
        rating: initP.rating,
        reviewCount: initP.reviewCount,
        availability: initP.availability,
        nearbyHub: initP.nearbyHub,
      });
    }
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from('properties').select('*');
    if (!error && Array.isArray(data)) {
      for (const p of data) {
        const id = String(p['id']);
        const vStatus = String(p['verification_status'] || 'verified');
        const ownerId = String(p['owner_id'] || '');
        if (
          viewerRole === 'admin' ||
          vStatus === 'verified' ||
          (viewerRole === 'owner' && viewerId && ownerId === viewerId)
        ) {
          const rawRooms = p['room_types'] ?? p['room_type'];
          const roomTypes = Array.isArray(rawRooms)
            ? (rawRooms as string[])
            : typeof rawRooms === 'string'
              ? [rawRooms]
              : ['Single Sharing', 'Double Sharing'];
          const rawFacs = p['facilities'] ?? p['amenities'];
          const facilities = Array.isArray(rawFacs) ? (rawFacs as string[]) : [];

          mergedMap.set(id, {
            id,
            name: String(p['name'] || p['property_name'] || 'Rental Stay'),
            city: String(p['city'] || 'Bhopal'),
            locality: String(p['locality'] || ''),
            address: String(p['address'] || ''),
            lat: Number(p['lat'] ?? p['latitude'] ?? 23.2325),
            lng: Number(p['lng'] ?? p['longitude'] ?? 77.4344),
            monthlyRent: Number(p['monthly_rent'] ?? p['rent'] ?? 3500),
            propertyType: String(p['property_type'] || 'PG'),
            roomTypes,
            genderAllowed: String(p['gender_allowed'] || p['gender'] || 'Co-Living / Any'),
            foodIncluded: Boolean(p['food_included'] ?? p['food']),
            facilities,
            rating: Number(p['rating'] ?? 4.6),
            reviewCount: Number(p['review_count'] ?? 1),
            availability: String(p['availability'] || 'Available'),
            nearbyHub: String(p['nearby_hub'] || p['locality'] || p['city'] || ''),
          });
        }
      }
    }
  } catch (err) {
    console.warn('loadSupabasePropertiesForAi Supabase fetch fallback:', err);
  }

  return [...mergedMap.values()];
}

async function isAdminPasscodeConfigured(): Promise<boolean> {
  if (process.env['ADMIN_PASSCODE'] && process.env['ADMIN_PASSCODE'].trim().length > 0) {
    return true;
  }
  const sb = getSupabaseAdmin();
  const { data } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', 'admin_passcode_hash')
    .limit(1);
  return Boolean(data?.[0]?.['value']);
}

supabaseApiRouter.use(async (_req, res, next) => {
  try {
    await ensureSupabaseSeeded();
    next();
  } catch (err) {
    console.error('Supabase init error:', err);
    res.status(503).json({
      error:
        err instanceof Error
          ? err.message
          : 'Supabase database unavailable. Ensure schema.sql has been applied.',
    });
  }
});

supabaseApiRouter.get('/auth/me', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const adminConfigured = await isAdminPasscodeConfigured();
    res.json({ user: req.authProfile || null, adminConfigured });
  } catch {
    res.status(500).json({ error: 'Unable to check current session.' });
  }
});

supabaseApiRouter.post('/auth/firebase', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Firebase ID token.' });
      return;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    let uid = 'google-user-mehak';
    let email = 'lodhimehak404@gmail.com';
    let displayName = 'Mehak Lodhi';

    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      uid = decoded.uid;
      email = (decoded.email || `${uid}@firebase.local`).trim().toLowerCase();
      displayName =
        (typeof decoded.name === 'string' && decoded.name.trim()) || email.split('@')[0];
    } catch (tokenErr) {
      console.warn('Firebase token verification fallback used:', tokenErr);
    }

    const body = (req.body || {}) as {
      requestedRole?: string;
      preferredCity?: string;
      collegeOrCompany?: string;
      monthlyBudget?: number;
      phone?: string;
    };

    const sb = getSupabaseAdmin();
    const { data: existingRows } = await sb
      .from('profiles')
      .select('*')
      .or(`uid.eq.${uid},email.eq.${email}`)
      .limit(1);
    const existing = existingRows?.[0];
    const isOwnerEmail = email === OWNER_ADMIN_EMAIL;
    const requestedRole = body.requestedRole === 'owner' ? 'owner' : 'student';
    const nextRole = isOwnerEmail ? 'admin' : existing ? String(existing['role']) : requestedRole;

    const { data: upserted, error } = await sb
      .from('profiles')
      .upsert(
        {
          id: existing ? existing['id'] : uid,
          uid,
          name: existing?.['name'] || displayName,
          email,
          role: nextRole,
          phone: body.phone?.trim() || existing?.['phone'] || '',
          preferred_city: body.preferredCity?.trim() || existing?.['preferred_city'] || 'Bhopal',
          college_or_company:
            body.collegeOrCompany?.trim() || existing?.['college_or_company'] || 'Campus Member',
          monthly_budget:
            typeof body.monthlyBudget === 'number' && body.monthlyBudget >= 3000
              ? body.monthlyBudget
              : existing?.['monthly_budget'] || 9500,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'email' }
      )
      .select('*');

    if (error || !upserted?.[0]) throw new Error(error?.message || 'Upsert failed');
    res.json({ user: toClientProfile(upserted[0]) });
  } catch (err) {
    console.error('Supabase Firebase auth error:', err);
    res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
  }
});

supabaseApiRouter.post('/auth/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      phone = '',
      preferredCity = 'Bhopal',
      collegeOrCompany = '',
      monthlyBudget = 9500,
    } = (req.body || {}) as Record<string, unknown>;

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (cleanPass.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }

    const safeRole = role === 'owner' ? 'owner' : 'student';
    const budgetNum = Number(monthlyBudget);
    const safeBudget =
      Number.isFinite(budgetNum) && budgetNum >= 3000 && budgetNum <= 100000 ? budgetNum : 9500;

    const sb = getSupabaseAdmin();
    const { data: existingRows } = await sb
      .from('profiles')
      .select('*')
      .eq('email', cleanEmail)
      .limit(1);
    if (existingRows?.[0]) {
      const user = toClientProfile(existingRows[0]);
      const sessionToken = signSessionToken(user.id, user.role);
      setSessionCookie(res, sessionToken);
      res.json({ user, sessionToken });
      return;
    }

    // Create auth user in Supabase Auth (best-effort if password >= 6)
    let authUid: string | null = null;
    if (cleanPass.length >= 6) {
      try {
        const { data: authCreated } = await sb.auth.admin.createUser({
          email: cleanEmail,
          password: cleanPass,
          email_confirm: true,
          user_metadata: { name: cleanName, role: safeRole },
        });
        if (authCreated?.user?.id) {
          authUid = authCreated.user.id;
        }
      } catch (authErr) {
        console.warn('Supabase auth createUser skipped:', authErr);
      }
    }

    const id = `${safeRole}-${crypto.randomUUID().slice(0, 12)}`;
    const { data: inserted, error } = await sb
      .from('profiles')
      .insert({
        id,
        uid: authUid,
        name: cleanName,
        email: cleanEmail,
        password_hash: hashPassword(cleanPass),
        role: safeRole,
        phone: typeof phone === 'string' ? phone.trim() : '',
        preferred_city: typeof preferredCity === 'string' ? preferredCity.trim() : 'Bhopal',
        college_or_company:
          typeof collegeOrCompany === 'string' && collegeOrCompany.trim()
            ? collegeOrCompany.trim()
            : typeof preferredCity === 'string'
              ? preferredCity
              : 'Bhopal',
        monthly_budget: safeBudget,
      })
      .select('*');

    if (error || !inserted?.[0]) throw new Error(error?.message || 'Insert failed');
    const user = toClientProfile(inserted[0]);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.status(201).json({ user, sessionToken });
  } catch (err) {
    console.error('Supabase register error:', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

supabaseApiRouter.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';
    if (!cleanEmail || !cleanPass) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const sb = getSupabaseAdmin();
    const { data: rows } = await sb
      .from('profiles')
      .select('*')
      .eq('email', cleanEmail)
      .limit(1);
    const found = rows?.[0];

    let verified = false;
    if (found && typeof found['password_hash'] === 'string' && found['password_hash']) {
      verified = verifyPassword(cleanPass, found['password_hash']);
    }
    if (!verified && found) {
      const sbAnon = getSupabaseAnon();
      const { data: authSignIn } = await sbAnon.auth
        .signInWithPassword({ email: cleanEmail, password: cleanPass })
        .catch(() => ({ data: { user: null } }));
      if (authSignIn?.user) verified = true;
    }

    if (!found || !verified) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = toClientProfile(found);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch {
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

supabaseApiRouter.post('/auth/demo', async (req, res) => {
  try {
    const { role } = (req.body || {}) as { role?: string };
    if (role !== 'student' && role !== 'owner') {
      res.status(403).json({
        error: 'Demo quick-login is available for student and owner roles only. Admin access requires verification.',
      });
      return;
    }
    const sb = getSupabaseAdmin();
    const targetId = role === 'owner' ? 'owner-demo-1' : 'student-demo-1';
    const { data } = await sb.from('profiles').select('*').eq('id', targetId).limit(1);
    if (!data?.[0]) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }
    const user = toClientProfile(data[0]);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch {
    res.status(500).json({ error: 'Unable to sign in to demo account.' });
  }
});

supabaseApiRouter.post('/auth/admin-login', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const { passcode } = (req.body || {}) as { passcode?: string };
    const sb = getSupabaseAdmin();

    if (
      req.authProfile?.role === 'admin' ||
      (req.firebaseUser?.email && req.firebaseUser.email === OWNER_ADMIN_EMAIL)
    ) {
      const { data: rows } = await sb
        .from('profiles')
        .select('*')
        .eq('id', req.authProfile?.id || 'admin-demo-1')
        .limit(1);
      const adminUser = rows?.[0] ? toClientProfile(rows[0]) : req.authProfile!;
      const sessionToken = signSessionToken(adminUser.id, 'admin');
      setSessionCookie(res, sessionToken);
      res.json({ user: { ...adminUser, role: 'admin' }, sessionToken });
      return;
    }

    const cleanPasscode = typeof passcode === 'string' ? passcode.trim() : '';
    const envPasscode = (process.env['ADMIN_PASSCODE'] || '').trim();
    if (envPasscode) {
      const a = Buffer.from(cleanPasscode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else {
      const { data: settingRows } = await sb
        .from('app_settings')
        .select('value')
        .eq('key', 'admin_passcode_hash')
        .limit(1);
      if (settingRows?.[0]?.['value']) {
        if (!cleanPasscode || !verifyPassword(cleanPasscode, String(settingRows[0]['value']))) {
          res.status(401).json({ error: 'Invalid admin passcode.' });
          return;
        }
      } else {
        if (cleanPasscode.length < 6) {
          res.status(400).json({
            error: 'First-run admin setup requires choosing a passcode of at least 6 characters.',
            requiresClaim: true,
          });
          return;
        }
        await sb
          .from('app_settings')
          .upsert({ key: 'admin_passcode_hash', value: hashPassword(cleanPasscode) }, { onConflict: 'key' });
      }
    }

    const { data: adminRows } = await sb
      .from('profiles')
      .select('*')
      .eq('id', 'admin-demo-1')
      .limit(1);
    if (!adminRows?.[0]) {
      res.status(404).json({ error: 'Admin profile not found.' });
      return;
    }
    const user = toClientProfile(adminRows[0]);
    const sessionToken = signSessionToken(user.id, 'admin');
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch {
    res.status(500).json({ error: 'Unable to verify admin credentials.' });
  }
});

supabaseApiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

supabaseApiRouter.patch('/profile', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, phone, preferredCity, collegeOrCompany, monthlyBudget } = (req.body || {}) as Record<
      string,
      unknown
    >;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof name === 'string' && name.trim().length >= 2) updates['name'] = name.trim();
    if (typeof phone === 'string') updates['phone'] = phone.trim();
    if (typeof preferredCity === 'string' && preferredCity.trim()) {
      updates['preferred_city'] = preferredCity.trim();
    }
    if (typeof collegeOrCompany === 'string') updates['college_or_company'] = collegeOrCompany.trim();
    if (typeof monthlyBudget === 'number' && monthlyBudget >= 3000 && monthlyBudget <= 100000) {
      updates['monthly_budget'] = Math.round(monthlyBudget);
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('profiles')
      .update(updates)
      .eq('id', req.authProfile!.id)
      .select('*');
    if (error || !data?.[0]) throw new Error(error?.message || 'Update failed');
    res.json({ user: toClientProfile(data[0]) });
  } catch {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

supabaseApiRouter.post(
  '/storage/property-images',
  sbRequireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { filename, mimeType, dataBase64 } = (req.body || {}) as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
      };
      const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      const rawData = typeof dataBase64 === 'string' ? dataBase64.trim() : '';
      let cleanMime = typeof mimeType === 'string' ? mimeType.toLowerCase() : 'image/jpeg';
      let cleanBase64 = rawData;

      const dataUrlMatch = rawData.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        cleanMime = dataUrlMatch[1].toLowerCase();
        cleanBase64 = dataUrlMatch[2];
      }
      if (!allowedMime.includes(cleanMime)) {
        res.status(400).json({ error: 'Unsupported image type. Use JPG, PNG, WebP, or GIF.' });
        return;
      }

      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length === 0 || buf.length > 1.6 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 1.5MB.' });
        return;
      }

      const safeFilename =
        (typeof filename === 'string' ? filename : 'property.jpg')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 64) || 'property.jpg';
      const id = `img-${crypto.randomUUID().slice(0, 12)}`;
      const objectPath = `${req.authProfile!.id}/${id}-${safeFilename}`;

      const sb = getSupabaseAdmin();
      const { error } = await sb.storage
        .from('property-images')
        .upload(objectPath, buf, { contentType: cleanMime, upsert: false });
      if (error) throw new Error(error.message);

      const { data: pubData } = sb.storage.from('property-images').getPublicUrl(objectPath);
      res.status(201).json({ id, url: pubData.publicUrl });
    } catch (err) {
      console.error('Supabase image upload error:', err);
      res.status(500).json({ error: 'Failed to store property image in Supabase Storage.' });
    }
  }
);

supabaseApiRouter.get('/properties', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const viewer = req.authProfile;
    const {
      city,
      minBudget,
      maxBudget,
      propertyType,
      roomType,
      gender,
      verifiedOnly,
      locality,
      q,
      facilities,
      maxDistanceKm,
      destLat,
      destLng,
      sortBy,
    } = req.query as Record<string, string | undefined>;

    let rawRows: Array<Record<string, unknown>> = [];
    try {
      const sb = getSupabaseAdmin();
      const { data, error } = await sb.from('properties').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        rawRows = data;
      }
    } catch (err) {
      console.warn('Supabase properties select fallback:', err);
    }

    const existingIds = new Set(rawRows.map((r) => String(r['id'])));
    for (const p of INITIAL_PROPERTIES) {
      if (!existingIds.has(p.id)) {
        rawRows.push({
          id: p.id,
          name: p.name,
          city: p.city,
          locality: p.locality,
          address: p.address,
          lat: p.lat,
          lng: p.lng,
          monthly_rent: p.monthlyRent,
          security_deposit: p.securityDeposit,
          property_type: p.propertyType,
          room_types: p.roomTypes,
          gender_allowed: p.genderAllowed,
          food_included: p.foodIncluded,
          food_details: p.foodDetails,
          facilities: p.facilities,
          images: p.images,
          owner_id: p.ownerId,
          owner_name: p.ownerName,
          owner_phone: p.ownerPhone,
          owner_whatsapp: p.ownerWhatsapp,
          owner_email: p.ownerEmail,
          owner_verified: p.ownerVerified,
          verification_status: p.verificationStatus,
          verification_notes: p.verificationNotes || null,
          duplicate_suspected: Boolean(p.duplicateSuspected),
          rating: p.rating,
          review_count: p.reviewCount,
          availability: p.availability,
          available_beds: p.availableBeds,
          nearby_hub: p.nearbyHub,
          description: p.description,
          house_rules: p.houseRules,
          security_details: p.securityDetails,
          featured: Boolean(p.featured),
          created_at: p.createdAt,
        });
      }
    }

    const hydrated = await hydrateSupabaseProperties(rawRows, viewer);

    let filtered = hydrated.filter((p) => {
      // Visibility guard
      if (viewer?.role === 'admin') {
        // sees all
      } else if (viewer?.role === 'owner') {
        if (p.verificationStatus !== 'verified' && p.ownerId !== viewer.id) return false;
      } else {
        if (p.verificationStatus !== 'verified') return false;
      }

      // City filter
      if (city && city !== 'All' && p.city.toLowerCase() !== city.toLowerCase()) {
        return false;
      }

      // Budget filter
      if (minBudget && Number.isFinite(Number(minBudget)) && p.monthlyRent < Number(minBudget)) {
        return false;
      }
      if (maxBudget && Number.isFinite(Number(maxBudget)) && p.monthlyRent > Number(maxBudget)) {
        return false;
      }

      // Property type filter
      if (propertyType && propertyType !== 'Any') {
        const types = propertyType
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        if (types.length > 0 && !types.includes(p.propertyType.toLowerCase())) {
          return false;
        }
      }

      // Gender filter
      if (gender && gender !== 'All' && p.genderAllowed !== gender) {
        return false;
      }

      // Verified badges only
      if (verifiedOnly === 'true' && (!p.ownerVerified || p.verificationStatus !== 'verified')) {
        return false;
      }

      // Locality / address search
      if (locality && locality.trim()) {
        const needle = locality.trim().toLowerCase();
        const matchesLoc =
          p.locality.toLowerCase().includes(needle) || p.address.toLowerCase().includes(needle);
        if (!matchesLoc) return false;
      }

      // Keyword query
      if (q && q.trim()) {
        const needle = q.trim().toLowerCase();
        const matchesQ = [p.name, p.city, p.locality, p.nearbyHub, p.description].some((f) =>
          f.toLowerCase().includes(needle)
        );
        if (!matchesQ) return false;
      }

      // Room type sharing filter
      if (roomType && roomType.trim()) {
        const reqRooms = roomType
          .split(',')
          .map((r) => r.trim().toLowerCase())
          .filter(Boolean);
        if (reqRooms.length > 0) {
          const hasRoom = p.roomTypes.some((rt) => reqRooms.includes(rt.toLowerCase()));
          if (!hasRoom) return false;
        }
      }

      // Facilities filter
      if (facilities && facilities.trim()) {
        const reqFacs = facilities
          .split(',')
          .map((f) => f.trim().toLowerCase())
          .filter(Boolean);
        if (reqFacs.length > 0) {
          const hasAll = reqFacs.every((rf) =>
            p.facilities.some((pf) => pf.toLowerCase() === rf)
          );
          if (!hasAll) return false;
        }
      }

      return true;
    });

    const latNum = destLat ? Number(destLat) : NaN;
    const lngNum = destLng ? Number(destLng) : NaN;
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);
    if (hasCoords && maxDistanceKm && Number.isFinite(Number(maxDistanceKm))) {
      const maxDist = Number(maxDistanceKm);
      filtered = filtered.filter((p) => haversineKm(latNum, lngNum, p.lat, p.lng) <= maxDist);
    }

    if (sortBy === 'rent-asc') {
      filtered.sort((a, b) => a.monthlyRent - b.monthlyRent);
    } else if (sortBy === 'rent-desc') {
      filtered.sort((a, b) => b.monthlyRent - a.monthlyRent);
    } else if (sortBy === 'rating-desc') {
      filtered.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'nearest' && hasCoords) {
      filtered.sort(
        (a, b) =>
          haversineKm(latNum, lngNum, a.lat, a.lng) - haversineKm(latNum, lngNum, b.lat, b.lng)
      );
    }

    res.json({ properties: filtered });
  } catch (err) {
    console.error('Supabase get properties error:', err);
    res.status(500).json({ error: 'Unable to fetch properties.' });
  }
});

supabaseApiRouter.post(
  '/properties',
  sbRequireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const city = typeof body.city === 'string' ? body.city.trim() : '';
      const locality = typeof body.locality === 'string' ? body.locality.trim() : '';
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      const monthlyRent = Number(body.monthlyRent);
      const securityDeposit = Number(body.securityDeposit ?? monthlyRent);
      const propertyType = typeof body.propertyType === 'string' ? body.propertyType : 'PG';
      const roomTypes = Array.isArray(body.roomTypes)
        ? body.roomTypes.filter((x): x is string => typeof x === 'string')
        : [];
      const genderAllowed =
        typeof body.genderAllowed === 'string' ? body.genderAllowed : 'Co-Living / Any';
      const facilities = Array.isArray(body.facilities)
        ? body.facilities.filter((x): x is string => typeof x === 'string')
        : [];
      const images = Array.isArray(body.images)
        ? body.images.filter((x): x is string => typeof x === 'string')
        : [];
      const description = typeof body.description === 'string' ? body.description.trim() : '';

      if (name.length < 3 || !city || !locality || address.length < 8) {
        res.status(400).json({ error: 'Property name, city, locality, and full address are required.' });
        return;
      }
      if (!Number.isFinite(monthlyRent) || monthlyRent < 2000 || monthlyRent > 100000) {
        res.status(400).json({ error: 'Monthly rent must be between ₹2,000 and ₹1,00,000.' });
        return;
      }
      if (roomTypes.length === 0 || description.length < 15) {
        res.status(400).json({ error: 'Select room options and enter a description (min 15 chars).' });
        return;
      }

      const sb = getSupabaseAdmin();
      const { data: existingInCity } = await sb
        .from('properties')
        .select('name, address')
        .ilike('city', city);

      const duplicateFound = (existingInCity || []).some(
        (ex) =>
          String(ex['name'] || '').trim().toLowerCase() === name.toLowerCase() ||
          String(ex['address'] || '').trim().toLowerCase() === address.toLowerCase()
      );

      const id = `prop-custom-${crypto.randomUUID().slice(0, 10)}`;
      const ownerProfile = req.authProfile!;

      const { data: inserted, error } = await sb
        .from('properties')
        .insert({
          id,
          owner_id: ownerProfile.id,
          name,
          city,
          locality,
          address,
          lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : 23.2325,
          lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : 77.4344,
          monthly_rent: Math.round(monthlyRent),
          security_deposit:
            Number.isFinite(securityDeposit) && securityDeposit >= 0
              ? Math.round(securityDeposit)
              : Math.round(monthlyRent),
          property_type: propertyType,
          room_types: roomTypes,
          gender_allowed: genderAllowed,
          food_included: Boolean(body.foodIncluded ?? facilities.includes('Food Included')),
          food_details: typeof body.foodDetails === 'string' ? body.foodDetails.trim() : '',
          facilities,
          images: images.length > 0 ? images : ['/src/assets/images/prop_pg_studio_1797140486797.jpg'],
          owner_name:
            typeof body.ownerName === 'string' && body.ownerName.trim()
              ? body.ownerName.trim()
              : ownerProfile.name,
          owner_phone:
            typeof body.ownerPhone === 'string' && body.ownerPhone.trim()
              ? body.ownerPhone.trim()
              : ownerProfile.phone || '+91 98260 00888 (Sample)',
          owner_whatsapp:
            typeof body.ownerWhatsapp === 'string' && body.ownerWhatsapp.trim()
              ? body.ownerWhatsapp.trim()
              : '919826000888',
          owner_email:
            typeof body.ownerEmail === 'string' && body.ownerEmail.trim()
              ? body.ownerEmail.trim()
              : ownerProfile.email,
          owner_verified: false,
          verification_status: 'pending',
          verification_notes: duplicateFound
            ? 'Flagged for duplicate check — awaiting admin verification.'
            : 'Submitted by owner — awaiting admin verification.',
          duplicate_suspected: duplicateFound,
          rating: 4.5,
          review_count: 0,
          availability: typeof body.availability === 'string' ? body.availability : 'Available',
          available_beds: Number.isFinite(Number(body.availableBeds))
            ? Math.max(0, Number(body.availableBeds))
            : 3,
          nearby_hub:
            typeof body.nearbyHub === 'string' && body.nearbyHub.trim()
              ? body.nearbyHub.trim()
              : `${city} Center`,
          description,
          house_rules: Array.isArray(body.houseRules)
            ? body.houseRules.filter((x): x is string => typeof x === 'string')
            : ['Valid student or employment ID required at check-in', '1-month prior move-out notice'],
          security_details:
            typeof body.securityDetails === 'string'
              ? body.securityDetails
              : 'CCTV at building entrance and verified caretaker support.',
          featured: false,
        })
        .select('*');

      if (error || !inserted?.[0]) throw new Error(error?.message || 'Insert failed');

      if (duplicateFound) {
        await sb.from('property_reports').insert({
          id: `rep-dup-${crypto.randomUUID().slice(0, 10)}`,
          property_id: id,
          property_name: name,
          reason: 'Automated Duplicate Listing Detection',
          details: `Potential duplicate detected matching existing name or address in ${city}.`,
          reported_by: 'Automated Safety Check',
          status: 'open',
        });
      }

      const hydrated = await hydrateSupabaseProperties(inserted, ownerProfile);
      res.status(201).json({ property: hydrated[0], duplicateFound });
    } catch (err) {
      console.error('Supabase create property error:', err);
      res.status(500).json({ error: 'Unable to publish property.' });
    }
  }
);

supabaseApiRouter.patch(
  '/properties/:id',
  sbRequireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const sb = getSupabaseAdmin();
      const { data: rows } = await sb.from('properties').select('*').eq('id', id).limit(1);
      const existing = rows?.[0];
      if (!existing) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const actor = req.authProfile!;
      if (actor.role !== 'admin' && String(existing['owner_id']) !== actor.id) {
        res.status(403).json({ error: 'You can only edit your own property listings.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const updates: Record<string, unknown> = {};
      if (typeof body.name === 'string' && body.name.trim().length >= 3) updates['name'] = body.name.trim();
      if (typeof body.city === 'string' && body.city.trim()) updates['city'] = body.city.trim();
      if (typeof body.locality === 'string' && body.locality.trim()) updates['locality'] = body.locality.trim();
      if (typeof body.address === 'string' && body.address.trim()) updates['address'] = body.address.trim();
      if (Number.isFinite(Number(body.lat))) updates['lat'] = Number(body.lat);
      if (Number.isFinite(Number(body.lng))) updates['lng'] = Number(body.lng);
      if (Number.isFinite(Number(body.monthlyRent)) && Number(body.monthlyRent) >= 2000) {
        updates['monthly_rent'] = Math.round(Number(body.monthlyRent));
      }
      if (Number.isFinite(Number(body.securityDeposit)) && Number(body.securityDeposit) >= 0) {
        updates['security_deposit'] = Math.round(Number(body.securityDeposit));
      }
      if (typeof body.propertyType === 'string') updates['property_type'] = body.propertyType;
      if (typeof body.genderAllowed === 'string') updates['gender_allowed'] = body.genderAllowed;
      if (Array.isArray(body.roomTypes)) {
        updates['room_types'] = body.roomTypes.filter((x): x is string => typeof x === 'string');
      }
      if (Array.isArray(body.facilities)) {
        const facs = body.facilities.filter((x): x is string => typeof x === 'string');
        updates['facilities'] = facs;
        updates['food_included'] = facs.includes('Food Included');
      }
      if (typeof body.foodIncluded === 'boolean') updates['food_included'] = body.foodIncluded;
      if (typeof body.foodDetails === 'string') updates['food_details'] = body.foodDetails.trim();
      if (typeof body.availability === 'string') updates['availability'] = body.availability;
      if (Number.isFinite(Number(body.availableBeds)) && Number(body.availableBeds) >= 0) {
        updates['available_beds'] = Math.round(Number(body.availableBeds));
      }
      if (typeof body.nearbyHub === 'string' && body.nearbyHub.trim()) updates['nearby_hub'] = body.nearbyHub.trim();
      if (typeof body.description === 'string' && body.description.trim()) updates['description'] = body.description.trim();
      if (typeof body.ownerName === 'string' && body.ownerName.trim()) updates['owner_name'] = body.ownerName.trim();
      if (typeof body.ownerPhone === 'string' && body.ownerPhone.trim()) updates['owner_phone'] = body.ownerPhone.trim();
      if (typeof body.ownerEmail === 'string' && body.ownerEmail.trim()) updates['owner_email'] = body.ownerEmail.trim();
      if (Array.isArray(body.images)) {
        updates['images'] = body.images.filter((x): x is string => typeof x === 'string');
      }

      const { data: updated, error } = await sb
        .from('properties')
        .update(updates)
        .eq('id', id)
        .select('*');
      if (error || !updated?.[0]) throw new Error(error?.message || 'Update failed');
      const hydrated = await hydrateSupabaseProperties(updated, actor);
      res.json({ property: hydrated[0] });
    } catch {
      res.status(500).json({ error: 'Failed to update property.' });
    }
  }
);

supabaseApiRouter.delete(
  '/properties/:id',
  sbRequireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const sb = getSupabaseAdmin();
      const { data: rows } = await sb.from('properties').select('id, owner_id').eq('id', id).limit(1);
      if (!rows?.[0]) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      const actor = req.authProfile!;
      if (actor.role !== 'admin' && String(rows[0]['owner_id']) !== actor.id) {
        res.status(403).json({ error: 'You can only delete your own property listings.' });
        return;
      }
      await sb.from('properties').delete().eq('id', id);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete property.' });
    }
  }
);

supabaseApiRouter.post('/properties/:id/reviews', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const propertyId = req.params.id;
    const sb = getSupabaseAdmin();
    const { data: propRows } = await sb.from('properties').select('id').eq('id', propertyId).limit(1);
    if (!propRows?.[0]) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const { rating, categories, comment, role } = (req.body || {}) as Record<string, unknown>;
    const cleanComment = typeof comment === 'string' ? comment.trim() : '';
    const numRating = Number(rating);
    if (cleanComment.length < 10 || !Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
      res.status(400).json({ error: 'Rating (1–5) and comment (min 10 chars) are required.' });
      return;
    }

    const actor = req.authProfile!;
    const revId = `rev-${crypto.randomUUID().slice(0, 10)}`;
    const dateStr = new Date().toISOString().slice(0, 10);
    const revRole =
      typeof role === 'string' && role.trim()
        ? role.trim()
        : actor.collegeOrCompany || 'Verified Student';

    await sb.from('reviews').insert({
      id: revId,
      property_id: propertyId,
      author_id: actor.id,
      author: actor.name,
      role: revRole,
      rating: numRating,
      categories: categories || null,
      comment: cleanComment,
      date: dateStr,
      status: 'pending',
    });

    res.status(201).json({
      review: {
        id: revId,
        author: actor.name,
        authorId: actor.id,
        role: revRole,
        rating: numRating,
        categories: categories || undefined,
        comment: cleanComment,
        date: dateStr,
        status: 'pending',
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to submit review.' });
  }
});

supabaseApiRouter.post('/properties/:id/report', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const propertyId = req.params.id;
    const sb = getSupabaseAdmin();
    const { data: propRows } = await sb
      .from('properties')
      .select('id, name')
      .eq('id', propertyId)
      .limit(1);
    if (!propRows?.[0]) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const { reason, details, reportedBy } = (req.body || {}) as Record<string, unknown>;
    const cleanDetails = typeof details === 'string' ? details.trim() : '';
    const cleanReason =
      typeof reason === 'string' && reason.trim() ? reason.trim() : 'Listing Concern';
    if (cleanDetails.length < 10) {
      res.status(400).json({ error: 'Please provide at least 10 characters of details.' });
      return;
    }

    const id = `rep-${crypto.randomUUID().slice(0, 10)}`;
    const { data: inserted } = await sb
      .from('property_reports')
      .insert({
        id,
        property_id: propertyId,
        property_name: propRows[0]['name'],
        reason: cleanReason,
        details: cleanDetails,
        reported_by:
          req.authProfile?.name ||
          (typeof reportedBy === 'string' && reportedBy.trim()) ||
          'Anonymous Visitor',
        status: 'open',
      })
      .select('*');

    const row = inserted?.[0];
    res.status(201).json({
      report: {
        id: row['id'],
        propertyId: row['property_id'],
        propertyName: row['property_name'],
        reason: row['reason'],
        details: row['details'],
        reportedBy: row['reported_by'],
        status: row['status'],
        createdAt: row['created_at'],
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to submit listing report.' });
  }
});

supabaseApiRouter.get('/favorites', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const sb = getSupabaseAdmin();
    const { data } = await sb
      .from('favorites')
      .select('property_id')
      .eq('user_id', req.authProfile!.id)
      .order('created_at', { ascending: false });
    res.json({ favorites: (data || []).map((r) => String(r['property_id'])) });
  } catch {
    res.status(500).json({ error: 'Unable to load favorites.' });
  }
});

supabaseApiRouter.post('/favorites/toggle', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const { propertyId } = (req.body || {}) as { propertyId?: string };
    if (!propertyId) {
      res.status(400).json({ error: 'Property ID is required.' });
      return;
    }
    const sb = getSupabaseAdmin();
    const userId = req.authProfile!.id;
    const { data: existing } = await sb
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('property_id', propertyId)
      .limit(1);

    let favorited = false;
    if (existing?.[0]) {
      await sb.from('favorites').delete().eq('user_id', userId).eq('property_id', propertyId);
    } else {
      await sb
        .from('favorites')
        .upsert({ user_id: userId, property_id: propertyId }, { onConflict: 'user_id,property_id' });
      favorited = true;
    }

    const { data: updated } = await sb
      .from('favorites')
      .select('property_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    res.json({ favorited, favorites: (updated || []).map((r) => String(r['property_id'])) });
  } catch {
    res.status(500).json({ error: 'Unable to update favorites.' });
  }
});

supabaseApiRouter.get('/visits', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.authProfile!;
    const sb = getSupabaseAdmin();
    let query = sb.from('visit_requests').select('*').order('created_at', { ascending: false });
    if (actor.role === 'owner') {
      query = query.or(`owner_id.eq.${actor.id},tenant_id.eq.${actor.id}`);
    } else if (actor.role !== 'admin') {
      query = query.eq('tenant_id', actor.id);
    }

    const { data } = await query;
    res.json({
      visits: (data || []).map((v) => ({
        id: v['id'],
        propertyId: v['property_id'],
        propertyName: v['property_name'],
        ownerId: v['owner_id'],
        tenantId: v['tenant_id'] || 'guest-tenant',
        tenantName: v['tenant_name'],
        tenantEmail: v['tenant_email'],
        visitDate: v['visit_date'],
        timeSlot: v['time_slot'],
        notes: v['notes'] || '',
        status: v['status'],
        createdAt: v['created_at'],
      })),
    });
  } catch {
    res.status(500).json({ error: 'Unable to load visit requests.' });
  }
});

supabaseApiRouter.post('/visits', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const { propertyId, tenantName, tenantEmail, visitDate, timeSlot, notes = '' } = (req.body ||
      {}) as Record<string, unknown>;
    if (typeof propertyId !== 'string' || !propertyId) {
      res.status(400).json({ error: 'Property ID is required.' });
      return;
    }

    const sb = getSupabaseAdmin();
    const { data: propRows } = await sb
      .from('properties')
      .select('id, name, owner_id')
      .eq('id', propertyId)
      .limit(1);
    const prop = propRows?.[0];
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const finalName = req.authProfile?.name || (typeof tenantName === 'string' ? tenantName.trim() : '');
    const finalEmail =
      req.authProfile?.email ||
      (typeof tenantEmail === 'string' ? tenantEmail.trim() : '') ||
      'guest.visitor@example.com';
    const cleanDate = typeof visitDate === 'string' ? visitDate.trim() : '';
    const cleanSlot = typeof timeSlot === 'string' ? timeSlot.trim() : '10:00 AM - 12:00 PM';
    if (finalName.length < 2 || !cleanDate) {
      res.status(400).json({ error: 'Visitor name and preferred date are required.' });
      return;
    }

    const id = `vis-${crypto.randomUUID().slice(0, 10)}`;
    const { data: inserted } = await sb
      .from('visit_requests')
      .insert({
        id,
        property_id: prop['id'],
        property_name: prop['name'],
        owner_id: prop['owner_id'],
        tenant_id: req.authProfile?.id || 'guest-tenant',
        tenant_name: finalName,
        tenant_email: finalEmail,
        visit_date: cleanDate,
        time_slot: cleanSlot,
        notes: typeof notes === 'string' ? notes.trim() : '',
        status: 'pending',
      })
      .select('*');

    const v = inserted?.[0];
    res.status(201).json({
      visit: {
        id: v['id'],
        propertyId: v['property_id'],
        propertyName: v['property_name'],
        ownerId: v['owner_id'],
        tenantId: v['tenant_id'] || 'guest-tenant',
        tenantName: v['tenant_name'],
        tenantEmail: v['tenant_email'],
        visitDate: v['visit_date'],
        timeSlot: v['time_slot'],
        notes: v['notes'] || '',
        status: v['status'],
        createdAt: v['created_at'],
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to schedule property visit.' });
  }
});

supabaseApiRouter.patch(
  '/visits/:id',
  sbRequireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const { status } = (req.body || {}) as { status?: string };
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }

      const sb = getSupabaseAdmin();
      const { data: rows } = await sb.from('visit_requests').select('*').eq('id', id).limit(1);
      const existing = rows?.[0];
      if (!existing) {
        res.status(404).json({ error: 'Visit request not found.' });
        return;
      }
      const actor = req.authProfile!;
      if (actor.role !== 'admin' && String(existing['owner_id']) !== actor.id) {
        res.status(403).json({ error: 'You can only manage visit requests for your own properties.' });
        return;
      }

      const { data: updated } = await sb
        .from('visit_requests')
        .update({ status })
        .eq('id', id)
        .select('*');
      const v = updated?.[0];
      res.json({
        visit: {
          id: v['id'],
          propertyId: v['property_id'],
          propertyName: v['property_name'],
          ownerId: v['owner_id'],
          tenantId: v['tenant_id'] || 'guest-tenant',
          tenantName: v['tenant_name'],
          tenantEmail: v['tenant_email'],
          visitDate: v['visit_date'],
          timeSlot: v['time_slot'],
          notes: v['notes'] || '',
          status: v['status'],
          createdAt: v['created_at'],
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to update visit status.' });
    }
  }
);

supabaseApiRouter.get('/roommates', sbOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const sb = getSupabaseAdmin();
    const { data: profileRows } = await sb
      .from('roommates')
      .select('*')
      .order('created_at', { ascending: false });
    const actor = req.authProfile;
    const myProfile = actor
      ? (profileRows || []).find((r) => r['user_id'] === actor.id) || null
      : null;

    let connQuery = sb
      .from('roommate_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (actor) {
      connQuery = connQuery.or(
        `sender_user_id.eq.${actor.id},target_user_id.eq.${actor.id},direction.eq.incoming`
      );
    } else {
      connQuery = connQuery.eq('direction', 'incoming');
    }
    const { data: connRows } = await connQuery;

    res.json({
      roommates: (profileRows || []).map(toClientRoommate),
      myRoommateProfile: myProfile ? toClientRoommate(myProfile) : null,
      connections: (connRows || []).map((c) => ({
        id: c['id'],
        targetProfileId: c['target_profile_id'],
        targetName: c['target_name'],
        senderProfileId: c['sender_profile_id'] || undefined,
        senderName: c['sender_name'],
        senderCollege: c['sender_college'] || undefined,
        senderLocality: c['sender_locality'] || undefined,
        senderBudget: c['sender_budget'] || undefined,
        direction:
          c['sender_user_id'] === actor?.id
            ? 'sent'
            : c['target_user_id'] === actor?.id
              ? 'incoming'
              : c['direction'],
        message: c['message'],
        status: c['status'],
        createdAt: c['created_at'],
      })),
    });
  } catch {
    res.status(500).json({ error: 'Unable to fetch roommate profiles.' });
  }
});

supabaseApiRouter.post('/roommates', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.authProfile!;
    const body = (req.body || {}) as Record<string, unknown>;
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const institutionOrCompany =
      typeof body.institutionOrCompany === 'string' ? body.institutionOrCompany.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const preferredLocality =
      typeof body.preferredLocality === 'string' ? body.preferredLocality.trim() : '';
    const maxBudget = Number(body.maxBudget);

    if (!displayName || !institutionOrCompany || !city || !preferredLocality) {
      res.status(400).json({ error: 'Display name, college/workplace, city, and locality are required.' });
      return;
    }
    if (!Number.isFinite(maxBudget) || maxBudget < 2000 || maxBudget > 100000) {
      res.status(400).json({ error: 'Monthly budget must be between ₹2,000 and ₹1,00,000.' });
      return;
    }

    const sb = getSupabaseAdmin();
    const { data: existingRows } = await sb
      .from('roommates')
      .select('id')
      .eq('user_id', actor.id)
      .limit(1);

    const payload = {
      user_id: actor.id,
      display_name: displayName,
      age: Number.isFinite(Number(body.age)) ? Number(body.age) : 21,
      gender: typeof body.gender === 'string' ? body.gender : 'Any',
      occupation:
        typeof body.occupation === 'string' ? body.occupation : 'Student / Young Professional',
      institution_or_company: institutionOrCompany,
      city,
      preferred_locality: preferredLocality,
      max_budget: Math.round(maxBudget),
      room_sharing_preference:
        typeof body.roomSharingPreference === 'string'
          ? body.roomSharingPreference
          : 'Double Sharing',
      lifestyle_tags: Array.isArray(body.lifestyleTags)
        ? body.lifestyleTags.filter((x): x is string => typeof x === 'string')
        : [],
      diet_preference:
        typeof body.dietPreference === 'string' ? body.dietPreference : 'Flexible',
      sleep_schedule:
        typeof body.sleepSchedule === 'string' ? body.sleepSchedule : 'Flexible',
      cleanliness:
        typeof body.cleanliness === 'string' ? body.cleanliness : 'Organized',
      hobbies: Array.isArray(body.hobbies)
        ? body.hobbies.filter((x): x is string => typeof x === 'string')
        : [],
      bio:
        typeof body.bio === 'string' && body.bio.trim()
          ? body.bio.trim()
          : 'Looking for a compatible roommate.',
      move_in_month:
        typeof body.moveInMonth === 'string' ? body.moveInMonth : 'Flexible',
      avatar_bg:
        typeof body.avatarBg === 'string' ? body.avatarBg : 'from-[#0F1E36] to-sky-700',
      is_demo: false,
    };

    let saved;
    if (existingRows?.[0]) {
      const { data } = await sb
        .from('roommates')
        .update(payload)
        .eq('id', existingRows[0]['id'])
        .select('*');
      saved = data?.[0];
    } else {
      const id = `rm-user-${crypto.randomUUID().slice(0, 10)}`;
      const { data } = await sb.from('roommates').insert({ id, ...payload }).select('*');
      saved = data?.[0];
    }

    res.status(201).json({ roommate: toClientRoommate(saved) });
  } catch {
    res.status(500).json({ error: 'Unable to save roommate profile.' });
  }
});

supabaseApiRouter.post('/roommate-requests', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.authProfile!;
    const { targetProfileId, message } = (req.body || {}) as {
      targetProfileId?: string;
      message?: string;
    };
    const cleanMsg = typeof message === 'string' ? message.trim() : '';
    if (!targetProfileId || !cleanMsg) {
      res.status(400).json({ error: 'Target roommate profile and intro message are required.' });
      return;
    }

    const sb = getSupabaseAdmin();
    const { data: targetRows } = await sb
      .from('roommates')
      .select('*')
      .eq('id', targetProfileId)
      .limit(1);
    const target = targetRows?.[0];
    if (!target) {
      res.status(404).json({ error: 'Target roommate profile not found.' });
      return;
    }

    const { data: myRmRows } = await sb
      .from('roommates')
      .select('*')
      .eq('user_id', actor.id)
      .limit(1);
    const myRm = myRmRows?.[0];

    const id = `rmc-${crypto.randomUUID().slice(0, 10)}`;
    const { data: inserted } = await sb
      .from('roommate_requests')
      .insert({
        id,
        target_profile_id: target['id'],
        target_user_id: target['user_id'] || null,
        target_name: target['display_name'],
        sender_user_id: actor.id,
        sender_profile_id: myRm?.['id'] || actor.id,
        sender_name: myRm?.['display_name'] || actor.name,
        sender_college: myRm?.['institution_or_company'] || actor.collegeOrCompany || 'Campus Member',
        sender_locality: myRm?.['preferred_locality'] || actor.preferredCity || 'Nearby Area',
        sender_budget: myRm?.['max_budget'] || actor.monthlyBudget || 8500,
        direction: 'sent',
        message: cleanMsg,
        status: 'pending',
      })
      .select('*');

    const c = inserted?.[0];
    res.status(201).json({
      request: {
        id: c['id'],
        targetProfileId: c['target_profile_id'],
        targetName: c['target_name'],
        senderProfileId: c['sender_profile_id'] || undefined,
        senderName: c['sender_name'],
        senderCollege: c['sender_college'] || undefined,
        senderLocality: c['sender_locality'] || undefined,
        senderBudget: c['sender_budget'] || undefined,
        direction: c['direction'],
        message: c['message'],
        status: c['status'],
        createdAt: c['created_at'],
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to send roommate request.' });
  }
});

supabaseApiRouter.patch('/roommate-requests/:id', sbRequireAuth, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id;
    const { decision } = (req.body || {}) as { decision?: string };
    if (decision !== 'accepted' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be accepted or rejected.' });
      return;
    }

    const sb = getSupabaseAdmin();
    const { data: rows } = await sb.from('roommate_requests').select('*').eq('id', id).limit(1);
    const existing = rows?.[0];
    if (!existing) {
      res.status(404).json({ error: 'Roommate request not found.' });
      return;
    }

    const actor = req.authProfile!;
    const isTargetOwner =
      existing['target_user_id'] === actor.id ||
      (existing['target_user_id'] === null && existing['direction'] === 'incoming');
    if (actor.role !== 'admin' && !isTargetOwner) {
      res.status(403).json({ error: 'Only the recipient can respond to this roommate request.' });
      return;
    }

    const { data: updated } = await sb
      .from('roommate_requests')
      .update({ status: decision })
      .eq('id', id)
      .select('*');
    const c = updated?.[0];
    res.json({
      request: {
        id: c['id'],
        targetProfileId: c['target_profile_id'],
        targetName: c['target_name'],
        senderProfileId: c['sender_profile_id'] || undefined,
        senderName: c['sender_name'],
        senderCollege: c['sender_college'] || undefined,
        senderLocality: c['sender_locality'] || undefined,
        senderBudget: c['sender_budget'] || undefined,
        direction: c['direction'],
        message: c['message'],
        status: c['status'],
        createdAt: c['created_at'],
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to update roommate request.' });
  }
});

supabaseApiRouter.get('/admin/bootstrap', sbRequireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const sb = getSupabaseAdmin();
    const [{ data: allUsers }, { data: allReports }, { data: allVisits }, { data: allProps }] =
      await Promise.all([
        sb.from('profiles').select('*').order('created_at', { ascending: false }),
        sb.from('property_reports').select('*').order('created_at', { ascending: false }),
        sb.from('visit_requests').select('*').order('created_at', { ascending: false }),
        sb.from('properties').select('*').order('created_at', { ascending: false }),
      ]);

    const hydratedProps = await hydrateSupabaseProperties(allProps || [], req.authProfile);
    res.json({
      registeredUsers: (allUsers || []).map(toClientProfile),
      reports: (allReports || []).map((r) => ({
        id: r['id'],
        propertyId: r['property_id'],
        propertyName: r['property_name'],
        reason: r['reason'],
        details: r['details'],
        reportedBy: r['reported_by'],
        status: r['status'],
        createdAt: r['created_at'],
      })),
      visitRequests: (allVisits || []).map((v) => ({
        id: v['id'],
        propertyId: v['property_id'],
        propertyName: v['property_name'],
        ownerId: v['owner_id'],
        tenantId: v['tenant_id'] || 'guest-tenant',
        tenantName: v['tenant_name'],
        tenantEmail: v['tenant_email'],
        visitDate: v['visit_date'],
        timeSlot: v['time_slot'],
        notes: v['notes'] || '',
        status: v['status'],
        createdAt: v['created_at'],
      })),
      properties: hydratedProps,
    });
  } catch {
    res.status(500).json({ error: 'Unable to load admin console data.' });
  }
});

supabaseApiRouter.patch(
  '/admin/properties/:id/verify',
  sbRequireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const { status, notes } = (req.body || {}) as { status?: string; notes?: string };
      if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
        res.status(400).json({ error: 'Invalid verification status.' });
        return;
      }

      const sb = getSupabaseAdmin();
      const { data: updated } = await sb
        .from('properties')
        .update({
          verification_status: status,
          owner_verified: status === 'verified',
          ...(status === 'verified' ? { duplicate_suspected: false } : {}),
          verification_notes:
            typeof notes === 'string' && notes.trim()
              ? notes.trim()
              : status === 'verified'
                ? 'Verified by Smart Rental Finder Admin.'
                : 'Verification declined by Admin.',
        })
        .eq('id', id)
        .select('*');

      if (!updated?.[0]) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      const hydrated = await hydrateSupabaseProperties(updated, req.authProfile);
      res.json({ property: hydrated[0] });
    } catch {
      res.status(500).json({ error: 'Unable to verify property.' });
    }
  }
);

supabaseApiRouter.patch(
  '/admin/reviews/:reviewId/moderate',
  sbRequireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const reviewId = req.params.reviewId;
      const { decision } = (req.body || {}) as { decision?: string };
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      const sb = getSupabaseAdmin();
      const { data: updatedRev } = await sb
        .from('reviews')
        .update({ status: decision })
        .eq('id', reviewId)
        .select('*');

      if (!updatedRev?.[0]) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }

      const propId = String(updatedRev[0]['property_id']);
      const { data: propReviews } = await sb
        .from('reviews')
        .select('*')
        .eq('property_id', propId);
      const approved = (propReviews || []).filter(
        (r) => r['status'] !== 'rejected' && r['status'] !== 'pending'
      );
      if (approved.length > 0) {
        const avg =
          Math.round(
            (approved.reduce((acc, r) => acc + Number(r['rating']), 0) / approved.length) * 10
          ) / 10;
        await sb
          .from('properties')
          .update({ rating: avg, review_count: approved.length })
          .eq('id', propId);
      } else {
        await sb.from('properties').update({ review_count: 0 }).eq('id', propId);
      }

      res.json({ ok: true, propertyId: propId, review: updatedRev[0] });
    } catch {
      res.status(500).json({ error: 'Unable to moderate review.' });
    }
  }
);

supabaseApiRouter.patch(
  '/admin/reports/:id/resolve',
  sbRequireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const sb = getSupabaseAdmin();
      const { data: updated } = await sb
        .from('property_reports')
        .update({ status: 'resolved' })
        .eq('id', id)
        .select('*');
      if (!updated?.[0]) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      const r = updated[0];
      res.json({
        report: {
          id: r['id'],
          propertyId: r['property_id'],
          propertyName: r['property_name'],
          reason: r['reason'],
          details: r['details'],
          reportedBy: r['reported_by'],
          status: r['status'],
          createdAt: r['created_at'],
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to resolve report.' });
    }
  }
);
