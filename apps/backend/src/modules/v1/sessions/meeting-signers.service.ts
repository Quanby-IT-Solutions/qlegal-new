import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import type { Response } from "express"

import {
	defaultSignerAppearance,
	signerUsesVideoMeeting,
	type DocoChainSignLinkResult,
	type InitiateMeetingSigningResult,
	type ListMeetingDocumentSignerAssignmentsResult,
	type ListMeetingDocumentSignersResult,
	type MarkMeetingDocumentPlotCompleteResult,
	type MarkSignedForCurrentUserResult,
	type MeetingClientKycId,
	type MeetingDocumentPlotLinkResult,
	type MeetingEnpKycId,
	type MeetingSignerParticipant,
	type SyncMeetingDocumentPlotStatusResult,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	sessionRoomGuestInvites,
	sessionRoomGuests,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { createDoconchainProjectWithEnbStamp } from "@/services/doconchain/create-doconchain-project-with-enb-stamp"
import {
	DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE,
	DOCONCHAIN_SIGNATURE_NOT_FINISHED_MESSAGE,
	DoconchainAdapterService,
	isDoconchainEnvelopeDeclined,
	isDoconchainProjectCompleted,
	isDoconchainSignerDeclined,
	isDoconchainSignerFinished,
	resolvePreSignedNotarySignedAt,
} from "@/services/doconchain/doconchain-adapter.service"
import { isDoconchainProjectStillDraft } from "@/services/doconchain/doconchain-project-details"
import {
	DoconchainProjectProvisionService,
	resolveDoconchainDocumentPassword,
} from "@/services/doconchain/doconchain-project-provision.service"
import {
	doconchainProjectPlotLinkNeedsRecreate,
	generateDoconchainPlotLink,
	isDoconchainPlotLinkRecreateWorthyError,
	isDoconchainProjectAlreadySentError,
	mintPresignedDoconchainAccessLink,
} from "@/services/doconchain/generate-plot-link"
import {
	assertDoconchainProjectReadyForSigning,
	generateDoconchainSignLink,
} from "@/services/doconchain/generate-sign-link"
import {
	DocusignEsignService,
	type DocusignEnvelopeSigner,
} from "@/services/docusign/docusign-esign.service"
import { isDocusignEnvelopeAlreadySent } from "@/services/docusign/lib/envelope-status"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { docusignEmbeddedReturnUrl, env, usesDocusignForLiveSigning } from "@/config/env.config"
import { assertMeetingParticipantAccess } from "@/modules/v1/appointments/lib/meeting-participation"
import { assertMeetingNotarizedPdfViewAllowed } from "@/modules/v1/appointments/lib/meeting-payment-gates"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { EventsService } from "@/modules/v1/events/events.service"
import {
	emitInvitationReceived,
	selectNewlyInvitedSignerUserIds,
} from "@/modules/v1/sessions/lib/invitation-received"
import { FilesService } from "@/modules/v1/files/files.service"
import type { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import { completePreSignedDocumentSigning } from "@/modules/v1/quicksign/lib/complete-pre-signed-document-signing"
import { ensureReviewFileQuicksignLink } from "@/modules/v1/quicksign/lib/ensure-review-quicksign-link"
import {
	ienLivePartySignersFromQuicksign,
	listPendingIenLivePartySigners,
} from "@/modules/v1/quicksign/lib/ien-live-signing-gates"
import {
	ensurePreSignedMeetingQuicksignRow,
	isPreSignedMeetingDocument,
} from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import {
	presignedHasDoconchainProject,
	presignedRequiresEnpDoconchainSigning,
} from "@/modules/v1/quicksign/lib/resolve-quicksign-signing-mode"
import type { QuicksignService } from "@/modules/v1/quicksign/quicksign.service"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { canPrepareMeetingSigning } from "@/modules/v1/sessions/lib/can-prepare-meeting-signing"
import { getMeetingClientKycIdForEnp } from "@/modules/v1/sessions/lib/meeting-client-kyc-id"
import { getMeetingEnpKycIdForParticipant } from "@/modules/v1/sessions/lib/meeting-enp-kyc-id"
import {
	isPendingInviteSignerUserId,
	pendingInviteSignerParticipants,
	type GuestInviteForSignerList,
} from "@/modules/v1/sessions/lib/pending-invite-signer-participants"
import {
	findSignerSlotScheduledAt,
	formatSignerScheduleNotOpenMessage,
	isSignerScheduleWindowOpen,
} from "@/modules/v1/sessions/lib/signer-schedule-window"
import {
	hasCapturedInPersonPresence,
	hasFreshEnpPresenceAnchor,
	isPresenceGateOpenForUser,
} from "@/modules/v1/sessions/session-presence.service"

import { ESIGN_SIGNATURE_NOT_FINISHED_MESSAGE } from "./lib/esign-signature-messages"
import { MeetingEnbSigningService } from "./meeting-enb-signing.service"

type MeetingSignerRole = "notary" | "principal" | "witness"
type SignerAppearanceMode = "in_person" | "remote"
type QuicksignSignerPersistRow = {
	firstName: string
	lastName: string
	email: string
	role: "principal" | "witness" | "notary"
	sequenceOrder: number
	signedAt?: Date | null
}

/** Breaks circular import with quicksign.service.ts at module load time. */
const lazyQuicksignService = () =>
	require("../quicksign/quicksign.service")
		.QuicksignService as typeof import("../quicksign/quicksign.service").QuicksignService

/** Breaks circular import with ien-attestation.service.ts at module load time. */
const lazyIenAttestationService = () =>
	require("../ien-attestation/ien-attestation.service")
		.IenAttestationService as typeof import("../ien-attestation/ien-attestation.service").IenAttestationService

@Injectable()
export class MeetingSignersService {
	private readonly log = new Logger(MeetingSignersService.name)
	/** Avoid blocking listMeetingDocumentSigners on DocOnChain when polls/refetches arrive in bursts. */
	private readonly dcSignerSyncThrottleMs = 8_000
	private readonly lastDcSignerSyncAt = new Map<string, number>()
	/** Skip recreate storms when DocOnChain keeps creating is_api_integration=0 projects. */
	private readonly apiIntegrationCreateFailureCooldownMs = 90_000
	private readonly lastApiIntegrationCreateFailureAt = new Map<string, number>()
	/** Fire background notarized delivery/archive once per QuickSign project (poll-safe). */
	private readonly completedBackgroundJobsScheduled = new Set<string>()
	/** Registry act sync calls DocOnChain several times — run it once per completed project, off the request path. */
	private readonly registrySyncInflight = new Set<string>()
	private readonly registrySyncDone = new Set<string>()
	private readonly registrySyncRetryMs = 60_000
	private readonly lastRegistrySyncAt = new Map<string, number>()
	private readonly plotLinkInflight = new Map<
		string,
		Promise<{ plotLink: string; projectUuid: string }>
	>()
	/** In-memory DocOnChain decline flags for the current process (repopulated on each sync). */
	private readonly dcDeclinedDocs = new Set<string>()

	constructor(
		private readonly dc: DoconchainAdapterService,
		private readonly doconchainProvision: DoconchainProjectProvisionService,
		private readonly docusign: DocusignEsignService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly files: FilesService,
		private readonly events: EventsService,
		@Inject(forwardRef(lazyIenAttestationService))
		private readonly ienAttestation: IenAttestationService,
		private readonly registry: RegistryService,
		@Inject(forwardRef(lazyQuicksignService))
		private readonly quicksign: QuicksignService,
		private readonly meetingEnbSigning: MeetingEnbSigningService
	) {}

	private isDcSignerSyncThrottled(appointmentId: string, documentId: string): boolean {
		const key = `${appointmentId}:${documentId}`
		const last = this.lastDcSignerSyncAt.get(key) ?? 0
		return Date.now() - last < this.dcSignerSyncThrottleMs
	}

	private markDcSignerSyncRan(appointmentId: string, documentId: string): void {
		this.lastDcSignerSyncAt.set(`${appointmentId}:${documentId}`, Date.now())
	}

	private async meetingDoconchainProjectNeedsPlotRecreate(
		projectUuid: string,
		enpEmail: string
	): Promise<boolean> {
		return doconchainProjectPlotLinkNeedsRecreate(this.dc, { projectUuid, enpEmail })
	}

	private scheduleProgressiveEnbSync(appointmentId: string, documentFileObjectId: string) {
		void this.meetingEnbSigning
			.syncProgressiveEnbAfterDocumentSigning(appointmentId, documentFileObjectId)
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB sync appointment=${appointmentId} doc=${documentFileObjectId}: ${msg.slice(0, 200)}`
				)
			})
	}

	async listMeetingSignerParticipants(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingSignerParticipant[]> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)

		const guestIds = room?.id
			? (
					await db
						.select({ userId: sessionRoomGuests.userId })
						.from(sessionRoomGuests)
						.where(eq(sessionRoomGuests.sessionRoomId, room.id))
				).map(g => g.userId)
			: []

		const inviteRows = room?.id ? await this.loadGuestInviteRows(room.id) : []
		const invitedGuestIds = await this.resolveInvitedGuestUserIdsFromRows(inviteRows)

		const inviteRoleByUserId = new Map<string, "principal" | "witness">()
		const inviteRoleByEmail = new Map<string, "principal" | "witness">()
		const inviteAppearanceByUserId = new Map<string, SignerAppearanceMode>()
		const inviteAppearanceByEmail = new Map<string, SignerAppearanceMode>()
		for (const row of inviteRows) {
			const role =
				row.intendedRole === "principal" || row.intendedRole === "witness" ? row.intendedRole : null
			if (role) {
				inviteRoleByEmail.set(row.inviteeEmail.trim().toLowerCase(), role)
				if (row.inviteeUserId) inviteRoleByUserId.set(row.inviteeUserId, role)
			}
			const appearance =
				row.appearanceMode === "in_person" || row.appearanceMode === "remote"
					? row.appearanceMode
					: null
			if (appearance) {
				inviteAppearanceByEmail.set(row.inviteeEmail.trim().toLowerCase(), appearance)
				if (row.inviteeUserId) inviteAppearanceByUserId.set(row.inviteeUserId, appearance)
			}
		}

		const userIds = [...new Set([apt.enpUserId, apt.clientUserId, ...guestIds, ...invitedGuestIds])]
		const emails = await this.loadEmails(userIds)
		const names = await this.loadDisplayNames(userIds)

		const out: MeetingSignerParticipant[] = []
		for (const userId of userIds) {
			const email = emails.get(userId)
			if (!email) continue
			let role: MeetingSignerParticipant["role"] = "guest_signer"
			if (userId === apt.enpUserId) role = "enp"
			else if (userId === apt.clientUserId) role = "client"
			const intendedSignerRole =
				inviteRoleByUserId.get(userId) ??
				inviteRoleByEmail.get(email.trim().toLowerCase()) ??
				(role === "client" ? ("principal" as const) : undefined)
			const appearanceMode =
				inviteAppearanceByUserId.get(userId) ??
				inviteAppearanceByEmail.get(email.trim().toLowerCase()) ??
				(apt.sessionMode === "hybrid"
					? defaultSignerAppearance({
							sessionMode: "hybrid",
							isAppointmentClient: userId === apt.clientUserId,
							isEnp: userId === apt.enpUserId,
							clientPreferredAppearance: apt.clientAppearanceMode,
						})
					: undefined)
			out.push({
				userId,
				displayName: names.get(userId) ?? "Participant",
				email,
				role,
				...(intendedSignerRole ? { intendedSignerRole } : {}),
				...(appearanceMode ? { appearanceMode } : {}),
			})
		}

		const existingEmailsLower = new Set(out.map(p => p.email.trim().toLowerCase()))
		out.push(
			...pendingInviteSignerParticipants({
				existingEmailsLower,
				invites: inviteRows,
				sessionMode: apt.sessionMode,
			})
		)
		return out
	}

	async listMeetingDocumentSignerAssignments(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<ListMeetingDocumentSignerAssignmentsResult> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const rows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingOrder: meetingSignatureRequests.signingOrder,
				appearanceMode: meetingSignatureRequests.appearanceMode,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		return {
			signers: rows.map(r => ({
				userId: r.signerUserId,
				role: r.signerRole as MeetingSignerRole,
				signingOrder: r.signingOrder,
				appearanceMode:
					r.appearanceMode === "in_person" || r.appearanceMode === "remote"
						? r.appearanceMode
						: null,
			})),
		}
	}

	async setMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		signers: { userId: string; role: MeetingSignerRole; appearanceMode?: SignerAppearanceMode }[],
		options?: {
			preservePlottedProject?: boolean
			quicksignSignerRows?: QuicksignSignerPersistRow[]
		}
	): Promise<ListMeetingDocumentSignerAssignmentsResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
		if (
			!(await canPrepareMeetingSigning({
				appointmentStatus: apt.status,
				actorUserId: ctx.userId,
				enpUserId: apt.enpUserId,
			}))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Signer assignment is only allowed during an active session, or by an assigned secretary after the booking is confirmed",
			})
		}

		await this.assertDocumentOnAppointment(apt.id, documentId)

		const [apptDoc] = await db
			.select({
				expectedSessionSignerCount: appointmentDocuments.expectedSessionSignerCount,
				sessionSignerRoles: appointmentDocuments.sessionSignerRoles,
			})
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, apt.id),
					eq(appointmentDocuments.fileObjectId, documentId)
				)
			)
			.limit(1)

		let qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
		if (!qs?.id) {
			await ensurePreSignedMeetingQuicksignRow(apt.enpUserId, apt.id, documentId)
			qs = (await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)) ?? qs
		}

		let maxSigners = Math.max(
			2,
			apptDoc?.expectedSessionSignerCount ?? apt.expectedSessionSignerCount ?? 2
		)
		const quote = qs?.id ? await this.quicksign.resolveSessionSignerQuoteForProject(qs.id) : null
		if (quote) {
			maxSigners = Math.max(maxSigners, quote.expectedSessionSignerCount)
			const storedCount = apptDoc?.expectedSessionSignerCount ?? 0
			if (!apptDoc || storedCount < quote.expectedSessionSignerCount) {
				await db
					.update(appointmentDocuments)
					.set({
						expectedSessionSignerCount: quote.expectedSessionSignerCount,
						sessionSignerRoles: quote.sessionSignerRoles,
					})
					.where(
						and(
							eq(appointmentDocuments.appointmentId, apt.id),
							eq(appointmentDocuments.fileObjectId, documentId)
						)
					)
			}
			if (quote.expectedSessionSignerCount > (apt.expectedSessionSignerCount ?? 2)) {
				await db
					.update(appointments)
					.set({
						expectedSessionSignerCount: quote.expectedSessionSignerCount,
						sessionSignerRoles: quote.sessionSignerRoles,
						updatedAt: new Date(),
					})
					.where(eq(appointments.id, apt.id))
			}
		}

		const existingSignerRows = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
		if (existingSignerRows.length > 0) {
			const existingSignerIds = new Set(existingSignerRows.map(r => r.signerUserId))
			for (const s of signers) {
				if (!existingSignerIds.has(s.userId)) {
					throw new ORPCError("BAD_REQUEST", {
						message:
							"You cannot add signers during the session. Signer count was set when you sent the quote.",
					})
				}
			}
		}

		const isPreSigned = qs?.id
			? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
			: await isPreSignedMeetingDocument(apt.id, documentId)
		if (!isPreSigned && !qs?.doconchainProjectUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Initiate the signing process for this document before assigning signers",
			})
		}
		if (!qs?.id) {
			throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
		}
		const quicksignProject = qs
		const hadPlotted = Boolean(quicksignProject.plotCompletedAt)

		const participants = await this.listMeetingSignerParticipants(ctx, meetingId)
		const participantIds = new Set(participants.filter(p => !p.pendingJoin).map(p => p.userId))
		/**
		 * Remote / hybrid-remote require LiveKit (or invite) participation before assignment.
		 * Pure IEN and hybrid in-person parties skip the video room — assign from the roster
		 * like IEN when they have an account.
		 */
		for (const s of signers) {
			if (isPendingInviteSignerUserId(s.userId)) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"That invitee must join (or have an account) before they can be assigned as a signer",
				})
			}
			const appearanceForGate: SignerAppearanceMode | undefined =
				s.appearanceMode === "in_person" || s.appearanceMode === "remote"
					? s.appearanceMode
					: apt.sessionMode === "hybrid"
						? defaultSignerAppearance({
								sessionMode: "hybrid",
								isAppointmentClient: s.userId === apt.clientUserId,
								clientPreferredAppearance: apt.clientAppearanceMode,
							})
						: undefined
			const needsLiveJoin = signerUsesVideoMeeting(apt.sessionMode, appearanceForGate)
			if (needsLiveJoin && !participantIds.has(s.userId)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "All signers must be meeting participants",
				})
			}
		}

		const nonEnp = signers.filter(s => s.userId !== apt.enpUserId)
		const preSignedEnpOnly =
			isPreSigned && presignedHasDoconchainProject(quicksignProject) && nonEnp.length === 0
		if (nonEnp.length === 0 && !preSignedEnpOnly) {
			throw new ORPCError("BAD_REQUEST", {
				message: "At least one signer besides the ENP (notary) is required",
			})
		}

		// Pre-signed DocOnChain projects only list the ENP, but the appointment client is still the
		// principal who attests before sealing and signs the ENB pad afterwards.
		const preSignedClientPrincipalId =
			preSignedEnpOnly && apt.clientUserId && apt.clientUserId !== apt.enpUserId
				? apt.clientUserId
				: null

		// ENP/notary always signs last — ignore client-provided notarial order.
		const orderedSigners = preSignedEnpOnly
			? [
					...(preSignedClientPrincipalId
						? [
								{
									userId: preSignedClientPrincipalId,
									role: "principal" as MeetingSignerRole,
									appearanceMode: undefined as SignerAppearanceMode | undefined,
								},
							]
						: []),
					{
						userId: apt.enpUserId,
						role: "notary" as MeetingSignerRole,
						appearanceMode: undefined as SignerAppearanceMode | undefined,
					},
				]
			: [
					...nonEnp.map(s => ({
						userId: s.userId,
						role: (s.role === "witness" ? "witness" : "principal") as MeetingSignerRole,
						appearanceMode: s.appearanceMode,
					})),
					{
						userId: apt.enpUserId,
						role: "notary" as MeetingSignerRole,
						appearanceMode: undefined as SignerAppearanceMode | undefined,
					},
				]

		if (orderedSigners.length > maxSigners) {
			throw new ORPCError("BAD_REQUEST", {
				message: `This document allows up to ${maxSigners} signers (set when you sent the quote).`,
			})
		}

		const userMeta = await this.loadSignerUserMeta(orderedSigners.map(s => s.userId))
		for (const s of orderedSigners) {
			if (!userMeta.has(s.userId)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Each signer must have a profile with email before assignment",
				})
			}
		}

		if (!isPreSigned) {
			const projectUuid = quicksignProject.doconchainProjectUuid?.trim()
			if (!projectUuid) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Initiate the signing process for this document before assigning signers",
				})
			}
		}

		const now = new Date()
		/** Read before the delete below: who already held a signature request anywhere on this appointment. */
		const previousSignerRows = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, apt.id))
		await db
			.delete(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)

		let order = 1
		const roleOccurrence = new Map<MeetingSignerRole, number>()
		for (const s of orderedSigners) {
			const role: MeetingSignerRole =
				s.userId === apt.enpUserId
					? "notary"
					: s.role === "witness"
						? "witness"
						: s.role === "notary"
							? "notary"
							: "principal"
			/** Pre-signed paper docs: parties do not sign on DocOnChain — mark them ready for ENB. */
			const preSignedPartyAlreadySigned =
				isPreSigned && (role === "principal" || role === "witness") && s.userId !== apt.enpUserId
			const appearanceMode =
				role === "notary"
					? null
					: s.appearanceMode === "in_person" || s.appearanceMode === "remote"
						? s.appearanceMode
						: apt.sessionMode === "hybrid"
							? defaultSignerAppearance({
									sessionMode: "hybrid",
									isAppointmentClient: s.userId === apt.clientUserId,
									clientPreferredAppearance: apt.clientAppearanceMode,
								})
							: null
			const occurrenceIndex = roleOccurrence.get(role) ?? 0
			roleOccurrence.set(role, occurrenceIndex + 1)
			const slotIso = findSignerSlotScheduledAt({
				slots: apt.sessionSignerSlots,
				role,
				occurrenceIndex,
			})
			const scheduledAt = slotIso
				? new Date(slotIso)
				: apt.kind === "quicksign" && apt.sessionMode === "in_person"
					? apt.scheduledAt
					: null
			await db.insert(meetingSignatureRequests).values({
				appointmentId: apt.id,
				documentFileObjectId: documentId,
				signerUserId: s.userId,
				signerRole: role,
				appearanceMode,
				signingOrder: order,
				status: preSignedPartyAlreadySigned ? "signed" : "pending",
				signedAt: preSignedPartyAlreadySigned ? now : null,
				scheduledAt: scheduledAt && !Number.isNaN(scheduledAt.getTime()) ? scheduledAt : null,
				createdAt: now,
				updatedAt: now,
			})
			order += 1
		}

		await db.delete(quicksignSigners).where(eq(quicksignSigners.projectId, quicksignProject.id))

		const signerRowsToPersist: QuicksignSignerPersistRow[] = options?.quicksignSignerRows?.length
			? [...options.quicksignSignerRows].sort((a, b) => a.sequenceOrder - b.sequenceOrder)
			: orderedSigners.flatMap(s => {
					const meta = userMeta.get(s.userId)
					if (!meta) return []
					const role: "principal" | "witness" | "notary" =
						s.userId === apt.enpUserId
							? "notary"
							: s.role === "witness"
								? "witness"
								: s.role === "notary"
									? "notary"
									: "principal"
					return [
						{
							firstName: meta.firstName,
							lastName: meta.lastName,
							email: meta.email,
							role,
							sequenceOrder: 0,
							signedAt: isPreSigned && role !== "notary" ? now : null,
						},
					]
				})

		let quicksignOrder = 1
		for (const s of signerRowsToPersist) {
			await db.insert(quicksignSigners).values({
				projectId: quicksignProject.id,
				firstName: s.firstName,
				lastName: s.lastName,
				email: s.email,
				role: s.role,
				sequenceOrder: s.sequenceOrder > 0 ? s.sequenceOrder : quicksignOrder,
				signedAt: s.signedAt ?? null,
				createdAt: now,
				updatedAt: now,
			})
			quicksignOrder += 1
		}

		this.log.debug(
			`setMeetingDocumentSigners appointment=${apt.id} document=${documentId} count=${orderedSigners.length}`
		)

		if (!isPreSigned && hadPlotted && options?.preservePlottedProject) {
			const projectUuid = quicksignProject.doconchainProjectUuid?.trim()
			if (!projectUuid) {
				throw new ORPCError("BAD_REQUEST", {
					message: "E-sign project is required before sending signing links",
				})
			}
			// DocuSign: recipients were already set/sent at plot time — do not call DocOnChain.
			if (!usesDocusignForLiveSigning(quicksignProject.signingMode)) {
				const signersForDc = orderedSigners.map(s => ({
					userId: s.userId,
					role: s.role as MeetingSignerRole,
				}))
				try {
					await this.syncDoconchainProjectSigners({
						enpUserId: apt.enpUserId,
						projectUuid,
						signers: signersForDc,
						userMeta,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					throw new ORPCError("BAD_REQUEST", {
						message: `Could not register signers in DocOnChain: ${msg.slice(0, 240)}`,
					})
				}
			}
			await db
				.update(quicksignProjects)
				.set({
					status: "pending_signatures",
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, quicksignProject.id))
		} else if (!isPreSigned) {
			await db
				.update(quicksignProjects)
				.set({
					plotCompletedAt: null,
					status: "draft",
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, quicksignProject.id))

			if (hadPlotted) {
				try {
					await this.recreateDraftDoconchainProjectForMeetingDocument({
						apt,
						documentId,
						qsId: quicksignProject.id,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					throw new ORPCError("BAD_REQUEST", {
						message: `Could not reset DocOnChain project for re-plotting: ${msg.slice(0, 240)}`,
					})
				}
			}
		}

		if (isPreSigned && !presignedHasDoconchainProject(quicksignProject)) {
			await completePreSignedDocumentSigning({
				projectId: quicksignProject.id,
				appointmentId: apt.id,
				documentFileId: documentId,
			})
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: new Date(),
					onlyFileObjectId: documentId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Registry act sync after pre-signed assign skipped: ${msg.slice(0, 200)}`)
			}
		}

		await this.emitMeetingSigningUpdated(apt.id, documentId)
		emitInvitationReceived(
			this.events,
			apt.id,
			selectNewlyInvitedSignerUserIds({
				previousSignerUserIds: previousSignerRows.map(r => r.signerUserId),
				nextSignerUserIds: orderedSigners.map(s => s.userId),
				excludeUserIds: [apt.enpUserId],
			})
		)
		this.scheduleProgressiveEnbSync(apt.id, documentId)

		return this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
	}

	async listMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		opts?: { awaitDoconchainSync?: boolean }
	): Promise<ListMeetingDocumentSignersResult> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		const [, initialQs] = await Promise.all([
			this.assertDocumentOnAppointment(apt.id, documentId),
			this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id),
		])
		let qs = initialQs

		if (qs && presignedHasDoconchainProject(qs)) {
			await this.backfillMeetingSignatureRequestsIfMissing(
				apt.id,
				documentId,
				apt.enpUserId,
				apt.clientUserId
			)
		}

		const countQsSigners = async (projectId: string | undefined) =>
			projectId
				? (
						await db
							.select({ id: quicksignSigners.id })
							.from(quicksignSigners)
							.where(eq(quicksignSigners.projectId, projectId))
					).length
				: 0

		const loadSignatureRows = () =>
			db
				.select({
					signerUserId: meetingSignatureRequests.signerUserId,
					signerRole: meetingSignatureRequests.signerRole,
					signingOrder: meetingSignatureRequests.signingOrder,
					status: meetingSignatureRequests.status,
					signedAt: meetingSignatureRequests.signedAt,
					appearanceMode: meetingSignatureRequests.appearanceMode,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, documentId)
					)
				)
				.orderBy(asc(meetingSignatureRequests.signingOrder))

		const [isPreSigned, initialRows, initialQsSignerCount, enp] = await Promise.all([
			qs?.id
				? this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
				: isPreSignedMeetingDocument(apt.id, documentId),
			loadSignatureRows(),
			countQsSigners(qs?.id),
			this.loadEnpRow(apt.enpUserId),
		])
		let rows = initialRows
		let qsSignerCount = initialQsSignerCount
		const resolvedSigningMode = qs?.signingMode ?? (isPreSigned ? "pre_signed" : "live")
		const projectUuid = qs?.doconchainProjectUuid?.trim()
		const declineKey = `${apt.id}:${documentId}`

		if (
			opts?.awaitDoconchainSync &&
			projectUuid &&
			(apt.status === "in_session" || apt.status === "confirmed") &&
			// DocuSign used to be excluded here, which left nothing to discover a
			// signature: the provider pushes nothing (F-10), and the websocket event is
			// emitted *by* this sync, so with no sync there was no event either. The ENP
			// sat on "waiting on others" until some unrelated refetch happened to run.
			// Throttled rather than excluded, so a burst of polls costs one vendor read.
			!this.isDcSignerSyncThrottled(apt.id, documentId)
		) {
			if (enp?.email) {
				this.markDcSignerSyncRan(apt.id, documentId)
				const quicksignProjectId = qs?.id
				const preSignedForSync = isPreSigned
				await this.syncMeetingSignaturesFromDoconchain(
					apt.id,
					documentId,
					projectUuid,
					enp.email,
					apt.enpUserId
				)
				if (quicksignProjectId && !preSignedForSync && !this.dcDeclinedDocs.has(declineKey)) {
					try {
						await this.quicksign.sendSequentialIenInvitesIfDue(quicksignProjectId)
					} catch (e) {
						const msg = e instanceof Error ? e.message : String(e)
						this.log.warn(
							`Sequential IEN signing invites after meeting signer sync: ${msg.slice(0, 200)}`
						)
					}
				}
				const [freshRows, freshQs] = await Promise.all([
					loadSignatureRows(),
					this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id),
				])
				rows = freshRows
				qs = freshQs ?? qs
				qsSignerCount = await countQsSigners(qs?.id)
			}
		}

		const userIds = rows.map(r => r.signerUserId)
		const [emails, names] = await Promise.all([
			this.loadEmails(userIds),
			this.loadDisplayNames(userIds),
		])

		let currentAssigned = false
		const signers = rows.map(r => {
			const signed = r.status === "signed"
			let status: "signed" | "current" | "waiting" = "waiting"
			if (signed) status = "signed"
			else if (!currentAssigned) {
				const priorUnsigned = rows.some(
					p => p.signingOrder < r.signingOrder && p.status !== "signed"
				)
				if (!priorUnsigned) {
					status = "current"
					currentAssigned = true
				}
			}
			const lookedUpEmail = emails.get(r.signerUserId)?.trim() ?? ""
			const role: MeetingSignerRole =
				r.signerRole === "witness"
					? "witness"
					: r.signerRole === "principal"
						? "principal"
						: "notary"
			return {
				userId: r.signerUserId,
				email: lookedUpEmail || `missing-email-${r.signerUserId}`,
				displayName: names.get(r.signerUserId) ?? "Signer",
				sequence: r.signingOrder,
				role,
				signedAt: r.signedAt ? r.signedAt.toISOString() : null,
				status,
				appearanceMode:
					r.appearanceMode === "in_person" || r.appearanceMode === "remote"
						? r.appearanceMode
						: null,
			}
		})

		const signedCount = signers.filter(s => s.status === "signed").length
		const totalCount = signers.length
		const doconchainDeclined = this.dcDeclinedDocs.has(declineKey)
		const enpForCompletion = enp
		const partiesComplete =
			!isPreSigned &&
			qs?.id &&
			apt.kind === "quicksign" &&
			apt.sessionMode === "in_person" &&
			enpForCompletion?.email
				? await this.areIenLiveNonNotaryPartiesComplete(
						apt.id,
						documentId,
						apt.enpUserId,
						enpForCompletion.email
					)
				: true
		const completed =
			!doconchainDeclined && totalCount > 0 && signedCount === totalCount && partiesComplete

		// Do not resolve vault PDF URLs here — that blocks the meeting UI. View/Download use
		// GET …/notarized-pdf on demand; background job copies the sealed file into our storage.
		const notarizedDocumentUrl: string | null = null

		if (completed && qs?.id && !doconchainDeclined) {
			const quicksignProjectId = qs.id
			// REN meeting: all signers done in meeting_signature_requests — mark the linked
			// DocOnChain project complete (not the standalone IEN QuickSign queue).
			if (qs.status !== "completed") {
				const now = new Date()
				await db
					.update(quicksignProjects)
					.set({ status: "completed", completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, qs.id))
				const [refreshedQs] = await db
					.select(this.quicksignProjectSelectFields)
					.from(quicksignProjects)
					.where(eq(quicksignProjects.id, qs.id))
					.limit(1)
				if (refreshedQs) qs = refreshedQs
			}

			if (!qs.notarizedPdfEmailedAt) {
				// Keep re-arming until emailed — sealed PDF often lags; do not one-shot forever.
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(quicksignProjectId)
			}
			if (!this.completedBackgroundJobsScheduled.has(quicksignProjectId)) {
				this.completedBackgroundJobsScheduled.add(quicksignProjectId)
				this.notarizedArchive.scheduleArchiveToS3(quicksignProjectId)
			}
		}

		const notarizationStatus = qs?.status ?? null
		const notarizedStoredInDb = Boolean(qs?.notarizedFileObjectId?.trim())
		const notarizedPdfReady = notarizedStoredInDb || qs?.status === "completed"

		// **What this endpoint actually answered.** The meeting UI hides `Plot Signature
		// Fields` on `plotCompletedAt` alone, so when the button will not go away there are
		// only three possibilities: the client never asked, the server answered null, or the
		// client got a timestamp and rendered the button anyway. Nothing distinguished them
		// from outside — this endpoint logged nothing at all — and each has a different fix.
		this.log.debug(
			`listMeetingDocumentSigners appointment=${apt.id} document=${documentId} ` +
				`project=${qs?.id ? `${qs.id.slice(0, 8)}…` : "none"} ` +
				`plotCompletedAt=${qs?.plotCompletedAt?.toISOString() ?? "null"} ` +
				`signers=${signers.length} completed=${completed} sync=${opts?.awaitDoconchainSync === true}`
		)

		return {
			signers,
			persistedSignerCount: qsSignerCount,
			signedCount,
			totalCount,
			completed,
			plotCompletedAt: qs?.plotCompletedAt?.toISOString() ?? null,
			doconchainProjectUuid: qs?.doconchainProjectUuid?.trim() ?? null,
			signingMode: resolvedSigningMode,
			notarizedDocumentUrl,
			notarizationStatus,
			notarizedStoredInDb,
			notarizedPdfReady,
			documentPassword: qs?.documentPassword?.trim() || null,
			doconchainDeclined,
		}
	}

	/**
	 * Resolves a sealed PDF HTTPS URL from DocOnChain using only the persisted create-project id
	 * (`quicksign_projects.doconchainProjectUuid`). Vault list row `uuid` is resolved at runtime — never stored.
	 */
	private async resolveNotarizedDocumentUrlForMeeting(
		enpUserId: string,
		projectUuid: string,
		quicksignProjectId: string,
		currentStatus: typeof quicksignProjects.$inferSelect.status,
		opts?: { deepVaultScan?: boolean }
	): Promise<string | null> {
		const enp = await this.loadEnpRow(enpUserId)
		if (!enp?.email) return null

		try {
			const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })

			let url = await this.dc.fetchSignedPdfUrlFromProjectFast({ token, projectUuid })
			if (!url?.startsWith("http")) {
				const vault = await this.dc.resolveVaultNotarizedPdf({
					token,
					projectUuid,
					maxVaultListPages: opts?.deepVaultScan ? undefined : 3,
				})
				if (vault.outcome === "ok" && vault.signedPdfUrl?.startsWith("http")) {
					url = vault.signedPdfUrl
				}
			}

			if (!url?.startsWith("http")) return null

			if (currentStatus !== "completed") {
				const now = new Date()
				await db
					.update(quicksignProjects)
					.set({ status: "completed", completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, quicksignProjectId))
			}

			return url
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(
				`resolveNotarizedDocumentUrlForMeeting project=${projectUuid.slice(0, 8)}…: ${msg.slice(0, 160)}`
			)
			return null
		}
	}

	/**
	 * Pull the latest signature state for every document on an appointment, from
	 * whichever provider owns it.
	 *
	 * Signature state only advances when something asks: there is no provider
	 * webhook yet (F-10), so `meeting_signature_requests` is updated by the meeting
	 * screen polling. Ending a session is therefore a race — an ENP who ends
	 * promptly after the last party signs can beat the poll, leaving the requests
	 * unsigned, the QuickSign project not marked completed, and no registry act
	 * written. Ending a meeting now refreshes first so completion depends on the
	 * provider's state rather than on a poll having happened to land.
	 */
	async refreshMeetingSignaturesFromProvider(
		appointmentId: string,
		enpUserId: string
	): Promise<void> {
		const docRows = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))

		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim()
		if (!enpEmail) return

		for (const doc of docRows) {
			try {
				const qs = await this.loadQuicksignProjectForDocument(
					enpUserId,
					doc.fileObjectId,
					appointmentId
				)
				const projectUuid = qs?.doconchainProjectUuid?.trim()
				if (!projectUuid) continue
				await this.syncMeetingSignaturesFromDoconchain(
					appointmentId,
					doc.fileObjectId,
					projectUuid,
					enpEmail,
					enpUserId
				)
			} catch (e) {
				// Best effort: a provider that is briefly unreachable must not block the
				// ENP from ending the session.
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`Signature refresh on meeting end skipped document=${doc.fileObjectId}: ${msg.slice(0, 160)}`
				)
			}
		}
	}

	private async syncMeetingSignaturesFromDoconchain(
		appointmentId: string,
		documentFileId: string,
		projectUuid: string,
		enpEmail: string,
		enpUserId: string
	): Promise<boolean> {
		const qsRow = await this.loadQuicksignProjectForDocument(
			enpUserId,
			documentFileId,
			appointmentId
		)
		if (usesDocusignForLiveSigning(qsRow?.signingMode)) {
			return this.syncMeetingSignaturesFromDocusign(
				appointmentId,
				documentFileId,
				projectUuid,
				enpUserId
			)
		}

		try {
			const token = await this.dc.getAccessToken(enpEmail, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			const details = await this.dc.getProjectDetails({ token, projectUuid, bypassCache: true })
			if (!details?.signers.length) return false

			const declineKey = `${appointmentId}:${documentFileId}`
			if (isDoconchainEnvelopeDeclined(details)) {
				this.dcDeclinedDocs.add(declineKey)
				await this.revertMeetingSignaturesAfterDoconchainDecline({
					appointmentId,
					documentFileId,
					qsId: qsRow?.id ?? null,
					plotCompletedAt: qsRow?.plotCompletedAt ?? null,
				})
				return false
			}
			this.dcDeclinedDocs.delete(declineKey)

			const [apt] = await db
				.select({ confirmedAt: appointments.confirmedAt, createdAt: appointments.createdAt })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			const isPreSignedEnpDc = qsRow ? presignedHasDoconchainProject(qsRow) : false
			const preSignedEnpLiveSign = qsRow ? presignedRequiresEnpDoconchainSigning(qsRow) : false
			const sessionStartedAt = apt?.confirmedAt ?? apt?.createdAt ?? null

			const reqRows = await db
				.select({
					id: meetingSignatureRequests.id,
					signerUserId: meetingSignatureRequests.signerUserId,
					signerRole: meetingSignatureRequests.signerRole,
					status: meetingSignatureRequests.status,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
					)
				)

			const now = new Date()
			let anyNewlySigned = false
			const partiesComplete = await this.areIenLiveNonNotaryPartiesComplete(
				appointmentId,
				documentFileId,
				enpUserId,
				enpEmail
			)
			for (const row of reqRows) {
				const [user] = await db
					.select({ email: users.email })
					.from(users)
					.where(eq(users.id, row.signerUserId))
					.limit(1)
				const emailNorm = user?.email?.trim().toLowerCase()
				if (!emailNorm) continue

				const dcSigner = details.signers.find(s => s.email.trim().toLowerCase() === emailNorm)
				if (row.status === "signed") continue

				if (isPreSignedEnpDc && row.signerRole === "principal") {
					continue
				}

				if (isPreSignedEnpDc && row.signerRole === "notary") {
					if (isDoconchainSignerDeclined(dcSigner?.status)) continue
					if (!qsRow?.plotCompletedAt || !sessionStartedAt) continue
					const acceptedSignedAt = resolvePreSignedNotarySignedAt({
						sessionStartedAt,
						plotCompletedAt: qsRow.plotCompletedAt,
						dcSigner,
						details,
					})
					if (!acceptedSignedAt) continue

					await db
						.update(meetingSignatureRequests)
						.set({ status: "signed", signedAt: acceptedSignedAt, updatedAt: now })
						.where(eq(meetingSignatureRequests.id, row.id))
					anyNewlySigned = true
					continue
				}

				if (row.signerRole === "notary" && !partiesComplete) {
					continue
				}

				if (!dcSigner || !isDoconchainSignerFinished(dcSigner)) continue

				await db
					.update(meetingSignatureRequests)
					.set({ status: "signed", signedAt: dcSigner.signedAt ?? now, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, row.id))
				anyNewlySigned = true
			}

			if (qsRow && (preSignedEnpLiveSign || isPreSignedEnpDc)) {
				await this.repairPrematurePreSignedEnpLocalCompletion(
					qsRow,
					appointmentId,
					documentFileId,
					enpUserId
				)
			}

			if (anyNewlySigned) {
				this.scheduleProgressiveEnbSync(appointmentId, documentFileId)
				void this.emitMeetingSigningUpdated(appointmentId, documentFileId)
			}

			const projectComplete =
				isDoconchainProjectCompleted(details) && (isPreSignedEnpDc || partiesComplete)
			if (anyNewlySigned || projectComplete) {
				void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(appointmentId).catch(e => {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`IEN finalize after DocOnChain sync appointment=${appointmentId}: ${msg.slice(0, 200)}`
					)
				})
			}

			return projectComplete
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(`Meeting DC signer sync skipped: ${msg.slice(0, 160)}`)
			return false
		}
	}

	async revertMeetingSignaturesAfterDoconchainDecline(args: {
		appointmentId: string
		documentFileId: string
		qsId: string | null
		plotCompletedAt: Date | null
	}): Promise<void> {
		const now = new Date()
		await db
			.update(meetingSignatureRequests)
			.set({ status: "pending", signedAt: null, updatedAt: now })
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentFileId)
				)
			)

		if (args.qsId) {
			const nextStatus = args.plotCompletedAt ? "pending_signatures" : "draft"
			await db
				.update(quicksignProjects)
				.set({ status: nextStatus, completedAt: null, updatedAt: now })
				.where(eq(quicksignProjects.id, args.qsId))
			await db
				.update(quicksignSigners)
				.set({ signedAt: null, updatedAt: now })
				.where(eq(quicksignSigners.projectId, args.qsId))
			this.completedBackgroundJobsScheduled.delete(args.qsId)
		}

		await this.emitMeetingSigningUpdated(args.appointmentId, args.documentFileId)
		this.log.warn(
			`DocOnChain envelope declined — reverted local signatures appointment=${args.appointmentId} document=${args.documentFileId}`
		)
	}

	private async loadDoconchainDetailsForMeeting(enpEmail: string, projectUuid: string) {
		const token = await this.dc.getAccessToken(enpEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		return this.dc.getProjectDetails({ token, projectUuid, bypassCache: true })
	}

	private async assertDoconchainEnvelopeNotDeclined(args: {
		appointmentId: string
		documentId: string
		projectUuid: string
		enpEmail: string
		qsId: string | null
		plotCompletedAt: Date | null
	}): Promise<NonNullable<Awaited<ReturnType<DoconchainAdapterService["getProjectDetails"]>>>> {
		const details = await this.loadDoconchainDetailsForMeeting(args.enpEmail, args.projectUuid)
		if (!details) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not load this document from DocOnChain. Try again.",
			})
		}
		const declineKey = `${args.appointmentId}:${args.documentId}`
		if (isDoconchainEnvelopeDeclined(details)) {
			this.dcDeclinedDocs.add(declineKey)
			await this.revertMeetingSignaturesAfterDoconchainDecline({
				appointmentId: args.appointmentId,
				documentFileId: args.documentId,
				qsId: args.qsId,
				plotCompletedAt: args.plotCompletedAt,
			})
			throw new ORPCError("BAD_REQUEST", { message: DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE })
		}
		this.dcDeclinedDocs.delete(declineKey)
		return details
	}

	private async throwIfDoconchainEnvelopeDeclined(args: {
		appointmentId: string
		documentId: string
		projectUuid: string
		enpEmail: string
		qsId: string | null
		plotCompletedAt: Date | null
	}): Promise<void> {
		try {
			const details = await this.loadDoconchainDetailsForMeeting(args.enpEmail, args.projectUuid)
			if (!details) return
			if (!isDoconchainEnvelopeDeclined(details)) {
				this.dcDeclinedDocs.delete(`${args.appointmentId}:${args.documentId}`)
				return
			}
			this.dcDeclinedDocs.add(`${args.appointmentId}:${args.documentId}`)
			await this.revertMeetingSignaturesAfterDoconchainDecline({
				appointmentId: args.appointmentId,
				documentFileId: args.documentId,
				qsId: args.qsId,
				plotCompletedAt: args.plotCompletedAt,
			})
			throw new ORPCError("BAD_REQUEST", { message: DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE })
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(`DocOnChain decline check skipped: ${msg.slice(0, 160)}`)
		}
	}

	private async assertDoconchainAllowsMarkSigned(args: {
		appointmentId: string
		documentId: string
		projectUuid: string
		enpEmail: string
		signerEmail: string
		qsId: string
		plotCompletedAt: Date | null
	}): Promise<void> {
		const details = await this.assertDoconchainEnvelopeNotDeclined({
			appointmentId: args.appointmentId,
			documentId: args.documentId,
			projectUuid: args.projectUuid,
			enpEmail: args.enpEmail,
			qsId: args.qsId,
			plotCompletedAt: args.plotCompletedAt,
		})
		const emailNorm = args.signerEmail.trim().toLowerCase()
		const dcSigner = details.signers.find(s => s.email.trim().toLowerCase() === emailNorm)
		if (!dcSigner || !isDoconchainSignerFinished(dcSigner)) {
			throw new ORPCError("BAD_REQUEST", { message: DOCONCHAIN_SIGNATURE_NOT_FINISHED_MESSAGE })
		}
	}

	/**
	 * Marks plotting complete when DocuSign says the envelope was already sent.
	 *
	 * **The provider is the evidence, not the browser.** Plot completion was recorded only
	 * by the meeting tab: the DocuSign popup posts a message to its opener, the opener calls
	 * `markMeetingDocumentPlotComplete`, and that call is the *only* thing that ever set
	 * `plotCompletedAt`. Every one of those steps can be lost — the opener reloads and its
	 * in-memory `plotPopupDocumentIdRef` resets, the popup is closed by hand, the message
	 * arrives mid-navigation, the tab is killed. When it is lost the fields are placed, the
	 * envelope is out, the signers can sign — and the UI still shows `Plot Signature Fields`
	 * with no way back, because plotting the same envelope again is a 400 (`already sent`).
	 *
	 * **A sent envelope can only mean plotting finished.** Only two paths call
	 * `sendEnvelope`, and both are plot confirmations that set `plotCompletedAt` in the same
	 * breath; otherwise an envelope leaves `created` exclusively when the ENP presses Send
	 * inside DocuSign's own Sender View, which is the act of finishing plotting. So `sent`
	 * with no `plotCompletedAt` is never ambiguous — it is a confirmation that never made it
	 * home, and this is the repair.
	 *
	 * Runs inside the existing signature sync, on the envelope status that sync already
	 * fetched, so recovery costs no additional vendor call.
	 */
	private async recoverPlotCompletionFromSentEnvelope(args: {
		appointmentId: string
		documentFileId: string
		enpUserId: string
		envelopeStatus: string
	}): Promise<void> {
		if (!isDocusignEnvelopeAlreadySent(args.envelopeStatus)) return

		const qsRow = await this.loadQuicksignProjectForDocument(
			args.enpUserId,
			args.documentFileId,
			args.appointmentId
		)
		// Already recorded, or there is no project to record it on. Both are ordinary.
		if (!qsRow?.id || qsRow.plotCompletedAt) return

		// `persistPlotCompleteAndNotify`, not a bare update: it also emits the signing-updated
		// event, which is what moves every *other* participant's screen on. A repair that only
		// fixed the row would leave the client staring at the same button until something
		// unrelated refetched.
		await this.persistPlotCompleteAndNotify({
			quicksignProjectId: qsRow.id,
			appointmentId: args.appointmentId,
			documentId: args.documentFileId,
		})
		this.log.warn(
			`Plot completion recovered from a sent envelope appointment=${args.appointmentId} ` +
				`document=${args.documentFileId} envelopeStatus=${args.envelopeStatus} — the ` +
				`client's confirmation never arrived`
		)
	}

	private async syncMeetingSignaturesFromDocusign(
		appointmentId: string,
		documentFileId: string,
		envelopeId: string,
		enpUserId: string
	): Promise<boolean> {
		try {
			const status = await this.docusign.getEnvelopeStatus(envelopeId)
			await this.recoverPlotCompletionFromSentEnvelope({
				appointmentId,
				documentFileId,
				enpUserId,
				envelopeStatus: status.status,
			})
			const reqRows = await db
				.select({
					id: meetingSignatureRequests.id,
					signerUserId: meetingSignatureRequests.signerUserId,
					status: meetingSignatureRequests.status,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
					)
				)

			const now = new Date()
			let anyNewlySigned = false
			for (const row of reqRows) {
				if (row.status === "signed") continue
				const [user] = await db
					.select({ email: users.email })
					.from(users)
					.where(eq(users.id, row.signerUserId))
					.limit(1)
				const emailNorm = user?.email?.trim().toLowerCase()
				if (!emailNorm) continue

				const recipient = status.recipients.find(
					r =>
						r.email === emailNorm ||
						r.clientUserId === row.signerUserId ||
						r.clientUserId?.toLowerCase() === emailNorm
				)
				const completed =
					recipient?.status === "completed" ||
					recipient?.status === "signed" ||
					Boolean(recipient?.signedDateTime)
				if (!completed) continue

				const signedAt = recipient?.signedDateTime ? new Date(recipient.signedDateTime) : now
				await db
					.update(meetingSignatureRequests)
					.set({
						status: "signed",
						signedAt: Number.isNaN(signedAt.getTime()) ? now : signedAt,
						updatedAt: now,
					})
					.where(eq(meetingSignatureRequests.id, row.id))
				anyNewlySigned = true
			}

			if (anyNewlySigned) {
				this.scheduleProgressiveEnbSync(appointmentId, documentFileId)
				void this.emitMeetingSigningUpdated(appointmentId, documentFileId)
			}

			const envelopeComplete = status.status === "completed" || status.status === "signed"
			if (anyNewlySigned || envelopeComplete) {
				void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(appointmentId).catch(e => {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(
						`IEN finalize after DocuSign sync appointment=${appointmentId}: ${msg.slice(0, 200)}`
					)
				})
			}

			return envelopeComplete
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(`Meeting DocuSign signer sync skipped: ${msg.slice(0, 160)}`)
			return false
		}
	}

	private buildDocusignSignersFromMeetingAssignments(args: {
		enpUserId: string
		enpEmail: string
		enpName: string
		signers: { userId: string; role: MeetingSignerRole }[]
		userMeta: Map<string, { firstName: string; lastName: string; email: string }>
	}): DocusignEnvelopeSigner[] {
		const roleOrder: MeetingSignerRole[] = ["principal", "witness", "notary"]
		const sorted = [...args.signers].sort(
			(a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role)
		)
		const out: DocusignEnvelopeSigner[] = []
		for (const signer of sorted) {
			const meta = args.userMeta.get(signer.userId)
			const isEnp = signer.userId === args.enpUserId || signer.role === "notary"
			const email = (isEnp ? args.enpEmail : (meta?.email ?? "")).trim()
			if (!email) continue
			const name = isEnp
				? args.enpName
				: `${meta?.firstName ?? ""} ${meta?.lastName ?? ""}`.trim() || email
			out.push({
				email,
				name,
				clientUserId: signer.userId,
				// QLegal enforces sign order; DocuSign stays parallel for embedded views.
				routingOrder: 1,
				role: signer.role,
			})
		}
		if (!out.some(s => s.clientUserId === args.enpUserId)) {
			out.push({
				email: args.enpEmail.trim(),
				name: args.enpName,
				clientUserId: args.enpUserId,
				routingOrder: 1,
				role: "notary",
			})
		}
		return out
	}

	async streamMeetingDocumentNotarizedPdf(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanParticipateInMeeting(ctx, apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)
		await assertMeetingNotarizedPdfViewAllowed(apt.id, ctx.userId, apt.enpUserId, {
			documentFileObjectId: documentId,
			appointmentStatus: apt.status,
			clientUserId: apt.clientUserId,
			bookingPaymentMethod: apt.bookingPaymentMethod,
		})

		const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
		if (!qs?.id) {
			throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
		}

		await ensureReviewFileQuicksignLink(qs.id)

		const isPreSigned = await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
		const preSignedArchiveOnly = isPreSigned && !presignedHasDoconchainProject(qs)
		if (!preSignedArchiveOnly && !qs.doconchainProjectUuid?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
		}

		await this.backfillMeetingSignatureRequestsIfMissing(
			apt.id,
			documentId,
			apt.enpUserId,
			apt.clientUserId
		)

		const rowsBeforeSync = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)

		if (!rowsBeforeSync.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No signers assigned for this document" })
		}

		if (preSignedArchiveOnly) {
			const allSignedLocally = rowsBeforeSync.every(r => r.status === "signed")
			if (!allSignedLocally) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Notarized PDF is available after the session is created for this document",
				})
			}

			const now = new Date()
			if (qs.status !== "completed") {
				await db
					.update(quicksignProjects)
					.set({ status: "completed", completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, qs.id))
			}

			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					onlyFileObjectId: documentId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Registry act sync before pre-signed PDF view skipped: ${msg.slice(0, 200)}`)
			}

			await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
				download: opts?.download === true,
			})
			return
		}

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain vault access",
			})
		}

		const projectUuid = qs.doconchainProjectUuid!.trim()

		const dcCompleted = await this.syncMeetingSignaturesFromDoconchain(
			apt.id,
			documentId,
			projectUuid,
			enp.email,
			apt.enpUserId
		)

		if (this.dcDeclinedDocs.has(`${apt.id}:${documentId}`)) {
			throw new ORPCError("BAD_REQUEST", { message: DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE })
		}

		const rows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)

		const allSignedLocally = rows.every(r => r.status === "signed")
		if (!allSignedLocally && !dcCompleted) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notarized PDF is available after all assigned signers have signed",
			})
		}

		const now = new Date()
		if ((dcCompleted || allSignedLocally) && qs.status !== "completed") {
			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, qs.id))
		}

		if (dcCompleted || allSignedLocally) {
			if (!qs.notarizedPdfEmailedAt) {
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
			}
			this.notarizedArchive.scheduleArchiveToS3(qs.id)
		}

		if (dcCompleted || allSignedLocally) {
			this.scheduleRegistryActSync({
				quicksignProjectId: qs.id,
				appointmentId: apt.id,
				enpUserId: apt.enpUserId,
				documentId,
				allowWhenMeetingSignaturesComplete: allSignedLocally,
			})
		}

		const projectUuidForSync = qs.doconchainProjectUuid!.trim()
		await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
			download: opts?.download === true,
			quickResolve: true,
			beforeResolveAttempt:
				enp?.email && projectUuidForSync
					? async () => {
							await this.syncMeetingSignaturesFromDoconchain(
								apt.id,
								documentId,
								projectUuidForSync,
								enp.email!,
								apt.enpUserId
							)
						}
					: undefined,
		})
	}

	async streamMeetingDocumentIntegratedNotarizedBundle(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanParticipateInMeeting(ctx, apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)
		await assertMeetingNotarizedPdfViewAllowed(apt.id, ctx.userId, apt.enpUserId, {
			documentFileObjectId: documentId,
			appointmentStatus: apt.status,
			clientUserId: apt.clientUserId,
			bookingPaymentMethod: apt.bookingPaymentMethod,
		})

		const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
		if (!qs?.id) {
			throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
		}

		await ensureReviewFileQuicksignLink(qs.id)

		const isPreSigned = await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
		const preSignedArchiveOnly = isPreSigned && !presignedHasDoconchainProject(qs)
		if (!preSignedArchiveOnly && !qs.doconchainProjectUuid?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
		}

		await this.backfillMeetingSignatureRequestsIfMissing(
			apt.id,
			documentId,
			apt.enpUserId,
			apt.clientUserId
		)

		const rowsBeforeSync = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)

		if (!rowsBeforeSync.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No signers assigned for this document" })
		}

		if (preSignedArchiveOnly) {
			const allSignedLocally = rowsBeforeSync.every(r => r.status === "signed")
			if (!allSignedLocally) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Integrated bundle is available after the session is created for this document",
				})
			}

			const now = new Date()
			if (qs.status !== "completed") {
				await db
					.update(quicksignProjects)
					.set({ status: "completed", completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, qs.id))
			}

			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					onlyFileObjectId: documentId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Registry act sync before pre-signed integrated bundle view skipped: ${msg.slice(0, 200)}`
				)
			}

			await this.notarizedArchive.streamQuicksignIntegratedNotarizedBundle(qs.id, res, {
				download: opts?.download === true,
			})
			return
		}

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain vault access",
			})
		}

		const projectUuid = qs.doconchainProjectUuid!.trim()
		const dcCompleted = await this.syncMeetingSignaturesFromDoconchain(
			apt.id,
			documentId,
			projectUuid,
			enp.email,
			apt.enpUserId
		)

		if (this.dcDeclinedDocs.has(`${apt.id}:${documentId}`)) {
			throw new ORPCError("BAD_REQUEST", { message: DOCONCHAIN_DOCUMENT_DECLINED_MESSAGE })
		}

		const rows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)

		const allSignedLocally = rows.every(r => r.status === "signed")
		if (!allSignedLocally && !dcCompleted) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Integrated bundle is available after all assigned signers have signed",
			})
		}

		const now = new Date()
		if ((dcCompleted || allSignedLocally) && qs.status !== "completed") {
			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, qs.id))
		}

		if (dcCompleted || allSignedLocally) {
			if (!qs.notarizedPdfEmailedAt) {
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
			}
			this.notarizedArchive.scheduleArchiveToS3(qs.id)
		}

		if (dcCompleted || allSignedLocally) {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					onlyFileObjectId: documentId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: allSignedLocally,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Registry act sync before integrated bundle view skipped: ${msg.slice(0, 200)}`
				)
			}
		}

		await this.notarizedArchive.streamQuicksignIntegratedNotarizedBundle(qs.id, res, {
			download: opts?.download === true,
			beforeResolveAttempt:
				enp?.email && projectUuid
					? async () => {
							await this.syncMeetingSignaturesFromDoconchain(
								apt.id,
								documentId,
								projectUuid,
								enp.email!,
								apt.enpUserId
							)
						}
					: undefined,
		})
	}

	async initiateMeetingSigning(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		email: string,
		projectUuidInput?: string
	): Promise<InitiateMeetingSigningResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanParticipateInMeeting(ctx, apt)
		this.assertMeetingDocumentSigningSession(apt, ctx.userId)

		await this.assertDocumentOnAppointment(apt.id, documentId)
		await this.backfillMeetingSignatureRequestsIfMissing(
			apt.id,
			documentId,
			apt.enpUserId,
			apt.clientUserId
		)
		const qs = await this.prepareMeetingDocumentForLiveSigning(apt.enpUserId, documentId, apt.id)
		this.assertMeetingDocumentPlotCompleted(qs)
		const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)
		this.logClientProjectUuidMismatch(projectUuidInput, projectUuid)

		const signerEmail = email.trim()
		const sessionEmail = (await this.loadEmails([ctx.userId])).get(ctx.userId)
		if (!sessionEmail || sessionEmail.toLowerCase() !== signerEmail.toLowerCase()) {
			throw new ORPCError("FORBIDDEN", { message: "Signing email must match your account" })
		}

		const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
		const isAssignedSigner = assignments.signers.some(s => s.userId === ctx.userId)
		if (!isAssignedSigner) {
			throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
		}

		await this.assertMeetingSignerCanSignNow({
			appointmentId: apt.id,
			documentId,
			signerUserId: ctx.userId,
			enpUserId: apt.enpUserId,
		})

		await this.ienAttestation.assertUserAttestationBeforeMeetingSign({
			apt,
			documentFileId: documentId,
			signerUserId: ctx.userId,
		})
		await this.assertIenPresenceBeforeSignLink(apt, ctx.userId)

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain signing",
			})
		}

		const isPreSignedProject = qs?.id
			? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
			: false
		if (
			ctx.userId === apt.enpUserId &&
			!isPreSignedProject &&
			!usesDocusignForLiveSigning(qs?.signingMode)
		) {
			await this.assertIenLiveNonNotaryPartiesComplete(apt.id, documentId, apt.enpUserId, enp.email)
		}

		if (!usesDocusignForLiveSigning(qs?.signingMode)) {
			await this.throwIfDoconchainEnvelopeDeclined({
				appointmentId: apt.id,
				documentId,
				projectUuid,
				enpEmail: enp.email,
				qsId: qs?.id ?? null,
				plotCompletedAt: qs?.plotCompletedAt ?? null,
			})
		}

		try {
			if (usesDocusignForLiveSigning(qs?.signingMode)) {
				const displayName =
					(await this.loadDisplayNames([ctx.userId])).get(ctx.userId)?.trim() || signerEmail
				const { url } = await this.docusign.createRecipientView({
					envelopeId: projectUuid,
					signerEmail,
					signerName: displayName,
					clientUserId: ctx.userId,
					returnUrl: docusignEmbeddedReturnUrl({
						kind: "sign",
						projectId: qs?.id,
						meetingId,
						documentId,
					}),
				})
				return { projectUuid, link: url, kind: "sign" }
			}

			if (qs && presignedRequiresEnpDoconchainSigning(qs) && ctx.userId === apt.enpUserId) {
				await this.ensurePresignedEnpOnDoconchainProject({
					enpUserId: apt.enpUserId,
					projectUuid,
					enpEmail: enp.email,
				})
				// Plot is already asserted complete — never mint edit-draft (DC "already been sent").
				const link = await mintPresignedDoconchainAccessLink(this.dc, {
					projectUuid,
					enpEmail: enp.email,
					afterPlotComplete: true,
				})
				this.logMeetingSignLink({ projectUuid, signerEmail, link })
				return { projectUuid, link, kind: "sign" }
			}

			await this.ensureMeetingDoconchainSignersBeforeSignLink({
				enpUserId: apt.enpUserId,
				projectUuid,
				signers: assignments.signers,
				qsId: qs?.id,
				signerEmail,
				signerUserId: ctx.userId,
			})
			const link = await this.mintFreshMeetingSignLink({
				projectUuid,
				signerEmail,
				enpEmail: enp.email,
			})
			this.logMeetingSignLink({ projectUuid, signerEmail, link })
			return { projectUuid, link, kind: "sign" }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not open signing: ${msg.slice(0, 240)}`,
			})
		}
	}

	async generateMeetingDocumentSignLink(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		signerEmail: string
	): Promise<DocoChainSignLinkResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanParticipateInMeeting(ctx, apt)
		this.assertMeetingDocumentSigningSession(apt, ctx.userId)
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const qs = await this.prepareMeetingDocumentForLiveSigning(apt.enpUserId, documentId, apt.id)
		this.assertMeetingDocumentPlotCompleted(qs)
		const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)

		const email = signerEmail.trim()
		const sessionEmail = (await this.loadEmails([ctx.userId])).get(ctx.userId)
		if (!sessionEmail || sessionEmail.toLowerCase() !== email.toLowerCase()) {
			throw new ORPCError("FORBIDDEN", { message: "Signing email must match your account" })
		}

		const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
		if (!assignments.signers.some(s => s.userId === ctx.userId)) {
			throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
		}

		await this.assertMeetingSignerCanSignNow({
			appointmentId: apt.id,
			documentId,
			signerUserId: ctx.userId,
			enpUserId: apt.enpUserId,
		})

		await this.ienAttestation.assertUserAttestationBeforeMeetingSign({
			apt,
			documentFileId: documentId,
			signerUserId: ctx.userId,
		})
		await this.assertIenPresenceBeforeSignLink(apt, ctx.userId)

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain signing",
			})
		}

		const isPreSignedProject = qs?.id
			? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
			: false
		if (
			ctx.userId === apt.enpUserId &&
			!isPreSignedProject &&
			!usesDocusignForLiveSigning(qs?.signingMode)
		) {
			await this.assertIenLiveNonNotaryPartiesComplete(apt.id, documentId, apt.enpUserId, enp.email)
		}

		if (!usesDocusignForLiveSigning(qs?.signingMode)) {
			await this.throwIfDoconchainEnvelopeDeclined({
				appointmentId: apt.id,
				documentId,
				projectUuid,
				enpEmail: enp.email,
				qsId: qs?.id ?? null,
				plotCompletedAt: qs?.plotCompletedAt ?? null,
			})
		}

		try {
			if (usesDocusignForLiveSigning(qs?.signingMode)) {
				const displayName =
					(await this.loadDisplayNames([ctx.userId])).get(ctx.userId)?.trim() || email
				const { url } = await this.docusign.createRecipientView({
					envelopeId: projectUuid,
					signerEmail: email,
					signerName: displayName,
					clientUserId: ctx.userId,
					returnUrl: docusignEmbeddedReturnUrl({
						kind: "sign",
						projectId: qs?.id,
						meetingId,
						documentId,
					}),
				})
				return { signLink: url }
			}

			if (qs && presignedRequiresEnpDoconchainSigning(qs) && ctx.userId === apt.enpUserId) {
				await this.ensurePresignedEnpOnDoconchainProject({
					enpUserId: apt.enpUserId,
					projectUuid,
					enpEmail: enp.email,
				})
				// Plot is already asserted complete — never mint edit-draft (DC "already been sent").
				const signLink = await mintPresignedDoconchainAccessLink(this.dc, {
					projectUuid,
					enpEmail: enp.email,
					afterPlotComplete: true,
				})
				this.logMeetingSignLink({ projectUuid, signerEmail: email, link: signLink })
				return { signLink }
			}

			await this.ensureMeetingDoconchainSignersBeforeSignLink({
				enpUserId: apt.enpUserId,
				projectUuid,
				signers: assignments.signers,
				qsId: qs?.id,
				signerEmail: email,
				signerUserId: ctx.userId,
			})
			const signLink = await this.mintFreshMeetingSignLink({
				projectUuid,
				signerEmail: email,
				enpEmail: enp.email,
			})
			this.logMeetingSignLink({ projectUuid, signerEmail: email, link: signLink })
			return { signLink }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not generate signing link: ${msg.slice(0, 240)}`,
			})
		}
	}

	private async assertIenPresenceBeforeSignLink(
		apt: {
			id: string
			enpUserId: string
			kind: "standard" | "quicksign" | "commission_hearing"
			sessionMode: "remote" | "in_person" | "hybrid"
		},
		userId: string
	): Promise<void> {
		if (apt.kind !== "quicksign" || apt.sessionMode !== "in_person") return
		const gateOpen = await isPresenceGateOpenForUser(userId, apt.id)
		if (gateOpen) return
		const freshAnchor = await hasFreshEnpPresenceAnchor(apt.id)
		if (userId === apt.enpUserId) {
			const priorPresence = await hasCapturedInPersonPresence(userId, apt.id)
			if (priorPresence || freshAnchor) return
		}
		if (!freshAnchor) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Set the ENP signing location before opening IEN signing.",
			})
		}
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Complete your in-person presence check near the ENP before opening the document to sign.",
		})
	}

	async generateMeetingDocumentPlotLink(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<MeetingDocumentPlotLinkResult> {
		const inflightKey = `${meetingId}:${documentId}`
		const inflight = this.plotLinkInflight.get(inflightKey)
		if (inflight) return inflight

		const work = this.runGenerateMeetingDocumentPlotLink(ctx, meetingId, documentId)
		this.plotLinkInflight.set(inflightKey, work)
		try {
			return await work
		} finally {
			if (this.plotLinkInflight.get(inflightKey) === work) {
				this.plotLinkInflight.delete(inflightKey)
			}
		}
	}

	private async runGenerateMeetingDocumentPlotLink(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<MeetingDocumentPlotLinkResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
		if (
			!(await canPrepareMeetingSigning({
				appointmentStatus: apt.status,
				actorUserId: ctx.userId,
				enpUserId: apt.enpUserId,
			}))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Plotting is only allowed during an active session, or by an assigned secretary after the booking is confirmed",
			})
		}
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const qs = await this.prepareMeetingDocumentForLiveSigning(apt.enpUserId, documentId, apt.id)
		const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)
		const isPreSignedEnpDoconchain = Boolean(qs && presignedHasDoconchainProject(qs))

		if (isPreSignedEnpDoconchain) {
			await this.backfillMeetingSignatureRequestsIfMissing(
				apt.id,
				documentId,
				apt.enpUserId,
				apt.clientUserId
			)
		}

		const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
		if (assignments.signers.length === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: isPreSignedEnpDoconchain
					? "Pre-signed document is not ready for plotting yet"
					: "Add signers before plotting signature fields",
			})
		}

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain plotting",
			})
		}

		const signersForPlot = assignments.signers.map(s => ({
			userId: s.userId,
			role: s.role as MeetingSignerRole,
		}))
		const userMeta = await this.loadSignerUserMeta(signersForPlot.map(s => s.userId))

		if (usesDocusignForLiveSigning(qs?.signingMode)) {
			try {
				const returnUrl = docusignEmbeddedReturnUrl({
					kind: "plot",
					projectId: qs?.id,
					meetingId,
					documentId,
				})

				// The ENP may already have pressed Send inside DocuSign's Sender View,
				// which ships the envelope immediately. Re-tagging a sent envelope is a
				// 400, so hand back the return page and let the meeting tab mark plotting
				// complete — the same guard QuickSign's plot path applies.
				const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
				if (isDocusignEnvelopeAlreadySent(envelopeStatus.status)) {
					this.log.debug(
						`generateMeetingDocumentPlotLink (DocuSign, already sent) appointment=${apt.id} document=${documentId} envelope=…${projectUuid.slice(-12)}`
					)
					return { plotLink: returnUrl, projectUuid }
				}

				const envelopeSigners = this.buildDocusignSignersFromMeetingAssignments({
					enpUserId: apt.enpUserId,
					enpEmail: enp.email,
					enpName: [enp.firstName, enp.lastName].filter(Boolean).join(" ").trim() || enp.email,
					signers: signersForPlot,
					userMeta,
				})
				await this.docusign.updateDraftSigners({
					envelopeId: projectUuid,
					signers: envelopeSigners,
				})
				const { url } = await this.docusign.createSenderView({
					envelopeId: projectUuid,
					returnUrl,
				})
				this.log.debug(
					`generateMeetingDocumentPlotLink (DocuSign) appointment=${apt.id} document=${documentId} envelope=…${projectUuid.slice(-12)}`
				)
				return { plotLink: url, projectUuid }
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("BAD_REQUEST", {
					message: `Could not open DocuSign sender view: ${msg.slice(0, 240)}`,
				})
			}
		}

		const ensurePlotSignersOnProject = async (uuid: string) => {
			await this.syncDoconchainPlotSigners({
				enpUserId: apt.enpUserId,
				projectUuid: uuid,
				signers: signersForPlot,
				userMeta,
				preSignedEnpOnly: isPreSignedEnpDoconchain,
			})
		}

		const mintPlotLink = async (uuid: string) =>
			generateDoconchainPlotLink(this.dc, {
				projectUuid: uuid,
				projectOwnerEmail: enp.email,
			})

		try {
			let activeUuid = projectUuid
			const maxPlotAttempts = 3

			// Reuse the cached ENP token. Clearing it here mints a new DC login and
			// invalidates the browser session from the previous plot → SESSION ENDED.
			// generateDoconchainPlotLink remints only after 401.

			// Fresh API-integrated project before first plot (legacy/non-API rows only).
			if (qs && !qs.plotCompletedAt && qs.id) {
				let needsRecreate = qs.status === "pending_signatures"
				if (!needsRecreate) {
					try {
						needsRecreate = await this.meetingDoconchainProjectNeedsPlotRecreate(
							activeUuid,
							enp.email
						)
					} catch (e) {
						const msg = e instanceof Error ? e.message : String(e)
						this.log.debug(
							`DC api-integration check skipped for plot document=${documentId}: ${msg.slice(0, 120)}`
						)
					}
				}

				if (needsRecreate) {
					const cooldownKey = `${apt.id}:${documentId}`
					const lastFail = this.lastApiIntegrationCreateFailureAt.get(cooldownKey) ?? 0
					if (Date.now() - lastFail < this.apiIntegrationCreateFailureCooldownMs) {
						throw new Error(
							"DocOnChain is creating projects with is_api_integration=0 (ENTERPRISE_API create on this org). Recreate cannot fix the guest/platform shell until DocOnChain enables api_integration — try again after they fix it, or ask them to tag this org."
						)
					}
					this.log.warn(
						`Recreating draft DC project before first plot document=${documentId} uuid=…${activeUuid.slice(-12)}`
					)
					try {
						activeUuid = await this.recreateDraftDoconchainProjectForMeetingDocument({
							apt,
							documentId,
							qsId: qs.id,
						})
						this.lastApiIntegrationCreateFailureAt.delete(cooldownKey)
					} catch (recreateErr) {
						const recreateMsg =
							recreateErr instanceof Error ? recreateErr.message : String(recreateErr)
						if (
							recreateMsg.toLowerCase().includes("is_api_integration=0") ||
							recreateMsg.toLowerCase().includes("not api-integrated")
						) {
							this.lastApiIntegrationCreateFailureAt.set(cooldownKey, Date.now())
						}
						throw recreateErr
					}
				}
			}

			let plotLink: string | undefined
			for (let attempt = 0; attempt < maxPlotAttempts; attempt++) {
				await ensurePlotSignersOnProject(activeUuid)
				try {
					plotLink = await mintPlotLink(activeUuid)
					break
				} catch (firstErr) {
					const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr)
					// Create already exhausted is_api_integration=0 — another recreate won't help.
					if (
						firstMsg.toLowerCase().includes("is_api_integration=0") &&
						firstMsg.toLowerCase().includes("after")
					) {
						throw firstErr
					}
					if (!isDoconchainPlotLinkRecreateWorthyError(firstMsg) || !qs?.id) throw firstErr
					if (attempt >= maxPlotAttempts - 1) throw firstErr

					this.log.warn(
						`Plot link unusable for document=${documentId} (attempt ${attempt + 1}/${maxPlotAttempts}); recreating draft DC project`
					)
					try {
						activeUuid = await this.recreateDraftDoconchainProjectForMeetingDocument({
							apt,
							documentId,
							qsId: qs.id,
						})
					} catch (recreateErr) {
						const recreateMsg =
							recreateErr instanceof Error ? recreateErr.message : String(recreateErr)
						if (
							recreateMsg.toLowerCase().includes("is_api_integration=0") ||
							recreateMsg.toLowerCase().includes("not api-integrated")
						) {
							this.lastApiIntegrationCreateFailureAt.set(`${apt.id}:${documentId}`, Date.now())
						}
						throw recreateErr
					}
				}
			}
			if (!plotLink) {
				throw new Error("Could not mint DocOnChain plot link after recreating the signing project")
			}

			const sanitizedForLog = (() => {
				try {
					const u = new URL(plotLink)
					const hasApiTrue = u.searchParams.get("api") === "true"
					const hasToken =
						u.searchParams.has("token") ||
						u.searchParams.has("api_token") ||
						u.searchParams.has("apiToken")

					// Never log token values.
					u.searchParams.delete("token")
					u.searchParams.delete("api_token")
					u.searchParams.delete("apiToken")

					return { url: u.toString(), hasApiTrue, hasToken }
				} catch {
					return { url: "(invalid url)", hasApiTrue: false, hasToken: false }
				}
			})()
			this.log.log(
				`DC plot link (meeting) project=${activeUuid} hasApiTrue=${sanitizedForLog.hasApiTrue} hasToken=${sanitizedForLog.hasToken} url=${sanitizedForLog.url}`
			)

			this.log.debug(
				`generateMeetingDocumentPlotLink appointment=${apt.id} document=${documentId} project=…${activeUuid.slice(-12)}`
			)
			return { plotLink, projectUuid: activeUuid }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (qs?.id && !qs.plotCompletedAt && isDoconchainProjectAlreadySentError(msg)) {
				await this.persistPlotCompleteAndNotify({
					quicksignProjectId: qs.id,
					appointmentId: apt.id,
					documentId,
				})
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Signature fields were already sent in DocOnChain. The document was marked ready for signing; refresh if the signer view does not update.",
				})
			}
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not open DocOnChain plotter: ${msg.slice(0, 240)}`,
			})
		}
	}

	async markMeetingDocumentPlotComplete(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<MarkMeetingDocumentPlotCompleteResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		if (
			!(await canPrepareMeetingSigning({
				appointmentStatus: apt.status,
				actorUserId: ctx.userId,
				enpUserId: apt.enpUserId,
			}))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Plot confirmation is only allowed during an active session, or by an assigned secretary after the booking is confirmed",
			})
		}
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const qs = await this.prepareMeetingDocumentForLiveSigning(apt.enpUserId, documentId, apt.id)
		if (!qs?.id) {
			throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
		}
		if (qs.plotCompletedAt) {
			await this.emitMeetingSigningUpdated(apt.id, documentId)
			return { ok: true, plotCompletedAt: qs.plotCompletedAt.toISOString() }
		}
		this.requireMeetingDoconchainProjectUuid(qs)
		const isPreSignedEnpDoconchain = Boolean(qs && presignedHasDoconchainProject(qs))

		if (isPreSignedEnpDoconchain) {
			await this.backfillMeetingSignatureRequestsIfMissing(
				apt.id,
				documentId,
				apt.enpUserId,
				apt.clientUserId
			)
		}

		const assignments = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
		if (assignments.signers.length === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: isPreSignedEnpDoconchain
					? "Pre-signed document is not ready to confirm plotting yet"
					: "Add signers before confirming plotting",
			})
		}

		const signersForDc = assignments.signers.map(s => ({
			userId: s.userId,
			role: s.role as MeetingSignerRole,
		}))
		const userMeta = await this.loadSignerUserMeta(signersForDc.map(s => s.userId))
		const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)

		if (usesDocusignForLiveSigning(qs.signingMode)) {
			const enp = await this.loadEnpRow(apt.enpUserId)
			if (!enp?.email) {
				throw new ORPCError("BAD_REQUEST", {
					message: "ENP profile email is required for DocuSign",
				})
			}
			try {
				const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
				const alreadySent =
					envelopeStatus.status === "sent" ||
					envelopeStatus.status === "delivered" ||
					envelopeStatus.status === "completed" ||
					envelopeStatus.status === "signed"
				if (!alreadySent) {
					const envelopeSigners = this.buildDocusignSignersFromMeetingAssignments({
						enpUserId: apt.enpUserId,
						enpEmail: enp.email,
						enpName: [enp.firstName, enp.lastName].filter(Boolean).join(" ").trim() || enp.email,
						signers: signersForDc,
						userMeta,
					})
					await this.docusign.updateDraftSigners({
						envelopeId: projectUuid,
						signers: envelopeSigners,
					})
					await this.docusign.sendEnvelope(projectUuid)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("BAD_REQUEST", {
					message: `Could not finalize DocuSign envelope after plotting: ${msg.slice(0, 240)}`,
				})
			}
			const plotCompletedAt = await this.persistPlotCompleteAndNotify({
				quicksignProjectId: qs.id,
				appointmentId: apt.id,
				documentId,
			})
			return { ok: true, plotCompletedAt }
		}

		try {
			await this.syncDoconchainPlotSigners({
				enpUserId: apt.enpUserId,
				projectUuid,
				signers: signersForDc,
				userMeta,
				preSignedEnpOnly: isPreSignedEnpDoconchain,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not register signers in DocOnChain: ${msg.slice(0, 240)}`,
			})
		}

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain signing",
			})
		}
		try {
			await assertDoconchainProjectReadyForSigning(this.dc, {
				ownerEmail: enp.email,
				projectUuid,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", { message: msg.slice(0, 280) })
		}

		const plotCompletedAt = await this.persistPlotCompleteAndNotify({
			quicksignProjectId: qs.id,
			appointmentId: apt.id,
			documentId,
		})
		return { ok: true, plotCompletedAt }
	}

	/**
	 * Read-only provider check for when the ENP answers "No" on the plot confirm dialog.
	 * Records plotting complete only if DocOnChain/DocuSign already left draft; never edits the
	 * project, registers signers, or mints links. Provider failures return the current state.
	 */
	async syncMeetingDocumentPlotStatus(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<SyncMeetingDocumentPlotStatusResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
		if (!qs?.id) return { plotCompletedAt: null }
		if (qs.plotCompletedAt) return { plotCompletedAt: qs.plotCompletedAt.toISOString() }

		const projectUuid = qs.doconchainProjectUuid?.trim()
		if (!projectUuid) return { plotCompletedAt: null }

		let alreadySent = false
		try {
			if (usesDocusignForLiveSigning(qs.signingMode)) {
				const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
				alreadySent =
					envelopeStatus.status === "sent" ||
					envelopeStatus.status === "delivered" ||
					envelopeStatus.status === "completed" ||
					envelopeStatus.status === "signed"
			} else {
				const enp = await this.loadEnpRow(apt.enpUserId)
				const enpEmail = enp?.email?.trim()
				if (!enpEmail) return { plotCompletedAt: null }
				const token = await this.dc.getAccessToken(enpEmail, {
					allowOrgFallback: false,
					preferGenerated: true,
				})
				const details = await this.dc.getProjectDetails({
					token,
					projectUuid,
					bypassCache: true,
				})
				alreadySent = Boolean(
					details &&
					!isDoconchainEnvelopeDeclined(details) &&
					!isDoconchainProjectStillDraft(details.projectStatus)
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`syncMeetingDocumentPlotStatus provider check failed document=${documentId}: ${msg.slice(0, 200)}`
			)
			return { plotCompletedAt: null }
		}

		if (!alreadySent) return { plotCompletedAt: null }

		const plotCompletedAt = await this.persistPlotCompleteAndNotify({
			quicksignProjectId: qs.id,
			appointmentId: apt.id,
			documentId,
		})
		return { plotCompletedAt }
	}

	private async persistPlotCompleteAndNotify(args: {
		quicksignProjectId: string
		appointmentId: string
		documentId: string
	}): Promise<string> {
		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				plotCompletedAt: now,
				status: "pending_signatures",
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, args.quicksignProjectId))
		await this.emitMeetingSigningUpdated(args.appointmentId, args.documentId)
		return now.toISOString()
	}

	async markSignedForCurrentUser(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<MarkSignedForCurrentUserResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanParticipateInMeeting(ctx, apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const [row] = await db
			.select({
				id: meetingSignatureRequests.id,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId),
					eq(meetingSignatureRequests.signerUserId, ctx.userId)
				)
			)
			.limit(1)

		if (!row) {
			throw new ORPCError("NOT_FOUND", { message: "You are not assigned to sign this document" })
		}

		let signerStatus = row.status
		const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
		const projectUuid = qs?.doconchainProjectUuid?.trim()

		if (projectUuid && qs && !usesDocusignForLiveSigning(qs.signingMode)) {
			const email = (await this.loadEmails([ctx.userId])).get(ctx.userId)?.trim().toLowerCase()
			const enp = await this.loadEnpRow(apt.enpUserId)
			if (!enp?.email) {
				throw new ORPCError("BAD_REQUEST", {
					message: "ENP profile email is required to verify DocOnChain signing",
				})
			}
			if (!email) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Your account email is required to verify DocOnChain signing",
				})
			}
			await this.assertDoconchainAllowsMarkSigned({
				appointmentId: apt.id,
				documentId,
				projectUuid,
				enpEmail: enp.email,
				signerEmail: email,
				qsId: qs.id,
				plotCompletedAt: qs.plotCompletedAt,
			})
		}

		if (signerStatus === "signed") {
			return { ok: true }
		}

		const readSignerStatus = async (): Promise<string | undefined> => {
			const [fresh] = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(eq(meetingSignatureRequests.id, row.id))
				.limit(1)
			return fresh?.status
		}

		if (projectUuid && qs && usesDocusignForLiveSigning(qs.signingMode)) {
			try {
				await this.syncMeetingSignaturesFromDocusign(apt.id, documentId, projectUuid, apt.enpUserId)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(`Post-sign DocuSign sync skipped: ${msg.slice(0, 120)}`)
			}
			let syncedStatus = await readSignerStatus()

			// DocuSign is eventually consistent: the signer's browser can return before
			// the envelope reports them completed. Refusing on the first look was correct
			// but premature — it pushed a signature that had just happened onto the next
			// poll, which is what made "waiting on others" linger after everyone had
			// signed. Retry briefly instead. This weakens nothing: the signature is still
			// only recorded once the provider confirms it, just not on the first attempt.
			for (let attempt = 0; attempt < 4 && syncedStatus !== "signed"; attempt++) {
				await new Promise(resolve => setTimeout(resolve, 700))
				try {
					await this.syncMeetingSignaturesFromDocusign(
						apt.id,
						documentId,
						projectUuid,
						apt.enpUserId
					)
				} catch {
					/* transient; the next attempt or a later poll will catch it */
				}
				syncedStatus = await readSignerStatus()
			}

			if (syncedStatus === "signed") {
				signerStatus = "signed"
			} else {
				// The provider owns the signature, and it says this party has not signed.
				// Returning from the embedded view proves only that the tab closed —
				// DocuSign sends the same return URL for ttl_expired, cancel, decline and
				// session_timeout as it does for signing_complete. Without this the code
				// fell through and recorded a signature the vendor never saw, which is the
				// one thing a notarial register must never do. DocOnChain already refuses
				// here via assertDoconchainAllowsMarkSigned; this makes the two symmetric.
				throw new ORPCError("BAD_REQUEST", {
					message: ESIGN_SIGNATURE_NOT_FINISHED_MESSAGE,
				})
			}
		}

		if (signerStatus === "signed") {
			const signerRows = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, documentId)
					)
				)
			const allSigned = signerRows.length > 0 && signerRows.every(r => r.status === "signed")
			if (allSigned && qs?.id) {
				const now = new Date()
				if (qs.status !== "completed") {
					await db
						.update(quicksignProjects)
						.set({ status: "completed", completedAt: now, updatedAt: now })
						.where(eq(quicksignProjects.id, qs.id))
				}
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
				this.notarizedArchive.scheduleArchiveToS3(qs.id)
			}
			this.markDcSignerSyncRan(apt.id, documentId)
			await this.emitMeetingSigningUpdated(apt.id, documentId)
			this.scheduleProgressiveEnbSync(apt.id, documentId)
			if (allSigned) {
				void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(apt.id).catch(e => {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`IEN finalize after ENP seal appointment=${apt.id}: ${msg.slice(0, 200)}`)
				})
			}
			return { ok: true }
		}

		const now = new Date()
		await db
			.update(meetingSignatureRequests)
			.set({ status: "signed", signedAt: now, updatedAt: now })
			.where(eq(meetingSignatureRequests.id, row.id))

		if (projectUuid && qs && presignedHasDoconchainProject(qs)) {
			const enp = await this.loadEnpRow(apt.enpUserId)
			if (enp?.email) {
				try {
					await this.syncMeetingSignaturesFromDoconchain(
						apt.id,
						documentId,
						projectUuid,
						enp.email,
						apt.enpUserId
					)
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(`Post-confirm presigned DC sync skipped: ${msg.slice(0, 120)}`)
				}
			}
		}

		const signerRows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
		const allSigned = signerRows.length > 0 && signerRows.every(r => r.status === "signed")
		if (allSigned && qs?.id) {
			if (qs.status !== "completed") {
				await db
					.update(quicksignProjects)
					.set({ status: "completed", completedAt: now, updatedAt: now })
					.where(eq(quicksignProjects.id, qs.id))
			}
			this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
			this.notarizedArchive.scheduleArchiveToS3(qs.id)
		} else if (qs?.id) {
			try {
				await this.quicksign.sendSequentialIenInvitesIfDue(qs.id)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Sequential IEN signing invites after mark signed: ${msg.slice(0, 200)}`)
			}
		}

		this.markDcSignerSyncRan(apt.id, documentId)
		await this.emitMeetingSigningUpdated(apt.id, documentId)
		this.scheduleProgressiveEnbSync(apt.id, documentId)

		if (allSigned) {
			void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(apt.id).catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`IEN finalize after ENP seal appointment=${apt.id}: ${msg.slice(0, 200)}`)
			})
		}

		return { ok: true }
	}

	/**
	 * DocOnChain webhook for a QuickSign project: pull signer status, and on completion start the
	 * S3 archive. The meeting room is notified now and again once the sealed PDF is stored.
	 */
	async handleDoconchainProjectWebhook(
		quicksignProjectId: string,
		opts: { completed: boolean }
	): Promise<void> {
		const [qs] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, quicksignProjectId))
			.limit(1)
		if (!qs) return

		const appointmentId = qs.appointmentId
		const documentId = qs.documentFileObjectId
		const projectUuid = qs.doconchainProjectUuid?.trim()

		if (appointmentId && documentId && projectUuid) {
			const enp = await this.loadEnpRow(qs.enpUserId)
			if (enp?.email) {
				this.markDcSignerSyncRan(appointmentId, documentId)
				await this.syncMeetingSignaturesFromDoconchain(
					appointmentId,
					documentId,
					projectUuid,
					enp.email,
					qs.enpUserId
				)
			}
		}

		if (opts.completed) {
			if (!qs.notarizedPdfEmailedAt) {
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
			}
			this.completedBackgroundJobsScheduled.add(qs.id)
			this.notarizedArchive.scheduleArchiveToS3(qs.id, {
				force: true,
				onArchived:
					appointmentId && documentId
						? () => this.emitMeetingSigningUpdated(appointmentId, documentId)
						: undefined,
			})
			if (appointmentId && documentId) {
				this.scheduleRegistryActSync({
					quicksignProjectId: qs.id,
					appointmentId,
					enpUserId: qs.enpUserId,
					documentId,
					allowWhenMeetingSignaturesComplete: true,
				})
			}
		}

		if (appointmentId && documentId) {
			await this.emitMeetingSigningUpdated(appointmentId, documentId)
		}
	}

	private scheduleRegistryActSync(args: {
		quicksignProjectId: string
		appointmentId: string
		enpUserId: string
		documentId: string
		allowWhenMeetingSignaturesComplete: boolean
	}): void {
		const key = args.quicksignProjectId
		if (this.registrySyncDone.has(key) || this.registrySyncInflight.has(key)) return
		const lastAt = this.lastRegistrySyncAt.get(key)
		if (lastAt !== undefined && Date.now() - lastAt < this.registrySyncRetryMs) return
		this.lastRegistrySyncAt.set(key, Date.now())
		this.registrySyncInflight.add(key)
		void (async () => {
			if (
				await this.registry.hasRegistryActForAppointmentDocument(
					args.appointmentId,
					args.documentId
				)
			) {
				this.registrySyncDone.add(key)
				return
			}
			const { created } = await this.registry.syncActsFromEndedMeeting({
				appointmentId: args.appointmentId,
				enpUserId: args.enpUserId,
				meetingEndedAt: new Date(),
				onlyFileObjectId: args.documentId,
				allowDuringActiveSession: true,
				allowWhenMeetingSignaturesComplete: args.allowWhenMeetingSignaturesComplete,
			})
			if (created > 0) this.registrySyncDone.add(key)
		})()
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Registry act sync for notarized document skipped: ${msg.slice(0, 200)}`)
			})
			.finally(() => {
				this.registrySyncInflight.delete(key)
			})
	}

	private async emitMeetingSigningUpdated(appointmentId: string, documentFileObjectId?: string) {
		const payload = {
			appointmentId,
			...(documentFileObjectId ? { documentFileObjectId } : {}),
		}

		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const meetingSigners = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, appointmentId))

		const notifyUserIds = new Set<string>()
		if (apt?.clientUserId) notifyUserIds.add(apt.clientUserId)
		if (apt?.enpUserId) notifyUserIds.add(apt.enpUserId)
		for (const row of meetingSigners) notifyUserIds.add(row.signerUserId)

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (room) {
			const guests = await db
				.select({ userId: sessionRoomGuests.userId })
				.from(sessionRoomGuests)
				.where(eq(sessionRoomGuests.sessionRoomId, room.id))
			for (const guest of guests) notifyUserIds.add(guest.userId)
		}

		for (const userId of notifyUserIds) {
			this.events.emitToUser(userId, "session:meeting-signing-updated", payload)
		}
		if (room) {
			this.events.emitToSession(room.id, "session:meeting-signing-updated", payload)
		}
	}

	private assertAuthenticated(
		ctx: QlegalSessionContext | null
	): asserts ctx is QlegalSessionContext {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}
	}

	/** DocOnChain project id is server-owned — never trust a client-supplied UUID for signing/plotting. */
	private requireMeetingDoconchainProjectUuid(
		qs: { doconchainProjectUuid: string | null } | null | undefined
	): string {
		const uuid = qs?.doconchainProjectUuid?.trim()
		if (!uuid) {
			throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is required" })
		}
		return uuid
	}

	private logClientProjectUuidMismatch(clientUuid: string | undefined, serverUuid: string): void {
		const client = clientUuid?.trim()
		if (client && client !== serverUuid) {
			this.log.warn(
				`Ignoring stale client DocOnChain UUID ${client.slice(0, 8)}… — server project is ${serverUuid.slice(0, 8)}…`
			)
		}
	}

	private logMeetingSignLink(args: {
		projectUuid: string
		signerEmail: string
		link: string
	}): void {
		const sanitizedForLog = (() => {
			try {
				const u = new URL(args.link)
				const hasApiTrue = u.searchParams.get("api") === "true"
				const hasToken =
					u.searchParams.has("token") ||
					u.searchParams.has("api_token") ||
					u.searchParams.has("apiToken")

				// Never log token values.
				u.searchParams.delete("token")
				u.searchParams.delete("api_token")
				u.searchParams.delete("apiToken")

				return { url: u.toString(), hasApiTrue, hasToken }
			} catch {
				return { url: "(invalid url)", hasApiTrue: false, hasToken: false }
			}
		})()

		this.log.log(
			`DC sign link (meeting) project=${args.projectUuid} signer=${args.signerEmail} hasApiTrue=${sanitizedForLog.hasApiTrue} hasToken=${sanitizedForLog.hasToken} url=${sanitizedForLog.url}`
		)
	}

	/** Live IEN: principal and witnesses must finish before the session ENP may open a seal link. */
	async assertIenLiveNonNotaryPartiesComplete(
		appointmentId: string,
		documentFileId: string,
		enpUserId: string,
		enpEmail: string
	): Promise<void> {
		const pending = await this.loadPendingIenLivePartySigners(
			appointmentId,
			documentFileId,
			enpUserId,
			enpEmail
		)
		if (!pending.length) return
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Wait for the principal and all witnesses to finish signing before opening your notary signing link",
		})
	}

	private async loadPendingIenLivePartySigners(
		appointmentId: string,
		documentFileId: string,
		enpUserId: string,
		enpEmail: string
	) {
		const qs = await this.loadQuicksignProjectForDocument(enpUserId, documentFileId, appointmentId)
		const partySigners = qs?.id
			? ienLivePartySignersFromQuicksign(
					(
						await db
							.select({
								email: quicksignSigners.email,
								role: quicksignSigners.role,
								signedAt: quicksignSigners.signedAt,
							})
							.from(quicksignSigners)
							.where(eq(quicksignSigners.projectId, qs.id))
					).map(row => ({
						email: row.email,
						role: row.role,
						signedAt: row.signedAt,
					})),
					enpEmail.trim().toLowerCase()
				)
			: []

		const reqRows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)

		const signerEmails = await this.loadEmails(reqRows.map(r => r.signerUserId))
		const meetingRows = reqRows.map(row => ({
			signerRole: row.signerRole,
			status: row.status,
			signerEmail: signerEmails.get(row.signerUserId) ?? "",
		}))

		let dcSigners: Array<{
			email: string
			status?: string | null
			signedAt?: Date | string | null
		}> = []
		const projectUuid = qs?.doconchainProjectUuid?.trim()
		if (projectUuid) {
			try {
				const token = await this.dc.getAccessToken(enpEmail, {
					allowOrgFallback: false,
					preferGenerated: true,
				})
				const details = await this.dc.getProjectDetails({ token, projectUuid, bypassCache: true })
				dcSigners = details?.signers ?? []
			} catch {
				dcSigners = []
			}
		}

		return listPendingIenLivePartySigners({
			partySigners,
			meetingRows,
			dcSigners,
		})
	}

	async areIenLiveNonNotaryPartiesComplete(
		appointmentId: string,
		documentFileId: string,
		enpUserId: string,
		enpEmail: string
	): Promise<boolean> {
		const pending = await this.loadPendingIenLivePartySigners(
			appointmentId,
			documentFileId,
			enpUserId,
			enpEmail
		)
		return pending.length === 0
	}

	/** Applies to principal, witness, guest, and notary — signing order is enforced for everyone. */
	private async assertMeetingSignerCanSignNow(args: {
		appointmentId: string
		documentId: string
		signerUserId: string
		enpUserId: string
	}): Promise<void> {
		const rows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signingOrder: meetingSignatureRequests.signingOrder,
				status: meetingSignatureRequests.status,
				scheduledAt: meetingSignatureRequests.scheduledAt,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		const mine = rows.find(r => r.signerUserId === args.signerUserId)
		if (!mine) {
			throw new ORPCError("FORBIDDEN", { message: "You are not assigned to sign this document" })
		}
		if (mine.status === "signed") {
			throw new ORPCError("BAD_REQUEST", { message: "You have already signed this document" })
		}

		const earlierUnsigned = rows.some(
			r => r.signingOrder < mine.signingOrder && r.status !== "signed"
		)
		if (earlierUnsigned) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for earlier signers to finish before opening your signing link",
			})
		}

		let scheduledAt = mine.scheduledAt
		if (!scheduledAt) {
			const [apt] = await db
				.select({
					sessionSignerSlots: appointments.sessionSignerSlots,
					scheduledAt: appointments.scheduledAt,
					kind: appointments.kind,
					sessionMode: appointments.sessionMode,
				})
				.from(appointments)
				.where(eq(appointments.id, args.appointmentId))
				.limit(1)
			const fromSlot = findSignerSlotScheduledAt({
				slots: apt?.sessionSignerSlots,
				role: mine.signerRole,
			})
			if (fromSlot) {
				const parsed = new Date(fromSlot)
				scheduledAt = Number.isNaN(parsed.getTime()) ? null : parsed
			} else if (apt?.kind === "quicksign" && apt.sessionMode === "in_person") {
				scheduledAt = apt.scheduledAt
			}
		}

		if (
			!isSignerScheduleWindowOpen({
				scheduledAt,
				leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: formatSignerScheduleNotOpenMessage(scheduledAt!),
			})
		}
	}

	private mintFreshMeetingSignLink(args: {
		projectUuid: string
		signerEmail: string
		enpEmail: string
	}): Promise<string> {
		return generateDoconchainSignLink(this.dc, {
			projectUuid: args.projectUuid,
			signerEmail: args.signerEmail,
			projectOwnerEmail: args.enpEmail,
			assertReady: true,
		})
	}

	/**
	 * Pre-signed plot sync skips DC signer registration; on later documents in a shared IEN session the
	 * ENP may be missing from `/link/generate` until explicitly added as ME.
	 */
	private async ensurePresignedEnpOnDoconchainProject(args: {
		enpUserId: string
		projectUuid: string
		enpEmail: string
	}): Promise<void> {
		const enp = await this.loadEnpRow(args.enpUserId)
		if (!enp?.email) {
			throw new Error("ENP profile email is required for DocOnChain signer registration")
		}

		const enpEmailNorm = args.enpEmail.trim().toLowerCase()
		const token = await this.dc.getAccessToken(enp.email, {
			allowOrgFallback: true,
			preferGenerated: true,
		})
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid: args.projectUuid,
		})
		if (details?.signers.some(s => s.email.trim().toLowerCase() === enpEmailNorm)) {
			return
		}

		await this.dc.addSigner({
			token,
			projectUuid: args.projectUuid,
			email: enp.email,
			firstName: enp.firstName,
			lastName: enp.lastName,
			sequence: 1,
			signerType: "ME",
		})
		this.log.debug(
			`DC addSigner presigned ENP seal project=${args.projectUuid.slice(0, 8)}… email=${enp.email}`
		)
	}

	/**
	 * Plot-time sync only registers guests; finalize can be skipped on later documents in a shared
	 * IEN appointment. Re-sync any missing guests and ensure the recipient exists on the project
	 * before `/link/generate` — otherwise DocOnChain returns 401 for unknown signers.
	 */
	private async ensureMeetingDoconchainSignersBeforeSignLink(args: {
		enpUserId: string
		projectUuid: string
		signers: { userId: string; role: MeetingSignerRole }[]
		qsId?: string
		signerEmail: string
		signerUserId: string
	}): Promise<void> {
		const isPreSignedEnpDoconchain = args.qsId
			? await this.notarizedArchive.isPreSignedQuicksignProject(args.qsId)
			: false
		if (isPreSignedEnpDoconchain) return

		const userMeta = await this.loadSignerUserMeta(args.signers.map(s => s.userId))
		await this.syncDoconchainProjectSigners({
			enpUserId: args.enpUserId,
			projectUuid: args.projectUuid,
			signers: args.signers,
			userMeta,
		})

		const signerEmailNorm = args.signerEmail.trim().toLowerCase()
		const signerMeta =
			userMeta.get(args.signerUserId) ??
			[...userMeta.values()].find(m => m.email.trim().toLowerCase() === signerEmailNorm)
		if (!signerMeta) {
			throw new Error(`Missing signer metadata for ${args.signerEmail}`)
		}

		const enp = await this.loadEnpRow(args.enpUserId)
		if (!enp?.email) {
			throw new Error("ENP profile email is required for DocOnChain signer registration")
		}

		const token = await this.dc.getAccessToken(enp.email, {
			allowOrgFallback: true,
			preferGenerated: true,
		})
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid: args.projectUuid,
		})
		const onProject = details?.signers.some(s => s.email.trim().toLowerCase() === signerEmailNorm)
		if (onProject) return

		const isEnpSigner = args.signerUserId === args.enpUserId
		await this.dc.addSigner({
			token,
			projectUuid: args.projectUuid,
			email: signerMeta.email,
			firstName: signerMeta.firstName,
			lastName: signerMeta.lastName,
			sequence: 1,
			signerType: isEnpSigner ? "ME" : "GUEST",
		})
		this.log.debug(
			`DC addSigner before sign link project=${args.projectUuid.slice(0, 8)}… email=${signerMeta.email} type=${isEnpSigner ? "ME" : "GUEST"}`
		)
	}

	private async assertEnpCommissionActiveForNotarialActs(enpUserId: string): Promise<void> {
		const govId = await assertGovernmentIdAllowsNotarialActs(enpUserId)
		if (!govId.ok) {
			throw new ORPCError("FORBIDDEN", { message: govId.detail })
		}
		const commission = await assertEnpCommissionAllowsNotarialActs(enpUserId)
		if (!commission.ok) {
			throw new ORPCError("FORBIDDEN", { message: commission.detail })
		}
	}

	/**
	 * Document signing normally requires `in_session`. For IEN QuickSign, if ENB finished while the
	 * appointment was already marked `ended` (premature end before ENP seal), allow the ENP to open
	 * DocOnChain signing to finish the notary seal.
	 */
	private assertMeetingDocumentSigningSession(
		apt: typeof appointments.$inferSelect,
		signerUserId: string
	): void {
		if (apt.status === "in_session") return
		if (
			apt.kind === "quicksign" &&
			apt.sessionMode === "in_person" &&
			apt.status === "ended" &&
			apt.enbSigningStatus === "completed" &&
			signerUserId === apt.enpUserId
		) {
			return
		}
		throw new ORPCError("BAD_REQUEST", {
			message: "Signing is only allowed during an active session",
		})
	}

	private async loadAppointmentForMeeting(ctx: QlegalSessionContext | null, meetingId: string) {
		this.assertAuthenticated(ctx)
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, meetingId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Meeting ${meetingId} not found` })
		return row
	}

	private async assertCanManageMeetingSigning(
		ctx: QlegalSessionContext,
		apt: typeof appointments.$inferSelect
	) {
		if (ctx.userId === apt.enpUserId) return
		if (await secretaryCanActForEnp(ctx.userId, apt.enpUserId)) return
		throw new ORPCError("FORBIDDEN", {
			message: "Only the ENP or an assigned secretary may manage signing for this meeting",
		})
	}

	private async assertCanParticipateInMeeting(
		ctx: QlegalSessionContext,
		apt: typeof appointments.$inferSelect
	) {
		await assertMeetingParticipantAccess(ctx, apt)
	}

	/**
	 * Signed ENP KYC ID images for the in-meeting document preview dialog.
	 * Authorized for meeting participants only — not a general ENP ID browse API.
	 */
	async getMeetingEnpKycId(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnpKycId> {
		this.assertAuthenticated(ctx)
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		const enpDisplayName =
			(await this.loadDisplayNames([apt.enpUserId])).get(apt.enpUserId) ?? "Notary"
		return getMeetingEnpKycIdForParticipant({
			ctx,
			meetingId,
			files: this.files,
			enpDisplayName,
		})
	}

	/**
	 * Signed client KYC ID images for the ENP in-meeting document preview dialog.
	 * Authorized for the appointment ENP or their secretary only.
	 */
	async getMeetingClientKycId(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingClientKycId> {
		this.assertAuthenticated(ctx)
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		const clientDisplayName =
			(await this.loadDisplayNames([apt.clientUserId])).get(apt.clientUserId) ?? "Client"
		return getMeetingClientKycIdForEnp({
			ctx,
			meetingId,
			files: this.files,
			clientDisplayName,
		})
	}

	/**
	 * IEN review queues create one QuickSign appointment per document. If finalize was retried
	 * after `appointment_id` was set but before signers were assigned, repair rows so PDF view works.
	 */
	async ensureMeetingSignatureRequestsForQuicksignDocument(
		appointmentId: string,
		documentId: string,
		enpUserId: string,
		clientUserId: string | null
	): Promise<void> {
		await this.backfillMeetingSignatureRequestsIfMissing(
			appointmentId,
			documentId,
			enpUserId,
			clientUserId
		)
	}

	/**
	 * IEN review queues create one QuickSign appointment per document. If finalize was retried
	 * after `appointment_id` was set but before signers were assigned, repair rows so PDF view works.
	 */
	private async backfillMeetingSignatureRequestsIfMissing(
		appointmentId: string,
		documentId: string,
		enpUserId: string,
		clientUserId: string | null
	): Promise<void> {
		const [existing] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
			.limit(1)
		if (existing) return

		const qs = await this.loadQuicksignProjectForDocument(enpUserId, documentId, appointmentId)
		const isPreSignedEnpDoconchain =
			qs?.id !== undefined && qs?.id !== null && presignedHasDoconchainProject(qs)

		const now = new Date()
		const rows: (typeof meetingSignatureRequests.$inferInsert)[] = []

		const [aptRow] = await db
			.select({
				sessionSignerSlots: appointments.sessionSignerSlots,
				scheduledAt: appointments.scheduledAt,
				kind: appointments.kind,
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const fallbackSchedule =
			aptRow?.kind === "quicksign" && aptRow.sessionMode === "in_person" ? aptRow.scheduledAt : null
		const scheduleForRole = (role: "principal" | "notary") => {
			const fromSlot = findSignerSlotScheduledAt({
				slots: aptRow?.sessionSignerSlots,
				role,
			})
			if (fromSlot) {
				const parsed = new Date(fromSlot)
				return Number.isNaN(parsed.getTime()) ? fallbackSchedule : parsed
			}
			return fallbackSchedule
		}

		if (isPreSignedEnpDoconchain && clientUserId) {
			rows.push({
				appointmentId,
				documentFileObjectId: documentId,
				signerUserId: clientUserId,
				signerRole: "principal",
				signingOrder: 1,
				status: "signed",
				signedAt: now,
				scheduledAt: scheduleForRole("principal"),
				createdAt: now,
				updatedAt: now,
			})
		} else if (isPreSignedEnpDoconchain) {
			// ENP-only pre-signed row when principal has no platform account.
		} else if (!clientUserId) {
			return
		} else {
			rows.push({
				appointmentId,
				documentFileObjectId: documentId,
				signerUserId: clientUserId,
				signerRole: "principal",
				signingOrder: 1,
				status: "pending",
				scheduledAt: scheduleForRole("principal"),
				createdAt: now,
				updatedAt: now,
			})
		}

		rows.push({
			appointmentId,
			documentFileObjectId: documentId,
			signerUserId: enpUserId,
			signerRole: "notary",
			signingOrder: rows.length + 1,
			status: "pending",
			scheduledAt: scheduleForRole("notary"),
			createdAt: now,
			updatedAt: now,
		})

		await db.insert(meetingSignatureRequests).values(rows)
	}

	private async assertDocumentOnAppointment(appointmentId: string, documentId: string) {
		const [link] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, documentId)
				)
			)
			.limit(1)
		if (link) return

		// IEN QuickSign: document may exist only via the project row after prune/relink races.
		const [projectDoc] = await db
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.limit(1)
		if (projectDoc) return

		throw new ORPCError("NOT_FOUND", { message: "Document not found on this meeting" })
	}

	private quicksignProjectSelectFields = {
		id: quicksignProjects.id,
		documentFileObjectId: quicksignProjects.documentFileObjectId,
		doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
		plotCompletedAt: quicksignProjects.plotCompletedAt,
		status: quicksignProjects.status,
		signingMode: quicksignProjects.signingMode,
		notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
		notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
		documentPassword: quicksignProjects.documentPassword,
	} as const

	private async prepareMeetingDocumentForLiveSigning(
		enpUserId: string,
		documentId: string,
		appointmentId: string
	) {
		const qs = await this.loadQuicksignProjectForDocument(enpUserId, documentId, appointmentId)
		if (qs && presignedRequiresEnpDoconchainSigning(qs)) {
			await this.repairPrematurePreSignedEnpLocalCompletion(
				qs,
				appointmentId,
				documentId,
				enpUserId
			)
		}
		await this.assertMeetingDocumentAllowsLiveSigning(qs)
		return qs
	}

	/**
	 * Older pre-signed IEN flows marked the notary signed locally before DocOnChain sealing.
	 * Reset so the ENP can open a fresh signing link when no notarized copy exists yet.
	 */
	private async repairPrematurePreSignedEnpLocalCompletion(
		qs: {
			id: string
			status: string
			notarizedFileObjectId: string | null
			plotCompletedAt?: Date | null
			doconchainProjectUuid?: string | null
		},
		appointmentId: string,
		documentId: string,
		_enpUserId: string
	): Promise<void> {
		if (qs.notarizedFileObjectId?.trim()) return

		const [apt] = await db
			.select({
				confirmedAt: appointments.confirmedAt,
				createdAt: appointments.createdAt,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const sessionStartedAt = apt?.confirmedAt ?? apt?.createdAt ?? null

		const [notaryRow] = await db
			.select({
				status: meetingSignatureRequests.status,
				signedAt: meetingSignatureRequests.signedAt,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentId),
					eq(meetingSignatureRequests.signerRole, "notary")
				)
			)
			.limit(1)

		if (notaryRow?.status !== "signed" && qs.status !== "completed") return

		const plotCompletedAt = qs.plotCompletedAt ?? null

		if (plotCompletedAt && notaryRow?.status === "signed" && notaryRow.signedAt) {
			// Post-plot local confirmation — keep; list/sign sync reconciles with DocOnChain.
			if (notaryRow.signedAt >= plotCompletedAt) return
		} else {
			const notarySignedDuringSession =
				notaryRow?.status === "signed" &&
				sessionStartedAt !== null &&
				notaryRow.signedAt !== null &&
				notaryRow.signedAt >= sessionStartedAt
			if (notarySignedDuringSession) return
		}

		const now = new Date()
		if (notaryRow?.status === "signed") {
			await db
				.update(meetingSignatureRequests)
				.set({ status: "pending", signedAt: null, updatedAt: now })
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentId),
						eq(meetingSignatureRequests.signerRole, "notary")
					)
				)
		}
		if (qs.status === "completed") {
			await db
				.update(quicksignProjects)
				.set({ status: "pending_signatures", completedAt: null, updatedAt: now })
				.where(eq(quicksignProjects.id, qs.id))
		}
	}

	private async assertMeetingDocumentAllowsLiveSigning(
		qs:
			| {
					id: string
					signingMode?: string
					doconchainProjectUuid?: string | null
					plotCompletedAt?: Date | null
			  }
			| null
			| undefined
	): Promise<void> {
		if (!qs?.id) return
		if (!(await this.notarizedArchive.isPreSignedQuicksignProject(qs.id))) return
		if (presignedHasDoconchainProject(qs)) return
		throw new ORPCError("BAD_REQUEST", {
			message: "Pre-signed documents skip live plotting and signing in DocOnChain",
		})
	}

	private assertMeetingDocumentPlotCompleted(
		qs: { plotCompletedAt: Date | null } | null | undefined
	): void {
		if (!qs?.plotCompletedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Signature fields have not been plotted yet. Use Plot Signature Fields first before signing.",
			})
		}
	}

	/**
	 * Prefer the QuickSign row linked to this appointment (IEN review queues create one
	 * appointment per document). Fall back to ENP + file id for legacy meeting flows.
	 */
	private async loadQuicksignProjectForDocument(
		enpUserId: string,
		documentId: string,
		appointmentId?: string
	) {
		if (appointmentId) {
			const [byAppointmentDoc] = await db
				.select(this.quicksignProjectSelectFields)
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, appointmentId),
						eq(quicksignProjects.documentFileObjectId, documentId)
					)
				)
				.limit(1)
			if (byAppointmentDoc) return byAppointmentDoc

			const [byAppointment] = await db
				.select(this.quicksignProjectSelectFields)
				.from(quicksignProjects)
				.where(eq(quicksignProjects.appointmentId, appointmentId))
				.orderBy(desc(quicksignProjects.createdAt))
				.limit(1)
			if (byAppointment?.documentFileObjectId === documentId) return byAppointment
		}

		const [row] = await db
			.select(this.quicksignProjectSelectFields)
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.orderBy(desc(quicksignProjects.updatedAt))
			.limit(1)
		return row
	}

	private async loadGuestInviteRows(sessionRoomId: string): Promise<GuestInviteForSignerList[]> {
		try {
			return await db
				.select({
					id: sessionRoomGuestInvites.id,
					inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
					inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
					intendedRole: sessionRoomGuestInvites.intendedRole,
					appearanceMode: sessionRoomGuestInvites.appearanceMode,
				})
				.from(sessionRoomGuestInvites)
				.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
		} catch {
			try {
				const rows = await db
					.select({
						id: sessionRoomGuestInvites.id,
						inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
						inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
						intendedRole: sessionRoomGuestInvites.intendedRole,
					})
					.from(sessionRoomGuestInvites)
					.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
				return rows.map(row => ({ ...row, appearanceMode: null }))
			} catch {
				try {
					const rows = await db
						.select({
							id: sessionRoomGuestInvites.id,
							inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
							inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
						})
						.from(sessionRoomGuestInvites)
						.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
					return rows.map(row => ({ ...row, intendedRole: null, appearanceMode: null }))
				} catch {
					return []
				}
			}
		}
	}

	private async resolveInvitedGuestUserIdsFromRows(
		inviteRows: GuestInviteForSignerList[]
	): Promise<string[]> {
		const resolved: string[] = []
		for (const row of inviteRows) {
			if (row.inviteeUserId) {
				resolved.push(row.inviteeUserId)
				continue
			}
			const [user] = await db
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(${users.email}) = ${row.inviteeEmail.trim().toLowerCase()}`)
				.limit(1)
			if (user) resolved.push(user.id)
		}
		return resolved
	}

	private async loadEmails(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map
		const rows = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, userIds))
		for (const r of rows) {
			if (r.email) map.set(r.id, r.email)
		}
		return map
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map

		const [cRows, eRows, uRows] = await Promise.all([
			db
				.select({
					userId: clientProfiles.userId,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({
					userId: enpProfiles.userId,
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)),
		])

		for (const c of cRows) {
			map.set(c.userId, `${c.firstName} ${c.lastName}`.trim())
		}
		for (const e of eRows) {
			const parts = [e.prefix, e.firstName, e.lastName, e.suffix].filter(Boolean)
			map.set(e.userId, parts.join(" ").trim() || "ENP")
		}
		for (const u of uRows) {
			if (!map.has(u.id) && u.name) map.set(u.id, u.name)
		}
		for (const id of userIds) {
			if (!map.has(id)) map.set(id, "User")
		}
		return map
	}

	/**
	 * Add principals/witnesses before plotting. ENP is already a Signer on the project when
	 * `creatorAsViewer` is false at create time — do not call addSigner ME here (keeps Viewer off).
	 */
	private async syncDoconchainPlotSigners(args: {
		enpUserId: string
		projectUuid: string
		signers: { userId: string; role: MeetingSignerRole }[]
		userMeta: Map<string, { firstName: string; lastName: string; email: string }>
		/** Pre-signed REN/IEN: principal already signed on PDF; ENP plots notary fields only. */
		preSignedEnpOnly?: boolean
	}) {
		const guestSigners = args.signers.filter(s => s.userId !== args.enpUserId)
		if (args.preSignedEnpOnly) {
			try {
				await this.syncDoconchainProjectSigners({
					...args,
					signers: guestSigners,
					signerRole: "Viewer",
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Pre-signed plot: skipped DocOnChain viewer registration on project …${args.projectUuid.slice(-8)}: ${msg.slice(0, 220)}`
				)
			}
			return
		}
		if (!guestSigners.length) {
			throw new Error("At least one principal or witness is required before plotting")
		}
		await this.syncDoconchainProjectSigners({
			...args,
			signers: guestSigners,
		})
	}

	/**
	 * Registers missing guest signers on the DocOnChain project. The ENP is already a signer when
	 * `creatorAsViewer` is false at create time — do not call addSigner ME (returns 401). Idempotent.
	 */
	private async syncDoconchainProjectSigners(args: {
		enpUserId: string
		projectUuid: string
		signers: { userId: string; role: MeetingSignerRole }[]
		userMeta: Map<string, { firstName: string; lastName: string; email: string }>
		/** Pre-signed parties join as `Viewer` so they appear on the audit trail and certificate. */
		signerRole?: "Signer" | "Viewer"
	}) {
		const enp = await this.loadEnpRow(args.enpUserId)
		if (!enp?.email) {
			throw new Error("ENP profile email is required for DocOnChain signer registration")
		}

		const token = await this.dc.getAccessToken(enp.email, {
			allowOrgFallback: true,
			preferGenerated: true,
		})
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid: args.projectUuid,
		})
		const onProjectEmails = new Set((details?.signers ?? []).map(s => s.email.trim().toLowerCase()))

		const guestSigners = args.signers.filter(s => s.userId !== args.enpUserId)
		const signingGroup = 1

		for (let i = 0; i < guestSigners.length; i++) {
			const signer = guestSigners[i]!
			const meta = args.userMeta.get(signer.userId)
			if (!meta) {
				if (args.signerRole === "Viewer") continue
				throw new Error(`Missing signer metadata for user ${signer.userId}`)
			}

			const emailNorm = meta.email.trim().toLowerCase()
			if (onProjectEmails.has(emailNorm)) continue

			await this.dc.addSigner({
				token,
				projectUuid: args.projectUuid,
				email: meta.email,
				firstName: meta.firstName,
				lastName: meta.lastName,
				sequence: signingGroup,
				signerType: "GUEST",
				signerRole: args.signerRole,
			})
			onProjectEmails.add(emailNorm)

			this.log.debug(
				`DC addSigner project=${args.projectUuid.slice(0, 8)}… group=${signingGroup} order=${i + 1} email=${meta.email} type=GUEST role=${args.signerRole ?? "Signer"}`
			)
		}
	}

	/** Fresh draft project (no signers) for re-plot after signer changes post-plot. */
	private async recreateDraftDoconchainProjectForMeetingDocument(args: {
		apt: typeof appointments.$inferSelect
		documentId: string
		qsId: string
	}): Promise<string> {
		const [docLink] = await db
			.select({ displayName: appointmentDocuments.displayName })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, args.apt.id),
					eq(appointmentDocuments.fileObjectId, args.documentId)
				)
			)
			.limit(1)

		const documentName = docLink?.displayName?.trim() || "document.pdf"
		const subOrgIds = await this.resolveEnpSubOrgIds(args.apt.enpUserId)
		const [qsRow] = await db
			.select({
				signingMode: quicksignProjects.signingMode,
				documentPassword: quicksignProjects.documentPassword,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, args.qsId))
			.limit(1)
		const stampLayout = qsRow?.signingMode === "pre_signed" ? "presigned" : "live"
		const { uuid, documentPassword } = await createDoconchainProjectWithEnbStamp(
			this.registry,
			this.doconchainProvision,
			{
				enpUserId: args.apt.enpUserId,
				subOrgIds,
				fileObjectId: args.documentId,
				documentName,
				sessionMode: args.apt.sessionMode,
				logContext: "meeting.upload",
				stampLayout,
				signingMode: qsRow?.signingMode ?? (stampLayout === "presigned" ? "pre_signed" : "live"),
				appointmentId: args.apt.id,
				creatorAsViewer: false,
				documentPassword: qsRow?.documentPassword?.trim() || resolveDoconchainDocumentPassword(),
			}
		)

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				doconchainProjectUuid: uuid,
				documentPassword,
				plotCompletedAt: null,
				status: "draft",
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, args.qsId))

		this.log.debug(
			`Recreated draft DC project for re-plot appointment=${args.apt.id} document=${args.documentId} uuid=…${uuid.slice(-12)}`
		)
		return uuid
	}

	private async resolveEnpSubOrgIds(enpUserId: string): Promise<string[]> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return enp?.subOrgId ? [enp.subOrgId] : []
	}

	private async loadEnpRow(enpUserId: string) {
		const [row] = await db
			.select({
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row
	}

	private async loadSignerUserMeta(
		userIds: string[]
	): Promise<Map<string, { firstName: string; lastName: string; email: string }>> {
		const map = new Map<string, { firstName: string; lastName: string; email: string }>()
		if (!userIds.length) return map

		const emails = await this.loadEmails(userIds)
		const [cRows, eRows] = await Promise.all([
			db
				.select({
					userId: clientProfiles.userId,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({
					userId: enpProfiles.userId,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
		])

		for (const c of cRows) {
			const email = emails.get(c.userId)
			if (email) map.set(c.userId, { firstName: c.firstName, lastName: c.lastName, email })
		}
		for (const e of eRows) {
			const email = emails.get(e.userId)
			if (email) map.set(e.userId, { firstName: e.firstName, lastName: e.lastName, email })
		}
		for (const id of userIds) {
			if (map.has(id)) continue
			const email = emails.get(id)
			if (!email) continue
			map.set(id, { firstName: "Guest", lastName: ".", email })
		}
		return map
	}
}
