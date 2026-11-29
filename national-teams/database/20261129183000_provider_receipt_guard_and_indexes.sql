-- Tighten and complete provider receipt permissions after portal/receipt rollout.
-- Provider fields can only be modified from the protected SECURITY DEFINER RPCs owned by postgres.
-- Browser users continue to use the immutable, one-time manual outcome path.

CREATE INDEX IF NOT EXISTS nt_callup_portal_tokens_issued_by_idx
  ON public.nt_callup_portal_tokens(issued_by);
CREATE INDEX IF NOT EXISTS nt_callup_responses_portal_token_id_idx
  ON public.nt_callup_responses(portal_token_id);

DROP POLICY IF EXISTS nt_callup_portal_tokens_no_user_access ON public.nt_callup_portal_tokens;
CREATE POLICY nt_callup_portal_tokens_no_user_access
  ON public.nt_callup_portal_tokens FOR ALL TO authenticated
  USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION private.guard_nt_callup_communication_outcome()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_provider_fields_changed boolean;
BEGIN
  IF row(
      NEW.id,NEW.callup_id,NEW.player_id,NEW.recipient_type,NEW.channel,
      NEW.recipient_name,NEW.recipient_address,NEW.message_subject,NEW.message_body,
      NEW.recorded_by,NEW.attempted_at
    ) IS DISTINCT FROM row(
      OLD.id,OLD.callup_id,OLD.player_id,OLD.recipient_type,OLD.channel,
      OLD.recipient_name,OLD.recipient_address,OLD.message_subject,OLD.message_body,
      OLD.recorded_by,OLD.attempted_at
    ) THEN
    RAISE EXCEPTION 'Communication attempt details are immutable';
  END IF;

  v_provider_fields_changed := row(
    NEW.provider_key,NEW.provider_message_id,NEW.provider_delivery_status,
    NEW.provider_last_event_at,NEW.provider_error_code
  ) IS DISTINCT FROM row(
    OLD.provider_key,OLD.provider_message_id,OLD.provider_delivery_status,
    OLD.provider_last_event_at,OLD.provider_error_code
  );

  IF v_provider_fields_changed THEN
    IF current_user <> 'postgres'
       OR row(NEW.attempt_status,NEW.outcome_note,NEW.updated_by,NEW.outcome_updated_at)
          IS DISTINCT FROM row(OLD.attempt_status,OLD.outcome_note,OLD.updated_by,OLD.outcome_updated_at) THEN
      RAISE EXCEPTION 'Provider receipt fields may only be changed by the protected receipt service';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.attempt_status <> 'initiated'
     OR NEW.attempt_status NOT IN ('sent_confirmed','delivery_confirmed','no_answer','failed','follow_up_required','completed')
     OR NEW.updated_by IS DISTINCT FROM auth.uid()
     OR NEW.outcome_updated_at IS NULL THEN
    RAISE EXCEPTION 'Only the original officer may record an outcome once for an initiated communication attempt';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.guard_nt_callup_communication_outcome() FROM PUBLIC,anon,authenticated;
