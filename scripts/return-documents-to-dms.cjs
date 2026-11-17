/**
 * Standalone NPH -> DMS return sender. Does not start Nest or alter notarization.
 * Uses the existing durable outbox, immutable snapshots, bearer authentication and receipts.
 */
const path = require("node:path")
const { createRequire } = require("node:module")
const { setTimeout: delay } = require("node:timers/promises")

const backend = path.resolve(__dirname, "../apps/backend")
const fromBackend = createRequire(path.join(backend, "package.json"))
let runtime

function initialize({ local = false } = {}) {
	if (runtime) return runtime
	fromBackend("dotenv").config({ path: path.join(backend, ".env"), quiet: true })
	for (const name of ["DMS_NOTARIO_RETURN_URL", "DMS_API_BASE_URL", "DMS_API_KEY"])
		if (!process.env[name]) throw new Error(`Missing ${name}`)
	const url = new URL(process.env.DMS_NOTARIO_RETURN_URL)
	const statusBase = new URL(process.env.DMS_API_BASE_URL)
	if (
		statusBase.origin !== url.origin ||
		statusBase.username ||
		statusBase.password ||
		statusBase.search ||
		statusBase.hash ||
		statusBase.pathname.replace(/\/$/, "") !== "/api/v1"
	)
		throw new Error("Status and PDF returns must use the same DMS API origin")
	if (local) {
		if (url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname))
			throw new Error("--local is restricted to an HTTP loopback receiver")
		// Applies only to this standalone process; the NPH application's environment is unchanged.
		process.env.NODE_ENV = "development"
	} else if (url.protocol !== "https:")
		throw new Error("Use HTTPS, or --local for a localhost receiver")
	if (
		url.username ||
		url.password ||
		url.search ||
		url.hash ||
		url.pathname !== "/api/v1/integrations/notario/document-returns"
	)
		throw new Error("Invalid configured DMS return endpoint")
	fromBackend("reflect-metadata")
	const { env } = require(path.join(backend, "dist/config/env.config.js"))
	const { dbPool } = require(path.join(backend, "dist/common/database/database.client.js"))
	const { createFileStorageAdapter } = require(
		path.join(backend, "dist/modules/v1/files/file-storage.adapter.js")
	)
	const { FilesService } = require(path.join(backend, "dist/modules/v1/files/files.service.js"))
	const { RmsDocumentReturnsService } = require(
		path.join(backend, "dist/modules/v1/partner/rms-document-returns.service.js")
	)
	const { RmsDocumentStatusService } = require(
		path.join(backend, "dist/modules/v1/partner/rms-document-status.service.js")
	)
	const status = new RmsDocumentStatusService()
	const storage = createFileStorageAdapter(env)
	// Return processing only uses FilesService.openDownloadStreamById, which depends on storage.
	const files = new FilesService(storage, undefined, undefined)
	const { DoconchainAdapterService } = require(
		path.join(backend, "dist/services/doconchain/doconchain-adapter.service.js")
	)
	const { doconchainOrgEmailFallback } = require(path.join(backend, "dist/config/env.config.js"))
	const { NotarioCertificateMetadataSchema, NotarioCertificateReceiptSchema } =
		fromBackend("@repo/contracts")
	const dc = new DoconchainAdapterService()
	const { createCertificateSender } = require("./dms-certificate-return.cjs")
	const certificates = createCertificateSender({
		pool: dbPool,
		endpoint: url.href,
		key: process.env.DMS_API_KEY,
		stateDirectory: path.resolve(__dirname, "../.cache/dms-certificates"),
		metadataSchema: NotarioCertificateMetadataSchema,
		receiptSchema: NotarioCertificateReceiptSchema,
		PDFDocument: fromBackend("pdf-lib").PDFDocument,
		fetchCertificate: async row => {
			if (!row.doconchain_project_uuid?.trim()) return null
			const emails = [...new Set([row.email, doconchainOrgEmailFallback()].filter(Boolean))]
			for (const email of emails) {
				try {
					const token = await dc.getAccessToken(email, { allowOrgFallback: false })
					const bytes = await dc.fetchCertificateOfCompletionPdfBytes({
						token,
						projectUuid: row.doconchain_project_uuid,
						verificationUuid: null,
						certificateUrl: null,
					})
					if (bytes?.length) return bytes
				} catch {
					/* Retry this certificate later; never log provider credentials. */
				}
			}
			return null
		},
	})
	runtime = {
		pool: dbPool,
		worker: new RmsDocumentReturnsService(files, storage),
		certificates,
		status,
	}
	return runtime
}

async function completedHandoffs(pool, handoffId) {
	return (
		await pool.query(
			`
		select distinct on (h.id) h.id, h.notarized_file_object_id as previous_file_id,
		  q.completed_at,
		  coalesce(q.notarized_file_object_id, q.document_file_object_id) as final_file_id
		from partner_document_handoffs h
		join document_review_request_files f on f.review_request_id=h.review_request_id
		  and (f.file_object_id=h.file_object_id or f.document_key=h.file_object_id)
		join quicksign_projects q on q.id=f.quicksign_project_id
		  or (f.quicksign_project_id is null and q.document_file_object_id=h.file_object_id)
		where h.rms_details is not null and q.status='completed' and q.completed_at is not null
		  and (q.notarized_file_object_id is not null or
		    (q.signing_mode='pre_signed' and (nullif(trim(q.doconchain_project_uuid),'') is null or q.plot_completed_at is null)))
		  and ($1::text is null or h.id=$1)
		  and ($1::text is not null or
		    h.notarized_file_object_id is distinct from coalesce(q.notarized_file_object_id,q.document_file_object_id)
		    or h.notarized_at is null or
		    (h.return_status in ('not_ready','pending','not_configured') and (h.next_return_at is null or h.next_return_at<=now())))
		order by h.id,q.completed_at desc limit 25
	`,
			[handoffId ?? null]
		)
	).rows
}

async function sendRow(row, pool, worker) {
	// Only integration delivery state changes. Never changes a project, review or signing status.
	await pool.query(
		`update partner_document_handoffs
		set notarized_file_object_id=$2, notarized_at=$3, return_status='pending', next_return_at=now(), updated_at=now()
		where id=$1 and notarized_file_object_id is not distinct from $4
		and (notarized_file_object_id is distinct from $2 or notarized_at is null)`,
		[row.id, row.final_file_id, row.completed_at, row.previous_file_id]
	)
	await worker.process(row.id)
	const { rows } = await pool.query(
		`select id,status,attempts,last_error,receipt
		from partner_document_returns where handoff_id=$1 order by created_at desc limit 1`,
		[row.id]
	)
	const delivery = rows[0]
	return {
		handoffId: row.id,
		deliveryId: delivery?.id ?? null,
		status: delivery?.status ?? "awaiting_artifact",
		attempts: delivery?.attempts ?? 0,
		error: delivery?.last_error ?? null,
		dmsVersionId: delivery?.receipt?.dmsVersionId ?? null,
	}
}

/** Send one already-completed NPH handoff. Safe to call repeatedly. */
async function sendCompletedDocument(handoffId, options) {
	if (typeof handoffId !== "string" || !/^[0-9a-f-]{36}$/i.test(handoffId))
		throw new Error("A handoff UUID is required")
	const { pool, worker } = initialize(options)
	const [row] = await completedHandoffs(pool, handoffId)
	if (!row) {
		await runtime.status.process(handoffId)
		return { handoffId, status: "not_ready" }
	}
	const result = await sendRow(row, pool, worker)
	await runtime.status.process(handoffId)
	return { ...result, certificates: await runtime.certificates(handoffId) }
}

async function close() {
	if (runtime) {
		await runtime.pool.end()
		runtime = undefined
	}
}

async function main() {
	const args = process.argv.slice(2)
	if (args.includes("--help")) {
		console.log(
			"pnpm dms:return [--watch] [--handoff UUID] [--local]\n--watch checks every 2 seconds; --local permits only the configured localhost HTTP receiver."
		)
		return
	}
	const idIndex = args.indexOf("--handoff")
	const handoffId = idIndex < 0 ? undefined : args[idIndex + 1]
	const supported = new Set(["--watch", "--local", "--handoff", handoffId].filter(Boolean))
	if (
		args.some(arg => !supported.has(arg)) ||
		(idIndex >= 0 && !/^[0-9a-f-]{36}$/i.test(handoffId ?? ""))
	)
		throw new Error("Invalid arguments; run with --help")
	const watch = args.includes("--watch")
	const { pool, worker } = initialize({ local: args.includes("--local") })
	let stopped = false
	process.once("SIGINT", () => {
		stopped = true
	})
	process.once("SIGTERM", () => {
		stopped = true
	})
	const last = new Map()
	do {
		try {
			const rows = await completedHandoffs(pool, handoffId)
			if (!watch && !rows.length)
				console.log(JSON.stringify({ status: "not_ready", completedHandoffs: 0 }))
			for (const row of rows) {
				const result = await sendRow(row, pool, worker)
				const summary = JSON.stringify(result)
				if (last.get(row.id) !== summary) console.log(summary)
				last.set(row.id, summary)
				if (!watch && ["failed", "held"].includes(result.status)) process.exitCode = 1
			}
			await runtime.status.process(handoffId)
			for (const certificate of await runtime.certificates(handoffId)) {
				const summary = JSON.stringify(certificate),
					id = "certificate:" + certificate.deliveryId
				if (last.get(id) !== summary) console.log(summary)
				last.set(id, summary)
			}
		} catch (error) {
			if (!watch) throw error
			console.error(
				"Return worker unavailable; retrying. Credentials and source details suppressed."
			)
		}
		if (!watch || stopped) break
		await delay(2000)
	} while (!stopped)
	await close()
}

module.exports = { sendCompletedDocument, close }
if (require.main === module) {
	main().catch(async () => {
		console.error(
			"Return sender failed. Check receiver configuration and backend build; credentials suppressed."
		)
		process.exitCode = 1
		await close().catch(() => undefined)
	})
}
