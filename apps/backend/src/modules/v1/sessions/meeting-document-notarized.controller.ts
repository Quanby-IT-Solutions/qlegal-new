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
	// The gate's stable reason travels beside the sentence (`WN-232`): `FailureMapper`
	// on mobile keeps only code-shaped values, so without this the client can see *that*
	// it was refused but never *why*, and renders "your account doesn't have access" over
	// a refusal whose real remedy is a certified-true-copy request.
	const code =
		typeof error.data === "object" && error.data !== null && "code" in error.data
			? (error.data as { code?: unknown }).code
			: undefined
	return new HttpException(
		{ message: error.message, statusCode: status, ...(typeof code === "string" && { code }) },
		status
	)
}

@Controller({ path: "sessions/meetings", version: "1" })
@UseGuards(QlegalSessionGuard)
export class MeetingDocumentNotarizedController {
	constructor(private readonly meetingSigners: MeetingSignersService) {}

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
