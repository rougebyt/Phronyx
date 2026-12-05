# Supabase Auth Email Templates

These HTML templates match the dark-mode palette of the Edu Intelligence web app (`#0a0f1e` backdrop, `#0d1117` cards, `#161e2e` surfaces, `#2563eb` primary actions).

## How to Install in Supabase Dashboard

1. Open your Supabase project dashboard.
2. Navigate to **Authentication -> Notifications -> Email Templates** (or **Authentication -> Email Templates** depending on dashboard version).
3. Copy each HTML file below into the matching template slot and save:

| File | Supabase Template Slot | Suggested Email Subject |
| --- | --- | --- |
| [`reset-password.html`](./reset-password.html) | **Reset Password** | `{{ .Token }} — Reset your Edu Intelligence password` |
| [`invite-user.html`](./invite-user.html) | **Invite User** | `You're invited to Edu Intelligence` |
| [`magic-link.html`](./magic-link.html) | **Magic Link** | `{{ .Token }} — Your Edu Intelligence sign-in code` |

## Important Notes for OTP Password Reset

- By default, Supabase's built-in **Reset Password** email template only includes `{{ .ConfirmationURL }}` (magic link) and omits `{{ .Token }}` (the 6-digit OTP code).
- [`reset-password.html`](./reset-password.html) includes **both** `{{ .Token }}` (used on `/forgot-password`) and `{{ .ConfirmationURL }}` (fallback link routing through `/auth/callback?next=/reset-password`), so both flows work seamlessly.
- Make sure your **Authentication -> URL Configuration** includes your app origin plus `/auth/callback` (for example `http://localhost:3000/auth/callback` and `https://your-domain.com/auth/callback`) in **Redirect URLs**.
