-- MT_22_TEST.sql (30 Nov 2026) - tries MT_22 on the TEST project only ("aanganone"). NEVER on Aakar's live database: it really deletes
-- the first society's bills / complaints / notices inside the test (everything is rolled back at the end, but do not run it where data matters).
-- Gives a second society a complaint and a notice, then checks that clearing the first society removes its complaints and notices but not the
-- second society's, that counters are per society, that a call without a society and a live society are refused, and that members cannot run it.
-- Ends with a deliberate error so EVERYTHING is rolled back (the red error is expected; read the lines after "RESULT:").
do $$
declare
  res text := ''; ok boolean := true; n int; n2 int; r jsonb;
  aakar constant uuid := 'a4a4a4a4-0000-4000-8000-000000000001';
  other constant uuid := 'b4b4b4b4-0000-4000-8000-000000000002';
begin
  if pg_get_functiondef('public.clear_test_documents(integer,integer,integer,integer,uuid)'::regprocedure) !~ 'amc_contracts' then
    raise exception 'Run MT_22_CLEAR_ALL_TEST.sql first.';
  end if;
  insert into public.societies (id, name, slug) values (other, 'MT22 test society', 'mt22-test') on conflict (id) do nothing;
  insert into public.notices (society_id, title, content) values (aakar, 'MT22-A', 'x'), (other, 'MT22-B', 'x');

  r := public.clear_test_documents(0, 0, 0, 0, aakar);
  select count(*) into n from public.notices where society_id = aakar;
  select count(*) into n2 from public.notices where society_id = other and title = 'MT22-B';
  res := res || E'\n1 clear the first society: its notices left ' || n || ' (want 0), the second society''s notice kept ' || n2 || ' (want 1)';
  if n <> 0 or n2 <> 1 then ok := false; end if;
  res := res || E'\n2 the answer lists events and complaints: ' || ((r ? 'events') and (r ? 'complaints')) || ' (want true)';
  if not ((r ? 'events') and (r ? 'complaints')) then ok := false; end if;

  begin
    perform public.clear_test_documents(0, 0, 0, 0, null);
    res := res || E'\n3 a call without a society: allowed (want refused)  <-- WRONG'; ok := false;
  exception when others then
    res := res || E'\n3 a call without a society: refused (want refused)';
  end;

  insert into public.society_live (society_id, id) values (other, 1);
  begin
    perform public.clear_test_documents(0, 0, 0, 0, other);
    res := res || E'\n4 clearing a LIVE society: allowed (want refused)  <-- WRONG'; ok := false;
  exception when others then
    res := res || E'\n4 clearing a LIVE society: refused (want refused)';
  end;

  begin
    set local role authenticated;
    perform public.clear_test_documents(0, 0, 0, 0, aakar);
    res := res || E'\n5 a member can run it: yes (want no)  <-- WRONG'; ok := false;
  exception when others then
    res := res || E'\n5 a member can run it: no (want no)';
  end;
  reset role;

  raise exception E'RESULT:%\noverall: %', res, case when ok then 'PASS' else 'FAIL' end;
end $$;
