# SLFA National Teams — Player Portal and Delivery Receipt Setup

This application uses two Supabase Edge Functions in the dedicated National Teams project.

- Project: `bixmywzrxunoaukavndh`
- Player portal endpoint: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-player-response-portal`
- Provider webhook endpoint: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook`
- Edge Function secrets: https://supabase.com/dashboard/project/bixmywzrxunoaukavndh/functions/secrets

## Player response portal

An active National Teams System Administrator or Team Manager opens Player Communications and uses **Create / reissue link** beside a call-up in INVITED status. The application creates a cryptographically random link, stores only its SHA-256 hash, and returns the raw link once for the officer to copy and send to the player.

The link:
- expires after 14 days;
- can be submitted only once;
- is revoked when a replacement link is issued;
- cannot be used to access the staff dashboard or another player's records;
- allows acceptance or decline and an optional note (up to 500 characters).

A successful response updates the existing call-up status and adds a response record marked `player_portal`. The portal does not require a player dashboard login. Underage players must respond with appropriate parent/guardian involvement under SLFA safeguarding procedures.

## Resend email delivery receipts

1. Create or use a Resend account and verify the email sending domain. Configure the sending service separately; this project currently does not send email through Resend automatically.
2. In Resend, create a webhook with this endpoint:

   `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook?provider=resend`

3. Subscribe to the relevant email events: `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, and `email.complained`.
4. Copy the webhook signing secret (the `whsec_...` value) into Supabase Edge Function Secrets as:

   `RESEND_WEBHOOK_SECRET`

5. When an email is sent through Resend, obtain its returned email ID. In Player Communications, find the corresponding email attempt, enter that ID in the Resend field, and select **Link ID**. A matching signed receipt will then update the record and appear in the provider receipt event ledger.

Resend's webhook signature is verified against the raw request body. Duplicate event IDs are stored only once.

## Meta WhatsApp Cloud API delivery receipts

1. Set up an approved Meta WhatsApp Business Platform application and configure its webhook subscription for WhatsApp message status events.
2. Use this callback URL:

   `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook?provider=meta_whatsapp`

3. Add these Supabase Edge Function secrets:

   - `META_APP_SECRET` — the Meta app secret used to validate the webhook signature.
   - `META_WEBHOOK_VERIFY_TOKEN` — a private random string that you create and also enter in the Meta webhook setup form.

4. Complete Meta's GET webhook verification using the same verify token.
5. When your WhatsApp Cloud API send call returns a message ID (usually a `wamid...` value), link it to the matching WhatsApp communication record in Player Communications using **Link ID**.

The callback validates the `X-Hub-Signature-256` HMAC signature and records Meta's sent, delivered, read and failed status events. Duplicate status events are deduplicated.

## Important current boundaries

- The player response portal is deployed and can be used after the GitHub Pages update is published.
- The provider webhook receiver is deployed, but it will return a configuration error until the provider secrets are entered.
- The current Communications Centre still opens the phone's email/WhatsApp/SMS application for manual sending. Resend and Meta Cloud API outbound sending are not wired into the screen yet.
- Provider message IDs must currently be linked manually in the Communications Centre. Once linked, authenticated provider callbacks update the delivery receipt state.
- SMS/Twilio delivery receipts are not implemented in this version.
- Do not enter provider secrets, service-role keys or webhook signing secrets into GitHub, the browser configuration, this repository, or a player-facing page. Store them only in the Supabase Edge Function Secrets screen.
- Test with a controlled test recipient and non-sensitive test call-up before using the workflow with real players.

