begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.mk_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (p_id, p_name || '@users.invalid');
  insert into public.profiles (id, username, display_name_ar, must_change_password) values (p_id, p_name, 'مستخدم', false);
end $$;
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a1', 'closer');
select pg_temp.mk_user('00000000-0000-0000-0000-0000000000a3', 'cannot_close');
delete from public.user_capabilities
  where user_id = '00000000-0000-0000-0000-0000000000a3' and capability = 'periods.close';

-- 9. reopening.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.close_period('2027-01-01')$$, 'close January');
select lives_ok($$select public.close_period('2027-02-01')$$, 'close February');
select lives_ok($$select public.close_period('2027-03-01')$$, 'close March');
select throws_ok($$select public.close_period('2027-03-15')$$, '55006', null, 'closing a closed period fails');
select throws_ok($$select public.reopen_period('2027-01-01', 'fix')$$, '55006', null, 'only the latest closed period reopens (January)');
select throws_ok($$select public.reopen_period('2027-02-01', 'fix')$$, '55006', null, 'only the latest closed period reopens (February)');
select throws_ok($$select public.reopen_period('2027-03-01', null)$$, '22023', null, 'reopening needs a reason');
select throws_ok($$select public.reopen_period('2027-03-01', '  ')$$, '22023', null, 'a blank reason is not a reason');
select throws_ok($$select public.reopen_period('2027-04-01', 'fix')$$, '55006', null, 'an open or unknown period cannot be reopened');
select lives_ok($$select public.reopen_period('2027-03-01', 'late supplier bill')$$, 'the latest closed period reopens with a reason');
select is((select state from public.accounting_periods where period_month = '2027-03-01'), 'open', 'March is open again');
select lives_ok($$select public.reopen_period('2027-02-01', 'second step back')$$, 'February is now the latest closed period');
reset role;

update public.accounting_periods set distribution_finalised = true where period_month = '2027-01-01';
update public.accounting_periods set state = 'open', closed_at = null where period_month = '2027-02-01';
update public.accounting_periods set state = 'closed', closed_at = now() where period_month = '2027-01-01';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.reopen_period('2027-01-01', 'fix')$$, '55006', null, 'a finalised distribution blocks reopening');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.close_period('2027-05-01')$$, '42501', null, 'closing needs periods.close');
select throws_ok($$select public.reopen_period('2027-01-01', 'fix')$$, '42501', null, 'reopening needs periods.close');
reset role;

-- 10. split_by_shares.
select is(public.split_by_shares(10000000, '{1,1,1}'), '{3333334,3333333,3333333}'::bigint[], '100,000.00 split 1:1:1');
select is(public.split_by_shares(-10000000, '{1,1,1}'), '{-3333334,-3333333,-3333333}'::bigint[], 'a loss splits the same way');
select is(public.split_by_shares(100, '{1,2,3}'), '{17,33,50}'::bigint[], 'unequal shares');
select is(public.split_by_shares(2, '{1,1,1}'), '{1,1,0}'::bigint[], 'total smaller than the number of partners');
select is(public.split_by_shares(1, '{1,1,1}'), '{1,0,0}'::bigint[], 'ties go to partner order');
select is(public.split_by_shares(-1, '{1,1,1}'), '{-1,0,0}'::bigint[], 'ties go to partner order for losses too');
select is(public.split_by_shares(0, '{1,1,1}'), '{0,0,0}'::bigint[], 'zero splits to zeros');
select is(public.split_by_shares(5, '{1}'), '{5}'::bigint[], 'a single partner takes everything');
select is(public.split_by_shares(9223372036854775807, '{1,1,1}'), '{3074457345618258603,3074457345618258602,3074457345618258602}'::bigint[],
  'no overflow at the largest bigint');
select is((select count(*) from generate_series(-3000, 3000) t,
    (values ('{1,1,1}'::int[]), ('{1,2,3}'), ('{5,3,2,7}'), ('{1}'), ('{3,3}'), ('{1000,1,1}')) s(sh)
  where (select sum(x) from unnest(public.split_by_shares(t, s.sh)) x) <> t), 0::bigint,
  'parts always sum exactly to the total (positive, negative, zero)');
select throws_ok($$select public.split_by_shares(100, '{}')$$, '22023', null, 'empty shares rejected');
select throws_ok($$select public.split_by_shares(100, '{1,0}')$$, '22023', null, 'zero share rejected');
select throws_ok($$select public.split_by_shares(100, '{1,-1}')$$, '22023', null, 'negative share rejected');

select * from finish();
rollback;
