import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { HybridSignerSetupService } from "./hybrid-signer-setup.service"
import { MeetingEnbSigningService } from "./meeting-enb-signing.service"
import { MeetingSignersService } from "./meeting-signers.service"
import { SessionLivenessService } from "./session-liveness.service"
import { SessionSignerQueueService } from "./session-signer-queue.service"
import { SessionsService } from "./sessions.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

function requireAuthSession(session: UserSession): string {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return userId
}

function resolveQlegalContext(
	context: unknown,
	session: UserSession,
	req?: Request
): QlegalSessionContext {
	// Prefer oRPC context, then the Nest request cache (SessionContextService).
	// Without `req`, OpenAPI handlers often see `qlegal: null` and wrongly fall back to role "none".
	const qlegal = readQlegal(context) ?? req?.qlegalSessionContext ?? null
	if (!qlegal?.userId) {
		// Fallback for requests where middleware/context hydration races or is absent.
		// Sessions endpoints should still work based on authenticated session user.
		return {
			userId: session.user!.id,
			sessionId: "unknown",
			role: "none",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
	}
	if (qlegal.userId !== session.user!.id) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	return qlegal
}

@Controller()
export class SessionsController {
	constructor(
		private readonly service: SessionsService,
		private readonly sessionLiveness: SessionLivenessService,
		private readonly meetingSigners: MeetingSignersService,
		private readonly meetingEnbSigning: MeetingEnbSigningService,
		private readonly hybridSignerSetup: HybridSignerSetupService,
		private readonly signerQueue: SessionSignerQueueService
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
			/**
			 * Invite links are public until the invitee signs in. Let the service return its
			 * discriminated `unauthenticated` result so the public meeting page can preserve
			 * the invite URL and redirect to sign-in. Throwing here was surfaced as a 403 and
			 * caused the pre-join query to loop while authentication was being established.
			 */
			const qlegal = session.user?.id ? resolveQlegalContext(context, session) : null
			return this.service.lobbyCheck(qlegal, input)
		})
	}

	@Implement(v1.session.startHostedLiveness)
	async startHostedLiveness(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.startHostedLiveness).handler(async ({ input, context }) => {
			const userId = requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.sessionLiveness.startHostedLiveness(
				userId,
				input.appointmentId,
				input.guestInviteToken,
				input.returnShell ?? "site",
				input.returnPath,
				{ role: qlegal.role, subOrgIds: qlegal.subOrgIds }
			)
		})
	}

	@Implement(v1.session.getSessionLivenessStatus)
	async getSessionLivenessStatus(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.getSessionLivenessStatus).handler(async ({ input, context }) => {
			const userId = requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.sessionLiveness.getSessionLivenessStatus(
				userId,
				input.appointmentId,
				input.guestInviteToken,
				{ role: qlegal.role, subOrgIds: qlegal.subOrgIds }
			)
		})
	}

	@Implement(v1.session.completeSessionLiveness)
	async completeSessionLiveness(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.session.completeSessionLiveness).handler(async ({ input, context }) => {
			const userId = requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.sessionLiveness.completeSessionLiveness(
				userId,
				input.appointmentId,
				input.transactionId,
				input.guestInviteToken,
				{ role: qlegal.role, subOrgIds: qlegal.subOrgIds }
			)
		})
	}

	@Implement(v1.session.startDailyLiveness)
	async startDailyLiveness(@Session() session: UserSession) {
		return implement(v1.session.startDailyLiveness).handler(async ({ input }) => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.startDailyLiveness(userId, input.returnPath)
		})
	}

	@Implement(v1.session.getDailyLivenessStatus)
	async getDailyLivenessStatus(@Session() session: UserSession) {
		return implement(v1.session.getDailyLivenessStatus).handler(async () => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.getDailyLivenessStatus(userId)
		})
	}

	@Implement(v1.session.completeDailyLiveness)
	async completeDailyLiveness(@Session() session: UserSession) {
		return implement(v1.session.completeDailyLiveness).handler(async ({ input }) => {
			const userId = requireAuthSession(session)
			return this.sessionLiveness.completeDailyLiveness(userId, input.transactionId)
		})
	}

	@Implement(v1.session.issueJoinToken)
	async issueJoinToken(@Session() session: UserSession) {
		return implement(v1.session.issueJoinToken).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			try {
				return await this.service.issueJoinToken(qlegal, input.appointmentId)
			} catch (error) {
				if (error instanceof ORPCError) throw error
				const message = error instanceof Error ? error.message : String(error)
				throw new ORPCError("BAD_REQUEST", {
					message: message || "Failed to issue join token",
				})
			}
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

	@Implement(v1.session.inviteSessionGuest)
	async inviteSessionGuest(@Session() session: UserSession) {
		return implement(v1.session.inviteSessionGuest).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.inviteSessionGuest(qlegal, input)
		})
	}

	@Implement(v1.session.correctSessionGuestInviteEmail)
	async correctSessionGuestInviteEmail(@Session() session: UserSession) {
		return implement(v1.session.correctSessionGuestInviteEmail).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.correctSessionGuestInviteEmail(qlegal, input)
			}
		)
	}

	@Implement(v1.session.getHybridSignerSetup)
	async getHybridSignerSetup(@Session() session: UserSession) {
		return implement(v1.session.getHybridSignerSetup).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.hybridSignerSetup.getSetup(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.saveHybridSignerSetup)
	async saveHybridSignerSetup(@Session() session: UserSession) {
		return implement(v1.session.saveHybridSignerSetup).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.hybridSignerSetup.saveSetup(qlegal, input)
		})
	}

	@Implement(v1.session.updateInSessionSignerAppearance)
	async updateInSessionSignerAppearance(@Session() session: UserSession) {
		return implement(v1.session.updateInSessionSignerAppearance).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.hybridSignerSetup.updateInSessionSignerAppearance(qlegal, input)
			}
		)
	}

	@Implement(v1.session.extendIenSessionDuration)
	async extendIenSessionDuration(@Session() session: UserSession) {
		return implement(v1.session.extendIenSessionDuration).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.extendIenSessionDuration(qlegal, input)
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

	@Implement(v1.session.startRecording)
	async startRecording(@Session() session: UserSession) {
		return implement(v1.session.startRecording).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.startServerRecording(qlegal, input.id)
		})
	}

	@Implement(v1.session.stopRecording)
	async stopRecording(@Session() session: UserSession) {
		return implement(v1.session.stopRecording).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.stopServerRecording(qlegal, input.id)
		})
	}

	@Implement(v1.session.pauseMeeting)
	async pauseMeeting(@Session() session: UserSession) {
		return implement(v1.session.pauseMeeting).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.pauseMeeting(qlegal, input.id)
		})
	}

	@Implement(v1.session.resumeMeeting)
	async resumeMeeting(@Session() session: UserSession) {
		return implement(v1.session.resumeMeeting).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.resumeMeeting(qlegal, input.id)
		})
	}

	@Implement(v1.session.createClientExtensionRequest)
	async createClientExtensionRequest(@Session() session: UserSession) {
		return implement(v1.session.createClientExtensionRequest).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.createClientExtensionRequest(
					qlegal,
					input.appointmentId,
					input.idempotencyKey
				)
			}
		)
	}

	@Implement(v1.session.rejectClientExtensionRequest)
	async rejectClientExtensionRequest(@Session() session: UserSession) {
		return implement(v1.session.rejectClientExtensionRequest).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rejectClientExtensionRequest(qlegal, input.appointmentId)
			}
		)
	}

	@Implement(v1.session.readUnfinishedExtensionChoice)
	async readUnfinishedExtensionChoice(@Session() session: UserSession) {
		return implement(v1.session.readUnfinishedExtensionChoice).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.readUnfinishedExtensionChoice(qlegal, input.appointmentId)
			}
		)
	}

	@Implement(v1.session.approveUnfinishedClientExtension)
	async approveUnfinishedClientExtension(@Session() session: UserSession) {
		return implement(v1.session.approveUnfinishedClientExtension).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.approveUnfinishedClientExtension(qlegal, input.appointmentId)
			}
		)
	}

	@Implement(v1.session.grantEnpFaultMeetingExtension)
	async grantEnpFaultMeetingExtension(@Session() session: UserSession) {
		return implement(v1.session.grantEnpFaultMeetingExtension).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.grantEnpFaultMeetingExtension(qlegal, input.appointmentId, {
					reason: input.reason,
					idempotencyKey: input.idempotencyKey,
				})
			}
		)
	}

	@Implement(v1.session.switchPendingExtensionToEnpFault)
	async switchPendingExtensionToEnpFault(@Session() session: UserSession) {
		return implement(v1.session.switchPendingExtensionToEnpFault).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.switchPendingExtensionToEnpFault(qlegal, input.appointmentId, {
					reason: input.reason,
					idempotencyKey: input.idempotencyKey,
				})
			}
		)
	}

	@Implement(v1.session.syncMeetingTimeBlock)
	async syncMeetingTimeBlock(@Session() session: UserSession) {
		return implement(v1.session.syncMeetingTimeBlock).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.syncMeetingTimeBlock(qlegal, input.appointmentId, {
				confirmExtension: input.confirmExtension === true,
				confirmCashReceived: input.confirmCashReceived === true,
				externalPayment: input.externalPayment,
			})
		})
	}

	@Implement(v1.session.listMeetingSignerParticipants)
	async listMeetingSignerParticipants(@Session() session: UserSession) {
		return implement(v1.session.listMeetingSignerParticipants).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.listMeetingSignerParticipants(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.getMeetingEnpKycId)
	async getMeetingEnpKycId(@Session() session: UserSession) {
		return implement(v1.session.getMeetingEnpKycId).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.getMeetingEnpKycId(qlegal, input.meetingId)
		})
	}

	@Implement(v1.session.getMeetingClientKycId)
	async getMeetingClientKycId(@Session() session: UserSession) {
		return implement(v1.session.getMeetingClientKycId).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.getMeetingClientKycId(
				qlegal,
				input.meetingId,
				input.documentId
			)
		})
	}

	@Implement(v1.session.listMeetingDocumentSignerAssignments)
	async listMeetingDocumentSignerAssignments(@Session() session: UserSession) {
		return implement(v1.session.listMeetingDocumentSignerAssignments).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.listMeetingDocumentSignerAssignments(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.setMeetingDocumentSigners)
	async setMeetingDocumentSigners(@Session() session: UserSession) {
		return implement(v1.session.setMeetingDocumentSigners).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.setMeetingDocumentSigners(
				qlegal,
				input.meetingId,
				input.documentId,
				input.signers
			)
		})
	}

	@Implement(v1.session.reorderMeetingDocumentSigners)
	async reorderMeetingDocumentSigners(@Session() session: UserSession) {
		return implement(v1.session.reorderMeetingDocumentSigners).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.reorderMeetingDocumentSigners(
					qlegal,
					input.meetingId,
					input.documentId,
					input.pendingSignerUserIds
				)
			}
		)
	}

	@Implement(v1.session.restartMeetingDocumentSigning)
	async restartMeetingDocumentSigning(@Session() session: UserSession) {
		return implement(v1.session.restartMeetingDocumentSigning).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.restartMeetingDocumentSigning(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.listMeetingDocumentSigners)
	async listMeetingDocumentSigners(@Session() session: UserSession) {
		return implement(v1.session.listMeetingDocumentSigners).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.listMeetingDocumentSigners(
				qlegal,
				input.meetingId,
				input.documentId
			)
		})
	}

	@Implement(v1.session.initiateMeetingSigning)
	async initiateMeetingSigning(@Session() session: UserSession) {
		return implement(v1.session.initiateMeetingSigning).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.initiateMeetingSigning(
				qlegal,
				input.meetingId,
				input.documentId,
				input.email,
				input.projectUuid
			)
		})
	}

	@Implement(v1.session.generateMeetingDocumentSignLink)
	async generateMeetingDocumentSignLink(@Session() session: UserSession) {
		return implement(v1.session.generateMeetingDocumentSignLink).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.generateMeetingDocumentSignLink(
					qlegal,
					input.meetingId,
					input.documentId,
					input.signerEmail
				)
			}
		)
	}

	@Implement(v1.session.generateMeetingDocumentPlotLink)
	async generateMeetingDocumentPlotLink(@Session() session: UserSession) {
		return implement(v1.session.generateMeetingDocumentPlotLink).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.generateMeetingDocumentPlotLink(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.markMeetingDocumentPlotComplete)
	async markMeetingDocumentPlotComplete(@Session() session: UserSession) {
		return implement(v1.session.markMeetingDocumentPlotComplete).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.markMeetingDocumentPlotComplete(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.syncMeetingDocumentPlotStatus)
	async syncMeetingDocumentPlotStatus(@Session() session: UserSession) {
		return implement(v1.session.syncMeetingDocumentPlotStatus).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingSigners.syncMeetingDocumentPlotStatus(
					qlegal,
					input.meetingId,
					input.documentId
				)
			}
		)
	}

	@Implement(v1.session.markSignedForCurrentUser)
	async markSignedForCurrentUser(@Session() session: UserSession) {
		return implement(v1.session.markSignedForCurrentUser).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingSigners.markSignedForCurrentUser(qlegal, input.meetingId, input.documentId)
		})
	}

	@Implement(v1.session.getMeetingEnbSigningStatus)
	async getMeetingEnbSigningStatus(@Session() session: UserSession) {
		return implement(v1.session.getMeetingEnbSigningStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingEnbSigning.getStatus(qlegal, input.meetingId)
		})
	}

	@Implement(v1.session.startMeetingEnbSigning)
	async startMeetingEnbSigning(@Session() session: UserSession) {
		return implement(v1.session.startMeetingEnbSigning).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingEnbSigning.startEnbSigning(qlegal, input.meetingId)
		})
	}

	@Implement(v1.session.listMeetingEnbSignatureRequests)
	async listMeetingEnbSignatureRequests(@Session() session: UserSession) {
		return implement(v1.session.listMeetingEnbSignatureRequests).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.meetingEnbSigning.listRequests(qlegal, input.meetingId)
			}
		)
	}

	@Implement(v1.session.signMeetingEnbEntry)
	async signMeetingEnbEntry(@Session() session: UserSession) {
		return implement(v1.session.signMeetingEnbEntry).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.meetingEnbSigning.signEntry(qlegal, input)
		})
	}

	@Implement(v1.session.getSignerQueue)
	async getSignerQueue(@Session() session: UserSession) {
		return implement(v1.session.getSignerQueue).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.getSnapshot(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.joinSignerWaiting)
	async joinSignerWaiting(@Session() session: UserSession) {
		return implement(v1.session.joinSignerWaiting).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.joinWaiting(qlegal, input.appointmentId)
		})
	}

	@Implement(v1.session.callNextSigner)
	async callNextSigner(@Session() session: UserSession) {
		return implement(v1.session.callNextSigner).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.callNext(qlegal, input.appointmentId, input.idempotencyKey)
		})
	}

	@Implement(v1.session.markSignerNoShow)
	async markSignerNoShow(@Session() session: UserSession) {
		return implement(v1.session.markSignerNoShow).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.markNoShowOrSkip(
				qlegal,
				input.appointmentId,
				input.signerUserId,
				"no_show"
			)
		})
	}

	@Implement(v1.session.skipSigner)
	async skipSigner(@Session() session: UserSession) {
		return implement(v1.session.skipSigner).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.markNoShowOrSkip(
				qlegal,
				input.appointmentId,
				input.signerUserId,
				"skipped"
			)
		})
	}

	@Implement(v1.session.confirmSignerConnected)
	async confirmSignerConnected(@Session() session: UserSession) {
		return implement(v1.session.confirmSignerConnected).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.signerQueue.confirmConnected(qlegal, input.appointmentId)
		})
	}
}
