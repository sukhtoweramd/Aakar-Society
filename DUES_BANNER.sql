-- Dues banner (5 Dec 2026): a strip of flats whose MAINTENANCE is overdue by more than N days, shown to flat logins and the committee
-- on the home screen and in the login banner. Decided by Bhupesh, 5 Dec 2026:
--   * the committee (Chairman / Secretary / society owner) TICKS each flat before it shows; a flat that later crosses the limit stays hidden until ticked;
--   * N days (and the on / off switch) are a setting; the banner is OFF until switched on (default 90 days);
--   * a flat marked "dues in dispute" never shows; marking a dispute also removes its tick, so ending the dispute does not bring it back by itself;
--   * the full list is seen by every flat login and the committee; a TENANT login sees only its own flat's line (so it can tell the owner);
--   * only the owner's MAINTENANCE bills count (not other bills, late-fee bills, tenant booking invoices); days = today (India) minus the due date of the oldest unpaid one.
-- Run once by hand in the Supabase SQL Editor (after a backup; try the test project first). Safe to run again. Undo: DUES_BANNER_UNDO.sql.
-- Needs: BILLING.sql, BOOKING_CHARGES.sql (tenant_bill), the multi-tenant scripts incl. MT_17 (active_society), LG_04 (legal_ok) and MT_11 (can_assign_areas).
-- No new table: the ticks and disputes are columns of flats, the setting is two columns of billing_settings, so BACKUP_TABLES / restore need no change
-- (a restore copies the columns a backup file holds; a backup made before this script restores fine).

do $$ begin
  if to_regprocedure('public.legal_ok()') is null then raise exception 'Run legal/LG_04_ACCEPTANCE_GATE.sql first (legal_ok is missing).'; end if;
  if to_regprocedure('public.can_assign_areas()') is null then raise exception 'can_assign_areas() is missing: run the multi-tenant scripts first.'; end if;
  if to_regprocedure('public.active_society()') is null then raise exception 'active_society() is missing: run the multi-tenant scripts first.'; end if;
end $$;

-- 1. Columns ------------------------------------------------------------------------------------------------------------------------------------
alter table public.flats add column if not exists dues_banner_ok boolean not null default false;     -- ticked by the committee: may be shown
alter table public.flats add column if not exists dues_banner_ok_by text;                            -- who ticked (set by the database)
alter table public.flats add column if not exists dues_banner_ok_at timestamptz;
alter table public.flats add column if not exists dues_disputed boolean not null default false;      -- dues in dispute: never shown
alter table public.flats add column if not exists dues_dispute_note text;
alter table public.flats add column if not exists dues_dispute_at timestamptz;
alter table public.billing_settings add column if not exists dues_banner_on boolean not null default false;
alter table public.billing_settings add column if not exists dues_banner_days integer not null default 90;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'billing_settings_dues_banner_days_check') then
    alter table public.billing_settings add constraint billing_settings_dues_banner_days_check check (dues_banner_days between 1 and 3650);
  end if;
end $$;
-- A flat login can change none of these: flats_resident_guard (sql-security/05) allows only its own allow-list, so every new flats column is committee-only.

-- 2. Who may tick / change the setting; the dispute rule ------------------------------------------------------------------------------------------
-- Ticking and the on / off + days setting: Chairman, Secretary or the society owner (can_assign_areas). Marking / ending a dispute: any committee login.
-- Calls with no login (the SQL Editor, the server key during a restore) are not blocked.
create or replace function public.flats_dues_banner_guard() returns trigger language plpgsql as $$
declare sent_ok boolean := new.dues_banner_ok;
begin
  if sent_ok is distinct from old.dues_banner_ok and auth.uid() is not null and not public.can_assign_areas() then
    raise exception 'Only the Chairman, a Secretary or the society owner can tick a flat for the dues banner.';
  end if;
  if new.dues_disputed and not old.dues_disputed then
    new.dues_banner_ok := false;                       -- a dispute removes the tick; ending it does not bring the flat back by itself
    new.dues_dispute_at := now();
  elsif not new.dues_disputed and old.dues_disputed then
    new.dues_dispute_at := null; new.dues_dispute_note := null;
  end if;
  if new.dues_banner_ok and new.dues_disputed then raise exception 'This flat''s dues are in dispute: it cannot be shown on the dues banner.'; end if;
  if new.dues_banner_ok is distinct from old.dues_banner_ok then
    if new.dues_banner_ok then new.dues_banner_ok_by := coalesce(nullif(auth.jwt() ->> 'email', ''), 'system'); new.dues_banner_ok_at := now();
    else new.dues_banner_ok_by := null; new.dues_banner_ok_at := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists flats_dues_banner_guard on public.flats;
create trigger flats_dues_banner_guard before update on public.flats for each row execute function public.flats_dues_banner_guard();

create or replace function public.billing_settings_dues_banner_guard() returns trigger language plpgsql as $$
begin
  if (new.dues_banner_on is distinct from old.dues_banner_on or new.dues_banner_days is distinct from old.dues_banner_days)
     and auth.uid() is not null and not public.can_assign_areas() then
    raise exception 'Only the Chairman, a Secretary or the society owner can change the dues banner setting.';
  end if;
  return new;
end $$;
drop trigger if exists billing_settings_dues_banner_guard on public.billing_settings;
create trigger billing_settings_dues_banner_guard before update on public.billing_settings for each row execute function public.billing_settings_dues_banner_guard();

-- 3. What members see ---------------------------------------------------------------------------------------------------------------------------
-- Logins cannot read other flats' bills, so this function (SECURITY DEFINER) hands over ONLY: flat id, owner name, amount, oldest due date, days overdue,
-- for flats that are ticked, not in dispute and over the limit, in the login's own society. Nothing for a login with no society, no role, an anonymous
-- caller, a login that has not accepted the legal documents (legal_ok), or while the banner is off.
-- Committee and flat logins get the whole list; a tenant login gets only its own flat's line.
create or replace function public.dues_banner()
returns table (flat_id text, owner_name text, due numeric, oldest_due date, days_overdue integer)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  sid uuid := (select public.active_society());
  is_c boolean := public.is_committee();
  myflat text; tflat text; lim integer; on_ boolean;
  t_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if sid is null or auth.uid() is null then return; end if;
  if not public.legal_ok() then return; end if;
  myflat := public.my_flat(); tflat := public.my_tenant_flat();
  if not is_c and myflat is null and tflat is null then return; end if;
  select bs.dues_banner_on, bs.dues_banner_days into on_, lim from public.billing_settings bs where bs.society_id = sid and bs.id = 1;
  if not found or not coalesce(on_, false) then return; end if;
  return query
    with open_bills as (
      select b.flat_id, coalesce(b.due_date, b.bill_date) as d,
             b.amount - coalesce((select sum(p.amount) from public.payments p where p.society_id = b.society_id and p.bill_id = b.id and p.status = 'active'), 0) as bal
        from public.bills b
       where b.society_id = sid and b.status = 'active' and b.kind = 'maintenance' and not b.tenant_bill),
    per_flat as (
      select o.flat_id, sum(o.bal) as due, min(o.d) as oldest from open_bills o where o.bal > 0 group by o.flat_id)
    select f.id, f.owner_name, round(pf.due, 2), pf.oldest, (t_today - pf.oldest)::integer
      from per_flat pf
      join public.flats f on f.society_id = sid and f.id = pf.flat_id
     where f.dues_banner_ok and not f.dues_disputed and (t_today - pf.oldest) > lim
       and (is_c or myflat is not null or f.id = tflat)
     order by pf.due desc, f.id;
end $$;
revoke all on function public.dues_banner() from public, anon;
grant execute on function public.dues_banner() to authenticated, service_role;

-- Check: every row should be true
select 'flats columns (6)' as item, (select count(*) = 6 from information_schema.columns where table_schema = 'public' and table_name = 'flats' and column_name in
  ('dues_banner_ok', 'dues_banner_ok_by', 'dues_banner_ok_at', 'dues_disputed', 'dues_dispute_note', 'dues_dispute_at'))::text as value
union all select 'billing_settings columns (2)', (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name = 'billing_settings' and column_name in ('dues_banner_on', 'dues_banner_days'))::text
union all select 'both guards exist', (select count(*) = 2 from pg_trigger where tgname in ('flats_dues_banner_guard', 'billing_settings_dues_banner_guard') and not tgisinternal)::text
union all select 'dues_banner(): logins can run it, anon cannot', (has_function_privilege('authenticated', 'public.dues_banner()', 'execute') and not has_function_privilege('anon', 'public.dues_banner()', 'execute'))::text
union all select 'banner is OFF for every society', (select coalesce(bool_and(not dues_banner_on), true) from public.billing_settings)::text
union all select 'no flat is ticked yet', (select not coalesce(bool_or(dues_banner_ok), false) from public.flats)::text;
