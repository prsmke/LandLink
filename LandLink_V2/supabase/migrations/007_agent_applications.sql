-- ============================================================================
-- LANDLINK: AGENT SIGN-UP (applications)
-- People register on signup.html as "Agent". Their details are stored as an
-- application; an administrator approves it, which creates the agent profile,
-- links the login and grants the agent portal (role = agent).
-- Requires 004 and 005. Safe to re-run.
-- ============================================================================

-- 1. Allow "agent" as an account type -----------------------------------------
alter table public.profiles drop constraint if exists profiles_account_type_check;
alter table public.profiles
  add constraint profiles_account_type_check check (account_type in ('buyer', 'seller', 'both', 'agent'));

-- 2. Applications --------------------------------------------------------------
create table if not exists public.agent_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  license_no text,
  service_areas text,
  languages text,
  experience_years int,
  bio text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_applications_status on public.agent_applications(status);

alter table public.agent_applications enable row level security;

drop policy if exists "applicant read own application" on public.agent_applications;
create policy "applicant read own application" on public.agent_applications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "admin manage applications" on public.agent_applications;
create policy "admin manage applications" on public.agent_applications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3. Create the profile (as before) + the application when signing up as an agent
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := coalesce(m->>'account_type', 'buyer');
begin
  if v_type not in ('buyer', 'seller', 'both', 'agent') then v_type := 'buyer'; end if;

  insert into public.profiles (id, full_name, email, phone, account_type)
  values (new.id, coalesce(m->>'full_name', ''), new.email, m->>'phone', v_type)
  on conflict (id) do nothing;

  if v_type = 'agent' then
    insert into public.agent_applications (user_id, full_name, email, phone, license_no, service_areas, languages, experience_years, bio)
    values (
      new.id, coalesce(m->>'full_name', ''), new.email, m->>'phone',
      nullif(btrim(m->>'license_no'), ''), nullif(btrim(m->>'service_areas'), ''),
      nullif(btrim(m->>'languages'), ''),
      case when (m->>'experience_years') ~ '^\d{1,2}$' then (m->>'experience_years')::int end,
      left(nullif(btrim(m->>'bio'), ''), 600)
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

-- 4. Approve / reject (administrators only, done atomically in the database) ----
create or replace function public.admin_approve_agent(p_application uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  a public.agent_applications;
  v_agent uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;

  select * into a from public.agent_applications where id = p_application for update;
  if not found then raise exception 'Application not found'; end if;
  if a.status = 'approved' then raise exception 'This application is already approved'; end if;

  select id into v_agent from public.agents where user_id = a.user_id;
  if v_agent is null then
    insert into public.agents (user_id, full_name, title, email, phone, license_no, service_areas, languages, bio, active)
    values (a.user_id, a.full_name, 'Property Agent', a.email, a.phone, a.license_no, a.service_areas, a.languages, a.bio, true)
    returning id into v_agent;
  end if;

  update public.profiles set role = 'agent', account_status = 'approved' where id = a.user_id;
  update public.agent_applications set status = 'approved', reviewed_at = now() where id = a.id;
  return v_agent;
end;
$$;

create or replace function public.admin_reject_agent(p_application uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  update public.agent_applications
     set status = 'rejected', admin_note = nullif(btrim(p_note), ''), reviewed_at = now()
   where id = p_application
  returning user_id into v_user;
  if v_user is null then raise exception 'Application not found'; end if;
  -- they stay a regular member account
  update public.profiles set account_type = 'buyer' where id = v_user and account_type = 'agent';
end;
$$;

revoke all on function public.admin_approve_agent(uuid) from public;
revoke all on function public.admin_reject_agent(uuid, text) from public;
grant execute on function public.admin_approve_agent(uuid) to authenticated;
grant execute on function public.admin_reject_agent(uuid, text) to authenticated;
