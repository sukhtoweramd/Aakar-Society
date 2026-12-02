-- LG_07_UNDO.sql (2 Dec 2026) - puts record_paper_consent back as LG_06 made it (the same sheet can then be recorded twice again). Safe to run again.
-- Records made while LG_07 was in place stay as they are.
do $$
declare d text;
begin
  select b.def into d from public.zz_lg07_function_backup b where b.fn = 'public.record_paper_consent(uuid, text[], text, date, text)';
  if d is null then
    raise exception 'The saved original (zz_lg07_function_backup) is missing; nothing was changed. If LG_07 was never run there is nothing to undo.';
  end if;
  execute d;
end $$;
revoke all on function public.record_paper_consent(uuid, text[], text, date, text) from public, anon;
grant execute on function public.record_paper_consent(uuid, text[], text, date, text) to authenticated;
drop table if exists public.zz_lg07_function_backup;

select case when pg_get_functiondef('public.record_paper_consent(uuid, text[], text, date, text)'::regprocedure) ~ 'was already recorded for this person' then 'STILL THE NEW TEXT' else 'original text back' end as result;
