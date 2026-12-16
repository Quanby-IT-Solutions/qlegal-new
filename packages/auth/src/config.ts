import { createEnv } from "@t3-oss/env-core"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware, getOAuthState } from "better-auth/api"
import { emailOTP, openAPI } from "better-auth/plugins"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { createDBClient } from "@repo/db/client"
import { accounts, sessions, users, verifications } from "@repo/db/schema"

import {
	appleTrustedOrigins,
	buildAppleProviderConfig,
	resolveAppleOAuthCredentials,
} from "./apple-oauth.js"
import { BETTER_AUTH_SECRET_HINT, isWeakBetterAuthSecret } from "./auth-secret.js"
import { claimPendingSecretaryInvite } from "./claim-pending-secretary-invite.js"
import { claimPendingSubOrgAdminInvite } from "./claim-pending-sub-org-admin.js"
import {
	GoogleSignUpTracker,
	isGoogleSignUpRequest,
	type AuthGoogleSignUpPayload,
} from "./google-signup.js"
import {
	getEmailMfaDefaultEnabled,
	invalidateEmailMfaPreferenceCache,
	isEmailMfaRequiredForUser,
} from "./mfa-requirement.js"
import { mobileBearerPlugin } from "./mobile-bearer.js"
import {
	getPasswordPolicyError,
	PASSWORD_MAX_LENGTH,
	PASSWORD_MIN_LENGTH,
} from "./password-policy.js"
import { signupChannelFromOAuthState, signupChannelFromRequest } from "./signup-channel.js"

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
		 * origin). In dev, default `http://localhost:3001` (Next.js; `/api` proxies to Nest).
		 * If this points at a different host/port than the browser, Google’s callback
		 * will not receive OAuth state cookies → `please_restart_the_process`.
		 */
		BETTER_AUTH_URL: z.string().url().optional(),

		// OAuth Providers (Google)
		GOOGLE_CLIENT_ID: z.string().optional(),
		GOOGLE_CLIENT_SECRET: z.string().optional(),

		// OAuth Providers (Apple) — both required to enable; see ./apple-oauth.ts
		APPLE_CLIENT_ID: z.string().optional(),
		APPLE_CLIENT_SECRET: z.string().optional(),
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

const DEV_DEFAULT_PUBLIC_ORIGIN = "http://localhost:3001"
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

function resolveGoogleOAuthCredentials(): { clientId: string; clientSecret: string } | null {
	const clientId = authEnv.GOOGLE_CLIENT_ID?.trim()
	const clientSecret = authEnv.GOOGLE_CLIENT_SECRET?.trim()

	if (!clientId || !clientSecret) return null
	if (isPlaceholderValue(clientId) || isPlaceholderValue(clientSecret)) return null
	if (!clientId.endsWith(".apps.googleusercontent.com")) return null

	return { clientId, clientSecret }
}

/**
 * Better Auth's OAuth state for the current request (set when the provider callback parses
 * `state`), or null outside a request or when there is none. Never throws into account creation.
 */
async function readOAuthState(): Promise<unknown> {
	try {
		return await getOAuthState()
	} catch {
		return null
	}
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
 * A one-time code for the passwordless sign-in flow used by the mobile app (BEN-6).
 * `type` is Better Auth's own discriminator.
 */
export type AuthSignInOtpEmailPayload = {
	email: string
	otp: string
	type: "sign-in" | "email-verification" | "forget-password" | "change-email"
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
	 * owns the templates and the sending adapter.
	 */
	onSignInOtpEmail?: (payload: AuthSignInOtpEmailPayload) => void | Promise<void>
	/**
	 * Fired after a successful email/password sign-up with the password the user typed
	 * (in memory only — never persist or log it). Not fired for Google sign-ups.
	 */
	onEmailSignUp?: (payload: AuthEmailSignUpPayload) => void | Promise<void>
	/**
	 * Fired when a new session needs an MFA code before it can be used.
	 *
	 * **The code has to be sent by whoever creates the challenge.** Marking the session
	 * `mfaRequiredAt` is not a delivery: the OAuth callback asks for a code itself, and the
	 * password sign-in had nobody to ask for it — reported from a sign-in where no email
	 * arrived until "Resend code" was pressed, a minute into a cooldown that had nothing to
	 * count down from. Sent from here so every entry point behaves the same, including
	 * native clients, which have no callback screen to put the request in.
	 *
	 * Idempotent on the server: an implicit request reuses a live code rather than sending
	 * a second one.
	 */
	onMfaChallengeRequired?: (payload: { userId: string; sessionId: string }) => void | Promise<void>
	/** Google authentication, using the current OAuth request's ID token. Backend skips completed provisioning. */
	onGoogleSignUp?: (payload: AuthGoogleSignUpPayload) => void | Promise<void>
	/**
	 * Fired after a successful `/change-password` (T-008 §4A.3: `account_password_changed` audit).
	 * Awaited so the audit row exists when the response returns; the handler must not throw.
	 */
	onPasswordChanged?: (payload: {
		userId: string
		revokedOtherSessions: boolean
	}) => void | Promise<void>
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
 * Notify that a session is waiting on an MFA code, so one can be sent.
 *
 * Never awaited by the hook and never allowed to throw: a code that fails to send leaves
 * the user on a screen with a working "Resend", while a sign-in that fails because of it
 * leaves them with nothing.
 */
export async function notifyMfaChallengeRequired(userId: string, sessionId: string): Promise<void> {
	const handler = authLifecycleHandlers.onMfaChallengeRequired
	if (!handler) return
	try {
		await handler({ userId, sessionId })
	} catch {
		// Handlers must never break auth.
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
 * Deliver the passwordless sign-in code via the backend handler.
 * Safe no-op when bootstrap has not registered a handler yet.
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

const PASSWORD_POLICY_FIELD_BY_PATH: Record<string, "password" | "newPassword"> = {
	"/sign-up/email": "password",
	"/reset-password": "newPassword",
	"/change-password": "newPassword",
}

function passwordPolicyPlugin() {
	return {
		id: "password-policy",
		hooks: {
			before: [
				{
					matcher(context: { path?: string }) {
						return Boolean(context.path && context.path in PASSWORD_POLICY_FIELD_BY_PATH)
					},
					handler: createAuthMiddleware(async ctx => {
						const field = PASSWORD_POLICY_FIELD_BY_PATH[ctx.path]
						if (!field) return
						const password = (ctx.body as Record<string, unknown> | undefined)?.[field]
						if (typeof password !== "string") return
						const message = getPasswordPolicyError(password)
						if (message) throw new APIError("BAD_REQUEST", { message })
					}),
				},
			],
		},
	}
}

function passwordChangedAuditPlugin() {
	return {
		id: "password-changed-audit",
		hooks: {
			after: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/change-password"
					},
					handler: createAuthMiddleware(async ctx => {
						const handler = authLifecycleHandlers.onPasswordChanged
						if (!handler) return
						if (ctx.context.returned instanceof APIError) return
						const userId = ctx.context.session?.user.id ?? ctx.context.newSession?.user.id
						if (!userId) return
						const body = ctx.body as { revokeOtherSessions?: unknown } | undefined
						try {
							await handler({ userId, revokedOtherSessions: body?.revokeOtherSessions === true })
						} catch (error) {
							// The password already changed; an audit failure must not turn it into an error.
							// Logged without the message or payload (no secrets), T-008 review.
							console.error(
								`[auth] password-change audit handler failed for user ${userId} (${error instanceof Error ? error.name : "unknown"})`
							)
						}
					}),
				},
			],
		},
	}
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

function resolveBetterAuthBaseURL(): string | undefined {
	if (authEnv.BETTER_AUTH_URL) return authEnv.BETTER_AUTH_URL
	// Nest often runs without NODE_ENV in .env; treat unset as non-production so OAuth
	// redirect_uri targets Next (:3001), not the proxied Nest listener (:3000).
	const nodeEnv = process.env.NODE_ENV ?? "development"
	if (nodeEnv !== "production") return DEV_DEFAULT_PUBLIC_ORIGIN
	return undefined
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
export function createAuth(): ReturnType<typeof betterAuth> {
	const db = createDBClient()

	const googleOAuthCredentials = resolveGoogleOAuthCredentials()
	const appleOAuthCredentials = resolveAppleOAuthCredentials(authEnv)
	const googleSignUps = new GoogleSignUpTracker()
	assertProductionOAuthConfig({
		nodeEnv: process.env.NODE_ENV,
		betterAuthUrl: authEnv.BETTER_AUTH_URL,
	})

	const baseURL = resolveBetterAuthBaseURL()
	const useSecureCookies = resolveUseSecureCookies({
		nodeEnv: process.env.NODE_ENV,
		baseURL,
	})

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "pg",
			schema: {
				users,
				sessions,
				accounts,
				verifications,
			},
			usePlural: true,
		}),
		...(baseURL ? { baseURL } : {}),
		basePath: AUTH_BASE_PATH,
		secret: authEnv.BETTER_AUTH_SECRET,
		databaseHooks: {
			user: {
				create: {
					before: async user => ({
						data: {
							...user,
							emailVerified: true,
							// Super-admin controlled default; users can still change it in Settings → Security.
							emailMfaEnabled: await getEmailMfaDefaultEnabled(),
						},
					}),
					after: async (user, context) => {
						// Partner page sign-ups (JuanNotario, PRC): recorded here, from the creating request only, so
						// the tag cannot be added by anything the user sends later.
						const signupChannel =
							signupChannelFromRequest(context) ??
							signupChannelFromOAuthState(context, await readOAuthState())
						// Re-apply the default in case a database's column default disagrees with the flag.
						await db
							.update(users)
							.set({
								emailVerified: true,
								emailMfaEnabled: await getEmailMfaDefaultEnabled(),
								...(signupChannel ? { signupChannel } : {}),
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
							if (claimedAdmin) invalidateEmailMfaPreferenceCache(user.id)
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
				update: {
					before: async (account, context) => {
						if (
							context &&
							isGoogleSignUpRequest(context.path, context.params?.id) &&
							account.idToken
						) {
							googleSignUps.markFreshToken(context.context, account.idToken)
						}
						return { data: account }
					},
				},
				create: {
					after: async (account, context) => {
						if (context && isGoogleSignUpRequest(context.path, context.params?.id))
							googleSignUps.markAccount(context.context, account)
					},
				},
			},
			session: {
				create: {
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
								if (claimedAdmin) invalidateEmailMfaPreferenceCache(session.userId)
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
							// The code itself, for whichever door this sign-in came through. Marking
							// the session is not delivery, and only the OAuth callback asked.
							void notifyMfaChallengeRequired(session.userId, session.id)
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
			minPasswordLength: PASSWORD_MIN_LENGTH,
			maxPasswordLength: PASSWORD_MAX_LENGTH,
			resetPasswordTokenExpiresIn: 60 * 60,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword: async ({ user, url }) => {
				await notifyPasswordResetEmail({
					user: {
						id: user.id,
						email: user.email,
						name: user.name?.trim() || "",
					},
					url,
				})
			},
		},
		...((googleOAuthCredentials || appleOAuthCredentials) && {
			socialProviders: {
				...(googleOAuthCredentials && {
					google: {
						prompt: "select_account",
						clientId: googleOAuthCredentials.clientId,
						clientSecret: googleOAuthCredentials.clientSecret,
					},
				}),
				...(appleOAuthCredentials && {
					apple: buildAppleProviderConfig(appleOAuthCredentials),
				}),
			},
		}),
		trustedOrigins: [
			...(authEnv.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? []),
			...appleTrustedOrigins(appleOAuthCredentials),
		],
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
			/** Total session lifetime; extended on use after `updateAge`. */
			expiresIn: 60 * 60 * 24 * 7,
			/** Sliding refresh cadence (Better Auth session refresh — not a JWT refresh token). */
			updateAge: 60 * 60 * 24,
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
			authCookieCleanupPlugin(),
			passwordPolicyPlugin(),
			passwordChangedAuditPlugin(),
			emailSignUpHandoffPlugin(),
			{
				id: "google-sign-up-provisioning",
				hooks: {
					after: [
						{
							matcher: (ctx: { path?: string; params?: { id?: string } }) =>
								isGoogleSignUpRequest(ctx.path, ctx.params?.id),
							handler: createAuthMiddleware(async ctx => {
								const payload = googleSignUps.take(
									ctx.context,
									ctx.context.newSession?.user.id,
									ctx.context.newSession?.user
								)
								const handler = authLifecycleHandlers.onGoogleSignUp
								if (payload && handler) {
									void Promise.resolve()
										.then(() => handler(payload))
										.catch(() => undefined)
								}
							}),
						},
					],
				},
			},
			/**
			 * Bearer-token authentication for the native mobile app, which cannot hold a
			 * browser session cookie. The plugin turns `Authorization: Bearer <token>` into the
			 * session cookie every `getSession` call already reads. Cookie clients are
			 * unaffected: it adds a way in and replaces none. MFA and every other session
			 * check still apply, because the resolved session is the same row.
			 *
			 * D1: `requireSignature: true` — a raw `session.token` from the database cannot
			 * authenticate; only the HMAC-signed form is accepted.
			 * D2: `set-auth-token` is emitted only when the request sends `X-Qlegal-Client:
			 * mobile` and has no `Origin` and no `Sec-Fetch-*` (native Dio). A browser that
			 * spoofs the header carries `Origin` (CORS, non-GET) or `Sec-Fetch-*` (every
			 * request, including a same-origin GET), so the token is stripped. The CORS
			 * expose entry is removed on every path. See `mobile-bearer.ts`.
			 * D3: a cookie for one user and a bearer for another is rejected with 401, before
			 * the stock hook can overwrite the request cookie and silently switch identity.
			 */
			mobileBearerPlugin(),
			/**
			 * BEN-6: passwordless sign-in and onboarding for the mobile app. Adds
			 * `POST /email-otp/send-verification-otp` and `POST /sign-in/email-otp`; password
			 * sign-in and `sign-up/email` are untouched. `storeOTP: "hashed"` because the
			 * plugin default is plain text.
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
			openAPI({
				path: "/reference",
			}),
		],
	}) as unknown as ReturnType<typeof betterAuth>
}

/**
 * Default Better Auth instance.
 * This is the shared instance used across all apps.
 *
 * Lazy initialization to ensure environment variables are loaded before creating the instance.
 */
let _auth: ReturnType<typeof betterAuth> | null = null

/**
 * Clear the cached auth instance. Call this when configuration changes.
 */
export function clearAuthCache(): void {
	_auth = null
}

export function getAuth(): ReturnType<typeof betterAuth> {
	if (!_auth) {
		_auth = createAuth()
	}
	return _auth!
}

/**
 * Inferred Session type from Better Auth.
 * Export this so web app can use the correct types matching backend config.
 */
export type Session = ReturnType<typeof getAuth>["$Infer"]["Session"]
