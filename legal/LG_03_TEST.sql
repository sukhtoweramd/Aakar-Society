-- LG_03_TEST.sql (29 Nov 2026) - tries LG_03 on the TEST project only ("aanganone"). NEVER on live. Needs MT_01 - MT_21, LG_01 and LG_03 run.
-- NOTE (1 Dec 2026): written for a database at LG_03 level. After LG_06 the head can no longer switch an ADULT on (tests 2 and 3 below change): use LG_06_TEST.sql there.
-- It makes a few test family members in one flat, then pretends to be that flat's login and a committee login, tries to switch sharing on and off
-- (and to cheat), reads the directory views, and ends with a deliberate error so EVERYTHING is rolled back: the red error is expected,
-- read the lines after "RESULT:". Safe to run any number of times.
do $$
declare
  cuid uuid; fuid uuid; soc uuid; fx text; fy text; femail text;
  res text := ''; ok boolean := true; n bigint; b boolean; t text;
  m_adult uuid := gen_random_uuid(); m_head uuid := gen_random_uuid(); m_child uuid := gen_random_uuid(); m_other uuid := gen_random_uuid(); m_biz uuid := gen_random_uuid();
  fclaims text; cclaims text;
begin
  if to_regclass('public.member_sharing_log') is null then raise exception 'Run LG_03_MEMBER_SHARING.sql first.'; end if;
  select u.id into cuid from auth.users u where u.raw_app_meta_data ->> 'role' = 'committee' order by u.created_at, u.id limit 1;
  if cuid is null then raise exception 'No committee login found on this project.'; end if;
  select m.society_id into soc from public.society_memberships m where m.user_id = cuid;
  select m.user_id, m.flat_id, u.email into fuid, fx, femail from public.society_memberships m join auth.users u on u.id = m.user_id
    where m.society_id = soc and m.role = 'flat' and m.flat_id is not null order by m.created_at, m.user_id limit 1;
  if fuid is null then raise exception 'No flat login found in the committee''s society. Create one first (a flat login of the first society).'; end if;
  select f.id into fy from public.flats f where f.society_id = soc and f.id <> fx order by f.id limit 1;
  if fy is null then raise exception 'The society needs at least two flats.'; end if;

  -- test people (made as the SQL Editor: no limits, no log)
  insert into public.members (id, society_id, flat_id, name, relation, mobile, dob, is_head) values
    (m_adult, soc, fx, 'ZZ Adult', 'Spouse', '9000000001', date '1980-03-04', false),
    (m_head,  soc, fx, 'ZZ Head',  'Self',   '9000000002', date '1975-05-06', true),
    (m_child, soc, fx, 'ZZ Child', 'Son',    '9000000003', (current_date - interval '10 years')::date, false),
    (m_other, soc, fy, 'ZZ Other', 'Self',   '9000000004', date '1970-01-01', false);
  insert into public.members (id, society_id, flat_id, name, relation, mobile, dob, occupation) values (m_biz, soc, fx, 'ZZ Biz', 'Brother', '9000000005', date '1985-07-08', 'Doctor');

  fclaims := jsonb_build_object('sub', fuid::text, 'app_metadata', jsonb_build_object('role', 'resident', 'flat_id', fx))::text;
  cclaims := jsonb_build_object('sub', cuid::text, 'app_metadata', jsonb_build_object('role', 'committee'))::text;

  -- ===== the flat's own login =====
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';

  begin update public.members set share_name = true where id = m_adult; res := res || E'\n1 switch on with no "who agreed": ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n1 switch on with no "who agreed": refused (want refused)'; end;

  update public.members set share_name = true, sharing_basis = 'adult_agreed' where id = m_adult;
  select count(*) into n from public.member_sharing_log where member_id = m_adult and action = 'switched_on' and basis = 'adult_agreed' and changed_by_label = femail;
  res := res || E'\n2 adult agreed, switched on: log rows = ' || n || ' (want 1, with the login''s email)'; if n <> 1 then ok := false; end if;
  select (sharing_set_by = femail and sharing_set_at is not null) into b from public.members where id = m_adult;
  res := res || E'\n   who / when stamped by the database: ' || coalesce(b::text, 'null') || ' (want true)'; if b is distinct from true then ok := false; end if;

  begin update public.members set share_name = true, sharing_basis = 'self' where id = m_adult; get diagnostics n = row_count; res := res || E'\n3 "the person themselves" on a non-head: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n3 "the person themselves" on a non-head: refused (want refused)'; end;
  update public.members set share_name = true, share_mobile = true, share_birthday = true, sharing_basis = 'self' where id = m_head;
  res := res || E'\n4 head, "self", name + mobile + birthday on: ok';

  begin update public.members set share_name = true, sharing_basis = 'adult_agreed' where id = m_child; res := res || E'\n5 child (10 yrs) with "adult agreed": ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n5 child with "adult agreed": refused (want refused)'; end;
  update public.members set share_name = true, sharing_basis = 'guardian' where id = m_child;
  res := res || E'\n6 child with "parent / guardian": ok';

  update public.members set share_mobile = true where id = m_biz;   -- name is off: mobile must stay off
  select share_mobile into b from public.members where id = m_biz;
  res := res || E'\n7 mobile on while the name is off: mobile = ' || b || ' (want false)'; if b then ok := false; end if;

  update public.members set share_business = true, sharing_basis = 'adult_agreed' where id = m_biz;
  select count(*) into n from public.business_directory where id = m_biz;
  res := res || E'\n8 business switch on: listed in the Business directory = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  update public.members set share_name = false where id = m_adult;
  select count(*) into n from public.member_directory where member_id = m_adult;
  res := res || E'\n9 flat switches the name off again: still in the directory = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
  update public.members set share_name = true where id = m_adult;      -- on again: basis is still there, needs no new basis? (it is a switch on: allowed, basis kept)
  res := res || E'\n   switched on again with the earlier basis kept: ok';

  update public.members set name = 'ZZ Other X' where id = m_other; get diagnostics n = row_count;
  res := res || E'\n10 the flat tries to change another flat''s person: rows changed = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;

  -- what the directory shows (as the flat login): head yes with mobile and birthday, adult name only (mobile / birthday hidden)
  select (member_name is not null and mobile = '9000000002' and birth_day = 6 and birth_month = 5) into b from public.member_directory where member_id = m_head;
  res := res || E'\n11 directory, head: name + mobile + birthday (day and month) shown = ' || coalesce(b::text, 'not listed') || ' (want true)'; if b is distinct from true then ok := false; end if;
  select (member_name is not null and mobile is null and birth_day is null and birth_month is null) into b from public.member_directory where member_id = m_adult;
  res := res || E'\n12 directory, adult who shares only the name: mobile and birthday hidden = ' || coalesce(b::text, 'not listed') || ' (want true)'; if b is distinct from true then ok := false; end if;
  select count(*) into n from public.member_directory where member_id = m_other;
  res := res || E'\n13 directory, a person of another flat who shares nothing: listed = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;

  -- old flat-wide tick is not read any more
  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true); update public.flats set directory_consent = true where id = fy and society_id = soc;
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true); execute 'set local role authenticated';
  select count(*) into n from public.member_directory where member_id = m_other;
  res := res || E'\n14 old flat tick on for the other flat: its non-sharing person listed = ' || n || ' (want 0: the old tick is ignored)'; if n <> 0 then ok := false; end if;

  -- the log is read-only for logins
  begin insert into public.member_sharing_log (member_id, flat_id, action, before_state, after_state) values (m_adult, fx, 'switched_on', '{}', '{}'); res := res || E'\n15 login writes a log row: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n15 login writes a log row: refused (want refused)'; end;
  begin update public.member_sharing_log set basis = 'x'; get diagnostics n = row_count; if n > 0 then res := res || E'\n16 login changes the log: changed ' || n || ' (want 0 / refused)  <-- WRONG'; ok := false; else res := res || E'\n16 login changes the log: 0 rows (want 0 / refused)'; end if;
  exception when others then res := res || E'\n16 login changes the log: refused (want 0 / refused)'; end;
  begin delete from public.member_sharing_log; get diagnostics n = row_count; if n > 0 then res := res || E'\n17 login deletes log rows: deleted ' || n || ' (want 0 / refused)  <-- WRONG'; ok := false; else res := res || E'\n17 login deletes log rows: 0 rows (want 0 / refused)'; end if;
  exception when others then res := res || E'\n17 login deletes log rows: refused (want 0 / refused)'; end;
  select count(*) into n from public.member_sharing_log where flat_id = fx;
  res := res || E'\n18 the flat reads its own log rows: ' || n || ' (want 4 or more)'; if n < 4 then ok := false; end if;

  -- ===== a committee login =====
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', cuid::text, true); perform set_config('request.jwt.claims', cclaims, true); execute 'set local role authenticated';

  begin update public.members set share_mobile = true, sharing_basis = 'adult_agreed' where id = m_adult; res := res || E'\n19 committee switches a person ON: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n19 committee switches a person on: refused (want refused)'; end;

  update public.members set share_name = false where id = m_head;      -- committee hides someone: allowed
  select (not share_name and not share_mobile and not share_birthday and sharing_basis = 'self') into b from public.members where id = m_head;
  res := res || E'\n20 committee hides the head: all off, basis kept = ' || b || ' (want true)'; if not b then ok := false; end if;
  select count(*) into n from public.member_sharing_log where member_id = m_head and action = 'switched_off' and changed_by_role in ('committee', 'society_admin');
  res := res || E'\n21 that hide is in the log, by the committee login: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  update public.members set sharing_basis = 'guardian' where id = m_adult;      -- the committee cannot change who agreed
  select sharing_basis = 'adult_agreed' into b from public.members where id = m_adult;
  res := res || E'\n22 committee tries to change "who agreed": unchanged = ' || b || ' (want true)'; if not b then ok := false; end if;

  -- ===== the society's sharing mode =====
  execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
  update public.society_profile set sharing_mode = 'per_flat' where society_id = soc; get diagnostics n = row_count;
  if n = 0 then
    res := res || E'\n   (no society_profile row on this project: the sharing-mode lines are skipped)';
  else
    update public.flats set directory_consent = true  where society_id = soc and id = fx;
    update public.flats set directory_consent = false where society_id = soc and id = fy;
    perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true); execute 'set local role authenticated';
    select count(*) into n from public.member_directory where member_id in (m_adult, m_head, m_child, m_biz);
    res := res || E'\n29 per_flat mode, flat has the old tick: all 4 test people listed = ' || n || ' (want 4, exactly like before LG_03)'; if n <> 4 then ok := false; end if;
    select (mobile = '9000000001' and birth_day = 4 and birth_month = 3) into b from public.member_directory where member_id = m_adult;
    res := res || E'\n   per_flat mode shows mobile and birthday of a consenting flat as before: ' || coalesce(b::text, 'not listed') || ' (want true)'; if b is distinct from true then ok := false; end if;
    select count(*) into n from public.member_directory where member_id = m_other;
    res := res || E'\n30 per_flat mode, a flat without the tick: its person listed = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
    select count(*) into n from public.business_directory where id = m_biz;
    res := res || E'\n31 per_flat mode, business entry of a ticked flat listed = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

    update public.flats set directory_consent = false where society_id = soc and id = fx;
    update public.flats set directory_consent = true  where society_id = soc and id = fx;
    select count(*) into n from public.member_sharing_log where flat_id = fx and action = 'flat_tick_off' and member_id is null;
    select count(*) into t from public.member_sharing_log where flat_id = fx and action = 'flat_tick_on' and basis = 'flat_head_declared' and changed_by_label = femail;
    res := res || E'\n32 the flat unticks and ticks: log rows off / on(declared) = ' || n || ' / ' || t || ' (want 1 / 1)'; if n <> 1 or t::int <> 1 then ok := false; end if;

    begin update public.society_profile set sharing_mode = 'per_person' where society_id = soc; get diagnostics n = row_count;
      res := res || E'\n33 a flat login changes the society''s sharing mode: rows changed = ' || n || ' (want 0 / refused)'; if n <> 0 then ok := false; end if;
    exception when others then res := res || E'\n33 a flat login changes the society''s sharing mode: refused (want 0 / refused)'; end;

    execute 'reset role';
    perform set_config('request.jwt.claim.sub', cuid::text, true); perform set_config('request.jwt.claims', cclaims, true); execute 'set local role authenticated';
    update public.flats set directory_consent = false where society_id = soc and id = fx;
    update public.flats set directory_consent = true  where society_id = soc and id = fx;
    select count(*) into n from public.member_sharing_log where flat_id = fx and action = 'flat_tick_on' and basis = 'committee_on_behalf';
    res := res || E'\n34 the committee ticks a flat on its behalf: logged as committee_on_behalf = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

    execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
    update public.society_profile set sharing_mode = 'per_person' where society_id = soc;
    perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true); execute 'set local role authenticated';
    select count(*) into n from public.member_directory where member_id = m_biz;
    res := res || E'\n35 back to per_person: a person who shares nothing is not listed = ' || n || ' (want 0, whatever the flat tick says)'; if n <> 0 then ok := false; end if;
    execute 'reset role';
  end if;

  -- ===== the SQL Editor / server =====
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
  select count(*) into n from public.member_sharing_log;
  update public.members set share_business = true, sharing_basis = 'adult_agreed' where id = m_other;
  select (select count(*) from public.member_sharing_log) = n into b;
  res := res || E'\n23 the SQL Editor switches something on (restore / import): allowed, no log row = ' || b || ' (want true)'; if not b then ok := false; end if;
  begin update public.member_sharing_log set basis = 'x'; res := res || E'\n24 update a log row even as the SQL Editor: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n24 update a log row even as the SQL Editor: refused (want refused)'; end;

  -- a login with no society, and not signed in
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true); perform set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid()::text)::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.member_directory;
  res := res || E'\n25 a login with no society reads the directory: ' || n || ' rows (want 0)'; if n <> 0 then ok := false; end if;
  execute 'reset role'; execute 'set local role anon';
  begin perform count(*) from public.member_directory; res := res || E'\n26 anon reads the directory: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n26 anon reads the directory: refused (want refused)'; end;
  begin perform count(*) from public.member_sharing_log; res := res || E'\n27 anon reads the log: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n27 anon reads the log: refused (want refused)'; end;
  execute 'reset role';

  res := res || E'\n36 overall: ' || case when ok then 'PASS' else 'FAIL' end;
  raise exception E'RESULT (this error is expected, nothing was changed):%', res;
end $$;
