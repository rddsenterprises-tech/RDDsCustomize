# RDDS Customized payment setup

## Implemented payment methods
- Cash on Delivery: active by default.
- SadaPay Direct Transfer: customers see the account details configured in Admin > Payment settings, upload a transfer receipt (private Supabase Storage bucket, max 5 MB), and enter the transaction reference. An admin must review the proof before the order becomes Paid.
- Safepay Hosted Checkout: payment tracker creation and signed webhook handling run in Supabase Edge Functions. The browser never receives the Safepay secret key.

## SadaPay setup
1. Open https://rddscustomize.vercel.app/admin.html and sign in as an administrator.
2. Open Payment settings.
3. Enter SadaPay account title and IBAN/account number (and optional bank name/instructions).
4. Save and enable SadaPay.

## Safepay server-side secrets
Add these in Supabase Dashboard > Project Settings > Edge Functions > Secrets for project sxwoyjcqciznpksbbnwb. These are NOT VITE_ variables and must not be put in browser code or a public GitHub file.

- SAFEPAY_API_KEY = Safepay merchant public API key
- SAFEPAY_SECRET_KEY = Safepay merchant secret key
- SAFEPAY_WEBHOOK_SECRET = webhook HMAC shared secret from Safepay Developer > Endpoints
- SAFEPAY_ENVIRONMENT = sandbox (switch to production only after live approval and testing)
- STORE_URL = https://rddscustomize.vercel.app

Supabase project URL, anon key and service role key are supplied to Edge Functions by Supabase. Never expose the service role key.

## Safepay webhook
Register this HTTPS endpoint in Safepay Developer > Endpoints and subscribe to the payment.succeeded event (2.0.0):
https://sxwoyjcqciznpksbbnwb.supabase.co/functions/v1/safepay-webhook

The webhook verifies X-SFPY-SIGNATURE using SAFEPAY_WEBHOOK_SECRET and only marks the matching order Paid when the signed event reports TRACKER_ENDED, PKR, and the expected amount.

## Go-live checklist
- Add the five Edge Function secrets above.
- Configure the Safepay webhook endpoint and shared secret.
- Enter SadaPay details in Admin.
- Test SadaPay receipt upload/review and Safepay sandbox success/failure before enabling either method for customers.
- Set SAFEPAY_ENVIRONMENT=production only after Safepay enables the live account.
