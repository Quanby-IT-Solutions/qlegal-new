import {
	Controller,
	Get,
	HttpException,
	InternalServerErrorException,
	Param,
	Req,
	Res,
	Session,
	UseGuards,
} from "@nestjs/common"
import type { UserSession } from "@thallesp/nestjs-better-auth"
import type { Request, Response } from "express"

import { RegistryService } from "@/modules/v1/registry/registry.service"
import { ComplianceAccessGuard } from "@/shared/guards/compliance-access.guard"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { ComplianceAccessLogService } from "./access-log.service"
import { ComplianceAuditService } from "./compliance-audit.service"

/** Stream notarized PDF for compliance auditors (read-only, access-logged). */
@Controller({ path: "compliance/documents", version: "1" })
@UseGuards(QlegalSessionGuard, ComplianceAccessGuard)
export class ComplianceDocumentNotarizedController {
	constructor(
		private readonly audit: ComplianceAuditService,
		private readonly registry: RegistryService,
		private readonly accessLog: ComplianceAccessLogService
	) {}

	@Get(":actId/notarized-pdf")
	async streamNotarizedPdf(
		@Param("actId") actId: string,
		@Session() session: UserSession,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const actorUserId = session.user?.id
		if (!actorUserId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}

		const doc = await this.audit.getNotarizedDocument(actId)
		if (!doc.canViewDocument) {
			throw new HttpException(
				{
					message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					},
				},
				425
			)
		}
		await this.accessLog.append({
			actorUserId,
			actorRole: req.qlegalSessionContext?.role ?? null,
			action: "view_document",
			targetType: "registry_act",
			targetId: actId,
			context: { stream: "notarized-pdf", enpUserId: doc.enpUserId },
		})

		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"

		try {
			await this.registry.streamActNotarizedPdf(doc.enpUserId, actId, res, {
				download,
				accessChannel: "compliance",
			})
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new InternalServerErrorException(msg.slice(0, 500))
		}
	}

	/** The unencrypted PDF/A-2b Supreme Court copy, read-only and access-logged like the PDF above. */
	@Get(":actId/sc-pdf")
	async streamScPdf(
		@Param("actId") actId: string,
		@Session() session: UserSession,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const actorUserId = session.user?.id
		if (!actorUserId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}

		const doc = await this.audit.getNotarizedDocument(actId)
		if (!doc.canViewDocument) {
			throw new HttpException(
				{
					message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					},
				},
				425
			)
		}
		await this.accessLog.append({
			actorUserId,
			actorRole: req.qlegalSessionContext?.role ?? null,
			action: "view_document",
			targetType: "registry_act",
			targetId: actId,
			context: { stream: "sc-pdf", enpUserId: doc.enpUserId },
		})

		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"

		try {
			await this.registry.streamActScPdf(doc.enpUserId, actId, res, {
				download,
				accessChannel: "compliance",
			})
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new InternalServerErrorException(msg.slice(0, 500))
		}
	}

	@Get(":actId/integrated-notarized-bundle")
	async streamIntegratedNotarizedBundle(
		@Param("actId") actId: string,
		@Session() session: UserSession,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const actorUserId = session.user?.id
		if (!actorUserId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}

		const doc = await this.audit.getNotarizedDocument(actId)
		if (!doc.canViewDocument) {
			throw new HttpException(
				{
					message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					error: {
						code: "NOTARIZED_PDF_NOT_READY",
						message: doc.notViewableReason ?? "This notarized document is not ready to view.",
					},
				},
				425
			)
		}
		await this.accessLog.append({
			actorUserId,
			actorRole: req.qlegalSessionContext?.role ?? null,
			action: "view_document",
			targetType: "registry_act",
			targetId: actId,
			context: { stream: "integrated-notarized-bundle", enpUserId: doc.enpUserId },
		})

		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"

		try {
			await this.registry.streamActIntegratedNotarizedBundle(doc.enpUserId, actId, res, {
				download,
				allowPasswordDecrypt: true,
			})
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new InternalServerErrorException(msg.slice(0, 500))
		}
	}
}
