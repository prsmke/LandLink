-- ============================================================================
-- LANDLINK: PROPERTY AGENTS
-- Every listing can be assigned a LandLink agent that buyers/tenants contact.
-- Agents are staff profiles managed by administrators (they do not need a login).
-- Safe to re-run.
-- ============================================================================

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  title text not null default 'Property Agent',
  email text,
  phone text,
  photo_url text,
  bio text,
  license_no text,
  service_areas text,
  languages text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.listings
  add column if not exists agent_id uuid references public.agents(id) on delete set null;

create index if not exists idx_listings_agent_id on public.listings(agent_id);
create index if not exists idx_listings_status on public.listings(status);

-- ---------------------------------------------------------------------------
-- Row level security for agents
-- ---------------------------------------------------------------------------
alter table public.agents enable row level security;

drop policy if exists "public read active agents" on public.agents;
create policy "public read active agents" on public.agents
  for select to anon, authenticated using (active or public.is_admin());

drop policy if exists "admin insert agents" on public.agents;
create policy "admin insert agents" on public.agents
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admin update agents" on public.agents;
create policy "admin update agents" on public.agents
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin delete agents" on public.agents;
create policy "admin delete agents" on public.agents
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Only administrators may assign or change a listing's agent.
-- Members can still create/edit their own listings; the agent column is kept as-is.
-- ---------------------------------------------------------------------------
create or replace function public.protect_listing_agent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.agent_id := null;
    else
      new.agent_id := old.agent_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_listing_agent_trigger on public.listings;
create trigger protect_listing_agent_trigger
  before insert or update on public.listings
  for each row execute function public.protect_listing_agent();

-- ---------------------------------------------------------------------------
-- Public website must only see APPROVED listings.
-- (The earlier policy allowed anyone to read pending and rejected rows.)
-- Owners still see their own listings; admins see everything.
-- ---------------------------------------------------------------------------
drop policy if exists "public read all listings" on public.listings;
drop policy if exists "public read approved listings" on public.listings;
create policy "public read approved listings" on public.listings
  for select to anon, authenticated
  using (status = 'approved' or owner_id = auth.uid() or public.is_admin());
