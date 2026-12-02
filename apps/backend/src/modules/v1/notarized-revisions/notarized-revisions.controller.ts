import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { NotarizedRevisionsService, type RevisionActor } from "./notarized-revisions.service"
import { DocumentRevisionsFlagGuard } from "./revisions-flag.guard"

/** The Super Admin making the request (RoleGuard already required `super_admin`). */
export function revisionActor(req: Request): RevisionActor {
	const q = req.qlegalSessionContext
	return { userId: q!.userId, role: q?.role ?? null }
}

/**
 * T-015 "Notarized Documents": Super Admin only (not on the Operations Admin allow-list), and
 * 404 while QSIGN_DOCUMENT_REVISIONS_ENABLED is off. `@Roles` is repeated on every handler.
 */
@Controller()
@UseGuards(DocumentRevisionsFlagGuard, QlegalSessionGuard, RoleGuard)
@Roles("super_admin")
export class NotarizedRevisionsController {
	constructor(private readonly service: NotarizedRevisionsService) {}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.list)
	list() {
		return implement(v1.notarizedRevisions.list).handler(({ input }) =>
			runOrpcHandler(() => this.service.list(input))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.get)
	get(@Req() req: Request) {
		return implement(v1.notarizedRevisions.get).handler(({ input }) =>
			runOrpcHandler(() => this.service.get(input.projectId, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.createDraft)
	createDraft(@Req() req: Request) {
		return implement(v1.notarizedRevisions.createDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.createDraft(input.projectId, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.getEditorState)
	getEditorState(@Req() req: Request) {
		return implement(v1.notarizedRevisions.getEditorState).handler(({ input }) =>
			runOrpcHandler(() => this.service.getEditorState(input.revisionId, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.saveDraft)
	saveDraft(@Req() req: Request) {
		return implement(v1.notarizedRevisions.saveDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.saveDraft(input, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.discardDraft)
	discardDraft(@Req() req: Request) {
		return implement(v1.notarizedRevisions.discardDraft).handler(({ input }) =>
			runOrpcHandler(() => this.service.discardDraft(input, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.publish)
	publish(@Req() req: Request) {
		return implement(v1.notarizedRevisions.publish).handler(({ input }) =>
			runOrpcHandler(() => this.service.publish(input, revisionActor(req)))
		)
	}

	@Roles("super_admin")
	@Implement(v1.notarizedRevisions.retryScReupload)
	retryScReupload(@Req() req: Request) {
		return implement(v1.notarizedRevisions.retryScReupload).handler(({ input }) =>
			runOrpcHandler(() => this.service.retryScReupload(input.projectId, revisionActor(req)))
		)
	}
}
