-- ============================================================================
-- LANDLINK: TWO-WAY INQUIRY CHAT
-- * the person who sent an inquiry can read and answer the conversation
-- * only real participants can post (admin, listing owner, assigned agent, the client)
-- * the sender role is set by the database, not by the browser (no spoofing)
-- * status follows the conversation: staff reply -> replied, client follow-up -> new
-- * live updates via Supabase Realtime
-- Requires 004 and 005. Safe to re-run.
-- ============================================================================

-- 1. Who sent the inquiry / who wrote each reply ------------------------------
alter table public.inquiries
  add column if not exists user_id uuid default auth.uid() references auth.users(id) on delete set null;
create index if not exists idx_inquiries_user_id on public.inquiries(user_id);

alter table public.inquiry_replies
  add column if not exists sender_id uuid default auth.uid();
create index if not exists idx_inquiry_replies_inquiry on public.inquiry_replies(inquiry_id, created_at);

-- 2. Clients read their own inquiries and conversation ------------------------
drop policy if exists "client read own inquiries" on public.inquiries;
create policy "client read own inquiries" on public.inquiries
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "client read own replies" on public.inquiry_replies;
create policy "client read own replies" on public.inquiry_replies
  for select to authenticated
  using (exists (select 1 from public.inquiries i where i.id = inquiry_replies.inquiry_id and i.user_id = auth.uid()));

-- 3. Only participants may post -------------------------------------------------
drop policy if exists "public insert inquiry reply" on public.inquiry_replies;
drop policy if exists "participants insert replies" on public.inquiry_replies;
create policy "participants insert replies" on public.inquiry_replies
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      public.is_admin()
      or exists (
        select 1
        from public.inquiries i
        left join public.listings l on l.id = i.listing_id
        where i.id = inquiry_replies.inquiry_id
          and (i.user_id = auth.uid()
               or l.owner_id = auth.uid()
               or (l.agent_id is not null and l.agent_id = public.my_agent_id()))
      )
    )
  );

-- 4. Sender role is decided here, never by the client --------------------------
create or replace function public.set_reply_sender() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
        v_agent uuid;
begin
  select l.owner_id, l.agent_id into v_owner, v_agent
  from public.inquiries i left join public.listings l on l.id = i.listing_id
  where i.id = new.inquiry_id;

  if public.is_admin() then new.sender := 'admin';
  elsif v_agent is not null and v_agent = public.my_agent_id() then new.sender := 'agent';
  elsif v_owner = auth.uid() then new.sender := 'owner';
  else new.sender := 'client';
  end if;
  new.sender_id := auth.uid();
  new.body := left(btrim(new.body), 2000);
  if new.body = '' then raise exception 'Message cannot be empty'; end if;
  return new;
end;
$$;
drop trigger if exists set_reply_sender_trigger on public.inquiry_replies;
create trigger set_reply_sender_trigger
  before insert on public.inquiry_replies
  for each row execute function public.set_reply_sender();

-- 5. Status follows the conversation ------------------------------------------
create or replace function public.sync_inquiry_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender = 'client' then
    update public.inquiries set status = 'new' where id = new.inquiry_id and status <> 'new';
  else
    update public.inquiries set status = 'replied' where id = new.inquiry_id and status = 'new';
  end if;
  return new;
end;
$$;
drop trigger if exists sync_inquiry_status_trigger on public.inquiry_replies;
create trigger sync_inquiry_status_trigger
  after insert on public.inquiry_replies
  for each row execute function public.sync_inquiry_status();

-- 6. Live updates ---------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.inquiry_replies;
exception when duplicate_object then null;
          when undefined_object then null;
end $$;
