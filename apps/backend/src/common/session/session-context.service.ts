import { Injectable } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"
import { fromNodeHeaders } from "better-auth/node"
import type { Request } from "express"

import { getAuth } from "@repo/auth"
import { clientProfiles, enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "../database/database.client"

import type { QlegalRole, QlegalSessionContext } from "./qlegal-session.types"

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
		;(req as Request & { qlegalSessionContext?: QlegalSessionContext | null }).qlegalSessionContext = built
		return built
	}

	private async build(req: Request): Promise<QlegalSessionContext | null> {
		const session = await getAuth().api.getSession({
			headers: fromNodeHeaders(req.headers),
		})
		const userId = session?.user?.id
		if (!userId) {
			return null
		}

		const [userRow] = await db
			.select({ deletedAt: users.deletedAt, platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)

		if (!userRow || (userRow.deletedAt !== null && userRow.deletedAt !== undefined)) {
			return null
		}

		const [enpRows, clientRows, ownedRows] = await Promise.all([
			db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1),
			db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1),
			db
				.select({ id: subOrgs.id })
				.from(subOrgs)
				.where(and(eq(subOrgs.ownerId, userId), isNull(subOrgs.deletedAt))),
		])
		const enpRow = enpRows[0]
		const clientRow = clientRows[0]

		const subOrgIdSet = new Set<string>()
		for (const r of ownedRows) {
			subOrgIdSet.add(r.id)
		}
		if (enpRow?.subOrgId) {
			subOrgIdSet.add(enpRow.subOrgId)
		}
		if (clientRow?.subOrgId) {
			subOrgIdSet.add(clientRow.subOrgId)
		}

		let role: QlegalRole = enpRow ? "enp" : clientRow ? "client" : "none"
		if (userRow.platformRole === "admin") {
			role = "admin"
		} else if (userRow.platformRole === "sub_org_admin") {
			role = "sub_org_admin"
		}

		return {
			userId,
			role,
			subOrgIds: [...subOrgIdSet],
		}
	}
}
