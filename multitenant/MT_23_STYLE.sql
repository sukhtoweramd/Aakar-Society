-- MT_23 (26 Dec 2026) - a screen style (Classic / Soft) for every society. Run by hand in the Supabase SQL Editor, AFTER MT_21 (same table).
-- Try it on the test project ("aanganone") first, live after a fresh backup and only when the owner approves. Safe to run again. Undo: MT_23_UNDO.sql.
--   society_profile.ui_style - the id of the style the society owner picked in ADMIN -> FLAT SETUP -> STYLE. Empty (null) = classic, the look the app
--   has always had. The ids are the ones in lib/styles.ts (tests/styles.test.ts checks this file against them). Who may change it is already decided
--   by the table rules of society_profile (the society owner, is_main_admin()): nothing new to grant. Backup / restore carry the column by themselves
--   (a backup taken before this script has no ui_style and simply restores as null = classic).
-- Screens only: printed papers never read the style. The login page is not changed (society_public() is NOT changed).

alter table public.society_profile add column if not exists ui_style text;

do $$ begin
  if exists (select 1 from pg_constraint where conname = 'society_profile_ui_style_check' and conrelid = 'public.society_profile'::regclass) then
    alter table public.society_profile drop constraint society_profile_ui_style_check;
  end if;
  alter table public.society_profile add constraint society_profile_ui_style_check
    check (ui_style is null or ui_style in ('classic', 'soft'));
end $$;

-- Check: the column and its rule exist; every society still has a valid (or empty) style.
select 'ui_style column exists (expect true)' as what, (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'ui_style'))::text as value
union all select 'ui_style rule exists (expect true)', (exists (select 1 from pg_constraint where conname = 'society_profile_ui_style_check'))::text
union all select 'societies with a style set', (select count(*) from public.society_profile where ui_style is not null)::text;
