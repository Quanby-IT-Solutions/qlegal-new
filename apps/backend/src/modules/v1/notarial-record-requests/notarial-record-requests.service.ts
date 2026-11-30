import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull, notInArray } from "drizzle-orm"

import {
	buildInspectionApprovalNotice,
	buildInspectionDenialNotice,
	buildInspectionRequestLetter,
	buildReproductionAcknowledgment,
	buildReproductionApprovalNotice,
	buildReproductionReleaseCopy,
	buildReproductionRequestLetter,
	buildReproductionUnableToVerifyNotice,
	NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES,
	notarialRecordDocumentFilename,
	reproductionReleaseCopyFilename,
	type ApproveInspectionInput,
	type ApproveReproductionInput,
	type DeclineInspectionInput,
	type DeepPartial,
	type EnpUseOnlyInput,
	type GetNotarialReleaseCopyInput,
	type InspectionApprovalNotice,
	type InspectionDenialNotice,
	type InspectionMeetingJoin,
	type InspectionOutcome,
	type InspectionRequestLetterFields,
	type MarkInspectionNoShowInput,
	type NotarialRecordDocumentKind,
	type NotarialRecordDocumentPdf,
	type NotarialRecordPrefill,
	type NotarialRecordRef,
	type NotarialRecordRequestDetail,
	type NotarialRecordRequestEnpSummary,
	type NotarialRecordRequestSecretarySummary,
	type NotarialRecordRequestKind,
	type NotarialRecordRequestStatus,
	type NotarialRecordRequestSummary,
	type NotarialReleaseCopy,
	type RecordInspectionOutcomeInput,
	type ReleaseReproductionInput,
	type ReproductionAcknowledgment,
	type ReproductionApprovalNotice,
	type ReproductionRequestLetterFields,
	type ReproductionUnableToVerifyNotice,
	type SendNotarialFeeQuoteInput,
	type SignInspectionEntryInput,
	type SubmitAdditionalInfoInput,
	type SubmitInspectionRequest,
	type SubmitNotarialPaymentInput,
	type SubmitNotarialRecordRequestResult,
	type SubmitReproductionRequest,
	type UnableToVerifyInput,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	enbAccessRequests,
	enpProfiles,
	fileObjects,
	notarialRecordRequests,
	users,
	type NotarialRecordRequestLetterStored,
	type NotarialRecordRequestSupportingFiles,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import {
	secretaryCanActForEnp,
	secretaryCanViewForEnp,
	secretaryCoveredEnps,
} from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"
import { formatCtcLetterDate } from "@/modules/v1/signed/lib/ctc-request"
import { TokensService } from "@/modules/v1/tokens/tokens.service"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import { renderNotarialRecordPdf } from "./lib/notarial-record-documents"
import {
	buildNotarialRecordPrefill,
	newNotarialRecordReferenceNo,
	normalizeNotarialSupportingFiles,
	notarialRecordViewerRole,
	notarialSupportingFileIds,
	toInspectionLetterFields,
	toReproductionLetterFields,
} from "./lib/notarial-record-request"
import {
	notarialRecordStepEmails,
	type NotarialRecordStep,
} from "./lib/notarial-record-step-emails"
import {
	enpUseOnlyForPdf,
	inspectionApprovalNotice,
	inspectionDenialNotice,
	inspectionMeetingError,
	inspectionMeetingRoomName,
	inspectionOutcomeError,
	inspectionReleaseError,
	notarialActorAllowed,
	notarialAvailableDocuments,
	notarialNextStatus,
	notarialReviewActor,
	notarialSecretaryMayAct,
	notarialReviewState,
	notarialTransitionError,
	releaseCopyError,
	reproductionAcknowledgment,
	reproductionApprovalNotice,
	reproductionUnableToVerifyNotice,
	type NotarialReviewAction,
	type NoticeContext,
	type StoredEnpUseOnly,
} from "./lib/notarial-record-workflow"

type RequestRow = typeof notarialRecordRequests.$inferSelect
type SourceRecord = Awaited<ReturnType<RegistryService["resolveCtcSourceRecord"]>>

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "ENP"
}

const KIND_LABEL: Record<NotarialRecordRequestKind, string> = {
	inspection: "Inspection",
	reproduction: "Reproduction",
}

/**
 * RON-142 — Inspection (Template A) and Reproduction (Template B) requests about an existing ENB
 * entry. Only the record's principal starts one, from Notarized; it goes only to the ENP on the
 * registry act and is never offered to the ENP pool.
 */
@Injectable()
export class NotarialRecordRequestsService {
	private readonly logger = new Logger(NotarialRecordRequestsService.name)

	constructor(
		private readonly registry: RegistryService,
		private readonly tokens: TokensService,
		private readonly livekit: LiveKitTokenService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	/** RON-144: record details for the request form, from the chosen ENB record. */
	async getPrefill(
		ctx: QlegalSessionContext | null,
		input: NotarialRecordRef
	): Promise<NotarialRecordPrefill> {
		const userId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		const source = await this.registry.resolveCtcSourceRecord(userId, input)
		return this.buildPrefill(userId, source, input.appointmentId)
	}

	/**
	 * RON-144: submit an e-signed Third-Party Request for Scheduled Inspection. Section II comes
	 * from the record, never the client. One open request per record per kind.
	 */
	async submitInspection(
		ctx: QlegalSessionContext | null,
		input: SubmitInspectionRequest
	): Promise<SubmitNotarialRecordRequestResult> {
		const clientUserId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.assertIdentityVerified(clientUserId, "an inspection")
		const ref = { appointmentId: input.appointmentId, documentFileId: input.documentFileId }
		const source = await this.registry.resolveCtcSourceRecord(clientUserId, ref)
		await this.assertNoOpenRequest(clientUserId, source.act.id, "inspection")

		const supportingFiles = normalizeNotarialSupportingFiles(input.supportingFiles)
		await this.assertSupportingFilesOwned(clientUserId, supportingFiles)

		const prefill = await this.buildPrefill(clientUserId, source, input.appointmentId)
		const signedAt = new Date().toISOString()
		const fields = toInspectionLetterFields(input.letter, prefill, signedAt)
		return this.createRequest({
			kind: "inspection",
			clientUserId,
			source,
			appointmentId: input.appointmentId,
			documentTitle: prefill.documentTitle,
			letter: {
				fields: fields as unknown as Record<string, unknown>,
				signature: {
					imageDataUrl: input.signature.imageDataUrl,
					signatureType: input.signature.signatureType,
				},
				signedAt,
			},
			supportingFiles,
			requesterName: fields.requester.fullName,
		})
	}

	/**
	 * RON-145: submit an e-signed Request for Reproduction, Copy, and Verification. Section I comes
	 * from the record; the THROUGH line is printed only and never routed. One open request per
	 * record per kind.
	 */
	async submitReproduction(
		ctx: QlegalSessionContext | null,
		input: SubmitReproductionRequest
	): Promise<SubmitNotarialRecordRequestResult> {
		const clientUserId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.assertIdentityVerified(clientUserId, "a reproduction")
		const ref = { appointmentId: input.appointmentId, documentFileId: input.documentFileId }
		const source = await this.registry.resolveCtcSourceRecord(clientUserId, ref)
		await this.assertNoOpenRequest(clientUserId, source.act.id, "reproduction")

		const supportingFiles = normalizeNotarialSupportingFiles(input.supportingFiles)
		await this.assertSupportingFilesOwned(clientUserId, supportingFiles)

		const prefill = await this.buildPrefill(clientUserId, source, input.appointmentId)
		const signedAt = new Date().toISOString()
		const fields = toReproductionLetterFields(input.letter, prefill, signedAt)
		return this.createRequest({
			kind: "reproduction",
			clientUserId,
			source,
			appointmentId: input.appointmentId,
			documentTitle: prefill.documentTitle,
			letter: {
				fields: fields as unknown as Record<string, unknown>,
				signature: {
					imageDataUrl: input.signature.imageDataUrl,
					signatureType: input.signature.signatureType,
				},
				signedAt,
			},
			supportingFiles,
			requesterName: fields.requestingPartyName,
		})
	}

	/** RON-144: the principal's own requests, newest first. */
	async listMine(ctx: QlegalSessionContext | null): Promise<NotarialRecordRequestSummary[]> {
		const userId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		const rows = await db
			.select()
			.from(notarialRecordRequests)
			.where(eq(notarialRecordRequests.clientUserId, userId))
			.orderBy(desc(notarialRecordRequests.createdAt))
			.limit(200)
		return rows.map(row => this.toSummary(row))
	}

	/** RON-144: one request, for the principal, the originating ENP or their secretary. */
	async get(ctx: QlegalSessionContext | null, id: string): Promise<NotarialRecordRequestDetail> {
		const userId = this.requireUser(ctx)
		const loaded = await this.loadForViewer(userId, id)
		let row = loaded.row
		// RON-146: an inspection is Under Review once the originating ENP opens it.
		if (loaded.viewerRole === "enp" && !notarialTransitionError("open", row)) {
			row = await this.transition(row, "open", userId, {})
		}
		return this.toDetail(row, loaded.viewerRole)
	}

	// ── RON-146: originating ENP review ─────────────────────────────────────────────────────

	/** Requests routed to the ENP, newest first (or read-only for that ENP's secretary). */
	async listForEnp(
		ctx: QlegalSessionContext | null,
		input: { enpUserId?: string }
	): Promise<NotarialRecordRequestEnpSummary[]> {
		const userId = this.requireUser(ctx)
		const enpUserId = input.enpUserId?.trim() || userId
		if (enpUserId !== userId && !(await secretaryCanViewForEnp(userId, enpUserId))) {
			throw new ORPCError("FORBIDDEN", { message: "Not allowed to view these requests" })
		}
		const rows = await db
			.select()
			.from(notarialRecordRequests)
			.where(eq(notarialRecordRequests.enpUserId, enpUserId))
			.orderBy(desc(notarialRecordRequests.createdAt))
			.limit(200)
		return rows.map(row => {
			const record = (row.letter.fields as { record?: Record<string, unknown> }).record ?? {}
			return {
				...this.toSummary(row),
				enbEntryNo: String(record.enbEntryNo ?? ""),
				dateOfNotarization: String(record.dateOfNotarization ?? ""),
			}
		})
	}

	/** RON-160: requests for every ENP the secretary covers (secretary console list). */
	async listForSecretary(
		ctx: QlegalSessionContext | null
	): Promise<NotarialRecordRequestSecretarySummary[]> {
		const userId = this.requireUser(ctx)
		const enps = await secretaryCoveredEnps(userId)
		if (enps.length === 0) return []
		const names = new Map(enps.map(enp => [enp.enpUserId, formatEnpName(enp)]))
		const rows = await db
			.select()
			.from(notarialRecordRequests)
			.where(inArray(notarialRecordRequests.enpUserId, [...names.keys()]))
			.orderBy(desc(notarialRecordRequests.createdAt))
			.limit(300)
		return rows.map(row => {
			const record = (row.letter.fields as { record?: Record<string, unknown> }).record ?? {}
			return {
				...this.toSummary(row),
				enbEntryNo: String(record.enbEntryNo ?? ""),
				dateOfNotarization: String(record.dateOfNotarization ?? ""),
				enpUserId: row.enpUserId,
				enpName: names.get(row.enpUserId) ?? "ENP",
			}
		})
	}

	async saveEnpUseOnly(
		ctx: QlegalSessionContext | null,
		input: EnpUseOnlyInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "saveEnpUseOnly", async () => {
			const enpUseOnly: StoredEnpUseOnly = {
				identityVerification: input.identityVerification ?? null,
				requestAssessment: input.requestAssessment ?? null,
				confirmedArrangement: input.confirmedArrangement ?? null,
				confirmedAppointment: input.confirmedAppointment?.trim() ?? "",
				inspectionOutcome: input.inspectionOutcome ?? null,
				remarks: input.remarks?.trim() ?? "",
			}
			return { patch: { enpUseOnly }, step: null, note: null }
		})
	}

	async requestRequirements(
		ctx: QlegalSessionContext | null,
		input: { id: string; missing: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "requestRequirements", async () => ({
			patch: { requirementsNote: input.missing.trim() },
			step: "pending_requirements",
			note: input.missing.trim(),
			stepExtras: { missing: input.missing.trim() },
		}))
	}

	/** Principal: answer requirements (inspection) or an Unable to Verify notice (reproduction). */
	async submitAdditionalInfo(
		ctx: QlegalSessionContext | null,
		input: SubmitAdditionalInfoInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "submitAdditionalInfo", async row => {
			const fileObjectIds = [...new Set((input.fileObjectIds ?? []).map(f => f.trim()))]
			await this.assertFilesOwned(row.clientUserId, fileObjectIds)
			const principalResponses = [
				...(row.principalResponses ?? []),
				{ at: new Date().toISOString(), note: input.note.trim(), fileObjectIds },
			]
			return { patch: { principalResponses }, step: null, note: input.note.trim() }
		})
	}

	async approveInspection(
		ctx: QlegalSessionContext | null,
		input: ApproveInspectionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "approveInspection", async row => {
			const notice = inspectionApprovalNotice(await this.noticeContext(row), input)
			return {
				patch: { notices: { ...row.notices, inspection_approval: notice } },
				step: "inspection_approved",
				note: `${notice.schedule.date} ${notice.schedule.time}`,
			}
		})
	}

	async declineInspection(
		ctx: QlegalSessionContext | null,
		input: DeclineInspectionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "declineInspection", async row => {
			const notice = inspectionDenialNotice(await this.noticeContext(row), input)
			return {
				patch: { notices: { ...row.notices, inspection_denial: notice } },
				step: "inspection_declined",
				note: notice.explanation,
			}
		})
	}

	/**
	 * Reproduction Accept: debit exactly 1 Qredit from the originating ENP (idempotent per
	 * request; blocked with a top-up message when the ENP cannot cover it), then issue the
	 * Acknowledgment and Acceptance.
	 */
	async acceptReproduction(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "acceptReproduction", async row => {
			const notice = reproductionAcknowledgment(await this.noticeContext(row))
			await this.tokens.chargeEnpNotarialRequestProcessing({
				userId: row.enpUserId,
				requestId: row.id,
				appointmentId: row.appointmentId,
				referenceNo: row.referenceNo,
			})
			return {
				patch: {
					qreditChargedAt: row.qreditChargedAt ?? new Date(),
					notices: { ...row.notices, reproduction_acknowledgment: notice },
				},
				step: "reproduction_accepted",
				note: null,
			}
		})
	}

	/** Reproduction: return before acceptance (no Qredit, no notice; branded email, RON-159). */
	async returnReproduction(
		ctx: QlegalSessionContext | null,
		input: { id: string; reason: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "returnReproduction", async () => ({
			patch: { requirementsNote: input.reason.trim() },
			step: "reproduction_returned",
			note: input.reason.trim(),
			stepExtras: { missing: input.reason.trim() },
		}))
	}

	async sendFeeQuote(
		ctx: QlegalSessionContext | null,
		input: SendNotarialFeeQuoteInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "sendFeeQuote", async () => ({
			patch: {
				feePhp: input.feePhp,
				feeNotes: input.notes?.trim() ?? "",
				feePaymentInstructions: input.paymentInstructions.trim(),
				feeQuotedAt: new Date(),
				paymentReference: null,
				paymentProofFileObjectId: null,
				paymentSubmittedAt: null,
				paidAt: null,
			},
			step: "fee_quote_sent",
			note: `PHP ${input.feePhp}`,
			stepExtras: { feePhp: input.feePhp },
		}))
	}

	/** Principal: direct payment reference and proof (the ENP then confirms). */
	async submitPayment(
		ctx: QlegalSessionContext | null,
		input: SubmitNotarialPaymentInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "submitPayment", async row => {
			await this.assertFilesOwned(row.clientUserId, [input.proofFileObjectId.trim()])
			return {
				patch: {
					paymentReference: input.reference.trim(),
					paymentProofFileObjectId: input.proofFileObjectId.trim(),
					paymentSubmittedAt: new Date(),
				},
				step: null,
				note: `Payment reference ${input.reference.trim()}`,
			}
		})
	}

	async confirmPayment(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "confirmPayment", async row => ({
			patch: { paidAt: new Date() },
			step: "payment_confirmed",
			note: null,
			stepExtras: { feePhp: row.feePhp },
		}))
	}

	async startVerification(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "startVerification", async row => {
			if (row.status === "accepted" && row.feeQuotedAt && !row.paidAt) {
				throw new ORPCError("BAD_REQUEST", { message: "The quoted fee has not been paid yet" })
			}
			return { patch: {}, step: null, note: null }
		})
	}

	async approveReproduction(
		ctx: QlegalSessionContext | null,
		input: ApproveReproductionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "approveReproduction", async row => {
			const notice = reproductionApprovalNotice(await this.noticeContext(row), input)
			return {
				patch: { notices: { ...row.notices, reproduction_approval: notice } },
				step: "reproduction_approved",
				note: null,
			}
		})
	}

	async unableToVerify(
		ctx: QlegalSessionContext | null,
		input: UnableToVerifyInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "unableToVerify", async row => {
			const notice = reproductionUnableToVerifyNotice(await this.noticeContext(row), input)
			return {
				patch: {
					requirementsNote: notice.additionalInformation,
					notices: { ...row.notices, reproduction_unable_to_verify: notice },
				},
				step: "reproduction_unable_to_verify",
				note: notice.additionalInformation,
				stepExtras: { missing: notice.additionalInformation },
			}
		})
	}

	// ── RON-147: fulfilment ──────────────────────────────────────────────────────────────

	/** Inspection: the principal confirms they will attend (Notice of Approval section 5). */
	async confirmAttendance(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "confirmAttendance", async row => {
			if (row.attendanceConfirmedAt) {
				throw new ORPCError("BAD_REQUEST", { message: "Attendance is already confirmed" })
			}
			return {
				patch: { attendanceConfirmedAt: new Date() },
				step: "attendance_confirmed",
				note: "Attendance confirmed",
			}
		})
	}

	/** Inspection: a new schedule re-issues the Notice of Approval and clears the confirmation. */
	async rescheduleInspection(
		ctx: QlegalSessionContext | null,
		input: ApproveInspectionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "rescheduleInspection", async row => {
			const notice = inspectionApprovalNotice(await this.noticeContext(row), input, {
				rescheduled: true,
			})
			return {
				patch: {
					notices: { ...row.notices, inspection_approval: notice },
					attendanceConfirmedAt: null,
				},
				step: "inspection_rescheduled",
				note: `Rescheduled to ${notice.schedule.date} ${notice.schedule.time}`,
			}
		})
	}

	async markNoShow(
		ctx: QlegalSessionContext | null,
		input: MarkInspectionNoShowInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "markNoShow", async () => ({
			patch: {},
			step: "inspection_no_show",
			note: input.note?.trim() || "The requester did not attend",
			stepExtras: { missing: input.note?.trim() || null },
		}))
	}

	/**
	 * Inspection: the requester e-signs a separate, dated entry in the ENB access log
	 * (`enb_access_requests`, Rule 24-10-14-SC) linked to the inspected registry act and this
	 * request's reference no. The original ENB entry is never modified.
	 */
	async signInspectionEntry(
		ctx: QlegalSessionContext | null,
		input: SignInspectionEntryInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "signInspectionEntry", async row => {
			if (row.inspectionEntryId) {
				throw new ORPCError("BAD_REQUEST", { message: "The inspection entry is already signed" })
			}
			const now = new Date()
			const fields = row.letter.fields as {
				requester?: { fullName?: string; address?: string }
				record?: { enbEntryNo?: string }
			}
			const approval = row.notices?.inspection_approval as InspectionApprovalNotice | undefined
			const method = approval?.schedule.method ?? null
			const [entry] = await db
				.insert(enbAccessRequests)
				.values({
					enpUserId: row.enpUserId,
					registryActId: row.registryActId,
					requestType: "inspect",
					requestMode: method,
					requesterUserId: row.clientUserId,
					appointmentId: row.appointmentId,
					documentFileObjectId: row.documentFileId,
					requesterName: fields.requester?.fullName?.trim() || this.toSummary(row).requesterName,
					requesterAddress: fields.requester?.address?.trim() || "—",
					lawfulPurpose: `Inspection of ENB entry ${fields.record?.enbEntryNo ?? ""} under request ${row.referenceNo} on ${formatCtcLetterDate(now)}${method ? ` (${method})` : ""}`,
					requesterSignatureImageData: input.signatureImageDataUrl,
					outcome: "granted",
					requestedAt: now,
					decidedAt: now,
				})
				.returning({ id: enbAccessRequests.id })
			if (!entry) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save the entry" })
			}
			return {
				patch: { inspectionEntryId: entry.id, inspectionEntrySignedAt: now },
				step: null,
				note: "Inspection entry signed in the ENB",
			}
		})
	}

	/** Inspection: identity verification and outcome complete the ENP-use-only block. */
	async recordInspectionOutcome(
		ctx: QlegalSessionContext | null,
		input: RecordInspectionOutcomeInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "recordInspectionOutcome", async row => {
			const approval = row.notices?.inspection_approval as InspectionApprovalNotice | undefined
			const error = inspectionOutcomeError(input.outcome, {
				entrySigned: Boolean(row.inspectionEntryId),
				authorizedCopy: Boolean(approval?.authorizedCopy),
			})
			if (error) throw new ORPCError("BAD_REQUEST", { message: error })
			const now = new Date()
			const previous = (row.enpUseOnly as StoredEnpUseOnly | null) ?? null
			const enpUseOnly = {
				identityVerification: input.identityVerification,
				requestAssessment: previous?.requestAssessment ?? "approved",
				confirmedArrangement: previous?.confirmedArrangement ?? approval?.schedule.method ?? null,
				confirmedAppointment:
					previous?.confirmedAppointment ||
					(approval ? `${approval.schedule.date} ${approval.schedule.time}`.trim() : ""),
				inspectionOutcome: input.outcome,
				remarks: input.remarks?.trim() ?? "",
				enpSignatureName: input.enpSignatureName.trim(),
				signedOn: formatCtcLetterDate(now),
			}
			const rescheduled = input.outcome === "rescheduled"
			// RON-161: a reproduction made available for inspection closes as released.
			const releasesReproduction = row.kind === "reproduction" && !rescheduled
			return {
				patch: {
					enpUseOnly,
					outcomeRecordedAt: now,
					...(rescheduled ? { attendanceConfirmedAt: null } : {}),
					...(releasesReproduction ? { releasedAt: now } : {}),
				},
				step: rescheduled
					? null
					: releasesReproduction
						? "reproduction_released"
						: "inspection_completed",
				note: input.remarks?.trim() || null,
				outcome: input.outcome,
			}
		})
	}

	/** Reproduction: record the release per the Notice of Approval's instructions. */
	async releaseReproduction(
		ctx: QlegalSessionContext | null,
		input: ReleaseReproductionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "releaseReproduction", async row => {
			const approval = row.notices?.reproduction_approval as ReproductionApprovalNotice | undefined
			const mode = approval?.releaseMode ?? null
			const releaseError = inspectionReleaseError("releaseReproduction", mode)
			if (releaseError) throw new ORPCError("BAD_REQUEST", { message: releaseError })
			const instructions = input.instructions?.trim() ?? ""
			if (mode !== "electronic" && !instructions && !approval?.releaseOther?.trim()) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Write the release instructions for the principal",
				})
			}
			return {
				patch: { releasedAt: new Date(), releaseInstructions: instructions || null },
				step: "reproduction_released",
				note: mode ? `Released (${mode})` : "Released",
			}
		})
	}

	/**
	 * RON-161: a reproduction approved as "Made available for inspection" goes straight into
	 * scheduling: issue the inspection Notice of Approval on the same request and move it to
	 * Approved - Scheduled. Attendance, the video room, the ENB entry and the outcome then follow
	 * the inspection fulfilment; recording the outcome closes it as released.
	 */
	async scheduleInspectionRelease(
		ctx: QlegalSessionContext | null,
		input: ApproveInspectionInput
	): Promise<NotarialRecordRequestDetail> {
		return this.act(ctx, input.id, "scheduleInspectionRelease", async row => {
			const approval = row.notices?.reproduction_approval as ReproductionApprovalNotice | undefined
			const releaseError = inspectionReleaseError(
				"scheduleInspectionRelease",
				approval?.releaseMode ?? null
			)
			if (releaseError) throw new ORPCError("BAD_REQUEST", { message: releaseError })
			const notice = inspectionApprovalNotice(await this.noticeContext(row), input)
			return {
				patch: { notices: { ...row.notices, inspection_approval: notice } },
				step: "inspection_approved",
				note: `Inspection scheduled ${notice.schedule.date} ${notice.schedule.time}`,
			}
		})
	}

	/**
	 * RON-157: a LiveKit join token for the built-in virtual inspection room. Only the requesting
	 * principal and the originating ENP; no liveness or ID check; only while scheduled.
	 */
	async joinInspectionMeeting(
		ctx: QlegalSessionContext | null,
		input: { id: string }
	): Promise<InspectionMeetingJoin> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(userId, input.id)
		const approval = row.notices?.inspection_approval as InspectionApprovalNotice | undefined
		const error = inspectionMeetingError({
			viewerRole,
			status: row.status,
			method: approval?.schedule.method,
		})
		if (error) {
			throw new ORPCError(viewerRole === "secretary" ? "FORBIDDEN" : "BAD_REQUEST", {
				message: error,
			})
		}
		const livekitUrl = this.livekit.livekitWsUrl()
		if (!livekitUrl) {
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Video meetings are not configured" })
		}
		const participantRole = viewerRole as "principal" | "enp"
		const displayName =
			participantRole === "enp"
				? (approval?.signatory.enpName ?? "ENP")
				: this.toSummary(row).requesterName || "Requesting party"
		const roomName = inspectionMeetingRoomName(row.id)
		let token: string
		try {
			token = await this.livekit.mintParticipantToken({
				roomName,
				identity: userId,
				displayName,
				role: participantRole === "enp" ? "enp" : "client",
			})
		} catch (err) {
			this.logger.warn(`Inspection meeting token for ${row.referenceNo} failed: ${String(err)}`)
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Video meetings are not configured" })
		}
		return { token, livekitUrl, roomName, displayName, participantRole }
	}

	/** Reproduction: a released item as a PDF, generated from the stored record (never a CTC). */
	async getReleaseCopy(
		ctx: QlegalSessionContext | null,
		input: GetNotarialReleaseCopyInput
	): Promise<NotarialReleaseCopy> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(userId, input.id)
		const { fulfilment } = notarialReviewState(row)
		const error = releaseCopyError({
			viewerRole,
			kind: row.kind,
			status: row.status,
			releaseMode: fulfilment.releaseMode,
			approvedItems: fulfilment.approvedItems,
			item: input.item,
		})
		if (error) throw new ORPCError("FORBIDDEN", { message: error })
		const { prefill } = await this.noticeContext(row)
		const doc = buildReproductionReleaseCopy({
			item: input.item,
			referenceNo: row.referenceNo,
			releasedOn: formatCtcLetterDate(row.releasedAt ?? new Date()),
			record: {
				enpName: prefill.enpName,
				commissionNo: prefill.commissionNo,
				enbEntryNo: prefill.enbEntryNo,
				dateOfNotarization: prefill.dateOfNotarization,
				documentType: prefill.documentType,
				documentTitle: prefill.documentTitle,
				principals: prefill.principals,
				witnesses: prefill.witnesses,
				mode: prefill.mode,
			},
		})
		const buffer = await renderNotarialRecordPdf(doc)
		return {
			filename: reproductionReleaseCopyFilename(input.item, row.referenceNo),
			base64: buffer.toString("base64"),
		}
	}

	/** RON-148: a request letter or notice as the branded PDF. */
	async getDocumentPdf(
		ctx: QlegalSessionContext | null,
		input: { id: string; document: NotarialRecordDocumentKind }
	): Promise<NotarialRecordDocumentPdf> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(userId, input.id)
		if (!notarialAvailableDocuments(row).includes(input.document)) {
			throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		}
		const buffer = await this.renderDocument(row, input.document, viewerRole)
		return {
			filename: notarialRecordDocumentFilename(input.document, row.referenceNo),
			base64: buffer.toString("base64"),
		}
	}

	// ── internals ────────────────────────────────────────────────────────────────────────────

	/**
	 * Run one review action: actor check (originating ENP or principal; others 403), transition
	 * check, the action's own work, then save, history and step emails.
	 */
	private async act(
		ctx: QlegalSessionContext | null,
		id: string,
		action: NotarialReviewAction,
		work: (row: RequestRow) => Promise<{
			patch: Partial<typeof notarialRecordRequests.$inferInsert>
			step: NotarialRecordStep | null
			note: string | null
			stepExtras?: { feePhp?: number | null; missing?: string | null }
			/** RON-147: the recorded outcome decides where an inspection goes next. */
			outcome?: InspectionOutcome
		}>
	): Promise<NotarialRecordRequestDetail> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(userId, id)
		const actor = notarialReviewActor(action)
		// RON-160: an ENP Secretary may schedule and prepare the fee for the ENP they cover.
		const secretaryCanAct =
			viewerRole === "secretary" && notarialSecretaryMayAct(action)
				? await secretaryCanActForEnp(userId, row.enpUserId)
				: false
		if (!notarialActorAllowed(action, viewerRole, secretaryCanAct)) {
			throw new ORPCError("FORBIDDEN", {
				message:
					actor === "enp"
						? "Only the ENP who notarized this record can do this"
						: "Only the requesting principal can do this",
			})
		}
		const error = notarialTransitionError(action, row)
		if (error) throw new ORPCError("BAD_REQUEST", { message: error })
		const result = await work(row)
		const updated = await this.transition(row, action, userId, result.patch, result.note, {
			outcome: result.outcome,
		})
		if (result.step) {
			await this.sendStepEmails(
				updated,
				result.step,
				this.toSummary(updated).requesterName,
				result.stepExtras
			)
		}
		return this.toDetail(updated, viewerRole)
	}

	/** Save the patch and the next status, guarded on the status the action started from. */
	private async transition(
		row: RequestRow,
		action: NotarialReviewAction,
		byUserId: string,
		patch: Partial<typeof notarialRecordRequests.$inferInsert>,
		note: string | null = null,
		opts: { outcome?: InspectionOutcome } = {}
	): Promise<RequestRow> {
		const now = new Date()
		const status = notarialNextStatus(action, row, opts)
		const history =
			status !== row.status || note
				? [...row.history, { at: now.toISOString(), status, byUserId, note }]
				: row.history
		const [updated] = await db
			.update(notarialRecordRequests)
			.set({ ...patch, status, history, updatedAt: now })
			.where(
				and(eq(notarialRecordRequests.id, row.id), eq(notarialRecordRequests.status, row.status))
			)
			.returning()
		if (!updated) {
			throw new ORPCError("CONFLICT", {
				message: "This request has moved on. Refresh to see its current status.",
			})
		}
		return updated
	}

	private toDetail(
		row: RequestRow,
		viewerRole: NotarialRecordRequestDetail["viewerRole"]
	): NotarialRecordRequestDetail {
		const stored = row.letter
		return {
			...this.toSummary(row),
			viewerRole,
			enpUserId: row.enpUserId,
			letterFields: stored.fields,
			signedAt: stored.signedAt,
			supportingFiles: row.supportingFiles,
			availableDocuments: notarialAvailableDocuments(row),
			history: row.history.map(entry => ({
				at: entry.at,
				status: entry.status,
				note: entry.note ?? null,
			})),
			review: notarialReviewState(row),
		}
	}

	/** Record details for a notice, from the record (as on the request) and the ENP. */
	private async noticeContext(row: RequestRow): Promise<NoticeContext> {
		const fields = row.letter.fields as {
			dateOfRequest?: string
			requester?: { fullName?: string; email?: string; contactNo?: string; company?: string }
			requestingPartyName?: string
			signatory?: { email?: string; contactNumber?: string }
		}
		if (!row.appointmentId) {
			throw new ORPCError("BAD_REQUEST", { message: "The record for this request is unavailable" })
		}
		const ref = { appointmentId: row.appointmentId, documentFileId: row.documentFileId }
		const source = await this.registry.resolveCtcSourceRecord(row.clientUserId, ref)
		const prefill = await this.buildPrefill(row.clientUserId, source, row.appointmentId)
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, row.enpUserId))
			.limit(1)
		return {
			referenceNo: row.referenceNo,
			dateLabel: formatCtcLetterDate(new Date()),
			prefill,
			requester: {
				name: fields.requester?.fullName ?? fields.requestingPartyName ?? "",
				email: fields.requester?.email ?? fields.signatory?.email ?? "",
				contact: fields.requester?.contactNo ?? fields.signatory?.contactNumber ?? "",
				company: fields.requester?.company ?? null,
			},
			dateOfRequest: fields.dateOfRequest ?? "",
			enpContact: enp?.email ?? "",
		}
	}

	private async assertFilesOwned(ownerUserId: string, ids: string[]): Promise<void> {
		if (ids.length === 0) return
		const rows = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, ids),
					eq(fileObjects.ownerUserId, ownerUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== ids.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "One of the files was not found. Upload it again.",
			})
		}
	}

	private requireUser(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	/** Same rule as Notarized: clients (and ENPs booking as principals) only. */
	private async assertPrincipalAccess(ctx: QlegalSessionContext): Promise<void> {
		if (ctx.role === "client" || ctx.role === "enp") return
		if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "sub_org_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Inspection and reproduction requests are available to principals only",
			})
		}
		const [clientRow] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		if (!clientRow) {
			throw new ORPCError("FORBIDDEN", {
				message: "Inspection and reproduction requests are available to principals only",
			})
		}
	}

	private async assertIdentityVerified(clientUserId: string, what: string): Promise<void> {
		const [client] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)
		if (client?.identityStatus !== "verified") {
			throw new ORPCError("FORBIDDEN", {
				message: `Complete identity verification on your Profile before requesting ${what}`,
			})
		}
	}

	private async assertNoOpenRequest(
		clientUserId: string,
		registryActId: string,
		kind: NotarialRecordRequestKind
	): Promise<void> {
		const open = await db
			.select({ id: notarialRecordRequests.id })
			.from(notarialRecordRequests)
			.where(
				and(
					eq(notarialRecordRequests.clientUserId, clientUserId),
					eq(notarialRecordRequests.registryActId, registryActId),
					eq(notarialRecordRequests.kind, kind),
					notInArray(notarialRecordRequests.status, [...NOTARIAL_RECORD_REQUEST_CLOSED_STATUSES])
				)
			)
			.limit(1)
		if (open.length > 0) {
			throw new ORPCError("CONFLICT", {
				message: `You already have an open ${KIND_LABEL[kind]} request for this document`,
			})
		}
	}

	/** Every supporting file must be the principal's own upload made for this request's ENP. */
	private async assertSupportingFilesOwned(
		clientUserId: string,
		files: NotarialRecordRequestSupportingFiles
	): Promise<void> {
		const ids = notarialSupportingFileIds(files)
		const rows = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, ids),
					eq(fileObjects.ownerUserId, clientUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== ids.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "One of the supporting files was not found. Upload it again.",
			})
		}
	}

	private async buildPrefill(
		clientUserId: string,
		source: SourceRecord,
		appointmentId: string
	): Promise<NotarialRecordPrefill> {
		const [[enp], [client], [apt]] = await Promise.all([
			db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
					npnCommissionNo: enpProfiles.npnCommissionNo,
					notaryAddress: enpProfiles.notaryAddress,
				})
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, source.act.enpUserId))
				.limit(1),
			db
				.select({
					firstName: clientProfiles.firstName,
					middleName: clientProfiles.middleName,
					lastName: clientProfiles.lastName,
					phoneE164: clientProfiles.phoneE164,
					homeStreet: clientProfiles.homeStreet,
					barangay: clientProfiles.barangay,
					cityProvince: clientProfiles.cityProvince,
					email: users.email,
				})
				.from(clientProfiles)
				.innerJoin(users, eq(users.id, clientProfiles.userId))
				.where(eq(clientProfiles.userId, clientUserId))
				.limit(1),
			db
				.select({ sessionMode: appointments.sessionMode })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1),
		])
		return buildNotarialRecordPrefill({
			act: source.act,
			entryNumber: source.entryNumber,
			documentTitle: source.documentDisplayName || source.act.title,
			sessionMode: apt?.sessionMode ?? null,
			enp: {
				name: enp ? formatEnpName(enp) : "ENP",
				commissionNo: enp?.npnCommissionNo ?? null,
				address: enp?.notaryAddress ?? null,
			},
			client: client ?? null,
		})
	}

	private async createRequest(args: {
		kind: NotarialRecordRequestKind
		clientUserId: string
		source: SourceRecord
		appointmentId: string
		documentTitle: string
		letter: NotarialRecordRequestLetterStored
		supportingFiles: NotarialRecordRequestSupportingFiles
		requesterName: string
	}): Promise<SubmitNotarialRecordRequestResult> {
		const now = new Date()
		const status: NotarialRecordRequestStatus = "received"
		let row: RequestRow | undefined
		// Reference numbers are random; retry on the rare unique clash.
		for (let attempt = 0; attempt < 3 && !row; attempt++) {
			try {
				;[row] = await db
					.insert(notarialRecordRequests)
					.values({
						kind: args.kind,
						status,
						referenceNo: newNotarialRecordReferenceNo(args.kind, now),
						clientUserId: args.clientUserId,
						enpUserId: args.source.act.enpUserId,
						registryActId: args.source.act.id,
						appointmentId: args.appointmentId,
						documentFileId: args.source.documentFileId,
						documentTitle: args.documentTitle,
						letter: args.letter,
						supportingFiles: args.supportingFiles,
						history: [{ at: now.toISOString(), status, byUserId: args.clientUserId }],
					})
					.returning()
			} catch (err) {
				if (attempt === 2 || !String((err as Error)?.message ?? "").includes("reference_no")) {
					throw err
				}
			}
		}
		if (!row)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not save the request" })
		await this.sendStepEmails(row, "submitted", args.requesterName)
		return { id: row.id, kind: args.kind, referenceNo: row.referenceNo, status }
	}

	/** Step emails with the matching document attached. A send failure never fails the step. */
	private async sendStepEmails(
		row: RequestRow,
		step: NotarialRecordStep,
		principalName: string,
		extras: { feePhp?: number | null; missing?: string | null } = {}
	): Promise<void> {
		try {
			const emails = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, [row.clientUserId, row.enpUserId]))
			const emailOf = (id: string) => emails.find(u => u.id === id)?.email ?? null
			const messages = notarialRecordStepEmails(step, {
				kind: row.kind,
				requestId: row.id,
				referenceNo: row.referenceNo,
				documentTitle: row.documentTitle,
				principalName,
				principalEmail: emailOf(row.clientUserId),
				enpEmail: emailOf(row.enpUserId),
				appUrl: publicAppUrl(),
				feePhp: extras.feePhp ?? null,
				missing: extras.missing ?? null,
			})
			const pdfs = new Map<NotarialRecordDocumentKind, Buffer>()
			for (const message of messages) {
				try {
					const attachments = []
					if (message.attachment) {
						let pdf = pdfs.get(message.attachment)
						if (!pdf) {
							pdf = await this.renderDocument(row, message.attachment, "principal")
							pdfs.set(message.attachment, pdf)
						}
						attachments.push({
							filename: notarialRecordDocumentFilename(message.attachment, row.referenceNo),
							content: pdf,
							contentType: "application/pdf",
						})
					}
					await this.email.sendTransactional(message.to, message.template, message.vars, {
						attachments,
					})
				} catch (err) {
					this.logger.warn(
						`Notarial record email ${message.template} for ${row.referenceNo} failed: ${String(err)}`
					)
				}
			}
		} catch (err) {
			this.logger.warn(`Notarial record emails for ${row.referenceNo} failed: ${String(err)}`)
		}
	}

	/**
	 * The principal's copy of the request leaves the ENP-use-only block blank; the ENP's (and
	 * their secretary's) copy carries the saved values (RON-146).
	 */
	private async renderDocument(
		row: RequestRow,
		document: NotarialRecordDocumentKind,
		viewerRole: NotarialRecordRequestDetail["viewerRole"]
	): Promise<Buffer> {
		const stored = row.letter
		const signature = { signatureImageDataUrl: stored.signature.imageDataUrl }
		const record = (row.letter.fields as { record?: { enpName?: string } }).record
		const enpUseOnly =
			viewerRole === "principal"
				? undefined
				: enpUseOnlyForPdf({
						stored: (row.enpUseOnly as StoredEnpUseOnly | null) ?? null,
						referenceNo: row.referenceNo,
						dateReceived: formatCtcLetterDate(row.createdAt),
						enpName: record?.enpName ?? "",
						date: formatCtcLetterDate(row.updatedAt),
					})
		if (document === "inspection_request") {
			return renderNotarialRecordPdf(
				buildInspectionRequestLetter(stored.fields as DeepPartial<InspectionRequestLetterFields>, {
					enpUseOnly,
				}),
				signature
			)
		}
		if (document === "reproduction_request") {
			return renderNotarialRecordPdf(
				buildReproductionRequestLetter(
					stored.fields as DeepPartial<ReproductionRequestLetterFields>,
					{ enpUseOnly }
				),
				signature
			)
		}
		const notice = row.notices?.[document] as unknown
		if (!notice) throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		switch (document) {
			case "inspection_approval":
				return renderNotarialRecordPdf(
					buildInspectionApprovalNotice(notice as InspectionApprovalNotice)
				)
			case "inspection_denial":
				return renderNotarialRecordPdf(
					buildInspectionDenialNotice(notice as InspectionDenialNotice)
				)
			case "reproduction_acknowledgment":
				return renderNotarialRecordPdf(
					buildReproductionAcknowledgment(notice as ReproductionAcknowledgment)
				)
			case "reproduction_approval":
				return renderNotarialRecordPdf(
					buildReproductionApprovalNotice(notice as ReproductionApprovalNotice)
				)
			case "reproduction_unable_to_verify":
				return renderNotarialRecordPdf(
					buildReproductionUnableToVerifyNotice(notice as ReproductionUnableToVerifyNotice)
				)
		}
	}

	private async loadForViewer(
		userId: string,
		id: string
	): Promise<{ row: RequestRow; viewerRole: NotarialRecordRequestDetail["viewerRole"] }> {
		const [row] = await db
			.select()
			.from(notarialRecordRequests)
			.where(eq(notarialRecordRequests.id, id))
			.limit(1)
		const notFound = new ORPCError("NOT_FOUND", { message: "Request not found" })
		if (!row) throw notFound
		const isParty = userId === row.clientUserId || userId === row.enpUserId
		const viewerRole = notarialRecordViewerRole({
			viewerUserId: userId,
			clientUserId: row.clientUserId,
			enpUserId: row.enpUserId,
			secretaryCanView: isParty ? false : await secretaryCanViewForEnp(userId, row.enpUserId),
		})
		if (!viewerRole) throw notFound
		return { row, viewerRole }
	}

	private toSummary(row: RequestRow): NotarialRecordRequestSummary {
		const fields = row.letter.fields as {
			requester?: { fullName?: string }
			requestingPartyName?: string
		}
		return {
			id: row.id,
			kind: row.kind,
			referenceNo: row.referenceNo,
			status: row.status as NotarialRecordRequestStatus,
			registryActId: row.registryActId,
			appointmentId: row.appointmentId,
			documentFileId: row.documentFileId,
			documentTitle: row.documentTitle,
			requesterName: fields.requester?.fullName ?? fields.requestingPartyName ?? "",
			createdAt: dateToIsoOrEpoch(row.createdAt),
			updatedAt: dateToIsoOrEpoch(row.updatedAt),
		}
	}
}
