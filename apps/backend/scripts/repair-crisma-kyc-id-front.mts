/**
 * Ops: Crisma's meeting KYC panel 404s because file_objects points at a missing
 * S3 object. Copy the orphan PhilHealth front JPG that already exists in the
 * prod bucket onto the expected key, then sync size_bytes.
 *
 * Usage (from apps/backend):
 *   DATABASE_URL='…qsign-prod…' DRY_RUN=1 node --import tsx scripts/repair-crisma-kyc-id-front.mts
 *   DATABASE_URL='…qsign-prod…' node --import tsx scripts/repair-crisma-kyc-id-front.mts
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import {
	CopyObjectCommand,
	HeadObjectCommand,
	S3Client,
	type S3ClientConfig,
} from "@aws-sdk/client-s3"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
const lockedDatabaseUrl = process.env.DATABASE_URL?.trim()
config({ path: resolve(__dirname, "../.env") })
if (lockedDatabaseUrl) process.env.DATABASE_URL = lockedDatabaseUrl

const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"

const FILE_ID = "138532d0-08db-440f-8d0f-be2e2db92ecb"
const EXPECTED_PROJECT_REF = "dolmsdzbzysewsrimbby"
/** Logical key stored on file_objects (no qlegal-kyc/ prefix). */
const EXPECTED_LOGICAL_KEY =
	"QuanbyLegal/Chrisma Maxwell documents/Chrisma Maxwell/documents/ff13b841-bd4f-4c0f-bcd2-4c5ccaa08e81/138532d0-08db-440f-8d0f-be2e2db92ecb/kyc-id-front.jpg"
/** Orphan object found via ListObjects (still no file_objects row). */
const SOURCE_LOGICAL_KEY =
	"QuanbyLegal/Chrisma Maxwell/MARIA CRISMA EOITHA MAKWELL/documents/49bf5838-447d-4942-af3a-a8f945d4a2f5/f9921369-66bb-4fe7-aee9-37c7a012b464/kyc-id-front.jpg"

function physicalKey(logicalKey: string): string {
	return `qlegal-kyc/${logicalKey}`
}

function s3ClientFromEnv(): { client: S3Client; bucket: string } {
	const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim()
	const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
	const bucket = process.env.S3_BUCKET_NAME?.trim()
	if (!accessKeyId || !secretAccessKey || !bucket) {
		throw new Error("S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET_NAME are required")
	}
	const region = process.env.S3_REGION?.trim() || "ap-southeast-1"
	const endpoint = process.env.S3_ENDPOINT?.trim()
	const cfg: S3ClientConfig = {
		region,
		credentials: { accessKeyId, secretAccessKey },
		forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
	}
	if (endpoint) cfg.endpoint = endpoint
	return { client: new S3Client(cfg), bucket }
}

async function head(
	client: S3Client,
	bucket: string,
	key: string
): Promise<{ ok: true; contentLength: number; contentType: string | undefined } | { ok: false; name: string; httpStatus?: number }> {
	try {
		const out = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
		return {
			ok: true,
			contentLength: Number(out.ContentLength ?? 0),
			contentType: out.ContentType,
		}
	} catch (err) {
		const meta =
			err && typeof err === "object" && "$metadata" in err
				? (err as { $metadata?: { httpStatusCode?: number } }).$metadata
				: undefined
		return {
			ok: false,
			name: err instanceof Error ? err.name : "Unknown",
			httpStatus: meta?.httpStatusCode,
		}
	}
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	const projectRef = databaseUrl.match(/postgres\.([^:]+)/)?.[1] ?? null
	if (projectRef !== EXPECTED_PROJECT_REF) {
		throw new Error(
			`Refusing to run: expected qsign-prod project ${EXPECTED_PROJECT_REF}, got ${projectRef ?? "unknown"}`
		)
	}

	const { client, bucket } = s3ClientFromEnv()
	const sourceKey = physicalKey(SOURCE_LOGICAL_KEY)
	const targetKey = physicalKey(EXPECTED_LOGICAL_KEY)

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
	})

	try {
		const { rows } = await pool.query<{
			id: string
			s3_key: string
			bucket: string
			size_bytes: number
			mime: string | null
			owner_user_id: string
		}>(
			`SELECT id, s3_key, bucket, size_bytes, mime, owner_user_id
			 FROM file_objects WHERE id = $1`,
			[FILE_ID]
		)
		const row = rows[0]
		if (!row) throw new Error(`file_objects row missing: ${FILE_ID}`)
		if (row.s3_key !== EXPECTED_LOGICAL_KEY) {
			throw new Error(`Unexpected s3_key on ${FILE_ID}: ${row.s3_key}`)
		}
		if (row.bucket !== "qlegal-kyc") {
			throw new Error(`Unexpected bucket on ${FILE_ID}: ${row.bucket}`)
		}

		const sourceHead = await head(client, bucket, sourceKey)
		const targetHeadBefore = await head(client, bucket, targetKey)

		console.log(
			JSON.stringify({
				event: "precheck",
				dryRun,
				projectRef,
				bucket,
				file: row,
				source: { key: sourceKey, ...sourceHead },
				targetBefore: { key: targetKey, ...targetHeadBefore },
			})
		)

		if (!sourceHead.ok) {
			throw new Error(`Source orphan object missing: ${sourceKey} (${sourceHead.name})`)
		}

		if (targetHeadBefore.ok) {
			console.log(
				JSON.stringify({
					event: "target_already_present",
					contentLength: targetHeadBefore.contentLength,
				})
			)
			if (Number(row.size_bytes) !== sourceHead.contentLength && !dryRun) {
				await pool.query(`UPDATE file_objects SET size_bytes = $2 WHERE id = $1`, [
					FILE_ID,
					sourceHead.contentLength,
				])
				console.log(
					JSON.stringify({
						event: "size_bytes_updated",
						from: row.size_bytes,
						to: sourceHead.contentLength,
					})
				)
			}
			const targetHead = await head(client, bucket, targetKey)
			console.log(JSON.stringify({ event: "verify", target: { key: targetKey, ...targetHead } }))
			if (!targetHead.ok) throw new Error("Target still missing after precheck")
			return
		}

		if (dryRun) {
			console.log(JSON.stringify({ event: "dry_run_ok", wouldCopy: { from: sourceKey, to: targetKey } }))
			return
		}

		const encodedSource = sourceKey.split("/").map(encodeURIComponent).join("/")
		await client.send(
			new CopyObjectCommand({
				Bucket: bucket,
				Key: targetKey,
				CopySource: `${bucket}/${encodedSource}`,
				ContentType: sourceHead.contentType || row.mime || "image/jpeg",
				MetadataDirective: "REPLACE",
			})
		)
		console.log(JSON.stringify({ event: "copied", from: sourceKey, to: targetKey }))

		await pool.query(`UPDATE file_objects SET size_bytes = $2 WHERE id = $1`, [
			FILE_ID,
			sourceHead.contentLength,
		])
		console.log(
			JSON.stringify({
				event: "size_bytes_updated",
				from: row.size_bytes,
				to: sourceHead.contentLength,
			})
		)

		const targetHeadAfter = await head(client, bucket, targetKey)
		console.log(
			JSON.stringify({ event: "verify", target: { key: targetKey, ...targetHeadAfter } })
		)
		if (!targetHeadAfter.ok) {
			throw new Error(`Target still missing after copy: ${targetKey}`)
		}
		if (targetHeadAfter.contentLength !== sourceHead.contentLength) {
			throw new Error(
				`Size mismatch after copy: got ${targetHeadAfter.contentLength}, expected ${sourceHead.contentLength}`
			)
		}
	} finally {
		await pool.end()
	}
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
