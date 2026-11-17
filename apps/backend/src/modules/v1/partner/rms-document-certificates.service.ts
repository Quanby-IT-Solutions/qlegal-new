import { Inject, Injectable, Logger } from "@nestjs/common"
import { createHash, randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFDocument } from "pdf-lib"

import {
	NOTARIO_RETURN_MAX_BYTES,
	NotarioCertificateMetadataSchema,
	NotarioCertificateReceiptSchema,
} from "@repo/contracts"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { dbPool } from "@/common/database/database.client"
import { doconchainOrgEmailFallback } from "@/config/env.config"
import {
	FILE_STORAGE_ADAPTER,
	type FileStorageAdapter,
} from "@/modules/v1/files/file-storage.adapter"

import { completedProjectJoin } from "./lib/rms-completed-project"
import { returnConfiguration, RmsDocumentReturnsService } from "./rms-document-returns.service"

type CertificateJob = {
	delivery_id: string
	project_id: string
	snapshot_key: string | null
	checksum_sha256: string | null
	byte_size: number | null
	attempts: number
	lease_token: string
	handoff_id: string
	metadata: { dmsDocumentId: string }
}
const bucket = "qlegal-documents" as const
const tenant = "partner-handoffs"
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

@Injectable()
export class RmsDocumentCertificatesService {
	private readonly logger = new Logger(RmsDocumentCertificatesService.name)
	constructor(
		private readonly dc: DoconchainAdapterService,
		private readonly returns: RmsDocumentReturnsService,
		@Inject(FILE_STORAGE_ADAPTER) private readonly storage: FileStorageAdapter
	) {}

	async process(handoffId?: string) {
		const config = returnConfiguration()
		if (!config) return
		// Only a committed signed-PDF receipt makes its certificate eligible.
		await dbPool.query(
			`insert into partner_document_certificate_returns(delivery_id,project_id)
   select distinct on(d.id) d.id,q.id
   from partner_document_returns d
   join partner_document_handoffs h on h.id=d.handoff_id
   join document_review_request_files f on f.review_request_id=h.review_request_id
    and (f.file_object_id=h.file_object_id or f.document_key=h.file_object_id)
   ${completedProjectJoin}
   where d.status='imported' and q.notarized_file_object_id=d.source_file_object_id
    and ($1::text is null or h.id=$1)
   order by d.id,q.completed_at desc
   on conflict(delivery_id) do nothing`,
			[handoffId ?? null]
		)
		for (let i = 0; i < 5; i++) {
			const job = await this.claim(handoffId)
			if (!job) break
			try {
				await this.returns.assertActiveHandoff(job.handoff_id)
				const bytes = await this.snapshot(job)
				if (!bytes) {
					await this.finish(
						job,
						"pending",
						"Certificate is not available from the provider yet",
						60_000
					)
					continue
				}
				// A stale worker may finish a download but cannot publish or send its own snapshot.
				const ownership = await dbPool.query(
					`update partner_document_certificate_returns
     set lease_expires_at=now()+interval '5 minutes' where delivery_id=$1 and lease_token=$2
     returning delivery_id`,
					[job.delivery_id, job.lease_token]
				)
				if (!ownership.rowCount) continue
				const metadata = NotarioCertificateMetadataSchema.parse({
					schemaVersion: 1,
					artifactType: "certificate_of_completion",
					deliveryId: job.delivery_id,
					dmsDocumentId: job.metadata.dmsDocumentId,
					checksumSha256: digest(bytes),
					byteSize: bytes.length,
					fileName: "certificate-of-completion.pdf",
				})
				const form = new FormData()
				form.append("metadata", JSON.stringify(metadata))
				form.append(
					"file",
					new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
					metadata.fileName
				)
				const response = await fetch(config.url.href + "/certificate", {
					method: "POST",
					body: form,
					redirect: "error",
					signal: AbortSignal.timeout(60_000),
					headers: { Authorization: `Bearer ${config.key}` },
				})
				try {
					if (![200, 201].includes(response.status)) {
						await this.finish(
							job,
							[403, 409, 410, 423].includes(response.status) ? "held" : "pending",
							`Certificate receiver returned HTTP ${response.status}`,
							this.delay(job)
						)
						continue
					}
					const receipt = NotarioCertificateReceiptSchema.parse(await response.json())
					if (
						receipt.deliveryId !== job.delivery_id ||
						receipt.dmsDocumentId !== metadata.dmsDocumentId ||
						receipt.checksumSha256 !== metadata.checksumSha256
					)
						throw new Error("Certificate receipt mismatch")
					const saved = await dbPool.query(
						`update partner_document_certificate_returns
      set status='imported',receipt=$3::jsonb,next_attempt_at=null,last_error=null,
       lease_token=null,lease_expires_at=null,updated_at=now()
      where delivery_id=$1 and lease_token=$2 returning delivery_id`,
						[job.delivery_id, job.lease_token, JSON.stringify(receipt)]
					)
					if (saved.rowCount)
						this.logger.log(`Certificate imported for delivery ${job.delivery_id}`)
				} finally {
					await response.body?.cancel().catch(() => undefined)
				}
			} catch {
				await this.finish(
					job,
					"pending",
					"Certificate preparation or delivery unavailable; retry scheduled",
					this.delay(job)
				)
			}
		}
	}
	private delay(job: CertificateJob) {
		return Math.min(30 * 60_000, 60_000 * 2 ** Math.min(job.attempts - 1, 5))
	}
	private async claim(handoffId?: string): Promise<CertificateJob | undefined> {
		const token = randomUUID()
		const { rows } = await dbPool.query<CertificateJob>(
			`with candidate as (
   select c.delivery_id from partner_document_certificate_returns c
   join partner_document_returns d on d.id=c.delivery_id
   where d.status='imported' and c.status in ('pending','delivering')
    and (c.next_attempt_at is null or c.next_attempt_at<=now())
    and (c.lease_expires_at is null or c.lease_expires_at<=now())
    and ($1::text is null or d.handoff_id=$1)
   order by c.next_attempt_at nulls first,c.created_at
   for update of c skip locked limit 1
  ), claimed as (
   update partner_document_certificate_returns c set status='delivering',attempts=c.attempts+1,
    lease_token=$2,lease_expires_at=now()+interval '5 minutes',updated_at=now()
   from candidate where c.delivery_id=candidate.delivery_id returning c.*
  ) select claimed.*,d.handoff_id,d.metadata from claimed
   join partner_document_returns d on d.id=claimed.delivery_id`,
			[handoffId ?? null, token]
		)
		return rows[0]
	}
	private async finish(job: CertificateJob, status: string, error: string, delay: number) {
		await dbPool.query(
			`update partner_document_certificate_returns set status=$3,last_error=$4,
   next_attempt_at=case when $3='held' then null else now()+($5::double precision * interval '1 millisecond') end,
   lease_token=null,lease_expires_at=null,updated_at=now()
   where delivery_id=$1 and lease_token=$2`,
			[job.delivery_id, job.lease_token, status, error, delay]
		)
	}
	private async readSnapshot(job: CertificateJob): Promise<Buffer> {
		const { stream } = await this.storage.openReadStream(bucket, job.snapshot_key!)
		const chunks: Buffer[] = []
		let length = 0
		try {
			for await (const chunk of stream) {
				const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
				length += bytes.length
				if (length > NOTARIO_RETURN_MAX_BYTES) throw new Error("Certificate exceeds limit")
				chunks.push(bytes)
			}
		} finally {
			stream.destroy()
		}
		const bytes = Buffer.concat(chunks)
		if (bytes.length !== job.byte_size || digest(bytes) !== job.checksum_sha256)
			throw new Error("Certificate integrity mismatch")
		return bytes
	}
	private async snapshot(job: CertificateJob): Promise<Buffer | null> {
		if (job.snapshot_key) return this.readSnapshot(job)
		const { rows } = await dbPool.query<{ email: string; doconchain_project_uuid: string | null }>(
			`select u.email,q.doconchain_project_uuid
   from quicksign_projects q join users u on u.id=q.enp_user_id
   join partner_document_returns d on d.id=$2
   where q.id=$1 and q.status='completed' and q.notarized_file_object_id=d.source_file_object_id`,
			[job.project_id, job.delivery_id]
		)
		const row = rows[0]
		if (!row?.doconchain_project_uuid?.trim()) return null
		let bytes: Buffer | null = null
		for (const email of new Set(
			[row.email, doconchainOrgEmailFallback()].filter((value): value is string => !!value)
		)) {
			try {
				const token = await this.dc.getAccessToken(email, { allowOrgFallback: false })
				bytes = await this.dc.fetchCertificateOfCompletionPdfBytes({
					token,
					projectUuid: row.doconchain_project_uuid,
					verificationUuid: null,
					certificateUrl: null,
				})
				if (bytes?.length) break
			} catch {
				/* No provider credentials or URLs in scheduler logs. */
			}
		}
		if (!bytes?.length) return null
		if (bytes.length > NOTARIO_RETURN_MAX_BYTES) throw new Error("Certificate exceeds limit")
		const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })
		if (pdf.getPageCount() < 1) throw new Error("Invalid certificate PDF")
		const checksum = digest(bytes)
		const key = `${tenant}/rms-certificates/${job.delivery_id}/${job.lease_token}/${checksum}.pdf`
		const file = join(tmpdir(), `rms-certificate-${job.lease_token}.pdf`)
		try {
			await writeFile(file, bytes, { mode: 0o600 })
			await this.storage.putObjectFromFile({
				bucket,
				key,
				subOrgId: tenant,
				filePath: file,
				contentType: "application/pdf",
			})
		} finally {
			await unlink(file).catch(() => undefined)
		}
		const saved = await dbPool.query(
			`update partner_document_certificate_returns
   set snapshot_key=$3,checksum_sha256=$4,byte_size=$5,updated_at=now()
   where delivery_id=$1 and lease_token=$2 returning delivery_id`,
			[job.delivery_id, job.lease_token, key, checksum, bytes.length]
		)
		if (!saved.rowCount) return null
		job.snapshot_key = key
		job.checksum_sha256 = checksum
		job.byte_size = bytes.length
		return this.readSnapshot(job)
	}
}
