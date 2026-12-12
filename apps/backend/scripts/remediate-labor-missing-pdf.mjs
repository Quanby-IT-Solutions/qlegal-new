#!/usr/bin/env node
/**
 * One-off: upload sealed PDF for Labor entry 17-013-11-2026 to SC, then mark synced/uploaded.
 *
 * From apps/backend:
 *   DATABASE_URL="<qsign-prod>" node scripts/remediate-labor-missing-pdf.mjs
 */
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { config } from "dotenv"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const ACT_ID = "8d4d42fe-e827-42d5-b869-fba624723b89"

function reqEnv(name) {
	const v = process.env[name]?.trim()
	if (!v) {
		console.error(`Missing ${name}`)
		process.exit(1)
	}
	return v
}

function mapActType(actType) {
	const key = String(actType || "")
		.trim()
		.toLowerCase()
		.replace(/\s+/g, "_")
	const map = {
		acknowledgment: "acknowledgments",
		acknowledgements: "acknowledgments",
		acknowledgments: "acknowledgments",
		jurat: "jurats",
		jurats: "jurats",
		oath: "oaths and affirmations",
		certification: "copy certifications",
		signature_witnessing: "signature witnessing",
	}
	return map[key] ?? "acknowledgments"
}

function resolvePhysicalLocation(logicalBucket, key) {
	const physical = process.env.S3_BUCKET_NAME?.trim()
	if (!physical) return { bucket: logicalBucket, key }
	return { bucket: physical, key: `${logicalBucket}/${key}` }
}

async function streamToBuffer(body) {
	if (!body) throw new Error("Empty S3 body")
	if (Buffer.isBuffer(body)) return body
	if (body instanceof Uint8Array) return Buffer.from(body)
	const chunks = []
	for await (const chunk of body) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
	}
	return Buffer.concat(chunks)
}

async function getIdToken() {
	const res = await fetch(reqEnv("SUPREME_COURT_AUTH_URL"), {
		method: "POST",
		headers: {
			"Content-Type": "application/x-amz-json-1.1",
			"X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
		},
		body: JSON.stringify({
			AuthFlow: "USER_PASSWORD_AUTH",
			ClientId: reqEnv("SUPREME_COURT_CLIENT_ID"),
			AuthParameters: {
				USERNAME: reqEnv("SUPREME_COURT_USERNAME"),
				PASSWORD: reqEnv("SUPREME_COURT_PASSWORD"),
			},
		}),
	})
	const json = await res.json()
	if (!res.ok) throw new Error(`Cognito ${res.status}: ${JSON.stringify(json).slice(0, 400)}`)
	const token = json.AuthenticationResult?.IdToken || json.AuthenticationResult?.AccessToken
	if (!token) throw new Error("Cognito response missing token")
	return token
}

async function scPost(baseUrl, path, token, body) {
	const url = `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`
	const res = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${token}`,
		},
		body: JSON.stringify(body),
	})
	const raw = await res.text()
	let json = {}
	try {
		json = raw ? JSON.parse(raw) : {}
	} catch {
		json = { raw: raw.slice(0, 400) }
	}
	return { ok: res.ok, status: res.status, json }
}

async function main() {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) {
		console.error("DATABASE_URL is required (qsign-prod)")
		process.exit(1)
	}

	const { Client } = pg
	const client = new Client({ connectionString: databaseUrl })
	await client.connect()

	try {
		const { rows } = await client.query(
			`SELECT ra.id, ra.entry_number, ra.act_type, ra.title, ra.sc_status, ra.sc_upload_status,
			        ra.sc_external_ref, fo.id AS notarized_file_object_id, fo.bucket, fo.s3_key
			 FROM registry_acts ra
			 JOIN quicksign_projects qp
			   ON qp.appointment_id = ra.appointment_id
			  AND qp.notarized_file_object_id IS NOT NULL
			  AND qp.status = 'completed'
			 JOIN file_objects fo ON fo.id = qp.notarized_file_object_id
			 WHERE ra.id = $1
			 ORDER BY qp.updated_at DESC
			 LIMIT 1`,
			[ACT_ID]
		)
		const row = rows[0]
		if (!row) {
			console.error(`Act ${ACT_ID} or sealed PDF not found`)
			process.exit(1)
		}
		const nrn = row.sc_external_ref?.split("|")[1]?.trim()
		if (!nrn) {
			console.error("Act has no NRN")
			process.exit(1)
		}

		console.log(
			`Act ${row.entry_number} status=${row.sc_status} upload=${row.sc_upload_status} nrn=${nrn}`
		)

		const location = resolvePhysicalLocation(row.bucket, row.s3_key)
		const s3 = new S3Client({
			region: process.env.S3_REGION?.trim() || "us-east-1",
			credentials: {
				accessKeyId: reqEnv("S3_ACCESS_KEY_ID"),
				secretAccessKey: reqEnv("S3_SECRET_ACCESS_KEY"),
			},
			...(process.env.S3_ENDPOINT?.trim()
				? {
						endpoint: process.env.S3_ENDPOINT.trim(),
						forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
					}
				: {}),
		})
		const obj = await s3.send(
			new GetObjectCommand({ Bucket: location.bucket, Key: location.key })
		)
		const bytes = await streamToBuffer(obj.Body)
		if (bytes.subarray(0, 4).toString("ascii") !== "%PDF") {
			console.error("Sealed object is not a PDF")
			process.exit(1)
		}
		console.log(`Loaded sealed PDF (${bytes.length} bytes) from ${location.bucket}/${location.key}`)

		const title = (row.title || "notarized_document.pdf").trim()
		const fileName = title.toLowerCase().endsWith(".pdf") ? title : `${title}.pdf`
		const documentType = mapActType(row.act_type)
		const baseUrl = reqEnv("SUPREME_COURT_API_URL")
		const token = await getIdToken()

		const presign = await scPost(baseUrl, "/upload/presign", token, {
			notarialRegistryNumber: nrn,
			notarialDocumentType: documentType,
			files: [{ fileName, contentType: "application/pdf" }],
		})
		const file = presign.json.files?.[0]
		if (!presign.ok || !file?.uploadUrl || !file?.s3Key) {
			console.error(`presign failed ${presign.status}:`, presign.json)
			process.exit(1)
		}
		console.log(`presign ok s3Key=${file.s3Key}`)

		const put = await fetch(file.uploadUrl, {
			method: "PUT",
			headers: { "Content-Type": "application/pdf" },
			body: bytes,
		})
		if (!put.ok) {
			console.error(`S3 PUT failed ${put.status}: ${(await put.text()).slice(0, 400)}`)
			process.exit(1)
		}
		console.log(`S3 PUT ${put.status}`)

		const confirm = await scPost(baseUrl, "/upload/confirm", token, {
			notarialRegistryNumber: nrn,
			notarialDocumentType: documentType,
			fileKeys: [file.s3Key],
		})
		if (!confirm.ok) {
			console.error(`confirm failed ${confirm.status}:`, confirm.json)
			process.exit(1)
		}
		console.log(`confirm ok`, confirm.json)

		await client.query(
			`UPDATE registry_acts
			 SET sc_status = 'synced',
			     sc_rejection_reason = NULL,
			     sc_upload_status = 'uploaded',
			     sc_upload_error = NULL,
			     sc_uploaded_at = NOW(),
			     sc_uploaded_file_keys = $2,
			     updated_at = NOW()
			 WHERE id = $1`,
			[ACT_ID, [file.s3Key]]
		)
		console.log(`Updated ${row.entry_number} → synced / uploaded`)
		console.log("Atty Labor can resubmit Book 11 — November 2026 to SCP now.")
	} finally {
		await client.end()
	}
}

main().catch(err => {
	console.error(err instanceof Error ? err.message : err)
	process.exit(1)
})
