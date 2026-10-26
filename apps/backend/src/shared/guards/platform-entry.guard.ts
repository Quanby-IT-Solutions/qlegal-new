import {
	ForbiddenException,
	Injectable,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Metadata keys set by `@thallesp/nestjs-better-auth` `@AllowAnonymous()` / `@OptionalAuth()`. */
const BETTER_AUTH_PUBLIC_KEY = "PUBLIC"
const BETTER_AUTH_OPTIONAL_KEY = "OPTIONAL"

/**
 * Roles the `(site)` terms modal governs. Platform operators (admin, secretary,
 * warehouse, …) sign in through route groups that have no acceptance UI, so
 * gating them here would lock them out with no way to accept.
 */
const GATED_ROLES = new Set(["enp", "client", "none"])

/**
 * Paths that must stay reachable with terms unaccepted — everything the
 * platform entry modal itself needs: read the session, run identity
 * verification, accept, or sign out.
 */
function isPlatformEntryExemptPath(method: string, pathname: string): boolean {
	// Non-API (assets, etc.) — never gated here.
	if (!pathname.startsWith("/api/")) return true

	// Better Auth routes — the modal's "Cancel & Sign out" must work.
	if (/^\/api\/(?:v\d+\/)?auth(?:\/|$)/.test(pathname)) return true

	// Liveness/readiness probes are unauthenticated.
	if (/^\/api\/(?:v\d+\/)?health(?:\/|$)/.test(pathname)) return true

	// Email verification + MFA run before platform entry.
	if (/^\/api\/v\d+\/email\/(?:verification|mfa)\//.test(pathname)) return true

	// Kill-switch status, read by clients on every boot.
	if (/^\/api\/v\d+\/maintenance\/status\b/.test(pathname)) return true

	// Session reads that decide which gate to show. Other `PUT /profile/me`
	// writes stay gated; a pending KYC name confirmation is allowed below.
	if (method === "GET" && /^\/api\/v\d+\/profile\/(?:me|bootstrap)$/.test(pathname)) return true

	// Identity status reads surfaced inside the modal.
	if (method === "GET" && /^\/api\/v\d+\/profile\/identity-/.test(pathname)) return true

	// Acceptance itself, plus the role/profile bootstrap the modal depends on.
	if (
		method === "POST" &&
		/^\/api\/v\d+\/profile\/me\/(?:accept-terms|ensure-client|bootstrap-role)$/.test(pathname)
	) {
		return true
	}

	// Onboarding + HyperVerge KYC, driven from the modal's final step.
	if (/^\/api\/v\d+\/onboarding(?:\/|$)/.test(pathname)) return true

	return false
}

/** The name dialog is shown on the terms screen and cannot be dismissed. */
function isKycNameConfirmationWrite(method: string, pathname: string): boolean {
	return method === "PUT" && /^\/api\/v\d+\/profile\/me$/.test(pathname)
}

/**
 * Enforces Terms & Conditions / Data Privacy Act acceptance server-side.
 *
 * The web app blocks the UI with `TermsAcceptanceModal`, but a client-side gate
 * is not a boundary: before this guard existed, a signed-in user who had never
 * accepted could call any API directly. Acceptance is a legal prerequisite for
 * processing their data (RA 10173), so it is checked here on every protected
 * request rather than per controller.
 *
 * Identity/KYC is intentionally NOT enforced here — ENP onboarding can
 * legitimately defer it (`/onboarding/enp/kyc/skip`). KYC stays a per-action
 * gate (booking, joining a session, applying as ENP).
 */
@Injectable()
export class PlatformEntryGuard implements CanActivate {
	constructor(private readonly reflector: Reflector) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		const pathname = (req.originalUrl ?? req.url ?? "").split("?", 1)[0] ?? ""
		const method = req.method ?? "GET"

		if (isPlatformEntryExemptPath(method, pathname)) return true
		if (this.isPublicRoute(context) || this.isOptionalRoute(context)) return true

		const userId = req.qlegalSessionContext?.userId
		// Authentication is enforced by QlegalSessionGuard / EmailVerifiedGuard.
		if (!userId) return true

		const role = req.qlegalSessionContext?.role
		if (role && !GATED_ROLES.has(role)) return true

		const [row] = await db
			.select({
				termsAcceptedAt: users.termsAcceptedAt,
				kycNameReviewRequired: users.kycNameReviewRequired,
			})
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		// Unknown user: leave the decision to the auth guards rather than 403 here.
		if (!row) return true
		if (row.termsAcceptedAt) return true
		// Confirming the name read from the ID happens before the terms can be accepted.
		if (row.kycNameReviewRequired && isKycNameConfirmationWrite(method, pathname)) return true

		throw new ForbiddenException("Terms acceptance required")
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
}
