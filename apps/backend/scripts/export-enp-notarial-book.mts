/**
 * Export one ENP monthly ENB PDF to disk.
 *
 * FORCE_ACT_IDS=uuid,uuid — always include these acts (sealed incomplete mid-session
 * entries are rendered as completed when document_url is a real sealed PDF).
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…' ENP_USER_ID='…' BOOK_YEAR_KEY='2026-11' OUT='/path/book.pdf' \
 *     FORCE_ACT_IDS='…' node --import tsx scripts/export-enp-notarial-book.mts
 */
import "reflect-metadata"

import { mkdirSync, writeFileSync, existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const enpUserId = process.env.ENP_USER_ID?.trim()
const bookYearKey = process.env.BOOK_YEAR_KEY?.trim() || "2026-11"
const outPath =
	process.env.OUT?.trim() ||
	resolve(__dirname, `../../../tmp/notarial-book-jamer-${bookYearKey}.pdf`)
const forceIds = (process.env.FORCE_ACT_IDS ?? "")
	.split(",")
	.map(s => s.trim())
	.filter(Boolean)

function isSealedUrl(url: string | null | undefined): boolean {
	const raw = url?.trim() ?? ""
	if (!raw) return false
	if (raw.includes("files.qlegal.invalid")) return false
	return true
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	if (!enpUserId) throw new Error("ENP_USER_ID is required")
	if (!existsSync(resolve(__dirname, "../dist/app.module.js"))) {
		throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
	}

	console.log(
		JSON.stringify({ event: "export_enb_boot", enpUserId, bookYearKey, outPath, forceIds })
	)

	const { NestFactory } = await import("@nestjs/core")
	const { AppModule } = await import("../dist/app.module.js")
	const { RegistryService } = await import("../dist/modules/v1/registry/registry.service.js")

	const app = await NestFactory.createApplicationContext(AppModule, {
		logger: ["error", "warn"],
	})

	try {
		const registry = app.get(RegistryService) as {
			findAllForEnp: (
				id: string,
				opts?: { runMaintenance?: boolean }
			) => Promise<Array<{ id: string; executedAt: string; actNumber?: string; completionStatus?: string }>>
			renderMonthlyBookPdf: (id: string, key: string, acts: unknown[]) => Promise<Buffer>
			bookYearKeyFromExecutedAt: (executedAt: string) => string | null
		}

		// Avoid maintenance re-sync that demotes sealed mid-session acts back to incomplete.
		const acts = await registry.findAllForEnp(enpUserId, { runMaintenance: false })
		let monthActs: unknown[] = acts.filter(
			a => registry.bookYearKeyFromExecutedAt(a.executedAt) === bookYearKey
		)

		if (forceIds.length > 0) {
			const pool = new Pool({
				connectionString: databaseUrl,
				max: 1,
				ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
			})
			const { rows } = await pool.query<{
				id: string
				enp_user_id: string
				act_number: string
				act_type: string
				title: string
				parties: unknown
				executed_at: Date
				document_url: string | null
				book_no: number | null
				page_no: number | null
				fee_php: string | null
				fee_remarks: string | null
				sc_status: string | null
				entry_number: string | null
				completion_status: string | null
				incomplete_reason: string | null
				incomplete_circumstances: string | null
				created_at: Date
				updated_at: Date
				storage_expires_at: Date | null
				void_reason: string | null
				session_mode: string | null
				appointment_purpose: string | null
			}>(
				`
				SELECT
					ra.id, ra.enp_user_id, ra.act_number, ra.act_type, ra.title, ra.parties,
					ra.executed_at, ra.document_url, ra.book_no, ra.page_no, ra.fee_php, ra.fee_remarks,
					ra.sc_status, ra.entry_number, ra.completion_status, ra.incomplete_reason,
					ra.incomplete_circumstances, ra.created_at, ra.updated_at, ra.storage_expires_at,
					ra.void_reason, a.session_mode, a.description AS appointment_purpose
				FROM registry_acts ra
				LEFT JOIN appointments a ON a.id = ra.appointment_id
				WHERE ra.id = ANY($1::text[])
				`,
				[forceIds]
			)
			await pool.end()

			const existing = new Set((monthActs as Array<{ id: string }>).map(a => a.id))
			for (const row of rows) {
				const sealed = isSealedUrl(row.document_url)
				const parties = Array.isArray(row.parties) ? row.parties : []
				const act = {
					id: row.id,
					enpId: row.enp_user_id,
					actNumber: row.act_number,
					entryNumber: row.entry_number,
					completionStatus: sealed ? "completed" : (row.completion_status ?? "incomplete"),
					incompleteReason: sealed ? null : row.incomplete_reason,
					incompleteCircumstances: sealed ? null : row.incomplete_circumstances,
					voidRequestReason: null,
					voidRequestedAt: null,
					voidRequestedByUserId: null,
					voidRequestAttachmentFileId: null,
					voidReason: row.void_reason,
					actType: row.act_type,
					title: row.title,
					parties: (
						parties as Array<{ name?: string; role?: string; address?: string | null }>
					).map(p => ({
						name: p.name ?? "",
						role: p.role ?? "principal",
						address: p.address ?? null,
					})),
					executedAt: new Date(row.executed_at).toISOString(),
					documentUrl: row.document_url,
					documentFileObjectId: null,
					doconchainProjectUuid: null,
					doconchainDocumentCode: null,
					documentPassword: null,
					scStatus: row.sc_status,
					scSubmittedAt: null,
					scSyncedAt: null,
					scRejectionReason: null,
					scExternalRef: null,
					scUploadStatus: null,
					scUploadError: null,
					scUploadedAt: null,
					scUploadedFileKeys: null,
					scEnvironment: null,
					bookNo: row.book_no,
					pageNo: row.page_no,
					feePhp: row.fee_php == null ? null : Number(row.fee_php),
					feeRemarks: row.fee_remarks,
					createdAt: new Date(row.created_at).toISOString(),
					updatedAt: new Date(row.updated_at).toISOString(),
					storageExpiresAt: row.storage_expires_at
						? new Date(row.storage_expires_at).toISOString()
						: null,
					storageValidationStatus: "valid",
					sessionMode: row.session_mode,
					appointmentPurpose: row.appointment_purpose,
					appointmentStatus: "ended",
					appointmentCancelReason: null,
					principalSignatures: [],
					witnessSignatures: [],
				}
				if (existing.has(row.id)) {
					monthActs = (monthActs as Array<{ id: string }>).map(a =>
						a.id === row.id ? act : a
					)
				} else {
					monthActs.push(act)
				}
			}
		}

		const pdfBytes = await registry.renderMonthlyBookPdf(enpUserId, bookYearKey, monthActs)
		mkdirSync(dirname(outPath), { recursive: true })
		writeFileSync(outPath, pdfBytes)

		console.log(
			JSON.stringify({
				event: "export_enb_done",
				enpUserId,
				bookYearKey,
				entryCount: monthActs.length,
				acts: (monthActs as Array<{ actNumber?: string; completionStatus?: string }>).map(
					a => ({ act: a.actNumber, status: a.completionStatus })
				),
				outPath,
				bytes: pdfBytes.length,
			})
		)
	} finally {
		await app.close().catch(() => undefined)
		process.exit(0)
	}
}

main().catch(error => {
	console.error(
		JSON.stringify({
			event: "export_enb_fatal",
			error: error instanceof Error ? error.message : String(error),
		})
	)
	process.exit(1)
})
