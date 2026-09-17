import type { AdminEnpPartnerApplication } from "@repo/contracts"

const EXPORT_EMPTY = "—"

export type AdminEnpPartnerApplicationsExportMeta = {
	search: string
	statusFilter: string
	partnerFilter: string
}

type ExportRow = {
	id: string
	fullName: string
	email: string
	mobileNumber: string
	lawOffice: string
	partner: string
	partnerSubOrgId: string
	enpStatus: string
	status: string
	submittedAt: string
}

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function enpStatusLabel(status: AdminEnpPartnerApplication["electronicNotaryStatus"]): string {
	switch (status) {
		case "yes":
			return "Commissioned ENP"
		case "pending":
			return "Application pending"
		case "no":
			return "Not commissioned"
		default:
			return prettyLabel(status)
	}
}

function formatSubmittedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	const pad = (part: number) => String(part).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function toCsvRow(row: ExportRow): string {
	return [
		row.id,
		row.fullName,
		row.email,
		row.mobileNumber,
		row.lawOffice,
		row.partner,
		row.partnerSubOrgId,
		row.enpStatus,
		row.status,
		row.submittedAt,
	]
		.map(escapeCsvField)
		.join(",")
}

function toExportRows(applications: AdminEnpPartnerApplication[]): ExportRow[] {
	return applications.map(application => ({
		id: String(application.id),
		fullName: application.fullName,
		email: application.email,
		mobileNumber: application.mobileNumber,
		lawOffice: application.lawOffice,
		partner: application.subOrgName?.trim() || EXPORT_EMPTY,
		partnerSubOrgId: application.subOrgId?.trim() || EXPORT_EMPTY,
		enpStatus: enpStatusLabel(application.electronicNotaryStatus),
		status: prettyLabel(application.status),
		submittedAt: formatSubmittedAt(application.createdAt),
	}))
}

function filterSummary(meta: AdminEnpPartnerApplicationsExportMeta): string {
	const parts = [
		meta.search ? `search="${meta.search}"` : null,
		meta.statusFilter !== "all" ? `status=${meta.statusFilter}` : null,
		meta.partnerFilter !== "all" ? `partner=${meta.partnerFilter}` : null,
	].filter(Boolean)
	return parts.length > 0 ? parts.join("; ") : "no filters"
}

export function downloadAdminEnpPartnerApplicationsCsv(
	applications: AdminEnpPartnerApplication[],
	meta: AdminEnpPartnerApplicationsExportMeta
): void {
	const rows = toExportRows(applications)
	const header = [
		"ID",
		"Full name",
		"Email",
		"Mobile",
		"Law office",
		"Partner",
		"Sub-org ID",
		"ENP status",
		"Application status",
		"Submitted at",
	]
	const csv = [
		`# ENP Partner Applications export (${applications.length} rows; ${filterSummary(meta)})`,
		header.map(escapeCsvField).join(","),
		...rows.map(toCsvRow),
	].join("\r\n")

	const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	const stamp = new Date().toISOString().slice(0, 10)
	anchor.href = url
	anchor.download = `enp-partner-applications-${stamp}.csv`
	anchor.click()
	URL.revokeObjectURL(url)
}
