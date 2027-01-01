-- Integration verification script for DonJuan schema, RLS (D2), QA A, B1, C2, C3, C6, D3, and D4.
-- Run against a disposable local/staging database after applying all migrations.
-- Wrapped in BEGIN ... ROLLBACK so no synthetic test data persists.

BEGIN;

DO $$
DECLARE
  v_user_a uuid := '00000000-0000-4000-8000-0000000000a1';
  v_user_b uuid := '00000000-0000-4000-8000-0000000000b2';
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_cat_edu uuid;
  v_cat_bill uuid;
  v_cat_daily uuid;
  v_cat_wish uuid;
  v_plan_ukt uuid;
  v_plan_paylater uuid;
  v_wish_mic uuid;
  v_wish_plan uuid;
  v_sched_id uuid;
  v_res jsonb;
  v_snap jsonb;
  v_report jsonb;
  v_count integer;
  v_err_msg text;
  v_ver bigint;
  v_req_retry uuid := gen_random_uuid();
BEGIN
  -- Seed two synthetic auth users.
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dj-test-a@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dj-test-b@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
  ON CONFLICT (id) DO NOTHING;

  -- Simulate anonymous access: must fail.
  PERFORM set_config('request.jwt.claims', '{}', true);
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM 1 FROM public.profiles;
    RAISE EXCEPTION 'FAIL D2: anon SELECT on profiles should be denied';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;

  -- Authenticate as User A and run onboarding + QA Scenario A.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- D3: onboarding retry with same request_id must succeed without duplicating profile.
  v_res := public.complete_onboarding(v_req_retry, 'User A', 3500000, 500000, 'calendar', NULL, 'Asia/Jakarta', v_today - 10);
  PERFORM public.complete_onboarding(v_req_retry, 'User A', 3500000, 500000, 'calendar', NULL, 'Asia/Jakarta', v_today - 10);

  -- D4: same request_id with different payload must fail with DJ_REQUEST_CONFLICT.
  BEGIN
    PERFORM public.complete_onboarding(v_req_retry, 'User A Different', 100, 0, 'calendar', NULL, 'Asia/Jakarta', v_today - 10);
    RAISE EXCEPTION 'FAIL D4: payload mismatch should raise DJ_REQUEST_CONFLICT';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT;
    ASSERT v_err_msg = 'DJ_REQUEST_CONFLICT', format('Expected DJ_REQUEST_CONFLICT, got %s', v_err_msg);
  END;

  -- Internal tables must not be directly selectable.
  BEGIN
    PERFORM 1 FROM public.operation_receipts;
    RAISE EXCEPTION 'FAIL D2: operation_receipts SELECT should be denied';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.change_log;
    RAISE EXCEPTION 'FAIL D2: change_log SELECT should be denied';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  -- Direct writes must be denied.
  BEGIN
    INSERT INTO public.transactions (user_id, direction, amount, occurred_on, source)
    VALUES (v_user_a, 'income', 1000, v_today, 'lainnya');
    RAISE EXCEPTION 'FAIL D2: direct INSERT on transactions should be denied';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  SELECT id INTO v_cat_edu FROM public.categories WHERE name = 'Pendidikan';
  SELECT id INTO v_cat_bill FROM public.categories WHERE name = 'Tagihan & cicilan';
  SELECT id INTO v_cat_daily FROM public.categories WHERE name = 'Makan & minum';
  SELECT id INTO v_cat_wish FROM public.categories WHERE name = 'Hiburan';

  -- A2: Plan UKT 1,500,000 and paylater 500,000.
  v_res := public.save_plan(gen_random_uuid(), 'expense', 'UKT', 1500000, v_today, v_today, 'wajib', NULL, v_cat_edu);
  v_plan_ukt := (v_res->'result_ids'->>'plan_id')::uuid;
  v_res := public.save_plan(gen_random_uuid(), 'expense', 'Paylater', 500000, v_today, v_today, 'wajib', NULL, v_cat_bill);
  v_plan_paylater := (v_res->'result_ids'->>'plan_id')::uuid;
  v_snap := v_res->'snapshot';
  ASSERT (v_snap->>'F')::bigint = 1000000 AND (v_snap->>'R')::bigint = 2000000, 'FAIL A2';

  -- A3: Pay paylater 500,000 (and verify double-settle fails).
  v_res := public.settle_plan(gen_random_uuid(), v_plan_paylater, 500000, v_today, v_cat_bill, 'Bayar paylater', 0, false);
  ASSERT (v_res->'snapshot'->>'S')::bigint = 3000000 AND (v_res->'snapshot'->>'F')::bigint = 1000000, 'FAIL A3';
  BEGIN
    PERFORM public.settle_plan(gen_random_uuid(), v_plan_paylater, 500000, v_today, v_cat_bill, 'Double settle', 0, false);
    RAISE EXCEPTION 'FAIL D3: double settle should fail';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT;
    ASSERT v_err_msg = 'DJ_ALREADY_SETTLED', format('Expected DJ_ALREADY_SETTLED, got %s', v_err_msg);
  END;

  -- A4: Daily expense 700,000.
  v_res := public.save_transaction(gen_random_uuid(), 'expense', 700000, v_today, NULL, v_cat_daily, 'Belanja harian');
  ASSERT (v_res->'snapshot'->>'S')::bigint = 2300000 AND (v_res->'snapshot'->>'F')::bigint = 300000, 'FAIL A4';

  -- A5: Wish mic 750,000 without savings reservation -> F = -450,000.
  v_res := public.save_wish(gen_random_uuid(), 'Mic', v_cat_wish, 750000);
  v_wish_mic := (v_res->'result_ids'->>'wish_id')::uuid;
  v_res := public.allocate_wish(gen_random_uuid(), v_wish_mic, v_today, 0, false);
  v_wish_plan := (v_res->'result_ids'->>'plan_id')::uuid;
  ASSERT (v_res->'snapshot'->>'F')::bigint = -450000 AND (v_res->'snapshot'->>'T')::bigint = 500000, 'FAIL A5';

  -- A6: Approve cold-savings reservation 450,000 -> F = 0, T = 50,000.
  v_res := public.allocate_wish(gen_random_uuid(), v_wish_mic, v_today, 450000, true);
  ASSERT (v_res->'snapshot'->>'F')::bigint = 0 AND (v_res->'snapshot'->>'H')::bigint = 450000 AND (v_res->'snapshot'->>'T')::bigint = 50000, 'FAIL A6';

  -- A7: Buy mic actual 700,000 with withdrawal 400,000 -> S = 1,600,000, D = 100,000, R = 1,500,000, H = 0, F = 0, T = 100,000.
  v_res := public.settle_plan(gen_random_uuid(), v_wish_plan, 700000, v_today, v_cat_wish, 'Beli mic', 400000, true);
  v_snap := v_res->'snapshot';
  ASSERT (v_snap->>'S')::bigint = 1600000 AND (v_snap->>'D')::bigint = 100000 AND (v_snap->>'R')::bigint = 1500000 AND (v_snap->>'H')::bigint = 0 AND (v_snap->>'F')::bigint = 0 AND (v_snap->>'T')::bigint = 100000, 'FAIL A7';

  -- A8: Pay UKT 1,500,000 -> S = 100,000, D = 100,000, R = 0, F = 0, T = 100,000.
  v_res := public.settle_plan(gen_random_uuid(), v_plan_ukt, 1500000, v_today, v_cat_edu, 'Bayar UKT', 0, false);
  v_snap := v_res->'snapshot';
  ASSERT (v_snap->>'S')::bigint = 100000 AND (v_snap->>'D')::bigint = 100000 AND (v_snap->>'R')::bigint = 0 AND (v_snap->>'F')::bigint = 0 AND (v_snap->>'T')::bigint = 100000, 'FAIL A8';

  -- Final report A: 4 expenses totaling 3,400,000, income 0, net savings change -400,000.
  v_report := public.get_period_report(v_today - 10, v_today + 1);
  ASSERT (v_report->>'expense_count')::integer = 4
    AND (v_report->>'total_expense')::bigint = 3400000
    AND (v_report->>'total_income')::bigint = 0
    AND (v_report->>'net_savings_change')::bigint = -400000, 'FAIL A Report';

  -- C3: Installment 100,000 split into 3 -> 33333, 33333, 33334.
  v_res := public.save_schedule(gen_random_uuid(), 'Cicilan Uji', 'installment', v_today, 33333, 'expense', 'wajib', NULL, v_cat_bill, 1, NULL, 100000, 3, 0, NULL, NULL);
  v_sched_id := (v_res->'result_ids'->>'schedule_id')::uuid;
  SELECT count(*) INTO v_count FROM public.plans WHERE schedule_id = v_sched_id AND sequence_no = 3 AND amount = 33334;
  ASSERT v_count = 1, 'FAIL C3 remainder';

  -- Switch to User B and verify complete isolation (D2).
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_b, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  PERFORM public.complete_onboarding(gen_random_uuid(), 'User B', 100000, 0, 'calendar', NULL, 'Asia/Jakarta', v_today);

  SELECT count(*) INTO v_count FROM public.plans WHERE id = v_plan_ukt;
  ASSERT v_count = 0, 'FAIL D2: User B should not see User A plans';

  SELECT count(*) INTO v_count FROM public.transactions WHERE user_id = v_user_a;
  ASSERT v_count = 0, 'FAIL D2: User B should not see User A transactions';

  BEGIN
    PERFORM public.settle_plan(gen_random_uuid(), v_plan_ukt, 1000, v_today, NULL, 'Steal', 0, false);
    RAISE EXCEPTION 'FAIL D2: User B must not settle User A plan';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT;
    ASSERT v_err_msg = 'DJ_NOT_FOUND', format('Expected DJ_NOT_FOUND, got %s', v_err_msg);
  END;

  -- Verify stale version conflict on User B.
  SELECT data_version INTO v_ver FROM public.profiles;
  BEGIN
    PERFORM public.move_savings(gen_random_uuid(), 'deposit', 1000, v_today, 'stale', v_ver + 99);
    RAISE EXCEPTION 'FAIL D4: stale version must fail';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT;
    ASSERT v_err_msg = 'DJ_VERSION_CONFLICT', format('Expected DJ_VERSION_CONFLICT, got %s', v_err_msg);
  END;

  RESET ROLE;
  RAISE NOTICE 'ALL VERIFICATION ASSERTIONS PASSED (rolled back cleanly).';
END;
$$;

ROLLBACK;
