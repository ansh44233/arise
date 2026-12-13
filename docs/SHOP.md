# Shop and Ascend

## Shards (free currency)
- Daily reward: 40 Shards, +10 for each day in a row (up to +60). Ascend doubles it.
- Level up by chatting: 50 + 10 x the new level.
- Spend them in **Settings > Shop** on frames, card effects and titles. Bought items show up in **Settings > Profile**.
- Prices live in `src/lib/profileStyle.ts` (`price`), rules in `src/lib/shop.ts`.

## Ascend (premium, real money)
₹99 / month or ₹999 / year (`PLANS` in `src/lib/shop.ts`). Perks: double daily Shards, the Eclipse frame, Galaxy effect, Ascended title and badge.

### Taking payments with Razorpay (no monthly fee, they take a small cut per payment)
1. Sign up at https://dashboard.razorpay.com and finish KYC (PAN + bank account).
2. Settings > API Keys > Generate Key. Start with **Test mode** keys to try it.
3. On the VPS add to `/opt/arise/app/.env` (type them yourself, never paste them in chat):
   ```
   RAZORPAY_KEY_ID=rzp_live_xxx
   RAZORPAY_KEY_SECRET=xxx
   ```
4. `systemctl restart arise`. The Ascend buttons switch on by themselves.

Razorpay needs a website with HTTPS and a policy page for live mode, so switch to live keys after the domain is set up.

### Giving Ascend by hand (UPI, gifts, giveaways)
Set a long random `ADMIN_KEY` in `.env` (16+ characters), restart, then on the VPS:
```
curl -X POST http://127.0.0.1:3100/api/premium/grant \
  -H "x-admin-key: $(grep ^ADMIN_KEY /opt/arise/app/.env | cut -d= -f2)" \
  -H 'content-type: application/json' \
  -d '{"username":"their_username","plan":"MONTH","note":"UPI ref 1234"}'
```
Time left on an active plan is kept; the new days are added on top.
