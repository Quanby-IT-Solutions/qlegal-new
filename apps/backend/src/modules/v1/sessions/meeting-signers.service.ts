import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm"
import type { Response } from "express"

import {
	defaultSignerAppearance,
	documentSigningInputFromUnknown,
	expectedSessionSignerCountForDocumentSigning,
	isRequesterOnlyParty,
	isQueuedSignerAdmission,
	orderQueuedSignersBySchedule,
	sessionUsesVideoMeeting,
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
	documentReviewRequestFiles,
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
import { toDoconchainPlotterUserMessage } from "@/services/doconchain/lib/doconchain-plotter-user-message"
import {
	DocusignEsignService,
	type DocusignEnvelopeSigner,
} from "@/services/docusign/docusign-esign.service"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { defaultSigningProviderForNewProjects } from "@/common/signing/default-signing-provider"
import { docusignEmbeddedReturnUrl, env, usesDocusignForLiveSigning } from "@/config/env.config"
import { bookingClientBelongsToMeeting } from "@/modules/v1/appointments/lib/booking-client-in-split-child"
import { assertMeetingParticipantAccess } from "@/modules/v1/appointments/lib/meeting-participation"
import { assertMeetingNotarizedPdfViewAllowed } from "@/modules/v1/appointments/lib/meeting-payment-gates"
import { assertEnpCommissionAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-enp-commission-active"
import { assertGovernmentIdAllowsNotarialActs } from "@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts"
import { assertAppointmentNotarizationNotFrozen } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"
import { EventsService } from "@/modules/v1/events/events.service"
import { FilesService } from "@/modules/v1/files/files.service"
import type { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import { revealQsignDocumentPassword } from "@/modules/v1/qsign-document-access/lib/document-access-password"
import { findQsignDocumentAccessForProject } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import {
	completePreSignedDocumentSigning,
	markQsignPreSignedPartiesSigned,
} from "@/modules/v1/quicksign/lib/complete-pre-signed-document-signing"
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
	isViewerAssignment,
	presignedAnnotationsFromSigningDetails,
	preSignedAssignmentAlreadySigned,
} from "@/modules/v1/quicksign/lib/presigned-party-annotations"
import { loadQsignPreSignedPartyUserIds } from "@/modules/v1/quicksign/lib/qsign-pre-signed-parties"
import {
	presignedHasDoconchainProject,
	presignedNeedsEnpSealCeremony,
	presignedRequiresEnpDoconchainSigning,
} from "@/modules/v1/quicksign/lib/resolve-quicksign-signing-mode"
import {
	appointmentUploaderIsRequesterOnly,
	preSignedInvitedPartyEmailsFromSigningDetails,
	reviewFileSigningDetailsForAppointmentFile,
	toSignInvitedPartyEmailsFromSigningDetails,
	toSignUserIdsFromSigningDetails,
} from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import { uploadListAnnotationsFromSigningDetails } from "@/modules/v1/quicksign/lib/upload-list-annotations"
import type { QuicksignService } from "@/modules/v1/quicksign/quicksign.service"
import { isSealedQsignProject } from "@/modules/v1/registry/lib/registry-act-populate-guard"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	canPrepareMeetingSigning,
	MEETING_SIGNING_PREP_WINDOW_MESSAGE,
} from "@/modules/v1/sessions/lib/can-prepare-meeting-signing"
import {
	buildDoconchainSignerSequences,
	enpDoconchainSequence,
	viewerDoconchainSequence,
} from "@/modules/v1/sessions/lib/doconchain-signing-sequence"
import { isEnpPresentInMeeting } from "@/modules/v1/sessions/lib/enp-meeting-presence"
import { pinHybridUploaderFirst } from "@/modules/v1/sessions/lib/hybrid-uploader-first"
import {
	getMeetingClientKycIdForEnp,
	openMeetingClientKycImageForEnp,
	type MeetingKycImageSide,
} from "@/modules/v1/sessions/lib/meeting-client-kyc-id"
import {
	getMeetingEnpKycIdForParticipant,
	openMeetingEnpKycImageForParticipant,
} from "@/modules/v1/sessions/lib/meeting-enp-kyc-id"
import {
	currentMeetingRosterTurnIds,
	effectiveSigningTurnRows,
	isSignerTurn,
} from "@/modules/v1/sessions/lib/meeting-signing-turn"
import {
	isPendingInviteSignerUserId,
	pendingInviteSignerParticipants,
	type GuestInviteForSignerList,
} from "@/modules/v1/sessions/lib/pending-invite-signer-participants"
import { resolvePresignedAutoViewerUserIds } from "@/modules/v1/sessions/lib/presigned-auto-viewers"
import { computePendingSignerReorder } from "@/modules/v1/sessions/lib/reorder-meeting-document-signers"
import { loadSignerDisplayNames } from "@/modules/v1/sessions/lib/signer-display-names"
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
import { SessionSignerQueueService } from "@/modules/v1/sessions/session-signer-queue.service"
import { notarialActReplacesFilenameJurat } from "@/utils/doconchain-notarial-template"

import { applyQsignSignerReconcile } from "./lib/apply-qsign-signer-reconcile"
import {
	isReviewManagedAppointment,
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE,
} from "./lib/is-review-managed-appointment"
import { materializeQsignFieldsToMeetingScope } from "./lib/materialize-qsign-meeting-fields"
import {
	assignedToSignUserIds,
	confirmedQuicksignToSignEmails,
	intendedLiveSignerUserIds,
	mixedToSignReconcileFields,
	shouldEnrollMixedToSignParty,
	splitMixedDoconchainParticipants,
	toSignUserIdsFromConfirmedQuicksignSigners,
} from "./lib/mixed-to-sign-reconcile-status"
import {
	keepQsignPlotOnSignerSync,
	planQsignSignerReconcile,
	QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE,
	qsignRosterLockedAfterSend,
	qsignSignerRowsSync,
} from "./lib/qsign-signer-reconcile"
import { relinkMeetingSignerEmail } from "./lib/relink-meeting-signer-email"
import type { MeetingEnbSigningService } from "./meeting-enb-signing.service"

type MeetingSignerRole = "notary" | "principal" | "witness"
type SignerAppearanceMode = "in_person" | "remote"
type QuicksignSignerPersistRow = {
	firstName: string
	lastName: string
	email: string
	role: "principal" | "witness" | "notary"
	sequenceOrder: number
	signedAt?: Date | null
	/** The platform user this row stands for, from the roster sync. Never derived from email. */
	userId?: string | null
}

/** Breaks circular import with quicksign.service.ts at module load time. */
const lazyQuicksignService = () =>
	require("../quicksign/quicksign.service")
		.QuicksignService as typeof import("../quicksign/quicksign.service").QuicksignService

/** Breaks circular import with ien-attestation.service.ts at module load time. */
const lazyIenAttestationService = () =>
	require("../ien-attestation/ien-attestation.service")
		.IenAttestationService as typeof import("../ien-attestation/ien-attestation.service").IenAttestationService

/** Breaks circular import with meeting-enb-signing.service.ts at module load time. */
const lazyMeetingEnbSigningService = () =>
	require("./meeting-enb-signing.service")
		.MeetingEnbSigningService as typeof import("./meeting-enb-signing.service").MeetingEnbSigningService

@Injectable()
export class MeetingSignersService {
	private readonly log = new Logger(MeetingSignersService.name)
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
		@Inject(forwardRef(lazyMeetingEnbSigningService))
		private readonly meetingEnbSigning: MeetingEnbSigningService,
		private readonly signerQueue: SessionSignerQueueService
	) {}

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

	/**
	 * After every meeting signer is recorded locally: open/complete ENB so End session does not
	 * wait on a manual Complete notarization click. Sealed PDF archive still happens on View /
	 * webhook — View remains required before ending.
	 */
	private scheduleMeetingDocumentCompletionJobs(args: {
		appointmentId: string
		documentId: string
	}): void {
		this.scheduleProgressiveEnbSync(args.appointmentId, args.documentId)
	}

	async listMeetingSignerParticipants(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId?: string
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

		const includeBookingClient = await bookingClientBelongsToMeeting(apt)
		// Appointment-wide "I'm not a signer": drop the uploader from the signer roster entirely
		// (not just unselectable). They are not a principal and must not block other signers.
		const appointmentRequesterOnly = await appointmentUploaderIsRequesterOnly(apt.id)
		const includeUploaderAsParticipant = includeBookingClient && !appointmentRequesterOnly
		const userIds = [
			...new Set([
				apt.enpUserId,
				...(includeUploaderAsParticipant ? [apt.clientUserId] : []),
				...guestIds,
				...invitedGuestIds,
			]),
		]
		const emails = await this.loadEmails(userIds)
		const names = await this.loadDisplayNames(userIds)

		const out: MeetingSignerParticipant[] = []
		for (const userId of userIds) {
			const email = emails.get(userId)
			if (!email) continue
			let role: MeetingSignerParticipant["role"] = "guest_signer"
			if (userId === apt.enpUserId) role = "enp"
			else if (userId === apt.clientUserId) role = "client"
			const inviteRole =
				inviteRoleByUserId.get(userId) ?? inviteRoleByEmail.get(email.trim().toLowerCase())
			// Requester-only uploaders are not principals — do not invent a principal seat for them.
			const intendedSignerRole =
				inviteRole ??
				(role === "client" && !appointmentRequesterOnly ? ("principal" as const) : undefined)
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

		const documentFileId = documentId?.trim()
		if (documentFileId) {
			const details = await reviewFileSigningDetailsForAppointmentFile(apt.id, documentFileId)
			const emailByUserId = new Map(out.map(p => [p.userId, p.email] as const))
			const annotations = presignedAnnotationsFromSigningDetails(details, {
				clientUserId: apt.clientUserId,
				emailByUserId,
			})
			for (const participant of out) {
				const annotation = annotations.get(participant.userId)
				if (!annotation) continue
				participant.signingStatus = annotation.signingStatus
				participant.signedAt = annotation.signedAt
				participant.signedLocation = annotation.signedLocation
			}
			// Who the uploader listed on this document, so Add Signers starts prefilled.
			// Requester-only annotation applies on hybrid too so the uploader stays unselectable.
			const uploadList = uploadListAnnotationsFromSigningDetails(details, {
				clientUserId: apt.clientUserId,
				emailByUserId,
			})
			for (const participant of out) {
				// "I'm not a signer" on this document: Add Signers leaves the uploader out.
				if (
					uploadList.requesterOnly &&
					participant.role === "client" &&
					participant.userId === apt.clientUserId
				) {
					participant.documentUploaderRequesterOnly = true
					// Mixed appointments: this document is requester-only even when others are not.
					delete participant.intendedSignerRole
				}
				if (apt.sessionMode === "hybrid") continue
				if (uploadList.onlyMe) participant.documentOnlyMe = true
				const listed = uploadList.byUserId.get(participant.userId)
				if (!listed) continue
				participant.onUploadList = true
				participant.uploadName = listed.uploadName
				participant.uploadRole = listed.uploadRole
			}
		}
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

	/**
	 * After a DocOnChain recipient decline the envelope is terminal — minting the old
	 * signing link is blocked. Recreate a fresh draft project for the same appointment
	 * document and signer roster so the ENP can re-plot; new links go out after plot.
	 */
	async restartMeetingDocumentSigning(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<ListMeetingDocumentSignerAssignmentsResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
		await this.assertDocumentOnAppointment(apt.id, documentId)

		const declineKey = `${apt.id}:${documentId}`
		if (!this.dcDeclinedDocs.has(declineKey)) {
			const qsProbe = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
			const projectUuid = qsProbe?.doconchainProjectUuid?.trim()
			if (projectUuid) {
				const enp = await this.loadEnpRow(apt.enpUserId)
				if (enp?.email) {
					try {
						const details = await this.loadDoconchainDetailsForMeeting(enp.email, projectUuid)
						if (details && isDoconchainEnvelopeDeclined(details)) {
							this.dcDeclinedDocs.add(declineKey)
						}
					} catch {
						/* ignore — fall through to explicit decline requirement below */
					}
				}
			}
		}
		if (!this.dcDeclinedDocs.has(declineKey)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Signing can only be restarted after a recipient declined the Blockchain document.",
			})
		}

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

		const signers = rows
			.filter(r => r.signerUserId !== apt.enpUserId)
			.map(r => ({
				userId: r.signerUserId,
				role: (r.signerRole === "witness" ? "witness" : "principal") as MeetingSignerRole,
				...(r.appearanceMode === "in_person" || r.appearanceMode === "remote"
					? { appearanceMode: r.appearanceMode as SignerAppearanceMode }
					: {}),
			}))

		if (signers.length === 0) {
			const qs = await this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id)
			const isPreSignedEnpOnly = qs ? presignedNeedsEnpSealCeremony(qs) : false
			if (!isPreSignedEnpOnly) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Assign signers before restarting the signing project.",
				})
			}
		}

		this.dcDeclinedDocs.delete(declineKey)

		return this.setMeetingDocumentSigners(ctx, meetingId, documentId, signers, {
			allowAssignedWithoutLiveJoin: true,
		})
	}

	async setMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		signers: {
			userId: string
			role: MeetingSignerRole
			appearanceMode?: SignerAppearanceMode
			participationRole?: "signer" | "viewer"
		}[],
		options?: {
			preservePlottedProject?: boolean
			quicksignSignerRows?: QuicksignSignerPersistRow[]
			/** Restart-after-decline: keep already-assigned people even if they left the video room. */
			allowAssignedWithoutLiveJoin?: boolean
		}
	): Promise<ListMeetingDocumentSignerAssignmentsResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		await this.assertCanManageMeetingSigning(ctx, apt)
		await this.assertEnpCommissionActiveForNotarialActs(apt.enpUserId)
		if (
			!(await canPrepareMeetingSigning(
				{
					appointmentStatus: apt.status,
					actorUserId: ctx.userId,
					enpUserId: apt.enpUserId,
				},
				{ enpPreSession: true }
			))
		) {
			throw new ORPCError("BAD_REQUEST", { message: MEETING_SIGNING_PREP_WINDOW_MESSAGE })
		}

		await this.assertDocumentOnAppointment(apt.id, documentId)

		const [apptDoc] = await db
			.select({
				expectedSessionSignerCount: appointmentDocuments.expectedSessionSignerCount,
				sessionSignerRoles: appointmentDocuments.sessionSignerRoles,
				sessionSignerSlots: appointmentDocuments.sessionSignerSlots,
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

		const isPreSigned = qs?.id
			? await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
			: await isPreSignedMeetingDocument(apt.id, documentId)
		// Live documents still cannot gain new people mid-session. Pre-signed
		// documents stay assignable until plot so the ENP can add viewers manually.
		if (existingSignerRows.length > 0 && !isPreSigned) {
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
		// Live DocOnChain needs a project UUID. qsign initiate only stamps signingProvider —
		// no DocOnChain row — so UUID absence must not block assign for that path.
		if (!isPreSigned && !qs?.doconchainProjectUuid?.trim() && !isQsignSigningProject(qs)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Initiate the signing process for this document before assigning signers",
			})
		}
		if (!qs?.id) {
			throw new ORPCError("BAD_REQUEST", { message: "QuickSign project is required" })
		}
		const quicksignProject = qs
		const hadPlotted = Boolean(quicksignProject.plotCompletedAt)
		const isQsignProject = isQsignSigningProject(quicksignProject)

		// Pass documentId so requester-only uploaders are annotated and never fail live-join
		// when a stale FE still includes them in the submitted roster (they are filtered below).
		const participants = await this.listMeetingSignerParticipants(ctx, meetingId, documentId)
		const participantIds = new Set(participants.filter(p => !p.pendingJoin).map(p => p.userId))
		/**
		 * Remote / hybrid-remote require LiveKit (or invite) participation before assignment.
		 * Pure IEN and hybrid in-person parties skip the video room — assign from the roster
		 * like IEN when they have an account.
		 * Pre-signed upload parties / explicit viewers are auto-merged after this gate and
		 * must not fail the live-join check when re-submitted from a stale assignment list.
		 */
		const previouslyAssignedIds = new Set(existingSignerRows.map(r => r.signerUserId))
		const preSignedPartyUserIds = isPreSigned
			? await loadQsignPreSignedPartyUserIds(apt.id, documentId)
			: new Set<string>()
		const missingLiveJoinUserIds: string[] = []
		for (const s of signers) {
			if (isPendingInviteSignerUserId(s.userId)) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"That invitee must join (or have an account) before they can be assigned as a signer",
				})
			}
			if (s.participationRole === "viewer" || preSignedPartyUserIds.has(s.userId)) {
				continue
			}
			const appearanceForGate: SignerAppearanceMode | undefined =
				s.appearanceMode === "in_person" || s.appearanceMode === "remote"
					? s.appearanceMode
					: apt.sessionMode === "hybrid"
						? defaultSignerAppearance({
								sessionMode: "hybrid",
								isAppointmentClient: s.userId === apt.clientUserId,
								isEnp: s.userId === apt.enpUserId,
								clientPreferredAppearance: apt.clientAppearanceMode,
							})
						: undefined
			const needsLiveJoin = signerUsesVideoMeeting(apt.sessionMode, appearanceForGate)
			const skipLiveJoin =
				options?.allowAssignedWithoutLiveJoin === true && previouslyAssignedIds.has(s.userId)
			if (needsLiveJoin && !participantIds.has(s.userId) && !skipLiveJoin) {
				missingLiveJoinUserIds.push(s.userId)
			}
		}
		if (missingLiveJoinUserIds.length > 0) {
			const [emails, names] = await Promise.all([
				this.loadEmails(missingLiveJoinUserIds),
				this.loadDisplayNames(missingLiveJoinUserIds),
			])
			const labels = missingLiveJoinUserIds.map(userId => {
				const name = names.get(userId)?.trim()
				const email = emails.get(userId)?.trim()
				if (name && email) return `${name} (${email})`
				return name || email || userId
			})
			throw new ORPCError("BAD_REQUEST", {
				message:
					labels.length === 1
						? `${labels[0]} must join the meeting before they can be assigned as a signer`
						: `These signers must join the meeting before they can be assigned: ${labels.join(", ")}`,
			})
		}

		// Queued admission ignores the submitted sequence and the hybrid uploader pin.
		// Seat order still pairs each person to the next slot of their role; schedule time
		// then decides who signs first. The ENP is appended last below.
		const queuedAdmission = isQueuedSignerAdmission(apt.signerAdmissionMode)
		const quoteSlots = apptDoc?.sessionSignerSlots?.length
			? apptDoc.sessionSignerSlots
			: apt.sessionSignerSlots
		const submittedNonEnp = signers.filter(s => s.userId !== apt.enpUserId)
		const requesterOnlyUploader = await this.isRequesterOnlyUploader(apt.id, documentId)
		const orderedNonEnp = queuedAdmission
			? orderQueuedSignersBySchedule(submittedNonEnp, quoteSlots ?? [], apt.enpUserId)
			: pinHybridUploaderFirst(submittedNonEnp, apt)
		// Stale FE selections must not re-add a requester-only uploader as a signer.
		const nonEnp =
			requesterOnlyUploader && apt.clientUserId
				? orderedNonEnp.filter(signer => signer.userId !== apt.clientUserId)
				: orderedNonEnp
		const preSignedEnpOnly =
			isPreSigned && presignedNeedsEnpSealCeremony(quicksignProject) && nonEnp.length === 0
		if (nonEnp.length === 0 && !preSignedEnpOnly) {
			throw new ORPCError("BAD_REQUEST", {
				message: "At least one signer besides the ENP (notary) is required",
			})
		}

		// The pre-signed uploader must remain assigned even when the ENP adds another unsigned
		// principal. That uploader attests and signs the ENB pad; uploaded parties are marked as
		// viewers below, while to-sign parties still receive live signing fields.
		const preSignedClientPrincipalId =
			isPreSigned &&
			!requesterOnlyUploader &&
			apt.clientUserId &&
			apt.clientUserId !== apt.enpUserId &&
			!nonEnp.some(signer => signer.userId === apt.clientUserId)
				? apt.clientUserId
				: null

		// Invited / upload pre_signed parties are auto-viewers — Add Signers only chooses live
		// in-session signers. Merge them here so MSR + DocOnChain Viewer sync stay in one pass.
		const autoPresignedViewers = isPreSigned
			? await this.resolvePresignedInvitedViewerSigners({
					appointmentId: apt.id,
					documentId,
					enpUserId: apt.enpUserId,
					existingUserIds: new Set([
						...nonEnp.map(s => s.userId),
						...(preSignedClientPrincipalId ? [preSignedClientPrincipalId] : []),
						apt.enpUserId,
					]),
				})
			: []

		// ENP/notary always signs last among live parties; auto viewers follow (same as ENB ensure).
		// Put the uploader first when they are not already in the submitted roster so party/field
		// order stays stable.
		const orderedSigners = [
			...(preSignedClientPrincipalId
				? [
						{
							userId: preSignedClientPrincipalId,
							role: "principal" as MeetingSignerRole,
							appearanceMode: undefined as SignerAppearanceMode | undefined,
							participationRole: undefined as "signer" | "viewer" | undefined,
						},
					]
				: []),
			...nonEnp.map(s => ({
				userId: s.userId,
				role: (s.role === "witness" ? "witness" : "principal") as MeetingSignerRole,
				appearanceMode: s.appearanceMode,
				participationRole: s.participationRole,
			})),
			{
				userId: apt.enpUserId,
				role: "notary" as MeetingSignerRole,
				appearanceMode: undefined as SignerAppearanceMode | undefined,
				participationRole: undefined as "signer" | "viewer" | undefined,
			},
			...autoPresignedViewers.map(party => ({
				userId: party.userId,
				role: (party.role === "witness" ? "witness" : "principal") as MeetingSignerRole,
				appearanceMode: undefined as SignerAppearanceMode | undefined,
				participationRole: "viewer" as const,
			})),
		]

		const userMeta = await this.loadSignerUserMeta(orderedSigners.map(s => s.userId))
		for (const s of orderedSigners) {
			if (!userMeta.has(s.userId)) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Each signer must have a profile with email before assignment",
				})
			}
		}

		await this.enforceQuoteParticipantModes(apt, orderedSigners, userMeta)

		// QUA-297: on a pre-signed file, signers still marked Unsigned sign during the session.
		const toSignUserIds = isPreSigned
			? await this.loadToSignUserIds(apt.id, documentId, apt.clientUserId, userMeta)
			: new Set<string>()
		// QSign pre-signed: only the parties on the signed upload are already signed. Witnesses and
		// extra principals added later sign live in QSign with their own fields.
		const qsignPreSignedPartyIds =
			isPreSigned && isQsignProject
				? await loadQsignPreSignedPartyUserIds(apt.id, documentId)
				: null
		const signedOnUpload = (userId: string) =>
			qsignPreSignedPartyIds ? qsignPreSignedPartyIds.has(userId) : !toSignUserIds.has(userId)

		if (isPreSigned) {
			const details = await reviewFileSigningDetailsForAppointmentFile(apt.id, documentId)
			const parsed = documentSigningInputFromUnknown(details)
			const liveCap = expectedSessionSignerCountForDocumentSigning({
				mode: "pre_signed",
				parties: parsed?.parties ?? [],
			})
			maxSigners = Math.max(maxSigners, liveCap)
		}

		const capCount = orderedSigners.filter(s => {
			if (s.userId === apt.enpUserId) return true
			return !isViewerAssignment({
				isEnp: false,
				isPreSignedDocument: isPreSigned,
				isToSign: toSignUserIds.has(s.userId),
				participationRole: s.participationRole,
			})
		}).length
		if (capCount > maxSigners) {
			throw new ORPCError("BAD_REQUEST", {
				message: `This document allows up to ${maxSigners} signers (set when you sent the quote).`,
			})
		}

		if (!isPreSigned && !isQsignProject) {
			const projectUuid = quicksignProject.doconchainProjectUuid?.trim()
			if (!projectUuid) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Initiate the signing process for this document before assigning signers",
				})
			}
		}

		const now = new Date()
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
					const alreadySigned =
						isPreSigned &&
						role !== "notary" &&
						(s.participationRole === "viewer" || signedOnUpload(s.userId))
					return [
						{
							firstName: meta.firstName,
							lastName: meta.lastName,
							email: meta.email,
							role,
							sequenceOrder: 0,
							signedAt: alreadySigned ? now : null,
							userId: s.userId,
						},
					]
				})

		// QSign IEN projects reconcile signer rows in place so plotted fields survive Prepare and
		// Send. The roster lock applies to live signing links only: on pre-signed projects,
		// principalSigningInviteSentAt records attestation invites sent before signing links exist.
		// REN and hybrid on QSign keep the old replace and plot reset.
		const signerRowsSync = qsignSignerRowsSync({
			signingProvider: quicksignProject.signingProvider,
			isPreSigned,
			sessionMode: apt.sessionMode,
		})
		const qsignLinksSent = !isPreSigned && Boolean(quicksignProject.principalSigningInviteSentAt)
		if (signerRowsSync === "reconcile" && qsignLinksSent) {
			const existingQsignSigners = await db
				.select({
					id: quicksignSigners.id,
					role: quicksignSigners.role,
					email: quicksignSigners.email,
					userId: quicksignSigners.userId,
					sequenceOrder: quicksignSigners.sequenceOrder,
				})
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, quicksignProject.id))
			const { rosterChanged } = planQsignSignerReconcile(existingQsignSigners, signerRowsToPersist)
			if (
				qsignRosterLockedAfterSend({
					sync: signerRowsSync,
					linksSent: qsignLinksSent,
					rosterChanged,
				})
			) {
				throw new ORPCError("BAD_REQUEST", { message: QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE })
			}
		}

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
			const preSignedPartyAlreadySigned = preSignedAssignmentAlreadySigned({
				qsignPartyIds: qsignPreSignedPartyIds,
				isPreSigned,
				role,
				userId: s.userId,
				enpUserId: apt.enpUserId,
				isToSign: toSignUserIds.has(s.userId),
				participationRole: s.participationRole,
			})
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
				signingProvider: isQsignProject ? "qsign" : defaultSigningProviderForNewProjects(),
				createdAt: now,
				updatedAt: now,
			})
			order += 1
		}

		// T-012: an IEN QSign project keeps its signer rows (and so the fields plotted on them,
		// which cascade on delete). Every other project still replaces the rows wholesale.
		let qsignRosterChanged = false
		if (signerRowsSync === "reconcile") {
			const reconciled = await applyQsignSignerReconcile(
				quicksignProject.id,
				signerRowsToPersist,
				now
			)
			qsignRosterChanged = reconciled.rosterChanged
		} else {
			await db.delete(quicksignSigners).where(eq(quicksignSigners.projectId, quicksignProject.id))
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
					userId: s.userId ?? null,
					createdAt: now,
					updatedAt: now,
				})
				quicksignOrder += 1
			}
		}

		this.log.debug(
			`setMeetingDocumentSigners appointment=${apt.id} document=${documentId} count=${orderedSigners.length}`
		)

		if (isPreSigned && presignedHasDoconchainProject(quicksignProject)) {
			// Invited/assigned pre-signed parties must appear as DocOnChain Viewers (QUA-297
			// unsigned parties stay Signers). Sync on assign — not only at plot complete.
			// Prefer ensure/replace over removeSignersExceptOwner so a sent envelope is not mutated.
			const projectUuid = quicksignProject.doconchainProjectUuid!.trim()
			const guestSigners = orderedSigners
				.filter(s => s.userId !== apt.enpUserId)
				.map(s => ({
					userId: s.userId,
					role: s.role as MeetingSignerRole,
				}))
			// Live to_sign parties stay Signers; everyone else on the roster (including auto-enrolled
			// invited pre_signed parties) becomes a DocOnChain Viewer.
			const viewers = guestSigners.filter(s => !toSignUserIds.has(s.userId))
			const unsignedSigners = guestSigners.filter(s => toSignUserIds.has(s.userId))
			const sequences = buildDoconchainSignerSequences({
				liveSignerUserIdsInOrder: unsignedSigners.map(s => s.userId),
				enpUserId: apt.enpUserId,
			})
			const enpSequence = enpDoconchainSequence(sequences, apt.enpUserId)
			const viewerSequence = viewerDoconchainSequence(enpSequence)
			const viewerSequences = new Map(viewers.map(v => [v.userId, viewerSequence] as const))
			try {
				if (viewers.length) {
					await this.syncDoconchainProjectSigners({
						enpUserId: apt.enpUserId,
						projectUuid,
						signers: viewers,
						userMeta,
						signerRole: "Viewer",
						sequenceByUserId: viewerSequences,
					})
				}
				if (unsignedSigners.length) {
					await this.syncDoconchainProjectSigners({
						enpUserId: apt.enpUserId,
						projectUuid,
						signers: unsignedSigners,
						userMeta,
						signerRole: "Signer",
						sequenceByUserId: sequences,
					})
				}
				await this.ensureEnpDoconchainSequenceLast({
					enpUserId: apt.enpUserId,
					projectUuid,
					sequence: enpSequence,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("BAD_REQUEST", {
					message: `Could not register pre-signed parties as DocOnChain Viewers: ${msg.slice(0, 240)}`,
				})
			}
		} else if (!isPreSigned && !isQsignProject && hadPlotted && options?.preservePlottedProject) {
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
		} else if (isQsignProject && signerRowsSync === "reconcile") {
			// QSign IEN has no DocOnChain draft to rebuild. Prepare and Send
			// (preservePlottedProject) keep the plot while the roster is unchanged, and copy the
			// plotted fields to meeting scope where parties and the ENP sign. A real roster change,
			// any other re-assign, or any REN/hybrid re-assign clears the plot as before.
			const keepPlot = keepQsignPlotOnSignerSync({
				sync: signerRowsSync,
				hadPlotted,
				preservePlottedProject: options?.preservePlottedProject,
				rosterChanged: qsignRosterChanged,
				linksSent: qsignLinksSent,
			})
			if (hadPlotted && !keepPlot) {
				await db
					.update(quicksignProjects)
					.set({
						plotCompletedAt: null,
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, quicksignProject.id))
			}
			if (keepPlot) {
				await materializeQsignFieldsToMeetingScope({
					projectId: quicksignProject.id,
					appointmentId: apt.id,
					documentFileObjectId: documentId,
					enpUserId: apt.enpUserId,
				})
			}
		} else if (!isPreSigned) {
			await db
				.update(quicksignProjects)
				.set({
					plotCompletedAt: null,
					status: "draft",
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, quicksignProject.id))

			// Certificate signers are baked into Create Project from party MSRs.
			// Upload-time projects only know the appointment client; recreate after every live
			// assign (not only post-plot) so every principal/witness appears on the notarial cert.
			if (quicksignProject.doconchainProjectUuid?.trim()) {
				try {
					await this.recreateDraftDoconchainProjectForMeetingDocument({
						apt,
						documentId,
						qsId: quicksignProject.id,
					})
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					throw new ORPCError("BAD_REQUEST", {
						message: hadPlotted
							? `Could not reset DocOnChain project for re-plotting: ${msg.slice(0, 240)}`
							: `Could not refresh the notarial certificate for the assigned signers: ${msg.slice(0, 240)}`,
					})
				}
			}
		}

		if (isPreSigned && !presignedNeedsEnpSealCeremony(quicksignProject)) {
			await completePreSignedDocumentSigning({
				projectId: quicksignProject.id,
				appointmentId: apt.id,
				documentFileId: documentId,
				signingProvider: quicksignProject.signingProvider,
			})
		}
		// QSign writes the notarial book entry when the ENP seals, so there is nothing to sync
		// for a QSign pre-signed document until its package is sealed.
		if (
			isPreSigned &&
			!presignedHasDoconchainProject(quicksignProject) &&
			(!isQsignProject || isSealedQsignProject(quicksignProject))
		) {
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

		if (!quicksignProject.signersConfirmedAt) {
			await db
				.update(quicksignProjects)
				.set({ signersConfirmedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, quicksignProject.id))
		}

		await this.emitMeetingSigningUpdated(apt.id, documentId)
		if (queuedAdmission) {
			await this.signerQueue.reorderWaitingBySigningOrder(apt.id)
		}
		this.scheduleProgressiveEnbSync(apt.id, documentId)

		return this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
	}

	/**
	 * Mid-session: permute unsigned non-notary signingOrder only.
	 * Does not delete MSR rows, clear plot, or recreate DocOnChain projects.
	 */
	async reorderMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		pendingSignerUserIds: string[]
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
					"Signing order can only be changed during an active session, or by an assigned secretary after the booking is confirmed",
			})
		}
		if (isQueuedSignerAdmission(apt.signerAdmissionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Queued one-at-a-time sessions follow each signer’s schedule — order cannot be changed manually",
			})
		}

		await this.assertDocumentOnAppointment(apt.id, documentId)

		const rows = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		if (rows.length === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Assign signers before changing signing order",
			})
		}

		const computed = computePendingSignerReorder({
			rows,
			pendingSignerUserIds,
			sessionMode: apt.sessionMode,
			clientUserId: apt.clientUserId,
		})
		if (!computed.ok) {
			throw new ORPCError("BAD_REQUEST", { message: computed.message })
		}

		const now = new Date()
		for (const update of computed.updates) {
			await db
				.update(meetingSignatureRequests)
				.set({ signingOrder: update.signingOrder, updatedAt: now })
				.where(eq(meetingSignatureRequests.id, update.id))
		}

		await this.emitMeetingSigningUpdated(apt.id, documentId)
		return this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
	}

	async listMeetingDocumentSigners(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string
	): Promise<ListMeetingDocumentSignersResult> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		const [, initialQs] = await Promise.all([
			this.assertDocumentOnAppointment(apt.id, documentId),
			this.loadQuicksignProjectForDocument(apt.enpUserId, documentId, apt.id),
		])
		let qs = initialQs
		if (qs?.signingProvider === "qsign") await relinkMeetingSignerEmail(apt.id, documentId)

		if (qs && presignedNeedsEnpSealCeremony(qs)) {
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
					signingProvider: meetingSignatureRequests.signingProvider,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, documentId)
					)
				)
				.orderBy(asc(meetingSignatureRequests.signingOrder))

		const [isPreSigned, initialRows, initialQsSignerCount, enp, notaryPresent] = await Promise.all([
			qs?.id
				? this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
				: isPreSignedMeetingDocument(apt.id, documentId),
			loadSignatureRows(),
			countQsSigners(qs?.id),
			this.loadEnpRow(apt.enpUserId),
			// Same check the qsign signing guards use: other signers wait until the ENP connects.
			sessionUsesVideoMeeting(apt.sessionMode)
				? isEnpPresentInMeeting(db, apt.id, apt.enpUserId)
				: Promise.resolve(true),
		])
		let rows = initialRows
		const qsSignerCount = initialQsSignerCount
		const resolvedSigningMode = qs?.signingMode ?? (isPreSigned ? "pre_signed" : "live")
		const declineKey = `${apt.id}:${documentId}`

		let liveToSignCount = 0
		let listedToSignUserIds = new Set<string>()
		let qsignPreSignedPartyIds: Set<string> | null = null
		if (isPreSigned && presignedHasDoconchainProject(qs ?? {})) {
			const reconciled = await this.reconcileMixedPreSignedMeetingSigners({
				appointmentId: apt.id,
				documentId,
				enpUserId: apt.enpUserId,
				clientUserId: apt.clientUserId,
			})
			listedToSignUserIds = reconciled.toSignUserIds
			liveToSignCount = reconciled.toSignUserIds.size
			rows = await loadSignatureRows()
		}
		if (isPreSigned && qs?.signingProvider === "qsign") {
			qsignPreSignedPartyIds = await loadQsignPreSignedPartyUserIds(apt.id, documentId)
			// Self-heal: upload pre_signed parties must not stay pending on MSR and block the ENP.
			const needsPreSignedHeal =
				Boolean(qs.id) &&
				rows.some(
					r =>
						r.signerRole !== "notary" &&
						r.status !== "signed" &&
						qsignPreSignedPartyIds!.has(r.signerUserId)
				)
			if (needsPreSignedHeal && qs.id) {
				await markQsignPreSignedPartiesSigned({
					projectId: qs.id,
					appointmentId: apt.id,
					documentFileId: documentId,
				})
				rows = await loadSignatureRows()
			}
		}

		// Signer status is written by the DocOnChain webhook (Start, Finish, project.signed,
		// project.completed). This list is a database read. awaitDoconchainSync is ignored so an
		// open signing screen cannot call GET /my/projects every 15 seconds.
		const userIds = rows.map(r => r.signerUserId)
		const [emails, names] = await Promise.all([
			this.loadEmails(userIds),
			this.loadDisplayNames(userIds),
		])

		// Turn order ignores pending MSR for parties who already signed the uploaded PDF
		// (QSign) or who are DocOnChain viewers on a pre_signed file.
		let treatAsSignedForTurn: ReadonlySet<string> | null = qsignPreSignedPartyIds
		if (!treatAsSignedForTurn && isPreSigned) {
			treatAsSignedForTurn = new Set(
				rows
					.filter(
						r => r.signerRole !== "notary" && !listedToSignUserIds.has(r.signerUserId)
					)
					.map(r => r.signerUserId)
			)
		}
		const turnRows = effectiveSigningTurnRows(rows, treatAsSignedForTurn)
		const currentSignerIds = new Set(currentMeetingRosterTurnIds(turnRows))
		// The signer email correction (QUA-711) addresses the quicksign_signers slot,
		// so the roster carries the slot id the ENP UI needs to call it (QUA-716).
		const slotIdByUserId = new Map<string, string>()
		// Slots nobody has joined from. A mistyped address usually belongs to no
		// account at all, so it never produces a meeting_signature_requests row and
		// would otherwise be invisible to the ENP — the one roster entry they most
		// need to correct (QUA-716 follow-up).
		const unlinkedSigners: Array<{
			quicksignSignerId: string
			email: string
			displayName: string
			role: "notary" | "principal" | "witness"
			sequence: number
		}> = []
		if (qs?.id) {
			const slots = await db
				.select({
					id: quicksignSigners.id,
					userId: quicksignSigners.userId,
					email: quicksignSigners.email,
					firstName: quicksignSigners.firstName,
					lastName: quicksignSigners.lastName,
					role: quicksignSigners.role,
					sequenceOrder: quicksignSigners.sequenceOrder,
					signedAt: quicksignSigners.signedAt,
				})
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, qs.id))
			const rosterUserIds = new Set(rows.map(r => r.signerUserId))
			for (const slot of slots) {
				if (slot.userId) {
					slotIdByUserId.set(slot.userId, slot.id)
					if (rosterUserIds.has(slot.userId)) continue
				}
				if (slot.role === "notary" || slot.signedAt) continue
				unlinkedSigners.push({
					quicksignSignerId: slot.id,
					email: slot.email,
					displayName: `${slot.firstName} ${slot.lastName}`.trim() || slot.email,
					role: slot.role === "witness" ? "witness" : "principal",
					sequence: slot.sequenceOrder,
				})
			}
			unlinkedSigners.sort((left, right) => left.sequence - right.sequence)
		}
		const requesterOnlyUploader = await this.isRequesterOnlyUploader(apt.id, documentId)
		const omitRequesterOnlyClientId =
			requesterOnlyUploader && apt.clientUserId && apt.clientUserId !== apt.enpUserId
				? apt.clientUserId
				: null
		const signers = rows
			.filter(r => r.signerUserId !== omitRequesterOnlyClientId)
			.map((r, index) => {
				const lookedUpEmail = emails.get(r.signerUserId)?.trim() ?? ""
				const role: MeetingSignerRole =
					r.signerRole === "witness"
						? "witness"
						: r.signerRole === "principal"
							? "principal"
							: "notary"
				const isViewer =
					isPreSigned &&
					role !== "notary" &&
					(qsignPreSignedPartyIds
						? qsignPreSignedPartyIds.has(r.signerUserId)
						: !listedToSignUserIds.has(r.signerUserId))
				// Presigned viewers are done for turn/UI even when MSR was never stamped.
				let status: "signed" | "current" | "waiting" = "waiting"
				if (r.status === "signed" || isViewer) status = "signed"
				else if (currentSignerIds.has(r.signerUserId)) status = "current"
				return {
					userId: r.signerUserId,
					email: lookedUpEmail || `missing-email-${r.signerUserId}`,
					displayName: names.get(r.signerUserId) ?? "Signer",
					// Reindex only when a requester-only uploader was dropped so the UI shows #1..N.
					sequence: omitRequesterOnlyClientId ? index + 1 : r.signingOrder,
					role,
					signedAt: r.signedAt ? r.signedAt.toISOString() : null,
					status,
					appearanceMode:
						r.appearanceMode === "in_person" || r.appearanceMode === "remote"
							? r.appearanceMode
							: null,
					isViewer,
					quicksignSignerId: slotIdByUserId.get(r.signerUserId) ?? null,
				}
			})

		// Progress / completion count live session signers only. Upload pre_signed
		// viewers stay on the roster with a Presigned badge but do not inflate Signing X of Y.
		const liveSigners = signers.filter(s => !s.isViewer)
		const signedCount = liveSigners.filter(s => s.status === "signed").length
		const totalCount = liveSigners.length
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
			!doconchainDeclined &&
			totalCount > 0 &&
			signedCount === totalCount &&
			partiesComplete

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
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(quicksignProjectId)
			}
			// Background only — this GET stays a DB read. Kick ENB so End session does not wait
			// for a manual Complete notarization click. View still archives the sealed PDF.
			this.scheduleMeetingDocumentCompletionJobs({
				appointmentId: apt.id,
				documentId,
			})
		}

		const notarizationStatus = qs?.status ?? null
		const notarizedStoredInDb = Boolean(qs?.notarizedFileObjectId?.trim())
		// Ready only when sealed bytes are stored — project status "completed" can land
		// before the notarized file object exists and must not unblock End Session / View.
		const notarizedPdfReady = notarizedStoredInDb

		// QuickSign seals keep the PDF password encrypted on the access row (not on the
		// project). Reveal it to this meeting's parties and ENP (already authorized above)
		// so the session's password copy fills in; null when the key cannot open it.
		let documentPassword = qs?.documentPassword?.trim() || null
		if (!documentPassword && qs?.id && notarizedStoredInDb) {
			const qsignAccess = await findQsignDocumentAccessForProject(qs.id)
			documentPassword = qsignAccess
				? revealQsignDocumentPassword(qsignAccess.passwordCiphertext)
				: null
		}

		const rowProvider = sharedSigningProvider(rows.map(row => row.signingProvider))
		const qsProvider = isSigningProviderName(qs?.signingProvider) ? qs.signingProvider : null

		return {
			signers,
			persistedSignerCount: qsSignerCount,
			quicksignProjectId: qs?.id ?? null,
			// Display-only: not part of signedCount / totalCount / turn order.
			unlinkedSigners,
			signedCount,
			totalCount,
			completed,
			plotCompletedAt: qs?.plotCompletedAt?.toISOString() ?? null,
			signersConfirmedAt: qs?.signersConfirmedAt?.toISOString() ?? null,
			doconchainProjectUuid: qs?.doconchainProjectUuid?.trim() ?? null,
			signingMode: resolvedSigningMode,
			// Prefer MSR stamps; fall back to the linked quicksign project when rows are
			// empty or still null (common right after initiate / before first assign).
			signingProvider: rowProvider ?? qsProvider,
			notaryPresent,
			notarizedDocumentUrl,
			notarizationStatus,
			notarizedStoredInDb,
			notarizedPdfReady,
			documentPassword,
			doconchainDeclined,
			liveToSignCount,
		}
	}

	private async syncMeetingSignaturesFromDoconchain(
		appointmentId: string,
		documentFileId: string,
		projectUuid: string,
		enpEmail: string,
		enpUserId: string,
		opts?: { freshSync?: boolean; signerRowsOnly?: boolean }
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
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid,
				bypassCache: opts?.freshSync === true,
			})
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
				enpEmail,
				details.signers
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

				// Pre-signed Viewers stay local-signed. Live `to_sign` principals/witnesses still
				// sync from DocOnChain so they can finish before the ENP.
				if (
					isPreSignedEnpDc &&
					(row.signerRole === "principal" || row.signerRole === "witness") &&
					dcSigner?.isViewer === true
				) {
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

				await this.markMeetingAndQuicksignSignerSigned({
					meetingSignatureRequestId: row.id,
					quicksignProjectId: qsRow?.id ?? null,
					signerEmail: emailNorm,
					signedAt: dcSigner.signedAt ?? now,
					now,
				})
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

			if (anyNewlySigned && !opts?.signerRowsOnly) {
				this.scheduleProgressiveEnbSync(appointmentId, documentFileId)
				void this.emitMeetingSigningUpdated(appointmentId, documentFileId)
			}

			const projectComplete =
				isDoconchainProjectCompleted(details) && (isPreSignedEnpDc || partiesComplete)
			if ((anyNewlySigned || projectComplete) && !opts?.signerRowsOnly) {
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

	private async syncMeetingSignaturesFromDocusign(
		appointmentId: string,
		documentFileId: string,
		envelopeId: string,
		enpUserId: string
	): Promise<boolean> {
		try {
			const status = await this.docusign.getEnvelopeStatus(envelopeId)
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

		const isQsign = isQsignSigningProject(qs)
		const isPreSigned = await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
		const preSignedArchiveOnly = isPreSigned && !presignedNeedsEnpSealCeremony(qs)
		// qsign and archive-only pre-signed projects have no DocOnChain UUID — serve local sealed bytes.
		const archiveWithoutDoconchain = preSignedArchiveOnly || isQsign
		if (!archiveWithoutDoconchain && !qs.doconchainProjectUuid?.trim()) {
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

		if (archiveWithoutDoconchain) {
			const allSignedLocally = rowsBeforeSync.every(r => r.status === "signed")
			if (!allSignedLocally) {
				throw new ORPCError("BAD_REQUEST", {
					message: isQsign
						? "Notarized PDF is available after all assigned signers have signed"
						: "Notarized PDF is available after the session is created for this document",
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
				accessChannel: "meeting",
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
		const alreadySignedLocally =
			rowsBeforeSync.length > 0 && rowsBeforeSync.every(r => r.status === "signed")

		// Signer rows are written by the webhook. View must not call GET /my/projects when they are already signed.
		const dcCompleted =
			qs.status === "completed" ||
			alreadySignedLocally ||
			(await this.syncMeetingSignaturesFromDoconchain(
				apt.id,
				documentId,
				projectUuid,
				enp.email,
				apt.enpUserId
			))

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

		await this.notarizedArchive.streamQuicksignNotarizedPdf(qs.id, res, {
			download: opts?.download === true,
			quickResolve: true,
			onStored: () => this.emitMeetingSigningUpdated(apt.id, documentId),
			accessChannel: "meeting",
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

		const isQsign = isQsignSigningProject(qs)
		const isPreSigned = await this.notarizedArchive.isPreSignedQuicksignProject(qs.id)
		const preSignedArchiveOnly = isPreSigned && !presignedNeedsEnpSealCeremony(qs)
		const archiveWithoutDoconchain = preSignedArchiveOnly || isQsign
		if (!archiveWithoutDoconchain && !qs.doconchainProjectUuid?.trim()) {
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

		if (archiveWithoutDoconchain) {
			const allSignedLocally = rowsBeforeSync.every(r => r.status === "signed")
			if (!allSignedLocally) {
				throw new ORPCError("BAD_REQUEST", {
					message: isQsign
						? "Integrated bundle is available after all assigned signers have signed"
						: "Integrated bundle is available after the session is created for this document",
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
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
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

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain signing",
			})
		}

		if (!usesDocusignForLiveSigning(qs?.signingMode)) {
			// Close + reopen Sign: flatten DC sequences so "Next Group" is repaired without re-plot.
			await this.flattenDoconchainParticipantSequencesToOne({
				enpUserId: apt.enpUserId,
				projectUuid,
				enpEmail: enp.email,
			})
			if (ctx.userId === apt.enpUserId && qs && presignedHasDoconchainProject(qs)) {
				// Live to_sign may already be done on DocOnChain while MSR still says Current.
				await this.refreshMixedPreSignedTurnBeforeEnpSign({
					appointmentId: apt.id,
					documentId,
					projectUuid,
					enpUserId: apt.enpUserId,
					enpEmail: enp.email,
					clientUserId: apt.clientUserId,
					signers: assignments.signers,
				})
			}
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

		if (ctx.userId === apt.enpUserId && !usesDocusignForLiveSigning(qs?.signingMode)) {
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
				appointmentId: apt.id,
				documentId,
				clientUserId: apt.clientUserId,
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
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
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

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", {
				message: "ENP profile email is required for DocOnChain signing",
			})
		}

		if (!usesDocusignForLiveSigning(qs?.signingMode)) {
			await this.flattenDoconchainParticipantSequencesToOne({
				enpUserId: apt.enpUserId,
				projectUuid,
				enpEmail: enp.email,
			})
			if (ctx.userId === apt.enpUserId && qs && presignedHasDoconchainProject(qs)) {
				await this.refreshMixedPreSignedTurnBeforeEnpSign({
					appointmentId: apt.id,
					documentId,
					projectUuid,
					enpUserId: apt.enpUserId,
					enpEmail: enp.email,
					clientUserId: apt.clientUserId,
					signers: assignments.signers,
				})
			}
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

		if (ctx.userId === apt.enpUserId && !usesDocusignForLiveSigning(qs?.signingMode)) {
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
				appointmentId: apt.id,
				documentId,
				clientUserId: apt.clientUserId,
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
		// Pure IEN only — hybrid IEN parties use `/ien-sign` presence; remote hybrid uses LiveKit.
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
		if (isPreSignedEnpDoconchain && !qs?.signersConfirmedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Add or confirm signers first, then plot signature fields.",
			})
		}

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

		let signersForPlot = assignments.signers.map(s => ({
			userId: s.userId,
			role: s.role as MeetingSignerRole,
		}))
		let plotToSignUserIds: Set<string> | undefined
		if (isPreSignedEnpDoconchain) {
			const reconciled = await this.reconcileMixedPreSignedMeetingSigners({
				appointmentId: apt.id,
				documentId,
				enpUserId: apt.enpUserId,
				clientUserId: apt.clientUserId,
			})
			plotToSignUserIds = reconciled.toSignUserIds
			const refreshed = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
			signersForPlot = refreshed.signers.map(s => ({
				userId: s.userId,
				role: s.role as MeetingSignerRole,
			}))
		}
		const userMeta = await this.loadSignerUserMeta(signersForPlot.map(s => s.userId))

		if (usesDocusignForLiveSigning(qs?.signingMode)) {
			try {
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
					returnUrl: docusignEmbeddedReturnUrl({
						kind: "plot",
						projectId: qs?.id,
						meetingId,
						documentId,
					}),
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
				toSignUserIds: isPreSignedEnpDoconchain
					? (plotToSignUserIds ??
						(await this.loadToSignUserIds(apt.id, documentId, apt.clientUserId, userMeta)))
					: undefined,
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
				const assignedPartySignerCount = signersForPlot.filter(
					s => s.role === "principal" || s.role === "witness"
				).length
				// Multi-signer sessions: upload-time stamp listed only the appointment client.
				// Rebuild before first plot so the cert matches assigned principals/witnesses
				// (also covers sessions assigned before recreate-on-assign was added).
				let needsRecreate =
					qs.status === "pending_signatures" ||
					(!isPreSignedEnpDoconchain && assignedPartySignerCount > 1)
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
				// An affidavit filename selects the jurat certificate. Rebuild a draft when
				// the ENP chose a different notarial act, such as acknowledgment.
				if (!needsRecreate) {
					const [docAct] = await db
						.select({
							notarizationType: appointmentDocuments.notarizationType,
							documentType: appointmentDocuments.documentType,
							displayName: appointmentDocuments.displayName,
						})
						.from(appointmentDocuments)
						.where(
							and(
								eq(appointmentDocuments.appointmentId, apt.id),
								eq(appointmentDocuments.fileObjectId, documentId)
							)
						)
						.limit(1)
					const [reviewAct] = await db
						.select({
							notarizationType: documentReviewRequestFiles.notarizationType,
							documentType: documentReviewRequestFiles.documentType,
						})
						.from(documentReviewRequestFiles)
						.where(eq(documentReviewRequestFiles.fileObjectId, documentId))
						.limit(1)
					needsRecreate = notarialActReplacesFilenameJurat({
						documentName: docAct?.displayName,
						documentType: docAct?.documentType || reviewAct?.documentType,
						notarizationType: docAct?.notarizationType || reviewAct?.notarizationType,
					})
				}
				// Older pre-signed projects enrolled the client from the stamp. Rebuild so
				// Plot Signature Fields lists only the ENP who created the project.
				if (isPreSignedEnpDoconchain) {
					const presignedKey = `${apt.id}:${documentId}`
					const presignedFail = this.lastApiIntegrationCreateFailureAt.get(presignedKey) ?? 0
					if (Date.now() - presignedFail >= this.apiIntegrationCreateFailureCooldownMs) {
						needsRecreate = true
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
			// Raw DocOnChain status/body stays in server logs for QA/devs; never shown in the UI.
			this.log.warn(
				`Could not open DocOnChain plotter (meeting) appointment=${apt.id} document=${documentId}: ${msg.slice(0, 500)}`
			)
			throw new ORPCError("BAD_REQUEST", {
				message: toDoconchainPlotterUserMessage(msg),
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
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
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
		if (isPreSignedEnpDoconchain && !qs?.signersConfirmedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Add or confirm signers first, then plot signature fields.",
			})
		}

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

		let signersForDc = assignments.signers.map(s => ({
			userId: s.userId,
			role: s.role as MeetingSignerRole,
		}))
		let confirmToSignUserIds: Set<string> | undefined
		if (isPreSignedEnpDoconchain) {
			const reconciled = await this.reconcileMixedPreSignedMeetingSigners({
				appointmentId: apt.id,
				documentId,
				enpUserId: apt.enpUserId,
				clientUserId: apt.clientUserId,
			})
			confirmToSignUserIds = reconciled.toSignUserIds
			const refreshed = await this.listMeetingDocumentSignerAssignments(ctx, meetingId, documentId)
			signersForDc = refreshed.signers.map(s => ({
				userId: s.userId,
				role: s.role as MeetingSignerRole,
			}))
		}
		const userMeta = await this.loadSignerUserMeta(signersForDc.map(s => s.userId))
		const projectUuid = this.requireMeetingDoconchainProjectUuid(qs)

		const enp = await this.loadEnpRow(apt.enpUserId)
		if (!enp?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: usesDocusignForLiveSigning(qs.signingMode)
					? "ENP profile email is required for DocuSign"
					: "ENP profile email is required for DocOnChain signing",
			})
		}

		if (usesDocusignForLiveSigning(qs.signingMode)) {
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

		// ENP already clicked Send in Blockchain before answering Yes. Mutating a
		// sent envelope (removeSignersExceptOwner + re-add Viewers) is what made
		// pre-signed "Saving…" hang — skip straight to plot-complete when left draft.
		try {
			const token = await this.dc.getAccessToken(enp.email, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid,
				bypassCache: true,
			})
			if (
				details &&
				!isDoconchainEnvelopeDeclined(details) &&
				!isDoconchainProjectStillDraft(details.projectStatus)
			) {
				const plotCompletedAt = await this.persistPlotCompleteAndNotify({
					quicksignProjectId: qs.id,
					appointmentId: apt.id,
					documentId,
				})
				return { ok: true, plotCompletedAt }
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`markMeetingDocumentPlotComplete sent-check failed document=${documentId}: ${msg.slice(0, 200)}`
			)
		}

		try {
			await this.syncDoconchainPlotSigners({
				enpUserId: apt.enpUserId,
				projectUuid,
				signers: signersForDc,
				userMeta,
				preSignedEnpOnly: isPreSignedEnpDoconchain,
				toSignUserIds: isPreSignedEnpDoconchain
					? (confirmToSignUserIds ??
						(await this.loadToSignUserIds(apt.id, documentId, apt.clientUserId, userMeta)))
					: undefined,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not register signers in DocOnChain: ${msg.slice(0, 240)}`,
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
		const [qs] = await db
			.select({
				documentPassword: quicksignProjects.documentPassword,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, args.quicksignProjectId))
			.limit(1)
		if (!qs?.doconchainProjectUuid?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "E-sign project is not ready yet",
			})
		}
		if (!qs.documentPassword?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Document open-password is missing for this DocOnChain project. Recreate the e-sign project before confirming plot so the sealed PDF is password-protected.",
			})
		}

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				plotCompletedAt: now,
				status: "pending_signatures",
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, args.quicksignProjectId))
		// Hybrid: once plotting is confirmed, IEN/REN modes can no longer change.
		// Lock once per appointment — but still send IEN links for every plotted document.
		// Gating link sends on the first lock skipped email/QChat/toast for docs 2+ in multi-doc hybrids.
		await db
			.update(appointments)
			.set({ hybridSignersLockedAt: now, updatedAt: now })
			.where(
				and(
					eq(appointments.id, args.appointmentId),
					eq(appointments.sessionMode, "hybrid"),
					sql`${appointments.hybridSignersLockedAt} is null`
				)
			)
		// Plotting is the moment in-person (IEN) signers have something to sign on THIS document;
		// remote (REN) signers already hold their meeting link. No-op when the appointment is not hybrid.
		try {
			await this.quicksign.sendHybridPlotCompleteLinks(args.appointmentId, args.documentId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`Hybrid signing links after plot appointment=${args.appointmentId} document=${args.documentId}: ${msg.slice(0, 200)}`
			)
		}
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
		await assertAppointmentNotarizationNotFrozen(apt)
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
			if (allSigned) {
				this.scheduleMeetingDocumentCompletionJobs({
					appointmentId: apt.id,
					documentId,
				})
			}
			return { ok: true }
		}

		if (projectUuid && qs && usesDocusignForLiveSigning(qs.signingMode)) {
			try {
				await this.syncMeetingSignaturesFromDocusign(apt.id, documentId, projectUuid, apt.enpUserId)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(`Post-sign DocuSign sync skipped: ${msg.slice(0, 120)}`)
			}
			const [syncedRow] = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(eq(meetingSignatureRequests.id, row.id))
				.limit(1)
			if (syncedRow?.status === "signed") {
				signerStatus = "signed"
			} else {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"DocuSign does not show your signature yet. Finish signing in the DocuSign tab, then try again.",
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
			}
			await this.emitMeetingSigningUpdated(apt.id, documentId)
			if (allSigned) {
				this.scheduleMeetingDocumentCompletionJobs({
					appointmentId: apt.id,
					documentId,
				})
				void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(apt.id).catch(e => {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`IEN finalize after ENP seal appointment=${apt.id}: ${msg.slice(0, 200)}`)
				})
			} else {
				this.scheduleProgressiveEnbSync(apt.id, documentId)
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
		} else if (qs?.id) {
			try {
				await this.quicksign.sendSequentialIenInvitesIfDue(qs.id)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Sequential IEN signing invites after mark signed: ${msg.slice(0, 200)}`)
			}
		}

		await this.emitMeetingSigningUpdated(apt.id, documentId)
		if (allSigned) {
			this.scheduleMeetingDocumentCompletionJobs({
				appointmentId: apt.id,
				documentId,
			})
			void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(apt.id).catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`IEN finalize after ENP seal appointment=${apt.id}: ${msg.slice(0, 200)}`)
			})
		} else {
			this.scheduleProgressiveEnbSync(apt.id, documentId)
		}

		return { ok: true }
	}

	/**
	 * One signer-status read for a DocOnChain webhook. The sealed PDF is not fetched here;
	 * project.completed schedules that once.
	 */
	private async syncWebhookSignersUntilSettled(args: {
		appointmentId: string
		documentId: string
		projectUuid: string
		enpEmail: string
		enpUserId: string
		quicksignProjectId: string
	}): Promise<void> {
		const unsignedBefore = await this.countUnsignedSigners(args.appointmentId, args.documentId)
		await this.syncMeetingSignaturesFromDoconchain(
			args.appointmentId,
			args.documentId,
			args.projectUuid,
			args.enpEmail,
			args.enpUserId,
			{ freshSync: true, signerRowsOnly: true }
		)
		const unsignedAfter = await this.countUnsignedSigners(args.appointmentId, args.documentId)
		if (unsignedAfter.total < unsignedBefore.total) {
			this.scheduleProgressiveEnbSync(args.appointmentId, args.documentId)
			void this.emitMeetingSigningUpdated(args.appointmentId, args.documentId)
			void this.meetingEnbSigning.finalizeDoconchainIenAfterEnpSeal(args.appointmentId).catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`IEN finalize after DocOnChain webhook appointment=${args.appointmentId}: ${msg.slice(0, 200)}`
				)
			})
		}
		if (unsignedAfter.parties > 0) {
			this.log.warn(
				`[DC-WEBHOOK] principal or witness still unsigned after the webhook read quicksign=${args.quicksignProjectId} project_uuid=${args.projectUuid}`
			)
		}
	}

	private async countUnsignedSigners(
		appointmentId: string,
		documentId: string
	): Promise<{ total: number; parties: number }> {
		const rows = await db
			.select({
				status: meetingSignatureRequests.status,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentId)
				)
			)
		let total = 0
		let parties = 0
		for (const row of rows) {
			if (row.status === "signed") continue
			total += 1
			if (row.signerRole !== "notary") parties += 1
		}
		return { total, parties }
	}

	private async markMeetingAndQuicksignSignerSigned(args: {
		meetingSignatureRequestId: string
		quicksignProjectId: string | null
		signerEmail: string
		signedAt: Date
		now: Date
	}): Promise<void> {
		await db
			.update(meetingSignatureRequests)
			.set({ status: "signed", signedAt: args.signedAt, updatedAt: args.now })
			.where(eq(meetingSignatureRequests.id, args.meetingSignatureRequestId))

		const emailNorm = args.signerEmail.trim().toLowerCase()
		if (!args.quicksignProjectId || !emailNorm) return
		await db
			.update(quicksignSigners)
			.set({ signedAt: args.signedAt, updatedAt: args.now })
			.where(
				and(
					eq(quicksignSigners.projectId, args.quicksignProjectId),
					sql`lower(${quicksignSigners.email}) = ${emailNorm}`
				)
			)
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
				await this.syncWebhookSignersUntilSettled({
					appointmentId,
					documentId,
					projectUuid,
					enpEmail: enp.email,
					enpUserId: qs.enpUserId,
					quicksignProjectId: qs.id,
				})
			}
		}

		if (opts.completed) {
			const now = new Date()
			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, qs.id))
			this.log.log(
				`[DC-WEBHOOK] project completed quicksign=${qs.id} project_uuid=${projectUuid ?? "-"}: scheduling archive${qs.notarizedPdfEmailedAt ? "" : " + delivery email"}${appointmentId ? " + registry sync" : ""}`
			)
			this.completedBackgroundJobsScheduled.add(qs.id)
			this.notarizedArchive.scheduleArchiveToS3(qs.id, {
				force: true,
				webhookFetch: true,
				onArchived: () => {
					if (!qs.notarizedPdfEmailedAt) {
						this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(qs.id)
					}
					if (appointmentId && documentId) {
						return this.emitMeetingSigningUpdated(appointmentId, documentId)
					}
				},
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
			// Reserved quote-paid shells still need populate — only skip when finalized.
			if (
				await this.registry.hasFinalizedRegistryActForAppointmentDocument(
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
			if (
				created > 0 ||
				(await this.registry.hasFinalizedRegistryActForAppointmentDocument(
					args.appointmentId,
					args.documentId
				))
			) {
				this.registrySyncDone.add(key)
			}
		})()
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Registry act sync for notarized document skipped: ${msg.slice(0, 200)}`)
			})
			.finally(() => {
				this.registrySyncInflight.delete(key)
			})
	}

	/**
	 * Tell one account that it no longer has access to a signing ceremony (QUA-712).
	 *
	 * This event is private to the revoked account. Other parties are told through
	 * `session:meeting-signing-updated` instead: they refresh their signer list,
	 * they are not kicked. The payload carries no invite secret, and this never
	 * signs the user out of the rest of the product.
	 */
	async emitSignerAccessRevoked(args: {
		revokedUserId: string
		recipientId: string
		quicksignProjectId: string
		appointmentId: string | null
		accessGeneration: number
	}) {
		const payload = {
			recipientId: args.recipientId,
			quicksignProjectId: args.quicksignProjectId,
			appointmentId: args.appointmentId,
			accessGeneration: args.accessGeneration,
		}
		this.events.emitToUser(args.revokedUserId, "session:signer-access-revoked", payload)
		if (!args.appointmentId) return
		// The remaining parties re-read the roster so the corrected address shows.
		await this.emitMeetingSigningUpdated(args.appointmentId)
	}

	/**
	 * QSign pre-signed: every party attested and was stamped signed, so it is the ENP's turn.
	 * Sends the ENP "your turn" email (claimed once) and tells open cards to refetch.
	 */
	async afterPreSignedPartiesAttested(args: {
		appointmentId: string
		documentFileObjectId: string
		quicksignProjectId: string
		signingUpdated: boolean
	}): Promise<void> {
		try {
			await this.quicksign.sendSequentialIenInvitesIfDue(args.quicksignProjectId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`ENP invite after pre-signed attestations: ${msg.slice(0, 200)}`)
		}
		if (args.signingUpdated) {
			await this.emitMeetingSigningUpdated(args.appointmentId, args.documentFileObjectId)
		}
	}

	async emitMeetingSigningUpdated(appointmentId: string, documentFileObjectId?: string) {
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
		enpEmail: string,
		knownDcSigners?: Array<{
			email: string
			status?: string | null
			signedAt?: Date | string | null
		}>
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

		// Caller passes signers from a project read it already made. This check must not
		// start its own GET /my/projects — the meeting list calls it on every poll.
		const dcSigners = knownDcSigners ?? []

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
		enpEmail: string,
		knownDcSigners?: Array<{
			email: string
			status?: string | null
			signedAt?: Date | string | null
		}>
	): Promise<boolean> {
		const pending = await this.loadPendingIenLivePartySigners(
			appointmentId,
			documentFileId,
			enpUserId,
			enpEmail,
			knownDcSigners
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
		let rows = await db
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

		const qs = await this.loadQuicksignProjectForDocument(
			args.enpUserId,
			args.documentId,
			args.appointmentId
		)
		const isPreSignedDoc =
			qs?.signingMode === "pre_signed" ||
			(await isPreSignedMeetingDocument(args.appointmentId, args.documentId))
		let treatAsSigned: ReadonlySet<string> | null = null
		if (isPreSignedDoc && qs?.signingProvider === "qsign") {
			treatAsSigned = await loadQsignPreSignedPartyUserIds(args.appointmentId, args.documentId)
			const needsHeal = rows.some(
				r =>
					r.signerRole !== "notary" &&
					r.status !== "signed" &&
					treatAsSigned!.has(r.signerUserId)
			)
			if (needsHeal && qs.id) {
				await markQsignPreSignedPartiesSigned({
					projectId: qs.id,
					appointmentId: args.appointmentId,
					documentFileId: args.documentId,
				})
				rows = await db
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
			}
		}

		const turnRows = effectiveSigningTurnRows(rows, treatAsSigned)
		if (!isSignerTurn(turnRows, args.signerUserId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for earlier signers to finish before opening your signing link",
			})
		}
		if (
			mine.signerRole === "notary" &&
			turnRows.some(r => r.signerRole !== "notary" && r.status !== "signed")
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for principals and witnesses to finish before the notary signs",
			})
		}

		/**
		 * Prefer live appointment sessionSignerSlots over the MSR copy. REN reschedule updates
		 * slots first; until both are synced (and for older rows), the appointment schedule is
		 * the source of truth for "Available at …".
		 */
		const [apt] = await db
			.select({
				sessionSignerSlots: appointments.sessionSignerSlots,
				scheduledAt: appointments.scheduledAt,
				kind: appointments.kind,
				sessionMode: appointments.sessionMode,
				status: appointments.status,
			})
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		const fromSlot = findSignerSlotScheduledAt({
			slots: apt?.sessionSignerSlots,
			role: mine.signerRole,
		})
		let scheduledAt: Date | null = null
		if (fromSlot) {
			const parsed = new Date(fromSlot)
			scheduledAt = Number.isNaN(parsed.getTime()) ? null : parsed
		} else if (mine.scheduledAt) {
			scheduledAt = mine.scheduledAt
		} else if (apt?.kind === "quicksign" && apt.sessionMode === "in_person") {
			scheduledAt = apt.scheduledAt
		}

		if (
			!isSignerScheduleWindowOpen({
				scheduledAt,
				leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: formatSignerScheduleNotOpenMessage(scheduledAt!, {
					suggestReschedule: apt?.status === "in_session",
				}),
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
	 * On every Sign Document open: force all DocOnChain participants to sequence 1.
	 * Repairs "Next Group" without re-plot — close the signing tab and open Sign again.
	 * Best-effort: never blocks minting the signing link.
	 */
	private async flattenDoconchainParticipantSequencesToOne(args: {
		enpUserId: string
		projectUuid: string
		enpEmail: string
	}): Promise<void> {
		try {
			const enp = await this.loadEnpRow(args.enpUserId)
			if (!enp?.email) return
			const token = await this.dc.getAccessToken(enp.email, {
				allowOrgFallback: true,
				preferGenerated: true,
			})
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid: args.projectUuid,
				bypassCache: true,
			})
			const enpEmailNorm = args.enpEmail.trim().toLowerCase()
			let repaired = 0
			for (const signer of details?.signers ?? []) {
				if (signer.sequence === 1) continue
				const emailNorm = signer.email.trim().toLowerCase()
				const isEnp = emailNorm === enpEmailNorm
				await this.dc.setProjectSignerSequence({
					token,
					projectUuid: args.projectUuid,
					email: signer.email,
					firstName: signer.firstName || (isEnp ? enp.firstName : ""),
					lastName: signer.lastName || (isEnp ? enp.lastName : ""),
					sequence: 1,
					signerRole: signer.isViewer === true ? "Viewer" : "Signer",
					signerType: isEnp ? "ME" : "GUEST",
					signerId: signer.id,
				})
				repaired += 1
			}
			if (repaired > 0) {
				this.log.debug(
					`DC flattened ${repaired} participant sequence(s) to 1 project=${args.projectUuid.slice(0, 8)}…`
				)
			}
		} catch (e) {
			this.log.warn(
				`DC flatten sequences failed project=${args.projectUuid.slice(0, 8)}…: ${
					e instanceof Error ? e.message : String(e)
				}`
			)
		}
	}

	/**
	 * Before the ENP opens a mixed pre-signed seal link: pull live signer finishes from DocOnChain
	 * into MSR (webhook lag), then flatten DC sequences to 1 so Signers show "Awaiting Signature"
	 * (not "Next Group"). Quanby still gates turn order.
	 * Role split uses the upload to_sign roster, not loadToSignUserIds: that helper drops anyone
	 * with signedAt and would re-tag a completed live signer as a DocOnChain Viewer.
	 */
	private async refreshMixedPreSignedTurnBeforeEnpSign(args: {
		appointmentId: string
		documentId: string
		projectUuid: string
		enpUserId: string
		enpEmail: string
		clientUserId: string | null
		signers: { userId: string; role: MeetingSignerRole }[]
	}): Promise<void> {
		await this.syncMeetingSignaturesFromDoconchain(
			args.appointmentId,
			args.documentId,
			args.projectUuid,
			args.enpEmail,
			args.enpUserId,
			{ freshSync: true }
		)

		const userMeta = await this.loadSignerUserMeta(args.signers.map(s => s.userId))
		const emailByUserId = new Map(
			[...userMeta.entries()].map(([userId, meta]) => [userId, meta.email])
		)
		const details = await reviewFileSigningDetailsForAppointmentFile(
			args.appointmentId,
			args.documentId
		)
		const intendedLiveUserIds = intendedLiveSignerUserIds({
			participantUserIds: args.signers.map(signer => signer.userId),
			emailByUserId,
			uploadToSignUserIds: toSignUserIdsFromSigningDetails(details, {
				clientUserId: args.clientUserId,
				emailByUserId,
			}),
		})
		const { liveSigners, viewers } = splitMixedDoconchainParticipants({
			participants: args.signers,
			enpUserId: args.enpUserId,
			intendedLiveUserIds,
		})
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: liveSigners.map(s => s.userId),
			enpUserId: args.enpUserId,
		})
		const enpSequence = enpDoconchainSequence(sequences, args.enpUserId)
		const viewerSequence = viewerDoconchainSequence(enpSequence)
		const viewerSequences = new Map(viewers.map(v => [v.userId, viewerSequence] as const))

		// Sequence-only repair — do not removeSignersExceptOwner on a sent envelope.
		if (liveSigners.length) {
			await this.syncDoconchainProjectSigners({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				signers: liveSigners,
				userMeta,
				signerRole: "Signer",
				sequenceByUserId: sequences,
			})
		}
		if (viewers.length) {
			await this.syncDoconchainProjectSigners({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				signers: viewers,
				userMeta,
				signerRole: "Viewer",
				sequenceByUserId: viewerSequences,
			})
		}
		await this.ensureEnpDoconchainSequenceLast({
			enpUserId: args.enpUserId,
			projectUuid: args.projectUuid,
			sequence: enpSequence,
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
		/** When known (mixed live signers), place ENP last — never leave them at sequence 1. */
		sequence?: number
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
			bypassCache: true,
		})
		const sequence = args.sequence ?? 1
		if (details?.signers.some(s => s.email.trim().toLowerCase() === enpEmailNorm)) {
			await this.ensureEnpDoconchainSequenceLast({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				sequence,
				token,
				enp,
			})
			return
		}

		await this.dc.addSigner({
			token,
			projectUuid: args.projectUuid,
			email: enp.email,
			firstName: enp.firstName,
			lastName: enp.lastName,
			sequence,
			signerType: "ME",
		})
		await this.ensureEnpDoconchainSequenceLast({
			enpUserId: args.enpUserId,
			projectUuid: args.projectUuid,
			sequence,
			token,
			enp,
		})
		this.log.debug(
			`DC addSigner presigned ENP seal project=${args.projectUuid.slice(0, 8)}… email=${enp.email} sequence=${sequence}`
		)
	}

	/**
	 * Plot-time sync only registers guests; finalize can be skipped on later documents in a shared
	 * IEN appointment. Re-sync any missing guests and ensure the recipient exists on the project
	 * before `/link/generate` — otherwise DocOnChain returns 401 for unknown signers.
	 *
	 * Mixed pre_signed: Unsigned (`to_sign`) parties must still be ensured as DocOnChain Signers
	 * (plot may have left them as Viewer, or a later shared-session doc skipped finalize).
	 */
	private async ensureMeetingDoconchainSignersBeforeSignLink(args: {
		enpUserId: string
		projectUuid: string
		signers: { userId: string; role: MeetingSignerRole }[]
		qsId?: string
		signerEmail: string
		signerUserId: string
		appointmentId?: string
		documentId?: string
		clientUserId?: string | null
	}): Promise<void> {
		const isPreSignedEnpDoconchain = args.qsId
			? await this.notarizedArchive.isPreSignedQuicksignProject(args.qsId)
			: false
		if (isPreSignedEnpDoconchain) {
			// ENP seal uses mintPresignedDoconchainAccessLink — skip guest ensure for the notary.
			if (args.signerUserId === args.enpUserId) return
			if (!args.appointmentId || !args.documentId) return

			const userMeta = await this.loadSignerUserMeta(args.signers.map(s => s.userId))
			const toSignUserIds = await this.loadToSignUserIds(
				args.appointmentId,
				args.documentId,
				args.clientUserId ?? null,
				userMeta
			)
			if (!toSignUserIds.has(args.signerUserId)) {
				throw new Error(
					"Pre-signed viewers do not sign on Blockchain — only Unsigned parties and the ENP do"
				)
			}
			const liveSigners = args.signers.filter(
				s => s.userId !== args.enpUserId && toSignUserIds.has(s.userId)
			)
			const sequences = buildDoconchainSignerSequences({
				liveSignerUserIdsInOrder: liveSigners.map(s => s.userId),
				enpUserId: args.enpUserId,
			})
			await this.syncDoconchainProjectSigners({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				signers: liveSigners,
				userMeta,
				signerRole: "Signer",
				sequenceByUserId: sequences,
			})
			await this.ensureEnpDoconchainSequenceLast({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				sequence: enpDoconchainSequence(sequences, args.enpUserId),
			})
			return
		}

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
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: args.signers
				.filter(s => s.userId !== args.enpUserId)
				.map(s => s.userId),
			enpUserId: args.enpUserId,
		})
		const sequence = isEnpSigner
			? enpDoconchainSequence(sequences, args.enpUserId)
			: (sequences.get(args.signerUserId) ?? 1)
		await this.dc.addSigner({
			token,
			projectUuid: args.projectUuid,
			email: signerMeta.email,
			firstName: signerMeta.firstName,
			lastName: signerMeta.lastName,
			sequence,
			signerType: isEnpSigner ? "ME" : "GUEST",
		})
		if (!isEnpSigner) {
			await this.ensureEnpDoconchainSequenceLast({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				sequence: enpDoconchainSequence(sequences, args.enpUserId),
				token,
				enp,
			})
		}
		this.log.debug(
			`DC addSigner before sign link project=${args.projectUuid.slice(0, 8)}… sequence=${sequence} email=${signerMeta.email} type=${isEnpSigner ? "ME" : "GUEST"}`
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
		meetingId: string,
		documentId: string
	): Promise<MeetingClientKycId> {
		this.assertAuthenticated(ctx)
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		const clientDisplayName =
			(await this.loadDisplayNames([apt.clientUserId])).get(apt.clientUserId) ?? "Client"
		return getMeetingClientKycIdForEnp({
			ctx,
			meetingId,
			documentId,
			files: this.files,
			clientDisplayName,
		})
	}

	async streamMeetingClientKycImage(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		documentId: string,
		side: string,
		res: Response
	): Promise<void> {
		await this.pipeMeetingKycImage(res, side, () => {
			if (!ctx?.userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			if (!documentId.trim()) {
				throw new ORPCError("BAD_REQUEST", { message: "documentId is required" })
			}
			return openMeetingClientKycImageForEnp({
				ctx,
				meetingId,
				documentId: documentId.trim(),
				files: this.files,
				side: side as MeetingKycImageSide,
			})
		})
	}

	async streamMeetingEnpKycImage(
		ctx: QlegalSessionContext | null,
		meetingId: string,
		side: string,
		res: Response
	): Promise<void> {
		await this.pipeMeetingKycImage(res, side, () => {
			if (!ctx?.userId) {
				throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			}
			return openMeetingEnpKycImageForParticipant({
				ctx,
				meetingId,
				files: this.files,
				side: side as MeetingKycImageSide,
			})
		})
	}

	private async pipeMeetingKycImage(
		res: Response,
		side: string,
		open: () => Promise<{
			stream: NodeJS.ReadableStream
			contentType: string
			contentLength: number
		}>
	): Promise<void> {
		if (side !== "front" && side !== "back") {
			throw new ORPCError("BAD_REQUEST", { message: "side must be front or back" })
		}
		const opened = await open()
		res.setHeader("Content-Type", opened.contentType || "image/jpeg")
		res.setHeader("Cache-Control", "private, no-store")
		res.setHeader("X-Content-Type-Options", "nosniff")
		if (opened.contentLength > 0) {
			res.setHeader("Content-Length", String(opened.contentLength))
		}
		opened.stream.pipe(res)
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
	/** "I'm not a signer": party 0 of this document's signing details is only the requester. */
	private async isRequesterOnlyUploader(
		appointmentId: string,
		documentId: string
	): Promise<boolean> {
		const details = await reviewFileSigningDetailsForAppointmentFile(appointmentId, documentId)
		return isRequesterOnlyParty(documentSigningInputFromUnknown(details)?.parties[0])
	}

	private async backfillMeetingSignatureRequestsIfMissing(
		appointmentId: string,
		documentId: string,
		enpUserId: string,
		bookingClientUserId: string | null
	): Promise<void> {
		// A requester-only uploader is never seeded as a signer.
		const clientUserId = (await this.isRequesterOnlyUploader(appointmentId, documentId))
			? null
			: bookingClientUserId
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
			qs?.id !== undefined && qs?.id !== null && presignedNeedsEnpSealCeremony(qs)
		// After Add Signers save, do not seed the booking client or anyone else.
		if (qs?.signersConfirmedAt) return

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

		// QUA-297 / mixed pre-signed: booking client may still be `to_sign` and must stay
		// pending so they sign before the ENP. Only mark them signed when they are pre-signed.
		let clientNeedsLiveSign = false
		if (isPreSignedEnpDoconchain && clientUserId) {
			const clientMeta = await this.loadSignerUserMeta([clientUserId])
			const toSign = await this.loadToSignUserIds(
				appointmentId,
				documentId,
				clientUserId,
				clientMeta
			)
			clientNeedsLiveSign = toSign.has(clientUserId)
			rows.push({
				appointmentId,
				documentFileObjectId: documentId,
				signerUserId: clientUserId,
				signerRole: "principal",
				signingOrder: 1,
				status: clientNeedsLiveSign ? "pending" : "signed",
				signedAt: clientNeedsLiveSign ? null : now,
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

		const signingProvider = defaultSigningProviderForNewProjects()
		await db.insert(meetingSignatureRequests).values(rows.map(row => ({ ...row, signingProvider })))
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
		signersConfirmedAt: quicksignProjects.signersConfirmedAt,
		status: quicksignProjects.status,
		signingMode: quicksignProjects.signingMode,
		signingProvider: quicksignProjects.signingProvider,
		notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
		notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
		sealedAt: quicksignProjects.sealedAt,
		documentPassword: quicksignProjects.documentPassword,
		principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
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
		if (presignedNeedsEnpSealCeremony(qs)) return
		throw new ORPCError("BAD_REQUEST", {
			message: "Archive-only pre-signed documents skip live plotting and signing",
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
			// A document can end up with more than one QuickSign row (e.g. a draft placeholder plus the
			// DocOnChain-provisioned project). Without an explicit order the pick is nondeterministic and
			// can land on the UUID-less draft, which then fails "Initiate the signing process…". Prefer a
			// project that already has a DocOnChain project, then the most recently updated.
			const [byAppointmentDoc] = await db
				.select(this.quicksignProjectSelectFields)
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, appointmentId),
						eq(quicksignProjects.documentFileObjectId, documentId)
					)
				)
				.orderBy(
					desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
					desc(quicksignProjects.updatedAt)
				)
				.limit(1)
			if (byAppointmentDoc) return byAppointmentDoc

			const [byAppointment] = await db
				.select(this.quicksignProjectSelectFields)
				.from(quicksignProjects)
				.where(eq(quicksignProjects.appointmentId, appointmentId))
				.orderBy(
					desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
					desc(quicksignProjects.createdAt)
				)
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
			.orderBy(
				desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
				desc(quicksignProjects.updatedAt)
			)
			.limit(1)
		return row
	}

	/**
	 * Hybrid quote bookings fix each participant's IEN/REN at payment. Rejects a signer list that
	 * changes a participant's mode and fills a missing mode from the invite, so the default never
	 * flips it. The booking client's own mode and the ENP are not checked here.
	 */
	private async enforceQuoteParticipantModes(
		apt: Pick<
			typeof appointments.$inferSelect,
			"id" | "sessionMode" | "enpUserId" | "clientUserId"
		>,
		signers: { userId: string; appearanceMode?: SignerAppearanceMode }[],
		userMeta: Map<string, { email: string }>
	): Promise<void> {
		if (apt.sessionMode !== "hybrid") return
		if (!(await isReviewManagedAppointment(apt.id))) return

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)
		if (!room?.id) return
		const invites = await this.loadGuestInviteRows(room.id)
		const modeOf = (mode: string | null | undefined): SignerAppearanceMode | null =>
			mode === "in_person" || mode === "remote" ? mode : null
		const modeByUserId = new Map<string, SignerAppearanceMode>()
		const modeByEmail = new Map<string, SignerAppearanceMode>()
		for (const invite of invites) {
			const mode = modeOf(invite.appearanceMode)
			if (!mode) continue
			if (invite.inviteeUserId) modeByUserId.set(invite.inviteeUserId, mode)
			if (invite.inviteeEmail) modeByEmail.set(invite.inviteeEmail.trim().toLowerCase(), mode)
		}

		for (const s of signers) {
			if (s.userId === apt.enpUserId || s.userId === apt.clientUserId) continue
			const email = userMeta.get(s.userId)?.email?.trim().toLowerCase()
			const fixedMode = modeByUserId.get(s.userId) ?? (email ? modeByEmail.get(email) : undefined)
			if (!fixedMode) continue
			if (s.appearanceMode === undefined) {
				s.appearanceMode = fixedMode
			} else if (s.appearanceMode !== fixedMode) {
				throw new ORPCError("FORBIDDEN", { message: REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE })
			}
		}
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
		return loadSignerDisplayNames(userIds)
	}

	/**
	 * Mixed pre_signed REN file:
	 * - Tagged Pre-signed → MSR `signed` (DocOnChain Viewer); lobby ENB + attestation only
	 * - Tagged Unsigned (`to_sign`) → MSR `pending` (DocOnChain Signer), ordered before the ENP
	 * Self-heals rows that were wrongly marked signed while still needing a DocOnChain signature.
	 */
	private async reconcileMixedPreSignedMeetingSigners(args: {
		appointmentId: string
		documentId: string
		enpUserId: string
		clientUserId: string | null
	}): Promise<{ toSignUserIds: Set<string>; liveSignerIdsInOrder: string[] }> {
		const details = await reviewFileSigningDetailsForAppointmentFile(
			args.appointmentId,
			args.documentId
		)
		const existing = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingOrder: meetingSignatureRequests.signingOrder,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		const seedUserIds = [
			...new Set(
				[args.enpUserId, args.clientUserId, ...existing.map(r => r.signerUserId)].filter(
					(id): id is string => Boolean(id)
				)
			),
		]
		const userMeta = await this.loadSignerUserMeta(seedUserIds)

		const emailByUserId = new Map<string, string>()
		for (const [userId, meta] of userMeta) emailByUserId.set(userId, meta.email)
		const confirmed = await this.loadConfirmedQuicksignToSignContext({
			appointmentId: args.appointmentId,
			documentId: args.documentId,
			enpUserId: args.enpUserId,
			emailByUserId,
		})
		const signersConfirmed = Boolean(confirmed)
		const reviewToSignEmails = toSignInvitedPartyEmailsFromSigningDetails(details)
		const toSignEmailRows = confirmed
			? confirmed.toSignEmails.map(email => ({
					email,
					role: confirmed.roleByEmail.get(email) ?? "principal",
				}))
			: reviewToSignEmails
		const emailRoles = new Map(toSignEmailRows.map(p => [p.email, p.role] as const))
		if (toSignEmailRows.length) {
			const emailMatchers = toSignEmailRows.map(p => sql`lower(${users.email}) = ${p.email}`)
			const userRows = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(or(...emailMatchers))
			const extraIds = userRows.map(r => r.id).filter(id => !userMeta.has(id))
			if (extraIds.length) {
				const extraMeta = await this.loadSignerUserMeta(extraIds)
				for (const [id, meta] of extraMeta) userMeta.set(id, meta)
			}
			for (const row of userRows) {
				if (!userMeta.has(row.id)) {
					userMeta.set(row.id, {
						firstName: "",
						lastName: "",
						email: row.email,
					})
				}
				emailByUserId.set(row.id, row.email)
			}
		}

		const toSignUserIds = confirmed
			? toSignUserIdsFromConfirmedQuicksignSigners({
					signers: [
						...confirmed.toSignEmails.map(email => ({
							email,
							role: confirmed.roleByEmail.get(email) ?? "principal",
							signedAt: null,
						})),
					],
					emailByUserId,
					enpUserId: args.enpUserId,
				})
			: toSignUserIdsFromSigningDetails(details, {
					clientUserId: args.clientUserId,
					emailByUserId,
				})
		for (const [userId, meta] of userMeta) {
			const email = meta.email.trim().toLowerCase()
			if (emailRoles.has(email)) toSignUserIds.add(userId)
		}
		toSignUserIds.delete(args.enpUserId)

		const now = new Date()
		const roleForToSign = (userId: string): MeetingSignerRole => {
			const meta = userMeta.get(userId)
			const email = meta?.email.trim().toLowerCase() ?? ""
			const fromDetails = email ? emailRoles.get(email) : undefined
			if (fromDetails === "witness") return "witness"
			const existingRow = existing.find(r => r.signerUserId === userId)
			if (existingRow?.signerRole === "witness") return "witness"
			return "principal"
		}

		for (const userId of toSignUserIds) {
			const role = roleForToSign(userId)
			const existingRow = existing.find(r => r.signerUserId === userId)
			const enroll = shouldEnrollMixedToSignParty({
				signersConfirmed,
				alreadyAssigned: Boolean(existingRow),
			})
			if (enroll === "skip") continue
			const [updated] = await db
				.update(meetingSignatureRequests)
				.set({
					...mixedToSignReconcileFields(existingRow?.status),
					signerRole: role,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, args.appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, args.documentId),
						eq(meetingSignatureRequests.signerUserId, userId)
					)
				)
				.returning({ id: meetingSignatureRequests.id })
			if (updated) continue
			if (enroll !== "insert") continue
			await db.insert(meetingSignatureRequests).values({
				appointmentId: args.appointmentId,
				documentFileObjectId: args.documentId,
				signerUserId: userId,
				signerRole: role,
				signingOrder: 1,
				status: "pending",
				signedAt: null,
				createdAt: now,
				updatedAt: now,
			})
		}

		const [enpRow] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentId),
					eq(meetingSignatureRequests.signerUserId, args.enpUserId)
				)
			)
			.limit(1)
		if (!enpRow && !signersConfirmed) {
			await db.insert(meetingSignatureRequests).values({
				appointmentId: args.appointmentId,
				documentFileObjectId: args.documentId,
				signerUserId: args.enpUserId,
				signerRole: "notary",
				signingOrder: toSignUserIds.size + 1,
				status: "pending",
				signedAt: null,
				createdAt: now,
				updatedAt: now,
			})
		}

		const rows = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentId)
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		const live = rows
			.filter(r => toSignUserIds.has(r.signerUserId) && r.signerRole !== "notary")
			.sort((a, b) => a.signingOrder - b.signingOrder)
		const enp = rows.filter(r => r.signerUserId === args.enpUserId)
		const viewers = rows.filter(
			r => r.signerUserId !== args.enpUserId && !toSignUserIds.has(r.signerUserId)
		)
		const ordered = [...live, ...enp, ...viewers]
		let order = 1
		for (const row of ordered) {
			if (row.signingOrder !== order) {
				await db
					.update(meetingSignatureRequests)
					.set({ signingOrder: order, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, row.id))
			}
			order += 1
		}

		const assignedUserIds = new Set(rows.map(r => r.signerUserId))
		return {
			toSignUserIds: assignedToSignUserIds({
				signersConfirmed,
				toSignUserIds,
				assignedUserIds,
			}),
			liveSignerIdsInOrder: live.map(r => r.signerUserId),
		}
	}

	/**
	 * Persist invited pre-signed parties onto MSR as already-signed so they appear as DocOnChain
	 * Viewers and receive ENB pad / attestation rows (same path as assigned principals/witnesses).
	 * `setMeetingDocumentSigners` already merges these on Add Signers save; this remains for ENB
	 * pad creation when the ENP has not confirmed the roster yet.
	 */
	async ensurePresignedInvitedPartiesAsMeetingSigners(args: {
		appointmentId: string
		documentId: string
		enpUserId: string
	}): Promise<{ userId: string; role: MeetingSignerRole }[]> {
		const qs = await this.loadQuicksignProjectForDocument(
			args.enpUserId,
			args.documentId,
			args.appointmentId
		)
		// After confirm, assign already enrolled viewers — skip so ENB does not re-insert.
		if (qs?.signersConfirmedAt) return []

		const existing = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentId)
				)
			)
		const existingUserIds = new Set(
			existing.map(r => r.signerUserId).filter((id): id is string => Boolean(id))
		)
		const invited = await this.resolvePresignedInvitedViewerSigners({
			appointmentId: args.appointmentId,
			documentId: args.documentId,
			enpUserId: args.enpUserId,
			existingUserIds,
		})
		if (!invited.length) return []

		let nextOrder = existing.reduce((max, row) => Math.max(max, row.signingOrder ?? 0), 0) + 1
		const now = new Date()
		for (const party of invited) {
			await db
				.insert(meetingSignatureRequests)
				.values({
					appointmentId: args.appointmentId,
					documentFileObjectId: args.documentId,
					signerUserId: party.userId,
					signerRole: party.role === "witness" ? "witness" : "principal",
					signingOrder: nextOrder,
					status: "signed",
					signedAt: now,
					signingProvider: defaultSigningProviderForNewProjects(),
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoNothing({
					target: [
						meetingSignatureRequests.appointmentId,
						meetingSignatureRequests.documentFileObjectId,
						meetingSignatureRequests.signerUserId,
					],
				})
			nextOrder += 1
		}
		return invited
	}

	/**
	 * Invited pre-signed parties from review signing details + session guest invites.
	 * Assign/plot MSR rows alone miss invitees who have not been added as document signers yet.
	 */
	private async resolvePresignedInvitedViewerSigners(args: {
		appointmentId: string
		documentId: string
		enpUserId: string
		existingUserIds: Set<string>
	}): Promise<{ userId: string; role: MeetingSignerRole }[]> {
		const skip = new Set(args.existingUserIds)
		skip.add(args.enpUserId)

		const details = await reviewFileSigningDetailsForAppointmentFile(
			args.appointmentId,
			args.documentId
		)
		// Never enroll Unsigned (`to_sign`) parties as viewers — they must sign live.
		const toSignEmails = new Set(
			toSignInvitedPartyEmailsFromSigningDetails(details).map(p => p.email)
		)
		// Auto-viewers come only from upload pre_signed parties (not unchecked room invites).
		const uploadPreSignedParties = preSignedInvitedPartyEmailsFromSigningDetails(details)

		const invites: Array<{ email: string; userId: string | null }> = []
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, args.appointmentId))
			.limit(1)
		if (room?.id) {
			const inviteRows = await db
				.select({
					inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
					inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
				})
				.from(sessionRoomGuestInvites)
				.where(eq(sessionRoomGuestInvites.sessionRoomId, room.id))
			for (const invite of inviteRows) {
				invites.push({
					email: invite.inviteeEmail.trim().toLowerCase(),
					userId: invite.inviteeUserId,
				})
			}
		}

		const emails = uploadPreSignedParties
			.map(party => party.email.trim().toLowerCase())
			.filter(email => email.length > 0 && !toSignEmails.has(email))
		const userIdByEmail = new Map<string, string>()
		if (emails.length) {
			const emailMatchers = emails.map(email => sql`lower(${users.email}) = ${email}`)
			const userRows = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(or(...emailMatchers))
			for (const row of userRows) {
				userIdByEmail.set(row.email.trim().toLowerCase(), row.id)
			}
		}

		const byUserId = resolvePresignedAutoViewerUserIds({
			uploadPreSignedParties,
			toSignEmails,
			invites,
			skipUserIds: skip,
			userIdByEmail,
		})
		return [...byUserId.entries()].map(([userId, role]) => ({ userId, role }))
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
		/** QUA-297: pre-signed file signers still marked Unsigned — they join as `Signer`. */
		toSignUserIds?: Set<string>
	}) {
		const guestSigners = args.signers.filter(s => s.userId !== args.enpUserId)
		if (args.preSignedEnpOnly) {
			const enp = await this.loadEnpRow(args.enpUserId)
			if (!enp?.email) {
				throw new Error("ENP profile email is required for DocOnChain signer registration")
			}
			const token = await this.dc.getAccessToken(enp.email, {
				allowOrgFallback: true,
				preferGenerated: true,
			})
			await this.dc.removeSignersExceptOwner({
				token,
				projectUuid: args.projectUuid,
				ownerEmail: enp.email,
			})
			// Add Signer does not change an existing email. The stamp enrolled the principal as a
			// Signer, so that row is removed first, then POST /projects/{uuid}/signers with Viewer.
			const toSign = args.toSignUserIds ?? new Set<string>()
			const viewers = guestSigners.filter(s => !toSign.has(s.userId))
			const unsignedSigners = guestSigners.filter(s => toSign.has(s.userId))
			const sequences = buildDoconchainSignerSequences({
				liveSignerUserIdsInOrder: unsignedSigners.map(s => s.userId),
				enpUserId: args.enpUserId,
			})
			const enpSequence = enpDoconchainSequence(sequences, args.enpUserId)
			const viewerSequence = viewerDoconchainSequence(enpSequence)
			const viewerSequences = new Map(viewers.map(v => [v.userId, viewerSequence] as const))
			if (viewers.length) {
				await this.syncDoconchainProjectSigners({
					...args,
					signers: viewers,
					signerRole: "Viewer",
					sequenceByUserId: viewerSequences,
				})
			}
			if (unsignedSigners.length) {
				await this.syncDoconchainProjectSigners({
					...args,
					signers: unsignedSigners,
					signerRole: "Signer",
					sequenceByUserId: sequences,
				})
			}
			await this.ensureEnpDoconchainSequenceLast({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				sequence: enpSequence,
			})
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

	/** Confirmed Add Signers roster: unsigned QuickSign principals/witnesses still need to sign. */
	private async loadConfirmedQuicksignToSignContext(args: {
		appointmentId: string
		documentId: string
		enpUserId: string
		emailByUserId: Map<string, string>
	}): Promise<{
		toSignUserIds: Set<string>
		toSignEmails: string[]
		roleByEmail: Map<string, "principal" | "witness">
	} | null> {
		const qs = await this.loadQuicksignProjectForDocument(
			args.enpUserId,
			args.documentId,
			args.appointmentId
		)
		if (!qs?.signersConfirmedAt || !qs.id) return null
		const qsSigners = await db
			.select({
				email: quicksignSigners.email,
				role: quicksignSigners.role,
				signedAt: quicksignSigners.signedAt,
				sequenceOrder: quicksignSigners.sequenceOrder,
			})
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, qs.id))
		const toSignEmails = confirmedQuicksignToSignEmails(qsSigners)
		const emailByUserId = new Map(args.emailByUserId)
		if (toSignEmails.length) {
			const emailMatchers = toSignEmails.map(email => sql`lower(${users.email}) = ${email}`)
			const userRows = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(or(...emailMatchers))
			for (const row of userRows) emailByUserId.set(row.id, row.email)
		}
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, args.enpUserId))
			.limit(1)
		const toSignUserIds = toSignUserIdsFromConfirmedQuicksignSigners({
			signers: qsSigners,
			emailByUserId,
			enpUserId: args.enpUserId,
			enpEmail: enp?.email ?? null,
		})
		const roleByEmail = new Map<string, "principal" | "witness">()
		for (const signer of qsSigners) {
			const email = signer.email.trim().toLowerCase()
			if (!email) continue
			roleByEmail.set(email, signer.role === "witness" ? "witness" : "principal")
		}
		return { toSignUserIds, toSignEmails, roleByEmail }
	}

	/** User ids of parties still required to sign. After Add Signers save, the ENP selection wins. */
	private async loadToSignUserIds(
		appointmentId: string,
		documentId: string,
		clientUserId: string | null,
		userMeta: Map<string, { email: string }>
	): Promise<Set<string>> {
		const emailByUserId = new Map<string, string>()
		for (const [userId, meta] of userMeta) emailByUserId.set(userId, meta.email)
		const [apt] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (apt?.enpUserId) {
			const confirmed = await this.loadConfirmedQuicksignToSignContext({
				appointmentId,
				documentId,
				enpUserId: apt.enpUserId,
				emailByUserId,
			})
			if (confirmed) return confirmed.toSignUserIds
		}
		const details = await reviewFileSigningDetailsForAppointmentFile(appointmentId, documentId)
		return toSignUserIdsFromSigningDetails(details, { clientUserId, emailByUserId })
	}

	/**
	 * Registers missing guest signers on the DocOnChain project. The ENP is already a signer when
	 * `creatorAsViewer` is false at create time — do not call addSigner ME (returns 401). Idempotent.
	 *
	 * Live Signers + ENP + Viewers all use sequence 1 from {@link buildDoconchainSignerSequences}
	 * so DocOnChain shows "Awaiting Signature" / "View Only" — never "Next Group".
	 */
	private async syncDoconchainProjectSigners(args: {
		enpUserId: string
		projectUuid: string
		signers: { userId: string; role: MeetingSignerRole }[]
		userMeta: Map<string, { firstName: string; lastName: string; email: string }>
		/** Pre-signed parties join as `Viewer` so they appear on the audit trail and certificate. */
		signerRole?: "Signer" | "Viewer"
		/** DocOnChain sequence map (all Signers/Viewers use 1 — Quanby gates turn order). */
		sequenceByUserId?: Map<string, number>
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
			bypassCache: args.signerRole !== undefined || args.sequenceByUserId !== undefined,
		})
		const existingByEmail = new Map(
			(details?.signers ?? []).map(s => [s.email.trim().toLowerCase(), s])
		)

		const guestSigners = args.signers.filter(s => s.userId !== args.enpUserId)
		const isViewer = args.signerRole === "Viewer"
		const sequences =
			args.sequenceByUserId ??
			(isViewer
				? null
				: buildDoconchainSignerSequences({
						liveSignerUserIdsInOrder: guestSigners.map(s => s.userId),
						enpUserId: args.enpUserId,
					}))
		const fallbackViewerSequence = viewerDoconchainSequence(
			enpDoconchainSequence(
				sequences ??
					buildDoconchainSignerSequences({
						liveSignerUserIdsInOrder: [],
						enpUserId: args.enpUserId,
					}),
				args.enpUserId
			)
		)

		for (let i = 0; i < guestSigners.length; i++) {
			const signer = guestSigners[i]!
			const meta = args.userMeta.get(signer.userId)
			if (!meta) {
				if (isViewer) continue
				throw new Error(`Missing signer metadata for user ${signer.userId}`)
			}

			const sequence = isViewer
				? (sequences?.get(signer.userId) ?? fallbackViewerSequence)
				: (sequences?.get(signer.userId) ?? i + 1)
			const emailNorm = meta.email.trim().toLowerCase()
			const existing = existingByEmail.get(emailNorm) ?? null
			if (isViewer) {
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid: args.projectUuid,
					email: meta.email,
					firstName: meta.firstName,
					lastName: meta.lastName,
					sequence,
					signerType: "GUEST",
					signerRole: "Viewer",
					existing,
				})
			} else if (existing?.isViewer === true) {
				// QUA-297: an earlier pre-signed sync left this person as Viewer; they must sign.
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid: args.projectUuid,
					email: meta.email,
					firstName: meta.firstName,
					lastName: meta.lastName,
					sequence,
					signerType: "GUEST",
					signerRole: "Signer",
					existing,
				})
			} else if (existing) {
				if (existing.sequence !== sequence) {
					await this.dc.setProjectSignerSequence({
						token,
						projectUuid: args.projectUuid,
						email: meta.email,
						firstName: meta.firstName,
						lastName: meta.lastName,
						sequence,
						signerRole: "Signer",
						signerType: "GUEST",
						signerId: existing.id,
					})
				}
			} else {
				await this.dc.addSigner({
					token,
					projectUuid: args.projectUuid,
					email: meta.email,
					firstName: meta.firstName,
					lastName: meta.lastName,
					sequence,
					signerType: "GUEST",
				})
			}

			this.log.debug(
				`DC addSigner project=${args.projectUuid.slice(0, 8)}… sequence=${sequence} order=${i + 1} email=${meta.email} type=GUEST role=${args.signerRole ?? "Signer"}`
			)
		}

		if (!isViewer && sequences) {
			await this.ensureEnpDoconchainSequenceLast({
				enpUserId: args.enpUserId,
				projectUuid: args.projectUuid,
				sequence: enpDoconchainSequence(sequences, args.enpUserId),
				token,
				enp,
			})
		}
	}

	/** Keep the ENP (project owner) on DocOnChain sequence 1 with the other Signers. */
	private async ensureEnpDoconchainSequenceLast(args: {
		enpUserId: string
		projectUuid: string
		sequence: number
		token?: string
		enp?: { email: string; firstName: string; lastName: string } | null
	}): Promise<void> {
		const enp = args.enp ?? (await this.loadEnpRow(args.enpUserId))
		if (!enp?.email) {
			throw new Error("ENP profile email is required for DocOnChain signer registration")
		}
		const token =
			args.token ??
			(await this.dc.getAccessToken(enp.email, {
				allowOrgFallback: true,
				preferGenerated: true,
			}))
		await this.dc.setProjectSignerSequence({
			token,
			projectUuid: args.projectUuid,
			email: enp.email,
			firstName: enp.firstName,
			lastName: enp.lastName,
			sequence: args.sequence,
			signerRole: "Signer",
			signerType: "ME",
		})
		this.log.debug(
			`DC ENP sequence last project=${args.projectUuid.slice(0, 8)}… sequence=${args.sequence} email=${enp.email}`
		)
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

		// Fresh draft is never the declined envelope — drop the runtime decline latch.
		this.dcDeclinedDocs.delete(`${args.apt.id}:${args.documentId}`)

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

const SIGNING_PROVIDER_NAMES = ["doconchain", "docusign", "qsign"] as const

/**
 * One provider for the whole document. A mix, or a null legacy row, stays null
 * so the meeting screen keeps the pop-up.
 */
function sharedSigningProvider(
	values: ReadonlyArray<string | null | undefined>
): (typeof SIGNING_PROVIDER_NAMES)[number] | null {
	const first = values[0]
	if (!isSigningProviderName(first)) return null
	return values.every(value => value === first) ? first : null
}

function isSigningProviderName(
	value: string | null | undefined
): value is (typeof SIGNING_PROVIDER_NAMES)[number] {
	return SIGNING_PROVIDER_NAMES.some(name => name === value)
}

/** In-app qsign rows are initiated without a DocOnChain project UUID. */
function isQsignSigningProject(
	qs: { signingProvider?: string | null } | null | undefined
): boolean {
	return qs?.signingProvider === "qsign"
}
