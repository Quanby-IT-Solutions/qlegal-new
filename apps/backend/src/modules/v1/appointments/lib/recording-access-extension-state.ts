import { ORPCError } from "@orpc/server"

import {
	RECORDING_DEFAULT_ACCESS_DAYS,
	RECORDING_EXTENSION_ACCESS_DAYS,
	type RecordingAccessExtensionSummary,
} from "@repo/contracts"
import type { paymentIntents } from "@repo/db/schema"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

export const RECORDING_ACCESS_EXTENSION_BRAND_LABEL = "Bank transfer to Quanby"

/** Metadata on `recording_access_extension` intents with `provider = "external"`. */
export type RecordingAccessExtensionMetadata = {
	appointmentId?: string
	/** Informational: the recording the request was started from. It covers the whole appointment. */
	fileObjectId?: string
	/** "appointment": extends every recording of the appointment. Older requests have no scope. */
	scope?: "appointment"
	paymentBrandLabel?: string
	proofFileObjectId?: string | null
	referenceNo?: string | null
	proofSubmittedAt?: string | null
	rejectionReason?: string | null
	rejectedAt?: string | null
	rejectedByUserId?: string | null
	confirmedByUserId?: string | null
	confirmedAt?: string | null
	/** Set when a paid request had nothing left to extend: an admin refunds it by hand. */
	needsRefund?: boolean
	needsRefundReason?: string | null
	needsRefundFlaggedAt?: string | null
	needsRefundFlaggedByUserId?: string | null
	/** Set when an admin marked a flagged request as refunded by hand (status becomes "refunded"). */
	refundResolvedAt?: string | null
	refundResolvedByUserId?: string | null
}

export function isRecordingAccessExtension(
	intent: Pick<PaymentIntentRow, "provider" | "purpose"> | null | undefined
): boolean {
	return intent?.provider === "external" && intent.purpose === "recording_access_extension"
}

export function recordingAccessExtensionMetadata(
	intent: Pick<PaymentIntentRow, "metadata">
): RecordingAccessExtensionMetadata {
	const meta = intent.metadata
	return meta && typeof meta === "object" ? (meta as RecordingAccessExtensionMetadata) : {}
}

export function recordingAccessExtensionSummary(
	intent: PaymentIntentRow | null
): RecordingAccessExtensionSummary | null {
	if (!intent || !isRecordingAccessExtension(intent)) return null
	const meta = recordingAccessExtensionMetadata(intent)
	const hasProof = Boolean(meta.proofFileObjectId)
	const proofStatus =
		intent.status === "succeeded"
			? "confirmed"
			: intent.status === "processing" && hasProof
				? "submitted"
				: meta.rejectionReason
					? "rejected"
					: "awaiting_proof"
	return {
		proofStatus,
		referenceNo: meta.referenceNo ?? null,
		proofSubmittedAt: meta.proofSubmittedAt ?? null,
		rejectionReason: meta.rejectionReason ?? null,
		hasProof,
	}
}

function requireRecordingAccessExtension(intent: PaymentIntentRow | null): {
	intent: PaymentIntentRow
	meta: RecordingAccessExtensionMetadata
} {
	if (!intent || !isRecordingAccessExtension(intent)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "This payment is not a recording access extension",
		})
	}
	return { intent, meta: recordingAccessExtensionMetadata(intent) }
}

/** User uploaded proof: pending → processing. */
export function applyRecordingAccessExtensionProofSubmission(
	current: PaymentIntentRow | null,
	input: { proofFileObjectId: string; referenceNo: string },
	now: Date
): { status: "processing"; metadata: RecordingAccessExtensionMetadata } {
	const { intent, meta } = requireRecordingAccessExtension(current)
	if (intent.status === "processing") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Your proof of payment is already waiting for Quanby to confirm",
		})
	}
	if (intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This request can no longer be updated" })
	}
	return {
		status: "processing",
		metadata: {
			...meta,
			proofFileObjectId: input.proofFileObjectId,
			referenceNo: input.referenceNo.trim(),
			proofSubmittedAt: now.toISOString(),
			rejectionReason: null,
			rejectedAt: null,
			rejectedByUserId: null,
		},
	}
}

/** Admin rejected the proof: processing → pending so the user can resubmit. */
export function applyRecordingAccessExtensionProofRejection(
	current: PaymentIntentRow | null,
	input: { reason: string; rejectedByUserId: string },
	now: Date
): { status: "pending"; metadata: RecordingAccessExtensionMetadata } {
	const { intent, meta } = requireRecordingAccessExtension(current)
	if (intent.status !== "processing" || !meta.proofFileObjectId) {
		throw new ORPCError("BAD_REQUEST", { message: "There is no submitted proof to reject" })
	}
	// Rejecting would reopen the request for a new upload, but a flagged request can never be
	// honoured and the client's money is already with Quanby: the only way out is a refund.
	assertNotFlaggedForRefund(meta, "reject")
	return {
		status: "pending",
		metadata: {
			...meta,
			proofFileObjectId: null,
			referenceNo: null,
			proofSubmittedAt: null,
			rejectionReason: input.reason.trim(),
			rejectedAt: now.toISOString(),
			rejectedByUserId: input.rejectedByUserId,
		},
	}
}

export function assertCanConfirmRecordingAccessExtension(
	current: PaymentIntentRow | null
): PaymentIntentRow {
	const { intent, meta } = requireRecordingAccessExtension(current)
	if (intent.status !== "processing" || !meta.proofFileObjectId) {
		throw new ORPCError("BAD_REQUEST", {
			message: "The user has not submitted proof of payment for this extension",
		})
	}
	// Confirming again would re-run the all-covered check and overwrite who flagged it and when.
	assertNotFlaggedForRefund(meta, "confirm")
	return intent
}

function assertNotFlaggedForRefund(
	meta: RecordingAccessExtensionMetadata,
	action: "confirm" | "reject"
): void {
	if (meta.needsRefund === true) {
		throw new ORPCError("BAD_REQUEST", {
			message: `This request is flagged for a manual refund, so it can't be ${action === "confirm" ? "confirmed" : "rejected"}. Refund the transfer, then use "Mark refunded".`,
		})
	}
}

/** Admin refunded a flagged request by hand: processing → refunded (terminal), flag cleared. */
export function applyRecordingAccessExtensionRefundResolution(
	current: PaymentIntentRow | null,
	input: { resolvedByUserId: string },
	now: Date
): {
	status: "refunded"
	refundedAt: Date
	refundReason: string
	metadata: RecordingAccessExtensionMetadata
} {
	const { intent, meta } = requireRecordingAccessExtension(current)
	if (meta.needsRefund !== true || intent.status !== "processing") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Only a request flagged for a manual refund can be marked as refunded",
		})
	}
	return {
		status: "refunded",
		refundedAt: now,
		refundReason: meta.needsRefundReason ?? "recording_extension_not_honoured",
		metadata: {
			...meta,
			needsRefund: false,
			refundResolvedAt: now.toISOString(),
			refundResolvedByUserId: input.resolvedByUserId,
		},
	}
}

export function assertCanCancelRecordingAccessExtension(
	current: PaymentIntentRow | null
): PaymentIntentRow {
	const { intent } = requireRecordingAccessExtension(current)
	if (intent.status === "processing") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Your proof of payment is under review and can't be cancelled",
		})
	}
	if (intent.status !== "pending") {
		throw new ORPCError("BAD_REQUEST", { message: "This request can no longer be cancelled" })
	}
	return intent
}

/** Default access window from linkedAt, or stored accessUntil override. */
export function resolveRecordingAccessUntil(args: {
	linkedAt: Date
	accessUntil: Date | null | undefined
	now?: Date
}): Date {
	if (args.accessUntil instanceof Date && !Number.isNaN(args.accessUntil.getTime())) {
		return args.accessUntil
	}
	const until = new Date(args.linkedAt.getTime())
	until.setDate(until.getDate() + RECORDING_DEFAULT_ACCESS_DAYS)
	return until
}

/** On confirm: max(now, currentAccessUntil) + 365 days. */
export function computeExtendedAccessUntil(currentAccessUntil: Date, now: Date = new Date()): Date {
	const base = currentAccessUntil.getTime() > now.getTime() ? currentAccessUntil : now
	const next = new Date(base.getTime())
	next.setDate(next.getDate() + RECORDING_EXTENSION_ACCESS_DAYS)
	return next
}

/**
 * A confirmed extension is still active while its year has not run out and it still covers every
 * recording: `earliestAccessUntil` is the soonest expiry among the appointment's recordings, and a
 * recording linked after the confirmation (default 90 days) has not been extended, so a new
 * request is allowed for it. A day of slack absorbs DST/date rounding.
 */
export function isRecordingExtensionStillActive(
	intent: PaymentIntentRow,
	args: { earliestAccessUntil: Date; now: Date }
): boolean {
	if (intent.status !== "succeeded" || !isRecordingAccessExtension(intent)) return false
	const meta = recordingAccessExtensionMetadata(intent)
	const confirmedRaw = meta.confirmedAt ?? intent.paidAt ?? intent.updatedAt
	const confirmedAt = confirmedRaw ? new Date(confirmedRaw) : null
	if (!confirmedAt || Number.isNaN(confirmedAt.getTime())) return false
	const coveredUntil = new Date(confirmedAt.getTime())
	coveredUntil.setDate(coveredUntil.getDate() + RECORDING_EXTENSION_ACCESS_DAYS)
	if (coveredUntil.getTime() <= args.now.getTime()) return false
	const dayMs = 24 * 60 * 60 * 1000
	return args.earliestAccessUntil.getTime() >= coveredUntil.getTime() - dayMs
}
