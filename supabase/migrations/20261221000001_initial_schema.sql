-- Numa Initial Schema & PGMQ Setup
-- Covers all 13 PRD tables, indexes, RLS policies, queues, and atomic RPCs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pgmq;

-- 1. Administrator profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'operator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Registered internal applications
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Application API keys (secret hashed with SHA-256; never stored in plaintext)
CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{"sender_ids": []}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_api_keys_app_id ON public.api_keys(application_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash_active ON public.api_keys(key_hash) WHERE revoked_at IS NULL;

-- 4. Connected WhatsApp senders
CREATE TABLE IF NOT EXISTS public.senders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone_number TEXT,
  connection_status TEXT NOT NULL DEFAULT 'disconnected' CHECK (
    connection_status IN (
      'disconnected',
      'pairing_required',
      'pairing_in_progress',
      'connected',
      'connection_lost',
      'reconnecting',
      'logged_out',
      'error'
    )
  ),
  last_connected_at TIMESTAMPTZ,
  last_disconnected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Encrypted WhatsApp authentication credentials (backend-only)
CREATE TABLE IF NOT EXISTS public.wa_session_credentials (
  sender_id UUID PRIMARY KEY REFERENCES public.senders(id) ON DELETE CASCADE,
  encrypted_credentials TEXT NOT NULL,
  encryption_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Encrypted Signal Protocol keys (backend-only)
CREATE TABLE IF NOT EXISTS public.wa_signal_keys (
  sender_id UUID NOT NULL REFERENCES public.senders(id) ON DELETE CASCADE,
  key_type TEXT NOT NULL,
  key_id TEXT NOT NULL,
  encrypted_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (sender_id, key_type, key_id)
);

-- 7. Session recovery and pairing metadata
CREATE TABLE IF NOT EXISTS public.wa_session_metadata (
  sender_id UUID PRIMARY KEY REFERENCES public.senders(id) ON DELETE CASCADE,
  session_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_restore_at TIMESTAMPTZ,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Inbound and outbound messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID REFERENCES public.applications(id) ON DELETE SET NULL,
  sender_id UUID NOT NULL REFERENCES public.senders(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'document', 'video', 'audio', 'unknown')),
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'processing', 'accepted', 'sent', 'delivered', 'read', 'failed', 'unknown')
  ),
  external_message_id TEXT,
  idempotency_key TEXT,
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_sender_created ON public.messages(sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_app_created ON public.messages(application_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_status ON public.messages(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_idempotency ON public.messages(application_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_inbound_dedup ON public.messages(sender_id, external_message_id, direction)
  WHERE external_message_id IS NOT NULL AND direction = 'inbound';

-- 9. Message status and event history
CREATE TABLE IF NOT EXISTS public.message_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_message_events_msg_id ON public.message_events(message_id, created_at ASC);

-- 10. Webhook endpoints
CREATE TABLE IF NOT EXISTS public.webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  encrypted_secret TEXT NOT NULL,
  subscribed_events TEXT[] NOT NULL DEFAULT ARRAY['message.received'],
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_app ON public.webhook_endpoints(application_id);

-- 11. Webhook delivery attempts
CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.webhook_endpoints(id) ON DELETE CASCADE,
  event_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  response_code INTEGER,
  response_body TEXT,
  next_attempt_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_endpoint ON public.webhook_deliveries(endpoint_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON public.webhook_deliveries(status, next_attempt_at);

-- 12. Worker leases (single active owner per sender)
CREATE TABLE IF NOT EXISTS public.worker_leases (
  sender_id UUID PRIMARY KEY REFERENCES public.senders(id) ON DELETE CASCADE,
  worker_id TEXT NOT NULL,
  lease_expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Administrative audit logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- Enable Row Level Security on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.senders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_session_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_signal_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_session_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_leases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Admin policies for authenticated dashboard users (session tables remain service-role only)
CREATE POLICY "Admins read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "Authenticated admins manage applications" ON public.applications
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated admins manage api_keys" ON public.api_keys
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated admins manage senders" ON public.senders
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated admins read messages" ON public.messages
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated admins read message_events" ON public.message_events
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated admins manage webhook_endpoints" ON public.webhook_endpoints
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated admins read webhook_deliveries" ON public.webhook_deliveries
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated admins read audit_logs" ON public.audit_logs
  FOR SELECT TO authenticated USING (true);

-- Note: wa_session_credentials, wa_signal_keys, wa_session_metadata, and worker_leases
-- have NO authenticated/anon policies; only service_role (backend worker) can access them.

-- Create PGMQ durable queues
SELECT pgmq.create('outbound_messages');
SELECT pgmq.create('webhook_deliveries');

-- Atomic RPC: Insert outbound message + initial event + enqueue PGMQ job
CREATE OR REPLACE FUNCTION public.enqueue_outbound_message(
  p_application_id UUID,
  p_sender_id UUID,
  p_recipient TEXT,
  p_message_type TEXT,
  p_content JSONB,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS TABLE(message_id UUID, status TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_msg_id UUID;
BEGIN
  INSERT INTO public.messages (
    application_id,
    sender_id,
    recipient,
    direction,
    message_type,
    content,
    status,
    idempotency_key
  ) VALUES (
    p_application_id,
    p_sender_id,
    p_recipient,
    'outbound',
    p_message_type,
    p_content,
    'queued',
    p_idempotency_key
  )
  RETURNING id INTO v_msg_id;

  INSERT INTO public.message_events (message_id, event_type, event_payload)
  VALUES (v_msg_id, 'message.queued', jsonb_build_object('sender_id', p_sender_id));

  PERFORM pgmq.send(
    'outbound_messages',
    jsonb_build_object(
      'message_id', v_msg_id,
      'sender_id', p_sender_id,
      'application_id', p_application_id
    )
  );

  RETURN QUERY SELECT v_msg_id, 'queued'::TEXT;
END;
$$;

-- Atomic RPC: Insert webhook delivery + enqueue PGMQ job
CREATE OR REPLACE FUNCTION public.enqueue_webhook_delivery(
  p_endpoint_id UUID,
  p_event_id UUID,
  p_event_type TEXT,
  p_payload JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_delivery_id UUID;
BEGIN
  INSERT INTO public.webhook_deliveries (
    endpoint_id,
    event_id,
    event_type,
    payload,
    status,
    next_attempt_at
  ) VALUES (
    p_endpoint_id,
    p_event_id,
    p_event_type,
    p_payload,
    'pending',
    NOW()
  )
  RETURNING id INTO v_delivery_id;

  PERFORM pgmq.send(
    'webhook_deliveries',
    jsonb_build_object(
      'delivery_id', v_delivery_id,
      'endpoint_id', p_endpoint_id,
      'event_id', p_event_id
    )
  );

  RETURN v_delivery_id;
END;
$$;

-- RPC wrappers for PGMQ read and delete from Supabase client
CREATE OR REPLACE FUNCTION public.numa_queue_read(
  p_queue_name TEXT,
  p_vt INTEGER DEFAULT 30,
  p_qty INTEGER DEFAULT 1
)
RETURNS TABLE(msg_id BIGINT, read_ct INTEGER, enqueued_at TIMESTAMPTZ, vt TIMESTAMPTZ, message JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT r.msg_id, r.read_ct, r.enqueued_at, r.vt, r.message
  FROM pgmq.read(p_queue_name, p_vt, p_qty) AS r;
END;
$$;

CREATE OR REPLACE FUNCTION public.numa_queue_delete(
  p_queue_name TEXT,
  p_msg_id BIGINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.delete(p_queue_name, p_msg_id);
END;
$$;

-- Retention cleanup helper (7d bodies, 30d metadata, 14d webhook history)
CREATE OR REPLACE FUNCTION public.run_retention_cleanup()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_scrubbed INTEGER;
  v_deleted_msgs INTEGER;
  v_deleted_webhooks INTEGER;
BEGIN
  UPDATE public.messages
  SET content = '{"redacted": true}'::jsonb
  WHERE created_at < NOW() - INTERVAL '7 days'
    AND (content->>'redacted') IS DISTINCT FROM 'true';
  GET DIAGNOSTICS v_scrubbed = ROW_COUNT;

  DELETE FROM public.messages
  WHERE created_at < NOW() - INTERVAL '30 days';
  GET DIAGNOSTICS v_deleted_msgs = ROW_COUNT;

  DELETE FROM public.webhook_deliveries
  WHERE created_at < NOW() - INTERVAL '14 days';
  GET DIAGNOSTICS v_deleted_webhooks = ROW_COUNT;

  RETURN jsonb_build_object(
    'bodies_redacted', v_scrubbed,
    'messages_deleted', v_deleted_msgs,
    'webhook_deliveries_deleted', v_deleted_webhooks
  );
END;
$$;
