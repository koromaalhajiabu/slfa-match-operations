# SLFA National Teams — Player Portal and Delivery Receipt Setup

This application uses two Supabase Edge Functions in the dedicated National Teams project.

- Project: `bixmywzrxunoaukavndh`
- Player portal endpoint: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-player-response-portal`
- Provider webhook endpoint: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook`
- Outbound call-up sender: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-send-player-callup`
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

1. Create or use a Resend account and verify the email sending domain. The National Teams `nt-send-player-callup` function sends official call-up emails through Resend when `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are configured. Staff invitation emails use the separate `nt-send-staff-invitation` function and the same API key and sender address.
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

## Automatic outbound official call-up sending (Resend, Meta WhatsApp and Twilio)

The Player Communications screen now has a **Send official call-up** control for each outstanding invitation. Sending runs in the National Teams Supabase project and requires an active `NT_SYSTEM_ADMIN` or `NT_TEAM_MANAGER` session. It sends only for call-ups in `INVITED` status and only when the player's contact record is marked verified. Missing credentials cause that channel to fail closed.

### Resend email secrets
- `RESEND_API_KEY` — Resend API key.
- `RESEND_FROM_EMAIL` — sender identity on a domain verified in Resend.
- `RESEND_WEBHOOK_SECRET` — webhook signing secret.
Webhook: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook?provider=resend`
Subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, and `email.complained`.

### Meta WhatsApp Cloud API secrets
- `META_ACCESS_TOKEN` — system-user token with WhatsApp messaging permission.
- `META_PHONE_NUMBER_ID` — WhatsApp Business phone-number ID.
- `META_GRAPH_API_VERSION` — supported Graph API version in `vNN.N` format.
- `META_WHATSAPP_TEMPLATE_NAME` — approved template name.
- `META_WHATSAPP_TEMPLATE_LANGUAGE` — template language code (defaults to `en`).
- `META_APP_SECRET` — Meta app secret used to validate callbacks.
- `META_WEBHOOK_VERIFY_TOKEN` — private random verification token also entered in Meta webhook setup.
Webhook: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook?provider=meta_whatsapp`
The approved WhatsApp template must have exactly four body placeholders in this order: player name, event title, event dates, and venue. Proactive call-ups use an approved template; the system does not assume free-form messages are permitted outside the customer-service window.

### Twilio SMS secrets
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER` — SMS-capable sender enabled for the destination country.
The sender automatically supplies this callback: `https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-provider-delivery-webhook?provider=twilio`.
Twilio callbacks are validated with the Twilio request signature. Queued, sent, delivered, undelivered and failed statuses are recorded against the message SID.

### Configure secrets safely
Open [National Teams Edge Function Secrets](https://supabase.com/dashboard/project/bixmywzrxunoaukavndh/functions/secrets). Add only the values for providers you have configured. Do not place them in GitHub, public JavaScript, HTML, or player pages. Supabase Edge Functions read saved secrets at runtime; redeployment is not required after a secret is saved.

### Operational sequence
1. Verify the player's email or phone number with the player or authorised guardian and mark the contact record verified.
2. Confirm the call-up and event details.
3. In Player Communications, choose Email, WhatsApp or SMS and press **Send official call-up**.
4. Confirm the action. The system records the communication and stores the provider message ID automatically.
5. The provider webhook updates the receipt. “Sent” means the provider accepted the request; it does not prove the player received or read it.
6. Use the secure player response link separately when the player must formally accept or decline.

## Operational limitations and safeguards

- Provider credentials, sender identities, approved WhatsApp template and webhook subscriptions must be configured before each channel can send.
- No real outbound messages have been sent or end-to-end provider receipts verified during deployment.
- A provider-accepted status is not proof of handset delivery or that a player read the message.
- The secure player response link remains a separate step and must be sent to the player's verified contact.
- Do not enter provider secrets, service-role keys or webhook signing secrets into GitHub, browser configuration, this repository, or a player-facing page. Store them only in Supabase Edge Function Secrets.
- Test with a controlled test recipient and a non-sensitive test call-up before using the workflow with real players.



## Staff invitation email and resend

In Access Management, the Platform Owner or National Teams System Administrator can send an invitation email for each pending staff invitation. The recipient must register using the exact invited email address. The application activates the role only after the account is matched to the pending invitation. The **Resend invitation email** action remains available until the invitation is accepted.

The invitation sender is deployed as:
`https://bixmywzrxunoaukavndh.supabase.co/functions/v1/nt-send-staff-invitation`

The invitation receipt webhook is:
`https://bixmywzrxunoaukavndh.supabase.co/functions/v1/slfa-invitation-delivery-webhook`

Add `RESEND_INVITATION_WEBHOOK_SECRET` to this project's Edge Function Secrets for the new invitation webhook. Keep the existing `RESEND_WEBHOOK_SECRET` unchanged; it is used by the player call-up receipt webhook at `nt-provider-delivery-webhook?provider=resend`. The two webhook endpoints have different signing secrets.

Subscribe the invitation webhook to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`, and `email.suppressed`. Only signed Resend events update the invitation delivery ledger.
