# Finance & Development Resend delivery setup

The Finance project has a dedicated sender Edge Function for pending staff invitations and a signed webhook for delivery receipts. It is independent from the National Teams Supabase project.

## 1. Configure Edge Function Secrets

Open [Finance Supabase Edge Function Secrets](https://supabase.com/dashboard/project/wjgbifrzbepoylsesovg/functions/secrets) and add:

- `RESEND_API_KEY`: a Resend API key with email-sending permission.
- `RESEND_FROM_EMAIL`: a sender identity on a domain verified in Resend.
- `RESEND_WEBHOOK_SECRET`: the signing secret returned when creating the webhook in step 2.

Do not put these values in `config.js`, the browser, GitHub, SQL files or chat.

## 2. Create the Resend webhook

Create a webhook in the Resend dashboard using this endpoint:

`https://wjgbifrzbepoylsesovg.supabase.co/functions/v1/slfa-invitation-delivery-webhook`

Subscribe to these events: `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`, and `email.suppressed`.

Copy the webhook signing secret to the Finance project's `RESEND_WEBHOOK_SECRET` setting. This function verifies the Resend signature before changing delivery status.

## 3. Send or resend an invitation

In Finance & Development, open **Access Management**. Create the staff invitation, then choose **Send invitation email**. Subsequent sends appear as **Resend invitation email** until the invite is accepted. The recipient must register with the same email address used for the invitation.

The application records each attempt in `slfa_invitation_delivery_attempts`. Resend's signed webhook updates the delivery status. A successful API response means Resend accepted the message; it is not proof that the recipient's mailbox received it.


## Automated Finance workflow alerts

The Finance database queues email alerts when its existing workflow notification system writes a Finance approval or status notification. Project milestone status changes also generate an in-app notification for the assigned project manager, which is added to the email queue. The dispatcher runs every minute through Supabase Cron, processes in small batches and retries transient failures up to five attempts. The outbox records each provider message ID and the signed webhook updates sent, delivered, delayed, bounced and complained states.

The dispatcher function is `finance-notification-dispatch`. Its cron authentication token is generated inside Supabase Vault; it is not a browser credential and is not stored in the GitHub repository. The Resend API key and verified sender identity must still be set as Edge Function Secrets before outbound emails can be delivered.
