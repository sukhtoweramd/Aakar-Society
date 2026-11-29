-- MT_21 (28 Nov 2026) - a colour theme for every society. Run by hand in the Supabase SQL Editor, AFTER MT_19 (society_profile must exist with its society_id key).
-- Try it on the test project ("aanganone") first, live after a fresh backup. Safe to run again. Undo: MT_21_UNDO.sql.
--   society_profile.theme - the id of the colour theme the society owner picked in ADMIN -> FLAT SETUP -> COLOUR THEME. Empty (null) = Navy & Gold, the colours
--   the app has always had. The five ids are the ones in lib/themes.ts (tests/themes.test.ts checks this file against them). Who may change it is already
--   decided by the table rules of society_profile (the society owner, is_main_admin()): nothing new to grant. Backup / restore carry the column by themselves
--   (they copy whole rows; a backup taken before this script has no theme and simply restores as null = Navy & Gold).
-- Screens only: printed papers (bills, receipts, letters, directories, stamp, PDFs) never read the theme.
-- Not exposed to the login page: before login the app shows the theme this phone saw last time (or Navy & Gold). society_public() is NOT changed.

alter table public.society_profile add column if not exists theme text;

do $$ begin
  if exists (select 1 from pg_constraint where conname = 'society_profile_theme_check' and conrelid = 'public.society_profile'::regclass) then
    alter table public.society_profile drop constraint society_profile_theme_check;
  end if;
  alter table public.society_profile add constraint society_profile_theme_check
    check (theme is null or theme in ('navy-gold', 'forest-green', 'royal-purple', 'teal', 'maroon'));
end $$;

-- Check: the column and its rule exist; every society still has a valid (or empty) theme.
select 'theme column exists (expect true)' as what, (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'theme'))::text as value
union all select 'theme rule exists (expect true)', (exists (select 1 from pg_constraint where conname = 'society_profile_theme_check'))::text
union all select 'societies with a theme set', (select count(*) from public.society_profile where theme is not null)::text;
