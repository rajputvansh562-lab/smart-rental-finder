import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface ReviewCategoryJson {
  cleanliness: number;
  food: number;
  facilities: number;
  ownerBehaviour: number;
  overall: number;
}

export const profiles = pgTable('profiles', {
  id: text('id').primaryKey(),
  uid: text('uid').unique(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('student'),
  phone: text('phone').notNull().default(''),
  preferredCity: text('preferred_city').notNull().default('Bhopal'),
  collegeOrCompany: text('college_or_company').notNull().default(''),
  monthlyBudget: integer('monthly_budget').notNull().default(9500),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const properties = pgTable('properties', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  locality: text('locality').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  monthlyRent: integer('monthly_rent').notNull(),
  securityDeposit: integer('security_deposit').notNull(),
  propertyType: text('property_type').notNull(),
  roomTypes: jsonb('room_types').$type<string[]>().notNull().default([]),
  genderAllowed: text('gender_allowed').notNull(),
  foodIncluded: boolean('food_included').notNull().default(false),
  foodDetails: text('food_details').notNull().default(''),
  facilities: jsonb('facilities').$type<string[]>().notNull().default([]),
  images: jsonb('images').$type<string[]>().notNull().default([]),
  ownerName: text('owner_name').notNull(),
  ownerPhone: text('owner_phone').notNull(),
  ownerWhatsapp: text('owner_whatsapp').notNull(),
  ownerEmail: text('owner_email').notNull(),
  ownerVerified: boolean('owner_verified').notNull().default(false),
  verificationStatus: text('verification_status').notNull().default('pending'),
  verificationNotes: text('verification_notes'),
  duplicateSuspected: boolean('duplicate_suspected').notNull().default(false),
  rating: doublePrecision('rating').notNull().default(4.5),
  reviewCount: integer('review_count').notNull().default(0),
  availability: text('availability').notNull().default('Available'),
  availableBeds: integer('available_beds').notNull().default(1),
  nearbyHub: text('nearby_hub').notNull(),
  description: text('description').notNull(),
  houseRules: jsonb('house_rules').$type<string[]>().notNull().default([]),
  securityDetails: text('security_details').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  propertyId: text('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  authorId: text('author_id').references(() => profiles.id, { onDelete: 'set null' }),
  author: text('author').notNull(),
  role: text('role').notNull().default('Verified Student'),
  rating: doublePrecision('rating').notNull(),
  categories: jsonb('categories').$type<ReviewCategoryJson | null>(),
  comment: text('comment').notNull(),
  date: text('date').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    propertyId: text('property_id')
      .references(() => properties.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('favorites_user_property_idx').on(table.userId, table.propertyId),
  ]
);

export const visitRequests = pgTable('visit_requests', {
  id: text('id').primaryKey(),
  propertyId: text('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  propertyName: text('property_name').notNull(),
  ownerId: text('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  tenantId: text('tenant_id').references(() => profiles.id, { onDelete: 'set null' }),
  tenantName: text('tenant_name').notNull(),
  tenantEmail: text('tenant_email').notNull(),
  visitDate: text('visit_date').notNull(),
  timeSlot: text('time_slot').notNull(),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roommates = pgTable('roommates', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => profiles.id, { onDelete: 'set null' }),
  displayName: text('display_name').notNull(),
  age: integer('age').notNull().default(21),
  gender: text('gender').notNull().default('Any'),
  occupation: text('occupation').notNull(),
  institutionOrCompany: text('institution_or_company').notNull(),
  city: text('city').notNull(),
  preferredLocality: text('preferred_locality').notNull(),
  maxBudget: integer('max_budget').notNull(),
  roomSharingPreference: text('room_sharing_preference').notNull(),
  lifestyleTags: jsonb('lifestyle_tags').$type<string[]>().notNull().default([]),
  dietPreference: text('diet_preference').notNull(),
  sleepSchedule: text('sleep_schedule').notNull(),
  cleanliness: text('cleanliness').notNull().default('Organized'),
  hobbies: jsonb('hobbies').$type<string[]>().notNull().default([]),
  bio: text('bio').notNull(),
  moveInMonth: text('move_in_month').notNull(),
  avatarBg: text('avatar_bg'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roommateRequests = pgTable('roommate_requests', {
  id: text('id').primaryKey(),
  targetProfileId: text('target_profile_id')
    .references(() => roommates.id, { onDelete: 'cascade' })
    .notNull(),
  targetUserId: text('target_user_id').references(() => profiles.id, { onDelete: 'set null' }),
  targetName: text('target_name').notNull(),
  senderUserId: text('sender_user_id').references(() => profiles.id, { onDelete: 'set null' }),
  senderProfileId: text('sender_profile_id'),
  senderName: text('sender_name').notNull(),
  senderCollege: text('sender_college'),
  senderLocality: text('sender_locality'),
  senderBudget: integer('sender_budget'),
  direction: text('direction').notNull().default('sent'),
  message: text('message').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const propertyReports = pgTable('property_reports', {
  id: text('id').primaryKey(),
  propertyId: text('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  propertyName: text('property_name').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull(),
  reportedBy: text('reported_by').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const propertyImages = pgTable('property_images', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const profilesRelations = relations(profiles, ({ many }) => ({
  properties: many(properties),
  favorites: many(favorites),
  reviews: many(reviews),
  roommateProfiles: many(roommates),
}));

export const propertiesRelations = relations(properties, ({ one, many }) => ({
  owner: one(profiles, {
    fields: [properties.ownerId],
    references: [profiles.id],
  }),
  reviews: many(reviews),
  favorites: many(favorites),
  visitRequests: many(visitRequests),
  reports: many(propertyReports),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  property: one(properties, {
    fields: [reviews.propertyId],
    references: [properties.id],
  }),
  authorProfile: one(profiles, {
    fields: [reviews.authorId],
    references: [profiles.id],
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(profiles, {
    fields: [favorites.userId],
    references: [profiles.id],
  }),
  property: one(properties, {
    fields: [favorites.propertyId],
    references: [properties.id],
  }),
}));

export const visitRequestsRelations = relations(visitRequests, ({ one }) => ({
  property: one(properties, {
    fields: [visitRequests.propertyId],
    references: [properties.id],
  }),
  owner: one(profiles, {
    fields: [visitRequests.ownerId],
    references: [profiles.id],
  }),
}));

export const roommatesRelations = relations(roommates, ({ one, many }) => ({
  user: one(profiles, {
    fields: [roommates.userId],
    references: [profiles.id],
  }),
  requests: many(roommateRequests),
}));

export const roommateRequestsRelations = relations(roommateRequests, ({ one }) => ({
  targetProfile: one(roommates, {
    fields: [roommateRequests.targetProfileId],
    references: [roommates.id],
  }),
}));
