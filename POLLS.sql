-- Polls (4 Dec 2026): the committee asks members one question with 2-8 choices; each FLAT votes once and can change its vote until the poll closes.
-- Members see the counts only after it closes; the committee sees them any time. A poll is an opinion check for the committee, NOT a legal vote
-- (bye-law changes and elections follow the society's bye-laws). Tenant logins do not vote.
-- Run once by hand in the Supabase SQL Editor (after a backup; try the test project first), THEN sql-security/16_RESTORE_polls.sql. Safe to run again.
-- Votes are written ONLY by cast_poll_vote(); logins have no way to read or write the votes table directly.
-- Undo: POLLS_UNDO.sql
-- Needs: public.societies, public.active_society() (multi-tenant MT_03) and the flats table keyed (society_id, id) (MT_07).

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null default public.active_society() references public.societies(id),
  title text not null check (char_length(title) between 3 and 200),
  description text check (description is null or char_length(description) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  closes_on date,                                   -- last day to vote (India date); empty = open until the committee closes it
  created_by text, created_at timestamptz not null default now(),
  opened_at timestamptz, closed_at timestamptz
);
create index if not exists polls_society_idx on public.polls (society_id, created_at desc);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null default public.active_society() references public.societies(id),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 200),
  sort_order integer not null default 0
);
create index if not exists poll_options_poll_idx on public.poll_options (poll_id, sort_order);

create table if not exists public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null default public.active_society() references public.societies(id),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  flat_id text not null,
  voted_at timestamptz not null default now(),
  unique (poll_id, flat_id),
  foreign key (society_id, flat_id) references public.flats (society_id, id) on delete cascade
);
create index if not exists poll_votes_option_idx on public.poll_votes (option_id);

-- Rules that must hold whoever writes: a poll goes draft -> open -> closed and never back; it needs at least 2 choices to open; the question is fixed once it is open;
-- choices cannot change once a vote exists (so a vote never points at a different choice). Deleting is allowed so that a restore from a backup can
-- clear and refill the tables (the screens only offer Delete on a poll that is not open). Reads other tables with new.society_id, never the login's.
create or replace function public.polls_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if tg_op = 'DELETE' then return old; end if;
  if old.status = 'closed' then raise exception 'A closed poll cannot be changed.'; end if;
  if new.status = 'draft' and old.status <> 'draft' then raise exception 'A poll cannot go back to draft.'; end if;
  if old.status <> 'draft' and (new.title is distinct from old.title or new.description is distinct from old.description) then
    raise exception 'The question cannot be changed once the poll is open.';
  end if;
  if old.status = 'draft' and new.status = 'open' then
    select count(*) into n from public.poll_options o where o.poll_id = new.id and o.society_id = new.society_id;
    if n < 2 then raise exception 'A poll needs at least 2 choices before it opens.'; end if;
    new.opened_at := now();
  end if;
  if new.status = 'closed' and old.status <> 'closed' then new.closed_at := now(); end if;
  return new;
end $$;
drop trigger if exists polls_guard_trg on public.polls;
create trigger polls_guard_trg before update or delete on public.polls for each row execute function public.polls_guard();

create or replace function public.poll_options_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; sid uuid; n int;
begin
  pid := case when tg_op = 'DELETE' then old.poll_id else new.poll_id end;
  sid := case when tg_op = 'DELETE' then old.society_id else new.society_id end;
  if not exists (select 1 from public.polls p where p.id = pid and p.society_id = sid) then
    if tg_op = 'DELETE' then return old; end if;       -- the poll itself is being deleted
    raise exception 'Poll not found.';
  end if;
  if exists (select 1 from public.poll_votes v where v.poll_id = pid and v.society_id = sid) then raise exception 'Choices cannot be changed once votes have been cast.'; end if;
  if tg_op = 'INSERT' then
    select count(*) into n from public.poll_options o where o.poll_id = new.poll_id and o.society_id = sid;
    if n >= 8 then raise exception 'A poll can have at most 8 choices.'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists poll_options_guard_trg on public.poll_options;
create trigger poll_options_guard_trg before insert or update or delete on public.poll_options for each row execute function public.poll_options_guard();

-- RLS: the society wall on all three; committee = everything in its society; flat logins read open / closed polls and their choices, never the votes table.
do $$ declare t text; p record; begin
  foreach t in array array['polls', 'poll_options', 'poll_votes'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy society_wall on public.%I as restrictive for all to authenticated using (society_id = (select public.active_society())) with check (society_id = (select public.active_society()))', t);
    execute format('create policy committee_all on public.%I for all to authenticated using (public.is_committee()) with check (public.is_committee())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;
create policy flats_read_polls on public.polls for select to authenticated using (status in ('open', 'closed') and public.my_flat() is not null);
create policy flats_read_poll_options on public.poll_options for select to authenticated
  using (public.my_flat() is not null and exists (select 1 from public.polls p where p.id = poll_options.poll_id and p.status in ('open', 'closed')));

-- Vote (or change a vote) for the logged-in flat. Own society only, open polls only, one vote per flat.
create or replace function public.cast_poll_vote(p_poll uuid, p_option uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_flat text := public.my_flat(); v_soc uuid := (select public.active_society()); p public.polls%rowtype;
begin
  if v_flat is null then raise exception 'Only a flat login can vote.'; end if;
  select * into p from public.polls where id = p_poll and society_id = v_soc;
  if not found or p.status = 'draft' then raise exception 'Poll not found.'; end if;
  if p.status <> 'open' or (p.closes_on is not null and p.closes_on < (now() at time zone 'Asia/Kolkata')::date) then raise exception 'This poll is closed.'; end if;
  if not exists (select 1 from public.poll_options o where o.id = p_option and o.poll_id = p.id and o.society_id = v_soc) then raise exception 'That choice is not part of this poll.'; end if;
  insert into public.poll_votes (society_id, poll_id, option_id, flat_id) values (v_soc, p.id, p_option, v_flat)
  on conflict (poll_id, flat_id) do update set option_id = excluded.option_id, voted_at = now();
end $$;
revoke all on function public.cast_poll_vote(uuid, uuid) from public, anon;
grant execute on function public.cast_poll_vote(uuid, uuid) to authenticated;

-- Counts for one poll: the committee any time; flat logins only once it is closed (by the committee or by its last day). Always your own flat's choice.
create or replace function public.poll_tally(p_poll uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_soc uuid := (select public.active_society()); p public.polls%rowtype; v_closed boolean; v_show boolean; v_my uuid;
begin
  select * into p from public.polls where id = p_poll and society_id = v_soc;
  if not found then return null; end if;
  if p.status = 'draft' and not public.is_committee() then return null; end if;
  if not public.is_committee() and public.my_flat() is null then return null; end if;
  v_closed := p.status = 'closed' or (p.closes_on is not null and p.closes_on < (now() at time zone 'Asia/Kolkata')::date);
  v_show := public.is_committee() or v_closed;
  select v.option_id into v_my from public.poll_votes v where v.poll_id = p.id and v.flat_id = public.my_flat() and v.society_id = v_soc;
  return jsonb_build_object(
    'closed', v_closed, 'my_option', v_my,
    'flats_total', (select count(*) from public.flats f where f.society_id = v_soc),
    'voted', case when v_show then (select count(*) from public.poll_votes v where v.poll_id = p.id and v.society_id = v_soc) end,
    'counts', case when v_show then (select coalesce(jsonb_object_agg(o.id::text, (select count(*) from public.poll_votes v where v.option_id = o.id and v.society_id = v_soc)), '{}'::jsonb)
                                     from public.poll_options o where o.poll_id = p.id and o.society_id = v_soc) end);
end $$;
revoke all on function public.poll_tally(uuid) from public, anon;
grant execute on function public.poll_tally(uuid) to authenticated;

-- Check: every row should be true
select 'three tables with RLS on' as item, (select count(*) = 3 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('polls', 'poll_options', 'poll_votes') and c.relrowsecurity)::text as value
union all select 'society wall is restrictive on all three', (select count(*) = 3 from pg_policies where schemaname = 'public' and tablename in ('polls', 'poll_options', 'poll_votes') and policyname = 'society_wall' and permissive = 'RESTRICTIVE')::text
union all select 'flat logins have NO rule on poll_votes', (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename = 'poll_votes' and policyname not in ('society_wall', 'committee_all'))::text
union all select 'anon cannot read any', (not has_table_privilege('anon', 'public.polls', 'select') and not has_table_privilege('anon', 'public.poll_options', 'select') and not has_table_privilege('anon', 'public.poll_votes', 'select'))::text
union all select 'anon cannot vote', (not has_function_privilege('anon', 'public.cast_poll_vote(uuid, uuid)', 'execute') and not has_function_privilege('anon', 'public.poll_tally(uuid)', 'execute'))::text
union all select 'society default is active_society()', (select bool_and(pg_get_expr(d.adbin, d.adrelid) like '%active_society%') from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
   where a.attname = 'society_id' and d.adrelid in ('public.polls'::regclass, 'public.poll_options'::regclass, 'public.poll_votes'::regclass))::text;
