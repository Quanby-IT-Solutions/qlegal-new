import type { RegistryAct as RegistryActApi } from "@repo/contracts"

export type RegistryActType = RegistryActApi["actType"]

export const REGISTRY_ACT_TYPE_LABELS: Record<RegistryActType, string> = {
	deed_of_sale: "Deed of Sale",
	affidavit: "Affidavit",
	special_power_of_attorney: "Special Power of Attorney",
	general_power_of_attorney: "General Power of Attorney",
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath: "Oath / Affirmation",
	certification: "Copy Certification",
	protest: "Protest",
	deposition: "Deposition",
	other: "Other",
}

export type SCSyncStatus = "synced" | "pending" | "failed" | "not_started"

export const SC_SYNC_LABELS: Record<SCSyncStatus, string> = {
	synced: "Synced",
	pending: "Pending",
	failed: "Failed",
	not_started: "Not Started",
}

export interface RegistryPrincipal {
	name: string
	role: string
}

export interface RegistryAct {
	id: string
	registryNo: string
	date: string
	documentTitle: string
	actType: RegistryActType
	fee: number
	scSync: SCSyncStatus
	nrid: string
	nrn: string
	principals: RegistryPrincipal[]
	witnesses: string[]
	location: string
	/** Stored `document_url` on the registry act, when set. */
	documentUrl: string
	/** Meeting-sourced acts: file object id used to resolve DocOnChain notarized PDF. */
	documentFileObjectId: string | null
	/** DocOnChain project UUID when the act was created from a meeting signing flow. */
	projectUuid: string | null
	/** DOC Verify code from DocOnChain vault (on sealed PDF / QR). */
	documentCode: string | null
	scFailureReason: string | null
	scFailureTimestamp: string | null
	pdfUploadPending: boolean
	commissionInactive: boolean
}

/** Download filename for DocOnChain notarized PDF (`document_url` rows). */
export function notarizedPdfDownloadFilename(
	act: Pick<RegistryAct, "documentTitle" | "registryNo">
): string {
	const base = act.documentTitle.trim() || act.registryNo
	const safe = base.replace(/[/\\?%*:|"<>]/g, "-").slice(0, 120)
	return /\.pdf$/i.test(safe)
		? `${safe.replace(/\.pdf$/i, "")}-notarized.pdf`
		: `${safe}-notarized.pdf`
}

export function generateCsvContent(acts: RegistryAct[]): string {
	const header = "Registry No.,Date,Document,Act Type,Fee,SC Sync,NRID,Project UUID"
	const rows = acts.map(
		a =>
			`"${a.registryNo}","${a.date}","${a.documentTitle}","${REGISTRY_ACT_TYPE_LABELS[a.actType]}","${a.fee}","${SC_SYNC_LABELS[a.scSync]}","${a.nrid}","${a.projectUuid ?? ""}"`
	)
	return [header, ...rows].join("\n")
}
