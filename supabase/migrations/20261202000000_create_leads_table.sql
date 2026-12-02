-- Create leads table for web funnel
-- Stores quiz answers, marketing attribution, and purchase info

CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  answers JSONB DEFAULT '{}',
  fbc TEXT,  -- Facebook click ID
  fbp TEXT,  -- Facebook browser ID
  utm JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,

  -- Filled by Paddle webhook after purchase
  purchased_at TIMESTAMPTZ,
  paddle_customer_id TEXT,
  paddle_subscription_id TEXT,
  paddle_transaction_id TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  welcome_sent_at TIMESTAMPTZ
);

-- Index for looking up leads by user
CREATE INDEX IF NOT EXISTS leads_user_id_idx ON public.leads(user_id);

-- Index for looking up leads by email
CREATE INDEX IF NOT EXISTS leads_email_idx ON public.leads(email);

-- RLS: no policies = server-only access via service role key
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Comment explaining the RLS strategy
COMMENT ON TABLE public.leads IS 'Leads from web quiz. RLS enabled with no policies = server-only access via service role key.';
