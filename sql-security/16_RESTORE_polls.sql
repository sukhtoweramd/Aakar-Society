-- 16 · Restore also brings back polls, their choices and the votes (polls, poll_options, poll_votes)   (4 Dec 2026)
-- Run AFTER POLLS.sql, and in the same sitting as the app that puts the three tables into BACKUP_TABLES (lib/backup.ts).
-- The live restore function was rewritten for societies (MT_09 / MT_17), so this script does NOT replace it with an older copy:
-- it reads the function as it is now, adds the three names at the end of its list (after the flats, which the votes point to) and stops
-- without changing anything if the list is not in the form it expects. Safe to run again. Changes no data. Undo: 16_UNDO.sql.

do $$
declare
  -- the list the restore must end up with (kept here in full so a check can compare it with lib/backup.ts)
  ins text[] := array['society_profile','towers','flats','billing_settings','signatories','events','notices','maintenance','businesses',
                      'members','emergency_contacts','vehicles','flat_docs','bills','payments','letters','payment_reports','committee_areas','amc_contracts','amc_visits','meetings','meeting_actions',
                      'event_team','event_money','event_registrations','help_guide',
                      'complaints','nominees','nomination_status','booking_areas','bookings','letter_templates','letter_requests',
                      'event_checkins','society_contacts','flat_tenant_logins','polls','poll_options','poll_votes'];
  sig regprocedure := to_regprocedure('public.restore_society_backup(jsonb, uuid)');
  def text;
begin
  if sig is null then raise exception 'restore_society_backup(jsonb, uuid) not found: run the multi-tenant scripts first.'; end if;
  if to_regclass('public.poll_votes') is null then raise exception 'Run POLLS.sql first.'; end if;
  def := pg_get_functiondef(sig);
  if def like '%''poll_votes''%' then raise notice 'Already includes the poll tables; nothing changed.'; return; end if;
  if position('''flat_tenant_logins'']' in def) = 0 then
    raise exception 'The restore list does not end with flat_tenant_logins as expected. Nothing was changed; ask for a new version of this script.';
  end if;
  def := replace(def, '''flat_tenant_logins'']', '''flat_tenant_logins'',''polls'',''poll_options'',''poll_votes'']');
  execute def;
  raise notice 'Done: the restore now includes polls, poll_options and poll_votes.';
end $$;

-- Check: every row should be true
select t as item, (pg_get_functiondef('public.restore_society_backup(jsonb, uuid)'::regprocedure) like '%''' || t || '''%')::text as value
from unnest(array['polls', 'poll_options', 'poll_votes', 'flats', 'flat_tenant_logins']) t
union all
select 'only the server can run it', (not has_function_privilege('authenticated', 'public.restore_society_backup(jsonb, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.restore_society_backup(jsonb, uuid)', 'execute'))::text;
