/** Certificate sidecar transport. Signed documents and their delivery manifests stay unchanged. */
const fs = require("node:fs/promises")
const path = require("node:path")
const { createHash, createHmac, randomUUID } = require("node:crypto")
const hash = bytes => createHash("sha256").update(bytes).digest("hex")

function createCertificateSender({
	pool,
	fetchCertificate,
	endpoint,
	key,
	secret,
	stateDirectory,
	metadataSchema,
	receiptSchema,
	PDFDocument,
}) {
	const directory = path.join(stateDirectory, hash(endpoint).slice(0, 16))
	async function readJson(file) {
		try {
			return JSON.parse(await fs.readFile(file, "utf8"))
		} catch (error) {
			if (error.code === "ENOENT") return null
			throw error
		}
	}
	async function writeJson(file, value) {
		const temporary = file + "." + randomUUID() + ".tmp"
		await fs.writeFile(temporary, JSON.stringify(value), { mode: 0o600 })
		await fs.rename(temporary, file)
	}
	async function send(row) {
		const stateFile = path.join(directory, row.id + ".json")
		const previous = await readJson(stateFile)
		if (previous?.receipt) {
			const receipt = receiptSchema.parse(previous.receipt)
			if (receipt.deliveryId !== row.id || receipt.dmsDocumentId !== row.metadata.dmsDocumentId)
				throw Error("Invalid saved certificate receipt")
			return { deliveryId: row.id, certificateStatus: "imported", documentUid: receipt.documentUid }
		}
		if (previous?.nextAttemptAt > Date.now()) return null
		const client = await pool.connect()
		try {
			await client.query("BEGIN")
			const lock = await client.query(
				"select pg_try_advisory_xact_lock(hashtextextended($1,0)) as acquired",
				["dms-certificate:" + row.id]
			)
			if (!lock.rows[0].acquired) return null
			try {
				const current = await readJson(stateFile)
				if (current?.receipt || current?.nextAttemptAt > Date.now()) return null
				const pdfPath = path.join(directory, row.id + ".pdf")
				let bytes
				try {
					bytes = await fs.readFile(pdfPath)
				} catch (error) {
					if (error.code !== "ENOENT") throw error
				}
				if (!bytes) {
					bytes = await fetchCertificate(row)
					if (!bytes) {
						await writeJson(stateFile, { nextAttemptAt: Date.now() + 60000 })
						return { deliveryId: row.id, certificateStatus: "awaiting_certificate" }
					}
					if (bytes.length > 30 * 1024 * 1024) throw Error("Certificate exceeds limit")
					const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
					if (pdf.isEncrypted || pdf.getPageCount() < 1) throw Error("Invalid certificate PDF")
					const temp = pdfPath + "." + randomUUID() + ".tmp"
					await fs.writeFile(temp, bytes, { mode: 0o600 })
					await fs.rename(temp, pdfPath)
				}
				const metadata = metadataSchema.parse({
					schemaVersion: 1,
					artifactType: "certificate_of_completion",
					deliveryId: row.id,
					dmsDocumentId: row.metadata.dmsDocumentId,
					checksumSha256: hash(bytes),
					byteSize: bytes.length,
					fileName: "certificate-of-completion.pdf",
				})
				const body = JSON.stringify(metadata),
					timestamp = String(Math.floor(Date.now() / 1000))
				const form = new FormData()
				form.append("metadata", body)
				form.append("file", new Blob([bytes], { type: "application/pdf" }), metadata.fileName)
				const response = await fetch(endpoint + "/certificate", {
					method: "POST",
					body: form,
					redirect: "error",
					signal: AbortSignal.timeout(60000),
					headers: {
						"Authorization": "Bearer " + key,
						"X-Notario-Timestamp": timestamp,
						"X-Notario-Signature":
							"sha256=" +
							createHmac("sha256", secret)
								.update(timestamp + "." + body)
								.digest("hex"),
					},
				})
				try {
					if (response.status !== 200 && response.status !== 201)
						throw Error("Receiver rejected certificate")
					const receipt = receiptSchema.parse(await response.json())
					if (
						receipt.deliveryId !== row.id ||
						receipt.dmsDocumentId !== metadata.dmsDocumentId ||
						receipt.checksumSha256 !== metadata.checksumSha256
					)
						throw Error("Certificate receipt mismatch")
					await writeJson(stateFile, { receipt })
					return {
						deliveryId: row.id,
						certificateStatus: "imported",
						documentUid: receipt.documentUid,
					}
				} finally {
					await response.body?.cancel().catch(() => undefined)
				}
			} catch {
				await writeJson(stateFile, { nextAttemptAt: Date.now() + 60000 })
				return { deliveryId: row.id, certificateStatus: "retry_pending" }
			}
		} finally {
			await client.query("ROLLBACK").finally(() => client.release())
		}
	}
	return async function processCertificates(handoffId) {
		await fs.mkdir(directory, { recursive: true, mode: 0o700 })
		const { rows } = await pool.query(
			`select distinct on(d.id) d.id,d.metadata,q.doconchain_project_uuid,u.email
   from partner_document_returns d
   join partner_document_handoffs h on h.id=d.handoff_id
   join document_review_request_files f on f.review_request_id=h.review_request_id and (f.file_object_id=h.file_object_id or f.document_key=h.file_object_id)
   join quicksign_projects q on q.id=f.quicksign_project_id or (f.quicksign_project_id is null and q.document_file_object_id=h.file_object_id)
   join users u on u.id=q.enp_user_id
   where d.status='imported' and q.status='completed' and q.notarized_file_object_id=d.source_file_object_id
    and ($1::text is null or h.id=$1)
   order by d.id,q.completed_at desc`,
			[handoffId ?? null]
		)
		const results = []
		for (const row of rows) {
			const result = await send(row)
			if (result) results.push(result)
		}
		return results
	}
}
module.exports = { createCertificateSender }
