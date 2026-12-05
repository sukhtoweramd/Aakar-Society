-- DUES_BANNER_TEST.sql (5 Dec 2026) - tries DUES_BANNER.sql on the TEST project only ("aanganone"). NEVER on live (it writes a test bill and ticks inside the test).
-- Needs DUES_BANNER.sql run, a committee login that is the society owner, and one flat of that society. Acts as the owner (and, if one exists, as a flat login of
-- ANOTHER flat) and checks: banner off = nothing; on but not ticked = nothing; ticked = the flat shows; a flat login sees it too; a dispute hides it and removes the tick;
-- ticking a disputed flat is refused. Ends with a deliberate error so EVERYTHING is rolled back: the red error is expected, read the lines after "RESULT:".
-- Not covered here (needs a tenant login in the test project): "a tenant sees only its own flat's line" - try it by hand in the app.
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
  ouid uuid; soc uuid; fid text; ruid uuid; rflat text; oclaims text; rclaims text; o text; res text := ''; ok boolean := true;
  cnt text := 'select count(*)::text from public.dues_banner()';
begin
  if to_regprocedure('public.dues_banner()') is null then raise exception 'Run DUES_BANNER.sql first.'; end if;
  select u.id, m.society_id into ouid, soc from auth.users u join public.society_memberships m on m.user_id = u.id
   where m.role in ('society_admin', 'committee') and u.raw_app_meta_data ->> 'role' = 'committee' order by (m.role = 'society_admin') desc, u.created_at, u.id limit 1;
  if ouid is null then raise exception 'No society owner login found.'; end if;
  select f.id into fid from public.flats f where f.society_id = soc order by f.id limit 1;
  if fid is null then raise exception 'The society has no flat.'; end if;
  oclaims := jsonb_build_object('sub', ouid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'committee'))::text;

  -- a flat login of another flat of the same society, if the project has one
  select u.id, u.raw_app_meta_data ->> 'flat_id' into ruid, rflat from auth.users u join public.society_memberships m on m.user_id = u.id
   where m.society_id = soc and u.raw_app_meta_data ->> 'role' = 'resident' and u.raw_app_meta_data ->> 'flat_id' is distinct from fid limit 1;
  if ruid is not null then
    rclaims := jsonb_build_object('sub', ruid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'resident', 'flat_id', rflat))::text;
  end if;

  -- a test bill, unpaid, due 200 days ago
  insert into public.bills (society_id, bill_no, flat_id, kind, bill_date, due_date, amount, status)
  values (soc, 'ZZ-DUESBANNER-TEST', fid, 'maintenance', current_date - 230, current_date - 200, 5000, 'active');

  update public.billing_settings set dues_banner_on = false, dues_banner_days = 90 where society_id = soc and id = 1;
  o := pg_temp.run_as('authenticated', oclaims, cnt); res := res || E'\n banner off (expect 0): ' || coalesce(o, 'null'); ok := ok and o = '0';

  update public.billing_settings set dues_banner_on = true where society_id = soc and id = 1;
  o := pg_temp.run_as('authenticated', oclaims, cnt); res := res || E'\n on, flat not ticked (expect 0 of our flat; others may be 0): ' || coalesce(o, 'null');
  o := pg_temp.run_as('authenticated', oclaims, 'select count(*)::text from public.dues_banner() where flat_id = ''' || fid || '''');
  res := res || E'\n   our test flat shown while unticked (expect 0): ' || coalesce(o, 'null'); ok := ok and o = '0';

  update public.flats set dues_banner_ok = true where society_id = soc and id = fid;
  o := pg_temp.run_as('authenticated', oclaims, 'select count(*)::text from public.dues_banner() where flat_id = ''' || fid || ''' and due = 5000 and days_overdue = 200');
  res := res || E'\n ticked, owner reads (expect 1: 5000 due, 200 days): ' || coalesce(o, 'null'); ok := ok and o = '1';
  if ruid is not null then
    o := pg_temp.run_as('authenticated', rclaims, 'select count(*)::text from public.dues_banner() where flat_id = ''' || fid || '''');
    res := res || E'\n a flat login of another flat reads it (expect 1, only if that login accepted the legal documents): ' || coalesce(o, 'null');
  else res := res || E'\n (no flat login of another flat in this project: that check was skipped)'; end if;

  update public.billing_settings set dues_banner_days = 250 where society_id = soc and id = 1;
  o := pg_temp.run_as('authenticated', oclaims, 'select count(*)::text from public.dues_banner() where flat_id = ''' || fid || '''');
  res := res || E'\n limit 250 days, flat is 200 days overdue (expect 0): ' || coalesce(o, 'null'); ok := ok and o = '0';
  update public.billing_settings set dues_banner_days = 90 where society_id = soc and id = 1;

  update public.flats set dues_disputed = true, dues_dispute_note = 'test' where society_id = soc and id = fid;
  o := pg_temp.run_as('authenticated', oclaims, 'select count(*)::text from public.dues_banner() where flat_id = ''' || fid || '''');
  res := res || E'\n dispute marked (expect 0): ' || coalesce(o, 'null'); ok := ok and o = '0';
  o := (select dues_banner_ok::text from public.flats where society_id = soc and id = fid);
  res := res || E'\n tick removed by the dispute (expect false): ' || coalesce(o, 'null'); ok := ok and o = 'false';
  begin
    update public.flats set dues_banner_ok = true where society_id = soc and id = fid;
    res := res || E'\n ticking a disputed flat (expect refused): NOT REFUSED'; ok := false;
  exception when others then res := res || E'\n ticking a disputed flat (expect refused): ' || sqlerrm; end;

  update public.flats set dues_disputed = false where society_id = soc and id = fid;
  o := (select dues_banner_ok::text from public.flats where society_id = soc and id = fid);
  res := res || E'\n dispute ended, tick is still off (expect false): ' || coalesce(o, 'null'); ok := ok and o = 'false';

  o := pg_temp.run_as('anon', '{}', cnt);
  res := res || E'\n anonymous (expect ERROR permission denied): ' || coalesce(o, 'null'); ok := ok and o like 'ERROR%';

  raise exception E'RESULT: %\n(red error on purpose: everything above was rolled back)%', case when ok then 'PASS' else 'FAIL' end, res;
end $$;
