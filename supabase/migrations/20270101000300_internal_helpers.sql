-- Internal helper functions in private schema (not exposed to anon or authenticated).

CREATE OR REPLACE FUNCTION private.raise_app_error(
  p_code text,
  p_detail jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = p_code,
    DETAIL = COALESCE(p_detail::text, '');
END;
$$;

CREATE OR REPLACE FUNCTION private.require_user()
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    PERFORM private.raise_app_error('DJ_UNAUTHORIZED');
  END IF;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION private.local_today(p_timezone text)
RETURNS date
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT (pg_catalog.now() AT TIME ZONE p_timezone)::date;
$$;

CREATE OR REPLACE FUNCTION private.days_in_month(p_year integer, p_month integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT EXTRACT(
    DAY FROM (
      pg_catalog.make_date(p_year, p_month, 1) + INTERVAL '1 month - 1 day'
    )
  )::integer;
$$;

CREATE OR REPLACE FUNCTION private.add_months_clamped(
  p_base date,
  p_months integer,
  p_anchor_day integer
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_total_months integer;
  v_year integer;
  v_month integer;
  v_day integer;
BEGIN
  v_total_months := (EXTRACT(YEAR FROM p_base)::integer * 12) + (EXTRACT(MONTH FROM p_base)::integer - 1) + p_months;
  v_year := v_total_months / 12;
  v_month := (v_total_months % 12) + 1;
  IF v_month <= 0 THEN
    v_year := v_year - 1;
    v_month := v_month + 12;
  END IF;
  v_day := LEAST(GREATEST(p_anchor_day, 1), private.days_in_month(v_year, v_month));
  RETURN pg_catalog.make_date(v_year, v_month, v_day);
END;
$$;

CREATE OR REPLACE FUNCTION private.compute_next_period_start(
  p_mode text,
  p_anchor_day smallint,
  p_started_on date,
  p_previous_suggested date DEFAULT NULL
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_candidate date;
  v_base date;
  v_offset integer := 0;
BEGIN
  IF p_mode = 'flexible' THEN
    RETURN NULL;
  END IF;

  IF p_mode = 'calendar' THEN
    RETURN pg_catalog.make_date(
      EXTRACT(YEAR FROM p_started_on)::integer,
      EXTRACT(MONTH FROM p_started_on)::integer,
      1
    ) + INTERVAL '1 month';
  END IF;

  -- For early salary closing (e.g. closing Feb 23 when scheduled Feb 25), step from the superseded schedule month.
  IF p_previous_suggested IS NOT NULL AND p_previous_suggested > p_started_on THEN
    v_base := pg_catalog.make_date(
      EXTRACT(YEAR FROM p_previous_suggested)::integer,
      EXTRACT(MONTH FROM p_previous_suggested)::integer,
      1
    );
    v_offset := 1;
  ELSE
    v_base := pg_catalog.make_date(
      EXTRACT(YEAR FROM p_started_on)::integer,
      EXTRACT(MONTH FROM p_started_on)::integer,
      1
    );
    v_offset := 0;
  END IF;

  LOOP
    v_candidate := private.add_months_clamped(v_base, v_offset, p_anchor_day::integer);
    EXIT WHEN v_candidate > p_started_on;
    v_offset := v_offset + 1;
  END LOOP;

  RETURN v_candidate;
END;
$$;

CREATE OR REPLACE FUNCTION private.active_scope_end_exclusive(
  p_period public.periods,
  p_today date
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  IF p_period.mode = 'flexible' THEN
    RETURN (
      pg_catalog.make_date(
        EXTRACT(YEAR FROM p_today)::integer,
        EXTRACT(MONTH FROM p_today)::integer,
        1
      ) + INTERVAL '1 month'
    )::date;
  END IF;

  RETURN GREATEST(COALESCE(p_period.suggested_next_start, p_today + 1), p_today + 1);
END;
$$;

CREATE OR REPLACE FUNCTION private.payload_fingerprint(p_payload jsonb)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(COALESCE(p_payload, '{}'::jsonb)::text, 'UTF8')),
    'hex'
  );
$$;

CREATE OR REPLACE FUNCTION private.check_receipt(
  p_user_id uuid,
  p_request_id uuid,
  p_operation text,
  p_fingerprint text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_receipt public.operation_receipts%ROWTYPE;
BEGIN
  IF p_request_id IS NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'request_id'));
  END IF;

  SELECT *
  INTO v_receipt
  FROM public.operation_receipts
  WHERE user_id = p_user_id
    AND request_id = p_request_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_receipt.operation <> p_operation OR v_receipt.payload_fingerprint <> p_fingerprint THEN
    PERFORM private.raise_app_error(
      'DJ_REQUEST_CONFLICT',
      jsonb_build_object('request_id', p_request_id)
    );
  END IF;

  RETURN v_receipt.result_ids;
END;
$$;

CREATE OR REPLACE FUNCTION private.store_receipt(
  p_user_id uuid,
  p_request_id uuid,
  p_operation text,
  p_fingerprint text,
  p_result_ids jsonb
)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.operation_receipts (user_id, request_id, operation, payload_fingerprint, result_ids)
  VALUES (p_user_id, p_request_id, p_operation, p_fingerprint, COALESCE(p_result_ids, '{}'::jsonb));
$$;

CREATE OR REPLACE FUNCTION private.log_change(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_operation text,
  p_before jsonb,
  p_after jsonb,
  p_request_id uuid
)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.change_log (user_id, entity_type, entity_id, operation, before_values, after_values, request_id)
  VALUES (p_user_id, p_entity_type, p_entity_id, p_operation, p_before, p_after, p_request_id);
$$;

CREATE OR REPLACE FUNCTION private.compute_position_at_date(
  p_user_id uuid,
  p_as_of date
)
RETURNS TABLE (s bigint, d bigint, a bigint)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH prof AS (
    SELECT opening_balance, opening_savings
    FROM public.profiles
    WHERE user_id = p_user_id
  ),
  tx_agg AS (
    SELECT COALESCE(SUM(
      CASE WHEN direction = 'income' THEN amount ELSE -amount END
    ), 0)::bigint AS net_flow
    FROM public.transactions
    WHERE user_id = p_user_id
      AND voided_at IS NULL
      AND occurred_on <= p_as_of
  ),
  sav_agg AS (
    SELECT COALESCE(SUM(
      CASE WHEN kind = 'deposit' THEN amount ELSE -amount END
    ), 0)::bigint AS net_savings
    FROM public.savings_entries
    WHERE user_id = p_user_id
      AND voided_at IS NULL
      AND occurred_on <= p_as_of
  )
  SELECT
    (prof.opening_balance + tx_agg.net_flow)::bigint AS s,
    (prof.opening_savings + sav_agg.net_savings)::bigint AS d,
    ((prof.opening_balance + tx_agg.net_flow) - (prof.opening_savings + sav_agg.net_savings))::bigint AS a
  FROM prof
  CROSS JOIN tx_agg
  CROSS JOIN sav_agg;
$$;

CREATE OR REPLACE FUNCTION private.validate_history_invariants(
  p_user_id uuid,
  p_from_date date,
  p_today date
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_opening_balance bigint;
  v_opening_savings bigint;
  v_s bigint;
  v_d bigint;
  v_total_reserved bigint;
  v_row record;
BEGIN
  SELECT opening_balance, opening_savings
  INTO v_opening_balance, v_opening_savings
  FROM public.profiles
  WHERE user_id = p_user_id;

  SELECT
    v_opening_balance + COALESCE(SUM(CASE WHEN direction = 'income' THEN amount ELSE -amount END), 0)::bigint
  INTO v_s
  FROM public.transactions
  WHERE user_id = p_user_id
    AND voided_at IS NULL
    AND occurred_on < p_from_date;

  SELECT
    v_opening_savings + COALESCE(SUM(CASE WHEN kind = 'deposit' THEN amount ELSE -amount END), 0)::bigint
  INTO v_d
  FROM public.savings_entries
  WHERE user_id = p_user_id
    AND voided_at IS NULL
    AND occurred_on < p_from_date;

  FOR v_row IN
    WITH dates AS (
      SELECT DISTINCT occurred_on AS dt
      FROM public.transactions
      WHERE user_id = p_user_id
        AND voided_at IS NULL
        AND occurred_on BETWEEN p_from_date AND p_today
      UNION
      SELECT DISTINCT occurred_on AS dt
      FROM public.savings_entries
      WHERE user_id = p_user_id
        AND voided_at IS NULL
        AND occurred_on BETWEEN p_from_date AND p_today
      UNION
      SELECT p_from_date AS dt
      UNION
      SELECT p_today AS dt
    ),
    tx_daily AS (
      SELECT occurred_on AS dt,
             SUM(CASE WHEN direction = 'income' THEN amount ELSE -amount END)::bigint AS delta_s
      FROM public.transactions
      WHERE user_id = p_user_id
        AND voided_at IS NULL
        AND occurred_on BETWEEN p_from_date AND p_today
      GROUP BY occurred_on
    ),
    sav_daily AS (
      SELECT occurred_on AS dt,
             SUM(CASE WHEN kind = 'deposit' THEN amount ELSE -amount END)::bigint AS delta_d
      FROM public.savings_entries
      WHERE user_id = p_user_id
        AND voided_at IS NULL
        AND occurred_on BETWEEN p_from_date AND p_today
      GROUP BY occurred_on
    )
    SELECT d.dt,
           COALESCE(t.delta_s, 0)::bigint AS delta_s,
           COALESCE(s.delta_d, 0)::bigint AS delta_d
    FROM dates d
    LEFT JOIN tx_daily t ON t.dt = d.dt
    LEFT JOIN sav_daily s ON s.dt = d.dt
    ORDER BY d.dt ASC
  LOOP
    v_s := v_s + v_row.delta_s;
    v_d := v_d + v_row.delta_d;

    IF v_d < 0 THEN
      PERFORM private.raise_app_error(
        'DJ_HISTORY_CONFLICT',
        jsonb_build_object('conflict_date', v_row.dt, 'reason', 'negative_savings')
      );
    END IF;

    IF v_s < v_d THEN
      PERFORM private.raise_app_error(
        'DJ_HISTORY_CONFLICT',
        jsonb_build_object('conflict_date', v_row.dt, 'reason', 'negative_active_balance')
      );
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(reserved_savings), 0)::bigint
  INTO v_total_reserved
  FROM public.plans
  WHERE user_id = p_user_id
    AND status = 'open'
    AND direction = 'expense';

  IF v_total_reserved > v_d THEN
    PERFORM private.raise_app_error(
      'DJ_HISTORY_CONFLICT',
      jsonb_build_object('conflict_date', p_today, 'reason', 'reserved_exceeds_savings')
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.build_financial_snapshot(
  p_user_id uuid,
  p_as_of date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_period public.periods%ROWTYPE;
  v_as_of date;
  v_scope_end date;
  v_s bigint;
  v_d bigint;
  v_a bigint;
  v_r bigint := 0;
  v_h bigint := 0;
  v_open_income bigint := 0;
  v_f bigint;
  v_t bigint;
BEGIN
  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_as_of := COALESCE(p_as_of, private.local_today(v_profile.timezone));

  SELECT *
  INTO v_period
  FROM public.periods
  WHERE user_id = p_user_id
    AND ended_before IS NULL;

  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'active_period'));
  END IF;

  v_scope_end := private.active_scope_end_exclusive(v_period, v_as_of);

  SELECT pos.s, pos.d, pos.a
  INTO v_s, v_d, v_a
  FROM private.compute_position_at_date(p_user_id, v_as_of) pos;

  SELECT
    COALESCE(SUM(CASE WHEN direction = 'expense' THEN amount ELSE 0 END), 0)::bigint,
    COALESCE(SUM(CASE WHEN direction = 'expense' THEN reserved_savings ELSE 0 END), 0)::bigint,
    COALESCE(SUM(CASE WHEN direction = 'income' THEN amount ELSE 0 END), 0)::bigint
  INTO v_r, v_h, v_open_income
  FROM public.plans
  WHERE user_id = p_user_id
    AND status = 'open'
    AND target_on < v_scope_end;

  v_f := v_a - (v_r - v_h);
  v_t := v_d - v_h;

  RETURN jsonb_build_object(
    'data_version', v_profile.data_version,
    'as_of', v_as_of,
    'timezone', v_profile.timezone,
    'active_period', jsonb_build_object(
      'id', v_period.id,
      'started_on', v_period.started_on,
      'ended_before', v_period.ended_before,
      'suggested_next_start', v_period.suggested_next_start,
      'mode', v_period.mode,
      'anchor_day', v_period.anchor_day
    ),
    'scope_end_exclusive', v_scope_end,
    'S', v_s,
    'D', v_d,
    'A', v_a,
    'R', v_r,
    'H', v_h,
    'F', v_f,
    'T', v_t,
    'open_income_estimates', v_open_income,
    'current_period_projected_end', v_f + v_open_income
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.materialize_schedule_internal(
  p_user_id uuid,
  p_schedule public.schedules,
  p_until_on date
)
RETURNS integer
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_anchor_day integer;
  v_effective_until date;
  v_seq integer := 1;
  v_due date;
  v_inserted integer := 0;
  v_row_count integer;
  v_max_until date;
BEGIN
  IF p_schedule.kind <> 'recurring' THEN
    RETURN 0;
  END IF;

  v_max_until := private.add_months_clamped(p_schedule.first_due_on, 24, EXTRACT(DAY FROM p_schedule.first_due_on)::integer);
  v_effective_until := LEAST(
    p_until_on,
    COALESCE(p_schedule.until_on, p_until_on),
    COALESCE(p_schedule.stopped_on - 1, p_until_on),
    v_max_until
  );

  IF v_effective_until < p_schedule.first_due_on THEN
    RETURN 0;
  END IF;

  v_anchor_day := EXTRACT(DAY FROM p_schedule.first_due_on)::integer;

  LOOP
    v_due := private.add_months_clamped(p_schedule.first_due_on, (v_seq - 1) * p_schedule.interval_months, v_anchor_day);
    EXIT WHEN v_due > v_effective_until;

    INSERT INTO public.plans (
      user_id,
      direction,
      name,
      source,
      category_id,
      group_kind,
      amount,
      target_on,
      due_on,
      status,
      schedule_id,
      sequence_no
    )
    VALUES (
      p_user_id,
      p_schedule.direction,
      p_schedule.name,
      p_schedule.source,
      p_schedule.category_id,
      p_schedule.group_kind,
      p_schedule.default_amount,
      v_due,
      v_due,
      'open',
      p_schedule.id,
      v_seq
    )
    ON CONFLICT (user_id, schedule_id, sequence_no) WHERE schedule_id IS NOT NULL DO NOTHING;

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_inserted := v_inserted + v_row_count;
    v_seq := v_seq + 1;
  END LOOP;

  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION private.settle_plan_internal(
  p_user_id uuid,
  p_profile public.profiles,
  p_today date,
  p_request_id uuid,
  p_plan_id uuid,
  p_actual_amount bigint,
  p_occurred_on date,
  p_category_id uuid,
  p_description text,
  p_withdrawal_amount bigint,
  p_savings_approved boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_plan public.plans%ROWTYPE;
  v_tx_id uuid;
  v_withdrawal_id uuid;
  v_effective_category_id uuid;
  v_effective_desc text;
  v_effective_withdrawal bigint;
  v_pos_s bigint;
  v_pos_d bigint;
  v_pos_a bigint;
  v_total_other_h bigint;
  v_available_t bigint;
BEGIN
  IF p_actual_amount IS NULL OR p_actual_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'amount'));
  END IF;

  IF p_occurred_on < p_profile.tracking_start OR p_occurred_on > p_today THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'occurred_on'));
  END IF;

  SELECT *
  INTO v_plan
  FROM public.plans
  WHERE user_id = p_user_id
    AND id = p_plan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'plan'));
  END IF;

  IF v_plan.status <> 'open' THEN
    PERFORM private.raise_app_error('DJ_ALREADY_SETTLED', jsonb_build_object('plan_id', p_plan_id, 'status', v_plan.status));
  END IF;

  v_effective_withdrawal := COALESCE(p_withdrawal_amount, 0);
  IF v_effective_withdrawal < 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'withdrawal_amount'));
  END IF;

  IF v_plan.direction = 'income' THEN
    IF v_effective_withdrawal <> 0 THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'withdrawal_amount'));
    END IF;

    INSERT INTO public.transactions (
      user_id, direction, amount, occurred_on, source, description, plan_id
    )
    VALUES (
      p_user_id, 'income', p_actual_amount, p_occurred_on, v_plan.source,
      NULLIF(btrim(COALESCE(p_description, v_plan.name)), ''), v_plan.id
    )
    RETURNING id INTO v_tx_id;

    UPDATE public.plans
    SET status = 'settled', reserved_savings = 0, approved_at = NULL
    WHERE user_id = p_user_id AND id = v_plan.id;

    PERFORM private.validate_history_invariants(p_user_id, p_occurred_on, p_today);

    PERFORM private.log_change(
      p_user_id, 'plan', v_plan.id, 'settle_income',
      jsonb_build_object('status', v_plan.status, 'amount', v_plan.amount),
      jsonb_build_object('status', 'settled', 'transaction_id', v_tx_id, 'actual_amount', p_actual_amount),
      p_request_id
    );

    RETURN jsonb_build_object(
      'transaction_id', v_tx_id,
      'plan_id', v_plan.id,
      'withdrawal_id', NULL
    );
  END IF;

  -- Expense settlement path.
  v_effective_category_id := COALESCE(p_category_id, v_plan.category_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.categories WHERE user_id = p_user_id AND id = v_effective_category_id
  ) THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
  END IF;

  v_effective_desc := btrim(COALESCE(NULLIF(btrim(p_description), ''), v_plan.name));

  IF v_effective_withdrawal > 0 THEN
    IF NOT COALESCE(p_savings_approved, false) THEN
      PERFORM private.raise_app_error('DJ_APPROVAL_REQUIRED', jsonb_build_object('field', 'withdrawal_amount'));
    END IF;

    IF v_effective_withdrawal > p_actual_amount THEN
      PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'withdrawal_amount'));
    END IF;

    SELECT pos.s, pos.d, pos.a
    INTO v_pos_s, v_pos_d, v_pos_a
    FROM private.compute_position_at_date(p_user_id, p_today) pos;

    SELECT COALESCE(SUM(reserved_savings), 0)::bigint
    INTO v_total_other_h
    FROM public.plans
    WHERE user_id = p_user_id
      AND status = 'open'
      AND direction = 'expense'
      AND id <> v_plan.id;

    v_available_t := v_pos_d - v_total_other_h;
    IF v_effective_withdrawal > v_available_t THEN
      PERFORM private.raise_app_error(
        'DJ_INSUFFICIENT_SAVINGS',
        jsonb_build_object('available_t', GREATEST(v_available_t, 0), 'requested', v_effective_withdrawal)
      );
    END IF;
  END IF;

  INSERT INTO public.transactions (
    user_id, direction, amount, occurred_on, category_id, description, plan_id
  )
  VALUES (
    p_user_id, 'expense', p_actual_amount, p_occurred_on, v_effective_category_id, v_effective_desc, v_plan.id
  )
  RETURNING id INTO v_tx_id;

  IF v_effective_withdrawal > 0 THEN
    INSERT INTO public.savings_entries (
      user_id, kind, amount, occurred_on, reason, transaction_id, note
    )
    VALUES (
      p_user_id, 'withdrawal', v_effective_withdrawal, p_occurred_on, 'purchase', v_tx_id, v_effective_desc
    )
    RETURNING id INTO v_withdrawal_id;
  END IF;

  UPDATE public.plans
  SET status = 'settled', reserved_savings = 0, approved_at = NULL
  WHERE user_id = p_user_id AND id = v_plan.id;

  IF v_plan.wish_id IS NOT NULL THEN
    UPDATE public.wishes
    SET state = 'purchased'
    WHERE user_id = p_user_id AND id = v_plan.wish_id;
  END IF;

  PERFORM private.validate_history_invariants(p_user_id, p_occurred_on, p_today);

  PERFORM private.log_change(
    p_user_id, 'plan', v_plan.id, 'settle_expense',
    jsonb_build_object('status', v_plan.status, 'amount', v_plan.amount, 'reserved_savings', v_plan.reserved_savings),
    jsonb_build_object(
      'status', 'settled',
      'transaction_id', v_tx_id,
      'withdrawal_id', v_withdrawal_id,
      'actual_amount', p_actual_amount,
      'withdrawal_amount', v_effective_withdrawal
    ),
    p_request_id
  );

  RETURN jsonb_build_object(
    'transaction_id', v_tx_id,
    'plan_id', v_plan.id,
    'withdrawal_id', v_withdrawal_id
  );
END;
$$;
