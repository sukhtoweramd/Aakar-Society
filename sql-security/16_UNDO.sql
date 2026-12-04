-- Undo 16_RESTORE_polls.sql: takes the three poll tables out of the restore list again (reads the live function; changes nothing else).
do $$
declare sig regprocedure := to_regprocedure('public.restore_society_backup(jsonb, uuid)'); def text;
begin
  if sig is null then raise exception 'restore_society_backup(jsonb, uuid) not found.'; end if;
  def := pg_get_functiondef(sig);
  if def not like '%''poll_votes''%' then raise notice 'The restore does not include the poll tables; nothing changed.'; return; end if;
  def := replace(def, '''flat_tenant_logins'',''polls'',''poll_options'',''poll_votes'']', '''flat_tenant_logins'']');
  if def like '%''poll_votes''%' then raise exception 'Could not take the poll tables out cleanly; nothing was changed.'; end if;
  execute def;
end $$;
select 'undone' as result;
