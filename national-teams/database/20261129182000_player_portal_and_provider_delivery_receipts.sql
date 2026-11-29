-- Secure online player call-up response portal and provider delivery receipt ledger.
-- Applied to National Teams project bixmywzrxunoaukavndh.
-- Raw response tokens are never stored; only SHA-256 hashes are persisted.

ALTER TABLE public.nt_callup_responses
  ADD COLUMN IF NOT EXISTS response_source text NOT NULL DEFAULT 'staff_recorded',
  ADD COLUMN IF NOT EXISTS portal_token_id uuid;

ALTER TABLE public.nt_callup_responses
  DROP CONSTRAINT IF EXISTS nt_callup_responses_response_source_check;
ALTER TABLE public.nt_callup_responses
  ADD CONSTRAINT nt_callup_responses_response_source_check
  CHECK (
    (response_source = 'staff_recorded' AND portal_token_id IS NULL)
    OR (response_source = 'player_portal' AND portal_token_id IS NOT NULL)
  );

CREATE TABLE IF NOT EXISTS public.nt_callup_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  callup_id uuid NOT NULL REFERENCES public.nt_callups(id) ON DELETE RESTRICT,
  player_id uuid NOT NULL REFERENCES public.nt_players(id) ON DELETE RESTRICT,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  issued_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nt_callup_portal_token_state_check CHECK (NOT (used_at IS NOT NULL AND revoked_at IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS nt_callup_portal_one_active_token_idx
  ON public.nt_callup_portal_tokens(callup_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS nt_callup_portal_token_expiry_idx
  ON public.nt_callup_portal_tokens(expires_at);
CREATE INDEX IF NOT EXISTS nt_callup_portal_player_idx
  ON public.nt_callup_portal_tokens(player_id, created_at DESC);

ALTER TABLE public.nt_callup_responses
  DROP CONSTRAINT IF EXISTS nt_callup_responses_portal_token_id_fkey;
ALTER TABLE public.nt_callup_responses
  ADD CONSTRAINT nt_callup_responses_portal_token_id_fkey
  FOREIGN KEY (portal_token_id) REFERENCES public.nt_callup_portal_tokens(id) ON DELETE RESTRICT;

ALTER TABLE public.nt_callup_communications
  ADD COLUMN IF NOT EXISTS provider_key text,
  ADD COLUMN IF NOT EXISTS provider_message_id text,
  ADD COLUMN IF NOT EXISTS provider_delivery_status text,
  ADD COLUMN IF NOT EXISTS provider_last_event_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_error_code text;

ALTER TABLE public.nt_callup_communications
  DROP CONSTRAINT IF EXISTS nt_callup_communications_provider_key_check;
ALTER TABLE public.nt_callup_communications
  ADD CONSTRAINT nt_callup_communications_provider_key_check
  CHECK (provider_key IS NULL OR provider_key IN ('resend','meta_whatsapp'));

ALTER TABLE public.nt_callup_communications
  DROP CONSTRAINT IF EXISTS nt_callup_communications_provider_delivery_status_check;
ALTER TABLE public.nt_callup_communications
  ADD CONSTRAINT nt_callup_communications_provider_delivery_status_check
  CHECK (provider_delivery_status IS NULL OR provider_delivery_status IN
    ('queued','sent','delayed','delivered','read','bounced','complained','undelivered','failed'));

CREATE UNIQUE INDEX IF NOT EXISTS nt_callup_communications_provider_message_idx
  ON public.nt_callup_communications(provider_key, provider_message_id)
  WHERE provider_key IS NOT NULL AND provider_message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.nt_callup_delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  communication_id uuid REFERENCES public.nt_callup_communications(id) ON DELETE SET NULL,
  provider_key text NOT NULL CHECK (provider_key IN ('resend','meta_whatsapp')),
  provider_event_id text NOT NULL,
  provider_message_id text NOT NULL,
  event_type text NOT NULL,
  delivery_status text NOT NULL CHECK (delivery_status IN
    ('queued','sent','delayed','delivered','read','bounced','complained','undelivered','failed')),
  provider_occurred_at timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  error_code text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (provider_key, provider_event_id)
);

CREATE INDEX IF NOT EXISTS nt_callup_delivery_events_communication_idx
  ON public.nt_callup_delivery_events(communication_id, received_at DESC);
CREATE INDEX IF NOT EXISTS nt_callup_delivery_events_message_idx
  ON public.nt_callup_delivery_events(provider_key, provider_message_id, received_at DESC);

ALTER TABLE public.nt_callup_portal_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nt_callup_delivery_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.nt_callup_portal_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.nt_callup_portal_tokens TO service_role;
REVOKE ALL ON public.nt_callup_delivery_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.nt_callup_delivery_events TO authenticated;
GRANT ALL ON public.nt_callup_delivery_events TO service_role;

DROP POLICY IF EXISTS nt_callup_delivery_events_manager_read ON public.nt_callup_delivery_events;
CREATE POLICY nt_callup_delivery_events_manager_read
  ON public.nt_callup_delivery_events FOR SELECT TO authenticated
  USING (public.has_active_slfa_module_role('NATIONAL_TEAMS', ARRAY['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER']));

DROP POLICY IF EXISTS nt_callup_responses_workflow_insert ON public.nt_callup_responses;
CREATE POLICY nt_callup_responses_workflow_insert
  ON public.nt_callup_responses FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = (SELECT auth.uid())
    AND response_source = 'staff_recorded'
    AND portal_token_id IS NULL
    AND public.has_active_slfa_module_role('NATIONAL_TEAMS', ARRAY['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
    AND EXISTS (
      SELECT 1 FROM public.nt_callups c
      WHERE c.id = nt_callup_responses.callup_id AND c.player_id = nt_callup_responses.player_id
    )
  );

REVOKE UPDATE ON public.nt_callup_communications FROM authenticated;
GRANT UPDATE (attempt_status, outcome_note, updated_by, outcome_updated_at)
  ON public.nt_callup_communications TO authenticated;

CREATE OR REPLACE FUNCTION public.nt_issue_callup_portal_token(
  p_callup_id uuid, p_player_id uuid, p_issued_by uuid, p_token_hash text, p_expires_at timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_callup_id uuid;
  v_token_id uuid := pg_catalog.gen_random_uuid();
  v_expiry timestamptz;
  v_recent_issues integer;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid portal token';
  END IF;
  SELECT c.id INTO v_callup_id
  FROM public.nt_callups c
  WHERE c.id = p_callup_id AND c.player_id = p_player_id AND c.selection_status = 'INVITED'
  FOR UPDATE;
  IF v_callup_id IS NULL THEN
    RAISE EXCEPTION 'Only an outstanding player invitation can receive a response link';
  END IF;
  SELECT pg_catalog.count(*) INTO v_recent_issues
  FROM public.nt_callup_portal_tokens t
  WHERE t.callup_id = p_callup_id AND t.created_at > pg_catalog.now() - interval '24 hours';
  IF v_recent_issues >= 8 THEN
    RAISE EXCEPTION 'Response link issuance limit reached for this call-up. Contact the system administrator.';
  END IF;
  v_expiry := GREATEST(LEAST(p_expires_at, pg_catalog.now() + interval '14 days'), pg_catalog.now() + interval '1 hour');
  UPDATE public.nt_callup_portal_tokens
  SET revoked_at = pg_catalog.now()
  WHERE callup_id = p_callup_id AND used_at IS NULL AND revoked_at IS NULL;
  INSERT INTO public.nt_callup_portal_tokens(id,callup_id,player_id,token_hash,issued_by,expires_at)
  VALUES(v_token_id,p_callup_id,p_player_id,p_token_hash,p_issued_by,v_expiry);
  RETURN pg_catalog.jsonb_build_object('token_id',v_token_id,'expires_at',v_expiry);
END;
$function$;

CREATE OR REPLACE FUNCTION public.nt_get_callup_portal_context(p_token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_token public.nt_callup_portal_tokens%ROWTYPE;
  v_result jsonb;
BEGIN
  SELECT * INTO v_token
  FROM public.nt_callup_portal_tokens t
  WHERE t.token_hash = p_token_hash AND t.used_at IS NULL
    AND t.revoked_at IS NULL AND t.expires_at > pg_catalog.now()
  FOR UPDATE;
  IF v_token.id IS NULL THEN
    RAISE EXCEPTION 'This invitation link is invalid, expired, or already used';
  END IF;
  IF v_token.view_count >= 50 THEN
    RAISE EXCEPTION 'This invitation link has reached its access limit. Contact the SLFA.';
  END IF;
  UPDATE public.nt_callup_portal_tokens
  SET last_viewed_at = pg_catalog.now(), view_count = view_count + 1
  WHERE id = v_token.id;
  SELECT pg_catalog.jsonb_build_object(
    'player_name',p.player_name,
    'team_name',COALESCE(tm.team_name,'Sierra Leone National Team'),
    'event_title',e.event_title,'start_date',e.start_date,'end_date',e.end_date,
    'venue',e.venue,'city',e.city,'country',e.country,'expires_at',v_token.expires_at
  ) INTO v_result
  FROM public.nt_callups c
  JOIN public.nt_players p ON p.id=c.player_id
  JOIN public.nt_events e ON e.id=c.event_id
  LEFT JOIN public.nt_teams tm ON tm.id=e.team_id
  WHERE c.id=v_token.callup_id AND c.player_id=v_token.player_id AND c.selection_status='INVITED';
  IF v_result IS NULL THEN
    RAISE EXCEPTION 'This call-up is no longer awaiting a player response';
  END IF;
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.nt_submit_callup_portal_response(
  p_token_hash text, p_response text, p_reason text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_token public.nt_callup_portal_tokens%ROWTYPE;
  v_callup public.nt_callups%ROWTYPE;
  v_response_id uuid;
  v_next_status text;
BEGIN
  IF p_response NOT IN ('accepted','declined') THEN RAISE EXCEPTION 'Choose accept or decline'; END IF;
  SELECT * INTO v_token FROM public.nt_callup_portal_tokens t WHERE t.token_hash=p_token_hash FOR UPDATE;
  IF v_token.id IS NULL OR v_token.used_at IS NOT NULL OR v_token.revoked_at IS NOT NULL OR v_token.expires_at<=pg_catalog.now() THEN
    RAISE EXCEPTION 'This invitation link is invalid, expired, or already used';
  END IF;
  SELECT * INTO v_callup FROM public.nt_callups c
  WHERE c.id=v_token.callup_id AND c.player_id=v_token.player_id FOR UPDATE;
  IF v_callup.id IS NULL OR v_callup.selection_status <> 'INVITED' THEN
    RAISE EXCEPTION 'This call-up is no longer awaiting a response';
  END IF;
  v_next_status := CASE WHEN p_response='accepted' THEN 'CONFIRMED' ELSE 'DECLINED' END;
  INSERT INTO public.nt_callup_responses(callup_id,player_id,response,response_at,reason,recorded_by,response_source,portal_token_id)
  VALUES(v_token.callup_id,v_token.player_id,p_response,pg_catalog.now(),
    NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_reason,'')),500),''),
    NULL,'player_portal',v_token.id)
  RETURNING id INTO v_response_id;
  UPDATE public.nt_callups
  SET selection_status=v_next_status,
      response_note=COALESCE(NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_reason,'')),500),''),'Player response submitted through the secure online portal'),
      responded_at=pg_catalog.now(),updated_at=pg_catalog.now()
  WHERE id=v_token.callup_id;
  UPDATE public.nt_callup_portal_tokens SET used_at=pg_catalog.now() WHERE id=v_token.id;
  RETURN pg_catalog.jsonb_build_object('response_id',v_response_id,'response',p_response,'selection_status',v_next_status,'submitted_at',pg_catalog.now());
END;
$function$;

CREATE OR REPLACE FUNCTION public.nt_apply_callup_delivery_event(
  p_provider_key text,p_provider_event_id text,p_provider_message_id text,p_event_type text,
  p_delivery_status text,p_provider_occurred_at timestamptz DEFAULT NULL,
  p_error_code text DEFAULT NULL,p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_communication_id uuid;
  v_event_id uuid;
  v_occurred_at timestamptz := COALESCE(p_provider_occurred_at,pg_catalog.now());
BEGIN
  IF p_provider_key NOT IN ('resend','meta_whatsapp')
     OR p_delivery_status NOT IN ('queued','sent','delayed','delivered','read','bounced','complained','undelivered','failed')
     OR p_provider_event_id IS NULL OR p_provider_message_id IS NULL THEN
    RAISE EXCEPTION 'Invalid provider delivery event';
  END IF;
  SELECT c.id INTO v_communication_id FROM public.nt_callup_communications c
  WHERE c.provider_key=p_provider_key AND c.provider_message_id=p_provider_message_id LIMIT 1;
  INSERT INTO public.nt_callup_delivery_events(
    communication_id,provider_key,provider_event_id,provider_message_id,event_type,
    delivery_status,provider_occurred_at,error_code,metadata
  ) VALUES (
    v_communication_id,p_provider_key,p_provider_event_id,p_provider_message_id,
    pg_catalog.left(p_event_type,120),p_delivery_status,p_provider_occurred_at,
    NULLIF(pg_catalog.left(COALESCE(p_error_code,''),120),''),COALESCE(p_metadata,'{}'::jsonb)
  ) ON CONFLICT(provider_key,provider_event_id) DO NOTHING RETURNING id INTO v_event_id;
  IF v_event_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('duplicate',true,'matched',v_communication_id IS NOT NULL);
  END IF;
  IF v_communication_id IS NOT NULL THEN
    UPDATE public.nt_callup_communications
    SET provider_delivery_status=p_delivery_status,provider_last_event_at=v_occurred_at,
        provider_error_code=NULLIF(pg_catalog.left(COALESCE(p_error_code,''),120),'')
    WHERE id=v_communication_id AND (provider_last_event_at IS NULL OR provider_last_event_at<=v_occurred_at);
  END IF;
  RETURN pg_catalog.jsonb_build_object('duplicate',false,'matched',v_communication_id IS NOT NULL,'communication_id',v_communication_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.nt_link_callup_provider_message(
  p_communication_id uuid,p_provider_key text,p_provider_message_id text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_latest public.nt_callup_delivery_events%ROWTYPE;
BEGIN
  IF p_provider_key NOT IN ('resend','meta_whatsapp') OR p_provider_message_id IS NULL OR pg_catalog.length(p_provider_message_id)>300 THEN
    RAISE EXCEPTION 'Invalid provider message reference';
  END IF;
  UPDATE public.nt_callup_communications
  SET provider_key=p_provider_key,provider_message_id=p_provider_message_id
  WHERE id=p_communication_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Communication record not found'; END IF;
  UPDATE public.nt_callup_delivery_events
  SET communication_id=p_communication_id
  WHERE provider_key=p_provider_key AND provider_message_id=p_provider_message_id AND communication_id IS NULL;
  SELECT * INTO v_latest FROM public.nt_callup_delivery_events e
  WHERE e.communication_id=p_communication_id
  ORDER BY COALESCE(e.provider_occurred_at,e.received_at) DESC,e.received_at DESC LIMIT 1;
  IF v_latest.id IS NOT NULL THEN
    UPDATE public.nt_callup_communications
    SET provider_delivery_status=v_latest.delivery_status,
        provider_last_event_at=COALESCE(v_latest.provider_occurred_at,v_latest.received_at),
        provider_error_code=v_latest.error_code
    WHERE id=p_communication_id;
  END IF;
  RETURN pg_catalog.jsonb_build_object(
    'linked',true,'provider_key',p_provider_key,'provider_message_id',p_provider_message_id,
    'receipt_events_linked',(SELECT pg_catalog.count(*) FROM public.nt_callup_delivery_events e WHERE e.communication_id=p_communication_id)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.nt_issue_callup_portal_token(uuid,uuid,uuid,text,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.nt_get_callup_portal_context(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.nt_submit_callup_portal_response(text,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.nt_apply_callup_delivery_event(text,text,text,text,text,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.nt_link_callup_provider_message(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nt_issue_callup_portal_token(uuid,uuid,uuid,text,timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.nt_get_callup_portal_context(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.nt_submit_callup_portal_response(text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.nt_apply_callup_delivery_event(text,text,text,text,text,timestamptz,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.nt_link_callup_provider_message(uuid,text,text) TO service_role;

COMMENT ON TABLE public.nt_callup_portal_tokens IS 'Hashed, expiring, single-use bearer tokens for player call-up responses. Raw tokens are only returned once by the protected issuance Edge Function.';
COMMENT ON TABLE public.nt_callup_delivery_events IS 'Deduplicated, provider-signature-verified delivery receipt events. Unmatched events remain available for later message-ID association.';
COMMENT ON COLUMN public.nt_callup_communications.provider_delivery_status IS 'Provider-supplied delivery state populated only by signed provider webhooks, not by client-entered manual outcomes.';
