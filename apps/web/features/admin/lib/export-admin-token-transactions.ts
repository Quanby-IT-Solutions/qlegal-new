import { PDFDocument, rgb, StandardFonts } from "pdf-lib"

import type { AdminTokenTransaction } from "@repo/contracts"

import { brand } from "@/core/brand/brand"

const EXPORT_EMPTY = "—"

export type AdminTokenTransactionsExportMeta = {
	typeLabel: string
	search: string
}

type ExportRow = {
	when: string
	user: string
	email: string
	type: string
	amount: string
	balanceAfter: string
	workspace: string
	reason: string
	reference: string
}

function formatDateTime(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso.slice(0, 16)
	const pad = (part: number) => String(part).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function typeLabel(row: AdminTokenTransaction): string {
	if (row.sessionPart === "liveness") return "Liveness + KYC & ID Verification"
	if (row.sessionPart === "documents") return "Blockchain doc storage & security"
	if (row.sessionPart === "livekit") return "Recorded Live Session"
	if (row.sessionPart === "time") return "Meeting time"
	if (row.entryType === "purchase") return "Purchase"
	if (row.entryType === "signup_bonus") return "Signup bonus"
	if (row.entryType === "kyc") return "KYC"
	if (row.entryType === "debt_repay") return "Debt repay"
	if (row.entryType === "wallet_migration") return "Wallet migration"
	if (row.entryType === "session_liveness") return "Liveness + KYC & ID Verification"
	if (row.entryType === "session_documents") return "Blockchain doc storage & security"
	if (row.entryType === "session_livekit") return "Recorded Live Session"
	if (row.entryType === "session_kyc") return "Session KYC"
	if (row.entryType === "session_time") return "Meeting time"
	if (row.entryType === "session_fee") return "Session (1 Qredit per signer)"
	if (row.entryType === "cancel_credit") return "Cancel credit"
	if (row.entryType === "cancel_credit_migration") return "Cancel credit migration"
	if (row.entryType === "quote_apply") return "Quote apply"
	if (row.entryType === "quote_apply_reversal") return "Quote apply reversal"
	if (row.entryType === "hearing_apply") return "Hearing apply"
	if (row.entryType === "sub_org_grant") return "Sub-org grant"
	if (row.entryType === "storage_upgrade") return "Storage upgrade"
	if (row.entryType === "ren_reschedule") return "REN reschedule"
	if (row.entryType === "enp_full_cancellation") return "ENP full cancellation"
	if (row.entryType === "enp_reschedule") return "ENP reschedule"
	if (row.entryType === "voucher_redeem") return "Voucher redeemed"
	if (row.entryType === "billeroo_sync") return "Billeroo sync"
	if (row.entryType === "postpaid_settlement") return "Postpaid statement settled"
	if (row.entryType === "signup_bonus_forfeit") return "Signup bonus removed (postpaid)"
	if (row.entryType === "admin_grant") return "Free Qredits"
	return row.entryType
}

function referenceLabel(row: AdminTokenTransaction): string {
	if (row.appointmentId) return `appt ${row.appointmentId}`
	if (row.paymentIntentId) return `pay ${row.paymentIntentId}`
	if (row.hypervergeTransactionId) return `kyc ${row.hypervergeTransactionId}`
	return EXPORT_EMPTY
}

function toExportRows(items: AdminTokenTransaction[]): ExportRow[] {
	return items.map(row => ({
		when: formatDateTime(row.createdAt),
		user: row.userName?.trim() || EXPORT_EMPTY,
		email: row.userEmail?.trim() || EXPORT_EMPTY,
		type: typeLabel(row),
		amount: row.amountTokens.toLocaleString("en-PH"),
		balanceAfter: row.balanceAfterTokens.toLocaleString("en-PH"),
		workspace: row.workspace?.trim() || EXPORT_EMPTY,
		reason: row.reason?.trim() || EXPORT_EMPTY,
		reference: referenceLabel(row),
	}))
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function toCsvRow(row: ExportRow): string {
	return [
		row.when,
		row.user,
		row.email,
		row.type,
		row.amount,
		row.balanceAfter,
		row.workspace,
		row.reason,
		row.reference,
	]
		.map(escapeCsvField)
		.join(",")
}

function filenameStem(): string {
	return `token-transactions-export-${new Date().toISOString().slice(0, 10)}`
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = filename
	a.click()
	URL.revokeObjectURL(url)
}

function filterSummary(meta: AdminTokenTransactionsExportMeta): string {
	const parts = [`Type: ${meta.typeLabel}`]
	const q = meta.search.trim()
	if (q) parts.unshift(`Search: "${q}"`)
	return parts.join(" · ")
}

export function downloadAdminTokenTransactionsCsv(
	items: AdminTokenTransaction[],
	meta: AdminTokenTransactionsExportMeta
): void {
	const rows = toExportRows(items)
	const headers = [
		"When",
		"User",
		"Email",
		"Type",
		"Amount",
		"Balance after",
		"Workspace",
		"Reason",
		"Reference",
	]

	const lines = [
		`# ${brand.shortName} — Token transactions export`,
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

export async function downloadAdminTokenTransactionsPdf(
	items: AdminTokenTransaction[],
	meta: AdminTokenTransactionsExportMeta
): Promise<void> {
	const rows = toExportRows(items)
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)

	const pageWidth = 842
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
		{ key: "when", label: "When", width: 78 },
		{ key: "user", label: "User", width: 90 },
		{ key: "email", label: "Email", width: 110 },
		{ key: "type", label: "Type", width: 90 },
		{ key: "amount", label: "Amount", width: 48 },
		{ key: "balanceAfter", label: "Balance", width: 52 },
		{ key: "workspace", label: "Workspace", width: 58 },
		{ key: "reason", label: "Reason", width: 110 },
		{ key: "reference", label: "Reference", width: 90 },
	]

	const ink = rgb(0.12, 0.12, 0.14)
	const muted = rgb(0.42, 0.42, 0.48)
	const headerBg = rgb(0.94, 0.94, 0.97)
	const border = rgb(0.82, 0.82, 0.86)

	let page = doc.addPage([pageWidth, pageHeight])
	let y = pageHeight - marginTop
	let pageIndex = 1

	const drawPageChrome = () => {
		page.drawText(`${brand.shortName} — Token transactions export`, {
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
			`${rows.length} row${rows.length === 1 ? "" : "s"} · Generated ${new Date().toLocaleString("en-PH")}`,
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
