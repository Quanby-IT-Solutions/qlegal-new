import {
	ForbiddenException,
	Injectable,
	NotFoundException,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { eq } from "drizzle-orm"
import type { Request } from "express"

import { fileObjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * Ensures the `:id` file row belongs to one of the caller's sub-orgs (same policy as {@link TenancyGuard}).
 */
@Injectable()
export class FileObjectTenancyGuard implements CanActivate {
	async canActivate(context: ExecutionContext): Promise<boolean> {
		const req = context.switchToHttp().getRequest<Request>()
		const q = req.qlegalSessionContext
		if (!q?.userId) {
			throw new ForbiddenException("Missing tenancy context")
		}
		const id = req.params["id"]
		if (!id) {
			throw new NotFoundException()
		}

		const [row] = await db
			.select({ subOrgId: fileObjects.subOrgId })
			.from(fileObjects)
			.where(eq(fileObjects.id, id))
			.limit(1)

		if (!row) {
			throw new NotFoundException()
		}
		if (!q.subOrgIds.includes(row.subOrgId)) {
			throw new ForbiddenException("Sub-organization access denied")
		}
		return true
	}
}
