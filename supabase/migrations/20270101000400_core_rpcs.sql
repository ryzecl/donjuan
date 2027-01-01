-- Core RPC operations: reads, onboarding, settings, categories, transactions, savings, and forecasts.

CREATE OR REPLACE FUNCTION public.get_financial_position(
  p_as_of date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
BEGIN
  RETURN private.build_financial_snapshot(v_uid, p_as_of);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_period_report(
  p_range_start date,
  p_range_end_exclusive date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_open_s bigint;
  v_open_d bigint;
  v_open_a bigint;
  v_close_s bigint;
  v_close_d bigint;
  v_close_a bigint;
  v_total_income bigint;
  v_total_expense bigint;
  v_expense_count integer;
  v_income_count integer;
  v_savings_deposit bigint;
  v_savings_withdrawal bigint;
  v_expense_by_category jsonb;
  v_income_by_source jsonb;
  v_end_inclusive date;
BEGIN
  IF p_range_start IS NULL OR p_range_end_exclusive IS NULL OR p_range_end_exclusive <= p_range_start THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'range'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid) THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_end_inclusive := p_range_end_exclusive - 1;

  SELECT pos.s, pos.d, pos.a
  INTO v_open_s, v_open_d, v_open_a
  FROM private.compute_position_at_date(v_uid, p_range_start - 1) pos;

  SELECT pos.s, pos.d, pos.a
  INTO v_close_s, v_close_d, v_close_a
  FROM private.compute_position_at_date(v_uid, v_end_inclusive) pos;

  SELECT
    COALESCE(SUM(CASE WHEN direction = 'income' THEN amount ELSE 0 END), 0)::bigint,
    COALESCE(SUM(CASE WHEN direction = 'expense' THEN amount ELSE 0 END), 0)::bigint,
    COUNT(*) FILTER (WHERE direction = 'income')::integer,
    COUNT(*) FILTER (WHERE direction = 'expense')::integer
  INTO v_total_income, v_total_expense, v_income_count, v_expense_count
  FROM public.transactions
  WHERE user_id = v_uid
    AND voided_at IS NULL
    AND occurred_on >= p_range_start
    AND occurred_on < p_range_end_exclusive;

  SELECT
    COALESCE(SUM(CASE WHEN kind = 'deposit' THEN amount ELSE 0 END), 0)::bigint,
    COALESCE(SUM(CASE WHEN kind = 'withdrawal' THEN amount ELSE 0 END), 0)::bigint
  INTO v_savings_deposit, v_savings_withdrawal
  FROM public.savings_entries
  WHERE user_id = v_uid
    AND voided_at IS NULL
    AND occurred_on >= p_range_start
    AND occurred_on < p_range_end_exclusive;

  SELECT COALESCE(jsonb_agg(row_json ORDER BY total DESC, category_name ASC), '[]'::jsonb)
  INTO v_expense_by_category
  FROM (
    SELECT
      c.id AS category_id,
      c.name AS category_name,
      c.archived_at IS NOT NULL AS is_archived,
      SUM(t.amount)::bigint AS total,
      COUNT(*)::integer AS count,
      jsonb_build_object(
        'category_id', c.id,
        'name', c.name,
        'is_archived', c.archived_at IS NOT NULL,
        'total', SUM(t.amount)::bigint,
        'count', COUNT(*)::integer
      ) AS row_json
    FROM public.transactions t
    JOIN public.categories c
      ON c.user_id = t.user_id AND c.id = t.category_id
    WHERE t.user_id = v_uid
      AND t.voided_at IS NULL
      AND t.direction = 'expense'
      AND t.occurred_on >= p_range_start
      AND t.occurred_on < p_range_end_exclusive
    GROUP BY c.id, c.name, c.archived_at
  ) sub;

  SELECT COALESCE(jsonb_agg(row_json ORDER BY total DESC, source ASC), '[]'::jsonb)
  INTO v_income_by_source
  FROM (
    SELECT
      t.source,
      SUM(t.amount)::bigint AS total,
      COUNT(*)::integer AS count,
      jsonb_build_object(
        'source', t.source,
        'total', SUM(t.amount)::bigint,
        'count', COUNT(*)::integer
      ) AS row_json
    FROM public.transactions t
    WHERE t.user_id = v_uid
      AND t.voided_at IS NULL
      AND t.direction = 'income'
      AND t.occurred_on >= p_range_start
      AND t.occurred_on < p_range_end_exclusive
    GROUP BY t.source
  ) sub;

  RETURN jsonb_build_object(
    'range_start', p_range_start,
    'range_end_exclusive', p_range_end_exclusive,
    'range_end_inclusive', v_end_inclusive,
    'opening_balance', v_open_s,
    'opening_savings', v_open_d,
    'opening_active', v_open_a,
    'closing_balance', v_close_s,
    'closing_savings', v_close_d,
    'closing_active', v_close_a,
    'total_income', v_total_income,
    'total_expense', v_total_expense,
    'net_cash_flow', v_total_income - v_total_expense,
    'income_count', v_income_count,
    'expense_count', v_expense_count,
    'savings_deposits', v_savings_deposit,
    'savings_withdrawals', v_savings_withdrawal,
    'net_savings_change', v_savings_deposit - v_savings_withdrawal,
    'expense_by_category', v_expense_by_category,
    'income_by_source', v_income_by_source
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_change_history(
  p_entity_type text DEFAULT NULL,
  p_entity_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_items jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(item ORDER BY created_at DESC, id DESC), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT
      id,
      created_at,
      jsonb_build_object(
        'id', id,
        'entity_type', entity_type,
        'entity_id', entity_id,
        'operation', operation,
        'before_values', before_values,
        'after_values', after_values,
        'created_at', created_at
      ) AS item
    FROM public.change_log
    WHERE user_id = v_uid
      AND (p_entity_type IS NULL OR entity_type = p_entity_type)
      AND (p_entity_id IS NULL OR entity_id = p_entity_id)
    ORDER BY created_at DESC, id DESC
    LIMIT v_limit
    OFFSET v_offset
  ) sub;

  RETURN jsonb_build_object('items', v_items, 'limit', v_limit, 'offset', v_offset);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_onboarding(
  p_request_id uuid,
  p_display_name text,
  p_opening_balance bigint,
  p_opening_savings bigint DEFAULT 0,
  p_period_mode text DEFAULT 'calendar',
  p_anchor_day smallint DEFAULT NULL,
  p_timezone text DEFAULT 'Asia/Jakarta',
  p_tracking_start date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_name text := btrim(COALESCE(p_display_name, ''));
  v_tz text := btrim(COALESCE(NULLIF(p_timezone, ''), 'Asia/Jakarta'));
  v_savings bigint := COALESCE(p_opening_savings, 0);
  v_tracking date;
  v_next_start date;
  v_period_id uuid;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
  v_cat text;
BEGIN
  -- Serialize concurrent onboarding attempts per user before any profile row exists.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 20270101));

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'display_name', v_name,
    'opening_balance', p_opening_balance,
    'opening_savings', v_savings,
    'period_mode', p_period_mode,
    'anchor_day', p_anchor_day,
    'timezone', v_tz,
    'tracking_start', p_tracking_start
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'complete_onboarding', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = v_uid) THEN
    SELECT id INTO v_period_id
    FROM public.periods
    WHERE user_id = v_uid
    ORDER BY started_on ASC
    LIMIT 1;
    v_result := jsonb_build_object('user_id', v_uid, 'period_id', v_period_id, 'already_completed', true);
    PERFORM private.store_receipt(v_uid, p_request_id, 'complete_onboarding', v_fingerprint, v_result);
    RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 80 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'display_name'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = v_tz) THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'timezone'));
  END IF;

  IF p_opening_balance IS NULL OR p_opening_balance < 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'opening_balance'));
  END IF;

  IF v_savings < 0 OR v_savings > p_opening_balance THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'opening_savings'));
  END IF;

  IF p_period_mode NOT IN ('calendar', 'payday', 'flexible') THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'period_mode'));
  END IF;

  IF p_period_mode = 'payday' AND (p_anchor_day IS NULL OR p_anchor_day NOT BETWEEN 1 AND 31) THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'anchor_day'));
  END IF;

  IF p_period_mode <> 'payday' AND p_anchor_day IS NOT NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'anchor_day'));
  END IF;

  v_tracking := COALESCE(p_tracking_start, private.local_today(v_tz));
  v_next_start := private.compute_next_period_start(p_period_mode, p_anchor_day, v_tracking, NULL);

  INSERT INTO public.profiles (
    user_id, display_name, timezone, tracking_start, opening_balance, opening_savings, period_mode, anchor_day, data_version
  )
  VALUES (
    v_uid, v_name, v_tz, v_tracking, p_opening_balance, v_savings, p_period_mode, p_anchor_day, 1
  );

  FOREACH v_cat IN ARRAY ARRAY[
    'Makan & minum',
    'Transportasi',
    'Tagihan & cicilan',
    'Langganan',
    'Pendidikan',
    'Kesehatan',
    'Perawatan diri',
    'Hiburan',
    'Belanja kebutuhan',
    'Lainnya'
  ]
  LOOP
    INSERT INTO public.categories (user_id, name, is_default)
    VALUES (v_uid, v_cat, true)
    ON CONFLICT (user_id, normalized_name) DO NOTHING;
  END LOOP;

  INSERT INTO public.periods (
    user_id, started_on, ended_before, suggested_next_start, mode, anchor_day, timezone
  )
  VALUES (
    v_uid, v_tracking, NULL, v_next_start, p_period_mode, p_anchor_day, v_tz
  )
  RETURNING id INTO v_period_id;

  v_result := jsonb_build_object('user_id', v_uid, 'period_id', v_period_id, 'already_completed', false);
  PERFORM private.log_change(
    v_uid, 'profile', v_uid, 'complete_onboarding',
    NULL,
    jsonb_build_object(
      'opening_balance', p_opening_balance,
      'opening_savings', v_savings,
      'period_mode', p_period_mode,
      'anchor_day', p_anchor_day,
      'timezone', v_tz,
      'tracking_start', v_tracking
    ),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'complete_onboarding', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.update_settings(
  p_request_id uuid,
  p_display_name text,
  p_timezone text,
  p_period_mode text,
  p_anchor_day smallint DEFAULT NULL,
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
  v_period public.periods%ROWTYPE;
  v_has_period boolean := false;
  v_name text := btrim(COALESCE(p_display_name, ''));
  v_tz text := btrim(COALESCE(p_timezone, ''));
  v_next_start date;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'display_name', v_name,
    'timezone', v_tz,
    'period_mode', p_period_mode,
    'anchor_day', p_anchor_day,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'update_settings', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 80 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'display_name'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = v_tz) THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'timezone'));
  END IF;

  IF p_period_mode NOT IN ('calendar', 'payday', 'flexible') THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'period_mode'));
  END IF;

  IF p_period_mode = 'payday' AND (p_anchor_day IS NULL OR p_anchor_day NOT BETWEEN 1 AND 31) THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'anchor_day'));
  END IF;

  IF p_period_mode <> 'payday' AND p_anchor_day IS NOT NULL THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'anchor_day'));
  END IF;

  SELECT * INTO v_period FROM public.periods WHERE user_id = v_uid AND ended_before IS NULL FOR UPDATE;
  v_has_period := FOUND;

  UPDATE public.profiles
  SET display_name = v_name,
      timezone = v_tz,
      period_mode = p_period_mode,
      anchor_day = p_anchor_day,
      data_version = data_version + 1
  WHERE user_id = v_uid;

  IF v_has_period THEN
    v_next_start := private.compute_next_period_start(
      p_period_mode,
      p_anchor_day,
      GREATEST(v_period.started_on, private.local_today(v_tz)),
      NULL
    );
    IF v_next_start IS NOT NULL AND v_next_start <= v_period.started_on THEN
      v_next_start := v_period.started_on + 1;
    END IF;
    UPDATE public.periods
    SET mode = p_period_mode,
        anchor_day = p_anchor_day,
        timezone = v_tz,
        suggested_next_start = v_next_start
    WHERE user_id = v_uid AND id = v_period.id;
  END IF;

  v_result := jsonb_build_object('user_id', v_uid, 'period_id', v_period.id);
  PERFORM private.log_change(
    v_uid, 'profile', v_uid, 'update_settings',
    jsonb_build_object('display_name', v_profile.display_name, 'timezone', v_profile.timezone, 'period_mode', v_profile.period_mode, 'anchor_day', v_profile.anchor_day),
    jsonb_build_object('display_name', v_name, 'timezone', v_tz, 'period_mode', p_period_mode, 'anchor_day', p_anchor_day),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'update_settings', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.save_category(
  p_request_id uuid,
  p_name text,
  p_category_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_name text := btrim(COALESCE(p_name, ''));
  v_existing public.categories%ROWTYPE;
  v_cat_id uuid;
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
    'category_id', p_category_id
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_category', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt);
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 60 THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'name'));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.categories
    WHERE user_id = v_uid
      AND normalized_name = lower(v_name)
      AND (p_category_id IS NULL OR id <> p_category_id)
  ) THEN
    PERFORM private.raise_app_error('DJ_DUPLICATE', jsonb_build_object('field', 'name'));
  END IF;

  IF p_category_id IS NULL THEN
    INSERT INTO public.categories (user_id, name, is_default)
    VALUES (v_uid, v_name, false)
    RETURNING id INTO v_cat_id;
  ELSE
    SELECT * INTO v_existing FROM public.categories WHERE user_id = v_uid AND id = p_category_id FOR UPDATE;
    IF NOT FOUND THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
    END IF;
    UPDATE public.categories SET name = v_name WHERE user_id = v_uid AND id = p_category_id;
    v_cat_id := p_category_id;
  END IF;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('category_id', v_cat_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_category', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result);
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_category(
  p_request_id uuid,
  p_category_id uuid,
  p_archived boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_existing public.categories%ROWTYPE;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'category_id', p_category_id,
    'archived', COALESCE(p_archived, true)
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'archive_category', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt);
  END IF;

  SELECT * INTO v_existing FROM public.categories WHERE user_id = v_uid AND id = p_category_id FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
  END IF;

  UPDATE public.categories
  SET archived_at = CASE WHEN COALESCE(p_archived, true) THEN COALESCE(archived_at, pg_catalog.now()) ELSE NULL END
  WHERE user_id = v_uid AND id = p_category_id;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('category_id', p_category_id, 'archived', COALESCE(p_archived, true));
  PERFORM private.store_receipt(v_uid, p_request_id, 'archive_category', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_transaction(
  p_request_id uuid,
  p_direction text,
  p_amount bigint,
  p_occurred_on date,
  p_source text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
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
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
  v_tx_id uuid;
  v_desc text := NULLIF(btrim(COALESCE(p_description, '')), '');
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'direction', p_direction,
    'amount', p_amount,
    'occurred_on', p_occurred_on,
    'source', p_source,
    'category_id', p_category_id,
    'description', v_desc,
    'plan_id', p_plan_id,
    'withdrawal_amount', COALESCE(p_withdrawal_amount, 0),
    'savings_approved', COALESCE(p_savings_approved, false),
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_transaction', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  v_today := private.local_today(v_profile.timezone);

  IF p_plan_id IS NOT NULL THEN
    v_result := private.settle_plan_internal(
      v_uid, v_profile, v_today, p_request_id,
      p_plan_id, p_amount, p_occurred_on, p_category_id, v_desc,
      COALESCE(p_withdrawal_amount, 0), COALESCE(p_savings_approved, false)
    );
    UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
    PERFORM private.store_receipt(v_uid, p_request_id, 'save_transaction', v_fingerprint, v_result);
    RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_direction NOT IN ('income', 'expense') THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'direction'));
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'amount'));
  END IF;

  IF p_occurred_on IS NULL OR p_occurred_on < v_profile.tracking_start OR p_occurred_on > v_today THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'occurred_on'));
  END IF;

  IF p_direction = 'income' THEN
    IF p_source IS NULL OR p_source NOT IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'source'));
    END IF;
    INSERT INTO public.transactions (user_id, direction, amount, occurred_on, source, description)
    VALUES (v_uid, 'income', p_amount, p_occurred_on, p_source, v_desc)
    RETURNING id INTO v_tx_id;
  ELSE
    IF p_category_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.categories WHERE user_id = v_uid AND id = p_category_id
    ) THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
    END IF;
    IF v_desc IS NULL THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'description'));
    END IF;
    INSERT INTO public.transactions (user_id, direction, amount, occurred_on, category_id, description)
    VALUES (v_uid, 'expense', p_amount, p_occurred_on, p_category_id, v_desc)
    RETURNING id INTO v_tx_id;
  END IF;

  PERFORM private.validate_history_invariants(v_uid, p_occurred_on, v_today);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('transaction_id', v_tx_id);
  PERFORM private.log_change(
    v_uid, 'transaction', v_tx_id, 'create',
    NULL,
    jsonb_build_object('direction', p_direction, 'amount', p_amount, 'occurred_on', p_occurred_on, 'source', p_source, 'category_id', p_category_id, 'description', v_desc),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_transaction', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.correct_transaction(
  p_request_id uuid,
  p_transaction_id uuid,
  p_amount bigint,
  p_occurred_on date,
  p_source text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_withdrawal_amount bigint DEFAULT NULL,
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
  v_tx public.transactions%ROWTYPE;
  v_sav public.savings_entries%ROWTYPE;
  v_has_sav boolean := false;
  v_old_withdrawal bigint := 0;
  v_today date;
  v_desc text := NULLIF(btrim(COALESCE(p_description, '')), '');
  v_new_withdrawal bigint;
  v_from_date date;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'transaction_id', p_transaction_id,
    'amount', p_amount,
    'occurred_on', p_occurred_on,
    'source', p_source,
    'category_id', p_category_id,
    'description', v_desc,
    'withdrawal_amount', p_withdrawal_amount,
    'savings_approved', COALESCE(p_savings_approved, false),
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'correct_transaction', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_tx FROM public.transactions WHERE user_id = v_uid AND id = p_transaction_id FOR UPDATE;
  IF NOT FOUND OR v_tx.voided_at IS NOT NULL THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'transaction'));
  END IF;

  v_today := private.local_today(v_profile.timezone);
  IF p_amount IS NULL OR p_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'amount'));
  END IF;
  IF p_occurred_on IS NULL OR p_occurred_on < v_profile.tracking_start OR p_occurred_on > v_today THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'occurred_on'));
  END IF;

  SELECT * INTO v_sav
  FROM public.savings_entries
  WHERE user_id = v_uid AND transaction_id = v_tx.id AND voided_at IS NULL
  FOR UPDATE;
  v_has_sav := FOUND;
  IF v_has_sav THEN
    v_old_withdrawal := v_sav.amount;
  END IF;

  v_new_withdrawal := COALESCE(p_withdrawal_amount, v_old_withdrawal);
  IF v_new_withdrawal < 0 OR (v_tx.direction = 'income' AND v_new_withdrawal <> 0) OR (v_new_withdrawal > p_amount) THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'withdrawal_amount'));
  END IF;

  IF v_new_withdrawal > v_old_withdrawal AND NOT COALESCE(p_savings_approved, false) THEN
    PERFORM private.raise_app_error('DJ_APPROVAL_REQUIRED', jsonb_build_object('field', 'withdrawal_amount'));
  END IF;

  IF v_tx.direction = 'income' THEN
    IF COALESCE(p_source, v_tx.source) NOT IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya') THEN
      PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'source'));
    END IF;
    UPDATE public.transactions
    SET amount = p_amount,
        occurred_on = p_occurred_on,
        source = COALESCE(p_source, v_tx.source),
        description = v_desc
    WHERE user_id = v_uid AND id = v_tx.id;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE user_id = v_uid AND id = COALESCE(p_category_id, v_tx.category_id)) THEN
      PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'category'));
    END IF;
    UPDATE public.transactions
    SET amount = p_amount,
        occurred_on = p_occurred_on,
        category_id = COALESCE(p_category_id, v_tx.category_id),
        description = COALESCE(v_desc, v_tx.description)
    WHERE user_id = v_uid AND id = v_tx.id;
  END IF;

  IF v_has_sav THEN
    IF v_new_withdrawal = 0 THEN
      UPDATE public.savings_entries SET voided_at = pg_catalog.now() WHERE user_id = v_uid AND id = v_sav.id;
    ELSE
      UPDATE public.savings_entries
      SET amount = v_new_withdrawal, occurred_on = p_occurred_on
      WHERE user_id = v_uid AND id = v_sav.id;
    END IF;
  ELSIF v_new_withdrawal > 0 THEN
    INSERT INTO public.savings_entries (user_id, kind, amount, occurred_on, reason, transaction_id, note)
    VALUES (v_uid, 'withdrawal', v_new_withdrawal, p_occurred_on, 'purchase', v_tx.id, COALESCE(v_desc, v_tx.description));
  END IF;

  v_from_date := LEAST(v_tx.occurred_on, p_occurred_on);
  PERFORM private.validate_history_invariants(v_uid, v_from_date, v_today);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('transaction_id', v_tx.id, 'withdrawal_amount', v_new_withdrawal);
  PERFORM private.log_change(
    v_uid, 'transaction', v_tx.id, 'correct',
    jsonb_build_object('amount', v_tx.amount, 'occurred_on', v_tx.occurred_on, 'source', v_tx.source, 'category_id', v_tx.category_id, 'description', v_tx.description, 'withdrawal_amount', v_old_withdrawal),
    jsonb_build_object('amount', p_amount, 'occurred_on', p_occurred_on, 'source', COALESCE(p_source, v_tx.source), 'category_id', COALESCE(p_category_id, v_tx.category_id), 'description', COALESCE(v_desc, v_tx.description), 'withdrawal_amount', v_new_withdrawal),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'correct_transaction', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.void_transaction(
  p_request_id uuid,
  p_transaction_id uuid,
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
  v_tx public.transactions%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_today date;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'transaction_id', p_transaction_id,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'void_transaction', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  SELECT * INTO v_tx FROM public.transactions WHERE user_id = v_uid AND id = p_transaction_id FOR UPDATE;
  IF NOT FOUND OR v_tx.voided_at IS NOT NULL THEN
    PERFORM private.raise_app_error('DJ_NOT_FOUND', jsonb_build_object('entity', 'transaction'));
  END IF;

  v_today := private.local_today(v_profile.timezone);

  UPDATE public.savings_entries
  SET voided_at = pg_catalog.now()
  WHERE user_id = v_uid AND transaction_id = v_tx.id AND voided_at IS NULL;

  UPDATE public.transactions
  SET voided_at = pg_catalog.now()
  WHERE user_id = v_uid AND id = v_tx.id;

  IF v_tx.plan_id IS NOT NULL THEN
    SELECT * INTO v_plan FROM public.plans WHERE user_id = v_uid AND id = v_tx.plan_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.plans
      SET status = 'open', reserved_savings = 0, approved_at = NULL, cancelled_at = NULL
      WHERE user_id = v_uid AND id = v_plan.id;

      IF v_plan.wish_id IS NOT NULL THEN
        UPDATE public.wishes
        SET state = 'available'
        WHERE user_id = v_uid AND id = v_plan.wish_id AND state = 'purchased';
      END IF;
    END IF;
  END IF;

  PERFORM private.validate_history_invariants(v_uid, v_tx.occurred_on, v_today);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('transaction_id', v_tx.id, 'reopened_plan_id', v_tx.plan_id);
  PERFORM private.log_change(
    v_uid, 'transaction', v_tx.id, 'void',
    jsonb_build_object('amount', v_tx.amount, 'direction', v_tx.direction, 'occurred_on', v_tx.occurred_on, 'plan_id', v_tx.plan_id),
    jsonb_build_object('voided', true),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'void_transaction', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.move_savings(
  p_request_id uuid,
  p_kind text,
  p_amount bigint,
  p_occurred_on date DEFAULT NULL,
  p_note text DEFAULT NULL,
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
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_snap jsonb;
  v_f bigint;
  v_t bigint;
  v_entry_id uuid;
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
    'kind', p_kind,
    'amount', p_amount,
    'occurred_on', v_date,
    'note', v_note,
    'expected_version', p_expected_version
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'move_savings', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt, 'snapshot', private.build_financial_snapshot(v_uid));
  END IF;

  IF p_expected_version IS NOT NULL AND v_profile.data_version <> p_expected_version THEN
    PERFORM private.raise_app_error('DJ_VERSION_CONFLICT', jsonb_build_object('current_version', v_profile.data_version));
  END IF;

  IF p_kind NOT IN ('deposit', 'withdrawal') THEN
    PERFORM private.raise_app_error('DJ_INVALID_INPUT', jsonb_build_object('field', 'kind'));
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'amount'));
  END IF;

  IF v_date < v_profile.tracking_start OR v_date > v_today THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'occurred_on'));
  END IF;

  v_snap := private.build_financial_snapshot(v_uid, v_today);
  v_f := (v_snap->>'F')::bigint;
  v_t := (v_snap->>'T')::bigint;

  IF p_kind = 'deposit' AND p_amount > GREATEST(v_f, 0) THEN
    PERFORM private.raise_app_error('DJ_INSUFFICIENT_ACTIVE_BALANCE', jsonb_build_object('max_deposit', GREATEST(v_f, 0), 'requested', p_amount));
  END IF;

  IF p_kind = 'withdrawal' AND p_amount > GREATEST(v_t, 0) THEN
    PERFORM private.raise_app_error('DJ_INSUFFICIENT_SAVINGS', jsonb_build_object('available_t', GREATEST(v_t, 0), 'requested', p_amount));
  END IF;

  INSERT INTO public.savings_entries (user_id, kind, amount, occurred_on, reason, note)
  VALUES (v_uid, p_kind, p_amount, v_date, 'manual', v_note)
  RETURNING id INTO v_entry_id;

  PERFORM private.validate_history_invariants(v_uid, v_date, v_today);

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('savings_entry_id', v_entry_id);
  PERFORM private.log_change(
    v_uid, 'savings_entry', v_entry_id, 'manual_' || p_kind,
    NULL,
    jsonb_build_object('kind', p_kind, 'amount', p_amount, 'occurred_on', v_date, 'note', v_note),
    p_request_id
  );
  PERFORM private.store_receipt(v_uid, p_request_id, 'move_savings', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result, 'snapshot', private.build_financial_snapshot(v_uid));
END;
$$;

CREATE OR REPLACE FUNCTION public.save_forecast_input(
  p_request_id uuid,
  p_range_start date,
  p_range_end_exclusive date,
  p_opening_active bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := private.require_user();
  v_profile public.profiles%ROWTYPE;
  v_id uuid;
  v_fingerprint text;
  v_existing_receipt jsonb;
  v_result jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM private.raise_app_error('DJ_ONBOARDING_REQUIRED');
  END IF;

  v_fingerprint := private.payload_fingerprint(jsonb_build_object(
    'range_start', p_range_start,
    'range_end_exclusive', p_range_end_exclusive,
    'opening_active', p_opening_active
  ));

  v_existing_receipt := private.check_receipt(v_uid, p_request_id, 'save_forecast_input', v_fingerprint);
  IF v_existing_receipt IS NOT NULL THEN
    RETURN jsonb_build_object('result_ids', v_existing_receipt);
  END IF;

  IF p_range_start IS NULL OR p_range_end_exclusive IS NULL OR p_range_end_exclusive <= p_range_start THEN
    PERFORM private.raise_app_error('DJ_INVALID_DATE', jsonb_build_object('field', 'range'));
  END IF;

  IF p_opening_active IS NULL OR p_opening_active < 0 THEN
    PERFORM private.raise_app_error('DJ_INVALID_AMOUNT', jsonb_build_object('field', 'opening_active'));
  END IF;

  INSERT INTO public.forecast_inputs (user_id, range_start, range_end_exclusive, opening_active)
  VALUES (v_uid, p_range_start, p_range_end_exclusive, p_opening_active)
  ON CONFLICT (user_id, range_start, range_end_exclusive)
  DO UPDATE SET opening_active = EXCLUDED.opening_active
  RETURNING id INTO v_id;

  UPDATE public.profiles SET data_version = data_version + 1 WHERE user_id = v_uid;
  v_result := jsonb_build_object('forecast_input_id', v_id);
  PERFORM private.store_receipt(v_uid, p_request_id, 'save_forecast_input', v_fingerprint, v_result);

  RETURN jsonb_build_object('result_ids', v_result);
END;
$$;

-- Lock down execute grants to authenticated callers only.
REVOKE ALL ON FUNCTION public.get_financial_position(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_financial_position(date) TO authenticated;

REVOKE ALL ON FUNCTION public.get_period_report(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_period_report(date, date) TO authenticated;

REVOKE ALL ON FUNCTION public.get_change_history(text, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_change_history(text, uuid, integer, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_onboarding(uuid, text, bigint, bigint, text, smallint, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(uuid, text, bigint, bigint, text, smallint, text, date) TO authenticated;

REVOKE ALL ON FUNCTION public.update_settings(uuid, text, text, text, smallint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_settings(uuid, text, text, text, smallint, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.save_category(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_category(uuid, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.archive_category(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_category(uuid, uuid, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.save_transaction(uuid, text, bigint, date, text, uuid, text, uuid, bigint, boolean, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_transaction(uuid, text, bigint, date, text, uuid, text, uuid, bigint, boolean, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.correct_transaction(uuid, uuid, bigint, date, text, uuid, text, bigint, boolean, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_transaction(uuid, uuid, bigint, date, text, uuid, text, bigint, boolean, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.void_transaction(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_transaction(uuid, uuid, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.move_savings(uuid, text, bigint, date, text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_savings(uuid, text, bigint, date, text, bigint) TO authenticated;

REVOKE ALL ON FUNCTION public.save_forecast_input(uuid, date, date, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_forecast_input(uuid, date, date, bigint) TO authenticated;
