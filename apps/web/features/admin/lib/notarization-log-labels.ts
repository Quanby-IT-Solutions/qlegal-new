import type {
	NotarizationLogRow,
	NotarizationUploadRow,
	NotarizationUploadStage,
} from "@repo/contracts"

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
	if (value === null || value === undefined) return "—"
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		maximumFractionDigits: 0,
	}).format(value)
}

/** Compact elapsed time for approval → completed and completed → sync. */
export function formatElapsed(seconds: number | null): string {
	if (seconds === null || seconds === undefined) return "—"
	const total = Math.max(0, Math.round(seconds))
	const minutes = Math.floor(total / 60)
	const hours = Math.floor(minutes / 60)
	const days = Math.floor(hours / 24)
	if (days > 0) {
		const remainingHours = hours % 24
		return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`
	}
	if (hours > 0) {
		const remainingMinutes = minutes % 60
		return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`
	}
	if (minutes > 0) return `${minutes}m`
	return `${total}s`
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

/** The six steps an upload moves through on its way to a notarial book entry, in order. */
export const UPLOAD_PROGRESS_STEPS: Exclude<NotarizationUploadStage, "cancelled">[] = [
	"awaiting_notary",
	"under_review",
	"quote_sent",
	"approved",
	"in_session",
	"notarized",
]

const UPLOAD_STAGE_LABELS: Record<NotarizationUploadStage, string> = {
	awaiting_notary: "Awaiting notary",
	under_review: "Under review",
	quote_sent: "Quote sent",
	approved: "Approved",
	in_session: "Being notarized",
	notarized: "Notarized",
	cancelled: "Cancelled",
}

export function uploadStageLabel(
	stage: NotarizationUploadStage,
	purpose: NotarizationUploadRow["appointmentPurpose"] = "notarization"
): string {
	if (purpose === "consultation") {
		if (stage === "in_session") return "In consultation"
		if (stage === "notarized") return "Consultation done"
		if (stage === "awaiting_notary") return "Awaiting lawyer"
	}
	return UPLOAD_STAGE_LABELS[stage]
}

/** 1-based step number for the progress bar; 0 for cancelled uploads. */
export function uploadStageStep(stage: NotarizationUploadStage): number {
	return stage === "cancelled" ? 0 : UPLOAD_PROGRESS_STEPS.indexOf(stage) + 1
}

export const UPLOAD_STAGE_OPTIONS = Object.entries(UPLOAD_STAGE_LABELS) as [
	NotarizationUploadStage,
	string,
][]

const DRR_STATUS_LABELS: Record<NonNullable<NotarizationUploadRow["drrStatus"]>, string> = {
	open: "Open",
	pending: "Pending review",
	quote_sent: "Quote sent",
	awaiting_enp_approval: "Paid, awaiting ENP approval",
	approved: "Approved",
	rejected: "Rejected",
	declined: "Declined",
	cancelled: "Cancelled",
}

const APPOINTMENT_STATUS_LABELS: Record<
	NonNullable<NotarizationUploadRow["appointmentStatus"]>,
	string
> = {
	pending: "Pending",
	quote_sent: "Quote sent",
	confirmed: "Confirmed",
	in_session: "In session",
	ended: "Ended",
	declined: "Declined",
	cancelled: "Cancelled",
}

const SIGNING_STATUS_LABELS: Record<NonNullable<NotarizationUploadRow["signingStatus"]>, string> = {
	not_started: "Not started",
	active: "Active",
	completed: "Completed",
}

const QUICKSIGN_STATUS_LABELS: Record<
	NonNullable<NotarizationUploadRow["quicksignStatus"]>,
	string
> = {
	draft: "Draft",
	pending_signatures: "Pending signatures",
	partially_signed: "Partially signed",
	completed: "Completed",
	expired: "Expired",
	cancelled: "Cancelled",
}

export function drrStatusLabel(value: NotarizationUploadRow["drrStatus"]): string {
	return DRR_STATUS_LABELS[value] ?? value
}

export function appointmentStatusLabel(value: NotarizationUploadRow["appointmentStatus"]): string {
	if (!value) return "—"
	return APPOINTMENT_STATUS_LABELS[value] ?? value
}

export function signingStatusLabel(value: NotarizationUploadRow["signingStatus"]): string {
	if (!value) return "—"
	return SIGNING_STATUS_LABELS[value] ?? value
}

export function quicksignStatusLabel(value: NotarizationUploadRow["quicksignStatus"]): string {
	if (!value) return "—"
	return QUICKSIGN_STATUS_LABELS[value] ?? value
}

export function approvedPathLabel(value: NotarizationUploadRow["approvedPath"]): string {
	if (value === "meeting") return "REN (video)"
	if (value === "quicksign") return "IEN (in-person)"
	return "—"
}

export function paymentChannelLabel(value: NotarizationUploadRow["paymentChannel"]): string {
	if (!value) return "—"
	const labels: Record<string, string> = {
		altpaynet: "AltPayNet",
		external: "External",
		cash: "Cash",
		billing_arrangement: "Billing arrangement",
		waived: "Waived",
	}
	return labels[value] ?? value
}
