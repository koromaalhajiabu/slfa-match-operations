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
