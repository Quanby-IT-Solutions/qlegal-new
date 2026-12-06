/**
 * Mark the 8 Billing-amount-matched Nov 2026 postpaid statements paid, then
 * export each invoice PDF.
 *
 * Usage (from apps/backend):
 *   # DATABASE_URL already points at notario-legit in apps/backend/.env
 *   DRY_RUN=1 node --import tsx scripts/mark-nov-billing-matched-paid.mts
 *   node --import tsx scripts/mark-nov-billing-matched-paid.mts
 */
import "reflect-metadata"

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const actorUserId = (process.env.ACTOR_USER_ID ?? "dev-user-super-admin").trim()
const outDir =
	process.env.PDF_OUT_DIR?.trim() ||
	resolve(process.env.HOME ?? ".", "Downloads", "notario-nov-2026-paid-invoices")
const note =
	"Billing matched — paid via Billing (PayMongo/outside); mark settled offline."

/** statementId → slug for PDF filename */
const TARGETS: Array<{
	email: string
	statementId: string
	userId: string
	expectedAmountPhp: number
	slug: string
}> = [
	{
		email: "atty@liciniolopez.com",
		statementId: "534c71aa-e5b2-49d0-b8f3-9f7e7d261b42",
		userId: "GutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx",
		expectedAmountPhp: 10304,
		slug: "talip",
	},
	{
		email: "attyseigpcortan@gmail.com",
		statementId: "9e9c878e-6505-49b2-a3c6-0b0fd2fa590a",
		userId: "0370bacd-4bef-41d9-8385-3afe841257ba",
		expectedAmountPhp: 168,
		slug: "cortan",
	},
	{
		email: "ruby@poquizmail.com",
		statementId: "e38f62f2-8f27-4225-b807-de86129352ef",
		userId: "zQrtWiVpB5ogxJC2lDYd3dmWc712RnH8",
		expectedAmountPhp: 168,
		slug: "gan-poquiz",
	},
	{
		email: "crislloyd02@gmail.com",
		statementId: "ec1d29cd-3b1f-4c29-b187-3ff215a19096",
		userId: "MYFRO9SVwc8ivYsl2hfgkBF5fEvbbMhL",
		expectedAmountPhp: 224,
		slug: "alferez",
	},
	{
		email: "mlbe.notarypublic@gmail.com",
		statementId: "a06218f4-ddda-438e-8089-14a2d1f8a166",
		userId: "tXnEhMQvn3nr4GYpSQXuyQdgALyrA94D",
		expectedAmountPhp: 336,
		slug: "espiritu",
	},
	{
		email: "apo.parrenas@gmail.com",
		statementId: "1e9d167a-cfc8-4173-8fff-36bd14bcc689",
		userId: "TTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE",
		expectedAmountPhp: 840,
		slug: "parrenas",
	},
	{
		email: "radcastillo@dmclawph.com",
		statementId: "a31a579b-a46d-4fb9-bff4-8a76bfc10c9d",
		userId: "V3LMOUj0JuPong9oT9CdquFxL4OnTN3T",
		expectedAmountPhp: 1400,
		slug: "castillo",
	},
	{
		email: "jamrwee@gmail.com",
		statementId: "f2b665dc-f6a7-45fc-af5c-4eecea4efa47",
		userId: "1yV0WtHewfYhKgoLzRDaFwQMixlwVmQ6",
		expectedAmountPhp: 1512,
		slug: "wee",
	},
]

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")

	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		console.log(
			JSON.stringify({
				event: "mark_nov_billing_matched_paid_start",
				dryRun,
				projectRef,
				actorUserId,
				count: TARGETS.length,
				outDir,
			})
		)

		const workspaces = new Map<string, string>()
		for (const t of TARGETS) {
			const { rows } = await pool.query<{
				id: string
				user_id: string
				status: string
				amount_php: number
				amount_paid_php: number
				workspace_sub_org_id: string
				billing_scope: string
			}>(
				`SELECT id, user_id, status, amount_php, amount_paid_php,
				        workspace_sub_org_id, billing_scope
				 FROM postpaid_statements WHERE id = $1 LIMIT 1`,
				[t.statementId]
			)
			const row = rows[0]
			if (!row) throw new Error(`Statement missing: ${t.statementId} (${t.email})`)
			if (row.user_id !== t.userId) {
				throw new Error(`User mismatch for ${t.email}: ${row.user_id} vs ${t.userId}`)
			}
			if (row.amount_php !== t.expectedAmountPhp) {
				throw new Error(
					`Amount mismatch for ${t.email}: db=${row.amount_php} expected=${t.expectedAmountPhp}`
				)
			}
			if (!["issued", "overdue", "pending_issue", "paid", "settled"].includes(row.status)) {
				throw new Error(`Unexpected status for ${t.email}: ${row.status}`)
			}
			workspaces.set(t.statementId, row.workspace_sub_org_id)
			console.log(
				JSON.stringify({
					event: "precheck",
					email: t.email,
					statementId: t.statementId,
					status: row.status,
					amountPhp: row.amount_php,
					amountPaidPhp: row.amount_paid_php,
					billingScope: row.billing_scope,
					workspaceSubOrgId: row.workspace_sub_org_id,
				})
			)
		}

		if (dryRun) {
			console.log(JSON.stringify({ event: "dry_run_ok" }))
			return
		}

		const useDist = existsSync(resolve(__dirname, "../dist/app.module.js"))
		if (!useDist) {
			throw new Error("Build the backend first (pnpm exec nest build) so dist/ is available")
		}

		const { NestFactory } = await import("@nestjs/core")
		const { AppModule } = await import("../dist/app.module.js")
		const { PostpaidService } = await import(
			"../dist/modules/v1/postpaid/postpaid.service.js"
		)
		const { buildPostpaidInvoicePdf } = await import(
			"../dist/modules/v1/postpaid/lib/postpaid-invoice.js"
		)

		const app = await NestFactory.createApplicationContext(AppModule, {
			logger: ["error", "warn", "log"],
		})
		try {
			const postpaid = app.get(PostpaidService) as {
				adminMarkStatementPaid: (
					statementId: string,
					actorUserId: string,
					note?: string,
					options?: { expectedStatus?: string; actorRole?: string | null }
				) => Promise<{ status: string; amountPaidPhp: number; amountPhp: number }>
				buildStatementInvoiceForWallet: (
					userId: string,
					workspaceSubOrgId: string,
					statementId: string
				) => Promise<unknown>
			}

			mkdirSync(outDir, { recursive: true })

			for (const t of TARGETS) {
				const { rows } = await pool.query<{ status: string }>(
					`SELECT status FROM postpaid_statements WHERE id = $1`,
					[t.statementId]
				)
				const status = rows[0]?.status
				if (status === "paid" || status === "settled") {
					console.log(
						JSON.stringify({
							event: "already_settled_skip_mark",
							email: t.email,
							status,
						})
					)
				} else {
					const view = await postpaid.adminMarkStatementPaid(
						t.statementId,
						actorUserId,
						note,
						{ expectedStatus: status, actorRole: "super_admin" }
					)
					console.log(
						JSON.stringify({
							event: "marked_paid",
							email: t.email,
							statementId: t.statementId,
							status: view.status,
							amountPaidPhp: view.amountPaidPhp,
							amountPhp: view.amountPhp,
						})
					)
				}

				const workspaceSubOrgId = workspaces.get(t.statementId)
				if (!workspaceSubOrgId) {
					throw new Error(`Missing workspace for ${t.email}`)
				}
				// Use statement workspace (personal or firm) — adminExportEnpStatementPdf
				// only resolves personal workspace and fails for firm bills (e.g. Cortan).
				const invoice = await postpaid.buildStatementInvoiceForWallet(
					t.userId,
					workspaceSubOrgId,
					t.statementId
				)
				const pdf = await buildPostpaidInvoicePdf(invoice as never)
				const filename = `qlegal-postpaid-invoice-2026-11-${t.slug}.pdf`
				const path = resolve(outDir, filename)
				writeFileSync(path, Buffer.from(pdf.pdfBase64, "base64"))
				console.log(
					JSON.stringify({
						event: "pdf_exported",
						email: t.email,
						path,
						bytes: Buffer.from(pdf.pdfBase64, "base64").length,
						apiFilename: pdf.filename,
					})
				)
			}
		} finally {
			await app.close()
		}

		const ids = TARGETS.map(t => t.statementId)
		const verify = await pool.query<{
			email: string
			status: string
			amount_php: number
			amount_paid_php: number
		}>(
			`SELECT u.email, ps.status, ps.amount_php, ps.amount_paid_php
			 FROM postpaid_statements ps
			 JOIN users u ON u.id = ps.user_id
			 WHERE ps.id = ANY($1::text[])
			 ORDER BY ps.amount_php DESC`,
			[ids]
		)
		console.log(JSON.stringify({ event: "verify", rows: verify.rows }))
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
