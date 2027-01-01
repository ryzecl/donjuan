BEGIN;
DO $$
DECLARE
  account_id uuid := gen_random_uuid();
  today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  category uuid;
  salary_id uuid;
  result jsonb;
  version_before bigint;
  request_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
  VALUES (account_id, 'authenticated', 'authenticated', account_id::text || '@example.invalid', now(), now());
  PERFORM set_config('request.jwt.claims', json_build_object('sub', account_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  PERFORM public.complete_onboarding(gen_random_uuid(), 'Uji gaji', 500000, 0, 'calendar', NULL, 'Asia/Jakarta', today - 10);
  SELECT id INTO STRICT category FROM public.categories WHERE name = 'Pendidikan';
  PERFORM public.save_plan(gen_random_uuid(), 'expense', 'Buku', 500000, today - 2, today - 2, 'wajib', NULL, category);
  PERFORM public.save_plan(gen_random_uuid(), 'expense', 'UKT', 2000000, today + 3, today + 3, 'wajib', NULL, category);
  PERFORM public.save_plan(gen_random_uuid(), 'expense', 'Di luar periode', 100000, today + 10, today + 10, 'wajib', NULL, category);
  result := public.save_plan(gen_random_uuid(), 'income', 'Gaji', 4500000, today - 1, NULL, NULL, 'gaji');
  salary_id := (result->'result_ids'->>'plan_id')::uuid;
  SELECT data_version INTO STRICT version_before FROM public.profiles WHERE user_id = account_id;
  FOR attempt IN 1..2 LOOP
    result := public.close_period(request_id, version_before, '[]', 0,
      jsonb_build_object('plan_id', salary_id, 'amount', 4500000), today + 10, today);
    ASSERT (result->'snapshot'->>'F')::bigint = 2500000, 'Incorrect free balance after rollover';
    ASSERT (result->'snapshot'->>'R')::bigint = 2500000, 'Incorrect expense scope';
    ASSERT (SELECT count(*) FROM public.transactions WHERE plan_id = salary_id) = 1, 'Salary must be settled once';
  END LOOP;
END;
$$;
ROLLBACK;
