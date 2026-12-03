-- LG_02_DOCS_SEED.sql - GENERATED from lib/legalDocs.ts by `npx tsx scripts/legalSeed.ts`. Do not edit by hand: change the text in lib/legalDocs.ts and generate again.
-- Run by hand in the Supabase SQL Editor AFTER LG_01_LEGAL_TABLES.sql. Safe to run again. Changes no society data: it only fills the registry of documents.
-- A PUBLISHED version is never changed: if its hash differs from what is stored, the script stops and tells you to add a new version instead.
-- Drafts can be updated. Documents that are not listed here are left alone.
do $$
declare
  r record; cur record;
begin
  if to_regclass('public.legal_documents') is null then
    raise exception 'Run LG_01_LEGAL_TABLES.sql first (public.legal_documents is missing).';
  end if;
  for r in
    select * from (values
  ('society-privacy-notice', 1, 'published', 'Society Privacy Notice', array['society_admin', 'committee', 'flat', 'tenant']::text[], 'first_login', '86efa09d1115784cf879f780ff9a053b12aa275e5dc9f2a39e5b6bc1b3d9810f'),
  ('society-privacy-notice', 2, 'published', 'Society Privacy Notice', array['society_admin', 'committee', 'flat', 'tenant']::text[], 'first_login', 'ae578ef19f718feda10e5dba44a171aff3251e646d2a9bdac61c78ca56f32ee3'),
  ('society-privacy-notice', 3, 'published', 'Society Privacy Notice', array['society_admin', 'committee', 'flat', 'tenant']::text[], 'first_login', '225f47f1e04cf5f93b569a35f87e8f93a5f65adb6a45b212ec33eb0c0841442e'),
  ('application-terms', 1, 'published', 'Application Terms', array['society_admin', 'committee', 'flat', 'tenant']::text[], 'first_login', 'c3520bc6db48f35cae9ec24064312bdad74573bfa33fa39c1e2ea948e643b7ac'),
  ('society-onboarding-agreement', 1, 'published', 'Society Onboarding Agreement', array['society_admin']::text[], 'onboarding', '409500f1150be775dc9358d588a4e88778355656956aa2487e1fe7fdb68d12fb'),
  ('society-service-agreement', 1, 'published', 'Society Service Agreement', array['society_admin']::text[], 'onboarding', 'd0b40b15f7ba8b9116e5801d673c93825c5cf4cfd04288b19e24db065874184c'),
  ('data-processing-agreement', 1, 'published', 'Data Processing Agreement', array['society_admin']::text[], 'onboarding', '79fd013e66cc91360cdab50bef50af2bd3667051277aa8930a40dfa7e0985fcb')
    ) as t(doc_key, version, status, title, audience, required_at, sha256)
  loop
    select * into cur from public.legal_documents d where d.doc_key = r.doc_key and d.version = r.version;
    if found and cur.status in ('published', 'retired') and cur.sha256 is distinct from r.sha256 then
      raise exception 'Document % version % is already % and its text changed. A published version is never edited: add version % instead.', r.doc_key, r.version, cur.status, r.version + 1;
    end if;
    insert into public.legal_documents (doc_key, version, status, title, audience, required_at, sha256)
    values (r.doc_key, r.version, r.status, r.title, r.audience, r.required_at, r.sha256)
    on conflict (doc_key, version) do update
      set status = excluded.status, title = excluded.title, audience = excluded.audience, required_at = excluded.required_at, sha256 = excluded.sha256;
  end loop;
end $$;

-- Check: the registry as it is now (compare with lib/legalDocs.ts: same keys, versions, statuses and hashes).
select doc_key, version, status, required_at, audience, left(sha256, 12) as hash_start from public.legal_documents order by doc_key, version;
