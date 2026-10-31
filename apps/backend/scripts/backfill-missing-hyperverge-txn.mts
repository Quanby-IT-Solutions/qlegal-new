/**
 * One-off: attach a HyperVerge transaction that exists in HV but not in QLegal,
 * then persist government_id_valid_until from OCR.
 *
 * Usage (from apps/backend):
 *   DRY_RUN=1 node --import tsx scripts/backfill-missing-hyperverge-txn.mts
 *   node --import tsx scripts/backfill-missing-hyperverge-txn.mts
 */
import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env"), override: true })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
const txnId = process.env.HV_TXN_ID?.trim() || "29e08e6c-ab2b-4372-a9f8-a642f953f087"

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function maskName(value: string | null | undefined): string | null {
	if (!value) return null
	return value
		.split(/\s+/)
		.map(part => (part ? `${part[0]}***` : ""))
		.join(" ")
}

function maskEmail(email: string): string {
	const at = email.indexOf("@")
	if (at <= 0) return "***"
	return `${email[0]}***${email.slice(at)}`
}

function stringValue(value: unknown): string | null {
	if (typeof value === "string" && value.trim()) return value.trim()
	if (isRecord(value) && typeof value.value === "string" && value.value.trim())
		return value.value.trim()
	return null
}

function normalizeExpiryToYmd(raw: string): string | null {
	const trimmed = raw.trim()
	if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10)
	const match = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed)
	if (!match) return null
	const a = Number(match[1])
	const b = Number(match[2])
	const year = Number(match[3])
	let month: number
	let day: number
	if (a > 12) {
		day = a
		month = b
	} else if (b > 12) {
		month = a
		day = b
	} else {
		day = a
		month = b
	}
	if (month < 1 || month > 12 || day < 1 || day > 31) return null
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function walkFind(
	node: unknown,
	pick: (key: string, value: unknown) => string | null,
	limit = 4000
): string | null {
	const stack: unknown[] = [node]
	let visited = 0
	while (stack.length > 0 && visited < limit) {
		const current = stack.pop()
		visited += 1
		if (Array.isArray(current)) {
			stack.push(...current)
			continue
		}
		if (!isRecord(current)) continue
		for (const [key, value] of Object.entries(current)) {
			if (key.toLowerCase().startsWith("invalid")) continue
			const found = pick(key, value)
			if (found) return found
			stack.push(value)
		}
	}
	return null
}

function extractExpiry(logs: unknown): string | null {
	return walkFind(logs, (key, value) => {
		const normalized = key.toLowerCase().replace(/[_\s-]/g, "")
		const looksExpiry =
			normalized === "doe" ||
			normalized === "expdate" ||
			normalized.includes("expir") ||
			normalized.includes("validuntil") ||
			normalized.includes("validupto")
		if (!looksExpiry) return null
		const raw = stringValue(value)
		return raw ? normalizeExpiryToYmd(raw) : null
	})
}

function extractName(logs: unknown): {
	firstName: string
	middleName: string
	lastName: string
	displayName: string
} | null {
	const result = isRecord(logs) && isRecord(logs.result) ? logs.result : {}
	const userDetails = isRecord(result.userDetails) ? result.userDetails : {}
	const first = stringValue(userDetails.firstName)
	const middle = stringValue(userDetails.middleName) ?? ""
	const last = stringValue(userDetails.lastName)
	const full = stringValue(userDetails.fullName)
	if (first && last) {
		return {
			firstName: first,
			middleName: middle,
			lastName: last,
			displayName: [first, middle, last].filter(Boolean).join(" "),
		}
	}
	if (!full) return null
	const parts = full.split(/\s+/).filter(Boolean)
	if (parts.length < 2) return null
	return {
		firstName: parts[0]!,
		middleName: parts.slice(1, -1).join(" "),
		lastName: parts[parts.length - 1]!,
		displayName: full,
	}
}

function extractApplicationStatus(logs: unknown): string | null {
	if (!isRecord(logs)) return null
	const result = isRecord(logs.result) ? logs.result : {}
	for (const candidate of [
		logs.applicationStatus,
		result.applicationStatus,
		result.status,
		logs.status,
	]) {
		if (typeof candidate !== "string") continue
		const trimmed = candidate.trim()
		if (!trimmed) continue
		if (["success", "failure", "ok"].includes(trimmed.toLowerCase())) continue
		return trimmed
	}
	return null
}

async function fetchKycLogs(transactionId: string): Promise<unknown> {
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

	const res = await fetch(`${idvBase}/v1/link-kyc/results`, {
		method: "POST",
		headers: { "Content-Type": "application/json", appId, appKey },
		body: JSON.stringify({
			transactionId,
			sendUserDetails: "yes",
			includePreviousAttempts: "yes",
		}),
	})
	const json: unknown = await res.json()
	if (!res.ok) throw new Error(`HyperVerge Logs API error: ${res.status}`)
	return json
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL missing")
	const url = new URL(databaseUrl)
	console.log(`db host=${url.hostname} db=${url.pathname.replace(/^\//, "")} dryRun=${dryRun}`)
	if (!/supabase|amazonaws|pooler/i.test(url.hostname)) {
		throw new Error(`Refusing unexpected DATABASE_URL host ${url.hostname}`)
	}

	const logs = await fetchKycLogs(txnId)
	const name = extractName(logs)
	const expiryYmd = extractExpiry(logs)
	const applicationStatus = extractApplicationStatus(logs)
	const result = isRecord(logs) && isRecord(logs.result) ? logs.result : {}
	const userDetails = isRecord(result.userDetails) ? result.userDetails : {}

	console.log({
		txnId,
		hvStatus: isRecord(logs) ? logs.status : null,
		applicationStatus,
		expiryYmd,
		nameMasked: name
			? {
					first: maskName(name.firstName),
					middle: maskName(name.middleName),
					last: maskName(name.lastName),
					display: maskName(name.displayName),
				}
			: null,
		userDetailsKeys: Object.keys(userDetails),
	})

	if (!name?.firstName || !name.lastName || !expiryYmd) {
		throw new Error("ABORT: missing OCR name or expiry")
	}

	const pool = new Pool({ connectionString: databaseUrl })
	const client = await pool.connect()
	try {
		const existing = await client.query<{ id: string; status: string; user_id: string }>(
			`SELECT id, status, user_id FROM hyperverge_transactions WHERE id = $1 OR hv_transaction_id = $1`,
			[txnId]
		)
		console.log({ existingTxnCount: existing.rows.length })

		const matches = await client.query<{
			id: string
			email: string
			role: "enp" | "client"
			identity_status: string | null
			gov_id: string | null
			latest_txn_id: string | null
			txn_count: string
			sub_org_id: string | null
			last_len: number
			last_initial: string
			first_len: number
		}>(
			`
			SELECT
				u.id,
				u.email,
				CASE WHEN ep.user_id IS NOT NULL THEN 'enp' ELSE 'client' END AS role,
				COALESCE(ep.identity_status, cp.identity_status) AS identity_status,
				to_char(
					COALESCE(ep.government_id_valid_until, cp.government_id_valid_until) AT TIME ZONE 'UTC',
					'YYYY-MM-DD'
				) AS gov_id,
				COALESCE(ep.latest_hyperverge_txn_id, cp.latest_hyperverge_txn_id) AS latest_txn_id,
				(SELECT count(*)::text FROM hyperverge_transactions ht WHERE ht.user_id = u.id) AS txn_count,
				COALESCE(ep.sub_org_id, cp.sub_org_id) AS sub_org_id,
				length(trim(COALESCE(ep.last_name, cp.last_name, ''))) AS last_len,
				left(trim(COALESCE(ep.last_name, cp.last_name, '')), 1) AS last_initial,
				length(trim(COALESCE(ep.first_name, cp.first_name, ''))) AS first_len
			FROM users u
			LEFT JOIN client_profiles cp ON cp.user_id = u.id
			LEFT JOIN enp_profiles ep ON ep.user_id = u.id
			WHERE u.deleted_at IS NULL
				AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
				AND (
					(
						lower(trim(COALESCE(ep.last_name, cp.last_name, ''))) = lower($2)
						AND (
							lower(trim(COALESCE(ep.first_name, cp.first_name, ''))) = lower($1)
							OR lower(trim(COALESCE(ep.first_name, cp.first_name, '') || ' ' || COALESCE(ep.middle_name, cp.middle_name, ''))) = lower($1)
							OR lower(trim(COALESCE(ep.first_name, cp.first_name, ''))) = lower($4)
						)
					)
					OR lower(trim(u.name)) = lower($3)
					OR lower(trim(COALESCE(ep.first_name, cp.first_name, ''))) = lower($1)
				)
			ORDER BY
				(COALESCE(ep.identity_status, cp.identity_status) = 'verified') DESC,
				(COALESCE(ep.government_id_valid_until, cp.government_id_valid_until) IS NULL) DESC
			`,
			[
				name.firstName,
				name.lastName,
				name.displayName,
				name.firstName.split(/\s+/)[0] ?? name.firstName,
			]
		)

		const summarized = matches.rows.map(row => ({
			idPrefix: `${row.id.slice(0, 8)}…`,
			email: maskEmail(row.email),
			role: row.role,
			identityStatus: row.identity_status,
			govId: row.gov_id,
			txnCount: row.txn_count,
			hasLatestTxn: Boolean(row.latest_txn_id),
			firstLen: row.first_len,
			lastLen: row.last_len,
			lastInitial: row.last_initial,
		}))
		const lastName = name.lastName
		const firstName = name.firstName
		const firstToken = firstName.split(/\s+/)[0] ?? firstName
		const diagnostics = await client.query(
			`
			SELECT
				'surname' AS kind,
				count(*)::int AS n,
				count(*) FILTER (WHERE COALESCE(ep.identity_status, cp.identity_status) = 'verified')::int AS verified,
				count(*) FILTER (
					WHERE COALESCE(ep.identity_status, cp.identity_status) = 'verified'
					AND COALESCE(ep.government_id_valid_until, cp.government_id_valid_until) IS NULL
				)::int AS verified_no_expiry
			FROM users u
			LEFT JOIN client_profiles cp ON cp.user_id = u.id
			LEFT JOIN enp_profiles ep ON ep.user_id = u.id
			WHERE u.deleted_at IS NULL
				AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
				AND lower(trim(COALESCE(ep.last_name, cp.last_name, ''))) = lower($1)
			UNION ALL
			SELECT
				'surname_and_first_token',
				count(*)::int,
				count(*) FILTER (WHERE COALESCE(ep.identity_status, cp.identity_status) = 'verified')::int,
				count(*) FILTER (
					WHERE COALESCE(ep.identity_status, cp.identity_status) = 'verified'
					AND COALESCE(ep.government_id_valid_until, cp.government_id_valid_until) IS NULL
				)::int
			FROM users u
			LEFT JOIN client_profiles cp ON cp.user_id = u.id
			LEFT JOIN enp_profiles ep ON ep.user_id = u.id
			WHERE u.deleted_at IS NULL
				AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
				AND lower(trim(COALESCE(ep.last_name, cp.last_name, ''))) = lower($1)
				AND lower(trim(COALESCE(ep.first_name, cp.first_name, ''))) LIKE lower($2) || '%'
			UNION ALL
			SELECT
				'verified_no_expiry_total',
				(
					(SELECT count(*) FROM client_profiles WHERE identity_status = 'verified' AND government_id_valid_until IS NULL)
					+ (SELECT count(*) FROM enp_profiles WHERE identity_status = 'verified' AND government_id_valid_until IS NULL)
				)::int,
				NULL, NULL
			`,
			[lastName, firstToken]
		)
		const surnameHits = await client.query<{
			email: string
			role: string
			identity_status: string | null
			first_len: number
			first_initial: string
			middle_len: number
			gov_id: string | null
			txn_count: string
			latest_txn_status: string | null
			identity_verified_at: string | null
		}>(
			`
			SELECT
				u.email,
				CASE WHEN ep.user_id IS NOT NULL THEN 'enp' ELSE 'client' END AS role,
				COALESCE(ep.identity_status, cp.identity_status) AS identity_status,
				length(trim(COALESCE(ep.first_name, cp.first_name, ''))) AS first_len,
				left(trim(COALESCE(ep.first_name, cp.first_name, '')), 1) AS first_initial,
				length(trim(COALESCE(ep.middle_name, cp.middle_name, ''))) AS middle_len,
				to_char(
					COALESCE(ep.government_id_valid_until, cp.government_id_valid_until) AT TIME ZONE 'UTC',
					'YYYY-MM-DD'
				) AS gov_id,
				(SELECT count(*)::text FROM hyperverge_transactions ht WHERE ht.user_id = u.id) AS txn_count,
				(SELECT ht.status FROM hyperverge_transactions ht WHERE ht.user_id = u.id ORDER BY ht.created_at DESC LIMIT 1) AS latest_txn_status,
				to_char(COALESCE(ep.identity_verified_at, cp.identity_verified_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS identity_verified_at
			FROM users u
			LEFT JOIN client_profiles cp ON cp.user_id = u.id
			LEFT JOIN enp_profiles ep ON ep.user_id = u.id
			WHERE u.deleted_at IS NULL
				AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
				AND lower(trim(COALESCE(ep.last_name, cp.last_name, ''))) = lower($1)
			`,
			[lastName]
		)
		console.log({
			surnameHits: surnameHits.rows.map(row => ({
				email: maskEmail(row.email),
				role: row.role,
				identityStatus: row.identity_status,
				firstLen: row.first_len,
				firstInitial: row.first_initial,
				middleLen: row.middle_len,
				govId: row.gov_id,
				txnCount: row.txn_count,
				latestTxnStatus: row.latest_txn_status,
				identityVerifiedAt: row.identity_verified_at,
			})),
		})

		const firstHits = await client.query<{ n: string }>(
			`
			SELECT count(*)::text AS n
			FROM users u
			LEFT JOIN client_profiles cp ON cp.user_id = u.id
			LEFT JOIN enp_profiles ep ON ep.user_id = u.id
			WHERE u.deleted_at IS NULL
				AND (ep.user_id IS NOT NULL OR cp.user_id IS NOT NULL)
				AND lower(trim(COALESCE(ep.first_name, cp.first_name, ''))) = lower($1)
			`,
			[firstName]
		)
		console.log({ exactFirstNameCount: firstHits.rows[0]?.n })

		const preferred = matches.rows.filter(
			row => row.identity_status === "verified" && row.gov_id == null
		)
		const uniqueFirst = matches.rows.length === 1 ? matches.rows[0] : null
		const chosen = preferred.length === 1 ? preferred[0] : uniqueFirst
		if (!chosen) {
			throw new Error(
				`ABORT: need exactly one match (preferred verified+null expiry=${preferred.length}, total=${matches.rows.length})`
			)
		}

		console.log({
			chosen: {
				idPrefix: `${chosen.id.slice(0, 8)}…`,
				email: maskEmail(chosen.email),
				role: chosen.role,
				identityStatus: chosen.identity_status,
				govId: chosen.gov_id,
			},
		})

		if (dryRun) {
			console.log("DRY_RUN: no writes")
			return
		}

		const now = new Date()
		const validUntil = new Date(`${expiryYmd}T12:00:00.000Z`)
		await client.query("BEGIN")
		try {
			let txnRowId = existing.rows[0]?.id
			if (!txnRowId) {
				const inserted = await client.query<{ id: string }>(
					`
					INSERT INTO hyperverge_transactions (
						id, user_id, hv_transaction_id, status,
						sdk_callback_at, webhook_received_at, raw_response_json,
						created_at, updated_at
					)
					VALUES ($1, $2, $3, 'success', $4, $4, $5::jsonb, $4, $4)
					RETURNING id
					`,
					[
						randomUUID(),
						chosen.id,
						txnId,
						now,
						JSON.stringify({
							workflowKind: "onboarding",
							backfill: true,
							applicationStatus,
						}),
					]
				)
				txnRowId = inserted.rows[0]!.id
			} else {
				await client.query(
					`
					UPDATE hyperverge_transactions
					SET user_id = $2,
						status = 'success',
						sdk_callback_at = COALESCE(sdk_callback_at, $3),
						webhook_received_at = COALESCE(webhook_received_at, $3),
						raw_response_json = COALESCE(raw_response_json, $4::jsonb),
						updated_at = $3
					WHERE id = $1
					`,
					[
						txnRowId,
						chosen.id,
						now,
						JSON.stringify({
							workflowKind: "onboarding",
							backfill: true,
							applicationStatus,
						}),
					]
				)
			}

			const profileTable = chosen.role === "enp" ? "enp_profiles" : "client_profiles"
			await client.query(
				`
				UPDATE ${profileTable}
				SET government_id_valid_until = $2,
					government_id_expiry_notice_dismissals = ARRAY[]::text[],
					government_id_expiry_notice_snooze_until = NULL,
					latest_hyperverge_txn_id = $3,
					identity_status = CASE WHEN identity_status = 'verified' THEN identity_status ELSE 'verified' END,
					identity_verified_at = COALESCE(identity_verified_at, $4),
					identity_last_expired_at = NULL,
					updated_at = $4
				WHERE user_id = $1
				`,
				[chosen.id, validUntil, txnRowId, now]
			)

			await client.query(
				`
				INSERT INTO audit_events (id, actor_user_id, sub_org_id, event_type, target_table, target_id, payload, occurred_at)
				VALUES ($1, NULL, $2, 'hyperverge_identity_backfill', 'hyperverge_transactions', $3, $4::jsonb, $5)
				`,
				[
					randomUUID(),
					chosen.sub_org_id,
					txnRowId,
					JSON.stringify({
						hvTransactionId: txnId,
						expiryYmd,
						role: chosen.role,
						source: "backfill-missing-hyperverge-txn",
					}),
					now,
				]
			)

			await client.query("COMMIT")
			console.log({
				ok: true,
				txnRowId,
				expiryYmd,
				role: chosen.role,
				email: maskEmail(chosen.email),
			})
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		}
	} finally {
		client.release()
		await pool.end()
	}
}

await main()
