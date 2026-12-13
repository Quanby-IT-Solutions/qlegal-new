/**
 * Verify Matysek corrected copy surfaces after issue-matysek-name-correction.ts.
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
const NEW_ACCESS_ID = "fb022171-ac64-44df-948b-7a22129803ba"

async function main() {
	const { env } = await import("../src/config/env.config")
	const { db, dbPool } = await import("../src/common/database/database.client")
	const {
		qsignDocumentAccess,
		quicksignProjects,
		registryActs,
		notarizedDocumentRevisions,
	} = await import("@repo/db/schema")
	const { eq, desc } = await import("drizzle-orm")
	const { createFileStorageAdapter } = await import(
		"../src/modules/v1/files/file-storage.adapter"
	)
	const { FilesService } = await import("../src/modules/v1/files/files.service")
	const { measurePdfStyleAllPages } = await import("@repo/notarial-pdf/testing")
	const formatCode = (raw: string) =>
		raw.length === 10 ? `QS-${raw.slice(0, 5)}-${raw.slice(5)}` : raw

	const storage = createFileStorageAdapter(env)
	const files = new FilesService(
		storage as never,
		{ isEnabled: () => false, shouldRun: () => false, optimizeUpload: async () => null } as never,
		{} as never,
		undefined
	)

	try {
		const [project] = await db
			.select({
				id: quicksignProjects.id,
				title: quicksignProjects.title,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, PROJECT_ID))
			.limit(1)

		const accessRows = await db
			.select({
				id: qsignDocumentAccess.id,
				verificationCode: qsignDocumentAccess.verificationCode,
				revisionNumber: qsignDocumentAccess.revisionNumber,
				supersededAt: qsignDocumentAccess.supersededAt,
				notarizedFileObjectId: qsignDocumentAccess.notarizedFileObjectId,
				sha256: qsignDocumentAccess.sha256,
			})
			.from(qsignDocumentAccess)
			.where(eq(qsignDocumentAccess.primaryQuicksignProjectId, PROJECT_ID))
			.orderBy(desc(qsignDocumentAccess.revisionNumber))

		const [act] = await db
			.select({
				id: registryActs.id,
				entryNumber: registryActs.entryNumber,
				parties: registryActs.parties,
				scUploadStatus: registryActs.scUploadStatus,
				scStatus: registryActs.scStatus,
				description: registryActs.description,
			})
			.from(registryActs)
			.where(eq(registryActs.id, ACT_ID))
			.limit(1)

		const revisions = await db
			.select({
				id: notarizedDocumentRevisions.id,
				status: notarizedDocumentRevisions.status,
				revisionNumber: notarizedDocumentRevisions.revisionNumber,
				reason: notarizedDocumentRevisions.reason,
			})
			.from(notarizedDocumentRevisions)
			.where(eq(notarizedDocumentRevisions.primaryQuicksignProjectId, PROJECT_ID))

		console.log("--- access versions ---")
		for (const row of accessRows) {
			console.log({
				id: row.id,
				code: formatCode(row.verificationCode),
				revisionNumber: row.revisionNumber,
				superseded: Boolean(row.supersededAt),
				isHead: row.id === NEW_ACCESS_ID,
				notarizedFileObjectId: row.notarizedFileObjectId,
				sha256: row.sha256,
			})
		}

		console.log("--- revision rows ---")
		console.log(JSON.stringify(revisions, null, 2))

		console.log("--- ENB act ---")
		const parties = act?.parties
		console.log({
			entryNumber: act?.entryNumber,
			scUploadStatus: act?.scUploadStatus,
			scStatus: act?.scStatus,
			parties,
			hasDoubleMaria: JSON.stringify(parties ?? null).includes("MARIA MARIA"),
		})

		const head = accessRows.find(r => !r.supersededAt) ?? accessRows[0]
		const fileId = head?.notarizedFileObjectId ?? project?.notarizedFileObjectId
		if (!fileId) throw new Error("No notarized file id on head access/project")

		const pdf = await files.readStoredFileBuffer(fileId)
		const pages = await measurePdfStyleAllPages(new Uint8Array(pdf))
		const allText = pages
			.flatMap(page => page.runs.map(run => run.text))
			.join(" ")
			.replace(/\s+/g, " ")
		const certText = pages
			.at(-1)!
			.runs.map(run => run.text)
			.join(" ")
			.replace(/\s+/g, " ")

		const nameIdx = allText.indexOf("MALWINA")
		const dateIdx = Math.max(certText.indexOf("19 April"), allText.indexOf("19 April"))
		console.log("--- PDF text checks ---")
		console.log({
			fileId,
			bytes: pdf.length,
			pageCount: pages.length,
			hasDoubleMaria: allText.includes("MARIA MARIA"),
			hasCorrectName: allText.includes("MALWINA MARIA MATYSEK"),
			certHasDoubleMaria: certText.includes("MARIA MARIA"),
			certHasCorrectName: certText.includes("MALWINA MARIA MATYSEK"),
			hasIssuedOn2018: allText.includes("19 April 2018") || certText.includes("19 April 2018"),
			hasIssuedOn2028: allText.includes("19 April 2028") || certText.includes("19 April 2028"),
			nameSnippet:
				nameIdx >= 0
					? allText.slice(Math.max(0, nameIdx - 10), nameIdx + 50)
					: allText.slice(0, 120),
			dateSnippet:
				dateIdx >= 0
					? (certText.includes("19 April") ? certText : allText).slice(
							Math.max(0, dateIdx - 5),
							dateIdx + 40
						)
					: null,
		})
	} finally {
		await dbPool.end().catch(() => undefined)
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
