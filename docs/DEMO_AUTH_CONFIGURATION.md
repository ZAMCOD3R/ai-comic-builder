# Development Demo Authentication

## Enable locally

Set this only in local `.env.local`:

```env
DEMO_AUTH_ENABLED=true
```

Run `pnpm dev` and open `/en`. Unauthenticated browser navigation redirects to `/en/login`. Login creates a seven-day, HTTP-only, same-site demo session and preserves the existing `ai_comic_uid` workspace fingerprint. Logout clears only the demo session, not project data or uploads.

## Safety boundary

- `isDemoAuthEnabled()` requires both `DEMO_AUTH_ENABLED=true` and `NODE_ENV !== production`.
- Project collection and project-ownership APIs require the demo session while local demo mode is active.
- `.env.example` defaults the flag to `false`.
- This is a passwordless local demonstration gate, not production authentication.

For public deployment, keep the flag false and add real authentication, server-side sessions, CSRF protection, user lifecycle, quotas, audit logging, and account recovery before exposing private projects.
