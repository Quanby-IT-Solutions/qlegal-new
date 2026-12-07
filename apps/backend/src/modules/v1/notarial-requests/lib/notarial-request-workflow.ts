import { randomBytes } from "node:crypto"

import {
	formatEnbEntryNumber,
	NOTARIAL_REQUEST_DOCUMENT_KINDS,
	type NotarialRequestDocumentKind,
	type NotarialRequestStatus,
} from "@repo/contracts"

/**
 * Notarial Request (CTC) — pure lifecycle rules. Who may act, from which status, and where the
 * request goes next. The service runs these before any write.
 *
 *   submitted ──ENP agrees──▶ enp_agreed_awaiting_payment ──client pays──▶ payment_submitted
 *       │                          ▲                                           │
 *       │                          └──────── admin returns payment ◀───────────┤
 *       │                                                           admin confirms
 *       │                                                                      ▼
 *       │         (the ENP may change the fee while it awaits payment; the ENP is debited 1 Qredit
 *       │          at the super admin's final decision, approve or decline)
 *       ├──ENP disagrees──▶ enp_disagreed ──admin declines──▶ declined ◀── paid_awaiting_admin
 *       │                                                                      │
 *       └──client cancels──▶ cancelled                          admin approves ▼
 *                                                                     approved_released
 */

export type NotarialRequestViewerRole = "client" | "enp" | "admin"

export type NotarialRequestAction =
	| "cancel"
	| "enpAgree"
	| "enpDisagree"
	| "enpUpdateFee"
	| "submitPayment"
	| "adminConfirmPayment"
	| "adminRejectPayment"
	| "adminApprove"
	| "adminDecline"

const ACTOR: Record<NotarialRequestAction, NotarialRequestViewerRole> = {
	cancel: "client",
	enpAgree: "enp",
	enpDisagree: "enp",
	enpUpdateFee: "enp",
	submitPayment: "client",
	adminConfirmPayment: "admin",
	adminRejectPayment: "admin",
	adminApprove: "admin",
	adminDecline: "admin",
}

const FROM: Record<NotarialRequestAction, readonly NotarialRequestStatus[]> = {
	cancel: ["submitted"],
	enpAgree: ["submitted"],
	enpDisagree: ["submitted"],
	enpUpdateFee: ["enp_agreed_awaiting_payment"],
	submitPayment: ["enp_agreed_awaiting_payment"],
	adminConfirmPayment: ["payment_submitted"],
	adminRejectPayment: ["payment_submitted"],
	adminApprove: ["paid_awaiting_admin"],
	adminDecline: [
		"enp_disagreed",
		"enp_agreed_awaiting_payment",
		"payment_submitted",
		"paid_awaiting_admin",
	],
}

const TO: Record<NotarialRequestAction, NotarialRequestStatus> = {
	cancel: "cancelled",
	enpAgree: "enp_agreed_awaiting_payment",
	enpDisagree: "enp_disagreed",
	enpUpdateFee: "enp_agreed_awaiting_payment",
	submitPayment: "payment_submitted",
	adminConfirmPayment: "paid_awaiting_admin",
	adminRejectPayment: "enp_agreed_awaiting_payment",
	adminApprove: "approved_released",
	adminDecline: "declined",
}

export function notarialRequestActor(action: NotarialRequestAction): NotarialRequestViewerRole {
	return ACTOR[action]
}

export function notarialRequestNextStatus(action: NotarialRequestAction): NotarialRequestStatus {
	return TO[action]
}

/** Null when the action may run from this status; otherwise the message to show. */
export function notarialRequestTransitionError(
	action: NotarialRequestAction,
	row: { status: string; enpDecision?: string | null; paidAt?: Date | null }
): string | null {
	if (!(FROM[action] as readonly string[]).includes(row.status)) {
		return "This request has moved on. Refresh to see its current status."
	}
	// Final approval needs both: the ENP agreed and the payment is confirmed.
	if (action === "adminApprove" && (row.enpDecision !== "agreed" || !row.paidAt)) {
		return "Approve only after the ENP agreed and the payment is confirmed."
	}
	return null
}

/**
 * Who is looking: the super admin (any request), the client who filed it, or the ENP it is
 * addressed to. Anyone else is null and gets "not found" (no hint the request exists).
 */
export function notarialRequestViewerRole(args: {
	viewerUserId: string
	viewerRole: string | null | undefined
	clientUserId: string
	enpUserId: string
}): NotarialRequestViewerRole | null {
	if (args.viewerRole === "super_admin") return "admin"
	if (args.viewerUserId === args.clientUserId) return "client"
	if (args.viewerUserId === args.enpUserId) return "enp"
	return null
}

/** Documents that exist for a request at its current stage. */
export function notarialRequestAvailableDocuments(row: {
	notices: Record<string, unknown> | null | undefined
}): NotarialRequestDocumentKind[] {
	const notices = row.notices ?? {}
	return NOTARIAL_REQUEST_DOCUMENT_KINDS.filter(
		kind => kind === "request_letter" || Boolean(notices[kind])
	)
}

/** The released copy (sealed notarized PDF) once approved, when the ENP released the document. */
export function notarialRequestReleasedCopyAvailable(row: {
	status: string
	release: { items?: string[] } | null | undefined
}): boolean {
	// The Approval letter is always released; ticked records are attached after it.
	return row.status === "approved_released"
}

// ── ENB entry number matching ───────────────────────────────────────────────────────────────

/** Trim, drop inner spaces and unify dashes so "1 - 001 - 04 - 2026" matches "1-001-04-2026". */
export function normalizeEntryNumber(value: string | null | undefined): string {
	return (value ?? "")
		.trim()
		.replace(/[\u2010-\u2015\u2212]/g, "-")
		.replace(/\s+/g, "")
		.toUpperCase()
}

export type EntryMatchCandidate = {
	id: string
	entryNumber: string | null
	actNumber: string
	pageNo: string | null
	executedAt: Date
	completionStatus: string | null
}

/**
 * The ENB entry (of one ENP's book) the typed number points to: the stored entry number, the
 * SC-formatted entry number the ENB shows, or the act number. Void entries never match.
 */
export function findMatchingEntry<T extends EntryMatchCandidate>(
	candidates: readonly T[],
	typed: string
): T | null {
	const want = normalizeEntryNumber(typed)
	if (!want) return null
	for (const act of candidates) {
		if (act.completionStatus === "void") continue
		const shown = formatEnbEntryNumber({
			actNumber: act.actNumber,
			pageNo: act.pageNo,
			executedAt: act.executedAt,
		})
		const keys = [act.entryNumber, shown, act.actNumber].map(normalizeEntryNumber)
		if (keys.includes(want)) return act
	}
	return null
}

// ── Reference numbers ──────────────────────────────────────────────────

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/** e.g. `CTC-20261207-K7Q2XM` (date in Manila). */
export function newNotarialRequestReferenceNo(now: Date, bytes = randomBytes(6)): string {
	const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000)
	const ymd = manila.toISOString().slice(0, 10).replace(/-/g, "")
	const suffix = [...bytes].map(b => REF_ALPHABET[b % REF_ALPHABET.length]).join("")
	return `CTC-${ymd}-${suffix}`
}
