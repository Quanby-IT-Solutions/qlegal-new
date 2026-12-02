import type {
	ApproveInspectionInput,
	ApproveReproductionInput,
	DeclineInspectionInput,
	EnpUseOnlyBlock,
	InspectionApprovalNotice,
	InspectionDenialNotice,
	InspectionOutcome,
	NotarialEnpSignatory,
	NotarialRecordDocumentKind,
	NotarialRecordPrefill,
	NotarialRecordRequestKind,
	NotarialRecordRequestStatus,
	NotarialRecordReviewState,
	ReproductionAcknowledgment,
	ReproductionApprovalNotice,
	ReproductionReleaseCopyItem,
	ReproductionUnableToVerifyNotice,
	UnableToVerifyInput,
} from "@repo/contracts"

/**
 * RON-146 — the originating ENP's review of Inspection / Reproduction requests. Pure transition
 * rules and notice builders; the service does the database work, the Qredit charge and emails.
 */

export type NotarialReviewAction =
	| "open"
	| "saveEnpUseOnly"
	| "requestRequirements"
	| "submitAdditionalInfo"
	| "approveInspection"
	| "declineInspection"
	| "acceptReproduction"
	| "returnReproduction"
	| "sendFeeQuote"
	| "submitPayment"
	| "confirmPayment"
	| "startVerification"
	| "approveReproduction"
	| "unableToVerify"
	// RON-147: fulfilment
	| "confirmAttendance"
	| "rescheduleInspection"
	| "markNoShow"
	| "signInspectionEntry"
	| "recordInspectionOutcome"
	| "releaseReproduction"
	// RON-161: a reproduction "Made available for inspection" goes straight into scheduling.
	| "scheduleInspectionRelease"

type Rule = {
	actor: "enp" | "principal"
	kinds: NotarialRecordRequestKind[]
	from: NotarialRecordRequestStatus[]
	/**
	 * RON-160: the ENP's ENP Secretary may also run this ENP action (scheduling and preparing the
	 * fee). Approve, decline, accept (1 Qredit), confirm payment, verify, outcome, release and
	 * signing stay with the originating ENP.
	 */
	secretaryMayAct?: boolean
}

const OPEN_STATUSES: NotarialRecordRequestStatus[] = [
	"received",
	"under_review",
	"pending_requirements",
	"approved_scheduled",
	"accepted",
	"awaiting_payment",
	"paid",
	"under_verification",
	"approved",
	"unable_to_verify",
]

const RULES: Record<NotarialReviewAction, Rule> = {
	open: { actor: "enp", kinds: ["inspection"], from: ["received"] },
	saveEnpUseOnly: { actor: "enp", kinds: ["inspection", "reproduction"], from: OPEN_STATUSES },
	requestRequirements: { actor: "enp", kinds: ["inspection"], from: ["received", "under_review"] },
	submitAdditionalInfo: {
		actor: "principal",
		kinds: ["inspection", "reproduction"],
		from: ["pending_requirements", "unable_to_verify"],
	},
	// RON-158: an inspection may carry an ENP-quoted fee; approval waits until it is paid.
	approveInspection: {
		actor: "enp",
		kinds: ["inspection"],
		from: ["received", "under_review", "paid"],
	},
	declineInspection: {
		actor: "enp",
		kinds: ["inspection"],
		from: ["received", "under_review", "pending_requirements", "awaiting_payment", "paid"],
	},
	acceptReproduction: { actor: "enp", kinds: ["reproduction"], from: ["received"] },
	returnReproduction: { actor: "enp", kinds: ["reproduction"], from: ["received"] },
	sendFeeQuote: {
		actor: "enp",
		kinds: ["inspection", "reproduction"],
		from: ["accepted", "under_review"],
		secretaryMayAct: true,
	},
	submitPayment: {
		actor: "principal",
		kinds: ["inspection", "reproduction"],
		from: ["awaiting_payment"],
	},
	confirmPayment: {
		actor: "enp",
		kinds: ["inspection", "reproduction"],
		from: ["awaiting_payment"],
	},
	startVerification: { actor: "enp", kinds: ["reproduction"], from: ["accepted", "paid"] },
	approveReproduction: { actor: "enp", kinds: ["reproduction"], from: ["under_verification"] },
	unableToVerify: { actor: "enp", kinds: ["reproduction"], from: ["under_verification"] },
	// RON-161: a reproduction reaches approved_scheduled only through scheduleInspectionRelease.
	confirmAttendance: {
		actor: "principal",
		kinds: ["inspection", "reproduction"],
		from: ["approved_scheduled"],
	},
	rescheduleInspection: {
		actor: "enp",
		kinds: ["inspection", "reproduction"],
		from: ["approved_scheduled"],
		secretaryMayAct: true,
	},
	markNoShow: { actor: "enp", kinds: ["inspection", "reproduction"], from: ["approved_scheduled"] },
	signInspectionEntry: {
		actor: "principal",
		kinds: ["inspection", "reproduction"],
		from: ["approved_scheduled"],
	},
	recordInspectionOutcome: {
		actor: "enp",
		kinds: ["inspection", "reproduction"],
		from: ["approved_scheduled"],
	},
	releaseReproduction: { actor: "enp", kinds: ["reproduction"], from: ["approved"] },
	scheduleInspectionRelease: {
		actor: "enp",
		kinds: ["reproduction"],
		from: ["approved"],
		secretaryMayAct: true,
	},
}

export function notarialReviewActor(action: NotarialReviewAction): "enp" | "principal" {
	return RULES[action].actor
}

/**
 * RON-160: whether this viewer may run the action. The principal's actions are the principal's;
 * ENP actions are the originating ENP's, plus an ENP Secretary covering that ENP where allowed.
 */
export function notarialActorAllowed(
	action: NotarialReviewAction,
	viewerRole: "principal" | "enp" | "secretary",
	secretaryCanActForEnp: boolean
): boolean {
	const rule = RULES[action]
	if (viewerRole === rule.actor) return true
	return (
		rule.actor === "enp" &&
		viewerRole === "secretary" &&
		Boolean(rule.secretaryMayAct) &&
		secretaryCanActForEnp
	)
}

export function notarialSecretaryMayAct(action: NotarialReviewAction): boolean {
	return Boolean(RULES[action].secretaryMayAct)
}

/**
 * RON-161: a reproduction approved with release mode "Made available for inspection" is released
 * by scheduling an inspection, not by the plain release; other modes keep the plain release.
 */
export function inspectionReleaseError(
	action: "releaseReproduction" | "scheduleInspectionRelease",
	releaseMode: string | null | undefined
): string | null {
	if (action === "releaseReproduction" && releaseMode === "inspection") {
		return "This copy is made available for inspection. Schedule the inspection to release it."
	}
	if (action === "scheduleInspectionRelease" && releaseMode !== "inspection") {
		return "Only a reproduction made available for inspection is released by scheduling an inspection"
	}
	return null
}

/** Why the action cannot run now, or null when it can. */
export function notarialTransitionError(
	action: NotarialReviewAction,
	row: { kind: NotarialRecordRequestKind; status: string }
): string | null {
	const rule = RULES[action]
	if (!rule.kinds.includes(row.kind)) {
		return `This action is not available on ${row.kind} requests`
	}
	if (!(rule.from as string[]).includes(row.status)) {
		return "This request has moved on. Refresh to see its current status."
	}
	return null
}

/** The status after the action. */
export function notarialNextStatus(
	action: NotarialReviewAction,
	row: { kind: NotarialRecordRequestKind; status: string },
	opts: { outcome?: InspectionOutcome } = {}
): NotarialRecordRequestStatus {
	const current = row.status as NotarialRecordRequestStatus
	switch (action) {
		case "open":
			return "under_review"
		case "requestRequirements":
			return "pending_requirements"
		case "submitAdditionalInfo":
			return row.kind === "inspection" ? "under_review" : "under_verification"
		case "approveInspection":
			return "approved_scheduled"
		case "declineInspection":
			return "declined"
		case "acceptReproduction":
			return "accepted"
		case "returnReproduction":
			return "cancelled"
		case "sendFeeQuote":
			return "awaiting_payment"
		case "confirmPayment":
			return "paid"
		case "startVerification":
			return "under_verification"
		case "approveReproduction":
			return "approved"
		case "unableToVerify":
			return "unable_to_verify"
		case "markNoShow":
			return "no_show"
		case "recordInspectionOutcome":
			// "Rescheduled" keeps the inspection scheduled; every other outcome closes it. A
			// reproduction made available for inspection closes as released (RON-161).
			if (opts.outcome === "rescheduled") return "approved_scheduled"
			return row.kind === "reproduction" ? "released" : "completed"
		case "scheduleInspectionRelease":
			return "approved_scheduled"
		case "releaseReproduction":
			return "released"
		case "saveEnpUseOnly":
		case "submitPayment":
		case "confirmAttendance":
		case "rescheduleInspection":
		case "signInspectionEntry":
			return current
	}
}

// ── RON-147: fulfilment rules ────────────────────────────────────────────────────────────

/** Outcomes that mean the inspection was actually held. */
const HELD_OUTCOMES: InspectionOutcome[] = ["completed", "copy_provided", "ctc_issued"]

/**
 * Why the outcome cannot be recorded, or null. A held inspection needs the requester's signed
 * ENB access entry; "Copy Provided" needs the ENP's authorization in the Notice of Approval.
 */
export function inspectionOutcomeError(
	outcome: InspectionOutcome,
	state: { entrySigned: boolean; authorizedCopy: boolean }
): string | null {
	if (HELD_OUTCOMES.includes(outcome) && !state.entrySigned) {
		return "The requester has not signed the inspection entry in the ENB yet"
	}
	if (outcome === "copy_provided" && !state.authorizedCopy) {
		return "The Notice of Approval did not authorize a copy"
	}
	return null
}

/**
 * Why this released item cannot be downloaded by this viewer, or null. Only the principal's
 * own released copy, delivered electronically, and only the items the ENP approved.
 */
export function releaseCopyError(args: {
	viewerRole: "principal" | "enp" | "secretary"
	kind: NotarialRecordRequestKind
	status: string
	releaseMode: string | null
	approvedItems: readonly string[]
	item: ReproductionReleaseCopyItem
}): string | null {
	if (args.viewerRole !== "principal") return "Only the requesting principal can download the copy"
	if (args.kind !== "reproduction" || args.status !== "released") {
		return "The copy has not been released yet"
	}
	if (args.releaseMode !== "electronic") return "This copy is not delivered electronically"
	if (!args.approvedItems.includes(args.item)) return "This item was not approved for release"
	return null
}

// ── RON-157: built-in video meeting for a virtual inspection ─────────────────────────────

/** One LiveKit room per request; the join token grants only this room. */
export function inspectionMeetingRoomName(requestId: string): string {
	return `notarial-inspection-${requestId}`
}

/**
 * Why this viewer cannot join the inspection video room now, or null. Only the requesting
 * principal and the originating ENP join (no secretaries, no liveness / ID check), and only
 * while a virtual inspection is scheduled.
 */
export function inspectionMeetingError(args: {
	viewerRole: "principal" | "enp" | "secretary"
	status: string
	method: string | null | undefined
}): string | null {
	if (args.viewerRole !== "principal" && args.viewerRole !== "enp") {
		return "Only the requesting principal and the notary who notarized this record can join"
	}
	if (args.status !== "approved_scheduled") return "There is no scheduled inspection to join"
	if (args.method !== "virtual") return "This inspection is not virtual"
	return null
}

/** Notices issued so far, plus the signed request letter. */
export function notarialAvailableDocuments(row: {
	kind: NotarialRecordRequestKind
	notices: Record<string, unknown> | null | undefined
}): NotarialRecordDocumentKind[] {
	const issued = Object.keys(row.notices ?? {}) as NotarialRecordDocumentKind[]
	return [row.kind === "inspection" ? "inspection_request" : "reproduction_request", ...issued]
}

// ── notices ──────────────────────────────────────────────────────────────────────────────

export type NoticeContext = {
	referenceNo: string
	dateLabel: string
	prefill: NotarialRecordPrefill
	requester: { name: string; email: string; contact: string; company?: string | null }
	dateOfRequest: string
	enpContact: string
}

function signatory(ctx: NoticeContext): NotarialEnpSignatory {
	return {
		enpName: ctx.prefill.enpName,
		commissionNo: ctx.prefill.commissionNo,
		contact: ctx.enpContact,
	}
}

function inspectionDetails(ctx: NoticeContext) {
	return {
		requestingParty: ctx.requester.name,
		enpName: ctx.prefill.enpName,
		commissionNo: ctx.prefill.commissionNo,
		dateOfNotarization: ctx.prefill.dateOfNotarization,
		enbEntryNo: ctx.prefill.enbEntryNo,
		documentTitle: ctx.prefill.documentTitle,
		mode: ctx.prefill.mode,
	}
}

function reproductionDetails(ctx: NoticeContext) {
	return {
		enpName: ctx.prefill.enpName,
		commissionNo: ctx.prefill.commissionNo,
		enbEntryNo: ctx.prefill.enbEntryNo,
		dateOfNotarization: ctx.prefill.dateOfNotarization,
		documentTitle: ctx.prefill.documentTitle,
		mode: ctx.prefill.mode,
	}
}

export function inspectionApprovalNotice(
	ctx: NoticeContext,
	input: ApproveInspectionInput,
	opts: { rescheduled?: boolean } = {}
): InspectionApprovalNotice {
	return {
		dateLabel: ctx.dateLabel,
		referenceNo: ctx.referenceNo,
		to: {
			name: ctx.requester.name,
			company: ctx.requester.company ?? "",
			email: ctx.requester.email,
			contact: ctx.requester.contact,
		},
		details: inspectionDetails(ctx),
		approvedNature: [...new Set(input.approvedNature)],
		authorizedCopy: Boolean(input.authorizedCopy),
		schedule: {
			method: input.method,
			date: input.date.trim(),
			time: input.time.trim(),
			venueOrMeeting: input.venueOrMeeting.trim(),
			authorizedRepresentative: input.authorizedRepresentative?.trim() ?? "",
		},
		additionalDocuments: input.additionalDocuments?.trim() ?? "",
		signatory: signatory(ctx),
		approvedBy: ctx.prefill.enpName,
		dateOfApproval: ctx.dateLabel,
		...(opts.rescheduled ? { rescheduled: true } : {}),
	}
}

export function inspectionDenialNotice(
	ctx: NoticeContext,
	input: DeclineInspectionInput
): InspectionDenialNotice {
	return {
		dateLabel: ctx.dateLabel,
		referenceNo: ctx.referenceNo,
		to: {
			name: ctx.requester.name,
			company: ctx.requester.company ?? "",
			email: ctx.requester.email,
			contact: ctx.requester.contact,
		},
		details: inspectionDetails(ctx),
		reasons: [...new Set(input.reasons)],
		reasonOther: input.reasonOther?.trim() ?? "",
		explanation: input.explanation.trim(),
		reconsideration: input.reconsideration?.trim() ?? "",
		signatory: signatory(ctx),
		dateOfDecision: ctx.dateLabel,
	}
}

export function reproductionAcknowledgment(ctx: NoticeContext): ReproductionAcknowledgment {
	return {
		dateLabel: ctx.dateLabel,
		referenceNo: ctx.referenceNo,
		to: { name: ctx.requester.name, email: ctx.requester.email, contact: ctx.requester.contact },
		from: { enpName: ctx.prefill.enpName, commissionNo: ctx.prefill.commissionNo },
		dateOfRequest: ctx.dateOfRequest,
		details: {
			enpName: ctx.prefill.enpName,
			commissionNo: ctx.prefill.commissionNo,
			dateOfNotarization: ctx.prefill.dateOfNotarization,
			documentType: ctx.prefill.documentType,
			principals: ctx.prefill.principals,
			enbEntryNo: ctx.prefill.enbEntryNo,
			requestingParty: ctx.requester.name,
		},
		dateOfAcceptance: ctx.dateLabel,
	}
}

export function reproductionApprovalNotice(
	ctx: NoticeContext,
	input: ApproveReproductionInput
): ReproductionApprovalNotice {
	return {
		dateLabel: ctx.dateLabel,
		referenceNo: ctx.referenceNo,
		to: { name: ctx.requester.name, email: ctx.requester.email },
		verification: reproductionDetails(ctx),
		approvedItems: [...new Set(input.approvedItems)],
		releaseMode: input.releaseMode,
		releaseOther: input.releaseOther?.trim() ?? "",
		signatory: signatory(ctx),
	}
}

export function reproductionUnableToVerifyNotice(
	ctx: NoticeContext,
	input: UnableToVerifyInput
): ReproductionUnableToVerifyNotice {
	return {
		dateLabel: ctx.dateLabel,
		referenceNo: ctx.referenceNo,
		to: { name: ctx.requester.name, email: ctx.requester.email },
		details: reproductionDetails(ctx),
		reasons: [...new Set(input.reasons)],
		reasonOther: input.reasonOther?.trim() ?? "",
		additionalInformation: input.additionalInformation.trim(),
		signatory: signatory(ctx),
	}
}

// ── ENP-use-only block and review state ─────────────────────────────────────────────────

export type StoredEnpUseOnly = NonNullable<NotarialRecordReviewState["enpUseOnly"]>

export function enpUseOnlyForPdf(args: {
	stored: StoredEnpUseOnly | null
	referenceNo: string
	dateReceived: string
	enpName: string
	date: string
}): EnpUseOnlyBlock {
	const v = args.stored
	const signed = v as (StoredEnpUseOnly & { enpSignatureName?: string; signedOn?: string }) | null
	return {
		referenceNo: args.referenceNo,
		dateReceived: args.dateReceived,
		identityVerification: v?.identityVerification ?? null,
		requestAssessment: v?.requestAssessment ?? null,
		confirmedArrangement: v?.confirmedArrangement ?? null,
		confirmedAppointment: v?.confirmedAppointment ?? null,
		inspectionOutcome: v?.inspectionOutcome ?? null,
		remarks: v?.remarks ?? null,
		// RON-147: the outcome step stores the ENP's typed signature name and the date signed.
		enpSignatureName: v ? signed?.enpSignatureName?.trim() || args.enpName : null,
		date: v ? signed?.signedOn?.trim() || args.date : null,
	}
}

export function notarialReviewState(row: {
	notices?: Record<string, unknown> | null
	attendanceConfirmedAt?: Date | null
	inspectionEntrySignedAt?: Date | null
	outcomeRecordedAt?: Date | null
	releaseInstructions?: string | null
	releasedAt?: Date | null
	enpUseOnly: Record<string, unknown> | null
	requirementsNote: string | null
	principalResponses: Array<{ at: string; note: string; fileObjectIds: string[] }>
	qreditChargedAt: Date | null
	feePhp: number | null
	feeNotes: string | null
	feePaymentInstructions: string | null
	feeQuotedAt: Date | null
	paymentReference: string | null
	paymentProofFileObjectId: string | null
	paymentSubmittedAt: Date | null
	paidAt: Date | null
}): NotarialRecordReviewState {
	const iso = (d: Date | null) => (d ? d.toISOString() : null)
	const u = row.enpUseOnly as Partial<StoredEnpUseOnly> | null
	const approval = row.notices?.inspection_approval as InspectionApprovalNotice | undefined
	const reproduction = row.notices?.reproduction_approval as ReproductionApprovalNotice | undefined
	return {
		fulfilment: {
			schedule: approval
				? {
						method: approval.schedule.method,
						date: approval.schedule.date,
						time: approval.schedule.time,
						venueOrMeeting: approval.schedule.venueOrMeeting,
						authorizedRepresentative: approval.schedule.authorizedRepresentative,
						additionalDocuments: approval.additionalDocuments,
						rescheduled: Boolean(approval.rescheduled),
					}
				: null,
			approvedNature: approval?.approvedNature ?? [],
			authorizedCopy: Boolean(approval?.authorizedCopy),
			attendanceConfirmedAt: iso(row.attendanceConfirmedAt ?? null),
			inspectionEntrySignedAt: iso(row.inspectionEntrySignedAt ?? null),
			outcomeRecordedAt: iso(row.outcomeRecordedAt ?? null),
			approvedItems: reproduction?.approvedItems ?? [],
			releaseMode: reproduction?.releaseMode ?? null,
			releaseInstructions: row.releaseInstructions ?? reproduction?.releaseOther ?? "",
			releasedAt: iso(row.releasedAt ?? null),
		},
		enpUseOnly: u
			? {
					identityVerification: u.identityVerification ?? null,
					requestAssessment: u.requestAssessment ?? null,
					confirmedArrangement: u.confirmedArrangement ?? null,
					confirmedAppointment: u.confirmedAppointment ?? "",
					inspectionOutcome: u.inspectionOutcome ?? null,
					remarks: u.remarks ?? "",
				}
			: null,
		requirementsNote: row.requirementsNote,
		principalResponses: row.principalResponses ?? [],
		qreditCharged: Boolean(row.qreditChargedAt),
		fee:
			row.feePhp !== null && row.feePhp !== undefined && row.feeQuotedAt
				? {
						feePhp: row.feePhp,
						notes: row.feeNotes ?? "",
						paymentInstructions: row.feePaymentInstructions ?? "",
						quotedAt: row.feeQuotedAt.toISOString(),
						paymentReference: row.paymentReference,
						paymentProofFileObjectId: row.paymentProofFileObjectId,
						paymentSubmittedAt: iso(row.paymentSubmittedAt),
						paidAt: iso(row.paidAt),
					}
				: null,
	}
}
