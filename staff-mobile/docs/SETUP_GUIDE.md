# Setup & Deployment Guide

## Environment Variables (`backend/.env` and Render)
- `DATABASE_URL` — Neon PostgreSQL connection string.
- `JWT_SECRET` — Long random secret.
- `ADMIN_PASSWORD` — Password for `/leads` and seeded Super Admin **Shivam Mishra**.
- `MOBILE_ADMIN_NAME="Shivam Mishra"`
- `MOBILE_ADMIN_PHONE="9198496753"`
- `MOBILE_ADMIN_EMAIL="loansolutions2026@gmail.com"`

## Run Locally
1. `cd backend && npm start` (migrations, Super Admin seed, and default WhatsApp templates run automatically).
2. `cd staff-mobile && npm start` (point `app.json` → `extra.apiUrl` to your Render URL or local LAN IP).

## Android APK Build (EAS)
```bash
cd staff-mobile
eas login
eas init
eas build -p android --profile preview
```

