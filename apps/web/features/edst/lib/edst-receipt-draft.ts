import type { AppointmentEdstDocument } from "@repo/contracts"

import { isFutureManilaDateTime } from "@/core/lib/manila-date-bounds"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"

/** BIR portal times are Philippine time; the certificate prints them as UTC+8. */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export const EDST_EMPTY_PLACEHOLDER = "—"

export type EdstTileStatus = "empty" | "partial" | "ready" | "complete" | "error"

export type EdstPaidAtParts = { date: string; time: string }

export type EdstSharedReceiptFields = {
	transactionNo: string
	paidAt: EdstPaidAtParts
}

export type EdstReceiptDraft = EdstSharedReceiptFields & {
	saveError?: string | null
}

export function toManilaParts(iso: string | null): EdstPaidAtParts {
	if (!iso) return { date: "", time: "" }
	const shifted = new Date(new Date(iso).getTime() + MANILA_OFFSET_MS).toISOString()
	return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) }
}

/** `18.Aug.2026 09.10`, matching the certificate's eDST box. */
export function formatCertificatePaidAt(date: string, time: string): string {
	if (!date || !time) return EDST_EMPTY_PLACEHOLDER
	const [year, month, day] = date.split("-")
	return `${day}.${MONTHS[Number(month) - 1]}.${year} ${time.replace(":", ".")}`
}

export function formatPhp(amount: number): string {
	return `PHP ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function paidAtIso(parts: EdstPaidAtParts): string {
	return `${parts.date}T${parts.time}:00+08:00`
}

export function documentLabel(doc: AppointmentEdstDocument, index: number): string {
	return doc.displayName?.trim() || doc.documentType?.trim() || `Document ${index + 1}`
}

export function documentOrdinalLabel(index: number, total: number): string {
	return `Document ${index + 1} of ${total}`
}

export function stampCountLabel(count: number): string {
	return `${count} stamp${count === 1 ? "" : "s"} attached`
}

export function documentCategory(doc: AppointmentEdstDocument): string | null {
	const value = doc.documentType?.trim()
	return value ? value : null
}

export function isAtcValid(atc: string): boolean {
	return /^[A-Z0-9]{1,16}$/.test(atc)
}

export function atcCodeFromDocument(doc: AppointmentEdstDocument): string {
	return doc.atcCode?.trim().toUpperCase() ?? ""
}

export function atcDisplay(doc: AppointmentEdstDocument): string {
	const atc = atcCodeFromDocument(doc)
	return isAtcValid(atc) ? atc : EDST_EMPTY_PLACEHOLDER
}

export function quotedAmountPhp(doc: AppointmentEdstDocument): number | null {
	return typeof doc.amountPhp === "number" && Number.isFinite(doc.amountPhp) ? doc.amountPhp : null
}

export function amountDisplay(doc: AppointmentEdstDocument): string {
	const amountPhp = quotedAmountPhp(doc)
	return amountPhp !== null && amountPhp > 0 ? String(amountPhp) : EDST_EMPTY_PLACEHOLDER
}

export function draftFromDocument(doc: AppointmentEdstDocument): EdstReceiptDraft {
	return {
		transactionNo: doc.transactionNo ?? "",
		paidAt: toManilaParts(doc.paidAt),
		saveError: null,
	}
}

/** Copies only transaction number and payment date/time. Never amount, ATC, or entry number. */
export function applySharedReceiptFields(
	draft: EdstReceiptDraft,
	shared: EdstSharedReceiptFields
): EdstReceiptDraft {
	return {
		...draft,
		transactionNo: shared.transactionNo,
		paidAt: { date: shared.paidAt.date, time: shared.paidAt.time },
		saveError: null,
	}
}

export function isDraftDirty(doc: AppointmentEdstDocument, draft: EdstReceiptDraft): boolean {
	const baseline = draftFromDocument(doc)
	return (
		baseline.transactionNo.trim() !== draft.transactionNo.trim() ||
		baseline.paidAt.date !== draft.paidAt.date ||
		baseline.paidAt.time !== draft.paidAt.time
	)
}

export function documentStampsComplete(doc: AppointmentEdstDocument): boolean {
	const stamps = doc.stamps ?? []
	if (stamps.length > 0) {
		// One shared amount/ATC is enough for any stamp quantity on the quote.
		const amountPhp = stamps.reduce((sum, stamp) => sum + (stamp.amountPhp || 0), 0)
		const atc = stamps[0]?.atcCode?.trim().toUpperCase() ?? ""
		return amountPhp > 0 && isAtcValid(atc)
	}
	// Legacy scalar rows (no stamps array yet).
	const amountPhp = quotedAmountPhp(doc)
	return Boolean(amountPhp !== null && amountPhp > 0 && isAtcValid(atcCodeFromDocument(doc)))
}

export function isDraftCompleteForSave(
	doc: AppointmentEdstDocument,
	draft: EdstReceiptDraft
): boolean {
	return (
		draft.transactionNo.trim().length > 0 &&
		Boolean(draft.paidAt.date && draft.paidAt.time) &&
		!isFutureManilaDateTime(draft.paidAt.date, draft.paidAt.time) &&
		documentStampsComplete(doc)
	)
}

export function isDraftReadyToSave(doc: AppointmentEdstDocument, draft: EdstReceiptDraft): boolean {
	return (
		isDraftCompleteForSave(doc, draft) && !(edstReceiptIsSaved(doc) && !isDraftDirty(doc, draft))
	)
}

export function edstTileStatus(
	doc: AppointmentEdstDocument,
	draft: EdstReceiptDraft
): EdstTileStatus {
	if (draft.saveError?.trim()) return "error"
	if (isFutureManilaDateTime(draft.paidAt.date, draft.paidAt.time)) return "error"

	const hasTxn = draft.transactionNo.trim().length > 0
	const hasPaidAt = Boolean(draft.paidAt.date || draft.paidAt.time)
	if (!hasTxn && !hasPaidAt) return "empty"

	if (isDraftCompleteForSave(doc, draft)) {
		if (edstReceiptIsSaved(doc) && !isDraftDirty(doc, draft)) return "complete"
		return "ready"
	}

	const amountPhp = quotedAmountPhp(doc)
	const missingQuote =
		hasTxn &&
		Boolean(draft.paidAt.date && draft.paidAt.time) &&
		(amountPhp === null || amountPhp <= 0 || !isAtcValid(atcCodeFromDocument(doc)))
	if (missingQuote) return "error"

	return "partial"
}

export function edstStatusLabel(status: EdstTileStatus): string {
	if (status === "complete") return "Saved"
	if (status === "ready") return "Filled, not saved"
	if (status === "partial") return "Partial"
	if (status === "error") return "Error"
	return "Needs details"
}

export function emptySharedReceiptFields(): EdstSharedReceiptFields {
	return { transactionNo: "", paidAt: { date: "", time: "" } }
}
