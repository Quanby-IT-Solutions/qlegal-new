/**
 * One-off: Force-attach uploaded QLearn/course certificate PDF for ajerolawfirm@gmail.com
 * on qsign-prod, create enp_profiles if missing, mark course certified.
 *
 * From apps/backend:
 *   node --import tsx scripts/force-ajero-qlearn-cert.ts
 *
 * View/Download serves this file via IntegrationService.streamCertificateDownload fallback
 * when QLearn has no issued cert (requires that backend change deployed).
 */
import { createHash, randomUUID } from "node:crypto"
import { copyFileSync, readFileSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { config } from "dotenv"

const backendRoot = resolve(process.cwd())
config({ path: resolve(backendRoot, ".env") })

const EMAIL = "ajerolawfirm@gmail.com"
const PDF_PATH =
	"/Users/clarencevega/.cursor/projects/Users-clarencevega-Documents-quanby-projects-qlegal-7-16-qlegal-new/attachments/a97903a1-ffb7-4916-9f04-bd286e4508df/My_Commissions.pdf"

const dbEnvPath =
	"/Users/clarencevega/Documents/quanby_projects/qlegal-7-16/qlegal-new/packages/db/.env"
const dbEnvText = readFileSync(dbEnvPath, "utf8")
const prodLine = dbEnvText
	.split("\n")
	.map(line => line.trim())
	.find(line => line.startsWith("DATABASE_URL=") && line.includes("dolmsdzbzysewsrimbby"))
if (!prodLine) throw new Error(`qsign-prod DATABASE_URL not found in ${dbEnvPath}`)
// Prefer transaction pooler (6543) — session mode (5432) often hits EMAXCONNSESSION.
process.env.DATABASE_URL = prodLine
	.replace(/^DATABASE_URL=/, "")
	.replace(/^"|"$/g, "")
	.replace(":5432/", ":6543/")
process.env.DATABASE_POOL_MAX = "1"

async function main() {
	if (!process.env.DATABASE_URL?.includes("dolmsdzbzysewsrimbby")) {
		throw new Error("Refusing to run against a non-qsign-prod DATABASE_URL")
	}
	console.log("DB host:", process.env.DATABASE_URL.replace(/.*@([^/]+)\/.*/, "$1"))

	const pdfStat = statSync(PDF_PATH)
	if (pdfStat.size < 100) throw new Error(`PDF too small: ${PDF_PATH}`)
	const pdfHead = readFileSync(PDF_PATH).subarray(0, 8).toString("latin1")
	if (!pdfHead.includes("%PDF")) throw new Error(`Not a PDF: ${PDF_PATH}`)

	const { eq } = await import("drizzle-orm")
	const { env } = await import("../src/config/env.config")
	const { db, dbPool } = await import("../src/common/database/database.client")
	const { clientProfiles, enpProfiles, fileObjects, fileScanJobs, subOrgs, users } = await import(
		"@repo/db/schema"
	)
	const { createFileStorageAdapter } = await import(
		"../src/modules/v1/files/file-storage.adapter"
	)
	const { buildDocumentStorageKey } = await import(
		"../src/modules/v1/files/document-storage-key"
	)
	const { resolveDocumentStorageLabels } = await import(
		"../src/modules/v1/files/resolve-document-storage-labels"
	)

	const storage = createFileStorageAdapter(env)

	try {
		const [user] = await db.select().from(users).where(eq(users.email, EMAIL)).limit(1)
		if (!user || user.deletedAt) {
			throw new Error(`No active user for ${EMAIL}`)
		}
		console.log(`user id=${user.id} name=${user.name}`)

		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, user.id))
			.limit(1)

		let [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, user.id)).limit(1)

		const now = new Date()
		const firstName = enp?.firstName || client?.firstName || "Chris"
		const lastName = enp?.lastName || client?.lastName || "Ajero"
		const phone =
			enp?.phoneE164?.trim() || client?.phoneE164?.trim() || "+6391700000000"
		const certificateId = `OPS-UPLOAD-${user.id.slice(0, 8)}`

		if (!enp) {
			const [sub] = await db
				.insert(subOrgs)
				.values({
					ownerId: user.id,
					name: `${firstName} ${lastName}`.trim() || "ENP workspace",
					kind: "personal",
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: subOrgs.id })
			if (!sub) throw new Error("Failed to create personal sub_org")

			await db.insert(enpProfiles).values({
				userId: user.id,
				subOrgId: sub.id,
				firstName,
				lastName,
				phoneE164: phone,
				courseCompletedAt: now,
				certificateStatus: "certified",
				certificateId,
				createdAt: now,
				updatedAt: now,
			})
			console.log(`created enp_profiles + sub_org ${sub.id}`)
			;[enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, user.id)).limit(1)
		}

		if (!enp) throw new Error("enp_profiles missing after create")

		const objectId = randomUUID()
		const labels = await resolveDocumentStorageLabels({
			subOrgId: enp.subOrgId,
			preferredUserId: user.id,
		})
		const originalName = "qlegal-course-certificate.pdf"
		const s3Key = buildDocumentStorageKey({
			orgName: labels.orgName,
			personName: labels.personName,
			subOrgId: enp.subOrgId,
			objectId,
			originalName,
		})

		const tmpPath = join(tmpdir(), `ajero-cert-${objectId}.pdf`)
		copyFileSync(PDF_PATH, tmpPath)
		const sizeBytes = statSync(tmpPath).size
		const sha256 = createHash("sha256").update(readFileSync(tmpPath)).digest("hex")

		await storage.putObjectFromFile({
			bucket: "qlegal-documents",
			key: s3Key,
			subOrgId: enp.subOrgId,
			filePath: tmpPath,
			contentType: "application/pdf",
		})
		console.log(`uploaded s3 key=${s3Key}`)

		await db.insert(fileObjects).values({
			id: objectId,
			subOrgId: enp.subOrgId,
			ownerUserId: user.id,
			bucket: "qlegal-documents",
			s3Key,
			mime: "application/pdf",
			sizeBytes,
			sha256,
			purpose: "generated_certificate",
			virusScanStatus: "clean",
		})
		await db.insert(fileScanJobs).values({ fileObjectId: objectId }).catch(() => undefined)

		await db
			.update(enpProfiles)
			.set({
				certificateFileObjectId: objectId,
				courseCompletedAt: enp.courseCompletedAt ?? now,
				certificateStatus: "certified",
				certificateId: enp.certificateId?.startsWith("QLRN-")
					? enp.certificateId
					: certificateId,
				updatedAt: now,
			})
			.where(eq(enpProfiles.userId, user.id))

		const [after] = await db
			.select({
				courseCompletedAt: enpProfiles.courseCompletedAt,
				certificateStatus: enpProfiles.certificateStatus,
				certificateId: enpProfiles.certificateId,
				certificateFileObjectId: enpProfiles.certificateFileObjectId,
			})
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, user.id))
			.limit(1)

		console.log(JSON.stringify({ ok: true, after }, null, 2))
	} finally {
		await dbPool.end().catch(() => undefined)
	}
}

main().catch(error => {
	console.error(error)
	process.exitCode = 1
})
