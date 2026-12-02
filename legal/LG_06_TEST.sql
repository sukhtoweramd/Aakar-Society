-- LG_06_TEST.sql (1 Dec 2026) - tries LG_06 on the TEST project only ("aanganone"). NEVER on live. Needs MT_01 - MT_21, LG_01, LG_02, LG_03 and LG_06 run.
-- It makes a few test family members in one flat, then acts as that flat's login, a committee login, the society owner and a visitor with no login:
-- makes links, opens and answers them, tries to cheat, records a paper form, withdraws. It ends with a deliberate error so EVERYTHING is rolled back:
-- the red error is expected, read the lines after "RESULT:". Safe to run any number of times. Needs: a society owner login (is_main_admin), a flat login of
-- the same society, and a second flat. A committee login that is not the owner is used for the "not allowed" checks when there is one.

-- runs one statement as a given database role with given token claims; returns its text result, or 'ERROR: <message>'
create or replace function pg_temp.run_as(r text, claims text, q text) returns text language plpgsql as $f$
declare out text;
begin
  execute 'set local role ' || r;
  perform set_config('request.jwt.claims', coalesce(claims, '{}'), true);
  perform set_config('request.jwt.claim.sub', coalesce((claims::jsonb ->> 'sub'), ''), true);
  begin
    execute q into out;
  exception when others then
    out := 'ERROR: ' || sqlerrm;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return out;
end $f$;

do $$
declare
  ouid uuid; fuid uuid; cuid uuid; soc uuid; fx text; fy text; femail text; sx text;
  oclaims text; fclaims text; cclaims text; yclaims text; ycuid uuid;
  res text := ''; ok boolean := true; o text; n bigint; b boolean; sec text; wsec text; sec2 text; rid uuid;
  m_head uuid := gen_random_uuid(); m_sp uuid := gen_random_uuid(); m_unk uuid := gen_random_uuid(); m_kid uuid := gen_random_uuid(); m_oth uuid := gen_random_uuid(); m_sp2 uuid := gen_random_uuid();
  procedure_note text;
begin
  if to_regclass('public.member_consent_requests') is null then raise exception 'Run LG_06_ADULT_CONSENT.sql first.'; end if;
  select u.id into ouid from auth.users u join public.society_memberships m on m.user_id = u.id where m.role in ('society_admin', 'committee') and u.raw_app_meta_data ->> 'role' = 'committee' order by u.created_at, u.id limit 1;
  -- the owner = the login the database itself calls main admin
  select u.id, m.society_id into ouid, soc from auth.users u join public.society_memberships m on m.user_id = u.id
   where m.role in ('society_admin', 'committee') and u.raw_app_meta_data ->> 'role' = 'committee'
     and m.society_id = (select m2.society_id from public.society_memberships m2 where m2.user_id = ouid) order by (m.role = 'society_admin') desc, u.created_at, u.id limit 1;
  select m.user_id, m.flat_id, u.email into fuid, fx, femail from public.society_memberships m join auth.users u on u.id = m.user_id
   where m.society_id = soc and m.role = 'flat' and m.flat_id is not null order by m.created_at, m.user_id limit 1;
  if fuid is null then raise exception 'No flat login found in the owner''s society. Create one first.'; end if;
  select f.id into fy from public.flats f where f.society_id = soc and f.id <> fx order by f.id limit 1;
  if fy is null then raise exception 'The society needs at least two flats.'; end if;
  select m.user_id into cuid from public.society_memberships m join auth.users u on u.id = m.user_id
   where m.society_id = soc and m.role = 'committee' and u.raw_app_meta_data ->> 'role' = 'committee' and m.user_id <> ouid order by m.created_at, m.user_id offset 0 limit 1;
  -- a second committee login: made to be the Secretary of flat fx for the paper-form tests (inside this test only)
  oclaims := jsonb_build_object('sub', ouid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'committee'))::text;
  fclaims := jsonb_build_object('sub', fuid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'resident', 'flat_id', fx))::text;
  yclaims := null;
  select u.id into ycuid from auth.users u where u.id <> fuid limit 0;

  insert into public.members (id, society_id, flat_id, name, relation, mobile, dob, is_head, occupation, business_name, office_phone) values
    (m_head, soc, fx, 'ZZ Head',    'Self',    '9000000001', date '1975-05-06', true,  'Engineer', 'ZZ Eng', '7900000001'),
    (m_sp,   soc, fx, 'ZZ Spouse',  'Spouse',  '9000000002', date '1980-03-04', false, 'Interior designer', 'ZZ Interiors', '7900000055'),
    (m_unk,  soc, fx, 'ZZ Unknown', 'Brother', '9000000003', null,              false, null, null, null),
    (m_kid,  soc, fx, 'ZZ Kid',     'Son',     '9000000004', (current_date - interval '10 years')::date, false, null, null, null),
    (m_oth,  soc, fy, 'ZZ Other',   'Self',    '9000000005', date '1970-01-01', false, null, null, null),
    (m_sp2,  soc, fx, 'ZZ Spouse2', 'Sister',  '9000000006', date '1985-07-08', false, null, null, null);
  update public.flats set is_committee = false, committee_role = null where society_id = soc and id <> fx;      -- (rolled back) nobody else is Chairman / Secretary
  update public.flats set is_committee = true, committee_role = 'Secretary' where society_id = soc and id = fx;   -- (rolled back) so a committee login of this flat is the Secretary

  -- ===== the flat's own login: the old head's tick is closed =====
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, sharing_basis = ''adult_agreed'' where id = %L returning ''allowed''', m_sp));
  res := res || E'\n1 flat login switches an adult on with "adult agreed": ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, sharing_basis = ''guardian'' where id = %L returning ''allowed''', m_sp));
  res := res || E'\n2 flat login uses "guardian" for an adult: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, share_mobile = true, share_birthday = true, share_business = true, sharing_basis = ''self'' where id = %L returning ''allowed''', m_head));
  res := res || E'\n3 head, "self", name + mobile + birthday + business: ' || coalesce(o, 'nothing') || ' (want allowed)'; if o <> 'allowed' then ok := false; end if;
  select count(*) into n from public.member_sharing_log where member_id = m_head and action = 'switched_on' and via = 'login' and changed_by = fuid;
  res := res || E'\n   logged as switched_on, via login: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_business = true where id = %L returning share_business::text', m_kid));
  res := res || E'\n4 business on while the name is off (child): ' || coalesce(o, 'nothing') || ' (want false: name is the key)'; if o is distinct from 'false' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, sharing_basis = ''guardian'' where id = %L returning ''allowed''', m_kid));
  res := res || E'\n5 child (10 yrs), guardian, name only: ' || coalesce(o, 'nothing') || ' (want allowed)'; if o <> 'allowed' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_mobile = true where id = %L returning ''allowed''', m_kid));
  res := res || E'\n6 child: mobile on: ' || coalesce(o, 'nothing') || ' (want ERROR: never under 18)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_business = true where id = %L returning ''allowed''', m_kid));
  res := res || E'\n7 child: business on: ' || coalesce(o, 'nothing') || ' (want ERROR: never under 18)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, share_birthday = true, sharing_basis = ''guardian'' where id = %L returning ''allowed''', m_kid));
  res := res || E'\n8 child: birthday on: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;

  -- ===== making a link =====
  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name'',''mobile'',''business''], ''en'', ''dev-A'')->>''ok''', m_head));
  res := res || E'\n9 link for the head: ' || coalesce(o, 'nothing') || ' (want ERROR: no link needed)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', null)->>''ok''', m_kid));
  res := res || E'\n10 link for a child: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', null)->>''ok''', m_unk));
  res := res || E'\n11 link for a person with no age on file: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', null)->>''ok''', m_oth));
  res := res || E'\n12 link for a person of another flat: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''mobile''], ''en'', null)->>''ok''', m_sp));
  res := res || E'\n13 link asking mobile without the name: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', null)->>''ok''', m_sp));
  res := res || E'\n14 committee login (no flat) makes a link: ' || coalesce(o, 'nothing') || ' (want ERROR: only the flat''s own login)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.create_consent_request(%L, array[''name''], ''en'', null)->>''ok''', m_sp));
  res := res || E'\n15 visitor makes a link: ' || coalesce(o, 'nothing') || ' (want ERROR: no permission)'; if o not like 'ERROR%' then ok := false; end if;

  o := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name'',''mobile'',''business''], ''en'', ''dev-A'')->>''secret''', m_sp));
  sec := o;
  res := res || E'\n16 link for the spouse (name, mobile, business): secret of ' || coalesce(length(sec), 0) || ' characters (want 64)'; if sec is null or length(sec) <> 64 then ok := false; end if;
  select count(*) into n from public.member_consent_requests where member_id = m_sp and status = 'pending' and token_hash = public.consent_hash(sec) and token_hash <> sec;
  res := res || E'\n   only the hash is stored: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- ===== the link page (visitor) =====
  o := pg_temp.run_as('anon', null, format('select public.consent_request_view(%L)::text', sec));
  res := res || E'\n17 visitor opens the link: ' || case when o like '%"ok": true%' then 'ok' else coalesce(o, 'nothing') end || ' (want ok)'; if o not like '%"ok": true%' then ok := false; end if;
  res := res || E'\n   mobile masked, real number absent: ' || (o like '%90XXXXXX02%' and o not like '%9000000002%')::text || ' (want true)'; if not (o like '%90XXXXXX02%' and o not like '%9000000002%') then ok := false; end if;
  res := res || E'\n   business phone masked: ' || (o like '%79XXXXXX55%' and o not like '%7900000055%')::text || ' (want true)'; if not (o like '%79XXXXXX55%' and o not like '%7900000055%') then ok := false; end if;
  o := pg_temp.run_as('anon', null, 'select public.consent_request_view(''0123456789012345678901234567890123456789abcdef0123456789abcdef'')::text');
  res := res || E'\n18 wrong link: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_view(%L)::text', left(sec, 10)));
  res := res || E'\n19 short / junk secret: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;

  -- ===== answering =====
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name'',''mobile''], false, ''Android phone, Chrome'', ''dev-B'', ''en'')::text', sec));
  res := res || E'\n20 agree without the "I am <name>" tick: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name'',''birthday''], true, null, null, ''en'')::text', sec));
  res := res || E'\n21 agree to something that was not asked (birthday): ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''mobile''], true, null, null, ''en'')::text', sec));
  res := res || E'\n22 agree to mobile without the name: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  select count(*) into n from public.members where id = m_sp and (share_name or share_mobile);
  res := res || E'\n   nothing switched on by the failed tries: ' || n || ' (want 0)'; if n <> 0 then ok := false; end if;

  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name'',''mobile''], true, ''Android phone, Chrome'', ''dev-B'', ''gu'')::text', sec));
  res := res || E'\n23 agree to name + mobile only (fewer than asked): ' || case when o like '%"state": "agreed"%' then 'agreed' else coalesce(o, 'nothing') end || ' (want agreed)'; if o not like '%"state": "agreed"%' then ok := false; end if;
  wsec := case when o like '{%' then (o::jsonb) ->> 'withdraw_secret' end;
  res := res || E'\n   withdraw secret given once: ' || coalesce(length(wsec), 0) || ' characters (want 64)'; if wsec is null or length(wsec) <> 64 then ok := false; end if;
  select count(*) into n from public.members where id = m_sp and share_name and share_mobile and not share_birthday and not share_business and sharing_basis = 'adult_agreed';
  res := res || E'\n   member: name + mobile on, business off, basis adult_agreed: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.member_sharing_log l where l.member_id = m_sp and l.action = 'switched_on' and l.via = 'consent_link' and l.request_id is not null and l.device = 'Android phone, Chrome' and l.changed_by is null;
  res := res || E'\n   log row: via consent_link, request, device description, no login: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.member_consent_requests where member_id = m_sp and status = 'agreed' and language = 'gu' and notice_version is not null and notice_hash is not null and same_device = false and items_agreed = '["name","mobile"]'::jsonb;
  res := res || E'\n   request: agreed, language, notice version + hash, different device, items: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name''], true, null, null, ''en'')::text', sec));
  res := res || E'\n24 the same link used again: ' || coalesce(o, 'nothing') || ' (want {"ok": false}: single use)'; if o <> '{"ok": false}' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_view(%L)::text', sec));
  res := res || E'\n25 the used link opened again: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;

  -- ===== cheating =====
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_birthday = true where id = %L returning ''allowed''', m_sp));
  res := res || E'\n26 flat login adds birthday to the agreed adult: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('insert into public.member_consent_requests (member_id, flat_id, kind, items_asked, status, token_hash, decided_txid, items_agreed) values (%L, %L, ''link'', ''["name"]'', ''agreed'', ''x'', txid_current(), ''["name"]'') returning ''allowed''', m_sp2, fx));
  res := res || E'\n27 flat login writes a consent row itself: ' || coalesce(o, 'nothing') || ' (want ERROR: no permission)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, 'select token_hash from public.member_consent_requests limit 1');
  res := res || E'\n28 flat login reads a secret hash: ' || coalesce(o, 'nothing') || ' (want ERROR: no permission)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select count(*)::text from public.member_consent_requests where member_id = %L', m_sp));
  res := res || E'\n29 flat login reads its own requests (safe columns count): ' || coalesce(o, 'nothing') || ' (want 1)'; if o <> '1' then ok := false; end if;
  o := pg_temp.run_as('anon', null, 'select count(*)::text from public.member_consent_requests');
  res := res || E'\n30 visitor reads the requests table: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set sharing_basis = ''adult_paper'' where id = %L returning ''allowed''', m_sp));
  res := res || E'\n31 flat login changes the basis to "paper": ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('update public.members set share_name = true, sharing_basis = ''adult_agreed'' where id = %L returning ''allowed''', m_sp2));
  res := res || E'\n32 society owner switches an adult ON by hand: ' || coalesce(o, 'nothing') || ' (want ERROR: committee can only switch off)'; if o not like 'ERROR%' then ok := false; end if;

  -- ===== withdraw, "no", expiry, replacing =====
  o := pg_temp.run_as('anon', null, format('select public.consent_withdraw_view(%L)::text', wsec));
  res := res || E'\n33 withdraw page shows the agreement: ' || (o like '%"state": "agreed"%')::text || ' (want true)'; if o not like '%"state": "agreed"%' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_withdraw(%L)::text', wsec));
  res := res || E'\n34 adult stops sharing: ' || coalesce(o, 'nothing') || ' (want ok, not already)'; if o not like '%"ok": true%' or o like '%"already": true%' then ok := false; end if;
  select count(*) into n from public.members where id = m_sp and not (share_name or share_mobile or share_birthday or share_business);
  res := res || E'\n   everything off: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.member_sharing_log where member_id = m_sp and action = 'switched_off' and via = 'consent_withdraw';
  res := res || E'\n   logged via consent_withdraw: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_withdraw(%L)::text', wsec));
  res := res || E'\n35 stop again: ' || coalesce(o, 'nothing') || ' (want already)'; if o not like '%"already": true%' then ok := false; end if;

  sec := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name'',''birthday''], ''hi'', ''dev-A'')->>''secret''', m_sp));
  sec2 := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', ''dev-A'')->>''secret''', m_sp));
  o := pg_temp.run_as('anon', null, format('select public.consent_request_view(%L)::text', sec));
  res := res || E'\n36 an older waiting link after a new one was made: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[]::text[], false, ''iPhone, Safari'', ''dev-C'', ''en'')::text', sec2));
  res := res || E'\n37 adult says NO: ' || case when o like '%"state": "declined"%' then 'declined' else coalesce(o, 'nothing') end || ' (want declined)'; if o not like '%"state": "declined"%' then ok := false; end if;
  select count(*) into n from public.members where id = m_sp and not (share_name or share_mobile or share_birthday or share_business);
  res := res || E'\n   details stay private: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  sec := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name''], ''en'', ''dev-A'')->>''secret''', m_sp));
  update public.member_consent_requests set expires_at = now() - interval '1 minute' where member_id = m_sp and status = 'pending';
  o := pg_temp.run_as('anon', null, format('select public.consent_request_view(%L)::text', sec));
  res := res || E'\n38 expired link: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name''], true, null, null, ''en'')::text', sec));
  res := res || E'\n39 answer on an expired link: ' || coalesce(o, 'nothing') || ' (want {"ok": false})'; if o <> '{"ok": false}' then ok := false; end if;

  -- same browser warning, and the flat login hiding an agreed adult
  sec := pg_temp.run_as('authenticated', fclaims, format('select public.create_consent_request(%L, array[''name'',''mobile''], ''en'', ''dev-A'')->>''secret''', m_sp));
  o := pg_temp.run_as('anon', null, format('select public.consent_request_answer(%L, array[''name'',''mobile''], true, ''Android phone, Chrome'', ''dev-A'', ''en'')::text', sec));
  wsec := case when o like '{%' then (o::jsonb) ->> 'withdraw_secret' end;
  select count(*) into n from public.member_sharing_log where member_id = m_sp and via = 'consent_link' and action = 'switched_on' and note like '%same browser%';
  res := res || E'\n40 opened in the same browser that made the link: logged with a warning: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = false where id = %L returning ''allowed''', m_sp));
  res := res || E'\n41 flat login hides the adult (switch off): ' || coalesce(o, 'nothing') || ' (want allowed)'; if o <> 'allowed' then ok := false; end if;
  select count(*) into n from public.member_consent_requests where member_id = m_sp and status = 'revoked' and withdrawn_at is not null;
  res := res || E'\n   the agreement is closed too (withdraw secret dead): ' || n || ' (want 1 or more)'; if n < 1 then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.consent_withdraw(%L)::text', wsec));
  res := res || E'\n   withdraw secret after the head hid: ' || coalesce(o, 'nothing') || ' (want already)'; if o not like '%"already": true%' then ok := false; end if;

  -- ===== paper form =====
  o := pg_temp.run_as('authenticated', oclaims, format('select public.record_paper_consent(%L, array[''name'',''birthday''], '''', current_date, ''en'')::text', m_sp2));
  res := res || E'\n42 paper form without a reference: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date + 3, ''en'')::text', m_sp2));
  res := res || E'\n43 paper form dated in the future: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date, ''en'')::text', m_kid));
  res := res || E'\n44 paper form for a child: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date, ''en'')::text', m_head));
  res := res || E'\n45 paper form for the head: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date, ''en'')::text', m_sp2));
  res := res || E'\n46 flat login records a paper form: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('anon', null, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date, ''en'')::text', m_sp2));
  res := res || E'\n47 visitor records a paper form: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  if cuid is not null then
    cclaims := jsonb_build_object('sub', cuid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'committee', 'flat_id', fy))::text;
    o := pg_temp.run_as('authenticated', cclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-1'', current_date, ''en'')::text', m_sp2));
    res := res || E'\n48 an ordinary committee login (not Chairman / Secretary / owner) records a paper form: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
    cclaims := jsonb_build_object('sub', cuid::text, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', 'committee', 'flat_id', fx))::text;
    o := pg_temp.run_as('authenticated', cclaims, format('select public.record_paper_consent(%L, array[''name''], ''F-S1'', current_date, ''en'')::text', m_sp2));
    res := res || E'\n49 the Secretary''s committee login (flat of the Secretary) records a paper form: ' || case when o like '%"ok": true%' then 'ok' else coalesce(o, 'nothing') end || ' (want ok)'; if o not like '%"ok": true%' then ok := false; end if;
  else
    res := res || E'\n48-49 SKIPPED: no second committee login on this project (the Secretary / ordinary committee checks need one)';
  end if;
  o := pg_temp.run_as('authenticated', oclaims, format('select public.record_paper_consent(%L, array[''name'',''business''], ''F-2026-014'', current_date - 1, ''gu'')::text', m_sp));
  res := res || E'\n50 society owner records a signed paper form (name + business): ' || case when o like '%"ok": true%' then 'ok' else coalesce(o, 'nothing') end || ' (want ok)'; if o not like '%"ok": true%' then ok := false; end if;
  select count(*) into n from public.members where id = m_sp and share_name and share_business and not share_mobile and sharing_basis = 'adult_paper';
  res := res || E'\n   member: name + business on, basis adult_paper: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  select count(*) into n from public.member_sharing_log where member_id = m_sp and via = 'paper' and changed_by = ouid and note like '%F-2026-014%' and request_id is not null;
  res := res || E'\n   log: via paper, recorded by the owner, form reference, request: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;
  o := pg_temp.run_as('authenticated', oclaims, format('update public.members set share_name = false where id = %L returning ''allowed''', m_sp));
  res := res || E'\n51 committee switches the paper-consented adult off: ' || coalesce(o, 'nothing') || ' (want allowed)'; if o <> 'allowed' then ok := false; end if;

  -- ===== the old rules still hold =====
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, share_mobile = true, sharing_basis = ''self'' where id = %L returning ''allowed''', m_sp));
  res := res || E'\n52 "self" on a non-head: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, sharing_basis = ''adult_agreed'' where id = %L returning ''allowed''', m_unk));
  res := res || E'\n53 person with no age on file, "adult agreed" by the flat login: ' || coalesce(o, 'nothing') || ' (want ERROR)'; if o not like 'ERROR%' then ok := false; end if;
  o := pg_temp.run_as('authenticated', fclaims, format('update public.members set share_name = true, sharing_basis = ''self'' where id = %L returning ''allowed''', m_oth));
  res := res || E'\n54 flat login switches on a person of another flat: ' || coalesce(o, 'nothing (row hidden)') || ' (want ERROR or nothing)'; if o is not null and o not like 'ERROR%' then ok := false; end if;
  -- the server key / SQL Editor (restore, imports) is still not limited
  update public.members set share_name = true, sharing_basis = 'adult_agreed' where id = m_unk;
  select count(*) into n from public.members where id = m_unk and share_name;
  res := res || E'\n55 SQL Editor / server key writes freely (restore): ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  -- the directory shows only what is agreed (read as the flat's login)
  select count(*) into n from public.members where id = m_head and share_business;
  res := res || E'\n56 head''s business switch stays on: ' || n || ' (want 1)'; if n <> 1 then ok := false; end if;

  res := res || E'\n\nOVERALL: ' || case when ok then 'ALL GOOD' else 'SOMETHING IS WRONG (see lines marked above)' end;
  raise exception 'RESULT:%', res;
end $$;
