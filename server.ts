import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { eq, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { properties as propertiesTable } from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { optionalAuth, type AuthRequest } from './src/middleware/auth.ts';
import { apiRouter } from './src/routes/api.ts';
import {
  getSupabaseAdmin,
  getSupabaseAnon,
  getSupabasePublishableKey,
  getSupabaseServiceKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from './src/lib/supabase.ts';
import {
  loadSupabasePropertiesForAi,
  sbOptionalAuth,
  supabaseApiRouter,
} from './src/routes/supabase-api.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Strictly read-only Supabase connection diagnostic (exposes zero keys/secrets)
app.get('/api/health/supabase', async (_req, res) => {
  const url = getSupabaseUrl();
  const pubKey = getSupabasePublishableKey();
  const svcKey = getSupabaseServiceKey();

  const urlValid = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url);
  const keyFormatHint = svcKey
    ? svcKey.startsWith('sb_publishable_')
      ? 'publishable_key_in_service_slot'
      : 'configured'
    : 'missing';

  const envStatus = {
    SUPABASE_URL: Boolean(url),
    SUPABASE_URL_VALID_HTTPS: urlValid,
    SUPABASE_PUBLISHABLE_KEY: Boolean(pubKey),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(svcKey),
    SERVICE_KEY_ROLE_CHECK: keyFormatHint,
    VITE_SUPABASE_URL: Boolean(process.env['VITE_SUPABASE_URL']),
    VITE_SUPABASE_PUBLISHABLE_KEY: Boolean(process.env['VITE_SUPABASE_PUBLISHABLE_KEY']),
  };

  let anonInit = false;
  let adminInit = false;
  let anonError: string | null = null;
  let adminError: string | null = null;

  try {
    if (urlValid && (pubKey || svcKey)) {
      getSupabaseAnon();
      anonInit = true;
    }
  } catch (e) {
    anonError = e instanceof Error ? e.message : 'Anon init failed';
  }

  try {
    if (urlValid && svcKey) {
      getSupabaseAdmin();
      adminInit = true;
    }
  } catch (e) {
    adminError = e instanceof Error ? e.message : 'Admin init failed';
  }

  const tables = [
    'profiles',
    'properties',
    'roommates',
    'favorites',
    'reviews',
    'visit_requests',
    'roommate_requests',
    'property_reports',
  ];

  const anonTables: Record<string, { ok: boolean; code?: string; message?: string; count?: number }> = {};
  const adminTables: Record<string, { ok: boolean; code?: string; message?: string; count?: number }> = {};
  let anonSessionResult: { ok: boolean; sessionActive: boolean; error?: string } = {
    ok: false,
    sessionActive: false,
    error: 'Supabase client not initialized',
  };
  let adminAuthResult: { ok: boolean; error?: string } = {
    ok: false,
    error: 'Supabase admin client not initialized',
  };
  let storageResult: { ok: boolean; buckets: string[]; hasPropertyImagesBucket: boolean; error?: string } = {
    ok: false,
    buckets: [],
    hasPropertyImagesBucket: false,
    error: 'Supabase client not initialized',
  };

  if (anonInit) {
    const anon = getSupabaseAnon();
    for (const t of tables) {
      const r = await anon.from(t).select('id', { count: 'exact' }).limit(1);
      anonTables[t] = r.error
        ? { ok: false, code: r.error.code, message: r.error.message }
        : { ok: true, count: r.count ?? r.data?.length ?? 0 };
    }
    const sess = await anon.auth.getSession();
    anonSessionResult = {
      ok: !sess.error,
      sessionActive: Boolean(sess.data?.session),
      error: sess.error?.message,
    };
    const bRes = await anon.storage.listBuckets();
    if (!bRes.error) {
      const names = (bRes.data || []).map((b) => b.name);
      storageResult = {
        ok: true,
        buckets: names,
        hasPropertyImagesBucket: names.includes('property-images'),
      };
    } else {
      storageResult = {
        ok: false,
        buckets: [],
        hasPropertyImagesBucket: false,
        error: bRes.error.message,
      };
    }
  }

  if (adminInit) {
    const admin = getSupabaseAdmin();
    for (const t of tables) {
      const r = await admin.from(t).select('id', { count: 'exact' }).limit(1);
      adminTables[t] = r.error
        ? { ok: false, code: r.error.code, message: r.error.message }
        : { ok: true, count: r.count ?? r.data?.length ?? 0 };
    }
    const uRes = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    adminAuthResult = { ok: !uRes.error, error: uRes.error?.message };
    const bRes = await admin.storage.listBuckets();
    if (!bRes.error) {
      const names = (bRes.data || []).map((b) => b.name);
      storageResult = {
        ok: true,
        buckets: names,
        hasPropertyImagesBucket: names.includes('property-images'),
      };
    }
  }

  res.json({
    envStatus,
    clientInit: { anonInit, adminInit, anonError, adminError },
    anonTables,
    adminTables,
    anonSessionResult,
    adminAuthResult,
    storageResult,
  });
});

app.use('/api', (req, res, next) =>
  isSupabaseConfigured() ? supabaseApiRouter(req, res, next) : apiRouter(req, res, next)
);
const activeOptionalAuth: express.RequestHandler = (req, res, next) =>
  isSupabaseConfigured()
    ? sbOptionalAuth(req as AuthRequest, res, next)
    : optionalAuth(req as AuthRequest, res, next);

interface PropertyCandidate {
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
  foodType?: string;
  facilities: string[];
  rating: number;
  reviewCount: number;
  availability: string;
  nearbyHub: string;
  computedDistanceKm?: number;
}

interface RecommendationPreferences {
  city: string;
  locality: string;
  maxBudget: number;
  maxDistanceKm: number;
  propertyType: string;
  roomType: string;
  requiredFacilities: string[];
  foodPreference: string;
  genderPreference: string;
  destinationName?: string;
  destinationLat?: number;
  destinationLng?: number;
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

interface ScoredCandidate {
  property: PropertyCandidate;
  distanceKm: number;
  matchPercentage: number;
  matchedFacilities: string[];
  missingFacilities: string[];
  budgetDiff: number;
  ruleReason: string;
  breakdown: {
    budgetScore: number;
    distanceScore: number;
    facilityScore: number;
    typeScore: number;
    preferenceScore: number;
  };
}

function scoreProperties(
  properties: PropertyCandidate[],
  prefs: RecommendationPreferences
): ScoredCandidate[] {
  const eligible = properties.filter((p) => {
    if (p.availability === 'Full') return false;
    if (prefs.city && prefs.city !== 'All' && (p.city || '').toLowerCase() !== prefs.city.toLowerCase()) {
      return false;
    }
    if (prefs.genderPreference && prefs.genderPreference !== 'Any') {
      if (prefs.genderPreference === 'Female' && p.genderAllowed === 'Boys Only') return false;
      if (prefs.genderPreference === 'Male' && p.genderAllowed === 'Girls Only') return false;
    }
    if (prefs.maxBudget > 0 && p.monthlyRent > prefs.maxBudget * 1.45) {
      return false;
    }
    return true;
  });

  const scored = eligible.map((p) => {
    const distanceKm =
      typeof prefs.destinationLat === 'number' && typeof prefs.destinationLng === 'number'
        ? haversineKm(prefs.destinationLat, prefs.destinationLng, p.lat, p.lng)
        : typeof p.computedDistanceKm === 'number'
          ? p.computedDistanceKm
          : 2.5;

    // 1. Budget fit (28 pts)
    let budgetScore = 0;
    const budgetDiff = prefs.maxBudget - p.monthlyRent;
    if (p.monthlyRent <= prefs.maxBudget) {
      const savingsRatio = Math.min(1, budgetDiff / Math.max(1, prefs.maxBudget));
      budgetScore = 22 + savingsRatio * 6;
    } else if (p.monthlyRent <= prefs.maxBudget * 1.15) {
      budgetScore = 13;
    } else {
      budgetScore = 4;
    }

    // 2. Commute distance fit (25 pts)
    let distanceScore = 0;
    if (distanceKm <= prefs.maxDistanceKm) {
      const proximityRatio = 1 - distanceKm / Math.max(0.5, prefs.maxDistanceKm);
      distanceScore = 15 + proximityRatio * 10;
    } else if (distanceKm <= prefs.maxDistanceKm * 1.6) {
      distanceScore = 8;
    } else {
      distanceScore = 2;
    }

    // 3. Facilities fit (22 pts)
    const reqFacs = Array.isArray(prefs.requiredFacilities) ? prefs.requiredFacilities : [];
    const pFacs = Array.isArray(p.facilities) ? p.facilities : [];
    const matchedFacilities = reqFacs.filter((f) =>
      pFacs.some((pf) => pf.toLowerCase() === f.toLowerCase())
    );
    const missingFacilities = reqFacs.filter(
      (f) => !pFacs.some((pf) => pf.toLowerCase() === f.toLowerCase())
    );
    const facilityScore =
      reqFacs.length === 0 ? 20 : (matchedFacilities.length / reqFacs.length) * 22;

    // 4. Property type & Room sharing fit (15 pts)
    let typeScore = 0;
    const pRoomTypes = Array.isArray(p.roomTypes) ? p.roomTypes : [];
    const matchesPropertyType =
      !prefs.propertyType || prefs.propertyType === 'Any' || p.propertyType === prefs.propertyType;
    const matchesRoomType =
      !prefs.roomType ||
      prefs.roomType === 'Any' ||
      pRoomTypes.some((rt) => rt.toLowerCase() === prefs.roomType.toLowerCase());
    if (matchesPropertyType) typeScore += 7;
    if (matchesRoomType) typeScore += 8;

    // 5. Location (locality/hub), Food & Rating fit (10 pts)
    let preferenceScore = (Number(p.rating || 4.2) / 5) * 3.5;
    const locQuery = (prefs.locality || '').trim().toLowerCase();
    const destQuery = (prefs.destinationName || '').trim().toLowerCase();
    const pLocality = (p.locality || '').toLowerCase();
    const pHub = (p.nearbyHub || '').toLowerCase();

    const localityMatched = Boolean(
      locQuery && (pLocality.includes(locQuery) || (p.address || '').toLowerCase().includes(locQuery))
    );
    const hubMatched = Boolean(destQuery && (pHub.includes(destQuery) || destQuery.includes(pHub)));
    if (localityMatched) preferenceScore += 3.5;
    else if (hubMatched) preferenceScore += 2.5;
    else if (!locQuery) preferenceScore += 1.5;

    if (prefs.foodPreference === 'Food Included') {
      preferenceScore += p.foodIncluded ? 3 : 0;
    } else if (prefs.foodPreference === 'Self-Cooking / Optional') {
      preferenceScore += !p.foodIncluded ? 2.5 : 1.5;
    } else {
      preferenceScore += 2;
    }

    const total = Math.round(
      Math.min(99, Math.max(35, budgetScore + distanceScore + facilityScore + typeScore + preferenceScore))
    );

    const destLabel = prefs.destinationName || p.nearbyHub || p.city;
    const budgetPhrase =
      budgetDiff >= 0
        ? `fits your ₹${prefs.maxBudget.toLocaleString('en-IN')} budget at ₹${p.monthlyRent.toLocaleString('en-IN')}/mo (saving ₹${budgetDiff.toLocaleString('en-IN')})`
        : `is ₹${Math.abs(budgetDiff).toLocaleString('en-IN')} above your cap at ₹${p.monthlyRent.toLocaleString('en-IN')}/mo`;
    const distPhrase = `${distanceKm} km from ${destLabel} in ${p.locality}, ${p.city}`;
    const roomPhrase =
      prefs.roomType && prefs.roomType !== 'Any'
        ? matchesRoomType
          ? `offers your preferred ${prefs.roomType} (${p.propertyType})`
          : `offers ${pRoomTypes.join('/')} (${p.propertyType})`
        : `offers ${pRoomTypes.join('/')} (${p.propertyType})`;
    const facPhrase =
      matchedFacilities.length > 0
        ? `includes ${matchedFacilities.slice(0, 4).join(', ')}`
        : pFacs.length > 0
          ? `provides ${pFacs.slice(0, 3).join(', ')}`
          : 'covers essential stay amenities';
    const missingNote =
      missingFacilities.length > 0 ? ` Missing: ${missingFacilities.join(', ')}.` : '';

    return {
      property: p,
      distanceKm,
      matchPercentage: total,
      matchedFacilities,
      missingFacilities,
      budgetDiff,
      ruleReason: `This stay ${budgetPhrase} and sits ${distPhrase}. It ${roomPhrase} and ${facPhrase}.${missingNote}`,
      breakdown: {
        budgetScore: Math.round(budgetScore),
        distanceScore: Math.round(distanceScore),
        facilityScore: Math.round(facilityScore),
        typeScore: Math.round(typeScore),
        preferenceScore: Math.round(preferenceScore),
      },
    };
  });

  return scored
    .sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return a.property.monthlyRent - b.property.monthlyRent;
    })
    .slice(0, 6);
}

async function loadDbPropertiesForAi(viewerRole?: string, viewerId?: string): Promise<PropertyCandidate[]> {
  if (isSupabaseConfigured()) {
    return loadSupabasePropertiesForAi(viewerRole, viewerId);
  }
  await ensureDatabaseSeeded();
  const whereExpr =
    viewerRole === 'admin'
      ? undefined
      : viewerRole === 'owner' && viewerId
        ? or(eq(propertiesTable.verificationStatus, 'verified'), eq(propertiesTable.ownerId, viewerId))
        : eq(propertiesTable.verificationStatus, 'verified');

  const rows = await db.select().from(propertiesTable).where(whereExpr);
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    city: p.city,
    locality: p.locality,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    monthlyRent: p.monthlyRent,
    propertyType: p.propertyType,
    roomTypes: p.roomTypes,
    genderAllowed: p.genderAllowed,
    foodIncluded: p.foodIncluded,
    facilities: p.facilities,
    rating: p.rating,
    reviewCount: p.reviewCount,
    availability: p.availability,
    nearbyHub: p.nearbyHub,
  }));
}

app.post('/api/ai/recommend', activeOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const { preferences } = req.body as {
      preferences: RecommendationPreferences;
      properties?: PropertyCandidate[];
    };

    if (!preferences) {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const dbProps = await loadDbPropertiesForAi(req.authProfile?.role, req.authProfile?.id);
    const candidates = scoreProperties(dbProps, preferences);

    if (candidates.length === 0) {
      res.json({
        source: 'rule-based',
        summary: 'No available properties matched your strict city, gender, and budget constraints. Try widening your budget or selecting "All Cities".',
        recommendations: [],
      });
      return;
    }

    const buildDeterministicRec = (c: ScoredCandidate) => ({
      propertyId: c.property.id,
      matchPercentage: c.matchPercentage,
      distanceKm: c.distanceKm,
      reason: c.ruleReason,
      highlights: [
        c.budgetDiff >= 0 ? `₹${c.budgetDiff.toLocaleString('en-IN')} under budget` : 'Near budget cap',
        `${c.distanceKm} km to ${preferences.destinationName || c.property.nearbyHub}`,
        `${c.matchedFacilities.length}/${preferences.requiredFacilities?.length || 0} facilities`,
      ],
      breakdown: c.breakdown,
    });

    const apiKey = process.env.GEMINI_API_KEY;
    const hasValidKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY');

    if (!hasValidKey) {
      res.json({
        source: 'rule-based-fallback',
        fallbackReason: 'Gemini API key is not configured. Showing deterministic weighted recommendations.',
        summary: `Found ${candidates.length} stays ranked across budget, ${preferences.destinationName || 'destination'} distance, location, room type, and amenities.`,
        recommendations: candidates.map(buildDeterministicRec),
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const compactCandidates = candidates.map((c) => ({
      propertyId: c.property.id,
      name: c.property.name,
      city: c.property.city,
      locality: c.property.locality,
      nearbyHub: c.property.nearbyHub,
      monthlyRent: c.property.monthlyRent,
      propertyType: c.property.propertyType,
      roomTypes: c.property.roomTypes,
      genderAllowed: c.property.genderAllowed,
      foodIncluded: c.property.foodIncluded,
      distanceKm: c.distanceKm,
      rating: c.property.rating,
      availability: c.property.availability,
      matchedFacilities: c.matchedFacilities,
      missingFacilities: c.missingFacilities,
      computedMatchPercentage: c.matchPercentage,
      breakdown: c.breakdown,
    }));

    const prompt = `You are the senior rental recommendation engine for Smart Rental Finder in India.
Evaluate the user's preferences against the pre-scored candidate properties below across ALL FIVE criteria:
1) Monthly Budget vs Rent
2) Commute Distance in km to "${preferences.destinationName || 'selected destination'}"
3) Location fit (city, locality "${preferences.locality || 'any'}", nearby hub)
4) Property Type ("${preferences.propertyType}") & Room Sharing ("${preferences.roomType}")
5) Required Facilities & Food preference

CRITICAL RULES:
- Recommend ONLY properties from Candidate Properties using exact propertyId values. Return all top candidates sorted best-first.
- Keep matchPercentage aligned with computedMatchPercentage (adjust +/- 3 points at most if qualitative fit justifies it).
- For EACH recommendation, write a clear, transparent 2-sentence "reason" explaining specifically why it matches (or trades off) on budget, exact km distance, locality/hub, room type, and matched/missing facilities.
- Include 3 concise "highlights" strings per recommendation (e.g., "₹1,300 under budget", "1.4 km from MANIT", "Food + Wi-Fi included").
- Provide a crisp 1-sentence overall "summary".

User Preferences:
${JSON.stringify(preferences, null, 2)}

Candidate Properties:
${JSON.stringify(compactCandidates, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  propertyId: { type: Type.STRING },
                  matchPercentage: { type: Type.INTEGER },
                  reason: { type: Type.STRING },
                  highlights: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['propertyId', 'matchPercentage', 'reason', 'highlights'],
              },
            },
          },
          required: ['summary', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      summary?: string;
      recommendations?: Array<{
        propertyId: string;
        matchPercentage: number;
        reason: string;
        highlights: string[];
      }>;
    };

    const candidateMap: Record<string, ScoredCandidate> = {};
    for (const c of candidates) {
      candidateMap[c.property.id] = c;
    }

    const enriched = (parsed.recommendations || [])
      .filter((r) => Boolean(candidateMap[r.propertyId]))
      .map((r) => {
        const base = candidateMap[r.propertyId];
        const clampedScore = Math.max(
          35,
          Math.min(99, Math.round(r.matchPercentage || base.matchPercentage))
        );
        return {
          propertyId: r.propertyId,
          matchPercentage: clampedScore,
          distanceKm: base.distanceKm,
          reason: r.reason || base.ruleReason,
          highlights: (r.highlights && r.highlights.length > 0 ? r.highlights : [
            base.budgetDiff >= 0 ? `₹${base.budgetDiff.toLocaleString('en-IN')} under budget` : 'Near budget',
            `${base.distanceKm} km away`,
            `₹${base.property.monthlyRent.toLocaleString('en-IN')}/mo`,
          ]).slice(0, 3),
          breakdown: base.breakdown,
        };
      });

    if (enriched.length === 0) {
      res.json({
        source: 'rule-based-fallback',
        fallbackReason: 'AI returned empty results; displaying deterministic weighted ranking.',
        summary: `Found ${candidates.length} properties matching your budget, distance, room type, and amenity preferences.`,
        recommendations: candidates.map(buildDeterministicRec),
      });
      return;
    }

    res.json({
      source: 'gemini',
      model: 'gemini-4-hydrogen',
      summary: parsed.summary || `Top ${enriched.length} AI-ranked rental stays matching your budget, commute distance, room type, and amenities.`,
      recommendations: enriched,
    });
  } catch (err) {
    console.error('AI recommendation error:', err);
    try {
      const { preferences } = req.body as {
        preferences: RecommendationPreferences;
      };
      const dbProps = await loadDbPropertiesForAi(req.authProfile?.role, req.authProfile?.id);
      const candidates = scoreProperties(dbProps, preferences);
      res.json({
        source: 'rule-based-fallback',
        fallbackReason: err instanceof Error ? err.message : 'Gemini service unavailable; using local scoring.',
        summary: `Showing ${candidates.length} locally scored rental matches based on your exact criteria.`,
        recommendations: candidates.map((c) => ({
          propertyId: c.property.id,
          matchPercentage: c.matchPercentage,
          distanceKm: c.distanceKm,
          reason: c.ruleReason,
          highlights: [
            c.budgetDiff >= 0 ? `₹${c.budgetDiff.toLocaleString('en-IN')} under budget` : 'Near budget cap',
            `${c.distanceKm} km commute`,
            `${c.matchedFacilities.length}/${preferences?.requiredFacilities?.length || 0} requested amenities`,
          ],
          breakdown: c.breakdown,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to compute rental recommendations.' });
    }
  }
});

interface ChatPropertyCandidate extends PropertyCandidate {
  monthlyRent: number;
  images?: string[];
  verificationStatus?: string;
}

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

const KNOWN_CAMPUS_COORDS: Array<{ keywords: string[]; label: string; city: string; lat: number; lng: number }> = [
  { keywords: ['tit college', 'tit bhopal', 'technocrats', 'anand nagar', 'tit '], label: 'TIT College Bhopal', city: 'Bhopal', lat: 23.2554, lng: 77.4982 },
  { keywords: ['manit', 'maulana azad', 'tt nagar'], label: 'MANIT Bhopal', city: 'Bhopal', lat: 23.2145, lng: 77.4085 },
  { keywords: ['aiims', 'saket nagar'], label: 'AIIMS Bhopal', city: 'Bhopal', lat: 23.2072, lng: 77.4608 },
  { keywords: ['lnct', 'raisen road'], label: 'LNCT Bhopal', city: 'Bhopal', lat: 23.2512, lng: 77.5236 },
  { keywords: ['mp nagar'], label: 'MP Nagar Zone II', city: 'Bhopal', lat: 23.2332, lng: 77.4343 },
  { keywords: ['hinjewadi'], label: 'Hinjewadi IT Park', city: 'Pune', lat: 18.5913, lng: 73.7389 },
  { keywords: ['mit-wpu', 'mit pune', 'kothrud'], label: 'MIT-WPU Pune', city: 'Pune', lat: 18.5186, lng: 73.8147 },
  { keywords: ['koramangala'], label: 'Koramangala Bengaluru', city: 'Bengaluru', lat: 12.9352, lng: 77.6245 },
  { keywords: ['electronic city', 'e-city'], label: 'Electronic City', city: 'Bengaluru', lat: 12.8452, lng: 77.6602 },
  { keywords: ['vijay nagar'], label: 'Vijay Nagar Indore', city: 'Indore', lat: 22.7533, lng: 75.8937 },
  { keywords: ['bhawarkua', 'davv'], label: 'Bhawarkua Indore', city: 'Indore', lat: 22.6889, lng: 75.8691 },
  { keywords: ['north campus', 'du ', 'kamla nagar', 'hansraj', 'mukherjee nagar'], label: 'DU North Campus', city: 'Delhi', lat: 28.6882, lng: 77.2099 },
];

function parseNaturalQueryAndFilter(
  latestMessage: string,
  history: ChatHistoryTurn[],
  properties: ChatPropertyCandidate[],
  destinationLat?: number,
  destinationLng?: number,
  destinationName?: string
) {
  const recentUserTexts = history
    .filter((h) => h.role === 'user')
    .slice(-4)
    .map((h) => h.text);
  const lastAssistantText = [...history]
    .reverse()
    .find((h) => h.role === 'assistant')?.text?.toLowerCase() || '';

  const latestLower = latestMessage.toLowerCase().trim();
  const isFreshSearchQuery =
    /(?:find|search|show|looking for|need|pg|hostel|flat|apartment|room|under|below|bhopal|indore|pune|bengaluru|delhi|खोज|चाहिए|दिखाएं)/i.test(
      latestLower
    ) && latestLower.split(/\s+/).length >= 4;

  const effectiveQuery = isFreshSearchQuery
    ? latestMessage
    : [...recentUserTexts.slice(-2), latestMessage].join(' ');
  const q = effectiveQuery.toLowerCase();

  // Extract budget (e.g., "under 6000", "below ₹8,500", "8k", "under 10000")
  let maxBudget: number | null = null;
  const budgetMatch = q.match(/(?:under|below|less than|within|max|budget|upto|up to|₹|rs\.?|से कम|अंदर|में)\s*₹?\s*(\d[\d,]*)\s*(k)?/i);
  if (budgetMatch) {
    const rawNum = Number(budgetMatch[1].replace(/,/g, ''));
    maxBudget = budgetMatch[2] ? rawNum * 1000 : rawNum;
  } else {
    const kMatch = q.match(/(\d+)\s*k\b/i);
    if (kMatch) {
      maxBudget = Number(kMatch[1]) * 1000;
    }
  }

  // Detect specific campus / hub reference
  let matchedCampus: (typeof KNOWN_CAMPUS_COORDS)[number] | null = null;
  for (const hub of KNOWN_CAMPUS_COORDS) {
    if (hub.keywords.some((kw) => q.includes(kw))) {
      matchedCampus = hub;
      break;
    }
  }

  // Extract city
  const cities = ['bhopal', 'indore', 'pune', 'bengaluru', 'bangalore', 'delhi'];
  let cityFilter: string | null = matchedCampus ? matchedCampus.city.toLowerCase() : null;
  if (!cityFilter) {
    for (const c of cities) {
      if (q.includes(c)) {
        cityFilter = c === 'bangalore' ? 'bengaluru' : c;
        break;
      }
    }
  }

  // Extract property type
  let typeFilter: string | null = null;
  if (q.includes('hostel') || q.includes('हॉस्टल')) typeFilter = 'Hostel';
  else if (q.includes('apartment') || q.includes('flat') || q.includes('1bhk')) typeFilter = 'Apartment';
  else if (q.includes('rental room') || q.includes('private room') || q.includes('studio')) typeFilter = 'Rental Room';
  else if (q.includes('pg') || q.includes('paying guest') || q.includes('पीजी')) typeFilter = 'PG';

  // Extract gender
  let genderFilter: string | null = null;
  if (q.includes('girl') || q.includes('women') || q.includes('female') || q.includes('लड़कियों') || q.includes('गर्ल्स')) {
    genderFilter = 'Girls Only';
  } else if (q.includes('boy') || q.includes('men') || q.includes('male') || q.includes('लड़कों') || q.includes('बॉयज')) {
    genderFilter = 'Boys Only';
  }

  // Extract desired facilities
  const facilityKeywords: Array<[string[], string]> = [
    [['wi-fi', 'wifi', 'internet', 'वाई-फाई'], 'Wi-Fi'],
    [['food', 'mess', 'meal', 'tiffin', 'खाना', 'भोजन'], 'Food Included'],
    [['ac', 'air condition', 'एसी'], 'AC'],
    [['laundry', 'washing', 'लॉन्ड्री'], 'Laundry'],
    [['parking', 'bike', 'पार्किंग'], 'Parking'],
    [['security', 'guard', 'safe', 'सुरक्षा'], 'Security'],
    [['cctv', 'camera'], 'CCTV'],
    [['power', 'backup', 'inverter'], 'Power Backup'],
    [['attached', 'bathroom', 'washroom'], 'Attached Bathroom'],
    [['furnished', 'bed', 'desk'], 'Furnished Room'],
  ];
  const requestedFacilities: string[] = [];
  for (const [keywords, fac] of facilityKeywords) {
    if (keywords.some((kw) => q.includes(kw))) {
      requestedFacilities.push(fac);
    }
  }

  // Handle conversational follow-up answers like "Yes, both", "Yes", "Haan dono", "No preference"
  const assistantAskedFoodWifi =
    lastAssistantText.includes('food and wi-fi') ||
    lastAssistantText.includes('food & wi-fi') ||
    lastAssistantText.includes('खाना और wi-fi');
  const userConfirmedBoth =
    assistantAskedFoodWifi &&
    /^(yes|yep|yeah|sure|both|yes,\s*both|haan|dono|हाँ|दोनों|of course|definitely)/i.test(latestLower);
  const userSkippedExtras =
    assistantAskedFoodWifi &&
    /(show all|no preference|either|any|skip|not required|doesn't matter)/i.test(latestLower);

  if (userConfirmedBoth) {
    if (!requestedFacilities.includes('Food Included')) requestedFacilities.push('Food Included');
    if (!requestedFacilities.includes('Wi-Fi')) requestedFacilities.push('Wi-Fi');
  }

  const verifiedOnly = q.includes('verified') || q.includes('सत्यापित');

  const refLat = matchedCampus?.lat ?? destinationLat;
  const refLng = matchedCampus?.lng ?? destinationLng;
  const refLabel = matchedCampus?.label || destinationName || 'your destination';

  const scored = properties
    .filter((p) => p.availability !== 'Full')
    .map((p) => {
      const dist =
        typeof refLat === 'number' && typeof refLng === 'number'
          ? haversineKm(refLat, refLng, p.lat, p.lng)
          : typeof p.computedDistanceKm === 'number'
            ? p.computedDistanceKm
            : 2.5;

      let score = 50;
      const pCity = (p.city || '').toLowerCase();
      const pLocality = (p.locality || '').toLowerCase();
      const pHub = (p.nearbyHub || '').toLowerCase();
      const pFacilities = Array.isArray(p.facilities) ? p.facilities : [];

      if (cityFilter) {
        if (pCity === cityFilter) score += 25;
        else score -= 45;
      }
      if (maxBudget !== null) {
        if (p.monthlyRent <= maxBudget) score += 25;
        else if (p.monthlyRent <= maxBudget * 1.15) score += 4;
        else score -= 45;
      }
      if (typeFilter) {
        if (p.propertyType === typeFilter) score += 15;
        else score -= 12;
      }
      if (genderFilter) {
        if (p.genderAllowed === genderFilter) score += 20;
        else if (p.genderAllowed === 'Co-Living / Any') score += 2;
        else score -= 50;
      }
      if (verifiedOnly) {
        if (p.verificationStatus === 'verified') score += 15;
        else score -= 25;
      }
      if (requestedFacilities.length > 0) {
        const matchedCount = requestedFacilities.filter((f) => pFacilities.includes(f)).length;
        if (matchedCount === requestedFacilities.length) score += 22;
        else score += (matchedCount / requestedFacilities.length) * 14 - 8;
      }
      if (matchedCampus && pHub.includes(matchedCampus.label.toLowerCase())) {
        score += 24;
      } else if ((pLocality && q.includes(pLocality)) || (pHub && q.includes(pHub))) {
        score += 18;
      }
      if (q.includes('near') || q.includes('close') || q.includes('पास') || matchedCampus) {
        score += Math.max(0, 12 - dist * 2);
      }
      if (q.includes('cheap') || q.includes('affordable') || q.includes('सस्ता')) {
        score += Math.max(0, (15000 - p.monthlyRent) / 1000);
      }

      const matchedFacs = requestedFacilities.filter((f) => pFacilities.includes(f));
      const reasonParts: string[] = [];
      if (maxBudget !== null && p.monthlyRent <= maxBudget) {
        reasonParts.push(`fits your ₹${maxBudget.toLocaleString('en-IN')} budget at ₹${p.monthlyRent.toLocaleString('en-IN')}/mo`);
      } else {
        reasonParts.push(`listed at ₹${p.monthlyRent.toLocaleString('en-IN')}/mo`);
      }
      reasonParts.push(`only ${dist} km from ${refLabel}`);
      if (matchedFacs.length > 0) {
        reasonParts.push(`includes ${matchedFacs.join(' & ')}`);
      } else if (p.foodIncluded && pFacilities.includes('Wi-Fi')) {
        reasonParts.push('includes Food & Wi-Fi');
      }
      if (p.verificationStatus === 'verified') {
        reasonParts.push('verified stay');
      }

      return {
        property: p,
        distanceKm: dist,
        score,
        reason: `Matches because it ${reasonParts.join(', ')}.`,
      };
    })
    .filter((item) => item.score >= 45)
    .sort((a, b) => {
      // Sort primarily by distance when proximity/campus is mentioned and scores are close, otherwise by score then distance
      if (Math.abs(b.score - a.score) <= 10 && (q.includes('near') || matchedCampus || userConfirmedBoth)) {
        return a.distanceKm - b.distanceKm;
      }
      if (b.score !== a.score) return b.score - a.score;
      return a.distanceKm - b.distanceKm;
    })
    .slice(0, 4);

  // Determine whether a follow-up question adds value before listing cards
  const isSpecificEnough =
    requestedFacilities.length > 0 ||
    userConfirmedBoth ||
    userSkippedExtras ||
    history.some((h) => h.role === 'assistant' && h.text.includes('?')) ||
    q.includes('cheap') ||
    q.includes('cheapest') ||
    q.includes('ac') ||
    q.includes('all');

  const shouldAskFoodWifiFollowUp = scored.length > 0 && !isSpecificEnough;

  return {
    matches: scored,
    refLabel,
    shouldAskFoodWifiFollowUp,
    userConfirmedBoth,
    parsed: { maxBudget, cityFilter, typeFilter, genderFilter, requestedFacilities },
  };
}

app.post('/api/ai/chat', activeOptionalAuth, async (req: AuthRequest, res) => {
  try {
    const { message, history = [], destinationName, destinationLat, destinationLng, language } =
      req.body as {
        message: string;
        history?: ChatHistoryTurn[];
        properties?: ChatPropertyCandidate[];
        destinationName?: string;
        destinationLat?: number;
        destinationLng?: number;
        language?: 'en' | 'hi';
      };

    if (!message) {
      res.status(400).json({ error: 'Invalid chat request payload.' });
      return;
    }

    const dbProps = await loadDbPropertiesForAi(req.authProfile?.role, req.authProfile?.id);

    const { matches, refLabel, shouldAskFoodWifiFollowUp, userConfirmedBoth, parsed } =
      parseNaturalQueryAndFilter(
        message,
        Array.isArray(history) ? history : [],
        dbProps,
        destinationLat,
        destinationLng,
        destinationName
      );

    const isHindi = language === 'hi';
    const matchedItems = matches.map((m) => ({
      propertyId: m.property.id,
      reason: m.reason,
    }));

    const buildFallbackResponse = () => {
      if (matches.length === 0) {
        return {
          reply: isHindi
            ? 'क्षमा करें, आपकी शर्तों के अनुसार कोई सटीक प्रॉपर्टी नहीं मिली। कृपया बजट थोड़ा बढ़ाएं या किसी अन्य शहर या कॉलेज का नाम पूछें।'
            : 'I could not find an exact available match for those strict criteria. Try raising your monthly budget slightly or asking about Bhopal, Indore, Pune, Bengaluru, or Delhi.',
          matchedItems: [] as Array<{ propertyId: string; reason: string }>,
          followUpQuestion: isHindi
            ? 'क्या मैं आपका बजट ₹2,000 बढ़ाकर दिखाऊँ?'
            : 'Would you like me to check stays within +₹2,000 of your budget?',
        };
      }

      if (shouldAskFoodWifiFollowUp) {
        return {
          reply: isHindi
            ? `मुझे ${refLabel} के पास ${matches.length} उपयुक्त प्रॉपर्टी मिली हैं${parsed.maxBudget ? ` (₹${parsed.maxBudget.toLocaleString('en-IN')} के अंदर)` : ''}। क्या आपको खाना (Food) और Wi-Fi दोनों चाहिए?`
            : `I found ${matches.length} matching properties near ${refLabel}${parsed.maxBudget ? ` under ₹${parsed.maxBudget.toLocaleString('en-IN')}` : ''}. Do you need food and Wi-Fi?`,
          matchedItems: [] as Array<{ propertyId: string; reason: string }>,
          followUpQuestion: isHindi ? 'हाँ, दोनों चाहिए' : 'Yes, both',
        };
      }

      const intro = userConfirmedBoth
        ? isHindi
          ? `बिल्कुल! यहाँ ${refLabel} के पास खाना और Wi-Fi वाली ${matches.length} प्रॉपर्टी दूरी के क्रम में दी गई हैं:`
          : `Here are the ${matches.length} matching properties near ${refLabel} with food & Wi-Fi, sorted by distance:`
        : isHindi
          ? `आपकी खोज के आधार पर ${refLabel} के पास ${matches.length} उपयुक्त प्रॉपर्टी मिली हैं (दूरी के क्रम में):`
          : `Here are ${matches.length} matching properties near ${refLabel}, sorted by distance & fit:`;

      return {
        reply: intro,
        matchedItems,
        followUpQuestion: '',
      };
    };

    const apiKey = process.env.GEMINI_API_KEY;
    const hasValidKey = Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY');

    if (!hasValidKey) {
      const fallback = buildFallbackResponse();
      res.json({
        source: 'rule-based-fallback',
        reply: fallback.reply,
        matchedItems: fallback.matchedItems,
        matchedPropertyIds: fallback.matchedItems.map((m) => m.propertyId),
        followUpQuestion: fallback.followUpQuestion || undefined,
      });
      return;
    }

    // If deterministic follow-up clarifying turn is cleanly triggered, respond immediately for crisp multi-turn UX
    if (shouldAskFoodWifiFollowUp) {
      const fallback = buildFallbackResponse();
      res.json({
        source: 'gemini',
        reply: fallback.reply,
        matchedItems: [],
        matchedPropertyIds: [],
        followUpQuestion: fallback.followUpQuestion,
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const candidateSummary = matches.map((m) => ({
      id: m.property.id,
      name: m.property.name,
      city: m.property.city,
      locality: m.property.locality,
      monthlyRent: m.property.monthlyRent,
      propertyType: m.property.propertyType,
      genderAllowed: m.property.genderAllowed,
      foodIncluded: m.property.foodIncluded,
      facilities: m.property.facilities,
      distanceKm: m.distanceKm,
      verified: m.property.verificationStatus === 'verified',
      nearbyHub: m.property.nearbyHub,
    }));

    const historyText = (Array.isArray(history) ? history : [])
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'User' : 'RentMate AI'}: ${h.text}`)
      .join('\n');

    const prompt = `You are RentMate AI, a warm, concise rental assistant for Smart Rental Finder in India.
Respond in ${isHindi ? 'Hindi (Devanagari script)' : 'concise, helpful English'}.

Recent Conversation:
${historyText || 'None'}
Latest User Message: "${message}"
Resolved Campus / Area Reference: "${refLabel}"

Matching database properties (already sorted by distance and fit):
${JSON.stringify(candidateSummary, null, 2)}

Instructions:
1. Recommend ONLY properties from the list above using exact propertyId values (never invent properties or prices).
2. Write a short conversational "reply" introducing the matches (mentioning sorted by distance if relevant).
3. For each selected property in matchedItems, provide a clear 1-sentence "reason" explaining why it matches the user's requirements (rent, distance in km from ${refLabel}, gender policy, food/Wi-Fi).
4. If the candidate list is empty, explain kindly and suggest relaxing budget or location.
5. Keep matchedItems up to 4 items.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            followUpQuestion: { type: Type.STRING },
            matchedItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  propertyId: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['propertyId', 'reason'],
              },
            },
          },
          required: ['reply', 'matchedItems'],
        },
      },
    });

    const parsedAi = JSON.parse(response.text || '{}') as {
      reply?: string;
      followUpQuestion?: string;
      matchedItems?: Array<{ propertyId: string; reason: string }>;
    };

    const validMap = new Map(matches.map((m) => [m.property.id, m.reason]));
    const safeMatchedItems = (parsedAi.matchedItems || [])
      .filter((item) => validMap.has(item.propertyId))
      .slice(0, 4)
      .map((item) => ({
        propertyId: item.propertyId,
        reason: item.reason || validMap.get(item.propertyId) || '',
      }));

    const finalItems = safeMatchedItems.length > 0 ? safeMatchedItems : matchedItems;

    res.json({
      source: 'gemini',
      reply: parsedAi.reply || buildFallbackResponse().reply,
      matchedItems: finalItems,
      matchedPropertyIds: finalItems.map((i) => i.propertyId),
      followUpQuestion: parsedAi.followUpQuestion || undefined,
    });
  } catch (err) {
    console.error('AI chat error:', err);
    try {
      const { message, history = [], destinationName, destinationLat, destinationLng, language } =
        req.body as {
          message: string;
          history?: ChatHistoryTurn[];
          properties?: ChatPropertyCandidate[];
          destinationName?: string;
          destinationLat?: number;
          destinationLng?: number;
          language?: 'en' | 'hi';
        };
      const dbProps = await loadDbPropertiesForAi(req.authProfile?.role, req.authProfile?.id);
      const { matches, refLabel } = parseNaturalQueryAndFilter(
        message || '',
        Array.isArray(history) ? history : [],
        dbProps,
        destinationLat,
        destinationLng,
        destinationName
      );
      const isHindi = language === 'hi';
      const reply =
        matches.length === 0
          ? isHindi
            ? 'आपकी खोज के लिए कोई सटीक प्रॉपर्टी उपलब्ध नहीं है। कृपया बजट या शहर बदलकर पुनः प्रयास करें।'
            : 'No exact matches found for that query. Try adjusting your budget or city.'
          : isHindi
            ? `आपके लिए ${refLabel} के पास ${matches.length} विकल्प मिले हैं: ${matches[0].property.name} (₹${matches[0].property.monthlyRent}/माह)।`
            : `Found ${matches.length} matching properties near ${refLabel}, sorted by distance.`;
      const fallbackItems = matches.map((m) => ({ propertyId: m.property.id, reason: m.reason }));
      res.json({
        source: 'rule-based-fallback',
        reply,
        matchedItems: fallbackItems,
        matchedPropertyIds: fallbackItems.map((i) => i.propertyId),
      });
    } catch {
      res.status(500).json({ error: 'Unable to process rental chat query.' });
    }
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Rental Finder server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
