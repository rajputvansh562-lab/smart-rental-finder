import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  profiles,
  properties,
  propertyReports,
  reviews,
  roommateRequests,
  roommates,
  visitRequests,
  favorites,
} from './schema.ts';
import {
  DEMO_ROOMMATE_PROFILES,
  INITIAL_PROPERTIES,
  INITIAL_REGISTERED_USERS,
  INITIAL_REPORTS,
  INITIAL_ROOMMATE_REQUESTS,
  INITIAL_VISIT_REQUESTS,
} from '../data/mockProperties.ts';

let seedPromise: Promise<void> | null = null;
let seededCompleted = false;

async function runSeed(): Promise<void> {


  // 1. Seed initial user profiles (including student, owner, admin, and secondary property owners)
  const extraOwners = [
    {
      id: 'owner-demo-2',
      name: 'Rajesh Verma',
      email: 'rajesh.verma@example.com',
      role: 'owner' as const,
      phone: '+91 98260 00102 (Sample)',
      preferredCity: 'Bhopal',
      collegeOrCompany: 'Indrapuri Student Homes',
      monthlyBudget: 12000,
    },
    {
      id: 'owner-demo-3',
      name: 'Meenakshi Rao',
      email: 'meenakshi.rao@example.com',
      role: 'owner' as const,
      phone: '+91 98260 00103 (Sample)',
      preferredCity: 'Pune',
      collegeOrCompany: 'Hinjewadi Co-Living',
      monthlyBudget: 14000,
    },
    {
      id: 'owner-demo-4',
      name: 'Vikram Patel',
      email: 'vikram.patel@example.com',
      role: 'owner' as const,
      phone: '+91 98260 00104 (Sample)',
      preferredCity: 'Indore',
      collegeOrCompany: 'Vijay Nagar Stays',
      monthlyBudget: 10000,
    },
    {
      id: 'owner-demo-5',
      name: 'Ananya Hegde',
      email: 'ananya.hegde@example.com',
      role: 'owner' as const,
      phone: '+91 98260 00105 (Sample)',
      preferredCity: 'Bengaluru',
      collegeOrCompany: 'Koramangala Residences',
      monthlyBudget: 16000,
    },
    {
      id: 'owner-demo-6',
      name: 'Harish Kapoor',
      email: 'harish.kapoor@example.com',
      role: 'owner' as const,
      phone: '+91 98260 00106 (Sample)',
      preferredCity: 'Delhi',
      collegeOrCompany: 'North Campus Hostels',
      monthlyBudget: 13000,
    },
    {
      id: 'guest-tenant',
      name: 'Campus Visitor',
      email: 'guest.visitor@example.com',
      role: 'student' as const,
      phone: '',
      preferredCity: 'Bhopal',
      collegeOrCompany: 'TIT College Bhopal',
      monthlyBudget: 8000,
    },
  ];

  // Collect any unique ownerIds from INITIAL_PROPERTIES
  const allProfilesMap = new Map<string, typeof INITIAL_REGISTERED_USERS[number]>();
  for (const u of [...INITIAL_REGISTERED_USERS, ...extraOwners]) {
    allProfilesMap.set(u.id, u);
  }
  for (const p of INITIAL_PROPERTIES) {
    if (!allProfilesMap.has(p.ownerId)) {
      allProfilesMap.set(p.ownerId, {
        id: p.ownerId,
        name: p.ownerName,
        email: p.ownerEmail.toLowerCase(),
        role: 'owner',
        phone: p.ownerPhone,
        preferredCity: p.city,
        collegeOrCompany: `${p.city} Properties`,
        monthlyBudget: 12000,
      });
    }
  }

  for (const prof of allProfilesMap.values()) {
    await db
      .insert(profiles)
      .values({
        id: prof.id,
        name: prof.name,
        email: prof.email.toLowerCase(),
        role: prof.role,
        phone: prof.phone,
        preferredCity: prof.preferredCity,
        collegeOrCompany: prof.collegeOrCompany,
        monthlyBudget: prof.monthlyBudget,
      })
      .onConflictDoNothing();
  }

  // 2. Seed properties & their reviews
  for (const p of INITIAL_PROPERTIES) {
    await db
      .insert(properties)
      .values({
        id: p.id,
        ownerId: p.ownerId,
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
        ownerName: p.ownerName,
        ownerPhone: p.ownerPhone,
        ownerWhatsapp: p.ownerWhatsapp,
        ownerEmail: p.ownerEmail,
        ownerVerified: p.ownerVerified,
        verificationStatus: p.verificationStatus,
        verificationNotes: p.verificationNotes || null,
        duplicateSuspected: Boolean(p.duplicateSuspected),
        rating: p.rating,
        reviewCount: p.reviewCount,
        availability: p.availability,
        availableBeds: p.availableBeds,
        nearbyHub: p.nearbyHub,
        description: p.description,
        houseRules: p.houseRules,
        securityDetails: p.securityDetails,
        featured: Boolean(p.featured),
      })
      .onConflictDoNothing();

    for (const r of p.reviews) {
      await db
        .insert(reviews)
        .values({
          id: r.id,
          propertyId: p.id,
          authorId: null,
          author: r.author,
          role: r.role,
          rating: r.rating,
          categories: r.categories || null,
          comment: r.comment,
          date: r.date,
          status: r.status || 'approved',
        })
        .onConflictDoNothing();
    }
  }

  // 3. Seed demo favorite for student-demo-1
  await db
    .insert(favorites)
    .values({
      userId: 'student-demo-1',
      propertyId: 'prop-bpl-01',
    })
    .onConflictDoNothing();

  // 4. Seed roommate profiles
  for (const rm of DEMO_ROOMMATE_PROFILES) {
    await db
      .insert(roommates)
      .values({
        id: rm.id,
        userId: null,
        displayName: rm.displayName,
        age: rm.age,
        gender: rm.gender,
        occupation: rm.occupation,
        institutionOrCompany: rm.institutionOrCompany,
        city: rm.city,
        preferredLocality: rm.preferredLocality,
        maxBudget: rm.maxBudget,
        roomSharingPreference: rm.roomSharingPreference,
        lifestyleTags: rm.lifestyleTags,
        dietPreference: rm.dietPreference,
        sleepSchedule: rm.sleepSchedule,
        cleanliness: rm.cleanliness,
        hobbies: rm.hobbies,
        bio: rm.bio,
        moveInMonth: rm.moveInMonth,
        avatarBg: rm.avatarBg || null,
        isDemo: rm.isDemo,
      })
      .onConflictDoNothing();
  }

  // 5. Seed initial roommate requests
  for (const reqItem of INITIAL_ROOMMATE_REQUESTS) {
    await db
      .insert(roommateRequests)
      .values({
        id: reqItem.id,
        targetProfileId: reqItem.targetProfileId,
        targetUserId: null,
        targetName: reqItem.targetName,
        senderUserId: null,
        senderProfileId: reqItem.senderProfileId || null,
        senderName: reqItem.senderName,
        senderCollege: reqItem.senderCollege || null,
        senderLocality: reqItem.senderLocality || null,
        senderBudget: reqItem.senderBudget || null,
        direction: reqItem.direction,
        message: reqItem.message,
        status: reqItem.status,
      })
      .onConflictDoNothing();
  }

  // 6. Seed visit requests
  for (const v of INITIAL_VISIT_REQUESTS) {
    await db
      .insert(visitRequests)
      .values({
        id: v.id,
        propertyId: v.propertyId,
        propertyName: v.propertyName,
        ownerId: v.ownerId,
        tenantId: allProfilesMap.has(v.tenantId) ? v.tenantId : null,
        tenantName: v.tenantName,
        tenantEmail: v.tenantEmail,
        visitDate: v.visitDate,
        timeSlot: v.timeSlot,
        notes: v.notes,
        status: v.status,
      })
      .onConflictDoNothing();
  }

  // 7. Seed initial safety reports
  for (const rep of INITIAL_REPORTS) {
    await db
      .insert(propertyReports)
      .values({
        id: rep.id,
        propertyId: rep.propertyId,
        propertyName: rep.propertyName,
        reason: rep.reason,
        details: rep.details,
        reportedBy: rep.reportedBy,
        status: rep.status,
      })
      .onConflictDoNothing();
  }

  seededCompleted = true;
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seededCompleted) return;
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
