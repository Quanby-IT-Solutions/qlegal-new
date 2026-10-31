/**
 * One-off: backfill platform display names from HyperVerge OCR for already-verified KYC users.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-kyc-platform-names.mts
 *
 * Dry run:
 *   DRY_RUN=1 node --import tsx scripts/backfill-kyc-platform-names.mts
 */
import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

import {
	isHypervergeTransactionNotFound,
	type HyperVergeLogsApiResponse,
} from "../src/services/hyperverge/hyperverge-kyc-logs.service"
import {
	extractLegalNameFromLogs,
	type LegalNameFromOcr,
} from "../src/services/hyperverge/hyperverge-kyc-ocr"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

type Candidate = {
	userId: string
	email: string
	currentName: string
	role: "enp" | "client"
	hvTransactionId: string
}

function namesMatch(a: string, b: string): boolean {
	return a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase()
}

async function fetchKycLogs(transactionId: string): Promise<HyperVergeLogsApiResponse> {
	const appId = process.env.HYPERVERGE_APP_ID?.trim()
	const appKey = process.env.HYPERVERGE_APP_KEY?.trim()
	if (!appId || !appKey) throw new Error("HYPERVERGE_APP_ID / HYPERVERGE_APP_KEY not configured")

	const configured = (
		process.env.HYPERVERGE_API_URL?.trim() || "https://sgp.idv.hyperverge.co"
	).replace(/\/$/, "")
	const idvBase = configured.includes("idv.hyperverge")
		? configured === "https://staging.ind.idv.hyperverge.co"
			? "https://ind.idv.hyperverge.co"
			: configured
		: "https://sgp.idv.hyperverge.co"
	const idvFallback = idvBase.includes("ind.idv")
		? "https://ind-state.idv.hyperverge.co"
		: "https://sgp-state.idv.hyperverge.co"
	const post = (url: string, body: unknown) =>
		fetch(url, {
			method: "POST",
			headers: { "Content-Type": "application/json", appId, appKey },
			body: JSON.stringify(body),
		})

	const read = async (primary: string, fallback: string, body: unknown) => {
		let response: Response
		try {
			response = await post(primary, body)
		} catch {
			response = await post(fallback, body)
		}
		const text = await response.text()
		return { ok: response.ok, status: response.status, text }
	}

	const linkKyc = await read(
		`${idvBase}/v1/link-kyc/results`,
		`${idvFallback}/v1/link-kyc/results`,
		{
			transactionId,
			sendUserDetails: "yes",
			generateNewLinks: "yes",
			bucketPathFlag: "yes",
			sendFlag: "no",
			includePreviousAttempts: "yes",
		}
	)
	if (!isHypervergeTransactionNotFound(linkKyc.status, linkKyc.text)) {
		if (!linkKyc.ok) {
			throw new Error(
				`HyperVerge Logs API error: ${linkKyc.status} - ${linkKyc.text.slice(0, 300)}`
			)
		}
		return JSON.parse(linkKyc.text) as HyperVergeLogsApiResponse
	}

	const output = await read(`${idvBase}/v1/output`, `${idvFallback}/v1/output`, {
		transactionId,
		sendDebugInfo: "yes",
	})
	if (!output.ok) {
		throw new Error(`HyperVerge Logs API error: ${output.status} - ${output.text.slice(0, 300)}`)
	}
	return JSON.parse(output.text) as HyperVergeLogsApiResponse
}

async function applyName(
	pool: Pool,
	userId: string,
	legal: LegalNameFromOcr,
	hvTransactionId: string,
	previousName: string
): Promise<"saved" | "unchanged"> {
	if (namesMatch(previousName, legal.displayName)) return "unchanged"

	const client = await pool.connect()
	try {
		await client.query("BEGIN")
		const now = new Date()
		await client.query(`UPDATE users SET name = $2, updated_at = $3 WHERE id = $1`, [
			userId,
			legal.displayName,
			now,
		])
		const enp = await client.query(`SELECT sub_org_id FROM enp_profiles WHERE user_id = $1`, [
			userId,
		])
		const clientProf = await client.query(
			`SELECT sub_org_id FROM client_profiles WHERE user_id = $1`,
			[userId]
		)
		if (enp.rows[0]) {
			await client.query(
				`UPDATE enp_profiles SET first_name = $2, middle_name = $3, last_name = $4, updated_at = $5 WHERE user_id = $1`,
				[userId, legal.firstName, legal.middleName, legal.lastName, now]
			)
		}
		if (clientProf.rows[0]) {
			await client.query(
				`UPDATE client_profiles SET first_name = $2, middle_name = $3, last_name = $4, updated_at = $5 WHERE user_id = $1`,
				[userId, legal.firstName, legal.middleName, legal.lastName, now]
			)
		}
		await client.query(
			`INSERT INTO audit_events (id, actor_user_id, sub_org_id, event_type, target_table, target_id, payload, occurred_at)
			 VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
			[
				randomUUID(),
				userId,
				enp.rows[0]?.sub_org_id ?? clientProf.rows[0]?.sub_org_id ?? null,
				"identity_name_synced_from_kyc",
				"users",
				userId,
				JSON.stringify({
					previousName,
					newName: legal.displayName,
					transactionId: hvTransactionId,
					source: "backfill-kyc-platform-names",
				}),
				now,
			]
		)
		await client.query("COMMIT")
		return "saved"
	} catch (e) {
		await client.query("ROLLBACK")
		throw e
	} finally {
		client.release()
	}
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL is not set")

	const pool = new Pool({ connectionString: databaseUrl })
	try {
		const { rows } = await pool.query<Candidate>(`
			WITH candidates AS (
				SELECT
					u.id AS "userId",
					u.email,
					u.name AS "currentName",
					'enp'::text AS role,
					COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) AS "hvTransactionId"
				FROM enp_profiles ep
				JOIN users u ON u.id = ep.user_id
				LEFT JOIN hyperverge_transactions hv
					ON hv.id = ep.latest_hyperverge_txn_id AND hv.status = 'success'
				LEFT JOIN LATERAL (
					SELECT h2.hv_transaction_id
					FROM hyperverge_transactions h2
					WHERE h2.user_id = ep.user_id
						AND h2.status = 'success'
						AND h2.hv_transaction_id IS NOT NULL
					ORDER BY h2.updated_at DESC NULLS LAST, h2.created_at DESC
					LIMIT 1
				) latest ON true
				WHERE ep.identity_status = 'verified'
					AND u.deleted_at IS NULL
					AND COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) IS NOT NULL

				UNION ALL

				SELECT
					u.id AS "userId",
					u.email,
					u.name AS "currentName",
					'client'::text AS role,
					COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) AS "hvTransactionId"
				FROM client_profiles cp
				JOIN users u ON u.id = cp.user_id
				LEFT JOIN hyperverge_transactions hv
					ON hv.id = cp.latest_hyperverge_txn_id AND hv.status = 'success'
				LEFT JOIN LATERAL (
					SELECT h2.hv_transaction_id
					FROM hyperverge_transactions h2
					WHERE h2.user_id = cp.user_id
						AND h2.status = 'success'
						AND h2.hv_transaction_id IS NOT NULL
					ORDER BY h2.updated_at DESC NULLS LAST, h2.created_at DESC
					LIMIT 1
				) latest ON true
				WHERE cp.identity_status = 'verified'
					AND u.deleted_at IS NULL
					AND COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) IS NOT NULL
			)
			SELECT DISTINCT ON ("userId") *
			FROM candidates
			ORDER BY "userId", role
		`)

		console.log(
			`Found ${rows.length} verified user(s) with HyperVerge transaction ids${dryRun ? " (DRY RUN)" : ""}`
		)

		let saved = 0
		let unchanged = 0
		let failed = 0

		for (const row of rows) {
			const label = `${row.email} (${row.role}) txn=${row.hvTransactionId}`
			try {
				const logs = await fetchKycLogs(row.hvTransactionId)
				const legal = extractLegalNameFromLogs(logs)
				if (!legal) {
					console.log(`SKIP  ${label} — no OCR name (current="${row.currentName}")`)
					failed += 1
					continue
				}
				if (namesMatch(row.currentName, legal.displayName)) {
					console.log(`OK    ${label} — already "${legal.displayName}"`)
					unchanged += 1
					continue
				}
				if (dryRun) {
					console.log(`WOULD ${label} — "${row.currentName}" → "${legal.displayName}"`)
					saved += 1
					continue
				}
				const result = await applyName(
					pool,
					row.userId,
					legal,
					row.hvTransactionId,
					row.currentName
				)
				if (result === "saved") {
					console.log(`SAVED ${label} — "${row.currentName}" → "${legal.displayName}"`)
					saved += 1
				} else {
					console.log(`OK    ${label} — already "${legal.displayName}"`)
					unchanged += 1
				}
			} catch (e) {
				console.log(`FAIL  ${label} — ${e instanceof Error ? e.message : String(e)}`)
				failed += 1
			}
		}

		console.log(`Done. updated=${saved} unchanged=${unchanged} skippedOrFailed=${failed}`)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
