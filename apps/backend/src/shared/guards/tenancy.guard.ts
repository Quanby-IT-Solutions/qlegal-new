import {
	ForbiddenException,
	Injectable,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"

import { TENANT_SUB_ORG_INPUT_PATH_KEY } from "../decorators/tenant-sub-org.decorator"

function valueAtPath(obj: unknown, dotPath: string): unknown {
	const parts = dotPath.split(".").filter(Boolean)
	let cur: unknown = obj
	for (const p of parts) {
		if (cur === null || cur === undefined || typeof cur !== "object") {
			return undefined
		}
		cur = (cur as Record<string, unknown>)[p]
	}
	return cur
}

function readSubOrgIdFromBody(body: unknown, dotPath: string): unknown {
	return valueAtPath(body, dotPath) ?? valueAtPath(body, `json.${dotPath}`)
}

function readSubOrgIdFromQuery(query: unknown, dotPath: string): unknown {
	if (query === null || query === undefined || typeof query !== "object") {
		return undefined
	}
	const raw = valueAtPath(query, dotPath)
	if (raw === null || raw === undefined) {
		return undefined
	}
	if (Array.isArray(raw)) {
		return raw[0]
	}
	return raw
}

/**
 * T-014: which sub-orgs a caller may act in on a tenant-scoped route. Membership alone (a QR-joined
 * client's firm workspace, a secretary assignment, a firm ENP's firm) is not enough:
 * - platform admins: their session scope (unchanged);
 * - sub_org_admin: the admin scope (owned orgs + descendants, `tenantSubOrgIds`);
 * - enp: their own practice org (enp_profiles.sub_org_id) and orgs they own;
 * - anyone else: only orgs they own (their own data).
 */
export async function tenancyScopeFor(ctx: QlegalSessionContext): Promise<string[]> {
	if (ctx.role === "admin" || ctx.role === "super_admin") return ctx.subOrgIds
	if (ctx.role === "sub_org_admin") return tenantSubOrgIds(ctx) ?? []
	const owned = ctx.adminSubOrgIds ?? []
	if (ctx.role !== "enp") return owned
	const [enp] = await db
		.select({ subOrgId: enpProfiles.subOrgId })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, ctx.userId))
		.limit(1)
	return enp?.subOrgId ? [...owned, enp.subOrgId] : owned
}

@Injectable()
export class TenancyGuard implements CanActivate {
	constructor(private readonly reflector: Reflector) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const path = this.reflector.getAllAndOverride<string | undefined>(
			TENANT_SUB_ORG_INPUT_PATH_KEY,
			[context.getHandler(), context.getClass()]
		)
		if (!path) {
			return true
		}

		const req = context.switchToHttp().getRequest<Request>()
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new ForbiddenException("Missing tenancy context")
		}

		const raw =
			readSubOrgIdFromBody(req.body, path) ??
			valueAtPath(req.params, path) ??
			readSubOrgIdFromQuery(req.query, path)
		if (raw === null || raw === undefined || raw === "") {
			throw new ForbiddenException("Missing sub_org_id for tenancy check")
		}
		const subOrgId = String(raw)
		if (!(await tenancyScopeFor(q)).includes(subOrgId)) {
			throw new ForbiddenException("Sub-organization access denied")
		}
		return true
	}
}
