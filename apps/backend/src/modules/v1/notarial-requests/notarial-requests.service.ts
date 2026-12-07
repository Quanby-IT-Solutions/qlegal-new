import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, ilike, inArray, isNull, notInArray, or } from "drizzle-orm"
import type { Response } from "express"

import {
	buildNotarialCtcAcknowledgment,
	buildNotarialCtcApprovalNotice,
	buildNotarialCtcDenialNotice,
	buildNotarialCtcRequestLetter,
	ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE,
	NOTARIAL_CTC_RELEASE_ITEM_LABELS,
	NOTARIAL_REQUEST_CLOSED_STATUSES,
	NOTARIAL_REQUEST_ENF_NAME,
	NOTARIAL_REQUEST_ENP_DECISION_QREDITS,
	NOTARIAL_REQUEST_ENP_POSTPAID_LIMIT_MESSAGE,
	NOTARIAL_REQUEST_ENP_QREDITS_REQUIRED_MESSAGE,
	NOTARIAL_REQUEST_ENTRY_NOT_MATCHED_MESSAGE,
	NOTARIAL_REQUEST_FEE_INVALID_MESSAGE,
	NotarialRequestFeePhpSchema,
	notarialRequestAdminQreditsMessage,
	notarialRequestDocumentFilename,
	type AdminApproveNotarialRequestInput,
	type AdminDeclineNotarialRequestInput,
	type NotarialCtcAcknowledgment,
	type NotarialCtcApprovalNotice,
	type NotarialCtcDenialNotice,
	type NotarialCtcDenialReason,
	type NotarialCtcRecordDetails,
	type NotarialCtcReleaseItem,
	type NotarialCtcRequestLetterFields,
	type NotarialCtcVerificationInput,
	type NotarialRequestDetail,
	type NotarialRequestDocumentKind,
	type NotarialRequestDocumentPdf,
	type NotarialRequestEnpDecisionInput,
	type NotarialRequestEnpFeeInput,
	type NotarialRequestEnpOption,
	type NotarialRequestEntryMatchInput,
	type NotarialRequestEntryMatchResult,
	type NotarialRequestStatus,
	type NotarialRequestSummary,
	type SubmitCtcNotarialRequest,
	type SubmitNotarialRequestPaymentInput,
	type SubmitNotarialRequestResult,
} from "@repo/contracts"
import {
	clientProfiles,
	enpProfiles,
	fileObjects,
	notarialRequests,
	registryActs,
	users,
	type NotarialRequestEnbSnapshot,
	type NotarialRequestFiles,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import type { QlegalFileBucket } from "@/modules/v1/files/file-buckets"
import {
	FILE_STORAGE_ADAPTER,
	type FileStorageAdapter,
} from "@/modules/v1/files/file-storage.adapter"
import { renderNotarialRecordPdf } from "@/modules/v1/notarial-record-requests/lib/notarial-record-documents"
import { RegistryService } from "@/modules/v1/registry/registry.service"
import { TokensService } from "@/modules/v1/tokens/tokens.service"
import { formatCtcLetterDate } from "@/modules/v1/signed/lib/ctc-request"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import {
	createPdfCapture,
	mergePdfBuffers,
	notarialRequestReleasedCopyFilename,
	releaseIncludesSealedCopy,
	stampCertifiedTrueCopyOnSealedPages,
} from "./lib/notarial-request-release-pdf"
import {
	mergeEmailDeliveryNotice,
	type EmailDeliveryItem,
} from "./lib/notarial-request-email-delivery"
import {
	notarialRequestStepEmails,
	parseQuanbyRecipients,
	type NotarialRequestStep,
} from "./lib/notarial-request-step-emails"
import {
	findMatchingEntry,
	newNotarialRequestReferenceNo,
	notarialRequestActor,
	notarialRequestAvailableDocuments,
	notarialRequestNextStatus,
	notarialRequestReleasedCopyAvailable,
	notarialRequestTransitionError,
	notarialRequestViewerRole,
	type NotarialRequestAction,
	type NotarialRequestViewerRole,
} from "./lib/notarial-request-workflow"

type RequestRow = typeof notarialRequests.$inferSelect
type Patch = Partial<typeof notarialRequests.$inferInsert>

/** Entry-number checks per client: enough to correct typos, too few to walk an ENP's book. */
export const ENTRY_MATCH_RATE_LIMIT = { limit: 20, windowMs: 10 * 60_000 } as const
export const ENTRY_MATCH_RATE_LIMIT_MESSAGE =
	"Too many entry number checks. Please wait a few minutes and try again."

const ENTRY_CANDIDATE_LIMIT = 5000

export const NOTARIAL_REQUEST_FILE_SLOTS = [
	"valid_id",
	"authority",
	"notarized_document",
	"payment_proof",
] as const
export type NotarialRequestFileSlot = (typeof NOTARIAL_REQUEST_FILE_SLOTS)[number]

export function notarialRequestFileId(
	row: Pick<RequestRow, "files" | "paymentProofFileObjectId">,
	slot: NotarialRequestFileSlot
): string | null {
	switch (slot) {
		case "valid_id":
			return row.files.validIdFileObjectId || null
		case "authority":
			return row.files.authorityFileObjectId ?? null
		case "notarized_document":
			return row.files.notarizedDocumentFileObjectId ?? null
		case "payment_proof":
			return row.paymentProofFileObjectId ?? null
	}
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	return (
		[row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean).join(" ").trim() || "ENP"
	)
}

function principalsOf(parties: Array<{ name: string; role: string }>): string {
	const named = parties.filter(p => p.name?.trim())
	const principals = named.filter(p => !/witness/i.test(p.role ?? ""))
	return (principals.length > 0 ? principals : named).map(p => p.name.trim()).join(", ")
}

/**
 * Notarial Request (CTC first). The client files from the Notarial Request page and picks the
 * ENP; the entry number must match that ENP's ENB. Only the chosen ENP reviews it; only the super
 * admin gives the final decision. The client never sees ENB data beyond "matched".
 */
@Injectable()
export class NotarialRequestsService {
	private readonly logger = new Logger(NotarialRequestsService.name)

	constructor(
		private readonly registry: RegistryService,
		private readonly rateLimit: SlidingWindowRateLimitService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter,
		private readonly tokens: TokensService
	) {}

	// ── client ───────────────────────────────────────────────────────────────────────────────

	/** Certified ENPs, by name (public directory data: name and commission number). */
	async listEnps(
		ctx: QlegalSessionContext | null,
		input: { q?: string }
	): Promise<NotarialRequestEnpOption[]> {
		this.requireUser(ctx)
		const q = input.q?.trim()
		const rows = await db
			.select({
				userId: enpProfiles.userId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				npnCommissionNo: enpProfiles.npnCommissionNo,
			})
			.from(enpProfiles)
			.where(
				and(
					eq(enpProfiles.certificateStatus, "certified"),
					q
						? or(ilike(enpProfiles.firstName, `%${q}%`), ilike(enpProfiles.lastName, `%${q}%`))
						: undefined
				)
			)
			.orderBy(asc(enpProfiles.lastName), asc(enpProfiles.firstName))
			.limit(300)
		return rows.map(row => ({
			userId: row.userId,
			name: formatEnpName(row),
			commissionNo: row.npnCommissionNo?.trim() ?? "",
		}))
	}

	/**
	 * Matched or not, nothing more: no principal, document type or date leaves this call, and it
	 * answers "not matched" for an unknown ENP too. Rate-limited per user.
	 */
	async matchEntry(
		ctx: QlegalSessionContext | null,
		input: NotarialRequestEntryMatchInput
	): Promise<NotarialRequestEntryMatchResult> {
		const userId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.rateLimit.check(`notarial-request-entry-match:${userId}`, {
			...ENTRY_MATCH_RATE_LIMIT,
			message: ENTRY_MATCH_RATE_LIMIT_MESSAGE,
		})
		const enp = await this.loadCertifiedEnp(input.enpUserId)
		if (!enp) return { matched: false }
		const act = await this.findEntry(input.enpUserId, input.entryNumber)
		return { matched: Boolean(act) }
	}

	async submitCtc(
		ctx: QlegalSessionContext | null,
		input: SubmitCtcNotarialRequest
	): Promise<SubmitNotarialRequestResult> {
		const clientUserId = this.requireUser(ctx)
		await this.assertPrincipalAccess(ctx!)
		await this.assertIdentityVerified(clientUserId)
		const enpUserId = input.enpUserId.trim()
		if (enpUserId === clientUserId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Choose the ENP who notarized the document, not your own account.",
			})
		}
		const enp = await this.loadCertifiedEnp(enpUserId)
		if (!enp) throw new ORPCError("BAD_REQUEST", { message: "Choose an active ENP from the list." })
		const act = await this.findEntry(enpUserId, input.entryNumber)
		if (!act) {
			throw new ORPCError("BAD_REQUEST", { message: NOTARIAL_REQUEST_ENTRY_NOT_MATCHED_MESSAGE })
		}
		await this.assertNoOpenRequest(clientUserId, act.id)

		const files: NotarialRequestFiles = {
			validIdFileObjectId: input.files.validIdFileObjectId.trim(),
			actingOnBehalf: input.files.actingOnBehalf,
			authorityFileObjectId: input.files.actingOnBehalf
				? (input.files.authorityFileObjectId?.trim() ?? null)
				: null,
			notarizedDocumentFileObjectId: input.files.notarizedDocumentFileObjectId?.trim() || null,
		}
		await this.assertFilesOwned(clientUserId, [
			files.validIdFileObjectId,
			...(files.authorityFileObjectId ? [files.authorityFileObjectId] : []),
			...(files.notarizedDocumentFileObjectId ? [files.notarizedDocumentFileObjectId] : []),
		])

		const snapshot = this.snapshotOf(act, enp)
		const typed = input.letter
		// The record lines are what the client typed; the ENP name is the ENP they chose. Nothing
		// from the ENB entry is copied into the client's letter.
		const letter: NotarialCtcRequestLetterFields = {
			dateOfRequest: typed.dateOfRequest.trim(),
			requestingPartyName: typed.requestingPartyName.trim(),
			address: typed.address.trim(),
			email: typed.email.trim(),
			contactNumber: typed.contactNumber.trim(),
			purpose: typed.purpose.trim(),
			attachmentsDescribed: typed.attachmentsDescribed?.trim() ?? "",
			enpName: enp.name,
			commissionNo: typed.record?.commissionNo?.trim() || enp.commissionNo,
			dateOfNotarization: typed.record?.dateOfNotarization?.trim() ?? "",
			documentType: typed.record?.documentType?.trim() ?? "",
			principals: typed.record?.principals?.trim() ?? "",
			enfName: NOTARIAL_REQUEST_ENF_NAME,
			enbEntryNo: input.entryNumber.trim(),
		}

		const now = new Date()
		const status: NotarialRequestStatus = "submitted"
		let row: RequestRow | undefined
		for (let attempt = 0; attempt < 3 && !row; attempt++) {
			try {
				;[row] = await db
					.insert(notarialRequests)
					.values({
						type: "ctc",
						status,
						referenceNo: newNotarialRequestReferenceNo(now),
						clientUserId,
						enpUserId,
						enteredEntryNo: input.entryNumber.trim(),
						registryActId: act.id,
						letter,
						signature: {
							imageDataUrl: input.signature.imageDataUrl,
							signatureType: input.signature.signatureType,
						},
						signedAt: now,
						files,
						enbSnapshot: snapshot,
						// The ENP sets the processing fee when they agree (0 = not set yet). The ENP is
						// debited 1 Qredit at the super admin's final decision.
						feePhp: 0,
						feeQredits: NOTARIAL_REQUEST_ENP_DECISION_QREDITS,
						history: [{ at: now.toISOString(), status, byUserId: clientUserId }],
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
		await this.sendStepEmails(row, "submitted")
		return { id: row.id, type: "ctc", referenceNo: row.referenceNo, status }
	}

	async listMine(ctx: QlegalSessionContext | null): Promise<NotarialRequestSummary[]> {
		const userId = this.requireUser(ctx)
		const rows = await db
			.select()
			.from(notarialRequests)
			.where(eq(notarialRequests.clientUserId, userId))
			.orderBy(desc(notarialRequests.createdAt))
			.limit(200)
		return rows.map(row => this.toSummary(row))
	}

	/** Requests addressed to the signed-in ENP (empty for everyone else). */
	async listForEnp(ctx: QlegalSessionContext | null): Promise<NotarialRequestSummary[]> {
		const userId = this.requireUser(ctx)
		const rows = await db
			.select()
			.from(notarialRequests)
			.where(eq(notarialRequests.enpUserId, userId))
			.orderBy(desc(notarialRequests.createdAt))
			.limit(200)
		return rows.map(row => this.toSummary(row))
	}

	async adminList(
		ctx: QlegalSessionContext | null,
		input: { status?: NotarialRequestStatus }
	): Promise<NotarialRequestSummary[]> {
		this.requireSuperAdmin(ctx)
		const rows = await db
			.select()
			.from(notarialRequests)
			.where(input.status ? eq(notarialRequests.status, input.status) : undefined)
			.orderBy(desc(notarialRequests.createdAt))
			.limit(500)
		return rows.map(row => this.toSummary(row))
	}

	async get(ctx: QlegalSessionContext | null, id: string): Promise<NotarialRequestDetail> {
		const { row, viewerRole } = await this.loadForViewer(ctx, id)
		return this.toDetail(row, viewerRole)
	}

	async cancel(ctx: QlegalSessionContext | null, id: string): Promise<NotarialRequestDetail> {
		return this.act(ctx, id, "cancel", async () => ({ patch: {}, step: "cancelled", note: null }))
	}

	// ── ENP ──────────────────────────────────────────────────────────────────────────────────

	async enpDecide(
		ctx: QlegalSessionContext | null,
		input: NotarialRequestEnpDecisionInput
	): Promise<NotarialRequestDetail> {
		const action: NotarialRequestAction = input.decision === "agreed" ? "enpAgree" : "enpDisagree"
		return this.act(ctx, input.id, action, async row => {
			const now = new Date()
			const note = input.note.trim()
			// 1 Qredit is debited from this ENP at the super admin's final decision (approve or
			// decline), so refuse here, before anything is saved, when it could not be covered.
			await this.assertEnpCanCoverDecision(row)
			if (input.decision === "agreed") {
				const feePhp = this.parseFee(input.feePhp)
				const v = input.verification!
				const signature = input.signature
				if (!signature?.imageDataUrl?.startsWith("data:image/")) {
					throw new ORPCError("BAD_REQUEST", { message: ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE })
				}
				const verification: Required<NotarialCtcVerificationInput> = {
					commissionResult: v.commissionResult,
					commissionValidFrom: v.commissionValidFrom?.trim() ?? "",
					commissionValidTo: v.commissionValidTo?.trim() ?? "",
					recordResults: [...new Set(v.recordResults)],
					releaseItems: [...new Set(v.releaseItems)],
					releaseOther: v.releaseOther?.trim() ?? "",
				}
				const acknowledgment: NotarialCtcAcknowledgment = {
					dateLabel: formatCtcLetterDate(now),
					referenceNo: row.referenceNo,
					requester: this.requesterOf(row),
					dateOfRequest: this.letterOf(row).dateOfRequest,
					record: this.clientRecordOf(row),
					feePhp,
				}
				return {
					patch: {
						feePhp,
						enpDecision: "agreed",
						enpNote: note,
						enpVerification: verification as unknown as Record<string, unknown>,
						enpReasons: [],
						enpReasonOther: null,
						enpDecidedAt: now,
						enpSignature: {
							imageDataUrl: signature.imageDataUrl,
							signatureType: signature.signatureType,
						},
						enpSignedByUserId: ctx!.userId,
						enpSignedAt: now,
						notices: {
							...row.notices,
							acknowledgment: acknowledgment as unknown as Record<string, unknown>,
						},
					},
					step: "enp_agreed",
					note,
					historyNote: `${note ? `${note} — ` : ""}Processing fee set to ₱${feePhp.toLocaleString("en-PH")}`,
				}
			}
			return {
				patch: {
					enpDecision: "disagreed",
					enpNote: note,
					enpVerification: null,
					enpReasons: [...new Set(input.reasons ?? [])],
					enpReasonOther: input.reasonOther?.trim() || null,
					enpDecidedAt: now,
				},
				step: "enp_disagreed",
				note,
			}
		})
	}

	/**
	 * The ENP changes the processing fee while the request still awaits the client's payment
	 * (before a payment is submitted; also after the super admin returned one). The
	 * Acknowledgment is rebuilt with the new amount and the client is told.
	 */
	async enpUpdateFee(
		ctx: QlegalSessionContext | null,
		input: NotarialRequestEnpFeeInput
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, input.id, "enpUpdateFee", async row => {
			const feePhp = this.parseFee(input.feePhp)
			const previous = row.feePhp
			const notice = row.notices?.acknowledgment as unknown as NotarialCtcAcknowledgment | undefined
			if (!notice) {
				throw new ORPCError("BAD_REQUEST", { message: "This request has no Acknowledgment yet" })
			}
			const acknowledgment: NotarialCtcAcknowledgment = { ...notice, feePhp }
			const note = `Processing fee changed from ₱${previous.toLocaleString("en-PH")} to ₱${feePhp.toLocaleString("en-PH")}`
			return {
				patch: {
					feePhp,
					notices: {
						...row.notices,
						acknowledgment: acknowledgment as unknown as Record<string, unknown>,
					},
				},
				step: "fee_updated",
				note,
			}
		})
	}

	// ── payment (client → NotarioPH, confirmed by the super admin) ───────────────────────────

	async submitPayment(
		ctx: QlegalSessionContext | null,
		input: SubmitNotarialRequestPaymentInput
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, input.id, "submitPayment", async row => {
			const proof = input.proofFileObjectId.trim()
			await this.assertFilesOwned(row.clientUserId, [proof])
			return {
				patch: {
					paymentReference: input.reference.trim(),
					paymentProofFileObjectId: proof,
					paymentSubmittedAt: new Date(),
					paymentRejectedNote: null,
				},
				step: "payment_submitted",
				note: `Payment reference ${input.reference.trim()}`,
			}
		})
	}

	async adminConfirmPayment(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, id, "adminConfirmPayment", async () => ({
			patch: { paidAt: new Date(), paymentConfirmedByUserId: ctx!.userId },
			step: "payment_confirmed",
			note: "Payment confirmed",
		}))
	}

	async adminRejectPayment(
		ctx: QlegalSessionContext | null,
		input: { id: string; note: string }
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, input.id, "adminRejectPayment", async () => ({
			patch: { paymentRejectedNote: input.note.trim(), paymentSubmittedAt: null },
			step: "payment_rejected",
			note: input.note.trim(),
		}))
	}

	// ── super admin final decision ───────────────────────────────────────────────────────────

	async adminApprove(
		ctx: QlegalSessionContext | null,
		input: AdminApproveNotarialRequestInput
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, input.id, "adminApprove", async row => {
			const now = new Date()
			const qredit = await this.chargeEnpDecisionQredit(row, "approved", now)
			const verification = (row.enpVerification ?? {}) as Partial<NotarialCtcVerificationInput>
			const items = (verification.releaseItems ?? []) as NotarialCtcReleaseItem[]
			const other = verification.releaseOther?.trim() ?? ""
			const snapshot = row.enbSnapshot
			const dateOfRelease = formatCtcLetterDate(now)
			const notice: NotarialCtcApprovalNotice = {
				dateOfApproval: formatCtcLetterDate(now),
				referenceNo: row.referenceNo,
				requester: this.requesterOf(row),
				dateOfRequest: this.letterOf(row).dateOfRequest,
				record: this.enbRecordOf(row),
				commissionResult: verification.commissionResult ?? null,
				commissionValidFrom: verification.commissionValidFrom ?? "",
				commissionValidTo: verification.commissionValidTo ?? "",
				recordResults: verification.recordResults ?? [],
				releaseItems: items,
				releaseOther: other,
				modeOfRelease: input.modeOfRelease.trim(),
				dateOfRelease,
				// Signed by the ENP (their Agree signature); the super admin only approves.
				enpSignatory: {
					name: snapshot.enpName,
					address: snapshot.enpAddress,
					email: snapshot.enpEmail,
				},
				attachments: items.map(item =>
					item === "other" ? other : NOTARIAL_CTC_RELEASE_ITEM_LABELS[item]
				),
			}
			return {
				patch: {
					adminDecision: "approved",
					adminNote: input.note?.trim() || null,
					adminDecidedByUserId: ctx!.userId,
					adminDecidedAt: now,
					release: { modeOfRelease: notice.modeOfRelease, dateOfRelease, items, other },
					releasedAt: now,
					notices: {
						...row.notices,
						approval: notice as unknown as Record<string, unknown>,
						qredit: qredit as unknown as Record<string, unknown>,
					},
				},
				step: "approved",
				note: input.note?.trim() || null,
				historyNote: this.qreditHistoryNote(input.note?.trim() || null),
			}
		})
	}

	async adminDecline(
		ctx: QlegalSessionContext | null,
		input: AdminDeclineNotarialRequestInput
	): Promise<NotarialRequestDetail> {
		return this.act(ctx, input.id, "adminDecline", async row => {
			const reasons = (
				input.reasons && input.reasons.length > 0 ? input.reasons : row.enpReasons
			) as NotarialCtcDenialReason[]
			if (reasons.length === 0) {
				throw new ORPCError("BAD_REQUEST", { message: "Tick at least one reason for declining." })
			}
			const now = new Date()
			const qredit = await this.chargeEnpDecisionQredit(row, "declined", now)
			const notice: NotarialCtcDenialNotice = {
				dateOfDenial: formatCtcLetterDate(now),
				denialReferenceNo: `${row.referenceNo}-D`,
				requester: this.requesterOf(row),
				dateOfRequest: this.letterOf(row).dateOfRequest,
				record: this.clientRecordOf(row),
				reasons: [...new Set(reasons)],
				reasonOther: input.reasonOther?.trim() || row.enpReasonOther?.trim() || "",
				explanation: input.explanation.trim(),
				requirements: (input.requirements ?? []).map(r => r.trim()).filter(Boolean),
			}
			return {
				patch: {
					adminDecision: "declined",
					adminNote: input.explanation.trim(),
					adminDecidedByUserId: ctx!.userId,
					adminDecidedAt: now,
					notices: {
						...row.notices,
						denial: notice as unknown as Record<string, unknown>,
						qredit: qredit as unknown as Record<string, unknown>,
					},
				},
				step: "declined",
				note: input.explanation.trim(),
				historyNote: this.qreditHistoryNote(input.explanation.trim()),
			}
		})
	}

	// ── documents ────────────────────────────────────────────────────────────────────────────

	async getDocumentPdf(
		ctx: QlegalSessionContext | null,
		input: { id: string; document: NotarialRequestDocumentKind }
	): Promise<NotarialRequestDocumentPdf> {
		const { row } = await this.loadForViewer(ctx, input.id)
		if (!notarialRequestAvailableDocuments(row).includes(input.document)) {
			throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		}
		const buffer = await this.renderDocument(row, input.document)
		return {
			filename: notarialRequestDocumentFilename(input.document, row.referenceNo),
			base64: buffer.toString("base64"),
		}
	}

	/**
	 * The released copy: the sealed notarized PDF of the matched ENB entry, streamed through the
	 * registry (as the entry's ENP) only after the super admin approved and the ENP released the
	 * notarized document. Client owner or super admin only.
	 */
	async streamReleasedCopy(
		ctx: QlegalSessionContext | null,
		id: string,
		res: Response,
		opts: { download?: boolean } = {}
	): Promise<void> {
		let loaded: { row: RequestRow; viewerRole: NotarialRequestViewerRole }
		try {
			loaded = await this.loadForViewer(ctx, id)
		} catch {
			throw new NotFoundException("Request not found")
		}
		const { row, viewerRole } = loaded
		// The ENP opens the sealed PDF from their own book; the super admin may check it before
		// deciding; the client only once it is released.
		if (
			viewerRole === "enp" ||
			(viewerRole === "client" && !notarialRequestReleasedCopyAvailable(row))
		) {
			throw new NotFoundException("The released copy is not available")
		}
		// Before approval only the super admin gets here: they check the sealed record itself.
		if (!row.notices?.approval) {
			await this.registry.streamActNotarizedPdf(row.enpUserId, row.registryActId, res, {
				download: opts.download,
			})
			return
		}
		// After approval: ONE PDF, the Approval letter first, then the approved records.
		const pdf = await this.renderReleasedCopy(row)
		res.setHeader("Content-Type", "application/pdf")
		res.setHeader(
			"Content-Disposition",
			`${opts.download ? "attachment" : "inline"}; filename="${notarialRequestReleasedCopyFilename(row.referenceNo)}"`
		)
		res.setHeader("Cache-Control", "private, no-store")
		res.status(200).send(pdf)
	}

	/**
	 * The approved CTC the client receives: the generated Notice of Approval (ENP signature,
	 * verification results, records released, mode and date of release, reference no.,
	 * "Attachments:") as the first pages, then the approved records after it. Today the only
	 * record we can attach is the sealed notarized document, when its box was ticked.
	 */
	private async renderReleasedCopy(row: RequestRow): Promise<Buffer> {
		const approval = await this.renderDocument(row, "approval")
		if (!releaseIncludesSealedCopy(row.release?.items)) return approval
		const capture = createPdfCapture()
		await this.registry.streamActNotarizedPdf(row.enpUserId, row.registryActId, capture.res, {
			download: true,
		})
		const sealed = capture.bytes()
		if (!sealed?.length) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "The sealed notarized document could not be attached to the approval letter.",
			})
		}
		// Overlay only: a copy of the sealed pages gets "CERTIFIED TRUE COPY" and this
		// request's ENP signature inside the existing seal card; the registry original is never written.
		const stamped = await stampCertifiedTrueCopyOnSealedPages(
			sealed,
			row.enpSignature?.imageDataUrl ?? null,
			row.enbSnapshot?.enpName ?? this.letterOf(row).enpName ?? null
		)
		return mergePdfBuffers([approval, stamped])
	}

	/**
	 * One of the client's uploads on this request (ID, proof of authority, own copy, payment
	 * proof), for the people on the request. Read by request, not by raw file id, so the super
	 * admin can open them without a file-level grant and nobody can open an unrelated file.
	 */
	async openRequestFileStream(
		ctx: QlegalSessionContext | null,
		id: string,
		slot: NotarialRequestFileSlot
	) {
		let loaded: { row: RequestRow; viewerRole: NotarialRequestViewerRole }
		try {
			loaded = await this.loadForViewer(ctx, id)
		} catch {
			throw new NotFoundException("Request not found")
		}
		const { row, viewerRole } = loaded
		const fileId = notarialRequestFileId(row, slot)
		if (!fileId || (slot === "payment_proof" && viewerRole === "enp")) {
			throw new NotFoundException("File not found")
		}
		const [file] = await db
			.select({ bucket: fileObjects.bucket, s3Key: fileObjects.s3Key, mime: fileObjects.mime })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileId),
					eq(fileObjects.ownerUserId, row.clientUserId),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) throw new NotFoundException("File not found")
		const opened = await this.storage.openReadStream(file.bucket as QlegalFileBucket, file.s3Key)
		return { ...opened, contentType: file.mime?.trim() || opened.contentType }
	}

	// ── internals ────────────────────────────────────────────────────────────────────────────

	/** Whole pesos from `NOTARIAL_REQUEST_FEE_MIN_PHP` to `NOTARIAL_REQUEST_FEE_MAX_PHP`. */
	private parseFee(value: number | null | undefined): number {
		const parsed = NotarialRequestFeePhpSchema.safeParse(value)
		if (!parsed.success) {
			throw new ORPCError("BAD_REQUEST", { message: NOTARIAL_REQUEST_FEE_INVALID_MESSAGE })
		}
		return parsed.data
	}

	private enpNameOf(row: RequestRow): string {
		return row.enbSnapshot?.enpName ?? this.letterOf(row).enpName ?? ""
	}

	/** Before the ENP decides: refuse when the 1 Qredit due at the final decision is not covered. */
	private async assertEnpCanCoverDecision(row: RequestRow): Promise<void> {
		await this.tokens.assertEnpNotarialRequestProcessingAffordable({
			userId: row.enpUserId,
			requestId: row.id,
			messages: {
				insufficient: NOTARIAL_REQUEST_ENP_QREDITS_REQUIRED_MESSAGE,
				postpaidLimit: NOTARIAL_REQUEST_ENP_POSTPAID_LIMIT_MESSAGE,
			},
		})
	}

	/**
	 * Debit 1 Qredit from the request's ENP at the super admin's final decision (approve and
	 * decline alike). Exactly once per request: the ledger entry is keyed by the request id (a
	 * repeat finds it and charges nothing) and the status-guarded transition lets only one final
	 * decision through. Throws, before anything is saved, when the ENP cannot cover it.
	 */
	private async chargeEnpDecisionQredit(
		row: RequestRow,
		outcome: "approved" | "declined",
		now: Date
	): Promise<{ qredits: number; chargedAt: string; outcome: "approved" | "declined" }> {
		const enpName = this.enpNameOf(row)
		await this.tokens.chargeEnpNotarialRequestProcessing({
			userId: row.enpUserId,
			requestId: row.id,
			appointmentId: null,
			referenceNo: row.referenceNo,
			detail: `Notarial Request ${row.referenceNo} ${outcome} by the super admin. 1 Qredit (PHP 50) is non-refundable.`,
			metadata: { source: "notarial_requests_ctc", outcome },
			messages: {
				insufficient: notarialRequestAdminQreditsMessage(enpName, "balance"),
				postpaidLimit: notarialRequestAdminQreditsMessage(enpName, "postpaid"),
			},
		})
		return {
			qredits: NOTARIAL_REQUEST_ENP_DECISION_QREDITS,
			chargedAt: now.toISOString(),
			outcome,
		}
	}

	private qreditHistoryNote(note: string | null): string {
		return `${note ? `${note} — ` : ""}${NOTARIAL_REQUEST_ENP_DECISION_QREDITS} Qredit debited from the ENP`
	}

	private async act(
		ctx: QlegalSessionContext | null,
		id: string,
		action: NotarialRequestAction,
		work: (row: RequestRow) => Promise<{
			patch: Patch
			step: NotarialRequestStep | null
			note: string | null
			/** Shown in the history instead of `note` (the email keeps `note`). */
			historyNote?: string | null
		}>
	): Promise<NotarialRequestDetail> {
		const userId = this.requireUser(ctx)
		const { row, viewerRole } = await this.loadForViewer(ctx, id)
		const actor = notarialRequestActor(action)
		if (viewerRole !== actor) {
			throw new ORPCError("FORBIDDEN", {
				message:
					actor === "enp"
						? "Only the ENP this request is addressed to can do this"
						: actor === "admin"
							? "Only a super admin can do this"
							: "Only the requesting client can do this",
			})
		}
		const error = notarialRequestTransitionError(action, row)
		if (error) throw new ORPCError("BAD_REQUEST", { message: error })
		const result = await work(row)
		const updated = await this.transition(
			row,
			action,
			userId,
			result.patch,
			result.historyNote === undefined ? result.note : result.historyNote
		)
		if (result.step) await this.sendStepEmails(updated, result.step, result.note)
		return this.toDetail(updated, viewerRole)
	}

	/** Save the patch and next status, guarded on the status the action started from. */
	private async transition(
		row: RequestRow,
		action: NotarialRequestAction,
		byUserId: string,
		patch: Patch,
		note: string | null
	): Promise<RequestRow> {
		const now = new Date()
		const status = notarialRequestNextStatus(action)
		const history = [...(row.history ?? []), { at: now.toISOString(), status, byUserId, note }]
		const [updated] = await db
			.update(notarialRequests)
			.set({ ...patch, status, history, updatedAt: now })
			.where(and(eq(notarialRequests.id, row.id), eq(notarialRequests.status, row.status)))
			.returning()
		if (!updated) {
			throw new ORPCError("CONFLICT", {
				message: "This request has moved on. Refresh to see its current status.",
			})
		}
		return updated
	}

	private async loadForViewer(
		ctx: QlegalSessionContext | null,
		id: string
	): Promise<{ row: RequestRow; viewerRole: NotarialRequestViewerRole }> {
		const userId = this.requireUser(ctx)
		const [row] = await db
			.select()
			.from(notarialRequests)
			.where(eq(notarialRequests.id, id))
			.limit(1)
		const notFound = new ORPCError("NOT_FOUND", { message: "Request not found" })
		if (!row) throw notFound
		const viewerRole = notarialRequestViewerRole({
			viewerUserId: userId,
			viewerRole: ctx?.role,
			clientUserId: row.clientUserId,
			enpUserId: row.enpUserId,
		})
		if (!viewerRole) throw notFound
		return { row, viewerRole }
	}

	private async loadCertifiedEnp(enpUserId: string): Promise<{
		userId: string
		name: string
		commissionNo: string
		address: string
		email: string
	} | null> {
		const id = enpUserId.trim()
		if (!id) return null
		const [enp] = await db
			.select({
				userId: enpProfiles.userId,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				npnCommissionNo: enpProfiles.npnCommissionNo,
				notaryAddress: enpProfiles.notaryAddress,
				certificateStatus: enpProfiles.certificateStatus,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, id))
			.limit(1)
		if (!enp || enp.certificateStatus !== "certified") return null
		return {
			userId: enp.userId,
			name: formatEnpName(enp),
			commissionNo: enp.npnCommissionNo?.trim() ?? "",
			address: enp.notaryAddress?.trim() ?? "",
			email: enp.email ?? "",
		}
	}

	private async findEntry(enpUserId: string, entryNumber: string) {
		const candidates = await db
			.select({
				id: registryActs.id,
				entryNumber: registryActs.entryNumber,
				actNumber: registryActs.actNumber,
				pageNo: registryActs.pageNo,
				bookNo: registryActs.bookNo,
				executedAt: registryActs.executedAt,
				completionStatus: registryActs.completionStatus,
				actType: registryActs.actType,
				title: registryActs.title,
				parties: registryActs.parties,
				appointmentId: registryActs.appointmentId,
			})
			.from(registryActs)
			.where(eq(registryActs.enpUserId, enpUserId.trim()))
			.orderBy(desc(registryActs.executedAt))
			.limit(ENTRY_CANDIDATE_LIMIT)
		return findMatchingEntry(candidates, entryNumber)
	}

	private snapshotOf(
		act: NonNullable<Awaited<ReturnType<NotarialRequestsService["findEntry"]>>>,
		enp: { name: string; commissionNo: string; address: string; email: string }
	): NotarialRequestEnbSnapshot {
		const parties = (act.parties ?? []).map(p => ({ name: p.name ?? "", role: p.role ?? "" }))
		return {
			registryActId: act.id,
			entryNumber: act.entryNumber?.trim() || act.actNumber,
			actNumber: act.actNumber,
			bookNo: act.bookNo ?? null,
			pageNo: act.pageNo ?? null,
			actType: act.actType,
			title: act.title,
			executedAt: dateToIsoOrEpoch(act.executedAt),
			dateOfNotarization: formatCtcLetterDate(act.executedAt),
			principals: principalsOf(parties),
			parties,
			completionStatus: act.completionStatus ?? "completed",
			enpName: enp.name,
			commissionNo: enp.commissionNo,
			enpAddress: enp.address,
			enpEmail: enp.email,
			appointmentId: act.appointmentId ?? null,
		}
	}

	private letterOf(row: RequestRow): NotarialCtcRequestLetterFields {
		return row.letter as unknown as NotarialCtcRequestLetterFields
	}

	private requesterOf(row: RequestRow) {
		const l = this.letterOf(row)
		return { name: l.requestingPartyName, address: l.address, email: l.email }
	}

	/** The record as the client described it (acknowledgment and denial notices). */
	private clientRecordOf(row: RequestRow): NotarialCtcRecordDetails {
		const l = this.letterOf(row)
		return {
			enpName: l.enpName,
			commissionNo: l.commissionNo,
			dateOfNotarization: l.dateOfNotarization,
			documentType: l.documentType,
			principals: l.principals,
			enbEntryNo: l.enbEntryNo,
		}
	}

	/** The record as the ENB holds it (Notice of Approval, after the ENP confirmed it). */
	private enbRecordOf(row: RequestRow): NotarialCtcRecordDetails {
		const s = row.enbSnapshot
		return {
			enpName: s.enpName,
			commissionNo: s.commissionNo || this.letterOf(row).commissionNo,
			dateOfNotarization: s.dateOfNotarization,
			documentType: s.title,
			principals: s.principals,
			enbEntryNo: s.entryNumber,
		}
	}

	private async renderDocument(
		row: RequestRow,
		kind: NotarialRequestDocumentKind
	): Promise<Buffer> {
		if (kind === "request_letter") {
			return renderNotarialRecordPdf(buildNotarialCtcRequestLetter(this.letterOf(row)), {
				signatureImageDataUrl: row.signature.imageDataUrl,
			})
		}
		const notice = row.notices?.[kind] as unknown
		if (!notice) throw new ORPCError("NOT_FOUND", { message: "This document is not available yet" })
		switch (kind) {
			case "acknowledgment":
				return renderNotarialRecordPdf(
					buildNotarialCtcAcknowledgment({
						...(notice as NotarialCtcAcknowledgment),
						// Acknowledgments saved before the ENP set the fee carry the row's amount.
						feePhp: (notice as Partial<NotarialCtcAcknowledgment>).feePhp ?? row.feePhp,
					})
				)
			case "approval":
				return renderNotarialRecordPdf(
					buildNotarialCtcApprovalNotice(notice as NotarialCtcApprovalNotice),
					{ signatureImageDataUrl: row.enpSignature?.imageDataUrl ?? null }
				)
			case "denial":
				return renderNotarialRecordPdf(
					buildNotarialCtcDenialNotice(notice as NotarialCtcDenialNotice)
				)
		}
	}

	/** Step emails with the matching PDF attached. A send failure never fails the step. */
	private async sendStepEmails(
		row: RequestRow,
		step: NotarialRequestStep,
		note: string | null = null
	): Promise<void> {
		const items: EmailDeliveryItem[] = []
		let fatal: string | undefined
		try {
			const people = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(inArray(users.id, [row.clientUserId, row.enpUserId]))
			const emailOf = (id: string) => people.find(u => u.id === id)?.email ?? null
			const messages = notarialRequestStepEmails(step, {
				requestId: row.id,
				referenceNo: row.referenceNo,
				requesterName: this.letterOf(row).requestingPartyName,
				enpName: row.enbSnapshot.enpName,
				entryNumber: row.enteredEntryNo,
				clientEmail: emailOf(row.clientUserId),
				enpEmail: emailOf(row.enpUserId),
				quanbyEmails: parseQuanbyRecipients(env.NOTARIAL_REQUEST_QUANBY_EMAILS),
				appUrl: publicAppUrl(),
				note,
				feePhp: row.feePhp,
			})
			const pdfs = new Map<string, Buffer>()
			for (const message of messages) {
				try {
					const attachments = []
					if (message.attachment) {
						// The client's approval email carries the whole approved CTC (letter + records);
						// everyone else gets the single letter.
						const released = message.template === "notarial_ctc_approved_client"
						const cacheKey = released ? "released_copy" : message.attachment
						let pdf = pdfs.get(cacheKey)
						if (!pdf) {
							pdf = released
								? await this.renderReleasedCopy(row)
								: await this.renderDocument(row, message.attachment)
							pdfs.set(cacheKey, pdf)
						}
						attachments.push({
							filename: released
								? notarialRequestReleasedCopyFilename(row.referenceNo)
								: notarialRequestDocumentFilename(message.attachment, row.referenceNo),
							content: pdf,
							contentType: "application/pdf",
						})
					}
					await this.email.sendTransactional(message.to, message.template, message.vars, {
						attachments,
					})
					items.push({ template: message.template, to: message.to, ok: true })
				} catch (err) {
					const error = String(err)
					this.logger.warn(
						`Notarial request email ${message.template} for ${row.referenceNo} failed: ${error}`
					)
					items.push({ template: message.template, to: message.to, ok: false, error })
				}
			}
		} catch (err) {
			fatal = String(err)
			this.logger.warn(`Notarial request emails for ${row.referenceNo} failed: ${fatal}`)
		}
		await this.persistEmailDelivery(row, step, items, fatal)
	}

	/** Persist send results on `notices.emailDelivery` (never throws). */
	private async persistEmailDelivery(
		row: RequestRow,
		step: NotarialRequestStep,
		items: EmailDeliveryItem[],
		error?: string
	): Promise<void> {
		try {
			const notices = mergeEmailDeliveryNotice(
				((row.notices ?? {}) as Record<string, Record<string, unknown>>),
				step,
				items,
				error
			)
			await db.update(notarialRequests).set({ notices }).where(eq(notarialRequests.id, row.id))
			row.notices = notices as RequestRow["notices"]
		} catch (err) {
			this.logger.warn(
				`Notarial request email log for ${row.referenceNo} failed: ${String(err)}`
			)
		}
	}

	private async assertFilesOwned(ownerUserId: string, ids: string[]): Promise<void> {
		const unique = [...new Set(ids.filter(Boolean))]
		if (unique.length === 0) return
		const rows = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					inArray(fileObjects.id, unique),
					eq(fileObjects.ownerUserId, ownerUserId),
					eq(fileObjects.purpose, "appointment_attachment"),
					isNull(fileObjects.deletedAt)
				)
			)
		if (rows.length !== unique.length) {
			throw new ORPCError("BAD_REQUEST", {
				message: "One of the files was not found. Upload it again.",
			})
		}
	}

	private async assertNoOpenRequest(clientUserId: string, registryActId: string): Promise<void> {
		const open = await db
			.select({ id: notarialRequests.id })
			.from(notarialRequests)
			.where(
				and(
					eq(notarialRequests.clientUserId, clientUserId),
					eq(notarialRequests.registryActId, registryActId),
					notInArray(notarialRequests.status, [...NOTARIAL_REQUEST_CLOSED_STATUSES])
				)
			)
			.limit(1)
		if (open.length > 0) {
			throw new ORPCError("CONFLICT", {
				message: "You already have an open Certified True Copy request for this entry.",
			})
		}
	}

	private requireUser(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	private requireSuperAdmin(ctx: QlegalSessionContext | null): string {
		const userId = this.requireUser(ctx)
		if (ctx?.role !== "super_admin") {
			throw new ORPCError("FORBIDDEN", { message: "Only a super admin can do this" })
		}
		return userId
	}

	/** Clients (and ENPs requesting as a principal) only, same rule as Notarized. */
	private async assertPrincipalAccess(ctx: QlegalSessionContext): Promise<void> {
		if (ctx.role === "client" || ctx.role === "enp") return
		const refusal = new ORPCError("FORBIDDEN", {
			message: "Notarial requests are available to client accounts only",
		})
		if (ctx.role === "admin" || ctx.role === "super_admin" || ctx.role === "sub_org_admin") {
			throw refusal
		}
		const [clientRow] = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, ctx.userId))
			.limit(1)
		if (!clientRow) throw refusal
	}

	private async assertIdentityVerified(clientUserId: string): Promise<void> {
		const [client] = await db
			.select({ identityStatus: clientProfiles.identityStatus })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, clientUserId))
			.limit(1)
		if (client?.identityStatus !== "verified") {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Complete identity verification on your Profile before requesting a Certified True Copy",
			})
		}
	}

	private toSummary(row: RequestRow): NotarialRequestSummary {
		return {
			id: row.id,
			type: "ctc",
			referenceNo: row.referenceNo,
			status: row.status as NotarialRequestStatus,
			enpUserId: row.enpUserId,
			enpName: row.enbSnapshot?.enpName ?? this.letterOf(row).enpName ?? "",
			requesterName: this.letterOf(row).requestingPartyName ?? "",
			entryNumber: row.enteredEntryNo,
			enpDecision: row.enpDecision ?? null,
			paidAt: row.paidAt ? dateToIsoOrEpoch(row.paidAt) : null,
			createdAt: dateToIsoOrEpoch(row.createdAt),
			updatedAt: dateToIsoOrEpoch(row.updatedAt),
		}
	}

	private qreditOf(row: RequestRow): NotarialRequestDetail["qredit"] {
		const charged = row.notices?.qredit as
			| { chargedAt?: string; outcome?: "approved" | "declined" }
			| undefined
		return {
			qredits: NOTARIAL_REQUEST_ENP_DECISION_QREDITS,
			chargedAt: charged?.chargedAt ?? null,
			outcome: charged?.outcome ?? null,
		}
	}

	private toDetail(row: RequestRow, viewerRole: NotarialRequestViewerRole): NotarialRequestDetail {
		const isClient = viewerRole === "client"
		const iso = (d: Date | null | undefined) => (d ? dateToIsoOrEpoch(d) : null)
		const verification = (row.enpVerification ?? null) as NotarialCtcVerificationInput | null
		return {
			...this.toSummary(row),
			viewerRole,
			letter: this.letterOf(row),
			signedAt: dateToIsoOrEpoch(row.signedAt),
			// The client's e-signature as signed, for the signed-letter preview (viewers only).
			signatureImageDataUrl: row.signature?.imageDataUrl ?? null,
			files: {
				validIdFileObjectId: row.files.validIdFileObjectId,
				actingOnBehalf: row.files.actingOnBehalf,
				authorityFileObjectId: row.files.authorityFileObjectId ?? null,
				notarizedDocumentFileObjectId: row.files.notarizedDocumentFileObjectId ?? null,
			},
			// Privacy: the client never receives the ENB entry, only "matched" at submit time.
			enbEntry: isClient ? null : row.enbSnapshot,
			enpReview:
				row.enpDecision && row.enpDecidedAt
					? {
							decision: row.enpDecision,
							note: isClient ? "" : (row.enpNote ?? ""),
							verification: isClient
								? null
								: verification
									? {
											commissionResult: verification.commissionResult,
											commissionValidFrom: verification.commissionValidFrom ?? "",
											commissionValidTo: verification.commissionValidTo ?? "",
											recordResults: verification.recordResults ?? [],
											releaseItems: verification.releaseItems ?? [],
											releaseOther: verification.releaseOther ?? "",
										}
									: null,
							reasons: isClient ? [] : ((row.enpReasons ?? []) as NotarialCtcDenialReason[]),
							reasonOther: isClient ? "" : (row.enpReasonOther ?? ""),
							decidedAt: dateToIsoOrEpoch(row.enpDecidedAt),
						}
					: null,
			fee: { feePhp: row.feePhp > 0 ? row.feePhp : null },
			// The 1 Qredit debited from the ENP at the final decision: ENP and super admin only.
			qredit: isClient ? null : this.qreditOf(row),
			payment: {
				reference: row.paymentReference ?? null,
				proofFileObjectId: row.paymentProofFileObjectId ?? null,
				submittedAt: iso(row.paymentSubmittedAt),
				paidAt: iso(row.paidAt),
				rejectedNote: row.paymentRejectedNote ?? null,
			},
			admin:
				row.adminDecision && row.adminDecidedAt
					? {
							decision: row.adminDecision,
							note: isClient && row.adminDecision === "approved" ? "" : (row.adminNote ?? ""),
							decidedAt: dateToIsoOrEpoch(row.adminDecidedAt),
						}
					: null,
			release: row.release
				? {
						modeOfRelease: row.release.modeOfRelease,
						dateOfRelease: row.release.dateOfRelease,
						items: row.release.items as NotarialCtcReleaseItem[],
						other: row.release.other ?? "",
					}
				: null,
			releasedCopyAvailable: notarialRequestReleasedCopyAvailable(row),
			availableDocuments: notarialRequestAvailableDocuments(row),
			history: (row.history ?? []).map(entry => ({
				at: entry.at,
				status: entry.status,
				note: isClient ? null : (entry.note ?? null),
			})),
		}
	}
}
