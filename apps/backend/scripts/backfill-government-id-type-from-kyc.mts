/**
 * One-off: backfill government_id_type + government_id_expiry_kind for verified KYC users.
 *
 * Prefers stored hyperverge_transactions.ocr_json / raw_response_json; falls back to HyperVerge logs API.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-government-id-type-from-kyc.mts
 *
 * Dry run:
 *   DRY_RUN=1 node --import tsx scripts/backfill-government-id-type-from-kyc.mts
 */
import { config } from "dotenv"
import { createRequire } from "node:module"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

// Nest backend sources compile as CJS; named ESM imports fail under tsx.
const require = createRequire(import.meta.url)
const {
	deriveGovernmentIdExpiryKind,
	formatGovernmentIdTypeLabel,
	readHypervergeTransactionDocumentType,
} = require("../src/services/hyperverge/government-id-type-label.ts") as typeof import("../src/services/hyperverge/government-id-type-label")
const {
	extractExpiryDateFromLogs,
	extractExpiryDateFromOcr,
	extractIdTypeFromLogs,
	extractIdTypeFromOcr,
} = require("../src/services/hyperverge/hyperverge-kyc-ocr.ts") as typeof import("../src/services/hyperverge/hyperverge-kyc-ocr")
const { isHypervergeTransactionNotFound } = require(
	"../src/services/hyperverge/hyperverge-kyc-logs.service.ts"
) as typeof import("../src/services/hyperverge/hyperverge-kyc-logs.service")

type GovernmentIdExpiryKind = "dated" | "none" | "unknown"
type HyperVergeLogsApiResponse = import("../src/services/hyperverge/hyperverge-kyc-logs.service").HyperVergeLogsApiResponse

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

type Candidate = {
	userId: string
	email: string
	role: "enp" | "client"
	hvTransactionId: string | null
	txnDbId: string | null
	ocrJson: unknown
	rawResponseJson: unknown
	existingType: string | null
	existingKind: string
	existingValidUntil: Date | null
}

function calendarYmdFromDate(value: Date | null): string | null {
	if (!value) return null
	const y = value.getUTCFullYear()
	const m = String(value.getUTCMonth() + 1).padStart(2, "0")
	const d = String(value.getUTCDate()).padStart(2, "0")
	return `${y}-${m}-${d}`
}

function typeFromStoredTxn(ocrJson: unknown, rawResponseJson: unknown): string | null {
	if (ocrJson && typeof ocrJson === "object") {
		const record = ocrJson as Record<string, unknown>
		const merged =
			record.mergedFields && typeof record.mergedFields === "object"
				? (record.mergedFields as Record<string, unknown>)
				: null
		if (merged) {
			const fromMerged = formatGovernmentIdTypeLabel(extractIdTypeFromOcr(merged))
			if (fromMerged) return fromMerged
		}
		const userDetails =
			record.userDetails && typeof record.userDetails === "object"
				? (record.userDetails as Record<string, unknown>)
				: null
		if (userDetails) {
			const fromDetails = formatGovernmentIdTypeLabel(extractIdTypeFromOcr(userDetails))
			if (fromDetails) return fromDetails
		}
		const fromOcrRoot = formatGovernmentIdTypeLabel(extractIdTypeFromOcr(record))
		if (fromOcrRoot) return fromOcrRoot
	}
	return formatGovernmentIdTypeLabel(readHypervergeTransactionDocumentType(rawResponseJson))
}

function expiryFromStoredTxn(ocrJson: unknown, rawResponseJson: unknown): string | null {
	if (ocrJson && typeof ocrJson === "object") {
		const record = ocrJson as Record<string, unknown>
		const merged =
			record.mergedFields && typeof record.mergedFields === "object"
				? (record.mergedFields as Record<string, unknown>)
				: null
		if (merged) {
			const fromMerged = extractExpiryDateFromOcr(merged)
			if (fromMerged) return fromMerged
		}
		const userDetails =
			record.userDetails && typeof record.userDetails === "object"
				? (record.userDetails as Record<string, unknown>)
				: null
		if (userDetails) {
			const fromDetails = extractExpiryDateFromOcr(userDetails)
			if (fromDetails) return fromDetails
		}
		const fromOcrRoot = extractExpiryDateFromOcr(record)
		if (fromOcrRoot) return fromOcrRoot
	}
	if (rawResponseJson && typeof rawResponseJson === "object") {
		return extractExpiryDateFromOcr(rawResponseJson as Record<string, unknown>)
	}
	return null
}

async function fetchKycLogs(transactionId: string): Promise<HyperVergeLogsApiResponse> {
	const appId = process.env.HYPERVERGE_APP_ID?.trim()
	const appKey = process.env.HYPERVERGE_APP_KEY?.trim()
	if (!appId || !appKey) throw new Error("HYPERVERGE_APP_ID / HYPERVERGE_APP_KEY not configured")

	const configured = (process.env.HYPERVERGE_API_URL?.trim() || "https://sgp.idv.hyperverge.co").replace(
		/\/$/,
		""
	)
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
		}
	)
	if (linkKyc.ok) {
		return JSON.parse(linkKyc.text) as HyperVergeLogsApiResponse
	}
	if (isHypervergeTransactionNotFound(linkKyc.status, linkKyc.text)) {
		throw new Error(`HyperVerge transaction not found: ${transactionId}`)
	}

	const output = await read(`${idvBase}/v1/output`, `${idvFallback}/v1/output`, { transactionId })
	if (!output.ok) {
		throw new Error(`HyperVerge logs failed (${output.status}): ${output.text.slice(0, 200)}`)
	}
	return JSON.parse(output.text) as HyperVergeLogsApiResponse
}

async function resolveTypeAndKind(row: Candidate): Promise<{
	typeLabel: string | null
	expiryKind: GovernmentIdExpiryKind
	expiryYmd: string | null
	source: "stored" | "api" | "existing-date"
}> {
	let typeLabel = typeFromStoredTxn(row.ocrJson, row.rawResponseJson)
	let expiryYmd =
		expiryFromStoredTxn(row.ocrJson, row.rawResponseJson) ??
		calendarYmdFromDate(row.existingValidUntil)
	let source: "stored" | "api" | "existing-date" = typeLabel
		? "stored"
		: row.existingValidUntil
			? "existing-date"
			: "stored"

	if ((!typeLabel || !expiryYmd) && row.hvTransactionId) {
		try {
			const logs = await fetchKycLogs(row.hvTransactionId)
			typeLabel = typeLabel ?? formatGovernmentIdTypeLabel(extractIdTypeFromLogs(logs))
			expiryYmd = expiryYmd ?? extractExpiryDateFromLogs(logs)
			source = "api"
		} catch (e) {
			if (!typeLabel && !row.existingValidUntil) throw e
		}
	}

	// Prefer existing DB date for kind when present.
	if (row.existingValidUntil && !expiryYmd) {
		expiryYmd = calendarYmdFromDate(row.existingValidUntil)
	}

	const expiryKind = deriveGovernmentIdExpiryKind({ expiryYmd, typeLabel })
	return { typeLabel, expiryKind, expiryYmd, source }
}

async function applyUpdate(
	pool: Pool,
	row: Candidate,
	typeLabel: string | null,
	expiryKind: GovernmentIdExpiryKind
): Promise<"saved" | "unchanged"> {
	const table = row.role === "enp" ? "enp_profiles" : "client_profiles"
	const nextType = typeLabel ?? row.existingType
	if (nextType === row.existingType && expiryKind === row.existingKind) return "unchanged"

	if (dryRun) return "saved"

	await pool.query(
		`
		UPDATE ${table}
		SET
			government_id_type = $2,
			government_id_expiry_kind = $3,
			updated_at = now()
		WHERE user_id = $1
		`,
		[row.userId, nextType, expiryKind]
	)
	return "saved"
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL is not set")

	const pool = new Pool({ connectionString: databaseUrl })
	try {
		await pool.query(`
			ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS government_id_type text;
			ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS government_id_expiry_kind text DEFAULT 'unknown' NOT NULL;
			ALTER TABLE enp_profiles ADD COLUMN IF NOT EXISTS government_id_type text;
			ALTER TABLE enp_profiles ADD COLUMN IF NOT EXISTS government_id_expiry_kind text DEFAULT 'unknown' NOT NULL;
		`)

		const { rows } = await pool.query<Candidate>(`
			WITH candidates AS (
				SELECT
					u.id AS "userId",
					u.email,
					'enp'::text AS role,
					COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) AS "hvTransactionId",
					COALESCE(hv.id, latest.id) AS "txnDbId",
					COALESCE(hv.ocr_json, latest.ocr_json) AS "ocrJson",
					COALESCE(hv.raw_response_json, latest.raw_response_json) AS "rawResponseJson",
					ep.government_id_type AS "existingType",
					ep.government_id_expiry_kind AS "existingKind",
					ep.government_id_valid_until AS "existingValidUntil"
				FROM enp_profiles ep
				JOIN users u ON u.id = ep.user_id
				LEFT JOIN hyperverge_transactions hv
					ON hv.id = ep.latest_hyperverge_txn_id AND hv.status = 'success'
				LEFT JOIN LATERAL (
					SELECT h2.id, h2.hv_transaction_id, h2.ocr_json, h2.raw_response_json
					FROM hyperverge_transactions h2
					WHERE h2.user_id = ep.user_id
						AND h2.status = 'success'
					ORDER BY h2.updated_at DESC NULLS LAST, h2.created_at DESC
					LIMIT 1
				) latest ON true
				WHERE ep.identity_status = 'verified'
					AND u.deleted_at IS NULL
					AND (
						ep.government_id_type IS NULL
						OR ep.government_id_type = 'sys'
						OR length(trim(ep.government_id_type)) < 4
						OR ep.government_id_expiry_kind = 'unknown'
					)

				UNION ALL

				SELECT
					u.id AS "userId",
					u.email,
					'client'::text AS role,
					COALESCE(hv.hv_transaction_id, latest.hv_transaction_id) AS "hvTransactionId",
					COALESCE(hv.id, latest.id) AS "txnDbId",
					COALESCE(hv.ocr_json, latest.ocr_json) AS "ocrJson",
					COALESCE(hv.raw_response_json, latest.raw_response_json) AS "rawResponseJson",
					cp.government_id_type AS "existingType",
					cp.government_id_expiry_kind AS "existingKind",
					cp.government_id_valid_until AS "existingValidUntil"
				FROM client_profiles cp
				JOIN users u ON u.id = cp.user_id
				LEFT JOIN hyperverge_transactions hv
					ON hv.id = cp.latest_hyperverge_txn_id AND hv.status = 'success'
				LEFT JOIN LATERAL (
					SELECT h2.id, h2.hv_transaction_id, h2.ocr_json, h2.raw_response_json
					FROM hyperverge_transactions h2
					WHERE h2.user_id = cp.user_id
						AND h2.status = 'success'
					ORDER BY h2.updated_at DESC NULLS LAST, h2.created_at DESC
					LIMIT 1
				) latest ON true
				WHERE cp.identity_status = 'verified'
					AND u.deleted_at IS NULL
					AND (
						cp.government_id_type IS NULL
						OR cp.government_id_type = 'sys'
						OR length(trim(cp.government_id_type)) < 4
						OR cp.government_id_expiry_kind = 'unknown'
					)
			)
			SELECT DISTINCT ON ("userId") *
			FROM candidates
			ORDER BY "userId", role
		`)

		console.log(
			`Found ${rows.length} verified profile(s) needing government ID type/kind backfill${dryRun ? " (DRY RUN)" : ""}`
		)

		let saved = 0
		let unchanged = 0
		let failed = 0

		for (const row of rows) {
			const label = `${row.email} (${row.role}) txn=${row.hvTransactionId ?? "none"}`
			try {
				const resolved = await resolveTypeAndKind(row)
				if (!resolved.typeLabel && resolved.expiryKind === "unknown" && !row.existingValidUntil) {
					console.log(`SKIP  ${label} — no ID type/expiry in OCR (${resolved.source})`)
					failed += 1
					continue
				}

				const result = await applyUpdate(pool, row, resolved.typeLabel, resolved.expiryKind)
				if (result === "unchanged") {
					console.log(
						`OK    ${label} — already type=${row.existingType ?? "null"} kind=${row.existingKind}`
					)
					unchanged += 1
					continue
				}

				const verb = dryRun ? "WOULD" : "SAVED"
				console.log(
					`${verb} ${label} — type=${resolved.typeLabel ?? "null"} kind=${resolved.expiryKind} source=${resolved.source}`
				)
				saved += 1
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
