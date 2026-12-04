import { renMeetingExtensionOfferOpen } from "./ren-meeting-extension"

/**
 * One instrument on a REN appointment (`appointment_documents`) and the
 * `meeting_signature_requests` rows stored for it.
 */
export type RenNotarizationSignature = {
	signerRole: "notary" | "principal" | "witness" | string
	status: "pending" | "signed" | string
}

export type RenNotarizationDocument = {
	fileObjectId: string
	signatures: RenNotarizationSignature[]
}

/**
 * The session is notarized only when every attached instrument has its own
 * signed notary row and no unsigned signature row.
 * An empty document list is not complete. One finished instrument does not
 * finish the others.
 *
 * This matches the server write that marks a DocOnChain project `completed`
 * once every `meeting_signature_requests` row for that document is signed.
 * The later sealed-PDF file copy is not this predicate.
 */
export function renSessionNotarizationComplete(documents: RenNotarizationDocument[]): boolean {
	if (documents.length === 0) return false
	return documents.every(documentNotarized)
}

function documentNotarized(document: RenNotarizationDocument): boolean {
	if (document.signatures.length === 0) return false
	const notarySigned = document.signatures.some(
		row => row.signerRole === "notary" && row.status === "signed"
	)
	if (!notarySigned) return false
	return document.signatures.every(row => row.status === "signed")
}

export const ENP_FAULT_REASON_MAX = 500

export function normalizeEnpFaultReason(reason: string): string | null {
	const trimmed = reason.trim()
	if (trimmed.length === 0 || trimmed.length > ENP_FAULT_REASON_MAX) return null
	return trimmed
}

export function normalizeExtensionIdempotencyKey(key: string): string | null {
	const trimmed = key.trim()
	if (!/^[A-Za-z0-9_-]{8,80}$/.test(trimmed)) return null
	return trimmed
}

export type EnpFaultEvaluation =
	| {
			ok: true
			clientPhp: 0
			qredits: 1
			extensionPhpMetadata: 0
			setExtensionRequestedAt: false
			createPaymentIntent: false
			reason: string
			idempotencyKey: string
	  }
	| { ok: false; code: EnpFaultBlockCode; message: string }

export type EnpFaultBlockCode =
	| "reason_required"
	| "idempotency_key_required"
	| "not_ren"
	| "in_person"
	| "not_in_session"
	| "offer_closed"
	| "notarization_complete"
	| "extension_already_open"

/**
 * Immediate ENP-fault grant. Client PHP is always 0. The existing 1 Qredit
 * debit, applied when the clock moves, is the ENP's responsibility.
 * Uses today's offer window because this grant is immediate, same as the
 * current ENP extend. Client-request create/approve do not call this.
 */
/**
 * Open unpaid Client-pays wait: room flag set and/or an approved unpaid
 * `client_request` / `enp_client_pays` row that has not been granted yet.
 * A bare pending client request (ENP has not approved) is not a wait.
 */
export function hasOpenUnpaidClientPaysExtensionWait(input: {
	extensionRequestedAt: Date | string | null | undefined
	unpaidApprovedRequest: boolean
}): boolean {
	return Boolean(input.extensionRequestedAt) || input.unpaidApprovedRequest
}

export function evaluateEnpFaultExtension(input: {
	reason: string
	idempotencyKey: string
	appointmentPurpose: string | null | undefined
	sessionMode: string | null | undefined
	inSession: boolean
	meetingEndsAtMs: number | null
	nowMs: number
	notarizationComplete: boolean
	extensionAlreadyOpen: boolean
	/** Switch from unpaid Client-pays may grant after every instrument is sealed. */
	allowWhenNotarizationComplete?: boolean
}): EnpFaultEvaluation {
	const reason = normalizeEnpFaultReason(input.reason)
	if (!reason) {
		return {
			ok: false,
			code: "reason_required",
			message: "A reason is required when the ENP covers the extension.",
		}
	}
	const idempotencyKey = normalizeExtensionIdempotencyKey(input.idempotencyKey)
	if (!idempotencyKey) {
		return {
			ok: false,
			code: "idempotency_key_required",
			message: "This extension needs a stable idempotency key.",
		}
	}
	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		return {
			ok: false,
			code: "not_ren",
			message: "ENP-covered extensions apply to REN sessions only.",
		}
	}
	if (
		input.sessionMode === "in_person" ||
		(input.sessionMode !== "remote" && input.sessionMode !== "hybrid")
	) {
		return {
			ok: false,
			code: "in_person",
			message: "Extra meeting time applies to remote and hybrid sessions only.",
		}
	}
	if (!input.inSession) {
		return {
			ok: false,
			code: "not_in_session",
			message: "This meeting is no longer in session.",
		}
	}
	if (input.notarizationComplete && !input.allowWhenNotarizationComplete) {
		return {
			ok: false,
			code: "notarization_complete",
			message: "Every document in this session is already notarized.",
		}
	}
	if (input.extensionAlreadyOpen) {
		return {
			ok: false,
			code: "extension_already_open",
			message: "An extension is already open. Resolve it before adding another block.",
		}
	}
	if (
		input.meetingEndsAtMs === null ||
		!renMeetingExtensionOfferOpen({ nowMs: input.nowMs, meetingEndsAtMs: input.meetingEndsAtMs })
	) {
		return {
			ok: false,
			code: "offer_closed",
			message: "This block has already ended and can no longer be extended.",
		}
	}
	return {
		ok: true,
		clientPhp: 0,
		qredits: 1,
		extensionPhpMetadata: 0,
		setExtensionRequestedAt: false,
		createPaymentIntent: false,
		reason,
		idempotencyKey,
	}
}

/**
 * An unanswered client request does not expire. It holds the automatic end and
 * keeps the room joinable until the ENP extends, ends, or rejects it.
 * The existing two-minute window still applies when no such request is pending
 * and no client-payment wait is open.
 */
export const CLIENT_EXTENSION_REQUEST_LIFECYCLE = {
	expiry: "none",
	unansweredRequestHoldsAutomaticEnd: true,
	unansweredRequestKeepsRoomJoinable: true,
} as const

export function authorizeExtensionAction(input: {
	action: "request" | "approve" | "reject" | "enp_fault" | "read"
	userId: string
	clientUserId: string
	enpUserId: string
}): { ok: true } | { ok: false } {
	if (input.action === "request") {
		return input.userId === input.clientUserId ? { ok: true } : { ok: false }
	}
	if (input.action === "read") {
		return input.userId === input.clientUserId || input.userId === input.enpUserId
			? { ok: true }
			: { ok: false }
	}
	return input.userId === input.enpUserId ? { ok: true } : { ok: false }
}

export function holdsSessionForEnpDecision(input: {
	extensionPaymentWait: boolean
	unansweredClientRequest: boolean
}): boolean {
	return input.extensionPaymentWait || input.unansweredClientRequest
}

/**
 * An unanswered request holds the automatic end only while notarization is unfinished.
 * Once every instrument is notarized, the existing end path may close the session.
 * An empty document list and one signed instrument of several are unfinished.
 */
export function unansweredRequestHoldsAutomaticEnd(input: {
	hasPendingClientRequest: boolean
	notarizationComplete: boolean
}): boolean {
	return input.hasPendingClientRequest && !input.notarizationComplete
}

const GUEST_PRIVATE_MEETING_TIME_FIELDS = new Set([
	"availableTokens",
	"tokenDebt",
	"clientFeePhp",
	"message",
	"tokensCharged",
	"nextBlockWillChargeTokens",
	"reason",
	"faultReason",
])

/** Guests learn the added minutes, the payer, and the shared timer. Wallet and fee stay with the parties. */
export function guestMeetingTimeBlockPayload(
	party: Record<string, unknown>
): Record<string, unknown> {
	const guest: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(party)) {
		if (GUEST_PRIVATE_MEETING_TIME_FIELDS.has(key)) continue
		guest[key] = value
	}
	return guest
}

export type ClientExtensionRequestPlan =
	| { ok: true; clientPhp: 0; qredits: 0; grantsTime: false; setsPaymentWait: false }
	| { ok: false; code: "consultation" | "in_person" | "not_in_session" | "notarized" | "bad_key" }

/**
 * A client request records no fee, no Qredit, and no time.
 * Consultations are blocked (free-consult client extend is parked for now).
 */
export function planClientExtensionRequest(input: {
	isConsultation: boolean
	sessionMode: string | null | undefined
	inSession: boolean
	notarizationComplete: boolean
	idempotencyKey: string
}): ClientExtensionRequestPlan {
	if (input.isConsultation) return { ok: false, code: "consultation" }
	if (!normalizeExtensionIdempotencyKey(input.idempotencyKey)) {
		return { ok: false, code: "bad_key" }
	}
	if (
		input.sessionMode === "in_person" ||
		(input.sessionMode !== "remote" && input.sessionMode !== "hybrid")
	) {
		return { ok: false, code: "in_person" }
	}
	if (!input.inSession) return { ok: false, code: "not_in_session" }
	if (input.notarizationComplete) return { ok: false, code: "notarized" }
	return { ok: true, clientPhp: 0, qredits: 0, grantsTime: false, setsPaymentWait: false }
}

/** Rejection records the outcome and adds no time and no charge. */
export function planRejectClientExtension(): { grantsTime: false; clientPhp: 0; qredits: 0 } {
	return { grantsTime: false, clientPhp: 0, qredits: 0 }
}

/**
 * Timer-zero Extend/End is only for an unanswered client request while notarization
 * is still unfinished. A notarized or completed document does not get this choice.
 * Once payment wait is already open, Extend was already chosen — do not re-offer it.
 * This does not read or change the two-minute decision timeout.
 */
export function offerUnfinishedDocumentExtendOrEnd(input: {
	inSession: boolean
	isConsultation: boolean
	timerReachedZero: boolean
	hasPendingClientRequest: boolean
	notarizationComplete: boolean
	extensionPaymentWaitOpen?: boolean
}): boolean {
	if (input.isConsultation) return false
	if (!input.inSession) return false
	if (!input.timerReachedZero || !input.hasPendingClientRequest) return false
	if (input.extensionPaymentWaitOpen) return false
	return !input.notarizationComplete
}

export type TimerZeroExtendPlan =
	| {
			ok: true
			clientPhp: number
			moveClockNow: false
			debitQreditNow: false
			usesExistingPaymentWait: true
	  }
	| {
			ok: true
			clientPhp: 0
			qredits: 1
			moveClockNow: true
			debitQreditNow: true
			usesExistingPaymentWait: false
	  }

/** Positive quotes wait for payment and a new proof. A ₱0 quote grants immediately. */
export function planTimerZeroExtend(extensionPhp: number): TimerZeroExtendPlan {
	const clientPhp = Math.max(0, Math.floor(extensionPhp))
	if (clientPhp > 0) {
		return {
			ok: true,
			clientPhp,
			moveClockNow: false,
			debitQreditNow: false,
			usesExistingPaymentWait: true,
		}
	}
	return {
		ok: true,
		clientPhp: 0,
		qredits: 1,
		moveClockNow: true,
		debitQreditNow: true,
		usesExistingPaymentWait: false,
	}
}

/** Positive quotes wait for payment and a new proof. A ₱0 quote grants immediately. */
export const SETTLED_CLIENT_APPROVAL_TIMING = {
	positiveQuote: "after_approval_client_pays_and_proof_confirmed_then_add_time_and_debit_1_qredit",
	freeQuote: "grant_immediately_client_php_0_debit_1_qredit",
} as const

export type ExtensionPayer = "client" | "enp"

/** Confirmed extensions only. Retries and payment waits do not emit. */
export function confirmedExtensionAnnouncement(input: {
	blocksJustCharged: number
	replayed?: boolean
	payer: ExtensionPayer
	addedMinutes: number
	clientFeePhp: number
}):
	| { emit: false }
	| {
			emit: true
			payer: ExtensionPayer
			addedMinutes: number
			clientFeePhp: number
			message: string
	  } {
	if (input.replayed || input.blocksJustCharged <= 0) return { emit: false }
	const addedMinutes = Math.max(1, Math.floor(input.addedMinutes))
	const clientFeePhp = Math.max(0, Math.floor(input.clientFeePhp))
	const who =
		input.payer === "enp"
			? "The ENP covers this block. The client is not charged."
			: clientFeePhp > 0
				? `The client pays ₱${clientFeePhp}.`
				: "The client is not charged."
	return {
		emit: true,
		payer: input.payer,
		addedMinutes,
		clientFeePhp,
		message: `Added ${addedMinutes} minutes. ${who}`,
	}
}

export function meetingTimeRecipientIds(
	clientUserId: string,
	enpUserId: string,
	guestUserIds: string[]
): string[] {
	return [...new Set([clientUserId, enpUserId, ...guestUserIds].filter(id => id.length > 0))]
}
