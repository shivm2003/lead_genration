# API Documentation (`/api/staff/*`)

- **Auth:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/change-password`.
- **Admins (SA):** `GET /admins`, `POST /admins`, `GET /admins/:id`, `PUT /admins/:id`, `PATCH /admins/:id/status`, `POST /admins/:id/reset-password`.
- **Monitoring:** `POST /activity/heartbeat`, `POST /activity/event`, `GET /superadmin/activity`, `GET /superadmin/activity/:adminId`, `GET /superadmin/sessions`, `POST /superadmin/sessions/:id/revoke`, `GET /superadmin/stream` (SSE), `GET /notifications`, `PATCH /notifications/read`.
- **Excel/CSV Import (SA):** `POST /leads/import/preview`, `POST /leads/import/confirm`, `GET /leads/import/history`, `GET /leads/import/:id`, `GET /leads/import/:id/errors`, `GET /leads/import/:id/errors.csv`.
- **Leads (Role-Scoped):** `GET /leads`, `GET /leads/:id`, `PATCH /leads/:id/status`, `POST /leads/:id/notes`.
- **Assignment (SA):** `POST /leads/:id/assign`, `POST /leads/bulk-assign`, `POST /leads/auto-assign`, `GET /leads/assignments`, `GET /leads/:id/assignments/history`, `GET /assignment-settings`, `PUT /assignment-settings`.
- **Calling:** `POST /calls/initiate`, `POST /calls/:id/outcome`, `GET /calls/my-history` (audit timestamps redacted), `GET /superadmin/calls`, `GET /superadmin/calls/:id`, `GET /superadmin/calls/export.csv`.
- **WhatsApp:** `GET /whatsapp/templates`, `POST /whatsapp/templates`, `PUT /whatsapp/templates/:id`, `PATCH /whatsapp/templates/:id/status`, `POST /whatsapp/templates/:id/duplicate`, `GET /whatsapp/templates/:id/versions`, `DELETE /whatsapp/templates/:id`, `POST /whatsapp/prepare-message`, `POST /whatsapp/activity`.
- **Follow-ups:** `GET /followups`, `POST /followups`, `PUT /followups/:id`, `PATCH /followups/:id/complete`.
- **Analytics, Audit & Settings:** `GET /analytics/superadmin`, `GET /analytics/admin`, `GET /analytics/conversions`, `GET /analytics/lead-distribution`, `GET /superadmin/reports/export.xlsx`, `GET /audit-logs`, `GET /settings`, `PUT /settings`.

