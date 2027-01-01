BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  category uuid;
  wish uuid;
  plan uuid;
  result jsonb;
  relation text;
  remaining bigint;
BEGIN
  INSERT INTO auth.users (id, aud, role, email, created_at, updated_at)
    SELECT id, 'authenticated', 'authenticated', id::text || '@example.invalid', now(), now()
    FROM unnest(ARRAY[owner_id, other_id]) AS id;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  PERFORM public.complete_onboarding(gen_random_uuid(), 'Pengguna lain', 500000, 0, 'calendar', NULL, 'Asia/Jakarta', today);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  PERFORM public.complete_onboarding(gen_random_uuid(), 'Akun uji', 500000, 200000, 'calendar', NULL, 'Asia/Jakarta', today);
  SELECT id INTO STRICT category FROM public.categories WHERE name = 'Hiburan';
  result := public.save_wish(gen_random_uuid(), 'Mic', category, 350000);
  wish := (result->'result_ids'->>'wish_id')::uuid;
  result := public.allocate_wish(gen_random_uuid(), wish, today, 50000, true);
  plan := (result->'result_ids'->>'plan_id')::uuid;
  PERFORM public.settle_plan(gen_random_uuid(), plan, 350000, today, category, 'Beli mic', 50000, true);
  PERFORM public.save_schedule(gen_random_uuid(), 'Cicilan', 'installment', today, 10000, 'expense', 'wajib', NULL, category, 1, NULL, 30000, 3, 0, NULL, NULL);
  RESET ROLE;
  DELETE FROM auth.users WHERE id = owner_id;
  FOREACH relation IN ARRAY ARRAY['profiles','categories','periods','schedules','wishes','plans',
    'transactions','savings_entries','change_log','operation_receipts','forecast_inputs']
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', relation) INTO remaining USING owner_id;
    ASSERT remaining = 0, format('Data tersisa di %s', relation);
  END LOOP;
  ASSERT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = other_id AND opening_balance = 500000);
END;
$$;
ROLLBACK;
