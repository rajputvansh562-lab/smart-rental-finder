-- Smart Rental Finder — Robust Supabase Schema Script
-- Run this entire script in your Supabase Dashboard -> SQL Editor (Project: dhhzvqhfcnbsrzimulyz)

-- 1. Create tables if not exists
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY,
  uid TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'student',
  phone TEXT NOT NULL DEFAULT '',
  preferred_city TEXT NOT NULL DEFAULT 'Bhopal',
  college_or_company TEXT NOT NULL DEFAULT '',
  monthly_budget INTEGER NOT NULL DEFAULT 9500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.properties (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  monthly_rent INTEGER NOT NULL,
  security_deposit INTEGER NOT NULL,
  property_type TEXT NOT NULL,
  room_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  gender_allowed TEXT NOT NULL,
  food_included BOOLEAN NOT NULL DEFAULT FALSE,
  food_details TEXT NOT NULL DEFAULT '',
  facilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  owner_name TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  owner_whatsapp TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  owner_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  verification_notes TEXT,
  duplicate_suspected BOOLEAN NOT NULL DEFAULT FALSE,
  rating DOUBLE PRECISION NOT NULL DEFAULT 4.5,
  review_count INTEGER NOT NULL DEFAULT 0,
  availability TEXT NOT NULL DEFAULT 'Available',
  available_beds INTEGER NOT NULL DEFAULT 1,
  nearby_hub TEXT NOT NULL,
  description TEXT NOT NULL,
  house_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  security_details TEXT NOT NULL DEFAULT '',
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure additive columns exist if table was created previously
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS monthly_rent INTEGER;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS security_deposit INTEGER;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS room_types JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS gender_allowed TEXT DEFAULT 'Co-Living / Any';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS food_included BOOLEAN DEFAULT FALSE;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS food_details TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS facilities JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS owner_name TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS owner_phone TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS owner_whatsapp TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS owner_email TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS owner_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'verified';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS verification_notes TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS duplicate_suspected BOOLEAN DEFAULT FALSE;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS rating DOUBLE PRECISION DEFAULT 4.5;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS review_count INTEGER DEFAULT 0;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS availability TEXT DEFAULT 'Available';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS available_beds INTEGER DEFAULT 1;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS nearby_hub TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS house_rules JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS security_details TEXT DEFAULT '';
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS featured BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.reviews (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  author_id TEXT,
  author TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Verified Student',
  rating DOUBLE PRECISION NOT NULL,
  categories JSONB,
  comment TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.favorites (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  property_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT favorites_user_property_unique UNIQUE (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS public.visit_requests (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  property_name TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  tenant_id TEXT,
  tenant_name TEXT NOT NULL,
  tenant_email TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roommates (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  display_name TEXT NOT NULL,
  age INTEGER NOT NULL DEFAULT 21,
  gender TEXT NOT NULL DEFAULT 'Any',
  occupation TEXT NOT NULL,
  institution_or_company TEXT NOT NULL,
  city TEXT NOT NULL,
  preferred_locality TEXT NOT NULL,
  max_budget INTEGER NOT NULL,
  room_sharing_preference TEXT NOT NULL,
  lifestyle_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  diet_preference TEXT NOT NULL,
  sleep_schedule TEXT NOT NULL,
  cleanliness TEXT NOT NULL DEFAULT 'Organized',
  hobbies JSONB NOT NULL DEFAULT '[]'::jsonb,
  bio TEXT NOT NULL,
  move_in_month TEXT NOT NULL,
  avatar_bg TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roommate_requests (
  id TEXT PRIMARY KEY,
  target_profile_id TEXT NOT NULL,
  target_user_id TEXT,
  target_name TEXT NOT NULL,
  sender_user_id TEXT,
  sender_profile_id TEXT,
  sender_name TEXT NOT NULL,
  sender_college TEXT,
  sender_locality TEXT,
  sender_budget INTEGER,
  direction TEXT NOT NULL DEFAULT 'sent',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.property_reports (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  property_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Comprehensive Grants for Supabase roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role, authenticated, anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role, authenticated, anon;

-- 3. Disable RLS temporarily or allow open policy to ensure immediate stability
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.visit_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.roommates DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.roommate_requests DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_reports DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings DISABLE ROW LEVEL SECURITY;

-- 4. Storage Bucket for Property Photographs
INSERT INTO storage.buckets (id, name, public)
VALUES ('property-images', 'property-images', TRUE)
ON CONFLICT (id) DO NOTHING;

GRANT ALL ON storage.objects TO postgres, service_role, authenticated, anon;
GRANT ALL ON storage.buckets TO postgres, service_role, authenticated, anon;
