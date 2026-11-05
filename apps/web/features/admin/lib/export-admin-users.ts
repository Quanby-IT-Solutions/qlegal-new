import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { AdminUser, AdminUserRole } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { normalizePhilippineMobile } from "@/core/lib/phone-input"

const EXPORT_EMPTY = "—"

const ROLE_LABELS: Record<AdminUserRole, string> = {
	admin: "Admin",
	super_admin: "Super Admin",
	enp: "ENP",
	lawyer: "Lawyer",
	client: "Client",
	sub_org_admin: "Sub-org admin",
	secretary: "Secretary",
	warehouse: "Warehouse",
	accounting: "Accounting",
	sales: "Sales",
}

export type AdminUsersExportMeta = {
	search: string
	roleFilter: AdminUserRole | "all"
	datePresetLabel: string
	certificateFilterLabel: string
	showDeactivated: boolean
	partnerFilterLabel: string
}

type ExportRow = {
	name: string
	email: string
	phone: string
	userId: string
	createdAt: string
	role: string
	onboardingPartner: string
	account: string
	identity: string
	auditAccess: string
	scStatus: string
	certificateId: string
}

function formatCreatedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	const pad = (part: number) => String(part).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Normalize Philippine mobiles to E.164 for export; keep trimmed raw value when unknown. */
export function formatExportPhone(phone: string | null | undefined): string {
	const trimmed = phone?.trim()
	if (!trimmed) return EXPORT_EMPTY
	return normalizePhilippineMobile(trimmed) ?? trimmed
}

function toExportRows(users: AdminUser[]): ExportRow[] {
	return users.map(user => ({
		name: user.name,
		email: user.email,
		phone: formatExportPhone(user.phone),
		userId: user.id,
		createdAt: formatCreatedAt(user.createdAt),
		role: ROLE_LABELS[user.role] ?? user.role,
		onboardingPartner: user.role === "enp" ? user.subOrgName?.trim() || EXPORT_EMPTY : EXPORT_EMPTY,
		account: user.isActive ? "Active" : "Deactivated",
		identity: user.identityStatus,
		auditAccess: user.complianceAuditAccess ? "Yes" : "No",
		scStatus:
			user.role === "enp"
				? `${user.scCommissionStatus ?? "Not synced"}${user.scCommissionStatusAdminOverride ? " (override)" : ""}`
				: "—",
		certificateId: user.role === "enp" ? user.certificateId?.trim() || "No certificate ID" : "—",
	}))
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

/** Force Excel to treat phone cells as text (avoids dropped leading zeros and + stripping). */
export function escapeCsvPhoneField(value: string): string {
	if (value === EXPORT_EMPTY) return escapeCsvField(value)
	return `"${`\t${value.replace(/"/g, '""')}`}"`
}

function toCsvRow(row: ExportRow): string {
	const fields = [
		row.name,
		row.email,
		row.phone,
		row.userId,
		row.createdAt,
		row.role,
		row.onboardingPartner,
		row.account,
		row.identity,
		row.auditAccess,
		row.scStatus,
		row.certificateId,
	]

	return fields
		.map((field, index) => (index === 2 ? escapeCsvPhoneField(field) : escapeCsvField(field)))
		.join(",")
}

function filenameStem(): string {
	return `admin-users-export-${new Date().toISOString().slice(0, 10)}`
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

function filterSummary(meta: AdminUsersExportMeta): string {
	const parts = [
		`Role: ${meta.roleFilter === "all" ? "All roles" : (ROLE_LABELS[meta.roleFilter] ?? meta.roleFilter)}`,
		`Date: ${meta.datePresetLabel}`,
		`Certificate: ${meta.certificateFilterLabel}`,
		`Partner: ${meta.partnerFilterLabel}`,
		`Deactivated: ${meta.showDeactivated ? "included" : "hidden"}`,
	]
	const q = meta.search.trim()
	if (q) parts.unshift(`Search: "${q}"`)
	return parts.join(" · ")
}

export function downloadAdminUsersCsv(users: AdminUser[], meta: AdminUsersExportMeta): void {
	const rows = toExportRows(users)
	const headers = [
		"Name",
		"Email",
		"Phone",
		"User ID",
		"Created at",
		"Role",
		"Onboarding partner",
		"Account",
		"Identity",
		"Audit access",
		"SC status",
		"QLearn certificate",
	]

	const lines = [
		`# ${brand.shortName} — Users export`,
		`# Generated: ${new Date().toISOString()}`,
		`# Filters: ${filterSummary(meta)}`,
		`# Rows: ${rows.length}`,
		headers.join(","),
		...rows.map(toCsvRow),
	]

	const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
		type: "text/csv;charset=utf-8",
	})
	downloadBlob(blob, `${filenameStem()}.csv`)
}

function truncate(text: string, max: number): string {
	if (text.length <= max) return text
	return `${text.slice(0, Math.max(1, max - 1))}…`
}

export async function downloadAdminUsersPdf(
	users: AdminUser[],
	meta: AdminUsersExportMeta
): Promise<void> {
	const rows = toExportRows(users)
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)

	const pageWidth = 842 // landscape A4
	const pageHeight = 595
	const marginX = 28
	const marginTop = 36
	const marginBottom = 32
	const titleSize = 14
	const metaSize = 8
	const headerSize = 8
	const cellSize = 7.5
	const rowHeight = 16
	const headerHeight = 18

	const columns: { key: keyof ExportRow; label: string; width: number }[] = [
		{ key: "name", label: "Name", width: 72 },
		{ key: "email", label: "Email", width: 108 },
		{ key: "phone", label: "Phone", width: 72 },
		{ key: "userId", label: "User ID", width: 58 },
		{ key: "createdAt", label: "Created", width: 68 },
		{ key: "role", label: "Role", width: 48 },
		{ key: "onboardingPartner", label: "Partner", width: 64 },
		{ key: "account", label: "Account", width: 50 },
		{ key: "identity", label: "Identity", width: 50 },
		{ key: "auditAccess", label: "Audit", width: 32 },
		{ key: "scStatus", label: "SC status", width: 58 },
		{ key: "certificateId", label: "Certificate", width: 78 },
	]

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — Users export`, {
			x: marginX,
			y,
			size: titleSize,
			font: fontBold,
			color: ink,
		})
		y -= 14
		page.drawText(filterSummary(meta), {
			x: marginX,
			y,
			size: metaSize,
			font,
			color: muted,
		})
		y -= 12
		page.drawText(
			`${rows.length} user${rows.length === 1 ? "" : "s"} · Generated ${new Date().toLocaleString()}`,
			{
				x: marginX,
				y,
				size: metaSize,
				font,
				color: muted,
			}
		)
		y -= 16
	}

	const drawTableHeader = () => {
		page.drawRectangle({
			x: marginX,
			y: y - headerHeight + 4,
			width: pageWidth - marginX * 2,
			height: headerHeight,
			color: headerBg,
			borderColor: border,
			borderWidth: 0.5,
		})
		let x = marginX + 4
		for (const col of columns) {
			page.drawText(col.label, {
				x,
				y: y - 8,
				size: headerSize,
				font: fontBold,
				color: ink,
			})
			x += col.width
		}
		y -= headerHeight + 2
	}

	const drawFooter = () => {
		page.drawText(`Page ${pageIndex}`, {
			x: pageWidth - marginX - 48,
			y: 16,
			size: 8,
			font,
			color: muted,
		})
	}

	drawPageChrome()
	drawTableHeader()

	for (const row of rows) {
		if (y < marginBottom + rowHeight) {
			drawFooter()
			page = doc.addPage([pageWidth, pageHeight])
			pageIndex += 1
			y = pageHeight - marginTop
			drawPageChrome()
			drawTableHeader()
		}

		let x = marginX + 4
		for (const col of columns) {
			const raw = row[col.key]
			const maxChars = Math.max(4, Math.floor(col.width / 4.2))
			page.drawText(truncate(raw, maxChars), {
				x,
				y: y - 4,
				size: cellSize,
				font,
				color: ink,
			})
			x += col.width
		}
		page.drawLine({
			start: { x: marginX, y: y - rowHeight + 8 },
			end: { x: pageWidth - marginX, y: y - rowHeight + 8 },
			thickness: 0.4,
			color: border,
		})
		y -= rowHeight
	}

	drawFooter()

	const bytes = await doc.save()
	const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" })
	downloadBlob(blob, `${filenameStem()}.pdf`)
}
