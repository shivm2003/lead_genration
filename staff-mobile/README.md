# Loan Solutions — Staff Mobile App (`staff-mobile/`)

Unified React Native (Expo SDK 58) mobile application for **Super Admin** and **Admin** staff managing Loan Solutions calling leads, assignments, native calling audits, WhatsApp templates, follow-ups, live activity monitoring, and reports.

- Uses the **same Express backend** (`backend/`), **same Neon PostgreSQL database** (all tables prefixed `loan_solutions_*`), **same brand logo & tagline** (`"Your Dream • Our Support"`), and **identical Login screen design** as the customer `mobile/` app.
- Automatically detects `staffRole` (`SUPER_ADMIN` or `ADMIN`) after login and renders strict role-gated navigation & permissions.

## Quick Start
```bash
cd staff-mobile
npm install
npx expo start
```

## Documentation
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md)
- [API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)
- [SETUP_GUIDE.md](./docs/SETUP_GUIDE.md)
- [DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md)
- [ADMIN_USER_GUIDE.md](./docs/ADMIN_USER_GUIDE.md)
- [SUPER_ADMIN_USER_GUIDE.md](./docs/SUPER_ADMIN_USER_GUIDE.md)
- [TESTING_REPORT.md](./docs/TESTING_REPORT.md)

