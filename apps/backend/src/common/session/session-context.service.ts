import { Injectable } from "@nestjs/common"
import * as Sentry from "@sentry/nestjs"
import { fromNodeHeaders } from "better-auth/node"
import { and, eq, isNull, or, sql } from "drizzle-orm"
import type { Request } from "express"

import { claimPendingSubOrgAdminInvite, getAuth } from "@repo/auth"
import {
	clientProfiles,
	enpProfiles,
	secretarySubOrgMemberships,
	subOrgs,
	users,
} from "@repo/db/schema"

import { qlegalRoleFromProfiles } from "@/modules/v1/auth-profile/lib/effective-app-role"

import { db } from "../database/database.client"
import type { QlegalRole, QlegalSessionContext } from "./qlegal-session.types"
import { resolveUserWorkspace } from "./resolve-user-workspace"

const requestContextCache = new WeakMap<Request, QlegalSessionContext | null | undefined>()

/**
 * Resolves Better Auth session plus app role and sub-org membership for tenancy.
 * Implements the D1 “SessionContextInterceptor” responsibility (oRPC + HTTP guards share this).
 */
@Injectable()
export class SessionContextService {
	/**
	 * Returns cached context for this request, or builds it once per request.
	 */
	async resolveForRequest(req: Request): Promise<QlegalSessionContext | null> {
		if (requestContextCache.has(req)) {
			return requestContextCache.get(req) ?? null
		}
		const built = await this.build(req)
		// Sentry scope is isolated per request; id only — never email/name (sendDefaultPii: false).
		if (built) {
			Sentry.getIsolationScope().setUser({ id: built.userId })
		}
		requestContextCache.set(req, built)
		;(
			req as Request & { qlegalSessionContext?: QlegalSessionContext | null }
		).qlegalSessionContext = built
		return built
	}

	private async build(req: Request): Promise<QlegalSessionContext | null> {
		let session: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>> | null = null
		try {
			session = await getAuth().api.getSession({
				headers: fromNodeHeaders(req.headers),
			})
		} catch (error: unknown) {
			// Never fail the whole request because session resolution failed.
			// Controllers/guards can still enforce authentication as needed.
			console.error("SessionContextService.getSession failed", {
				message: (error as Error | undefined)?.message ?? String(error),
			})
			return null
		}
		const userId = session?.user?.id
		const sessionId = (session as { session?: { id?: string } } | null)?.session?.id
		const sessionActiveWorkspace = (
			session as { session?: { activeWorkspace?: string | null } } | null
		)?.session?.activeWorkspace
		if (!userId || !sessionId) {
			return null
		}

		let userRow:
			| {
					email: string
					deletedAt: (typeof users.deletedAt)["_"]["data"] | null
					platformRole: (typeof users.platformRole)["_"]["data"]
					complianceAuditAccess: (typeof users.complianceAuditAccess)["_"]["data"]
			  }
			| undefined
		try {
			;[userRow] = await db
				.select({
					email: users.email,
					deletedAt: users.deletedAt,
					platformRole: users.platformRole,
					complianceAuditAccess: users.complianceAuditAccess,
				})
				.from(users)
				.where(eq(users.id, userId))
				.limit(1)
		} catch (error: unknown) {
			console.error("SessionContextService.user lookup failed", {
				userId,
				message: (error as Error | undefined)?.message ?? String(error),
			})
			return null
		}

		if (!userRow) {
			return null
		}

		// Keep the authenticated identity available for the read-only bootstrap endpoint.
		// Other global guards reject this context before protected handlers run.
		if (userRow.deletedAt !== null && userRow.deletedAt !== undefined) {
			return {
				userId,
				sessionId,
				accountStatus: "deactivated",
				role: "none",
				subOrgIds: [],
				adminSubOrgIds: [],
				complianceAuditAccess: false,
				activeContext: "personal",
				activeSubOrgId: null,
				availableContexts: { personal: false, firm: null },
			}
		}

		if (userRow.platformRole === "none") {
			try {
				const claimed = await claimPendingSubOrgAdminInvite(db, {
					userId,
					email: userRow.email,
				})
				if (claimed) userRow = { ...userRow, platformRole: "sub_org_admin" }
			} catch {
				// A failed invite claim must not block the rest of the session.
			}
		}

		let enpRows: Array<typeof enpProfiles.$inferSelect> = []
		let clientRows: Array<typeof clientProfiles.$inferSelect> = []
		let ownedRows: Array<{ id: string; path: string | null }> = []
		let secretaryMembershipRows: Array<{ subOrgId: string }> = []
		try {
			;[enpRows, clientRows, ownedRows, secretaryMembershipRows] = await Promise.all([
				db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
				db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
				db
					.select({ id: subOrgs.id, path: subOrgs.path })
					.from(subOrgs)
					.where(and(eq(subOrgs.ownerId, userId), isNull(subOrgs.deletedAt))),
				userRow.platformRole === "secretary"
					? db
							.select({ subOrgId: secretarySubOrgMemberships.subOrgId })
							.from(secretarySubOrgMemberships)
							.where(eq(secretarySubOrgMemberships.secretaryUserId, userId))
					: Promise.resolve([]),
			])
		} catch (error: unknown) {
			console.error("SessionContextService.profile/suborg lookup failed", {
				userId,
				message: (error as Error | undefined)?.message ?? String(error),
			})
			// Keep auth-bound session id available for MFA and other per-login flows.
			return {
				userId,
				sessionId,
				role: "none",
				subOrgIds: [],
				adminSubOrgIds: [],
				complianceAuditAccess: userRow.complianceAuditAccess ?? false,
				activeContext: "personal" as const,
				activeSubOrgId: null,
				availableContexts: { personal: true, firm: null },
			}
		}
		const enpRow = enpRows[0]
		const clientRow = clientRows[0]

		const role: QlegalRole = qlegalRoleFromProfiles(userRow.platformRole, enpRow, clientRow)

		const workspace = await resolveUserWorkspace(
			userId,
			sessionActiveWorkspace === "personal" || sessionActiveWorkspace === "firm"
				? sessionActiveWorkspace
				: null
		)

		// Active workspace + owned/secretary orgs, plus ENP practice org for qs_original tenancy.
		const scopedSubOrgIds = new Set<string>()
		for (const r of ownedRows) scopedSubOrgIds.add(r.id)
		const ownedPaths = ownedRows
			.map(row => row.path?.trim())
			.filter((path): path is string => Boolean(path))
		if (ownedPaths.length > 0) {
			const descendants = await db
				.select({ id: subOrgs.id })
				.from(subOrgs)
				.where(
					and(
						isNull(subOrgs.deletedAt),
						or(...ownedPaths.map(path => sql`${subOrgs.path} like ${`${path}/%`}`))
					)
				)
			for (const row of descendants) scopedSubOrgIds.add(row.id)
		}
		// T-014 H1: admin scope is owned orgs + descendants only, taken before workspace/memberships.
		const adminSubOrgIds = [...scopedSubOrgIds]
		for (const r of secretaryMembershipRows) scopedSubOrgIds.add(r.subOrgId)
		if (workspace.activeSubOrgId) scopedSubOrgIds.add(workspace.activeSubOrgId)
		if (enpRow?.subOrgId) scopedSubOrgIds.add(enpRow.subOrgId)

		return {
			userId,
			sessionId,
			role,
			subOrgIds: [...scopedSubOrgIds],
			adminSubOrgIds,
			complianceAuditAccess: userRow.complianceAuditAccess ?? false,
			activeContext: workspace.activeContext,
			activeSubOrgId: workspace.activeSubOrgId,
			availableContexts: workspace.availableContexts,
		}
	}
}
