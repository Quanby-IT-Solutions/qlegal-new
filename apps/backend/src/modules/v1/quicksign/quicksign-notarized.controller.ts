import {
	Controller,
	Get,
	HttpException,
	Param,
	Req,
	Res,
	UseGuards,
	UseInterceptors,
} from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import type { Request, Response } from "express"

import { SessionContextInterceptor } from "@/common/session/session-context.interceptor"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"

import { QuicksignService } from "./quicksign.service"

function orpcErrorToHttpException(error: InstanceType<typeof ORPCError>): HttpException {
	const status =
		error.code === "BAD_REQUEST"
			? 400
			: error.code === "UNAUTHORIZED"
				? 401
				: error.code === "FORBIDDEN"
					? 403
					: error.code === "NOT_FOUND"
						? 404
						: error.code === "TOO_MANY_REQUESTS"
							? 429
							: error.code === "INTERNAL_SERVER_ERROR"
								? 500
								: 500
	return new HttpException({ message: error.message, statusCode: status }, status)
}

@Controller({ path: "quicksign", version: "1" })
@UseGuards(QlegalSessionGuard)
export class QuicksignNotarizedController {
	constructor(private readonly quicksign: QuicksignService) {}

	@Get(":projectId/notarized-pdf")
	@UseInterceptors(SessionContextInterceptor)
	async streamNotarizedPdf(
		@Param("projectId") projectId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.quicksign.streamNotarizedPdf(req.qlegalSessionContext ?? null, projectId, res, {
				download,
			})
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			if (e instanceof ORPCError) throw orpcErrorToHttpException(e)
			throw e
		}
	}

	@Get(":projectId/integrated-notarized-bundle")
	@UseInterceptors(SessionContextInterceptor)
	async streamIntegratedNotarizedBundle(
		@Param("projectId") projectId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.quicksign.streamIntegratedNotarizedBundle(
				req.qlegalSessionContext ?? null,
				projectId,
				res,
				{ download }
			)
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			if (e instanceof ORPCError) throw orpcErrorToHttpException(e)
			throw e
		}
	}
}
