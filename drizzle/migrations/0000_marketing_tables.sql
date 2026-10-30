CREATE TABLE public.mkt_produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, nome)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mkt_produtos TO authenticated;
GRANT ALL ON public.mkt_produtos TO service_role;
ALTER TABLE public.mkt_produtos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own produtos" ON public.mkt_produtos FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.mkt_lancamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  data date NOT NULL,
  produto text NOT NULL,
  faturamento numeric NOT NULL DEFAULT 0,
  anuncios numeric NOT NULL DEFAULT 0,
  operacao numeric NOT NULL DEFAULT 0,
  obs text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mkt_lancamentos TO authenticated;
GRANT ALL ON public.mkt_lancamentos TO service_role;
ALTER TABLE public.mkt_lancamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own lancamentos" ON public.mkt_lancamentos FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX ON public.mkt_lancamentos (user_id, data);

CREATE TABLE public.mkt_resumos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  periodo text NOT NULL,
  texto text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mkt_resumos TO authenticated;
GRANT ALL ON public.mkt_resumos TO service_role;
ALTER TABLE public.mkt_resumos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own resumos" ON public.mkt_resumos FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);