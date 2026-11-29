-- LG_05_TEST.sql (29 Nov 2026) - tries LG_05 on the TEST project only ("aanganone"). NEVER on live. Needs MT_01 - MT_21 and LG_01, LG_05 run.
-- It adds a made-up onboarding agreement for the society owner, pretends to be a flat login, a committee login that is not the owner (if there is one) and the owner,
-- and checks who is listed and who may accept it. It ends with a deliberate error so EVERYTHING is rolled back: the red error is expected, read the lines after "RESULT:".
do $$
declare
  ouid uuid; fuid uuid; suid uuid; soc uuid; fx text; orole text;
  res text := ''; ok boolean := true; n bigint; t text; s text;
  oclaims text; fclaims text;
begin
  if pg_get_functiondef('public.accept_legal_document(text, integer)'::regprocedure) !~* 'is_main_admin' then raise exception 'Run LG_05_ONBOARDING.sql first.'; end if;
  -- the owner of the first society that has a committee login (as the database sees it)
  select m.user_id, m.society_id, m.role into ouid, soc, orole from public.society_memberships m
    where m.role in ('society_admin', 'committee') order by (m.role = 'society_admin') desc, m.created_at, m.user_id limit 1;
  if ouid is null then raise exception 'No committee login found on this project.'; end if;
  select m.user_id, m.flat_id into fuid, fx from public.society_memberships m where m.society_id = soc and m.role = 'flat' and m.flat_id is not null order by m.created_at, m.user_id limit 1;
  if fuid is null then raise exception 'No flat login found in the owner''s society.'; end if;
  select m.user_id into suid from public.society_memberships m where m.society_id = soc and m.role = 'committee' and m.user_id <> ouid order by m.created_at, m.user_id limit 1;   -- another committee login, if any

  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256)
    values ('zz-onboard-test', 1, 'published', 'ZZ Onboard Test', array['society_admin'], 'onboarding', repeat('a', 64));

  oclaims := jsonb_build_object('sub', ouid::text, 'app_metadata', jsonb_build_object('role', 'committee'))::text;
  fclaims := jsonb_build_object('sub', fuid::text, 'app_metadata', jsonb_build_object('role', 'resident', 'flat_id', fx))::text;

  -- ===== a flat login: not listed, cannot accept =====
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';
  select count(*) into n from jsonb_array_elements(public.my_legal_status()) e where e ->> 'doc_key' = 'zz-onboard-test';
  res := res || E'\n1 flat login is listed the owner agreement = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
  begin perform public.accept_legal_document('zz-onboard-test', 1); res := res || E'\n2 flat login accepts it: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n2 flat login accepts it: refused (want refused)'; end;

  -- ===== another committee login that is not the owner (when the project has one): not listed, cannot accept =====
  if suid is not null then
    execute 'reset role';
    perform set_config('request.jwt.claim.sub', suid::text, true); perform set_config('request.jwt.claims', jsonb_build_object('sub', suid::text, 'app_metadata', jsonb_build_object('role', 'committee'))::text, true);
    execute 'set local role authenticated';
    select count(*) into n from jsonb_array_elements(public.my_legal_status()) e where e ->> 'doc_key' = 'zz-onboard-test';
    res := res || E'\n1b a committee login that is not the owner is listed it = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
    begin perform public.accept_legal_document('zz-onboard-test', 1); res := res || E'\n2b a committee login that is not the owner accepts it: ALLOWED (want refused)  <-- WRONG'; ok := false;
    exception when others then res := res || E'\n2b a committee login that is not the owner accepts it: refused (want refused)'; end;
  else
    res := res || E'\n1b no second committee login on this project: skipped';
  end if;

  -- ===== the owner: listed as not accepted, can accept, role recorded =====
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', ouid::text, true); perform set_config('request.jwt.claims', oclaims, true);
  execute 'set local role authenticated';
  select count(*) into n from jsonb_array_elements(public.my_legal_status()) e where e ->> 'doc_key' = 'zz-onboard-test' and (e ->> 'accepted')::boolean = false and e ->> 'required_at' = 'onboarding';
  res := res || E'\n3 owner login (membership role ' || orole || E') is listed it as not accepted = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  perform public.accept_legal_document('zz-onboard-test', 1);
  select count(*) into n from jsonb_array_elements(public.my_legal_status()) e where e ->> 'doc_key' = 'zz-onboard-test' and (e ->> 'accepted')::boolean = true;
  res := res || E'\n4 after accepting it shows as accepted = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.legal_acceptances where doc_key = 'zz-onboard-test' and society_id = soc;
  res := res || E'\n5 the owner can read the society''s acceptance of it = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  execute 'reset role';
  select a.role into t from public.legal_acceptances a where a.doc_key = 'zz-onboard-test' and a.user_id = ouid;
  res := res || E'\n6 recorded role = ' || coalesce(t, 'none') || ' (want society_admin)'; if t is distinct from 'society_admin' then ok := false; end if;

  -- ===== a document for the login's own role keeps that role =====
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256)
    values ('zz-onboard-own', 1, 'published', 'ZZ Own Role', array['society_admin', 'committee', 'flat', 'tenant'], 'first_login', repeat('b', 64));
  perform set_config('request.jwt.claim.sub', ouid::text, true); perform set_config('request.jwt.claims', oclaims, true);
  execute 'set local role authenticated';
  perform public.accept_legal_document('zz-onboard-own', 1);
  execute 'reset role';
  select a.role into t from public.legal_acceptances a where a.doc_key = 'zz-onboard-own' and a.user_id = ouid;
  res := res || E'\n7 a first-login document keeps the login''s own role: ' || coalesce(t, 'none') || ' (want ' || orole || ')'; if t is distinct from orole then ok := false; end if;

  -- ===== the society's acceptance is visible to a read with the server key (what the routes use) =====
  select count(*) into n from public.legal_acceptances a join public.legal_documents d on d.doc_key = a.doc_key and d.version = a.version
    where d.required_at = 'onboarding' and d.status = 'published' and a.society_id = soc and d.doc_key = 'zz-onboard-test';
  res := res || E'\n8 society has accepted the onboarding document (server-side read) = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- ===== anon =====
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  begin perform public.my_legal_status(); res := res || E'\n9 anon runs my_legal_status(): ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n9 anon runs my_legal_status(): refused (want refused)'; end;
  execute 'reset role';

  res := res || E'\n10 overall: ' || case when ok then 'PASS' else 'FAIL' end;
  raise exception E'RESULT (this error is expected, nothing was changed):%', res;
end $$;
