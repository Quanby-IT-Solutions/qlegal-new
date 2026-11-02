/**
 * Ops: mark HyperVerge KYC transaction(s) as permanently skipped by reconcile
 * so we stop calling Logs for IDs HyperVerge never created.
 *
 * Usage:
 *   node scripts/mark-hyperverge-txn-not-found.mjs <hvTransactionId> [envFile]
 *   node scripts/mark-hyperverge-txn-not-found.mjs --siblings [envFile]
 *   DATABASE_URL="<env>" node scripts/mark-hyperverge-txn-not-found.mjs <hvTransactionId>
 *
 * --siblings also marks every row whose lastReconcileError matches "transaction id not found"
 * or whose hv_transaction_id looks like SQL_KYC_BYPASS_*.
 *
 * envFile defaults to packages/db/.env then apps/backend/.env.
 */
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import pg from "pg"

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, "../..")

const arg1 = process.argv[2]?.trim()
const arg2 = process.argv[3]?.trim()
const siblingsMode = arg1 === "--siblings"
const hvTransactionId = siblingsMode ? null : arg1
const envFileArg = siblingsMode ? arg2 : arg2

if (!siblingsMode && !hvTransactionId) {
	console.error(
		"Usage: node scripts/mark-hyperverge-txn-not-found.mjs <hvTransactionId> [path/to/.env]\n" +
			"       node scripts/mark-hyperverge-txn-not-found.mjs --siblings [path/to/.env]"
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

const MARK_SQL = `
	UPDATE hyperverge_transactions
	 SET raw_response_json =
	       coalesce(raw_response_json, '{}'::jsonb)
	       || jsonb_build_object(
	            'lastReconcileSkip', 'transaction_not_found',
	            'lastReconcileSkipAt', to_jsonb(now()::text),
	            'lastReconcileError', 'ops_backfill_hyperverge_alert',
	            'kycArtifactsUnavailable', 'transaction_not_found',
	            'kycArtifactsUnavailableAt', to_jsonb(now()::text)
	          ),
	     updated_at = NOW()
`

async function markById(id) {
	const before = await client.query(
		`SELECT id, status, raw_response_json->>'lastReconcileSkip' AS skip
		 FROM hyperverge_transactions
		 WHERE hv_transaction_id = $1`,
		[id]
	)
	if (before.rowCount === 0) {
		console.log(`No row for hv_transaction_id=${id}`)
		return 0
	}
	for (const row of before.rows) {
		console.log(`before id=${row.id} status=${row.status} skip=${row.skip ?? "null"}`)
	}

	const updated = await client.query(
		`${MARK_SQL}
		 WHERE hv_transaction_id = $1
		 RETURNING id, status, raw_response_json->>'lastReconcileSkip' AS skip`,
		[id]
	)
	for (const row of updated.rows) {
		console.log(`after id=${row.id} status=${row.status} skip=${row.skip}`)
	}
	console.log(`updated ${updated.rowCount} row(s) for ${id}`)
	return updated.rowCount ?? 0
}

async function markSiblings() {
	const listed = await client.query(
		`SELECT hv_transaction_id AS id,
		        status,
		        raw_response_json->>'lastReconcileSkip' AS skip,
		        left(coalesce(raw_response_json->>'lastReconcileError', ''), 120) AS err
		 FROM hyperverge_transactions
		 WHERE deleted_at IS NULL
		   AND hv_transaction_id IS NOT NULL
		   AND coalesce(raw_response_json->>'lastReconcileSkip', '') <> 'transaction_not_found'
		   AND (
		         hv_transaction_id LIKE 'SQL_KYC_BYPASS_%'
		         OR (
		           coalesce(raw_response_json->>'lastReconcileSkip', '') = 'error'
		           AND coalesce(raw_response_json->>'lastReconcileError', '')
		               ~* 'transaction[[:space:]]*id[[:space:]]*not[[:space:]]*found'
		         )
		       )
		 ORDER BY updated_at ASC
		 LIMIT 500`
	)
	console.log(`sibling candidates: ${listed.rowCount}`)
	for (const row of listed.rows) {
		console.log(`  ${row.id} status=${row.status} skip=${row.skip ?? "null"} err=${row.err ?? ""}`)
	}

	const updated = await client.query(
		`${MARK_SQL}
		 WHERE deleted_at IS NULL
		   AND hv_transaction_id IS NOT NULL
		   AND coalesce(raw_response_json->>'lastReconcileSkip', '') <> 'transaction_not_found'
		   AND (
		         hv_transaction_id LIKE 'SQL_KYC_BYPASS_%'
		         OR (
		           coalesce(raw_response_json->>'lastReconcileSkip', '') = 'error'
		           AND coalesce(raw_response_json->>'lastReconcileError', '')
		               ~* 'transaction[[:space:]]*id[[:space:]]*not[[:space:]]*found'
		         )
		       )
		 RETURNING hv_transaction_id AS id, status, raw_response_json->>'lastReconcileSkip' AS skip`
	)
	for (const row of updated.rows) {
		console.log(`after id=${row.id} status=${row.status} skip=${row.skip}`)
	}
	console.log(`updated ${updated.rowCount} sibling row(s)`)
	return updated.rowCount ?? 0
}

async function main() {
	await client.connect()
	try {
		if (siblingsMode) {
			await markSiblings()
		} else {
			await markById(hvTransactionId)
		}
	} finally {
		await client.end()
	}
}

main().catch(err => {
	console.error(err.message || err)
	process.exit(1)
})
