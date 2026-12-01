-- ============================================================================
-- Supabase Storage & RLS Configuration for Profile Pictures
-- Execute these statements in the Supabase SQL Editor
-- (Supabase Dashboard > SQL Editor)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Create the profile-pictures storage bucket (public, so images are readable)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-pictures',
  'profile-pictures',
  true,
  5242880,                                                  -- 5 MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp']            -- Allowed formats
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 2. Storage RLS Policies
-- ----------------------------------------------------------------------------

-- Enable RLS on storage.objects (if not already enabled)
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Drop existing policies first so this setup can be safely re-run.
DROP POLICY IF EXISTS "Users can upload their own profile picture" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own profile picture" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own profile picture" ON storage.objects;
DROP POLICY IF EXISTS "Public can view profile pictures" ON storage.objects;

-- Policy: Authenticated users can upload their own profile pictures
-- Path: profile-pictures/{user_id}/{filename}
CREATE POLICY "Users can upload their own profile picture"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profile-pictures'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Policy: Authenticated users can update their own profile pictures
CREATE POLICY "Users can update their own profile picture"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'profile-pictures'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Policy: Authenticated users can delete their own profile pictures
CREATE POLICY "Users can delete their own profile picture"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'profile-pictures'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Policy: Public read access to profile pictures (bucket is public)
CREATE POLICY "Public can view profile pictures"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'profile-pictures');

-- ----------------------------------------------------------------------------
-- 3. Profiles table RLS Policies
-- ----------------------------------------------------------------------------

-- Enable RLS on profiles table (if not already enabled)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own profile
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

-- Policy: Users can update their own profile
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- Notes
-- ----------------------------------------------------------------------------
-- 1. The storage.foldername(name) function returns an array of path segments.
--    For a path like "profile-pictures/uuid-123/photo.jpg", foldername(name)[1]
--    gives "uuid-123" (the user ID folder), which is compared against auth.uid().
--
-- 2. The bucket is set to public=true so that profile images can be fetched
--    via getPublicUrl() without requiring a signed token. RLS still protects
--    upload/update/delete operations.
--
-- 3. File size is limited to 5MB at the bucket level, and allowed MIME types
--    are restricted to image/jpeg, image/png, image/webp.
--
-- 4. Never expose the Supabase service_role key in frontend code. Only the
--    anon key is used, which is subject to RLS policies.
