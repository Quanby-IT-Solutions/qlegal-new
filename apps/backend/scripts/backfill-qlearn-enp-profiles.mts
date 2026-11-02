/**
 * Backfill QLearn learner profiles via POST /integration/users/bulk-update.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-qlearn-enp-profiles.mts
 *
 * Dry run:
 *   DRY_RUN=1 node --import tsx scripts/backfill-qlearn-enp-profiles.mts
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

import { buildLmsUpsertInput } from "../src/services/lms/build-lms-upsert-input"
import { chunkForLmsBulkUpdate, LMS_BULK_UPDATE_MAX } from "../src/services/lms/lms-bulk-update"
import type { LmsBulkUpdateUserEntry, LmsKycStatus } from "../src/services/lms/lms.client"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

type Row = {
	userId: string
	email: string
	name: string
	firstName: string
	middleName: string
	lastName: string
	phoneE164: string | null
	notaryAddress: string | null
	homeStreet: string | null
	barangay: string | null
	cityProvince: string | null
	identityStatus: "unverified" | "pending" | "verified" | "failed"
	identityVerifiedAt: Date | null
}

function mapKyc(status: Row["identityStatus"]): LmsKycStatus {
	switch (status) {
		case "verified":
			return "VERIFIED"
		case "pending":
			return "PENDING"
		case "failed":
			return "REJECTED"
		default:
			return "UNVERIFIED"
	}
}

function toBulkEntry(row: Row): LmsBulkUpdateUserEntry {
	const input = buildLmsUpsertInput(
		{ id: row.userId, email: row.email, name: row.name },
		{
			firstName: row.firstName,
			middleName: row.middleName,
			lastName: row.lastName,
			phoneE164: row.phoneE164,
			notaryAddress: row.notaryAddress,
			homeStreet: row.homeStreet,
			barangay: row.barangay,
			cityProvince: row.cityProvince,
			identityStatus: row.identityStatus,
			identityVerifiedAt: row.identityVerifiedAt,
		}
	)
	const entry: LmsBulkUpdateUserEntry = {
		id: input.id,
		email: input.email,
		firstName: input.firstName,
		middleName: input.middleName ?? "",
		lastName: input.lastName,
		kycStatus: mapKyc(row.identityStatus),
	}
	if (input.phoneNumber) entry.phoneNumber = input.phoneNumber
	if (input.address) entry.address = input.address
	if (input.homeStreet) entry.homeStreet = input.homeStreet
	if (input.barangay) entry.barangay = input.barangay
	if (input.cityProvince) entry.cityProvince = input.cityProvince
	if (input.kycVerifiedAt) entry.kycVerifiedAt = input.kycVerifiedAt
	return entry
}

async function postBulk(users: LmsBulkUpdateUserEntry[]): Promise<{
	updated: number
	failed: Array<{ id: string; message: string }>
}> {
	const base = (process.env.LMS_INTEGRATION_BASE_URL?.trim() || "").replace(/\/$/, "")
	const apiKey = process.env.LMS_INTEGRATION_API_KEY?.trim()
	if (!base) throw new Error("LMS_INTEGRATION_BASE_URL is not set")
	if (!apiKey) throw new Error("LMS_INTEGRATION_API_KEY is not set")

	const res = await fetch(`${base}/integration/users/bulk-update`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"accept": "application/json",
			"authorization": `Bearer ${apiKey}`,
			"x-api-key": apiKey,
		},
		body: JSON.stringify({ users }),
	})
	const text = await res.text()
	let parsed: unknown = null
	try {
		parsed = text ? JSON.parse(text) : null
	} catch {
		/* ignore */
	}
	if (!res.ok) {
		throw new Error(`bulk-update ${res.status}: ${text.slice(0, 400)}`)
	}
	const data = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>
	const inner =
		data.data && typeof data.data === "object" && !Array.isArray(data.data)
			? { ...data, ...(data.data as Record<string, unknown>) }
			: data
	const updated = typeof inner.updated === "number" ? inner.updated : 0
	const failedRaw = Array.isArray(inner.failed) ? inner.failed : []
	const failed: Array<{ id: string; message: string }> = []
	for (const row of failedRaw) {
		if (!row || typeof row !== "object") continue
		const r = row as Record<string, unknown>
		if (typeof r.id === "string") {
			failed.push({
				id: r.id,
				message: typeof r.message === "string" ? r.message : "unknown",
			})
		}
	}
	return { updated, failed }
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL is not set")

	const pool = new Pool({ connectionString: databaseUrl })
	try {
		const { rows } = await pool.query<Row>(`
			SELECT
				u.id AS "userId",
				u.email,
				u.name,
				ep.first_name AS "firstName",
				ep.middle_name AS "middleName",
				ep.last_name AS "lastName",
				ep.phone_e164 AS "phoneE164",
				ep.notary_address AS "notaryAddress",
				ep.home_street AS "homeStreet",
				ep.barangay,
				ep.city_province AS "cityProvince",
				ep.identity_status AS "identityStatus",
				ep.identity_verified_at AS "identityVerifiedAt"
			FROM enp_profiles ep
			JOIN users u ON u.id = ep.user_id
			WHERE u.deleted_at IS NULL
			ORDER BY u.created_at ASC
		`)

		const entries = rows.map(toBulkEntry)
		console.log(
			`Found ${entries.length} ENP learner(s) for QLearn bulk-update (max ${LMS_BULK_UPDATE_MAX}/request)${dryRun ? " (DRY RUN)" : ""}`
		)

		let updated = 0
		let failed = 0
		for (const [i, chunk] of chunkForLmsBulkUpdate(entries).entries()) {
			console.log(`Chunk ${i + 1}: ${chunk.length} user(s)`)
			if (dryRun) {
				for (const u of chunk.slice(0, 3)) {
					console.log(
						`  WOULD ${u.id} ${u.email} name=${u.firstName} ${u.middleName ?? ""} ${u.lastName}`.replace(
							/\s+/g,
							" "
						)
					)
				}
				if (chunk.length > 3) console.log(`  … +${chunk.length - 3} more`)
				updated += chunk.length
				continue
			}
			const result = await postBulk(chunk)
			updated += result.updated
			failed += result.failed.length
			for (const f of result.failed) {
				console.log(`FAIL  ${f.id} — ${f.message}`)
			}
		}

		console.log(`Done. updated=${updated} failed=${failed}`)
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
