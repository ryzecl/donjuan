-- Plan, schedule, wish, settlement, and atomic period-closing RPC operations.

CREATE OR REPLACE FUNCTION public.save_plan(
  p_request_id uuid,
  p_direction text,
  p_name text,
  p_amount bigint,
  p_target_on date,
  p_due_on date DEFAULT NULL,
  p_group_kind text DEFAULT NULL,
  p_source text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_existing public.plans%ROWTYPE;
  v_name text := btrim(COALESCE(p_name, ''));
  v_target date := COALESCE(p_due_on, p_target_on);
  v_plan_id uuid;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'direction', p_direction,
    'name', v_name,
    'amount', p_amount,
    'target_on', v_target,
    'due_on', p_due_on,
    'group_kind', p_group_kind,
    'source', p_source,
    'category_id', p_category_id,
    'plan_id', p_plan_id,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_plan', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 100 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'name'));
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'amount'));
  END IF;

  IF v_target IS NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'target_on'));
  END IF;

  IF p_direction = 'income' THEN
    IF p_source IS NULL OR p_source NOT IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'source'));
    END IF;
  ELSIF p_direction = 'expense' THEN
    IF p_group_kind NOT IN ('wajib', 'subscription', 'needs') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'group_kind'));
    END IF;
    IF p_group_kind IN ('wajib', 'subscription') AND p_due_on IS NULL THEN
      PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'due_on'));
    END IF;
    IF p_category_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.categories WHERE user_id = v_uid AND id = p_category_id
    ) THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
    END IF;
  ELSE
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'direction'));
  END IF;

  IF p_plan_id IS NULL THEN
    INSERT INTO public.plans (
      user_id, direction, name, source, category_id, group_kind, amount, target_on, due_on, status
    )
    VALUES (
      v_uid, p_direction, v_name,
      CASE WHEN p_direction = 'income' THEN p_source ELSE NULL END,
      CASE WHEN p_direction = 'expense' THEN p_category_id ELSE NULL END,
      CASE WHEN p_direction = 'expense' THEN p_group_kind ELSE NULL END,
      p_amount, v_target, p_due_on, 'open'
    )
    RETURNING id INTO v_plan_id;
  ELSE
    SELECT * INTO v_existing FROM public.plans WHERE user_id = v_uid AND id = p_plan_id FOR UPDATE;
    IF NOT FOUND THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'plan'));
    END IF;
    IF v_existing.status <> 'open' THEN
      PERFORM private.raise_app_error('DJ_ALREADY_SETTLED', jsonb_build_object('plan_id', p_plan_id));
    END IF;
    UPDATE public.plans
    SET name = v_name,
        source = CASE WHEN direction = 'income' THEN p_source ELSE NULL END,
        category_id = CASE WHEN direction = 'expense' THEN p_category_id ELSE NULL END,
        group_kind = CASE WHEN direction = 'expense' THEN COALESCE(v_existing.group_kind, p_group_kind) ELSE NULL END,
        amount = p_amount,
        target_on = v_target,
        due_on = p_due_on,
        reserved_savings = LEAST(reserved_savings, p_amount)
    WHERE user_id = v_uid AND id = p_plan_id;
    v_plan_id := p_plan_id;
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('plan_id', v_plan_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_plan', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_plan(
  p_request_id uuid,
  p_plan_id uuid,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'plan_id', p_plan_id,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'cancel_plan', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_plan FROM public.plans WHERE user_id = v_uid AND id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'plan'));
  END IF;
  IF v_plan.status <> 'open' THEN
    PERFORM private.raise_app_error('DJ_ALREADY_SETTLED', jsonb_build_object('plan_id', p_plan_id));
  END IF;

  UPDATE public.plans
  SET status = 'cancelled',
      reserved_savings = 0,
      approved_at = NULL,
      cancelled_at = pg_catalog.now()
  WHERE user_id = v_uid AND id = p_plan_id;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('plan_id', p_plan_id);
  PERFORM private.log_change(
    v_uid, 'plan', p_plan_id, 'cancel',
    jsonb_build_object('status', v_plan.status, 'reserved_savings', v_plan.reserved_savings),
    jsonb_build_object('status', 'cancelled', 'reserved_savings', 0),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'cancel_plan', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.save_schedule(
  p_request_id uuid,
  p_name text,
  p_kind text,
  p_first_due_on date,
  p_default_amount bigint,
  p_direction text DEFAULT 'expense',
  p_group_kind text DEFAULT NULL,
  p_source text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_interval_months integer DEFAULT 1,
  p_until_on date DEFAULT NULL,
  p_total_amount bigint DEFAULT NULL,
  p_installment_count integer DEFAULT NULL,
  p_prior_paid_count integer DEFAULT 0,
  p_custom_amounts bigint[] DEFAULT NULL,
  p_materialize_until date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_schedule public.schedules%ROWTYPE;
  v_name text := btrim(COALESCE(p_name, ''));
  v_schedule_id uuid;
  v_anchor_day integer;
  v_seq integer;
  v_due date;
  v_amount bigint;
  v_base_amount bigint;
  v_remainder bigint;
  v_custom_sum bigint := 0;
  v_prior integer := COALESCE(p_prior_paid_count, 0);
  v_mat_until date;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'name', v_name,
    'kind', p_kind,
    'first_due_on', p_first_due_on,
    'default_amount', p_default_amount,
    'direction', p_direction,
    'group_kind', p_group_kind,
    'source', p_source,
    'category_id', p_category_id,
    'interval_months', p_interval_months,
    'until_on', p_until_on,
    'total_amount', p_total_amount,
    'installment_count', p_installment_count,
    'prior_paid_count', v_prior,
    'custom_amounts', p_custom_amounts,
    'materialize_until', p_materialize_until
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_schedule', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 100 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'name'));
  END IF;
  IF p_kind NOT IN ('recurring', 'installment') THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'kind'));
  END IF;
  IF p_first_due_on IS NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'first_due_on'));
  END IF;
  IF p_interval_months IS NULL OR p_interval_months < 1 OR p_interval_months > 120 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'interval_months'));
  END IF;

  IF p_direction = 'expense' THEN
    IF p_group_kind NOT IN ('wajib', 'subscription', 'needs') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'group_kind'));
    END IF;
    IF p_category_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.categories WHERE user_id = v_uid AND id = p_category_id
    ) THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
    END IF;
  ELSIF p_direction = 'income' THEN
    IF p_kind <> 'recurring' OR p_source NOT IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'source'));
    END IF;
  ELSE
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'direction'));
  END IF;

  IF p_kind = 'installment' THEN
    IF p_total_amount IS NULL OR p_total_amount <= 0 OR p_installment_count IS NULL OR p_installment_count < 2 OR p_installment_count > 240 THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'installment'));
    END IF;
    IF v_prior < 0 OR v_prior >= p_installment_count THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'prior_paid_count'));
    END IF;

    IF p_custom_amounts IS NOT NULL THEN
      IF pg_catalog.array_length(p_custom_amounts, 1) <> p_installment_count THEN
        PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'custom_amounts'));
      END IF;
      FOR v_seq IN 1..p_installment_count LOOP
        IF p_custom_amounts[v_seq] IS NULL OR p_custom_amounts[v_seq] <= 0 THEN
          PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'custom_amounts'));
        END IF;
        v_custom_sum := v_custom_sum + p_custom_amounts[v_seq];
      END LOOP;
      IF v_custom_sum <> p_total_amount THEN
        PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'custom_amounts_sum'));
      END IF;
      v_base_amount := p_custom_amounts[1];
    ELSE
      v_base_amount := p_total_amount / p_installment_count;
      v_remainder := p_total_amount - (v_base_amount * p_installment_count);
    END IF;

    INSERT INTO public.schedules (
      user_id, name, direction, group_kind, category_id, kind,
      first_due_on, interval_months, default_amount, total_amount, installment_count, prior_paid_count
    )
    VALUES (
      v_uid, v_name, 'expense', p_group_kind, p_category_id, 'installment',
      p_first_due_on, p_interval_months, v_base_amount, p_total_amount, p_installment_count, v_prior
    )
    RETURNING id INTO v_schedule_id;

    v_anchor_day := EXTRACT(DAY FROM p_first_due_on)::integer;
    FOR v_seq IN 1..p_installment_count LOOP
      v_due := private.add_months_clamped(p_first_due_on, (v_seq - 1) * p_interval_months, v_anchor_day);
      IF p_custom_amounts IS NOT NULL THEN
        v_amount := p_custom_amounts[v_seq];
      ELSE
        v_amount := v_base_amount + CASE WHEN v_seq = p_installment_count THEN v_remainder ELSE 0 END;
      END IF;

      INSERT INTO public.plans (
        user_id, direction, name, category_id, group_kind, amount, target_on, due_on, status, schedule_id, sequence_no
      )
      VALUES (
        v_uid, 'expense',
        v_name || ' (' || v_seq || '/' || p_installment_count || ')',
        p_category_id, p_group_kind, v_amount, v_due, v_due,
        CASE WHEN v_seq <= v_prior THEN 'prior_paid' ELSE 'open' END,
        v_schedule_id, v_seq
      );
    END LOOP;
  ELSE
    IF p_default_amount IS NULL OR p_default_amount <= 0 THEN
      PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'default_amount'));
    END IF;

    INSERT INTO public.schedules (
      user_id, name, direction, group_kind, source, category_id, kind,
      first_due_on, interval_months, until_on, default_amount
    )
    VALUES (
      v_uid, v_name, p_direction,
      CASE WHEN p_direction = 'expense' THEN p_group_kind ELSE NULL END,
      CASE WHEN p_direction = 'income' THEN p_source ELSE NULL END,
      CASE WHEN p_direction = 'expense' THEN p_category_id ELSE NULL END,
      'recurring', p_first_due_on, p_interval_months, p_until_on, p_default_amount
    )
    RETURNING * INTO v_schedule;
    v_schedule_id := v_schedule.id;

    v_mat_until := COALESCE(
      p_materialize_until,
      private.add_months_clamped(GREATEST(p_first_due_on, private.local_today(v_profile.timezone)), 3, EXTRACT(DAY FROM p_first_due_on)::integer)
    );
    PERFORM private.materialize_schedule_internal(v_uid, v_schedule, v_mat_until);
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('schedule_id', v_schedule_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_schedule', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.update_schedule(
  p_request_id uuid,
  p_schedule_id uuid,
  p_name text,
  p_default_amount bigint,
  p_category_id uuid DEFAULT NULL,
  p_until_on date DEFAULT NULL,
  p_from_sequence_no integer DEFAULT 1,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_schedule public.schedules%ROWTYPE;
  v_name text := btrim(COALESCE(p_name, ''));
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'schedule_id', p_schedule_id,
    'name', v_name,
    'default_amount', p_default_amount,
    'category_id', p_category_id,
    'until_on', p_until_on,
    'from_sequence_no', p_from_sequence_no,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'update_schedule', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_schedule FROM public.schedules WHERE user_id = v_uid AND id = p_schedule_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'schedule'));
  END IF;

  IF p_default_amount IS NULL OR p_default_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'default_amount'));
  END IF;

  UPDATE public.schedules
  SET name = v_name,
      default_amount = p_default_amount,
      category_id = CASE WHEN direction = 'expense' THEN COALESCE(p_category_id, category_id) ELSE NULL END,
      until_on = p_until_on
  WHERE user_id = v_uid AND id = p_schedule_id;

  UPDATE public.plans
  SET name = CASE WHEN v_schedule.kind = 'installment' THEN v_name || ' (' || sequence_no || '/' || v_schedule.installment_count || ')' ELSE v_name END,
      amount = p_default_amount,
      category_id = CASE WHEN direction = 'expense' THEN COALESCE(p_category_id, category_id) ELSE NULL END
  WHERE user_id = v_uid
    AND schedule_id = p_schedule_id
    AND status = 'open'
    AND sequence_no >= GREATEST(COALESCE(p_from_sequence_no, 1), 1);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('schedule_id', p_schedule_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'update_schedule', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.stop_schedule(
  p_request_id uuid,
  p_schedule_id uuid,
  p_stop_on date DEFAULT NULL,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_schedule public.schedules%ROWTYPE;
  v_stop_date date;
  v_cancelled integer;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_stop_date := COALESCE(p_stop_on, private.local_today(v_profile.timezone));

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'schedule_id', p_schedule_id,
    'stop_on', v_stop_date,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'stop_schedule', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_schedule FROM public.schedules WHERE user_id = v_uid AND id = p_schedule_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'schedule'));
  END IF;

  UPDATE public.schedules SET stopped_on = v_stop_date WHERE user_id = v_uid AND id = p_schedule_id;

  -- Keep past overdue open items and settled history; cancel only future unpaid occurrences.
  UPDATE public.plans
  SET status = 'cancelled',
      reserved_savings = 0,
      approved_at = NULL,
      cancelled_at = pg_catalog.now()
  WHERE user_id = v_uid
    AND schedule_id = p_schedule_id
    AND status = 'open'
    AND target_on >= v_stop_date;

  GET DIAGNOSTICS v_cancelled = ROW_COUNT;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('schedule_id', p_schedule_id, 'cancelled_count', v_cancelled);
  PERFORM private.store_receipt(v_uid, p_request_id, 'stop_schedule', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.materialize_recurring_plans(
  p_until_on date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_schedule public.schedules%ROWTYPE;
  v_total_inserted integer := 0;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  IF p_until_on IS NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'until_on'));
  END IF;

  FOR v_schedule IN
    SELECT * FROM public.schedules
    WHERE user_id = v_uid AND kind = 'recurring' AND stopped_on IS NULL
  LOOP
    v_total_inserted := v_total_inserted + private.materialize_schedule_internal(v_uid, v_schedule, p_until_on);
  END LOOP;

  RETURN jsonb_build_object('inserted_count', v_total_inserted);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_wish(
  p_request_id uuid,
  p_name text,
  p_category_id uuid,
  p_estimated_amount bigint,
  p_note text DEFAULT NULL,
  p_wish_id uuid DEFAULT NULL,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_wish public.wishes%ROWTYPE;
  v_name text := btrim(COALESCE(p_name, ''));
  v_wish_id uuid;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'name', v_name,
    'category_id', p_category_id,
    'estimated_amount', p_estimated_amount,
    'note', NULLIF(btrim(COALESCE(p_note, '')), ''),
    'wish_id', p_wish_id,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_wish', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 100 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'name'));
  END IF;
  IF p_estimated_amount IS NULL OR p_estimated_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'estimated_amount'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE user_id = v_uid AND id = p_category_id) THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
  END IF;

  IF p_wish_id IS NULL THEN
    INSERT INTO public.wishes (user_id, name, category_id, estimated_amount, state, note)
    VALUES (v_uid, v_name, p_category_id, p_estimated_amount, 'available', NULLIF(btrim(COALESCE(p_note, '')), ''))
    RETURNING id INTO v_wish_id;
  ELSE
    SELECT * INTO v_wish FROM public.wishes WHERE user_id = v_uid AND id = p_wish_id FOR UPDATE;
    IF NOT FOUND THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'wish'));
    END IF;
    UPDATE public.wishes
    SET name = v_name,
        category_id = p_category_id,
        estimated_amount = p_estimated_amount,
        note = NULLIF(btrim(COALESCE(p_note, '')), '')
    WHERE user_id = v_uid AND id = p_wish_id;

    -- Keep any active allocation in sync and release excess reserved savings automatically when price drops.
    UPDATE public.plans
    SET name = v_name,
        category_id = p_category_id,
        amount = p_estimated_amount,
        reserved_savings = LEAST(reserved_savings, p_estimated_amount),
        approved_at = CASE WHEN LEAST(reserved_savings, p_estimated_amount) > 0 THEN approved_at ELSE NULL END
    WHERE user_id = v_uid AND wish_id = p_wish_id AND status = 'open';
    v_wish_id := p_wish_id;
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('wish_id', v_wish_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_wish', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_wish(
  p_request_id uuid,
  p_wish_id uuid,
  p_archived boolean DEFAULT true,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_wish public.wishes%ROWTYPE;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'wish_id', p_wish_id,
    'archived', COALESCE(p_archived, true),
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'archive_wish', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  SELECT * INTO v_wish FROM public.wishes WHERE user_id = v_uid AND id = p_wish_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'wish'));
  END IF;

  IF COALESCE(p_archived, true) THEN
    UPDATE public.plans
    SET status = 'cancelled', reserved_savings = 0, approved_at = NULL, cancelled_at = pg_catalog.now()
    WHERE user_id = v_uid AND wish_id = p_wish_id AND status = 'open';
    UPDATE public.wishes SET state = 'archived' WHERE user_id = v_uid AND id = p_wish_id;
  ELSE
    IF v_wish.state = 'archived' THEN
      UPDATE public.wishes SET state = 'available' WHERE user_id = v_uid AND id = p_wish_id;
    END IF;
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('wish_id', p_wish_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'archive_wish', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.allocate_wish(
  p_request_id uuid,
  p_wish_id uuid,
  p_target_on date,
  p_reserved_savings bigint DEFAULT 0,
  p_savings_approved boolean DEFAULT false,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_wish public.wishes%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_has_plan boolean := false;
  v_period public.periods%ROWTYPE;
  v_today date;
  v_scope_end date;
  v_reserved bigint := COALESCE(p_reserved_savings, 0);
  v_d bigint;
  v_other_h bigint;
  v_available_t bigint;
  v_plan_id uuid;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'wish_id', p_wish_id,
    'target_on', p_target_on,
    'reserved_savings', v_reserved,
    'savings_approved', COALESCE(p_savings_approved, false),
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'allocate_wish', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_wish FROM public.wishes WHERE user_id = v_uid AND id = p_wish_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'wish'));
  END IF;
  IF v_wish.state <> 'available' THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'wish_state'));
  END IF;

  IF p_target_on IS NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'target_on'));
  END IF;
  IF v_reserved < 0 OR v_reserved > v_wish.estimated_amount THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'reserved_savings'));
  END IF;

  SELECT * INTO v_plan FROM public.plans WHERE user_id = v_uid AND wish_id = p_wish_id AND status = 'open' FOR UPDATE;
  v_has_plan := FOUND;

  v_today := private.local_today(v_profile.timezone);
  SELECT * INTO v_period FROM public.periods WHERE user_id = v_uid AND ended_before IS NULL;
  v_scope_end := private.active_scope_end_exclusive(v_period, v_today);

  IF v_reserved > 0 THEN
    -- v1 only locks cold-savings reservations for wishes inside the active period scope.
    IF p_target_on >= v_scope_end THEN
      PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'target_on', 'reason', 'future_wish_cannot_reserve'));
    END IF;

    IF (NOT v_has_plan OR v_reserved > COALESCE(v_plan.reserved_savings, 0)) AND NOT COALESCE(p_savings_approved, false) THEN
      PERFORM private.raise_app_error('DJ_APPROVAL_REQUIRED', jsonb_build_object('field', 'reserved_savings'));
    END IF;

    SELECT pos.d INTO v_d FROM private.compute_position_at_date(v_uid, v_today) pos;

    SELECT COALESCE(SUM(reserved_savings), 0)::bigint
    INTO v_other_h
    FROM public.plans
    WHERE user_id = v_uid
      AND status = 'open'
      AND direction = 'expense'
      AND (NOT v_has_plan OR id <> v_plan.id);

    v_available_t := v_d - v_other_h;
    IF v_reserved > v_available_t THEN
      PERFORM private.raise_app_error(
        'DJ_INSUFFICIENT_SAVINGS',
        jsonb_build_object('available_t', GREATEST(v_available_t, 0), 'requested', v_reserved)
      );
    END IF;
  END IF;

  IF v_has_plan THEN
    UPDATE public.plans
    SET name = v_wish.name,
        category_id = v_wish.category_id,
        amount = v_wish.estimated_amount,
        target_on = p_target_on,
        due_on = NULL,
        reserved_savings = v_reserved,
        approved_at = CASE WHEN v_reserved > 0 THEN COALESCE(approved_at, pg_catalog.now()) ELSE NULL END
    WHERE user_id = v_uid AND id = v_plan.id;
    v_plan_id := v_plan.id;
  ELSE
    INSERT INTO public.plans (
      user_id, direction, name, category_id, group_kind, amount, target_on, status, wish_id, reserved_savings, approved_at
    )
    VALUES (
      v_uid, 'expense', v_wish.name, v_wish.category_id, 'wishes',
      v_wish.estimated_amount, p_target_on, 'open', v_wish.id,
      v_reserved, CASE WHEN v_reserved > 0 THEN pg_catalog.now() ELSE NULL END
    )
    RETURNING id INTO v_plan_id;
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('plan_id', v_plan_id, 'wish_id', p_wish_id, 'reserved_savings', v_reserved);
  PERFORM private.log_change(
    v_uid, 'plan', v_plan_id, 'allocate_wish',
    CASE WHEN v_has_plan THEN jsonb_build_object('reserved_savings', v_plan.reserved_savings, 'target_on', v_plan.target_on) ELSE NULL END,
    jsonb_build_object('reserved_savings', v_reserved, 'target_on', p_target_on),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'allocate_wish', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.release_wish(
  p_request_id uuid,
  p_wish_id uuid,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'wish_id', p_wish_id,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'release_wish', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_plan FROM public.plans WHERE user_id = v_uid AND wish_id = p_wish_id AND status = 'open' FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'wish_allocation'));
  END IF;

  UPDATE public.plans
  SET status = 'cancelled',
      reserved_savings = 0,
      approved_at = NULL,
      cancelled_at = pg_catalog.now()
  WHERE user_id = v_uid AND id = v_plan.id;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('wish_id', p_wish_id, 'released_plan_id', v_plan.id);
  PERFORM private.log_change(
    v_uid, 'plan', v_plan.id, 'release_wish',
    jsonb_build_object('status', v_plan.status, 'reserved_savings', v_plan.reserved_savings),
    jsonb_build_object('status', 'cancelled', 'reserved_savings', 0),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'release_wish', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_plan(
  p_request_id uuid,
  p_plan_id uuid,
  p_actual_amount bigint,
  p_occurred_on date DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_withdrawal_amount bigint DEFAULT 0,
  p_savings_approved boolean DEFAULT false,
  p_expected_version bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_today date;
  v_date date;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_today := private.local_today(v_profile.timezone);
  v_date := COALESCE(p_occurred_on, v_today);

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'plan_id', p_plan_id,
    'actual_amount', p_actual_amount,
    'occurred_on', v_date,
    'category_id', p_category_id,
    'description', NULLIF(btrim(COALESCE(p_description, '')), ''),
    'withdrawal_amount', COALESCE(p_withdrawal_amount, 0),
    'savings_approved', COALESCE(p_savings_approved, false),
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'settle_plan', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  v_result := private.settle_plan_internal(
    v_uid, v_profile, v_today, p_request_id,
    p_plan_id, p_actual_amount, v_date, p_category_id, p_description,
    COALESCE(p_withdrawal_amount, 0), COALESCE(p_savings_approved, false)
  );

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  PERFORM private.store_receipt(v_uid, p_request_id, 'settle_plan', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.close_period(
  p_request_id uuid,
  p_expected_version bigint,
  p_decisions jsonb DEFAULT '[]'::jsonb,
  p_deposit_amount bigint DEFAULT 0,
  p_salary jsonb DEFAULT NULL,
  p_next_suggested_start date DEFAULT NULL,
  p_close_on date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_period public.periods%ROWTYPE;
  v_today date;
  v_close_date date;
  v_yesterday date;
  v_deposit bigint := COALESCE(p_deposit_amount, 0);
  v_decision jsonb;
  v_plan_id uuid;
  v_action text;
  v_new_target date;
  v_plan public.plans%ROWTYPE;
  v_old_s bigint;
  v_old_d bigint;
  v_old_a bigint;
  v_old_income bigint;
  v_old_expense bigint;
  v_today_s bigint;
  v_today_d bigint;
  v_today_a bigint;
  v_carried_r bigint := 0;
  v_carried_h bigint := 0;
  v_carried_items jsonb := '[]'::jsonb;
  v_carried_wish_ids uuid[] := ARRAY[]::uuid[];
  v_divisible bigint;
  v_available_today_active bigint;
  v_max_deposit bigint;
  v_spare bigint;
  v_salary_amount bigint;
  v_salary_plan_id uuid;
  v_salary_tx_id uuid;
  v_salary_desc text;
  v_salary_result jsonb;
  v_next_suggested date;
  v_new_period_id uuid;
  v_rollover_id uuid;
  v_snapshot jsonb;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_today := private.local_today(v_profile.timezone);
  v_close_date := COALESCE(p_close_on, v_today);

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'expected_version', p_expected_version,
    'decisions', COALESCE(p_decisions, '[]'::jsonb),
    'deposit_amount', v_deposit,
    'salary', p_salary,
    'next_suggested_start', p_next_suggested_start,
    'close_on', v_close_date
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'close_period', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NULL OR v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  IF v_deposit < 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'deposit_amount'));
  END IF;

  SELECT * INTO v_period FROM public.periods WHERE user_id = v_uid AND ended_before IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_PERIOD_CLOSED');
  END IF;

  IF v_close_date <= v_period.started_on OR v_close_date > v_today THEN
    PERFORM private.raise_app_error('DJ_PERIOD_CLOSED', jsonb_build_object('reason', 'invalid_close_date', 'started_on', v_period.started_on, 'close_on', v_close_date));
  END IF;

  v_yesterday := v_close_date - 1;

  -- Apply explicit review decisions for open items belonging to the closing period.
  IF jsonb_typeof(COALESCE(p_decisions, '[]'::jsonb)) <> 'array' THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'decisions'));
  END IF;

  FOR v_decision IN SELECT value FROM jsonb_array_elements(COALESCE(p_decisions, '[]'::jsonb))
  LOOP
    v_plan_id := (v_decision->>'plan_id')::uuid;
    v_action := v_decision->>'action';

    SELECT * INTO v_plan FROM public.plans WHERE user_id = v_uid AND id = v_plan_id FOR UPDATE;
    IF NOT FOUND OR v_plan.status <> 'open' THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'plan', 'plan_id', v_plan_id));
    END IF;

    IF v_action = 'cancel' THEN
      UPDATE public.plans
      SET status = 'cancelled', reserved_savings = 0, approved_at = NULL, cancelled_at = pg_catalog.now()
      WHERE user_id = v_uid AND id = v_plan.id;
    ELSIF v_action = 'release' THEN
      UPDATE public.plans
      SET status = 'cancelled', reserved_savings = 0, approved_at = NULL, cancelled_at = pg_catalog.now()
      WHERE user_id = v_uid AND id = v_plan.id;
    ELSIF v_action = 'reschedule' THEN
      v_new_target := (v_decision->>'new_target_on')::date;
      IF v_new_target IS NULL OR v_new_target < v_close_date THEN
        PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'new_target_on'));
      END IF;
      UPDATE public.plans
      SET target_on = v_new_target,
          due_on = CASE WHEN due_on IS NOT NULL THEN v_new_target ELSE NULL END
      WHERE user_id = v_uid AND id = v_plan.id;
    ELSIF v_action = 'carry' THEN
      IF v_plan.group_kind = 'wishes' THEN
        v_carried_wish_ids := pg_catalog.array_append(v_carried_wish_ids, v_plan.id);
      END IF;
    ELSE
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'decision_action'));
    END IF;
  END LOOP;

  -- Default review (including quick close) releases wishes back to the list and drops their cold-savings reserve.
  UPDATE public.plans
  SET status = 'cancelled',
      reserved_savings = 0,
      approved_at = NULL,
      cancelled_at = pg_catalog.now()
  WHERE user_id = v_uid
    AND status = 'open'
    AND direction = 'expense'
    AND group_kind = 'wishes'
    AND target_on < v_close_date
    AND NOT (id = ANY(v_carried_wish_ids));

  -- Recompute carried liabilities strictly from remaining open expense plans targeting < v_close_date.
  SELECT
    COALESCE(SUM(amount), 0)::bigint,
    COALESCE(SUM(reserved_savings), 0)::bigint,
    COALESCE(jsonb_agg(jsonb_build_object('plan_id', id, 'name', name, 'amount', amount, 'reserved_savings', reserved_savings) ORDER BY target_on, id), '[]'::jsonb)
  INTO v_carried_r, v_carried_h, v_carried_items
  FROM public.plans
  WHERE user_id = v_uid
    AND status = 'open'
    AND direction = 'expense'
    AND target_on < v_close_date;

  SELECT pos.s, pos.d, pos.a
  INTO v_old_s, v_old_d, v_old_a
  FROM private.compute_position_at_date(v_uid, v_yesterday) pos;

  SELECT
    COALESCE(SUM(CASE WHEN direction = 'income' THEN amount ELSE 0 END), 0)::bigint,
    COALESCE(SUM(CASE WHEN direction = 'expense' THEN amount ELSE 0 END), 0)::bigint
  INTO v_old_income, v_old_expense
  FROM public.transactions
  WHERE user_id = v_uid
    AND voided_at IS NULL
    AND occurred_on >= v_period.started_on
    AND occurred_on < v_close_date;

  v_divisible := v_old_a - (v_carried_r - v_carried_h);

  -- Record optional salary received on the closing day before computing final active-balance cap.
  IF p_salary IS NOT NULL AND jsonb_typeof(p_salary) = 'object' THEN
    v_salary_amount := (p_salary->>'amount')::bigint;
    v_salary_desc := NULLIF(btrim(COALESCE(p_salary->>'description', 'Gaji')), '');
    v_salary_plan_id := NULLIF(p_salary->>'plan_id', '')::uuid;

    IF v_salary_amount IS NULL OR v_salary_amount <= 0 THEN
      PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'salary.amount'));
    END IF;

    IF v_salary_plan_id IS NOT NULL THEN
      v_salary_result := private.settle_plan_internal(
        v_uid, v_profile, v_today, p_request_id,
        v_salary_plan_id, v_salary_amount, v_close_date, NULL, v_salary_desc, 0, false
      );
      v_salary_tx_id := (v_salary_result->>'transaction_id')::uuid;
    ELSE
      INSERT INTO public.transactions (user_id, direction, amount, occurred_on, source, description)
      VALUES (v_uid, 'income', v_salary_amount, v_close_date, 'gaji', v_salary_desc)
      RETURNING id INTO v_salary_tx_id;
    END IF;
  END IF;

  SELECT pos.s, pos.d, pos.a
  INTO v_today_s, v_today_d, v_today_a
  FROM private.compute_position_at_date(v_uid, v_today) pos;

  v_available_today_active := v_today_a - (v_carried_r - v_carried_h);
  v_max_deposit := GREATEST(0, LEAST(GREATEST(v_divisible, 0), GREATEST(v_available_today_active, 0)));

  IF v_deposit > v_max_deposit THEN
    PERFORM private.raise_app_error(
      'DJ_INSUFFICIENT_ACTIVE_BALANCE',
      jsonb_build_object('max_deposit', v_max_deposit, 'requested', v_deposit)
    );
  END IF;

  v_spare := v_divisible - v_deposit;

  v_snapshot := jsonb_build_object(
    'range_start', v_period.started_on,
    'range_end_exclusive', v_close_date,
    'range_end_inclusive', v_yesterday,
    'closing_balance_yesterday', v_old_s,
    'closing_savings_yesterday', v_old_d,
    'closing_active_yesterday', v_old_a,
    'total_income', v_old_income,
    'total_expense', v_old_expense,
    'carried_items', v_carried_items,
    'carried_r', v_carried_r,
    'carried_h', v_carried_h,
    'divisible', v_divisible,
    'deposit_amount', v_deposit,
    'spare', v_spare,
    'salary_transaction_id', v_salary_tx_id,
    'closed_at_version', v_profile.data_version
  );

  UPDATE public.periods
  SET ended_before = v_close_date,
      closed_at = pg_catalog.now(),
      close_snapshot = v_snapshot
  WHERE user_id = v_uid AND id = v_period.id;

  v_next_suggested := COALESCE(
    p_next_suggested_start,
    private.compute_next_period_start(v_profile.period_mode, v_profile.anchor_day, v_close_date, v_period.suggested_next_start)
  );
  IF v_next_suggested IS NOT NULL AND v_next_suggested <= v_close_date THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'next_suggested_start'));
  END IF;

  INSERT INTO public.periods (
    user_id, started_on, ended_before, suggested_next_start, mode, anchor_day, timezone
  )
  VALUES (
    v_uid, v_close_date, NULL, v_next_suggested, v_profile.period_mode, v_profile.anchor_day, v_profile.timezone
  )
  RETURNING id INTO v_new_period_id;

  IF v_deposit > 0 THEN
    INSERT INTO public.savings_entries (
      user_id, kind, amount, occurred_on, reason, closing_period_id, note
    )
    VALUES (
      v_uid, 'deposit', v_deposit, v_close_date, 'rollover', v_period.id, 'Tabungan saat tutup periode'
    )
    RETURNING id INTO v_rollover_id;
  END IF;

  PERFORM private.validate_history_invariants(v_uid, v_close_date, v_today);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;

  v_result := jsonb_build_object(
    'closed_period_id', v_period.id,
    'new_period_id', v_new_period_id,
    'rollover_entry_id', v_rollover_id,
    'salary_transaction_id', v_salary_tx_id,
    'divisible', v_divisible,
    'deposit_amount', v_deposit,
    'spare', v_spare
  );

  PERFORM private.log_change(
    v_uid, 'period', v_period.id, 'close_period',
    jsonb_build_object('started_on', v_period.started_on, 'ended_before', NULL),
    v_snapshot,
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'close_period', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

REVOKE ALL ON FUNCTION public.save_plan(uuid, text, text, bigint, date, date, text, text, uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_plan(uuid, text, text, bigint, date, date, text, text, uuid, uuid, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_plan(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_plan(uuid, uuid, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.save_schedule(uuid, text, text, date, bigint, text, text, text, uuid, integer, date, bigint, integer, integer, bigint[], date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_schedule(uuid, text, text, date, bigint, text, text, text, uuid, integer, date, bigint, integer, integer, bigint[], date) TO authenticated;

REVOKE ALL ON FUNCTION public.update_schedule(uuid, uuid, text, bigint, uuid, date, integer, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_schedule(uuid, uuid, text, bigint, uuid, date, integer, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.stop_schedule(uuid, uuid, date, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stop_schedule(uuid, uuid, date, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.materialize_recurring_plans(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.materialize_recurring_plans(date) TO authenticated;

REVOKE ALL ON FUNCTION public.save_wish(uuid, text, uuid, bigint, text, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_wish(uuid, text, uuid, bigint, text, uuid, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.archive_wish(uuid, uuid, boolean, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_wish(uuid, uuid, boolean, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.allocate_wish(uuid, uuid, date, bigint, boolean, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_wish(uuid, uuid, date, bigint, boolean, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.release_wish(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_wish(uuid, uuid, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.settle_plan(uuid, uuid, bigint, date, uuid, text, bigint, boolean, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_plan(uuid, uuid, bigint, date, uuid, text, bigint, boolean, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.close_period(uuid, bigint, jsonb, bigint, jsonb, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_period(uuid, bigint, jsonb, bigint, jsonb, date, date) TO authenticated;
