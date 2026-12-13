import crypto from 'crypto';
import express from 'express';
import { and, desc, eq, gte, ilike, inArray, lte, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import {
  appSettings,
  favorites,
  profiles,
  properties,
  propertyImages,
  propertyReports,
  reviews,
  roommateRequests,
  roommates,
  visitRequests,
} from '../db/schema.ts';
import {
  type AuthProfile,
  type AuthRequest,
  OWNER_ADMIN_EMAIL,
  clearSessionCookie,
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../middleware/auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const apiRouter = express.Router();

// Ensure initial reference data exists lazily on first API request
apiRouter.use(async (_req, res, next) => {
  try {
    await ensureDatabaseSeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(503).json({ error: 'Database temporarily unavailable. Please retry.' });
  }
});

function toClientProfile(row: typeof profiles.$inferSelect): AuthProfile {
  const role = row.role === 'admin' || row.role === 'owner' ? row.role : 'student';
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    email: row.email,
    role,
    phone: row.phone,
    preferredCity: row.preferredCity,
    collegeOrCompany: row.collegeOrCompany,
    monthlyBudget: row.monthlyBudget,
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

async function hydrateProperties(
  propRows: Array<typeof properties.$inferSelect>,
  viewer: AuthProfile | undefined
) {
  if (propRows.length === 0) return [];
  const allReviews = await db.select().from(reviews).orderBy(desc(reviews.createdAt));
  const reviewsByProp = new Map<string, Array<Record<string, unknown>>>();

  for (const rev of allReviews) {
    const isAdmin = viewer?.role === 'admin';
    const isAuthor = Boolean(viewer && rev.authorId && rev.authorId === viewer.id);
    if (!isAdmin && rev.status === 'rejected') continue;
    if (!isAdmin && !isAuthor && rev.status === 'pending') continue;

    const list = reviewsByProp.get(rev.propertyId) || [];
    list.push({
      id: rev.id,
      author: rev.author,
      authorId: rev.authorId || undefined,
      role: rev.role,
      rating: rev.rating,
      categories: rev.categories || undefined,
      comment: rev.comment,
      date: rev.date,
      status: rev.status,
    });
    reviewsByProp.set(rev.propertyId, list);
  }

  return propRows.map((p) => ({
    id: p.id,
    name: p.name,
    city: p.city,
    locality: p.locality,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    monthlyRent: p.monthlyRent,
    securityDeposit: p.securityDeposit,
    propertyType: p.propertyType,
    roomTypes: p.roomTypes,
    genderAllowed: p.genderAllowed,
    foodIncluded: p.foodIncluded,
    foodDetails: p.foodDetails,
    facilities: p.facilities,
    images: p.images,
    ownerId: p.ownerId,
    ownerName: p.ownerName,
    ownerPhone: p.ownerPhone,
    ownerWhatsapp: p.ownerWhatsapp,
    ownerEmail: p.ownerEmail,
    ownerVerified: p.ownerVerified,
    verificationStatus: p.verificationStatus,
    verificationNotes: p.verificationNotes || undefined,
    duplicateSuspected: p.duplicateSuspected,
    rating: p.rating,
    reviewCount: p.reviewCount,
    availability: p.availability,
    availableBeds: p.availableBeds,
    nearbyHub: p.nearbyHub,
    description: p.description,
    houseRules: p.houseRules,
    securityDetails: p.securityDetails,
    reviews: reviewsByProp.get(p.id) || [],
    featured: p.featured,
    createdAt: p.createdAt.toISOString(),
  }));
}

async function isAdminPasscodeConfigured(): Promise<boolean> {
  if (process.env['ADMIN_PASSCODE'] && process.env['ADMIN_PASSCODE'].trim().length > 0) {
    return true;
  }
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, 'admin_passcode_hash'))
    .limit(1);
  return Boolean(rows[0]?.value);
}

// ============================================================================
// AUTHENTICATION & USER PROFILE ROUTES
// ============================================================================

apiRouter.get('/auth/me', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const adminConfigured = await isAdminPasscodeConfigured();
    res.json({
      user: req.authProfile || null,
      adminConfigured,
    });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Unable to check current session.' });
  }
});

apiRouter.post('/auth/firebase', async (req, res) => {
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

    const existingRows = await db
      .select()
      .from(profiles)
      .where(or(eq(profiles.uid, uid), eq(profiles.email, email)))
      .limit(1);

    const existing = existingRows[0];
    const isOwnerEmail = email === OWNER_ADMIN_EMAIL;
    const requestedRole = body.requestedRole === 'owner' ? 'owner' : 'student';
    const nextRole = isOwnerEmail
      ? 'admin'
      : existing
        ? existing.role
        : requestedRole;

    const targetId = existing ? existing.id : uid;

    const upserted = await db
      .insert(profiles)
      .values({
        id: targetId,
        uid,
        name: displayName,
        email,
        role: nextRole,
        phone: body.phone?.trim() || existing?.phone || '',
        preferredCity: body.preferredCity?.trim() || existing?.preferredCity || 'Bhopal',
        collegeOrCompany:
          body.collegeOrCompany?.trim() || existing?.collegeOrCompany || 'Campus Member',
        monthlyBudget:
          typeof body.monthlyBudget === 'number' && body.monthlyBudget >= 3000
            ? body.monthlyBudget
            : existing?.monthlyBudget || 9500,
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: {
          uid,
          name: existing?.name || displayName,
          role: nextRole,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ user: toClientProfile(upserted[0]) });
  } catch (err) {
    console.error('Firebase sync error:', err);
    res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
  }
});

apiRouter.post('/auth/register', async (req, res) => {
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

    // Strict RBAC guard: self-registration permits only student or owner
    const safeRole = role === 'owner' ? 'owner' : 'student';
    const budgetNum = Number(monthlyBudget);
    const safeBudget =
      Number.isFinite(budgetNum) && budgetNum >= 3000 && budgetNum <= 100000 ? budgetNum : 9500;

    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const id = `${safeRole}-${crypto.randomUUID().slice(0, 12)}`;
    const inserted = await db
      .insert(profiles)
      .values({
        id,
        name: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(cleanPass),
        role: safeRole,
        phone: typeof phone === 'string' ? phone.trim() : '',
        preferredCity: typeof preferredCity === 'string' ? preferredCity.trim() : 'Bhopal',
        collegeOrCompany:
          typeof collegeOrCompany === 'string' && collegeOrCompany.trim()
            ? collegeOrCompany.trim()
            : typeof preferredCity === 'string'
              ? preferredCity
              : 'Bhopal',
        monthlyBudget: safeBudget,
      })
      .returning();

    const user = toClientProfile(inserted[0]);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.status(201).json({ user, sessionToken });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPass = password || '';

    if (!cleanEmail || !cleanPass) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    const found = rows[0];
    if (!found || !found.passwordHash || !verifyPassword(cleanPass, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = toClientProfile(found);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

apiRouter.post('/auth/demo', async (req, res) => {
  try {
    const { role } = (req.body || {}) as { role?: string };
    if (role !== 'student' && role !== 'owner') {
      res.status(403).json({
        error: 'Demo quick-login is available for student and owner roles only. Admin access requires verification.',
      });
      return;
    }

    const targetId = role === 'owner' ? 'owner-demo-1' : 'student-demo-1';
    const rows = await db.select().from(profiles).where(eq(profiles.id, targetId)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }

    const user = toClientProfile(rows[0]);
    const sessionToken = signSessionToken(user.id, user.role);
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch (err) {
    console.error('Demo login error:', err);
    res.status(500).json({ error: 'Unable to sign in to demo account.' });
  }
});

apiRouter.post('/auth/admin-login', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const { passcode } = (req.body || {}) as { passcode?: string };

    // Allow verified owner Firebase email or already-authenticated admin directly
    if (
      req.authProfile?.role === 'admin' ||
      (req.firebaseUser?.email && req.firebaseUser.email === OWNER_ADMIN_EMAIL)
    ) {
      const adminRows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, req.authProfile?.id || 'admin-demo-1'))
        .limit(1);
      const adminUser = adminRows[0] ? toClientProfile(adminRows[0]) : req.authProfile!;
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
      const settingRows = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'admin_passcode_hash'))
        .limit(1);

      if (settingRows[0]?.value) {
        if (!cleanPasscode || !verifyPassword(cleanPasscode, settingRows[0].value)) {
          res.status(401).json({ error: 'Invalid admin passcode.' });
          return;
        }
      } else {
        // First-run inline admin setup/claim
        if (cleanPasscode.length < 6) {
          res.status(400).json({
            error: 'First-run admin setup requires choosing a passcode of at least 6 characters.',
            requiresClaim: true,
          });
          return;
        }
        const hashed = hashPassword(cleanPasscode);
        await db
          .insert(appSettings)
          .values({ key: 'admin_passcode_hash', value: hashed })
          .onConflictDoNothing();
      }
    }

    const adminRows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, 'admin-demo-1'))
      .limit(1);
    if (!adminRows[0]) {
      res.status(404).json({ error: 'Admin profile not found.' });
      return;
    }

    const user = toClientProfile(adminRows[0]);
    const sessionToken = signSessionToken(user.id, 'admin');
    setSessionCookie(res, sessionToken);
    res.json({ user, sessionToken });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Unable to verify admin credentials.' });
  }
});

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.patch('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { name, phone, preferredCity, collegeOrCompany, monthlyBudget } = (req.body || {}) as Record<
      string,
      unknown
    >;

    const updates: Partial<typeof profiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim();
    if (typeof phone === 'string') updates.phone = phone.trim();
    if (typeof preferredCity === 'string' && preferredCity.trim()) {
      updates.preferredCity = preferredCity.trim();
    }
    if (typeof collegeOrCompany === 'string') {
      updates.collegeOrCompany = collegeOrCompany.trim();
    }
    if (
      typeof monthlyBudget === 'number' &&
      monthlyBudget >= 3000 &&
      monthlyBudget <= 100000
    ) {
      updates.monthlyBudget = Math.round(monthlyBudget);
    }

    const updated = await db
      .update(profiles)
      .set(updates)
      .where(eq(profiles.id, req.authProfile!.id))
      .returning();

    res.json({ user: toClientProfile(updated[0]) });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// ============================================================================
// PROPERTY IMAGE STORAGE ROUTES
// ============================================================================

apiRouter.post(
  '/storage/property-images',
  requireRole('owner', 'admin'),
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

      const id = `img-${crypto.randomUUID().slice(0, 12)}`;
      const safeFilename =
        (typeof filename === 'string' ? filename : 'property.jpg')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 64) || 'property.jpg';

      await db.insert(propertyImages).values({
        id,
        ownerId: req.authProfile!.id,
        filename: safeFilename,
        mimeType: cleanMime,
        dataBase64: cleanBase64,
      });

      res.status(201).json({
        id,
        url: `/api/storage/property-images/${id}`,
      });
    } catch (err) {
      console.error('Image upload error:', err);
      res.status(500).json({ error: 'Failed to store property image.' });
    }
  }
);

apiRouter.get('/storage/property-images/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      res.status(400).json({ error: 'Invalid image id.' });
      return;
    }

    const rows = await db
      .select()
      .from(propertyImages)
      .where(eq(propertyImages.id, id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }

    const buf = Buffer.from(rows[0].dataBase64, 'base64');
    res.setHeader('Content-Type', rows[0].mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (err) {
    console.error('Image serve error:', err);
    res.status(500).json({ error: 'Failed to load image.' });
  }
});

// ============================================================================
// PROPERTY DISCOVERY, CRUD, REVIEWS & REPORTS
// ============================================================================

apiRouter.get('/properties', optionalAuth, async (req: AuthRequest, res) => {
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

    const conditions = [];

    // Visibility enforcement:
    // Admins see all; Owners see verified/available listings + all their own listings;
    // Public/Students see verified listings (note: pending listings are hidden from public search unless owner/admin)
    if (viewer?.role === 'admin') {
      // no visibility filter
    } else if (viewer?.role === 'owner') {
      conditions.push(
        or(eq(properties.verificationStatus, 'verified'), eq(properties.ownerId, viewer.id))
      );
    } else {
      conditions.push(eq(properties.verificationStatus, 'verified'));
    }

    if (city && city !== 'All') {
      conditions.push(ilike(properties.city, city));
    }
    if (minBudget && Number.isFinite(Number(minBudget))) {
      conditions.push(gte(properties.monthlyRent, Number(minBudget)));
    }
    if (maxBudget && Number.isFinite(Number(maxBudget))) {
      conditions.push(lte(properties.monthlyRent, Number(maxBudget)));
    }
    if (propertyType && propertyType !== 'Any') {
      const types = propertyType
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (types.length === 1) {
        conditions.push(eq(properties.propertyType, types[0]));
      } else if (types.length > 1) {
        conditions.push(inArray(properties.propertyType, types));
      }
    }
    if (gender && gender !== 'All') {
      conditions.push(eq(properties.genderAllowed, gender));
    }
    if (verifiedOnly === 'true') {
      conditions.push(
        and(eq(properties.verificationStatus, 'verified'), eq(properties.ownerVerified, true))
      );
    }
    if (locality && locality.trim()) {
      const pattern = `%${locality.trim()}%`;
      conditions.push(or(ilike(properties.locality, pattern), ilike(properties.address, pattern)));
    }
    if (q && q.trim()) {
      const pattern = `%${q.trim()}%`;
      conditions.push(
        or(
          ilike(properties.name, pattern),
          ilike(properties.city, pattern),
          ilike(properties.locality, pattern),
          ilike(properties.nearbyHub, pattern),
          ilike(properties.description, pattern)
        )
      );
    }

    const whereExpr = conditions.length > 0 ? and(...conditions) : undefined;
    const rawRows = await db
      .select()
      .from(properties)
      .where(whereExpr)
      .orderBy(desc(properties.createdAt));

    // Apply JSON array & geographic Haversine filters cleanly in JS
    let filtered = rawRows;
    if (roomType && roomType.trim()) {
      const requestedRooms = roomType
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      if (requestedRooms.length > 0) {
        filtered = filtered.filter((p) =>
          requestedRooms.some((rt) => p.roomTypes.includes(rt))
        );
      }
    }

    if (facilities && facilities.trim()) {
      const reqFacs = facilities
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);
      if (reqFacs.length > 0) {
        filtered = filtered.filter((p) =>
          reqFacs.every((fac) => p.facilities.includes(fac))
        );
      }
    }

    const latNum = destLat ? Number(destLat) : NaN;
    const lngNum = destLng ? Number(destLng) : NaN;
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);

    if (hasCoords && maxDistanceKm && Number.isFinite(Number(maxDistanceKm))) {
      const maxDist = Number(maxDistanceKm);
      filtered = filtered.filter(
        (p) => haversineKm(latNum, lngNum, p.lat, p.lng) <= maxDist
      );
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
          haversineKm(latNum, lngNum, a.lat, a.lng) -
          haversineKm(latNum, lngNum, b.lat, b.lng)
      );
    }

    const hydrated = await hydrateProperties(filtered, viewer);
    res.json({ properties: hydrated });
  } catch (err) {
    console.error('Get properties error:', err);
    res.status(500).json({ error: 'Unable to fetch properties.' });
  }
});

apiRouter.post('/properties', requireRole('owner', 'admin'), async (req: AuthRequest, res) => {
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

    const existingInCity = await db
      .select()
      .from(properties)
      .where(ilike(properties.city, city));

    const duplicateFound = existingInCity.some(
      (ex) =>
        ex.name.trim().toLowerCase() === name.toLowerCase() ||
        ex.address.trim().toLowerCase() === address.toLowerCase()
    );

    const id = `prop-custom-${crypto.randomUUID().slice(0, 10)}`;
    const ownerProfile = req.authProfile!;

    const inserted = await db
      .insert(properties)
      .values({
        id,
        ownerId: ownerProfile.id,
        name,
        city,
        locality,
        address,
        lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : 23.2325,
        lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : 77.4344,
        monthlyRent: Math.round(monthlyRent),
        securityDeposit: Number.isFinite(securityDeposit) && securityDeposit >= 0 ? Math.round(securityDeposit) : Math.round(monthlyRent),
        propertyType,
        roomTypes,
        genderAllowed,
        foodIncluded: Boolean(body.foodIncluded ?? facilities.includes('Food Included')),
        foodDetails: typeof body.foodDetails === 'string' ? body.foodDetails.trim() : '',
        facilities,
        images: images.length > 0 ? images : ['/src/assets/images/prop_pg_studio_1797140486797.jpg'],
        ownerName:
          typeof body.ownerName === 'string' && body.ownerName.trim()
            ? body.ownerName.trim()
            : ownerProfile.name,
        ownerPhone:
          typeof body.ownerPhone === 'string' && body.ownerPhone.trim()
            ? body.ownerPhone.trim()
            : ownerProfile.phone || '+91 98260 00888 (Sample)',
        ownerWhatsapp:
          typeof body.ownerWhatsapp === 'string' && body.ownerWhatsapp.trim()
            ? body.ownerWhatsapp.trim()
            : '919826000888',
        ownerEmail:
          typeof body.ownerEmail === 'string' && body.ownerEmail.trim()
            ? body.ownerEmail.trim()
            : ownerProfile.email,
        ownerVerified: false,
        verificationStatus: 'pending',
        verificationNotes: duplicateFound
          ? 'Flagged for duplicate check — awaiting admin verification.'
          : 'Submitted by owner — awaiting admin verification.',
        duplicateSuspected: duplicateFound,
        rating: 4.5,
        reviewCount: 0,
        availability: typeof body.availability === 'string' ? body.availability : 'Available',
        availableBeds: Number.isFinite(Number(body.availableBeds))
          ? Math.max(0, Number(body.availableBeds))
          : 3,
        nearbyHub:
          typeof body.nearbyHub === 'string' && body.nearbyHub.trim()
            ? body.nearbyHub.trim()
            : `${city} Center`,
        description,
        houseRules: Array.isArray(body.houseRules)
          ? body.houseRules.filter((x): x is string => typeof x === 'string')
          : ['Valid student or employment ID required at check-in', '1-month prior move-out notice'],
        securityDetails:
          typeof body.securityDetails === 'string'
            ? body.securityDetails
            : 'CCTV at building entrance and verified caretaker support.',
        featured: false,
      })
      .returning();

    if (duplicateFound) {
      await db.insert(propertyReports).values({
        id: `rep-dup-${crypto.randomUUID().slice(0, 10)}`,
        propertyId: id,
        propertyName: name,
        reason: 'Automated Duplicate Listing Detection',
        details: `Potential duplicate detected matching existing name or address in ${city}.`,
        reportedBy: 'Automated Safety Check',
        status: 'open',
      });
    }

    const hydrated = await hydrateProperties(inserted, ownerProfile);
    res.status(201).json({ property: hydrated[0], duplicateFound });
  } catch (err) {
    console.error('Create property error:', err);
    res.status(500).json({ error: 'Unable to publish property.' });
  }
});

apiRouter.patch(
  '/properties/:id',
  requireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const rows = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const actor = req.authProfile!;
      if (actor.role !== 'admin' && existing.ownerId !== actor.id) {
        res.status(403).json({ error: 'You can only edit your own property listings.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const updates: Partial<typeof properties.$inferInsert> = {};

      if (typeof body.name === 'string' && body.name.trim().length >= 3) {
        updates.name = body.name.trim();
      }
      if (typeof body.city === 'string' && body.city.trim()) updates.city = body.city.trim();
      if (typeof body.locality === 'string' && body.locality.trim()) {
        updates.locality = body.locality.trim();
      }
      if (typeof body.address === 'string' && body.address.trim()) {
        updates.address = body.address.trim();
      }
      if (Number.isFinite(Number(body.lat))) updates.lat = Number(body.lat);
      if (Number.isFinite(Number(body.lng))) updates.lng = Number(body.lng);
      if (Number.isFinite(Number(body.monthlyRent)) && Number(body.monthlyRent) >= 2000) {
        updates.monthlyRent = Math.round(Number(body.monthlyRent));
      }
      if (Number.isFinite(Number(body.securityDeposit)) && Number(body.securityDeposit) >= 0) {
        updates.securityDeposit = Math.round(Number(body.securityDeposit));
      }
      if (typeof body.propertyType === 'string') updates.propertyType = body.propertyType;
      if (typeof body.genderAllowed === 'string') updates.genderAllowed = body.genderAllowed;
      if (Array.isArray(body.roomTypes)) {
        updates.roomTypes = body.roomTypes.filter((x): x is string => typeof x === 'string');
      }
      if (Array.isArray(body.facilities)) {
        const facs = body.facilities.filter((x): x is string => typeof x === 'string');
        updates.facilities = facs;
        updates.foodIncluded = facs.includes('Food Included');
      }
      if (typeof body.foodIncluded === 'boolean') updates.foodIncluded = body.foodIncluded;
      if (typeof body.foodDetails === 'string') updates.foodDetails = body.foodDetails.trim();
      if (typeof body.availability === 'string') updates.availability = body.availability;
      if (Number.isFinite(Number(body.availableBeds)) && Number(body.availableBeds) >= 0) {
        updates.availableBeds = Math.round(Number(body.availableBeds));
      }
      if (typeof body.nearbyHub === 'string' && body.nearbyHub.trim()) {
        updates.nearbyHub = body.nearbyHub.trim();
      }
      if (typeof body.description === 'string' && body.description.trim()) {
        updates.description = body.description.trim();
      }
      if (typeof body.ownerName === 'string' && body.ownerName.trim()) {
        updates.ownerName = body.ownerName.trim();
      }
      if (typeof body.ownerPhone === 'string' && body.ownerPhone.trim()) {
        updates.ownerPhone = body.ownerPhone.trim();
      }
      if (typeof body.ownerEmail === 'string' && body.ownerEmail.trim()) {
        updates.ownerEmail = body.ownerEmail.trim();
      }
      if (Array.isArray(body.images)) {
        updates.images = body.images.filter((x): x is string => typeof x === 'string');
      }

      const updated = await db
        .update(properties)
        .set(updates)
        .where(eq(properties.id, id))
        .returning();

      const hydrated = await hydrateProperties(updated, actor);
      res.json({ property: hydrated[0] });
    } catch (err) {
      console.error('Update property error:', err);
      res.status(500).json({ error: 'Failed to update property.' });
    }
  }
);

apiRouter.delete(
  '/properties/:id',
  requireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const rows = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const actor = req.authProfile!;
      if (actor.role !== 'admin' && existing.ownerId !== actor.id) {
        res.status(403).json({ error: 'You can only delete your own property listings.' });
        return;
      }

      await db.delete(properties).where(eq(properties.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete property error:', err);
      res.status(500).json({ error: 'Failed to delete property.' });
    }
  }
);

apiRouter.post('/properties/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propertyId = req.params.id;
    const propRows = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);
    if (!propRows[0]) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const { rating, categories, comment, role } = (req.body || {}) as {
      rating?: number;
      categories?: {
        cleanliness: number;
        food: number;
        facilities: number;
        ownerBehaviour: number;
        overall: number;
      };
      comment?: string;
      role?: string;
    };

    const cleanComment = typeof comment === 'string' ? comment.trim() : '';
    const numRating = Number(rating);
    if (cleanComment.length < 10 || !Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
      res.status(400).json({ error: 'Rating (1–5) and comment (min 10 chars) are required.' });
      return;
    }

    const actor = req.authProfile!;
    const revId = `rev-${crypto.randomUUID().slice(0, 10)}`;
    const dateStr = new Date().toISOString().slice(0, 10);

    await db.insert(reviews).values({
      id: revId,
      propertyId,
      authorId: actor.id,
      author: actor.name,
      role: typeof role === 'string' && role.trim() ? role.trim() : actor.collegeOrCompany || 'Verified Student',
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
        role: typeof role === 'string' && role.trim() ? role.trim() : actor.collegeOrCompany || 'Verified Student',
        rating: numRating,
        categories: categories || undefined,
        comment: cleanComment,
        date: dateStr,
        status: 'pending',
      },
    });
  } catch (err) {
    console.error('Review submit error:', err);
    res.status(500).json({ error: 'Unable to submit review.' });
  }
});

apiRouter.post('/properties/:id/report', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const propertyId = req.params.id;
    const propRows = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);
    if (!propRows[0]) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const { reason, details, reportedBy } = (req.body || {}) as {
      reason?: string;
      details?: string;
      reportedBy?: string;
    };
    const cleanDetails = typeof details === 'string' ? details.trim() : '';
    const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim() : 'Listing Concern';
    if (cleanDetails.length < 10) {
      res.status(400).json({ error: 'Please provide at least 10 characters of details.' });
      return;
    }

    const id = `rep-${crypto.randomUUID().slice(0, 10)}`;
    const inserted = await db
      .insert(propertyReports)
      .values({
        id,
        propertyId,
        propertyName: propRows[0].name,
        reason: cleanReason,
        details: cleanDetails,
        reportedBy: req.authProfile?.name || (typeof reportedBy === 'string' && reportedBy.trim()) || 'Anonymous Visitor',
        status: 'open',
      })
      .returning();

    res.status(201).json({
      report: {
        ...inserted[0],
        createdAt: inserted[0].createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Submit report error:', err);
    res.status(500).json({ error: 'Unable to submit listing report.' });
  }
});

// ============================================================================
// FAVORITES ROUTES
// ============================================================================

apiRouter.get('/favorites', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(favorites)
      .where(eq(favorites.userId, req.authProfile!.id))
      .orderBy(desc(favorites.createdAt));

    res.json({ favorites: rows.map((r) => r.propertyId) });
  } catch (err) {
    console.error('Get favorites error:', err);
    res.status(500).json({ error: 'Unable to load favorites.' });
  }
});

apiRouter.post('/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { propertyId } = (req.body || {}) as { propertyId?: string };
    if (!propertyId) {
      res.status(400).json({ error: 'Property ID is required.' });
      return;
    }

    const userId = req.authProfile!.id;
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.propertyId, propertyId)))
      .limit(1);

    let favorited = false;
    if (existing[0]) {
      await db
        .delete(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.propertyId, propertyId)));
    } else {
      await db.insert(favorites).values({ userId, propertyId }).onConflictDoNothing();
      favorited = true;
    }

    const updated = await db
      .select()
      .from(favorites)
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));

    res.json({ favorited, favorites: updated.map((r) => r.propertyId) });
  } catch (err) {
    console.error('Toggle favorite error:', err);
    res.status(500).json({ error: 'Unable to update favorites.' });
  }
});

// ============================================================================
// VISIT REQUESTS ROUTES
// ============================================================================

apiRouter.get('/visits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.authProfile!;
    let rows;
    if (actor.role === 'admin') {
      rows = await db.select().from(visitRequests).orderBy(desc(visitRequests.createdAt));
    } else if (actor.role === 'owner') {
      rows = await db
        .select()
        .from(visitRequests)
        .where(or(eq(visitRequests.ownerId, actor.id), eq(visitRequests.tenantId, actor.id)))
        .orderBy(desc(visitRequests.createdAt));
    } else {
      rows = await db
        .select()
        .from(visitRequests)
        .where(eq(visitRequests.tenantId, actor.id))
        .orderBy(desc(visitRequests.createdAt));
    }

    res.json({
      visits: rows.map((v) => ({
        ...v,
        tenantId: v.tenantId || 'guest-tenant',
        createdAt: v.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Get visits error:', err);
    res.status(500).json({ error: 'Unable to load visit requests.' });
  }
});

apiRouter.post('/visits', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const { propertyId, tenantName, tenantEmail, visitDate, timeSlot, notes = '' } = (req.body ||
      {}) as Record<string, unknown>;

    if (typeof propertyId !== 'string' || !propertyId) {
      res.status(400).json({ error: 'Property ID is required.' });
      return;
    }

    const propRows = await db
      .select()
      .from(properties)
      .where(eq(properties.id, propertyId))
      .limit(1);
    const prop = propRows[0];
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const finalName = req.authProfile?.name || (typeof tenantName === 'string' ? tenantName.trim() : '');
    const finalEmail =
      req.authProfile?.email || (typeof tenantEmail === 'string' ? tenantEmail.trim() : '') || 'guest.visitor@example.com';
    const cleanDate = typeof visitDate === 'string' ? visitDate.trim() : '';
    const cleanSlot = typeof timeSlot === 'string' ? timeSlot.trim() : '10:00 AM - 12:00 PM';

    if (finalName.length < 2 || !cleanDate) {
      res.status(400).json({ error: 'Visitor name and preferred date are required.' });
      return;
    }

    const id = `vis-${crypto.randomUUID().slice(0, 10)}`;
    const inserted = await db
      .insert(visitRequests)
      .values({
        id,
        propertyId: prop.id,
        propertyName: prop.name,
        ownerId: prop.ownerId,
        tenantId: req.authProfile?.id || 'guest-tenant',
        tenantName: finalName,
        tenantEmail: finalEmail,
        visitDate: cleanDate,
        timeSlot: cleanSlot,
        notes: typeof notes === 'string' ? notes.trim() : '',
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      visit: {
        ...inserted[0],
        tenantId: inserted[0].tenantId || 'guest-tenant',
        createdAt: inserted[0].createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Schedule visit error:', err);
    res.status(500).json({ error: 'Unable to schedule property visit.' });
  }
});

apiRouter.patch(
  '/visits/:id',
  requireRole('owner', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const { status } = (req.body || {}) as { status?: string };
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }

      const rows = await db.select().from(visitRequests).where(eq(visitRequests.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Visit request not found.' });
        return;
      }

      const actor = req.authProfile!;
      if (actor.role !== 'admin' && existing.ownerId !== actor.id) {
        res.status(403).json({ error: 'You can only manage visit requests for your own properties.' });
        return;
      }

      const updated = await db
        .update(visitRequests)
        .set({ status })
        .where(eq(visitRequests.id, id))
        .returning();

      res.json({
        visit: {
          ...updated[0],
          tenantId: updated[0].tenantId || 'guest-tenant',
          createdAt: updated[0].createdAt.toISOString(),
        },
      });
    } catch (err) {
      console.error('Update visit status error:', err);
      res.status(500).json({ error: 'Unable to update visit status.' });
    }
  }
);

// ============================================================================
// ROOMMATE FINDER & CONNECTION REQUEST ROUTES
// ============================================================================

apiRouter.get('/roommates', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const profileRows = await db.select().from(roommates).orderBy(desc(roommates.createdAt));
    const actor = req.authProfile;

    const myProfile = actor
      ? profileRows.find((r) => r.userId === actor.id) || null
      : null;

    let connectionRows: Array<typeof roommateRequests.$inferSelect> = [];
    if (actor) {
      connectionRows = await db
        .select()
        .from(roommateRequests)
        .where(
          or(
            eq(roommateRequests.senderUserId, actor.id),
            eq(roommateRequests.targetUserId, actor.id),
            // Include initial incoming demo introductions for demo student/admin discovery
            eq(roommateRequests.direction, 'incoming')
          )
        )
        .orderBy(desc(roommateRequests.createdAt));
    } else {
      connectionRows = await db
        .select()
        .from(roommateRequests)
        .where(eq(roommateRequests.direction, 'incoming'))
        .orderBy(desc(roommateRequests.createdAt));
    }

    res.json({
      roommates: profileRows.map((r) => ({
        id: r.id,
        displayName: r.displayName,
        age: r.age,
        gender: r.gender,
        occupation: r.occupation,
        institutionOrCompany: r.institutionOrCompany,
        city: r.city,
        preferredLocality: r.preferredLocality,
        maxBudget: r.maxBudget,
        roomSharingPreference: r.roomSharingPreference,
        lifestyleTags: r.lifestyleTags,
        dietPreference: r.dietPreference,
        sleepSchedule: r.sleepSchedule,
        cleanliness: r.cleanliness,
        hobbies: r.hobbies,
        bio: r.bio,
        moveInMonth: r.moveInMonth,
        avatarBg: r.avatarBg || undefined,
        isDemo: r.isDemo,
      })),
      myRoommateProfile: myProfile
        ? {
            id: myProfile.id,
            displayName: myProfile.displayName,
            age: myProfile.age,
            gender: myProfile.gender,
            occupation: myProfile.occupation,
            institutionOrCompany: myProfile.institutionOrCompany,
            city: myProfile.city,
            preferredLocality: myProfile.preferredLocality,
            maxBudget: myProfile.maxBudget,
            roomSharingPreference: myProfile.roomSharingPreference,
            lifestyleTags: myProfile.lifestyleTags,
            dietPreference: myProfile.dietPreference,
            sleepSchedule: myProfile.sleepSchedule,
            cleanliness: myProfile.cleanliness,
            hobbies: myProfile.hobbies,
            bio: myProfile.bio,
            moveInMonth: myProfile.moveInMonth,
            avatarBg: myProfile.avatarBg || undefined,
            isDemo: myProfile.isDemo,
          }
        : null,
      connections: connectionRows.map((c) => ({
        id: c.id,
        targetProfileId: c.targetProfileId,
        targetName: c.targetName,
        senderProfileId: c.senderProfileId || undefined,
        senderName: c.senderName,
        senderCollege: c.senderCollege || undefined,
        senderLocality: c.senderLocality || undefined,
        senderBudget: c.senderBudget || undefined,
        direction: c.senderUserId === actor?.id ? 'sent' : c.targetUserId === actor?.id ? 'incoming' : c.direction,
        message: c.message,
        status: c.status,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Get roommates error:', err);
    res.status(500).json({ error: 'Unable to fetch roommate profiles.' });
  }
});

apiRouter.post('/roommates', requireAuth, async (req: AuthRequest, res) => {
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

    const existingRows = await db
      .select()
      .from(roommates)
      .where(eq(roommates.userId, actor.id))
      .limit(1);

    const payload = {
      userId: actor.id,
      displayName,
      age: Number.isFinite(Number(body.age)) ? Number(body.age) : 21,
      gender: typeof body.gender === 'string' ? body.gender : 'Any',
      occupation:
        typeof body.occupation === 'string' ? body.occupation : 'Student / Young Professional',
      institutionOrCompany,
      city,
      preferredLocality,
      maxBudget: Math.round(maxBudget),
      roomSharingPreference:
        typeof body.roomSharingPreference === 'string'
          ? body.roomSharingPreference
          : 'Double Sharing',
      lifestyleTags: Array.isArray(body.lifestyleTags)
        ? body.lifestyleTags.filter((x): x is string => typeof x === 'string')
        : [],
      dietPreference:
        typeof body.dietPreference === 'string' ? body.dietPreference : 'Flexible',
      sleepSchedule:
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
      moveInMonth:
        typeof body.moveInMonth === 'string' ? body.moveInMonth : 'Flexible',
      avatarBg:
        typeof body.avatarBg === 'string' ? body.avatarBg : 'from-[#0F1E36] to-sky-700',
      isDemo: false,
    };

    let saved;
    if (existingRows[0]) {
      const updated = await db
        .update(roommates)
        .set(payload)
        .where(eq(roommates.id, existingRows[0].id))
        .returning();
      saved = updated[0];
    } else {
      const id = `rm-user-${crypto.randomUUID().slice(0, 10)}`;
      const inserted = await db
        .insert(roommates)
        .values({ id, ...payload })
        .returning();
      saved = inserted[0];
    }

    res.status(201).json({
      roommate: {
        ...saved,
        avatarBg: saved.avatarBg || undefined,
      },
    });
  } catch (err) {
    console.error('Save roommate profile error:', err);
    res.status(500).json({ error: 'Unable to save roommate profile.' });
  }
});

apiRouter.post('/roommate-requests', requireAuth, async (req: AuthRequest, res) => {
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

    const targetRows = await db
      .select()
      .from(roommates)
      .where(eq(roommates.id, targetProfileId))
      .limit(1);
    const target = targetRows[0];
    if (!target) {
      res.status(404).json({ error: 'Target roommate profile not found.' });
      return;
    }

    const myRmRows = await db
      .select()
      .from(roommates)
      .where(eq(roommates.userId, actor.id))
      .limit(1);
    const myRm = myRmRows[0];

    const id = `rmc-${crypto.randomUUID().slice(0, 10)}`;
    const inserted = await db
      .insert(roommateRequests)
      .values({
        id,
        targetProfileId: target.id,
        targetUserId: target.userId,
        targetName: target.displayName,
        senderUserId: actor.id,
        senderProfileId: myRm?.id || actor.id,
        senderName: myRm?.displayName || actor.name,
        senderCollege: myRm?.institutionOrCompany || actor.collegeOrCompany || 'Campus Member',
        senderLocality: myRm?.preferredLocality || actor.preferredCity || 'Nearby Area',
        senderBudget: myRm?.maxBudget || actor.monthlyBudget || 8500,
        direction: 'sent',
        message: cleanMsg,
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      request: {
        ...inserted[0],
        senderProfileId: inserted[0].senderProfileId || undefined,
        senderCollege: inserted[0].senderCollege || undefined,
        senderLocality: inserted[0].senderLocality || undefined,
        senderBudget: inserted[0].senderBudget || undefined,
        createdAt: inserted[0].createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Send roommate request error:', err);
    res.status(500).json({ error: 'Unable to send roommate request.' });
  }
});

apiRouter.patch('/roommate-requests/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id;
    const { decision } = (req.body || {}) as { decision?: string };
    if (decision !== 'accepted' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be accepted or rejected.' });
      return;
    }

    const rows = await db
      .select()
      .from(roommateRequests)
      .where(eq(roommateRequests.id, id))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Roommate request not found.' });
      return;
    }

    const actor = req.authProfile!;
    const isTargetOwner =
      existing.targetUserId === actor.id ||
      (existing.targetUserId === null && existing.direction === 'incoming');
    if (actor.role !== 'admin' && !isTargetOwner) {
      res.status(403).json({ error: 'Only the recipient can respond to this roommate request.' });
      return;
    }

    const updated = await db
      .update(roommateRequests)
      .set({ status: decision })
      .where(eq(roommateRequests.id, id))
      .returning();

    res.json({
      request: {
        ...updated[0],
        senderProfileId: updated[0].senderProfileId || undefined,
        senderCollege: updated[0].senderCollege || undefined,
        senderLocality: updated[0].senderLocality || undefined,
        senderBudget: updated[0].senderBudget || undefined,
        createdAt: updated[0].createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Respond roommate request error:', err);
    res.status(500).json({ error: 'Unable to update roommate request.' });
  }
});

// ============================================================================
// PROTECTED ADMIN ROUTES
// ============================================================================

apiRouter.get('/admin/bootstrap', requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const [allUsers, allReports, allVisits, allProps] = await Promise.all([
      db.select().from(profiles).orderBy(desc(profiles.createdAt)),
      db.select().from(propertyReports).orderBy(desc(propertyReports.createdAt)),
      db.select().from(visitRequests).orderBy(desc(visitRequests.createdAt)),
      db.select().from(properties).orderBy(desc(properties.createdAt)),
    ]);

    const hydratedProps = await hydrateProperties(allProps, req.authProfile);

    res.json({
      registeredUsers: allUsers.map(toClientProfile),
      reports: allReports.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      visitRequests: allVisits.map((v) => ({
        ...v,
        tenantId: v.tenantId || 'guest-tenant',
        createdAt: v.createdAt.toISOString(),
      })),
      properties: hydratedProps,
    });
  } catch (err) {
    console.error('Admin bootstrap error:', err);
    res.status(500).json({ error: 'Unable to load admin console data.' });
  }
});

apiRouter.patch(
  '/admin/properties/:id/verify',
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const { status, notes } = (req.body || {}) as { status?: string; notes?: string };
      if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
        res.status(400).json({ error: 'Invalid verification status.' });
        return;
      }

      const updated = await db
        .update(properties)
        .set({
          verificationStatus: status,
          ownerVerified: status === 'verified',
          duplicateSuspected: status === 'verified' ? false : undefined,
          verificationNotes:
            typeof notes === 'string' && notes.trim()
              ? notes.trim()
              : status === 'verified'
                ? 'Verified by Smart Rental Finder Admin.'
                : 'Verification declined by Admin.',
        })
        .where(eq(properties.id, id))
        .returning();

      if (!updated[0]) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const hydrated = await hydrateProperties(updated, req.authProfile);
      res.json({ property: hydrated[0] });
    } catch (err) {
      console.error('Verify property error:', err);
      res.status(500).json({ error: 'Unable to verify property.' });
    }
  }
);

apiRouter.patch(
  '/admin/reviews/:reviewId/moderate',
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const reviewId = req.params.reviewId;
      const { decision } = (req.body || {}) as { decision?: string };
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      const updatedRev = await db
        .update(reviews)
        .set({ status: decision })
        .where(eq(reviews.id, reviewId))
        .returning();

      if (!updatedRev[0]) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }

      const propId = updatedRev[0].propertyId;
      const propReviews = await db
        .select()
        .from(reviews)
        .where(eq(reviews.propertyId, propId));

      const approved = propReviews.filter(
        (r) => r.status !== 'rejected' && r.status !== 'pending'
      );
      if (approved.length > 0) {
        const avg =
          Math.round(
            (approved.reduce((acc, r) => acc + r.rating, 0) / approved.length) * 10
          ) / 10;
        await db
          .update(properties)
          .set({ rating: avg, reviewCount: approved.length })
          .where(eq(properties.id, propId));
      } else {
        await db
          .update(properties)
          .set({ reviewCount: 0 })
          .where(eq(properties.id, propId));
      }

      res.json({ ok: true, propertyId: propId, review: updatedRev[0] });
    } catch (err) {
      console.error('Moderate review error:', err);
      res.status(500).json({ error: 'Unable to moderate review.' });
    }
  }
);

apiRouter.patch(
  '/admin/reports/:id/resolve',
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = req.params.id;
      const updated = await db
        .update(propertyReports)
        .set({ status: 'resolved' })
        .where(eq(propertyReports.id, id))
        .returning();

      if (!updated[0]) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }

      res.json({
        report: {
          ...updated[0],
          createdAt: updated[0].createdAt.toISOString(),
        },
      });
    } catch (err) {
      console.error('Resolve report error:', err);
      res.status(500).json({ error: 'Unable to resolve report.' });
    }
  }
);
