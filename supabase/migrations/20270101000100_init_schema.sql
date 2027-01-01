-- DonJuan v1.0 initial schema: tables, composite ownership FKs, constraints, and indexes.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 80),
  timezone text NOT NULL DEFAULT 'Asia/Jakarta' CHECK (char_length(btrim(timezone)) BETWEEN 1 AND 64),
  tracking_start date NOT NULL,
  opening_balance bigint NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  opening_savings bigint NOT NULL DEFAULT 0 CHECK (opening_savings >= 0 AND opening_savings <= opening_balance),
  period_mode text NOT NULL CHECK (period_mode IN ('calendar', 'payday', 'flexible')),
  anchor_day smallint,
  data_version bigint NOT NULL DEFAULT 1 CHECK (data_version >= 1),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT profiles_anchor_day_mode_chk CHECK (
    (period_mode = 'payday' AND anchor_day BETWEEN 1 AND 31)
    OR (period_mode <> 'payday' AND anchor_day IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  started_on date NOT NULL,
  ended_before date,
  suggested_next_start date,
  mode text NOT NULL CHECK (mode IN ('calendar', 'payday', 'flexible')),
  anchor_day smallint,
  timezone text NOT NULL CHECK (char_length(btrim(timezone)) BETWEEN 1 AND 64),
  closed_at timestamptz,
  close_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT periods_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT periods_user_started_uq UNIQUE (user_id, started_on),
  CONSTRAINT periods_end_after_start_chk CHECK (ended_before IS NULL OR ended_before > started_on),
  CONSTRAINT periods_suggested_after_start_chk CHECK (suggested_next_start IS NULL OR suggested_next_start > started_on),
  CONSTRAINT periods_closed_consistency_chk CHECK (
    (ended_before IS NULL AND closed_at IS NULL)
    OR (ended_before IS NOT NULL AND closed_at IS NOT NULL)
  ),
  CONSTRAINT periods_anchor_day_mode_chk CHECK (
    (mode = 'payday' AND anchor_day BETWEEN 1 AND 31)
    OR (mode <> 'payday' AND anchor_day IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS periods_one_active_per_user_idx
  ON public.periods (user_id)
  WHERE ended_before IS NULL;

CREATE INDEX IF NOT EXISTS periods_user_started_idx
  ON public.periods (user_id, started_on DESC, id DESC);

-- Detect the actual schema holding btree_gist so the migration works in both CLI and hosted SQL Editor.
DO $$
DECLARE
  v_ext_schema text;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'periods_no_overlap_excl'
      AND conrelid = 'public.periods'::regclass
  ) THEN
    SELECT n.nspname
    INTO v_ext_schema
    FROM pg_catalog.pg_extension e
    JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'btree_gist';

    IF v_ext_schema IS NULL THEN
      RAISE EXCEPTION 'Extension btree_gist is required for periods_no_overlap_excl.';
    END IF;

    EXECUTE format(
      'ALTER TABLE public.periods ADD CONSTRAINT periods_no_overlap_excl '
      'EXCLUDE USING gist (user_id %I.gist_uuid_ops WITH =, '
      'daterange(started_on, COALESCE(ended_before, ''infinity''::date), ''[)'') WITH &&)',
      v_ext_schema
    );
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  normalized_name text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  is_default boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT categories_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT categories_user_norm_name_uq UNIQUE (user_id, normalized_name)
);

CREATE INDEX IF NOT EXISTS categories_user_active_idx
  ON public.categories (user_id, archived_at, name);

CREATE TABLE IF NOT EXISTS public.schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  direction text NOT NULL CHECK (direction IN ('income', 'expense')),
  group_kind text CHECK (group_kind IN ('wajib', 'subscription', 'needs')),
  source text CHECK (source IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya')),
  category_id uuid,
  kind text NOT NULL CHECK (kind IN ('recurring', 'installment')),
  first_due_on date NOT NULL,
  interval_months integer NOT NULL DEFAULT 1 CHECK (interval_months BETWEEN 1 AND 120),
  until_on date,
  default_amount bigint NOT NULL CHECK (default_amount > 0),
  total_amount bigint,
  installment_count integer,
  prior_paid_count integer NOT NULL DEFAULT 0,
  stopped_on date,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT schedules_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT schedules_category_owner_fk FOREIGN KEY (user_id, category_id)
    REFERENCES public.categories (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT schedules_until_chk CHECK (until_on IS NULL OR until_on >= first_due_on),
  CONSTRAINT schedules_direction_fields_chk CHECK (
    (direction = 'income' AND source IS NOT NULL AND group_kind IS NULL AND category_id IS NULL AND kind = 'recurring')
    OR (direction = 'expense' AND source IS NULL AND group_kind IS NOT NULL AND category_id IS NOT NULL)
  ),
  CONSTRAINT schedules_installment_fields_chk CHECK (
    (kind = 'recurring' AND total_amount IS NULL AND installment_count IS NULL AND prior_paid_count = 0)
    OR (
      kind = 'installment'
      AND direction = 'expense'
      AND total_amount IS NOT NULL AND total_amount > 0
      AND installment_count IS NOT NULL AND installment_count BETWEEN 2 AND 240
      AND prior_paid_count BETWEEN 0 AND installment_count - 1
    )
  )
);

CREATE INDEX IF NOT EXISTS schedules_user_kind_idx
  ON public.schedules (user_id, kind, stopped_on, first_due_on);

CREATE TABLE IF NOT EXISTS public.wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  category_id uuid NOT NULL,
  estimated_amount bigint NOT NULL CHECK (estimated_amount > 0),
  state text NOT NULL DEFAULT 'available' CHECK (state IN ('available', 'purchased', 'archived')),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT wishes_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT wishes_category_owner_fk FOREIGN KEY (user_id, category_id)
    REFERENCES public.categories (user_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS wishes_user_state_idx
  ON public.wishes (user_id, state, created_at DESC);

CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('income', 'expense')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  source text CHECK (source IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya')),
  category_id uuid,
  group_kind text CHECK (group_kind IN ('wajib', 'subscription', 'needs', 'wishes')),
  amount bigint NOT NULL CHECK (amount > 0),
  target_on date NOT NULL,
  due_on date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'prior_paid', 'cancelled')),
  schedule_id uuid,
  sequence_no integer CHECK (sequence_no IS NULL OR sequence_no >= 1),
  wish_id uuid,
  reserved_savings bigint NOT NULL DEFAULT 0 CHECK (reserved_savings >= 0 AND reserved_savings <= amount),
  approved_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT plans_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT plans_user_id_direction_uq UNIQUE (user_id, id, direction),
  CONSTRAINT plans_category_owner_fk FOREIGN KEY (user_id, category_id)
    REFERENCES public.categories (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT plans_schedule_owner_fk FOREIGN KEY (user_id, schedule_id)
    REFERENCES public.schedules (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT plans_wish_owner_fk FOREIGN KEY (user_id, wish_id)
    REFERENCES public.wishes (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT plans_direction_fields_chk CHECK (
    (direction = 'income' AND source IS NOT NULL AND category_id IS NULL AND group_kind IS NULL AND wish_id IS NULL)
    OR (direction = 'expense' AND source IS NULL AND category_id IS NOT NULL AND group_kind IS NOT NULL)
  ),
  CONSTRAINT plans_schedule_seq_chk CHECK (
    (schedule_id IS NULL AND sequence_no IS NULL)
    OR (schedule_id IS NOT NULL AND sequence_no IS NOT NULL)
  ),
  CONSTRAINT plans_wish_group_chk CHECK (
    (group_kind = 'wishes' AND wish_id IS NOT NULL)
    OR (group_kind IS DISTINCT FROM 'wishes' AND wish_id IS NULL)
  ),
  CONSTRAINT plans_required_due_chk CHECK (
    group_kind NOT IN ('wajib', 'subscription') OR due_on IS NOT NULL
  ),
  CONSTRAINT plans_due_matches_target_chk CHECK (
    due_on IS NULL OR target_on = due_on
  ),
  CONSTRAINT plans_prior_paid_schedule_chk CHECK (
    status <> 'prior_paid' OR schedule_id IS NOT NULL
  ),
  CONSTRAINT plans_cancelled_at_chk CHECK (
    (status = 'cancelled' AND cancelled_at IS NOT NULL)
    OR (status <> 'cancelled' AND cancelled_at IS NULL)
  ),
  CONSTRAINT plans_reserved_savings_chk CHECK (
    reserved_savings = 0
    OR (direction = 'expense' AND group_kind = 'wishes' AND status = 'open' AND approved_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS plans_user_schedule_seq_uidx
  ON public.plans (user_id, schedule_id, sequence_no)
  WHERE schedule_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS plans_one_open_per_wish_uidx
  ON public.plans (user_id, wish_id)
  WHERE wish_id IS NOT NULL AND status = 'open';

CREATE INDEX IF NOT EXISTS plans_user_status_target_idx
  ON public.plans (user_id, status, target_on, id);

CREATE INDEX IF NOT EXISTS plans_user_status_due_idx
  ON public.plans (user_id, status, due_on, id);

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('income', 'expense')),
  amount bigint NOT NULL CHECK (amount > 0),
  occurred_on date NOT NULL,
  source text CHECK (source IN ('gaji', 'freelance', 'uang_saku', 'hadiah', 'pengembalian_utang', 'lainnya')),
  category_id uuid,
  description text CHECK (description IS NULL OR char_length(btrim(description)) <= 200),
  plan_id uuid,
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT transactions_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT transactions_user_id_direction_uq UNIQUE (user_id, id, direction),
  CONSTRAINT transactions_category_owner_fk FOREIGN KEY (user_id, category_id)
    REFERENCES public.categories (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT transactions_plan_owner_dir_fk FOREIGN KEY (user_id, plan_id, direction)
    REFERENCES public.plans (user_id, id, direction) ON DELETE RESTRICT,
  CONSTRAINT transactions_direction_fields_chk CHECK (
    (direction = 'income' AND source IS NOT NULL AND category_id IS NULL)
    OR (direction = 'expense' AND source IS NULL AND category_id IS NOT NULL AND description IS NOT NULL AND char_length(btrim(description)) >= 1)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS transactions_one_active_per_plan_uidx
  ON public.transactions (user_id, plan_id)
  WHERE plan_id IS NOT NULL AND voided_at IS NULL;

CREATE INDEX IF NOT EXISTS transactions_user_occurred_idx
  ON public.transactions (user_id, occurred_on DESC, id DESC);

CREATE INDEX IF NOT EXISTS transactions_user_active_occurred_idx
  ON public.transactions (user_id, occurred_on, direction)
  WHERE voided_at IS NULL;

CREATE TABLE IF NOT EXISTS public.savings_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit', 'withdrawal')),
  amount bigint NOT NULL CHECK (amount > 0),
  occurred_on date NOT NULL,
  reason text NOT NULL CHECK (reason IN ('manual', 'rollover', 'purchase')),
  transaction_id uuid,
  closing_period_id uuid,
  note text CHECK (note IS NULL OR char_length(note) <= 200),
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT savings_entries_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT savings_entries_tx_owner_fk FOREIGN KEY (user_id, transaction_id)
    REFERENCES public.transactions (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT savings_entries_period_owner_fk FOREIGN KEY (user_id, closing_period_id)
    REFERENCES public.periods (user_id, id) ON DELETE RESTRICT,
  CONSTRAINT savings_entries_reason_chk CHECK (
    (reason = 'manual' AND transaction_id IS NULL AND closing_period_id IS NULL)
    OR (reason = 'rollover' AND kind = 'deposit' AND transaction_id IS NULL AND closing_period_id IS NOT NULL)
    OR (reason = 'purchase' AND kind = 'withdrawal' AND transaction_id IS NOT NULL AND closing_period_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS savings_one_active_purchase_per_tx_uidx
  ON public.savings_entries (user_id, transaction_id)
  WHERE transaction_id IS NOT NULL AND voided_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS savings_one_active_rollover_per_period_uidx
  ON public.savings_entries (user_id, closing_period_id)
  WHERE closing_period_id IS NOT NULL AND voided_at IS NULL;

CREATE INDEX IF NOT EXISTS savings_entries_user_occurred_idx
  ON public.savings_entries (user_id, occurred_on DESC, id DESC);

CREATE INDEX IF NOT EXISTS savings_entries_user_active_occurred_idx
  ON public.savings_entries (user_id, occurred_on, kind)
  WHERE voided_at IS NULL;

CREATE TABLE IF NOT EXISTS public.forecast_inputs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  range_start date NOT NULL,
  range_end_exclusive date NOT NULL,
  opening_active bigint NOT NULL CHECK (opening_active >= 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT forecast_inputs_user_id_id_uq UNIQUE (user_id, id),
  CONSTRAINT forecast_inputs_user_range_uq UNIQUE (user_id, range_start, range_end_exclusive),
  CONSTRAINT forecast_inputs_range_chk CHECK (range_end_exclusive > range_start)
);

CREATE TABLE IF NOT EXISTS public.operation_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  operation text NOT NULL CHECK (char_length(btrim(operation)) BETWEEN 1 AND 80),
  payload_fingerprint text NOT NULL CHECK (char_length(payload_fingerprint) = 64),
  result_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT operation_receipts_user_request_uq UNIQUE (user_id, request_id)
);

CREATE TABLE IF NOT EXISTS public.change_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (char_length(btrim(entity_type)) BETWEEN 1 AND 60),
  entity_id uuid NOT NULL,
  operation text NOT NULL CHECK (char_length(btrim(operation)) BETWEEN 1 AND 80),
  before_values jsonb,
  after_values jsonb,
  request_id uuid,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS change_log_user_created_idx
  ON public.change_log (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS change_log_user_entity_idx
  ON public.change_log (user_id, entity_type, entity_id, created_at DESC);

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
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at()',
      v_table,
      v_table
    );
  END LOOP;
END;
$$;
