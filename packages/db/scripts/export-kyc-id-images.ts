/**
 * Export the KYC government-ID images (front/back) stored in S3, organized per user, plus a
 * `manifest.csv` describing every file. Read-only: nothing in the database or S3 is modified.
 *
 * Sources `file_objects` rows with `bucket = 'qlegal-kyc'` and `purpose = 'kyc_id'` (written by
 * the backend's HyperVerge artifact sync) and joins the owning user, KYC transaction and profile.
 *
 * Output layout:
 *   <out>/manifest.csv
 *   <out>/<email>/<YYYY-MM-DD>_<hvTransactionId>_front.jpg
 *   <out>/<email>/<YYYY-MM-DD>_<hvTransactionId>_back.jpg
 *
 * Dry run by default (counts + sample rows). Downloading requires both:
 *   --download
 *   --expect-project <supabase project ref>   (must match the connected DATABASE_URL)
 *
 * Options:
 *   --out <dir>          Output directory (default: ~/kyc-exports/<project>-<timestamp>)
 *   --email <a,b,...>    Only these users
 *   --since YYYY-MM-DD   Only images stored on/after this date
 *   --include-deleted    Include soft-deleted users and files
 *
 * S3 settings come from apps/backend/.env (S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY,
 * S3_BUCKET_NAME, optional S3_ENDPOINT / S3_FORCE_PATH_STYLE) and can be overridden inline.
 *
 * Usage (from repo root), passing the target URL inline instead of editing .env:
 *   DATABASE_URL="<url>" pnpm -F @repo/db db:export-kyc-ids -- --expect-project <ref>
 *   DATABASE_URL="<url>" pnpm -F @repo/db db:export-kyc-ids -- --expect-project <ref> --download
 */
import { createWriteStream } from "node:fs"
import { mkdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, extname, join, resolve } from "node:path"
import type { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { fileURLToPath } from "node:url"
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { config } from "dotenv"
import { and, eq, gte, inArray, isNull, or, type SQL } from "drizzle-orm"

import { createDBClient, getDBPool } from "../src/client.js"
import {
	clientProfiles,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	users,
} from "../src/schema.js"

const scriptDir = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(scriptDir, "../../../apps/backend/.env") })
config()

const LOGICAL_BUCKET = "qlegal-kyc"
const SAMPLE_SIZE = 10
const DOWNLOAD_CONCURRENCY = 5

type Args = {
	download: boolean
	expectProject: string | null
	out: string | null
	emails: string[]
	since: Date | null
	includeDeleted: boolean
}

function argValue(args: string[], flag: string): string | null {
	const idx = args.indexOf(flag)
	return idx >= 0 ? (args[idx + 1]?.trim() ?? "") || null : null
}

function parseArgs(argv: string[]): Args {
	const args = argv.filter(arg => arg !== "--")
	const sinceRaw = argValue(args, "--since")
	const since = sinceRaw ? new Date(`${sinceRaw}T00:00:00Z`) : null
	if (since && Number.isNaN(since.getTime())) {
		console.error(`Invalid --since date: ${sinceRaw} (expected YYYY-MM-DD)`)
		process.exit(1)
	}
	return {
		download: args.includes("--download"),
		expectProject: argValue(args, "--expect-project"),
		out: argValue(args, "--out"),
		emails: (argValue(args, "--email") ?? "")
			.split(",")
			.map(e => e.trim().toLowerCase())
			.filter(Boolean),
		since,
		includeDeleted: args.includes("--include-deleted"),
	}
}

/** Supabase project ref from a pooler user (`postgres.<ref>`) or direct host (`db.<ref>.supabase.co`). */
function supabaseProjectRef(connectionString: string): string | null {
	let url: URL
	try {
		url = new URL(connectionString)
	} catch {
		return null
	}
	const user = decodeURIComponent(url.username)
	const fromUser = /^postgres\.([a-z0-9]+)$/i.exec(user)?.[1]
	if (fromUser) return fromUser
	return /^db\.([a-z0-9]+)\.supabase\.co$/i.exec(url.hostname)?.[1] ?? null
}

function s3FromEnv(): { client: S3Client; physicalBucket: string | null } {
	const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim()
	const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
	if (!accessKeyId || !secretAccessKey) {
		console.error("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are required to download.")
		process.exit(1)
	}
	const endpoint = process.env.S3_ENDPOINT?.trim()
	const client = new S3Client({
		region: process.env.S3_REGION?.trim() || "us-east-1",
		credentials: { accessKeyId, secretAccessKey },
		forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
		...(endpoint ? { endpoint } : {}),
	})
	return { client, physicalBucket: process.env.S3_BUCKET_NAME?.trim() || null }
}

/** Mirrors the backend's `resolveS3ObjectLocation` for the unified-bucket layout. */
function s3Location(key: string, physicalBucket: string | null): { bucket: string; key: string } {
	const prefix = `${LOGICAL_BUCKET}/`
	const logicalKey = key.startsWith(prefix) ? key.slice(prefix.length) : key
	return physicalBucket
		? { bucket: physicalBucket, key: `${prefix}${logicalKey}` }
		: { bucket: LOGICAL_BUCKET, key: logicalKey }
}

const MIME_EXT: Record<string, string> = {
	"image/jpeg": ".jpg",
	"image/jpg": ".jpg",
	"image/png": ".png",
	"image/webp": ".webp",
	"image/heic": ".heic",
	"application/pdf": ".pdf",
}

function fileExtension(mime: string, s3Key: string): string {
	return MIME_EXT[mime.toLowerCase()] ?? (extname(s3Key) || ".bin")
}

function safeSegment(value: string): string {
	return value.replace(/[^a-zA-Z0-9@._+-]+/g, "_").slice(0, 120) || "unknown"
}

function csvCell(value: unknown): string {
	if (value === null || value === undefined) return ""
	const s = value instanceof Date ? value.toISOString() : String(value)
	return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
	let next = 0
	const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (next < items.length) await worker(items[next++]!)
	})
	await Promise.all(runners)
}

async function main(): Promise<void> {
	const opts = parseArgs(process.argv.slice(2))
	const connectionString = process.env.DATABASE_URL?.trim()
	if (!connectionString) {
		console.error("DATABASE_URL is not set.")
		process.exit(1)
	}

	const projectRef = supabaseProjectRef(connectionString)
	console.log(`Database host:    ${new URL(connectionString).hostname}`)
	console.log(`Supabase project: ${projectRef ?? "(not a Supabase URL)"}`)
	console.log(`S3 bucket:        ${process.env.S3_BUCKET_NAME?.trim() || "(logical bucket names)"}`)
	console.log(`Mode:             ${opts.download ? "DOWNLOAD" : "dry run"}`)
	console.log("")

	if (opts.download) {
		if (!opts.expectProject) {
			console.error("Refusing to download: pass --expect-project <ref> for the source database.")
			process.exit(1)
		}
		if (opts.expectProject !== projectRef) {
			console.error(
				`Refusing to download: connected project is ${projectRef ?? "unknown"}, expected ${opts.expectProject}.`
			)
			process.exit(1)
		}
	} else if (opts.expectProject && opts.expectProject !== projectRef) {
		console.warn(
			`Warning: connected project is ${projectRef ?? "unknown"}, but --expect-project is ${opts.expectProject}.\n`
		)
	}

	const db = createDBClient(connectionString)

	const filters: SQL[] = [eq(fileObjects.bucket, LOGICAL_BUCKET), eq(fileObjects.purpose, "kyc_id")]
	if (!opts.includeDeleted) filters.push(isNull(fileObjects.deletedAt), isNull(users.deletedAt))
	if (opts.since) filters.push(gte(fileObjects.createdAt, opts.since))
	if (opts.emails.length > 0) filters.push(inArray(users.email, opts.emails))

	const rows = await db
		.select({
			fileId: fileObjects.id,
			s3Key: fileObjects.s3Key,
			mime: fileObjects.mime,
			sizeBytes: fileObjects.sizeBytes,
			sha256: fileObjects.sha256,
			storedAt: fileObjects.createdAt,
			fileDeletedAt: fileObjects.deletedAt,
			userId: users.id,
			email: users.email,
			name: users.name,
			userDeletedAt: users.deletedAt,
			txnFrontFileId: hypervergeTransactions.idImageFileId,
			hvTransactionId: hypervergeTransactions.hvTransactionId,
			txnStatus: hypervergeTransactions.status,
			txnCreatedAt: hypervergeTransactions.createdAt,
			clientIdType: clientProfiles.governmentIdType,
			clientIdValidUntil: clientProfiles.governmentIdValidUntil,
			enpIdType: enpProfiles.governmentIdType,
			enpIdValidUntil: enpProfiles.governmentIdValidUntil,
		})
		.from(fileObjects)
		.innerJoin(users, eq(users.id, fileObjects.ownerUserId))
		.leftJoin(
			hypervergeTransactions,
			or(
				eq(hypervergeTransactions.idImageFileId, fileObjects.id),
				eq(hypervergeTransactions.idImageBackFileId, fileObjects.id)
			)
		)
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(and(...filters))
		.orderBy(users.email, fileObjects.createdAt)

	const seen = new Set<string>()
	const exports = rows
		.filter(r => (seen.has(r.fileId) ? false : (seen.add(r.fileId), true)))
		.map(r => {
			const side = !r.hvTransactionId
				? "unlinked"
				: r.txnFrontFileId === r.fileId
					? "front"
					: "back"
			const date = (r.txnCreatedAt ?? r.storedAt).toISOString().slice(0, 10)
			const txnPart = r.hvTransactionId ? `_${safeSegment(r.hvTransactionId)}` : `_${r.fileId}`
			const relPath = join(
				safeSegment(r.email.toLowerCase()),
				`${date}${txnPart}_${side}${fileExtension(r.mime, r.s3Key)}`
			)
			return { ...r, side, relPath }
		})

	const userCount = new Set(exports.map(e => e.userId)).size
	const totalBytes = exports.reduce((sum, e) => sum + e.sizeBytes, 0)
	console.log(`ID images found: ${exports.length}`)
	console.log(`Distinct users:  ${userCount}`)
	console.log(`Total size:      ${(totalBytes / 1024 / 1024).toFixed(1)} MB`)
	if (exports.length > 0) {
		console.log(
			`\nSample:\n${exports
				.slice(0, SAMPLE_SIZE)
				.map(e => `  - ${e.relPath}`)
				.join("\n")}`
		)
	}

	if (!opts.download) {
		console.log("\nDry run only. Nothing was downloaded.")
		return
	}
	if (exports.length === 0) return

	const stamp = new Date().toISOString().replace(/[:.]/g, "-")
	const outDir = resolve(
		opts.out ?? join(homedir(), "kyc-exports", `${projectRef ?? "db"}-${stamp}`)
	)
	const { client, physicalBucket } = s3FromEnv()
	console.log(`\nDownloading to ${outDir}`)

	const failures = new Map<string, string>()
	let done = 0
	await runPool(exports, DOWNLOAD_CONCURRENCY, async e => {
		const target = join(outDir, e.relPath)
		try {
			await mkdir(dirname(target), { recursive: true })
			const loc = s3Location(e.s3Key, physicalBucket)
			const res = await client.send(new GetObjectCommand({ Bucket: loc.bucket, Key: loc.key }))
			if (!res.Body) throw new Error("empty body")
			await pipeline(res.Body as Readable, createWriteStream(target, { mode: 0o600 }))
		} catch (error) {
			failures.set(e.fileId, error instanceof Error ? error.message : String(error))
		}
		done++
		if (done % 25 === 0 || done === exports.length) {
			console.log(`  ${done}/${exports.length}`)
		}
	})

	const header = [
		"email",
		"name",
		"user_id",
		"user_deleted",
		"side",
		"file",
		"hv_transaction_id",
		"txn_status",
		"txn_created_at",
		"government_id_type",
		"government_id_valid_until",
		"stored_at",
		"mime",
		"size_bytes",
		"sha256",
		"file_id",
		"download_error",
	]
	const lines = exports.map(e =>
		[
			e.email,
			e.name,
			e.userId,
			e.userDeletedAt ? "yes" : "",
			e.side,
			failures.has(e.fileId) ? "" : e.relPath,
			e.hvTransactionId,
			e.txnStatus,
			e.txnCreatedAt,
			e.clientIdType ?? e.enpIdType,
			(e.clientIdValidUntil ?? e.enpIdValidUntil)?.toISOString().slice(0, 10),
			e.storedAt,
			e.mime,
			e.sizeBytes,
			e.sha256,
			e.fileId,
			failures.get(e.fileId),
		]
			.map(csvCell)
			.join(",")
	)
	await writeFile(join(outDir, "manifest.csv"), [header.join(","), ...lines].join("\n") + "\n", {
		mode: 0o600,
	})

	console.log(`\nDownloaded ${exports.length - failures.size}/${exports.length} image(s).`)
	if (failures.size > 0) {
		console.log(`${failures.size} failed; see the download_error column in manifest.csv.`)
		process.exitCode = 1
	}
	console.log(`Manifest: ${join(outDir, "manifest.csv")}`)
}

main()
	.catch(err => {
		console.error(err)
		process.exitCode = 1
	})
	.finally(async () => {
		if (process.env.DATABASE_URL) await getDBPool(process.env.DATABASE_URL.trim()).end()
	})
