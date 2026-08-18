/**
 * Backfill KYC ID images and OCR for successful HyperVerge transactions missing artifacts.
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 node --import tsx scripts/backfill-kyc-artifacts.mts
 *   node --import tsx scripts/backfill-kyc-artifacts.mts
 */
import { config } from "dotenv"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env"), override: true })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const batchSize = Number(process.env.BATCH_SIZE ?? "25")

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) {
		throw new Error("DATABASE_URL is required")
	}

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	const client = await pool.connect()
	try {
		const { rows } = await client.query<{
			id: string
			user_id: string
			hv_transaction_id: string
		}>(
			`
			SELECT id, user_id, hv_transaction_id
			FROM hyperverge_transactions
			WHERE deleted_at IS NULL
			  AND status = 'success'
			  AND hv_transaction_id IS NOT NULL
			  AND (id_image_file_id IS NULL OR ocr_json IS NULL)
			  AND COALESCE(raw_response_json->>'workflowKind', '') <> 'liveness'
			ORDER BY updated_at ASC
			LIMIT $1
			`,
			[batchSize]
		)

		console.log(JSON.stringify({ dryRun, batchSize, candidateCount: rows.length }))

		if (dryRun || rows.length === 0) {
			for (const row of rows) {
				console.log(
					`would_sync txn=${row.id} user=${row.user_id} hv=${row.hv_transaction_id}`
				)
			}
			return
		}

		const { NestFactory } = await import("@nestjs/core")
		const { AppModule } = await import("../src/app.module")
		const { HypervergeKycReconcileService } = await import(
			"../src/modules/v1/onboarding/hyperverge-kyc-reconcile.service"
		)

		const app = await NestFactory.createApplicationContext(AppModule, {
			logger: ["error", "warn", "log"],
		})

		try {
			const reconcile = app.get(HypervergeKycReconcileService)
			const result = await reconcile.reconcileMissingKycArtifacts()
			console.log(JSON.stringify({ event: "backfill_kyc_artifacts_complete", ...result }))
		} finally {
			await app.close()
		}
	} finally {
		client.release()
		await pool.end()
	}
}

main().catch(error => {
	console.error(error)
	process.exit(1)
})
