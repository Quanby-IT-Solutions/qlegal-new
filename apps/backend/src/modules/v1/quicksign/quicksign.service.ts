import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNotNull, isNull, like, max, ne, sql } from "drizzle-orm"
import type { Response } from "express"

import {
	appointmentSupportsIenSigning,
	normalizeEdstCount,
	normalizeSessionSignerRoles,
	requiresNotarialAttestation,
	sessionParticipantRolesFromSignerRoles,
	sessionUsesVideoMeeting,
	type CreateQuicksignProject,
	type QuicksignErrorCode,
	type QuicksignProject,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SigningMode,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointmentDocumentTypes,
	appointments,
	clientProfiles,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpDocumentTypes,
	enpProfiles,
	fileObjects,
	meetingSignatureRequests,
	quicksignProjectDocumentTypes,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	sessionRoomGuests,
	sessionRooms,
	signingDocumentFields,
	users,
} from "@repo/db/schema"

import { createDoconchainProjectWithEnbStamp } from "@/services/doconchain/create-doconchain-project-with-enb-stamp"
import {
	DoconchainAdapterService,
	isDoconchainEnvelopeDeclined,
	isDoconchainProjectCompleted,
	isDoconchainSignerDeclined,
	isDoconchainSignerFinished,
	resolvePreSignedNotarySignedAt,
} from "@/services/doconchain/doconchain-adapter.service"
import { isDoconchainProjectStillDraft } from "@/services/doconchain/doconchain-project-details"
import { DoconchainProjectProvisionService } from "@/services/doconchain/doconchain-project-provision.service"
import {
	doconchainProjectPlotLinkNeedsRecreate,
	generateDoconchainPlotLink,
	isDoconchainPlotLinkRecreateWorthyError,
	mintPresignedDoconchainAccessLink,
} from "@/services/doconchain/generate-plot-link"
import {
	assertDoconchainProjectReadyForSigning,
	generateDoconchainSignLink,
} from "@/services/doconchain/generate-sign-link"
import { toDoconchainPlotterUserMessage } from "@/services/doconchain/lib/doconchain-plotter-user-message"
import { toDoconchainThrottleUserMessage } from "@/services/doconchain/lib/doconchain-throttle-user-message"
import {
	DocusignEsignService,
	type DocusignEnvelopeSigner,
} from "@/services/docusign/docusign-esign.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildIenPresignedAttestationInviteEmail } from "@/services/email/ien-presigned-attestation-invite-email"
import { buildIenSigningTurnInviteEmail } from "@/services/email/ien-signing-turn-invite-email"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { buildQuicksignSessionInviteEmail } from "@/services/email/quicksign-session-invite-email"
import { buildSessionGuestInviteEmail } from "@/services/email/session-guest-invite-email"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { assertNotarialActForNewWork } from "@/common/notarial/retired-notarial-requests"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { defaultSigningProviderForNewProjects } from "@/common/signing/default-signing-provider"
import {
	docusignEmbeddedReturnUrl,
	env,
	publicAppUrl,
	usesDocusignForLiveSigning,
} from "@/config/env.config"
import { findSignerSlotScheduledAt } from "@/modules/v1/sessions/lib/signer-schedule-window"
import { hasFreshEnpPresenceAnchor } from "@/modules/v1/sessions/session-presence.service"
import type { AppointmentSessionMode } from "@/utils/build-doconchain-document-stamp"
import { notarialActReplacesFilenameJurat } from "@/utils/doconchain-notarial-template"

import { AppointmentsService } from "../appointments/appointments.service"
import { isAppointmentTerminalForIenResume } from "../appointments/lib/ien-session-cancel-guards"
import { formatIenScheduleLabel } from "../appointments/lib/reschedule-ien-signer-slots"
import { resolveInstrumentDocumentType } from "../appointments/lib/resolve-instrument-document-type"
import { loadReviewRequestTitleForAppointment } from "../appointments/lib/review-request-instrument-title"
import { assertEnpCommissionAllowsNotarialActs } from "../auth-profile/lib/assert-enp-commission-active"
import { assertEnpSessionAccess } from "../auth-profile/lib/assert-enp-session-access"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import { EnpDocumentTypesService } from "../enp-document-types/enp-document-types.service"
import { EventsService } from "../events/events.service"
import { FilesService } from "../files/files.service"
import { IenAttestationService } from "../ien-attestation/ien-attestation.service"
import { MessagesService } from "../messages/messages.service"
import { PLOTTING_INCOMPLETE_MESSAGE } from "../qsign-signing/qsign-signing.placement"
import { isSealedQsignProject } from "../registry/lib/registry-act-populate-guard"
import { tryReserveEnbEntriesForPaidQuote } from "../registry/lib/reserve-enb-on-quote-paid"
import { RegistryService } from "../registry/registry.service"
import { ensureIenWitnessMeetingSignatureRequest } from "../sessions/lib/is-ien-quicksign-witness"
import { materializeQsignFieldsToMeetingScope } from "../sessions/lib/materialize-qsign-meeting-fields"
import { QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE } from "../sessions/lib/qsign-signer-reconcile"
import { MeetingSignersService } from "../sessions/meeting-signers.service"
import { SessionsService } from "../sessions/sessions.service"
import { TokensService } from "../tokens/tokens.service"
import { cancelIenReviewRequestsForProjects } from "./lib/cancel-ien-review-requests"
import {
	completePreSignedDocumentSigning,
	markQsignPreSignedPartiesSigned,
} from "./lib/complete-pre-signed-document-signing"
import {
	ensureReviewFileQuicksignLink,
	resolveEffectiveQuicksignSigningMode,
} from "./lib/ensure-review-quicksign-link"
import { resolveEnpSignDocumentUrl } from "./lib/ien-enp-sign-link"
import { reopenEndedIenQuicksignAppointmentForRemainingDocs } from "./lib/ien-review-queue-unfinished-docs"
import { pruneOrphanAppointmentDocumentLinks } from "./lib/prune-orphan-appointment-document-links"
import { ensureQsignNotarySignerRow, qsignPlotFieldsComplete } from "./lib/qsign-ien-plot"
import { isQsignIenSinglePlot, loadQsignProjectSessionMode } from "./lib/qsign-ien-single-plot"
import { shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate } from "./lib/quicksign-plot-recreate-policy"
import {
	annotateGuestsWithReviewSigningStatus,
	buildQuicksignDoconchainPlotPayload,
	CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE,
	planReviewDocumentSigners,
	reviewPartiesFromDetails,
	shouldGateQuicksignGeneratePlotLink,
} from "./lib/quicksign-plot-signers"
import {
	presignedHasDoconchainProject,
	presignedRequiresEnpDoconchainSigning,
} from "./lib/resolve-quicksign-signing-mode"

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Client", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function throwQuicksign(
	code: QuicksignErrorCode,
	message: string,
	extra?: { projectId?: string }
): never {
	throw new ORPCError("BAD_REQUEST", {
		message,
		data: { quicksign: { code, ...extra } },
	} as never)
}

type ProjectRow = typeof quicksignProjects.$inferSelect
type SignerRow = typeof quicksignSigners.$inferSelect
type QuicksignSignerRole = SignerRow["role"]

const MAX_IN_PERSON_SESSION_LIST = 30

type InPersonAppointmentSnapshot = {
	kind: string | null
	sessionMode: string | null
	enbSigningStatus: string | null
	status: string | null
}

/** Cap DocOnChain GET /my/projects during QuickSign UI polls (explicit actions use freshSync). */
const QUICKSIGN_DC_POLL_SYNC_THROTTLE_MS = 15_000

@Injectable()
export class QuicksignService {
	private readonly log = new Logger(QuicksignService.name)
	private readonly plotLinkInflight = new Map<
		string,
		Promise<{ plotLink: string; projectUuid: string }>
	>()
	/** Per appointment+document; skipped when sync uses freshSync. */
	private readonly lastDcPollSyncAt = new Map<string, number>()
	private readonly lastStandaloneDcSignerSyncAt = new Map<string, number>()

	constructor(
		private readonly files: FilesService,
		private readonly dc: DoconchainAdapterService,
		private readonly doconchainProvision: DoconchainProjectProvisionService,
		private readonly docusign: DocusignEsignService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly events: EventsService,
		@Inject(forwardRef(() => AppointmentsService))
		private readonly appointments: AppointmentsService,
		@Inject(forwardRef(() => SessionsService))
		private readonly sessions: SessionsService,
		@Inject(forwardRef(() => MeetingSignersService))
		private readonly meetingSigners: MeetingSignersService,
		private readonly registry: RegistryService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly ienAttestation: IenAttestationService,
		private readonly enpDocumentTypes: EnpDocumentTypesService,
		private readonly messages: MessagesService,
		private readonly tokens: TokensService
	) {}

	private async resolveSubOrgIds(ctx: QlegalSessionContext): Promise<string[]> {
		const [enp] = await db
			.select({ subOrgId: enpProfiles.subOrgId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, ctx.userId))
			.limit(1)
		const practiceId = enp?.subOrgId?.trim() || null
		const fromCtx = (ctx.subOrgIds ?? []).map(id => id.trim()).filter(Boolean)
		if (!fromCtx.length) return practiceId ? [practiceId] : []
		if (practiceId && !fromCtx.includes(practiceId)) return [...fromCtx, practiceId]
		return fromCtx
	}

	private async assertEnp(ctx: QlegalSessionContext | null): Promise<QlegalSessionContext> {
		return assertEnpSessionAccess(ctx)
	}

	private async assertCommissionForNotarialActs(ctx: QlegalSessionContext): Promise<void> {
		const govId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
		if (!govId.ok) {
			throw new ORPCError("FORBIDDEN", { message: govId.detail })
		}
		const commission = await assertEnpCommissionAllowsNotarialActs(ctx.userId)
		if (!commission.ok) {
			throw new ORPCError("FORBIDDEN", { message: commission.detail })
		}
	}

	/**
	 * Posts an IEN signing invite from the ENP's Messages chat (document title + role + link),
	 * so multi-document invites are distinguishable in the thread.
	 */
	private async sendIenSigningLinkDm(args: {
		enpUserId: string
		recipientUserId: string
		signDocumentUrl: string
		documentTitle: string
		role: "principal" | "witness" | "enp"
		recipientLabel?: string
		documentIndex?: number
		documentCount?: number
		scheduledAtLabel?: string | null
		projectId?: string
	}): Promise<void> {
		const signDocumentUrl = args.signDocumentUrl.trim()
		const enpUserId = args.enpUserId.trim()
		const recipientUserId = args.recipientUserId.trim()
		if (!signDocumentUrl || !enpUserId || !recipientUserId) return
		if (enpUserId === recipientUserId) return

		const label = args.recipientLabel?.trim() || recipientUserId
		const content = this.buildIenSigningLinkDmContent({
			signDocumentUrl,
			documentTitle: args.documentTitle,
			role: args.role,
			documentIndex: args.documentIndex,
			documentCount: args.documentCount,
			scheduledAtLabel: args.scheduledAtLabel,
		})
		try {
			const sent = await this.messages.sendDirectTextMessage({
				senderUserId: enpUserId,
				recipientUserId,
				content,
			})
			if (!sent) {
				this.log.warn(
					`IEN signing link DM was not delivered to ${label} (sender=${enpUserId.slice(-6)} recipient=${recipientUserId.slice(-6)})`
				)
			}
		} catch (error) {
			this.log.warn(
				`Failed to DM IEN signing link to ${label}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
		this.events.emitToUser(recipientUserId, "quicksign:signing-link-sent", {
			documentTitle: args.documentTitle.trim() || "Untitled document",
			role: args.role,
			signDocumentUrl,
			documentIndex: args.documentIndex ?? null,
			documentCount: args.documentCount ?? null,
			reviewRequestId: await this.resolveClientReviewRequestIdForProject(
				args.projectId,
				recipientUserId
			),
		})
	}

	/** Upload details page id for the booking client of this QuickSign project; null for other signers. */
	private async resolveClientReviewRequestIdForProject(
		projectId: string | undefined,
		recipientUserId: string
	): Promise<string | null> {
		const id = projectId?.trim()
		if (!id) return null
		try {
			const [row] = await db
				.select({
					reviewRequestId: documentReviewRequestFiles.reviewRequestId,
					clientUserId: documentReviewRequests.clientUserId,
				})
				.from(documentReviewRequestFiles)
				.innerJoin(
					documentReviewRequests,
					eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
				)
				.where(eq(documentReviewRequestFiles.quicksignProjectId, id))
				.limit(1)
			return row && row.clientUserId === recipientUserId ? row.reviewRequestId : null
		} catch (error) {
			this.log.warn(
				`Could not resolve review request for IEN signing link project=${id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return null
		}
	}

	private buildIenSigningLinkDmContent(args: {
		signDocumentUrl: string
		documentTitle: string
		role: "principal" | "witness" | "enp"
		documentIndex?: number
		documentCount?: number
		scheduledAtLabel?: string | null
	}): string {
		const roleLabel =
			args.role === "principal" ? "Principal" : args.role === "witness" ? "Witness" : "Notary (ENP)"
		const title = args.documentTitle.trim() || "Untitled document"
		const count = args.documentCount
		const index = args.documentIndex
		const multiDocLabel =
			typeof count === "number" && count > 1 && typeof index === "number" && index >= 1
				? `\nDocument ${index} of ${count}`
				: ""
		const scheduleLabel = args.scheduledAtLabel?.trim()
		const scheduleLine = scheduleLabel ? `Scheduled signing: ${scheduleLabel}` : null

		return [
			`Signing request — ${roleLabel}`,
			`Document: ${title}${multiDocLabel}`,
			...(scheduleLine ? [scheduleLine] : []),
			"",
			"Open this link to sign:",
			args.signDocumentUrl.trim(),
		].join("\n")
	}

	private async loadAppointmentSignerScheduleContext(appointmentId: string): Promise<{
		slots: SessionSignerSlot[] | null
		appointmentScheduledAt: Date | null
	} | null> {
		const [apt] = await db
			.select({
				sessionSignerSlots: appointments.sessionSignerSlots,
				scheduledAt: appointments.scheduledAt,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return null
		return {
			slots: (apt.sessionSignerSlots as SessionSignerSlot[] | null) ?? null,
			appointmentScheduledAt: apt.scheduledAt,
		}
	}

	private resolveIenSignerScheduleLabel(
		ctx: {
			slots: SessionSignerSlot[] | null
			appointmentScheduledAt: Date | null
		} | null,
		role: "principal" | "witness" | "enp",
		occurrenceIndex?: number
	): string | null {
		if (!ctx) return null
		const fromSlot = findSignerSlotScheduledAt({
			slots: ctx.slots,
			role,
			occurrenceIndex,
		})
		return formatIenScheduleLabel(fromSlot ?? ctx.appointmentScheduledAt)
	}

	/**
	 * Email + Messages signing links to every live IEN signer (principals and witnesses) immediately.
	 * Schedule windows only lock signing access — they do not delay invites.
	 */
	private async sendIenPrincipalSigningInvites(args: {
		ctx: QlegalSessionContext
		signers: SignerRow[]
		clientUserId: string
		enpRow: {
			prefix: string | null
			firstName: string
			lastName: string
			suffix: string | null
			email: string
		}
		title: string
		notarizationType:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| "inspection_request"
			| "reproduction_request"
		appointmentId: string
		projectId: string
		clientJoinUrl: string
		clientSignDocumentUrl: string
	}): Promise<boolean> {
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				principalSigningInviteSentAt: quicksignProjects.principalSigningInviteSentAt,
				witnessSigningInvitesSentAt: quicksignProjects.witnessSigningInvitesSentAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, args.projectId))
			.limit(1)
		if (!project) return false

		const needPrincipalInvite = !project.principalSigningInviteSentAt
		const needWitnessInvite = !project.witnessSigningInvitesSentAt
		if (!needPrincipalInvite && !needWitnessInvite) return true

		await this.assertFreshEnpPresenceAnchor(args.appointmentId)

		const enpName = formatEnpName(args.enpRow)
		const notarizationTypeLabel = this.formatNotarizationLabel(args.notarizationType)
		const ordinal = await this.resolveAppointmentDocumentOrdinal({
			appointmentId: args.appointmentId,
			projectId: args.projectId,
		})
		const scheduleCtx = await this.loadAppointmentSignerScheduleContext(args.appointmentId)

		let principalSent = !needPrincipalInvite
		if (needPrincipalInvite) {
			const principals = this.getPrincipalSigners(args.signers)
			if (!principals.length) {
				throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
			}

			const claimedAt = await this.claimInviteSentFlag(
				args.projectId,
				"principalSigningInviteSentAt"
			)
			if (!claimedAt) {
				principalSent = true
			} else {
				for (const [index, principalSigner] of principals.entries()) {
					const signerName =
						`${principalSigner.firstName} ${principalSigner.lastName}`.trim() ||
						principalSigner.email
					const invite = buildIenSigningTurnInviteEmail({
						recipientName: signerName,
						enpName,
						documentTitle: args.title,
						notarizationTypeLabel,
						role: "principal",
						joinSessionUrl: args.clientJoinUrl,
						signDocumentUrl: args.clientSignDocumentUrl,
					})
					await this.email.sendQuicksignSessionInvite(principalSigner.email, invite)

					const recipientUserId =
						index === 0
							? args.clientUserId
							: await this.resolveOptionalPlatformUserIdForWitnessEmail(principalSigner.email)
					if (recipientUserId) {
						await this.sendIenSigningLinkDm({
							enpUserId: args.ctx.userId,
							recipientUserId,
							signDocumentUrl: args.clientSignDocumentUrl,
							documentTitle: args.title,
							role: "principal",
							recipientLabel: `principal ${principalSigner.email}`,
							documentIndex: ordinal?.documentIndex,
							documentCount: ordinal?.documentCount,
							scheduledAtLabel: this.resolveIenSignerScheduleLabel(scheduleCtx, "principal", index),
							projectId: args.projectId,
						})
					} else {
						this.log.warn(
							`IEN principal invite email sent but no platform user for Messages: ${principalSigner.email}`
						)
					}
				}
				principalSent = true
			}
		}

		if (needWitnessInvite) {
			await this.sendIenWitnessSigningInvites({
				enpUserId: args.ctx.userId,
				projectId: args.projectId,
				appointmentId: args.appointmentId,
				documentFileObjectId: project.documentFileObjectId,
				documentTitle: args.title,
				notarizationTypeLabel,
				enpName,
				joinSessionUrl: args.clientJoinUrl,
				projectSigners: args.signers,
				documentIndex: ordinal?.documentIndex,
				documentCount: ordinal?.documentCount,
				skipPresenceAssert: true,
				scheduleCtx,
			})
		}

		return principalSent
	}

	private async trySendPreSignedPartyAttestationInvites(args: {
		enpUserId: string
		projectId: string
		appointmentId: string
		documentFileId: string
		documentTitle: string
	}): Promise<boolean> {
		try {
			return await this.sendPreSignedPartyAttestationInvites(args)
		} catch (error) {
			this.log.warn(
				`Pre-signed attestation invites failed appointment=${args.appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return this.principalSigningInviteAlreadySent(args.projectId)
		}
	}

	private async principalSigningInviteAlreadySent(projectId: string): Promise<boolean> {
		const [row] = await db
			.select({ sentAt: quicksignProjects.principalSigningInviteSentAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		return Boolean(row?.sentAt)
	}

	/**
	 * Pre-signed IEN: email + Messages every principal and witness a link to attest before the ENP
	 * signs. Claims `principalSigningInviteSentAt` so repeat finalize/sync calls do not re-send.
	 */
	private async sendPreSignedPartyAttestationInvites(args: {
		enpUserId: string
		projectId: string
		appointmentId: string
		documentFileId: string
		documentTitle: string
	}): Promise<boolean> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (
			!apt ||
			!requiresNotarialAttestation({
				kind: apt.kind,
				sessionMode: apt.sessionMode,
				// Hybrid party invites apply when any signer can appear in person.
				appearanceMode: apt.sessionMode === "hybrid" ? "in_person" : undefined,
			})
		) {
			return false
		}

		const parties = await this.ienAttestation.listPreSignedPartyAttestations(
			apt,
			args.documentFileId,
			[]
		)
		if (!parties.length) return false

		const claimedAt = await this.claimInviteSentFlag(args.projectId, "principalSigningInviteSentAt")
		if (!claimedAt) return true

		const enpRow = await this.loadEnpRow(args.enpUserId)
		const enpName = enpRow ? formatEnpName(enpRow) : "Your notary"
		const notarizationTypeLabel = this.formatNotarizationLabel(apt.notarizationType)
		const emailRows = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(
				inArray(
					users.id,
					parties.map(p => p.userId)
				)
			)
		const emailByUserId = new Map(emailRows.map(r => [r.id, r.email?.trim() ?? ""]))

		for (const party of parties) {
			const attestUrl = this.ienAttestation.buildIenSignPageUrl(
				args.appointmentId,
				args.documentFileId,
				party.role
			)
			const email = emailByUserId.get(party.userId)
			if (email) {
				try {
					const invite = buildIenPresignedAttestationInviteEmail({
						recipientName: party.name,
						enpName,
						documentTitle: args.documentTitle,
						notarizationTypeLabel,
						role: party.role,
						attestUrl,
					})
					await this.email.sendQuicksignSessionInvite(email, invite)
				} catch (error) {
					this.log.warn(
						`Pre-signed attestation invite email failed for ${party.role} ${email}: ${
							error instanceof Error ? error.message : String(error)
						}`
					)
				}
			} else {
				this.log.warn(`Pre-signed attestation invite skipped: no email for ${party.userId}`)
			}

			if (party.userId === args.enpUserId) continue
			try {
				await this.messages.sendDirectTextMessage({
					senderUserId: args.enpUserId,
					recipientUserId: party.userId,
					content: [
						`Please confirm your notarial attestation as ${party.role} for "${args.documentTitle}" before I sign as notary.`,
						"",
						"Open this link, read the statement, check the box, then click Done:",
						attestUrl,
					].join("\n"),
				})
			} catch (error) {
				this.log.warn(
					`Pre-signed attestation invite DM failed for ${party.userId}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}
		return true
	}

	/**
	 * Hybrid: emails + messages the booking client their IEN signing link when they chose to
	 * appear in person. Claims `hybridClientLinkSentAt` so repeat payment finalizes don't
	 * re-send; `force` re-sends after the client (or ENP) switches them to IEN.
	 */
	async sendHybridClientIenSigningLink(
		appointmentId: string,
		options: { force?: boolean } = {}
	): Promise<boolean> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			!apt ||
			apt.sessionMode !== "hybrid" ||
			apt.clientAppearanceMode !== "in_person" ||
			apt.parentAppointmentId ||
			(apt.status !== "confirmed" && apt.status !== "in_session")
		) {
			return false
		}

		const now = new Date()
		const claimed = await db
			.update(appointments)
			.set({ hybridClientLinkSentAt: now })
			.where(
				options.force
					? eq(appointments.id, apt.id)
					: and(eq(appointments.id, apt.id), isNull(appointments.hybridClientLinkSentAt))
			)
			.returning({ id: appointments.id })
		if (!claimed.length) return false

		const [doc] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, apt.id))
			.limit(1)
		const params = new URLSearchParams({ role: "principal" })
		if (doc?.fileObjectId) params.set("documentFileId", doc.fileObjectId)
		const signUrl = `${publicAppUrl().replace(/\/$/, "")}/appointments/${encodeURIComponent(apt.id)}/ien-sign?${params.toString()}`

		const enpRow = await this.loadEnpRow(apt.enpUserId)
		const enpName = enpRow ? formatEnpName(enpRow) : "Your notary"
		const scheduledAtLabel = apt.scheduledAt ? formatIenScheduleLabel(apt.scheduledAt) : null

		const [client] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, apt.clientUserId))
			.limit(1)
		const clientEmail = client?.email?.trim()
		if (clientEmail) {
			try {
				const invite = buildSessionGuestInviteEmail({
					enpName,
					appointmentTitle: apt.title,
					intendedRoleLabel: "the principal",
					joinMeetingUrl: signUrl,
					sessionMode: "hybrid",
					appearanceMode: "in_person",
					scheduledAtLabel,
					inviteKind: "signing",
				})
				await this.email.sendQuicksignSessionInvite(clientEmail, invite)
			} catch (error) {
				this.log.warn(
					`Hybrid client IEN link email failed appointment=${apt.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		if (apt.clientUserId !== apt.enpUserId) {
			try {
				await this.messages.sendDirectTextMessage({
					senderUserId: apt.enpUserId,
					recipientUserId: apt.clientUserId,
					content: [
						`You chose to sign "${apt.title}" in person (IEN).`,
						...(scheduledAtLabel ? [`Scheduled: ${scheduledAtLabel}`] : []),
						"",
						"Come to my office and open this signing link to verify your presence and sign:",
						signUrl,
					].join("\n"),
				})
			} catch (error) {
				this.log.warn(
					`Hybrid client IEN link DM failed appointment=${apt.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}
		return true
	}

	/**
	 * Hybrid: once the ENP confirms plotting, send the in-person (IEN) signing links. The booking
	 * client gets theirs through {@link sendHybridClientIenSigningLink}; every other in-person
	 * principal or witness is emailed and messaged here. Remote (REN) signers already hold their
	 * meeting link and are skipped. The project's witness-invite flag makes repeat calls no-ops.
	 */
	async sendHybridPlotCompleteLinks(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			!apt ||
			apt.sessionMode !== "hybrid" ||
			(apt.status !== "confirmed" && apt.status !== "in_session")
		) {
			return
		}

		// Guests the ENP never gave a mode would otherwise have no link at all; they join by video.
		await this.sessions.assignUnsetHybridGuestsToRemote(apt)

		await this.sendHybridClientIenSigningLink(appointmentId)

		const [project] = await db
			.select({ id: quicksignProjects.id, title: quicksignProjects.title })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentFileObjectId)
				)
			)
			.limit(1)
		if (!project) return

		const inPersonSigners = await db
			.select({
				userId: meetingSignatureRequests.signerUserId,
				role: meetingSignatureRequests.signerRole,
				email: users.email,
				name: users.name,
			})
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.appearanceMode, "in_person"),
					ne(meetingSignatureRequests.signerRole, "notary"),
					ne(meetingSignatureRequests.signerUserId, apt.clientUserId),
					ne(meetingSignatureRequests.signerUserId, apt.enpUserId)
				)
			)
		if (!inPersonSigners.length) return

		if (!(await this.claimInviteSentFlag(project.id, "witnessSigningInvitesSentAt"))) return

		const enpRow = await this.loadEnpRow(apt.enpUserId)
		const enpName = enpRow ? formatEnpName(enpRow) : "Your notary"
		const notarizationTypeLabel = this.formatNotarizationLabel(apt.notarizationType)
		const lobbyUrl = `${publicAppUrl().replace(/\/$/, "")}/appointments/${encodeURIComponent(apt.id)}/lobby`
		const scheduledAtLabel = apt.scheduledAt ? formatIenScheduleLabel(apt.scheduledAt) : null

		for (const signer of inPersonSigners) {
			const role = signer.role === "witness" ? ("witness" as const) : ("principal" as const)
			const signDocumentUrl = this.ienAttestation.buildIenSignPageUrl(
				appointmentId,
				documentFileObjectId,
				role
			)
			try {
				const invite = buildIenSigningTurnInviteEmail({
					recipientName: signer.name?.trim() || signer.email,
					enpName,
					documentTitle: project.title,
					notarizationTypeLabel,
					role,
					joinSessionUrl: lobbyUrl,
					signDocumentUrl,
				})
				await this.email.sendQuicksignSessionInvite(signer.email, invite)
			} catch (error) {
				this.log.error(
					`Hybrid in-person signing link email failed appointment=${apt.id} signer=${signer.userId}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
			await this.sendIenSigningLinkDm({
				enpUserId: apt.enpUserId,
				recipientUserId: signer.userId,
				signDocumentUrl,
				documentTitle: project.title,
				role,
				recipientLabel: `${role} ${signer.email}`,
				scheduledAtLabel,
				projectId: project.id,
			})
		}
	}

	/** The witnesses an invite round would email. Shared by the send and by its pre-commit check. */
	private async resolveWitnessInviteTargets(args: {
		projectSigners: SignerRow[]
		appointmentId: string
		documentFileObjectId: string
		inPersonAppearanceOnly?: boolean
	}) {
		const targets = await this.loadWitnessInviteTargets({
			projectSigners: args.projectSigners,
			appointmentId: args.appointmentId,
			documentFileObjectId: args.documentFileObjectId,
		})
		if (!args.inPersonAppearanceOnly) return targets
		const inPersonUserIds = await this.loadInPersonAppearanceSignerUserIds(
			args.appointmentId,
			args.documentFileObjectId
		)
		return targets.filter(w => w.userId && inPersonUserIds.has(w.userId))
	}

	/**
	 * QUA-659. Throws the "Set the ENP signing location" 400 that
	 * {@link sendSequentialIenInvitesIfDue} would raise after a signer's Complete, so the
	 * ceremony can refuse before it commits anything. It only throws when that send would
	 * reach the location check: a live IEN project whose witness invites are still unsent,
	 * with at least one witness to email, and no fresh ENP location anchor.
	 */
	async assertEnpLocationReadyForInvites(projectId: string): Promise<void> {
		const [row] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!row?.appointmentId || row.witnessSigningInvitesSentAt) return
		const enp = await this.loadEnpRow(row.enpUserId)
		if (!enp?.email) return
		const effectiveSigningMode =
			(await resolveEffectiveQuicksignSigningMode(row.id)) ?? row.signingMode
		if (effectiveSigningMode === "pre_signed") return
		const [apt] = await db
			.select({
				sessionMode: appointments.sessionMode,
				kind: appointments.kind,
				notarizationType: appointments.notarizationType,
			})
			.from(appointments)
			.where(eq(appointments.id, row.appointmentId))
			.limit(1)
		if (
			!(await this.isIenSequentialInviteAppointment(
				apt,
				row.appointmentId,
				row.documentFileObjectId
			))
		) {
			return
		}
		const targets = await this.resolveWitnessInviteTargets({
			projectSigners: await this.loadSigners(row.id),
			appointmentId: row.appointmentId,
			documentFileObjectId: row.documentFileObjectId,
			inPersonAppearanceOnly: apt?.sessionMode === "hybrid",
		})
		if (!targets.length) return
		await this.assertFreshEnpPresenceAnchor(row.appointmentId)
	}

	private async sendIenWitnessSigningInvites(args: {
		enpUserId: string
		projectId: string
		appointmentId: string
		documentFileObjectId: string
		documentTitle: string
		notarizationTypeLabel: string
		enpName: string
		joinSessionUrl: string
		projectSigners: SignerRow[]
		documentIndex?: number
		documentCount?: number
		skipPresenceAssert?: boolean
		/** Hybrid: only email witnesses assigned appearanceMode=in_person. */
		inPersonAppearanceOnly?: boolean
		scheduleCtx?: {
			slots: SessionSignerSlot[] | null
			appointmentScheduledAt: Date | null
		} | null
	}): Promise<void> {
		const witnessInviteTargets = await this.resolveWitnessInviteTargets(args)
		if (!witnessInviteTargets.length) return

		if (!args.skipPresenceAssert) {
			await this.assertFreshEnpPresenceAnchor(args.appointmentId)
		}

		const claimedAt = await this.claimInviteSentFlag(args.projectId, "witnessSigningInvitesSentAt")
		if (!claimedAt) return

		const scheduleCtx =
			args.scheduleCtx === undefined
				? await this.loadAppointmentSignerScheduleContext(args.appointmentId)
				: args.scheduleCtx

		const signDocumentUrl = this.ienAttestation.buildIenSignPageUrl(
			args.appointmentId,
			args.documentFileObjectId,
			"witness"
		)
		for (const [index, witness] of witnessInviteTargets.entries()) {
			if (witness.userId) {
				await ensureIenWitnessMeetingSignatureRequest({
					appointmentId: args.appointmentId,
					documentFileObjectId: args.documentFileObjectId,
					userId: witness.userId,
				})
			}
			const recipientName = `${witness.firstName} ${witness.lastName}`.trim() || witness.email
			const invite = buildIenSigningTurnInviteEmail({
				recipientName,
				enpName: args.enpName,
				documentTitle: args.documentTitle,
				notarizationTypeLabel: args.notarizationTypeLabel,
				role: "witness",
				joinSessionUrl: args.joinSessionUrl,
				signDocumentUrl,
			})
			await this.email.sendQuicksignSessionInvite(witness.email, invite)
			if (witness.userId) {
				await this.sendIenSigningLinkDm({
					enpUserId: args.enpUserId,
					recipientUserId: witness.userId,
					signDocumentUrl,
					documentTitle: args.documentTitle,
					role: "witness",
					recipientLabel: `witness ${witness.email}`,
					documentIndex: args.documentIndex,
					documentCount: args.documentCount,
					scheduledAtLabel: this.resolveIenSignerScheduleLabel(scheduleCtx, "witness", index),
					projectId: args.projectId,
				})
			} else {
				this.log.warn(
					`IEN witness invite email sent but no platform user for Messages: ${witness.email}`
				)
			}
			this.log.log(
				`IEN witness document signing invite sent to ${witness.email} project=…${args.projectId.slice(-8)}`
			)
		}
	}

	private async resolveAppointmentDocumentOrdinal(args: {
		appointmentId: string
		projectId: string
	}): Promise<{ documentIndex: number; documentCount: number } | null> {
		const rows = await db
			.select({ id: quicksignProjects.id, createdAt: quicksignProjects.createdAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, args.appointmentId))
			.orderBy(asc(quicksignProjects.createdAt), asc(quicksignProjects.id))
		if (rows.length <= 1) return null
		const index = rows.findIndex(r => r.id === args.projectId)
		if (index < 0) return null
		return { documentIndex: index + 1, documentCount: rows.length }
	}

	private async loadEnpRow(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				email: users.email,
				rollNo: enpProfiles.rollNo,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				commissionValidUntil: enpProfiles.commissionValidUntil,
				ptrNo: enpProfiles.ptrNo,
				ptrLocation: enpProfiles.ptrLocation,
				ptrDate: enpProfiles.ptrDate,
				ibpNo: enpProfiles.ibpNo,
				ibpDate: enpProfiles.ibpDate,
				mcleNo: enpProfiles.mcleNo,
				mclePeriod: enpProfiles.mclePeriod,
				mcleDate: enpProfiles.mcleDate,
				notaryAddress: enpProfiles.notaryAddress,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row
	}

	private async assertQsDocumentFile(fileId: string, enpUserId: string, subOrgIds: string[]) {
		const row = await this.files.getActiveRecordForTenant(fileId, subOrgIds)
		if (!row || row.ownerUserId !== enpUserId || row.purpose !== "qs_original") {
			throwQuicksign(
				"FILE_NOT_ACCESSIBLE",
				"File must be an uploaded QuickSign original owned by you"
			)
		}
	}

	private async loadProjectForEnp(id: string, enpUserId: string): Promise<ProjectRow> {
		const [row] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, id))
			.limit(1)
		if (!row || row.enpUserId !== enpUserId) {
			throw new ORPCError("NOT_FOUND", { message: `QuickSign project ${id} not found` })
		}
		return row
	}

	private async loadSigners(projectId: string): Promise<SignerRow[]> {
		return db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, projectId))
			.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))
	}

	private async loadProjectDocumentTypes(projectId: string) {
		return db
			.select({
				id: quicksignProjectDocumentTypes.enpDocumentTypeId,
				name: enpDocumentTypes.name,
				pricePhpSnapshot: quicksignProjectDocumentTypes.pricePhpSnapshot,
			})
			.from(quicksignProjectDocumentTypes)
			.innerJoin(
				enpDocumentTypes,
				eq(enpDocumentTypes.id, quicksignProjectDocumentTypes.enpDocumentTypeId)
			)
			.where(eq(quicksignProjectDocumentTypes.projectId, projectId))
			.orderBy(asc(quicksignProjectDocumentTypes.createdAt))
	}

	private documentUrlPlaceholder(fileId: string): string {
		return `https://files.qlegal.invalid/${fileId}`
	}

	private async shapeProject(
		row: ProjectRow,
		signers: SignerRow[],
		opts?: {
			signingComplete?: boolean
			registrySynced?: boolean
			registryActId?: string | null
			notarizedPdfReady?: boolean
		},
		preloaded?: {
			ownerName: string
			documentTypes: Awaited<ReturnType<QuicksignService["loadProjectDocumentTypes"]>>
		}
	): Promise<QuicksignProject> {
		let ownerName: string
		let documentTypes: Awaited<ReturnType<QuicksignService["loadProjectDocumentTypes"]>>
		if (preloaded) {
			ownerName = preloaded.ownerName
			documentTypes = preloaded.documentTypes
		} else {
			const enpRow = await this.loadEnpRow(row.enpUserId)
			ownerName = enpRow ? formatEnpName(enpRow) : "ENP"
			documentTypes = await this.loadProjectDocumentTypes(row.id)
		}
		const shapedSigners =
			row.signingProvider === "qsign" && !signers.some(signer => signer.role === "notary")
				? [
						...signers,
						{
							id: row.enpUserId,
							projectId: row.id,
							firstName: ownerName,
							lastName: "",
							email: (await this.loadEnpRow(row.enpUserId))?.email ?? "",
							role: "notary" as const,
							sequenceOrder: 0,
							signedAt: null,
							userId: row.enpUserId,
							createdAt: row.createdAt,
							updatedAt: row.updatedAt,
						},
					]
				: signers
		return {
			id: row.id,
			title: row.title,
			description: row.description,
			ownerId: row.enpUserId,
			ownerName,
			status: row.status,
			signingMode: row.signingMode,
			signingProvider: row.signingProvider ?? null,
			documentFileId: row.documentFileObjectId,
			documentUrl: this.documentUrlPlaceholder(row.documentFileObjectId),
			doconchainProjectUuid: row.doconchainProjectUuid,
			appointmentId: row.appointmentId,
			cancellationAppointmentId:
				row.appointmentId ??
				(await this.loadReviewBookingAppointment(row.id, row.enpUserId))?.id ??
				null,
			plotCompletedAt: row.plotCompletedAt?.toISOString() ?? null,
			signersConfirmedAt: row.signersConfirmedAt?.toISOString() ?? null,
			principalSigningInviteSentAt: row.principalSigningInviteSentAt?.toISOString() ?? null,
			signatories: shapedSigners.map(s => ({
				id: s.id,
				name: `${s.firstName} ${s.lastName}`.trim(),
				email: s.email,
				role: s.role,
				signedAt: s.signedAt?.toISOString() ?? null,
				order: s.sequenceOrder,
			})),
			documentTypes,
			expiresAt: row.expiresAt?.toISOString() ?? null,
			completedAt: row.completedAt?.toISOString() ?? null,
			signingComplete: opts?.signingComplete,
			registrySynced: opts?.registrySynced,
			registryActId: opts?.registryActId ?? null,
			notarizedPdfReady: opts?.notarizedPdfReady,
			documentPassword: row.documentPassword?.trim() || null,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	async list(ctx: QlegalSessionContext | null) {
		ctx = await this.assertEnp(ctx)
		const rows = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.enpUserId, ctx.userId))
			.orderBy(desc(quicksignProjects.updatedAt))
		if (rows.length === 0) return []

		const projectIds = rows.map(r => r.id)
		const [enpRow, signerRows, documentTypeRows] = await Promise.all([
			this.loadEnpRow(ctx.userId),
			db
				.select()
				.from(quicksignSigners)
				.where(inArray(quicksignSigners.projectId, projectIds))
				.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt)),
			db
				.select({
					projectId: quicksignProjectDocumentTypes.projectId,
					id: quicksignProjectDocumentTypes.enpDocumentTypeId,
					name: enpDocumentTypes.name,
					pricePhpSnapshot: quicksignProjectDocumentTypes.pricePhpSnapshot,
				})
				.from(quicksignProjectDocumentTypes)
				.innerJoin(
					enpDocumentTypes,
					eq(enpDocumentTypes.id, quicksignProjectDocumentTypes.enpDocumentTypeId)
				)
				.where(inArray(quicksignProjectDocumentTypes.projectId, projectIds))
				.orderBy(asc(quicksignProjectDocumentTypes.createdAt)),
		])
		const ownerName = enpRow ? formatEnpName(enpRow) : "ENP"
		const signersByProject = new Map<string, SignerRow[]>()
		for (const signer of signerRows) {
			const list = signersByProject.get(signer.projectId) ?? []
			list.push(signer)
			signersByProject.set(signer.projectId, list)
		}
		const documentTypesByProject = new Map<
			string,
			Awaited<ReturnType<QuicksignService["loadProjectDocumentTypes"]>>
		>()
		for (const { projectId, ...documentType } of documentTypeRows) {
			const list = documentTypesByProject.get(projectId) ?? []
			list.push(documentType)
			documentTypesByProject.set(projectId, list)
		}

		return Promise.all(
			rows.map(r =>
				this.shapeProject(r, signersByProject.get(r.id) ?? [], undefined, {
					ownerName,
					documentTypes: documentTypesByProject.get(r.id) ?? [],
				})
			)
		)
	}

	/** Resumable IEN in-person sessions only — fast DB read; heavy sync runs on resume (GET /quicksign/:id). */
	async listInPersonSessions(ctx: QlegalSessionContext | null) {
		ctx = await this.assertEnp(ctx)

		const candidates = await db
			.select({
				row: quicksignProjects,
				aptKind: appointments.kind,
				aptSessionMode: appointments.sessionMode,
				aptEnbSigningStatus: appointments.enbSigningStatus,
				aptStatus: appointments.status,
			})
			.from(quicksignProjects)
			.leftJoin(
				documentReviewRequestFiles,
				eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
			)
			.leftJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.leftJoin(appointments, eq(appointments.id, quicksignProjects.appointmentId))
			.where(
				and(
					eq(quicksignProjects.enpUserId, ctx.userId),
					ne(quicksignProjects.status, "completed"),
					ne(quicksignProjects.status, "expired"),
					ne(quicksignProjects.status, "cancelled"),
					sql`(
						(${documentReviewRequests.sessionMode} = 'in_person' AND ${documentReviewRequests.approvedPath} = 'quicksign')
						OR (${appointments.kind} = 'quicksign' AND ${appointments.sessionMode} = 'in_person')
					)`
				)
			)
			.orderBy(desc(quicksignProjects.updatedAt))

		const seen = new Set<string>()
		const result: QuicksignProject[] = []

		for (const candidate of candidates) {
			const { row } = candidate
			if (seen.has(row.id)) continue
			seen.add(row.id)

			if (!row.appointmentId) {
				const reviewBooking = await this.loadReviewBookingAppointment(row.id, row.enpUserId)
				if (isAppointmentTerminalForIenResume(reviewBooking?.status)) continue
			}
			const signers = await this.loadSigners(row.id)
			const resumable = await this.isInPersonSessionResumableFromDb(row, signers, {
				kind: candidate.aptKind,
				sessionMode: candidate.aptSessionMode,
				enbSigningStatus: candidate.aptEnbSigningStatus,
				status: candidate.aptStatus,
			})
			if (!resumable) continue

			result.push(await this.shapeProject(row, signers))
			if (result.length >= MAX_IN_PERSON_SESSION_LIST) break
		}

		return result
	}

	private async isInPersonSessionResumableFromDb(
		row: ProjectRow,
		signers: SignerRow[],
		apt: InPersonAppointmentSnapshot
	): Promise<boolean> {
		if (row.completedAt) return false
		if (row.status === "cancelled") return false
		if (isAppointmentTerminalForIenResume(apt.status)) return false

		const sessionWrappedUp = apt.enbSigningStatus === "completed" || apt.status === "ended"

		if (!sessionWrappedUp) return true

		if (row.appointmentId) {
			const sigRows = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, row.appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
					)
				)

			if (sigRows.length > 0) {
				return !sigRows.every(r => r.status === "signed")
			}
		}

		const principal = signers.find(s => s.role === "principal")
		const notary = signers.find(s => s.role === "notary")
		if (principal?.signedAt && notary?.signedAt) return false

		return true
	}

	/**
	 * Same finish line as the IEN session: the notary has sealed the document.
	 * Unfinished sessions stay cancellable; a sealed one does not.
	 */
	private async isInPersonSessionFinished(
		row: ProjectRow,
		signers: SignerRow[],
		apt: InPersonAppointmentSnapshot
	): Promise<boolean> {
		if (row.status === "completed" || row.completedAt || row.notarizedFileObjectId) return true
		if (apt.status === "ended") return true

		const principal = signers.find(signer => signer.role === "principal")
		const notary = signers.find(signer => signer.role === "notary")
		const witnesses = signers.filter(signer => signer.role === "witness")
		if (principal?.signedAt && notary?.signedAt && witnesses.every(signer => signer.signedAt)) {
			return true
		}

		if (row.documentFileObjectId) {
			const inNotarialBook = await this.hasRegistryActForMeetingDocument(
				row.enpUserId,
				row.documentFileObjectId,
				row.appointmentId
			)
			if (inNotarialBook) return true
		}

		if (!row.appointmentId || !row.documentFileObjectId) return false
		const sigRows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, row.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
				)
			)
		return sigRows.length > 0 && sigRows.every(sig => sig.status === "signed")
	}

	/** Cancel an in-person session that has not been notarized yet. */
	async cancelInPersonSession(
		ctx: QlegalSessionContext | null,
		id: string,
		reason?: { reason: string; reasonCode: string }
	) {
		ctx = await this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		if (row.status === "cancelled") {
			throw new ORPCError("CONFLICT", {
				message: "This in-person session is already cancelled",
			})
		}

		if (row.status === "completed" || row.completedAt || row.notarizedFileObjectId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A finished in-person session cannot be cancelled",
			})
		}
		const bookingId =
			row.appointmentId ?? (await this.loadReviewBookingAppointment(row.id, row.enpUserId))?.id
		if (bookingId) {
			if (!reason?.reason.trim())
				throw new ORPCError("BAD_REQUEST", { message: "A cancellation reason is required" })
			await this.appointments.cancelAppointment(ctx, { id: bookingId, ...reason })
			return { id: row.id, status: "cancelled" as const }
		}
		const signers = await this.loadSigners(row.id)
		const apt = row.appointmentId
			? await db
					.select({
						kind: appointments.kind,
						sessionMode: appointments.sessionMode,
						enbSigningStatus: appointments.enbSigningStatus,
						status: appointments.status,
					})
					.from(appointments)
					.where(eq(appointments.id, row.appointmentId))
					.limit(1)
					.then(rows => rows[0] ?? null)
			: null
		if (
			await this.isInPersonSessionFinished(row, signers, {
				kind: apt?.kind ?? null,
				sessionMode: apt?.sessionMode ?? null,
				enbSigningStatus: apt?.enbSigningStatus ?? null,
				status: apt?.status ?? null,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "A finished in-person session cannot be cancelled",
			})
		}

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				status: "cancelled",
				cancelReason: reason?.reason.trim() ?? null,
				cancelReasonCode: reason?.reasonCode ?? null,
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.id))
		await cancelIenReviewRequestsForProjects([row.id], { reason: reason?.reason, now })
		await db
			.update(documentReviewRequestFiles)
			.set({ quicksignProjectId: null })
			.where(eq(documentReviewRequestFiles.quicksignProjectId, row.id))

		return { id: row.id, status: "cancelled" as const }
	}

	async getOne(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		const [row, enp, documentTypes] = await Promise.all([
			this.loadProjectForEnp(id, ctx.userId),
			this.loadEnpRow(ctx.userId),
			this.loadProjectDocumentTypes(id),
		])
		if (row.status === "cancelled") {
			throw new ORPCError("CONFLICT", {
				message: "This in-person session was cancelled",
			})
		}
		const cancellationAppointmentId =
			row.appointmentId ?? (await this.loadReviewBookingAppointment(row.id, row.enpUserId))?.id
		if (cancellationAppointmentId) {
			const [apt] = await db
				.select({ status: appointments.status })
				.from(appointments)
				.where(eq(appointments.id, cancellationAppointmentId))
				.limit(1)
			if (isAppointmentTerminalForIenResume(apt?.status)) {
				throw new ORPCError("CONFLICT", {
					message: "This in-person session was cancelled",
				})
			}
		}
		await this.notarizedArchive.isPreSignedQuicksignProject(id)
		// T-012 (IEN only): the placement roster must not change id mid-plot (a synthetic notary
		// keyed by the ENP user id became a real row on the first save and reloaded the plotter).
		if (await this.isIenSinglePlot(row)) {
			await ensureQsignNotarySignerRow(row.id, row.enpUserId)
		}
		let signingComplete = row.status === "completed"
		let registrySynced = false
		let registryActId: string | null = null

		if (row.doconchainProjectUuid?.trim() && row.appointmentId) {
			if (enp?.email) {
				const progress = await this.syncSigningProgressForProject(row, enp.email.trim(), {
					pollSync: true,
				})
				signingComplete = progress.signingComplete
				registrySynced = progress.registrySynced
				if (registrySynced && row.documentFileObjectId && row.signingMode === "live") {
					registryActId = await this.getRegistryActIdForMeetingDocument(
						ctx.userId,
						row.documentFileObjectId,
						row.appointmentId
					)
				}
			}
		} else if (row.doconchainProjectUuid?.trim()) {
			if (enp?.email) {
				await this.syncSignatoriesFromDoconchain(id, row.doconchainProjectUuid, enp.email, {
					pollSync: true,
				})
			}
		}

		const [[freshRow], signers] = await Promise.all([
			db.select().from(quicksignProjects).where(eq(quicksignProjects.id, id)).limit(1),
			this.loadSigners(id),
		])
		const effectiveRow = freshRow ?? row
		let notarizedPdfReady = false
		if (signingComplete) {
			// Do not vault-download on poll. The project.completed webhook archives once.
			notarizedPdfReady =
				Boolean(effectiveRow.notarizedFileObjectId?.trim()) ||
				effectiveRow.status === "completed" ||
				signingComplete
		}
		return this.shapeProject(
			effectiveRow,
			signers,
			{
				signingComplete,
				registrySynced,
				registryActId,
				notarizedPdfReady,
			},
			{ ownerName: enp ? formatEnpName(enp) : "ENP", documentTypes }
		)
	}

	/** Stream sealed notarized PDF by QuickSign project id (IEN multi-doc review queue). */
	async streamNotarizedPdf(
		ctx: QlegalSessionContext | null,
		projectId: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		ctx = await this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(projectId, ctx.userId)
		await ensureReviewFileQuicksignLink(projectId)

		const enpRow = await this.loadEnpRow(ctx.userId)
		if (!enpRow?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}

		const signingComplete = row.status === "completed"
		const enpDcPresigned = presignedRequiresEnpDoconchainSigning(row)
		if (!enpDcPresigned && !signingComplete) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notarized PDF is available after all required signatures are complete",
			})
		}
		if (enpDcPresigned && !signingComplete) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notarized PDF is available after you finish signing as notary in DocOnChain",
			})
		}

		if (row.appointmentId && row.documentFileObjectId) {
			const [apt] = await db
				.select({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(eq(appointments.id, row.appointmentId))
				.limit(1)
			await this.meetingSigners.ensureMeetingSignatureRequestsForQuicksignDocument(
				row.appointmentId,
				row.documentFileObjectId,
				ctx.userId,
				apt?.clientUserId ?? null
			)
		}

		await this.notarizedArchive.streamQuicksignNotarizedPdf(projectId, res, {
			download: opts?.download === true,
			quickResolve: true,
		})
	}

	/** Stream integrated review bundle by QuickSign project id (notarized PDF + audit trail). */
	async streamIntegratedNotarizedBundle(
		ctx: QlegalSessionContext | null,
		projectId: string,
		res: Response,
		opts?: { download?: boolean }
	): Promise<void> {
		ctx = await this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(projectId, ctx.userId)
		await ensureReviewFileQuicksignLink(projectId)

		const enpRow = await this.loadEnpRow(ctx.userId)
		if (!enpRow?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}

		const signingComplete = row.status === "completed"
		const enpDcPresigned = presignedRequiresEnpDoconchainSigning(row)
		if (!enpDcPresigned && !signingComplete) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Integrated bundle is available after all required signatures are complete",
			})
		}
		if (enpDcPresigned && !signingComplete) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Integrated bundle is available after you finish signing as notary in DocOnChain",
			})
		}

		if (row.appointmentId && row.documentFileObjectId) {
			const [apt] = await db
				.select({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(eq(appointments.id, row.appointmentId))
				.limit(1)
			await this.meetingSigners.ensureMeetingSignatureRequestsForQuicksignDocument(
				row.appointmentId,
				row.documentFileObjectId,
				ctx.userId,
				apt?.clientUserId ?? null
			)
		}

		await this.notarizedArchive.streamQuicksignIntegratedNotarizedBundle(projectId, res, {
			download: opts?.download === true,
			title: row.title,
		})
	}

	async create(
		ctx: QlegalSessionContext | null,
		input: CreateQuicksignProject,
		opts?: { sessionMode?: AppointmentSessionMode; deferDoconchainProject?: boolean }
	) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		if (!subOrgIds.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No sub-organization context for QuickSign" })
		}
		await this.assertQsDocumentFile(input.documentFileId, ctx.userId, subOrgIds)
		const selectedDocTypes = input.enpDocumentTypeIds?.length
			? await this.enpDocumentTypes.resolveAndValidateSelection({
					enpId: ctx.userId,
					documentTypeIds: input.enpDocumentTypeIds,
				})
			: []

		const now = new Date()
		// In-person IEN is always the in-app QSign ceremony. It must never create
		// or depend on a DocOnChain project, even when the global legacy provider
		// default is still configured for other session types.
		const qsignDefault =
			opts?.sessionMode === "in_person" || defaultSigningProviderForNewProjects() === "qsign"
		const [inserted] = await db
			.insert(quicksignProjects)
			.values({
				enpUserId: ctx.userId,
				documentFileObjectId: input.documentFileId,
				title: input.title,
				description: input.description ?? null,
				status: "draft",
				signingMode: input.signingMode ?? "live",
				...(qsignDefault ? { signingProvider: "qsign" as const } : {}),
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!inserted)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "QuickSign create failed" })

		if (opts?.deferDoconchainProject) {
			if (input.signer) {
				await this.registerSignerDbOnly(inserted.id, input.signer, 1, "principal")
			}
			let seq = input.signer ? 2 : 1
			for (const witness of input.witnesses ?? []) {
				await this.registerSignerDbOnly(inserted.id, witness, seq, "witness")
				seq += 1
			}
			const signers = await this.loadSigners(inserted.id)
			return this.shapeProject(inserted, signers)
		}

		if (qsignDefault) {
			// qsign ceremony runs in-app — no DocOnChain project. Mirror the DocOnChain
			// path's doc-type snapshot and signer registration, then mark pre-signed
			// projects ready for ENP field placement.
			if (selectedDocTypes.length) {
				await db.insert(quicksignProjectDocumentTypes).values(
					selectedDocTypes.map(t => ({
						projectId: inserted.id,
						enpDocumentTypeId: t.id,
						pricePhpSnapshot: Math.floor(t.pricePhp),
						createdAt: new Date(),
					}))
				)
			}
			if (input.signer) {
				await this.registerSignerDbOnly(inserted.id, input.signer, 1, "principal")
			}
			let seq = input.signer ? 2 : 1
			for (const witness of input.witnesses ?? []) {
				await this.registerSignerDbOnly(inserted.id, witness, seq, "witness")
				seq += 1
			}
			const signingMode = input.signingMode ?? "live"
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					status: signingMode === "pre_signed" ? "pending_signatures" : "draft",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, inserted.id))
				.returning()
			const signers = await this.loadSigners(inserted.id)
			return this.shapeProject(updated ?? inserted, signers)
		}

		try {
			const { uuid, documentPassword } = await createDoconchainProjectWithEnbStamp(
				this.registry,
				this.doconchainProvision,
				{
					enpUserId: ctx.userId,
					subOrgIds,
					sessionMode: opts?.sessionMode,
					fileObjectId: input.documentFileId,
					documentName: input.title,
					logContext: "quicksign.createProject",
					stampLayout: (input.signingMode ?? "live") === "pre_signed" ? "presigned" : "live",
					signingMode: input.signingMode ?? "live",
					pendingAffiants: [...(input.signer ? [input.signer] : []), ...(input.witnesses ?? [])],
					documentPassword: input.documentPassword,
					activeContext: ctx.activeContext,
				}
			)
			const signingMode = input.signingMode ?? "live"
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					doconchainProjectUuid: uuid,
					documentPassword,
					status: signingMode === "pre_signed" ? "pending_signatures" : "draft",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, inserted.id))
				.returning()
			if (selectedDocTypes.length) {
				await db.insert(quicksignProjectDocumentTypes).values(
					selectedDocTypes.map(t => ({
						projectId: inserted.id,
						enpDocumentTypeId: t.id,
						pricePhpSnapshot: Math.floor(t.pricePhp),
						createdAt: new Date(),
					}))
				)
			}
			if (input.signer) {
				await this.registerSigner(updated!, input.signer, ctx.userId, 1, "principal")
			}
			let seq = input.signer ? 2 : 1
			for (const witness of input.witnesses ?? []) {
				await this.registerSigner(updated!, witness, ctx.userId, seq, "witness")
				seq += 1
			}
			const signers = await this.loadSigners(inserted.id)
			return this.shapeProject(updated!, signers)
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			if (msg.toLowerCase().includes("expired")) {
				throwQuicksign(
					"DC_PROJECT_EXPIRED",
					"DOCONCHAIN reported this project or session expired. Recreate the project.",
					{ projectId: inserted.id }
				)
			}
			const throttled = toDoconchainThrottleUserMessage(msg)
			throwQuicksign(
				"DC_PROJECT_CREATE_FAILED",
				throttled ?? `Could not create DOCONCHAIN project: ${msg.slice(0, 280)}`,
				{ projectId: inserted.id }
			)
		}
	}

	/**
	 * Bootstrap a QuickSign row for one REN meeting instrument.
	 * DocOnChain is not created here. Initiate Signing creates one Blockchain project
	 * per document, in order, using that file's own signing mode (live or pre-signed).
	 */
	async bootstrapMeetingDocumentProject(
		ctx: QlegalSessionContext | null,
		input: {
			meetingFileObjectId: string
			title: string
			notarizationType: string
			sessionMode: "remote" | "in_person" | "hybrid"
			signingMode: SigningMode
			appointmentId?: string
		}
	): Promise<{ projectId: string }> {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		if (!subOrgIds.length) {
			throw new ORPCError("BAD_REQUEST", { message: "No sub-organization context for QuickSign" })
		}

		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.meetingFileObjectId),
					eq(fileObjects.ownerUserId, ctx.userId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Meeting document file is missing or not owned by you",
			})
		}

		const [existingQs] = await db
			.select({
				id: quicksignProjects.id,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, ctx.userId),
					eq(quicksignProjects.documentFileObjectId, input.meetingFileObjectId)
				)
			)
			.limit(1)
		if (existingQs?.doconchainProjectUuid?.trim()) {
			return { projectId: existingQs.id }
		}

		const signingMode = input.signingMode
		const linkedAppointmentId = input.appointmentId?.trim() || null
		const now = new Date()
		const description = `Meeting · ${input.notarizationType}`

		// Bootstrap rows stay provider-null drafts: the provider is stamped at the
		// "Create signing project" (initiation) step, which also sets fees and signer
		// scaffolding — stamping here would hide that step in the UI before it ran.
		if (existingQs) {
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					title: input.title,
					description,
					signingMode,
					status: "draft",
					plotCompletedAt: null,
					...(linkedAppointmentId ? { appointmentId: linkedAppointmentId } : {}),
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, existingQs.id))
				.returning()
			if (!updated) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "QuickSign update failed" })
			}
			return { projectId: updated.id }
		}

		const [inserted] = await db
			.insert(quicksignProjects)
			.values({
				enpUserId: ctx.userId,
				documentFileObjectId: input.meetingFileObjectId,
				title: input.title,
				description,
				status: "draft",
				signingMode,
				plotCompletedAt: null,
				appointmentId: linkedAppointmentId,
				expiresAt: new Date(now.getTime() + 14 * 86400000),
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!inserted) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "QuickSign create failed" })
		}
		return { projectId: inserted.id }
	}

	async retryDcProject(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		await this.assertQsDocumentFile(row.documentFileObjectId, ctx.userId, subOrgIds)

		try {
			const { uuid, documentPassword } = await createDoconchainProjectWithEnbStamp(
				this.registry,
				this.doconchainProvision,
				{
					enpUserId: ctx.userId,
					subOrgIds,
					fileObjectId: row.documentFileObjectId,
					documentName: row.title,
					logContext: "quicksign.retryDcProject",
					stampLayout: row.signingMode === "pre_signed" ? "presigned" : "live",
					signingMode: row.signingMode,
					appointmentId: row.appointmentId,
					documentPassword: row.documentPassword ?? undefined,
					activeContext: ctx.activeContext,
				}
			)
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					doconchainProjectUuid: uuid,
					documentPassword,
					status: "pending_signatures",
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, id))
				.returning()
			const signers = await this.loadSigners(id)
			return this.shapeProject(updated!, signers)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			const throttled = toDoconchainThrottleUserMessage(msg)
			throwQuicksign("DC_PROJECT_CREATE_FAILED", throttled ?? `Retry failed: ${msg.slice(0, 280)}`)
		}
	}

	/**
	 * IEN pre-signed QuickSign: upload PDF to DocOnChain with notarial seal metadata.
	 * Uses the standard create-project flow (ENP as owner). Principal is added as Viewer so DC
	 * can complete seal/certificate without live plotting or principal signing.
	 */
	async applyPresignedDoconchainSeal(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		if (row.signingMode !== "pre_signed") {
			throwQuicksign(
				"INVALID_STATE",
				"Notarial seal application is only available for pre-signed documents"
			)
		}
		await this.assertQsDocumentFile(row.documentFileObjectId, ctx.userId, subOrgIds)

		const enpRow = await this.loadEnpRow(ctx.userId)
		if (!enpRow?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}
		const enpEmail = enpRow.email.trim()

		const now = new Date()
		let projectUuid = row.doconchainProjectUuid?.trim() ?? ""
		const signers = await this.loadSigners(id)

		if (!projectUuid) {
			try {
				const created = await createDoconchainProjectWithEnbStamp(
					this.registry,
					this.doconchainProvision,
					{
						enpUserId: ctx.userId,
						subOrgIds,
						sessionMode: "in_person",
						fileObjectId: row.documentFileObjectId,
						documentName: row.title,
						logContext: "quicksign.applyPresignedSeal",
						stampLayout: "presigned",
						signingMode: "pre_signed",
						appointmentId: row.appointmentId,
						creatorAsViewer: false,
						documentPassword: row.documentPassword ?? undefined,
						activeContext: ctx.activeContext,
					}
				)
				projectUuid = created.uuid
				const [updated] = await db
					.update(quicksignProjects)
					.set({
						doconchainProjectUuid: projectUuid,
						documentPassword: created.documentPassword,
						status: "pending_signatures",
						plotCompletedAt: now,
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, id))
					.returning()
				if (!updated) {
					throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "QuickSign update failed" })
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				const throttled = toDoconchainThrottleUserMessage(msg)
				throwQuicksign(
					"DC_PROJECT_CREATE_FAILED",
					throttled ?? `Could not apply notarial seal: ${msg.slice(0, 280)}`
				)
			}
		}

		if (projectUuid) {
			const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: true })
			await this.dc.removeSignersExceptOwner({
				token,
				projectUuid,
				ownerEmail: enpEmail,
			})
			const enpEmailNorm = enpEmail.toLowerCase()
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid,
				bypassCache: true,
			})
			const existingByEmail = new Map(
				(details?.signers ?? []).map(s => [s.email.trim().toLowerCase(), s])
			)
			for (const party of signers.filter(s => s.email.trim().toLowerCase() !== enpEmailNorm)) {
				const emailNorm = party.email.trim().toLowerCase()
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid,
					email: party.email,
					firstName: party.firstName,
					lastName: party.lastName,
					sequence: 1,
					signerType: "GUEST",
					signerRole: "Viewer",
					existing: existingByEmail.get(emailNorm) ?? null,
					allowMock: false,
				})
			}
		}

		let viewerUrl: string
		try {
			viewerUrl = await mintPresignedDoconchainAccessLink(this.dc, {
				projectUuid,
				enpEmail,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign(
				"INVALID_STATE",
				`DocOnChain project created but project link could not be opened: ${msg.slice(0, 240)}`
			)
		}

		const [fresh] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, id))
			.limit(1)
		const shaped = await this.shapeProject(fresh ?? row, signers)
		return { project: shaped, viewerUrl }
	}

	async addSigner(
		ctx: QlegalSessionContext | null,
		input: {
			id: string
			firstName: string
			lastName: string
			email: string
			role?: QuicksignSignerRole
			order?: number
		}
	) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const row = await this.loadProjectForEnp(input.id, ctx.userId)
		if (!row.doconchainProjectUuid && !this.shouldDeferDoconchainSignerSync(row)) {
			throwQuicksign("INVALID_STATE", "Create the DOCONCHAIN project before adding signers")
		}

		const role = input.role ?? "witness"
		if (role === "principal") {
			const quoteRoles = await this.loadDocumentSessionSignerRolesForProject(row.id)
			const maxPrincipals = quoteRoles
				? sessionParticipantRolesFromSignerRoles(quoteRoles).principalCount
				: 1
			const existingPrincipals = (await this.loadSigners(row.id)).filter(
				s => s.role === "principal"
			)
			if (existingPrincipals.length >= maxPrincipals) {
				throwQuicksign(
					"INVALID_STATE",
					`This document quote allows at most ${maxPrincipals} client${maxPrincipals === 1 ? "" : "s"}`
				)
			}
		}

		// T-012 (MED 2, IEN only): an IEN QSign roster is frozen once signing links are sent. Before
		// Send, adding a signer invalidates the plot (they have no field yet), so it must be re-plotted.
		const liveQsign = await this.isIenSinglePlot(row)
		if (liveQsign && row.principalSigningInviteSentAt) {
			throwQuicksign("INVALID_STATE", QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE)
		}

		const [seqRow] = await db
			.select({ maxSeq: max(quicksignSigners.sequenceOrder) })
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, row.id))
		const seq = input.order ?? Number(seqRow?.maxSeq ?? 0) + 1

		await this.registerSigner(row, input, ctx.userId, seq, role)
		let shapedRow = row
		if (liveQsign && row.plotCompletedAt) {
			const now = new Date()
			await db
				.update(quicksignProjects)
				.set({ plotCompletedAt: null, updatedAt: now })
				.where(eq(quicksignProjects.id, row.id))
			shapedRow = { ...row, plotCompletedAt: null, updatedAt: now }
		}
		const signers = await this.loadSigners(row.id)
		return this.shapeProject(shapedRow, signers)
	}

	async setQuoteSigners(
		ctx: QlegalSessionContext | null,
		input: {
			id: string
			witnesses: { firstName: string; lastName: string; email: string }[]
			additionalPrincipals?: { firstName: string; lastName: string; email: string }[]
			additionalEnps?: { firstName: string; lastName: string; email: string }[]
			presignedViewers?: { firstName: string; lastName: string; email: string }[]
		}
	) {
		const additionalPrincipals = input.additionalPrincipals ?? []
		const additionalEnps = input.additionalEnps ?? []
		return this.setQuoteSignersInternal(ctx, input.id, {
			additionalPrincipals,
			additionalEnps,
			witnesses: input.witnesses,
			presignedViewers: input.presignedViewers,
		})
	}

	/** @deprecated Use {@link setQuoteSigners}. */
	async setWitnesses(
		ctx: QlegalSessionContext | null,
		input: { id: string; witnesses: { firstName: string; lastName: string; email: string }[] }
	) {
		return this.setQuoteSigners(ctx, {
			id: input.id,
			witnesses: input.witnesses,
			additionalPrincipals: [],
			additionalEnps: [],
		})
	}

	private async setQuoteSignersInternal(
		ctx: QlegalSessionContext | null,
		projectId: string,
		input: {
			additionalPrincipals: { firstName: string; lastName: string; email: string }[]
			additionalEnps: { firstName: string; lastName: string; email: string }[]
			witnesses: { firstName: string; lastName: string; email: string }[]
			presignedViewers?: { firstName: string; lastName: string; email: string }[]
		}
	) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		let row = await this.loadProjectForEnp(projectId, ctx.userId)
		if (input.presignedViewers !== undefined && row.signingMode === "pre_signed") {
			return this.savePreSignedReviewSigners(ctx, row, input)
		}
		if (!row.doconchainProjectUuid && !this.shouldDeferDoconchainSignerSync(row)) {
			throwQuicksign("INVALID_STATE", "Create the DOCONCHAIN project before adding signers")
		}

		const enpRow = await this.loadEnpRow(ctx.userId)
		const enpEmailNorm = enpRow?.email?.trim().toLowerCase() ?? ""

		const signers = await this.loadSigners(row.id)
		const primaryPrincipal = this.getPrimaryPrincipalSigner(signers)
		if (!primaryPrincipal) {
			throwQuicksign("INVALID_STATE", "Add the principal signer before adding other signers")
		}

		const isPreSigned = row.signingMode === "pre_signed"
		if (row.appointmentId) {
			if (isPreSigned) {
				const [apt] = await db
					.select({
						enbSigningStatus: appointments.enbSigningStatus,
					})
					.from(appointments)
					.where(eq(appointments.id, row.appointmentId))
					.limit(1)
				if (apt?.enbSigningStatus === "active" || apt?.enbSigningStatus === "completed") {
					throwQuicksign("INVALID_STATE", "Signers cannot be changed after ENB signing has started")
				}
				const enpAlreadySealed = signers.some(s => s.role === "notary" && s.signedAt !== null)
				const projectSealed =
					row.signingProvider === "qsign" ? isSealedQsignProject(row) : row.status === "completed"
				if (enpAlreadySealed || projectSealed) {
					throwQuicksign(
						"INVALID_STATE",
						"Signers cannot be changed after the ENP has sealed this document"
					)
				}
			} else if (
				await this.isAnyPrincipalDocumentSigned({
					appointmentId: row.appointmentId,
					documentFileObjectId: row.documentFileObjectId,
					signers,
				})
			) {
				throwQuicksign("INVALID_STATE", "Signers cannot be changed after a client has signed")
			}
		}

		const quoteRoles = await this.loadDocumentSessionSignerRolesForProject(row.id)
		if (quoteRoles) {
			const counts = sessionParticipantRolesFromSignerRoles(quoteRoles)
			const expectedAdditionalPrincipals = Math.max(0, counts.principalCount - 1)
			const expectedAdditionalEnps = Math.max(0, counts.enpCount - 1)
			if (input.witnesses.length !== counts.witnessCount) {
				throwQuicksign(
					"INVALID_STATE",
					`This document quote requires exactly ${counts.witnessCount} witness${counts.witnessCount === 1 ? "" : "es"}.`
				)
			}
			if (input.additionalPrincipals.length !== expectedAdditionalPrincipals) {
				throwQuicksign(
					"INVALID_STATE",
					`This document quote requires exactly ${expectedAdditionalPrincipals} additional client${expectedAdditionalPrincipals === 1 ? "" : "s"}.`
				)
			}
			if (input.additionalEnps.length !== expectedAdditionalEnps) {
				throwQuicksign(
					"INVALID_STATE",
					`This document quote requires exactly ${expectedAdditionalEnps} additional ENP${expectedAdditionalEnps === 1 ? "" : "s"}.`
				)
			}
		}

		const reservedEmails = new Set<string>()
		const primaryEmail = primaryPrincipal.email.trim().toLowerCase()
		reservedEmails.add(primaryEmail)
		if (enpEmailNorm) reservedEmails.add(enpEmailNorm)

		const allEditable = [...input.additionalPrincipals, ...input.witnesses, ...input.additionalEnps]
		for (const signer of allEditable) {
			const email = signer.email.trim().toLowerCase()
			if (!email) {
				throwQuicksign("INVALID_STATE", "Each signer must have an email")
			}
			if (reservedEmails.has(email)) {
				throwQuicksign("INVALID_STATE", "Each signer must have a unique email")
			}
			reservedEmails.add(email)
		}

		// T-012 (Q2, IEN only): signers stay editable until Send. Saving the same people keeps
		// their rows, and so the fields plotted on them; a real change clears the plot.
		const liveQsign = !isPreSigned && (await this.isIenSinglePlot(row))
		if (liveQsign && row.principalSigningInviteSentAt) {
			throwQuicksign("INVALID_STATE", QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE)
		}
		const editableSigners = signers.filter(
			s =>
				s.id !== primaryPrincipal.id &&
				(s.role !== "notary" || s.email.trim().toLowerCase() !== enpEmailNorm)
		)
		const desiredEditable = [
			...input.additionalPrincipals.map(p => ({ ...p, role: "principal" as const })),
			...input.witnesses.map(w => ({ ...w, role: "witness" as const })),
			...input.additionalEnps.map(e => ({ ...e, role: "notary" as const })),
		]
		const rosterKey = (role: string, email: string) => `${role}|${email.trim().toLowerCase()}`
		const sameRoster =
			editableSigners.length === desiredEditable.length &&
			[...editableSigners.map(s => rosterKey(s.role, s.email))].sort().join("\n") ===
				[...desiredEditable.map(d => rosterKey(d.role, d.email))].sort().join("\n")
		if (liveQsign && sameRoster) {
			const now = new Date()
			for (const desired of desiredEditable) {
				const match = editableSigners.find(
					s => rosterKey(s.role, s.email) === rosterKey(desired.role, desired.email)
				)
				if (!match) continue
				await db
					.update(quicksignSigners)
					.set({ firstName: desired.firstName, lastName: desired.lastName, updatedAt: now })
					.where(eq(quicksignSigners.id, match.id))
			}
			return this.shapeProject(row, await this.loadSigners(row.id))
		}
		if (liveQsign && row.plotCompletedAt) {
			await db
				.update(quicksignProjects)
				.set({ plotCompletedAt: null, updatedAt: new Date() })
				.where(eq(quicksignProjects.id, row.id))
			row = { ...row, plotCompletedAt: null }
		}

		await db
			.delete(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, row.id), eq(quicksignSigners.role, "witness")))

		await db
			.delete(quicksignSigners)
			.where(
				and(
					eq(quicksignSigners.projectId, row.id),
					eq(quicksignSigners.role, "principal"),
					ne(quicksignSigners.id, primaryPrincipal.id)
				)
			)

		if (enpEmailNorm) {
			await db
				.delete(quicksignSigners)
				.where(
					and(
						eq(quicksignSigners.projectId, row.id),
						eq(quicksignSigners.role, "notary"),
						sql`lower(${quicksignSigners.email}) <> ${enpEmailNorm}`
					)
				)
		} else {
			await db
				.delete(quicksignSigners)
				.where(and(eq(quicksignSigners.projectId, row.id), eq(quicksignSigners.role, "notary")))
		}

		const remaining = await this.loadSigners(row.id)
		let seq = remaining.reduce((max, s) => Math.max(max, s.sequenceOrder), 0)
		for (const principal of input.additionalPrincipals) {
			seq += 1
			await this.registerSigner(row, principal, ctx.userId, seq, "principal")
		}
		for (const witness of input.witnesses) {
			seq += 1
			await this.registerSigner(row, witness, ctx.userId, seq, "witness")
		}
		for (const enp of input.additionalEnps) {
			seq += 1
			await this.registerSigner(row, enp, ctx.userId, seq, "notary")
		}

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				witnessSigningInvitesSentAt: null,
				enpSigningInviteSentAt: null,
				principalSigningInviteSentAt: null,
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.id))

		const updatedSigners = await this.loadSigners(row.id)

		if (row.appointmentId) {
			try {
				const clientUserId = await this.resolveClientUserIdForSigner(
					primaryPrincipal.email,
					undefined
				)
				await this.applyMeetingSignersForFinalize(
					ctx,
					row.appointmentId,
					row.documentFileObjectId,
					updatedSigners,
					clientUserId,
					true,
					isPreSigned,
					enpRow?.email ?? ""
				)
				if (isPreSigned && !presignedRequiresEnpDoconchainSigning(row)) {
					await completePreSignedDocumentSigning({
						projectId: row.id,
						signingProvider: row.signingProvider,
						appointmentId: row.appointmentId,
						documentFileId: row.documentFileObjectId,
					})
				}
			} catch (error) {
				this.log.warn(
					`Failed to refresh meeting signers after setQuoteSigners for project ${row.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		return this.shapeProject(
			{
				...row,
				principalSigningInviteSentAt: null,
				witnessSigningInvitesSentAt: null,
				enpSigningInviteSentAt: null,
			},
			updatedSigners
		)
	}

	private async isPrincipalDocumentSigned(args: {
		appointmentId: string
		documentFileObjectId: string
		principalSignedAt: Date | null
	}): Promise<boolean> {
		if (args.principalSignedAt) return true
		const [principalReq] = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.limit(1)
		return principalReq?.status === "signed"
	}

	private async isAnyPrincipalDocumentSigned(args: {
		appointmentId: string
		documentFileObjectId: string
		signers: SignerRow[]
	}): Promise<boolean> {
		if (args.signers.some(s => s.role === "principal" && s.signedAt)) return true
		const principalReqs = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
		return principalReqs.some(r => r.status === "signed")
	}

	private shouldDeferDoconchainSignerSync(row: ProjectRow): boolean {
		// In-app qsign has no DocOnChain project: signers are stored in the DB only, so
		// adding or replacing them (IEN review, multiple signers) never needs a DocOnChain UUID.
		if (row.signingProvider === "qsign") return true
		// DocuSign live IEN never registers parties via DocOnChain HTTP.
		if (usesDocusignForLiveSigning(row.signingMode)) return true
		return !row.plotCompletedAt && !row.appointmentId
	}

	private async lookupQuicksignProjectIdByDoconchainUuid(
		projectUuid: string
	): Promise<string | null> {
		try {
			const rows = await db
				.select({ id: quicksignProjects.id })
				.from(quicksignProjects)
				.where(eq(quicksignProjects.doconchainProjectUuid, projectUuid))
				.limit(1)
			return rows[0]?.id ?? null
		} catch (error) {
			this.log.debug(
				`Could not look up QuickSign project for DocOnChain uuid ${projectUuid}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			return null
		}
	}

	private async loadReviewSigningDetailsForProject(projectId: string): Promise<{
		details: unknown
		party0Email: string | null
	}> {
		const [file] = await db
			.select({
				clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
				reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			})
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
			.limit(1)
		if (!file) return { details: null, party0Email: null }
		const [review] = file.reviewRequestId
			? await db
					.select({ clientUserId: documentReviewRequests.clientUserId })
					.from(documentReviewRequests)
					.where(eq(documentReviewRequests.id, file.reviewRequestId))
					.limit(1)
			: []
		let party0Email: string | null = null
		if (review?.clientUserId) {
			const [user] = await db
				.select({ email: users.email })
				.from(users)
				.where(eq(users.id, review.clientUserId))
				.limit(1)
			party0Email = user?.email?.trim().toLowerCase() ?? null
		}
		return { details: file.clientSigningDetails, party0Email }
	}

	private async savePreSignedReviewSigners(
		ctx: QlegalSessionContext,
		row: ProjectRow,
		input: {
			additionalPrincipals: { firstName: string; lastName: string; email: string }[]
			additionalEnps: { firstName: string; lastName: string; email: string }[]
			witnesses: { firstName: string; lastName: string; email: string }[]
			presignedViewers?: { firstName: string; lastName: string; email: string }[]
		}
	) {
		if (input.additionalEnps.length > 0) {
			throwQuicksign(
				"INVALID_STATE",
				"Additional ENPs cannot be set from the pre-signed signer list."
			)
		}
		const review = await this.loadReviewSigningDetailsForProject(row.id)
		const parties = reviewPartiesFromDetails(review.details)
		if (!parties.length) {
			throwQuicksign("INVALID_STATE", "This document has no uploaded parties to assign.")
		}
		const enpRow = await this.loadEnpRow(ctx.userId)
		const planned = planReviewDocumentSigners({
			selectedToSignEmails: [...input.additionalPrincipals, ...input.witnesses].map(s => s.email),
			presignedViewers: input.presignedViewers ?? [],
			uploadParties: parties,
			party0Email: review.party0Email,
			enpEmail: enpRow?.email,
			signingMode: "pre_signed",
		})
		if (!planned.ok) throwQuicksign("INVALID_STATE", planned.error)

		if (row.plotCompletedAt) {
			throwQuicksign(
				"INVALID_STATE",
				"Signers cannot be changed after signature fields have been plotted"
			)
		}

		await db
			.delete(quicksignSigners)
			.where(
				and(
					eq(quicksignSigners.projectId, row.id),
					inArray(quicksignSigners.role, ["principal", "witness"])
				)
			)

		let seq = 0
		for (const signer of planned.toSign) {
			seq += 1
			await this.registerSigner(row, signer, ctx.userId, seq, signer.role, {
				doconchainRole: "Signer",
			})
		}
		const viewerSignedAt = new Date()
		for (const viewer of planned.viewers) {
			seq += 1
			await this.registerSigner(row, viewer, ctx.userId, seq, viewer.role, {
				signedAt: viewerSignedAt,
				doconchainRole: "Viewer",
			})
		}

		const now = new Date()
		const [updated] = await db
			.update(quicksignProjects)
			.set({
				signersConfirmedAt: now,
				witnessSigningInvitesSentAt: null,
				enpSigningInviteSentAt: null,
				principalSigningInviteSentAt: null,
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.id))
			.returning()

		const updatedSigners = await this.loadSigners(row.id)
		const nextRow = updated ?? { ...row, signersConfirmedAt: now, updatedAt: now }

		if (nextRow.appointmentId && !nextRow.plotCompletedAt) {
			try {
				const [apt] = await db
					.select({ clientUserId: appointments.clientUserId })
					.from(appointments)
					.where(eq(appointments.id, nextRow.appointmentId))
					.limit(1)
				if (apt?.clientUserId) {
					await this.applyMeetingSignersForFinalize(
						ctx,
						nextRow.appointmentId,
						nextRow.documentFileObjectId,
						updatedSigners,
						apt.clientUserId,
						false,
						true,
						enpRow?.email ?? ""
					)
				}
			} catch (error) {
				this.log.warn(
					`Failed to apply meeting signers after IEN signer save for project ${row.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		if (nextRow.doconchainProjectUuid?.trim() && !nextRow.plotCompletedAt) {
			try {
				await this.syncQuicksignPlotSigners(
					ctx.userId,
					nextRow.doconchainProjectUuid.trim(),
					updatedSigners,
					{ preSignedEnpOnly: true }
				)
			} catch (error) {
				this.log.warn(
					`Failed to sync DocOnChain roles after IEN signer save for project ${row.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		return this.shapeProject(nextRow, updatedSigners)
	}

	private async registerSignerDbOnly(
		projectId: string,
		input: { firstName: string; lastName: string; email: string },
		sequenceOrder: number,
		role: QuicksignSignerRole,
		opts?: { signedAt?: Date | null }
	): Promise<SignerRow> {
		const now = new Date()
		const [sig] = await db
			.insert(quicksignSigners)
			.values({
				projectId,
				firstName: input.firstName,
				lastName: input.lastName,
				email: input.email,
				role,
				sequenceOrder,
				signedAt: opts?.signedAt ?? null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!sig) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Signer insert failed" })

		return sig
	}

	private async registerSigner(
		row: ProjectRow,
		input: { firstName: string; lastName: string; email: string },
		enpUserId: string,
		sequenceOrder: number,
		role: QuicksignSignerRole = "principal",
		opts?: { signedAt?: Date | null; doconchainRole?: "Signer" | "Viewer" }
	): Promise<SignerRow> {
		if (!row.doconchainProjectUuid && !this.shouldDeferDoconchainSignerSync(row)) {
			throwQuicksign("INVALID_STATE", "Create the DOCONCHAIN project before adding signers")
		}

		if (this.shouldDeferDoconchainSignerSync(row)) {
			return this.registerSignerDbOnly(row.id, input, sequenceOrder, role, opts)
		}

		const projectUuid = row.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throwQuicksign("INVALID_STATE", "Create the DOCONCHAIN project before adding signers")
		}

		const enpForRole = await this.loadEnpRow(enpUserId)
		const isEnpSigner = enpForRole?.email?.trim().toLowerCase() === input.email.trim().toLowerCase()
		/**
		 * Pre-signed guests default to Viewers (legacy addSigner). Mixed to_sign
		 * parties pass doconchainRole: "Signer"; selected presigned pass "Viewer".
		 */
		const presignedParty =
			!isEnpSigner && row.signingMode === "pre_signed" && opts?.doconchainRole !== "Signer"
		try {
			const enp = enpForRole
			if (!enp?.email) throw new Error("ENP profile missing")
			const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
			if (presignedParty) {
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid,
					email: input.email,
					firstName: input.firstName,
					lastName: input.lastName,
					sequence: sequenceOrder,
					signerType: "GUEST",
					signerRole: "Viewer",
					allowMock: false,
				})
				this.log.debug(
					`DC ensureGuest Viewer quicksign project=…${projectUuid.slice(-8)} seq=${sequenceOrder} email=${input.email}`
				)
			} else if (!isEnpSigner && opts?.doconchainRole === "Signer") {
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid,
					email: input.email,
					firstName: input.firstName,
					lastName: input.lastName,
					sequence: 1,
					signerType: "GUEST",
					signerRole: "Signer",
					allowMock: false,
				})
				this.log.debug(
					`DC ensureGuest Signer quicksign project=…${projectUuid.slice(-8)} email=${input.email}`
				)
			} else {
				await this.dc.addSigner({
					token,
					projectUuid,
					email: input.email,
					firstName: input.firstName,
					lastName: input.lastName,
					sequence: sequenceOrder,
					signerType: isEnpSigner ? "ME" : "GUEST",
					allowMock: false,
				})
				this.log.debug(
					`DC addSigner quicksign project=…${projectUuid.slice(-8)} seq=${sequenceOrder} email=${input.email} type=${isEnpSigner ? "ME" : "GUEST"}`
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign(
				"DC_SIGNER_FAILED",
				`Could not register signer in DOCONCHAIN: ${msg.slice(0, 240)}`
			)
		}

		const now = new Date()
		const [sig] = await db
			.insert(quicksignSigners)
			.values({
				projectId: row.id,
				firstName: input.firstName,
				lastName: input.lastName,
				email: input.email,
				role,
				sequenceOrder,
				signedAt: opts?.signedAt ?? null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()

		if (!sig) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Signer insert failed" })

		return sig
	}

	async setSigningMode(ctx: QlegalSessionContext | null, id: string, signingMode: SigningMode) {
		ctx = await this.assertEnp(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		const now = new Date()
		const [updated] = await db
			.update(quicksignProjects)
			.set({ signingMode, updatedAt: now })
			.where(eq(quicksignProjects.id, row.id))
			.returning()
		const signers = await this.loadSigners(row.id)
		return this.shapeProject(updated!, signers)
	}

	async initiateSigningProject(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		const isPreSigned = row.signingMode === "pre_signed"
		if (row.appointmentId && !isPreSigned) {
			throwQuicksign(
				"INVALID_STATE",
				"Signing project initiation is only available before signing links are sent"
			)
		}
		if (row.plotCompletedAt) {
			throwQuicksign("INVALID_STATE", "Plotting is already complete for this document")
		}

		const signers = await this.loadSigners(row.id)
		if (!signers.length && !isPreSigned) {
			throwQuicksign("INVALID_STATE", "Add signers before initiating the signing project")
		}
		if (!isPreSigned && !this.getPrincipalSigner(signers)) {
			throwQuicksign(
				"INVALID_STATE",
				"Add a principal signer before initiating the signing project"
			)
		}

		await this.assertQsDocumentFile(row.documentFileObjectId, ctx.userId, subOrgIds)

		const existingUuid = row.doconchainProjectUuid?.trim()

		// qsign ceremony: no DocOnChain/DocuSign project to create — stamp the provider
		// and mark the project ready for in-app field placement.
		if (defaultSigningProviderForNewProjects() === "qsign" && !existingUuid) {
			const [updated] = await db
				.update(quicksignProjects)
				.set({
					signingProvider: "qsign",
					status: row.status === "draft" ? "pending_signatures" : row.status,
					updatedAt: new Date(),
				})
				.where(eq(quicksignProjects.id, row.id))
				.returning()
			return this.shapeProject(updated ?? row, signers)
		}

		const enp = await this.loadEnpRow(ctx.userId)
		const useDocusign = usesDocusignForLiveSigning(row.signingMode)

		if (existingUuid && row.plotCompletedAt) {
			const [fresh] = await db
				.select()
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, row.id))
				.limit(1)
			return this.shapeProject(fresh ?? row, signers)
		}
		if (existingUuid && row.status === "draft" && enp?.email && !useDocusign) {
			let apiReady = false
			try {
				apiReady = !(await doconchainProjectPlotLinkNeedsRecreate(this.dc, {
					projectUuid: existingUuid,
					enpEmail: enp.email,
				}))
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(
					`DC api-integration check skipped for initiate quicksign=${id}: ${msg.slice(0, 120)}`
				)
			}
			if (apiReady) {
				const [fresh] = await db
					.select()
					.from(quicksignProjects)
					.where(eq(quicksignProjects.id, row.id))
					.limit(1)
				return this.shapeProject(fresh ?? row, signers)
			}
			this.log.warn(
				`Recreating non-API or legacy DC project on initiate quicksign=${id} uuid=…${existingUuid.slice(-12)}`
			)
		}
		if (existingUuid && useDocusign && row.status === "draft") {
			const [fresh] = await db
				.select()
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, row.id))
				.limit(1)
			return this.shapeProject(fresh ?? row, signers)
		}

		try {
			const projectUuid = await this.recreateDraftDoconchainProjectForQuicksign(
				row,
				ctx.userId,
				subOrgIds,
				"quicksign.initiateSigningProject",
				{
					sessionMode: "in_person",
					preSignedEnpOnly: isPreSigned,
					activeContext: ctx.activeContext,
				}
			)
			const [updated] = await db
				.select()
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, row.id))
				.limit(1)
			this.log.debug(
				`Initiated draft ${useDocusign ? "DocuSign" : "DC"} project for quicksign=${row.id} uuid=…${projectUuid.slice(-12)}`
			)
			return this.shapeProject(updated ?? row, signers)
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			const throttled = toDoconchainThrottleUserMessage(msg)
			throwQuicksign(
				"DC_PROJECT_CREATE_FAILED",
				throttled ?? `Could not initiate signing project: ${msg.slice(0, 240)}`
			)
		}
	}

	async generatePlotLink(ctx: QlegalSessionContext | null, id: string) {
		const inflight = this.plotLinkInflight.get(id)
		if (inflight) return inflight

		const work = this.runGeneratePlotLink(ctx, id)
		this.plotLinkInflight.set(id, work)
		try {
			return await work
		} finally {
			if (this.plotLinkInflight.get(id) === work) {
				this.plotLinkInflight.delete(id)
			}
		}
	}

	private async runGeneratePlotLink(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const subOrgIds = await this.resolveSubOrgIds(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		const isPreSigned = row.signingMode === "pre_signed"
		if (row.appointmentId && !isPreSigned) {
			throwQuicksign("INVALID_STATE", "Plotting is only available before signing links are sent")
		}
		const projectUuid = row.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throwQuicksign("INVALID_STATE", "E-sign project is not ready yet")
		}
		const signers = await this.loadSigners(row.id)
		if (!signers.length && !isPreSigned) {
			throwQuicksign("INVALID_STATE", "Add signers before plotting signature fields")
		}
		if (!isPreSigned && !this.getPrincipalSigner(signers)) {
			throwQuicksign("INVALID_STATE", "Add a principal signer before plotting signature fields")
		}
		if (isPreSigned) {
			const review = await this.loadReviewSigningDetailsForProject(row.id)
			const uploadPartyCount = reviewPartiesFromDetails(review.details).length
			if (
				shouldGateQuicksignGeneratePlotLink({
					signingMode: "pre_signed",
					signersConfirmedAt: row.signersConfirmedAt,
					uploadPartyCount,
				})
			) {
				throwQuicksign("INVALID_STATE", CONFIRM_SIGNERS_BEFORE_PLOT_MESSAGE)
			}
		}

		const enp = await this.loadEnpRow(ctx.userId)
		if (!enp?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required for plotting" })
		}

		if (usesDocusignForLiveSigning(row.signingMode)) {
			try {
				const returnUrl = docusignEmbeddedReturnUrl({ kind: "plot", projectId: row.id })
				const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
				const alreadySent =
					envelopeStatus.status === "sent" ||
					envelopeStatus.status === "delivered" ||
					envelopeStatus.status === "completed" ||
					envelopeStatus.status === "signed"
				// DocuSign Sender View "Send" already shipped the envelope; open our return
				// page so the QuickSign tab can mark plot complete without re-tagging.
				if (alreadySent) {
					return { plotLink: returnUrl, projectUuid }
				}

				const envelopeSigners = await this.buildDocusignSignersFromQuicksign(row, signers, {
					enpUserId: ctx.userId,
					enpEmail: enp.email,
					enpName: [enp.firstName, enp.lastName].filter(Boolean).join(" ").trim() || enp.email,
				})
				await this.docusign.updateDraftSigners({
					envelopeId: projectUuid,
					signers: envelopeSigners,
				})
				const { url } = await this.docusign.createSenderView({
					envelopeId: projectUuid,
					returnUrl,
				})
				return { plotLink: url, projectUuid }
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throwQuicksign(
					"DC_PROJECT_CREATE_FAILED",
					`Could not open DocuSign sender view: ${msg.slice(0, 240)}`
				)
			}
		}

		const ensurePlotSignersOnProject = async (uuid: string) => {
			await this.syncQuicksignPlotSigners(ctx.userId, uuid, signers, {
				preSignedEnpOnly: isPreSigned,
			})
		}

		const mintPlotLink = async (uuid: string) =>
			generateDoconchainPlotLink(this.dc, {
				projectUuid: uuid,
				projectOwnerEmail: enp.email,
				activeContext: ctx.activeContext,
			})

		try {
			let activeUuid = projectUuid
			const maxPlotAttempts = 3
			let didRecreatePresignedDraft = false

			// Reuse the cached ENP token. Clearing it here mints a new DC login and
			// invalidates the browser session from the previous plot → SESSION ENDED.
			// generateDoconchainPlotLink remints only after 401.

			if (!row.plotCompletedAt) {
				let needsRecreate = row.status === "pending_signatures"
				try {
					if (!needsRecreate) {
						needsRecreate = await doconchainProjectPlotLinkNeedsRecreate(this.dc, {
							projectUuid: activeUuid,
							enpEmail: enp.email,
						})
					}
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.debug(
						`DC api-integration check skipped for plot quicksign=${id}: ${msg.slice(0, 120)}`
					)
				}
				if (!needsRecreate) {
					const [docAct] = row.appointmentId
						? await db
								.select({
									notarizationType: appointmentDocuments.notarizationType,
									documentType: appointmentDocuments.documentType,
									displayName: appointmentDocuments.displayName,
								})
								.from(appointmentDocuments)
								.where(
									and(
										eq(appointmentDocuments.appointmentId, row.appointmentId),
										eq(appointmentDocuments.fileObjectId, row.documentFileObjectId)
									)
								)
								.limit(1)
						: []
					const [reviewAct] = await db
						.select({
							notarizationType: documentReviewRequestFiles.notarizationType,
							documentType: documentReviewRequestFiles.documentType,
						})
						.from(documentReviewRequestFiles)
						.where(eq(documentReviewRequestFiles.fileObjectId, row.documentFileObjectId))
						.limit(1)
					needsRecreate = notarialActReplacesFilenameJurat({
						documentName: docAct?.displayName || row.title,
						documentType: docAct?.documentType || reviewAct?.documentType,
						notarizationType: docAct?.notarizationType || reviewAct?.notarizationType,
					})
				}
				// FIX-120523: do not force-recreate a still-valid initiate project just
				// because it is pre-signed. Recreate only when status, API-integration,
				// or notarial-act checks above already set needsRecreate.
				if (needsRecreate) {
					this.log.warn(
						`Recreating draft DC project before first plot quicksign=${id} uuid=…${activeUuid.slice(-12)}`
					)
					activeUuid = await this.recreateDraftDoconchainProjectForQuicksign(
						row,
						ctx.userId,
						subOrgIds,
						"quicksign.recreateForPlot",
						{
							sessionMode: row.appointmentId ? undefined : "in_person",
							preSignedEnpOnly: isPreSigned,
							activeContext: ctx.activeContext,
						}
					)
					didRecreatePresignedDraft = isPreSigned
				}
			}

			let plotLink: string | undefined
			for (let attempt = 0; attempt < maxPlotAttempts; attempt++) {
				try {
					if (
						shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate({
							isPreSigned,
							didRecreateDraft: didRecreatePresignedDraft,
						})
					) {
						// FIX-120523: remint the ENP bearer after a pre-signed recreate so
						// the plot session is not bound to the discarded DocOnChain uuid.
						// Scoped to this recreate only — a routine plot keeps the cache.
						await this.dc.clearTokenCacheForEmail(enp.email)
						didRecreatePresignedDraft = false
					}
					await ensurePlotSignersOnProject(activeUuid)
					plotLink = await mintPlotLink(activeUuid)
					break
				} catch (firstErr) {
					const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr)
					if (!isDoconchainPlotLinkRecreateWorthyError(firstMsg)) throw firstErr
					if (attempt >= maxPlotAttempts - 1) throw firstErr

					this.log.warn(
						`Plot unusable for quicksign=${id} (attempt ${attempt + 1}/${maxPlotAttempts}): ${firstMsg.slice(0, 160)}; recreating draft DC project`
					)
					activeUuid = await this.recreateDraftDoconchainProjectForQuicksign(
						row,
						ctx.userId,
						subOrgIds,
						"quicksign.recreateForPlot",
						{
							sessionMode: row.appointmentId ? undefined : "in_person",
							preSignedEnpOnly: isPreSigned,
							activeContext: ctx.activeContext,
						}
					)
					didRecreatePresignedDraft = isPreSigned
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
				`DC plot link (quicksign) project=${activeUuid} hasApiTrue=${sanitizedForLog.hasApiTrue} hasToken=${sanitizedForLog.hasToken} url=${sanitizedForLog.url}`
			)

			return { plotLink, projectUuid: activeUuid }
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			// Raw DocOnChain status/body stays in server logs for QA/devs; never shown in the UI.
			this.log.warn(
				`Could not open DocOnChain plotter (quicksign) project=${id}: ${msg.slice(0, 500)}`
			)
			throwQuicksign("INVALID_STATE", toDoconchainPlotterUserMessage(msg))
		}
	}

	private async recreateDraftDoconchainProjectForQuicksign(
		row: ProjectRow,
		enpUserId: string,
		subOrgIds: string[],
		logContext: "quicksign.initiateSigningProject" | "quicksign.recreateForPlot",
		opts?: {
			sessionMode?: AppointmentSessionMode
			preSignedEnpOnly?: boolean
			activeContext?: "personal" | "firm" | null
		}
	): Promise<string> {
		const { uuid, documentPassword } = await createDoconchainProjectWithEnbStamp(
			this.registry,
			this.doconchainProvision,
			{
				enpUserId,
				subOrgIds,
				sessionMode: opts?.sessionMode,
				fileObjectId: row.documentFileObjectId,
				documentName: row.title,
				logContext,
				stampLayout: row.signingMode === "pre_signed" ? "presigned" : "live",
				signingMode: row.signingMode,
				appointmentId: row.appointmentId,
				// Match REN meeting: ENP is a Signer on the project (not Viewer/creator-only).
				creatorAsViewer: false,
				documentPassword: row.documentPassword ?? undefined,
				activeContext: opts?.activeContext,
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
				principalSigningInviteSentAt: null,
				witnessSigningInvitesSentAt: null,
				enpSigningInviteSentAt: null,
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.id))

		this.log.debug(`Recreated draft DC project for quicksign=${row.id} uuid=…${uuid.slice(-12)}`)
		return uuid
	}

	/**
	 * Build DocuSign recipients for IEN live: principal → witnesses → ENP (last).
	 * `clientUserId` is the QLegal user id when resolvable (required for embedded recipient views).
	 */
	private async buildDocusignSignersFromQuicksign(
		_row: ProjectRow,
		signers: SignerRow[],
		enp: { enpUserId: string; enpEmail: string; enpName: string }
	): Promise<DocusignEnvelopeSigner[]> {
		const enpEmailNorm = enp.enpEmail.trim().toLowerCase()
		const ordered = this.sortSignersForDoconchain(signers, enpEmailNorm)
		const out: DocusignEnvelopeSigner[] = []

		for (const signer of ordered) {
			const email = signer.email.trim()
			const emailNorm = email.toLowerCase()
			const isEnp = emailNorm === enpEmailNorm || signer.role === "notary"
			const name = isEnp ? enp.enpName : `${signer.firstName} ${signer.lastName}`.trim() || email
			let clientUserId = isEnp ? enp.enpUserId : emailNorm
			if (!isEnp) {
				try {
					clientUserId = await this.resolveClientUserIdForSigner(email, undefined)
				} catch {
					clientUserId = emailNorm
				}
			}
			out.push({
				email,
				name,
				clientUserId,
				// QLegal enforces principal → witness → ENP; keep DocuSign parallel so embedded
				// views are not blocked by vendor routing when local status already advanced.
				routingOrder: 1,
				role: isEnp ? "notary" : signer.role === "witness" ? "witness" : "principal",
			})
		}

		if (
			!out.some(s => s.clientUserId === enp.enpUserId || s.email.toLowerCase() === enpEmailNorm)
		) {
			out.push({
				email: enp.enpEmail.trim(),
				name: enp.enpName,
				clientUserId: enp.enpUserId,
				routingOrder: 1,
				role: "notary",
			})
		}

		return out
	}

	/**
	 * Add principals/witnesses before plotting. ENP is already a Signer on the project when
	 * `creatorAsViewer` is false at create time — do not call addSigner ME here (REN meeting pattern).
	 */
	private async syncQuicksignPlotSigners(
		enpUserId: string,
		projectUuid: string,
		signers: SignerRow[],
		opts?: { preSignedEnpOnly?: boolean }
	) {
		const enp = await this.loadEnpRow(enpUserId)
		if (!enp?.email) {
			throw new Error("ENP profile email is required for DocOnChain signer registration")
		}

		const enpEmail = enp.email.trim().toLowerCase()
		const guestSigners = this.sortSignersForDoconchain(signers, enpEmail).filter(
			s => s.email.trim().toLowerCase() !== enpEmail
		)

		if (opts?.preSignedEnpOnly) {
			const token = await this.dc.getAccessToken(enp.email, {
				allowOrgFallback: false,
				preferGenerated: true,
			})
			await this.dc.removeSignersExceptOwner({
				token,
				projectUuid,
				ownerEmail: enp.email,
			})
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid,
				bypassCache: true,
			})
			const existingByEmail = new Map(
				(details?.signers ?? []).map(s => [s.email.trim().toLowerCase(), s])
			)
			const projectId = await this.lookupQuicksignProjectIdByDoconchainUuid(projectUuid)
			const review = projectId
				? await this.loadReviewSigningDetailsForProject(projectId)
				: { details: null as unknown, party0Email: null as string | null }
			const guests = annotateGuestsWithReviewSigningStatus(
				guestSigners.map(signer => ({
					email: signer.email,
					firstName: signer.firstName,
					lastName: signer.lastName,
					role: signer.role,
					signedAt: signer.signedAt,
				})),
				{
					parties: reviewPartiesFromDetails(review.details),
					party0Email: review.party0Email,
					signingMode: "pre_signed",
				}
			)
			const [projectRow] = projectId
				? await db
						.select({ signersConfirmedAt: quicksignProjects.signersConfirmedAt })
						.from(quicksignProjects)
						.where(eq(quicksignProjects.id, projectId))
						.limit(1)
				: []
			const payload = buildQuicksignDoconchainPlotPayload({
				guests,
				enp: {
					email: enp.email,
					firstName: enp.firstName,
					lastName: enp.lastName,
				},
				preSignedDocument: true,
				reviewDetails: review.details,
				signersConfirmed: Boolean(projectRow?.signersConfirmedAt),
			})
			const roster = [...payload.signers, ...payload.viewers]
			for (const participant of roster) {
				const emailNorm = participant.email.trim().toLowerCase()
				await this.dc.ensureGuestParticipantRole({
					token,
					projectUuid,
					email: participant.email,
					firstName: participant.firstName,
					lastName: participant.lastName,
					sequence: participant.sequence,
					signerType: "GUEST",
					signerRole: participant.signerRole,
					existing: existingByEmail.get(emailNorm) ?? null,
					allowMock: false,
				})
			}
			return
		}

		if (!guestSigners.length) {
			throw new Error("At least one principal or witness is required before plotting")
		}

		const token = await this.dc.getAccessToken(enp.email, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		// `creator_as_viewer=false` normally enrolls the ENP during project creation.
		// Older/staging projects can nevertheless be missing that recipient. Reconcile
		// it before adding guests so the plotter and the completion check see the same
		// complete roster. The lookup makes this idempotent and avoids a duplicate ME.
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid,
			bypassCache: true,
		})
		const enpEmailNorm = enp.email.trim().toLowerCase()
		if (!(details?.signers ?? []).some(s => s.email.trim().toLowerCase() === enpEmailNorm)) {
			await this.dc.addSigner({
				token,
				projectUuid,
				email: enp.email,
				firstName: enp.firstName,
				lastName: enp.lastName,
				sequence: 1,
				signerType: "ME",
				allowMock: false,
			})
			this.log.warn(
				`DC restored missing ENP recipient before quicksign plot project=…${projectUuid.slice(-8)} email=${enp.email}`
			)
		}
		/** Same signing group for all parties; IEN invite order is enforced in-app (principal → witness → ENP). */
		const signingGroup = 1

		for (const signer of guestSigners) {
			await this.dc.addSigner({
				token,
				projectUuid,
				email: signer.email,
				firstName: signer.firstName,
				lastName: signer.lastName,
				sequence: signingGroup,
				signerType: "GUEST",
				allowMock: false,
			})
			this.log.debug(
				`DC addSigner quicksign plot project=…${projectUuid.slice(-8)} group=${signingGroup} email=${signer.email} type=GUEST role=${signer.role}`
			)
		}
	}

	/**
	 * T-012 (Ken): whether this project gets the IEN single-plot behaviour (isQsignIenSinglePlot).
	 * `appointmentId` names the appointment the caller is linking it to; otherwise the session
	 * mode comes from the project's own appointment or review request (server data only).
	 */
	private async isIenSinglePlot(
		row: { id: string; signingProvider: string | null; signingMode: string },
		appointmentId?: string | null
	): Promise<boolean> {
		const project = {
			signingProvider: row.signingProvider,
			preSigned: row.signingMode === "pre_signed",
		}
		if (!isQsignIenSinglePlot(project, { sessionMode: "in_person" })) return false
		if (appointmentId) {
			const [apt] = await db
				.select({ sessionMode: appointments.sessionMode })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			return isQsignIenSinglePlot(project, apt)
		}
		return isQsignIenSinglePlot(project, {
			sessionMode: await loadQsignProjectSessionMode(db, row.id),
		})
	}

	/**
	 * QSign IEN party fields are plotted in project scope and consumed in meeting scope. This
	 * includes pre-signed IEN documents, where an unsigned invited party still needs a plot.
	 */
	private async isQsignIenFieldPlot(
		row: { id: string; signingProvider: string | null },
		appointmentId?: string | null
	): Promise<boolean> {
		if (row.signingProvider !== "qsign") return false
		if (appointmentId) {
			const [apt] = await db
				.select({ sessionMode: appointments.sessionMode })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			return apt?.sessionMode === "in_person"
		}
		return (await loadQsignProjectSessionMode(db, row.id)) === "in_person"
	}

	/**
	 * T-012 (Q3): Complete plotting needs a signature field for every non-notary signer who still
	 * signs. ENP body signature is optional. Parties already signed on upload are excluded.
	 */
	private async assertQsignPlotComplete(projectId: string): Promise<void> {
		const [project] = await db
			.select({
				signingMode: quicksignProjects.signingMode,
				signingProvider: quicksignProjects.signingProvider,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		// A QSign IEN plot omits parties who signed the uploaded PDF. Repair legacy or stale
		// signer rows from the review file's authoritative party list before checking fields.
		if (
			project?.signingProvider === "qsign" &&
			project.signingMode === "pre_signed" &&
			project.appointmentId
		) {
			await markQsignPreSignedPartiesSigned({
				projectId,
				appointmentId: project.appointmentId,
				documentFileId: project.documentFileObjectId,
			})
		}
		const [signers, fields] = await Promise.all([
			this.loadSigners(projectId),
			db
				.select({
					type: signingDocumentFields.type,
					signerUserId: signingDocumentFields.signerUserId,
					quicksignSignerId: signingDocumentFields.quicksignSignerId,
					role: signingDocumentFields.role,
				})
				.from(signingDocumentFields)
				.where(eq(signingDocumentFields.quicksignProjectId, projectId)),
		])
		if (!qsignPlotFieldsComplete(projectId, signers, fields)) {
			throwQuicksign("INVALID_STATE", PLOTTING_INCOMPLETE_MESSAGE)
		}
	}

	/**
	 * A QSign IEN project linked to its appointment must still have a complete plot after signer
	 * sync (only a real roster change clears it), and its fields are copied to meeting scope where
	 * everyone signs. Re-checked right before links go out.
	 */
	private async assertQsignPlotKeptAndMaterialized(
		projectId: string,
		appointmentId: string,
		documentFileObjectId: string,
		enpUserId: string
	): Promise<void> {
		const [current] = await db
			.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!current?.plotCompletedAt) {
			throwQuicksign(
				"INVALID_STATE",
				"Signers changed after plotting. Plot signature fields for each signer again before sending signing links."
			)
		}
		await this.assertQsignPlotComplete(projectId)
		await materializeQsignFieldsToMeetingScope({
			projectId,
			appointmentId,
			documentFileObjectId,
			enpUserId,
		})
	}

	async markPlotComplete(ctx: QlegalSessionContext | null, id: string) {
		ctx = await this.assertEnp(ctx)
		await this.assertCommissionForNotarialActs(ctx)
		const row = await this.loadProjectForEnp(id, ctx.userId)
		const isPreSigned = row.signingMode === "pre_signed"
		if (row.signingProvider === "qsign") {
			if (row.plotCompletedAt) {
				if ((await this.isQsignIenFieldPlot(row)) && row.appointmentId) {
					await materializeQsignFieldsToMeetingScope({
						projectId: row.id,
						appointmentId: row.appointmentId,
						documentFileObjectId: row.documentFileObjectId,
						enpUserId: row.enpUserId,
					})
				}
				return { ok: true as const, plotCompletedAt: row.plotCompletedAt.toISOString() }
			}
			const signers = await this.loadSigners(row.id)
			if (!signers.length && !isPreSigned) {
				throwQuicksign("INVALID_STATE", "Add signers before confirming plotting")
			}
			// QSign party fields (IEN/REN/hybrid) must be complete for every non-notary signer who
			// still signs, including unsigned parties on pre-signed documents. ENP body signature is
			// optional. Meeting-scope materialize stays IEN-only.
			await this.assertQsignPlotComplete(row.id)
			const ienFieldPlot = await this.isQsignIenFieldPlot(row)
			const now = new Date()
			// T-012: a re-plot after Prepare (signers changed) refreshes the meeting-scope copy in
			// the same transaction, so the plot is never marked complete over a stale or failed copy.
			const appointmentId = row.appointmentId
			await db.transaction(async tx => {
				if (ienFieldPlot && appointmentId) {
					await materializeQsignFieldsToMeetingScope(
						{
							projectId: row.id,
							appointmentId,
							documentFileObjectId: row.documentFileObjectId,
							enpUserId: row.enpUserId,
						},
						tx
					)
				}
				await tx
					.update(quicksignProjects)
					.set({ plotCompletedAt: now, status: "pending_signatures", updatedAt: now })
					.where(eq(quicksignProjects.id, row.id))
			})
			return { ok: true as const, plotCompletedAt: now.toISOString() }
		}
		if (row.appointmentId && !isPreSigned) {
			throwQuicksign(
				"INVALID_STATE",
				"Plot confirmation is only available before signing links are sent"
			)
		}
		if (!row.doconchainProjectUuid?.trim()) {
			throwQuicksign("INVALID_STATE", "E-sign project is not ready yet")
		}
		if (!row.documentPassword?.trim()) {
			throwQuicksign(
				"INVALID_STATE",
				"Document open-password is missing for this DocOnChain project. Recreate the e-sign project before confirming plot so the sealed PDF is password-protected."
			)
		}
		if (row.plotCompletedAt) {
			return { ok: true as const, plotCompletedAt: row.plotCompletedAt.toISOString() }
		}
		const signers = await this.loadSigners(row.id)
		if (!signers.length && !isPreSigned) {
			throwQuicksign("INVALID_STATE", "Add signers before confirming plotting")
		}

		const projectUuid = row.doconchainProjectUuid.trim()

		if (usesDocusignForLiveSigning(row.signingMode)) {
			try {
				const enp = await this.loadEnpRow(ctx.userId)
				if (!enp?.email) {
					throw new Error("ENP profile email is required")
				}
				const envelopeStatus = await this.docusign.getEnvelopeStatus(projectUuid)
				const alreadySent =
					envelopeStatus.status === "sent" ||
					envelopeStatus.status === "delivered" ||
					envelopeStatus.status === "completed" ||
					envelopeStatus.status === "signed"
				if (!alreadySent) {
					const envelopeSigners = await this.buildDocusignSignersFromQuicksign(row, signers, {
						enpUserId: ctx.userId,
						enpEmail: enp.email,
						enpName: [enp.firstName, enp.lastName].filter(Boolean).join(" ").trim() || enp.email,
					})
					await this.docusign.updateDraftSigners({
						envelopeId: projectUuid,
						signers: envelopeSigners,
					})
					await this.docusign.sendEnvelope(projectUuid)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throwQuicksign(
					"DC_SIGNER_FAILED",
					`Could not finalize DocuSign envelope after plotting: ${msg.slice(0, 240)}`
				)
			}
			const now = new Date()
			await db
				.update(quicksignProjects)
				.set({
					plotCompletedAt: now,
					status: "pending_signatures",
					updatedAt: now,
				})
				.where(eq(quicksignProjects.id, row.id))
			return { ok: true as const, plotCompletedAt: now.toISOString() }
		}

		const enp = await this.loadEnpRow(ctx.userId)
		if (!enp?.email?.trim()) {
			throwQuicksign("INVALID_STATE", "ENP profile email is required for DocOnChain signing")
		}

		// Already sent from Blockchain "Send" — do not remove/re-add signers on a live
		// envelope (slow / flaky, especially pre-signed ENP-only). Just stamp plot complete.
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
				const now = new Date()
				await db
					.update(quicksignProjects)
					.set({
						plotCompletedAt: now,
						status: "pending_signatures",
						updatedAt: now,
					})
					.where(eq(quicksignProjects.id, row.id))
				return { ok: true as const, plotCompletedAt: now.toISOString() }
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`markPlotComplete sent-check failed project=${row.id}: ${msg.slice(0, 200)}`)
		}

		try {
			await this.syncQuicksignPlotSigners(ctx.userId, projectUuid, signers, {
				preSignedEnpOnly: isPreSigned,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign(
				"DC_SIGNER_FAILED",
				`Could not register signers in DocOnChain: ${msg.slice(0, 240)}`
			)
		}

		try {
			await assertDoconchainProjectReadyForSigning(this.dc, {
				ownerEmail: enp.email,
				projectUuid,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throwQuicksign("INVALID_STATE", msg.slice(0, 280))
		}

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({
				plotCompletedAt: now,
				status: "pending_signatures",
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.id))

		return { ok: true as const, plotCompletedAt: now.toISOString() }
	}

	private formatNotarizationLabel(
		type:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| "inspection_request"
			| "reproduction_request"
	): string {
		return type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
	}

	private async resolveClientUserIdForSigner(
		signerEmail: string,
		explicitClientUserId?: string
	): Promise<string> {
		if (explicitClientUserId?.trim()) {
			const [profile] = await db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, explicitClientUserId.trim()))
				.limit(1)
			if (!profile) {
				throw new ORPCError("BAD_REQUEST", {
					message: "clientUserId must be a registered client profile",
				})
			}
			return profile.userId
		}

		const normalized = signerEmail.trim().toLowerCase()
		const [client] = await db
			.select({ userId: users.id })
			.from(users)
			.innerJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(sql`lower(${users.email}) = ${normalized}`)
			.limit(1)

		if (!client) {
			throwQuicksign(
				"SIGNER_NOT_REGISTERED",
				`No registered client account found for ${signerEmail}. The signer must create an account with this email before you can schedule the session.`
			)
		}
		return client.userId
	}

	/** Returns a platform user id when the witness already has a client or ENP account. */
	private async resolveOptionalPlatformUserIdForWitnessEmail(
		email: string
	): Promise<string | null> {
		const normalized = email.trim().toLowerCase()
		const [client] = await db
			.select({ userId: users.id })
			.from(users)
			.innerJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(sql`lower(${users.email}) = ${normalized}`)
			.limit(1)
		if (client) return client.userId

		const [enp] = await db
			.select({ userId: users.id })
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(sql`lower(${users.email}) = ${normalized}`)
			.limit(1)
		if (enp) return enp.userId

		return null
	}

	private async loadDocumentSessionSignerRolesForProject(
		projectId: string
	): Promise<SessionSignerRole[] | null> {
		const quote = await this.resolveSessionSignerQuoteForProject(projectId)
		return quote?.sessionSignerRoles ?? null
	}

	/** Quote signer cap + roles for an IEN document linked from document review. */
	async resolveSessionSignerQuoteForProject(projectId: string): Promise<{
		expectedSessionSignerCount: number
		sessionSignerRoles: SessionSignerRole[]
		sessionSignerSlots: SessionSignerSlot[]
		feePhp: number | null
		edstCount: number
		edstAmountCentavos: number | null
		edstAtcCode: string | null
		edstTransactionNo: string | null
		edstPaidAt: Date | null
		edstEntryNumber: string | null
		edstStamps: { amountCentavos: number; atcCode: string }[] | null
	} | null> {
		await ensureReviewFileQuicksignLink(projectId)

		const [row] = await db
			.select({
				fileRoles: documentReviewRequestFiles.sessionSignerRoles,
				fileSlots: documentReviewRequestFiles.sessionSignerSlots,
				fileCount: documentReviewRequestFiles.expectedSessionSignerCount,
				feePhp: documentReviewRequestFiles.feePhp,
				edstCount: documentReviewRequestFiles.edstCount,
				edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
				edstAtcCode: documentReviewRequestFiles.edstAtcCode,
				edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
				edstPaidAt: documentReviewRequestFiles.edstPaidAt,
				edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
				edstStamps: documentReviewRequestFiles.edstStamps,
				reviewRoles: documentReviewRequests.sessionSignerRoles,
				reviewSlots: documentReviewRequests.sessionSignerSlots,
				reviewCount: documentReviewRequests.expectedSessionSignerCount,
				quoteScheduledAt: documentReviewRequests.quoteScheduledAt,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
			.limit(1)
		if (!row) return null

		const count = row.fileCount ?? row.reviewCount ?? 2
		const sessionSignerRoles = normalizeSessionSignerRoles(
			(row.fileRoles ?? row.reviewRoles) as SessionSignerRole[] | undefined,
			count
		)
		const fallbackScheduledAt = (row.quoteScheduledAt ?? new Date()).toISOString()
		const rawSlots = (row.fileSlots?.length ? row.fileSlots : row.reviewSlots) ?? []
		const sessionSignerSlots =
			rawSlots.length > 0
				? rawSlots
				: sessionSignerRoles.map(role => ({ role, scheduledAt: fallbackScheduledAt }))
		return {
			sessionSignerRoles,
			sessionSignerSlots,
			expectedSessionSignerCount: Math.max(2, sessionSignerRoles.length, count),
			feePhp: typeof row.feePhp === "number" ? Math.floor(row.feePhp) : null,
			edstCount: normalizeEdstCount(row.edstCount),
			edstAmountCentavos: row.edstAmountCentavos ?? null,
			edstAtcCode: row.edstAtcCode?.trim() || null,
			edstTransactionNo: row.edstTransactionNo?.trim() || null,
			edstPaidAt: row.edstPaidAt ?? null,
			edstEntryNumber: row.edstEntryNumber?.trim() || null,
			edstStamps: row.edstStamps ?? null,
		}
	}

	private async resolveReviewClientContextForProject(projectId: string): Promise<{
		email: string
		firstName: string
		lastName: string
		clientUserId: string
	} | null> {
		await ensureReviewFileQuicksignLink(projectId)

		const [review] = await db
			.select({ clientUserId: documentReviewRequests.clientUserId })
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
			.limit(1)
		if (!review) return null

		const [client] = await db
			.select({
				email: users.email,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
				userName: users.name,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(eq(users.id, review.clientUserId))
			.limit(1)
		if (!client?.email?.trim()) return null

		let firstName = client.firstName?.trim() ?? ""
		let lastName = client.lastName?.trim() ?? ""
		if (!firstName && !lastName && client.userName) {
			const parts = client.userName.trim().split(/\s+/).filter(Boolean)
			firstName = parts[0] ?? "Client"
			lastName = parts.slice(1).join(" ") || "."
		}

		return {
			email: client.email.trim(),
			firstName: firstName || "Client",
			lastName: lastName || ".",
			clientUserId: review.clientUserId,
		}
	}

	private buildPreSignedPrincipalSignerStatus(client: {
		email: string
		firstName: string
		lastName: string
	}) {
		const name = `${client.firstName} ${client.lastName}`.trim() || client.email
		return {
			email: client.email,
			name,
			hasSigned: true,
			signedAt: new Date().toISOString(),
		}
	}

	private async resolveFinalizeClientUserId(
		row: ProjectRow,
		signers: SignerRow[],
		explicitClientUserId?: string
	): Promise<string> {
		if (row.signingMode === "pre_signed") {
			const reviewClient = await this.resolveReviewClientContextForProject(row.id)
			if (!reviewClient) {
				throwQuicksign(
					"INVALID_STATE",
					"Could not resolve the principal client for this pre-signed document"
				)
			}
			return reviewClient.clientUserId
		}

		const primarySigner = this.getPrincipalSigner(signers)
		if (!primarySigner) {
			throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
		}
		return this.resolveClientUserIdForSigner(primarySigner.email, explicitClientUserId)
	}

	private meetingDocumentRegistryMarker(fileObjectId: string): string {
		return `qlegal-file:${fileObjectId}`
	}

	private async hasRegistryActForMeetingDocument(
		enpUserId: string,
		fileObjectId: string,
		appointmentId?: string | null
	): Promise<boolean> {
		return Boolean(
			await this.getRegistryActIdForMeetingDocument(enpUserId, fileObjectId, appointmentId)
		)
	}

	private async getRegistryActIdForMeetingDocument(
		enpUserId: string,
		fileObjectId: string,
		appointmentId?: string | null
	): Promise<string | null> {
		const marker = this.meetingDocumentRegistryMarker(fileObjectId)
		const conditions = [
			eq(registryActs.enpUserId, enpUserId),
			like(registryActs.description, `%${marker}%`),
		]
		if (appointmentId) {
			conditions.push(eq(registryActs.appointmentId, appointmentId))
		}
		const [row] = await db
			.select({ id: registryActs.id })
			.from(registryActs)
			.where(and(...conditions))
			.limit(1)
		return row?.id ?? null
	}

	private dcPollSyncKey(appointmentId: string, documentFileId: string): string {
		return `${appointmentId}:${documentFileId}`
	}

	private isDcPollSyncThrottled(appointmentId: string, documentFileId: string): boolean {
		const last = this.lastDcPollSyncAt.get(this.dcPollSyncKey(appointmentId, documentFileId)) ?? 0
		return Date.now() - last < QUICKSIGN_DC_POLL_SYNC_THROTTLE_MS
	}

	private markDcPollSyncRan(appointmentId: string, documentFileId: string): void {
		this.lastDcPollSyncAt.set(this.dcPollSyncKey(appointmentId, documentFileId), Date.now())
	}

	private isStandaloneDcSignerSyncThrottled(projectId: string): boolean {
		const last = this.lastStandaloneDcSignerSyncAt.get(projectId) ?? 0
		return Date.now() - last < QUICKSIGN_DC_POLL_SYNC_THROTTLE_MS
	}

	private markStandaloneDcSignerSyncRan(projectId: string): void {
		this.lastStandaloneDcSignerSyncAt.set(projectId, Date.now())
	}

	private async meetingSignaturePollSnapshot(
		appointmentId: string,
		documentFileId: string,
		enpUserId: string,
		opts?: { preSignedEnpOnly?: boolean }
	): Promise<{ allSigned: boolean; dcCompleted: boolean; meetingSignersSigned: boolean }> {
		const refreshed = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)
		const meetingSignersSigned = refreshed.length > 0 && refreshed.every(r => r.status === "signed")
		const qsRow = await this.loadQuicksignRowForMeetingSignatureSync(
			enpUserId,
			appointmentId,
			documentFileId
		)
		const dcCompleted = qsRow?.status === "completed"
		const enpRow = await this.loadEnpRow(enpUserId)
		const partiesComplete = enpRow?.email
			? await this.meetingSigners.areIenLiveNonNotaryPartiesComplete(
					appointmentId,
					documentFileId,
					enpUserId,
					enpRow.email
				)
			: false
		const allSigned = opts?.preSignedEnpOnly
			? meetingSignersSigned
			: meetingSignersSigned && partiesComplete
		return { allSigned, dcCompleted, meetingSignersSigned }
	}

	private async syncMeetingSignaturesFromDoconchain(
		appointmentId: string,
		documentFileId: string,
		projectUuid: string,
		enpEmail: string,
		enpUserId: string,
		opts?: { preSignedEnpOnly?: boolean; freshSync?: boolean }
	): Promise<{ allSigned: boolean; dcCompleted: boolean; meetingSignersSigned: boolean }> {
		const preSignedOpts = { preSignedEnpOnly: opts?.preSignedEnpOnly }
		if (!opts?.freshSync && this.isDcPollSyncThrottled(appointmentId, documentFileId)) {
			return this.meetingSignaturePollSnapshot(
				appointmentId,
				documentFileId,
				enpUserId,
				preSignedOpts
			)
		}

		const qsRowEarly = await this.loadQuicksignRowForMeetingSignatureSync(
			enpUserId,
			appointmentId,
			documentFileId
		)
		if (usesDocusignForLiveSigning(qsRowEarly?.signingMode)) {
			return this.syncMeetingSignaturesFromDocusign(
				appointmentId,
				documentFileId,
				projectUuid,
				opts
			)
		}

		const token = await this.dc.getAccessToken(enpEmail, {
			allowOrgFallback: false,
			preferGenerated: true,
		})
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid,
			bypassCache: opts?.freshSync === true,
		})
		if (!details) return { allSigned: false, dcCompleted: false, meetingSignersSigned: false }

		this.markDcPollSyncRan(appointmentId, documentFileId)

		if (isDoconchainEnvelopeDeclined(details)) {
			await this.meetingSigners.revertMeetingSignaturesAfterDoconchainDecline({
				appointmentId,
				documentFileId,
				qsId: qsRowEarly?.id ?? null,
				plotCompletedAt: qsRowEarly?.plotCompletedAt ?? null,
			})
			return { allSigned: false, dcCompleted: false, meetingSignersSigned: false }
		}

		const [apt] = await db
			.select({ confirmedAt: appointments.confirmedAt, createdAt: appointments.createdAt })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		const qsRow = qsRowEarly
		const isPreSignedEnpDc = qsRow ? presignedHasDoconchainProject(qsRow) : false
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
		let signaturesUpdated = false
		const partiesComplete = await this.meetingSigners.areIenLiveNonNotaryPartiesComplete(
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

				signaturesUpdated = true
				await db
					.update(meetingSignatureRequests)
					.set({ status: "signed", signedAt: acceptedSignedAt, updatedAt: now })
					.where(eq(meetingSignatureRequests.id, row.id))
				continue
			}

			if (row.signerRole === "notary" && !opts?.preSignedEnpOnly && !partiesComplete) {
				continue
			}

			if (!dcSigner || !isDoconchainSignerFinished(dcSigner)) continue

			signaturesUpdated = true
			await db
				.update(meetingSignatureRequests)
				.set({ status: "signed", signedAt: dcSigner.signedAt ?? now, updatedAt: now })
				.where(eq(meetingSignatureRequests.id, row.id))
		}

		if (signaturesUpdated) {
			const qs =
				qsRow ??
				(await this.loadQuicksignRowForMeetingSignatureSync(
					enpUserId,
					appointmentId,
					documentFileId
				))
			if (qs?.id) {
				try {
					await this.sendSequentialIenInvitesIfDue(qs.id)
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`Sequential IEN signing invites after DC sync: ${msg.slice(0, 200)}`)
				}
			}
		}

		const refreshed = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)

		const meetingSignersSigned = refreshed.length > 0 && refreshed.every(r => r.status === "signed")
		const dcCompleted = isDoconchainProjectCompleted(details) || qsRow?.status === "completed"
		const allSigned = opts?.preSignedEnpOnly
			? meetingSignersSigned
			: meetingSignersSigned && partiesComplete
		return { allSigned, dcCompleted, meetingSignersSigned }
	}

	private async syncMeetingSignaturesFromDocusign(
		appointmentId: string,
		documentFileId: string,
		envelopeId: string,
		opts?: { preSignedEnpOnly?: boolean }
	): Promise<{ allSigned: boolean; dcCompleted: boolean; meetingSignersSigned: boolean }> {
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
		let signaturesUpdated = false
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
			signaturesUpdated = true
			await db
				.update(meetingSignatureRequests)
				.set({
					status: "signed",
					signedAt: Number.isNaN(signedAt.getTime()) ? now : signedAt,
					updatedAt: now,
				})
				.where(eq(meetingSignatureRequests.id, row.id))
		}

		if (signaturesUpdated) {
			const [qs] = await db
				.select({ id: quicksignProjects.id })
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, appointmentId),
						eq(quicksignProjects.documentFileObjectId, documentFileId)
					)
				)
				.limit(1)
			if (qs?.id) {
				try {
					await this.sendSequentialIenInvitesIfDue(qs.id)
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`Sequential IEN signing invites after DocuSign sync: ${msg.slice(0, 200)}`)
				}
			}
		}

		const refreshed = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)

		const meetingSignersSigned = refreshed.length > 0 && refreshed.every(r => r.status === "signed")
		const dcCompleted = status.status === "completed" || status.status === "signed"
		const allSigned = opts?.preSignedEnpOnly
			? meetingSignersSigned
			: meetingSignersSigned || dcCompleted
		return { allSigned, dcCompleted, meetingSignersSigned }
	}

	/**
	 * IEN in-person QuickSign: tries to end the linked appointment for the notarial book
	 * (live on ENP seal; pre-signed after principal/witness ENB signatures).
	 */
	private async tryCompleteInPersonQuicksignDocument(
		row: ProjectRow,
		appointmentId: string,
		meetingSignersSigned: boolean
	): Promise<boolean> {
		if (!meetingSignersSigned) return false

		const [apt] = await db
			.select({
				kind: appointments.kind,
				sessionMode: appointments.sessionMode,
				enbSigningStatus: appointments.enbSigningStatus,
				status: appointments.status,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		if (!apt || !appointmentSupportsIenSigning(apt)) return false

		// Completing document viewing/signing only makes the session ready. The live
		// room must remain open until the ENP explicitly ends it.
		const ended = apt.status === "ended"
		if (apt.status === "in_session") return false
		if (!ended && apt.enbSigningStatus !== "completed") return false

		if (row.status !== "completed") {
			const now = new Date()
			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, row.id))
		}

		return true
	}

	private async loadQuicksignRowForMeetingSignatureSync(
		enpUserId: string,
		appointmentId: string,
		documentFileId: string
	) {
		const [byAppointmentDoc] = await db
			.select({
				id: quicksignProjects.id,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				plotCompletedAt: quicksignProjects.plotCompletedAt,
				status: quicksignProjects.status,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentFileId)
				)
			)
			.limit(1)
		if (byAppointmentDoc) return byAppointmentDoc

		const [byEnpFile] = await db
			.select({
				id: quicksignProjects.id,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				plotCompletedAt: quicksignProjects.plotCompletedAt,
				status: quicksignProjects.status,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentFileId)
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		return byEnpFile
	}

	/**
	 * Atomically claim an invite-sent flag so concurrent sync/poll paths cannot double-send.
	 * Returns the claim timestamp, or null when another caller already claimed (or previously sent).
	 */
	private async claimInviteSentFlag(
		projectId: string,
		flag: "principalSigningInviteSentAt" | "witnessSigningInvitesSentAt" | "enpSigningInviteSentAt"
	): Promise<Date | null> {
		const now = new Date()
		const claimed = await (() => {
			if (flag === "principalSigningInviteSentAt") {
				return db
					.update(quicksignProjects)
					.set({ principalSigningInviteSentAt: now, updatedAt: now })
					.where(
						and(
							eq(quicksignProjects.id, projectId),
							isNull(quicksignProjects.principalSigningInviteSentAt)
						)
					)
					.returning({ id: quicksignProjects.id })
			}
			if (flag === "witnessSigningInvitesSentAt") {
				return db
					.update(quicksignProjects)
					.set({ witnessSigningInvitesSentAt: now, updatedAt: now })
					.where(
						and(
							eq(quicksignProjects.id, projectId),
							isNull(quicksignProjects.witnessSigningInvitesSentAt)
						)
					)
					.returning({ id: quicksignProjects.id })
			}
			return db
				.update(quicksignProjects)
				.set({ enpSigningInviteSentAt: now, updatedAt: now })
				.where(
					and(eq(quicksignProjects.id, projectId), isNull(quicksignProjects.enpSigningInviteSentAt))
				)
				.returning({ id: quicksignProjects.id })
		})()
		return claimed.length > 0 ? now : null
	}

	/**
	 * IEN live QuickSign: send any missing witness invites (idempotent), then email the ENP
	 * after non-notary parties finish. Principal + witness invites are normally sent together
	 * on finalize; schedule windows only lock signing, not invite delivery.
	 */
	async sendSequentialIenInvitesIfDue(projectId: string): Promise<void> {
		const [row] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!row) return
		const enp = await this.loadEnpRow(row.enpUserId)
		if (!enp?.email) return
		const enpEmail = enp.email.trim()
		const projectUuid = row.doconchainProjectUuid?.trim()
		if (projectUuid) {
			await this.syncSignatoriesFromDoconchain(projectId, projectUuid, enpEmail)
		}
		const [freshRow] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		await this.maybeSendSequentialIenSigningInvites(freshRow ?? row, enpEmail)
	}

	private async maybeSendSequentialIenSigningInvites(
		row: ProjectRow,
		enpEmail: string
	): Promise<void> {
		const appointmentId = row.appointmentId
		if (!appointmentId) return

		const effectiveSigningMode =
			(await resolveEffectiveQuicksignSigningMode(row.id)) ?? row.signingMode
		if (effectiveSigningMode === "pre_signed") {
			const [apt] = await db
				.select({
					sessionMode: appointments.sessionMode,
					kind: appointments.kind,
					notarizationType: appointments.notarizationType,
				})
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (
				!(await this.isIenSequentialInviteAppointment(apt, appointmentId, row.documentFileObjectId))
			) {
				return
			}

			const reqRows = await db
				.select({
					status: meetingSignatureRequests.status,
					signerRole: meetingSignatureRequests.signerRole,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
					)
				)

			const notary = reqRows.find(r => r.signerRole === "notary")
			// QSign pre-signed: the ENP's turn starts once every party kept on the document has
			// attested (the hand-off stamps them signed). DocOnChain keeps its own rule.
			if (
				row.signingProvider === "qsign" &&
				(await this.ienAttestation.listForProject(row.id)).partyAttestationsComplete === false
			) {
				return
			}
			if (notary?.status !== "signed" && !row.enpSigningInviteSentAt) {
				const claimedAt = await this.claimInviteSentFlag(row.id, "enpSigningInviteSentAt")
				if (!claimedAt) return
				row.enpSigningInviteSentAt = claimedAt
				const enpRow = await this.loadEnpRow(row.enpUserId)
				const enpName = enpRow ? formatEnpName(enpRow) : "ENP"
				const notarizationTypeLabel = this.formatNotarizationLabel(apt!.notarizationType)
				const appBase = publicAppUrl()
				const lobbyUrl = `${appBase}/appointments/${appointmentId}/lobby`
				// QSign in person: the ENP seals from the /ien-session modal, not the old page.
				const signDocumentUrl = resolveEnpSignDocumentUrl({
					appBaseUrl: appBase,
					appointmentId,
					documentFileId: row.documentFileObjectId,
					signingProvider: row.signingProvider,
					sessionMode: apt?.sessionMode,
					legacyUrl: () =>
						this.ienAttestation.buildIenSignPageUrl(appointmentId, row.documentFileObjectId, "enp"),
				})
				const recipientName = enpRow ? formatEnpName(enpRow) : enpEmail
				const invite = buildIenSigningTurnInviteEmail({
					recipientName,
					enpName,
					documentTitle: row.title,
					notarizationTypeLabel,
					role: "enp",
					joinSessionUrl: lobbyUrl,
					signDocumentUrl,
				})
				await this.email.sendQuicksignSessionInvite(enpEmail, invite)
			}
			return
		}

		const [apt] = await db
			.select({
				sessionMode: appointments.sessionMode,
				kind: appointments.kind,
				notarizationType: appointments.notarizationType,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			!(await this.isIenSequentialInviteAppointment(apt, appointmentId, row.documentFileObjectId))
		) {
			return
		}

		const reqRows = await db
			.select({
				status: meetingSignatureRequests.status,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
				)
			)

		const localSigners = await this.loadSigners(row.id)
		const notary = reqRows.find(r => r.signerRole === "notary")
		const enpRow = await this.loadEnpRow(row.enpUserId)
		const enpEmailForGate = enpRow?.email?.trim() ?? enpEmail.trim()
		const nonNotaryComplete = enpEmailForGate
			? await this.meetingSigners.areIenLiveNonNotaryPartiesComplete(
					appointmentId,
					row.documentFileObjectId,
					row.enpUserId,
					enpEmailForGate
				)
			: reqRows.filter(r => r.signerRole !== "notary").every(r => r.status === "signed")

		const enpName = enpRow ? formatEnpName(enpRow) : "ENP"
		const notarizationTypeLabel = this.formatNotarizationLabel(apt!.notarizationType)
		const appBase = publicAppUrl()
		const lobbyUrl = `${appBase}/appointments/${appointmentId}/lobby`

		if (!row.witnessSigningInvitesSentAt) {
			const ordinal = await this.resolveAppointmentDocumentOrdinal({
				appointmentId,
				projectId: row.id,
			})
			await this.sendIenWitnessSigningInvites({
				enpUserId: row.enpUserId,
				projectId: row.id,
				appointmentId,
				documentFileObjectId: row.documentFileObjectId,
				documentTitle: row.title,
				notarizationTypeLabel,
				enpName,
				joinSessionUrl: lobbyUrl,
				projectSigners: localSigners,
				documentIndex: ordinal?.documentIndex,
				documentCount: ordinal?.documentCount,
				inPersonAppearanceOnly: apt!.sessionMode === "hybrid",
			})
		}

		if (nonNotaryComplete && notary?.status !== "signed" && !row.enpSigningInviteSentAt) {
			const claimedAt = await this.claimInviteSentFlag(row.id, "enpSigningInviteSentAt")
			if (!claimedAt) return
			row.enpSigningInviteSentAt = claimedAt
			// QSign in person: the ENP seals from the /ien-session modal, not the old page.
			const signDocumentUrl = resolveEnpSignDocumentUrl({
				appBaseUrl: appBase,
				appointmentId,
				documentFileId: row.documentFileObjectId,
				signingProvider: row.signingProvider,
				sessionMode: apt?.sessionMode,
				legacyUrl: () =>
					this.ienAttestation.buildIenSignPageUrl(appointmentId, row.documentFileObjectId, "enp"),
			})
			const recipientName = enpRow ? formatEnpName(enpRow) : enpEmail
			const invite = buildIenSigningTurnInviteEmail({
				recipientName,
				enpName,
				documentTitle: row.title,
				notarizationTypeLabel,
				role: "enp",
				joinSessionUrl: lobbyUrl,
				signDocumentUrl,
			})
			await this.email.sendQuicksignSessionInvite(enpEmail, invite)
		}
	}

	private async isIenSequentialInviteAppointment(
		apt:
			| {
					sessionMode: "remote" | "in_person" | "hybrid"
					kind: "standard" | "quicksign" | "commission_hearing"
					notarizationType: string
			  }
			| undefined,
		appointmentId: string,
		documentFileObjectId: string
	): Promise<boolean> {
		if (!apt || apt.kind !== "quicksign") return false
		if (apt.sessionMode === "in_person") return true
		if (apt.sessionMode !== "hybrid") return false
		return this.hasHybridInPersonSignatureRequest(appointmentId, documentFileObjectId)
	}

	private async hasHybridInPersonSignatureRequest(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<boolean> {
		const [row] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.appearanceMode, "in_person")
				)
			)
			.limit(1)
		return Boolean(row)
	}

	private async loadInPersonAppearanceSignerUserIds(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<Set<string>> {
		const rows = await db
			.select({ userId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.appearanceMode, "in_person")
				)
			)
		return new Set(rows.map(r => r.userId))
	}

	/**
	 * Finalize paths only: the fresh DocOnChain status sync is a nice-to-have refresh.
	 * A DocOnChain hiccup here (token 401, timeout) must not abort finalize, or the
	 * signing links for this document are never sent and the ENP has no way to recover.
	 */
	private async syncSigningProgressForFinalize(
		row: ProjectRow,
		enpEmail: string
	): Promise<{ signingComplete: boolean; registrySynced: boolean }> {
		try {
			return await this.syncSigningProgressForProject(row, enpEmail, { freshSync: true })
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`Finalize signing-progress sync failed project=${row.id}: ${msg.slice(0, 280)} — continuing so signing links still go out`
			)
			return { signingComplete: row.status === "completed", registrySynced: false }
		}
	}

	private async syncSigningProgressForProject(
		row: ProjectRow,
		enpEmail: string,
		opts?: { freshSync?: boolean; pollSync?: boolean }
	): Promise<{ signingComplete: boolean; registrySynced: boolean }> {
		const freshSync = opts?.freshSync === true
		const projectUuid = row.doconchainProjectUuid?.trim()
		const appointmentId = row.appointmentId
		const isPreSigned = row.signingMode === "pre_signed"
		const effectiveSigningMode =
			(await resolveEffectiveQuicksignSigningMode(row.id)) ?? row.signingMode
		if (row.signingProvider === "qsign") {
			return {
				signingComplete: isSealedQsignProject(row) || row.status === "completed",
				registrySynced: false,
			}
		}

		if (effectiveSigningMode === "pre_signed" && appointmentId) {
			if (!presignedRequiresEnpDoconchainSigning(row)) {
				const refreshed = await db
					.select({ status: meetingSignatureRequests.status })
					.from(meetingSignatureRequests)
					.where(
						and(
							eq(meetingSignatureRequests.appointmentId, appointmentId),
							eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
						)
					)
				// QSign projects returned above, so this is the DocOnChain / DocuSign pre-signed path.
				const signingComplete = refreshed.length > 0 && refreshed.every(r => r.status === "signed")
				let registrySynced = false
				if (signingComplete) {
					registrySynced = await this.hasRegistryActForMeetingDocument(
						row.enpUserId,
						row.documentFileObjectId,
						appointmentId
					)
					if (!registrySynced && !opts?.pollSync) {
						try {
							await this.registry.syncActsFromEndedMeeting({
								appointmentId,
								enpUserId: row.enpUserId,
								meetingEndedAt: new Date(),
								onlyFileObjectId: row.documentFileObjectId ?? undefined,
								allowDuringActiveSession: true,
								allowWhenMeetingSignaturesComplete: true,
							})
							registrySynced = await this.hasRegistryActForMeetingDocument(
								row.enpUserId,
								row.documentFileObjectId,
								appointmentId
							)
						} catch (e) {
							const msg = e instanceof Error ? e.message : String(e)
							this.log.warn(
								`QuickSign pre-signed registry populate for appointment ${appointmentId}: ${msg.slice(0, 280)}`
							)
						}
					}
					if (!opts?.pollSync) {
						void this.registry.ensureNotarizedDocumentUrlForDocument(
							row.enpUserId,
							row.documentFileObjectId,
							appointmentId
						)
					}
				}
				return { signingComplete, registrySynced }
			}
		}
		if (!projectUuid) {
			return { signingComplete: row.status === "completed", registrySynced: false }
		}

		// UI polls (QuickSign get, meeting refresh) must not call DocOnChain. The webhook
		// writes signer rows and, on project.completed, fetches the sealed PDF once.
		if (opts?.pollSync && !freshSync) {
			let signingComplete = row.status === "completed"
			let registrySynced = false
			if (appointmentId && row.documentFileObjectId) {
				const snap = await this.meetingSignaturePollSnapshot(
					appointmentId,
					row.documentFileObjectId,
					row.enpUserId,
					{ preSignedEnpOnly: isPreSigned || effectiveSigningMode === "pre_signed" }
				)
				signingComplete = signingComplete || snap.allSigned
				registrySynced = await this.hasRegistryActForMeetingDocument(
					row.enpUserId,
					row.documentFileObjectId,
					appointmentId
				)
			}
			return { signingComplete, registrySynced }
		}

		if (!appointmentId) {
			if (!usesDocusignForLiveSigning(row.signingMode)) {
				await this.syncSignatoriesFromDoconchain(row.id, projectUuid, enpEmail, {
					freshSync,
					pollSync: opts?.pollSync,
				})
			}
		}

		let allSigned = false
		let dcCompleted = false

		if (appointmentId) {
			const meeting = await this.syncMeetingSignaturesFromDoconchain(
				appointmentId,
				row.documentFileObjectId,
				projectUuid,
				enpEmail,
				row.enpUserId,
				{
					preSignedEnpOnly: isPreSigned || effectiveSigningMode === "pre_signed",
					freshSync,
				}
			)
			allSigned = meeting.allSigned
			dcCompleted = meeting.dcCompleted
			if (
				await this.tryCompleteInPersonQuicksignDocument(
					row,
					appointmentId,
					meeting.meetingSignersSigned
				)
			) {
				allSigned = true
			}
			try {
				const [freshRow] = await db
					.select()
					.from(quicksignProjects)
					.where(eq(quicksignProjects.id, row.id))
					.limit(1)
				if (freshRow) {
					await this.maybeSendSequentialIenSigningInvites(freshRow, enpEmail)
				}
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`QuickSign sequential IEN signing invites for project ${row.id}: ${msg.slice(0, 280)}`
				)
			}
		} else {
			try {
				if (usesDocusignForLiveSigning(row.signingMode)) {
					const status = await this.docusign.getEnvelopeStatus(projectUuid)
					dcCompleted = status.status === "completed" || status.status === "signed"
					const signers = await this.loadSigners(row.id)
					const byEmail = new Map(status.recipients.map(r => [r.email, r]))
					allSigned =
						signers.length > 0 &&
						signers.every(s => {
							const r = byEmail.get(s.email.trim().toLowerCase())
							return (
								r?.status === "completed" || r?.status === "signed" || Boolean(r?.signedDateTime)
							)
						})
				} else {
					const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
					const details = await this.dc.getProjectDetails({
						token,
						projectUuid,
						bypassCache: freshSync,
					})
					if (details && isDoconchainEnvelopeDeclined(details)) {
						dcCompleted = false
						allSigned = false
					} else {
						dcCompleted = Boolean(details && isDoconchainProjectCompleted(details))
						if (isPreSigned || effectiveSigningMode === "pre_signed") {
							const enpEmailNorm = enpEmail.trim().toLowerCase()
							const enpDcSigner = details?.signers.find(
								s => s.email.trim().toLowerCase() === enpEmailNorm
							)
							allSigned = Boolean(enpDcSigner && isDoconchainSignerFinished(enpDcSigner))
						} else {
							const signers = await this.loadSigners(row.id)
							allSigned = signers.length > 0 && signers.every(s => s.signedAt !== null)
						}
					}
				}
			} catch {
				/* e-sign vendor unavailable */
			}
		}

		const signingComplete =
			isPreSigned || effectiveSigningMode === "pre_signed" ? allSigned : allSigned

		if (signingComplete && row.status !== "completed") {
			const now = new Date()
			await db
				.update(quicksignProjects)
				.set({ status: "completed", completedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, row.id))
		}

		if (!appointmentId) {
			if (signingComplete && !opts?.pollSync) {
				if (!row.notarizedPdfEmailedAt) {
					this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(row.id)
				}
				this.notarizedArchive.scheduleArchiveToS3(row.id)
				void this.registry.ensureNotarizedDocumentUrlForDocument(
					row.enpUserId,
					row.documentFileObjectId,
					null
				)
			}
			return {
				signingComplete,
				registrySynced: false,
			}
		}

		let registrySynced = await this.hasRegistryActForMeetingDocument(
			row.enpUserId,
			row.documentFileObjectId,
			appointmentId
		)

		const shouldSyncRegistry = (dcCompleted || allSigned) && !registrySynced

		if (shouldSyncRegistry) {
			try {
				const { created } = await this.registry.syncActsFromEndedMeeting({
					appointmentId,
					enpUserId: row.enpUserId,
					meetingEndedAt: new Date(),
					onlyFileObjectId: row.documentFileObjectId ?? undefined,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: allSigned,
				})
				if (created > 0) {
					this.log.log(`QuickSign registry: ${created} act(s) for appointment ${appointmentId}`)
				}
				registrySynced = await this.hasRegistryActForMeetingDocument(
					row.enpUserId,
					row.documentFileObjectId,
					appointmentId
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`QuickSign registry populate for appointment ${appointmentId}: ${msg.slice(0, 280)}`
				)
			}
		}

		if (signingComplete && !opts?.pollSync) {
			if (!row.notarizedPdfEmailedAt) {
				this.notarizedPdfDelivery.scheduleDeliveryForQuicksignProject(row.id)
			}
			this.notarizedArchive.scheduleArchiveToS3(row.id)
			void this.registry.ensureNotarizedDocumentUrlForDocument(
				row.enpUserId,
				row.documentFileObjectId,
				appointmentId
			)
		}

		return {
			signingComplete,
			registrySynced,
		}
	}

	private async syncSignatoriesFromDoconchain(
		projectId: string,
		projectUuid: string,
		enpEmail: string,
		opts?: { freshSync?: boolean; pollSync?: boolean }
	): Promise<void> {
		if (opts?.pollSync && !opts?.freshSync) {
			return
		}

		try {
			const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
			const details = await this.dc.getProjectDetails({
				token,
				projectUuid,
				bypassCache: opts?.freshSync === true,
			})
			if (!details?.signers.length) return
			if (isDoconchainEnvelopeDeclined(details)) return

			this.markStandaloneDcSignerSyncRan(projectId)

			const localSigners = await this.loadSigners(projectId)
			const now = new Date()
			for (const local of localSigners) {
				const dcSigner = details.signers.find(
					s => s.email.trim().toLowerCase() === local.email.trim().toLowerCase()
				)
				if (!dcSigner || !isDoconchainSignerFinished(dcSigner) || !dcSigner.signedAt) continue
				if (local.signedAt && local.signedAt >= dcSigner.signedAt) continue
				await db
					.update(quicksignSigners)
					.set({ signedAt: dcSigner.signedAt, updatedAt: now })
					.where(eq(quicksignSigners.id, local.id))
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.debug(`QuickSign DC signer sync skipped: ${msg.slice(0, 160)}`)
		}
	}

	private async resolveSignDocumentUrl(
		projectUuid: string,
		signerEmail: string,
		projectOwnerEmail: string
	): Promise<string> {
		try {
			return await generateDoconchainSignLink(this.dc, {
				projectUuid,
				signerEmail,
				projectOwnerEmail,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`QuickSign sign link fallback for ${projectUuid.slice(0, 8)}…: ${msg.slice(0, 120)}`
			)
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/sign/${projectUuid}`
		}
	}

	private principalSignerStatusFromSigners(
		primarySigner: SignerRow,
		signers: SignerRow[]
	): { email: string; name: string; hasSigned: boolean; signedAt: string | null } {
		const refreshed = signers.find(s => s.id === primarySigner.id) ?? primarySigner
		return {
			email: refreshed.email,
			name: `${refreshed.firstName} ${refreshed.lastName}`.trim() || refreshed.email,
			hasSigned: refreshed.signedAt !== null,
			signedAt: refreshed.signedAt?.toISOString() ?? null,
		}
	}

	private getPrincipalSigners(signers: SignerRow[]): SignerRow[] {
		return signers
			.filter(s => s.role === "principal")
			.toSorted(
				(a, b) => a.sequenceOrder - b.sequenceOrder || a.createdAt.getTime() - b.createdAt.getTime()
			)
	}

	private getPrimaryPrincipalSigner(signers: SignerRow[]): SignerRow | undefined {
		return this.getPrincipalSigners(signers)[0] ?? this.getPrincipalSigner(signers)
	}

	private getPrincipalSigner(signers: SignerRow[]): SignerRow | undefined {
		const principal = signers.find(s => s.role === "principal")
		if (principal) return principal
		return signers.find(s => s.role !== "witness" && s.role !== "notary")
	}

	private getWitnessSigners(signers: SignerRow[]): SignerRow[] {
		return signers.filter(s => s.role === "witness")
	}

	/**
	 * Meeting signature requests are the live source of truth for session witnesses.
	 * QuickSign `quicksignSigners` can be empty even when a witness already appears on the meeting
	 * (e.g. assignment/plot path), which previously skipped email + Messages invites.
	 */
	private async loadWitnessInviteTargets(args: {
		projectSigners: SignerRow[]
		appointmentId: string
		documentFileObjectId: string
	}): Promise<
		Array<{
			email: string
			firstName: string
			lastName: string
			userId: string | null
		}>
	> {
		const meetingRows = await db
			.select({
				userId: meetingSignatureRequests.signerUserId,
				email: users.email,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
				userName: users.name,
			})
			.from(meetingSignatureRequests)
			.innerJoin(users, eq(users.id, meetingSignatureRequests.signerUserId))
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, args.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, args.documentFileObjectId),
					eq(meetingSignatureRequests.signerRole, "witness")
				)
			)

		const byEmail = new Map<
			string,
			{ email: string; firstName: string; lastName: string; userId: string | null }
		>()

		for (const row of meetingRows) {
			const email = row.email?.trim()
			if (!email) continue
			let firstName = row.firstName?.trim() ?? ""
			let lastName = row.lastName?.trim() ?? ""
			if (!firstName && !lastName && row.userName) {
				const parts = row.userName.trim().split(/\s+/).filter(Boolean)
				firstName = parts[0] ?? "Witness"
				lastName = parts.slice(1).join(" ") || "."
			}
			byEmail.set(email.toLowerCase(), {
				email,
				firstName: firstName || "Witness",
				lastName: lastName || ".",
				userId: row.userId,
			})
		}

		for (const witness of this.getWitnessSigners(args.projectSigners)) {
			const email = witness.email.trim()
			if (!email) continue
			const key = email.toLowerCase()
			if (byEmail.has(key)) continue
			const userId = await this.resolveOptionalPlatformUserIdForWitnessEmail(email)
			byEmail.set(key, {
				email,
				firstName: witness.firstName,
				lastName: witness.lastName,
				userId,
			})
		}

		return [...byEmail.values()]
	}

	private sortSignersForDoconchain(signers: SignerRow[], enpEmailNorm: string): SignerRow[] {
		const principals = this.getPrincipalSigners(signers)
		const witnesses = this.getWitnessSigners(signers)
		const sessionEnp = signers.find(s => s.email.trim().toLowerCase() === enpEmailNorm)
		const additionalNotaries = signers.filter(
			s => s.role === "notary" && s.email.trim().toLowerCase() !== enpEmailNorm
		)
		const ordered: SignerRow[] = [...principals, ...witnesses, ...additionalNotaries]
		if (sessionEnp && !ordered.some(s => s.id === sessionEnp.id)) ordered.push(sessionEnp)
		return ordered.length ? ordered : signers
	}

	/**
	 * `quicksignSignerId` names the project signer row each assignment came from, so the
	 * roster sync can record the user on that row (QUA-657). The ENP's assignment carries
	 * the session ENP's own signer row, if the project has one.
	 */
	private async buildMeetingSignerAssignments(
		signers: SignerRow[],
		clientUserId: string,
		enpUserId: string,
		enpEmail: string,
		isPreSigned = false
	): Promise<
		{
			userId: string
			role: "notary" | "principal" | "witness"
			quicksignSignerId?: string
		}[]
	> {
		const enpEmailNorm = enpEmail.trim().toLowerCase()
		const assignments: {
			userId: string
			role: "notary" | "principal" | "witness"
			quicksignSignerId?: string
		}[] = []
		const seen = new Set<string>()
		const add = (
			userId: string | null | undefined,
			role: "notary" | "principal" | "witness",
			quicksignSignerId?: string
		) => {
			if (!userId || seen.has(userId)) return
			seen.add(userId)
			assignments.push({ userId, role, quicksignSignerId })
		}
		const [client] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, clientUserId))
			.limit(1)
		const clientEmail = client?.email?.trim().toLowerCase() ?? ""

		const principals = this.getPrincipalSigners(signers)
		for (let index = 0; index < principals.length; index++) {
			const principal = principals[index]
			if (!principal) continue
			const email = principal.email.trim().toLowerCase()
			const resolved = await this.resolveOptionalPlatformUserIdForWitnessEmail(principal.email)
			const matchedClient = email && email === clientEmail ? clientUserId : null
			// The first principal is the booking client even when the row still has an old email
			// (QUA-657). Later principals are added only when the email resolves.
			const userId = resolved ?? matchedClient ?? (index === 0 ? clientUserId : null)
			if (!userId && !isPreSigned) {
				throwQuicksign(
					"SIGNER_NOT_REGISTERED",
					`No registered client account found for ${principal.email}. The signer must create an account with this email before you can send signing links.`
				)
			}
			add(userId, "principal", principal.id)
		}

		for (const witness of this.getWitnessSigners(signers)) {
			const userId = await this.resolveOptionalPlatformUserIdForWitnessEmail(witness.email)
			if (!userId && !isPreSigned) {
				throwQuicksign(
					"SIGNER_NOT_REGISTERED",
					`No registered account found for ${witness.email}. The signer must create an account with this email before you can send signing links.`
				)
			}
			add(userId, "witness", witness.id)
		}

		for (const notary of signers.filter(
			s => s.role === "notary" && s.email.trim().toLowerCase() !== enpEmailNorm
		)) {
			const userId = await this.resolveOptionalPlatformUserIdForWitnessEmail(notary.email)
			if (!userId && !isPreSigned) {
				throwQuicksign(
					"SIGNER_NOT_REGISTERED",
					`No registered ENP or client account found for ${notary.email}. The signer must create an account with this email before you can send signing links.`
				)
			}
			add(userId, "notary", notary.id)
		}

		add(
			enpUserId,
			"notary",
			signers.find(s => s.role === "notary" && s.email.trim().toLowerCase() === enpEmailNorm)?.id
		)
		return assignments
	}

	private async ensureWitnessSessionParticipants(
		appointmentId: string,
		witnessUserIds: string[]
	): Promise<void> {
		if (!witnessUserIds.length) return

		const [apt] = await db
			.select({
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		/**
		 * In-person IEN never creates a LiveKit session room. Witnesses are already
		 * rostered via meeting document signers — skip guest-room enrollment.
		 */
		if (!apt || !sessionUsesVideoMeeting(apt.sessionMode)) {
			return
		}

		await this.sessions.ensureRoomForAppointment(appointmentId)
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room) {
			throwQuicksign(
				"INVALID_STATE",
				"Could not prepare the IEN session roster for witness signers. Re-open the session and try again."
			)
		}
		const now = new Date()
		for (const userId of witnessUserIds) {
			await db
				.insert(sessionRoomGuests)
				.values({ sessionRoomId: room.id, userId, createdAt: now })
				.onConflictDoNothing()
		}
	}

	private async applyMeetingSignersForFinalize(
		ctx: QlegalSessionContext,
		appointmentId: string,
		documentFileId: string,
		signers: SignerRow[],
		clientUserId: string,
		preservePlottedProject: boolean,
		_isPreSigned = false,
		enpEmail = ""
	): Promise<void> {
		// Pre-signed still includes witnesses for ENB pad attestation; only DocOnChain skips party signers.
		const assignments = await this.buildMeetingSignerAssignments(
			signers,
			clientUserId,
			ctx.userId,
			enpEmail,
			_isPreSigned
		)
		const witnessUserIds = assignments.filter(a => a.role === "witness").map(a => a.userId)
		await this.ensureWitnessSessionParticipants(appointmentId, witnessUserIds)
		// The user each project signer stands for, taken from the assignment built from that
		// same row. The roster sync stores it as quicksign_signers.user_id (QUA-657).
		const userIdBySignerId = new Map<string, string>()
		for (const assignment of assignments) {
			if (assignment.quicksignSignerId) {
				userIdBySignerId.set(assignment.quicksignSignerId, assignment.userId)
			}
		}
		await this.meetingSigners.setMeetingDocumentSigners(
			ctx,
			appointmentId,
			documentFileId,
			assignments.map(({ userId, role }) => ({ userId, role })),
			{
				preservePlottedProject,
				quicksignSignerRows: signers.map(s => ({
					firstName: s.firstName,
					lastName: s.lastName,
					email: s.email,
					role: s.role,
					sequenceOrder: s.sequenceOrder,
					signedAt: s.signedAt,
					userId: userIdBySignerId.get(s.id) ?? null,
				})),
			}
		)
	}

	private buildWitnessSignerStatuses(
		witnesses: SignerRow[],
		signersAfterSync: SignerRow[],
		args: {
			isIen: boolean
			appointmentId: string
			documentFileId: string
			isPreSigned: boolean
		}
	): {
		email: string
		name: string
		hasSigned: boolean
		signedAt: string | null
		signDocumentUrl?: string
	}[] {
		return witnesses.map(witness => {
			const status = this.principalSignerStatusFromSigners(witness, signersAfterSync)
			const signDocumentUrl =
				args.isIen && !args.isPreSigned
					? this.ienAttestation.buildIenSignPageUrl(
							args.appointmentId,
							args.documentFileId,
							"witness"
						)
					: undefined
			return { ...status, ...(signDocumentUrl ? { signDocumentUrl } : {}) }
		})
	}

	private async sendIenPrincipalSigningInvite(args: {
		ctx: QlegalSessionContext
		row: ProjectRow
		signers: SignerRow[]
		appointmentId: string
		documentTitle: string
		notarizationType:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| "inspection_request"
			| "reproduction_request"
		clientUserId?: string
		clientSignDocumentUrl: string
		clientJoinUrl: string
	}): Promise<boolean> {
		const enpRow = await this.loadEnpRow(args.ctx.userId)
		if (!enpRow?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}
		const primarySigner = this.getPrincipalSigner(args.signers)
		if (!primarySigner) {
			throwQuicksign("INVALID_STATE", "Add a principal signer before sending signing links")
		}
		const clientUserId =
			args.clientUserId ?? (await this.resolveClientUserIdForSigner(primarySigner.email, undefined))
		return this.sendIenPrincipalSigningInvites({
			ctx: args.ctx,
			signers: args.signers,
			clientUserId,
			enpRow,
			title: args.documentTitle,
			notarizationType: args.notarizationType,
			appointmentId: args.appointmentId,
			projectId: args.row.id,
			clientJoinUrl: args.clientJoinUrl,
			clientSignDocumentUrl: args.clientSignDocumentUrl,
		})
	}

	private async resolveInstrumentDocumentTypeForAppointment(
		appointmentId: string,
		appointmentTitle: string | null | undefined,
		fallbackTitle: string
	): Promise<string> {
		const reviewRequestTitle = await loadReviewRequestTitleForAppointment(appointmentId)
		return resolveInstrumentDocumentType({
			reviewRequestTitle,
			appointmentTitle,
			fallbackTitle,
		})
	}

	private async resolveReviewQueueSharedAppointmentId(projectId: string): Promise<string | null> {
		await ensureReviewFileQuicksignLink(projectId)

		const [link] = await db
			.select({ reviewRequestId: documentReviewRequestFiles.reviewRequestId })
			.from(documentReviewRequestFiles)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
			.limit(1)
		if (!link) return null

		const [peer] = await db
			.select({ appointmentId: quicksignProjects.appointmentId })
			.from(documentReviewRequestFiles)
			.innerJoin(
				quicksignProjects,
				eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
			)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, link.reviewRequestId),
					isNotNull(quicksignProjects.appointmentId),
					ne(quicksignProjects.id, projectId)
				)
			)
			.orderBy(asc(quicksignProjects.createdAt))
			.limit(1)

		if (peer?.appointmentId) return peer.appointmentId

		return this.resolveReviewBookingAppointmentId(projectId)
	}

	/** Paid document-review quote appointment the client booked (IEN path). */
	private async resolveReviewBookingAppointmentId(projectId: string): Promise<string | null> {
		await ensureReviewFileQuicksignLink(projectId)
		const apt = await this.loadReviewBookingAppointment(projectId)
		if (!apt) return null
		if (apt.kind === "quicksign" && apt.status === "in_session") return apt.id
		if (apt.kind === "standard" && apt.status === "confirmed") return apt.id
		return null
	}

	/** The paid review booking exists before finalize sets quicksign_projects.appointmentId.
	 * Keep it separate: appointmentId is also used to determine signing/wizard progress.
	 */
	private async loadReviewBookingAppointment(projectId: string, enpUserId?: string) {
		const [review] = await db
			.select({
				approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
				quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
				enpUserId: documentReviewRequests.enpUserId,
				clientUserId: documentReviewRequests.clientUserId,
				sessionMode: documentReviewRequests.sessionMode,
			})
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(eq(documentReviewRequestFiles.quicksignProjectId, projectId))
			.limit(1)
		// Pure IEN and hybrid (IEN leg) share the paid review booking; remote stays on video-only.
		if (!review || (review.sessionMode !== "in_person" && review.sessionMode !== "hybrid")) {
			return null
		}
		if (enpUserId && review.enpUserId !== enpUserId) return null

		const candidateId = review.approvedAppointmentId?.trim() ?? review.quoteAppointmentId?.trim()
		if (!candidateId) return null

		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				kind: appointments.kind,
				status: appointments.status,
			})
			.from(appointments)
			.where(eq(appointments.id, candidateId))
			.limit(1)
		if (!apt) return null
		if (apt.enpUserId !== review.enpUserId || apt.clientUserId !== review.clientUserId) {
			return null
		}
		if (apt.sessionMode !== "in_person" && apt.sessionMode !== "hybrid") return null
		return apt
	}

	/** IEN review queues: attach document 2+ to the same in-person appointment as document 1. */
	private async finalizeProjectOnSharedReviewQueueAppointment(
		ctx: QlegalSessionContext,
		row: ProjectRow,
		signers: SignerRow[],
		input: {
			notarizationType:
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			title?: string
			scheduledAt?: string
			durationMinutes?: number
			notes?: string
			prepareOnly?: boolean
		},
		sharedAppointmentId: string
	) {
		const isPreSigned = row.signingMode === "pre_signed"
		if (!row.plotCompletedAt) {
			throwQuicksign(
				"INVALID_STATE",
				isPreSigned
					? "Plot your notary signature fields before creating the session"
					: "Plot signature fields for each signer before sending signing links"
			)
		}
		const clientUserId = await this.resolveFinalizeClientUserId(row, signers)
		const reviewClient = isPreSigned
			? await this.resolveReviewClientContextForProject(row.id)
			: null
		const enpRow = await this.loadEnpRow(ctx.userId)
		if (!enpRow?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}
		const enpEmail = enpRow.email.trim()
		const now = new Date()
		const title = input.title?.trim() || row.title
		const sessionSignerQuote = await this.resolveSessionSignerQuoteForProject(row.id)
		const expectedSessionSignerCount =
			sessionSignerQuote?.expectedSessionSignerCount ?? Math.max(2, signers.length)
		const sessionSignerRoles =
			sessionSignerQuote?.sessionSignerRoles ??
			normalizeSessionSignerRoles(undefined, expectedSessionSignerCount)
		const sessionSignerSlots =
			sessionSignerQuote?.sessionSignerSlots ??
			sessionSignerRoles.map(role => ({
				role,
				scheduledAt: (input.scheduledAt ? new Date(input.scheduledAt) : now).toISOString(),
			}))

		let [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, sharedAppointmentId))
			.limit(1)
		if (!apt || apt.enpUserId !== ctx.userId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not attach this document to the shared IEN session",
			})
		}

		// Document 1 sealing used to end the shared appointment before document 2 linked.
		// Re-open so Send sign links / signer assignment can run for remaining docs.
		if (apt.status === "ended") {
			const reopened = await reopenEndedIenQuicksignAppointmentForRemainingDocs(sharedAppointmentId)
			if (!reopened) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"This in-person session already ended. Start a new signing session for remaining documents.",
				})
			}
			const [fresh] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, sharedAppointmentId))
				.limit(1)
			if (!fresh) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Could not attach this document to the shared IEN session",
				})
			}
			apt = fresh
			const payload = { appointmentId: sharedAppointmentId, status: "in_session" as const }
			this.events.emitToUser(clientUserId, "appointments:updated", payload)
			if (ctx.userId !== clientUserId) {
				this.events.emitToUser(ctx.userId, "appointments:updated", payload)
			}
		}

		if (apt.kind === "standard" && apt.status === "confirmed") {
			await this.tokens.assertNoTokenDebt(ctx.userId)
			const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : apt.scheduledAt
			if (input.scheduledAt && Number.isNaN(scheduledAt.getTime())) {
				throw new ORPCError("BAD_REQUEST", { message: "scheduledAt must be a valid ISO datetime" })
			}
			const description =
				[apt.description, input.notes?.trim()].filter(Boolean).join("\n\n") || apt.description
			await db
				.update(appointments)
				.set({
					kind: "quicksign",
					status: "in_session",
					scheduledAt,
					durationMinutes: input.durationMinutes ?? apt.durationMinutes,
					notes: input.notes ?? apt.notes,
					description,
					expectedSessionSignerCount,
					sessionSignerRoles,
					sessionSignerSlots,
					canStart: true,
					canRejoin: true,
					confirmedAt: apt.confirmedAt ?? now,
					updatedAt: now,
				})
				.where(eq(appointments.id, sharedAppointmentId))
			await this.sessions.ensureRoomForAppointment(sharedAppointmentId)

			const payload = { appointmentId: sharedAppointmentId, status: "in_session" as const }
			this.events.emitToUser(clientUserId, "appointments:updated", payload)
			if (ctx.userId !== clientUserId) {
				this.events.emitToUser(ctx.userId, "appointments:updated", payload)
			}
		}

		await pruneOrphanAppointmentDocumentLinks(sharedAppointmentId, {
			keepFileObjectIds: row.documentFileObjectId ? [row.documentFileObjectId] : undefined,
		})

		const [existingDoc] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, sharedAppointmentId),
					eq(appointmentDocuments.fileObjectId, row.documentFileObjectId)
				)
			)
			.limit(1)

		if (!existingDoc) {
			const instrumentDocumentType = await this.resolveInstrumentDocumentTypeForAppointment(
				sharedAppointmentId,
				apt.title,
				title
			)
			await db.insert(appointmentDocuments).values({
				appointmentId: sharedAppointmentId,
				fileObjectId: row.documentFileObjectId,
				displayName: title,
				documentType: instrumentDocumentType,
				notarizationType: input.notarizationType,
				feePhp: sessionSignerQuote?.feePhp ?? null,
				edstCount: sessionSignerQuote?.edstCount ?? 0,
				edstAmountCentavos: sessionSignerQuote?.edstAmountCentavos ?? null,
				edstAtcCode: sessionSignerQuote?.edstAtcCode ?? null,
				edstTransactionNo: sessionSignerQuote?.edstTransactionNo ?? null,
				edstPaidAt: sessionSignerQuote?.edstPaidAt ?? null,
				edstEntryNumber: sessionSignerQuote?.edstEntryNumber ?? null,
				...(sessionSignerQuote?.edstStamps && sessionSignerQuote.edstStamps.length > 0
					? { edstStamps: sessionSignerQuote.edstStamps }
					: {}),
				expectedSessionSignerCount,
				sessionSignerRoles,
				sessionSignerSlots,
				createdAt: now,
			})
		} else {
			await db
				.update(appointmentDocuments)
				.set({
					...(sessionSignerQuote
						? {
								expectedSessionSignerCount,
								sessionSignerRoles,
								sessionSignerSlots,
								...(sessionSignerQuote.feePhp !== null && sessionSignerQuote.feePhp !== undefined
									? {
											feePhp: sessionSignerQuote.feePhp,
											edstCount: sessionSignerQuote.edstCount,
											edstAmountCentavos: sessionSignerQuote.edstAmountCentavos,
											edstAtcCode: sessionSignerQuote.edstAtcCode,
										}
									: {}),
								...(sessionSignerQuote.edstTransactionNo
									? { edstTransactionNo: sessionSignerQuote.edstTransactionNo }
									: {}),
								...(sessionSignerQuote.edstPaidAt
									? { edstPaidAt: sessionSignerQuote.edstPaidAt }
									: {}),
								...(sessionSignerQuote.edstEntryNumber
									? { edstEntryNumber: sessionSignerQuote.edstEntryNumber }
									: {}),
								...(sessionSignerQuote.edstStamps && sessionSignerQuote.edstStamps.length > 0
									? { edstStamps: sessionSignerQuote.edstStamps }
									: {}),
							}
						: {}),
				})
				.where(
					and(
						eq(appointmentDocuments.appointmentId, sharedAppointmentId),
						eq(appointmentDocuments.fileObjectId, row.documentFileObjectId)
					)
				)
		}

		if (sessionSignerQuote) {
			await db
				.update(appointments)
				.set({
					expectedSessionSignerCount,
					sessionSignerRoles,
					sessionSignerSlots,
					updatedAt: now,
				})
				.where(eq(appointments.id, sharedAppointmentId))
		}

		await ensureReviewFileQuicksignLink(row.id)
		await this.ienAttestation.linkProjectAttestationsToAppointment(row.id, sharedAppointmentId)

		await this.applyMeetingSignersForFinalize(
			ctx,
			sharedAppointmentId,
			row.documentFileObjectId,
			signers,
			clientUserId,
			Boolean(row.plotCompletedAt),
			isPreSigned,
			enpEmail
		)
		if (await this.isQsignIenFieldPlot(row, sharedAppointmentId)) {
			await this.assertQsignPlotKeptAndMaterialized(
				row.id,
				sharedAppointmentId,
				row.documentFileObjectId,
				row.enpUserId
			)
		}

		if (isPreSigned && !presignedRequiresEnpDoconchainSigning(row)) {
			await completePreSignedDocumentSigning({
				projectId: row.id,
				signingProvider: row.signingProvider,
				appointmentId: sharedAppointmentId,
				documentFileId: row.documentFileObjectId,
			})
		}

		await db
			.update(quicksignProjects)
			.set({ appointmentId: sharedAppointmentId, updatedAt: now })
			.where(eq(quicksignProjects.id, row.id))

		try {
			await this.registry.linkDocumentRegistryActToAppointment({
				enpUserId: ctx.userId,
				fileObjectId: row.documentFileObjectId,
				appointmentId: sharedAppointmentId,
				doconchainProjectUuid: row.doconchainProjectUuid,
			})
		} catch (error) {
			this.log.warn(
				`Failed to link reserved registry act to shared appointment ${sharedAppointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
		await tryReserveEnbEntriesForPaidQuote(sharedAppointmentId)

		let presignedInvitesSent = false
		if (isPreSigned && !input.prepareOnly) {
			// A pre-signed attestation invite is the party-facing IEN link. Do not
			// send it until the ENP has verified the signing location.
			await this.assertFreshEnpPresenceAnchor(sharedAppointmentId)
			presignedInvitesSent = await this.trySendPreSignedPartyAttestationInvites({
				enpUserId: ctx.userId,
				projectId: row.id,
				appointmentId: sharedAppointmentId,
				documentFileId: row.documentFileObjectId,
				documentTitle: title,
			})
		}

		const linkedRow = { ...row, appointmentId: sharedAppointmentId }
		const progress = await this.syncSigningProgressForFinalize(linkedRow, enpEmail)
		const signersAfterSync = await this.loadSigners(row.id)

		const appBase = publicAppUrl()
		const lobbyPath = `/appointments/${sharedAppointmentId}/lobby`
		const clientJoinUrl = `${appBase}${lobbyPath}`

		const { signDocumentUrl, clientSignDocumentUrl, enpSignDocumentUrl } =
			this.buildLinkedProjectSignUrls({
				appointmentId: sharedAppointmentId,
				documentFileId: row.documentFileObjectId,
				isPreSigned,
				lobbyUrl: clientJoinUrl,
				signingProvider: row.signingProvider,
				sessionMode: await this.loadAppointmentSessionMode(sharedAppointmentId),
			})

		const principalSignerStatus =
			isPreSigned && reviewClient
				? this.buildPreSignedPrincipalSignerStatus(reviewClient)
				: (() => {
						const primarySigner = this.getPrincipalSigner(signers)
						if (!primarySigner) {
							throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
						}
						return this.principalSignerStatusFromSigners(primarySigner, signersAfterSync)
					})()

		const witnessSignerStatuses = this.buildWitnessSignerStatuses(
			this.getWitnessSigners(signers),
			signersAfterSync,
			{
				isIen: true,
				appointmentId: sharedAppointmentId,
				documentFileId: row.documentFileObjectId,
				isPreSigned,
			}
		)

		let signingLinksSent = presignedInvitesSent
		if (!isPreSigned && !input.prepareOnly) {
			signingLinksSent = await this.sendIenPrincipalSigningInvites({
				ctx,
				signers,
				clientUserId,
				enpRow,
				title,
				notarizationType: input.notarizationType,
				appointmentId: sharedAppointmentId,
				projectId: row.id,
				clientJoinUrl,
				clientSignDocumentUrl,
			})
		}

		return {
			appointmentId: sharedAppointmentId,
			quicksignProjectId: row.id,
			doconchainProjectUuid: row.doconchainProjectUuid,
			documentFileId: row.documentFileObjectId,
			clientJoinUrl,
			enpJoinUrl: clientJoinUrl,
			signDocumentUrl,
			clientSignDocumentUrl,
			enpSignDocumentUrl,
			principalSignerStatus,
			witnessSignerStatuses,
			signingLinksSent,
			signingComplete: progress.signingComplete,
			registrySynced: progress.registrySynced,
		}
	}

	private async buildFinalizeResponseForLinkedProject(
		ctx: QlegalSessionContext,
		row: ProjectRow,
		signers: SignerRow[],
		options?: { prepareOnly?: boolean }
	) {
		const appointmentId = row.appointmentId!
		const isPreSigned = row.signingMode === "pre_signed"
		const reviewClient = isPreSigned
			? await this.resolveReviewClientContextForProject(row.id)
			: null
		const primarySigner = isPreSigned ? null : this.getPrincipalSigner(signers)
		if (!isPreSigned && !primarySigner) {
			throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
		}
		const enpRow = await this.loadEnpRow(ctx.userId)
		if (!enpRow?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}
		const enpEmail = enpRow.email.trim()
		const progress = await this.syncSigningProgressForFinalize(row, enpEmail)
		const signersAfterSync = await this.loadSigners(row.id)
		const appBase = publicAppUrl()
		const lobbyPath = `/appointments/${appointmentId}/lobby`
		const clientJoinUrl = `${appBase}${lobbyPath}`
		const enpJoinUrl = `${appBase}${lobbyPath}`
		const [apt] = await db
			.select({
				clientUserId: appointments.clientUserId,
				kind: appointments.kind,
				notarizationType: appointments.notarizationType,
				sessionMode: appointments.sessionMode,
				title: appointments.title,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const principalSignerStatus =
			isPreSigned && reviewClient
				? this.buildPreSignedPrincipalSignerStatus(reviewClient)
				: this.principalSignerStatusFromSigners(primarySigner!, signersAfterSync)

		const witnessSignerStatuses = this.buildWitnessSignerStatuses(
			this.getWitnessSigners(signers),
			signersAfterSync,
			{
				isIen: true,
				appointmentId,
				documentFileId: row.documentFileObjectId,
				isPreSigned,
			}
		)

		const { signDocumentUrl, clientSignDocumentUrl, enpSignDocumentUrl } =
			this.buildLinkedProjectSignUrls({
				appointmentId,
				documentFileId: row.documentFileObjectId,
				isPreSigned,
				lobbyUrl: clientJoinUrl,
				signingProvider: row.signingProvider,
				sessionMode: apt?.sessionMode,
			})

		let presignedInvitesSent = false
		if (isPreSigned && !options?.prepareOnly) {
			if (apt && appointmentSupportsIenSigning(apt)) {
				await this.assertFreshEnpPresenceAnchor(appointmentId)
			}
			presignedInvitesSent = await this.trySendPreSignedPartyAttestationInvites({
				enpUserId: ctx.userId,
				projectId: row.id,
				appointmentId,
				documentFileId: row.documentFileObjectId,
				documentTitle: apt?.title ?? row.title,
			})
		}

		const signingLinksSent =
			presignedInvitesSent ||
			Boolean(row.principalSigningInviteSentAt) ||
			(options?.prepareOnly
				? false
				: apt?.kind === "quicksign" && apt.sessionMode === "in_person"
					? await this.sendIenPrincipalSigningInvite({
							ctx,
							row,
							signers,
							appointmentId,
							documentTitle: apt.title ?? row.title,
							notarizationType: apt.notarizationType,
							clientUserId: apt.clientUserId,
							clientSignDocumentUrl,
							clientJoinUrl,
						})
					: false)

		return {
			appointmentId,
			quicksignProjectId: row.id,
			doconchainProjectUuid: row.doconchainProjectUuid,
			documentFileId: row.documentFileObjectId,
			clientJoinUrl,
			enpJoinUrl,
			signDocumentUrl,
			clientSignDocumentUrl,
			enpSignDocumentUrl,
			principalSignerStatus,
			witnessSignerStatuses,
			signingLinksSent,
			signingComplete: progress.signingComplete,
			registrySynced: progress.registrySynced,
		}
	}

	private async loadAppointmentSessionMode(appointmentId: string): Promise<string | null> {
		const [apt] = await db
			.select({ sessionMode: appointments.sessionMode })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		return apt?.sessionMode ?? null
	}

	private buildLinkedProjectSignUrls(args: {
		appointmentId: string
		documentFileId: string
		isPreSigned: boolean
		lobbyUrl: string
		signingProvider: string | null
		sessionMode: string | null | undefined
	}): {
		signDocumentUrl: string
		clientSignDocumentUrl: string
		enpSignDocumentUrl: string
	} {
		const legacyEnpUrl = () =>
			this.ienAttestation.buildIenSignPageUrl(args.appointmentId, args.documentFileId, "enp")
		// QSign in person: the ENP seals from the /ien-session modal (deep link), not the old page.
		const enpSignDocumentUrl = resolveEnpSignDocumentUrl({
			appBaseUrl: publicAppUrl(),
			appointmentId: args.appointmentId,
			documentFileId: args.documentFileId,
			signingProvider: args.signingProvider,
			sessionMode: args.sessionMode,
			legacyUrl: legacyEnpUrl,
		})
		if (args.isPreSigned) {
			return {
				// Unchanged: the pre-signed project's generic sign link stays the old ENP page.
				signDocumentUrl: legacyEnpUrl(),
				clientSignDocumentUrl: args.lobbyUrl,
				enpSignDocumentUrl,
			}
		}
		const clientSignDocumentUrl = this.ienAttestation.buildIenSignPageUrl(
			args.appointmentId,
			args.documentFileId,
			"principal"
		)
		return {
			signDocumentUrl: clientSignDocumentUrl,
			clientSignDocumentUrl,
			enpSignDocumentUrl,
		}
	}

	async finalize(
		ctx: QlegalSessionContext | null,
		input: {
			id: string
			clientUserId?: string
			scheduledAt?: string
			durationMinutes?: number
			title?: string
			notarizationType:
				| "acknowledgment"
				| "jurat"
				| "oath_affirmation"
				| "copy_certification"
				| "signature_witnessing"
				| "inspection_request"
				| "reproduction_request"
			sessionMode: "remote" | "in_person" | "hybrid"
			notes?: string
			enpRecordingRequested?: boolean
			prepareOnly?: boolean
		}
	) {
		try {
			ctx = await this.assertEnp(ctx)
			await this.assertCommissionForNotarialActs(ctx)
			const row = await this.loadProjectForEnp(input.id, ctx.userId)
			if (row.status === "cancelled") {
				throw new ORPCError("CONFLICT", { message: "This in-person session was cancelled" })
			}
			if (!row.appointmentId) {
				const booking = await this.loadReviewBookingAppointment(row.id, row.enpUserId)
				if (isAppointmentTerminalForIenResume(booking?.status)) {
					throw new ORPCError("CONFLICT", { message: "This in-person session was cancelled" })
				}
				// RON-143: a new standalone meeting may not be an inspection or reproduction request;
				// a review's own booking keeps its existing type.
				if (!booking) assertNotarialActForNewWork([input.notarizationType])
			}
			const signers = await this.loadSigners(row.id)
			const isPreSigned = row.signingMode === "pre_signed"
			if (!signers.length && !isPreSigned) {
				throwQuicksign("INVALID_STATE", "Add at least one signer before finalizing")
			}
			const attachToReviewBooking =
				input.sessionMode === "in_person" || input.sessionMode === "hybrid"

			if (row.appointmentId) {
				if (attachToReviewBooking) {
					const sharedAppointmentId = await this.resolveReviewQueueSharedAppointmentId(row.id)
					if (sharedAppointmentId && sharedAppointmentId === row.appointmentId) {
						if (row.signingMode !== "pre_signed" && !row.plotCompletedAt) {
							throwQuicksign(
								"INVALID_STATE",
								"Plot signature fields for each signer before sending signing links"
							)
						}
						return this.finalizeProjectOnSharedReviewQueueAppointment(
							ctx,
							row,
							signers,
							input,
							sharedAppointmentId
						)
					}
				}

				const [linkedApt] = await db
					.select({ clientUserId: appointments.clientUserId })
					.from(appointments)
					.where(eq(appointments.id, row.appointmentId))
					.limit(1)
				await this.meetingSigners.ensureMeetingSignatureRequestsForQuicksignDocument(
					row.appointmentId,
					row.documentFileObjectId,
					ctx.userId,
					linkedApt?.clientUserId ?? null
				)
				if (await this.isQsignIenFieldPlot(row, row.appointmentId)) {
					await this.assertQsignPlotKeptAndMaterialized(
						row.id,
						row.appointmentId,
						row.documentFileObjectId,
						row.enpUserId
					)
				}
				return this.buildFinalizeResponseForLinkedProject(ctx, row, signers, {
					prepareOnly: input.prepareOnly,
				})
			}
			if (row.signingProvider !== "qsign" && !row.doconchainProjectUuid?.trim()) {
				throwQuicksign("INVALID_STATE", "E-sign project is not ready yet")
			}
			if (row.signingMode !== "pre_signed" && !row.plotCompletedAt) {
				throwQuicksign(
					"INVALID_STATE",
					"Plot signature fields for each signer before sending signing links"
				)
			}
			if (isPreSigned && !row.plotCompletedAt) {
				throwQuicksign(
					"INVALID_STATE",
					"Plot your notary signature fields before creating the session"
				)
			}

			const sharedAppointmentId =
				attachToReviewBooking && !row.appointmentId
					? await this.resolveReviewQueueSharedAppointmentId(row.id)
					: null
			if (sharedAppointmentId) {
				return this.finalizeProjectOnSharedReviewQueueAppointment(
					ctx,
					row,
					signers,
					input,
					sharedAppointmentId
				)
			}

			const clientUserId = await this.resolveFinalizeClientUserId(row, signers, input.clientUserId)
			const reviewClient = isPreSigned
				? await this.resolveReviewClientContextForProject(row.id)
				: null
			const enpRowForFinalize = await this.loadEnpRow(ctx.userId)
			if (!enpRowForFinalize?.email) {
				throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
			}
			const enpEmailForFinalize = enpRowForFinalize.email.trim()

			const now = new Date()
			const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : now
			if (Number.isNaN(scheduledAt.getTime())) {
				throw new ORPCError("BAD_REQUEST", { message: "scheduledAt must be a valid ISO datetime" })
			}
			const durationMinutes = input.durationMinutes ?? 60
			const title = input.title?.trim() || row.title
			const description =
				[row.description, input.notes?.trim()].filter(Boolean).join("\n\n") || null
			const projectUuid = row.doconchainProjectUuid?.trim() ?? ""

			await this.tokens.assertNoTokenDebt(ctx.userId)

			const sessionSignerQuote = await this.resolveSessionSignerQuoteForProject(row.id)
			const expectedSessionSignerCount =
				sessionSignerQuote?.expectedSessionSignerCount ?? Math.max(2, signers.length)
			const sessionSignerRoles =
				sessionSignerQuote?.sessionSignerRoles ??
				normalizeSessionSignerRoles(undefined, expectedSessionSignerCount)
			const sessionSignerSlots =
				sessionSignerQuote?.sessionSignerSlots ??
				sessionSignerRoles.map(role => ({
					role,
					scheduledAt: scheduledAt.toISOString(),
				}))

			const [apt] = await db
				.insert(appointments)
				.values({
					clientUserId,
					enpUserId: ctx.userId,
					title,
					description,
					status: "in_session",
					scheduledAt,
					durationMinutes,
					kind: "quicksign",
					notarizationType: input.notarizationType,
					sessionMode: input.sessionMode,
					expectedSessionSignerCount,
					sessionSignerRoles,
					sessionSignerSlots,
					clientRecordingRequested: false,
					enpRecordingRequested:
						sessionUsesVideoMeeting(input.sessionMode) && Boolean(input.enpRecordingRequested),
					confirmedAt: now,
					canStart: true,
					canRejoin: true,
					createdAt: now,
					updatedAt: now,
				})
				.returning()

			if (!apt)
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Appointment create failed" })

			const instrumentDocumentType = await this.resolveInstrumentDocumentTypeForAppointment(
				apt.id,
				apt.title,
				title
			)
			await db.insert(appointmentDocuments).values({
				appointmentId: apt.id,
				fileObjectId: row.documentFileObjectId,
				displayName: title,
				documentType: instrumentDocumentType,
				notarizationType: input.notarizationType,
				feePhp: sessionSignerQuote?.feePhp ?? null,
				edstCount: sessionSignerQuote?.edstCount ?? 0,
				edstAmountCentavos: sessionSignerQuote?.edstAmountCentavos ?? null,
				edstAtcCode: sessionSignerQuote?.edstAtcCode ?? null,
				edstTransactionNo: sessionSignerQuote?.edstTransactionNo ?? null,
				edstPaidAt: sessionSignerQuote?.edstPaidAt ?? null,
				edstEntryNumber: sessionSignerQuote?.edstEntryNumber ?? null,
				...(sessionSignerQuote?.edstStamps && sessionSignerQuote.edstStamps.length > 0
					? { edstStamps: sessionSignerQuote.edstStamps }
					: {}),
				expectedSessionSignerCount,
				sessionSignerRoles,
				sessionSignerSlots,
				createdAt: now,
			})

			const projectDocumentTypes = await db
				.select({
					enpDocumentTypeId: quicksignProjectDocumentTypes.enpDocumentTypeId,
					pricePhpSnapshot: quicksignProjectDocumentTypes.pricePhpSnapshot,
				})
				.from(quicksignProjectDocumentTypes)
				.where(eq(quicksignProjectDocumentTypes.projectId, row.id))

			if (projectDocumentTypes.length) {
				await db.insert(appointmentDocumentTypes).values(
					projectDocumentTypes.map(t => ({
						appointmentId: apt.id,
						enpDocumentTypeId: t.enpDocumentTypeId,
						pricePhpSnapshot: t.pricePhpSnapshot,
						createdAt: now,
					}))
				)
			}

			await db
				.update(quicksignProjects)
				.set({ appointmentId: apt.id, updatedAt: now })
				.where(eq(quicksignProjects.id, row.id))

			try {
				await this.registry.linkDocumentRegistryActToAppointment({
					enpUserId: ctx.userId,
					fileObjectId: row.documentFileObjectId,
					appointmentId: apt.id,
					doconchainProjectUuid: row.doconchainProjectUuid,
				})
			} catch (error) {
				this.log.warn(
					`Failed to link reserved registry act to appointment ${apt.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
			await tryReserveEnbEntriesForPaidQuote(apt.id)

			await ensureReviewFileQuicksignLink(row.id)

			await this.ienAttestation.linkProjectAttestationsToAppointment(row.id, apt.id)

			await this.sessions.ensureRoomForAppointment(apt.id)

			await this.applyMeetingSignersForFinalize(
				ctx,
				apt.id,
				row.documentFileObjectId,
				signers,
				clientUserId,
				Boolean(row.plotCompletedAt),
				isPreSigned,
				enpEmailForFinalize
			)
			if (await this.isQsignIenFieldPlot(row, apt.id)) {
				await this.assertQsignPlotKeptAndMaterialized(
					row.id,
					apt.id,
					row.documentFileObjectId,
					row.enpUserId
				)
			}

			if (isPreSigned && !presignedRequiresEnpDoconchainSigning(row)) {
				await completePreSignedDocumentSigning({
					projectId: row.id,
					signingProvider: row.signingProvider,
					appointmentId: apt.id,
					documentFileId: row.documentFileObjectId,
				})
			}
			let presignedInvitesSent = false
			if (isPreSigned && !input.prepareOnly) {
				if (appointmentSupportsIenSigning(apt)) {
					await this.assertFreshEnpPresenceAnchor(apt.id)
				}
				presignedInvitesSent = await this.trySendPreSignedPartyAttestationInvites({
					enpUserId: ctx.userId,
					projectId: row.id,
					appointmentId: apt.id,
					documentFileId: row.documentFileObjectId,
					documentTitle: title,
				})
			}

			const appBase = publicAppUrl()
			const lobbyPath = `/appointments/${apt.id}/lobby`
			const clientJoinUrl = `${appBase}${lobbyPath}`
			const enpJoinUrl = `${appBase}${lobbyPath}`

			const enpRow = enpRowForFinalize
			const enpEmail = enpEmailForFinalize

			const progress = await this.syncSigningProgressForFinalize(
				{ ...row, appointmentId: apt.id },
				enpEmail
			)
			const signersAfterSync = await this.loadSigners(row.id)

			const isIen = input.sessionMode === "in_person"
			let signDocumentUrl = ""
			let clientSignDocumentUrl = ""
			let enpSignDocumentUrl = ""
			if (isPreSigned || isIen) {
				;({ signDocumentUrl, clientSignDocumentUrl, enpSignDocumentUrl } =
					this.buildLinkedProjectSignUrls({
						appointmentId: apt.id,
						documentFileId: row.documentFileObjectId,
						isPreSigned,
						lobbyUrl: clientJoinUrl,
						signingProvider: row.signingProvider,
						sessionMode: input.sessionMode,
					}))
			} else {
				const primarySigner = this.getPrincipalSigner(signers)
				if (!primarySigner) {
					throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
				}
				;[clientSignDocumentUrl, enpSignDocumentUrl] = await Promise.all([
					this.resolveSignDocumentUrl(projectUuid, primarySigner.email, enpEmail),
					this.resolveSignDocumentUrl(projectUuid, enpEmail, enpEmail),
				])
				signDocumentUrl = clientSignDocumentUrl
			}
			const principalSignerStatus =
				isPreSigned && reviewClient
					? this.buildPreSignedPrincipalSignerStatus(reviewClient)
					: (() => {
							const primarySigner = this.getPrincipalSigner(signers)
							if (!primarySigner) {
								throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
							}
							return this.principalSignerStatusFromSigners(primarySigner, signersAfterSync)
						})()

			const witnessSignerStatuses = this.buildWitnessSignerStatuses(
				this.getWitnessSigners(signers),
				signersAfterSync,
				{
					isIen,
					appointmentId: apt.id,
					documentFileId: row.documentFileObjectId,
					isPreSigned,
				}
			)

			const enpName = formatEnpName(enpRow)

			let signingLinksSent = false
			if (!isPreSigned && !(isIen && input.prepareOnly)) {
				if (isIen) {
					signingLinksSent = await this.sendIenPrincipalSigningInvites({
						ctx,
						signers,
						clientUserId,
						enpRow,
						title,
						notarizationType: input.notarizationType,
						appointmentId: apt.id,
						projectId: row.id,
						clientJoinUrl,
						clientSignDocumentUrl,
					})
				} else {
					const primarySigner = this.getPrincipalSigner(signers)
					if (!primarySigner) {
						throwQuicksign("INVALID_STATE", "Add a principal signer before finalizing")
					}
					const signerName =
						`${primarySigner.firstName} ${primarySigner.lastName}`.trim() || primarySigner.email
					const invite = buildQuicksignSessionInviteEmail({
						recipientName: signerName,
						enpName,
						documentTitle: title,
						notarizationTypeLabel: this.formatNotarizationLabel(input.notarizationType),
						joinSessionUrl: clientJoinUrl,
						signDocumentUrl,
						requiresIenAcknowledgment: false,
					})
					await this.email.sendQuicksignSessionInvite(primarySigner.email, invite)
					signingLinksSent = true
				}
			}

			const payload = { appointmentId: apt.id, status: "in_session" as const }
			this.events.emitToUser(clientUserId, "appointments:updated", payload)
			if (ctx.userId !== clientUserId) {
				this.events.emitToUser(ctx.userId, "appointments:updated", payload)
			}

			return {
				appointmentId: apt.id,
				quicksignProjectId: row.id,
				doconchainProjectUuid: row.doconchainProjectUuid,
				documentFileId: row.documentFileObjectId,
				clientJoinUrl,
				enpJoinUrl,
				signDocumentUrl,
				clientSignDocumentUrl,
				enpSignDocumentUrl,
				principalSignerStatus,
				witnessSignerStatuses,
				signingLinksSent: presignedInvitesSent || signingLinksSent,
				signingComplete: progress.signingComplete,
				registrySynced: progress.registrySynced,
			}
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`QuickSign finalize failed: ${msg.slice(0, 400)}`)
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `Finalize failed: ${msg.slice(0, 240)}`,
			})
		}
	}

	private async assertFreshEnpPresenceAnchor(appointmentId: string): Promise<void> {
		if (await hasFreshEnpPresenceAnchor(appointmentId)) return
		throwQuicksign(
			"INVALID_STATE",
			"Set the ENP signing location before sending IEN signing links."
		)
	}
}
