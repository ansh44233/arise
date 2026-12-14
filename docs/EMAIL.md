# Email codes (sign-up and password reset)

Bimzi sends 6-digit codes by email for sign-up and "Forgot password". It uses plain SMTP, so a free Gmail account works.

## Free setup with Gmail

1. Use a Gmail account for the app (a new one like `bimzi.noreply@gmail.com` is best).
2. Turn on 2-Step Verification: https://myaccount.google.com/security
3. Make an app password: https://myaccount.google.com/apppasswords (name it "Bimzi"). Google shows 16 letters.
4. Add to the app's `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=bimzi.noreply@gmail.com
SMTP_PASS=the16letterapppassword
MAIL_FROM=Bimzi <bimzi.noreply@gmail.com>
```

5. Restart the app. `GET /api/auth/config` shows `"emailCodes": true`.

Gmail allows roughly 500 emails a day this way. When the app grows past that, switch the same five values to another SMTP provider; no code changes.

## Without email set up

Sign-up works without a code (accounts are created right away) and "Forgot password" says reset is not set up. This keeps local testing simple.

## Limits built in

- A code works for 10 minutes and only once. Five wrong tries burn it.
- One code per minute and five per hour for each email.
- Ten wrong passwords for one login name in 15 minutes pauses that login for 15 minutes.
- Changing or resetting a password logs out every other device.
