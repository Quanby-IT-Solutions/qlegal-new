import { Inject, Injectable, Logger, Optional } from "@nestjs/common"
import type { Readable } from "node:stream"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm"
import type { Request } from "express"
import { PDFDocument } from "pdf-lib"

import {
	NOTARY_NOT_PRESENT_MESSAGE,
	NotaryNotPresentErrorDataSchema,
	NotarySignsLastErrorDataSchema,
	NotYourTurnErrorDataSchema,
	sessionUsesVideoMeeting,
	type AcceptSigningAssentInput,
	type AutoFillSigningFieldsInput,
	type AutoFillSigningFieldsResult,
	type ClearSigningFieldInput,
	type CompleteSigningInput,
	type DeclineSigningInput,
	type FieldPlacementStatus,
	type RotateSigningFieldInput,
	type SignAllSigningFieldsInput,
	type SignAllSigningFieldsResult,
	type SigningField,
	type SigningFieldInput,
	type SigningScope,
	type SignSigningFieldInput,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	auditEvents,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	signingAuditEvents,
	signingDocumentFields,
	users,
} from "@repo/db/schema"
import {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	certificateLayout,
	composeCertificateTemplate,
	describeFrameSkips,
	enpCommissionVerifyUrl,
	landBlankFieldBoxes,
	landMarginSignatureFieldBoxes,
	NotarialRenderError,
	stampNotarialDocumentPages,
	type CertificateLayout,
	type CertificatePrefill,
	type FrameSkipReport,
} from "@repo/notarial-pdf"
import {
	certificateTextFieldsRequired,
	clauseAcceptsCertificateFields,
} from "@repo/qsign-contracts/jurat-layout"
import { signatureValueProblem } from "@repo/qsign-contracts/signature-value"
import type { TrustAnchorStore } from "@repo/signing"

import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"
import { certificatePrefillForPlacement } from "@/common/notarial/qlegal-notarial-render-adapter"
import { EnpCustodyService } from "@/common/signing/enp-custody.service"
import { notifyQuicksignSealed } from "@/common/signing/quicksign-sealed-listeners"
import { sanitizePdfBytes } from "@/common/signing/sanitize-pdf"
import { TRUST_ANCHORS } from "@/common/signing/signing.tokens"
import { env } from "@/config/env.config"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import {
	formatSignerScheduleNotOpenMessage,
	isSignerScheduleWindowOpen,
} from "@/modules/v1/sessions/lib/signer-schedule-window"

import { FilesService } from "../files/files.service"
import { cancelIenReviewRequestsForProjects } from "../quicksign/lib/cancel-ien-review-requests"
import {
	ienLivePartySignersFromQuicksign,
	listPendingIenLivePartySigners,
} from "../quicksign/lib/ien-live-signing-gates"
import { markQsignPreSignedPartiesSigned } from "../quicksign/lib/complete-pre-signed-document-signing"
import { loadQsignPreSignedPartyUserIds } from "../quicksign/lib/qsign-pre-signed-parties"
import { ensureQsignNotarySignerRow } from "../quicksign/lib/qsign-ien-plot"
import {
	isQsignIenSinglePlot,
	loadAppointmentSessionMode,
} from "../quicksign/lib/qsign-ien-single-plot"
import { isEnpPresentInMeeting } from "../sessions/lib/enp-meeting-presence"
import { materializeQsignFieldsToMeetingScope } from "../sessions/lib/materialize-qsign-meeting-fields"
import {
	currentTurnSignerIds,
	effectiveSigningTurnRows,
	isSignerTurn,
} from "../sessions/lib/meeting-signing-turn"
import { loadSignerDisplayNames } from "../sessions/lib/signer-display-names"
import { qsignPlotNeedsPartyFields } from "./lib/plot-needs-party-fields"
import {
	normalizeSignerEmail,
	signerEmailReassignRefusal,
	type SignerEmailReassignRefusal,
} from "./lib/reassign-signer-email"
import { mintSignerInviteToken } from "./lib/signer-invite-token"
import { sessionCheckPlace, signingCapture, type SigningCapture } from "./lib/signing-capture"
import { unsignedBackdropPrefill } from "./lib/unsigned-backdrop-prefill"
import { BACKDROP_CODES, backdropStep, type BackdropStep } from "./qsign-backdrop-failure"
import { assertQuicksignCeremonyScopeOpen } from "./qsign-ceremony-scope"
import {
	CTC_COPY_PAGES_LOCKED_MESSAGE,
	fieldsTouchCtcCopyPages,
	isCtcQuicksignProject,
} from "./qsign-ctc-fields"
import {
	LAND_AUTO_PLACED_METADATA_KEY,
	planLandCertificateFields,
	type LandFieldOwner,
	type LandMarginSigner,
} from "./qsign-land-certificate-fields"
import {
	certificateFirstPageNumber,
	certificateLayoutVersionForNotaryField,
	NOTARY_CERTIFICATE_PURPOSE,
	notaryCertificateFieldGeometry,
	notaryCertificateFieldLabel,
	readNotaryCertificateField,
} from "./qsign-notary-certificate-field"
import { SEAL_FAILED, sealIncidentId } from "./qsign-seal-failure"
import { autoFillFieldIds } from "./qsign-signing.auto-fill"
import {
	isHeldEnpKeystore,
	openValidEnpKeystore,
	unavailableEnpNotarizationHandoff,
	type HeldEnpKeystore,
} from "./qsign-signing.enp"
import { diffPlacedFields } from "./qsign-signing.field-changes"
import {
	closedProjectStatus,
	lockProjectsAfterCeremony,
	readCeremonyLink,
	runSigningTransaction,
	waitSigningDeclineGap,
	waitSigningReplaceGap,
	waitSigningWriteGap,
	type SigningLockOptions,
	type SigningTx,
} from "./qsign-signing.lock"
import {
	FIELDS_CONFIRMATION_REQUIRED_MESSAGE,
	FIELDS_LOCKED_MESSAGE,
	fieldsConfirmationRequired,
	offPageMessage,
	placementAccess,
	placementWindowMessage,
	PLOTTING_INCOMPLETE_MESSAGE,
	PLOTTING_SENT_MESSAGE,
	signatureFieldsComplete,
	signerBindingMessage,
} from "./qsign-signing.placement"
import {
	QSIGN_ATTESTATION,
	QSIGN_ENB_SYNC,
	QSIGN_ENP_HANDOFF,
	QSIGN_NEXT_TURN,
	QSIGN_SIGNER_ACCESS_REVOKED,
	QSIGN_SIGNING_UPDATED,
	QSIGN_STEP_UP,
	type QsignAttestationGate,
	type QsignEnbSync,
	type QsignEnpHandoff,
	type QsignNextTurnNotifier,
	type QsignSignerAccessRevokedNotifier,
	type QsignSigningUpdatedNotifier,
	type QsignStepUp,
} from "./qsign-signing.ports"
import { asStepUpError, stepUpRequiredError } from "./qsign-signing.step-up"

const SIGNED_URL_SECONDS = 300
const backdropLog = new Logger("QsignNotarialBackdrop")
const reassignLog = new Logger("QsignSignerEmailCorrection")
const sealAuditLog = new Logger("QsignSealFailureAudit")
const sealedNotifyLog = new Logger("QsignSealedNotify")
const DECLINED_CONFLICT_MESSAGE = "This signing was declined in Notario.PH by Qlegal."
const MEETING_SIGNING_REQUIRES_SESSION_MESSAGE =
	"Join the live session before signing this document in Notario.PH by Qlegal."

type SignerRef = {
	id: string
	role: SigningFieldInput["role"]
	email: string | null
	userId: string | null
}

type AuthorizedDocument = {
	scope: SigningScope
	fileObjectId: string
	enpUserId: string
	signers: SignerRef[]
}

type PartyDocument = AuthorizedDocument & {
	signingProvider: string | null
	caller: SignerRef
}

/** `enp` for the document's ENP, `secretary` for that ENP's assigned secretary. */
type PlacementActor = "enp" | "secretary"

type PlacementDocument = AuthorizedDocument & { actor: PlacementActor }

/** A ceremony party, or the assigned secretary preparing fields (no signing rights). */
type ViewerDocument = PartyDocument & { secretaryViewer: boolean }

type FieldReviewRow = {
	secretaryEditedAt: Date | null
	secretaryEditedBy: string | null
	confirmedAt: Date | null
	confirmedBy: string | null
}

@Injectable()
export class QsignSigningService {
	constructor(
		private readonly filesService: FilesService,
		@Optional() @Inject(QSIGN_STEP_UP) private readonly stepUp?: QsignStepUp,
		@Optional() @Inject(QSIGN_NEXT_TURN) private readonly nextTurn?: QsignNextTurnNotifier,
		@Optional() @Inject(TRUST_ANCHORS) private readonly anchors?: TrustAnchorStore,
		@Optional() @Inject(QSIGN_ENP_HANDOFF) private readonly enpHandoff?: QsignEnpHandoff,
		@Optional() private readonly notarizedDelivery?: NotarizedPdfDeliveryService,
		@Optional() private readonly enpCustody?: EnpCustodyService,
		@Optional() private readonly kycLogs?: HypervergeKycLogsService,
		@Optional() @Inject(QSIGN_ENB_SYNC) private readonly enbSync?: QsignEnbSync,
		@Optional()
		@Inject(QSIGN_SIGNING_UPDATED)
		private readonly signingUpdated?: QsignSigningUpdatedNotifier,
		@Optional() @Inject(QSIGN_ATTESTATION) private readonly attestation?: QsignAttestationGate,
		@Optional()
		@Inject(QSIGN_SIGNER_ACCESS_REVOKED)
		private readonly accessRevoked?: QsignSignerAccessRevokedNotifier
	) {}

	/**
	 * IEN notarial attestation before ink/complete: meeting documents, and the QuickSign copy
	 * of an IEN document (pre-signed documents are sealed there), where the ENP owes it too.
	 */
	private async assertMeetingAttestation(userId: string, scope: SigningScope): Promise<void> {
		if (!this.attestation) return
		if (scope.kind === "quicksign") {
			await this.attestation.assertBeforeQuicksignSign?.({
				quicksignProjectId: scope.quicksignProjectId,
				signerUserId: userId,
			})
			return
		}
		if (scope.kind !== "meeting") return
		// Persist a missing meeting attestation before the hard gate. Lobby/sessionStorage can
		// look "acked" while `ien_notarial_attestations` was never written (empty docs on enter,
		// or reopening `/qsign-sign` without the meeting dialog). Assent/sign then recover.
		await this.attestation.ensureRecordedForMeetingSign?.({
			appointmentId: scope.appointmentId,
			documentFileObjectId: scope.documentFileObjectId,
			signerUserId: userId,
		})
		await this.attestation.assertBeforeMeetingSign({
			appointmentId: scope.appointmentId,
			documentFileObjectId: scope.documentFileObjectId,
			signerUserId: userId,
		})
	}

	async getSigningDocument(userId: string, scope: SigningScope) {
		const document = await this.loadPlacementViewer(userId, scope)
		let signed: { url: string; expiresInSeconds: number }
		try {
			signed = await this.filesService.getSignedDownloadUrlById(
				document.fileObjectId,
				SIGNED_URL_SECONDS
			)
		} catch {
			throw new ORPCError("NOT_FOUND", { message: "The original PDF is not available." })
		}
		return {
			scope,
			fileObjectId: document.fileObjectId,
			url: signed.url,
			expiresInSeconds: signed.expiresInSeconds,
		}
	}

	async listSigningFields(userId: string, scope: SigningScope): Promise<SigningField[]> {
		const party = await this.loadPlacementViewer(userId, scope)
		if (scope.kind === "meeting") {
			const [project] = await db
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					plotCompletedAt: quicksignProjects.plotCompletedAt,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, scope.appointmentId),
						eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
					)
				)
				.orderBy(desc(quicksignProjects.updatedAt))
				.limit(1)
			if (
				project?.signingProvider === "qsign" &&
				project.plotCompletedAt &&
				(await loadAppointmentSessionMode(db, scope.appointmentId)) === "in_person"
			) {
				const materialized = await materializeQsignFieldsToMeetingScope({
					projectId: project.id,
					appointmentId: scope.appointmentId,
					documentFileObjectId: scope.documentFileObjectId,
					enpUserId: project.enpUserId,
				})
				if (materialized.status === "no_fields") {
					const [existingField] = await db
						.select({ id: signingDocumentFields.id })
						.from(signingDocumentFields)
						.where(
							and(
								eq(signingDocumentFields.appointmentId, scope.appointmentId),
								eq(signingDocumentFields.documentFileObjectId, scope.documentFileObjectId),
								isNull(signingDocumentFields.purpose)
							)
						)
						.limit(1)
					// Pre-signed with every party signed on upload: an ENP-only plot has no
					// hand-placed field by design, so there is nothing lost to reopen.
					const partySlots = existingField
						? []
						: await db
								.select({ role: quicksignSigners.role, signedAt: quicksignSigners.signedAt })
								.from(quicksignSigners)
								.where(eq(quicksignSigners.projectId, project.id))
					if (!existingField && qsignPlotNeedsPartyFields(partySlots)) {
						await db
							.update(quicksignProjects)
							.set({ plotCompletedAt: null, updatedAt: new Date() })
							.where(
								and(
									eq(quicksignProjects.id, project.id),
									isNotNull(quicksignProjects.plotCompletedAt)
								)
							)
						throw new ORPCError("PRECONDITION_FAILED", {
							message:
								"The plotted signature fields for this document were lost. The plot has been reopened; ask the notary to re-plot the document, then reopen this link.",
						})
					}
				}
			}
		}
		const rows = await db.select().from(signingDocumentFields).where(scopeFilter(scope))
		// The ENP and the assigned secretary placing fields see the whole set.
		if (userId === party.enpUserId || party.secretaryViewer) return rows.map(toSigningField)
		const owns = (row: (typeof rows)[number]) => signerOwnsField(scope, party.caller, userId, row)
		if (scope.kind !== "meeting") return rows.filter(owns).map(toSigningField)
		// Meeting signers also see the other parties' fields so they know where everyone
		// signs. Those rows are read-only on the client and every mutation still checks
		// ownership. Another party's ink is only sent once that party has finished
		// signing; until then the row only reports that it is signed.
		const completed = await this.completedMeetingSignerIds(party)
		return rows.map(row =>
			owns(row) ? toSigningField(row) : redactPeerField(toSigningField(row), completed)
		)
	}

	/** Signers whose meeting_signature_requests row is marked signed (they pressed Finish). */
	private async completedMeetingSignerIds(party: PartyDocument): Promise<Set<string>> {
		const requests = await this.meetingRequestRows(db, party)
		return new Set(
			requests.filter(request => request.status === "signed").map(request => request.signerUserId)
		)
	}

	async replaceSigningFields(userId: string, scope: SigningScope, fields: SigningFieldInput[]) {
		// Authorize first: nothing (not even the ENP's notary row) is written for a caller who
		// may not place fields on this document.
		let document = await this.authorize(userId, scope)
		if (scope.kind === "quicksign" && fields.some(field => field.role === "notary")) {
			const notaryId = await this.ensureQuicksignNotarySigner(
				scope.quicksignProjectId,
				document.enpUserId
			)
			// Only the main ENP's notary fields are re-homed (no signer id, a synthetic id, or the
			// main ENP's own row). An additional ENP's field stays on that ENP's row, which the
			// full-plot check (qsignPlotFieldsComplete) requires by id.
			const additionalNotaryIds = new Set(
				document.signers
					.filter(signer => signer.role === "notary" && signer.id !== notaryId)
					.map(signer => signer.id)
			)
			fields = fields.map(field =>
				field.role === "notary" &&
				!(field.quicksignSignerId && additionalNotaryIds.has(field.quicksignSignerId))
					? { ...field, quicksignSignerId: notaryId }
					: field
			)
			// A notary row created just now is not in the roster authorize() loaded.
			if (!document.signers.some(signer => signer.id === notaryId)) {
				document = { ...document, signers: (await this.loadDocument(scope)).signers }
			}
		}
		const preSignedSignerIds = await this.preSignedPartySignerIds(scope)
		for (const field of fields) {
			const message = signerBindingMessage(scope, field, document.signers, preSignedSignerIds)
			if (message) throw new ORPCError("BAD_REQUEST", { message })
		}
		const contentPages = await this.readPageSizes(document.fileObjectId)
		// A Contract Affecting Land certificate page takes the ENP's fields like any other page.
		const pages = fields.some(field => field.page > contentPages.length)
			? [...contentPages, ...(await this.plottableCertificatePages(scope, contentPages.length))]
			: contentPages
		const offPage = offPageMessage(fields, pages)
		if (offPage) throw new ORPCError("BAD_REQUEST", { message: offPage })
		// RON-216: a Certified True Copy's own pages are the unchanged ENB copy. The ENP signs and
		// seals only the Certification of True Copy page, so nothing may be plotted on the copy.
		if (
			scope.kind === "quicksign" &&
			fieldsTouchCtcCopyPages(fields, contentPages.length) &&
			(await isCtcQuicksignProject(db, scope.quicksignProjectId))
		) {
			throw new ORPCError("BAD_REQUEST", { message: CTC_COPY_PAGES_LOCKED_MESSAGE })
		}

		const placedAt = new Date()
		const plotCompletedAt: string | null = null
		let confirmationRequired = false
		const stored = fields.map(field => ({
			id: crypto.randomUUID(),
			...fieldValues(scope, field),
			purpose: null as null,
			signedAt: null,
			signatureValue: null,
			signatureType: null,
			createdAt: placedAt,
			updatedAt: placedAt,
		}))

		await runSigningTransaction(scope, undefined, async tx => {
			// Lock the appointment, then every linked project, before deleting field
			// rows. At READ COMMITTED a DELETE does not see rows another transaction
			// inserts after that DELETE started, so two overlapping replaces would
			// both commit and the union would survive. FEAT-005 takes this same lock
			// before it writes signature_value or signed_at.
			await this.assertCeremonyOpen(tx, scope)
			const appointmentStatus = await this.assertPlacementWindow(tx, scope, document.actor)
			// The ENP+file fallback is not in the ceremony link when appointment_id
			// is null. Lock it after the appointment and the linked projects, then
			// re-read its status before any field, audit, or stamp write.
			const projectId =
				scope.kind === "quicksign"
					? scope.quicksignProjectId
					: await linkedMeetingProjectId(tx, scope, document.enpUserId)
			if (projectId) {
				await lockProjectsAfterCeremony(tx, scope, [projectId])
			}
			if (scope.kind === "quicksign") await assertQuicksignPlotOpen(tx, scope.quicksignProjectId)
			const [signed] = await tx
				.select({ id: signingDocumentFields.id })
				.from(signingDocumentFields)
				.where(signedFieldFilter(scope))
				.limit(1)
			if (signed) {
				// Once any signer has signed, nobody (ENP or secretary) can change the set.
				throw new ORPCError("CONFLICT", { message: FIELDS_LOCKED_MESSAGE })
			}
			await waitSigningReplaceGap()
			// Read the hand-placed set this save replaces, so only real changes are audited.
			const previous = await tx
				.select()
				.from(signingDocumentFields)
				.where(and(scopeFilter(scope), isNull(signingDocumentFields.purpose)))
			// Spare the locked notary certificate slot — replace only hand-placed fields.
			await tx
				.delete(signingDocumentFields)
				.where(and(scopeFilter(scope), isNull(signingDocumentFields.purpose)))
			if (stored.length > 0) {
				await tx.insert(signingDocumentFields).values(stored)
			}
			const auditBase = {
				quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
				appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
				documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
				actorUserId: userId,
				event: "field_placed" as const,
				createdAt: placedAt,
			}
			// Autosave re-sends the whole set; log only fields added, moved or removed.
			// A save that removes every field keeps its single "cleared" row.
			const audits =
				stored.length > 0
					? diffPlacedFields(previous, stored).map(change => ({
							...auditBase,
							metadata: {
								fieldId: change.field.id,
								role: change.field.role,
								type: change.field.type,
								page: change.field.page,
								change: change.kind,
								...(change.kind === "moved"
									? { previousFieldId: change.previous.id, previousPage: change.previous.page }
									: {}),
								actorRole: document.actor,
								appointmentStatus,
							},
						}))
					: previous.length > 0
						? [
								{
									...auditBase,
									metadata: {
										cleared: true,
										count: 0,
										actorRole: document.actor,
										appointmentStatus,
									},
								},
							]
						: []
			if (audits.length > 0) {
				await tx.insert(signingAuditEvents).values(audits)
			}
			// Saving/autosaving fields never completes a plot. The ENP can close the
			// editor with X and continue later; only explicit Complete plotting may
			// advance the project to the signing-session step.

			// A secretary edit (re)opens the ENP review: signing stays closed until
			// the ENP confirms. An ENP edit leaves the review state as it is.
			if (scope.kind === "meeting" && document.actor === "secretary") {
				await tx
					.update(appointmentDocuments)
					.set({
						qsignFieldsSecretaryEditedAt: placedAt,
						qsignFieldsSecretaryEditedBy: userId,
					})
					.where(appointmentDocumentFilter(scope))
				confirmationRequired = true
			} else if (scope.kind === "meeting") {
				confirmationRequired = fieldsConfirmationRequired(
					(await readFieldReview(tx, scope)) ?? emptyFieldReview()
				)
			}
		})

		const locked = await db
			.select()
			.from(signingDocumentFields)
			.where(and(scopeFilter(scope), eq(signingDocumentFields.purpose, NOTARY_CERTIFICATE_PURPOSE)))
		return {
			fields: [
				...locked.map(toSigningField),
				...stored.map(field => toSigningField({ ...field, signedAt: null, purpose: null })),
			],
			plotCompletedAt,
			...(scope.kind === "meeting" ? { fieldsConfirmationRequired: confirmationRequired } : {}),
		}
	}

	/**
	 * Record this signer's electronic consent at the moment they accept it.
	 * A later accept returns the original row. Signing and completion both
	 * refuse until this row exists (QUA-666).
	 */
	async acceptSigningAssent(
		userId: string,
		input: AcceptSigningAssentInput,
		options?: SigningLockOptions
	) {
		const assentVersionId = input.assentVersionId.trim()
		if (!assentVersionId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Accept the electronic signing consent before signing in Notario.PH by Qlegal.",
			})
		}
		const party = await this.loadParty(userId, input.scope)
		const acceptedAt = new Date()
		let result: { acceptedAt: Date; assentVersionId: string; alreadyRecorded: boolean } | undefined
		await runSigningTransaction(input.scope, options, async tx => {
			await this.assertCeremonyOpen(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertScheduleOpen(tx, input.scope, userId)
			if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
			await this.assertSignerTurn(tx, party, userId)
			await this.assertCallerNotCompleted(tx, party, userId)
			const existing = await this.requireRecordedAssent(tx, input.scope, userId).catch(error => {
				if (error instanceof ORPCError && error.code === "BAD_REQUEST") return null
				throw error
			})
			if (existing) {
				result = {
					acceptedAt: existing.createdAt,
					assentVersionId: existing.assentVersionId,
					alreadyRecorded: true,
				}
				return
			}
			await tx.insert(signingAuditEvents).values(
				auditRow(input.scope, userId, "assent_accepted", acceptedAt, {
					assentVersionId,
					clientTimezone: input.clientTimezone ?? null,
					metadata: { role: party.caller.role },
				})
			)
			result = { acceptedAt, assentVersionId, alreadyRecorded: false }
		})
		if (!result) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Accept the electronic signing consent before signing in Notario.PH by Qlegal.",
			})
		}
		// Meeting parties: electronic assent is the last explicit accept before ink. Also persist
		// the notarial attestation when still missing so a lobby/sessionStorage-only ack cannot
		// leave sign blocked after reopen or a skipped lobby document bind.
		if (input.scope.kind === "meeting") {
			await this.attestation?.ensureRecordedForMeetingSign?.({
				appointmentId: input.scope.appointmentId,
				documentFileObjectId: input.scope.documentFileObjectId,
				signerUserId: userId,
			})
		}
		return {
			acceptedAt: result.acceptedAt.toISOString(),
			assentVersionId: result.assentVersionId,
			role: party.caller.role,
			alreadyRecorded: result.alreadyRecorded,
		}
	}

	async signSigningField(
		userId: string,
		input: SignSigningFieldInput,
		options?: SigningLockOptions,
		request?: Request
	): Promise<SigningField> {
		const problem = signatureValueProblem(input.signatureType, input.signatureValue)
		if (problem) throw new ORPCError("BAD_REQUEST", { message: problem })
		const party = await this.loadParty(userId, input.scope)
		await this.assertMeetingAttestation(userId, input.scope)
		const capture = await this.captureSigningFacts(input.scope, userId, request)
		const signedAt = new Date()
		let stored: Parameters<typeof toSigningField>[0] | undefined
		await runSigningTransaction(input.scope, options, async tx => {
			await this.assertCeremonyOpen(tx, input.scope)
			await assertQuicksignCeremonyScopeOpen(tx, input.scope)
			await this.assertMeetingInSessionForSigning(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertFieldsConfirmed(tx, input.scope)
			await this.assertScheduleOpen(tx, input.scope, userId)
			const [field] = await tx
				.select()
				.from(signingDocumentFields)
				.where(and(scopeFilter(input.scope), eq(signingDocumentFields.id, input.fieldId)))
				.limit(1)
			if (!field) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
			if (!signerOwnsField(input.scope, party.caller, userId, field)) {
				throw new ORPCError("FORBIDDEN", {
					message: "You can only sign your own fields in Notario.PH by Qlegal.",
				})
			}
			if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
			await this.assertSignerTurn(tx, party, userId)
			if (field.signedAt || field.signatureValue) {
				throw new ORPCError("CONFLICT", { message: "This field is already signed." })
			}
			await this.requireRecordedAssent(tx, input.scope, userId)
			await waitSigningWriteGap()
			const written = {
				signatureValue: input.signatureValue,
				signatureType: input.signatureType,
				signedAt,
				updatedAt: signedAt,
			}
			await tx
				.update(signingDocumentFields)
				.set(written)
				.where(eq(signingDocumentFields.id, field.id))
			await tx.insert(signingAuditEvents).values(
				auditRow(input.scope, userId, "field_signed", signedAt, {
					clientTimezone: input.clientTimezone ?? null,
					metadata: {
						fieldId: field.id,
						role: field.role,
						type: field.type,
						...fromSavedMetadata(input),
						...capture,
					},
				})
			)
			stored = { ...field, signedAt }
		})
		if (!stored) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
		return toSigningField(stored)
	}

	/**
	 * Turn one of the caller's own placed fields during the ceremony (AD4).
	 *
	 * Allowed before or after the mark is applied, until the caller completes:
	 * the stored rotation is what `loadCeremonySignatures` hands to the merge,
	 * so the sealed PDF draws the mark the way the signer last saw it. Same
	 * ownership, ceremony, schedule and turn checks as {@link signSigningField}.
	 * The notary's locked certificate slot is painted by the certificate
	 * renderer, which does not rotate, so it is refused rather than silently
	 * shown turned in the preview only.
	 *
	 * BC-14: only the notary may rotate. A client (principal or witness) cannot
	 * change the orientation of a plotted signature, so a stray tap on a phone
	 * can no longer turn it and leave the ENP unable to undo it.
	 */
	async rotateSigningField(
		userId: string,
		input: RotateSigningFieldInput,
		options?: SigningLockOptions
	): Promise<SigningField> {
		const party = await this.loadParty(userId, input.scope)
		if (party.caller.role !== "notary") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary can change the orientation of a plotted signature.",
			})
		}
		const rotatedAt = new Date()
		let stored: Parameters<typeof toSigningField>[0] | undefined
		await runSigningTransaction(input.scope, options, async tx => {
			await this.assertCeremonyOpen(tx, input.scope)
			await assertQuicksignCeremonyScopeOpen(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertScheduleOpen(tx, input.scope, userId)
			const [field] = await tx
				.select()
				.from(signingDocumentFields)
				.where(and(scopeFilter(input.scope), eq(signingDocumentFields.id, input.fieldId)))
				.limit(1)
			if (!field) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
			if (!signerOwnsField(input.scope, party.caller, userId, field)) {
				throw new ORPCError("FORBIDDEN", {
					message: "You can only rotate your own fields in Notario.PH by Qlegal.",
				})
			}
			if (field.purpose === NOTARY_CERTIFICATE_PURPOSE) {
				throw new ORPCError("BAD_REQUEST", {
					message: "The notary certificate signature cannot be rotated.",
				})
			}
			if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
			await this.assertSignerTurn(tx, party, userId)
			await this.assertCallerNotCompleted(tx, party, userId)
			if (field.rotation !== input.rotation) {
				await tx
					.update(signingDocumentFields)
					.set({ rotation: input.rotation, updatedAt: rotatedAt })
					.where(eq(signingDocumentFields.id, field.id))
			}
			stored = { ...field, rotation: input.rotation }
		})
		if (!stored) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
		return toSigningField(stored)
	}

	/**
	 * QUA-620: sign every unsigned field the caller owns with one mark. One
	 * assent and one step-up (when the account requires it) cover the batch.
	 * Same checks as {@link signSigningField}; all rows and audits commit in one
	 * transaction, so a failure part way writes nothing. Fields that are already
	 * signed are skipped, so a retry or double click never signs twice.
	 */
	async signAllSigningFields(
		userId: string,
		sessionId: string | null,
		input: SignAllSigningFieldsInput,
		options?: SigningLockOptions,
		request?: Request
	): Promise<SignAllSigningFieldsResult> {
		const problem = signatureValueProblem(input.signatureType, input.signatureValue)
		if (problem) throw new ORPCError("BAD_REQUEST", { message: problem })
		const assentVersionId = input.assentVersionId.trim()
		if (!assentVersionId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Accept the assent statement before signing all fields in Notario.PH by Qlegal.",
			})
		}
		const party = await this.loadParty(userId, input.scope)
		await this.assertMeetingAttestation(userId, input.scope)
		await this.assertStepUp(userId, sessionId, party, input.mfaCode, options)
		const capture = await this.captureSigningFacts(input.scope, userId, request)
		const signedAt = new Date()
		const batchId = crypto.randomUUID()
		let signedRows: Array<Parameters<typeof toSigningField>[0]> = []
		let skippedRows: Array<Parameters<typeof toSigningField>[0]> = []
		await runSigningTransaction(input.scope, options, async tx => {
			signedRows = []
			skippedRows = []
			await this.assertCeremonyOpen(tx, input.scope)
			await assertQuicksignCeremonyScopeOpen(tx, input.scope)
			await this.assertMeetingInSessionForSigning(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertFieldsConfirmed(tx, input.scope)
			await this.assertScheduleOpen(tx, input.scope, userId)
			if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
			await this.assertSignerTurn(tx, party, userId)
			const rows = await tx.select().from(signingDocumentFields).where(scopeFilter(input.scope))
			const mine = rows.filter(row => signerOwnsField(input.scope, party.caller, userId, row))
			if (mine.length === 0) {
				throw new ORPCError("NOT_FOUND", {
					message: "You have no fields to sign on this document.",
				})
			}
			const pending = mine.filter(row => !row.signedAt && !row.signatureValue)
			skippedRows = mine.filter(row => row.signedAt || row.signatureValue)
			if (pending.length === 0) return
			await this.requireRecordedAssent(tx, input.scope, userId)
			await waitSigningWriteGap()
			const audits = await writeFieldMarks(tx, input.scope, userId, pending, {
				signatureType: input.signatureType,
				signatureValue: input.signatureValue,
				clientTimezone: input.clientTimezone ?? null,
				signedAt,
				batchId,
				fromSaved: usedSavedSignature(input),
				capture,
			})
			signedRows = pending.map(field => ({ ...field, signedAt }))
			audits.push(
				auditRow(input.scope, userId, "fields_batch_signed", signedAt, {
					assentVersionId,
					clientTimezone: input.clientTimezone ?? null,
					metadata: {
						batchId,
						role: party.caller.role,
						fieldIds: pending.map(field => field.id),
						count: pending.length,
						assentVersionId,
					},
				})
			)
			await tx.insert(signingAuditEvents).values(audits)
		})
		return {
			batchId: signedRows.length > 0 ? batchId : null,
			signedFieldIds: signedRows.map(row => row.id),
			alreadySignedFieldIds: skippedRows.map(row => row.id),
			fields: [...signedRows, ...skippedRows].map(toSigningField),
		}
	}

	/**
	 * Sign one field the caller owns. When it is the caller's first signature
	 * (or first initials) on the document, the same mark also fills each of
	 * their other unsigned fields of that type, in the same transaction; see
	 * {@link autoFillFieldIds}. Other signers' fields are never touched, and the
	 * locked certificate slot is filled only for the ENP who owns it. Same
	 * checks as {@link signSigningField}: assent and the email code stay on
	 * Complete, which still sees every field.
	 */
	async autoFillSigningFields(
		userId: string,
		input: AutoFillSigningFieldsInput,
		options?: SigningLockOptions,
		request?: Request
	): Promise<AutoFillSigningFieldsResult> {
		const problem = signatureValueProblem(input.signatureType, input.signatureValue)
		if (problem) throw new ORPCError("BAD_REQUEST", { message: problem })
		const party = await this.loadParty(userId, input.scope)
		await this.assertMeetingAttestation(userId, input.scope)
		const capture = await this.captureSigningFacts(input.scope, userId, request)
		const signedAt = new Date()
		const batchId = crypto.randomUUID()
		let signedRows: Array<Parameters<typeof toSigningField>[0]> = []
		await runSigningTransaction(input.scope, options, async tx => {
			signedRows = []
			await this.assertCeremonyOpen(tx, input.scope)
			await assertQuicksignCeremonyScopeOpen(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertFieldsConfirmed(tx, input.scope)
			await this.assertScheduleOpen(tx, input.scope, userId)
			const rows = await tx.select().from(signingDocumentFields).where(scopeFilter(input.scope))
			const target = rows.find(row => row.id === input.fieldId)
			if (!target) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
			if (!signerOwnsField(input.scope, party.caller, userId, target)) {
				throw new ORPCError("FORBIDDEN", {
					message: "You can only sign your own fields in Notario.PH by Qlegal.",
				})
			}
			if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
			await this.assertSignerTurn(tx, party, userId)
			if (target.signedAt || target.signatureValue) {
				throw new ORPCError("CONFLICT", { message: "This field is already signed." })
			}
			await this.requireRecordedAssent(tx, input.scope, userId)
			const own = rows.filter(row => signerOwnsField(input.scope, party.caller, userId, row))
			const ids = autoFillFieldIds({
				target,
				own,
				callerIsNotary: party.caller.role === "notary",
			})
			const byId = new Map(own.map(row => [row.id, row]))
			const marked = ids.flatMap(id => {
				const row = byId.get(id)
				return row ? [row] : []
			})
			await waitSigningWriteGap()
			const audits = await writeFieldMarks(tx, input.scope, userId, marked, {
				signatureType: input.signatureType,
				signatureValue: input.signatureValue,
				clientTimezone: input.clientTimezone ?? null,
				signedAt,
				batchId: marked.length > 1 ? batchId : null,
				autoFilledFrom: marked.length > 1 ? target.id : null,
				fromSaved: usedSavedSignature(input),
				capture,
			})
			await tx.insert(signingAuditEvents).values(audits)
			signedRows = marked.map(field => ({
				...field,
				signedAt,
				signatureValue: input.signatureValue,
				signatureType: input.signatureType,
			}))
		})
		if (signedRows.length === 0) {
			throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
		}
		return {
			batchId: signedRows.length > 1 ? batchId : null,
			signedFieldIds: signedRows.map(row => row.id),
			fields: signedRows.map(toSigningField),
		}
	}

	/**
	 * Per-field redo: clear the caller's mark from one of their own fields so it
	 * can be signed again. Only that field changes. Refused once the caller has
	 * completed, on a closed ceremony, or outside their turn. A field that has no
	 * mark is returned as it is.
	 */
	async clearSigningField(
		userId: string,
		input: ClearSigningFieldInput,
		options?: SigningLockOptions
	): Promise<SigningField> {
		const party = await this.loadParty(userId, input.scope)
		const clearedAt = new Date()
		let stored: Parameters<typeof toSigningField>[0] | undefined
		await runSigningTransaction(input.scope, options, async tx => {
			await this.assertCeremonyOpen(tx, input.scope)
			await assertQuicksignCeremonyScopeOpen(tx, input.scope)
			await this.assertNotaryPresent(tx, party)
			await this.assertScheduleOpen(tx, input.scope, userId)
			const [field] = await tx
				.select()
				.from(signingDocumentFields)
				.where(and(scopeFilter(input.scope), eq(signingDocumentFields.id, input.fieldId)))
				.limit(1)
			if (!field) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
			if (!signerOwnsField(input.scope, party.caller, userId, field)) {
				throw new ORPCError("FORBIDDEN", {
					message: "You can only change your own fields in Notario.PH by Qlegal.",
				})
			}
			await this.assertSignerTurn(tx, party, userId)
			await this.assertCallerNotCompleted(tx, party, userId)
			if (!field.signedAt && !field.signatureValue) {
				stored = field
				return
			}
			await tx
				.update(signingDocumentFields)
				.set({ signatureValue: null, signatureType: null, signedAt: null, updatedAt: clearedAt })
				.where(eq(signingDocumentFields.id, field.id))
			await tx.insert(signingAuditEvents).values(
				auditRow(input.scope, userId, "field_cleared", clearedAt, {
					metadata: { fieldId: field.id, role: field.role, type: field.type },
				})
			)
			stored = { ...field, signedAt: null, signatureValue: null }
		})
		if (!stored) throw new ORPCError("NOT_FOUND", { message: "Signing field not found." })
		return toSigningField(stored)
	}

	async completeSigning(
		userId: string,
		sessionId: string | null,
		input: CompleteSigningInput,
		options?: SigningLockOptions,
		request?: Request
	) {
		const party = await this.loadParty(userId, input.scope)
		await this.assertMeetingAttestation(userId, input.scope)
		await this.assertStepUp(userId, sessionId, party, input.mfaCode, options)
		const capture = await this.captureSigningFacts(input.scope, userId, request)
		const assentVersionId = input.assentVersionId?.trim()
		if (!assentVersionId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Accept the assent statement before completing in Notario.PH by Qlegal.",
			})
		}
		// Managed custody first: the platform issues and holds the ENP's signing
		// certificate, so completion needs no upload. The .p12 path stays as the
		// fallback for deployments without custody configured.
		let custodyHeld: HeldEnpKeystore | undefined
		if (party.caller.role === "notary" && (!input.p12Base64 || !input.passphrase)) {
			custodyHeld = (await this.enpCustody?.heldKeystoreFor(userId)) ?? undefined
			if (!custodyHeld) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"The ENP certificate and passphrase are required to complete in Notario.PH by Qlegal.",
				})
			}
		}
		// QUA-659: the next-signer invite round runs after the commit and refuses without a
		// fresh ENP signing location. Refuse here, before anything is written, so a 400 means
		// nothing was committed. This read uses the pool and no transaction is open yet.
		if (party.caller.role !== "notary" && this.nextTurn?.assertEnpLocationReadyForInvites) {
			for (const projectId of (await readCeremonyLink(db, input.scope)).projectIds) {
				await this.nextTurn.assertEnpLocationReadyForInvites(projectId)
			}
		}
		const signedAt = new Date()
		const secrets = secretValues(input.passphrase, input.p12Base64)
		const handoff: QsignEnpHandoff = this.enpHandoff ?? unavailableEnpNotarizationHandoff
		let held: HeldEnpKeystore | undefined
		// What the seal went out without. A lock retry runs the callback again and overwrites it.
		let frameSkips: FrameSkipReport[] = []
		// Pool work the seal needs, done with no connection held and no locks taken (QUA-633).
		const prepared =
			party.caller.role === "notary"
				? await handoff.prepare?.(input.scope).catch(() => undefined)
				: undefined
		// A file that cannot be sealed (over a cap, encrypted, unreadable) is refused here, before
		// any lock is taken, so it never queues behind or in front of another document.
		if (prepared?.refusal) throw prepared.refusal
		try {
			await runSigningTransaction(input.scope, options, async tx => {
				frameSkips = []
				await this.assertCeremonyOpen(tx, input.scope)
				await assertQuicksignCeremonyScopeOpen(tx, input.scope)
				await this.assertNotaryPresent(tx, party)
				await this.assertScheduleOpen(tx, input.scope, userId)
				if (party.caller.role === "notary") await this.assertNotaryLast(tx, party)
				await this.assertSignerTurn(tx, party, userId)
				await this.assertOwnFieldsSigned(tx, party, userId)
				await this.requireRecordedAssent(tx, input.scope, userId)
				if (party.caller.role === "notary" && input.p12Base64 && input.passphrase) {
					// A lock retry opens a new keystore. Drop the previous one first.
					held?.release()
					held = undefined
					const opened = await openValidEnpKeystore(input.p12Base64, input.passphrase, this.anchors)
					if (isHeldEnpKeystore(opened)) held = opened
				} else if (party.caller.role === "notary" && custodyHeld) {
					// Custodied material is retry-safe: release is a no-op and the
					// private key only exists as ciphertext until sign().
					held = custodyHeld
				}
				const persistCeremony = async () => {
					await this.markSignerSigned(tx, party, userId, signedAt)
					const audits = [
						auditRow(input.scope, userId, "completed", signedAt, {
							metadata: { role: party.caller.role, ...capture },
						}),
					]
					assertNoSecrets(audits, secrets)
					await tx.insert(signingAuditEvents).values(audits)
				}
				if (party.caller.role === "notary") {
					// The seal runs in this transaction. A throw rolls the notary
					// signature, the sealed file, and the ceremony audits back with it.
					// Complete stays retryable. seal_failed is written after that
					// rollback, on the pool, so the incident survives.
					const sealed = await handoff.complete(
						{
							tx,
							scope: input.scope,
							signingProvider: party.signingProvider,
							actorUserId: userId,
							signedAt,
							prepared,
						},
						persistCeremony,
						held
					)
					frameSkips = sealed?.frameSkips ?? []
				} else {
					await persistCeremony()
				}
			})
		} catch (error) {
			await recordSealFailedAudit(input.scope, userId, error)
			throw error
		} finally {
			held?.release()
			held = undefined
		}
		if (party.caller.role === "notary") {
			await this.scheduleNotarizedDelivery(input.scope)
		}
		if (party.caller.role !== "notary") {
			const projectIds = (await readCeremonyLink(db, input.scope)).projectIds
			for (const projectId of projectIds) {
				await this.nextTurn?.sendSequentialIenInvitesIfDue(projectId)
			}
		}
		await this.syncMeetingEnbAfterComplete(input.scope)
		await this.notifySigningUpdated(input.scope)
		if (party.caller.role === "notary") {
			// RON-151: the seal committed; let listeners (CTC release) react now. Best effort, the
			// document-review cron sweeps anything missed.
			try {
				await notifyQuicksignSealed((await readCeremonyLink(db, input.scope)).projectIds)
			} catch (error) {
				sealedNotifyLog.warn(
					`quicksign sealed notify failed: ${
						error instanceof Error ? error.message : String(error)
					}`.slice(0, 280)
				)
			}
		}
		return {
			signedAt: signedAt.toISOString(),
			role: party.caller.role,
			assentVersionId,
			frameSkips,
		}
	}

	/** The turn just moved: tell the meeting so every open card refetches its roster. */
	private async notifySigningUpdated(scope: SigningScope): Promise<void> {
		if (!this.signingUpdated) return
		try {
			const target = await this.meetingTarget(db, scope)
			if (!target) return
			await this.signingUpdated.emitMeetingSigningUpdated(
				target.appointmentId,
				target.documentFileObjectId
			)
		} catch {
			// The completion already committed. Cards still refresh on focus and reload.
		}
	}

	/**
	 * Parity with DocOnChain: after meeting Complete, copy qsign ink onto ENB rows when the
	 * notarial book is open (or try auto-record after ENP seal once all parties finished).
	 */
	private async syncMeetingEnbAfterComplete(scope: SigningScope): Promise<void> {
		if (scope.kind !== "meeting" || !this.enbSync) return
		try {
			await this.enbSync.syncProgressiveEnbAfterDocumentSigning(
				scope.appointmentId,
				scope.documentFileObjectId
			)
			await this.enbSync.autoRecordDoconchainEnbSignaturesIfDocumentComplete(scope.appointmentId)
		} catch {
			// Document Complete already committed. ENB can retry via Complete notarization.
		}
	}

	/** After the signing transaction commits. Does not run inside the parent-row lock. */
	private async scheduleNotarizedDelivery(scope: SigningScope) {
		if (!this.notarizedDelivery) return
		try {
			const link = await readCeremonyLink(db, scope)
			const ids =
				scope.kind === "quicksign"
					? [...new Set([scope.quicksignProjectId, ...link.projectIds])]
					: link.projectIds
			for (const projectId of ids) {
				this.notarizedDelivery.scheduleDeliveryForQuicksignProject(projectId)
			}
		} catch {
			// The package is already stored. Delivery can be retried from the project.
		}
	}

	async declineSigning(userId: string, input: DeclineSigningInput) {
		const party = await this.loadParty(userId, input.scope)
		const now = new Date()
		const reason = input.reason.trim()
		let projectIds: string[] = []
		await runSigningTransaction(input.scope, undefined, async tx => {
			await this.assertCeremonyOpen(tx, input.scope)
			const link = await readCeremonyLink(tx, input.scope)
			projectIds = link.projectIds
			// Meeting requests only store pending | signed. The appointment status
			// is the terminal declined state. A linked QuickSign decline sets it
			// under the appointment lock taken above. An unlinked project has no
			// appointment id and does not update one.
			if (link.appointmentId) {
				await tx
					.update(appointments)
					.set({ status: "declined", declineReason: reason, updatedAt: now })
					.where(eq(appointments.id, link.appointmentId))
			}
			for (const projectId of link.projectIds) {
				await this.cancelQuicksignProject(tx, projectId, reason, now)
			}
			await tx.insert(signingAuditEvents).values(
				auditRow(input.scope, userId, "declined", now, {
					metadata: { reason, role: party.caller.role },
				})
			)
			await waitSigningDeclineGap()
		})
		if (projectIds.length > 0) {
			await cancelIenReviewRequestsForProjects(projectIds, { reason, now })
		}
		return { declined: true as const }
	}

	private async authorize(userId: string, scope: SigningScope): Promise<PlacementDocument> {
		const document = await this.loadDocument(scope)
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const base = {
			userId,
			email: user?.email ?? null,
			enpUserId: document.enpUserId,
			signers: document.signers,
			scopeKind: scope.kind,
		}
		let access = placementAccess(base)
		// Only a caller who is neither the ENP nor a signer costs the secretary lookup.
		if (access === "forbidden" && scope.kind === "meeting") {
			access = placementAccess({
				...base,
				isAssignedSecretary: await secretaryCanActForEnp(userId, document.enpUserId),
			})
		}
		if (access === "signer") {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Signers cannot place fields. Only the owning ENP can do that in Notario.PH by Qlegal.",
			})
		}
		if (access === "forbidden") {
			throw new ORPCError("FORBIDDEN", {
				message:
					scope.kind === "meeting"
						? "Only the ENP who owns this document or their assigned secretary can place fields."
						: "Only the ENP who owns this document can place fields.",
			})
		}
		if (document.signingProvider !== "qsign") {
			throw new ORPCError("CONFLICT", {
				message: "This document is not using in-house signing in Notario.PH by Qlegal.",
			})
		}
		return { ...document, actor: access === "secretary" ? "secretary" : "enp" }
	}

	/**
	 * {@link loadParty}, or the ENP's assigned secretary on a meeting document so they
	 * can open the placement editor. The secretary gets read access only: every sign
	 * path still goes through `loadParty`, which refuses them.
	 */
	private async loadPlacementViewer(userId: string, scope: SigningScope): Promise<ViewerDocument> {
		try {
			return { ...(await this.loadParty(userId, scope)), secretaryViewer: false }
		} catch (error) {
			if (!(error instanceof ORPCError) || error.code !== "FORBIDDEN" || scope.kind !== "meeting") {
				throw error
			}
			const document = await this.loadDocument(scope)
			if (!(await secretaryCanActForEnp(userId, document.enpUserId))) throw error
			return {
				...document,
				// Never matches a field: secretaries own no fields on the document.
				caller: { id: `secretary:${userId}`, role: "notary", email: null, userId: null },
				secretaryViewer: true,
			}
		}
	}

	/**
	 * Meeting documents only change fields while the appointment is open. A secretary
	 * places them when the booking is confirmed (pre-session) or in session. The ENP is
	 * refused only once the appointment has ended, been declined or cancelled, so the
	 * existing live flows are untouched. Returns the status for the audit trail.
	 */
	private async assertPlacementWindow(
		tx: SigningTx,
		scope: SigningScope,
		actor: PlacementActor
	): Promise<string | null> {
		if (scope.kind !== "meeting") return null
		if (await this.placementSent(tx, scope))
			throw new ORPCError("CONFLICT", { message: PLOTTING_SENT_MESSAGE })
		const [appointment] = await tx
			.select({ status: appointments.status })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		const status = appointment?.status ?? null
		const closed = status === "ended" || status === "declined" || status === "cancelled"
		const message = actor === "secretary" || closed ? placementWindowMessage(status) : null
		if (message) throw new ORPCError("CONFLICT", { message })
		return status
	}

	private async placementSent(
		reader: Pick<typeof db, "select">,
		scope: SigningScope
	): Promise<boolean> {
		if (scope.kind !== "meeting") return false
		const [appointment] = await reader
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		if (!appointment) return false
		const projectId = await linkedMeetingProjectId(reader, scope, appointment.enpUserId)
		if (!projectId) return false
		const [project] = await reader
			.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		return Boolean(project?.plotCompletedAt)
	}

	async completeFieldPlacement(userId: string, scope: SigningScope): Promise<FieldPlacementStatus> {
		const document = await this.authorize(userId, scope)
		if (scope.kind !== "meeting" || document.actor !== "enp") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP can send meeting fields for signing.",
			})
		}
		const preSigned = await this.preSignedPartySignerIds(scope)
		const result = await runSigningTransaction(scope, undefined, async tx => {
			await this.assertCeremonyOpen(tx, scope)
			await this.assertPlacementWindow(tx, scope, document.actor)
			const fields = await tx.select().from(signingDocumentFields).where(scopeFilter(scope))
			if (!signatureFieldsComplete(document.signers, fields, preSigned, scope)) {
				throw new ORPCError("BAD_REQUEST", { message: PLOTTING_INCOMPLETE_MESSAGE })
			}
			await this.assertFieldsConfirmed(tx, scope, true)
			const projectId = await linkedMeetingProjectId(tx, scope, document.enpUserId)
			if (!projectId)
				throw new ORPCError("CONFLICT", {
					message: "Set up this document's signing project first.",
				})
			await lockProjectsAfterCeremony(tx, scope, [projectId])
			const now = new Date()
			await tx
				.update(quicksignProjects)
				.set({ plotCompletedAt: now, updatedAt: now })
				.where(eq(quicksignProjects.id, projectId))
			return this.placementStatusFor(tx, scope, document.actor)
		})
		await this.notifySigningUpdated(scope)
		return result
	}

	/** Signers cannot sign a meeting document while secretary-placed fields await the ENP. */
	private async assertFieldsConfirmed(tx: SigningTx, scope: SigningScope, allowDraft = false) {
		if (scope.kind !== "meeting") return
		const review = await readFieldReview(tx, scope)
		if (review && fieldsConfirmationRequired(review)) {
			throw new ORPCError("CONFLICT", { message: FIELDS_CONFIRMATION_REQUIRED_MESSAGE })
		}
		if (!allowDraft && !(await this.placementSent(tx, scope)))
			throw new ORPCError("CONFLICT", { message: PLOTTING_INCOMPLETE_MESSAGE })
	}

	/**
	 * Placement state for the editor, the pre-session Plot entry points and the
	 * signer gate. Readable by the ENP, the assigned secretary and the signers.
	 */
	async getFieldPlacementStatus(
		userId: string,
		scope: SigningScope
	): Promise<FieldPlacementStatus> {
		const viewer = await this.loadPlacementViewer(userId, scope)
		const actor: PlacementActor | null =
			userId === viewer.enpUserId ? "enp" : viewer.secretaryViewer ? "secretary" : null
		return this.placementStatusFor(db, scope, actor)
	}

	/**
	 * The ENP confirms the signer fields their secretary placed or changed. Signing
	 * opens to signers only after this. A no-op (and no audit row) when nothing is
	 * waiting for review.
	 */
	async confirmSigningFields(userId: string, scope: SigningScope): Promise<FieldPlacementStatus> {
		if (scope.kind !== "meeting") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only meeting documents need the ENP to confirm their fields.",
			})
		}
		const document = await this.loadDocument(scope)
		if (userId !== document.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the ENP who owns this document can confirm its signature fields.",
			})
		}
		if (document.signingProvider !== "qsign") {
			throw new ORPCError("CONFLICT", {
				message: "This document is not using in-house signing in Notario.PH by Qlegal.",
			})
		}
		const confirmedAt = new Date()
		const status = await runSigningTransaction(scope, undefined, async tx => {
			await this.assertCeremonyOpen(tx, scope)
			await this.assertPlacementWindow(tx, scope, "enp")
			const review = await readFieldReview(tx, scope)
			if (review && fieldsConfirmationRequired(review)) {
				const fieldCount = await countPlacedFields(tx, scope)
				await tx
					.update(appointmentDocuments)
					.set({ qsignFieldsConfirmedAt: confirmedAt, qsignFieldsConfirmedBy: userId })
					.where(appointmentDocumentFilter(scope))
				await tx.insert(signingAuditEvents).values({
					quicksignProjectId: null,
					appointmentId: scope.appointmentId,
					documentFileObjectId: scope.documentFileObjectId,
					actorUserId: userId,
					event: "fields_confirmed" as const,
					metadata: {
						actorRole: "enp",
						fieldCount,
						secretaryEditedAt: review.secretaryEditedAt?.toISOString() ?? null,
						secretaryEditedBy: review.secretaryEditedBy,
					},
					createdAt: confirmedAt,
				})
			}
			return this.placementStatusFor(tx, scope, "enp")
		})
		// Signing opens to signers once the ENP confirms, so every open card (and the compact
		// Sign tab / "Your turn to sign" banner) re-reads its placement status.
		await this.notifySigningUpdated(scope)
		return status
	}

	private async placementStatusFor(
		reader: Pick<typeof db, "select">,
		scope: SigningScope,
		actor: PlacementActor | null
	): Promise<FieldPlacementStatus> {
		const [signed] = await reader
			.select({ id: signingDocumentFields.id })
			.from(signingDocumentFields)
			.where(signedFieldFilter(scope))
			.limit(1)
		const sent = await this.placementSent(reader, scope)
		const locked = Boolean(signed) || sent
		const fieldCount = await countPlacedFields(reader, scope)
		let appointmentStatus: string | null = null
		let review: FieldReviewRow = emptyFieldReview()
		if (scope.kind === "meeting") {
			const [appointment] = await reader
				.select({ status: appointments.status })
				.from(appointments)
				.where(eq(appointments.id, scope.appointmentId))
				.limit(1)
			appointmentStatus = appointment?.status ?? null
			review = (await readFieldReview(reader, scope)) ?? review
		}
		let blockedReason: string | null = null
		if (!actor) {
			blockedReason = "Only the ENP or their assigned secretary can place signature fields."
		} else if (locked) {
			blockedReason = sent ? PLOTTING_SENT_MESSAGE : FIELDS_LOCKED_MESSAGE
		} else if (scope.kind === "meeting") {
			const closed =
				appointmentStatus === "ended" ||
				appointmentStatus === "declined" ||
				appointmentStatus === "cancelled"
			blockedReason =
				actor === "secretary" || closed ? placementWindowMessage(appointmentStatus) : null
		}
		const names = await loadSignerDisplayNames(
			[review.secretaryEditedBy, review.confirmedBy].filter((id): id is string => Boolean(id)),
			reader
		)
		const person = (id: string | null) => (id ? { userId: id, name: names.get(id) ?? null } : null)
		return {
			canPlace: blockedReason === null,
			actor,
			blockedReason,
			locked,
			appointmentStatus,
			fieldCount,
			confirmationRequired: fieldsConfirmationRequired(review),
			secretaryEditedAt: review.secretaryEditedAt?.toISOString() ?? null,
			secretaryEditedBy: person(review.secretaryEditedBy),
			confirmedAt: review.confirmedAt?.toISOString() ?? null,
			confirmedBy: person(review.confirmedBy),
		}
	}

	/**
	 * QSign pre-signed documents: signer ids (QuickSign signer or meeting request) of the
	 * parties who already signed the uploaded PDF. The pre-signed flow stamps them signed
	 * before any field exists, and placement is frozen once a live field is signed, so a
	 * signed non-notary party here is always one from the upload. DocOnChain and live
	 * documents return an empty set.
	 */
	private async preSignedPartySignerIds(scope: SigningScope): Promise<Set<string>> {
		const projectFilter =
			scope.kind === "quicksign"
				? eq(quicksignProjects.id, scope.quicksignProjectId)
				: and(
						eq(quicksignProjects.appointmentId, scope.appointmentId),
						eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
					)
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				signingMode: quicksignProjects.signingMode,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(projectFilter)
			.orderBy(desc(quicksignProjects.updatedAt))
			.limit(1)
		if (project?.signingMode !== "pre_signed" || project.signingProvider !== "qsign") {
			return new Set()
		}
		if (scope.kind === "quicksign") {
			const rows = await db
				.select({ id: quicksignSigners.id, role: quicksignSigners.role })
				.from(quicksignSigners)
				.where(
					and(eq(quicksignSigners.projectId, project.id), isNotNull(quicksignSigners.signedAt))
				)
			return new Set(rows.filter(row => row.role !== "notary").map(row => row.id))
		}
		const requests = await db
			.select({
				id: meetingSignatureRequests.id,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, scope.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, scope.documentFileObjectId)
				)
			)
		return new Set(
			requests
				.filter(row => row.signerRole !== "notary" && row.status === "signed")
				.map(row => row.id)
		)
	}

	private async loadDocument(
		scope: SigningScope
	): Promise<AuthorizedDocument & { signingProvider: string | null }> {
		if (scope.kind === "quicksign") {
			const [project] = await db
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, scope.quicksignProjectId))
				.limit(1)
			if (!project) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
			const signers = await db
				.select({
					id: quicksignSigners.id,
					role: quicksignSigners.role,
					email: quicksignSigners.email,
					userId: quicksignSigners.userId,
				})
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
			return {
				scope,
				fileObjectId: project.documentFileObjectId,
				enpUserId: project.enpUserId,
				signingProvider: project.signingProvider,
				signers: signers.map(signer => ({
					id: signer.id,
					role: signer.role,
					email: signer.email,
					userId: signer.userId ?? null,
				})),
			}
		}

		const [appointment] = await db
			.select({ id: appointments.id, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		if (!appointment) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		const requests = await db
			.select({
				id: meetingSignatureRequests.id,
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingProvider: meetingSignatureRequests.signingProvider,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, scope.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, scope.documentFileObjectId)
				)
			)
		if (requests.length === 0) {
			throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		}
		const providers = new Set(requests.map(request => request.signingProvider))
		const signingProvider = providers.size === 1 ? requests[0]!.signingProvider : "mixed"
		return {
			scope,
			fileObjectId: scope.documentFileObjectId,
			enpUserId: appointment.enpUserId,
			signingProvider,
			signers: requests.map(request => ({
				id: request.id,
				role: request.signerRole,
				email: null,
				userId: request.signerUserId,
			})),
		}
	}

	/**
	 * T-012: shares the project load's advisory-locked ensure, so a field replace racing the
	 * first project load never inserts a second notary row for the main ENP.
	 */
	private async ensureQuicksignNotarySigner(projectId: string, enpUserId: string): Promise<string> {
		const id = await ensureQsignNotarySignerRow(projectId, enpUserId)
		if (!id) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required." })
		}
		return id
	}

	private async loadParty(userId: string, scope: SigningScope): Promise<PartyDocument> {
		const document = await this.loadDocument(scope)
		if (document.signingProvider !== "qsign") {
			throw new ORPCError("CONFLICT", {
				message: "This document is not using in-house signing in Notario.PH by Qlegal.",
			})
		}
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const caller = resolveCaller(userId, user?.email ?? null, document)
		if (!caller) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only a signer on this document can do that in Notario.PH by Qlegal.",
			})
		}
		return { ...document, caller }
	}

	private async assertStepUp(
		userId: string,
		sessionId: string | null,
		party: PartyDocument,
		mfaCode: string | undefined,
		options?: SigningLockOptions
	) {
		if (!this.stepUp) return
		if (!sessionId) throw stepUpRequiredError()
		const status = await this.stepUp.getStatus({ userId, sessionId })
		if (!status.enabled || status.mfaVerified) return
		if (!mfaCode) throw stepUpRequiredError()
		const scope = party.scope
		// A closed ceremony or an absent notary returns 409 before verifyOtp, so a valid
		// code is not consumed.
		await runSigningTransaction(scope, options, async tx => {
			await this.assertCeremonyOpen(tx, scope)
			await this.assertNotaryPresent(tx, party)
		})
		try {
			await this.stepUp.verifyOtp({ userId, sessionId, otp: mfaCode })
		} catch (error) {
			throw asStepUpError(error)
		}
	}

	/**
	 * Remote meeting documents: signers other than the notary act only while the
	 * meeting's ENP is connected to the session. Under the Rules on Electronic
	 * Notarization (A.M. No. 24-10-14-SC), REN parties appear before the ENP through
	 * videoconferencing, and a jurat must be signed in the ENP's presence. Applies to
	 * every notarization type. When the ENP leaves, signing pauses until they rejoin;
	 * signatures already saved stay. The notary, standalone QuickSign (IEN) documents
	 * and in-person sessions (no video room) are not gated. Field placement and
	 * confirmation before the session are not signing and are not gated.
	 */
	private async assertNotaryPresent(tx: SigningTx, party: PartyDocument) {
		const scope = party.scope
		if (scope.kind !== "meeting") return
		if (party.caller.role === "notary") return
		if (party.caller.userId && party.caller.userId === party.enpUserId) return
		const [appointment] = await tx
			.select({ sessionMode: appointments.sessionMode })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		if (!appointment || !sessionUsesVideoMeeting(appointment.sessionMode)) return
		if (await isEnpPresentInMeeting(tx, scope.appointmentId, party.enpUserId)) return
		throw new ORPCError("CONFLICT", {
			message: NOTARY_NOT_PRESENT_MESSAGE,
			data: NotaryNotPresentErrorDataSchema.parse({ code: "NOTARY_NOT_PRESENT" }),
		})
	}

	/**
	 * Meeting REN/IEN: ink may only be applied after the booking is live.
	 * Field placement / confirmation stay open while confirmed (pre-session).
	 * Standalone QuickSign projects are unchanged.
	 */
	/**
	 * Correct a mistyped principal's or witness's email, and revoke the previous
	 * recipient in the same transaction (QUA-711).
	 *
	 * The `quicksign_signers` slot is kept, because `signing_document_fields`
	 * points at it and the routing order hangs off `sequence_order`: only the
	 * address changes. Revocation is what the rest of the work buys. `user_id` is
	 * cleared so a stale account cannot match `resolveCaller`, the access
	 * generation is bumped and the invite hash replaced so every token issued to
	 * the old address stops verifying, and a pending `meeting_signature_requests`
	 * row for the old user is dropped so they are no longer a signer on the
	 * linked document.
	 *
	 * Consent and identity do not travel with the slot: `requireRecordedAssent`
	 * and the IEN attestation gate both key on `actor_user_id` / `signer_user_id`,
	 * so the new person has to accept and attest for themselves. Append-only
	 * `signing_audit_events` history is never deleted — the correction is recorded
	 * as one more row.
	 *
	 * Returns the raw invite token exactly once. Callers must not log it.
	 */
	async reassignSignerEmail(
		input: {
			quicksignProjectId: string
			recipientId: string
			newEmail: string
			reason?: string | null
		},
		actorUserId: string,
		options?: SigningLockOptions
	): Promise<{
		recipientId: string
		oldEmail: string
		newEmail: string
		accessGeneration: number
		/** Returned once, to the caller that made the correction. Never log this. */
		inviteToken: string
		appointmentId: string | null
		documentFileObjectId: string
		documentTitle: string
		recipientName: string
		enpName: string
	}> {
		const scope: SigningScope = {
			kind: "quicksign",
			quicksignProjectId: input.quicksignProjectId,
		}
		const now = new Date()
		const committed = await runSigningTransaction(scope, options, async tx => {
			const [project] = await tx
				.select({
					id: quicksignProjects.id,
					enpUserId: quicksignProjects.enpUserId,
					status: quicksignProjects.status,
					signingProvider: quicksignProjects.signingProvider,
					appointmentId: quicksignProjects.appointmentId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					title: quicksignProjects.title,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, input.quicksignProjectId))
				.limit(1)
			if (!project) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })

			// The slot is locked for the rest of the transaction, so a concurrent sign
			// either commits first (and this refuses as ALREADY_SIGNED) or waits here
			// and then fails its own authorization under the cleared user_id.
			const slots = await tx
				.select({
					id: quicksignSigners.id,
					role: quicksignSigners.role,
					email: quicksignSigners.email,
					userId: quicksignSigners.userId,
					firstName: quicksignSigners.firstName,
					lastName: quicksignSigners.lastName,
					signedAt: quicksignSigners.signedAt,
					accessGeneration: quicksignSigners.accessGeneration,
				})
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
				.orderBy(asc(quicksignSigners.id))
				.for("update")
			const recipient = slots.find(slot => slot.id === input.recipientId) ?? null

			const isOwningEnp = actorUserId === project.enpUserId
			const isAssignedSecretary = isOwningEnp
				? false
				: await secretaryCanActForEnp(actorUserId, project.enpUserId)

			// Ink already applied under this slot, by either ownership form. The slot's
			// own `signed_at` only lands at Complete, so this is the earlier signal.
			const signedFieldOwners = [
				...(recipient ? [eq(signingDocumentFields.quicksignSignerId, recipient.id)] : []),
				...(recipient?.userId ? [eq(signingDocumentFields.signerUserId, recipient.userId)] : []),
			]
			const signedFields = signedFieldOwners.length
				? await tx
						.select({ id: signingDocumentFields.id })
						.from(signingDocumentFields)
						.where(
							and(
								or(...signedFieldOwners),
								isNotNull(signingDocumentFields.signedAt),
								project.appointmentId
									? or(
											eq(signingDocumentFields.quicksignProjectId, project.id),
											and(
												eq(signingDocumentFields.appointmentId, project.appointmentId),
												eq(signingDocumentFields.documentFileObjectId, project.documentFileObjectId)
											)
										)
									: eq(signingDocumentFields.quicksignProjectId, project.id)
							)
						)
						.limit(1)
				: []

			let ceremonyClosed = false
			let meetingSigned = false
			if (project.appointmentId) {
				const [appointment] = await tx
					.select({ status: appointments.status })
					.from(appointments)
					.where(eq(appointments.id, project.appointmentId))
					.limit(1)
				const status = appointment?.status
				ceremonyClosed =
					!appointment || status === "declined" || status === "cancelled" || status === "ended"
				if (recipient?.userId) {
					const requests = await tx
						.select({ status: meetingSignatureRequests.status })
						.from(meetingSignatureRequests)
						.where(
							and(
								eq(meetingSignatureRequests.appointmentId, project.appointmentId),
								eq(meetingSignatureRequests.documentFileObjectId, project.documentFileObjectId),
								eq(meetingSignatureRequests.signerUserId, recipient.userId)
							)
						)
					meetingSigned = requests.some(request => request.status === "signed")
				}
			}

			const refusal = signerEmailReassignRefusal({
				project: { signingProvider: project.signingProvider, status: project.status },
				ceremonyClosed,
				recipient,
				meetingSigned,
				hasSignedFields: signedFields.length > 0,
				otherEmails: slots.filter(slot => slot.id !== input.recipientId).map(slot => slot.email),
				newEmail: input.newEmail,
				actor: { isOwningEnp, isAssignedSecretary },
			})
			if (refusal) throw reassignRefusalError(refusal)
			// `signerEmailReassignRefusal` returned null, so the slot exists and is unsigned.
			const slot = recipient!

			const [enp] = await tx
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, project.enpUserId))
				.limit(1)
			const enpName = enp?.name

			const newEmail = normalizeSignerEmail(input.newEmail)
			const accessGeneration = slot.accessGeneration + 1
			const invite = mintSignerInviteToken(
				{
					recipientId: slot.id,
					projectId: project.id,
					email: newEmail,
					accessGeneration,
				},
				now
			)
			await tx
				.update(quicksignSigners)
				.set({
					email: newEmail,
					// The new address may have no account yet. Leaving the old one linked
					// would keep that user as the slot owner in `resolveCaller`.
					userId: null,
					accessGeneration,
					inviteTokenHash: invite.hash,
					inviteTokenIssuedAt: invite.issuedAt,
					updatedAt: now,
				})
				.where(eq(quicksignSigners.id, slot.id))

			if (project.appointmentId && slot.userId) {
				// Meeting-scope fields are owned by `signer_user_id`. Park this slot's
				// unsigned placements on `quicksign_signer_id` (the xor check allows
				// either side) so they survive until the new signer is linked.
				await tx
					.update(signingDocumentFields)
					.set({ signerUserId: null, quicksignSignerId: slot.id, updatedAt: now })
					.where(
						and(
							eq(signingDocumentFields.appointmentId, project.appointmentId),
							eq(signingDocumentFields.documentFileObjectId, project.documentFileObjectId),
							eq(signingDocumentFields.signerUserId, slot.userId),
							isNull(signingDocumentFields.signedAt)
						)
					)
				// The old user must stop being a signer on this document. Only the
				// pending row goes; a signed one would have refused above.
				await tx
					.delete(meetingSignatureRequests)
					.where(
						and(
							eq(meetingSignatureRequests.appointmentId, project.appointmentId),
							eq(meetingSignatureRequests.documentFileObjectId, project.documentFileObjectId),
							eq(meetingSignatureRequests.signerUserId, slot.userId),
							eq(meetingSignatureRequests.status, "pending")
						)
					)
			}

			const reason = input.reason?.trim()
			await tx.insert(signingAuditEvents).values(
				auditRow(scope, actorUserId, "signer_email_corrected", now, {
					metadata: {
						recipientId: slot.id,
						oldEmail: normalizeSignerEmail(slot.email),
						newEmail,
						role: slot.role,
						accessGeneration,
						revokedUserId: slot.userId,
						actor: isOwningEnp ? "enp" : "secretary",
						...(reason ? { reason } : {}),
					},
				})
			)

			return {
				recipientId: slot.id,
				oldEmail: normalizeSignerEmail(slot.email),
				newEmail,
				accessGeneration,
				inviteToken: invite.token,
				revokedUserId: slot.userId,
				appointmentId: project.appointmentId,
				documentFileObjectId: project.documentFileObjectId,
				// What the two notices need to address the reader (QUA-715). The name is
				// the one the ENP typed onto the slot, which both addresses already know.
				documentTitle: project.title,
				recipientName: `${slot.firstName} ${slot.lastName}`.trim() || newEmail,
				enpName: enpName?.trim() || "Your notary public",
			}
		})

		// After the commit, never inside it (SE-5): an open ceremony tab belonging to
		// the account that just lost the slot is told to drop the document now rather
		// than on its next click. Best effort — a push that does not arrive still
		// lands on a refused refetch — so a failure here must not undo the correction.
		if (committed.revokedUserId && this.accessRevoked) {
			try {
				await this.accessRevoked.emitSignerAccessRevoked({
					revokedUserId: committed.revokedUserId,
					recipientId: committed.recipientId,
					quicksignProjectId: input.quicksignProjectId,
					appointmentId: committed.appointmentId,
					accessGeneration: committed.accessGeneration,
				})
			} catch (error) {
				reassignLog.warn(
					`Signer email corrected, but the force-out for ${committed.recipientId} could not be emitted: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		return {
			recipientId: committed.recipientId,
			oldEmail: committed.oldEmail,
			newEmail: committed.newEmail,
			accessGeneration: committed.accessGeneration,
			inviteToken: committed.inviteToken,
			appointmentId: committed.appointmentId,
			documentFileObjectId: committed.documentFileObjectId,
			documentTitle: committed.documentTitle,
			recipientName: committed.recipientName,
			enpName: committed.enpName,
		}
	}

	/**
	 * Minimized IP and coarse location for a sign / complete audit row (QUA-707).
	 *
	 * The location prefers the signer's latest *allowed* `session_location_verify`
	 * row for this appointment — read directly, not through
	 * `getRecentAllowedLocationAudit`: that gate is bounded by the join-token TTL
	 * and, under `SESSION_DEV_RELAX_LOCATION`, invents an in-Philippines payload.
	 * The TTL is a join-token rule, not a retention rule, and an invented place
	 * must never reach an audit row. Quicksign has no appointment, so only the
	 * edge-header fallback applies there.
	 */
	private async captureSigningFacts(
		scope: SigningScope,
		userId: string,
		request: Request | undefined
	): Promise<SigningCapture> {
		let sessionPlace: string | undefined
		if (scope.kind === "meeting") {
			const rows = await db
				.select({ payload: auditEvents.payload })
				.from(auditEvents)
				.where(
					and(
						eq(auditEvents.eventType, "session_location_verify"),
						eq(auditEvents.targetId, scope.appointmentId),
						eq(auditEvents.actorUserId, userId)
					)
				)
				.orderBy(desc(auditEvents.occurredAt))
			for (const row of rows) {
				sessionPlace = sessionCheckPlace(row.payload)
				if (sessionPlace) break
			}
		}
		return signingCapture(request, sessionPlace)
	}

	private async assertMeetingInSessionForSigning(tx: SigningTx, scope: SigningScope) {
		if (scope.kind !== "meeting") return
		const [appointment] = await tx
			.select({ status: appointments.status })
			.from(appointments)
			.where(eq(appointments.id, scope.appointmentId))
			.limit(1)
		if (appointment?.status === "in_session") return
		throw new ORPCError("CONFLICT", { message: MEETING_SIGNING_REQUIRES_SESSION_MESSAGE })
	}

	/**
	 * After the parent-row locks. A declined QuickSign project is `cancelled`
	 * (the project status has no `declined` value). A declined meeting is an
	 * appointment `declined` or `cancelled`, or any linked project `cancelled`.
	 */
	private async assertCeremonyOpen(tx: SigningTx, scope: SigningScope) {
		const link = await readCeremonyLink(tx, scope)
		if (link.appointmentId) {
			const [appointment] = await tx
				.select({ status: appointments.status })
				.from(appointments)
				.where(eq(appointments.id, link.appointmentId))
				.limit(1)
			if (appointment?.status === "declined" || appointment?.status === "cancelled") {
				throw new ORPCError("CONFLICT", { message: DECLINED_CONFLICT_MESSAGE })
			}
		}
		const projectIds =
			scope.kind === "quicksign" ? [scope.quicksignProjectId, ...link.projectIds] : link.projectIds
		if (projectIds.length === 0) return
		const projects = await tx
			.select({ id: quicksignProjects.id, status: quicksignProjects.status })
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, [...new Set(projectIds)]))
			.orderBy(asc(quicksignProjects.id))
		if (projects.some(project => closedProjectStatus(project.status))) {
			throw new ORPCError("CONFLICT", { message: DECLINED_CONFLICT_MESSAGE })
		}
	}

	private async cancelQuicksignProject(
		tx: SigningTx,
		projectId: string,
		reason: string,
		now: Date
	) {
		const [project] = await tx
			.select({ status: quicksignProjects.status })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!project || project.status === "cancelled") return
		if (project.status === "completed") {
			throw new ORPCError("CONFLICT", {
				message: "A finished document cannot be declined in Notario.PH by Qlegal.",
			})
		}
		await tx
			.update(quicksignProjects)
			.set({ status: "cancelled", cancelReason: reason, updatedAt: now })
			.where(eq(quicksignProjects.id, projectId))
	}

	private async assertScheduleOpen(tx: SigningTx, scope: SigningScope, userId: string) {
		const scheduledAt = await this.scheduledAtFor(tx, scope, userId)
		if (!scheduledAt) return
		const open = isSignerScheduleWindowOpen({
			scheduledAt,
			leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
		})
		if (open) return
		throw new ORPCError("CONFLICT", {
			message: formatSignerScheduleNotOpenMessage(scheduledAt),
		})
	}

	private async scheduledAtFor(
		tx: SigningTx,
		scope: SigningScope,
		userId: string
	): Promise<Date | null> {
		if (scope.kind === "quicksign") {
			const [project] = await tx
				.select({
					appointmentId: quicksignProjects.appointmentId,
					documentFileObjectId: quicksignProjects.documentFileObjectId,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, scope.quicksignProjectId))
				.limit(1)
			if (!project?.appointmentId || !project.documentFileObjectId) return null
			return this.meetingScheduledAt(
				tx,
				project.appointmentId,
				project.documentFileObjectId,
				userId
			)
		}
		return this.meetingScheduledAt(tx, scope.appointmentId, scope.documentFileObjectId, userId)
	}

	private async meetingScheduledAt(
		tx: SigningTx,
		appointmentId: string,
		documentFileObjectId: string,
		userId: string
	): Promise<Date | null> {
		const [row] = await tx
			.select({ scheduledAt: meetingSignatureRequests.scheduledAt })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		return row?.scheduledAt ?? null
	}

	private async assertNotaryLast(tx: SigningTx, party: PartyDocument) {
		const projectIds = (await readCeremonyLink(tx, party.scope)).projectIds
		const signerRows =
			projectIds.length > 0
				? await tx
						.select({
							role: quicksignSigners.role,
							email: quicksignSigners.email,
							signedAt: quicksignSigners.signedAt,
							userId: quicksignSigners.userId,
						})
						.from(quicksignSigners)
						.where(inArray(quicksignSigners.projectId, projectIds))
				: []
		const [enp] = await tx
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, party.enpUserId))
			.limit(1)
		const requests = await this.meetingRequestRows(tx, party)
		const emails = await this.emailsFor(
			tx,
			requests.map(row => row.signerUserId)
		)
		const meetingRows = requests.map(row => ({
			signerRole: row.signerRole,
			status: row.status,
			signerEmail: emails.get(row.signerUserId) ?? "",
		}))
		const pendingParties = listPendingIenLivePartySigners({
			partySigners: ienLivePartySignersFromQuicksign(
				signerRows.map(row => ({ email: row.email, role: row.role, signedAt: row.signedAt })),
				enp?.email ?? ""
			),
			meetingRows,
		})
		const pendingMeeting = requests.some(
			row => row.signerRole !== "notary" && row.status !== "signed"
		)
		const partyUserIds = [
			...signerRows
				.filter(row => row.role !== "notary" || row.userId !== party.enpUserId)
				.flatMap(row => (row.userId ? [row.userId] : [])),
			...requests.filter(row => row.signerRole !== "notary").map(row => row.signerUserId),
		]
		// T-012: the per-scope check is IEN-only (a linked in-person project); REN, hybrid and
		// unlinked projects keep the roster-only rule.
		const ienSinglePlot = await this.anyLinkedIenSinglePlot(tx, projectIds)
		const pendingInScope = ienSinglePlot
			? await this.partiesCompletedOnlyInOtherScope(tx, party, projectIds, partyUserIds)
			: []
		if (pendingParties.length === 0 && !pendingMeeting && pendingInScope.length === 0) return
		throw new ORPCError("CONFLICT", {
			message: "The notary signs last in Notario.PH by Qlegal. Other signers are still pending.",
			data: NotarySignsLastErrorDataSchema.parse({
				code: "NOTARY_SIGNS_LAST",
				otherSignersPending: true,
			}),
		})
	}

	private async anyLinkedIenSinglePlot(tx: SigningTx, projectIds: string[]): Promise<boolean> {
		if (projectIds.length === 0) return false
		const projects = await tx
			.select({
				appointmentId: quicksignProjects.appointmentId,
				signingMode: quicksignProjects.signingMode,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, projectIds))
		for (const project of projects) {
			if (!project.appointmentId) continue
			const live = {
				signingProvider: project.signingProvider,
				preSigned: project.signingMode === "pre_signed",
			}
			if (!isQsignIenSinglePlot(live, { sessionMode: "in_person" })) continue
			const sessionMode = await loadAppointmentSessionMode(tx, project.appointmentId)
			if (isQsignIenSinglePlot(live, { sessionMode })) return true
		}
		return false
	}

	/**
	 * T-012: the seal merges ink from the scope it runs in only (qsign-notarize-seal compose),
	 * but a Complete stamps both rosters (quicksign_signers and meeting_signature_requests). So
	 * a party who completed in the other copy of this document (quicksign vs meeting scope) and
	 * not in this one has no ink here, and still blocks the notary. Parties signed some other
	 * way (pre-signed upload, DocOnChain) have no ceremony Complete in either copy and are left
	 * to the roster checks above.
	 */
	private async partiesCompletedOnlyInOtherScope(
		tx: SigningTx,
		party: PartyDocument,
		projectIds: string[],
		partyUserIds: string[]
	): Promise<string[]> {
		const roster = new Set(partyUserIds.filter(id => id && id !== party.enpUserId))
		if (roster.size === 0) return []
		const scope = party.scope
		const target = await this.meetingTarget(tx, scope)
		const otherFilters: SQL[] = []
		if (scope.kind === "meeting") {
			if (projectIds.length > 0) {
				otherFilters.push(inArray(signingAuditEvents.quicksignProjectId, projectIds))
			}
		} else {
			const otherProjects = projectIds.filter(id => id !== scope.quicksignProjectId)
			if (otherProjects.length > 0) {
				otherFilters.push(inArray(signingAuditEvents.quicksignProjectId, otherProjects))
			}
			if (target) {
				otherFilters.push(
					and(
						eq(signingAuditEvents.appointmentId, target.appointmentId),
						eq(signingAuditEvents.documentFileObjectId, target.documentFileObjectId)
					)!
				)
			}
		}
		if (otherFilters.length === 0) return []
		const completedBy = async (filter: SQL) =>
			new Set(
				(
					await tx
						.select({ actorUserId: signingAuditEvents.actorUserId })
						.from(signingAuditEvents)
						.where(
							and(
								filter,
								eq(signingAuditEvents.event, "completed"),
								inArray(signingAuditEvents.actorUserId, [...roster])
							)
						)
				).flatMap(row => (row.actorUserId ? [row.actorUserId] : []))
			)
		const elsewhere = await completedBy(or(...otherFilters)!)
		if (elsewhere.size === 0) return []
		const here = await completedBy(auditScopeFilter(scope))
		return [...elsewhere].filter(id => !here.has(id))
	}

	/**
	 * Rejects an out-of-turn sign or complete with the same turn rule the roster and the
	 * DocOnChain signing-link guard use. Documents with no meeting signing order, and callers who
	 * are not on it, are not gated here.
	 */
	private async assertSignerTurn(tx: SigningTx, party: PartyDocument, userId: string) {
		let requests = await this.meetingRequestRows(tx, party)
		const mine = requests.find(row => row.signerUserId === userId)
		if (!mine || mine.status === "signed") return

		const target = await this.meetingTarget(tx, party.scope)
		let treatAsSigned: ReadonlySet<string> | null = null
		if (target) {
			const [qs] = await tx
				.select({
					id: quicksignProjects.id,
					signingMode: quicksignProjects.signingMode,
					signingProvider: quicksignProjects.signingProvider,
				})
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, target.appointmentId),
						eq(quicksignProjects.documentFileObjectId, target.documentFileObjectId)
					)
				)
				.orderBy(desc(quicksignProjects.updatedAt))
				.limit(1)
			if (qs?.signingProvider === "qsign" && qs.signingMode === "pre_signed") {
				treatAsSigned = await loadQsignPreSignedPartyUserIds(
					target.appointmentId,
					target.documentFileObjectId
				)
				const needsHeal = requests.some(
					row =>
						row.signerRole !== "notary" &&
						row.status !== "signed" &&
						treatAsSigned!.has(row.signerUserId)
				)
				if (needsHeal) {
					await markQsignPreSignedPartiesSigned({
						projectId: qs.id,
						appointmentId: target.appointmentId,
						documentFileId: target.documentFileObjectId,
					})
					requests = await this.meetingRequestRows(tx, party)
				}
			}
		}

		const turnRows = effectiveSigningTurnRows(requests, treatAsSigned)
		if (isSignerTurn(turnRows, userId)) return
		const currentIds = currentTurnSignerIds(turnRows)
		const names = await loadSignerDisplayNames(currentIds, tx)
		const waitingFor = currentIds.map(id => names.get(id)?.trim() || "another signer")
		const who = formatNameList(waitingFor)
		throw new ORPCError("CONFLICT", {
			message: `It is not your turn to sign yet. Waiting for ${who} to sign.`,
			data: NotYourTurnErrorDataSchema.parse({
				code: "NOT_YOUR_TURN",
				waitingFor: waitingFor.length ? waitingFor : ["another signer"],
			}),
		})
	}

	private async meetingRequestRows(tx: Pick<SigningTx, "select">, party: PartyDocument) {
		const target = await this.meetingTarget(tx, party.scope)
		if (!target) return []
		return tx
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				signingOrder: meetingSignatureRequests.signingOrder,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, target.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, target.documentFileObjectId)
				)
			)
	}

	private async meetingTarget(
		tx: Pick<SigningTx, "select">,
		scope: SigningScope
	): Promise<{ appointmentId: string; documentFileObjectId: string } | null> {
		if (scope.kind === "meeting") {
			return {
				appointmentId: scope.appointmentId,
				documentFileObjectId: scope.documentFileObjectId,
			}
		}
		const [project] = await tx
			.select({
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, scope.quicksignProjectId))
			.limit(1)
		if (!project?.appointmentId || !project.documentFileObjectId) return null
		return {
			appointmentId: project.appointmentId,
			documentFileObjectId: project.documentFileObjectId,
		}
	}

	private async emailsFor(tx: SigningTx, ids: string[]) {
		if (ids.length === 0) return new Map<string, string>()
		const rows = await tx
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, ids))
		return new Map(rows.map(row => [row.id, row.email]))
	}

	private async assertOwnFieldsSigned(tx: SigningTx, party: PartyDocument, userId: string) {
		const fields = await tx.select().from(signingDocumentFields).where(scopeFilter(party.scope))
		const mine = fields.filter(field => signerOwnsField(party.scope, party.caller, userId, field))
		const unsigned = mine.filter(field => !field.signedAt && !field.signatureValue)
		if (mine.length === 0 || unsigned.length > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Sign every assigned field before completing in Notario.PH by Qlegal.",
			})
		}
	}

	/**
	 * The signer already accepted electronic consent on this document. Signing
	 * and completion call this and refuse when the row is missing. Optional
	 * `assentVersionId` must match the recorded version.
	 */
	private async requireRecordedAssent(
		tx: SigningTx,
		scope: SigningScope,
		userId: string
	): Promise<{ createdAt: Date; assentVersionId: string }> {
		const [row] = await tx
			.select({
				createdAt: signingAuditEvents.createdAt,
				assentVersionId: signingAuditEvents.assentVersionId,
			})
			.from(signingAuditEvents)
			.where(
				and(
					auditScopeFilter(scope),
					eq(signingAuditEvents.actorUserId, userId),
					eq(signingAuditEvents.event, "assent_accepted")
				)
			)
			.orderBy(asc(signingAuditEvents.createdAt))
			.limit(1)
		const version = row?.assentVersionId?.trim()
		if (!row || !version) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Accept the electronic signing consent before signing in Notario.PH by Qlegal.",
			})
		}
		return { createdAt: row.createdAt, assentVersionId: version }
	}

	/** A signer who already completed cannot change their marks any more. */
	private async assertCallerNotCompleted(tx: SigningTx, party: PartyDocument, userId: string) {
		const completed =
			party.scope.kind === "quicksign"
				? (
						await tx
							.select({ signedAt: quicksignSigners.signedAt })
							.from(quicksignSigners)
							.where(eq(quicksignSigners.id, party.caller.id))
							.limit(1)
					).some(row => row.signedAt !== null && row.signedAt !== undefined)
				: (
						await tx
							.select({ status: meetingSignatureRequests.status })
							.from(meetingSignatureRequests)
							.where(
								and(
									eq(meetingSignatureRequests.appointmentId, party.scope.appointmentId),
									eq(
										meetingSignatureRequests.documentFileObjectId,
										party.scope.documentFileObjectId
									),
									eq(meetingSignatureRequests.signerUserId, userId)
								)
							)
							.limit(1)
					).some(row => row.status === "signed")
		if (completed) {
			throw new ORPCError("CONFLICT", {
				message: "You have already completed signing, so your fields can no longer change.",
			})
		}
	}

	private async markSignerSigned(
		tx: SigningTx,
		party: PartyDocument,
		userId: string,
		signedAt: Date
	) {
		const written = { signedAt, updatedAt: signedAt }
		if (party.scope.kind === "quicksign") {
			await tx.update(quicksignSigners).set(written).where(eq(quicksignSigners.id, party.caller.id))
			// A linked IEN project also has meeting_signature_requests rows. assertNotaryLast
			// and the turn guard read those statuses, so stamp the matching row in this
			// same transaction. Unlinked QuickSign has no meeting target and is unchanged.
			const target = await this.meetingTarget(tx, party.scope)
			if (target) {
				await tx
					.update(meetingSignatureRequests)
					.set({ ...written, status: "signed" })
					.where(
						and(
							eq(meetingSignatureRequests.appointmentId, target.appointmentId),
							eq(meetingSignatureRequests.documentFileObjectId, target.documentFileObjectId),
							eq(meetingSignatureRequests.signerUserId, userId)
						)
					)
			}
			return
		}
		await tx
			.update(meetingSignatureRequests)
			.set({ ...written, status: "signed" })
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, party.scope.appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, party.scope.documentFileObjectId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
		// The inverse of the branch above (QUA-657). A linked project also has
		// quicksign_signers rows, and the ceremony opened from the ENP review card reads
		// their signedAt. Stamp the row linked to this user by quicksign_signers.user_id,
		// in this same transaction. Never match by email. Rows with no link stay as they are.
		const { projectIds } = await readCeremonyLink(tx, party.scope)
		if (projectIds.length === 0) return
		await tx
			.update(quicksignSigners)
			.set(written)
			.where(
				and(
					inArray(quicksignSigners.projectId, projectIds),
					eq(quicksignSigners.userId, userId),
					isNull(quicksignSigners.signedAt)
				)
			)
	}

	private async readDocumentBytes(fileObjectId: string): Promise<Uint8Array> {
		let opened: { stream: Readable }
		try {
			opened = await this.filesService.openDownloadStreamById(fileObjectId)
		} catch {
			throw new ORPCError("NOT_FOUND", { message: "The original PDF is not available." })
		}
		return readStream(opened.stream)
	}

	private async readPageSizes(fileObjectId: string) {
		const bytes = await this.readDocumentBytes(fileObjectId)
		try {
			const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
			const pages = pdf.getPages().map(page => page.getSize())
			if (pages.length === 0) {
				throw new ORPCError("BAD_REQUEST", { message: "The document has no pages." })
			}
			return pages
		} catch (error) {
			if (error instanceof ORPCError) throw error
			throw new ORPCError("BAD_REQUEST", { message: "The document could not be read as a PDF." })
		}
	}

	/**
	 * Placement backdrop: the original pages with the notarial certificate
	 * page composed onto the end, the way sealing will append it. Source pages
	 * are not scaled or moved, so the editor needs no coordinate conversion.
	 * The date, stamp and IP are a preview from now; the seal overwrites them
	 * with the act. A registry act that does not exist yet leaves the ENB blank.
	 */
	async getNotarialBackdrop(userId: string, scope: SigningScope) {
		// Any assigned signer may view the composed backdrop during ceremony, and the
		// ENP's assigned secretary may view it to place fields before the session.
		// Only the ENP (or that secretary, preparing it) provisions the locked
		// certificate signature field; nobody can move it. Viewers use loadPlacementViewer.
		const party = await this.loadPlacementViewer(userId, scope)
		// Each step below leaves a failure as a typed error with a stable `data.code`, and logs the
		// cause once. The web shows the code instead of silently falling back to the raw PDF.
		const step = <T>(name: BackdropStep, run: () => Promise<T> | T) =>
			backdropStep(name, scope.kind, run)
		const stored = await step("read", () => this.readDocumentBytes(party.fileObjectId))
		// The same repair the upload and Complete run, so the backdrop is the document that is sealed.
		const bytes = await step("sanitize", () => sanitizePdfBytes(stored, "backdrop"))
		const pdf = await step("load", async () => {
			let loaded: PDFDocument
			try {
				loaded = await PDFDocument.load(bytes, { ignoreEncryption: true })
			} catch {
				throw new ORPCError("BAD_REQUEST", {
					message: "The document could not be read as a PDF.",
					data: { code: BACKDROP_CODES.load },
				})
			}
			if (loaded.getPageCount() === 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "The document has no pages.",
					data: { code: BACKDROP_CODES.noPages },
				})
			}
			return loaded
		})
		const contentPageCount = pdf.getPageCount()

		const placement = await step("prefill", () =>
			certificatePrefillForPlacement(notarialDocumentRef(scope), {
				notarizedAt: new Date(),
				kycLogs: this.kycLogs,
			})
		)
		const signerCount = Math.max(placement.signerCount, 1)
		// A field created on the pre-drop Rule I page keeps that slot. The
		// backdrop is composed onto the same geometry, or the editor box and
		// the ink line disagree.
		const layoutVersion = await step("layout", async () =>
			certificateLayoutVersionForNotaryField(
				await this.notaryCertificateFieldBox(scope),
				signerCount,
				placement.clause
			)
		)
		const layout = await step("layout", () =>
			certificateLayout(layoutVersion, signerCount, placement.clause)
		)
		const prefill = {
			// Nothing may look signed before a signature is applied; the seal prints the stamp.
			...unsignedBackdropPrefill(placement.prefill),
			clauseFacts: {
				totalPages: contentPageCount + layout.pageCount,
				parcels: 1,
				// One affiant previews the singular clause the sealed certificate prints.
				...(placement.signerCount > 0 ? { signerCount: placement.signerCount } : {}),
			},
		}
		const { certificatePages, composedNotary } = await step("compose", async () => {
			try {
				return {
					certificatePages: await composeCertificateTemplate(pdf, layout, prefill),
					composedNotary: prefill.notary,
				}
			} catch (error) {
				// A seal display name that does not fit refuses the Rule I seal.
				// The backdrop still helps without the notary block.
				if (!(error instanceof NotarialRenderError)) throw error
				return {
					certificatePages: await composeCertificateTemplate(pdf, layout, {
						...prefill,
						notary: null,
					}),
					composedNotary: null,
				}
			}
		})
		// v11 only. A v10 backdrop is exactly the 4759584 one (QUA-562).
		let frameSkips: FrameSkipReport[] = []
		if (layout.version === CERTIFICATE_REFERENCE_LAYOUT_VERSION) {
			const ctcCopy =
				scope.kind === "quicksign" && (await isCtcQuicksignProject(db, scope.quicksignProjectId))
			const skips = await step("frame", () =>
				stampNotarialDocumentPages(pdf, {
					layoutVersion: layout.version,
					notary: composedNotary
						? { name: composedNotary.name, rollNumber: composedNotary.rollNumber }
						: null,
					// The card QR encodes the notary's commission status page, as the
					// reference card does (QUA-564), from the profile on file.
					commissionUrl: composedNotary
						? enpCommissionVerifyUrl(
								prefill.verifyBaseUrl,
								composedNotary.commissionNumber ?? "",
								composedNotary.rollNumber
							)
						: "",
					totalPages: contentPageCount + certificatePages,
					certificatePages,
					// RON-216: a Certified True Copy's pages are the sealed original, already framed.
					// RON-236: the CERTIFIED TRUE COPY stamp shows on them with an empty signature
					// line; the seal prints the ENP's signature.
					...(ctcCopy ? { preframedPages: contentPageCount, ctcCopyStamp: {} } : {}),
				})
			)
			for (const skip of skips) {
				backdropLog.warn(`Page ${skip.pageNumber} ${skip.part} skipped: ${skip.reason}`)
			}
			frameSkips = describeFrameSkips(skips)
		}
		let certificateFieldsPlaced = 0
		if (certificatePages > 0 && (userId === party.enpUserId || party.secretaryViewer)) {
			await step("field", () =>
				this.ensureNotaryCertificateSignatureField({
					scope,
					enpUserId: party.enpUserId,
					contentPageCount,
					certificatePageCount: certificatePages,
					layout,
				})
			)
			// Contract Affecting Land: the blanks' text fields and each principal's and
			// witness's margin signature are placed for the ENP, once each. The editor still opens if this fails.
			if (clauseAcceptsCertificateFields(placement.clause)) {
				try {
					certificateFieldsPlaced = await this.ensureLandCertificateFields({
						scope,
						userId,
						party,
						contentPageCount,
						certificatePageCount: certificatePages,
						layout,
						prefill,
					})
				} catch (error) {
					backdropLog.warn(
						`Land certificate fields not placed: ${error instanceof Error ? error.message : String(error)}`
					)
				}
			}
		}
		const composed = await step("compose", () => pdf.save())
		return {
			scope,
			pdfBase64: Buffer.from(composed).toString("base64"),
			pageCount: contentPageCount + certificatePages,
			contentPageCount,
			// Contract Affecting Land: the ENP plots on the certificate page too, and must plot
			// (and later fill) a text field for each empty blank. Absent for every other act.
			...(certificatePages > 0 && clauseAcceptsCertificateFields(placement.clause)
				? {
						certificateFieldable: true,
						certificateTextFieldsRequired: certificateTextFieldsRequired(placement.clause),
						// This open placed fields the editor's first list may not have had yet.
						...(certificateFieldsPlaced > 0 ? { certificateFieldsPlaced: true } : {}),
					}
				: {}),
			frameSkips,
		}
	}

	/**
	 * The certificate pages a field may be saved on: none for most acts, whose certificate is
	 * generated and takes no fields; every certificate page of a Contract Affecting Land
	 * acknowledgment, sized and counted as the backdrop composes them.
	 */
	private async plottableCertificatePages(
		scope: SigningScope,
		contentPageCount: number
	): Promise<Array<{ width: number; height: number }>> {
		const placement = await certificatePrefillForPlacement(notarialDocumentRef(scope), {
			notarizedAt: new Date(),
			kycLogs: this.kycLogs,
		})
		if (!clauseAcceptsCertificateFields(placement.clause) || contentPageCount < 1) return []
		const signerCount = Math.max(placement.signerCount, 1)
		const layout = certificateLayout(
			certificateLayoutVersionForNotaryField(
				await this.notaryCertificateFieldBox(scope),
				signerCount,
				placement.clause
			),
			signerCount,
			placement.clause
		)
		return Array.from({ length: layout.pageCount }, () => ({
			width: A4_PAGE_WIDTH,
			height: A4_PAGE_HEIGHT,
		}))
	}

	/**
	 * Contract Affecting Land: place the certificate's four blank text fields for the ENP and one
	 * margin signature per principal and per witness, as ordinary fields the ENP may move, resize or delete.
	 * Each is placed once (see `qsign-land-certificate-fields.ts`): an audit row records its key,
	 * and a recorded key is never placed again. Nothing is placed once a field is signed or the
	 * plot was sent. Runs under the same scope lock as a field save. Returns how many were placed.
	 */
	private async ensureLandCertificateFields(input: {
		scope: SigningScope
		userId: string
		party: ViewerDocument
		contentPageCount: number
		certificatePageCount: number
		layout: CertificateLayout
		prefill: CertificatePrefill
	}): Promise<number> {
		const { scope, party } = input
		const blanks = await landBlankFieldBoxes(input.layout, input.prefill)
		const preSigned = await this.preSignedPartySignerIds(scope)
		// Principals first, then witnesses, each in roster order. The ENP gets none.
		const marginSigners: LandMarginSigner[] = (["principal", "witness"] as const).flatMap(role =>
			party.signers
				.filter(signer => signer.role === role && !preSigned.has(signer.id))
				.map(signer => ({
					...(scope.kind === "quicksign"
						? { quicksignSignerId: signer.id, signerUserId: null }
						: { quicksignSignerId: null, signerUserId: signer.userId ?? null }),
					role,
				}))
				.filter(owner => owner.quicksignSignerId ?? owner.signerUserId)
		)
		const marginBoxes = landMarginSignatureFieldBoxes(input.layout, marginSigners.length)
		if (blanks.length === 0 && marginBoxes.length === 0) return 0
		const notary: LandFieldOwner | null =
			blanks.length === 0
				? null
				: scope.kind === "quicksign"
					? {
							quicksignSignerId: await this.ensureQuicksignNotarySigner(
								scope.quicksignProjectId,
								party.enpUserId
							),
							signerUserId: null,
						}
					: { quicksignSignerId: null, signerUserId: party.enpUserId }
		const page = certificateFirstPageNumber(input.contentPageCount, input.certificatePageCount)
		const actorRole = input.userId === party.enpUserId ? "enp" : "secretary"

		return runSigningTransaction(scope, undefined, async tx => {
			const [signed] = await tx
				.select({ id: signingDocumentFields.id })
				.from(signingDocumentFields)
				.where(signedFieldFilter(scope))
				.limit(1)
			if (signed) return 0
			if (await landPlotClosed(tx, scope, this.placementSent.bind(this))) return 0
			const recorded = await tx
				.select({
					key: sql<
						string | null
					>`${signingAuditEvents.metadata} ->> ${LAND_AUTO_PLACED_METADATA_KEY}`,
				})
				.from(signingAuditEvents)
				.where(
					and(
						auditScopeFilter(scope),
						eq(signingAuditEvents.event, "field_placed"),
						sql`${signingAuditEvents.metadata} ? ${LAND_AUTO_PLACED_METADATA_KEY}`
					)
				)
			const planned = planLandCertificateFields({
				page,
				blanks,
				notary,
				marginSigners,
				marginBoxes,
				placed: new Set(recorded.flatMap(row => (row.key ? [row.key] : []))),
			})
			if (planned.length === 0) return 0
			const now = new Date()
			const rows = planned.map(field => ({
				id: crypto.randomUUID(),
				quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
				appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
				documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
				quicksignSignerId: field.quicksignSignerId,
				signerUserId: field.signerUserId,
				role: field.role,
				type: field.type,
				page: field.page,
				x: field.x,
				y: field.y,
				width: field.width,
				height: field.height,
				rotation: field.rotation,
				label: field.label,
				purpose: null,
				signedAt: null,
				signatureValue: null,
				signatureType: null,
				createdAt: now,
				updatedAt: now,
			}))
			await tx.insert(signingDocumentFields).values(rows)
			await tx.insert(signingAuditEvents).values(
				rows.map((row, index) => ({
					quicksignProjectId: row.quicksignProjectId,
					appointmentId: row.appointmentId,
					documentFileObjectId: row.documentFileObjectId,
					actorUserId: input.userId,
					event: "field_placed" as const,
					createdAt: now,
					metadata: {
						fieldId: row.id,
						role: row.role,
						type: row.type,
						page: row.page,
						change: "added",
						[LAND_AUTO_PLACED_METADATA_KEY]: planned[index]!.key,
						actorRole,
					},
				}))
			)
			return rows.length
		})
	}

	/** The locked notary field, if placement already stored one. */
	private async notaryCertificateFieldBox(scope: SigningScope): Promise<{
		x: number
		y: number
		width: number
		height: number
	} | null> {
		return readNotaryCertificateField(db, scopeFilter(scope))
	}

	/**
	 * Idempotent: create the locked notary ink field on the certificate page.
	 * Geometry comes from the certificate layout's signature rect (top-left).
	 */
	private async ensureNotaryCertificateSignatureField(input: {
		scope: SigningScope
		enpUserId: string
		contentPageCount: number
		certificatePageCount: number
		layout: CertificateLayout
	}): Promise<void> {
		const [existing] = await db
			.select({ id: signingDocumentFields.id })
			.from(signingDocumentFields)
			.where(
				and(scopeFilter(input.scope), eq(signingDocumentFields.purpose, NOTARY_CERTIFICATE_PURPOSE))
			)
			.limit(1)
		if (existing) return

		const geometry = notaryCertificateFieldGeometry(input.layout)
		const page = certificateFirstPageNumber(input.contentPageCount, input.certificatePageCount)
		const now = new Date()
		const notary =
			input.scope.kind === "quicksign"
				? await this.notaryCertificateFieldQuicksignValues(input.scope.quicksignProjectId)
				: {
						values: {
							quicksignProjectId: null as string | null,
							appointmentId: input.scope.appointmentId,
							documentFileObjectId: input.scope.documentFileObjectId,
							quicksignSignerId: null as string | null,
							signerUserId: input.enpUserId,
						},
						notaryName: await this.notaryDisplayName(input.enpUserId),
					}
		if (!notary) return
		const { values, notaryName } = notary

		try {
			await db.insert(signingDocumentFields).values({
				id: crypto.randomUUID(),
				...values,
				role: "notary",
				type: "signature",
				page,
				x: geometry.x,
				y: geometry.y,
				width: geometry.width,
				height: geometry.height,
				rotation: 0,
				label: notaryCertificateFieldLabel(notaryName),
				purpose: NOTARY_CERTIFICATE_PURPOSE,
				signedAt: null,
				signatureValue: null,
				signatureType: null,
				createdAt: now,
				updatedAt: now,
			})
		} catch {
			// Concurrent backdrop opens can race the unique purpose index — treat as provisioned.
		}
	}

	private async notaryCertificateFieldQuicksignValues(projectId: string): Promise<{
		values: {
			quicksignProjectId: string
			appointmentId: null
			documentFileObjectId: null
			quicksignSignerId: string
			signerUserId: null
		}
		notaryName: string | null
	} | null> {
		const [notary] = await db
			.select({
				id: quicksignSigners.id,
				firstName: quicksignSigners.firstName,
				lastName: quicksignSigners.lastName,
			})
			.from(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, projectId), eq(quicksignSigners.role, "notary")))
			.limit(1)
		if (!notary) {
			const [project] = await db
				.select({ enpUserId: quicksignProjects.enpUserId })
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, projectId))
				.limit(1)
			if (!project) return null
			return {
				values: {
					quicksignProjectId: projectId,
					appointmentId: null,
					documentFileObjectId: null,
					quicksignSignerId: project.enpUserId,
					signerUserId: null,
				},
				notaryName: null,
			}
		}
		return {
			values: {
				quicksignProjectId: projectId,
				appointmentId: null,
				documentFileObjectId: null,
				quicksignSignerId: notary.id,
				signerUserId: null,
			},
			notaryName: `${notary.firstName ?? ""} ${notary.lastName ?? ""}`.trim() || null,
		}
	}

	/** The ENP's roster name for the certificate label, or null when none is on file. */
	private async notaryDisplayName(enpUserId: string): Promise<string | null> {
		const name = (await loadSignerDisplayNames([enpUserId])).get(enpUserId)?.trim()
		// "User" is the helper's placeholder for an id with no name anywhere.
		return name && name !== "User" ? name : null
	}
}

async function linkedMeetingProjectId(
	tx: Pick<typeof db, "select">,
	scope: Extract<SigningScope, { kind: "meeting" }>,
	enpUserId: string
): Promise<string | null> {
	const [byAppointmentDoc] = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.appointmentId, scope.appointmentId),
				eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
			)
		)
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.updatedAt)
		)
		.limit(1)
	if (byAppointmentDoc) return byAppointmentDoc.id

	const [byAppointment] = await tx
		.select({
			id: quicksignProjects.id,
			documentFileObjectId: quicksignProjects.documentFileObjectId,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.appointmentId, scope.appointmentId))
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.createdAt)
		)
		.limit(1)
	if (byAppointment?.documentFileObjectId === scope.documentFileObjectId) return byAppointment.id

	const [byEnpFile] = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.enpUserId, enpUserId),
				eq(quicksignProjects.documentFileObjectId, scope.documentFileObjectId)
			)
		)
		.orderBy(
			desc(sql`(${quicksignProjects.doconchainProjectUuid} is not null)`),
			desc(quicksignProjects.updatedAt)
		)
		.limit(1)
	return byEnpFile?.id ?? null
}

function auditScopeFilter(scope: SigningScope): SQL {
	if (scope.kind === "quicksign") {
		return eq(signingAuditEvents.quicksignProjectId, scope.quicksignProjectId)
	}
	return and(
		eq(signingAuditEvents.appointmentId, scope.appointmentId),
		eq(signingAuditEvents.documentFileObjectId, scope.documentFileObjectId)
	)!
}

/**
 * T-012: once a plotted live IEN QSign project is linked to its appointment (Prepare), its
 * fields were copied to meeting scope where everyone signs. The quicksign copy is locked so the
 * two cannot drift; changing signers clears the plot and reopens it. Other projects are
 * unchanged (isQsignIenSinglePlot).
 */
async function assertQuicksignPlotOpen(reader: Pick<typeof db, "select">, projectId: string) {
	// IEN is decided first; other projects never read the appointment or the plot (pre-T-012).
	const [project] = await reader
		.select({
			appointmentId: quicksignProjects.appointmentId,
			signingMode: quicksignProjects.signingMode,
			signingProvider: quicksignProjects.signingProvider,
		})
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project?.appointmentId) return
	const live = {
		signingProvider: project.signingProvider,
		preSigned: project.signingMode === "pre_signed",
	}
	if (!isQsignIenSinglePlot(live, { sessionMode: "in_person" })) return
	const sessionMode = await loadAppointmentSessionMode(reader, project.appointmentId)
	if (!isQsignIenSinglePlot(live, { sessionMode })) return
	const [plot] = await reader
		.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (plot?.plotCompletedAt) throw new ORPCError("CONFLICT", { message: PLOTTING_SENT_MESSAGE })
}

/** Whether placement is over: the plot was sent, or the meeting ended. Nothing is placed then. */
async function landPlotClosed(
	tx: SigningTx,
	scope: SigningScope,
	placementSent: (reader: Pick<typeof db, "select">, scope: SigningScope) => Promise<boolean>
): Promise<boolean> {
	if (scope.kind === "quicksign") {
		const [project] = await tx
			.select({ plotCompletedAt: quicksignProjects.plotCompletedAt })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, scope.quicksignProjectId))
			.limit(1)
		return !project || Boolean(project.plotCompletedAt)
	}
	if (await placementSent(tx, scope)) return true
	const [appointment] = await tx
		.select({ status: appointments.status })
		.from(appointments)
		.where(eq(appointments.id, scope.appointmentId))
		.limit(1)
	const status = appointment?.status ?? null
	return status === "ended" || status === "declined" || status === "cancelled"
}

function scopeFilter(scope: SigningScope): SQL {
	if (scope.kind === "quicksign") {
		return eq(signingDocumentFields.quicksignProjectId, scope.quicksignProjectId)
	}
	return and(
		eq(signingDocumentFields.appointmentId, scope.appointmentId),
		eq(signingDocumentFields.documentFileObjectId, scope.documentFileObjectId)
	)!
}

function signedFieldFilter(scope: SigningScope): SQL {
	return and(
		scopeFilter(scope),
		or(isNotNull(signingDocumentFields.signedAt), isNotNull(signingDocumentFields.signatureValue))
	)!
}

type MeetingScope = Extract<SigningScope, { kind: "meeting" }>

function appointmentDocumentFilter(scope: MeetingScope): SQL {
	return and(
		eq(appointmentDocuments.appointmentId, scope.appointmentId),
		eq(appointmentDocuments.fileObjectId, scope.documentFileObjectId)
	)!
}

function emptyFieldReview(): FieldReviewRow {
	return { secretaryEditedAt: null, secretaryEditedBy: null, confirmedAt: null, confirmedBy: null }
}

async function readFieldReview(
	reader: Pick<typeof db, "select">,
	scope: MeetingScope
): Promise<FieldReviewRow | null> {
	const [row] = await reader
		.select({
			secretaryEditedAt: appointmentDocuments.qsignFieldsSecretaryEditedAt,
			secretaryEditedBy: appointmentDocuments.qsignFieldsSecretaryEditedBy,
			confirmedAt: appointmentDocuments.qsignFieldsConfirmedAt,
			confirmedBy: appointmentDocuments.qsignFieldsConfirmedBy,
		})
		.from(appointmentDocuments)
		.where(appointmentDocumentFilter(scope))
		.limit(1)
	return row ?? null
}

/** Hand-placed signer fields; the locked notary certificate slot is not counted. */
async function countPlacedFields(reader: Pick<typeof db, "select">, scope: SigningScope) {
	const rows = await reader
		.select({ id: signingDocumentFields.id })
		.from(signingDocumentFields)
		.where(and(scopeFilter(scope), isNull(signingDocumentFields.purpose)))
	return rows.length
}

function fieldValues(scope: SigningScope, field: SigningFieldInput) {
	return {
		quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
		appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
		documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
		quicksignSignerId: field.quicksignSignerId ?? null,
		signerUserId: field.signerUserId ?? null,
		role: field.role,
		type: field.type,
		page: field.page,
		x: field.x,
		y: field.y,
		width: field.width,
		height: field.height,
		rotation: field.rotation,
		label: field.label ?? null,
	}
}

function toSigningField(row: {
	id: string
	role: SigningField["role"]
	type: SigningField["type"]
	quicksignSignerId: string | null
	signerUserId: string | null
	label: string | null
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
	signedAt: Date | null
	signatureValue?: string | null
	purpose?: "notary_certificate_signature" | null
}): SigningField {
	const rotation =
		row.rotation === 90 || row.rotation === 180 || row.rotation === 270 ? row.rotation : 0
	const signed = row.signedAt !== null
	return {
		id: row.id,
		role: row.role,
		type: row.type,
		quicksignSignerId: row.quicksignSignerId,
		signerUserId: row.signerUserId,
		label: row.label,
		page: row.page,
		x: row.x,
		y: row.y,
		width: row.width,
		height: row.height,
		rotation,
		signed,
		// Ink is visible only once the field is signed; drafts never leave the row.
		signatureValue: signed ? (row.signatureValue ?? null) : null,
		purpose: row.purpose === NOTARY_CERTIFICATE_PURPOSE ? NOTARY_CERTIFICATE_PURPOSE : null,
	}
}

async function readStream(stream: Readable): Promise<Uint8Array> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) {
		chunks.push(asBuffer(chunk))
	}
	return new Uint8Array(Buffer.concat(chunks))
}

function asBuffer(chunk: unknown): Buffer {
	if (typeof chunk === "string") return Buffer.from(chunk)
	if (chunk instanceof Uint8Array) return Buffer.from(chunk)
	throw new ORPCError("BAD_REQUEST", { message: "The document could not be read as a PDF." })
}

function resolveCaller(
	userId: string,
	email: string | null,
	document: AuthorizedDocument
): SignerRef | null {
	const byUser = document.signers.find(signer => signer.userId === userId)
	if (byUser) return byUser
	const emailNorm = email?.trim().toLowerCase()
	if (emailNorm) {
		const byEmail = document.signers.find(
			signer => signer.email?.trim().toLowerCase() === emailNorm
		)
		if (byEmail) return byEmail
	}
	if (userId !== document.enpUserId) return null
	return (
		document.signers.find(signer => signer.role === "notary") ?? {
			id: userId,
			role: "notary",
			email,
			userId,
		}
	)
}

/** Hides another party's ink until that party has completed the document. */
function redactPeerField(field: SigningField, completedSignerIds: Set<string>): SigningField {
	const completed = field.signerUserId !== null && completedSignerIds.has(field.signerUserId)
	return completed ? field : { ...field, signatureValue: null }
}

function signerOwnsField(
	scope: SigningScope,
	caller: SignerRef,
	userId: string,
	field: { quicksignSignerId: string | null; signerUserId: string | null; role: string }
): boolean {
	if (field.role !== caller.role) return false
	if (scope.kind === "quicksign") return field.quicksignSignerId === caller.id
	return field.signerUserId === userId
}

type CeremonyEvent =
	| "field_signed"
	| "field_cleared"
	| "fields_batch_signed"
	| "assent_accepted"
	| "declined"
	| "completed"
	| "seal_failed"
	| "signer_email_corrected"

/** A refusal from the pure eligibility check, as the ORPC error the caller sees. */
function reassignRefusalError(refusal: SignerEmailReassignRefusal): ORPCError<string, unknown> {
	const code =
		refusal.status === 403 ? "FORBIDDEN" : refusal.status === 400 ? "BAD_REQUEST" : "CONFLICT"
	return new ORPCError(code, { message: refusal.message, data: { code: refusal.code } })
}

/**
 * After the signing transaction has rolled back. A failure to write this row
 * must not hide the seal error the ENP is already about to see.
 */
async function recordSealFailedAudit(
	scope: SigningScope,
	userId: string,
	error: unknown
): Promise<void> {
	const incidentId = sealIncidentId(error)
	if (!incidentId) return
	try {
		await db.insert(signingAuditEvents).values(
			auditRow(scope, userId, "seal_failed", new Date(), {
				metadata: { incidentId, code: SEAL_FAILED },
			})
		)
	} catch (writeError) {
		sealAuditLog.warn(
			`Could not record seal_failed incident ${incidentId}: ${
				writeError instanceof Error ? writeError.name : "unknown"
			}`
		)
	}
}

function auditRow(
	scope: SigningScope,
	userId: string,
	event: CeremonyEvent,
	createdAt: Date,
	extra: {
		assentVersionId?: string | null
		clientTimezone?: string | null
		metadata?: Record<string, unknown>
	} = {}
) {
	return {
		quicksignProjectId: scope.kind === "quicksign" ? scope.quicksignProjectId : null,
		appointmentId: scope.kind === "meeting" ? scope.appointmentId : null,
		documentFileObjectId: scope.kind === "meeting" ? scope.documentFileObjectId : null,
		actorUserId: userId,
		event,
		assentVersionId: extra.assentVersionId ?? null,
		clientTimezone: extra.clientTimezone ?? null,
		metadata: extra.metadata ?? {},
		createdAt,
	}
}

/**
 * The mark came from the signer's saved signature: the pad's saved ("default") tab,
 * or a client that says so. Only a flag goes on the audit, never the image.
 */
function usedSavedSignature(input: {
	signatureType: SignSigningFieldInput["signatureType"]
	fromSaved?: boolean
}): boolean {
	return input.signatureType === "default" || input.fromSaved === true
}

function fromSavedMetadata(input: {
	signatureType: SignSigningFieldInput["signatureType"]
	fromSaved?: boolean
}): { fromSaved?: true } {
	return usedSavedSignature(input) ? { fromSaved: true } : {}
}

/**
 * Write one mark onto each field and return a `field_signed` audit row per
 * field for the caller to insert. Shared by sign-all (QUA-620) and auto-fill.
 */
async function writeFieldMarks(
	tx: SigningTx,
	scope: SigningScope,
	userId: string,
	fields: ReadonlyArray<{ id: string; role: string; type: string }>,
	mark: {
		signatureType: SignSigningFieldInput["signatureType"]
		signatureValue: string
		clientTimezone: string | null
		signedAt: Date
		batchId: string | null
		autoFilledFrom?: string | null
		fromSaved?: boolean
		capture?: SigningCapture
	}
): Promise<Array<ReturnType<typeof auditRow>>> {
	const audits: Array<ReturnType<typeof auditRow>> = []
	for (const field of fields) {
		await tx
			.update(signingDocumentFields)
			.set({
				signatureValue: mark.signatureValue,
				signatureType: mark.signatureType,
				signedAt: mark.signedAt,
				updatedAt: mark.signedAt,
			})
			.where(eq(signingDocumentFields.id, field.id))
		audits.push(
			auditRow(scope, userId, "field_signed", mark.signedAt, {
				clientTimezone: mark.clientTimezone,
				metadata: {
					fieldId: field.id,
					role: field.role,
					type: field.type,
					...(mark.batchId ? { batchId: mark.batchId } : {}),
					...(mark.autoFilledFrom && mark.autoFilledFrom !== field.id
						? { autoFilledFrom: mark.autoFilledFrom }
						: {}),
					...(mark.fromSaved ? { fromSaved: true } : {}),
					...mark.capture,
				},
			})
		)
	}
	return audits
}

function secretValues(...values: Array<string | undefined>): string[] {
	return values.filter((value): value is string => typeof value === "string" && value.length >= 8)
}

function assertNoSecrets(value: unknown, secrets: string[]) {
	const encoded = JSON.stringify(value)
	for (const secret of secrets) {
		if (encoded.includes(secret)) throw new Error("Refusing to store a signing secret")
	}
}

/** "A", "A and B", "A, B and C". */
function formatNameList(names: string[]): string {
	if (names.length <= 1) return names[0] ?? "another signer"
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** The adapter's document reference for a signing scope. */
function notarialDocumentRef(scope: SigningScope) {
	return scope.kind === "quicksign"
		? { kind: "quicksign" as const, projectId: scope.quicksignProjectId }
		: {
				kind: "meeting" as const,
				appointmentId: scope.appointmentId,
				documentFileObjectId: scope.documentFileObjectId,
			}
}
