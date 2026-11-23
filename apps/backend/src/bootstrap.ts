import { Logger, VersioningType, type INestApplication } from "@nestjs/common"
import { NestFactory } from "@nestjs/core"
import { IoAdapter } from "@nestjs/platform-socket.io"
import { execSync } from "node:child_process"
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { setAuthLifecycleHandlers } from "@repo/auth"
import { auditEvents } from "@repo/db/schema"

import { createEmailAdapter } from "@/services/email/email-adapter.provider"
import { AppModule } from "@/app.module"
import { brandForUser } from "@/common/brand/brand-account"
import { createBrandContextMiddleware } from "@/common/brand/brand.middleware"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { qsignRemoteLogLine } from "@/common/signing/engine-mode"
import { RedisIoAdapter } from "@/common/websocket/redis-io.adapter"
import { configureAppWithOptions, configureCors } from "@/config/app.config"
import { setupBetterAuth } from "@/config/auth.config"
import { env } from "@/config/env.config"
import { assertSafeTestEnvironment } from "@/config/safe-test-environment"
import { configureSecurityHeaders } from "@/config/security-headers.config"
import { setupSwagger } from "@/config/swagger.config"
import { EmailMfaService } from "@/modules/v1/email-mfa/email-mfa.service"
import { MessagesService } from "@/modules/v1/messages/messages.service"
import {
	dmsProvisioningConfigured,
	DmsUserProvisioningService,
} from "@/modules/v1/partner/dms-user-provisioning.service"
import { createPartnerDelegationMiddleware } from "@/modules/v1/partner/partner-delegation.middleware"

const logger = new Logger("Bootstrap")

function registerAuthLifecycleHandlers(app: INestApplication): void {
	const email = createEmailAdapter()
	const messages = app.get(MessagesService)
	const emailMfa = app.get(EmailMfaService)
	const dmsProvisioning = app.get(DmsUserProvisioningService)
	if (dmsProvisioningConfigured()) {
		logger.log(`DMS signup provisioning enabled: ${env.DMS_API_BASE_URL}`)
	} else {
		logger.warn("DMS signup provisioning disabled: configure DMS_API_BASE_URL and DMS_API_KEY")
	}
	const flushPendingGuestInviteQchat = async (userId: string, email: string) => {
		try {
			await messages.deliverPendingGuestInviteQchat(userId, email)
		} catch (error) {
			logger.error(
				`Pending guest-invite QChat delivery failed for ${email}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}
	setAuthLifecycleHandlers({
		onPasswordChanged: async ({ userId, revokedOtherSessions }) => {
			try {
				await db.insert(auditEvents).values({
					actorUserId: userId,
					subOrgId: null,
					eventType: "account_password_changed",
					targetTable: "users",
					targetId: userId,
					payload: { revokedOtherSessions },
				})
			} catch (error) {
				// T-008 review: logged, never rethrown (the password already changed). Only the error
				// class and SQL state are logged, not the message, which can echo query parameters.
				const code = (error as { code?: unknown } | null)?.code
				logger.error(
					`Password-change audit failed for user ${userId} (${error instanceof Error ? error.name : "unknown"}${typeof code === "string" ? ` ${code}` : ""})`
				)
			}
		},
		onUserCreated: async user => {
			await flushPendingGuestInviteQchat(user.id, user.email)
		},
		onEmailSignUp: async payload => {
			try {
				await dmsProvisioning.provisionOnSignUp(payload)
			} catch (error) {
				logger.error(
					`DMS provisioning failed for user ${payload.user.id}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
			await flushPendingGuestInviteQchat(payload.user.id, payload.user.email)
		},
		onGoogleSignUp: async payload => {
			try {
				await dmsProvisioning.provisionOnSignUp(payload)
			} catch {
				logger.error(`DMS Google provisioning failed for user ${payload.user.id}`)
			}
			await flushPendingGuestInviteQchat(payload.user.id, payload.user.email)
		},
		/**
		 * After MFA OTP success, or immediately on sign-in when MFA is off.
		 * DM insert is one-shot (content dedupe) and gates the welcome email so
		 * returning logins do not re-send.
		 */
		onAuthenticatedAccess: async user => {
			await flushPendingGuestInviteQchat(user.id, user.email)
			try {
				const claimed = await messages.postWelcomeSystemMessage(user.id)
				if (!claimed) return
				// The same brand the welcome message was written in (`SET-3`): the two arrive
				// within a second of each other, and one saying NotarioPH while the other says
				// Quanby Legal is how a white label reads as a mistake.
				const brand = await brandForUser(user.id)
				await email.sendTransactional(
					user.email,
					"welcome",
					{
						name: user.name,
						brandName: brand.name,
						brandShortName: brand.shortName,
						brandOperator: brand.operator,
						appUrl: brand.appUrl,
						logoPath: brand.emailLogoPath,
					},
					{ fromName: brand.emailFromName }
				)
			} catch (error) {
				logger.error(
					`Welcome delivery failed for ${user.email}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		},
		/**
		 * The sign-in's own code. Reported from staging: no email arrived until "Resend code"
		 * was pressed — the session was marked as needing MFA and nothing sent one, because
		 * only the OAuth callback asked for it. The request is implicit, so a live code is
		 * reused rather than a second one sent, and a failure here leaves the user on a
		 * screen whose Resend still works.
		 */
		onMfaChallengeRequired: async ({ sessionId, userId }) => {
			try {
				await emailMfa.requestOtp({ requestIp: null, sessionId, userId })
			} catch (error) {
				logger.error(
					`MFA code delivery failed for user ${userId}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		},
		// BEN-6: the passwordless sign-in code reuses the email verification template.
		onSignInOtpEmail: async ({ email: address, otp, type }) => {
			try {
				await email.sendTransactional(address, "email_verification_otp", {
					otp,
					expiresMinutes: "5",
					name: "",
				})
			} catch (error) {
				// The code itself must never reach a log.
				logger.error(
					`Sign-in OTP email failed for ${address} (type=${type}): ${error instanceof Error ? error.message : String(error)}`
				)
			}
		},
		onPasswordResetEmail: async ({ user, url }) => {
			try {
				await email.sendTransactional(user.email, "password_reset", {
					name: user.name,
					resetUrl: url,
				})
			} catch (error) {
				logger.error(
					`Password reset email failed for ${user.email}: ${error instanceof Error ? error.message : String(error)}`
				)
			}
		},
	})
}

/** Active app for same-process reloads and graceful shutdown (nest --watch). */
let activeApp: INestApplication | undefined
let shuttingDown = false

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function isAddressInUseError(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		(error as NodeJS.ErrnoException).code === "EADDRINUSE"
	)
}

function devPortLockPath(port: number): string {
	return join(tmpdir(), `qlegal-backend-${port}.pid`)
}

function isProcessAlive(pid: number): boolean {
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

function clearDevPortLock(port: number): void {
	if (env.NODE_ENV !== "development") return
	try {
		const lockPath = devPortLockPath(port)
		if (existsSync(lockPath) && readFileSync(lockPath, "utf8").trim() === String(process.pid)) {
			unlinkSync(lockPath)
		}
	} catch {
		// best-effort
	}
}

function writeDevPortLock(port: number): void {
	if (env.NODE_ENV !== "development") return
	writeFileSync(devPortLockPath(port), String(process.pid), "utf8")
}

/**
 * Fallback when no pid lock exists (e.g. server started before this fix). Dev only.
 */
async function killForeignListenersOnPort(port: number): Promise<void> {
	if (env.NODE_ENV !== "development") return

	const pids = new Set<number>()

	if (process.platform === "win32") {
		try {
			const output = execSync(`netstat -ano -p tcp | findstr :${port}`, { encoding: "utf8" })
			for (const line of output.split(/\r?\n/)) {
				if (!line.includes("LISTENING")) continue
				const pid = Number.parseInt(line.trim().split(/\s+/).at(-1) ?? "", 10)
				if (Number.isFinite(pid) && pid > 0 && pid !== process.pid) pids.add(pid)
			}
		} catch {
			// findstr exits 1 when no matches
		}
	} else {
		try {
			const output = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: "utf8" })
			for (const line of output.split(/\r?\n/)) {
				const pid = Number.parseInt(line.trim(), 10)
				if (Number.isFinite(pid) && pid > 0 && pid !== process.pid) pids.add(pid)
			}
		} catch {
			// no listeners
		}
	}

	for (const pid of pids) {
		logger.warn(`Stopping foreign listener pid ${pid} on port ${port}…`)
		try {
			process.kill(pid, "SIGTERM")
		} catch {
			// ignore
		}
		await sleep(250)
		if (isProcessAlive(pid)) {
			try {
				if (process.platform === "win32") {
					execSync(`taskkill /F /PID ${pid}`, { stdio: "ignore" })
				} else {
					process.kill(pid, "SIGKILL")
				}
			} catch {
				// ignore
			}
			await sleep(250)
		}
	}
}

async function releaseStaleDevListenerFromLock(port: number): Promise<void> {
	const lockPath = devPortLockPath(port)
	if (!existsSync(lockPath)) return

	const stalePid = Number.parseInt(readFileSync(lockPath, "utf8").trim(), 10)
	if (!Number.isFinite(stalePid) || stalePid === process.pid) {
		try {
			unlinkSync(lockPath)
		} catch {
			// ignore
		}
		return
	}

	// nest --watch already stops the previous worker. Wait for it — do not SIGKILL.
	// Force-killing the prior worker makes nest/pnpm exit with code 1 and Turbo marks
	// @repo/backend#dev as failed even when the new process is healthy.
	if (isProcessAlive(stalePid)) {
		logger.log(`Waiting for previous backend pid ${stalePid} to release port ${port}…`)
		for (let i = 0; i < 15; i++) {
			if (!isProcessAlive(stalePid)) break
			await sleep(200)
		}
	}

	try {
		unlinkSync(lockPath)
	} catch {
		// ignore
	}
}

/**
 * nest --watch often starts the next process before the previous one has released the port.
 * Prefer waiting; only force-clear foreign listeners after bind failures (see startApplication).
 */
async function releaseStaleDevListener(port: number): Promise<void> {
	if (env.NODE_ENV !== "development") return
	await releaseStaleDevListenerFromLock(port)
}

async function forceClearDevPort(port: number): Promise<void> {
	if (env.NODE_ENV !== "development") return
	await releaseStaleDevListenerFromLock(port)
	await killForeignListenersOnPort(port)
}

async function closeActiveApp(): Promise<void> {
	if (!activeApp) return
	const app = activeApp
	activeApp = undefined
	try {
		await app.close()
	} catch (error) {
		const msg = error instanceof Error ? error.message : String(error)
		logger.warn(`Error while closing Nest application: ${msg}`)
	}
}

function registerProcessShutdown(port: number): void {
	const shutdown = async (signal: string) => {
		if (shuttingDown) return
		shuttingDown = true
		logger.log(`${signal}: closing server…`)
		clearDevPortLock(port)
		await closeActiveApp()
		process.exit(0)
	}

	process.once("SIGTERM", () => void shutdown("SIGTERM"))
	process.once("SIGINT", () => void shutdown("SIGINT"))
	process.once("exit", () => clearDevPortLock(port))
}

/**
 * Configure URI-based API versioning (e.g., /api/v1/*, /api/v2/*)
 */
/** The request's brand (QLegal / NotarioPH), in scope for everything it leads to (`SET-3`). */
function setupBrandContext(app: INestApplication): void {
	const httpServer = app.getHttpAdapter().getInstance() as {
		use: (handler: ReturnType<typeof createBrandContextMiddleware>) => void
	}
	httpServer.use(createBrandContextMiddleware())
}

/** Partner key + user token → injected session cookie; must run before Nest session middleware. */
function setupPartnerDelegation(app: INestApplication): void {
	const httpServer = app.getHttpAdapter().getInstance() as {
		use: (handler: ReturnType<typeof createPartnerDelegationMiddleware>) => void
	}
	httpServer.use(createPartnerDelegationMiddleware(app.get(SlidingWindowRateLimitService)))
}

function setupVersioning(app: INestApplication): void {
	app.setGlobalPrefix("api")
	app.enableVersioning({ type: VersioningType.URI })
	logger.log("URI-based API versioning enabled")
}

/**
 * Create and configure the NestJS application
 */
async function createApplication(): Promise<INestApplication> {
	logger.log("Creating NestJS application...")
	const app = await NestFactory.create(AppModule, { bodyParser: false })
	app.enableShutdownHooks()

	if (env.REDIS_URL?.trim()) {
		const redisAdapter = new RedisIoAdapter(app, env.REDIS_URL, logger)
		await redisAdapter.connectToRedis()
		app.useWebSocketAdapter(redisAdapter)
		logger.log("Using Redis-backed Socket.IO adapter")
	} else {
		app.useWebSocketAdapter(new IoAdapter(app))
		logger.log("Using process-local Socket.IO adapter (set REDIS_URL for multi-instance)")
	}

	configureCors(app)
	configureSecurityHeaders(app)

	// **Before Better Auth**, because the welcome message and the welcome email are raised
	// from a Better Auth session hook: a brand resolved after it would arrive too late for
	// the one surface where getting it wrong is permanent (`SET-3`).
	setupBrandContext(app)

	// IMPORTANT: Better Auth must be registered BEFORE express.json() body parser.
	// Better Auth's toNodeHandler reads the raw request stream for body parsing.
	// If express.json() runs first, it consumes the stream and Better Auth sees
	// an empty body → sign-in/sign-up return null.
	setupBetterAuth(app)
	setupPartnerDelegation(app)
	configureAppWithOptions(app, { skipCors: true })
	setupVersioning(app)
	await setupSwagger(app)

	// Trust exactly one upstream hop: the edge. Backend has no public port (EDG-1), so
	// the edge is always the immediate peer — `true` would trust every hop a client
	// could forge into X-Forwarded-For. See getClientIp (common/http/client-ip.ts).
	const expressApp = app.getHttpAdapter().getInstance() as {
		set?: (key: string, value: unknown) => void
	}
	expressApp.set?.("trust proxy", 1)

	return app
}

/**
 * Start the application listener
 */
async function startApplication(app: INestApplication, port: number): Promise<void> {
	const maxAttempts = env.NODE_ENV === "development" ? 8 : 1

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			await app.listen(port)
			logger.log(`Application is running on: http://localhost:${port}`)
			logger.log(`Environment: ${env.NODE_ENV}`)
			return
		} catch (error) {
			if (!isAddressInUseError(error) || attempt >= maxAttempts) throw error

			await forceClearDevPort(port)

			const delayMs = Math.min(250 * attempt, 1500)
			logger.warn(
				`Port ${port} busy (watch reload); retrying in ${delayMs}ms (${attempt}/${maxAttempts})…`
			)
			await sleep(delayMs)
		}
	}
}

/**
 * Bootstrap the application
 */
export async function bootstrap(): Promise<void> {
	const port = env.PORT

	try {
		const qsignRemoteLine = qsignRemoteLogLine()
		if (qsignRemoteLine) logger.log(qsignRemoteLine)

		if (env.LOAD_TEST_MODE === "true") {
			assertSafeTestEnvironment(env)
			logger.warn("Disposable load-test safeguards are active; external providers are disabled")
		}

		await releaseStaleDevListener(port)
		await closeActiveApp()

		activeApp = await createApplication()
		registerAuthLifecycleHandlers(activeApp)
		registerProcessShutdown(port)

		await startApplication(activeApp, port)
		writeDevPortLock(port)
	} catch (error) {
		clearDevPortLock(port)
		await closeActiveApp()
		logger.error("Failed to bootstrap application", error)
		process.exit(1)
	}
}
