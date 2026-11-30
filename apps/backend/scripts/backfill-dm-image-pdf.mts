/**
 * T-013: restore QChat photos that the compression agent stored as PDFs (see
 * `src/modules/v1/files/lib/dm-image-pdf-backfill.ts` for what is restored and why).
 *
 * Dry run by default. Local DB and local disk storage by default.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-dm-image-pdf.mts                 # dry run, local disk
 *   node --import tsx scripts/backfill-dm-image-pdf.mts --apply         # write, local disk
 *   LOCAL_FILE_STORAGE_DIR=/path node --import tsx scripts/backfill-dm-image-pdf.mts
 *
 * Flags:
 *   --apply              write the changes (otherwise only report)
 *   --limit=N            rows to look at (default 5000)
 *   --storage=disk|env   `disk` (default): DiskFileStorageAdapter at LOCAL_FILE_STORAGE_DIR or
 *                        ./.local-storage. `env`: the backend's configured storage (S3 when
 *                        S3_* is set). Only for a deliberate, approved production run.
 *   --allow-remote-db    required when DATABASE_URL is not localhost / 127.0.0.1 / ::1
 *
 * DATABASE_URL comes from the environment, else apps/backend/.env (the shell value wins).
 */
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { Pool } from "pg"

import type { FileStorageAdapter } from "../src/modules/v1/files/file-storage.adapter"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env"), override: false })

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const option = (name: string) =>
	args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3)

const apply = flag("apply")
const limit = Number(option("limit") ?? "5000")
const storageMode = option("storage") ?? "disk"

function dbHost(url: string): string {
	try {
		return new URL(url).hostname
	} catch {
		return ""
	}
}

function isNotFound(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error)
	return /not found/i.test(message)
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	const host = dbHost(databaseUrl)
	const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)
	if (!local && !flag("allow-remote-db")) {
		throw new Error(
			`Refusing a non-local database (${host || "unparsed"}) without --allow-remote-db`
		)
	}
	if (storageMode !== "disk" && storageMode !== "env") {
		throw new Error("--storage must be disk or env")
	}
	if (!Number.isInteger(limit) || limit <= 0) throw new Error("--limit must be a positive integer")

	// Loaded here (not statically) like the other backend scripts: the backend is CommonJS.
	const { createFileStorageAdapter, DiskFileStorageAdapter, localFileStorageRoot } =
		await import("../src/modules/v1/files/file-storage.adapter")
	const {
		BACKFILL_CANDIDATES_SQL,
		BACKFILL_REQUEUE_SCAN_SQL,
		BACKFILL_UPDATE_SQL,
		runDmImagePdfBackfill,
	} = await import("../src/modules/v1/files/lib/dm-image-pdf-backfill")

	const storageRoot = localFileStorageRoot({
		LOCAL_FILE_STORAGE_DIR: process.env.LOCAL_FILE_STORAGE_DIR,
	})
	const storage: FileStorageAdapter =
		storageMode === "disk"
			? new DiskFileStorageAdapter(storageRoot)
			: createFileStorageAdapter(process.env as never)

	console.log(
		JSON.stringify({
			event: "backfill_dm_image_pdf_start",
			apply,
			limit,
			dbHost: host,
			storage: storageMode === "disk" ? `disk ${storageRoot}` : "env",
		})
	)

	const pool = new Pool({
		connectionString: databaseUrl,
		max: 1,
		ssl: local ? undefined : { rejectUnauthorized: false },
	})
	try {
		const counts = await runDmImagePdfBackfill({
			apply,
			log: line => console.log(line),
			listCandidates: async () => (await pool.query(BACKFILL_CANDIDATES_SQL, [limit])).rows,
			readObject: async (bucket, key) => {
				try {
					return (await storage.openReadStream(bucket, key)).stream
				} catch (error) {
					if (isNotFound(error)) return null
					throw error
				}
			},
			applyPlan: async plan => {
				const client = await pool.connect()
				try {
					await client.query("BEGIN")
					const updated = await client.query(BACKFILL_UPDATE_SQL, [
						plan.id,
						plan.toKey,
						plan.mime,
						plan.sizeBytes,
						plan.sha256,
						plan.fromKey,
					])
					if (updated.rowCount !== 1) {
						await client.query("ROLLBACK")
						return false
					}
					await client.query(BACKFILL_REQUEUE_SCAN_SQL, [plan.id])
					await client.query("COMMIT")
					return true
				} catch (error) {
					await client.query("ROLLBACK").catch(() => undefined)
					throw error
				} finally {
					client.release()
				}
			},
		})
		console.log(JSON.stringify({ event: "backfill_dm_image_pdf_done", apply, ...counts }))
	} finally {
		await pool.end()
	}
}

main().catch(error => {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
})
