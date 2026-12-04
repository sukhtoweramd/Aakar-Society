-- Undo POLLS.sql. Deletes every poll, choice and vote (take a backup first if you want to keep them). Run sql-security/16_UNDO.sql first if 16_RESTORE_polls.sql was run.
drop function if exists public.poll_tally(uuid);
drop function if exists public.cast_poll_vote(uuid, uuid);
drop table if exists public.poll_votes;
drop table if exists public.poll_options;
drop table if exists public.polls;
drop function if exists public.poll_options_guard();
drop function if exists public.polls_guard();
select 'undone' as result;
