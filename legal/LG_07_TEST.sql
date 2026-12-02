-- LG_07_TEST.sql (2 Dec 2026) - tries LG_07 on the TEST project only ("aanganone"). NEVER on live. Needs LG_06 and LG_07 run.
-- Acts as the society owner on one existing adult family member (not the head, age known): records a paper form, tries the same sheet again (refused),
-- the same reference written with other capitals / spaces (refused), and a new sheet (accepted). Ends with a deliberate error so EVERYTHING is rolled back:
-- the red error is expected, read the lines after "RESULT:". Safe to run any number of times.
create or replace function pg_temp.run_as(r text, claims text, q text) returns text language plpgsql as $f$
declare out text;
begin
  execute 'set local role ' || r;
  perform set_config('request.jwt.claims', coalesce(claims, '{}'), true);
  perform set_config('request.jwt.claim.sub', coalesce((claims::jsonb ->> 'sub'), ''), true);
  begin execute q into out; exception when others then out := 'ERROR: ' || sqlerrm; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return out;
end $f$;

do $$
declare
  ouid uuid; soc uuid; mid uuid; oclaims text; o text; res text := ''; ok boolean := true;
  call1 text;
begin
  if pg_get_functiondef('public.record_paper_consent(uuid, text[], text, date, text)'::regprocedure) !~ 'was already recorded for this person' then
    raise exception 'Run LG_07_PAPER_DUPLICATE.sql first.';
  end if;
  select u.id, m.society_id into ouid, soc from auth.users u join public.society_memberships m on m.user_id = u.id
   where m.role in ('society_admin', 'committee') and u.raw_app_meta_data ->> 'role' = 'committee' order by (m.role = 'society_admin') desc, u.created_at, u.id limit 1;
  if ouid is null then raise exception 'No society owner login found.'; end if;
  select x.id into mid from public.members x where x.society_id = soc and not coalesce(x.is_head, false) and public.consent_is_minor(x.dob, x.age) is false
   order by x.created_at limit 1;
  if mid is null then raise exception 'Add an adult family member (with a date of birth or age, not the head) in the owner''s society first.'; end if;
  oclaims := jsonb_build_object('sub', ouid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'committee'))::text;

  call1 := 'select public.record_paper_consent(''' || mid || ''', array[''name''], ''%REF%'', current_date, ''en'')::text';
  o := pg_temp.run_as('authenticated', oclaims, replace(call1, '%REF%', 'T7-TEST-1'));
  res := res || E'\n first recording: ' || coalesce(o, 'null'); ok := ok and o like '%"ok": true%';
  o := pg_temp.run_as('authenticated', oclaims, replace(call1, '%REF%', 'T7-TEST-1'));
  res := res || E'\n same sheet again (expect ERROR ... already recorded): ' || coalesce(o, 'null'); ok := ok and o like 'ERROR: This sheet%already recorded%';
  o := pg_temp.run_as('authenticated', oclaims, replace(call1, '%REF%', ' t7-test-1 '));
  res := res || E'\n same reference, other capitals and spaces (expect ERROR): ' || coalesce(o, 'null'); ok := ok and o like 'ERROR: This sheet%already recorded%';
  o := pg_temp.run_as('authenticated', oclaims, replace(call1, '%REF%', 'T7-TEST-2'));
  res := res || E'\n a new sheet (expect ok): ' || coalesce(o, 'null'); ok := ok and o like '%"ok": true%';

  raise exception E'RESULT: %\n(red error on purpose: everything above was rolled back)%', case when ok then 'PASS' else 'FAIL' end, res;
end $$;
