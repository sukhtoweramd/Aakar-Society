-- MT_22 (30 Nov 2026) - CLEAR TEST DOCUMENTS removes ALL test activity of ONE society (not only bills / receipts / letters).
-- Run by hand in the Supabase SQL Editor, AFTER MT_17. Needed on Aakar's live database; harmless on a database that already has it.
-- Safe to run again. Changes no table and no data. Undo: MT_22_UNDO.sql (puts the function back exactly as it was).
--
-- Why: Aakar's live clear_test_documents(integer,integer,integer,integer,uuid) is the narrow form (bills, receipts, letters only),
-- because sql-security/12 was never run there before MT_09. The ADMIN screen and the help guide promise that CLEAR ALL TEST DOCUMENTS
-- removes every test entry. Do NOT run sql-security/12 on a database that has MT_09: it would add a second, unscoped 4-argument function
-- ("delete ... where true") that would wipe every society. This script replaces the 5-argument function instead.
--
-- Removed, for ONE society (children first): "I have paid" reports, receipts, bills, letter requests, letters, event gate check-ins,
-- registrations, accounts and team, meeting action points, meetings, events, complaints, common plot bookings, notices and banners,
-- AMC visits and contracts, nominees and nomination status.
-- KEPT: flats, owners, family, vehicles, documents, logins, committee roles, areas, contacts, booking areas, letter templates, settings.
-- Counters of that society: bills / other bills / receipts / letters restart after the numbers given.
-- Still refused once THAT society is live (society_live row); only the server key can run it; a call without a society is refused.
-- Files in storage are deleted by the app after this function succeeds (lib/testClear.ts), not by the database.

-- 1. One-off copy of the function as it is now (only the first time, so the true original is kept) ---------------------------------------
create table if not exists public.zz_mt22_function_backup (
  fn       text primary key,
  def      text not null,
  saved_at timestamptz not null default now()
);
alter table public.zz_mt22_function_backup enable row level security;      -- no policy: only the SQL Editor / server key can read it
revoke all on public.zz_mt22_function_backup from anon, authenticated;
grant select, insert, update, delete on public.zz_mt22_function_backup to service_role;

do $$
declare d text;
begin
  if to_regprocedure('public.clear_test_documents(integer,integer,integer,integer,uuid)') is null then
    raise exception 'clear_test_documents(..., uuid) is missing: run MT_09 and MT_17 first. Nothing was changed.';
  end if;
  d := pg_get_functiondef('public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure);
  if d !~ 'amc_contracts' then   -- the narrow form: this is the original worth keeping
    insert into public.zz_mt22_function_backup (fn, def) values ('clear_test_documents', d)
    on conflict (fn) do update set def = excluded.def, saved_at = now();
  else
    insert into public.zz_mt22_function_backup (fn, def) values ('clear_test_documents', d)
    on conflict (fn) do nothing;   -- already full: keep any earlier saved original
  end if;
end $$;

-- 2. The full, society-scoped function ----------------------------------------------------------------------------------------------------
-- (drop first: create-or-replace refuses a changed argument name; the grants are set again just below)
drop function if exists public.clear_test_documents(integer, integer, integer, integer, uuid);
create function public.clear_test_documents(p_bill integer, p_other integer, p_rcpt integer, p_letter integer, p_society uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_society uuid := p_society;
  t text; n int; res jsonb := '{}'::jsonb;
  -- children before parents (several also cascade, but an explicit order keeps the counts right)
  tabs text[] := array['payment_reports', 'payments', 'bills', 'letter_requests', 'letters',
                       'event_checkins', 'event_registrations', 'event_money', 'event_team',
                       'meeting_actions', 'meetings', 'events',
                       'complaints', 'bookings', 'notices',
                       'amc_visits', 'amc_contracts',
                       'nominees', 'nomination_status'];
begin
  if v_society is null then raise exception 'Society missing: this call must say which society it is for.'; end if;
  if exists (select 1 from public.society_live where society_id = v_society) then
    raise exception 'The society is live. Test clearing is locked.';
  end if;
  foreach t in array tabs loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where society_id = %L', t, v_society);
      get diagnostics n = row_count;
      res := res || jsonb_build_object(t, n);
    end if;
  end loop;
  update public.billing_settings set bill_last_no = greatest(0, p_bill), other_last_no = greatest(0, p_other),
         rcpt_last_no = greatest(0, p_rcpt), updated_at = now() where society_id = v_society and id = 1;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'billing_settings' and column_name = 'letter_last_no') then
    execute 'update public.billing_settings set letter_last_no = greatest(0, $1) where society_id = $2 and id = 1' using p_letter, v_society;
  end if;
  -- old names, still read by the app's message
  return res || jsonb_build_object('bills', coalesce((res->>'bills')::int, 0), 'receipts', coalesce((res->>'payments')::int, 0),
                                   'letters', coalesce((res->>'letters')::int, 0));
end $$;
revoke all on function public.clear_test_documents(integer, integer, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.clear_test_documents(integer, integer, integer, integer, uuid) to service_role;

-- 3. Check ---------------------------------------------------------------------------------------------------------------------------------
select 'clears every test table (expect true)' as what,
  (pg_get_functiondef('public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure) like '%amc_contracts%')::text as value
union all select 'no "where true" in it, only the 5-argument form exists (expect true)',
  (pg_get_functiondef('public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure) !~ 'where true'
   and to_regprocedure('public.clear_test_documents(integer,integer,integer,integer)') is null)::text
union all select 'members / anon can run it (expect false)',
  (has_function_privilege('authenticated', 'public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure, 'execute')
   or has_function_privilege('anon', 'public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure, 'execute'))::text
union all select 'server key can run it (expect true)',
  has_function_privilege('service_role', 'public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure, 'execute')::text
union all select 'original saved for the undo (expect 1)', (select count(*)::text from public.zz_mt22_function_backup);
