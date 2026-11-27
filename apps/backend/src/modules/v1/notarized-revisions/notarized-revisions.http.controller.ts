import { Controller, Get, Param, Req, Res, UseGuards } from "@nestjs/common"
import type { Request, Response } from "express"

import { rethrowOrpcAsHttpException } from "@/common/orpc/http-exception-to-orpc"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { revisionActor } from "./notarized-revisions.controller"
import { NotarizedRevisionsService } from "./notarized-revisions.service"
import { DocumentRevisionsFlagGuard } from "./revisions-flag.guard"

function noStore(res: Response) {
	res.setHeader("Cache-Control", "private, no-store")
	res.setHeader("X-Content-Type-Options", "nosniff")
}

function sendPdf(res: Response, bytes: Uint8Array, filename: string) {
	noStore(res)
	res.setHeader("Content-Type", "application/pdf")
	res.setHeader("Content-Length", String(bytes.length))
	res.setHeader("Content-Disposition", `inline; filename="${filename}"`)
	res.end(Buffer.from(bytes))
}

/**
 * T-015 binary routes for the editor: the watermarked backdrop and preview (never stored, never
 * signed) and any stored version exactly as sealed. Same guards as the oRPC controller; every
 * read is written to the compliance access log by the service.
 */
@Controller({ path: "admin/notarized-documents", version: "1" })
@UseGuards(DocumentRevisionsFlagGuard, QlegalSessionGuard, RoleGuard)
@Roles("super_admin")
export class NotarizedRevisionsHttpController {
	constructor(private readonly service: NotarizedRevisionsService) {}

	@Roles("super_admin")
	@Get("revisions/:revisionId/backdrop.pdf")
	async backdrop(
		@Param("revisionId") revisionId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const bytes = await this.service
			.backdropPdf(revisionId, revisionActor(req))
			.catch(rethrowOrpcAsHttpException)
		sendPdf(res, bytes, "draft-backdrop.pdf")
	}

	@Roles("super_admin")
	@Get("revisions/:revisionId/preview.pdf")
	async preview(
		@Param("revisionId") revisionId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const bytes = await this.service
			.previewPdf(revisionId, revisionActor(req))
			.catch(rethrowOrpcAsHttpException)
		sendPdf(res, bytes, "draft-preview.pdf")
	}

	@Roles("super_admin")
	@Get(":projectId/versions/:accessId/pdf")
	async version(
		@Param("projectId") projectId: string,
		@Param("accessId") accessId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		noStore(res)
		const download = req.query["download"] === "1" || req.query["download"] === "true"
		await this.service
			.streamVersionPdf(projectId, accessId, revisionActor(req), res, download)
			.catch(rethrowOrpcAsHttpException)
	}
}
