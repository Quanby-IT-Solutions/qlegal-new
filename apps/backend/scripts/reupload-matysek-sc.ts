/**
 * Upload the Matysek corrected notarized PDF to SC (same NRN), then mark sc_upload_status.
 *
 * From apps/backend:
 *   node --import tsx scripts/reupload-matysek-sc.ts
 */
import { config } from "dotenv"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

const backendRoot = resolve(process.cwd())
config({ path: resolve(backendRoot, ".env") })

const dbEnvPath =
	"/Users/clarencevega/Documents/quanby_projects/qlegal-7-16/qlegal-new/packages/db/.env"
const dbEnvText = readFileSync(dbEnvPath, "utf8")
const prodLine = dbEnvText
	.split("\n")
	.map(line => line.trim())
	.find(line => line.startsWith("DATABASE_URL=") && line.includes("dolmsdzbzysewsrimbby"))
if (!prodLine) throw new Error(`qsign-prod DATABASE_URL not found in ${dbEnvPath}`)
process.env.DATABASE_URL = prodLine.replace(/^DATABASE_URL=/, "").replace(/^"|"$/g, "")

const PROJECT_ID = "6bf4b51e-0022-48d7-9163-12472ee70c3e"
const ACT_ID = "f4d15a16-ddfa-44d8-986e-94bd0c0feec1"

async function main() {
	const { env } = await import("../src/config/env.config")
	const { db, dbPool } = await import("../src/common/database/database.client")
	const { qsignDocumentAccess, registryActs } = await import("@repo/db/schema")
	const { and, eq, isNull } = await import("drizzle-orm")
	const { createFileStorageAdapter } = await import(
		"../src/modules/v1/files/file-storage.adapter"
	)
	const { FilesService } = await import("../src/modules/v1/files/files.service")
	const { ScRegistryAdapterService } = await import(
		"../src/services/sc-registry/sc-registry-adapter.service"
	)
	const { writeScUploadOutcome } = await import(
		"../src/modules/v1/registry/lib/sc-reupload-guard"
	)
	const { isScReuploadStatus } = await import(
		"../src/modules/v1/registry/registry.service"
	)

	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}

	const storage = createFileStorageAdapter(env)
	const files = new FilesService(
		storage as never,
		{ isEnabled: () => false, shouldRun: () => false, optimizeUpload: async () => null } as never,
		{} as never,
		undefined
	)
	const sc = new ScRegistryAdapterService()
	if (!sc.isConfigured()) throw new Error("Supreme Court credentials are not configured")

	try {
		const [act] = await db.select().from(registryActs).where(eq(registryActs.id, ACT_ID)).limit(1)
		if (!act) throw new Error(`Act ${ACT_ID} not found`)
		if (!isScReuploadStatus(act.scUploadStatus)) {
			console.log(`Act already ${act.scUploadStatus}; nothing to reupload`)
			return
		}
		const nrn = act.scExternalRef?.split("|")[1]?.trim()
		if (!nrn) throw new Error("NRN missing on scExternalRef")

		const [head] = await db
			.select({
				notarizedFileObjectId: qsignDocumentAccess.notarizedFileObjectId,
				revisionNumber: qsignDocumentAccess.revisionNumber,
			})
			.from(qsignDocumentAccess)
			.where(
				and(
					eq(qsignDocumentAccess.primaryQuicksignProjectId, PROJECT_ID),
					isNull(qsignDocumentAccess.supersededAt)
				)
			)
			.limit(1)
		if (!head) throw new Error("No current access row")

		const bytes = await files.readStoredFileBuffer(head.notarizedFileObjectId)
		const title = act.title.trim() || "notarized_document.pdf"
		const fileName = title.toLowerCase().endsWith(".pdf") ? title : `${title}.pdf`

		console.log({
			actId: act.id,
			entryNumber: act.entryNumber,
			nrn,
			actType: act.actType,
			revisionNumber: head.revisionNumber,
			pdfBytes: bytes.length,
			scUploadStatusBefore: act.scUploadStatus,
		})

		const upload = await sc.uploadActDocument({
			nrn,
			actType: act.actType,
			pdf: { bytes, fileName },
		})
		console.log("upload outcome:", upload)

		const now = new Date()
		const columns =
			upload.status === "uploaded"
				? {
						scUploadStatus: "uploaded" as const,
						scUploadError: null,
						scUploadedAt: now,
						scUploadedFileKeys: upload.fileKeys,
						scStatus: "synced" as const,
						scRejectionReason: null,
					}
				: {
						scUploadStatus: "reupload_failed" as const,
						scUploadError:
							upload.status === "missing_pdf"
								? "The corrected notarized PDF was not available when re-uploading to the Supreme Court."
								: upload.error,
					}

		const written = await writeScUploadOutcome(
			db,
			act,
			{ ...columns, updatedAt: now },
			{ compareAndSwap: true }
		)
		console.log({ written, ...columns })
	} finally {
		await dbPool.end().catch(() => undefined)
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
