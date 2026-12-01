-- ============================================================================
-- LANDLINK: SUPPORTING LEGAL DOCUMENTS
-- Database table, RLS policies, storage bucket, and storage policies
-- Run in Supabase SQL Editor
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CREATE PROPERTY DOCUMENTS TABLE
-- ----------------------------------------------------------------------------

create table if not exists public.property_documents (
  id uuid primary key default gen_random_uuid(),

  listing_id uuid not null
    references public.listings(id) on delete cascade,

  owner_id uuid not null
    references public.profiles(id) on delete cascade,

  document_category text not null,

  original_file_name text not null,

  file_path text not null unique,

  file_type text not null,

  file_size bigint not null,

  visibility text not null default 'private'
    check (visibility in ('public', 'private')),

  review_status text not null default 'pending_review'
    check (
      review_status in (
        'not_uploaded',
        'pending_review',
        'approved',
        'rejected',
        'requires_revision'
      )
    ),

  admin_remarks text,

  created_at timestamptz not null default now(),

  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. ADD INDEXES
-- ----------------------------------------------------------------------------

create index if not exists idx_property_documents_listing_id
  on public.property_documents(listing_id);

create index if not exists idx_property_documents_owner_id
  on public.property_documents(owner_id);

create index if not exists idx_property_documents_visibility
  on public.property_documents(visibility);

create index if not exists idx_property_documents_review_status
  on public.property_documents(review_status);

-- ----------------------------------------------------------------------------
-- 3. ENABLE ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

alter table public.property_documents enable row level security;

-- ----------------------------------------------------------------------------
-- 4. OWNER POLICIES
-- ----------------------------------------------------------------------------

-- Owners can view their own documents

drop policy if exists "owner view own documents"
on public.property_documents;

create policy "owner view own documents"
on public.property_documents
for select
to authenticated
using (owner_id = auth.uid());


-- Owners can insert documents for listings they own

drop policy if exists "owner insert own documents"
on public.property_documents;

create policy "owner insert own documents"
on public.property_documents
for insert
to authenticated
with check (
  owner_id = auth.uid()
  and exists (
    select 1
    from public.listings l
    where l.id = listing_id
      and l.owner_id = auth.uid()
  )
);


-- Owners can update their own documents

drop policy if exists "owner update own documents"
on public.property_documents;

create policy "owner update own documents"
on public.property_documents
for update
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());


-- Owners can delete their own documents

drop policy if exists "owner delete own documents"
on public.property_documents;

create policy "owner delete own documents"
on public.property_documents
for delete
to authenticated
using (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 5. ADMIN POLICIES
-- ----------------------------------------------------------------------------

-- Admins can view all documents

drop policy if exists "admin view all documents"
on public.property_documents;

create policy "admin view all documents"
on public.property_documents
for select
to authenticated
using (public.is_admin());


-- Admins can insert documents

drop policy if exists "admin insert documents"
on public.property_documents;

create policy "admin insert documents"
on public.property_documents
for insert
to authenticated
with check (public.is_admin());


-- Admins can update all documents

drop policy if exists "admin update all documents"
on public.property_documents;

create policy "admin update all documents"
on public.property_documents
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());


-- Admins can delete all documents

drop policy if exists "admin delete any document"
on public.property_documents;

create policy "admin delete any document"
on public.property_documents
for delete
to authenticated
using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. PUBLIC VIEW POLICY
-- ----------------------------------------------------------------------------

-- Visitors can see public document metadata only

drop policy if exists "public view public documents"
on public.property_documents;

create policy "public view public documents"
on public.property_documents
for select
to anon, authenticated
using (
  visibility = 'public'
  and review_status = 'approved'
);

-- ----------------------------------------------------------------------------
-- 7. CREATE STORAGE BUCKET
-- ----------------------------------------------------------------------------

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'property-legal-documents',
  'property-legal-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp'
  ];

-- ----------------------------------------------------------------------------
-- 8. STORAGE UPLOAD POLICY
-- ----------------------------------------------------------------------------

-- Folder structure:
-- owner_id/listing_id/visibility/document_id/filename

drop policy if exists "owner upload own legal documents"
on storage.objects;

create policy "owner upload own legal documents"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'property-legal-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1
    from public.listings l
    where l.id = ((storage.foldername(name))[2])::uuid
      and l.owner_id = auth.uid()
  )
);

-- ----------------------------------------------------------------------------
-- 9. STORAGE OWNER VIEW POLICY
-- ----------------------------------------------------------------------------

drop policy if exists "owner view own legal documents"
on storage.objects;

create policy "owner view own legal documents"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'property-legal-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ----------------------------------------------------------------------------
-- 10. STORAGE OWNER DELETE POLICY
-- ----------------------------------------------------------------------------

drop policy if exists "owner delete own legal documents"
on storage.objects;

create policy "owner delete own legal documents"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'property-legal-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ----------------------------------------------------------------------------
-- 11. STORAGE OWNER UPDATE POLICY
-- ----------------------------------------------------------------------------

drop policy if exists "owner update own legal documents"
on storage.objects;

create policy "owner update own legal documents"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'property-legal-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'property-legal-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ----------------------------------------------------------------------------
-- 12. STORAGE PUBLIC VIEW POLICY
-- ----------------------------------------------------------------------------

-- Public visitors can read only files whose matching database record
-- is public and approved.

drop policy if exists "public view public legal documents"
on storage.objects;

create policy "public view public legal documents"
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'property-legal-documents'
  and exists (
    select 1
    from public.property_documents pd
    where pd.file_path = storage.objects.name
      and pd.visibility = 'public'
      and pd.review_status = 'approved'
  )
);

-- ----------------------------------------------------------------------------
-- 13. STORAGE ADMIN MANAGEMENT POLICY
-- ----------------------------------------------------------------------------

drop policy if exists "admin manage all legal documents"
on storage.objects;

create policy "admin manage all legal documents"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'property-legal-documents'
  and public.is_admin()
)
with check (
  bucket_id = 'property-legal-documents'
  and public.is_admin()
);

-- ----------------------------------------------------------------------------
-- 14. UPDATED_AT TRIGGER
-- ----------------------------------------------------------------------------

create or replace function public.update_property_documents_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trigger_property_documents_updated_at
on public.property_documents;

create trigger trigger_property_documents_updated_at
before update on public.property_documents
for each row
execute function public.update_property_documents_updated_at();

-- ============================================================================
-- END OF SCRIPT
-- ============================================================================