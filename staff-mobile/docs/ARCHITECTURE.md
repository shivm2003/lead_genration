# Architecture Overview

- **Client:** Expo SDK `~58.1.5` (React `19.3.0`, React Native `0.88.2`) in `staff-mobile/`.
- **Backend:** Express routers mounted at `/api/staff/*` (`backend/routes/staffRoutes.js`, `backend/routes/staffOpsRoutes.js`), reusing `backend/server.js`, `backend/db.js`, `exceljs`, `multer`, and `.env` (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_PASSWORD`, `MOBILE_ADMIN_*`).
- **Session & Security:** Session-backed 12h JWT + 14d refresh token hashed in `loan_solutions_admin_sessions`. Every protected call validates active session, non-deactivated account, and strict backend RBAC (`SUPER_ADMIN` vs `ADMIN`).
- **Real-Time Monitoring:** Foreground 30-second heartbeat (`AppState === 'active'`), navigation screen tracking, 90-second configurable inactivity threshold, plus SSE stream (`GET /api/staff/superadmin/stream`) with polling fallback on mobile.
- **Calling Honesty:** `tel:+91XXXXXXXXXX` records `CALL_INITIATED` server-side UTC timestamp via idempotency key before launching the native phone dialler. Initiation never claims connected/answered/duration. Internal audit timestamps are strictly redacted from all `ADMIN` API responses.
- **WhatsApp Honesty:** Active templates substitute dynamic variables and launch `https://wa.me/91XXXXXXXXXX?text=...`. Logged as `OPENED_WHATSAPP` (never claimed delivered/read).

