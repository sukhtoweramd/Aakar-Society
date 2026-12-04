-- Late fee (4 Dec 2026): the committee chooses interest % per month, a fixed fee, or both. The app only PROPOSES; a committee login approves or waives.
-- Run once by hand in the Supabase SQL Editor (after a backup; try the test project first). Safe to run again. Changes no existing row.
-- No new table: 4 settings columns on billing_settings (default OFF, so nothing changes until the committee switches it on) and
-- 4 columns on bills that record which bill a late fee belongs to. An approved late fee is an ordinary one-off bill ("other"),
-- so numbering, ledger, receipts and statements work as they do now. Backups and restore pick the new columns up by themselves
-- (restore copies the columns a backup file holds), so BACKUP_TABLES and the restore function do not change.
-- Undo: LATE_FEE_UNDO.sql

alter table public.billing_settings add column if not exists late_fee_mode text not null default 'off';
alter table public.billing_settings add column if not exists late_fee_percent numeric(5,2) not null default 0;
alter table public.billing_settings add column if not exists late_fee_fixed numeric(10,2) not null default 0;
alter table public.billing_settings add column if not exists late_fee_grace_days integer not null default 0;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'billing_settings_late_fee_check') then
    alter table public.billing_settings add constraint billing_settings_late_fee_check check (
      late_fee_mode in ('off', 'percent', 'fixed', 'both') and late_fee_percent between 0 and 10
      and late_fee_fixed >= 0 and late_fee_grace_days between 0 and 365);
  end if;
end $$;

alter table public.bills add column if not exists late_fee_for uuid references public.bills(id) on delete set null;   -- set on a late-fee bill: the maintenance bill it is for
alter table public.bills add column if not exists late_fee_months integer;                                          -- months overdue counted when it was approved
alter table public.bills add column if not exists late_fee_waived numeric(10,2) not null default 0;                -- set on the maintenance bill: total late fee the committee waived
alter table public.bills add column if not exists late_fee_waive_note text;                                         -- the reason(s), kept as text

-- One active late-fee bill per source bill and month count: two committee members cannot post the same proposal twice.
create unique index if not exists bills_one_late_fee_per_month
  on public.bills (late_fee_for, late_fee_months) where late_fee_for is not null and status = 'active';

-- Check: every row should be true
select 'billing_settings columns' as item, (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'billing_settings' and column_name like 'late_fee_%')::text as value
union all select 'bills columns', (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'bills' and column_name like 'late_fee_%')::text
union all select 'one-per-month rule', (select count(*) = 1 from pg_indexes where schemaname = 'public' and indexname = 'bills_one_late_fee_per_month')::text
union all select 'late fee is OFF for every society', (select coalesce(bool_and(late_fee_mode = 'off'), true) from public.billing_settings)::text;
