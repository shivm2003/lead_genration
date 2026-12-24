# Deployment Guide

1. Push `main` to GitHub (`git push origin main`).
2. Render automatically deploys `backend/` and runs `initializeDatabase()`, `seedAdminUser(pool)`, and `seedDefaultWhatsAppTemplates(pool)`.
3. Verify `https://lead-genration-1.onrender.com/api/staff/auth/login` responds with `400` on empty `{}`.
4. Build and distribute `staff-mobile/` via `eas build -p android --profile preview` (APK) or `--profile production` (AAB / App Store).

