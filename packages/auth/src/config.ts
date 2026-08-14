import { createEnv } from "@t3-oss/env-core"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { createAuthMiddleware } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import { openAPI } from "better-auth/plugins"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { createDBClient } from "@repo/db/client"
import { accounts, sessions, users, verifications } from "@repo/db/schema"

import { BETTER_AUTH_SECRET_HINT, isWeakBetterAuthSecret } from "./auth-secret.js"
import { isEmailMfaRequiredForUser } from "./mfa-requirement.js"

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

export type AuthUserCreatedPayload = {
	id: string
	email: string
	name: string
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
	 * Better Auth signup/sign-in requested a verification email. Send the existing
	 * CSPRNG hashed OTP (do not mark the account verified here).
	 */
	onEmailVerificationRequested?: (user: AuthUserCreatedPayload) => void | Promise<void>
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

export async function notifyEmailVerificationRequested(
	user: AuthUserCreatedPayload
): Promise<void> {
	const handler = authLifecycleHandlers.onEmailVerificationRequested
	if (!handler) return
	try {
		await handler(user)
	} catch {
		// Handlers must never break auth; backend logs its own failures.
	}
}

/**
 * Create-hook defaults (ATH-6). Never force `emailVerified` — Better Auth sets
 * false for email signup; Google may pass true from the provider.
 */
export function applyUserCreateDefaults<T extends Record<string, unknown>>(
	user: T
): T & {
	emailMfaEnabled: false
} {
	return {
		...user,
		emailMfaEnabled: false,
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null
}

/**
 * `requireEmailVerification: true` skips the signup session cookie. Issue one
 * anyway so `/verify-email` OTP (session-scoped) can run; EmailVerifiedGuard
 * still blocks the rest of the API until the OTP is consumed.
 */
function unverifiedSignupSessionPlugin() {
	return {
		id: "ath-6-unverified-signup-session",
		hooks: {
			after: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-up/email"
					},
					handler: createAuthMiddleware(async ctx => {
						const returned = ctx.context.returned
						if (!isRecord(returned)) return
						if (typeof returned.token === "string" && returned.token.length > 0) return

						const user = returned.user
						if (!isRecord(user) || typeof user.id !== "string") return
						if (user.emailVerified === true) return

						const session = await ctx.context.internalAdapter.createSession(user.id)
						if (!session) return

						await setSessionCookie(ctx, {
							session,
							user: user as Parameters<typeof setSessionCookie>[1]["user"],
						})
						ctx.context.returned = {
							...returned,
							token: session.token,
						}
					}),
				},
			],
		},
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

export function resolveAuthCookieCleanupTargets({
	authCookieNames,
	origins,
	cookieDomain,
}: ResolveOAuthCookieCleanupTargetsInput): OAuthCookieCleanupTarget[] {
	const domains = new Set<string | undefined>([undefined])

	if (cookieDomain?.trim()) {
		domains.add(cookieDomain.trim())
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
		for (const variantName of authCookieNameVariants(name)) {
			for (const domain of domains) {
				for (const path of AUTH_COOKIE_PATHS) {
					targets.push({ name: variantName, domain, path })
				}
			}
		}
	}

	return targets
}

function clearAuthCookies(ctx: {
	context: {
		createAuthCookie: (key: string) => { name: string; attributes: Record<string, unknown> }
	}
	setCookie: (name: string, value: string, attributes: Record<string, unknown>) => void
}) {
	const cookieConfigs = AUTH_COOKIE_KEYS.map(cookieKey => ctx.context.createAuthCookie(cookieKey))
	const cookieAttributesByName = new Map(
		cookieConfigs.flatMap(cookieConfig =>
			authCookieNameVariants(cookieConfig.name).map(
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
}

/**
 * Clears auth cookies on sign-out and before a new social sign-in starts.
 * Stale HttpOnly session/state cookies are a common cause of callback failures
 * that surface as `state_mismatch`, `please_restart_the_process`, a null
 * session after callback, or opaque `internal_server_error`.
 */
function authCookieCleanupPlugin() {
	return {
		id: "auth-cookie-cleanup",
		hooks: {
			before: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-in/social"
					},
					handler: createAuthMiddleware(async ctx => {
						clearAuthCookies(ctx)
					}),
				},
			],
			after: [
				{
					matcher(context: { path?: string }) {
						return context.path === "/sign-out"
					},
					handler: createAuthMiddleware(async ctx => {
						clearAuthCookies(ctx)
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
						data: applyUserCreateDefaults(user),
					}),
					after: async user => {
						// Enforce MFA off at create time even if the DB column default is still true.
						await db
							.update(users)
							.set({
								emailMfaEnabled: false,
								updatedAt: new Date(),
							})
							.where(eq(users.id, user.id))
					},
				},
			},
			session: {
				create: {
					after: async (session, context) => {
						// Only sign-in / sign-up / OAuth callback sessions.
						if (!isMfaRequiredAuthPath(context?.path)) return

						if (await isEmailMfaRequiredForUser(session.userId)) {
							const now = new Date()
							await db
								.update(sessions)
								.set({ mfaRequiredAt: now, mfaVerifiedAt: null, updatedAt: now })
								.where(eq(sessions.id, session.id))
							// Welcome waits until MFA OTP succeeds (see EmailMfaService.verifyOtp).
							return
						}

						const [createdUser] = await db
							.select({ emailVerified: users.emailVerified })
							.from(users)
							.where(eq(users.id, session.userId))
							.limit(1)
						if (!createdUser?.emailVerified) {
							// Welcome waits until email OTP succeeds (see EmailVerificationService.verifyOtp).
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
			requireEmailVerification: true,
		},
		emailVerification: {
			sendOnSignUp: true,
			sendOnSignIn: true,
			sendVerificationEmail: async ({ user }) => {
				await notifyEmailVerificationRequested({
					id: user.id,
					email: user.email,
					name: user.name?.trim() || "",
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
		trustedOrigins: authEnv.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? [],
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
				 * omit BETTER_AUTH_COOKIE_DOMAIN to avoid duplicate/stale cookies on .quanbyai.com.
				 */
				crossSubDomainCookies: {
					enabled: true,
					domain: authEnv.BETTER_AUTH_COOKIE_DOMAIN,
				},
			}),
		},
		plugins: [
			authCookieCleanupPlugin(),
			unverifiedSignupSessionPlugin(),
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
