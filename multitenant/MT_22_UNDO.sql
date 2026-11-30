-- Undo of MT_22_CLEAR_ALL_TEST.sql: clear_test_documents(..., uuid) exactly as it was before MT_22 (from zz_mt22_function_backup).
-- Stops with a message if the copy is missing; changes nothing then.
do $$
declare d text;
begin
  if to_regclass('public.zz_mt22_function_backup') is null then raise exception 'zz_mt22_function_backup is missing: MT_22 was not run here, or the copy was removed.'; end if;
  select def into d from public.zz_mt22_function_backup where fn = 'clear_test_documents';
  if d is null then raise exception 'No saved copy of clear_test_documents. Nothing was changed.'; end if;
  drop function if exists public.clear_test_documents(integer, integer, integer, integer, uuid);
  execute d;
  revoke all on function public.clear_test_documents(integer, integer, integer, integer, uuid) from public, anon, authenticated;
  grant execute on function public.clear_test_documents(integer, integer, integer, integer, uuid) to service_role;
end $$;

-- The saved copy stays (harmless); drop it by hand with "drop table public.zz_mt22_function_backup;" once you are sure.
select 'clear_test_documents back as before MT_22 (expect true if it was the narrow form)' as what,
  (pg_get_functiondef('public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure) not like '%amc_contracts%')::text as value;
