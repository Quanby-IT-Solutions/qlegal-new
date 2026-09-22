/**
 * Ops: mark a HyperVerge KYC transaction as permanently skipped by reconcile
 * so we stop calling Logs for IDs HyperVerge never created.
 *
 * Usage:
 *   node scripts/mark-hyperverge-txn-not-found.mjs <hvTransactionId> [envFile]
 *
 * envFile defaults to packages/db/.env then apps/backend/.env.
 */
import { config } from "dotenv"
import { existsSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, "../..")

const hvTransactionId = process.argv[2]?.trim()
const envFileArg = process.argv[3]?.trim()

if (!hvTransactionId) {
	console.error(
		"Usage: node scripts/mark-hyperverge-txn-not-found.mjs <hvTransactionId> [path/to/.env]"
	)
	process.exit(1)
}

// Prefer an already-exported DATABASE_URL (ops override) over .env files.
if (!process.env.DATABASE_URL?.trim()) {
	const envCandidates = envFileArg
		? [resolve(envFileArg)]
		: [resolve(repoRoot, "packages/db/.env"), resolve(repoRoot, "apps/backend/.env")]

	let loaded = false
	for (const path of envCandidates) {
		if (!existsSync(path)) continue
		const result = config({ path, override: true })
		if (!result.error && process.env.DATABASE_URL) {
			console.log(`loaded env ${path}`)
			loaded = true
			break
		}
	}
	if (!loaded || !process.env.DATABASE_URL) {
		console.error("DATABASE_URL is not set")
		process.exit(1)
	}
} else {
	console.log("using DATABASE_URL from environment")
}

try {
	const u = new URL(process.env.DATABASE_URL)
	console.log(`DB ${u.hostname}${u.pathname}`)
} catch {
	console.log("DB connected")
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })

async function main() {
	await client.connect()
	try {
		const before = await client.query(
			`SELECT id, status, raw_response_json->>'lastReconcileSkip' AS skip
			 FROM hyperverge_transactions
			 WHERE hv_transaction_id = $1`,
			[hvTransactionId]
		)
		if (before.rowCount === 0) {
			console.log(`No row for hv_transaction_id=${hvTransactionId}`)
			return
		}
		for (const row of before.rows) {
			console.log(`before id=${row.id} status=${row.status} skip=${row.skip ?? "null"}`)
		}

		const updated = await client.query(
			`UPDATE hyperverge_transactions
			 SET raw_response_json =
			       coalesce(raw_response_json, '{}'::jsonb)
			       || jsonb_build_object(
			            'lastReconcileSkip', 'transaction_not_found',
			            'lastReconcileSkipAt', to_jsonb(now()::text),
			            'lastReconcileError', 'ops_backfill_hyperverge_alert'
			          ),
			     updated_at = NOW()
			 WHERE hv_transaction_id = $1
			 RETURNING id, status, raw_response_json->>'lastReconcileSkip' AS skip`,
			[hvTransactionId]
		)
		for (const row of updated.rows) {
			console.log(`after id=${row.id} status=${row.status} skip=${row.skip}`)
		}
		console.log(`updated ${updated.rowCount} row(s)`)
	} finally {
		await client.end()
	}
}

main().catch(err => {
	console.error(err.message || err)
	process.exit(1)
})
