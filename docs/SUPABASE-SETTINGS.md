# Supabase settings

The local database takes these from `supabase/config.jsonc`. The hosted project does not read that file, so Rabin sets the same values by hand in the dashboard at stage 9. If one changes, change it in both places and here. Dashboard labels may differ slightly.

| Setting | Value | Name in `config.jsonc` |
|---|---|---|
| Allow new users to sign up | off | `auth.enable_signup` |
| Anonymous sign-ins | off | `auth.enable_anonymous_sign_ins` |
| Email provider | on. Turning it off stops every login, not only sign-up | `auth.email.enabled` |
| Confirm email | on | `auth.email.enable_confirmations` |
| Minimum password length | 12 | `auth.minimum_password_length` |
| Password requirements | letters and digits | `auth.password_requirements` |
| Require current password when changing it | on | `auth.email.require_current_password` |
| Authenticator app (TOTP): enrol and verify | on | `auth.mfa.totp` |
| Phone provider | off | `auth.sms.enabled` |
| Phone and WebAuthn as a second factor | off | `auth.mfa.phone`, `auth.mfa.web_authn` |
| Access token lifetime | 3600 seconds | `auth.jwt_expiry` |
| Schemas exposed by the data API | `public` only, so no `graphql_public` | `api.schemas` |
| Expose new tables automatically | off | `api.auto_expose_new_tables` |
| PostgreSQL version | 17, the same as local | `db.major_version` |

Notes
- Session timeouts are a paid feature. The database limits session age itself: 12 hours for the owner, 7 days for investors.
- The hosted sign-in limit is counted per address, and every login comes from our server. Stage 4 checks whether that limit is a problem and whether to forward the visitor's address.
