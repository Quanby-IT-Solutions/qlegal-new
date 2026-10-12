# Merged Shared Backend Auth Deployment

This deployment runs one Nest backend for the QLegal and Notario white-label webs.
Better Auth must use the browser-visible platform origin for OAuth callback and
MFA redirects, even when both domains proxy to the same backend process.

For the broader data model behind this deployment, see
[Merged White-Label Backend Architecture](./merged-whitelabel-backend-architecture.md).

## Backend

Set these on the shared backend process:

```bash
NODE_ENV=production
BETTER_AUTH_URL=https://merged-qlegal.quanbyit.com
BETTER_AUTH_TRUSTED_ORIGINS=https://merged-qlegal.quanbyit.com,https://merged-notarioph.quanbyit.com
CORS_ORIGINS=https://merged-qlegal.quanbyit.com,https://merged-notarioph.quanbyit.com
LMS_INTEGRATION_QLEGAL_RETURN_URI=https://merged-qlegal.quanbyit.com/sso/callback
LMS_INTEGRATION_NOTARIO_RETURN_URI=https://merged-notarioph.quanbyit.com/sso/callback
```

Notes:

- `BETTER_AUTH_URL` is only the fallback/canonical origin. Request handling uses
  the trusted incoming `Origin` or `X-Forwarded-Host` origin when available.
- Do not set `BETTER_AUTH_COOKIE_DOMAIN` for these two domains unless the product
  intentionally wants one cookie shared across the whole parent domain. Host-only
  cookies avoid QLegal and Notario browser sessions overwriting each other.
- Keep both domains in Google OAuth authorized JavaScript origins.
- Keep both callback URLs in Google OAuth authorized redirect URIs:
  - `https://merged-qlegal.quanbyit.com/api/v1/auth/callback/google`
  - `https://merged-notarioph.quanbyit.com/api/v1/auth/callback/google`
- `LMS_INTEGRATION_COURSE_URL` can stay shared because it points to QLearn, but
  each platform needs its own LMS return URI so QLearn sends users back to the
  white-label host they started from.

## QLegal Web

Set these on the QLegal web process:

```bash
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://merged-qlegal.quanbyit.com
NEXT_PUBLIC_API_BASE_URL=https://merged-qlegal.quanbyit.com/api
NEXT_PUBLIC_API_VERSION=v1
NEXT_PUBLIC_PLATFORM_ID=qlegal
BACKEND_PROXY_ORIGIN=http://127.0.0.1:3700
```

## Notario Web

Set these on the Notario web process:

```bash
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://merged-notarioph.quanbyit.com
NEXT_PUBLIC_API_BASE_URL=https://merged-notarioph.quanbyit.com/api
NEXT_PUBLIC_API_VERSION=v1
NEXT_PUBLIC_PLATFORM_ID=notarioph
BACKEND_PROXY_ORIGIN=http://127.0.0.1:3700
```

## Nginx Shape

Both public domains should expose auth/API as same-origin URLs and proxy those
requests to the shared backend:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3700;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
}

location /socket.io/ {
    proxy_pass http://127.0.0.1:3700;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

Then proxy `/` to the platform's own Next.js web process.
