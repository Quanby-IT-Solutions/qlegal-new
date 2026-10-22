import type { NotarizationLogRow } from "@repo/contracts"

const ACT_TYPE_LABELS: Record<NotarizationLogRow["actType"], string> = {
	deed_of_sale: "Deed of sale",
	affidavit: "Affidavit",
	special_power_of_attorney: "Special power of attorney",
	general_power_of_attorney: "General power of attorney",
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath: "Oath",
	certification: "Certification",
	protest: "Protest",
	deposition: "Deposition",
	other: "Other",
}

const COMPLETION_LABELS: Record<NotarizationLogRow["completionStatus"], string> = {
	completed: "Completed",
	incomplete: "Incomplete",
	void: "Void",
}

const SC_STATUS_LABELS: Record<NotarizationLogRow["scStatus"], string> = {
	draft: "Draft",
	pending_upload: "Pending upload",
	uploaded: "Uploaded",
	pending_review: "Pending review",
	approved: "Approved",
	rejected: "Rejected",
	synced: "Synced",
	sync_failed: "Sync failed",
}

export function actTypeLabel(value: NotarizationLogRow["actType"]): string {
	return ACT_TYPE_LABELS[value]
}

export function completionLabel(value: NotarizationLogRow["completionStatus"]): string {
	return COMPLETION_LABELS[value]
}

export function scStatusLabel(value: NotarizationLogRow["scStatus"]): string {
	return SC_STATUS_LABELS[value]
}

export function formatManilaDateTime(iso: string): string {
	return new Date(iso).toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

export function formatFeePhp(value: number | null): string {
	if (value == null) return "—"
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		maximumFractionDigits: 0,
	}).format(value)
}

export function bookPageLabel(bookNo: string | null, pageNo: string | null): string {
	if (!bookNo && !pageNo) return "—"
	return `${bookNo ?? "—"} / ${pageNo ?? "—"}`
}

export const ACT_TYPE_OPTIONS = Object.entries(ACT_TYPE_LABELS) as [
	NotarizationLogRow["actType"],
	string,
][]

export const COMPLETION_OPTIONS = Object.entries(COMPLETION_LABELS) as [
	NotarizationLogRow["completionStatus"],
	string,
][]

export const SC_STATUS_OPTIONS = Object.entries(SC_STATUS_LABELS) as [
	NotarizationLogRow["scStatus"],
	string,
][]
