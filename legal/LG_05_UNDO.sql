-- LG_05_UNDO.sql (29 Nov 2026) - puts accept_legal_document() and my_legal_status() back as LG_01 made them (only the society_admin ROLE can accept
-- documents for society_admin). Acceptance records are not touched. Safe to run again.
-- NOTE: with the onboarding agreement published, a committee-role owner (Aakar's) can no longer accept it after this undo. If the app is already deployed,
-- first retire the onboarding agreement in the registry (see legal/README.md, PR 4) or the server keeps refusing new logins and GO LIVE.
do $$
declare r record;
begin
  if to_regclass('public.zz_lg05_function_backup') is null then raise exception 'Nothing to undo: zz_lg05_function_backup does not exist (LG_05 was not run).'; end if;
  for r in select fn, def from public.zz_lg05_function_backup order by fn loop
    execute r.def;
  end loop;
end $$;
select 'both functions back to LG_01 text (expect NO / NO)' as what,
       case when pg_get_functiondef('public.accept_legal_document(text, integer)'::regprocedure) ~* 'is_main_admin' then 'yes' else 'NO' end || ' / ' ||
       case when pg_get_functiondef('public.my_legal_status()'::regprocedure) ~* 'is_main_admin' then 'yes' else 'NO' end as value;
