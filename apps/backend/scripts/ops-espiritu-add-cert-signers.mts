/**
 * Ops: Espiritu Partnership Agreement — expand notarial cert signers table and
 * issue a corrected notarized PDF (T-015 style) without booting Nest.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/ops-espiritu-add-cert-signers.mts
 */
import { createHash, randomUUID } from "node:crypto"
import { createWriteStream, readFileSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import pg from "pg"
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const QS_ID = "98bba24e-e24b-42cc-abc1-810fcf60a7ca"
const APT_ID = "31b710c8-4f82-4609-adec-1f2e2aed592a"
const ACCESS_ID = "5b38245c-89de-43c1-a0d8-6b120e19cf57"
const DOC_FILE_ID = "a44d8ac8-ee2f-4fd9-9876-fa5b80feffad"
const ACTOR_USER_ID = "CMtHpmmJqdHRC9BDpkb0XuQt9tmVxHN4"
const REASON =
	"Corrected acknowledgment signers table: added pre-signed principal Glen Abellon and witnesses SHEENA MARIZ MAALA and Jude Saberola who were on the QuickSign roster but missing from the sealed certificate."

const AFFIANTS = [
	{
		fullName: "Maria Crisma Editha De Luna Maxwell",
		competentEvidence: {
			idType: "PhilHealth ID",
			idNumber: "15-025171679-1",
			issuedOn: "",
			issuedPlace: "PhilHealth",
		},
	},
	{
		fullName: "Glen Gacusana Abellon",
		competentEvidence: {
			idType: "LTO Driver's License",
			idNumber: "A11-02-006559",
			issuedOn: "",
			issuedPlace: "LTO",
		},
	},
	{
		fullName: "SHEENA MARIZ BENDOY MAALA",
		competentEvidence: {
			idType: "Philippine Passport",
			idNumber: "P0643641C",
			issuedOn: "2022-06-23",
			issuedPlace: "DFA",
		},
	},
	{
		fullName: "Jude Paje Saberola",
		competentEvidence: {
			idType: "LTO Driver's License",
			idNumber: "E08-20-001794",
			issuedOn: "",
			issuedPlace: "LTO",
		},
	},
] as const

const MSR_ROWS = [
	{ userId: "CsHVCmrLwr53uAPoWTqZpsNPn9TuMvEn", role: "principal", order: 1 },
	{ userId: "BIpowt5S2rK9g3KjBRIGzFSP1K1CcHzj", role: "principal", order: 3 },
	{ userId: "LZPObWUXPgfUG4RfWYhbvpXUmmGttcSk", role: "witness", order: 4 },
	{ userId: "gKcdl9TMx2QIEtODQbLFQeDuGD3y2tmQ", role: "witness", order: 5 },
] as const

function parseEnv(text: string) {
	const out: Record<string, string> = {}
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim()
		if (!line || line.startsWith("#")) continue
		const i = line.indexOf("=")
		if (i < 0) continue
		let v = line.slice(i + 1).trim()
		if (
			(v.startsWith('"') && v.endsWith('"')) ||
			(v.startsWith("'") && v.endsWith("'"))
		) {
			v = v.slice(1, -1)
		}
		out[line.slice(0, i).trim()] = v
	}
	return out
}

function resolveProdDatabaseUrl(envText: string): string {
	for (const raw of envText.split(/\r?\n/)) {
		if (raw.includes("dolmsdzbzysewsrimbby") && raw.includes("DATABASE_URL=")) {
			return raw
				.replace(/^\s*#\s*/, "")
				.replace(/^DATABASE_URL=/, "")
				.replace(/^"|"$/g, "")
				.trim()
		}
	}
	throw new Error("Prod DATABASE_URL (dolmsdz) not found in .env")
}

function makeS3(env: Record<string, string>) {
	return new S3Client({
		region: env.S3_REGION || "ap-southeast-1",
		credentials: {
			accessKeyId: env.S3_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID,
			secretAccessKey: env.S3_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY,
		},
	})
}

function physicalKey(logicalBucket: string, s3Key: string) {
	return s3Key.startsWith(`${logicalBucket}/`) ? s3Key : `${logicalBucket}/${s3Key}`
}

async function s3Get(
	s3: S3Client,
	env: Record<string, string>,
	logicalBucket: string,
	s3Key: string
): Promise<Buffer> {
	const physicalBucket = (env.S3_BUCKET_NAME || logicalBucket).trim()
	const key = physicalKey(logicalBucket, s3Key)
	const resp = await s3.send(new GetObjectCommand({ Bucket: physicalBucket, Key: key }))
	const chunks: Buffer[] = []
	const body = resp.Body instanceof Readable ? resp.Body : Readable.fromWeb(resp.Body as never)
	for await (const chunk of body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
	return Buffer.concat(chunks)
}

async function s3Put(
	s3: S3Client,
	env: Record<string, string>,
	logicalBucket: string,
	s3Key: string,
	body: Buffer
) {
	const physicalBucket = (env.S3_BUCKET_NAME || logicalBucket).trim()
	const key = physicalKey(logicalBucket, s3Key)
	await s3.send(
		new PutObjectCommand({
			Bucket: physicalBucket,
			Key: key,
			Body: body,
			ContentType: "application/pdf",
		})
	)
	return { physicalBucket, key }
}


async function main() {
	const envText = readFileSync(resolve(__dirname, "../.env"), "utf8")
	const env = parseEnv(envText)
	const prodUrl = resolveProdDatabaseUrl(envText)
	process.env.DATABASE_URL = prodUrl

	const pool = new pg.Pool({
		connectionString: prodUrl.replace(":5432/", ":6543/"),
		ssl: { rejectUnauthorized: false },
		max: 3,
	})
	const s3 = makeS3(env)

	try {
		// --- expand snapshot + MSR ---
		const snapRes = await pool.query(
			`select render_input, layout_version, field_text_rendered, seal_cards, text_overlays, notarized_at
			 from qsign_render_snapshots where access_id = $1`,
			[ACCESS_ID]
		)
		if (!snapRes.rows[0]) throw new Error("Snapshot missing")
		const renderInput =
			typeof snapRes.rows[0].render_input === "string"
				? JSON.parse(snapRes.rows[0].render_input)
				: structuredClone(snapRes.rows[0].render_input)
		renderInput.affiants = AFFIANTS.map(a => structuredClone(a))
		await pool.query(
			`update qsign_render_snapshots
			 set render_input = $2::jsonb, signer_count = $3
			 where access_id = $1`,
			[ACCESS_ID, JSON.stringify(renderInput), AFFIANTS.length]
		)
		console.log(
			JSON.stringify({
				event: "snapshot_expanded",
				signerCount: AFFIANTS.length,
				names: AFFIANTS.map(a => a.fullName),
			})
		)

		const now = new Date()
		for (const row of MSR_ROWS) {
			const existing = await pool.query(
				`select id from meeting_signature_requests
				 where appointment_id = $1 and document_file_object_id = $2 and signer_user_id = $3
				 limit 1`,
				[APT_ID, DOC_FILE_ID, row.userId]
			)
			if (existing.rows[0]) {
				await pool.query(
					`update meeting_signature_requests
					 set signer_role = $2, signing_order = $3, status = 'signed',
					     signed_at = coalesce(signed_at, $4), updated_at = $4, signing_provider = 'qsign'
					 where id = $1`,
					[existing.rows[0].id, row.role, row.order, now]
				)
			} else {
				await pool.query(
					`insert into meeting_signature_requests
					 (id, appointment_id, document_file_object_id, signer_user_id, signer_role,
					  signing_order, status, signed_at, created_at, updated_at, signing_provider)
					 values ($1,$2,$3,$4,$5,$6,'signed',$7,$7,$7,'qsign')`,
					[randomUUID(), APT_ID, DOC_FILE_ID, row.userId, row.role, row.order, now]
				)
			}
		}
		console.log(JSON.stringify({ event: "msr_backfilled", count: MSR_ROWS.length }))

		// --- load access / project / original file ---
		const meta = await pool.query(
			`select qa.id as access_id, qa.verification_code, qa.notarized_file_object_id,
			        qa.password_hash, qa.password_ciphertext, qa.enp_user_id, qa.sha256 as old_sha,
			        qa.revision_number, qa.root_access_id, qa.appointment_id, qa.document_file_object_id,
			        qa.verifier_view_mode, qa.verifier_view_expires_at, qa.verifier_view_changed_at,
			        qa.verifier_view_changed_by_user_id,
			        qs.id as project_id, qs.title, qs.enp_user_id as project_enp,
			        qs.document_file_object_id as doc_file_id, qs.signing_mode, qs.appointment_id as qs_apt,
			        fo.bucket as doc_bucket, fo.s3_key as doc_key, fo.sha256 as doc_sha,
			        fo.sub_org_id, fo.owner_user_id
			 from qsign_document_access qa
			 join quicksign_projects qs on qs.id = qa.primary_quicksign_project_id
			 join file_objects fo on fo.id = qs.document_file_object_id
			 where qa.id = $1`,
			[ACCESS_ID]
		)
		const row = meta.rows[0]
		if (!row) throw new Error("Access/project not found")

		const originalPdf = await s3Get(s3, env, row.doc_bucket, row.doc_key)
		console.log(JSON.stringify({ event: "original_loaded", bytes: originalPdf.length }))

		// Dynamic imports after DATABASE_URL is set so drizzle client picks prod.
		const { sanitizePdfBytes } = await import("../src/common/signing/sanitize-pdf.js")
		const {
			composeQsignUnsignedPackage,
			sealRevisionPackage,
			revisionSealReason,
			loadNotaryCertificateSignatureInk,
			withNotaryCertificateInk,
		} = await import("../src/modules/v1/qsign-signing/qsign-notarize-package.js")
		const { loadSealInk } = await import("../src/modules/v1/qsign-signing/qsign-seal-ink.js")
		const { generateVerificationCode } = await import("@repo/notarial-pdf")
		const { parseRenderInput, serializeRenderInput } = await import(
			"../src/modules/v1/notarized-revisions/lib/render-snapshot.js"
		)
		const { db } = await import("../src/common/database/database.client.js")

		const sanitized = await sanitizePdfBytes(originalPdf, "complete")
		const scope = {
			kind: "meeting" as const,
			appointmentId: row.appointment_id || APT_ID,
			documentFileObjectId: row.document_file_object_id || DOC_FILE_ID,
		}
		const project = {
			id: row.project_id,
			documentFileObjectId: row.doc_file_id,
			signingMode: row.signing_mode,
		}

		const { inkWithText, ceremonyNotaryInk, footerNote } = await db.transaction(async tx => {
			const [inkWithTextInner, ceremony, note] = await Promise.all([
				loadSealInk(tx, scope, project, { includeTextFields: true }),
				loadNotaryCertificateSignatureInk(tx, scope),
				(async () => {
					try {
						const { notarizedFooterNoteFor } = await import(
							"../src/modules/v1/qsign-signing/qsign-footer-note.js"
						)
						return await notarizedFooterNoteFor(tx, row.appointment_id || APT_ID)
					} catch {
						return undefined
					}
				})(),
			])
			return {
				inkWithText: inkWithTextInner,
				ceremonyNotaryInk: ceremony,
				footerNote: note,
			}
		})

		const parsedInput = parseRenderInput({
			...renderInput,
			affiants: AFFIANTS.map(a => structuredClone(a)),
		})
		const sealedInput = withNotaryCertificateInk(parsedInput, ceremonyNotaryInk)
		const layoutVersion = Number(snapRes.rows[0].layout_version) || 11
		const verificationCode = generateVerificationCode()
		const maxRev = await pool.query(
			`select coalesce(max(revision_number), 0)::int as n
			 from notarized_document_revisions
			 where primary_quicksign_project_id = $1`,
			[QS_ID]
		)
		const revisionNumber = Math.max(Number(row.revision_number) || 0, Number(maxRev.rows[0]?.n) || 0) + 1

		const { revisionNoticeText } = await import(
			"../src/modules/v1/notarized-revisions/lib/revision-composer.js"
		)
		const notice = revisionNoticeText({
			revisionNumber,
			issuedAt: now,
			supersededCode: row.verification_code,
		})

		const composed = await composeQsignUnsignedPackage({
			originalPdf: sanitized,
			preSanitized: true,
			signatures: inkWithText,
			renderInput: sealedInput,
			layoutVersion,
			verificationCode,
			revisionNotice: notice,
			...(footerNote?.length ? { footerNote } : {}),
		})
		console.log(
			JSON.stringify({
				event: "composed",
				bytes: composed.bytes.length,
				certificatePages: composed.certificatePages,
			})
		)

		const sealed = await sealRevisionPackage({
			bytes: composed.bytes,
			orgSeal: null,
			reason: revisionSealReason(revisionNumber, row.verification_code),
			pdfa: null,
		})
		const pdfBytes = Buffer.from(sealed.bytes)
		const sha256 = createHash("sha256").update(pdfBytes).digest("hex")
		console.log(
			JSON.stringify({
				event: "sealed",
				bytes: pdfBytes.length,
				sha256,
				platformSealed: sealed.platformSealed,
			})
		)

		// --- store new file object ---
		const newFileId = randomUUID()
		const newAccessId = randomUUID()
		const s3Key = `QuanbyLegal/Mark Espiritu/Atty. MARK LEE ESPIRITU/documents/notarized/${newFileId}/Partnership_Agreement_-_NGSI_Quanby_Legal_signed_v2_CORRECTED_r${revisionNumber}.pdf`
		await s3Put(s3, env, "qlegal-documents", s3Key, pdfBytes)
		await pool.query(
			`insert into file_objects
			 (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose, created_at, virus_scan_status)
			 values ($1,$2,$3,'qlegal-documents',$4,'application/pdf',$5,$6,'qs_signed',$7,'skipped')`,
			[newFileId, row.sub_org_id, row.project_enp, s3Key, pdfBytes.length, sha256, now]
		)

		const revisionId = randomUUID()
		const overridesJson = JSON.stringify({
			affiants: [
				{
					index: 1,
					fullName: "Glen Gacusana Abellon",
					idType: "LTO Driver's License",
					idNumber: "A11-02-006559",
					issuedPlace: "LTO",
				},
			],
			sealCards: snapRes.rows[0].seal_cards ?? {},
			textOverlays: snapRes.rows[0].text_overlays ?? [],
		})
		const diffJson = JSON.stringify({
			affiants: [
				{ index: 1, field: "issuedPlace", before: "", after: "LTO" },
				{ index: 1, field: "fullName", before: "", after: "Glen Gacusana Abellon" },
				{ index: 2, field: "fullName", before: "", after: "SHEENA MARIZ BENDOY MAALA" },
				{ index: 3, field: "fullName", before: "", after: "Jude Paje Saberola" },
			],
			sealCards: [],
			textOverlays: { added: 0, removed: 0, changed: 0 },
			system: [{ field: "signerCount", before: "1", after: "4" }],
		})

		await pool.query(
			`insert into qsign_document_access
			 (id, verification_code, notarized_file_object_id, primary_quicksign_project_id,
			  appointment_id, document_file_object_id, enp_user_id, sha256, password_hash,
			  password_ciphertext, sealed_at, revision_number, root_access_id,
			  verifier_view_mode, verifier_view_expires_at, verifier_view_changed_at,
			  verifier_view_changed_by_user_id, created_at)
			 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$11)`,
			[
				newAccessId,
				verificationCode,
				newFileId,
				QS_ID,
				row.appointment_id,
				row.document_file_object_id,
				row.enp_user_id,
				sha256,
				row.password_hash,
				row.password_ciphertext,
				now,
				revisionNumber,
				row.root_access_id ?? ACCESS_ID,
				row.verifier_view_mode,
				row.verifier_view_expires_at,
				row.verifier_view_changed_at,
				row.verifier_view_changed_by_user_id,
			]
		)

		await pool.query(
			`insert into qsign_render_snapshots
			 (access_id, primary_quicksign_project_id, source, render_input, layout_version,
			  signer_count, notarized_at, seal_cards, text_overlays, field_text_rendered)
			 values ($1,$2,'revision',$3::jsonb,$4,$5,$6,$7::jsonb,$8::jsonb,$9)`,
			[
				newAccessId,
				QS_ID,
				JSON.stringify(serializeRenderInput(sealedInput)),
				layoutVersion,
				AFFIANTS.length,
				sealedInput.notarizedAt,
				JSON.stringify(snapRes.rows[0].seal_cards ?? {}),
				JSON.stringify(snapRes.rows[0].text_overlays ?? []),
				Boolean(snapRes.rows[0].field_text_rendered),
			]
		)

		await pool.query(
			`insert into notarized_document_revisions
			 (id, primary_quicksign_project_id, base_access_id, revision_number, status, draft_version,
			  overrides, reason, created_by_user_id, published_by_user_id, published_at,
			  result_access_id, result_file_object_id, result_sha256, platform_sealed, pades_level,
			  created_at, updated_at, diff)
			 values ($1,$2,$3,$4,'published',2,$5::jsonb,$6,$7,$7,$8,$9,$10,$11,$12,$13,$8,$8,$14::jsonb)`,
			[
				revisionId,
				QS_ID,
				ACCESS_ID,
				revisionNumber,
				overridesJson,
				REASON,
				ACTOR_USER_ID,
				now,
				newAccessId,
				newFileId,
				sha256,
				sealed.platformSealed,
				sealed.padesLevel,
				diffJson,
			]
		)

		await pool.query(
			`update qsign_document_access
			 set superseded_at = $2, superseded_by_access_id = $3, supersede_reason = $4
			 where id = $1`,
			[ACCESS_ID, now, newAccessId, REASON]
		)

		await pool.query(
			`update quicksign_projects
			 set notarized_file_object_id = $2, notarized_pdf_sha256 = $3,
			     current_revision_number = $4, revised_at = $5, updated_at = $5
			 where id = $1`,
			[QS_ID, newFileId, sha256, revisionNumber, now]
		)

		console.log(
			JSON.stringify({
				event: "published",
				accessId: newAccessId,
				revisionNumber,
				verificationCode,
				fileObjectId: newFileId,
				sha256,
			})
		)

		const outPath =
			"C:/Users/Christian/Downloads/Partnership_Agreement_NGSI_Quanby_Legal_signed_v2_NOTARIZED_CORRECTED.pdf"
		await pipeline(Readable.from(pdfBytes), createWriteStream(outPath))
		console.log(
			JSON.stringify({
				event: "saved_download",
				outPath,
				bytes: statSync(outPath).size,
			})
		)
	} finally {
		await pool.end()
		try {
			const { dbPool } = await import("../src/common/database/database.client.js")
			await dbPool?.end?.()
		} catch {
			/* ignore */
		}
	}
}

main().catch(error => {
	console.error(error instanceof Error ? error.stack || error.message : error)
	process.exitCode = 1
})
