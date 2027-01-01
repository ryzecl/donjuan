-- Lock down direct table access: RLS everywhere, SELECT-only for user-owned tables via RPC writes.

DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'profiles',
    'periods',
    'categories',
    'schedules',
    'wishes',
    'plans',
    'transactions',
    'savings_entries',
    'forecast_inputs',
    'operation_receipts',
    'change_log'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_table);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
  END LOOP;

  FOREACH v_table IN ARRAY ARRAY[
    'profiles',
    'periods',
    'categories',
    'schedules',
    'wishes',
    'plans',
    'transactions',
    'savings_entries',
    'forecast_inputs'
  ]
  LOOP
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', v_table);
    EXECUTE format('DROP POLICY IF EXISTS %I_select_own ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE POLICY %I_select_own ON public.%I '
      'FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id)',
      v_table,
      v_table
    );
  END LOOP;
END;
$$;
