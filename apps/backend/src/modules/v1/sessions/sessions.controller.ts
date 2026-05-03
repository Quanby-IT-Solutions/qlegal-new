import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { SessionsService } from "./sessions.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

@Controller()
export class SessionsController {
	constructor(private readonly service: SessionsService) {}

	@Implement(v1.session.list)
	async list(@Session() session: UserSession) {
		return implement(v1.session.list).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.findAll(qlegal)
		})
	}

	@Implement(v1.session.get)
	async get(@Session() session: UserSession) {
		return implement(v1.session.get).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.findOne(qlegal, input.id)
		})
	}

	@Implement(v1.session.updateStatus)
	async updateStatus(@Session() session: UserSession) {
		return implement(v1.session.updateStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.updateSessionStatus(qlegal, input.id, input.status, input.notes)
		})
	}

	@Implement(v1.session.lobbyCheck)
	async lobbyCheck(@Session() session: UserSession) {
		return implement(v1.session.lobbyCheck).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.lobbyCheck(qlegal, input)
		})
	}

	@Implement(v1.session.issueJoinToken)
	async issueJoinToken(@Session() session: UserSession) {
		return implement(v1.session.issueJoinToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.issueJoinToken(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.issueGuestJoinToken)
	async issueGuestJoinToken(@Session() session: UserSession) {
		return implement(v1.session.issueGuestJoinToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.issueGuestJoinToken(qlegal, input)
		})
	}

	@Implement(v1.session.enableGuestSigner)
	async enableGuestSigner(@Session() session: UserSession) {
		return implement(v1.session.enableGuestSigner).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.enableGuestSigner(qlegal, input.id)
		})
	}

	@Implement(v1.session.listSessionChat)
	async listSessionChat(@Session() session: UserSession) {
		return implement(v1.session.listSessionChat).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.listSessionChat(qlegal, input.id)
		})
	}

	@Implement(v1.session.sendSessionChat)
	async sendSessionChat(@Session() session: UserSession) {
		return implement(v1.session.sendSessionChat).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = readQlegal(context)
			if (!qlegal?.userId || qlegal.userId !== session.user!.id) {
				throw new ORPCError("FORBIDDEN", { message: "Missing app session context" })
			}
			return this.service.sendSessionChat(qlegal, input.id, input.body)
		})
	}
}
