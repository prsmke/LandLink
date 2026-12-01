-- ============================================================================
-- LANDLINK: AGENT PORTAL
-- Lets a registered user act as an agent: an administrator links an agents row
-- to a user account; that user then sees ONLY their assigned listings/inquiries.
-- Requires 004_agents.sql. Safe to re-run.
-- ============================================================================

-- 1. New role value ---------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'admin', 'agent'));

-- 2. Link agents to login accounts -------------------------------------------
alter table public.agents
  add column if not exists user_id uuid unique references public.profiles(id) on delete set null;

create or replace function public.my_agent_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.agents where user_id = auth.uid() limit 1;
$$;
revoke all on function public.my_agent_id() from public;
grant execute on function public.my_agent_id() to authenticated;

-- 3. Agents can read and edit their OWN profile, but not identity/visibility ---
drop policy if exists "agent read own profile row" on public.agents;
create policy "agent read own profile row" on public.agents
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "agent update own profile row" on public.agents;
create policy "agent update own profile row" on public.agents
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.protect_agent_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.full_name := old.full_name;
    new.license_no := old.license_no;
    new.active := old.active;
    new.user_id := old.user_id;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists protect_agent_fields_trigger on public.agents;
create trigger protect_agent_fields_trigger
  before update on public.agents
  for each row execute function public.protect_agent_fields();

-- 4. Listings assigned to the agent (including pending/rejected) --------------
drop policy if exists "agent read assigned listings" on public.listings;
create policy "agent read assigned listings" on public.listings
  for select to authenticated
  using (agent_id is not null and agent_id = public.my_agent_id());

-- 5. Inquiries on assigned listings ------------------------------------------
drop policy if exists "agent read assigned inquiries" on public.inquiries;
create policy "agent read assigned inquiries" on public.inquiries
  for select to authenticated
  using (exists (select 1 from public.listings l
                 where l.id = inquiries.listing_id and l.agent_id = public.my_agent_id()));

drop policy if exists "agent update assigned inquiries" on public.inquiries;
create policy "agent update assigned inquiries" on public.inquiries
  for update to authenticated
  using (exists (select 1 from public.listings l
                 where l.id = inquiries.listing_id and l.agent_id = public.my_agent_id()))
  with check (exists (select 1 from public.listings l
                 where l.id = inquiries.listing_id and l.agent_id = public.my_agent_id()));

-- 6. Chat replies on those inquiries ------------------------------------------
drop policy if exists "agent read assigned inquiry replies" on public.inquiry_replies;
create policy "agent read assigned inquiry replies" on public.inquiry_replies
  for select to authenticated
  using (exists (select 1 from public.inquiries i join public.listings l on l.id = i.listing_id
                 where i.id = inquiry_replies.inquiry_id and l.agent_id = public.my_agent_id()));

-- 7. Read-only access to documents of assigned listings -----------------------
drop policy if exists "agent view assigned documents" on public.property_documents;
create policy "agent view assigned documents" on public.property_documents
  for select to authenticated
  using (exists (select 1 from public.listings l
                 where l.id = property_documents.listing_id and l.agent_id = public.my_agent_id()));
