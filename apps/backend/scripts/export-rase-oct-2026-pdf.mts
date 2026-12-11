/**
 * One-off: export yen.rase@raselaw.com October 2026 personal postpaid invoice PDF from qsign-prod.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
const root = resolve(__dirname, "../../..")
config({ path: resolve(__dirname, "../.env") })
config({ path: resolve(root, "packages/db/.env"), override: true })

const EMAIL = "yen.rase@raselaw.com"
const STATEMENT_ID = "5196f53e-79cd-4757-a403-97b8194d65aa"
const OUT = resolve(
	root,
	"tmp",
	"qlegal-postpaid-invoice-2026-10-yen-rase-raselaw.pdf"
)

const TOKEN_PHP = 50

/** Standard PDF fonts are WinAnsi — strip combining marks / non-encodable chars. */
function sanitizeWinAnsi(value: string | null | undefined): string | null {
	if (value == null) return null
	const cleaned = value
		.normalize("NFKD")
		.replace(/\p{M}+/gu, "")
		.replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
		.trim()
	return cleaned.length > 0 ? cleaned : null
}

function chargeLabel(entryType: string): string {
	const map: Record<string, string> = {
		session_fee: "Session fee",
		session_liveness: "Liveness",
		session_documents: "Documents",
		session_livekit: "LiveKit",
		session_kyc: "Session KYC",
		session_time: "Session time",
		ren_reschedule: "REN reschedule",
		enp_full_cancellation: "ENP cancellation",
		enp_reschedule: "ENP reschedule",
		notarial_request_processing: "Notarial request",
		storage_upgrade: "Storage upgrade",
		kyc: "KYC",
	}
	return map[entryType] ?? entryType
}

async function main() {
	const url = process.env.DATABASE_URL?.trim()
	if (!url) throw new Error("DATABASE_URL missing (packages/db/.env)")
	const ref = url.match(/postgres\.([^:]+):/)?.[1] ?? "?"
	console.log(JSON.stringify({ event: "start", dbRef: ref, email: EMAIL, statementId: STATEMENT_ID }))

	const pool = new Pool({ connectionString: url, max: 2, ssl: { rejectUnauthorized: false } })
	try {
		const { rows: stmts } = await pool.query<{
			id: string
			status: string
			usage_tokens: number
			subtotal_php: number
			vat_php: number
			amount_php: number
			amount_paid_php: number
			period_start: Date
			period_end: Date
			issued_at: Date | null
			due_at: Date | null
			paid_at: Date | null
			billeroo_invoice_reference: string | null
			enp_name: string
			enp_email: string
		}>(
			`SELECT ps.id, ps.status, ps.usage_tokens, ps.subtotal_php, ps.vat_php, ps.amount_php,
			        coalesce(ps.amount_paid_php, 0)::int AS amount_paid_php,
			        ps.period_start, ps.period_end, ps.issued_at, ps.due_at, ps.paid_at,
			        ps.billeroo_invoice_reference, u.name AS enp_name, u.email AS enp_email
			 FROM postpaid_statements ps
			 JOIN users u ON u.id = ps.user_id
			 WHERE ps.id = $1 AND u.email = $2`,
			[STATEMENT_ID, EMAIL]
		)
		const stmt = stmts[0]
		if (!stmt) throw new Error("October statement not found for yen.rase on this DB")

		const { rows: lines } = await pool.query<{
			created_at: Date
			entry_type: string
			amount_tokens: number
			postpaid_tokens: number
			debited_from_balance: number
			appointment_title: string | null
			client_name: string | null
			waive_status: string | null
		}>(
			`SELECT ctl.created_at, ctl.entry_type, ctl.amount_tokens, ctl.postpaid_tokens,
			        coalesce((ctl.metadata->>'debitedFromBalance')::numeric, 0)::float AS debited_from_balance,
			        a.title AS appointment_title,
			        nullif(trim(concat_ws(' ', cp.first_name, cp.last_name)), '') AS client_name,
			        wr.status AS waive_status
			 FROM client_token_ledger ctl
			 LEFT JOIN appointments a ON a.id = ctl.appointment_id
			 LEFT JOIN client_profiles cp ON cp.user_id = a.client_user_id
			 LEFT JOIN LATERAL (
			   SELECT status FROM postpaid_waive_requests w
			   WHERE w.ledger_entry_id = ctl.id
			   ORDER BY w.created_at DESC LIMIT 1
			 ) wr ON true
			 WHERE ctl.postpaid_statement_id = $1
			 ORDER BY ctl.created_at ASC`,
			[STATEMENT_ID]
		)

		const { brandById } = await import(
			resolve(root, "apps/backend/dist/common/brand/brand.js")
		)
		const { buildPostpaidInvoicePdf } = await import(
			resolve(root, "apps/backend/dist/modules/v1/postpaid/lib/postpaid-invoice.js")
		)

		// PayMongo / Billing BI-2026-0143 (GCash) — Dec 10, 2026 05:54 Asia/Manila
		const paidAtIso = "2026-12-09T21:54:00.000Z"
		const amountPhp = Math.max(0, Math.floor(Number(stmt.amount_php) || 0))
		const amountPaidPhp = amountPhp
		const invoice = {
			brand: brandById("qlegal"),
			invoiceNumber:
				stmt.billeroo_invoice_reference?.trim() || "BI-2026-0143",
			periodLabel: "October 2026",
			periodMonth: "2026-10",
			status: "paid" as const,
			issuedAt: stmt.issued_at?.toISOString() ?? null,
			dueAt: stmt.due_at?.toISOString() ?? null,
			paidAt: paidAtIso,
			usageTokens: stmt.usage_tokens,
			subtotalPhp: stmt.subtotal_php,
			vatPhp: stmt.vat_php,
			amountPhp,
			amountPaidPhp,
			amountRemainingPhp: 0,
			billToName: sanitizeWinAnsi(stmt.enp_name?.trim()) || EMAIL,
			billToEmail: stmt.enp_email,
			billToFirm: null,
			lines: lines.map(row => {
				const postpaidTokens = Number(row.postpaid_tokens) || 0
				const covered = Math.max(0, Number(row.debited_from_balance) || 0)
				const totalTokens = Math.abs(Number(row.amount_tokens) || 0)
				return {
					createdAt: row.created_at.toISOString(),
					chargeLabel: chargeLabel(row.entry_type),
					appointmentTitle: sanitizeWinAnsi(row.appointment_title),
					clientName: sanitizeWinAnsi(row.client_name),
					totalTokens,
					coveredByBalanceTokens: covered,
					postpaidTokens,
					postpaidPhp: Math.floor(postpaidTokens) * TOKEN_PHP,
					waived: row.waive_status === "approved",
				}
			}),
		}

		const pdf = await buildPostpaidInvoicePdf(invoice)
		const bytes = Buffer.from(pdf.pdfBase64, "base64")
		writeFileSync(OUT, bytes)
		console.log(
			JSON.stringify(
				{
					event: "exported",
					path: OUT,
					bytes: bytes.length,
					apiFilename: pdf.filename,
					email: EMAIL,
					statementId: STATEMENT_ID,
					usageTokens: stmt.usage_tokens,
					amountPhp,
					status: stmt.status,
					lineCount: lines.length,
					magic: bytes.subarray(0, 4).toString("ascii"),
				},
				null,
				2
			)
		)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
