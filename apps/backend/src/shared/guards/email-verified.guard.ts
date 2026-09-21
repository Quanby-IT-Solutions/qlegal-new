import {
	ForbiddenException,
	Injectable,
	Logger,
	UnauthorizedException,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { isEmailMfaRequiredForUser } from "@repo/auth/mfa-requirement"
import { auditEvents, sessions, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Metadata keys set by `@thallesp/nestjs-better-auth` `@AllowAnonymous()` / `@OptionalAuth()`. */
const BETTER_AUTH_PUBLIC_KEY = "PUBLIC"
const BETTER_AUTH_OPTIONAL_KEY = "OPTIONAL"

function isAllowedPath(pathname: string): boolean {
	// Only applies to versioned API routes; auth routes are excluded by SessionContextMiddleware.
	if (!pathname.startsWith("/api/")) return true

	// Better Auth is handled before Nest, but keep its routes explicitly outside this global guard.
	if (/^\/api\/(?:v\d+\/)?auth(?:\/|$)/.test(pathname)) return true

	// Liveness/readiness probes are unauthenticated (ALB, compose, CI, web proxy).
	if (/^\/api\/(?:v\d+\/)?health(?:\/|$)/.test(pathname)) return true

	// Allow verification endpoints.
	if (/^\/api\/v\d+\/email\/verification\//.test(pathname)) return true
	// Allow real MFA OTP routes only (ATH-2: no admin-session / other MFA bypass paths).
	if (/^\/api\/v\d+\/email\/mfa\/(status|request|verify|preference)\b/.test(pathname)) return true

	// Allow profile/me so the frontend can decide redirects.
	if (/^\/api\/v\d+\/profile\/me\b/.test(pathname)) return true

	// Dev utilities (controller enforces NODE_ENV !== production).
	if (/^\/api\/v\d+\/dev\b/.test(pathname)) return true

	return false
}

@Injectable()
export class EmailVerifiedGuard implements CanActivate {
	private readonly logger = new Logger(EmailVerifiedGuard.name)

	constructor(private readonly reflector: Reflector) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		const pathname = (req.originalUrl ?? req.url ?? "").split("?", 1)[0] ?? ""

		if (isAllowedPath(pathname)) return true
		if (this.isPublicRoute(context)) return true

		const isOptional = this.isOptionalRoute(context)

		const userId = req.qlegalSessionContext?.userId
		if (!userId) {
			if (isOptional) return true
			await this.auditMissingSessionContext(req, pathname)
			throw new UnauthorizedException("Authentication required")
		}

		// Enforce MFA (per-session) when this user has MFA enabled.
		const sessionId = req.qlegalSessionContext?.sessionId
		if (sessionId && (await isEmailMfaRequiredForUser(userId))) {
			const [srow] = await db
				.select({
					mfaRequiredAt: sessions.mfaRequiredAt,
					mfaVerifiedAt: sessions.mfaVerifiedAt,
				})
				.from(sessions)
				.where(eq(sessions.id, sessionId))
				.limit(1)
			if (srow?.mfaRequiredAt && !srow.mfaVerifiedAt) {
				// A machine-readable reason alongside the prose. The exception filter lifts
				// `error.code` into `details.code` and keeps that key in production, so a client
				// can branch on it without matching an English sentence (WN-038).
				throw new ForbiddenException({ message: "MFA required", error: { code: "MFA_REQUIRED" } })
			}
		}

		const [row] = await db
			.select({ emailVerified: users.emailVerified })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		if (!row) return true
		if (row.emailVerified === true) return true

		throw new ForbiddenException("Email verification required")
	}

	private isPublicRoute(context: ExecutionContext): boolean {
		return this.readBetterAuthFlag(context, BETTER_AUTH_PUBLIC_KEY)
	}

	private isOptionalRoute(context: ExecutionContext): boolean {
		return this.readBetterAuthFlag(context, BETTER_AUTH_OPTIONAL_KEY)
	}

	private readBetterAuthFlag(context: ExecutionContext, key: string): boolean {
		return (
			this.reflector.getAllAndOverride<boolean>(key, [context.getHandler(), context.getClass()]) ===
			true
		)
	}

	private async auditMissingSessionContext(req: Request, pathname: string): Promise<void> {
		const method = req.method ?? "UNKNOWN"
		this.logger.warn(`Session context missing; request denied method=${method} path=${pathname}`)
		try {
			await db.insert(auditEvents).values({
				actorUserId: null,
				subOrgId: null,
				eventType: "authentication_session_context_missing",
				targetTable: null,
				targetId: null,
				payload: {
					reason: "missing_session_context",
					method,
					path: pathname,
				},
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.logger.warn(`Failed to audit missing session context denial: ${message.slice(0, 200)}`)
		}
	}
}
