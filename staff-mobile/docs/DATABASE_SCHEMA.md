# Database Schema (`loan_solutions_*` prefix)

All tables live in the existing Neon PostgreSQL `public` schema, strictly prefixed `loan_solutions_*` to stay isolated from `EverythingRental`.

- **Extended:** `loan_solutions_users` (`employee_id`, `joining_date`, `last_login_at`, `last_logout_at`, `current_screen`, `created_by_user_id`), `loan_solutions_calling_batches`, `loan_solutions_calling_data` (`alternate_mobile`, `email`, `state`, `employment_type`, `company_name`, `existing_loan`, `source`, `custom_fields`, `assigned_admin_id`, `assigned_at`, `is_archived`, `do_not_contact`).
- **New tables:**
  1. `loan_solutions_admin_sessions`
  2. `loan_solutions_admin_activity_logs`
  3. `loan_solutions_lead_assignments`
  4. `loan_solutions_lead_import_errors`
  5. `loan_solutions_call_events`
  6. `loan_solutions_whatsapp_templates`
  7. `loan_solutions_whatsapp_template_versions`
  8. `loan_solutions_whatsapp_logs`
  9. `loan_solutions_lead_followups`
  10. `loan_solutions_lead_status_history`
  11. `loan_solutions_system_audit_logs`
  12. `loan_solutions_assignment_settings` (singleton `id=1`)
  13. `loan_solutions_staff_notifications`

All timestamps are stored in UTC (`CURRENT_TIMESTAMP`) and formatted to `Asia/Kolkata` (IST) for display.

