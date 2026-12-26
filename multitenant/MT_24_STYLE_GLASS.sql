-- MT_24 (26 Dec 2026) - lets society_profile.ui_style also hold 'glass' (a third screen style, next to classic / soft). Run by hand in the Supabase SQL Editor,
-- AFTER MT_23. Try it on the test project ("aanganone") first. Safe to run again. Undo: MT_24_UNDO.sql.
-- This only widens the allowed list. The app does NOT offer Glass yet (lib/styles.ts has classic and soft): nothing changes on any screen until a later
-- app change adds the Glass look, and that change needs the owner's approval of a mockup first. A society never ends up on 'glass' by itself.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'ui_style') then
    raise exception 'Run MT_23_STYLE.sql first.';
  end if;
  if exists (select 1 from pg_constraint where conname = 'society_profile_ui_style_check' and conrelid = 'public.society_profile'::regclass) then
    alter table public.society_profile drop constraint society_profile_ui_style_check;
  end if;
  alter table public.society_profile add constraint society_profile_ui_style_check
    check (ui_style is null or ui_style in ('classic', 'soft', 'glass'));
end $$;

-- Check: the rule exists and lists the three styles; no society has changed style.
select 'ui_style rule exists (expect true)' as what, (exists (select 1 from pg_constraint where conname = 'society_profile_ui_style_check'))::text as value
union all select 'rule allows glass (expect true)', (select (pg_get_constraintdef(oid) like '%glass%')::text from pg_constraint where conname = 'society_profile_ui_style_check' and conrelid = 'public.society_profile'::regclass)
union all select 'societies with a style set', (select count(*) from public.society_profile where ui_style is not null)::text;
