/**
 * Local qsign demo rows for docs/qsign/local-setup.md.
 *
 * Refuses a non-local host and NODE_ENV=production. Timestamps are JS Date
 * values. plot_completed_at stays null so field placement still runs.
 * Does not print passwords, keys, or passphrases.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { eq, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { Pool } from "pg"

import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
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
/** Principal personal workspace. The meeting must use this, not the ENP firm. */
const PRINCIPAL_SUB_ORG_ID = "seed-sub-org-principal-one"
const FILE_ID = "local-qsign-file"
const COMMISSION_FILE_ID = "local-qsign-commission-file"
// Session location and presence routes require a UUID appointment id.
const QUICKSIGN_APPOINTMENT_ID = "a1111111-1111-4111-8111-111111111111"
const MEETING_APPOINTMENT_ID = "a2222222-2222-4222-8222-222222222222"
const PROJECT_ID = "local-qsign-project"
const REVIEW_ID = "local-qsign-review"
const STORAGE_KEY = `${SUB_ORG_ID}/local-qsign/deed.pdf`
/** 1×1 PNG. Local demo ledger ink so the certificate can embed a signature. Not a key. */
const LOCAL_LEDGER_SIGNATURE =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
const COMMISSION_KEY = `${SUB_ORG_ID}/local-qsign/commission.pdf`

function storageRoot(): string {
	const configured = process.env.LOCAL_FILE_STORAGE_DIR?.trim()
	if (configured) return path.resolve(configured)
	const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
	return path.join(repoRoot, "apps/backend/.local-storage")
}

async function textPdf(pages: readonly string[]): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	for (const [index, title] of pages.entries()) {
		const page = doc.addPage([612, 792])
		page.drawText(title, { x: 72, y: 720, size: 24, font })
		page.drawText(`Page ${index + 1} of ${pages.length}.`, { x: 72, y: 680, size: 12, font })
	}
	return Buffer.from(await doc.save())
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
	const pdf = await textPdf(["Local deed", "Acknowledgements", "Signatures"])
	const commissionPdf = await textPdf(["Commission certificate"])
	const root = storageRoot()
	const objectPath = path.join(root, "qlegal-documents", STORAGE_KEY)
	const commissionPath = path.join(root, "qlegal-documents", COMMISSION_KEY)
	await mkdir(path.dirname(objectPath), { recursive: true })
	await mkdir(path.dirname(commissionPath), { recursive: true })
	await writeFile(objectPath, pdf)
	await writeFile(`${objectPath}.meta.json`, JSON.stringify({ contentType: "application/pdf" }))
	await writeFile(commissionPath, commissionPdf)
	await writeFile(`${commissionPath}.meta.json`, JSON.stringify({ contentType: "application/pdf" }))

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
				.update(users)
				.set({ termsAcceptedAt: now, updatedAt: now })
				.where(inArray(users.id, [ENP_USER_ID, PRINCIPAL_USER_ID]))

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

			await tx
				.insert(fileObjects)
				.values({
					id: COMMISSION_FILE_ID,
					subOrgId: SUB_ORG_ID,
					ownerUserId: ENP_USER_ID,
					bucket: "qlegal-documents",
					s3Key: COMMISSION_KEY,
					mime: "application/pdf",
					sizeBytes: commissionPdf.length,
					sha256: createHash("sha256").update(commissionPdf).digest("hex"),
					purpose: "enp_commission_certificate",
					virusScanStatus: "skipped",
					createdAt: now,
				})
				.onConflictDoUpdate({
					target: fileObjects.id,
					set: {
						s3Key: COMMISSION_KEY,
						mime: "application/pdf",
						sizeBytes: commissionPdf.length,
						sha256: createHash("sha256").update(commissionPdf).digest("hex"),
						purpose: "enp_commission_certificate",
						virusScanStatus: "skipped",
						deletedAt: null,
					},
				})

			await tx
				.update(enpProfiles)
				.set({
					commissionCertificateFileObjectId: COMMISSION_FILE_ID,
					commissionCertificateStatus: "approved",
					commissionCertificateSubmittedAt: now,
					commissionCertificateReviewedAt: now,
					ledgerSignatureImageData: LOCAL_LEDGER_SIGNATURE,
					ledgerSignatureUpdatedAt: now,
					rollNo: "ROLL-QL-0001",
					rollDate: now,
					npnCommissionNo: "NPN-QL-0001",
					commissionValidUntil: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
					ptrNo: "PTR-QL-0001",
					ptrLocation: "Makati City",
					ptrDate: now,
					ibpNo: "IBP-QL-0001",
					ibpDate: "Dec 18, 2024 (for 2025)",
					ibpChapter: "Makati Chapter",
					mcleStatus: "practicing",
					mcleNo: "MCLE-QL-0001",
					mclePeriod: "2026-2029",
					mcleDate: now,
					ulasCompliance: "N/A",
					notaryAddress: "Reyes Notarial Office, Makati City",
					cityProvince: "Makati City, Metro Manila",
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, ENP_USER_ID))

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
					workspaceSubOrgId: PRINCIPAL_SUB_ORG_ID,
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
						workspaceSubOrgId: PRINCIPAL_SUB_ORG_ID,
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

	reserveRegistryActsTheWayAPaidQuoteDoes()

	console.log(
		`Qsign local demo ready. Project ${PROJECT_ID}, in-person appointment ${QUICKSIGN_APPOINTMENT_ID}, meeting appointment ${MEETING_APPOINTMENT_ID}. plot_completed_at is null. Terms accepted and the ENP commission certificate is approved. Registry acts are reserved by reserveEnbEntriesForPaidQuote. PDF: ${objectPath}`
	)
}

/** Same reservation a paid quote runs. The seed does not insert registry_acts itself. */
function reserveRegistryActsTheWayAPaidQuoteDoes(): void {
	const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
	const script = path.join(repoRoot, "apps/backend/src/scripts/reserve-qsign-local-acts.ts")
	const tsxBin = path.join(repoRoot, "apps/backend/node_modules/.bin/tsx")
	const env = {
		...process.env,
		NODE_ENV: process.env.NODE_ENV === "test" ? "test" : "development",
		CORS_ORIGINS: process.env.CORS_ORIGINS?.trim() || "http://localhost:3001",
		BETTER_AUTH_SECRET:
			process.env.BETTER_AUTH_SECRET?.trim() || "local-qsign-seed-auth-secret-not-for-login",
		BETTER_AUTH_TRUSTED_ORIGINS:
			process.env.BETTER_AUTH_TRUSTED_ORIGINS?.trim() || "http://localhost:3001",
	}
	const result = spawnSync(
		tsxBin,
		["--tsconfig", path.join(repoRoot, "apps/backend/tsconfig.json"), script],
		{ cwd: repoRoot, env, stdio: "inherit" }
	)
	if (result.error) {
		throw new Error(
			`seed:qsign-local could not start registry reservation: ${result.error.message}`
		)
	}
	if (result.status !== 0) {
		throw new Error("seed:qsign-local could not reserve registry acts the way a paid quote does")
	}
}

main().catch(error => {
	const message = error instanceof Error ? error.message : String(error)
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : ""
	console.error(cause ? `${message}\n${cause}` : message)
	process.exit(1)
})
