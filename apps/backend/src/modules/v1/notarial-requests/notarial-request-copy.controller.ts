import {
	Controller,
	Get,
	HttpException,
	InternalServerErrorException,
	NotFoundException,
	Param,
	Req,
	Res,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import type { Request, Response } from "express"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import {
	NOTARIAL_REQUEST_FILE_SLOTS,
	NotarialRequestsService,
	type NotarialRequestFileSlot,
} from "./notarial-requests.service"

/**
 * Files on a Notarial Request: the released Certified True Copy (the sealed notarized PDF of the
 * matched ENB entry) and the client's uploads. Access is checked against the request.
 */
@Controller({ path: "notarial-request-files", version: "1" })
@UseGuards(QlegalSessionGuard)
export class NotarialRequestCopyController {
	constructor(private readonly service: NotarialRequestsService) {}

	@Get(":id/released-copy")
	@UseInterceptors(SessionContextInterceptor)
	async streamReleasedCopy(
		@Param("id") id: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const ctx = req.qlegalSessionContext ?? null
		if (!ctx?.userId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.service.streamReleasedCopy(ctx, id, res, { download })
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new InternalServerErrorException(msg.slice(0, 500))
		}
	}

	/** The client's uploads on a request, for the client, the addressed ENP and the super admin. */
	@Get(":id/uploads/:slot")
	@UseInterceptors(SessionContextInterceptor)
	async streamUpload(
		@Param("id") id: string,
		@Param("slot") slot: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const ctx = req.qlegalSessionContext ?? null
		if (!ctx?.userId) {
			res.status(401).json({ message: "Authentication required" })
			return
		}
		if (!(NOTARIAL_REQUEST_FILE_SLOTS as readonly string[]).includes(slot)) {
			throw new NotFoundException("File not found")
		}
		const { stream, contentType, contentLength } = await this.service.openRequestFileStream(
			ctx,
			id,
			slot as NotarialRequestFileSlot
		)
		res.setHeader("Content-Type", contentType)
		res.setHeader("Cache-Control", "private, no-store")
		if (contentLength > 0) res.setHeader("Content-Length", String(contentLength))
		stream.pipe(res)
	}
}
