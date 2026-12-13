# JewelJothi Technologies — Internal Agency Work Tracking CRM

Production-ready, mobile-responsive internal CRM and daily agency work-management web app built for **JewelJothi Technologies** (https://jeweljothi.com/).

---

## 1. Setup & Quick Start

```bash
# 1. Start the live server on http://localhost:3000
npm start

# 2. Run the automated verification test suite (OTP, RBAC, Drag & Drop, Real-Time Sync, Exports)
npm test

# 3. Create an on-demand database backup
npm run backup

# 4. Clear or re-seed sample testing data
node server/seed-cli.js --clear
npm run seed
```

---

## 2. Mobile OTP Authentication & Allowed Users

The first screen is a **Mobile Number + SMS OTP Login Page**:
1. Only mobile numbers added by an Admin in the **Allowed Users** list (`users` table) can request an OTP.
2. Any other mobile number is blocked with: `"This number is not authorised. Contact your admin."`
3. Login requires verifying a **6-digit SMS OTP** (5-minute expiry, 30-second resend timer, max 5 rate-limited attempts). Number-only login without OTP is strictly prohibited.
4. Deactivating a user's mobile number in the **Admin Panel** immediately invalidates their session and forces an instant real-time logout across open browsers.

### Seeded Allowed Mobile Numbers (Default Country Code `+91`)

| Mobile Number | Name | Role | Access Scope |
| :--- | :--- | :--- | :--- |
| `9842210001` | Karthik J. | `Admin` | Full access, Allowed Users, delete records, view client contacts & credentials |
| `9842210002` | Rahul Sundaram | `Video Editor` | Shared visibility; can edit/move only tasks assigned to him |
| `9842210003` | Ananya Mohan | `Digital Marketing` | Shared visibility; can edit/move only tasks assigned to her |
| `9842210004` | Priya Venkat | `Script Writer` | Shared visibility; can edit/move only tasks assigned to her |
| `9842210005` | Dinesh Kumar | `Web Developer` | Shared visibility; can edit/move only tasks assigned to him |
| `9842210006` | Sanjay Krishnan | `Video Generator` | Shared visibility; can edit/move only tasks assigned to him |
| `9842210007` | Vikram Sethupathi | `Client Relationship Handler` | Manages Lead Pipeline & converts leads into active companies |

---

## 3. External Credentials Disclosure (SMS OTP & Supabase)

1. **SMS OTP Provider (Twilio / MSG91)**:
   - **Production**: Requires live SMS gateway credentials (`SMS_PROVIDER=twilio` or `msg91`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, or `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`) in `.env`.
   - **Local Development Only**: When `NODE_ENV=development` and `DEV_MODE_OTP=true`, the OTP verification screen displays a clearly labelled `🔧 DEV-MODE OTP` banner so you can test the full 6-digit OTP verification flow locally without paid SMS gateway credentials. Setting `NODE_ENV=production` or `DEV_MODE_OTP=false` disables this helper completely.
2. **Database & Real-Time Sync (Local SQLite + SSE & Supabase Postgres Ready)**:
   - **Local Out-of-the-Box Mode**: Uses Node's built-in persistent `node:sqlite` (`./data/jeweljothi_crm_v3.sqlite`) + Server-Sent Events (`/api/realtime/stream`) so two open browser windows sync task moves, completions, and toasts in real time without external cloud keys.
   - **Supabase Cloud Mode**: Full Postgres DDL, Row Level Security (RLS) policies, and `supabase_realtime` publication are provided in [`supabase/migrations/001_jeweljothi_schema_and_rls.sql`](supabase/migrations/001_jeweljothi_schema_and_rls.sql). Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env` when connecting to a hosted Supabase instance.
