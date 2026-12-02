-- LG_07 (2 Dec 2026) - the same signed paper sheet cannot be recorded twice for the same person.
-- Run by hand in the Supabase SQL Editor, AFTER LG_06 (test project "aanganone" first, then live; a backup is not needed: no data changes, one function is replaced).
-- What changes: ONE function, public.record_paper_consent(uuid, text[], text, date, text). It now refuses a second recording of the same form reference
--   for the same person (capital letters and spaces ignored) with the message "This sheet (...) was already recorded for this person...". A new sheet has a
--   new reference, so recording again with a new sheet still works. Nothing else changes; existing records (including accidental doubles) stay as they are.
-- The original text is saved once in zz_lg07_function_backup (LG_07_UNDO.sql puts it back). Safe to run again. Ends with a short check table.
do $$
begin
  if to_regprocedure('public.record_paper_consent(uuid, text[], text, date, text)') is null then
    raise exception 'Run LG_06_ADULT_CONSENT.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.zz_lg07_function_backup (
  fn       text primary key,
  def      text not null,
  saved_at timestamptz not null default now()
);
alter table public.zz_lg07_function_backup enable row level security;      -- no policy: only the SQL Editor / server key can read it
revoke all on public.zz_lg07_function_backup from anon, authenticated;
grant select, insert, update, delete on public.zz_lg07_function_backup to service_role;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.record_paper_consent(uuid, text[], text, date, text)'::regprocedure);
  if d !~ 'was already recorded for this person' then
    if d !~ 'Enter the form reference written on the paper' or d !~ 'Only the Chairman, the Secretary or the society owner can record a signed paper form' then
      raise exception 'The live record_paper_consent() is not the LG_06 text, so it was not replaced. Send me its text (select pg_get_functiondef(''public.record_paper_consent(uuid, text[], text, date, text)''::regprocedure);). Nothing was changed.';
    end if;
    insert into public.zz_lg07_function_backup (fn, def) values ('public.record_paper_consent(uuid, text[], text, date, text)', d) on conflict (fn) do nothing;
  end if;
end $$;

create or replace function public.record_paper_consent(p_member uuid, p_items text[], p_form_ref text, p_form_date date, p_language text default 'en')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  soc uuid := (select public.active_society()); m public.members; n record; label text; rid uuid; items text[]; allowed boolean;
begin
  if auth.uid() is null or soc is null or not (select public.is_committee()) then raise exception 'Only the committee can record a signed paper form.'; end if;
  allowed := (select public.is_main_admin())
          or exists (select 1 from public.flats f where f.society_id = soc and f.id = (select public.my_flat()) and f.is_committee
                      and lower(trim(coalesce(f.committee_role, ''))) in ('chairman', 'secretary'));
  if not allowed then raise exception 'Only the Chairman, the Secretary or the society owner can record a signed paper form.'; end if;
  if p_language is null or p_language not in ('en', 'gu', 'hi') then raise exception 'Unknown language.'; end if;
  if not public.consent_items_ok(p_items) then raise exception 'Choose the items that are ticked on the form (mobile, birthday and business details need the name).'; end if;
  if nullif(trim(coalesce(p_form_ref, '')), '') is null then raise exception 'Enter the form reference written on the paper.'; end if;
  if p_form_date is null or p_form_date > current_date or p_form_date < current_date - 365 then raise exception 'Enter the date the form was signed (not in the future, not more than a year ago).'; end if;
  select * into m from public.members x where x.id = p_member and x.society_id = soc for update;
  if not found then raise exception 'Person not found.'; end if;
  -- LG_07: the same sheet cannot be recorded twice for the same person (same reference, capital letters and spaces ignored). A new sheet has a new reference.
  if exists (select 1 from public.member_consent_requests r
              where r.society_id = soc and r.member_id = m.id and r.kind = 'paper'
                and lower(regexp_replace(coalesce(r.paper_ref, ''), '\s+', '', 'g')) = lower(regexp_replace(trim(p_form_ref), '\s+', '', 'g'))) then
    raise exception 'This sheet (%) was already recorded for this person. If it is a new sheet, use its own reference.', trim(p_form_ref);
  end if;
  if coalesce(m.is_head, false) then raise exception 'The head of family switches their own details on from the flat''s login.'; end if;
  case public.consent_is_minor(m.dob, m.age)
    when true then raise exception 'This person is under 18: a parent or guardian decides (name only).';
    when false then null;
    else raise exception 'Add this person''s date of birth or age first, so the society knows they are an adult.';
  end case;
  if 'mobile' = any (p_items) and nullif(trim(coalesce(m.mobile, '')), '') is null then raise exception 'There is no mobile number on file for this person.'; end if;
  if 'birthday' = any (p_items) and m.dob is null then raise exception 'There is no date of birth on file for this person.'; end if;
  if 'business' = any (p_items) and coalesce(m.occupation, m.business_name, m.office_address, m.office_phone) is null then
    raise exception 'There are no business details on file for this person.';
  end if;
  select u.email into label from auth.users u where u.id = auth.uid();
  select * into n from public.consent_notice();
  select array_agg(i order by array_position(array['name', 'mobile', 'birthday', 'business'], i)) into items from unnest(p_items) i;

  update public.member_consent_requests r set status = 'superseded' where r.society_id = soc and r.member_id = m.id and r.status in ('pending', 'agreed');
  insert into public.member_consent_requests (society_id, member_id, flat_id, member_name, kind, items_asked, items_agreed, status, language, notice_key, notice_version, notice_hash,
                                              created_by, created_by_label, decided_at, decided_txid, paper_ref, paper_date, recorded_by, recorded_by_label)
  values (soc, m.id, m.flat_id, m.name, 'paper', to_jsonb(items), to_jsonb(items), 'agreed', p_language, n.doc_key, n.version, n.sha256,
          auth.uid(), label, clock_timestamp(), txid_current(), trim(p_form_ref), p_form_date, auth.uid(), label)
  returning id into rid;
  update public.members set share_name = 'name' = any (items), share_mobile = 'mobile' = any (items), share_birthday = 'birthday' = any (items),
         share_business = 'business' = any (items), sharing_basis = 'adult_paper'
   where id = m.id and society_id = soc;
  return jsonb_build_object('ok', true, 'request_id', rid);
end $$;
revoke all on function public.record_paper_consent(uuid, text[], text, date, text) from public, anon;
grant execute on function public.record_paper_consent(uuid, text[], text, date, text) to authenticated;

-- Check: expect  yes / 1 / false / true
select 'new text in place (yes), original saved (1), anon cannot run it (false), signed-in logins can (true)' as check_name,
  concat_ws(' / ',
    case when pg_get_functiondef('public.record_paper_consent(uuid, text[], text, date, text)'::regprocedure) ~ 'was already recorded for this person' then 'yes' else 'NO' end,
    (select count(*)::text from public.zz_lg07_function_backup),
    has_function_privilege('anon', 'public.record_paper_consent(uuid, text[], text, date, text)', 'execute')::text,
    has_function_privilege('authenticated', 'public.record_paper_consent(uuid, text[], text, date, text)', 'execute')::text) as result;
