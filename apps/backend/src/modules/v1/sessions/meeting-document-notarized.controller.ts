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

import { MeetingSignersService } from "./meeting-signers.service"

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

@Controller({ path: "sessions/meetings", version: "1" })
@UseGuards(QlegalSessionGuard)
export class MeetingDocumentNotarizedController {
	constructor(private readonly meetingSigners: MeetingSignersService) {}

	@Get(":meetingId/client-kyc-id/content")
	@UseInterceptors(SessionContextInterceptor)
	async streamClientKycImage(
		@Param("meetingId") meetingId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const side = typeof req.query["side"] === "string" ? req.query["side"] : ""
		const documentId =
			typeof req.query["documentId"] === "string" ? req.query["documentId"] : ""
		try {
			await this.meetingSigners.streamMeetingClientKycImage(
				req.qlegalSessionContext ?? null,
				meetingId,
				documentId,
				side,
				res
			)
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			if (e instanceof ORPCError) throw orpcErrorToHttpException(e)
			throw e
		}
	}

	@Get(":meetingId/enp-kyc-id/content")
	@UseInterceptors(SessionContextInterceptor)
	async streamEnpKycImage(
		@Param("meetingId") meetingId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const side = typeof req.query["side"] === "string" ? req.query["side"] : ""
		try {
			await this.meetingSigners.streamMeetingEnpKycImage(
				req.qlegalSessionContext ?? null,
				meetingId,
				side,
				res
			)
		} catch (e) {
			if (res.headersSent) return
			if (e instanceof HttpException) throw e
			if (e instanceof ORPCError) throw orpcErrorToHttpException(e)
			throw e
		}
	}

	@Get(":meetingId/documents/:documentId/notarized-pdf")
	@UseInterceptors(SessionContextInterceptor)
	async streamNotarizedPdf(
		@Param("meetingId") meetingId: string,
		@Param("documentId") documentId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.meetingSigners.streamMeetingDocumentNotarizedPdf(
				req.qlegalSessionContext ?? null,
				meetingId,
				documentId,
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

	@Get(":meetingId/documents/:documentId/integrated-notarized-bundle")
	@UseInterceptors(SessionContextInterceptor)
	async streamIntegratedNotarizedBundle(
		@Param("meetingId") meetingId: string,
		@Param("documentId") documentId: string,
		@Req() req: Request,
		@Res() res: Response
	): Promise<void> {
		const download =
			req.query["download"] === "1" ||
			req.query["download"] === "true" ||
			req.query["download"] === "attachment"
		try {
			await this.meetingSigners.streamMeetingDocumentIntegratedNotarizedBundle(
				req.qlegalSessionContext ?? null,
				meetingId,
				documentId,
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
