-- Fix numa_queue_read column mismatch (42804) on Supabase pgmq versions that return 6 columns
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
