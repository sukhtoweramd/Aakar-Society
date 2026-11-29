-- LG_05 (29 Nov 2026) - society onboarding agreement (PR 4 of the terms / privacy / consent series). Run by hand in the Supabase SQL Editor,
-- test project ("aanganone") first, live after a full backup. Needs LG_01 (and LG_02 for the registry). Safe to run again. Undo: LG_05_UNDO.sql.
-- RUN THIS BEFORE the new LG_02_DOCS_SEED.sql (the seed publishes the onboarding agreement; the moment it is published the server refuses to create logins
-- and GO LIVE until the society owner has accepted, and this script is what lets a committee-role owner such as Aakar's accept it).
-- What changes (two functions only, no table, no data):
--   * the society OWNER (is_main_admin(): the society_admin membership, else the oldest committee login) can accept, and is shown, documents meant for 'society_admin',
--     even when the owner's membership role is 'committee' (the first society's owner is one). A committee login that is not the owner still cannot.
--   * accept_legal_document records the role 'society_admin' for such an acceptance (a document for the login's own role keeps the login's role, as before).
-- Everything else is exactly as LG_01 made it. The original text of both functions is first copied into zz_lg05_function_backup (a one-off copy, not society data).

do $$
begin
  if to_regprocedure('public.accept_legal_document(text, integer)') is null or to_regprocedure('public.my_legal_status()') is null then raise exception 'Run LG_01_LEGAL_TABLES.sql first.'; end if;
  if to_regprocedure('public.is_main_admin()') is null or to_regprocedure('public.active_society()') is null then raise exception 'Run the multi-tenant scripts first (is_main_admin() / active_society() missing).'; end if;
end $$;

-- 1. One-off copy of the two functions as they are now -------------------------------------------------------------------------------------
create table if not exists public.zz_lg05_function_backup (
  fn       text primary key,
  def      text not null,
  saved_at timestamptz not null default now()
);
alter table public.zz_lg05_function_backup enable row level security;       -- no policy: only the SQL Editor / server key can read it
revoke all on public.zz_lg05_function_backup from anon, authenticated;
grant select, insert, update, delete on public.zz_lg05_function_backup to service_role;

do $$
declare s text; d text;
begin
  foreach s in array array['public.accept_legal_document(text, integer)', 'public.my_legal_status()'] loop
    d := pg_get_functiondef(s::regprocedure);
    if d !~* 'is_main_admin' then      -- only the true original is saved: a function that already knows the owner is never saved over it
      insert into public.zz_lg05_function_backup (fn, def) values (s, d) on conflict (fn) do update set def = excluded.def, saved_at = now();
    end if;
  end loop;
end $$;

-- 2. Recording an acceptance: the owner may also accept documents for 'society_admin' ------------------------------------------------------------
create or replace function public.accept_legal_document(p_doc_key text, p_version integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_soc   uuid := (select public.active_society());
  v_role  text;
  v_flat  text;
  v_owner boolean;
  d       public.legal_documents;
  a       public.legal_acceptances;
begin
  if auth.uid() is null or v_soc is null then raise exception 'You are not signed in to a society.'; end if;
  select m.role, m.flat_id into v_role, v_flat from public.society_memberships m where m.user_id = auth.uid() and m.society_id = v_soc;
  if v_role is null then raise exception 'You are not signed in to a society.'; end if;
  v_owner := coalesce((select public.is_main_admin()), false);

  select * into d from public.legal_documents x where x.doc_key = p_doc_key and x.version = p_version;
  if not found then raise exception 'Unknown document or version.'; end if;
  if d.status <> 'published' then raise exception 'This document is not published yet.'; end if;
  if not (v_role = any (d.audience) or (v_owner and 'society_admin' = any (d.audience))) then raise exception 'This document is not meant for your login.'; end if;
  if p_version <> (select max(x.version) from public.legal_documents x where x.doc_key = p_doc_key and x.status = 'published') then
    raise exception 'A newer version of this document exists. Please read the new version.';
  end if;

  insert into public.legal_acceptances (society_id, user_id, login_label, role, flat_id, doc_key, version, doc_sha256)
  values (v_soc, auth.uid(), (select u.email from auth.users u where u.id = auth.uid()),
          case when v_role = any (d.audience) then v_role else 'society_admin' end, v_flat, d.doc_key, d.version, d.sha256)
  on conflict (society_id, user_id, doc_key, version) do nothing;

  select * into a from public.legal_acceptances x where x.society_id = v_soc and x.user_id = auth.uid() and x.doc_key = d.doc_key and x.version = d.version;
  return jsonb_build_object('doc_key', a.doc_key, 'version', a.version, 'accepted_at', a.accepted_at);
end $$;
revoke all on function public.accept_legal_document(text, integer) from public, anon;
grant execute on function public.accept_legal_document(text, integer) to authenticated, service_role;

-- 3. What this login still has to accept: the owner is also listed the documents for 'society_admin' ---------------------------------------------
create or replace function public.my_legal_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_soc   uuid := (select public.active_society());
  v_role  text;
  v_roles text[];
begin
  if auth.uid() is null or v_soc is null then return '[]'::jsonb; end if;
  select m.role into v_role from public.society_memberships m where m.user_id = auth.uid() and m.society_id = v_soc;
  if v_role is null then return '[]'::jsonb; end if;
  v_roles := array[v_role] || case when coalesce((select public.is_main_admin()), false) then array['society_admin'] else array[]::text[] end;
  return coalesce((
    select jsonb_agg(jsonb_build_object('doc_key', d.doc_key, 'version', d.version, 'title', d.title, 'required_at', d.required_at,
                                        'accepted', a.id is not null, 'accepted_at', a.accepted_at) order by d.doc_key)
      from public.legal_documents d
      left join public.legal_acceptances a
             on a.society_id = v_soc and a.user_id = auth.uid() and a.doc_key = d.doc_key and a.version = d.version
     where d.status = 'published' and d.audience && v_roles
       and d.version = (select max(x.version) from public.legal_documents x where x.doc_key = d.doc_key and x.status = 'published')
  ), '[]'::jsonb);
end $$;
revoke all on function public.my_legal_status() from public, anon;
grant execute on function public.my_legal_status() to authenticated, service_role;

-- 4. Check ---------------------------------------------------------------------------------------------------------------------------------
select 'both functions know the owner (expect yes / yes)' as what,
       case when pg_get_functiondef('public.accept_legal_document(text, integer)'::regprocedure) ~* 'is_main_admin' then 'yes' else 'NO' end || ' / ' ||
       case when pg_get_functiondef('public.my_legal_status()'::regprocedure) ~* 'is_main_admin' then 'yes' else 'NO' end as value
union all select 'original text saved for the undo (expect 2)', (select count(*)::text from public.zz_lg05_function_backup)
union all select 'anon can run them (expect false / false)', has_function_privilege('anon', 'public.accept_legal_document(text, integer)', 'execute')::text || ' / ' || has_function_privilege('anon', 'public.my_legal_status()', 'execute')::text
union all select 'onboarding documents published (0 until LG_02_DOCS_SEED.sql is run, then 1)', (select count(*)::text from public.legal_documents where status = 'published' and required_at = 'onboarding')
union all select 'onboarding acceptances so far', (select count(*)::text from public.legal_acceptances a join public.legal_documents d on d.doc_key = a.doc_key and d.version = a.version where d.required_at = 'onboarding');
