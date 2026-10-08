import { randomUUID } from "node:crypto"
import { createEnv } from "@t3-oss/env-core"
import { betterAuth, type BetterAuthOptions } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { createAuthMiddleware } from "better-auth/api"
import { bearer, emailOTP, openAPI } from "better-auth/plugins"
import { eq, sql } from "drizzle-orm"
import { z } from "zod"

import { createDBClient } from "@repo/db/client"
import { accounts, sessions, users, verifications } from "@repo/db/schema"

import { BETTER_AUTH_SECRET_HINT, isWeakBetterAuthSecret } from "./auth-secret.js"
import { claimPendingSecretaryInvite } from "./claim-pending-secretary-invite.js"
import { claimPendingSubOrgAdminInvite } from "./claim-pending-sub-org-admin.js"
import {
	createDrizzleGlobalProfileStore,
	ensureGlobalProfileForAuthUser,
} from "./global-profile.js"
import { getEmailMfaDefaultEnabled, isEmailMfaRequiredForUser } from "./mfa-requirement.js"
import {
	DEFAULT_PLATFORM_ID,
	getCurrentAuthPlatformId,
	NOTARIO_PLATFORM_ID,
	PLATFORM_ID_COOKIE_NAME,
	resolvePlatformIdFromHeaders,
	resolvePlatformIdFromHeadersOrNull,
	setCurrentAuthPlatformContext,
} from "./platform-context.js"
import { withTenantScopedAuthAdapter } from "./tenant-auth-adapter.js"

/**
 * Type-safe environment variable validation for Auth package
 *
 * Validates auth-related environment variables at module load time.
 * This ensures all required auth configuration is present before initialization.
 */
export const authEnv = createEnv({
	server: {
		// Authentication
		BETTER_AUTH_SECRET: z.string().refine(value => !isWeakBetterAuthSecret(value), {
			message: `BETTER_AUTH_SECRET is missing, too short, or looks like a placeholder. ${BETTER_AUTH_SECRET_HINT}`,
		}),
		BETTER_AUTH_TRUSTED_ORIGINS: z.string(),
		BETTER_AUTH_COOKIE_DOMAIN: z.string().optional(),
		/**
		 * Public origin used for OAuth redirect_uri and auth URLs (must match the tab
		 * origin). In dev, default `http://localhost:3201` (Next.js; `/api` proxies to Nest).
		 * If this points at a different host/port than the browser, Google’s callback
		 * will not receive OAuth state cookies → `please_restart_the_process`.
		 */
		BETTER_AUTH_URL: z.string().url().optional(),

		// OAuth Providers (Google)
		GOOGLE_CLIENT_ID: z.string().optional(),
		GOOGLE_CLIENT_SECRET: z.string().optional(),
	},
	runtimeEnv: process.env,
	// Validation must run whenever the app actually boots. Only lint/build lifecycles skip it —
	// `CI` alone must never bypass validation (CFG-1).
	skipValidation:
		process.env.npm_lifecycle_event === "build" || process.env.npm_lifecycle_event === "lint",
})

/**
 * Public basePath used by Better Auth.
 *
 * This MUST match the URL prefix that Better Auth is mounted on as seen by
 * the browser, because Better Auth uses it to construct OAuth redirect URIs
 * (e.g. `${baseURL}${basePath}/callback/google`). If this is `/auth` while
 * the route is actually exposed at `/api/v1/auth`, Google sends the user
 * back to a 404.
 *
 * The backend's auth middleware normalizes any future versioned requests
 * (e.g. `/api/v2/auth/*`) to this canonical path before passing them to
 * Better Auth, so all versions share a single Better Auth instance.
 */
export const AUTH_BASE_PATH = "/api/v1/auth"

const DEV_DEFAULT_PUBLIC_ORIGIN = "http://localhost:3201"
const PLACEHOLDER_MARKERS = ["your-", "placeholder", "example", "change_me", "todo"] as const

function isMfaRequiredAuthPath(path?: string): boolean {
	if (!path) return false
	if (path === "/sign-in/email" || path === "/sign-up/email") return true

	// Social sign-in sessions are created during Better Auth's provider callback.
	return path === "/callback/google" || path.startsWith("/callback/")
}

function isPlaceholderValue(value: string): boolean {
	const normalized = value.trim().toLowerCase()
	return PLACEHOLDER_MARKERS.some(marker => normalized.includes(marker))
}

/**
 * Why Google sign-in is not configured, when it is not.
 *
 * `null` means it **is** configured. Every other value is a distinct operator mistake, kept
 * apart because "deliberately off" and "set, but wrong" are the two cases this function
 * could not previously tell apart.
 */
export type GoogleOAuthDisabledReason = "absent" | "partial" | "placeholder" | "malformed-client-id"

/**
 * Explains a missing Google provider, without deciding anything.
 *
 * Split out from {@link resolveGoogleOAuthCredentials} so the diagnosis is testable on its
 * own and so the resolver keeps exactly one job.
 */
export function diagnoseGoogleOAuth(opts: {
	clientId: string | undefined
	clientSecret: string | undefined
}): GoogleOAuthDisabledReason | null {
	const clientId = opts.clientId?.trim()
	const clientSecret = opts.clientSecret?.trim()

	if (!clientId && !clientSecret) return "absent"
	// **Distinguished from `absent` deliberately.** One of the pair set and the other not is
	// always a mistake — nobody disables Google sign-in by deleting half of it.
	if (!clientId || !clientSecret) return "partial"
	if (isPlaceholderValue(clientId) || isPlaceholderValue(clientSecret)) return "placeholder"
	if (!clientId.endsWith(".apps.googleusercontent.com")) return "malformed-client-id"
	return null
}

const GOOGLE_OAUTH_DIAGNOSTICS: Record<GoogleOAuthDisabledReason, string> = {
	"absent":
		"GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are unset — Google sign-in is disabled. " +
		"This is expected in local development and a misconfiguration anywhere a user signs in.",
	"partial":
		"Only one of GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET is set — Google sign-in is disabled. " +
		"Half a credential pair is always a mistake; set both or neither.",
	"placeholder":
		"GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET still holds a placeholder value — Google " +
		"sign-in is disabled. The value was copied from .env.example and not replaced.",
	"malformed-client-id":
		"GOOGLE_CLIENT_ID does not end in .apps.googleusercontent.com — Google sign-in is " +
		"disabled. This is a client *secret* or a truncated id in the id's place.",
}

/**
 * Resolves Google's credentials, and **says so out loud when it cannot**.
 *
 * The provider block is omitted entirely when this returns `null`, which used to happen in
 * total silence: a typo in the client id and a deliberate decision to run without Google
 * produced byte-identical behaviour and no log line. That matters more here than for most
 * config, because a guest cannot join a notarial session without a linked Google account
 * (`sessions.service.ts` — `guest_requires_google`), so the failure surfaces far from its
 * cause, as a user who cannot get into their own appointment.
 */
function resolveGoogleOAuthCredentials(): { clientId: string; clientSecret: string } | null {
	const clientId = authEnv.GOOGLE_CLIENT_ID?.trim()
	const clientSecret = authEnv.GOOGLE_CLIENT_SECRET?.trim()
	const reason = diagnoseGoogleOAuth({ clientId, clientSecret })

	if (reason !== null) {
		// `absent` in development is the ordinary local case and says so at a lower volume;
		// everything else is a mistake someone needs to see.
		const isRoutine = reason === "absent" && process.env.NODE_ENV !== "production"
		const message = `[better-auth] ${GOOGLE_OAUTH_DIAGNOSTICS[reason]}`
		// eslint-disable-next-line no-console -- intentional operator-facing diagnostics
		if (isRoutine) console.info(message)
		// eslint-disable-next-line no-console -- intentional operator-facing diagnostics
		else console.error(message)
		return null
	}

	return { clientId: clientId!, clientSecret: clientSecret! }
}

async function resolveCurrentAuthPlatformId(): Promise<string> {
	return getCurrentAuthPlatformId()
}

/** The platform a user row already belongs to, or null when unknown/absent. */
async function platformIdForAuthUser(
	db: ReturnType<typeof createDBClient>,
	userId: string
): Promise<string | null> {
	const [row] = await db
		.select({ platformId: users.platformId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	return row?.platformId ?? null
}

export async function ensurePlatformUserForAuthSession(
	db: ReturnType<typeof createDBClient>,
	globalProfileStore: ReturnType<typeof createDrizzleGlobalProfileStore>,
	input: {
		userId: string
		platformId: string
	}
): Promise<string> {
	const [sourceUser] = await db
		.select({
			id: users.id,
			platformId: users.platformId,
			globalProfileId: users.globalProfileId,
			email: users.email,
			name: users.name,
			image: users.image,
			emailVerified: users.emailVerified,
			emailMfaEnabled: users.emailMfaEnabled,
		})
		.from(users)
		.where(eq(users.id, input.userId))
		.limit(1)

	if (!sourceUser) return input.userId

	const globalProfile = await ensureGlobalProfileForAuthUser(globalProfileStore, {
		userId: sourceUser.id,
		email: sourceUser.email,
		name: sourceUser.name,
		image: sourceUser.image,
		emailVerified: sourceUser.emailVerified,
	})

	if (sourceUser.platformId === input.platformId) return input.userId

	const [existingPlatformUser] = await db
		.select({ id: users.id })
		.from(users)
		.where(
			sql`${users.platformId} = ${input.platformId} and lower(${users.email}) = lower(${sourceUser.email})`
		)
		.limit(1)

	const platformUserId = existingPlatformUser?.id ?? `${input.platformId}__${randomUUID()}`
	if (!existingPlatformUser) {
		await db.insert(users).values({
			id: platformUserId,
			platformId: input.platformId,
			globalProfileId: globalProfile?.id ?? sourceUser.globalProfileId,
			email: sourceUser.email,
			name: sourceUser.name,
			image: sourceUser.image,
			emailVerified: sourceUser.emailVerified,
			emailMfaEnabled: sourceUser.emailMfaEnabled,
			platformRole: "none",
			activeWorkspace: "personal",
		})
	} else if (globalProfile) {
		await globalProfileStore.attachUserToGlobalProfile({
			userId: platformUserId,
			globalProfileId: globalProfile.id,
		})
	}

	const sourceAccounts = await db
		.select({
			platformId: accounts.platformId,
			accountId: accounts.accountId,
			providerId: accounts.providerId,
			accessToken: accounts.accessToken,
			refreshToken: accounts.refreshToken,
			idToken: accounts.idToken,
			accessTokenExpiresAt: accounts.accessTokenExpiresAt,
			refreshTokenExpiresAt: accounts.refreshTokenExpiresAt,
			scope: accounts.scope,
			password: accounts.password,
		})
		.from(accounts)
		.where(eq(accounts.userId, sourceUser.id))

	const now = new Date()
	for (const account of sourceAccounts) {
		await db
			.insert(accounts)
			.values({
				id: randomUUID(),
				platformId: input.platformId,
				accountId: account.accountId,
				providerId: account.providerId,
				userId: platformUserId,
				accessToken: account.accessToken,
				refreshToken: account.refreshToken,
				idToken: account.idToken,
				accessTokenExpiresAt: account.accessTokenExpiresAt,
				refreshTokenExpiresAt: account.refreshTokenExpiresAt,
				scope: account.scope,
				password: account.password,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [accounts.platformId, accounts.providerId, accounts.accountId],
				set: {
					userId: platformUserId,
					accessToken: account.accessToken,
					refreshToken: account.refreshToken,
					idToken: account.idToken,
					accessTokenExpiresAt: account.accessTokenExpiresAt,
					refreshTokenExpiresAt: account.refreshTokenExpiresAt,
					scope: account.scope,
					password: account.password,
					updatedAt: now,
				},
			})
	}

	return platformUserId
}

export type AuthUserCreatedPayload = {
	id: string
	email: string
	name: string
}

export type AuthPasswordResetEmailPayload = {
	user: AuthUserCreatedPayload
	url: string
}

/**
 * A one-time code for the passwordless onboarding flow (BEN-6).
 *
 * `type` is Better Auth's own discriminator. Onboarding only ever sends `sign-in`; the
 * others are carried so a future use of the plugin cannot silently reuse the wrong copy.
 */
export type AuthSignInOtpEmailPayload = {
	email: string
	otp: string
	type: "sign-in" | "email-verification" | "forget-password"
}

export type AuthLifecycleHandlers = {
	/**
	 * @deprecated Prefer {@link AuthLifecycleHandlers.onAuthenticatedAccess}.
	 * Kept so older backends that still register create-time side effects keep compiling.
	 */
	onUserCreated?: (user: AuthUserCreatedPayload) => void | Promise<void>
	/**
	 * Fired once the user has a fully usable session: after MFA OTP success, or
	 * immediately on sign-in/sign-up when email MFA is disabled for that user.
	 * Use for welcome email / first-login side effects (must be idempotent).
	 */
	onAuthenticatedAccess?: (user: AuthUserCreatedPayload) => void | Promise<void>
	/**
	 * Send the password-reset email. Better Auth already looks up the user by
	 * email (Google SSO included) and creates a credential account on reset.
	 */
	onPasswordResetEmail?: (payload: AuthPasswordResetEmailPayload) => void | Promise<void>
	/**
	 * Deliver the passwordless one-time code (BEN-6). Registered by the backend, which
	 * owns the templates and the sending adapter; `packages/auth` must not reach for
	 * either.
	 */
	onSignInOtpEmail?: (payload: AuthSignInOtpEmailPayload) => void | Promise<void>

	/**
	 * Fired after a successful email/password sign-up with the password the user typed
	 * (in memory only — never persist or log it). Not fired for Google sign-ups.
	 */
	onEmailSignUp?: (payload: AuthEmailSignUpPayload) => void | Promise<void>
}

/** Request header the web client sets when a sign-up started from a partner link. */
export const SIGNUP_SOURCE_HEADER = "x-qlegal-signup-source"

export type AuthEmailSignUpPayload = {
	user: AuthUserCreatedPayload
	password: string
	/** Unverified `SIGNUP_SOURCE_HEADER` value; the handler must validate it. */
	signupSource: string | null
}

let authLifecycleHandlers: AuthLifecycleHandlers = {}

/**
 * Register side-effects for auth lifecycle events (e.g. welcome email from the backend).
 * Handlers must not throw into Better Auth — callers should catch internally.
 */
export function setAuthLifecycleHandlers(handlers: AuthLifecycleHandlers): void {
	authLifecycleHandlers = { ...handlers }
}

export function clearAuthLifecycleHandlers(): void {
	authLifecycleHandlers = {}
}

async function loadAuthUserPayload(userId: string): Promise<AuthUserCreatedPayload | null> {
	const db = createDBClient()
	const [row] = await db
		.select({ id: users.id, email: users.email, name: users.name })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1)
	if (!row) return null
	return {
		id: row.id,
		email: row.email,
		name: row.name?.trim() || "",
	}
}

/**
 * Notify when the user has completed auth (MFA verified or MFA not required).
 * Safe to call on every login — handlers should be idempotent (e.g. one-shot welcome).
 */
export async function notifyAuthenticatedAccess(userId: string): Promise<void> {
	const handler = authLifecycleHandlers.onAuthenticatedAccess
	if (!handler) return
	const user = await loadAuthUserPayload(userId)
	if (!user) return
	try {
		await handler(user)
	} catch {
		// Handlers must never break auth; backend logs its own failures.
	}
}

/**
 * Deliver the Better Auth password-reset email via the backend handler.
 * Safe no-op when bootstrap has not registered a handler yet.
 */
export async function notifyPasswordResetEmail(
	payload: AuthPasswordResetEmailPayload
): Promise<void> {
	const handler = authLifecycleHandlers.onPasswordResetEmail
	if (!handler) {
		// eslint-disable-next-line no-console -- intentional operator-facing diagnostics
		console.error("[better-auth] Password reset email handler is not registered")
		return
	}
	try {
		await handler(payload)
	} catch {
		// Handlers must never break auth; backend logs its own failures.
	}
}

/**
 * Deliver the passwordless one-time code via the backend handler.
 *
 * **Failure is deliberately silent to Better Auth and loud to the operator**, the same
 * contract `notifyPasswordResetEmail` follows: a mail outage must not turn into an auth
 * error that tells an anonymous caller whether the address exists.
 */
export async function notifySignInOtpEmail(payload: AuthSignInOtpEmailPayload): Promise<void> {
	const handler = authLifecycleHandlers.onSignInOtpEmail
	if (!handler) {
		// eslint-disable-next-line no-console -- intentional operator-facing diagnostics
		console.error("[better-auth] Sign-in OTP email handler is not registered")
		return
	}
	try {
		await handler(payload)
	} catch {
		// Handlers must never break auth; backend logs its own failures.
	}
}

const AUTH_COOKIE_KEYS = [
	"state",
	"oauth_state",
	"session_token",
	"session_data",
	"account_data",
	"dont_remember",
] as const
const platformIdAuthField = {
	type: "string",
	required: false,
	input: false,
	fieldName: "platformId",
} as const
const globalProfileIdAuthField = {
	type: "string",
	required: false,
	input: false,
	fieldName: "globalProfileId",
} as const
const AUTH_COOKIE_PATHS = ["/", "/api", "/api/v1", "/api/v1/auth"] as const
/** Better Auth splits large cookies into `.0`, `.1`, … (seen as `session-token.0`). */
const AUTH_COOKIE_CHUNK_INDEXES = [0, 1, 2, 3, 4] as const
/**
 * Parent domains this product has used for auth cookies. Always expire leftovers
 * here so a host-only vs `.quanbyit.com` duplicate cannot survive a new sign-in.
 */
const LEGACY_AUTH_COOKIE_PARENT_DOMAINS = [".quanbyit.com", ".quanbyai.com"] as const

interface OAuthCookieCleanupTarget {
	name: string
	domain?: string
	path: string
}

interface ResolveOAuthCookieCleanupTargetsInput {
	authCookieNames: readonly string[]
	origins: readonly string[]
	cookieDomain?: string
}

interface AssertProductionOAuthConfigInput {
	nodeEnv: string | undefined
	betterAuthUrl: string | undefined
}

export type HeadersLike = Record<string, string | string[] | undefined>

function headerValue(headers: HeadersLike, name: string): string | undefined {
	const lowerName = name.toLowerCase()
	const value =
		headers[name] ?? Object.entries(headers).find(([key]) => key.toLowerCase() === lowerName)?.[1]
	if (Array.isArray(value)) return value[0]
	return value
}

function normalizeOrigin(value: string | undefined): string | null {
	const trimmed = value?.trim()
	if (!trimmed) return null
	try {
		const url = new URL(trimmed)
		return url.origin
	} catch {
		return null
	}
}

export function normalizeTrustedOrigins(value: string | undefined): string[] {
	const origins = new Set<string>()
	for (const raw of value?.split(",") ?? []) {
		const origin = normalizeOrigin(raw)
		if (origin) origins.add(origin)
	}
	return [...origins]
}

function originFromForwardedHeaders(headers: HeadersLike): string | null {
	const proto = headerValue(headers, "x-forwarded-proto")?.split(",", 1)[0]?.trim()
	const host = headerValue(headers, "x-forwarded-host")?.split(",", 1)[0]?.trim()
	if (!proto || !host) return null
	return normalizeOrigin(`${proto}://${host}`)
}

function originFromHostHeader(headers: HeadersLike): string | null {
	const host = headerValue(headers, "host")?.trim()
	if (!host) return null
	return normalizeOrigin(`http://${host}`)
}

export function resolveRequestAuthOrigin(input: {
	headers: HeadersLike
	configuredBaseUrl?: string
	trustedOrigins: string[]
	nodeEnv?: string
}): string | undefined {
	const trustedOrigins = new Set(
		input.trustedOrigins
			.map(origin => normalizeOrigin(origin))
			.filter((origin): origin is string => Boolean(origin))
	)
	const configuredBaseUrl = normalizeOrigin(input.configuredBaseUrl)
	if (configuredBaseUrl) trustedOrigins.add(configuredBaseUrl)

	const requestOrigin = normalizeOrigin(headerValue(input.headers, "origin"))
	if (requestOrigin && trustedOrigins.has(requestOrigin)) return requestOrigin

	const forwardedOrigin = originFromForwardedHeaders(input.headers)
	if (forwardedOrigin && trustedOrigins.has(forwardedOrigin)) return forwardedOrigin

	if (input.nodeEnv !== "production") {
		const hostOrigin = originFromHostHeader(input.headers)
		if (hostOrigin) return hostOrigin
	}

	if (configuredBaseUrl) return configuredBaseUrl
	if (input.nodeEnv !== "production") return DEV_DEFAULT_PUBLIC_ORIGIN
	return undefined
}

/**
 * Production must always have an https BETTER_AUTH_URL (AUTH-05 / ATH-5).
 * Independent of Google OAuth — email/password-only deploys must not skip this.
 */
export function assertProductionOAuthConfig({
	nodeEnv,
	betterAuthUrl,
}: AssertProductionOAuthConfigInput): void {
	if (nodeEnv !== "production") return

	const trimmedUrl = betterAuthUrl?.trim()
	if (!trimmedUrl) {
		throw new Error(
			"BETTER_AUTH_URL is required in production. Set it to the browser-visible https auth origin, for example https://stg-qlegal.quanbyai.com."
		)
	}

	if (!trimmedUrl.startsWith("https://")) {
		throw new Error("BETTER_AUTH_URL must use https:// in production.")
	}
}

/** Session cookies must be Secure in production even if baseURL is unset (AUTH-05 / ATH-5). */
export function resolveUseSecureCookies(opts: {
	nodeEnv: string | undefined
	baseURL: string | undefined
}): boolean {
	const isProduction = opts.nodeEnv === "production"
	return isProduction || (opts.baseURL?.startsWith("https://") ?? false)
}

function isLocalhostOrIp(hostname: string): boolean {
	if (hostname === "localhost") return true
	if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true
	if (hostname.includes(":")) return true
	return false
}

function cookieDomainVariantsFromHostname(hostname: string): string[] {
	if (isLocalhostOrIp(hostname)) return []

	const labels = hostname.split(".").filter(Boolean)
	if (labels.length < 2) return []

	const variants = new Set<string>()
	variants.add(`.${labels.slice(-2).join(".")}`)
	if (labels.length >= 3) {
		variants.add(`.${labels.slice(-3).join(".")}`)
	}

	return [...variants]
}

function hostnameFromOrigin(origin: string): string | null {
	try {
		return new URL(origin).hostname
	} catch {
		return null
	}
}

function authCookieNameVariants(name: string): string[] {
	const withoutSecurePrefix = name.replace(/^__Secure-/, "")
	return [...new Set([name, withoutSecurePrefix, `__Secure-${withoutSecurePrefix}`])]
}

function hyphenateAuthCookieName(name: string): string {
	const securePrefix = "__Secure-"
	if (name.startsWith(securePrefix)) {
		return `${securePrefix}${name.slice(securePrefix.length).replaceAll("_", "-")}`
	}
	return name.replaceAll("_", "-")
}

/**
 * Expire every Better Auth spelling we have shipped: `__Secure-` vs plain,
 * `session_token` vs chunked `session-token.0`, host-only vs parent Domain.
 */
export function expandAuthCookieNamesForCleanup(name: string): string[] {
	const names = new Set<string>()
	for (const variant of authCookieNameVariants(name)) {
		const hyphenated = hyphenateAuthCookieName(variant)
		for (const base of [variant, hyphenated]) {
			names.add(base)
			for (const index of AUTH_COOKIE_CHUNK_INDEXES) {
				names.add(`${base}.${index}`)
			}
		}
	}
	return [...names]
}

export function shouldClearAuthCookiesBeforePath(path?: string): boolean {
	return path === "/sign-in/social" || path === "/sign-in/email" || path === "/sign-up/email"
}

export function resolveAuthCookieCleanupTargets({
	authCookieNames,
	origins,
	cookieDomain,
}: ResolveOAuthCookieCleanupTargetsInput): OAuthCookieCleanupTarget[] {
	const domains = new Set<string | undefined>([undefined])

	if (cookieDomain?.trim()) {
		domains.add(cookieDomain.trim())
	}

	for (const legacyDomain of LEGACY_AUTH_COOKIE_PARENT_DOMAINS) {
		domains.add(legacyDomain)
	}

	for (const origin of origins) {
		const hostname = hostnameFromOrigin(origin.trim())
		if (!hostname) continue
		for (const domain of cookieDomainVariantsFromHostname(hostname)) {
			domains.add(domain)
		}
	}

	const targets: OAuthCookieCleanupTarget[] = []
	for (const name of authCookieNames) {
		for (const variantName of expandAuthCookieNamesForCleanup(name)) {
			for (const domain of domains) {
				for (const path of AUTH_COOKIE_PATHS) {
					targets.push({ name: variantName, domain, path })
				}
			}
		}
	}

	return targets
}

/**
 * Compact name list for sign-out / pre-sign-in clears.
 * Includes `__Secure-` ↔ plain and underscore ↔ hyphen spellings, plus session chunks.
 * Avoids the combinatorial explosion of {@link expandAuthCookieNamesForCleanup}.
 */
export function authCookieNamesForSignOut(name: string): string[] {
	const names = new Set<string>()
	for (const variant of authCookieNameVariants(name)) {
		names.add(variant)
		names.add(hyphenateAuthCookieName(variant))
	}
	if (name.includes("session")) {
		for (const base of [...names]) {
			for (const index of AUTH_COOKIE_CHUNK_INDEXES) {
				names.add(`${base}.${index}`)
			}
		}
	}
	return [...names]
}

export function resolveSignOutCookieDomains(cookieDomain?: string): Array<string | undefined> {
	const domains = new Set<string | undefined>([undefined])
	if (cookieDomain?.trim()) {
		domains.add(cookieDomain.trim())
	}
	for (const legacyDomain of LEGACY_AUTH_COOKIE_PARENT_DOMAINS) {
		domains.add(legacyDomain)
	}
	return [...domains]
}

export function resolveSignOutCookiePaths(): string[] {
	return [...AUTH_COOKIE_PATHS]
}

export function resolveParentDomainSessionCookieCleanupTargets(
	cookieDomain?: string,
	presentCookieNames: string[] = []
): OAuthCookieCleanupTarget[] {
	const domains = resolveSignOutCookieDomains(cookieDomain).filter(
		(domain): domain is string => typeof domain === "string" && domain.length > 0
	)
	const names = new Set([
		"__Secure-better-auth.session_token",
		"__Secure-better-auth.session-token",
		"better-auth.session_token",
		"better-auth.session-token",
	])
	for (const name of presentCookieNames) {
		if (!name.includes("better-auth") || !name.includes("session")) continue
		names.add(name)
	}

	const targets: OAuthCookieCleanupTarget[] = []
	for (const name of names) {
		for (const domain of domains) {
			for (const path of resolveSignOutCookiePaths()) {
				targets.push({ name, domain, path })
			}
		}
	}
	return targets
}

/** Names present on the request that look like Better Auth cookies. */
export function collectPresentAuthCookieNames(cookieHeader: string | null | undefined): string[] {
	if (!cookieHeader) return []

	const names = new Set<string>()
	for (const part of cookieHeader.split(";")) {
		const name = part.trim().split("=")[0]?.trim()
		if (!name) continue
		if (name.includes("better-auth")) {
			names.add(name)
		}
	}
	return [...names]
}

function readRequestCookieHeader(ctx: {
	headers?: Headers | { get?: (name: string) => string | null | undefined }
	request?: { headers?: Headers | { get?: (name: string) => string | null | undefined } }
}): string | null {
	const fromCtx = ctx.headers?.get?.("cookie")
	if (typeof fromCtx === "string" && fromCtx.length > 0) return fromCtx
	const fromRequest = ctx.request?.headers?.get?.("cookie")
	if (typeof fromRequest === "string" && fromRequest.length > 0) return fromRequest
	return null
}

function readRequestHeaders(ctx: {
	headers?: Headers
	request?: { headers?: Headers }
}): Headers | undefined {
	return ctx.headers ?? ctx.request?.headers
}

function expireAuthCookieTarget(
	ctx: {
		setCookie: (name: string, value: string, attributes: Record<string, unknown>) => void
	},
	target: OAuthCookieCleanupTarget,
	attributes: Record<string, unknown>
) {
	const { domain: _ignoredDomain, ...attributesWithoutDomain } = attributes
	void _ignoredDomain
	const cookieAttributes: Record<string, unknown> = {
		...attributesWithoutDomain,
		path: target.path,
		maxAge: 0,
	}
	if (target.domain) {
		cookieAttributes.domain = target.domain
	} else {
		delete cookieAttributes.domain
	}
	ctx.setCookie(target.name, "", cookieAttributes)
}

function clearAuthCookies(
	ctx: {
		context: {
			createAuthCookie: (key: string) => { name: string; attributes: Record<string, unknown> }
		}
		setCookie: (name: string, value: string, attributes: Record<string, unknown>) => void
		headers?: Headers | { get?: (name: string) => string | null | undefined }
		request?: { headers?: Headers | { get?: (name: string) => string | null | undefined } }
	},
	scope: "full" | "sign-out" = "full"
) {
	const cookieConfigs = AUTH_COOKIE_KEYS.map(cookieKey => ctx.context.createAuthCookie(cookieKey))

	/**
	 * Compact clear used for sign-out and before social/email sign-in.
	 *
	 * Prefer expiring cookies actually present on the request (plus canonical
	 * OAuth/session names). A blind combinatorial wipe was ~2k Set-Cookie headers
	 * and proxies/Node truncated the response — so the fresh `state` cookie from
	 * the same `/sign-in/social` response never landed, and "Try Google again"
	 * looped on `state_mismatch` (especially after a DB reset left stale browsers).
	 */
	if (scope === "sign-out") {
		const crossDomainTargets = resolveSignOutCookieDomains(authEnv.BETTER_AUTH_COOKIE_DOMAIN)
		const presentNames = collectPresentAuthCookieNames(readRequestCookieHeader(ctx))
		const namesToExpire = new Set<string>(presentNames)

		// Always expire canonical OAuth state cookies — duplicates here cause the
		// Google callback loop even when the Cookie header only shows one value.
		for (const cookieKey of ["state", "oauth_state"] as const) {
			const cookieConfig = ctx.context.createAuthCookie(cookieKey)
			for (const name of authCookieNamesForSignOut(cookieConfig.name)) {
				namesToExpire.add(name)
			}
		}

		const attributesByName = new Map<string, Record<string, unknown>>()
		for (const cookieConfig of cookieConfigs) {
			for (const name of authCookieNamesForSignOut(cookieConfig.name)) {
				attributesByName.set(name, cookieConfig.attributes)
			}
		}
		const fallbackAttributes = cookieConfigs[0]?.attributes ?? { path: "/" }

		for (const name of namesToExpire) {
			const attributes = attributesByName.get(name) ?? fallbackAttributes
			const domains =
				name.includes("state") || name.includes("session") ? crossDomainTargets : [undefined]
			for (const domain of domains) {
				for (const path of resolveSignOutCookiePaths()) {
					expireAuthCookieTarget(ctx, { name, domain, path }, attributes)
				}
			}
		}
		return
	}

	const cookieAttributesByName = new Map(
		cookieConfigs.flatMap(cookieConfig =>
			expandAuthCookieNamesForCleanup(cookieConfig.name).map(
				name => [name, cookieConfig.attributes] as const
			)
		)
	)
	const origins = [
		authEnv.BETTER_AUTH_URL ?? "",
		...(authEnv.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? []),
	].filter(Boolean)
	const targets = resolveAuthCookieCleanupTargets({
		authCookieNames: cookieConfigs.map(cookieConfig => cookieConfig.name),
		origins,
		cookieDomain: authEnv.BETTER_AUTH_COOKIE_DOMAIN,
	})

	for (const target of targets) {
		const attributes = cookieAttributesByName.get(target.name)
		if (!attributes) continue
		expireAuthCookieTarget(ctx, target, attributes)
	}
}

/**
 * Clears auth cookies on sign-out and before a new social/email sign-in starts.
 * Stale HttpOnly session/state cookies (common after a DB reset while browsers
 * stay signed in) cause `state_mismatch` / `please_restart_the_process`.
 *
 * Important: use the compact "sign-out" wipe before `/sign-in/social`, not "full".
 * "full" emits thousands of Set-Cookie headers; proxies truncate them and the
 * fresh OAuth `state` cookie from the same response never lands — so "Try Google
 * again" loops on the same error dialog.
 */
function authCookieCleanupPlugin() {
	return {
		id: "auth-cookie-cleanup",
		hooks: {
			before: [
				{
					matcher(context: { path?: string }) {
						return shouldClearAuthCookiesBeforePath(context.path)
					},
					handler: createAuthMiddleware(async ctx => {
						clearAuthCookies(ctx, "sign-out")
					}),
				},
			],
			after: [
				{
					matcher(context: { path?: string }) {
						return (
							context.path === "/sign-in/social" || context.path?.startsWith("/callback/") === true
						)
					},
					handler: createAuthMiddleware(async ctx => {
						const attributes = ctx.context.createAuthCookie("session_token").attributes
						const presentNames = collectPresentAuthCookieNames(readRequestCookieHeader(ctx))
						for (const target of resolveParentDomainSessionCookieCleanupTargets(
							authEnv.BETTER_AUTH_COOKIE_DOMAIN,
							presentNames
						)) {
							expireAuthCookieTarget(ctx, target, attributes)
						}
					}),
				},
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-out"
					},
					handler: createAuthMiddleware(async ctx => {
						clearAuthCookies(ctx, "sign-out")
					}),
				},
			],
		},
	}
}

function setPlatformCookie(
	ctx: {
		setCookie: (name: string, value: string, attributes: Record<string, unknown>) => void
	},
	platformId: string,
	baseURL?: string
) {
	ctx.setCookie(PLATFORM_ID_COOKIE_NAME, platformId, {
		httpOnly: true,
		maxAge: 60 * 10,
		path: "/",
		sameSite: "lax",
		secure: resolveUseSecureCookies({
			nodeEnv: process.env.NODE_ENV,
			baseURL,
		}),
	})
}

function emailSignUpHandoffPlugin() {
	return {
		id: "email-sign-up-handoff",
		hooks: {
			after: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-up/email"
					},
					handler: createAuthMiddleware(async ctx => {
						const handler = authLifecycleHandlers.onEmailSignUp
						const created = ctx.context.newSession?.user
						const password = (ctx.body as { password?: unknown } | undefined)?.password
						if (!handler || !created || typeof password !== "string") return
						const signupSource =
							ctx.headers?.get(SIGNUP_SOURCE_HEADER)?.trim().slice(0, 256) || null
						// Background: sign-up must not wait on (or fail because of) the handler.
						void Promise.resolve()
							.then(() =>
								handler({
									user: {
										id: created.id,
										email: created.email,
										name: created.name?.trim() || "",
									},
									password,
									signupSource,
								})
							)
							.catch(() => undefined)
					}),
				},
			],
		},
	}
}

function platformContextPlugin(baseURL?: string) {
	return {
		id: "platform-context",
		hooks: {
			before: [
				{
					matcher() {
						return true
					},
					handler: createAuthMiddleware(async ctx => {
						const headers = readRequestHeaders(ctx)
						setCurrentAuthPlatformContext(headers)
					}),
				},
			],
			after: [
				{
					matcher() {
						return true
					},
					handler: createAuthMiddleware(async ctx => {
						setPlatformCookie(ctx, resolvePlatformIdFromHeaders(readRequestHeaders(ctx)), baseURL)
					}),
				},
			],
		},
	}
}

function tenantAuthSchemaPlugin() {
	return {
		id: "tenant-auth-schema",
		schema: {
			user: {
				fields: {
					platformId: platformIdAuthField,
					globalProfileId: globalProfileIdAuthField,
				},
			},
			session: {
				fields: {
					platformId: platformIdAuthField,
				},
			},
			account: {
				fields: {
					platformId: platformIdAuthField,
				},
			},
		},
	}
}

export function resolveBetterAuthBaseURL(baseURL?: string): string | undefined {
	const normalizedBaseURL = normalizeOrigin(baseURL)
	if (normalizedBaseURL) return normalizedBaseURL
	const configuredBaseURL = normalizeOrigin(authEnv.BETTER_AUTH_URL)
	if (configuredBaseURL) return configuredBaseURL
	// Nest often runs without NODE_ENV in .env; treat unset as non-production so OAuth
	// redirect_uri targets Next (:3201), not the proxied Nest listener (:3200).
	const nodeEnv = process.env.NODE_ENV ?? "development"
	if (nodeEnv !== "production") return DEV_DEFAULT_PUBLIC_ORIGIN
	return undefined
}

function resolveTrustedOrigins(baseURL?: string): string[] {
	const origins = new Set(normalizeTrustedOrigins(authEnv.BETTER_AUTH_TRUSTED_ORIGINS))
	const normalizedBaseURL = normalizeOrigin(baseURL)
	if (normalizedBaseURL) origins.add(normalizedBaseURL)
	return [...origins]
}

function originMatchesPlatform(origin: string, platformId: string | null | undefined): boolean {
	const hostname = hostnameFromOrigin(origin)?.toLowerCase() ?? ""
	if (platformId === NOTARIO_PLATFORM_ID) return hostname.includes("notario")
	if (platformId === DEFAULT_PLATFORM_ID) return hostname.includes("qlegal")
	return false
}

export function rewriteAuthUrlForPlatform(
	url: string,
	input: {
		platformId?: string | null
		trustedOrigins?: readonly string[]
	} = {}
): string {
	const normalizedUrlOrigin = normalizeOrigin(url)
	if (!normalizedUrlOrigin) return url

	const trustedOrigins = (
		input.trustedOrigins ?? normalizeTrustedOrigins(authEnv.BETTER_AUTH_TRUSTED_ORIGINS)
	)
		.map(origin => normalizeOrigin(origin))
		.filter((origin): origin is string => Boolean(origin))
	const platformOrigin = trustedOrigins.find(origin =>
		originMatchesPlatform(origin, input.platformId)
	)
	if (!platformOrigin || platformOrigin === normalizedUrlOrigin) return url

	try {
		const nextUrl = new URL(url)
		const nextOrigin = new URL(platformOrigin)
		nextUrl.protocol = nextOrigin.protocol
		nextUrl.host = nextOrigin.host
		return nextUrl.toString()
	} catch {
		return url
	}
}

/**
 * Creates a Better Auth instance configured with Drizzle adapter.
 *
 * The auth instance uses database connection from @repo/db and is
 * configured to work across multiple apps (backend, web, mobile via API).
 *
 * Uses a neutral basePath ("/auth") - the backend normalizes versioned
 * paths (/api/v1/auth/*, /api/v2/auth/*) to this basePath before handling.
 *
 * @returns Better Auth instance
 */
export function createAuth(options: { baseURL?: string } = {}): ReturnType<typeof betterAuth> {
	const db = createDBClient()
	const globalProfileStore = createDrizzleGlobalProfileStore(db)
	const authAdapter = drizzleAdapter(db, {
		provider: "pg",
		schema: {
			users,
			sessions,
			accounts,
			verifications,
		},
		usePlural: true,
	})

	const googleOAuthCredentials = resolveGoogleOAuthCredentials()
	assertProductionOAuthConfig({
		nodeEnv: process.env.NODE_ENV,
		betterAuthUrl: authEnv.BETTER_AUTH_URL,
	})

	const baseURL = resolveBetterAuthBaseURL(options.baseURL)
	const useSecureCookies = resolveUseSecureCookies({
		nodeEnv: process.env.NODE_ENV,
		baseURL,
	})

	return betterAuth({
		database: (options: BetterAuthOptions) =>
			withTenantScopedAuthAdapter(
				authAdapter(options),
				resolveCurrentAuthPlatformId,
				async (query, input) => {
					const [userRow] = await db
						.select()
						.from(users)
						.where(
							sql`${users.platformId} = ${input.platformId} and lower(${users.email}) = ${input.email}`
						)
						.limit(1)
					if (!userRow) return null
					const join = query.join
					if (!join || typeof join !== "object" || !("account" in join)) return userRow

					const accountRows = await db
						.select()
						.from(accounts)
						.where(eq(accounts.userId, userRow.id))
					return { ...userRow, account: accountRows }
				}
			),
		...(baseURL ? { baseURL } : {}),
		basePath: AUTH_BASE_PATH,
		secret: authEnv.BETTER_AUTH_SECRET,
		databaseHooks: {
			user: {
				create: {
					before: async (user, context) => {
						const platformId = resolvePlatformIdFromHeaders(readRequestHeaders(context ?? {}))
						const globalProfile = await ensureGlobalProfileForAuthUser(globalProfileStore, {
							email: user.email,
							name: user.name,
							image: (user as { image?: string | null }).image ?? null,
							emailVerified: (user as { emailVerified?: boolean | null }).emailVerified ?? true,
						})

						return {
							data: {
								...user,
								platformId,
								globalProfileId: globalProfile?.id,
								emailVerified: true,
								// Super-admin controlled default; users can still change it in Settings → Security.
								emailMfaEnabled: await getEmailMfaDefaultEnabled(),
							},
						}
					},
					after: async user => {
						const createdPlatformId =
							(user as { platformId?: string | null }).platformId ?? resolvePlatformIdFromHeaders()
						const globalProfile = await ensureGlobalProfileForAuthUser(globalProfileStore, {
							userId: user.id,
							email: user.email,
							name: user.name,
							image: (user as { image?: string | null }).image ?? null,
							emailVerified: (user as { emailVerified?: boolean | null }).emailVerified ?? true,
						})
						// Re-apply the default in case a database's column default disagrees with the flag.
						await db
							.update(users)
							.set({
								platformId: createdPlatformId,
								globalProfileId: globalProfile?.id,
								emailVerified: true,
								emailMfaEnabled: await getEmailMfaDefaultEnabled(),
								updatedAt: new Date(),
							})
							.where(eq(users.id, user.id))

						// Placeholder firm-admin / secretary emails become real accounts on sign-up.
						try {
							const claimedAdmin = await claimPendingSubOrgAdminInvite(db, {
								userId: user.id,
								email: user.email,
								name: user.name,
							})
							if (!claimedAdmin) {
								await claimPendingSecretaryInvite(db, {
									userId: user.id,
									email: user.email,
									name: user.name,
								})
							}
						} catch {
							// Never break account creation if claim fails.
						}

						const createdHandler = authLifecycleHandlers.onUserCreated
						if (createdHandler) {
							try {
								await createdHandler({
									id: user.id,
									email: user.email,
									name: user.name?.trim() || "",
								})
							} catch {
								// Handlers must never break auth.
							}
						}
					},
				},
			},
			account: {
				create: {
					before: async (account, context) => {
						const [userRow] = await db
							.select({
								id: users.id,
								email: users.email,
								name: users.name,
								image: users.image,
								emailVerified: users.emailVerified,
								globalProfileId: users.globalProfileId,
							})
							.from(users)
							.where(eq(users.id, account.userId))
							.limit(1)
						if (userRow) {
							await ensureGlobalProfileForAuthUser(globalProfileStore, {
								userId: userRow.id,
								email: userRow.email,
								name: userRow.name,
								image: userRow.image,
								emailVerified: userRow.emailVerified,
								providerId: account.providerId,
								accountId: account.accountId,
							})
						}

						return {
							data: {
								...account,
								platformId: resolvePlatformIdFromHeaders(readRequestHeaders(context ?? {})),
							},
						}
					},
				},
			},
			session: {
				create: {
					before: async (session, context) => {
						// **Never guess the platform when creating a session.** Better Auth recovers this
						// context from an AsyncLocalStorage and swallows failure (`createWithHooks` does
						// `getCurrentAuthContext().catch(() => null)`), so `context` can arrive without
						// headers even though the sign-in request carried `x-qlegal-platform-id`. Taking
						// the `qlegal` default there binds the session to the wrong platform, and
						// `SessionContextService` then drops the session context on every later request,
						// so the client signs in and is bounced straight back out with an opaque 401.
						// The signing-in user's own platform is the truthful fallback.
						const platformId =
							resolvePlatformIdFromHeadersOrNull(readRequestHeaders(context ?? {})) ??
							(await platformIdForAuthUser(db, session.userId)) ??
							DEFAULT_PLATFORM_ID
						return {
							data: {
								...session,
								platformId,
								userId: await ensurePlatformUserForAuthSession(db, globalProfileStore, {
									userId: session.userId,
									platformId,
								}),
							},
						}
					},
					after: async (session, context) => {
						// Only sign-in / sign-up / OAuth callback sessions.
						if (!isMfaRequiredAuthPath(context?.path)) return

						// Google (and returning email users) skip `user.create` when an
						// account already exists — still promote placeholder firm admins.
						try {
							const [row] = await db
								.select({ email: users.email, name: users.name })
								.from(users)
								.where(eq(users.id, session.userId))
								.limit(1)
							if (row?.email) {
								const claimedAdmin = await claimPendingSubOrgAdminInvite(db, {
									userId: session.userId,
									email: row.email,
									name: row.name,
								})
								if (!claimedAdmin) {
									await claimPendingSecretaryInvite(db, {
										userId: session.userId,
										email: row.email,
										name: row.name,
									})
								}
							}
						} catch {
							// Never break sign-in if claim fails.
						}

						if (await isEmailMfaRequiredForUser(session.userId)) {
							const now = new Date()
							await db
								.update(sessions)
								.set({ mfaRequiredAt: now, mfaVerifiedAt: null, updatedAt: now })
								.where(eq(sessions.id, session.id))
							// Welcome waits until MFA OTP succeeds (see EmailMfaService.verifyOtp).
							return
						}

						// MFA disabled for this user — session is fully usable now.
						void notifyAuthenticatedAccess(session.userId)
					},
				},
			},
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
			resetPasswordTokenExpiresIn: 60 * 60,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword: async ({ user, url }) => {
				const platformId =
					(user as { platformId?: string | null }).platformId ?? getCurrentAuthPlatformId()
				await notifyPasswordResetEmail({
					user: {
						id: user.id,
						email: user.email,
						name: user.name?.trim() || "",
					},
					url: rewriteAuthUrlForPlatform(url, { platformId }),
				})
			},
		},
		...(googleOAuthCredentials && {
			socialProviders: {
				google: {
					prompt: "select_account",
					clientId: googleOAuthCredentials.clientId,
					clientSecret: googleOAuthCredentials.clientSecret,
				},
			},
		}),
		trustedOrigins: resolveTrustedOrigins(baseURL),
		/**
		 * BEN-6 — the two anonymous routes that send mail and create accounts.
		 *
		 * **Enabled explicitly rather than left to the default**, which is on in production
		 * and off everywhere else — so the limit that matters most would be absent from
		 * every environment it could be tested in.
		 *
		 * The custom rules are far tighter than the global allowance because these two are
		 * not ordinary reads: one sends an email to an arbitrary address, the other creates
		 * an account. Five sends a minute per IP is generous for a person typing their own
		 * address and useless as a spam relay.
		 *
		 * **This is per-IP, which is not the whole limit BEN-6 asks for.** Rate-limiting per
		 * *address* — so a pool of IPs cannot flood one inbox — needs state keyed by the
		 * address, which Better Auth's limiter does not carry. Recorded rather than
		 * silently treated as done.
		 */
		rateLimit: {
			enabled: true,
			customRules: {
				"/email-otp/send-verification-otp": { window: 60, max: 5 },
				"/sign-in/email-otp": { window: 60, max: 10 },
			},
		},
		/**
		 * OAuth/state failures (e.g. `state_mismatch`) redirect here instead of
		 * Better Auth's default HTML error page at `/api/v1/auth/error`.
		 */
		onAPIError: {
			errorURL: baseURL ? `${baseURL.replace(/\/$/, "")}/oauth/error` : "/oauth/error",
			onError: error => {
				const message = error instanceof Error ? error.message : String(error)
				// Auth API failures need an always-on server log (no app logger in this package).
				// eslint-disable-next-line no-console -- intentional operator-facing diagnostics
				console.error(`[better-auth] API error: ${message}`, error)
			},
		},
		session: {
			additionalFields: {
				platformId: platformIdAuthField,
			},
			/** Total session lifetime; extended on use after `updateAge`. */
			expiresIn: 60 * 60 * 24 * 7,
			/** Sliding refresh cadence (Better Auth session refresh — not a JWT refresh token). */
			updateAge: 60 * 60 * 24,
		},
		user: {
			additionalFields: {
				platformId: platformIdAuthField,
				globalProfileId: globalProfileIdAuthField,
			},
		},
		account: {
			additionalFields: {
				platformId: platformIdAuthField,
			},
		},
		advanced: {
			useSecureCookies,
			// IMPORTANT: our app calls non-auth API routes (e.g. /api/v1/email/*).
			// Ensure the Better Auth session cookie is sent for all /api/* routes.
			cookies: {
				session_token: {
					attributes: {
						path: "/",
					},
				},
			},
			...(authEnv.BETTER_AUTH_COOKIE_DOMAIN && {
				/**
				 * Only enable when web and API run on different subdomains of the same parent
				 * (e.g. app.example.com + api.example.com). On a single host (stg-qlegal…),
				 * omit BETTER_AUTH_COOKIE_DOMAIN — parent-domain + host-only cookies duplicate
				 * and Google OAuth fails with state_mismatch until site data is cleared.
				 */
				crossSubDomainCookies: {
					enabled: true,
					domain: authEnv.BETTER_AUTH_COOKIE_DOMAIN,
				},
			}),
		},
		plugins: [
			tenantAuthSchemaPlugin(),
			platformContextPlugin(baseURL),
			authCookieCleanupPlugin(),
			/**
			 * BEN-1 — bearer-token authentication for native clients.
			 *
			 * The mobile app cannot hold a browser session cookie, which made 400 of the 437
			 * published routes unreachable from a phone (risk `R-01`, carried since AUTH-1 as the
			 * largest blocker in the engagement).
			 *
			 * **This one registration is the whole fix.** Every authenticated route — HTTP and
			 * the Socket.IO `/events` gateway alike — resolves its session through a single call
			 * that already passes every request header to Better Auth:
			 *
			 *   getSession({ headers: fromNodeHeaders(req.headers) })
			 *
			 * The plugin converts `Authorization: Bearer <token>` into the session cookie that
			 * call already reads, so no controller, guard or contract changes. The token is
			 * returned to the client in the `set-auth-token` response header.
			 *
			 * `requireSignature: false` is a **deliberate, recorded decision**, not an inherited
			 * default. The token is already a bearer secret carried over TLS with certificate
			 * pinning on the client, it matches how the existing web session cookie is treated,
			 * and signing would add a verification step on every request without changing what an
			 * attacker holding the token can do. Revisit if tokens ever travel somewhere TLS does
			 * not reach. See `WN-072`.
			 *
			 * Cookie clients are unaffected: the plugin adds a way in, it does not replace one.
			 */
			bearer({ requireSignature: false }),
			/**
			 * BEN-6 — passwordless onboarding.
			 *
			 * **AUTH-1 specifies this flow and the server had no way to serve it.** "Email
			 * verification issues a session", and FR-AU-08 forbids a credential on the
			 * device — but the only account-creating route in the system was Better Auth's
			 * `sign-up/email`, which requires a password. Annex A never collects one, so
			 * onboarding stopped dead at screen 5 for every user (`WN-088`).
			 *
			 * This plugin is the supported way to serve it, and it replaces nothing:
			 * `sign-up/email` and password sign-in are untouched, so the web app and every
			 * existing account behave exactly as before. It adds
			 * `POST /email-otp/send-verification-otp` and `POST /sign-in/email-otp`, and the
			 * latter creates the user when the address is new — the account-creating route
			 * that did not exist.
			 *
			 * Four options are set deliberately rather than inherited:
			 *
			 * * `storeOTP: "hashed"` — the default is **`"plain"`**, which would put a live
			 *   credential in the database in clear text. The existing
			 *   `EmailVerificationService` peppers its own OTPs with `BETTER_AUTH_SECRET`
			 *   for exactly this reason; this is the same posture through the plugin's own
			 *   mechanism.
			 * * `allowedAttempts: 3` — matches the plugin default, stated so a change to
			 *   the default cannot silently widen a brute-force window on a 6-digit code.
			 * * `expiresIn: 300` — five minutes, the same TTL `OTP_TTL_MS` already uses, so
			 *   the two OTP paths do not disagree about how long a code lives.
			 * * `disableSignUp: false` — **the whole point.** With `true` this plugin signs
			 *   existing users in and leaves onboarding exactly as broken as it was.
			 *
			 * Sending is delegated, not performed: the backend owns the templates and the
			 * adapter, and reaching for either from this package would invert the
			 * dependency the lifecycle handlers exist to keep straight.
			 */
			emailOTP({
				otpLength: 6,
				expiresIn: 300,
				allowedAttempts: 3,
				storeOTP: "hashed",
				disableSignUp: false,
				sendVerificationOTP: async ({ email, otp, type }) => {
					await notifySignInOtpEmail({ email, otp, type })
				},
			}),
			emailSignUpHandoffPlugin(),
			openAPI({
				path: "/reference",
			}),
		],
	})
}

/**
 * Default Better Auth instance.
 * This is the shared instance used across all apps.
 *
 * Lazy initialization to ensure environment variables are loaded before creating the instance.
 */
const DEFAULT_AUTH_INSTANCE_KEY = "__default__"
let _auth: ReturnType<typeof betterAuth> | null = null
const authInstancesByOrigin = new Map<string, ReturnType<typeof betterAuth>>()

/**
 * Clear the cached auth instance. Call this when configuration changes.
 */
export function clearAuthCache(): void {
	_auth = null
	authInstancesByOrigin.clear()
}

export function getAuthForOrigin(origin?: string): ReturnType<typeof betterAuth> {
	const baseURL = resolveBetterAuthBaseURL(origin)
	const cacheKey = baseURL ?? DEFAULT_AUTH_INSTANCE_KEY
	const cached = authInstancesByOrigin.get(cacheKey)
	if (cached) return cached

	const auth = createAuth(baseURL ? { baseURL } : {})
	authInstancesByOrigin.set(cacheKey, auth)
	if (cacheKey === resolveBetterAuthBaseURL()) _auth = auth
	return auth
}

export function getAuth(): ReturnType<typeof betterAuth> {
	if (!_auth) {
		_auth = getAuthForOrigin(resolveBetterAuthBaseURL())
	}
	return _auth!
}

/**
 * Inferred Session type from Better Auth.
 * Export this so web app can use the correct types matching backend config.
 */
export type Session = ReturnType<typeof getAuth>["$Infer"]["Session"]
