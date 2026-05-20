import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { SessionLivenessService } from "./session-liveness.service"
import { SessionsService } from "./sessions.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

function resolveQlegalContext(context: unknown, session: UserSession): QlegalSessionContext {
	const qlegal = readQlegal(context)
	if (!qlegal?.userId) {
		// Fallback for requests where middleware/context hydration races or is absent.
		// Sessions endpoints should still work based on authenticated session user.
		return {
			userId: session.user!.id,
			role: "none",
			subOrgIds: [],
		}
	}
	if (qlegal.userId !== session.user!.id) {
		throw new ORPCError("FORBIDDEN", { message: "Session context does not match authenticated user" })
	}
	return qlegal
}

@Controller()
export class SessionsController {
	constructor(
		private readonly service: SessionsService,
		private readonly sessionLiveness: SessionLivenessService
	) {}

	@Implement(v1.session.list)
	async list(@Session() session: UserSession) {
		return implement(v1.session.list).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.findAll(qlegal)
		})
	}

	@Implement(v1.session.get)
	async get(@Session() session: UserSession) {
		return implement(v1.session.get).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.findOne(qlegal, input.id)
		})
	}

	@Implement(v1.session.updateStatus)
	async updateStatus(@Session() session: UserSession) {
		return implement(v1.session.updateStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.updateSessionStatus(qlegal, input.id, input.status, input.notes)
		})
	}

	@Implement(v1.session.lobbyCheck)
	async lobbyCheck(@Session() session: UserSession) {
		return implement(v1.session.lobbyCheck).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.lobbyCheck(qlegal, input)
		})
	}

	@Implement(v1.session.startHostedLiveness)
	async startHostedLiveness(@Session() session: UserSession) {
		return implement(v1.session.startHostedLiveness).handler(async ({ input }) => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.startHostedLiveness(userId, input.appointmentId)
		})
	}

	@Implement(v1.session.getSessionLivenessStatus)
	async getSessionLivenessStatus(@Session() session: UserSession) {
		return implement(v1.session.getSessionLivenessStatus).handler(async ({ input }) => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.getSessionLivenessStatus(userId, input.appointmentId)
		})
	}

	@Implement(v1.session.completeSessionLiveness)
	async completeSessionLiveness(@Session() session: UserSession) {
		return implement(v1.session.completeSessionLiveness).handler(async ({ input }) => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.completeSessionLiveness(
				userId,
				input.appointmentId,
				input.transactionId
			)
		})
	}

	@Implement(v1.session.issueJoinToken)
	async issueJoinToken(@Session() session: UserSession) {
		return implement(v1.session.issueJoinToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.issueJoinToken(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.issueGuestJoinToken)
	async issueGuestJoinToken(@Session() session: UserSession) {
		return implement(v1.session.issueGuestJoinToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.issueGuestJoinToken(qlegal, input)
		})
	}

	@Implement(v1.session.enableGuestSigner)
	async enableGuestSigner(@Session() session: UserSession) {
		return implement(v1.session.enableGuestSigner).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.enableGuestSigner(qlegal, input.id)
		})
	}

	@Implement(v1.session.listSessionChat)
	async listSessionChat(@Session() session: UserSession) {
		return implement(v1.session.listSessionChat).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listSessionChat(qlegal, input.id)
		})
	}

	@Implement(v1.session.sendSessionChat)
	async sendSessionChat(@Session() session: UserSession) {
		return implement(v1.session.sendSessionChat).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.sendSessionChat(qlegal, input.id, input.body)
		})
	}

	@Implement(v1.session.uploadMeetingDocument)
	async uploadMeetingDocument(@Session() session: UserSession) {
		return implement(v1.session.uploadMeetingDocument).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.uploadMeetingDocument(qlegal, input)
		})
	}

	@Implement(v1.session.importVaultFolderToMeeting)
	async importVaultFolderToMeeting(@Session() session: UserSession) {
		return implement(v1.session.importVaultFolderToMeeting).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.importVaultFolderToMeeting(qlegal, input)
		})
	}

	@Implement(v1.session.ensureDocoChainToken)
	async ensureDocoChainToken(@Session() session: UserSession) {
		return implement(v1.session.ensureDocoChainToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.ensureDocoChainToken(qlegal, input.meetingId)
		})
	}

	@Implement(v1.session.createDocoChainProject)
	async createDocoChainProject(@Session() session: UserSession) {
		return implement(v1.session.createDocoChainProject).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.createDocoChainProject(qlegal, input.documentId, input.meetingId)
		})
	}

	@Implement(v1.session.addDocoChainProjectSigner)
	async addDocoChainProjectSigner(@Session() session: UserSession) {
		return implement(v1.session.addDocoChainProjectSigner).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.addDocoChainProjectSigner(qlegal, input)
		})
	}

	@Implement(v1.session.generateDocoChainSignLink)
	async generateDocoChainSignLink(@Session() session: UserSession) {
		return implement(v1.session.generateDocoChainSignLink).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.generateDocoChainSignLink(qlegal, input)
		})
	}

	@Implement(v1.session.generateDocoChainPlotLink)
	async generateDocoChainPlotLink(@Session() session: UserSession) {
		return implement(v1.session.generateDocoChainPlotLink).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.generateDocoChainPlotLink(qlegal, input)
		})
	}

	@Implement(v1.session.markMeetingDocumentPlotted)
	async markMeetingDocumentPlotted(@Session() session: UserSession) {
		return implement(v1.session.markMeetingDocumentPlotted).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.markMeetingDocumentPlotted(qlegal, input)
		})
	}

	@Implement(v1.session.markSignedForCurrentUser)
	async markSignedForCurrentUser(@Session() session: UserSession) {
		return implement(v1.session.markSignedForCurrentUser).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.markSignedForCurrentUser(qlegal, input)
		})
	}

	@Implement(v1.session.listMeetingSignerParticipants)
	async listMeetingSignerParticipants(@Session() session: UserSession) {
		return implement(v1.session.listMeetingSignerParticipants).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listMeetingSignerParticipants(qlegal, input.meetingId)
		})
	}

	@Implement(v1.session.listMeetingDocumentSigners)
	async listMeetingDocumentSigners(@Session() session: UserSession) {
		return implement(v1.session.listMeetingDocumentSigners).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listMeetingDocumentSigners(qlegal, input.meetingId, input.documentId)
		})
	}
}
