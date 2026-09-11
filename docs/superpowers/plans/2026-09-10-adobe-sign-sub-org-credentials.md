# Adobe Sign Per-Sub-Org Credentials Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each firm (sub-org) bring their own Adobe Acrobat Sign account — its own OAuth app, its own billing, its own transaction volume — instead of every firm sharing the one global Adobe account configured in `.env`.

**Architecture:** Mirrors the existing `doconchain_sub_org_credentials` pattern, but simpler: since we aren't provisioning a *new* Adobe org (the firm already owns one), the new table's primary key is our own `sub_orgs.id` directly — no separate invite/join table needed. `AdobeSignAuthService` and the existing global `AdobeSignOAuthController` routes are left completely untouched (zero regression risk to the current single-account flow); a new, isolated per-sub-org token cache and a new admin-only OAuth controller handle the multi-tenant path. `AdobeSignService.request()` gains one extra step: resolve credentials by the acting ENP's email, and if a sub-org row exists, route through the new per-sub-org path instead of the existing `AdobeSignAuthService`.

**Tech Stack:** NestJS, Drizzle ORM (Postgres), Zod + oRPC contracts, envelope-encryption (AES-256-GCM) for secrets at rest, Jest, React Query on the web side.

## Global Constraints

- Secrets at rest use the existing `encryptEnvelopeString(plain, keyMaterial)` / `decryptEnvelopeString(cipher, keyMaterial)` from `@/common/security/envelope-encryption`, keyed by `env.DATA_ENCRYPTION_KEY` — same as every other stored credential in this codebase (DocOnChain sub-org secrets).
- No behavior change to any existing call site of `AdobeSignService`'s public methods (all already pass `actingUserEmail`, which is what makes email-keyed resolution possible with zero call-site changes).
- No behavior change to `AdobeSignAuthService` or `AdobeSignOAuthController` (the global/parent flow) — new code is additive only.
- Admin endpoints for reading masked credentials are gated `["admin", "super_admin", "sub_org_admin"]` (`TENANT_ADMIN_ROLES`, matching the DocOnChain credentials endpoint); revealing a decrypted secret and completing the OAuth connect flow are gated `"super_admin"` only (matching `revealDoconchainSubOrgSecret` and the existing Adobe OAuth admin routes).
- Every admin action that touches a secret must audit-log via the existing `this.insertAudit(actorUserId, eventType, targetTable, targetId, payload)` helper, and the payload must never contain the raw secret (mirror `revealDoconchainSubOrgSecret`'s audit call, which logs metadata only).

---

## File Structure

**New files:**
- `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.ts` — credential resolution by email / by sub-org, mirrors `resolve-doconchain-api-credentials.ts`
- `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts`
- `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.ts` — isolated OAuth access-token cache + refresh, one per sub-org, with refresh-token rotation write-back to the DB row
- `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts`
- `apps/backend/src/services/adobe-sign/adobe-sign-sub-org-oauth.controller.ts` — admin-only per-sub-org OAuth authorize/callback (separate from the existing global `AdobeSignOAuthController`)
- `apps/web/features/admin/components/admin-sub-org-adobe-sign-credentials.tsx` — the new admin UI section (kept out of the already-1000+-line `admin-sub-orgs-content.tsx`)

**Modified files:**
- `packages/db/src/schema.ts` — add `adobeSignSubOrgCredentials` table
- `apps/backend/src/services/adobe-sign/adobe-sign.service.ts` — `request()` resolves credentials by email, branches to the new sub-org path when applicable
- `apps/backend/src/services/adobe-sign/adobe-sign.module.ts` — register the new controller
- `packages/contracts/src/modules/v1/admin/admin.schema.ts` — new zod schemas
- `packages/contracts/src/modules/v1/admin/admin.contract.ts` — new oRPC routes
- `apps/backend/src/modules/v1/admin/admin.service.ts` — new CRUD methods
- `apps/backend/src/modules/v1/admin/admin.controller.ts` — wire new endpoints
- `apps/web/features/admin/api/admin.hooks.ts` — new query/mutation hooks
- `apps/web/features/admin/components/admin-sub-orgs-content.tsx` — render the new section per sub-org

---

### Task 1: Database table

**Files:**
- Modify: `packages/db/src/schema.ts`

**Interfaces:**
- Produces: `adobeSignSubOrgCredentials` Drizzle table, columns: `subOrgId` (text, PK, FK → `subOrgs.id` cascade), `oauthClientId` (text, not null), `oauthClientSecretEncrypted` (text, not null), `oauthRefreshTokenEncrypted` (text, nullable), `apiBaseUrl` (text, not null), `clientSecretLast4` (text, nullable), `createdAt`/`updatedAt` (timestamp, not null, default now)

- [ ] **Step 1: Add the table definition**

Find the existing `doconchainSubOrgCredentials` table in `packages/db/src/schema.ts` (search for `export const doconchainSubOrgCredentials = createTable(`) and add this new table directly after it:

```ts
/**
 * Per-firm Adobe Acrobat Sign OAuth credentials. Unlike DocOnChain sub-orgs (provisioned
 * via an invite flow that creates a NEW external org id), a firm's Adobe account already
 * exists — we're just storing their OAuth app's creds against our own sub-org id directly,
 * so no separate invite/join table is needed here.
 */
export const adobeSignSubOrgCredentials = createTable(
	"adobe_sign_sub_org_credentials",
	t => ({
		subOrgId: t
			.text("sub_org_id")
			.primaryKey()
			.references(() => subOrgs.id, { onDelete: "cascade" }),
		oauthClientId: t.text("oauth_client_id").notNull(),
		oauthClientSecretEncrypted: t.text("oauth_client_secret_encrypted").notNull(),
		/** Null until the admin completes the one-time consent flow for this sub-org. */
		oauthRefreshTokenEncrypted: t.text("oauth_refresh_token_encrypted"),
		/** e.g. https://api.na1.adobesign.com — varies per Adobe account/shard. */
		apiBaseUrl: t.text("api_base_url").notNull(),
		clientSecretLast4: t.text("client_secret_last4"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [index("adobe_sign_sub_org_credentials_updated_at_idx").on(t.updatedAt)]
)
```

- [ ] **Step 2: Rebuild contracts/db and typecheck**

```bash
cd packages/db && npm run build
```

Expected: no TypeScript errors.

- [ ] **Step 3: Generate and apply the migration**

```bash
cd packages/db && npm run generate
```

Expected: a new migration folder under `packages/db/src/migrations/` containing a `CREATE TABLE "adobe_sign_sub_org_credentials"` statement. Review the generated SQL before continuing.

If your local DB was built via `drizzle-kit push` rather than `migrate` (check: `psql -c "\dt __drizzle_migrations"` — if the table is empty/missing, you're on `push`), apply with:

```bash
cd packages/db && npm run push
```

Otherwise:

```bash
cd packages/db && npm run migrate
```

- [ ] **Step 4: Verify the table exists**

```bash
PGPASSWORD=<your-password> psql -h localhost -p 5432 -U postgres -d "q-legal-new" -c "\d adobe_sign_sub_org_credentials"
```

Expected: shows the 7 columns above, `sub_org_id` as primary key.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "feat(db): add adobe_sign_sub_org_credentials table"
```

---

### Task 2: Credential resolver

**Files:**
- Create: `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.ts`
- Test: `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts`

**Interfaces:**
- Consumes: `adobeSignSubOrgCredentials` table from Task 1; `encryptEnvelopeString`/`decryptEnvelopeString`/`isEnvelopeEncrypted` from `@/common/security/envelope-encryption`; `env` from `@/config/env.config`
- Produces:
  - `type AdobeSignApiCredentialSource = "parent" | "sub-org"`
  - `type AdobeSignApiCredentials = { source: AdobeSignApiCredentialSource; oauthClientId: string; oauthClientSecret: string; oauthRefreshToken: string | null; apiBaseUrl: string; subOrgId?: string }`
  - `parentAdobeSignApiCredentialsFromEnv(): AdobeSignApiCredentials | null`
  - `decryptStoredAdobeSignSecret(stored: string, keyMaterial: string | undefined): string | null`
  - `resolveAdobeSignCredentialsForEmail(email: string, options?: { forceParent?: boolean }): Promise<AdobeSignApiCredentials | null>`
  - `resolveAdobeSignCredentialsForSubOrg(subOrgId: string): Promise<AdobeSignApiCredentials | null>`

- [ ] **Step 1: Write the failing tests**

Create `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts`:

```ts
import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import {
	decryptStoredAdobeSignSecret,
	parentAdobeSignApiCredentialsFromEnv,
	resolveAdobeSignCredentialsForEmail,
	resolveAdobeSignCredentialsForSubOrg,
} from "./resolve-adobe-sign-credentials"

const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

jest.mock("@/config/env.config", () => ({
	env: {
		ADOBE_SIGN_OAUTH_CLIENT_ID: "parent-client-id",
		ADOBE_SIGN_OAUTH_CLIENT_SECRET: "parent-client-secret",
		ADOBE_SIGN_OAUTH_REFRESH_TOKEN: "parent-refresh-token",
		ADOBE_SIGN_API_BASE_URL: "https://api.sg1.adobesign.com",
		DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
	},
}))

jest.mock("@repo/db/schema", () => ({
	users: { id: "users.id", email: "users.email", deletedAt: "users.deleted_at" },
	enpProfiles: { userId: "enp_profiles.user_id", subOrgId: "enp_profiles.sub_org_id" },
	adobeSignSubOrgCredentials: {
		subOrgId: "adobe_sign_sub_org_credentials.sub_org_id",
		oauthClientId: "adobe_sign_sub_org_credentials.oauth_client_id",
		oauthClientSecretEncrypted: "adobe_sign_sub_org_credentials.oauth_client_secret_encrypted",
		oauthRefreshTokenEncrypted: "adobe_sign_sub_org_credentials.oauth_refresh_token_encrypted",
		apiBaseUrl: "adobe_sign_sub_org_credentials.api_base_url",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

function mockCredentialQuery(rows: unknown[]) {
	const query = {
		from: jest.fn(),
		innerJoin: jest.fn(),
		where: jest.fn(),
		limit: jest.fn().mockResolvedValue(rows),
	}
	query.from.mockReturnValue(query)
	query.innerJoin.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

describe("resolveAdobeSignCredentialsForEmail", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.ADOBE_SIGN_OAUTH_CLIENT_ID = "parent-client-id"
		env.ADOBE_SIGN_OAUTH_CLIENT_SECRET = "parent-client-secret"
		env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN = "parent-refresh-token"
		env.ADOBE_SIGN_API_BASE_URL = "https://api.sg1.adobesign.com"
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("returns parent env credentials when forced", async () => {
		await expect(
			resolveAdobeSignCredentialsForEmail("enp@firm.test", { forceParent: true })
		).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the email is blank", async () => {
		await expect(resolveAdobeSignCredentialsForEmail("  ")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("returns parent env credentials when the ENP has no sub-org Adobe credentials", async () => {
		mockCredentialQuery([])
		await expect(resolveAdobeSignCredentialsForEmail("solo@notary.test")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
	})

	it("returns stored sub-org credentials for an ENP onboarded into a firm with Adobe configured", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: encryptEnvelopeString("firm-refresh-token", DATA_KEY),
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: "firm-refresh-token",
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("returns null refresh token when the firm hasn't completed the consent flow yet", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: null,
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("falls back to parent credentials when the stored client secret cannot be decrypted", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: "qlegal:v1:aes-256-gcm:not-valid",
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForEmail("enp@firm.test")).resolves.toEqual({
			source: "parent",
			oauthClientId: "parent-client-id",
			oauthClientSecret: "parent-client-secret",
			oauthRefreshToken: "parent-refresh-token",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})
	})
})

describe("resolveAdobeSignCredentialsForSubOrg", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("returns stored credentials for a target sub-org", async () => {
		mockCredentialQuery([
			{
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-client-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: null,
				apiBaseUrl: "https://api.na1.adobesign.com",
				subOrgId: "firm-org-1",
			},
		])

		await expect(resolveAdobeSignCredentialsForSubOrg("firm-org-1")).resolves.toEqual({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: null,
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})
	})

	it("returns null when no row exists for the sub-org", async () => {
		mockCredentialQuery([])
		await expect(resolveAdobeSignCredentialsForSubOrg("no-such-org")).resolves.toBeNull()
	})
})

describe("decryptStoredAdobeSignSecret", () => {
	it("returns plaintext values unchanged", () => {
		expect(decryptStoredAdobeSignSecret("  raw-secret  ", DATA_KEY)).toBe("raw-secret")
	})

	it("decrypts envelope-encrypted values", () => {
		const encrypted = encryptEnvelopeString("hidden-secret", DATA_KEY)
		expect(decryptStoredAdobeSignSecret(encrypted, DATA_KEY)).toBe("hidden-secret")
	})
})

describe("parentAdobeSignApiCredentialsFromEnv", () => {
	it("returns null when parent env credentials are incomplete", () => {
		env.ADOBE_SIGN_OAUTH_CLIENT_ID = ""
		expect(parentAdobeSignApiCredentialsFromEnv()).toBeNull()
	})
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd apps/backend && npx jest src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts
```

Expected: FAIL with "Cannot find module './resolve-adobe-sign-credentials'".

- [ ] **Step 3: Write the implementation**

Create `apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.ts`:

```ts
import { Logger } from "@nestjs/common"
import { and, eq, isNull, sql } from "drizzle-orm"

import { adobeSignSubOrgCredentials, enpProfiles, users } from "@repo/db/schema"

import { decryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

const log = new Logger("AdobeSignApiCredentials")

export type AdobeSignApiCredentialSource = "parent" | "sub-org"

export type AdobeSignApiCredentials = {
	source: AdobeSignApiCredentialSource
	oauthClientId: string
	oauthClientSecret: string
	/** Null until the firm's admin completes the one-time consent flow. */
	oauthRefreshToken: string | null
	apiBaseUrl: string
	subOrgId?: string
}

export function parentAdobeSignApiCredentialsFromEnv(): AdobeSignApiCredentials | null {
	const oauthClientId = env.ADOBE_SIGN_OAUTH_CLIENT_ID?.trim()
	const oauthClientSecret = env.ADOBE_SIGN_OAUTH_CLIENT_SECRET?.trim()
	const apiBaseUrl = env.ADOBE_SIGN_API_BASE_URL?.trim()
	if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return null
	return {
		source: "parent",
		oauthClientId,
		oauthClientSecret,
		oauthRefreshToken: env.ADOBE_SIGN_OAUTH_REFRESH_TOKEN?.trim() || null,
		apiBaseUrl,
	}
}

export function decryptStoredAdobeSignSecret(
	stored: string,
	keyMaterial: string | undefined
): string | null {
	const value = stored.trim()
	if (!value) return null
	if (!isEnvelopeEncrypted(value)) return value
	try {
		return decryptEnvelopeString(value, keyMaterial)
	} catch (err) {
		log.warn(
			`Failed to decrypt Adobe Sign sub-org secret: ${err instanceof Error ? err.message : String(err)}`
		)
		return null
	}
}

/**
 * ENPs who belong to a Quanby firm with its own Adobe Acrobat Sign account use that
 * firm's stored OAuth credentials. Everyone else (and explicit parent admin calls) uses
 * the global ADOBE_SIGN_OAUTH_* env vars.
 */
export async function resolveAdobeSignCredentialsForEmail(
	email: string,
	options?: { forceParent?: boolean }
): Promise<AdobeSignApiCredentials | null> {
	const parent = parentAdobeSignApiCredentialsFromEnv()
	if (options?.forceParent) return parent

	const normalized = email.trim().toLowerCase()
	if (!normalized) return parent

	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				oauthClientId: adobeSignSubOrgCredentials.oauthClientId,
				oauthClientSecretEncrypted: adobeSignSubOrgCredentials.oauthClientSecretEncrypted,
				oauthRefreshTokenEncrypted: adobeSignSubOrgCredentials.oauthRefreshTokenEncrypted,
				apiBaseUrl: adobeSignSubOrgCredentials.apiBaseUrl,
				subOrgId: adobeSignSubOrgCredentials.subOrgId,
			})
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.innerJoin(adobeSignSubOrgCredentials, eq(adobeSignSubOrgCredentials.subOrgId, enpProfiles.subOrgId))
			.where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
			.limit(1)

		if (!row) return parent

		const oauthClientId = row.oauthClientId?.trim()
		const apiBaseUrl = row.apiBaseUrl?.trim()
		const oauthClientSecret = decryptStoredAdobeSignSecret(
			row.oauthClientSecretEncrypted,
			env.DATA_ENCRYPTION_KEY
		)
		if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return parent

		const oauthRefreshToken = row.oauthRefreshTokenEncrypted
			? decryptStoredAdobeSignSecret(row.oauthRefreshTokenEncrypted, env.DATA_ENCRYPTION_KEY)
			: null

		return {
			source: "sub-org",
			oauthClientId,
			oauthClientSecret,
			oauthRefreshToken,
			apiBaseUrl,
			subOrgId: row.subOrgId,
		}
	} catch (err) {
		log.warn(
			`Adobe Sign sub-org credential lookup failed for ${normalized}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
	}

	return parent
}

export async function resolveAdobeSignCredentialsForSubOrg(
	subOrgId: string
): Promise<AdobeSignApiCredentials | null> {
	const id = subOrgId.trim()
	if (!id) return null

	try {
		const { db } = await import("@/common/database/database.client")
		const [row] = await db
			.select({
				oauthClientId: adobeSignSubOrgCredentials.oauthClientId,
				oauthClientSecretEncrypted: adobeSignSubOrgCredentials.oauthClientSecretEncrypted,
				oauthRefreshTokenEncrypted: adobeSignSubOrgCredentials.oauthRefreshTokenEncrypted,
				apiBaseUrl: adobeSignSubOrgCredentials.apiBaseUrl,
				subOrgId: adobeSignSubOrgCredentials.subOrgId,
			})
			.from(adobeSignSubOrgCredentials)
			.where(eq(adobeSignSubOrgCredentials.subOrgId, id))
			.limit(1)

		if (!row) return null

		const oauthClientId = row.oauthClientId?.trim()
		const apiBaseUrl = row.apiBaseUrl?.trim()
		const oauthClientSecret = decryptStoredAdobeSignSecret(
			row.oauthClientSecretEncrypted,
			env.DATA_ENCRYPTION_KEY
		)
		if (!oauthClientId || !oauthClientSecret || !apiBaseUrl) return null

		const oauthRefreshToken = row.oauthRefreshTokenEncrypted
			? decryptStoredAdobeSignSecret(row.oauthRefreshTokenEncrypted, env.DATA_ENCRYPTION_KEY)
			: null

		return {
			source: "sub-org",
			oauthClientId,
			oauthClientSecret,
			oauthRefreshToken,
			apiBaseUrl,
			subOrgId: row.subOrgId,
		}
	} catch (err) {
		log.warn(
			`Adobe Sign sub-org credential lookup failed for ${id}: ${
				err instanceof Error ? err.message : String(err)
			}`
		)
		return null
	}
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd apps/backend && npx jest src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.ts apps/backend/src/services/adobe-sign/lib/resolve-adobe-sign-credentials.spec.ts
git commit -m "feat(adobe-sign): resolve per-sub-org Adobe Sign credentials by email"
```

---

### Task 3: Per-sub-org OAuth token cache

**Files:**
- Create: `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.ts`
- Test: `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts`

**Interfaces:**
- Consumes: `AdobeSignApiCredentials` from Task 2; `encryptEnvelopeString` from `@/common/security/envelope-encryption`; `adobeSignSubOrgCredentials` table
- Produces:
  - `class AdobeSignSubOrgTokenCache` with `async getAccessToken(creds: AdobeSignApiCredentials): Promise<string>`
  - Refreshes and caches per `creds.subOrgId`; on refresh-token rotation, writes the new encrypted refresh token back to the DB row (unlike the global flow, which only logs a warning to update `.env`)

- [ ] **Step 1: Write the failing tests**

Create `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts`:

```ts
import { db } from "@/common/database/database.client"

import { AdobeSignSubOrgTokenCache } from "./adobe-sign-sub-org-token-cache"
import type { AdobeSignApiCredentials } from "./resolve-adobe-sign-credentials"

jest.mock("@/config/env.config", () => ({
	env: { DATA_ENCRYPTION_KEY: "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" },
}))

jest.mock("@repo/db/schema", () => ({
	adobeSignSubOrgCredentials: {
		subOrgId: "adobe_sign_sub_org_credentials.sub_org_id",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { update: jest.fn() },
}))

function mockUpdate() {
	const query = { set: jest.fn(), where: jest.fn() }
	query.set.mockReturnValue(query)
	query.where.mockResolvedValue(undefined)
	;(db.update as jest.Mock).mockReturnValue(query)
	return query
}

function creds(overrides: Partial<AdobeSignApiCredentials> = {}): AdobeSignApiCredentials {
	return {
		source: "sub-org",
		oauthClientId: "firm-client-id",
		oauthClientSecret: "firm-client-secret",
		oauthRefreshToken: "firm-refresh-token",
		apiBaseUrl: "https://api.na1.adobesign.com",
		subOrgId: "firm-org-1",
		...overrides,
	}
}

describe("AdobeSignSubOrgTokenCache", () => {
	let originalFetch: typeof fetch

	beforeEach(() => {
		jest.clearAllMocks()
		originalFetch = global.fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("throws when the sub-org has no refresh token yet (consent flow not completed)", async () => {
		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds({ oauthRefreshToken: null }))).rejects.toThrow(
			"has not completed the Adobe Sign consent flow"
		)
	})

	it("refreshes and returns an access token", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ access_token: "fresh-token", expires_in: 3600 }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds())).resolves.toBe("fresh-token")
		expect(global.fetch).toHaveBeenCalledTimes(1)
		const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toBe("https://secure.na1.adobesign.com/oauth/v2/refresh")
		expect(init.body.toString()).toContain("refresh_token=firm-refresh-token")
	})

	it("caches the access token and does not re-fetch until it expires", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ access_token: "fresh-token", expires_in: 3600 }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await cache.getAccessToken(creds())
		await cache.getAccessToken(creds())
		expect(global.fetch).toHaveBeenCalledTimes(1)
	})

	it("persists a rotated refresh token back to the sub-org's DB row", async () => {
		const updateQuery = mockUpdate()
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				access_token: "fresh-token",
				refresh_token: "rotated-refresh-token",
				expires_in: 3600,
			}),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await cache.getAccessToken(creds())

		expect(db.update).toHaveBeenCalled()
		const setArg = updateQuery.set.mock.calls[0]?.[0] as { oauthRefreshTokenEncrypted: string }
		expect(setArg.oauthRefreshTokenEncrypted).not.toBe("rotated-refresh-token")
		expect(setArg.oauthRefreshTokenEncrypted.startsWith("qlegal:v1:aes-256-gcm:")).toBe(true)
	})

	it("throws when Adobe's refresh call fails", async () => {
		global.fetch = jest.fn().mockResolvedValue({
			ok: false,
			status: 401,
			json: async () => ({ error: "invalid_grant" }),
		}) as unknown as typeof fetch

		const cache = new AdobeSignSubOrgTokenCache()
		await expect(cache.getAccessToken(creds())).rejects.toThrow("Adobe Sign OAuth token refresh failed")
	})
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd apps/backend && npx jest src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts
```

Expected: FAIL with "Cannot find module './adobe-sign-sub-org-token-cache'".

- [ ] **Step 3: Write the implementation**

Create `apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.ts`:

```ts
import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { adobeSignSubOrgCredentials } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { encryptEnvelopeString } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import type { AdobeSignApiCredentials } from "./resolve-adobe-sign-credentials"

type OAuthTokenResponse = {
	access_token: string
	refresh_token?: string
	expires_in?: number
}

type CacheEntry = {
	accessToken: string
	expiresAt: number
}

/**
 * Isolated per-sub-org OAuth access-token cache, separate from AdobeSignAuthService
 * (which stays untouched and keeps serving the global/parent flow). Adobe access
 * tokens are short-lived (~1h); this refreshes ~60s early and shares one in-flight
 * refresh per sub-org rather than firing duplicate requests.
 *
 * Unlike the global flow (which only logs a warning telling the admin to update
 * .env when Adobe rotates the refresh token), rotation here is written straight
 * back to the sub-org's DB row — the whole point of this table existing is that
 * nobody has to SSH in and edit env vars per firm.
 */
@Injectable()
export class AdobeSignSubOrgTokenCache {
	private readonly log = new Logger(AdobeSignSubOrgTokenCache.name)
	private readonly cache = new Map<string, CacheEntry>()
	private readonly refreshInFlight = new Map<string, Promise<string>>()

	async getAccessToken(creds: AdobeSignApiCredentials): Promise<string> {
		const subOrgId = creds.subOrgId
		if (!subOrgId) {
			throw new Error("Adobe Sign sub-org credentials are missing a subOrgId")
		}
		if (!creds.oauthRefreshToken) {
			throw new Error(
				`Sub-org ${subOrgId} has not completed the Adobe Sign consent flow yet (no refresh token stored)`
			)
		}

		const now = Date.now()
		const cached = this.cache.get(subOrgId)
		if (cached && now < cached.expiresAt) return cached.accessToken

		const inFlight = this.refreshInFlight.get(subOrgId)
		if (inFlight) return inFlight

		const refreshPromise = this.refresh(creds).finally(() => {
			this.refreshInFlight.delete(subOrgId)
		})
		this.refreshInFlight.set(subOrgId, refreshPromise)
		return refreshPromise
	}

	private oauthHost(apiBaseUrl: string): string {
		return apiBaseUrl.replace(/\/$/, "").replace(/^https:\/\/api\./, "https://secure.")
	}

	private async refresh(creds: AdobeSignApiCredentials): Promise<string> {
		const subOrgId = creds.subOrgId!
		const body = new URLSearchParams({
			grant_type: "refresh_token",
			refresh_token: creds.oauthRefreshToken!,
			client_id: creds.oauthClientId,
			client_secret: creds.oauthClientSecret,
		})
		const res = await fetch(`${this.oauthHost(creds.apiBaseUrl)}/oauth/v2/refresh`, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
		})
		const parsed = (await res.json().catch(() => null)) as OAuthTokenResponse | null
		if (!res.ok || !parsed?.access_token) {
			throw new Error(
				`Adobe Sign OAuth token refresh failed for sub-org ${subOrgId}: HTTP ${res.status} ${JSON.stringify(parsed)}`
			)
		}

		this.cache.set(subOrgId, {
			accessToken: parsed.access_token,
			expiresAt: Date.now() + Math.max((parsed.expires_in ?? 3600) - 60, 30) * 1000,
		})

		if (parsed.refresh_token && parsed.refresh_token !== creds.oauthRefreshToken) {
			await this.persistRotatedRefreshToken(subOrgId, parsed.refresh_token)
		}

		return parsed.access_token
	}

	private async persistRotatedRefreshToken(subOrgId: string, refreshToken: string): Promise<void> {
		try {
			const encrypted = encryptEnvelopeString(refreshToken, env.DATA_ENCRYPTION_KEY)
			await db
				.update(adobeSignSubOrgCredentials)
				.set({ oauthRefreshTokenEncrypted: encrypted, updatedAt: new Date() })
				.where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
		} catch (err) {
			this.log.warn(
				`Failed to persist rotated Adobe Sign refresh token for sub-org ${subOrgId}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
	}
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd apps/backend && npx jest src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.ts apps/backend/src/services/adobe-sign/lib/adobe-sign-sub-org-token-cache.spec.ts
git commit -m "feat(adobe-sign): add per-sub-org OAuth token cache with refresh-token write-back"
```

---

### Task 4: Wire `AdobeSignService.request()` to the sub-org path

**Files:**
- Modify: `apps/backend/src/services/adobe-sign/adobe-sign.service.ts`
- Modify: `apps/backend/src/services/adobe-sign/adobe-sign.module.ts` (register `AdobeSignSubOrgTokenCache`)
- Test: `apps/backend/src/services/adobe-sign/adobe-sign.service.spec.ts` (new file)

**Interfaces:**
- Consumes: `resolveAdobeSignCredentialsForEmail` from Task 2, `AdobeSignSubOrgTokenCache` from Task 3
- Produces: `AdobeSignService.request()` behavior unchanged for parent-only deployments; routes through the sub-org token cache when the acting ENP belongs to a firm with Adobe credentials configured

- [ ] **Step 1: Write the failing test**

Create `apps/backend/src/services/adobe-sign/adobe-sign.service.spec.ts`:

```ts
import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"
import * as resolver from "./lib/resolve-adobe-sign-credentials"

jest.mock("./lib/resolve-adobe-sign-credentials")

describe("AdobeSignService request routing", () => {
	let originalFetch: typeof fetch
	let auth: AdobeSignAuthService
	let subOrgTokenCache: AdobeSignSubOrgTokenCache
	let service: AdobeSignService

	beforeEach(() => {
		jest.clearAllMocks()
		originalFetch = global.fetch
		auth = {
			baseUrl: "https://api.sg1.adobesign.com",
			authHeaders: jest.fn().mockResolvedValue({ Authorization: "Bearer parent-token" }),
		} as unknown as AdobeSignAuthService
		subOrgTokenCache = {
			getAccessToken: jest.fn().mockResolvedValue("sub-org-token"),
		} as unknown as AdobeSignSubOrgTokenCache
		service = new AdobeSignService(auth, subOrgTokenCache)
		global.fetch = jest.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ status: "authoring", hasFormFieldData: false }),
		}) as unknown as typeof fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("uses the global AdobeSignAuthService when the ENP has no sub-org Adobe credentials", async () => {
		jest.spyOn(resolver, "resolveAdobeSignCredentialsForEmail").mockResolvedValue({
			source: "parent",
			oauthClientId: "x",
			oauthClientSecret: "y",
			oauthRefreshToken: "z",
			apiBaseUrl: "https://api.sg1.adobesign.com",
		})

		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "enp@solo.test" })

		expect(auth.authHeaders).toHaveBeenCalled()
		expect(subOrgTokenCache.getAccessToken).not.toHaveBeenCalled()
		const [url] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toContain("https://api.sg1.adobesign.com")
	})

	it("uses the sub-org token cache and the firm's own API base URL when configured", async () => {
		jest.spyOn(resolver, "resolveAdobeSignCredentialsForEmail").mockResolvedValue({
			source: "sub-org",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-client-secret",
			oauthRefreshToken: "firm-refresh-token",
			apiBaseUrl: "https://api.na1.adobesign.com",
			subOrgId: "firm-org-1",
		})

		await service.getAgreementStatus({ agreementId: "AG1", actingUserEmail: "enp@firm.test" })

		expect(subOrgTokenCache.getAccessToken).toHaveBeenCalledWith(
			expect.objectContaining({ subOrgId: "firm-org-1" })
		)
		expect(auth.authHeaders).not.toHaveBeenCalled()
		const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
		expect(url).toContain("https://api.na1.adobesign.com")
		expect(init.headers.Authorization).toBe("Bearer sub-org-token")
		expect(init.headers["x-api-user"]).toBe("email:enp@firm.test")
	})
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd apps/backend && npx jest src/services/adobe-sign/adobe-sign.service.spec.ts
```

Expected: FAIL — `AdobeSignService` constructor doesn't accept a second argument yet, and `request()` doesn't call the resolver.

- [ ] **Step 3: Modify `adobe-sign.service.ts`**

Add the import at the top of `apps/backend/src/services/adobe-sign/adobe-sign.service.ts` (alongside the existing `AdobeSignAuthService` import):

```ts
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"
import { resolveAdobeSignCredentialsForEmail } from "./lib/resolve-adobe-sign-credentials"
```

Change the constructor:

```ts
constructor(
	private readonly auth: AdobeSignAuthService,
	private readonly subOrgTokenCache: AdobeSignSubOrgTokenCache
) {}
```

Replace the `request()` method body (keep the doc comment above it as-is) with:

```ts
	private async request(
		path: string,
		init: {
			method: string
			headers?: Record<string, string>
			body?: FormData | string
			actingUserEmail: string
		}
	): Promise<Response> {
		const actingEmail = init.actingUserEmail.trim()
		const apiUserHeader = actingEmail ? { "x-api-user": `email:${actingEmail}` } : {}

		const creds = await resolveAdobeSignCredentialsForEmail(actingEmail, {
			forceParent: !actingEmail,
		})

		let baseUrl: string
		let headers: Record<string, string>
		if (creds?.source === "sub-org") {
			const accessToken = await this.subOrgTokenCache.getAccessToken(creds)
			baseUrl = creds.apiBaseUrl.replace(/\/$/, "")
			headers = { Authorization: `Bearer ${accessToken}`, ...init.headers, ...apiUserHeader }
		} else {
			baseUrl = this.auth.baseUrl
			headers = await this.auth.authHeaders({ ...init.headers, ...apiUserHeader })
		}

		const url = `${baseUrl}/api/rest/v6${path}`
		const res = await fetch(url, {
			method: init.method,
			body: init.body,
			headers,
		})
		return res
	}
```

- [ ] **Step 4: Register `AdobeSignSubOrgTokenCache` in the module**

Modify `apps/backend/src/services/adobe-sign/adobe-sign.module.ts`:

```ts
import { Global, Module } from "@nestjs/common"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignOAuthController } from "./adobe-sign-oauth.controller"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"

@Global()
@Module({
	controllers: [AdobeSignOAuthController],
	providers: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
	exports: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
})
export class AdobeSignModule {}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
cd apps/backend && npx jest src/services/adobe-sign/adobe-sign.service.spec.ts
```

Expected: both tests PASS.

- [ ] **Step 6: Run the full Adobe Sign test suite to confirm no regression**

```bash
cd apps/backend && npx jest src/services/adobe-sign
```

Expected: all suites PASS (including `build-adobe-notarial-certificate-page.spec.ts`, unaffected).

- [ ] **Step 7: Commit**

```bash
git add apps/backend/src/services/adobe-sign/adobe-sign.service.ts apps/backend/src/services/adobe-sign/adobe-sign.module.ts apps/backend/src/services/adobe-sign/adobe-sign.service.spec.ts
git commit -m "feat(adobe-sign): route Adobe Sign calls through per-sub-org credentials when configured"
```

---

### Task 5: Contracts — schemas and routes

**Files:**
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.contract.ts`

**Interfaces:**
- Produces:
  - `AdminAdobeSignSubOrgCredentialsInputSchema`, `AdminAdobeSignSubOrgCredentialsSchema`, `AdminSaveAdobeSignSubOrgCredentialsInputSchema`, `AdminAdobeSignSubOrgSecretRevealSchema`
  - oRPC routes: `getAdobeSignSubOrgCredentials`, `saveAdobeSignSubOrgCredentials`, `revealAdobeSignSubOrgSecret`

- [ ] **Step 1: Add schemas**

In `packages/contracts/src/modules/v1/admin/admin.schema.ts`, find `AdminDoconchainSubOrgCredentialsSchema` (search for it) and add these new schemas directly after the DocOnChain credential schemas block (after `AdminDoconchainSubOrgSecretRevealSchema`):

```ts
export const AdminAdobeSignSubOrgCredentialsInputSchema = z.object({
	subOrgId: z.string().trim().min(1),
})

export const AdminAdobeSignSubOrgCredentialsSchema = z.object({
	subOrgId: z.string(),
	oauthClientId: z.string().nullable(),
	oauthClientSecretMasked: z.string().nullable(),
	hasOauthClientSecret: z.boolean(),
	apiBaseUrl: z.string().nullable(),
	isConnected: z.boolean(),
})

export const AdminSaveAdobeSignSubOrgCredentialsInputSchema = z.object({
	subOrgId: z.string().trim().min(1),
	oauthClientId: z.string().trim().min(1),
	oauthClientSecret: z.string().trim().min(1),
	apiBaseUrl: z.string().trim().url(),
})

export const AdminAdobeSignSubOrgSecretRevealSchema = z.object({
	subOrgId: z.string(),
	oauthClientId: z.string().nullable(),
	oauthClientSecret: z.string(),
})
```

- [ ] **Step 2: Add routes**

In `packages/contracts/src/modules/v1/admin/admin.contract.ts`, add the four new schema names to the existing import block from `./admin.schema.js` (alphabetically, next to the `AdminDoconchain*` imports):

```ts
	AdminAdobeSignSubOrgCredentialsInputSchema,
	AdminAdobeSignSubOrgCredentialsSchema,
	AdminAdobeSignSubOrgSecretRevealSchema,
	AdminSaveAdobeSignSubOrgCredentialsInputSchema,
```

Find `revealDoconchainSubOrgSecret` (search for it) and add these three new routes directly after that route's definition ends:

```ts
	getAdobeSignSubOrgCredentials: oc
		.route({
			method: "GET",
			path: "/admin/sub-orgs/{subOrgId}/adobe-sign/credentials",
			summary: "Get masked stored Adobe Sign OAuth credentials for a sub-org (admin)",
			tags: ["Admin"],
		})
		.input(AdminAdobeSignSubOrgCredentialsInputSchema)
		.output(AdminAdobeSignSubOrgCredentialsSchema),

	saveAdobeSignSubOrgCredentials: oc
		.route({
			method: "PUT",
			path: "/admin/sub-orgs/adobe-sign/credentials",
			summary: "Save a sub-org's Adobe Sign OAuth app client id/secret + API base URL (admin)",
			tags: ["Admin"],
		})
		.input(AdminSaveAdobeSignSubOrgCredentialsInputSchema)
		.output(AdminAdobeSignSubOrgCredentialsSchema),

	revealAdobeSignSubOrgSecret: oc
		.route({
			method: "POST",
			path: "/admin/sub-orgs/adobe-sign/reveal-secret",
			summary: "Reveal a sub-org's decrypted Adobe Sign OAuth client secret (super_admin)",
			tags: ["Admin"],
		})
		.input(AdminAdobeSignSubOrgCredentialsInputSchema)
		.output(AdminAdobeSignSubOrgSecretRevealSchema),
```

- [ ] **Step 3: Rebuild contracts and typecheck**

```bash
cd packages/contracts && npm run build
```

Expected: no TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add packages/contracts/src/modules/v1/admin/admin.schema.ts packages/contracts/src/modules/v1/admin/admin.contract.ts
git commit -m "feat(contracts): add Adobe Sign sub-org credential admin routes"
```

---

### Task 6: Admin service methods

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Test: `apps/backend/src/modules/v1/admin/admin-adobe-sign-credentials.spec.ts` (new file — kept separate from the very large existing `admin.service.spec.ts`)

**Interfaces:**
- Consumes: `adobeSignSubOrgCredentials` table, `resolveAdobeSignCredentialsForSubOrg` from Task 2, `this.insertAudit(...)` (existing private helper on `AdminService`)
- Produces:
  - `AdminService.getAdobeSignSubOrgCredentials(subOrgId: string): Promise<{subOrgId, oauthClientId, oauthClientSecretMasked, hasOauthClientSecret, apiBaseUrl, isConnected}>`
  - `AdminService.saveAdobeSignSubOrgCredentials(input: {subOrgId, oauthClientId, oauthClientSecret, apiBaseUrl}, actorUserId: string): Promise<same shape>`
  - `AdminService.revealAdobeSignSubOrgSecret(input: {subOrgId}, actorUserId: string): Promise<{subOrgId, oauthClientId, oauthClientSecret}>`

- [ ] **Step 1: Write the failing tests**

Create `apps/backend/src/modules/v1/admin/admin-adobe-sign-credentials.spec.ts`:

```ts
import { adobeSignSubOrgCredentials } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { decryptEnvelopeString, encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
import { env } from "@/config/env.config"

import { AdminService } from "./admin.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

function mockSelectRows(rows: unknown[]) {
	const query = { from: jest.fn(), where: jest.fn(), limit: jest.fn().mockResolvedValue(rows) }
	query.from.mockReturnValue(query)
	query.where.mockReturnValue(query)
	;(db.select as jest.Mock).mockReturnValue(query)
	return query
}

function mockInsert() {
	const values = jest.fn()
	const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
	values.mockReturnValue({ onConflictDoUpdate })
	;(db.insert as jest.Mock).mockReturnValue({ values })
	return { values, onConflictDoUpdate }
}

function createService(): AdminService {
	// Minimal constructor stub — AdminService's real constructor takes many injected
	// services; for these tests only db-backed credential methods are exercised, so
	// cast an empty object and rely on the real class's own credential methods.
	return Object.create(AdminService.prototype) as AdminService
}

describe("AdminService Adobe Sign sub-org credentials", () => {
	const DATA_KEY = "base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

	beforeEach(() => {
		jest.clearAllMocks()
		env.DATA_ENCRYPTION_KEY = DATA_KEY
	})

	it("getAdobeSignSubOrgCredentials returns not-connected when no row exists", async () => {
		mockSelectRows([])
		const service = createService()
		await expect(service.getAdobeSignSubOrgCredentials("firm-org-1")).resolves.toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: null,
			oauthClientSecretMasked: null,
			hasOauthClientSecret: false,
			apiBaseUrl: null,
			isConnected: false,
		})
	})

	it("getAdobeSignSubOrgCredentials reports isConnected once a refresh token is stored", async () => {
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret", DATA_KEY),
				oauthRefreshTokenEncrypted: encryptEnvelopeString("firm-refresh", DATA_KEY),
				apiBaseUrl: "https://api.na1.adobesign.com",
				clientSecretLast4: "cret",
			},
		])
		const service = createService()
		await expect(service.getAdobeSignSubOrgCredentials("firm-org-1")).resolves.toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecretMasked: "...cret",
			hasOauthClientSecret: true,
			apiBaseUrl: "https://api.na1.adobesign.com",
			isConnected: true,
		})
	})

	it("saveAdobeSignSubOrgCredentials persists an encrypted secret and never returns it raw", async () => {
		const { values } = mockInsert()
		const service = createService()
		const result = await service.saveAdobeSignSubOrgCredentials(
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecret: "firm-secret-1234",
				apiBaseUrl: "https://api.na1.adobesign.com",
			},
			"admin-user-1"
		)

		const persisted = values.mock.calls[0]?.[0] as {
			oauthClientSecretEncrypted: string
			clientSecretLast4: string
		}
		expect(isEnvelopeEncrypted(persisted.oauthClientSecretEncrypted)).toBe(true)
		expect(persisted.oauthClientSecretEncrypted).not.toContain("firm-secret-1234")
		expect(persisted.clientSecretLast4).toBe("1234")
		expect(result).toMatchObject({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecretMasked: "...1234",
			hasOauthClientSecret: true,
			apiBaseUrl: "https://api.na1.adobesign.com",
			isConnected: false,
		})
		expect(result).not.toHaveProperty("oauthClientSecret")
	})

	it("revealAdobeSignSubOrgSecret returns the decrypted secret and audit-logs without the raw value", async () => {
		mockSelectRows([
			{
				subOrgId: "firm-org-1",
				oauthClientId: "firm-client-id",
				oauthClientSecretEncrypted: encryptEnvelopeString("firm-secret-1234", DATA_KEY),
			},
		])
		const insertAudit = jest.fn().mockResolvedValue(undefined)
		const service = createService()
		;(service as unknown as { insertAudit: typeof insertAudit }).insertAudit = insertAudit

		const result = await service.revealAdobeSignSubOrgSecret(
			{ subOrgId: "firm-org-1" },
			"admin-user-1"
		)

		expect(result).toEqual({
			subOrgId: "firm-org-1",
			oauthClientId: "firm-client-id",
			oauthClientSecret: "firm-secret-1234",
		})
		expect(insertAudit).toHaveBeenCalledWith(
			"admin-user-1",
			"admin_adobe_sign_sub_org_secret_revealed",
			"adobe_sign_sub_org_credentials",
			"firm-org-1",
			expect.not.objectContaining({ oauthClientSecret: expect.anything() })
		)
	})
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd apps/backend && npx jest src/modules/v1/admin/admin-adobe-sign-credentials.spec.ts
```

Expected: FAIL — `getAdobeSignSubOrgCredentials` etc. don't exist on `AdminService` yet.

- [ ] **Step 3: Write the implementation**

In `apps/backend/src/modules/v1/admin/admin.service.ts`, add this import alongside the existing `doconchainSubOrgCredentials` import from `@repo/db/schema`:

```ts
import { adobeSignSubOrgCredentials } from "@repo/db/schema"
```

Add this import alongside the existing envelope-encryption imports:

```ts
import { decryptEnvelopeString, encryptEnvelopeString, isEnvelopeEncrypted } from "@/common/security/envelope-encryption"
```

(These likely already exist for the DocOnChain methods — only add what's missing.)

Add these methods to the `AdminService` class, placed directly after `revealDoconchainSubOrgSecret` (search for it):

```ts
	private maskAdobeSignSecret(last4: string | null | undefined): string | null {
		const suffix = last4?.trim()
		return suffix ? `...${suffix.slice(-4)}` : null
	}

	private async findAdobeSignCredentialRow(subOrgId: string) {
		const [row] = await db
			.select()
			.from(adobeSignSubOrgCredentials)
			.where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
			.limit(1)
		return row ?? null
	}

	async getAdobeSignSubOrgCredentials(subOrgId: string) {
		const row = await this.findAdobeSignCredentialRow(subOrgId)
		if (!row) {
			return {
				subOrgId,
				oauthClientId: null,
				oauthClientSecretMasked: null,
				hasOauthClientSecret: false,
				apiBaseUrl: null,
				isConnected: false,
			}
		}
		return {
			subOrgId: row.subOrgId,
			oauthClientId: row.oauthClientId,
			oauthClientSecretMasked: this.maskAdobeSignSecret(row.clientSecretLast4),
			hasOauthClientSecret: Boolean(row.oauthClientSecretEncrypted?.trim()),
			apiBaseUrl: row.apiBaseUrl,
			isConnected: Boolean(row.oauthRefreshTokenEncrypted?.trim()),
		}
	}

	async saveAdobeSignSubOrgCredentials(
		input: { subOrgId: string; oauthClientId: string; oauthClientSecret: string; apiBaseUrl: string },
		actorUserId: string
	) {
		const encrypted = encryptEnvelopeString(input.oauthClientSecret, env.DATA_ENCRYPTION_KEY)
		const last4 = input.oauthClientSecret.slice(-4)
		const now = new Date()

		await db
			.insert(adobeSignSubOrgCredentials)
			.values({
				subOrgId: input.subOrgId,
				oauthClientId: input.oauthClientId,
				oauthClientSecretEncrypted: encrypted,
				apiBaseUrl: input.apiBaseUrl,
				clientSecretLast4: last4,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: adobeSignSubOrgCredentials.subOrgId,
				set: {
					oauthClientId: input.oauthClientId,
					oauthClientSecretEncrypted: encrypted,
					apiBaseUrl: input.apiBaseUrl,
					clientSecretLast4: last4,
					updatedAt: now,
				},
			})

		await this.insertAudit(
			actorUserId,
			"admin_adobe_sign_sub_org_credentials_saved",
			"adobe_sign_sub_org_credentials",
			input.subOrgId,
			{ subOrgId: input.subOrgId, oauthClientId: input.oauthClientId, apiBaseUrl: input.apiBaseUrl }
		)

		return this.getAdobeSignSubOrgCredentials(input.subOrgId)
	}

	async revealAdobeSignSubOrgSecret(input: { subOrgId: string }, actorUserId: string) {
		const row = await this.findAdobeSignCredentialRow(input.subOrgId)
		if (!row?.oauthClientSecretEncrypted) {
			throw new ORPCError("NOT_FOUND", { message: "Adobe Sign credentials not found for this sub-org" })
		}
		const oauthClientSecret = decryptEnvelopeString(row.oauthClientSecretEncrypted, env.DATA_ENCRYPTION_KEY)
		await this.insertAudit(
			actorUserId,
			"admin_adobe_sign_sub_org_secret_revealed",
			"adobe_sign_sub_org_credentials",
			row.subOrgId,
			{ subOrgId: row.subOrgId, oauthClientId: row.oauthClientId }
		)
		return {
			subOrgId: row.subOrgId,
			oauthClientId: row.oauthClientId,
			oauthClientSecret,
		}
	}
```

Note: `isEnvelopeEncrypted` is imported for use in a later normalize step if legacy plaintext values ever need migrating (mirrors the DocOnChain pattern) — for this first pass, `saveAdobeSignSubOrgCredentials` always writes freshly-encrypted values, so no normalize-on-read step is required yet. If that becomes needed later, mirror `normalizeDoconchainCredential`.

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd apps/backend && npx jest src/modules/v1/admin/admin-adobe-sign-credentials.spec.ts
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/admin/admin.service.ts apps/backend/src/modules/v1/admin/admin-adobe-sign-credentials.spec.ts
git commit -m "feat(admin): add Adobe Sign sub-org credential CRUD methods"
```

---

### Task 7: Admin controller endpoints

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`

**Interfaces:**
- Consumes: `AdminService` methods from Task 6, `v1.admin.*` contract routes from Task 5

- [ ] **Step 1: Add the endpoints**

In `apps/backend/src/modules/v1/admin/admin.controller.ts`, find `revealDoconchainSubOrgSecret` (search for it) and add these three handlers directly after it:

```ts
	@Roles(...TENANT_ADMIN_ROLES)
	@Implement(v1.admin.getAdobeSignSubOrgCredentials)
	async getAdobeSignSubOrgCredentials() {
		return implement(v1.admin.getAdobeSignSubOrgCredentials).handler(async ({ input }) =>
			runOrpcHandler(() => this.service.getAdobeSignSubOrgCredentials(input.subOrgId))
		)
	}

	@Roles("super_admin")
	@Implement(v1.admin.saveAdobeSignSubOrgCredentials)
	async saveAdobeSignSubOrgCredentials(@Session() session: UserSession) {
		return implement(v1.admin.saveAdobeSignSubOrgCredentials).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.saveAdobeSignSubOrgCredentials(input, actorId))
		})
	}

	@Roles("super_admin")
	@Implement(v1.admin.revealAdobeSignSubOrgSecret)
	async revealAdobeSignSubOrgSecret(@Session() session: UserSession) {
		return implement(v1.admin.revealAdobeSignSubOrgSecret).handler(async ({ input }) => {
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return runOrpcHandler(() => this.service.revealAdobeSignSubOrgSecret(input, actorId))
		})
	}
```

- [ ] **Step 2: Typecheck**

```bash
cd apps/backend && npx tsc --noEmit -p tsconfig.json
```

Expected: no new errors in `admin.controller.ts` or `admin.service.ts`.

- [ ] **Step 3: Commit**

```bash
git add apps/backend/src/modules/v1/admin/admin.controller.ts
git commit -m "feat(admin): wire Adobe Sign sub-org credential endpoints"
```

---

### Task 8: Per-sub-org OAuth consent controller

**Files:**
- Create: `apps/backend/src/services/adobe-sign/adobe-sign-sub-org-oauth.controller.ts`
- Modify: `apps/backend/src/services/adobe-sign/adobe-sign.module.ts` (register the controller)

**Interfaces:**
- Consumes: `resolveAdobeSignCredentialsForSubOrg` from Task 2, `AdminService.saveAdobeSignSubOrgCredentials`-adjacent write (a small dedicated write for just the refresh token, added here)

- [ ] **Step 1: Add a refresh-token-only write helper to `AdminService`**

In `apps/backend/src/modules/v1/admin/admin.service.ts`, add this method directly after `revealAdobeSignSubOrgSecret` (from Task 6):

```ts
	async storeAdobeSignSubOrgRefreshToken(subOrgId: string, refreshToken: string): Promise<void> {
		const encrypted = encryptEnvelopeString(refreshToken, env.DATA_ENCRYPTION_KEY)
		await db
			.update(adobeSignSubOrgCredentials)
			.set({ oauthRefreshTokenEncrypted: encrypted, updatedAt: new Date() })
			.where(eq(adobeSignSubOrgCredentials.subOrgId, subOrgId))
	}
```

- [ ] **Step 2: Write the controller**

Create `apps/backend/src/services/adobe-sign/adobe-sign-sub-org-oauth.controller.ts`:

```ts
import { randomUUID } from "node:crypto"

import { Controller, Get, Query, Res, UseGuards } from "@nestjs/common"
import type { Response } from "express"

import { publicAppUrl } from "@/config/env.config"
import { AdminService } from "@/modules/v1/admin/admin.service"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { resolveAdobeSignCredentialsForSubOrg } from "./lib/resolve-adobe-sign-credentials"

const OAUTH_SCOPE =
	"agreement_write:account agreement_send:account agreement_read:account " +
	"user_read:account user_write:account account_read:account"
const STATE_TTL_MS = 10 * 60 * 1000

type PendingState = { subOrgId: string; expiresAt: number }
const PENDING_STATES = new Map<string, PendingState>()

function issueState(subOrgId: string): string {
	const state = randomUUID()
	PENDING_STATES.set(state, { subOrgId, expiresAt: Date.now() + STATE_TTL_MS })
	for (const [key, entry] of PENDING_STATES) {
		if (entry.expiresAt < Date.now()) PENDING_STATES.delete(key)
	}
	return state
}

function consumeState(state: string | undefined): PendingState | null {
	if (!state) return null
	const entry = PENDING_STATES.get(state)
	PENDING_STATES.delete(state)
	if (!entry || entry.expiresAt < Date.now()) return null
	return entry
}

function callbackRedirectUri(): string {
	return `${publicAppUrl()}/api/v1/adobe-sign/sub-org-oauth/callback`
}

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, ch =>
		ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
	)
}

function oauthHost(apiBaseUrl: string): string {
	return apiBaseUrl.replace(/\/$/, "").replace(/^https:\/\/api\./, "https://secure.")
}

/**
 * Per-sub-org counterpart of AdobeSignOAuthController: the firm's admin has already
 * entered their Adobe OAuth app's client id/secret/API base URL via the admin UI
 * (saveAdobeSignSubOrgCredentials); this flow exchanges that for a refresh token
 * and PERSISTS it straight to that sub-org's DB row, instead of just displaying it
 * for someone to copy into .env.
 */
@Controller({ path: "adobe-sign/sub-org-oauth", version: "1" })
export class AdobeSignSubOrgOAuthController {
	constructor(private readonly adminService: AdminService) {}

	@Get("authorize")
	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("super_admin")
	async authorize(@Query("subOrgId") subOrgId: string | undefined, @Res() res: Response) {
		const id = subOrgId?.trim()
		if (!id) {
			res.status(400).send("Pass ?subOrgId=<id>.")
			return
		}
		const creds = await resolveAdobeSignCredentialsForSubOrg(id)
		if (!creds) {
			res
				.status(400)
				.send(
					"This sub-org has no Adobe Sign client id/secret saved yet — save those first, then connect."
				)
			return
		}
		const params = new URLSearchParams({
			redirect_uri: callbackRedirectUri(),
			response_type: "code",
			client_id: creds.oauthClientId,
			scope: OAUTH_SCOPE,
			state: issueState(id),
		})
		res.redirect(`${oauthHost(creds.apiBaseUrl)}/public/oauth/v2?${params.toString()}`)
	}

	@Get("callback")
	async callback(
		@Query("code") code: string | undefined,
		@Query("state") state: string | undefined,
		@Res() res: Response
	) {
		const pending = consumeState(state)
		if (!pending) {
			res.status(400).send("Invalid or expired OAuth state. Restart the connect flow.")
			return
		}
		if (!code) {
			res.status(400).send("Adobe did not return an authorization code.")
			return
		}

		const creds = await resolveAdobeSignCredentialsForSubOrg(pending.subOrgId)
		if (!creds) {
			res.status(400).send("This sub-org's Adobe Sign client id/secret is no longer saved.")
			return
		}

		try {
			const body = new URLSearchParams({
				grant_type: "authorization_code",
				code,
				client_id: creds.oauthClientId,
				client_secret: creds.oauthClientSecret,
				redirect_uri: callbackRedirectUri(),
			})
			const tokenRes = await fetch(`${oauthHost(creds.apiBaseUrl)}/oauth/v2/token`, {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body,
			})
			const parsed = (await tokenRes.json().catch(() => null)) as
				| { access_token?: string; refresh_token?: string }
				| null
			if (!tokenRes.ok || !parsed?.refresh_token) {
				throw new Error(`HTTP ${tokenRes.status} ${JSON.stringify(parsed)}`)
			}

			await this.adminService.storeAdobeSignSubOrgRefreshToken(pending.subOrgId, parsed.refresh_token)

			res.type("html").send(`
				<html><body style="font-family: monospace; padding: 2rem;">
					<h2>Adobe Sign connected</h2>
					<p>This sub-org's Adobe Sign account is now connected — no further setup needed.</p>
					<p>You can close this window.</p>
				</body></html>
			`)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			res.status(502).send(`Adobe Sign OAuth exchange failed: ${escapeHtml(msg.slice(0, 500))}`)
		}
	}
}
```

- [ ] **Step 3: Register the controller**

Modify `apps/backend/src/services/adobe-sign/adobe-sign.module.ts`:

```ts
import { Global, Module } from "@nestjs/common"

import { AdminModule } from "@/modules/v1/admin/admin.module"

import { AdobeSignAuthService } from "./adobe-sign-auth.service"
import { AdobeSignOAuthController } from "./adobe-sign-oauth.controller"
import { AdobeSignSubOrgOAuthController } from "./adobe-sign-sub-org-oauth.controller"
import { AdobeSignService } from "./adobe-sign.service"
import { AdobeSignSubOrgTokenCache } from "./lib/adobe-sign-sub-org-token-cache"

@Global()
@Module({
	imports: [AdminModule],
	controllers: [AdobeSignOAuthController, AdobeSignSubOrgOAuthController],
	providers: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
	exports: [AdobeSignAuthService, AdobeSignService, AdobeSignSubOrgTokenCache],
})
export class AdobeSignModule {}
```

Check whether importing `AdminModule` here creates a circular import (grep `AdminModule`'s own imports for anything that imports `AdobeSignModule` back). If it does, export `AdminService` from a smaller shared module instead, or inject it via `forwardRef(() => AdminModule)`.

- [ ] **Step 4: Verify the app boots**

```bash
cd apps/backend && npm run dev
```

Expected: Nest starts cleanly, no "circular dependency" or "cannot resolve dependency" errors. Stop with Ctrl+C once confirmed.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/services/adobe-sign/adobe-sign-sub-org-oauth.controller.ts apps/backend/src/services/adobe-sign/adobe-sign.module.ts apps/backend/src/modules/v1/admin/admin.service.ts
git commit -m "feat(adobe-sign): add per-sub-org OAuth consent flow with DB-persisted refresh token"
```

---

### Task 9: Web hooks

**Files:**
- Modify: `apps/web/features/admin/api/admin.hooks.ts`

**Interfaces:**
- Produces: `useAdminAdobeSignSubOrgCredentialsQuery(subOrgId: string | null)`, `useSaveAdminAdobeSignSubOrgCredentialsMutation()`, `useRevealAdminAdobeSignSubOrgSecretMutation()`

- [ ] **Step 1: Add the hooks**

In `apps/web/features/admin/api/admin.hooks.ts`, find `useRevealAdminDoconchainSubOrgSecretMutation` (search for it) and add these three hooks directly after it:

```ts
export function useAdminAdobeSignSubOrgCredentialsQuery(subOrgId: string | null) {
	return useQuery({
		...api.admin.getAdobeSignSubOrgCredentials.queryOptions({
			input: { subOrgId: subOrgId ?? "" },
			staleTime: 30 * 1000,
			enabled: Boolean(subOrgId?.trim()),
		}),
	})
}

export function useSaveAdminAdobeSignSubOrgCredentialsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			subOrgId: string
			oauthClientId: string
			oauthClientSecret: string
			apiBaseUrl: string
		}) => api.admin.saveAdobeSignSubOrgCredentials.call(input),
		onSuccess: (_, variables) => {
			void queryClient.invalidateQueries({
				queryKey: api.admin.getAdobeSignSubOrgCredentials.key({
					input: { subOrgId: variables.subOrgId },
				}),
			})
		},
	})
}

export function useRevealAdminAdobeSignSubOrgSecretMutation() {
	return useMutation({
		mutationFn: async (input: { subOrgId: string }) =>
			api.admin.revealAdobeSignSubOrgSecret.call(input),
	})
}
```

Check the exact call convention used by the neighboring `useRevealAdminDoconchainSubOrgSecretMutation` (it may use `api.admin.revealDoconchainSubOrgSecret.call(input)` or a differently-named client method) and match it exactly — copy its `mutationFn` shape rather than guessing.

- [ ] **Step 2: Typecheck**

```bash
cd apps/web && npx tsc --noEmit -p tsconfig.json
```

Expected: no errors in `admin.hooks.ts`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/features/admin/api/admin.hooks.ts
git commit -m "feat(admin): add web hooks for Adobe Sign sub-org credentials"
```

---

### Task 10: Admin UI section

**Files:**
- Create: `apps/web/features/admin/components/admin-sub-org-adobe-sign-credentials.tsx`
- Modify: `apps/web/features/admin/components/admin-sub-orgs-content.tsx` (render the new component per sub-org)

**Interfaces:**
- Consumes: hooks from Task 9
- Produces: `<AdminSubOrgAdobeSignCredentials subOrgId={string} subOrgName={string} />`

- [ ] **Step 1: Write the component**

Create `apps/web/features/admin/components/admin-sub-org-adobe-sign-credentials.tsx`:

```tsx
"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAdminAdobeSignSubOrgCredentialsQuery,
	useRevealAdminAdobeSignSubOrgSecretMutation,
	useSaveAdminAdobeSignSubOrgCredentialsMutation,
} from "../api/admin.hooks"

/**
 * Per-firm Adobe Acrobat Sign OAuth setup. Distinct from DocOnChain's per-sub-org
 * credentials — Adobe doesn't have a "create sub-org via API" step (the firm already
 * owns their Adobe account), so this is just: enter client id/secret/API base URL,
 * save, then click Connect to run the one-time consent flow.
 */
export function AdminSubOrgAdobeSignCredentials({
	subOrgId,
	subOrgName,
}: {
	subOrgId: string
	subOrgName: string
}) {
	const credentialsQ = useAdminAdobeSignSubOrgCredentialsQuery(subOrgId)
	const saveCredentials = useSaveAdminAdobeSignSubOrgCredentialsMutation()
	const revealSecret = useRevealAdminAdobeSignSubOrgSecretMutation()

	const [oauthClientId, setOauthClientId] = React.useState("")
	const [oauthClientSecret, setOauthClientSecret] = React.useState("")
	const [apiBaseUrl, setApiBaseUrl] = React.useState("")
	const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!credentialsQ.data) return
		setOauthClientId(prev => prev || credentialsQ.data.oauthClientId || "")
		setApiBaseUrl(prev => prev || credentialsQ.data.apiBaseUrl || "")
	}, [credentialsQ.data])

	async function handleSave() {
		const clientId = oauthClientId.trim()
		const clientSecret = oauthClientSecret.trim()
		const baseUrl = apiBaseUrl.trim()
		if (!clientId || !clientSecret || !baseUrl) {
			toast.error("Client ID, client secret, and API base URL are all required")
			return
		}
		try {
			await saveCredentials.mutateAsync({
				subOrgId,
				oauthClientId: clientId,
				oauthClientSecret: clientSecret,
				apiBaseUrl: baseUrl,
			})
			setOauthClientSecret("")
			toast.success(`Adobe Sign credentials saved for ${subOrgName}`)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to save Adobe Sign credentials"))
		}
	}

	async function handleReveal() {
		try {
			const revealed = await revealSecret.mutateAsync({ subOrgId })
			setRevealedSecret(revealed.oauthClientSecret)
			toast.success("Client secret revealed")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Failed to reveal client secret"))
		}
	}

	function handleConnect() {
		window.open(`/api/v1/adobe-sign/sub-org-oauth/authorize?subOrgId=${subOrgId}`, "_blank")
	}

	const isConnected = credentialsQ.data?.isConnected ?? false

	return (
		<div className="space-y-3 rounded-md border p-4">
			<div className="flex items-center justify-between">
				<h4 className="text-sm font-medium">Adobe Sign</h4>
				<span
					className={
						isConnected
							? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700"
							: "bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs"
					}
				>
					{isConnected ? "Connected" : "Not connected"}
				</span>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`adobe-client-id-${subOrgId}`}>OAuth Client ID</Label>
				<Input
					id={`adobe-client-id-${subOrgId}`}
					value={oauthClientId}
					onChange={e => setOauthClientId(e.target.value)}
					placeholder="From the firm's Adobe Developer Console API application"
				/>
			</div>

			<div className="space-y-2">
				<Label htmlFor={`adobe-client-secret-${subOrgId}`}>OAuth Client Secret</Label>
				<Input
					id={`adobe-client-secret-${subOrgId}`}
					type="password"
					value={oauthClientSecret}
					onChange={e => setOauthClientSecret(e.target.value)}
					placeholder={
						credentialsQ.data?.hasOauthClientSecret
							? credentialsQ.data.oauthClientSecretMasked ?? "Already saved — enter to replace"
							: "Enter the client secret"
					}
				/>
				{credentialsQ.data?.hasOauthClientSecret ? (
					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto p-0 text-xs"
						onClick={() => void handleReveal()}
						disabled={revealSecret.isPending}
					>
						{revealedSecret ? `Revealed: ${revealedSecret}` : "Reveal current secret"}
					</Button>
				) : null}
			</div>

			<div className="space-y-2">
				<Label htmlFor={`adobe-api-base-url-${subOrgId}`}>API Base URL</Label>
				<Input
					id={`adobe-api-base-url-${subOrgId}`}
					value={apiBaseUrl}
					onChange={e => setApiBaseUrl(e.target.value)}
					placeholder="https://api.na1.adobesign.com"
				/>
			</div>

			<div className="flex gap-2">
				<Button
					type="button"
					size="sm"
					onClick={() => void handleSave()}
					disabled={saveCredentials.isPending}
				>
					{saveCredentials.isPending ? "Saving…" : "Save"}
				</Button>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={handleConnect}
					disabled={!credentialsQ.data?.hasOauthClientSecret}
					title={
						credentialsQ.data?.hasOauthClientSecret
							? "Opens Adobe's consent screen in a new tab"
							: "Save client id/secret first"
					}
				>
					{isConnected ? "Reconnect Adobe Account" : "Connect Adobe Account"}
				</Button>
			</div>
		</div>
	)
}
```

Check the exact import paths for `Button`/`Input`/`Label`/`getOrpcMutationErrorMessage` against how `admin-sub-orgs-content.tsx` imports them (they may differ slightly from the paths guessed above) — match that file's actual imports exactly rather than the paths shown here.

- [ ] **Step 2: Render it per sub-org**

In `apps/web/features/admin/components/admin-sub-orgs-content.tsx`, import the new component:

```ts
import { AdminSubOrgAdobeSignCredentials } from "./admin-sub-org-adobe-sign-credentials"
```

Find where the existing DocOnChain credentials dialog/section renders for a sub-org (search for `credentialsTarget` or the DocOnChain credentials `Dialog`/section JSX) and add the new component in that same sub-org detail view:

```tsx
<AdminSubOrgAdobeSignCredentials subOrgId={org.id} subOrgName={org.name} />
```

Match `org.id`/`org.name` to whatever the actual prop names are on the sub-org row object in that render scope (the DocOnChain fields use `org.uuid`/`org.id` inconsistently in different spots — use **qlegal's own sub-org id**, not the DocOnChain `uuid`, since `adobe_sign_sub_org_credentials.sub_org_id` references `sub_orgs.id`).

- [ ] **Step 3: Typecheck**

```bash
cd apps/web && npx tsc --noEmit -p tsconfig.json
```

Expected: no errors.

- [ ] **Step 4: Manual verification**

Start the dev server, log in as `super_admin`, go to Admin → Sub-Orgs (ENP Onboarding), open a firm, confirm:
- The Adobe Sign section renders with empty fields and "Not connected".
- Entering a client id/secret/base URL and clicking Save persists (reload the page, fields repopulate — client id and base URL visible, secret shows masked placeholder).
- "Reveal current secret" shows the decrypted value.
- "Connect Adobe Account" opens `/api/v1/adobe-sign/sub-org-oauth/authorize?subOrgId=...` in a new tab (won't complete without a real Adobe OAuth app — verify it at least redirects toward Adobe's consent host and doesn't 500).

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/admin/components/admin-sub-org-adobe-sign-credentials.tsx apps/web/features/admin/components/admin-sub-orgs-content.tsx
git commit -m "feat(admin): render Adobe Sign sub-org credentials section"
```

---

## Self-Review Notes

- **Spec coverage:** table (Task 1), resolver (Task 2), per-sub-org token cache with DB-persisted rotation (Task 3), `AdobeSignService` wiring (Task 4), contracts (Task 5), admin service (Task 6), admin controller (Task 7), per-sub-org consent flow (Task 8), web hooks (Task 9), admin UI (Task 10) — every piece scoped in the conversation is covered.
- **Explicitly deferred (YAGNI, flagged inline rather than built now):** legacy-plaintext-secret normalization-on-read (DocOnChain has this because it predates encryption; this table never stores plaintext, so it's unneeded until proven otherwise), a `resetAdobeSignSubOrgCredentials`/disconnect endpoint (add when a firm actually needs to revoke), rate-limit-aware DB-backed access-token caching (Task 3's in-memory cache is enough for one process; revisit if this runs multi-instance behind a load balancer without sticky sessions).
- **Sequencing reminder:** per the earlier discussion in this conversation, do not start this plan until the just-fixed `x-api-user` header and the hybrid-routing setting have been confirmed working end-to-end on the current single-account (parent) deployment. Every task here reuses that same request path — bugs in it get replicated per sub-org otherwise.
