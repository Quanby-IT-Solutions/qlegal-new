/**
 * One-off: Issue corrected copy to restore Matysek ID issuance date to rev-1 content
 * (19 April 2018). Keeps MALWINA MARIA MATYSEK. Undoes the mistaken 2028 change.
 *
 * From apps/backend:
 *   node --import tsx scripts/issue-matysek-issuedon-correction.ts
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
process.env.QSIGN_DOCUMENT_REVISIONS_ENABLED = "true"

const PROJECT_ID = "6bf4b51e-0022-48d7-9163-12472ee70c3e"
const ACTOR = { userId: "dev-user-super-admin", role: "super_admin" as const }
const EXPECTED_NAME = "MALWINA MARIA MATYSEK"
/** Match rev 1 certificate content (undo mistaken 2028). */
const CORRECT_ISSUED_ON = "2018-04-19"
const REASON =
	"Restore ID date of issuance to 19 April 2018 (undo mistaken 2028 correction; match rev 1)."

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))

	const { createHash: nodeHash } = await import("node:crypto")
	const { canonicalRevisionDiffJson } = await import("@repo/contracts")
	const { env } = await import("../src/config/env.config")
	const { dbPool } = await import("../src/common/database/database.client")
	const { createFileStorageAdapter } = await import(
		"../src/modules/v1/files/file-storage.adapter"
	)
	const { FilesService } = await import("../src/modules/v1/files/files.service")
	const { NotarizedRevisionsService } = await import(
		"../src/modules/v1/notarized-revisions/notarized-revisions.service"
	)

	const storage = createFileStorageAdapter(env)
	const files = new FilesService(
		storage as never,
		{
			isEnabled: () => false,
			shouldRun: () => false,
			optimizeUpload: async () => null,
		} as never,
		{} as never,
		undefined
	)

	const scReuploadIds: string[] = []
	const registryStub = {
		reuploadCorrectedActDocuments: async (ids: string[]) => {
			scReuploadIds.push(...ids)
			console.log("SC reupload kicked for acts:", ids.join(", "))
		},
	}
	const accessLogStub = { append: async () => undefined }
	const deliveryStub = { schedule: (id: string) => console.log("delivery scheduled", id) }

	const svc = new NotarizedRevisionsService(
		files,
		registryStub as never,
		accessLogStub as never,
		deliveryStub as never,
		null
	)

	function diffHash(diff: unknown): string {
		return nodeHash("sha256")
			.update(canonicalRevisionDiffJson(diff as never), "utf8")
			.digest("hex")
	}

	try {
		const draft = await svc.createDraft(PROJECT_ID, ACTOR)
		console.log(
			`draft ${draft.revisionId} rev#${draft.revisionNumber} v${draft.draftVersion} (${draft.status})`
		)

		const editor = await svc.getEditorState(draft.revisionId, ACTOR)
		const affiant = editor.affiants[0]
		if (!affiant) throw new Error("No affiant rows on base snapshot")
		console.log({
			fullName: affiant.fullName,
			issuedOn: affiant.issuedOn,
			idNumber: affiant.idNumber,
		})
		if (affiant.fullName !== EXPECTED_NAME) {
			throw new Error(
				`Expected base name ${EXPECTED_NAME}, got ${affiant.fullName} — aborting so we do not lose the name fix`
			)
		}
		if (affiant.issuedOn === CORRECT_ISSUED_ON) {
			console.log("issuedOn already 2018-04-19 — discarding unused draft")
			await svc.discardDraft(
				{ revisionId: draft.revisionId, draftVersion: editor.draftVersion },
				ACTOR
			)
			return
		}

		const saved = await svc.saveDraft(
			{
				revisionId: draft.revisionId,
				draftVersion: editor.draftVersion,
				overrides: {
					affiants: [{ index: 0, issuedOn: CORRECT_ISSUED_ON }],
					sealCards: editor.overrides.sealCards,
					textOverlays: editor.overrides.textOverlays,
					includeTextFields: editor.overrides.includeTextFields,
					certificate: editor.overrides.certificate,
				},
			},
			ACTOR
		)
		console.log(`saved draftVersion=${saved.draftVersion}`)
		console.log(`diff affiants: ${JSON.stringify(saved.diff.affiants)}`)

		const published = await svc.publish(
			{
				revisionId: draft.revisionId,
				draftVersion: saved.draftVersion,
				reason: REASON,
				expectedBaseAccessId: editor.baseAccessId,
				confirmDiffHash: diffHash(saved.diff),
			},
			ACTOR
		)
		console.log(JSON.stringify({ ...published, scReuploadIds }, null, 2))
	} finally {
		await dbPool.end().catch(() => undefined)
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
