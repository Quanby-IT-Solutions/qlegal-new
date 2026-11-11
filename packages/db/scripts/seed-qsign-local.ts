/**
 * Local qsign demo rows for docs/qsign/local-setup.md.
 *
 * Refuses a non-local host and NODE_ENV=production. Timestamps are JS Date
 * values. plot_completed_at stays null so field placement still runs.
 * Does not print passwords, keys, or passphrases.
 */
import { createHash } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	fileObjects,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "../src/schema.js"
import { assertSeedDatabaseUrl } from "./assert-disposable-database.js"

const ENP_USER_ID = "seed-user-enp-lawyer"
const PRINCIPAL_USER_ID = "seed-user-principal-one"
const SUB_ORG_ID = "seed-sub-org-enp-lawyer"
const FILE_ID = "local-qsign-file"
const QUICKSIGN_APPOINTMENT_ID = "local-qsign-appointment"
const MEETING_APPOINTMENT_ID = "local-meeting-appointment"
const PROJECT_ID = "local-qsign-project"
const REVIEW_ID = "local-qsign-review"
const STORAGE_KEY = `${SUB_ORG_ID}/local-qsign/deed.pdf`

function storageRoot(): string {
	const configured = process.env.LOCAL_FILE_STORAGE_DIR?.trim()
	if (configured) return path.resolve(configured)
	const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
	return path.join(repoRoot, "apps/backend/.local-storage")
}

function minimalPdf(): Buffer {
	const stream = "BT /F1 24 Tf 72 720 Td (Local deed) Tj ET"
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	]
	let body = "%PDF-1.4\n"
	const offsets = [0]
	for (let index = 0; index < objects.length; index += 1) {
		offsets.push(Buffer.byteLength(body))
		body += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`
	}
	const xrefAt = Buffer.byteLength(body)
	let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
	for (let index = 1; index < offsets.length; index += 1) {
		xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`
	}
	body += `${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`
	return Buffer.from(body)
}

async function main(): Promise<void> {
	if (process.env.NODE_ENV === "production") {
		throw new Error("Refusing to seed a qsign local demo when NODE_ENV is production")
	}
	assertSeedDatabaseUrl(process.env.DATABASE_URL)

	const now = new Date()
	const slots = [
		{ role: "enp" as const, scheduledAt: now.toISOString() },
		{ role: "principal" as const, scheduledAt: now.toISOString() },
	]
	const pdf = minimalPdf()
	const root = storageRoot()
	const objectPath = path.join(root, "qlegal-documents", STORAGE_KEY)
	await mkdir(path.dirname(objectPath), { recursive: true })
	await writeFile(objectPath, pdf)
	await writeFile(`${objectPath}.meta.json`, JSON.stringify({ contentType: "application/pdf" }))

	const pool = new Pool({ connectionString: process.env.DATABASE_URL })
	const db = drizzle({ client: pool })
	try {
		const present = await db
			.select({ id: users.id })
			.from(users)
			.where(inArray(users.id, [ENP_USER_ID, PRINCIPAL_USER_ID]))
		if (present.length !== 2) {
			throw new Error(
				"Seed users are missing. Run `pnpm --filter @repo/db seed` before seed:qsign-local."
			)
		}

		await db.transaction(async tx => {
			await tx
				.insert(fileObjects)
				.values({
					id: FILE_ID,
					subOrgId: SUB_ORG_ID,
					ownerUserId: ENP_USER_ID,
					bucket: "qlegal-documents",
					s3Key: STORAGE_KEY,
					mime: "application/pdf",
					sizeBytes: pdf.length,
					sha256: createHash("sha256").update(pdf).digest("hex"),
					purpose: "qs_original",
					virusScanStatus: "skipped",
					createdAt: now,
				})
				.onConflictDoUpdate({
					target: fileObjects.id,
					set: {
						s3Key: STORAGE_KEY,
						mime: "application/pdf",
						sizeBytes: pdf.length,
						sha256: createHash("sha256").update(pdf).digest("hex"),
						purpose: "qs_original",
						virusScanStatus: "skipped",
						deletedAt: null,
					},
				})

			const appointmentBase = {
				clientUserId: PRINCIPAL_USER_ID,
				enpUserId: ENP_USER_ID,
				workspaceSubOrgId: SUB_ORG_ID,
				status: "confirmed" as const,
				scheduledAt: now,
				durationMinutes: 60,
				notarizationType: "acknowledgment" as const,
				appointmentPurpose: "notarization" as const,
				canStart: true,
				detailsReviewedAt: now,
				expectedSessionSignerCount: 2,
				sessionSignerRoles: ["enp", "principal"] as ("enp" | "principal")[],
				sessionSignerSlots: slots,
				createdAt: now,
				updatedAt: now,
			}
			await tx
				.insert(appointments)
				.values({
					...appointmentBase,
					id: QUICKSIGN_APPOINTMENT_ID,
					title: "Local in-person signing",
					kind: "quicksign",
					sessionMode: "in_person",
				})
				.onConflictDoUpdate({
					target: appointments.id,
					set: {
						status: "confirmed",
						scheduledAt: now,
						sessionMode: "in_person",
						kind: "quicksign",
						canStart: true,
						detailsReviewedAt: now,
						updatedAt: now,
					},
				})
			await tx
				.insert(appointments)
				.values({
					...appointmentBase,
					id: MEETING_APPOINTMENT_ID,
					title: "Local meeting signing",
					kind: "standard",
					sessionMode: "remote",
				})
				.onConflictDoUpdate({
					target: appointments.id,
					set: {
						status: "confirmed",
						scheduledAt: now,
						sessionMode: "remote",
						kind: "standard",
						canStart: true,
						detailsReviewedAt: now,
						updatedAt: now,
					},
				})

			await tx
				.insert(quicksignProjects)
				.values({
					id: PROJECT_ID,
					enpUserId: ENP_USER_ID,
					documentFileObjectId: FILE_ID,
					title: "Local acknowledgment",
					status: "pending_signatures",
					signingMode: "live",
					signingProvider: "qsign",
					appointmentId: QUICKSIGN_APPOINTMENT_ID,
					plotCompletedAt: null,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: quicksignProjects.id,
					set: {
						status: "pending_signatures",
						signingMode: "live",
						signingProvider: "qsign",
						appointmentId: QUICKSIGN_APPOINTMENT_ID,
						plotCompletedAt: null,
						updatedAt: now,
					},
				})

			for (const signer of [
				{
					id: "local-qsign-principal",
					firstName: "Maria",
					lastName: "Santos",
					email: "principal1@qlegal.local",
					role: "principal" as const,
					sequenceOrder: 1,
				},
				{
					id: "local-qsign-notary",
					firstName: "Elena",
					lastName: "Reyes",
					email: "lawyer@qlegal.local",
					role: "notary" as const,
					sequenceOrder: 2,
				},
			]) {
				await tx
					.insert(quicksignSigners)
					.values({
						...signer,
						projectId: PROJECT_ID,
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: quicksignSigners.id,
						set: {
							email: signer.email,
							role: signer.role,
							sequenceOrder: signer.sequenceOrder,
							updatedAt: now,
						},
					})
			}

			await tx
				.insert(documentReviewRequests)
				.values({
					id: REVIEW_ID,
					clientUserId: PRINCIPAL_USER_ID,
					enpUserId: ENP_USER_ID,
					workspaceSubOrgId: SUB_ORG_ID,
					title: "Local acknowledgment",
					notarizationType: "acknowledgment",
					sessionMode: "in_person",
					signingMode: "live",
					status: "approved",
					approvedAppointmentId: QUICKSIGN_APPOINTMENT_ID,
					approvedPath: "quicksign",
					activeQuicksignProjectId: PROJECT_ID,
					detailsReviewedAt: now,
					directEnpUserId: ENP_USER_ID,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: documentReviewRequests.id,
					set: {
						status: "approved",
						sessionMode: "in_person",
						approvedAppointmentId: QUICKSIGN_APPOINTMENT_ID,
						approvedPath: "quicksign",
						activeQuicksignProjectId: PROJECT_ID,
						detailsReviewedAt: now,
						updatedAt: now,
					},
				})

			await tx
				.insert(documentReviewRequestFiles)
				.values({
					reviewRequestId: REVIEW_ID,
					fileObjectId: FILE_ID,
					displayName: "Local deed.pdf",
					documentType: "Acknowledgment",
					notarizationType: "acknowledgment",
					signingMode: "live",
					quicksignProjectId: PROJECT_ID,
					sortOrder: 0,
					createdAt: now,
				})
				.onConflictDoUpdate({
					target: [
						documentReviewRequestFiles.reviewRequestId,
						documentReviewRequestFiles.fileObjectId,
					],
					set: {
						quicksignProjectId: PROJECT_ID,
						displayName: "Local deed.pdf",
					},
				})

			for (const appointmentId of [QUICKSIGN_APPOINTMENT_ID, MEETING_APPOINTMENT_ID]) {
				await tx
					.insert(appointmentDocuments)
					.values({
						appointmentId,
						fileObjectId: FILE_ID,
						displayName: "Local deed.pdf",
						documentType: "Acknowledgment",
						notarizationType: "acknowledgment",
						createdAt: now,
					})
					.onConflictDoNothing()

				for (const signer of [
					{
						id: `${appointmentId}-principal`,
						signerUserId: PRINCIPAL_USER_ID,
						signerRole: "principal" as const,
						signingOrder: 1,
					},
					{
						id: `${appointmentId}-notary`,
						signerUserId: ENP_USER_ID,
						signerRole: "notary" as const,
						signingOrder: 2,
					},
				]) {
					await tx
						.insert(meetingSignatureRequests)
						.values({
							...signer,
							appointmentId,
							documentFileObjectId: FILE_ID,
							status: "pending",
							scheduledAt: now,
							signingProvider: "qsign",
							createdAt: now,
							updatedAt: now,
						})
						.onConflictDoUpdate({
							target: meetingSignatureRequests.id,
							set: {
								status: "pending",
								scheduledAt: now,
								signingProvider: "qsign",
								signedAt: null,
								updatedAt: now,
							},
						})
				}
			}
		})
	} finally {
		await pool.end()
	}

	console.log(
		`Qsign local demo ready. Project ${PROJECT_ID}, in-person appointment ${QUICKSIGN_APPOINTMENT_ID}, meeting appointment ${MEETING_APPOINTMENT_ID}. plot_completed_at is null. PDF: ${objectPath}`
	)
}

main().catch(error => {
	const message = error instanceof Error ? error.message : String(error)
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : ""
	console.error(cause ? `${message}\n${cause}` : message)
	process.exit(1)
})
