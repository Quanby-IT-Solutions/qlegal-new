/**
 * One-off PDF export of confirmed Quanby bank-transfer payments, with:
 * - Specific Qredit usage (signers, recording, session time, etc.)
 * - Clear paid vs statement breakdown
 * - Attorneys who still have unpaid / overdue postpaid invoices
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/export-confirmed-qredit-bank-transfers-pdf.mts [output-path]
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const MANILA_OFFSET_MS = 8 * 60 * 60_000

const CHARGE_LABELS: Record<string, string> = {
	session_fee: "Session fee",
	session_liveness: "Liveness check",
	session_documents: "Session documents",
	session_livekit: "Video session",
	session_kyc: "Session KYC",
	session_time: "Session time",
	kyc: "KYC",
	ren_reschedule: "REN reschedule",
	storage_upgrade: "Storage upgrade",
	quote_apply: "Quote",
	hearing_apply: "Commission hearing",
}

function qreditChargeLabel(entryType: string): string {
	return (
		CHARGE_LABELS[entryType] ??
		entryType.replaceAll("_", " ").replace(/^\w/, c => c.toUpperCase())
	)
}

/** Same Manila month label as postpaidPeriodLabel ("October 2026"). */
function postpaidPeriodLabel(periodStart: Date): string {
	const manila = new Date(periodStart.getTime() + MANILA_OFFSET_MS)
	return manila.toLocaleString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })
}

/**
 * Statements were stored with period_start ≈ 2026-09-30T08:00Z, which labels as
 * "September" even though all real usage is late October (go-live ~ Oct 21).
 * Prefer usage / issued dates for the human-facing period.
 */
const GO_LIVE_MS = Date.parse("2026-10-21T00:00:00+08:00")

/** Accounts to omit from this export (ops request). */
const EXCLUDED_EMAIL_SUBSTRINGS = [
	"chanomontesor@",
	"vegaclar",
	"iceiceicebell@", // GENER VENCENT QUIAMBAO DELUTE
] as const
const EXCLUDED_NAME_SUBSTRINGS = [
	"GENER VENCENT QUIAMBAO DELUTE",
	"chano montesor",
	"CLARENCE BALLERASS VEGA",
] as const

type ConfirmedRow = {
	payment_intent_id: string
	statement_id: string | null
	enp_name: string | null
	enp_email: string | null
	amount_php: number
	statement_amount_php: number | null
	statement_subtotal_php: number | null
	statement_vat_php: number | null
	amount_paid_php: number | null
	usage_tokens: number | null
	tokens_to_credit: number | null
	reference_no: string | null
	purpose: string
	period_start: Date | null
	period_end: Date | null
	issued_at: Date | null
	first_usage_at: Date | null
	last_usage_at: Date | null
	submitted_at: Date | null
	confirmed_at: Date | null
	created_at: Date
}

type LedgerUsageRow = {
	statement_id: string
	entry_type: string
	postpaid_tokens: number
	appointment_id: string | null
	appointment_title: string | null
	appointment_purpose: string | null
	session_mode: string | null
	duration_minutes: number | null
	expected_session_signer_count: number | null
	session_signer_roles: unknown
	client_recording_requested: boolean | null
	enp_recording_requested: boolean | null
}

type UnpaidRow = {
	enp_name: string | null
	enp_email: string | null
	period_start: Date
	period_end: Date
	usage_tokens: number
	amount_php: number
	subtotal_php: number
	vat_php: number
	amount_paid_php: number
	remaining_php: number
	status: string
	due_at: Date | null
	issued_at: Date | null
	first_usage_at: Date | null
	last_usage_at: Date | null
}

function formatPhp(n: number): string {
	return `PHP ${Math.max(0, Math.floor(n)).toLocaleString("en-PH")}`
}

function formatDateTime(value: Date | string | null | undefined): string {
	if (!value) return "—"
	const d = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(d.getTime())) return "—"
	return d.toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Manila",
	})
}

function toDate(value: Date | string | null | undefined): Date | null {
	if (!value) return null
	const d = value instanceof Date ? value : new Date(value)
	return Number.isNaN(d.getTime()) ? null : d
}

/** Human period from real activity (usage / issued), not the mis-offset period_start. */
function activityPeriodLabel(input: {
	firstUsageAt?: Date | string | null
	lastUsageAt?: Date | string | null
	issuedAt?: Date | string | null
	periodStart?: Date | string | null
}): string {
	const first = toDate(input.firstUsageAt)
	const last = toDate(input.lastUsageAt)
	const issued = toDate(input.issuedAt)
	const anchor = first ?? last ?? issued ?? toDate(input.periodStart)
	if (!anchor) return "—"
	const label = postpaidPeriodLabel(anchor)
	if (first && last) {
		const firstLabel = postpaidPeriodLabel(first)
		const lastLabel = postpaidPeriodLabel(last)
		if (firstLabel !== lastLabel) return `${firstLabel} – ${lastLabel}`
	}
	return label
}

function isExcludedAccount(name: string | null | undefined, email: string | null | undefined): boolean {
	const n = (name ?? "").trim().toLowerCase()
	const e = (email ?? "").trim().toLowerCase()
	if (EXCLUDED_EMAIL_SUBSTRINGS.some(s => e.includes(s.toLowerCase()))) return true
	if (EXCLUDED_NAME_SUBSTRINGS.some(s => n.includes(s.toLowerCase()))) return true
	return false
}

/** Keep rows whose real activity is on/after go-live (Oct 21). */
function isOnOrAfterGoLive(input: {
	firstUsageAt?: Date | string | null
	lastUsageAt?: Date | string | null
	confirmedAt?: Date | string | null
	issuedAt?: Date | string | null
}): boolean {
	const candidates = [
		toDate(input.firstUsageAt),
		toDate(input.lastUsageAt),
		toDate(input.confirmedAt),
		toDate(input.issuedAt),
	].filter((d): d is Date => Boolean(d))
	if (!candidates.length) return true
	return candidates.some(d => d.getTime() >= GO_LIVE_MS)
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean)
	if (words.length === 0) return ["—"]
	const lines: string[] = []
	let current = ""
	for (const word of words) {
		const next = current ? `${current} ${word}` : word
		if (font.widthOfTextAtSize(next, size) <= maxWidth) {
			current = next
			continue
		}
		if (current) lines.push(current)
		if (font.widthOfTextAtSize(word, size) <= maxWidth) {
			current = word
			continue
		}
		// Hard-break oversized tokens (emails / references).
		let chunk = ""
		for (const ch of word) {
			const trial = chunk + ch
			if (font.widthOfTextAtSize(trial, size) <= maxWidth) chunk = trial
			else {
				if (chunk) lines.push(chunk)
				chunk = ch
			}
		}
		current = chunk
	}
	if (current) lines.push(current)
	return lines.length ? lines : ["—"]
}

function summarizeSessionFeeDetail(row: LedgerUsageRow, tokens: number): string {
	const purpose = (row.appointment_purpose ?? "notarization") as string
	const roles = Array.isArray(row.session_signer_roles)
		? (row.session_signer_roles as string[])
		: []
	const signerCount = Math.max(
		2,
		roles.length || Math.floor(Number(row.expected_session_signer_count) || 2)
	)
	const principals = roles.filter(r => r === "principal").length
	const witnesses = roles.filter(r => r === "witness").length
	const hasEnp = roles.includes("enp") || signerCount >= 1
	const clientRec = Boolean(row.client_recording_requested)
	const enpRec = Boolean(row.enp_recording_requested)
	const recordingTokens = (clientRec ? 1 : 0) + (enpRec ? 1 : 0)

	if (purpose === "consultation") {
		const timeTokens = Math.max(0, tokens - recordingTokens)
		const parts: string[] = []
		if (timeTokens > 0) parts.push(`${timeTokens}×30min consultation`)
		if (clientRec) parts.push("client recording")
		if (enpRec) parts.push("ENP recording")
		return `${parts.join(" + ") || "Consultation"} (${tokens} Qredits)`
	}

	const signerTokens = Math.max(0, tokens - recordingTokens)
	const inferredSigners = signerTokens > 0 ? signerTokens : signerCount
	const parts: string[] = []

	if (principals > 0 || witnesses > 0 || hasEnp) {
		const bits: string[] = []
		const p = principals > 0 ? principals : Math.max(0, inferredSigners - 1 - witnesses)
		const w = witnesses
		const showP = Math.max(p, purpose === "notarization" ? 1 : 0)
		const showW = w
		if (showP > 0) bits.push(`${showP} principal${showP === 1 ? "" : "s"}`)
		if (showW > 0) bits.push(`${showW} witness${showW === 1 ? "" : "es"}`)
		if (hasEnp) bits.push("ENP")
		// Prefer compact “N signers” when role split is ambiguous vs charged tokens.
		if (bits.length && showP + showW + (hasEnp ? 1 : 0) === inferredSigners) {
			parts.push(bits.join(" + "))
		} else {
			parts.push(`${inferredSigners} signer${inferredSigners === 1 ? "" : "s"}`)
		}
	} else {
		parts.push(`${inferredSigners} signer${inferredSigners === 1 ? "" : "s"}`)
	}

	if (clientRec) parts.push("client recording")
	if (enpRec) parts.push("ENP recording")
	return `${parts.join(" + ")} (${tokens} Qredits)`
}

function usageLinesForStatement(rows: LedgerUsageRow[]): string[] {
	if (!rows.length) return ["Usage detail unavailable"]

	const lines: string[] = []
	const nonSession = new Map<string, number>()

	for (const row of rows) {
		const tokens = Math.max(0, Math.floor(Number(row.postpaid_tokens) || 0))
		if (tokens <= 0) continue

		if (row.entry_type === "session_fee" || row.entry_type === "session_time") {
			const title = row.appointment_title?.trim() || "Session"
			const detail = summarizeSessionFeeDetail(row, tokens)
			lines.push(`• ${title}: ${detail}`)
			continue
		}

		nonSession.set(row.entry_type, (nonSession.get(row.entry_type) ?? 0) + tokens)
	}

	for (const [entryType, tokens] of [...nonSession.entries()].sort((a, b) => b[1] - a[1])) {
		lines.push(`• ${qreditChargeLabel(entryType)}: ${tokens} Qredit${tokens === 1 ? "" : "s"}`)
	}

	return lines.length ? lines : ["Usage detail unavailable"]
}

async function loadConfirmedRows(pool: Pool): Promise<ConfirmedRow[]> {
	const { rows } = await pool.query<ConfirmedRow>(`
		SELECT
			pi.id AS payment_intent_id,
			COALESCE(ps.id, meta_ps.id) AS statement_id,
			u.name AS enp_name,
			u.email AS enp_email,
			pi.amount AS amount_php,
			COALESCE(ps.amount_php, meta_ps.amount_php) AS statement_amount_php,
			COALESCE(ps.subtotal_php, meta_ps.subtotal_php) AS statement_subtotal_php,
			COALESCE(ps.vat_php, meta_ps.vat_php) AS statement_vat_php,
			COALESCE(ps.amount_paid_php, meta_ps.amount_paid_php) AS amount_paid_php,
			COALESCE(ps.usage_tokens, meta_ps.usage_tokens) AS usage_tokens,
			CASE
				WHEN pi.purpose = 'postpaid_statement'
					THEN COALESCE(
						(pi.metadata->>'tokensToCredit')::int,
						ps.usage_tokens,
						meta_ps.usage_tokens,
						0
					)
				ELSE COALESCE((pi.metadata->>'tokensToCredit')::int, 0)
			END AS tokens_to_credit,
			pi.metadata->>'referenceNo' AS reference_no,
			pi.purpose,
			COALESCE(ps.period_start, meta_ps.period_start) AS period_start,
			COALESCE(ps.period_end, meta_ps.period_end) AS period_end,
			COALESCE(ps.issued_at, meta_ps.issued_at) AS issued_at,
			(
				SELECT MIN(ctl.created_at)
				FROM client_token_ledger ctl
				WHERE ctl.postpaid_statement_id = COALESCE(ps.id, meta_ps.id)
					AND GREATEST(ctl.postpaid_tokens, 0) > 0
			) AS first_usage_at,
			(
				SELECT MAX(ctl.created_at)
				FROM client_token_ledger ctl
				WHERE ctl.postpaid_statement_id = COALESCE(ps.id, meta_ps.id)
					AND GREATEST(ctl.postpaid_tokens, 0) > 0
			) AS last_usage_at,
			COALESCE(
				NULLIF(pi.metadata->>'proofSubmittedAt', '')::timestamptz,
				pi.updated_at
			) AS submitted_at,
			COALESCE(
				NULLIF(pi.metadata->>'confirmedAt', '')::timestamptz,
				pi.paid_at
			) AS confirmed_at,
			pi.created_at
		FROM payment_intents pi
		LEFT JOIN users u ON u.id = pi.user_id
		LEFT JOIN postpaid_statements ps ON ps.payment_intent_id = pi.id
		LEFT JOIN postpaid_statements meta_ps
			ON meta_ps.id = NULLIF(pi.metadata->>'postpaidStatementId', '')
		WHERE pi.provider = 'external'
			AND pi.purpose IN ('token_purchase', 'postpaid_statement')
			AND pi.status = 'succeeded'
		ORDER BY COALESCE(
			NULLIF(pi.metadata->>'confirmedAt', '')::timestamptz,
			pi.paid_at,
			pi.updated_at
		) DESC NULLS LAST
	`)
	return rows.filter(
		r =>
			!isExcludedAccount(r.enp_name, r.enp_email) &&
			(r.purpose !== "postpaid_statement" ||
				isOnOrAfterGoLive({
					firstUsageAt: r.first_usage_at,
					lastUsageAt: r.last_usage_at,
					confirmedAt: r.confirmed_at,
					issuedAt: r.issued_at,
				}))
	)
}

async function loadLedgerUsage(
	pool: Pool,
	statementIds: string[]
): Promise<Map<string, LedgerUsageRow[]>> {
	const map = new Map<string, LedgerUsageRow[]>()
	if (!statementIds.length) return map

	const { rows } = await pool.query<LedgerUsageRow>(
		`
		SELECT
			ctl.postpaid_statement_id AS statement_id,
			ctl.entry_type,
			ctl.postpaid_tokens,
			ctl.appointment_id,
			a.title AS appointment_title,
			a.appointment_purpose,
			a.session_mode,
			a.duration_minutes,
			a.expected_session_signer_count,
			a.session_signer_roles,
			a.client_recording_requested,
			a.enp_recording_requested
		FROM client_token_ledger ctl
		LEFT JOIN appointments a ON a.id = ctl.appointment_id
		WHERE ctl.postpaid_statement_id = ANY($1::text[])
			AND GREATEST(ctl.postpaid_tokens, 0) > 0
		ORDER BY ctl.created_at ASC
		`,
		[statementIds]
	)

	for (const row of rows) {
		const list = map.get(row.statement_id) ?? []
		list.push(row)
		map.set(row.statement_id, list)
	}
	return map
}

async function loadUnpaidRows(pool: Pool): Promise<UnpaidRow[]> {
	const { rows } = await pool.query<UnpaidRow>(`
		SELECT
			u.name AS enp_name,
			u.email AS enp_email,
			ps.period_start,
			ps.period_end,
			ps.usage_tokens,
			ps.amount_php,
			ps.subtotal_php,
			ps.vat_php,
			ps.amount_paid_php,
			GREATEST(ps.amount_php - ps.amount_paid_php, 0) AS remaining_php,
			ps.status,
			ps.due_at,
			ps.issued_at,
			(
				SELECT MIN(ctl.created_at)
				FROM client_token_ledger ctl
				WHERE ctl.postpaid_statement_id = ps.id
					AND GREATEST(ctl.postpaid_tokens, 0) > 0
			) AS first_usage_at,
			(
				SELECT MAX(ctl.created_at)
				FROM client_token_ledger ctl
				WHERE ctl.postpaid_statement_id = ps.id
					AND GREATEST(ctl.postpaid_tokens, 0) > 0
			) AS last_usage_at
		FROM postpaid_statements ps
		INNER JOIN users u ON u.id = ps.user_id
		WHERE ps.status IN ('issued', 'overdue')
			AND GREATEST(ps.amount_php - ps.amount_paid_php, 0) > 0
		ORDER BY
			CASE ps.status WHEN 'overdue' THEN 0 ELSE 1 END,
			ps.due_at ASC NULLS LAST,
			u.name ASC
	`)
	return rows.filter(
		r =>
			!isExcludedAccount(r.enp_name, r.enp_email) &&
			isOnOrAfterGoLive({
				firstUsageAt: r.first_usage_at,
				lastUsageAt: r.last_usage_at,
				issuedAt: r.issued_at,
			})
	)
}

type DrawCtx = {
	doc: PDFDocument
	page: PDFPage
	font: PDFFont
	fontBold: PDFFont
	pageWidth: number
	pageHeight: number
	marginX: number
	contentWidth: number
	topY: number
	y: number
}

function newPage(ctx: DrawCtx) {
	ctx.page = ctx.doc.addPage([ctx.pageWidth, ctx.pageHeight])
	ctx.y = ctx.topY
}

function ensureSpace(ctx: DrawCtx, needed: number) {
	if (ctx.y - needed < 40) newPage(ctx)
}

function drawWrapped(
	ctx: DrawCtx,
	text: string,
	opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number } = {}
) {
	const size = opts.size ?? 9
	const font = opts.bold ? ctx.fontBold : ctx.font
	const color = opts.color ?? rgb(0.12, 0.12, 0.12)
	const indent = opts.indent ?? 0
	const lines = wrapText(text, font, size, ctx.contentWidth - indent)
	for (const line of lines) {
		ensureSpace(ctx, size + 4)
		ctx.page.drawText(line, {
			x: ctx.marginX + indent,
			y: ctx.y,
			size,
			font,
			color,
		})
		ctx.y -= size + 3
	}
}

function drawDivider(ctx: DrawCtx) {
	ensureSpace(ctx, 10)
	ctx.page.drawLine({
		start: { x: ctx.marginX, y: ctx.y },
		end: { x: ctx.pageWidth - ctx.marginX, y: ctx.y },
		thickness: 0.6,
		color: rgb(0.75, 0.75, 0.75),
	})
	ctx.y -= 12
}

async function buildPdf(
	confirmed: ConfirmedRow[],
	usageByStatement: Map<string, LedgerUsageRow[]>,
	unpaid: UnpaidRow[]
): Promise<Uint8Array> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)

	const pageWidth = 595 // portrait A4
	const pageHeight = 842
	const marginX = 36
	const topY = pageHeight - 40
	const generatedAt = new Date().toLocaleString("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Manila",
	})

	const ctx: DrawCtx = {
		doc,
		page: doc.addPage([pageWidth, pageHeight]),
		font,
		fontBold,
		pageWidth,
		pageHeight,
		marginX,
		contentWidth: pageWidth - marginX * 2,
		topY,
		y: topY,
	}

	const confirmedTotal = confirmed.reduce(
		(sum, r) => sum + Math.max(0, Math.floor(Number(r.amount_php) || 0)),
		0
	)
	const confirmedQredits = confirmed.reduce(
		(sum, r) => sum + Math.max(0, Math.floor(Number(r.tokens_to_credit) || 0)),
		0
	)
	const unpaidTotal = unpaid.reduce(
		(sum, r) => sum + Math.max(0, Math.floor(Number(r.remaining_php) || 0)),
		0
	)

	drawWrapped(ctx, "Confirmed Quanby bank-transfer payments", { size: 14, bold: true })
	drawWrapped(
		ctx,
		`Generated ${generatedAt} · Activity from Oct 21, 2026 onward · Period labels use usage dates (not mis-offset statement period_start) · Excludes 3 ops-requested accounts`,
		{ size: 8, color: rgb(0.35, 0.35, 0.35) }
	)
	ctx.y -= 6

	drawWrapped(ctx, "1. Confirmed payments", { size: 12, bold: true })
	drawWrapped(
		ctx,
		`${confirmed.length} payments · ${formatPhp(confirmedTotal)} received · ${confirmedQredits.toLocaleString("en-PH")} Qredits billed`,
		{ size: 9, color: rgb(0.3, 0.3, 0.3) }
	)
	ctx.y -= 4

	if (!confirmed.length) {
		drawWrapped(ctx, "No confirmed bank-transfer payments in scope.", {
			size: 10,
			color: rgb(0.4, 0.4, 0.4),
		})
	} else {
		confirmed.forEach((row, index) => {
			const name = row.enp_name?.trim() || "—"
			const email = row.enp_email?.trim() || "—"
			const paid = Math.max(0, Math.floor(Number(row.amount_php) || 0))
			const statementTotal =
				row.statement_amount_php == null
					? null
					: Math.max(0, Math.floor(Number(row.statement_amount_php) || 0))
			const subtotal =
				row.statement_subtotal_php == null
					? null
					: Math.max(0, Math.floor(Number(row.statement_subtotal_php) || 0))
			const vat =
				row.statement_vat_php == null
					? null
					: Math.max(0, Math.floor(Number(row.statement_vat_php) || 0))
			const amountPaidOnStatement =
				row.amount_paid_php == null
					? paid
					: Math.max(0, Math.floor(Number(row.amount_paid_php) || 0))
			const stillDue =
				statementTotal == null ? 0 : Math.max(0, statementTotal - amountPaidOnStatement)
			const qredits = Math.max(0, Math.floor(Number(row.tokens_to_credit) || 0))
			const usage = row.statement_id
				? usageLinesForStatement(usageByStatement.get(row.statement_id) ?? [])
				: ["Pack purchase (Qredits credited to wallet)"]

			ensureSpace(ctx, 110)
			drawDivider(ctx)
			drawWrapped(ctx, `${index + 1}. ${name}`, { size: 10, bold: true })
			drawWrapped(ctx, email, { size: 8, color: rgb(0.3, 0.3, 0.3) })
			drawWrapped(
				ctx,
				`Billing period: ${activityPeriodLabel({
					firstUsageAt: row.first_usage_at,
					lastUsageAt: row.last_usage_at,
					issuedAt: row.issued_at,
					periodStart: row.period_start,
				})} · Usage ${formatDateTime(row.first_usage_at)} – ${formatDateTime(row.last_usage_at)} · Confirmed ${formatDateTime(row.confirmed_at ?? row.submitted_at)}`,
				{ size: 8 }
			)
			drawWrapped(ctx, `Reference: ${row.reference_no?.trim() || "—"}`, { size: 8 })

			drawWrapped(ctx, "Payment breakdown", { size: 9, bold: true })
			if (row.purpose === "postpaid_statement" && statementTotal != null) {
				drawWrapped(
					ctx,
					`• Invoice total: ${formatPhp(statementTotal)}${subtotal != null || vat != null ? ` (subtotal ${formatPhp(subtotal ?? 0)} + VAT ${formatPhp(vat ?? 0)})` : ""}`,
					{ size: 8, indent: 8 }
				)
				drawWrapped(ctx, `• This bank transfer: ${formatPhp(paid)}`, { size: 8, indent: 8 })
				drawWrapped(
					ctx,
					`• Total confirmed toward invoice: ${formatPhp(amountPaidOnStatement)}`,
					{ size: 8, indent: 8 }
				)
				drawWrapped(
					ctx,
					stillDue > 0
						? `• Still due on invoice: ${formatPhp(stillDue)}`
						: `• Invoice balance: PAID IN FULL`,
					{ size: 8, indent: 8 }
				)
				drawWrapped(
					ctx,
					`• Qredits billed on this invoice: ${qredits.toLocaleString("en-PH")}`,
					{ size: 8, indent: 8 }
				)
			} else {
				drawWrapped(ctx, `• Amount paid: ${formatPhp(paid)}`, { size: 8, indent: 8 })
				drawWrapped(
					ctx,
					`• Qredits credited: ${qredits.toLocaleString("en-PH")}`,
					{ size: 8, indent: 8 }
				)
			}

			drawWrapped(ctx, "Qredits used on", { size: 9, bold: true })
			for (const line of usage) {
				drawWrapped(ctx, line, { size: 8, indent: 8 })
			}
			ctx.y -= 4
		})
	}

	ctx.y -= 8
	ensureSpace(ctx, 80)
	drawDivider(ctx)
	drawWrapped(ctx, "2. Attorneys with unpaid invoices", { size: 12, bold: true })
	drawWrapped(
		ctx,
		`${unpaid.length} open invoices (issued / overdue) · Still due ${formatPhp(unpaidTotal)}`,
		{ size: 9, color: rgb(0.3, 0.3, 0.3) }
	)
	ctx.y -= 4

	if (!unpaid.length) {
		drawWrapped(ctx, "No unpaid postpaid invoices in scope.", {
			size: 10,
			color: rgb(0.4, 0.4, 0.4),
		})
	} else {
		unpaid.forEach((row, index) => {
			const name = row.enp_name?.trim() || "—"
			const email = row.enp_email?.trim() || "—"
			const invoice = Math.max(0, Math.floor(Number(row.amount_php) || 0))
			const subtotal = Math.max(0, Math.floor(Number(row.subtotal_php) || 0))
			const vat = Math.max(0, Math.floor(Number(row.vat_php) || 0))
			const paid = Math.max(0, Math.floor(Number(row.amount_paid_php) || 0))
			const due = Math.max(0, Math.floor(Number(row.remaining_php) || 0))
			const qredits = Math.max(0, Math.floor(Number(row.usage_tokens) || 0))

			ensureSpace(ctx, 90)
			drawDivider(ctx)
			drawWrapped(ctx, `${index + 1}. ${name}`, { size: 10, bold: true })
			drawWrapped(ctx, email, { size: 8, color: rgb(0.3, 0.3, 0.3) })
			drawWrapped(
				ctx,
				`Billing period: ${activityPeriodLabel({
					firstUsageAt: row.first_usage_at,
					lastUsageAt: row.last_usage_at,
					issuedAt: row.issued_at,
					periodStart: row.period_start,
				})} · Status: ${row.status.toUpperCase()} · Due ${formatDateTime(row.due_at ?? row.issued_at)}`,
				{ size: 8 }
			)
			drawWrapped(ctx, "Invoice breakdown", { size: 9, bold: true })
			drawWrapped(
				ctx,
				`• Invoice total: ${formatPhp(invoice)} (subtotal ${formatPhp(subtotal)} + VAT ${formatPhp(vat)})`,
				{ size: 8, indent: 8 }
			)
			drawWrapped(ctx, `• Already paid: ${formatPhp(paid)}`, { size: 8, indent: 8 })
			drawWrapped(ctx, `• Still due: ${formatPhp(due)}`, { size: 8, indent: 8 })
			drawWrapped(
				ctx,
				`• Qredits billed: ${qredits.toLocaleString("en-PH")}`,
				{ size: 8, indent: 8 }
			)
			ctx.y -= 4
		})
	}

	return doc.save()
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) {
		throw new Error("DATABASE_URL is not set (check apps/backend/.env)")
	}

	const outPath = resolve(
		process.argv[2] ??
			`C:/Users/Christian/Downloads/confirmed-qredit-bank-transfers-${new Date().toISOString().slice(0, 10)}.pdf`
	)

	const pool = new Pool({ connectionString: databaseUrl })
	try {
		const confirmed = await loadConfirmedRows(pool)
		const statementIds = [
			...new Set(confirmed.map(r => r.statement_id).filter((id): id is string => Boolean(id))),
		]
		const [usageByStatement, unpaid] = await Promise.all([
			loadLedgerUsage(pool, statementIds),
			loadUnpaidRows(pool),
		])
		const pdfBytes = await buildPdf(confirmed, usageByStatement, unpaid)
		writeFileSync(outPath, pdfBytes)
		console.log(
			JSON.stringify({
				event: "export_confirmed_qredit_bank_transfers_pdf",
				goLive: "2026-10-21",
				excludedAccounts: [
					"GENER VENCENT QUIAMBAO DELUTE",
					"chano montesor",
					"CLARENCE BALLERASS VEGA",
				],
				confirmedCount: confirmed.length,
				confirmedTotalPhp: confirmed.reduce(
					(s, r) => s + Math.max(0, Math.floor(Number(r.amount_php) || 0)),
					0
				),
				confirmedQredits: confirmed.reduce(
					(s, r) => s + Math.max(0, Math.floor(Number(r.tokens_to_credit) || 0)),
					0
				),
				unpaidCount: unpaid.length,
				unpaidTotalPhp: unpaid.reduce(
					(s, r) => s + Math.max(0, Math.floor(Number(r.remaining_php) || 0)),
					0
				),
				periods: [
					...new Set(
						confirmed.map(r =>
							activityPeriodLabel({
								firstUsageAt: r.first_usage_at,
								lastUsageAt: r.last_usage_at,
								issuedAt: r.issued_at,
								periodStart: r.period_start,
							})
						)
					),
				],
				output: outPath,
			})
		)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
