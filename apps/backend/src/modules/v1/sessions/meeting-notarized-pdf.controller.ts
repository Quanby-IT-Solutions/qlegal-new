import { Controller, Get, Query, Res } from "@nestjs/common"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import { ORPCError } from "@orpc/server"
import type { Response } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { SessionsService } from "./sessions.service"

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

/** Streams completed vault PDF from DocOnChain (`GET /vault/items/{listRowUuid}/download`). */
@Controller({ path: "sessions/meeting/documents", version: "1" })
export class MeetingNotarizedPdfController {
	constructor(private readonly sessions: SessionsService) {}

	@Get("notarized-pdf")
	async notarizedPdf(
		@Query("meetingId") meetingId: string,
		@Query("documentId") documentId: string,
		@Session() session: UserSession,
		@Res() res: Response,
	): Promise<void> {
		try {
			const userId = requireAuthSession(session)
			const qlegal: QlegalSessionContext = {
				userId,
				role: "none",
				subOrgIds: [],
			}
			await this.sessions.streamMeetingNotarizedPdf(
				qlegal,
				meetingId?.trim() ?? "",
				documentId?.trim() ?? "",
				res,
			)
		} catch (e) {
			if (e instanceof ORPCError) {
				const code = String(e.code ?? "")
				const status =
					code === "UNAUTHORIZED" ? 401 : code === "FORBIDDEN" ? 403 : code === "NOT_FOUND" ? 404 : 400
				if (!res.headersSent) {
					res.status(status).json({ message: e.message })
				}
				return
			}
			if (!res.headersSent) {
				res.status(500).json({ message: "Internal server error" })
			}
		}
	}
}
