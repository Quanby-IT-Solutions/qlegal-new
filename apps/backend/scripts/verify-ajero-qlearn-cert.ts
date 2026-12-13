/**
 * Readonly verify for force-ajero-qlearn-cert.ts result.
 * From apps/backend: node --import tsx scripts/verify-ajero-qlearn-cert.ts
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { config } from "dotenv"

config({ path: resolve(process.cwd(), ".env") })

const dbEnvPath =
	"/Users/clarencevega/Documents/quanby_projects/qlegal-7-16/qlegal-new/packages/db/.env"
const dbEnvText = readFileSync(dbEnvPath, "utf8")
const prodLine = dbEnvText
	.split("\n")
	.map(line => line.trim())
	.find(line => line.startsWith("DATABASE_URL=") && line.includes("dolmsdzbzysewsrimbby"))
if (!prodLine) throw new Error("qsign-prod DATABASE_URL not found")
process.env.DATABASE_URL = prodLine
	.replace(/^DATABASE_URL=/, "")
	.replace(/^"|"$/g, "")
	.replace(":5432/", ":6543/")
process.env.DATABASE_POOL_MAX = "1"

const USER_ID = "wQ9eTd96AlxMh7Cht3TaWGVIVzFcHI2O"

async function main() {
	const { and, eq, isNull } = await import("drizzle-orm")
	const { env } = await import("../src/config/env.config")
	const { db, dbPool } = await import("../src/common/database/database.client")
	const { enpProfiles, fileObjects } = await import("@repo/db/schema")
	const { createFileStorageAdapter } = await import(
		"../src/modules/v1/files/file-storage.adapter"
	)

	try {
		const [enp] = await db
			.select({
				courseCompletedAt: enpProfiles.courseCompletedAt,
				certificateStatus: enpProfiles.certificateStatus,
				certificateId: enpProfiles.certificateId,
				certificateFileObjectId: enpProfiles.certificateFileObjectId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, USER_ID))
			.limit(1)
		if (!enp?.certificateFileObjectId) throw new Error("missing certificateFileObjectId")

		const [row] = await db
			.select({
				bucket: fileObjects.bucket,
				s3Key: fileObjects.s3Key,
				mime: fileObjects.mime,
				sizeBytes: fileObjects.sizeBytes,
				purpose: fileObjects.purpose,
			})
			.from(fileObjects)
			.where(and(eq(fileObjects.id, enp.certificateFileObjectId), isNull(fileObjects.deletedAt)))
			.limit(1)
		if (!row) throw new Error("file row missing")

		const storage = createFileStorageAdapter(env)
		const opened = await storage.openReadStream(row.bucket, row.s3Key)
		const chunks: Buffer[] = []
		for await (const chunk of opened.stream) {
			chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
		}
		const buf = Buffer.concat(chunks)
		const head = buf.subarray(0, 8).toString("latin1")
		console.log(
			JSON.stringify(
				{
					enp,
					file: {
						...row,
						downloadedBytes: buf.length,
						pdfMagicOk: head.includes("%PDF"),
						sha256Prefix: createHash("sha256").update(buf).digest("hex").slice(0, 16),
					},
				},
				null,
				2
			)
		)
	} finally {
		await dbPool.end().catch(() => undefined)
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
