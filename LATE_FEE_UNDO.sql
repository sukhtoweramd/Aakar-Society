-- Undo LATE_FEE.sql. Safe only while NO late fee has been approved or waived (the check below counts them and the script stops if any exist).
-- Late-fee bills are ordinary bills: cancel them in the app first if you really want to undo.
do $$ begin
  if exists (select 1 from public.bills where late_fee_for is not null or late_fee_waived > 0) then
    raise exception 'Late fees already exist (approved or waived). Not undone: cancel those bills first.';
  end if;
end $$;
drop index if exists public.bills_one_late_fee_per_month;
alter table public.bills drop column if exists late_fee_waive_note, drop column if exists late_fee_waived, drop column if exists late_fee_months, drop column if exists late_fee_for;
alter table public.billing_settings drop constraint if exists billing_settings_late_fee_check;
alter table public.billing_settings drop column if exists late_fee_grace_days, drop column if exists late_fee_fixed, drop column if exists late_fee_percent, drop column if exists late_fee_mode;
select 'undone' as result;
