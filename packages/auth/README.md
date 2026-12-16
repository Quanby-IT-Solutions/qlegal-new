# @repo/auth

Shared Better Auth configuration for backend and web applications.

## Structure

```
packages/auth/
├── src/
│   ├── index.ts          # Package exports
│   └── config.ts         # Better Auth configuration
└── package.json
```

## Usage

### Backend (NestJS)

The auth instance is configured and used via the `AuthModule`:

```typescript
import { auth } from "@repo/auth"

// Access auth API
const session = await auth.api.getSession({ headers })
```

### Web (Next.js)

Use the auth client from `services/better-auth/`:

```typescript
import { authClient } from "@/services/better-auth/auth-client"

// Sign in
await authClient.signIn.email({ email, password })

// Get session
const session = await authClient.getSession()
```

## Configuration

The auth instance is configured in `src/config.ts` with:

- Email + password authentication
- Google OAuth (optional)
- Session management
- Database adapter (Drizzle)

## Environment Variables

Required in the **backend** `.env`:

| Variable                      | Description                     |
| ----------------------------- | ------------------------------- |
| `BETTER_AUTH_SECRET`          | Auth secret key                 |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Comma-separated trusted origins |
| `GOOGLE_CLIENT_ID`            | Google OAuth client ID          |
| `GOOGLE_CLIENT_SECRET`        | Google OAuth client secret      |
| `APPLE_CLIENT_ID`             | `com.quanbyit.qlegal` (optional; Sign in with Apple is off unless both Apple vars are set) |
| `APPLE_CLIENT_SECRET`         | ES256 JWT signed with the Sign in with Apple key: `iss` = `CJFB43H22U`, `sub` = `com.quanbyit.qlegal`, `aud` = `https://appleid.apple.com`, max 6 months, rotate before expiry. Never commit the key or the JWT. (optional) |
