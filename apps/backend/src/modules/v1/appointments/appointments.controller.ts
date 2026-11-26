import { Controller, Req, UseGuards } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import {
	qlegalSessionFallback,
	type QlegalSessionContext,
} from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { Roles } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

import { IenAttestationService } from "../ien-attestation/ien-attestation.service"
import { AppointmentsService } from "./appointments.service"
import { RecordingAccessExtensionService } from "./recording-access-extension.service"

function readQlegal(context: unknown): QlegalSessionContext | null {
	return (context as { qlegal: QlegalSessionContext | null }).qlegal
}

/** Guests stay anonymous; signed-in users still get session when oRPC `context.qlegal` is null. */
function readOptionalQlegal(context: unknown, req: Request): QlegalSessionContext | null {
	return readQlegal(context) ?? req.qlegalSessionContext ?? null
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
	const qlegal = readQlegal(context) ?? req?.qlegalSessionContext ?? null
	if (!qlegal?.userId) {
		// Fallback for requests where middleware/context hydration races or is absent.
		return qlegalSessionFallback({
			userId: session.user!.id,
			sessionId: "unknown",
			role: "none",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		})
	}
	if (qlegal.userId !== session.user!.id) {
		throw new ORPCError("FORBIDDEN", {
			message: "Session context does not match authenticated user",
		})
	}
	return qlegal
}

@Controller()
export class AppointmentsController {
	constructor(
		private readonly service: AppointmentsService,
		private readonly ienAttestation: IenAttestationService,
		private readonly recordingAccessExtensions: RecordingAccessExtensionService
	) {}

	@AllowAnonymous()
	@Implement(v1.appointment.searchDirectory)
	async searchDirectory(@Req() req: Request) {
		return implement(v1.appointment.searchDirectory).handler(async ({ input, context }) => {
			return this.service.searchDirectory(input, readOptionalQlegal(context, req))
		})
	}

	@AllowAnonymous()
	@Implement(v1.appointment.listEnpOpenSlots)
	async listEnpOpenSlots(@Req() req: Request) {
		return implement(v1.appointment.listEnpOpenSlots).handler(async ({ input, context }) => {
			return this.service.listEnpOpenSlots(readOptionalQlegal(context, req), input)
		})
	}

	@Implement(v1.appointment.listMyEnpBusyHolds)
	async listMyEnpBusyHolds(@Req() req: Request, @Session() session: UserSession) {
		requireAuthSession(session)
		return implement(v1.appointment.listMyEnpBusyHolds).handler(async ({ input, context }) => {
			return this.service.listMyEnpBusyHolds(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.appointment.listEnpBusyHolds)
	async listEnpBusyHolds(@Req() req: Request, @Session() session: UserSession) {
		requireAuthSession(session)
		return implement(v1.appointment.listEnpBusyHolds).handler(async ({ input, context }) => {
			return this.service.listEnpBusyHolds(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.appointment.getMyEnpAvailability)
	async getMyEnpAvailability(@Req() req: Request, @Session() session: UserSession) {
		requireAuthSession(session)
		return implement(v1.appointment.getMyEnpAvailability).handler(async ({ input, context }) => {
			return this.service.getMyEnpAvailability(resolveQlegalContext(context, session, req), input)
		})
	}

	@Implement(v1.appointment.updateMyEnpAvailability)
	async updateMyEnpAvailability(@Req() req: Request, @Session() session: UserSession) {
		requireAuthSession(session)
		return implement(v1.appointment.updateMyEnpAvailability).handler(async ({ input, context }) => {
			return this.service.updateMyEnpAvailability(
				resolveQlegalContext(context, session, req),
				input
			)
		})
	}

	@AllowAnonymous()
	@Implement(v1.appointment.resolveBookingInvite)
	async resolveBookingInvite(@Req() req: Request) {
		return implement(v1.appointment.resolveBookingInvite).handler(async ({ input, context }) => {
			return this.service.resolveBookingInvite(input.token, readOptionalQlegal(context, req))
		})
	}

	@Implement(v1.appointment.rotateBookingInvite)
	async rotateBookingInvite(@Session() session: UserSession) {
		return implement(v1.appointment.rotateBookingInvite).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.rotateBookingInvite(qlegal)
		})
	}

	@Implement(v1.appointment.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.appointment.list).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session, req)
			return this.service.list(qlegal, input ?? { page: 1, limit: 10 })
		})
	}

	@Implement(v1.appointment.listPendingPrincipalIenQuicksign)
	async listPendingPrincipalIenQuicksign(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.appointment.listPendingPrincipalIenQuicksign).handler(
			async ({ context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session, req)
				return this.service.listPendingPrincipalIenQuicksign(qlegal)
			}
		)
	}

	@Implement(v1.appointment.listAllMeetingRecordings)
	async listAllMeetingRecordings(@Session() session: UserSession) {
		return implement(v1.appointment.listAllMeetingRecordings).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listAllMeetingRecordings(qlegal)
		})
	}

	@Implement(v1.appointment.get)
	async get(@Session() session: UserSession) {
		return implement(v1.appointment.get).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getOne(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.listAttachments)
	async listAttachments(@Session() session: UserSession) {
		return implement(v1.appointment.listAttachments).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listAttachments(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.listBookedDocumentTypes)
	async listBookedDocumentTypes(@Session() session: UserSession) {
		return implement(v1.appointment.listBookedDocumentTypes).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listBookedDocumentTypes(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.getDocumentTypeOverview)
	async getDocumentTypeOverview(@Session() session: UserSession) {
		return implement(v1.appointment.getDocumentTypeOverview).handler(async ({ context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getDocumentTypeOverview(qlegal)
		})
	}

	@Implement(v1.appointment.listMeetingRecordings)
	async listMeetingRecordings(@Session() session: UserSession) {
		return implement(v1.appointment.listMeetingRecordings).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listMeetingRecordings(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.linkMeetingDocument)
	async linkMeetingDocument(@Session() session: UserSession) {
		return implement(v1.appointment.linkMeetingDocument).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.linkMeetingDocument(qlegal, input.id, {
				fileObjectId: input.fileObjectId,
				documentName: input.documentName,
				documentType: input.documentType,
				enpDocumentTypeId: input.enpDocumentTypeId,
				feePhp: input.feePhp,
				feeRemarks: input.feeRemarks,
			})
		})
	}

	@Implement(v1.appointment.createMeetingDocumentProject)
	async createMeetingDocumentProject(@Session() session: UserSession) {
		return implement(v1.appointment.createMeetingDocumentProject).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.createMeetingDocumentProject(qlegal, input.id, {
					fileObjectId: input.fileObjectId,
					feePhp: input.feePhp,
					feeRemarks: input.feeRemarks,
					documentPassword: input.documentPassword,
				})
			}
		)
	}

	@Implement(v1.appointment.updateMeetingDocumentFee)
	async updateMeetingDocumentFee(@Session() session: UserSession) {
		return implement(v1.appointment.updateMeetingDocumentFee).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.updateMeetingDocumentFee(
					qlegal,
					input.id,
					input.fileObjectId,
					input.feePhp,
					input.feeRemarks
				)
			}
		)
	}

	@Implement(v1.appointment.deleteMeetingDocument)
	async deleteMeetingDocument(@Session() session: UserSession) {
		return implement(v1.appointment.deleteMeetingDocument).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.deleteMeetingDocument(qlegal, input.id, input.fileObjectId)
		})
	}

	@Implement(v1.appointment.linkMeetingRecording)
	async linkMeetingRecording(@Session() session: UserSession) {
		return implement(v1.appointment.linkMeetingRecording).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.linkMeetingRecording(qlegal, input.id, {
				fileObjectId: input.fileObjectId,
				fileName: input.fileName,
			})
		})
	}

	@Implement(v1.appointment.deleteMeetingRecording)
	async deleteMeetingRecording(@Session() session: UserSession) {
		return implement(v1.appointment.deleteMeetingRecording).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.deleteMeetingRecording(qlegal, input.id, input.fileObjectId)
		})
	}

	@Implement(v1.appointment.getSigningScreenShareStatus)
	async getSigningScreenShareStatus(@Session() session: UserSession) {
		return implement(v1.appointment.getSigningScreenShareStatus).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.getSigningScreenShareStatus(input, qlegal)
			}
		)
	}

	@Implement(v1.appointment.acknowledgeSigningScreenShare)
	async acknowledgeSigningScreenShare(@Session() session: UserSession) {
		return implement(v1.appointment.acknowledgeSigningScreenShare).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.acknowledgeSigningScreenShare(input, qlegal)
			}
		)
	}

	@Implement(v1.appointment.getMeetingPaymentStatus)
	async getMeetingPaymentStatus(@Session() session: UserSession) {
		return implement(v1.appointment.getMeetingPaymentStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getMeetingPaymentStatus(qlegal, String(input.id), input.paymentOptionCode)
		})
	}

	@Implement(v1.appointment.listMeetingPaymentBrands)
	async listMeetingPaymentBrands(@Session() session: UserSession) {
		return implement(v1.appointment.listMeetingPaymentBrands).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.listMeetingPaymentBrands(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.createMeetingPayment)
	async createMeetingPayment(@Session() session: UserSession) {
		return implement(v1.appointment.createMeetingPayment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			const paymentOptionCode =
				typeof input.paymentOptionCode === "string" ? input.paymentOptionCode : undefined
			return this.service.createMeetingPayment(qlegal, String(input.id), paymentOptionCode)
		})
	}

	@Implement(v1.appointment.simulateMeetingPayment)
	async simulateMeetingPayment(@Session() session: UserSession) {
		return implement(v1.appointment.simulateMeetingPayment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.simulateMeetingPayment(qlegal, String(input.id))
		})
	}

	@Implement(v1.appointment.create)
	async create(@Session() session: UserSession) {
		return implement(v1.appointment.create).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.create(qlegal, input)
		})
	}

	@Implement(v1.appointment.updateStatus)
	async updateStatus(@Session() session: UserSession) {
		return implement(v1.appointment.updateStatus).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.updateStatus(
				qlegal,
				input.id,
				input.status,
				input.declineReason,
				input.reasonCode
			)
		})
	}

	@Implement(v1.appointment.rescheduleIenSignerSlots)
	async rescheduleIenSignerSlots(@Session() session: UserSession) {
		return implement(v1.appointment.rescheduleIenSignerSlots).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rescheduleIenSignerSlots(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.rescheduleRenSignerSlots)
	async rescheduleRenSignerSlots(@Session() session: UserSession) {
		return implement(v1.appointment.rescheduleRenSignerSlots).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rescheduleRenSignerSlots(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.clientReschedule)
	async clientReschedule(@Session() session: UserSession) {
		return implement(v1.appointment.clientReschedule).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.beginClientReschedule(qlegal, input)
		})
	}

	@Implement(v1.appointment.rescheduleConsultation)
	async rescheduleConsultation(@Session() session: UserSession) {
		return implement(v1.appointment.rescheduleConsultation).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.rescheduleConsultation(qlegal, input)
		})
	}

	@Implement(v1.appointment.listEdstDocuments)
	async listEdstDocuments(@Session() session: UserSession) {
		return implement(v1.appointment.listEdstDocuments).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.listEdstDocuments(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.updateDocumentEdst)
	async updateDocumentEdst(@Session() session: UserSession) {
		return implement(v1.appointment.updateDocumentEdst).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.updateDocumentEdst(qlegal, input)
		})
	}

	@Implement(v1.appointment.sendBookingQuote)
	async sendBookingQuote(@Session() session: UserSession) {
		return implement(v1.appointment.sendBookingQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.sendBookingQuote(qlegal, input)
		})
	}

	@Implement(v1.appointment.selectBookingQuotePaymentChannel)
	async selectBookingQuotePaymentChannel(@Session() session: UserSession) {
		return implement(v1.appointment.selectBookingQuotePaymentChannel).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.selectBookingQuotePaymentChannel(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.acceptBookingQuote)
	async acceptBookingQuote(@Session() session: UserSession) {
		return implement(v1.appointment.acceptBookingQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.acceptBookingQuote(qlegal, input)
		})
	}

	@Implement(v1.appointment.getBookingQuotePaymentStatus)
	async getBookingQuotePaymentStatus(@Session() session: UserSession) {
		return implement(v1.appointment.getBookingQuotePaymentStatus).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.getBookingQuotePaymentStatus(
					qlegal,
					String(input.id),
					input.paymentOptionCode,
					input.syncFromRemote,
					input.tlpeTransactionId
				)
			}
		)
	}

	@Implement(v1.appointment.submitExternalQuotePayment)
	async submitExternalQuotePayment(@Session() session: UserSession) {
		return implement(v1.appointment.submitExternalQuotePayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.submitExternalQuotePayment(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.createRenExtensionCashPayment)
	async createRenExtensionCashPayment(@Session() session: UserSession) {
		return implement(v1.appointment.createRenExtensionCashPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.createRenExtensionCashPayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.confirmRenExtensionCashPayment)
	async confirmRenExtensionCashPayment(@Session() session: UserSession) {
		return implement(v1.appointment.confirmRenExtensionCashPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.confirmRenExtensionCashPayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.rejectRenExtensionCashPayment)
	async rejectRenExtensionCashPayment(@Session() session: UserSession) {
		return implement(v1.appointment.rejectRenExtensionCashPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rejectRenExtensionCashPayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.createRenExtensionExternalPayment)
	async createRenExtensionExternalPayment(@Session() session: UserSession) {
		return implement(v1.appointment.createRenExtensionExternalPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.createRenExtensionExternalPayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.submitRenExtensionExternalProof)
	async submitRenExtensionExternalProof(@Session() session: UserSession) {
		return implement(v1.appointment.submitRenExtensionExternalProof).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.submitRenExtensionExternalProof(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.confirmRenExtensionExternalPayment)
	async confirmRenExtensionExternalPayment(@Session() session: UserSession) {
		return implement(v1.appointment.confirmRenExtensionExternalPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.confirmRenExtensionExternalPayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.rejectRenExtensionExternalPayment)
	async rejectRenExtensionExternalPayment(@Session() session: UserSession) {
		return implement(v1.appointment.rejectRenExtensionExternalPayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rejectRenExtensionExternalPayment(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.confirmExternalQuotePayment)
	async confirmExternalQuotePayment(@Session() session: UserSession) {
		return implement(v1.appointment.confirmExternalQuotePayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.confirmExternalQuotePayment(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.rejectExternalQuotePayment)
	async rejectExternalQuotePayment(@Session() session: UserSession) {
		return implement(v1.appointment.rejectExternalQuotePayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.rejectExternalQuotePayment(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.setQuotePaymentDeadline)
	async setQuotePaymentDeadline(@Session() session: UserSession) {
		return implement(v1.appointment.setQuotePaymentDeadline).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.setQuotePaymentDeadline(qlegal, input)
		})
	}

	@Implement(v1.appointment.getExternalQuotePaymentProofUrl)
	async getExternalQuotePaymentProofUrl(@Session() session: UserSession) {
		return implement(v1.appointment.getExternalQuotePaymentProofUrl).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.getExternalQuotePaymentProofUrl(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.getBookingQuotePaymentBrands)
	async getBookingQuotePaymentBrands(@Session() session: UserSession) {
		return implement(v1.appointment.getBookingQuotePaymentBrands).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.listBookingQuotePaymentBrands(qlegal, String(input.id))
			}
		)
	}

	@Implement(v1.appointment.createBookingQuotePayment)
	async createBookingQuotePayment(@Session() session: UserSession) {
		return implement(v1.appointment.createBookingQuotePayment).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				const paymentOptionCode =
					typeof input.paymentOptionCode === "string" ? input.paymentOptionCode : undefined
				return this.service.createBookingQuotePayment(qlegal, String(input.id), paymentOptionCode)
			}
		)
	}

	@Implement(v1.appointment.visaSrcIdentityLookup)
	async visaSrcIdentityLookup(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcIdentityLookup).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.visaSrcIdentityLookup(qlegal, String(input.id), input.email)
		})
	}

	@Implement(v1.appointment.visaSrcInitiateValidation)
	async visaSrcInitiateValidation(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcInitiateValidation).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.visaSrcInitiateValidation(qlegal, String(input.id), {
					email: input.email,
					idLookupSessionId: input.idLookupSessionId,
				})
			}
		)
	}

	@Implement(v1.appointment.visaSrcCompleteValidation)
	async visaSrcCompleteValidation(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcCompleteValidation).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.visaSrcCompleteValidation(qlegal, String(input.id), {
					idValidationSessionId: input.idValidationSessionId,
					otp: input.otp,
				})
			}
		)
	}

	@Implement(v1.appointment.visaSrcPrepareProfile)
	async visaSrcPrepareProfile(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcPrepareProfile).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.visaSrcPrepareProfile(qlegal, String(input.id), {
				srcCorrelationId: input.srcCorrelationId,
				idToken: input.idToken,
			})
		})
	}

	@Implement(v1.appointment.visaSrcEnrollCard)
	async visaSrcEnrollCard(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcEnrollCard).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.visaSrcEnrollCard(qlegal, String(input.id), {
				intentId: input.intentId,
				srcCorrelationId: input.srcCorrelationId,
				email: input.email,
				card: input.card,
				acceptedTerms: input.acceptedTerms,
			})
		})
	}

	@Implement(v1.appointment.visaSrcCheckout)
	async visaSrcCheckout(@Session() session: UserSession) {
		return implement(v1.appointment.visaSrcCheckout).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.visaSrcCheckout(qlegal, String(input.id), {
				intentId: input.intentId,
				srcCorrelationId: input.srcCorrelationId,
				srcDigitalCardId: input.srcDigitalCardId,
				assuranceData: input.assuranceData,
			})
		})
	}

	@Implement(v1.appointment.completeVisaSrcPayment)
	async completeVisaSrcPayment(@Session() session: UserSession) {
		return implement(v1.appointment.completeVisaSrcPayment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.completeVisaSrcPayment(qlegal, String(input.id), {
				intentId: input.intentId,
				srcCorrelationId: input.srcCorrelationId,
				checkoutPayload: input.checkoutPayload,
				srcDigitalCardId: input.srcDigitalCardId,
				maskedPanLastFour: input.maskedPanLastFour,
				assuranceData: input.assuranceData,
			})
		})
	}

	@Implement(v1.appointment.declineBookingQuote)
	async declineBookingQuote(@Session() session: UserSession) {
		return implement(v1.appointment.declineBookingQuote).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.declineBookingQuote(qlegal, input)
		})
	}

	@Implement(v1.appointment.cancelAppointment)
	async cancelAppointment(@Session() session: UserSession) {
		return implement(v1.appointment.cancelAppointment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.cancelAppointment(qlegal, input)
		})
	}

	@Implement(v1.appointment.publishIenToNotarialBook)
	async publishIenToNotarialBook(@Session() session: UserSession) {
		return implement(v1.appointment.publishIenToNotarialBook).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.service.publishIenToNotarialBookForEnp(qlegal, input.id)
			}
		)
	}

	@Implement(v1.appointment.applyClientNoShow)
	async applyClientNoShow(@Session() session: UserSession) {
		return implement(v1.appointment.applyClientNoShow).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.applyClientNoShow(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.applyEnpNoShow)
	async applyEnpNoShow(@Session() session: UserSession) {
		return implement(v1.appointment.applyEnpNoShow).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.applyEnpNoShow(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.getClientCancelPreview)
	async getClientCancelPreview(@Session() session: UserSession) {
		return implement(v1.appointment.getClientCancelPreview).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.getClientCancelPreview(qlegal, input.id)
		})
	}

	@Implement(v1.appointment.acceptEnpReassignment)
	async acceptEnpReassignment(@Session() session: UserSession) {
		return implement(v1.appointment.acceptEnpReassignment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.acceptEnpReassignment(qlegal, input)
		})
	}

	@Implement(v1.appointment.denyEnpReassignment)
	async denyEnpReassignment(@Session() session: UserSession) {
		return implement(v1.appointment.denyEnpReassignment).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.service.denyEnpReassignment(qlegal, input)
		})
	}

	@Implement(v1.appointment.recordIenAttestation)
	async recordIenAttestation(@Session() session: UserSession) {
		return implement(v1.appointment.recordIenAttestation).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.ienAttestation.recordAppointmentAttestation(
				qlegal,
				input.id,
				input.documentFileId,
				input.role,
				input.signerCount,
				input.principalCapacity,
				input.acknowledgmentText
			)
		})
	}

	@Implement(v1.appointment.listIenAttestations)
	async listIenAttestations(@Session() session: UserSession) {
		return implement(v1.appointment.listIenAttestations).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.ienAttestation.listForAppointmentDocument(qlegal, input.id, input.documentFileId)
		})
	}

	@Implement(v1.appointment.previewIenAttestation)
	async previewIenAttestation(@Session() session: UserSession) {
		return implement(v1.appointment.previewIenAttestation).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.ienAttestation.previewAppointmentAttestation(
				qlegal,
				input.id,
				input.documentFileId,
				input.role,
				input.signingMode,
				input.signerCount,
				input.principalCapacity
			)
		})
	}

	@Implement(v1.appointment.resolveIenSignUrl)
	async resolveIenSignUrl(@Session() session: UserSession) {
		return implement(v1.appointment.resolveIenSignUrl).handler(async ({ input, context }) => {
			requireAuthSession(session)
			const qlegal = resolveQlegalContext(context, session)
			return this.ienAttestation.resolveSignUrl(qlegal, input.id, input.documentFileId, input.role)
		})
	}

	@Implement(v1.appointment.createRecordingAccessExtension)
	async createRecordingAccessExtension(@Session() session: UserSession) {
		return implement(v1.appointment.createRecordingAccessExtension).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.create(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.submitRecordingAccessExtensionProof)
	async submitRecordingAccessExtensionProof(@Session() session: UserSession) {
		return implement(v1.appointment.submitRecordingAccessExtensionProof).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.submitProof(qlegal, input)
			}
		)
	}

	@Implement(v1.appointment.cancelRecordingAccessExtension)
	async cancelRecordingAccessExtension(@Session() session: UserSession) {
		return implement(v1.appointment.cancelRecordingAccessExtension).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.cancel(qlegal, input.paymentIntentId)
			}
		)
	}

	@Implement(v1.appointment.listMyRecordingAccessExtensions)
	async listMyRecordingAccessExtensions(@Session() session: UserSession) {
		return implement(v1.appointment.listMyRecordingAccessExtensions).handler(
			async ({ context }) => {
				requireAuthSession(session)
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.listMine(qlegal)
			}
		)
	}

	@Implement(v1.appointment.getRecordingAccessExtensionProofUrl)
	async getRecordingAccessExtensionProofUrl(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.appointment.getRecordingAccessExtensionProofUrl).handler(
			async ({ input, context }) => {
				requireAuthSession(session)
				// Pass `req` so OpenAPI handlers that see `context.qlegal: null` still get
				// admin/super_admin from Nest middleware (otherwise View proof 404s as "none").
				const qlegal = resolveQlegalContext(context, session, req)
				return this.recordingAccessExtensions.getProofUrl(qlegal, input.paymentIntentId)
			}
		)
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	@Implement(v1.appointment.adminListRecordingAccessExtensions)
	async adminListRecordingAccessExtensions() {
		return implement(v1.appointment.adminListRecordingAccessExtensions).handler(
			async ({ input }) => {
				return this.recordingAccessExtensions.adminList(input)
			}
		)
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	@Implement(v1.appointment.adminConfirmRecordingAccessExtension)
	async adminConfirmRecordingAccessExtension(@Session() session: UserSession) {
		return implement(v1.appointment.adminConfirmRecordingAccessExtension).handler(
			async ({ input, context }) => {
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.adminConfirm(
					input.paymentIntentId,
					qlegal.userId
				)
			}
		)
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	@Implement(v1.appointment.adminRejectRecordingAccessExtension)
	async adminRejectRecordingAccessExtension(@Session() session: UserSession) {
		return implement(v1.appointment.adminRejectRecordingAccessExtension).handler(
			async ({ input, context }) => {
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.adminReject(
					input.paymentIntentId,
					input.reason,
					qlegal.userId
				)
			}
		)
	}

	@UseGuards(QlegalSessionGuard, RoleGuard)
	@Roles("admin", "super_admin")
	@Implement(v1.appointment.adminMarkRecordingAccessExtensionRefunded)
	async adminMarkRecordingAccessExtensionRefunded(@Session() session: UserSession) {
		return implement(v1.appointment.adminMarkRecordingAccessExtensionRefunded).handler(
			async ({ input, context }) => {
				const qlegal = resolveQlegalContext(context, session)
				return this.recordingAccessExtensions.adminMarkRefunded(
					input.paymentIntentId,
					qlegal.userId
				)
			}
		)
	}
}
