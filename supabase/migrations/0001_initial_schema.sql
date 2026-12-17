-- RequestFlow Initial Database Schema, Constraints, Triggers, RLS, and Atomic Transition RPC
-- Target: Supabase PostgreSQL

-- Enable pgcrypto / uuid helpers if not already enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
  role TEXT NOT NULL DEFAULT 'creator' CHECK (role IN ('creator', 'reviewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 160),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 4000),
  category TEXT CHECK (category IS NULL OR char_length(trim(category)) <= 80),
  quantity INTEGER CHECK (quantity IS NULL OR quantity > 0),
  estimated_budget NUMERIC(14, 2) CHECK (estimated_budget IS NULL OR estimated_budget >= 0),
  currency TEXT CHECK (currency IS NULL OR char_length(trim(currency)) BETWEEN 3 AND 10),
  reason TEXT CHECK (reason IS NULL OR char_length(trim(reason)) <= 1000),
  ai_extracted BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Cancelled')
  ),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.request_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('Approved', 'Rejected', 'Comment')),
  comment TEXT CHECK (comment IS NULL OR char_length(trim(comment)) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.request_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 80),
  previous_status TEXT CHECK (
    previous_status IS NULL OR previous_status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Cancelled')
  ),
  new_status TEXT NOT NULL CHECK (
    new_status IN ('Draft', 'Submitted', 'Approved', 'Rejected', 'Cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_requests_created_by ON public.requests(created_by);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_updated_at ON public.requests(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_status_updated_at ON public.requests(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_reviews_request_id ON public.request_reviews(request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_reviews_reviewer_id ON public.request_reviews(reviewer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_activity_request_id ON public.request_activity(request_id, created_at DESC);

-- ============================================================================
-- 3. HELPER & TRIGGER FUNCTIONS
-- ============================================================================

-- Automatically update updated_at timestamp on requests
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_requests_updated_at ON public.requests;
CREATE TRIGGER trg_requests_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a 'creator' profile when a new Supabase Auth user signs up.
-- Client-supplied role metadata is intentionally ignored to prevent privilege escalation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );

  IF char_length(v_full_name) < 2 THEN
    v_full_name := 'User';
  END IF;

  INSERT INTO public.profiles (id, full_name, role)
  VALUES (NEW.id, left(v_full_name, 120), 'creator')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Prevent authenticated users from modifying their own (or anyone's) role via API calls.
-- Only database superusers or Supabase service_role sessions may change profiles.role.
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_jwt_role TEXT;
  v_claims_role TEXT;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    v_jwt_role := COALESCE(current_setting('request.jwt.claim.role', true), '');
    v_claims_role := COALESCE(
      NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      ''
    );
    IF v_jwt_role <> 'service_role'
       AND v_claims_role <> 'service_role'
       AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
      RAISE EXCEPTION 'Forbidden: role changes require administrator privileges'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_role_self_escalation();

-- Lookup trusted role of the currently authenticated user without triggering RLS recursion
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Atomic workflow state transition RPC with row-level locking (SELECT ... FOR UPDATE).
-- Prevents concurrent invalid transitions and logs review + activity records atomically.
CREATE OR REPLACE FUNCTION public.transition_request_status(
  p_request_id UUID,
  p_new_status TEXT,
  p_comment TEXT DEFAULT NULL
)
RETURNS public.requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
  v_actor_role TEXT;
  v_request public.requests;
  v_updated public.requests;
  v_action TEXT;
  v_trimmed_comment TEXT;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT role INTO v_actor_role FROM public.profiles WHERE id = v_actor_id;
  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: User profile not found' USING ERRCODE = '42501';
  END IF;

  -- Acquire row lock to prevent concurrent race conditions on state transitions
  SELECT * INTO v_request
  FROM public.requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Request does not exist' USING ERRCODE = 'P0002';
  END IF;

  IF p_new_status = v_request.status THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: Request is already in status %', v_request.status
      USING ERRCODE = 'P0001';
  END IF;

  -- Enforce role + transition rules authoritatively inside the database transaction
  IF p_new_status = 'Submitted' THEN
    IF v_actor_role <> 'creator' OR v_request.created_by <> v_actor_id THEN
      RAISE EXCEPTION 'FORBIDDEN: Only the request creator can submit this draft'
        USING ERRCODE = '42501';
    END IF;
    IF v_request.status <> 'Draft' THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: Only Draft requests can be submitted'
        USING ERRCODE = 'P0001';
    END IF;
    v_action := 'REQUEST_SUBMITTED';

  ELSIF p_new_status = 'Approved' THEN
    IF v_actor_role <> 'reviewer' THEN
      RAISE EXCEPTION 'FORBIDDEN: Only reviewers can approve requests'
        USING ERRCODE = '42501';
    END IF;
    IF v_request.status <> 'Submitted' THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: Only Submitted requests can be approved'
        USING ERRCODE = 'P0001';
    END IF;
    v_action := 'REQUEST_APPROVED';

  ELSIF p_new_status = 'Rejected' THEN
    IF v_actor_role <> 'reviewer' THEN
      RAISE EXCEPTION 'FORBIDDEN: Only reviewers can reject requests'
        USING ERRCODE = '42501';
    END IF;
    IF v_request.status <> 'Submitted' THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: Only Submitted requests can be rejected'
        USING ERRCODE = 'P0001';
    END IF;
    v_action := 'REQUEST_REJECTED';

  ELSIF p_new_status = 'Cancelled' THEN
    IF v_actor_role <> 'creator' OR v_request.created_by <> v_actor_id THEN
      RAISE EXCEPTION 'FORBIDDEN: Only the request creator can cancel this request'
        USING ERRCODE = '42501';
    END IF;
    IF v_request.status NOT IN ('Draft', 'Submitted') THEN
      RAISE EXCEPTION 'INVALID_TRANSITION: Approved, rejected, or already cancelled requests cannot be cancelled'
        USING ERRCODE = 'P0001';
    END IF;
    v_action := 'REQUEST_CANCELLED';

  ELSE
    RAISE EXCEPTION 'INVALID_TRANSITION: Unsupported target status %', p_new_status
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.requests
  SET status = p_new_status,
      updated_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_updated;

  v_trimmed_comment := NULLIF(trim(COALESCE(p_comment, '')), '');

  IF p_new_status IN ('Approved', 'Rejected') THEN
    INSERT INTO public.request_reviews (request_id, reviewer_id, decision, comment)
    VALUES (p_request_id, v_actor_id, p_new_status, v_trimmed_comment);
  END IF;

  INSERT INTO public.request_activity (
    request_id,
    actor_id,
    action,
    previous_status,
    new_status
  )
  VALUES (
    p_request_id,
    v_actor_id,
    v_action,
    v_request.status,
    p_new_status
  );

  RETURN v_updated;
END;
$$;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_activity ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.current_user_role() = 'reviewer'
    OR EXISTS (
      SELECT 1
      FROM public.requests r
      JOIN public.request_reviews rr ON rr.request_id = r.id
      WHERE r.created_by = auth.uid()
        AND rr.reviewer_id = profiles.id
    )
    OR EXISTS (
      SELECT 1
      FROM public.requests r
      JOIN public.request_activity ra ON ra.request_id = r.id
      WHERE r.created_by = auth.uid()
        AND ra.actor_id = profiles.id
    )
  );

DROP POLICY IF EXISTS "profiles_update_own_name" ON public.profiles;
CREATE POLICY "profiles_update_own_name"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- REQUESTS POLICIES
DROP POLICY IF EXISTS "requests_select_authorized" ON public.requests;
CREATE POLICY "requests_select_authorized"
  ON public.requests
  FOR SELECT
  TO authenticated
  USING (
    created_by = auth.uid()
    OR (public.current_user_role() = 'reviewer' AND status <> 'Draft')
  );

DROP POLICY IF EXISTS "requests_insert_creator_draft" ON public.requests;
CREATE POLICY "requests_insert_creator_draft"
  ON public.requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND public.current_user_role() = 'creator'
    AND status = 'Draft'
  );

-- Direct updates are restricted to editing Draft fields by the creator.
-- All status transitions must go through public.transition_request_status().
DROP POLICY IF EXISTS "requests_update_creator_draft_fields" ON public.requests;
CREATE POLICY "requests_update_creator_draft_fields"
  ON public.requests
  FOR UPDATE
  TO authenticated
  USING (
    created_by = auth.uid()
    AND public.current_user_role() = 'creator'
    AND status = 'Draft'
  )
  WITH CHECK (
    created_by = auth.uid()
    AND public.current_user_role() = 'creator'
    AND status = 'Draft'
  );

-- REQUEST REVIEWS POLICIES
DROP POLICY IF EXISTS "request_reviews_select_authorized" ON public.request_reviews;
CREATE POLICY "request_reviews_select_authorized"
  ON public.request_reviews
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'reviewer'
    OR EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = request_reviews.request_id
        AND r.created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "request_reviews_insert_reviewer" ON public.request_reviews;



-- REQUEST ACTIVITY POLICIES
DROP POLICY IF EXISTS "request_activity_select_authorized" ON public.request_activity;
CREATE POLICY "request_activity_select_authorized"
  ON public.request_activity
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.requests r
      WHERE r.id = request_activity.request_id
        AND (
          r.created_by = auth.uid()
          OR (public.current_user_role() = 'reviewer' AND r.status <> 'Draft')
        )
    )
  );

DROP POLICY IF EXISTS "request_activity_insert_creator_draft" ON public.request_activity;


-- Grant RPC execution to authenticated users (authorization is enforced inside the function)
REVOKE ALL ON FUNCTION public.transition_request_status(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_request_status(UUID, TEXT, TEXT) TO authenticated;
