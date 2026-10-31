CREATE TABLE public.user_storage (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  key text NOT NULL,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_storage TO authenticated;
GRANT ALL ON public.user_storage TO service_role;
ALTER TABLE public.user_storage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own rows select" ON public.user_storage FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own rows insert" ON public.user_storage FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own rows update" ON public.user_storage FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own rows delete" ON public.user_storage FOR DELETE TO authenticated USING (auth.uid() = user_id);