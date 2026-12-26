-- MT_23_TEST.sql (26 Dec 2026) - tries MT_23 on the TEST project only ("aanganone"). It changes nothing for good: it ends with a deliberate error so
-- everything is rolled back (the red error is expected; read the lines after "RESULT:"). NEVER run it on live. Needs MT_23 run.
do $$
declare
  res text := ''; ok boolean := true;
  s_id constant uuid := 'c7c7c7c7-0000-4000-8000-000000000023';
  t text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'society_profile' and column_name = 'ui_style') then raise exception 'MT_23 has not been run here yet.'; end if;
  insert into public.societies (id, slug, name, status) values (s_id, 'zz-style', 'ZZ Style', 'active');
  insert into public.society_profile (society_id, id, name, full_name) values (s_id, 1, 'ZZ Style', 'ZZ STYLE HOUSING SOCIETY');
  res := res || E'\n1 a new society has no style (= classic): ' || coalesce((select ui_style from public.society_profile where society_id = s_id and id = 1), 'null') || ' (want null)';
  if (select ui_style from public.society_profile where society_id = s_id and id = 1) is not null then ok := false; end if;
  foreach t in array array['classic', 'soft'] loop
    update public.society_profile set ui_style = t where society_id = s_id and id = 1;
    if (select ui_style from public.society_profile where society_id = s_id and id = 1) is distinct from t then ok := false; res := res || E'\n2 ' || t || ': NOT saved  <-- WRONG'; end if;
  end loop;
  res := res || E'\n2 both styles can be saved (want no WRONG line above)';
  begin
    update public.society_profile set ui_style = 'neon' where society_id = s_id and id = 1;
    res := res || E'\n3 an unknown style: ACCEPTED (want refused)  <-- WRONG'; ok := false;
  exception when check_violation then res := res || E'\n3 an unknown style: refused (want refused)'; end;
  update public.society_profile set ui_style = null where society_id = s_id and id = 1;
  res := res || E'\n4 style can be cleared back to null: ' || (select (ui_style is null)::text from public.society_profile where society_id = s_id and id = 1) || ' (want true)';
  if (select ui_style from public.society_profile where society_id = s_id and id = 1) is not null then ok := false; end if;
  res := res || E'\n5 overall: ' || case when ok then 'PASS' else 'FAIL' end;
  raise exception E'RESULT (this error is expected, nothing was changed):%', res;
end $$;
