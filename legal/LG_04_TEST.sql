-- LG_04_TEST.sql (29 Nov 2026) - tries LG_04 on the TEST project only ("aanganone"). NEVER on live. Needs MT_01 - MT_21 and LG_01, LG_03, LG_04 run.
-- It adds a made-up document for everybody, pretends to be a flat login and a committee login, and checks that the directory views show them no family or
-- business details until each has accepted. It ends with a deliberate error so EVERYTHING is rolled back: the red error is expected, read the lines after "RESULT:".
do $$
declare
  cuid uuid; fuid uuid; soc uuid; fx text; crole text; femail text;
  res text := ''; ok boolean := true; n bigint; b boolean; r record;
  m_head uuid := gen_random_uuid(); m_biz uuid := gen_random_uuid();
  fclaims text; cclaims text;
begin
  if to_regprocedure('public.legal_ok()') is null then raise exception 'Run LG_04_ACCEPTANCE_GATE.sql first.'; end if;
  select u.id into cuid from auth.users u where u.raw_app_meta_data ->> 'role' = 'committee' order by u.created_at, u.id limit 1;
  if cuid is null then raise exception 'No committee login found on this project.'; end if;
  select m.society_id, m.role into soc, crole from public.society_memberships m where m.user_id = cuid;
  select m.user_id, m.flat_id, u.email into fuid, fx, femail from public.society_memberships m join auth.users u on u.id = m.user_id
    where m.society_id = soc and m.role = 'flat' and m.flat_id is not null order by m.created_at, m.user_id limit 1;
  if fuid is null then raise exception 'No flat login found in the committee''s society.'; end if;

  -- people who share everything (made as the SQL Editor), and the society in per-person mode
  insert into public.members (id, society_id, flat_id, name, relation, mobile, is_head, share_name, share_mobile, sharing_basis) values (m_head, soc, fx, 'ZZ Gate Head', 'Self', '9000000011', true, true, true, 'self');
  insert into public.members (id, society_id, flat_id, name, relation, occupation, share_business, sharing_basis) values (m_biz, soc, fx, 'ZZ Gate Biz', 'Brother', 'Doctor', true, 'adult_agreed');
  update public.society_profile set sharing_mode = 'per_person' where society_id = soc;

  -- everything that is already published counts as accepted by both test logins, so only the made-up document is open
  insert into public.legal_acceptances (society_id, user_id, login_label, role, flat_id, doc_key, version, doc_sha256)
    select soc, u.uid, 'test', u.role, u.flat, d.doc_key, d.version, d.sha256
      from public.legal_documents d, (values (fuid, 'flat', fx), (cuid, crole, null::text)) u(uid, role, flat)
     where d.status = 'published' and u.role = any (d.audience) on conflict do nothing;
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256)
    values ('zz-gate-test', 1, 'published', 'ZZ Gate Test', array['society_admin', 'committee', 'flat', 'tenant'], 'first_login', repeat('a', 64));

  fclaims := jsonb_build_object('sub', fuid::text, 'app_metadata', jsonb_build_object('role', 'resident', 'flat_id', fx))::text;
  cclaims := jsonb_build_object('sub', cuid::text, 'app_metadata', jsonb_build_object('role', 'committee'))::text;

  -- ===== the flat login, document not accepted =====
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';
  select public.legal_ok() into b;
  res := res || E'\n1 flat login, a document is due: legal_ok() = ' || b || ' (want false)'; if b then ok := false; end if;
  select count(*) into n from public.member_directory where member_id = m_head;
  res := res || E'\n2 family member of a sharing flat listed = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
  select count(*) into n from public.member_directory where flat_id = fx and member_id is null;
  res := res || E'\n3 the flat itself (number, owner) still listed = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select coalesce(bool_or(consent), false) into b from public.member_directory where flat_id = fx;
  res := res || E'\n4 "consent" shown as true = ' || b || ' (want false)'; if b then ok := false; end if;
  select count(*) into n from public.business_directory where id = m_biz;
  res := res || E'\n5 business entry listed = ' || n || ' (want 0, not even the login''s own flat)'; if n <> 0 then ok := false; end if;
  select count(*) into n from jsonb_array_elements(public.my_legal_status()) e where (e ->> 'accepted')::boolean = false and e ->> 'doc_key' = 'zz-gate-test';
  res := res || E'\n6 my_legal_status lists the document as not accepted = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- accept
  perform public.accept_legal_document('zz-gate-test', 1);
  select public.legal_ok() into b;
  res := res || E'\n7 after accepting: legal_ok() = ' || b || ' (want true)'; if not b then ok := false; end if;
  select count(*) into n from public.member_directory where member_id = m_head and mobile = '9000000011';
  res := res || E'\n8 family member now listed, with the mobile that was switched on = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.business_directory where id = m_biz;
  res := res || E'\n9 business entry now listed = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- ===== the committee login has not accepted: the flat's acceptance does not count for it =====
  perform set_config('request.jwt.claim.sub', cuid::text, true); perform set_config('request.jwt.claims', cclaims, true);
  select public.legal_ok() into b;
  res := res || E'\n10 committee login, not accepted: legal_ok() = ' || b || ' (want false)'; if b then ok := false; end if;
  select count(*) into n from public.member_directory where member_id = m_head;
  res := res || E'\n11 committee login sees the family member = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
  perform public.accept_legal_document('zz-gate-test', 1);
  select count(*) into n from public.member_directory where member_id = m_head;
  res := res || E'\n12 committee login after accepting = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- ===== a new version asks everybody again; a draft and a document for another role do not =====
  execute 'reset role';
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256) values ('zz-gate-test', 2, 'published', 'ZZ Gate Test', array['society_admin', 'committee', 'flat', 'tenant'], 'first_login', repeat('b', 64));
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';
  select public.legal_ok() into b;
  res := res || E'\n13 version 2 published: the flat login is asked again, legal_ok() = ' || b || ' (want false)'; if b then ok := false; end if;
  perform public.accept_legal_document('zz-gate-test', 2);
  select public.legal_ok() into b;
  res := res || E'\n14 after accepting version 2: legal_ok() = ' || b || ' (want true)'; if not b then ok := false; end if;
  execute 'reset role';
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256) values ('zz-gate-test', 3, 'draft', 'ZZ Gate Test', array['flat'], 'first_login', repeat('c', 64));
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256) values ('zz-tenant-only', 1, 'published', 'ZZ Tenant Only', array['tenant'], 'first_login', repeat('d', 64));
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256) values ('zz-onboarding', 1, 'published', 'ZZ Onboarding', array['flat'], 'onboarding', repeat('e', 64));
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';
  select public.legal_ok() into b;
  res := res || E'\n15 a draft, a tenant-only document and an onboarding document do not gate the flat login: legal_ok() = ' || b || ' (want true)'; if not b then ok := false; end if;

  -- ===== per-flat mode is gated the same way =====
  execute 'reset role';
  insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256) values ('zz-gate-test', 4, 'published', 'ZZ Gate Test', array['flat'], 'first_login', repeat('f', 64));
  update public.society_profile set sharing_mode = 'per_flat' where society_id = soc;
  update public.flats set directory_consent = true where society_id = soc and id = fx;
  perform set_config('request.jwt.claim.sub', fuid::text, true); perform set_config('request.jwt.claims', fclaims, true);
  execute 'set local role authenticated';
  select count(*) into n from public.member_directory where member_id = m_head;
  res := res || E'\n16 per-flat mode, ticked flat, not accepted: family member listed = ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;
  perform public.accept_legal_document('zz-gate-test', 4);
  select count(*) into n from public.member_directory where member_id = m_head;
  res := res || E'\n17 per-flat mode after accepting: listed = ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- ===== anon =====
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claims', '', true);
  execute 'set local role anon';
  begin perform public.legal_ok(); res := res || E'\n18 anon runs legal_ok(): ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n18 anon runs legal_ok(): refused (want refused)'; end;
  begin perform 1 from public.member_directory limit 1; res := res || E'\n19 anon reads the directory: ALLOWED (want refused)  <-- WRONG'; ok := false;
  exception when others then res := res || E'\n19 anon reads the directory: refused (want refused)'; end;
  execute 'reset role';

  res := res || E'\n20 overall: ' || case when ok then 'PASS' else 'FAIL' end;
  raise exception E'RESULT (this error is expected, nothing was changed):%', res;
end $$;
