-- ============================================================================
-- MainApp Migration: Weekly Work Reports
-- Safe, non-destructive, idempotent migration for MainApp Supabase
-- ============================================================================

-- 1. Create public.weekly_reports table (one report per user per week)
CREATE TABLE IF NOT EXISTS public.weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_html TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  submitted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT weekly_reports_user_week_unique UNIQUE (user_id, week_start),
  CONSTRAINT weekly_reports_valid_range CHECK (week_end >= week_start)
);

-- 2. Indexes for fast per-user history & admin weekly team overview
CREATE INDEX IF NOT EXISTS idx_weekly_reports_user_week
  ON public.weekly_reports (user_id, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_weekly_reports_week_status
  ON public.weekly_reports (week_start DESC, status);

-- 3. Keep updated_at current automatically on every update
CREATE OR REPLACE FUNCTION public.set_weekly_reports_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_weekly_reports_updated_at ON public.weekly_reports;
CREATE TRIGGER trg_weekly_reports_updated_at
  BEFORE UPDATE ON public.weekly_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_weekly_reports_updated_at();

-- 4. Expose table to Data API & enable Row-Level Security
--    Note: MainApp uses custom public.users login via the anon key (not Supabase Auth JWTs),
--    matching public.users and public.apps access patterns in this project.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_reports TO anon, authenticated;

ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "weekly_reports_select_portal" ON public.weekly_reports;
CREATE POLICY "weekly_reports_select_portal"
  ON public.weekly_reports
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "weekly_reports_insert_portal" ON public.weekly_reports;
CREATE POLICY "weekly_reports_insert_portal"
  ON public.weekly_reports
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id AND u.status = 'Active'
    )
  );

DROP POLICY IF EXISTS "weekly_reports_update_portal" ON public.weekly_reports;
CREATE POLICY "weekly_reports_update_portal"
  ON public.weekly_reports
  FOR UPDATE
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id
    )
  );

DROP POLICY IF EXISTS "weekly_reports_delete_portal" ON public.weekly_reports;
CREATE POLICY "weekly_reports_delete_portal"
  ON public.weekly_reports
  FOR DELETE
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_id
    )
  );

-- 5. Normalize any existing rows to Sunday–Saturday calendar weeks
UPDATE public.weekly_reports wr
SET
  week_start = wr.week_start - EXTRACT(DOW FROM wr.week_start)::INT,
  week_end = (wr.week_start - EXTRACT(DOW FROM wr.week_start)::INT) + 6
WHERE EXTRACT(DOW FROM wr.week_start)::INT <> 0
  AND NOT EXISTS (
    SELECT 1
    FROM public.weekly_reports existing
    WHERE existing.user_id = wr.user_id
      AND existing.week_start = wr.week_start - EXTRACT(DOW FROM wr.week_start)::INT
  );

-- 6. Enable Supabase Realtime so Admins see submissions live
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'weekly_reports'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.weekly_reports;
  END IF;
END $$;
