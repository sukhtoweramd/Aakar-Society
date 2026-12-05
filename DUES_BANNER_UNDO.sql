-- Undo DUES_BANNER.sql. Removes the banner function, both guards and the columns (ticks, disputes, the setting are lost; take a backup first if you want to keep them).
drop function if exists public.dues_banner();
drop trigger if exists flats_dues_banner_guard on public.flats;
drop trigger if exists billing_settings_dues_banner_guard on public.billing_settings;
drop function if exists public.flats_dues_banner_guard();
drop function if exists public.billing_settings_dues_banner_guard();
alter table public.billing_settings drop constraint if exists billing_settings_dues_banner_days_check;
alter table public.billing_settings drop column if exists dues_banner_on, drop column if exists dues_banner_days;
alter table public.flats drop column if exists dues_banner_ok, drop column if exists dues_banner_ok_by, drop column if exists dues_banner_ok_at,
  drop column if exists dues_disputed, drop column if exists dues_dispute_note, drop column if exists dues_dispute_at;
select 'undone' as result;
