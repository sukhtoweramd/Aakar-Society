-- MT_21_UNDO.sql (28 Nov 2026) - removes the colour theme column. Every society goes back to Navy & Gold (the app already does that when the column is missing).
-- WARNING: dropping the column deletes each society's chosen theme (they can pick it again). Safe to run again.
alter table public.society_profile drop constraint if exists society_profile_theme_check;
alter table public.society_profile drop column if exists theme;

select 'theme column gone (expect false)' as what, (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'theme'))::text as value;
