import {
	ForbiddenException,
	Injectable,
	Logger,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { Request } from "express"

import { auditEvents } from "@repo/db/schema"

import { db } from "../../common/database/database.client"
import type { QlegalRole } from "../../common/session/qlegal-session.types"
import { ROLES_KEY } from "../decorators/roles.decorator"

@Injectable()
export class RoleGuard implements CanActivate {
	private readonly logger = new Logger(RoleGuard.name)

	constructor(private readonly reflector: Reflector) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const roles = this.reflector.getAllAndOverride<QlegalRole[] | undefined>(ROLES_KEY, [
			context.getHandler(),
			context.getClass(),
		])
		if (!roles?.length) {
			return true
		}

		const req = context.switchToHttp().getRequest<Request>()
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new ForbiddenException("Authentication required")
		}
		if (!roles.includes(q.role)) {
			await this.auditDeniedRole(req, roles)
			throw new ForbiddenException("Insufficient role")
		}
		return true
	}

	private async auditDeniedRole(req: Request, requiredRoles: QlegalRole[]): Promise<void> {
		const q = req.qlegalSessionContext
		const method = req.method ?? "UNKNOWN"
		const pathname = (req.originalUrl ?? req.url ?? "").split("?", 1)[0] ?? ""
		this.logger.warn(
			`Role authorization denied actor=${q?.userId ?? "unknown"} role=${q?.role ?? "unknown"} method=${method} path=${pathname}`
		)
		try {
			await db.insert(auditEvents).values({
				actorUserId: q?.userId ?? null,
				subOrgId: q?.subOrgIds[0] ?? null,
				eventType: "authorization_role_denied",
				targetTable: null,
				targetId: null,
				payload: {
					reason: "insufficient_role",
					actualRole: q?.role ?? null,
					requiredRoles,
					method,
					path: pathname,
				},
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.logger.warn(`Failed to audit role denial: ${message.slice(0, 200)}`)
		}
	}
}
