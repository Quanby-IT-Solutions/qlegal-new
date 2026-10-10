import { Injectable } from "@nestjs/common"
import { fromNodeHeaders } from "better-auth/node"
import { and, eq, isNull } from "drizzle-orm"
import type { Request } from "express"

import { getAuth, resolvePlatformIdFromHeaders } from "@repo/auth"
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
		requestContextCache.set(req, built)
		;(
			req as Request & { qlegalSessionContext?: QlegalSessionContext | null }
		).qlegalSessionContext = built
		return built
	}

	private async build(req: Request): Promise<QlegalSessionContext | null> {
		const requestPlatformId = resolvePlatformIdFromHeaders(req.headers)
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
					deletedAt: (typeof users.deletedAt)["_"]["data"] | null
					platformId: string | null
					platformRole: (typeof users.platformRole)["_"]["data"]
					complianceAuditAccess: (typeof users.complianceAuditAccess)["_"]["data"]
			  }
			| undefined
		try {
			;[userRow] = await db
				.select({
					platformId: users.platformId,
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

		if (!userRow || (userRow.deletedAt !== null && userRow.deletedAt !== undefined)) {
			return null
		}
		if (userRow.platformId !== requestPlatformId) {
			// Platform isolation: a session belonging to another platform must not grant context
			// here. Say so, though — dropping it silently surfaces to the client as a bare 401 on
			// every authenticated route right after a *successful* sign-in, which reads as "the
			// token is broken" and sends you looking anywhere but here.
			console.warn("SessionContextService platform mismatch", {
				userId,
				userPlatformId: userRow.platformId,
				requestPlatformId,
			})
			req.qlegalSessionPlatformMismatch = {
				userId,
				userPlatformId: userRow.platformId,
				requestPlatformId,
			}
			return null
		}

		let enpRows: Array<typeof enpProfiles.$inferSelect> = []
		let clientRows: Array<typeof clientProfiles.$inferSelect> = []
		let ownedRows: Array<{ id: string }> = []
		let secretaryMembershipRows: Array<{ subOrgId: string }> = []
		try {
			;[enpRows, clientRows, ownedRows, secretaryMembershipRows] = await Promise.all([
				db
					.select()
					.from(enpProfiles)
					.where(and(eq(enpProfiles.userId, userId), eq(enpProfiles.platformId, requestPlatformId)))
					.limit(1),
				db
					.select()
					.from(clientProfiles)
					.where(
						and(eq(clientProfiles.userId, userId), eq(clientProfiles.platformId, requestPlatformId))
					)
					.limit(1),
				db
					.select({ id: subOrgs.id })
					.from(subOrgs)
					.where(
						and(
							eq(subOrgs.ownerId, userId),
							eq(subOrgs.platformId, requestPlatformId),
							isNull(subOrgs.deletedAt)
						)
					),
				userRow.platformRole === "secretary"
					? db
							.select({ subOrgId: secretarySubOrgMemberships.subOrgId })
							.from(secretarySubOrgMemberships)
							.innerJoin(subOrgs, eq(secretarySubOrgMemberships.subOrgId, subOrgs.id))
							.where(
								and(
									eq(secretarySubOrgMemberships.secretaryUserId, userId),
									eq(subOrgs.platformId, requestPlatformId),
									isNull(subOrgs.deletedAt)
								)
							)
					: Promise.resolve([]),
			])
		} catch (error: unknown) {
			console.error("SessionContextService.profile/suborg lookup failed", {
				userId,
				message: (error as Error | undefined)?.message ?? String(error),
			})
			// Keep auth-bound session id available for MFA and other per-login flows.
			return {
				platformId: requestPlatformId,
				userId,
				sessionId,
				role: "none",
				subOrgIds: [],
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
				: null,
			requestPlatformId
		)

		// Active workspace + owned/secretary orgs, plus ENP practice org for qs_original tenancy.
		const scopedSubOrgIds = new Set<string>()
		for (const r of ownedRows) scopedSubOrgIds.add(r.id)
		for (const r of secretaryMembershipRows) scopedSubOrgIds.add(r.subOrgId)
		if (workspace.activeSubOrgId) scopedSubOrgIds.add(workspace.activeSubOrgId)
		if (enpRow?.subOrgId) scopedSubOrgIds.add(enpRow.subOrgId)

		return {
			platformId: requestPlatformId,
			userId,
			sessionId,
			role,
			subOrgIds: [...scopedSubOrgIds],
			complianceAuditAccess: userRow.complianceAuditAccess ?? false,
			activeContext: workspace.activeContext,
			activeSubOrgId: workspace.activeSubOrgId,
			availableContexts: workspace.availableContexts,
		}
	}
}
