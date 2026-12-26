-- MT_24_TEST.sql (26 Dec 2026) - tries MT_24 on the TEST project only ("aanganone"). It changes nothing for good: it ends with a deliberate error so
-- everything is rolled back (the red error is expected; read the lines after "RESULT:"). NEVER run it on live. Needs MT_23 and MT_24 run.
do $$
declare
  res text := ''; ok boolean := true;
  s_id constant uuid := 'c7c7c7c7-0000-4000-8000-000000000024';
  t text;
begin
  if not exists (select 1 from pg_constraint where conname = 'society_profile_ui_style_check' and pg_get_constraintdef(oid) like '%glass%') then raise exception 'MT_24 has not been run here yet.'; end if;
  insert into public.societies (id, slug, name, status) values (s_id, 'zz-glass', 'ZZ Glass', 'active');
  insert into public.society_profile (society_id, id, name, full_name) values (s_id, 1, 'ZZ Glass', 'ZZ GLASS HOUSING SOCIETY');
  foreach t in array array['classic', 'soft', 'glass'] loop
    update public.society_profile set ui_style = t where society_id = s_id and id = 1;
    if (select ui_style from public.society_profile where society_id = s_id and id = 1) is distinct from t then ok := false; res := res || E'\n1 ' || t || ': NOT saved  <-- WRONG'; end if;
  end loop;
  res := res || E'\n1 all three styles can be saved (want no WRONG line above)';
  begin
    update public.society_profile set ui_style = 'neon' where society_id = s_id and id = 1;
    res := res || E'\n2 an unknown style: ACCEPTED (want refused)  <-- WRONG'; ok := false;
  exception when check_violation then res := res || E'\n2 an unknown style: refused (want refused)'; end;
  res := res || E'\n3 overall: ' || case when ok then 'PASS' else 'FAIL' end;
  raise exception E'RESULT (this error is expected, nothing was changed):%', res;
end $$;
