import { Inject, Injectable, Logger } from "@nestjs/common"
import { asc, eq, inArray } from "drizzle-orm"

import { certificateCorrectedLineFromDiff } from "@repo/contracts"
import {
	enpProfiles,
	notarizedDocumentRevisions,
	qsignDocumentAccess,
	quicksignProjects,
	users,
} from "@repo/db/schema"
import { formatVerificationCode } from "@repo/notarial-pdf"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import {
	resolveDeliveryRecipients,
	resolvePrincipalUserId,
} from "@/services/email/notarized-pdf-recipients"
import { buildNotarizedRevisionNoticeEmail } from "@/services/email/notarized-revision-notice-email"
import { db } from "@/common/database/database.client"
import { FilesService } from "@/modules/v1/files/files.service"
import { MessagesService } from "@/modules/v1/messages/messages.service"
import {
	projectIdsForQsignDocumentAccess,
	qsignDocumentVerifyUrl,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"

/** Retry schedule for a corrected-copy notice (~15 min). Failures never undo the publish. */
export const REVISION_DELIVERY_RETRY_DELAYS_MS = [
	0, 5_000, 15_000, 30_000, 60_000, 120_000, 300_000, 420_000,
]

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * T-015 §3.9: email the corrected PDF to the ENP, the principals (with the password note) and
 * the witnesses (without it), and post the Messages notice. Ignores `notarized_pdf_emailed_at`
 * (that marks the first delivery). `delivered_at` marks completion; within a job, a recipient
 * already sent is skipped on retry.
 */
@Injectable()
export class RevisionDeliveryService {
	private readonly log = new Logger(RevisionDeliveryService.name)
	private readonly activeJobs = new Set<string>()

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly files: FilesService,
		private readonly messages: MessagesService
	) {}

	/** Fire-and-forget with retries. */
	schedule(revisionId: string, delays: readonly number[] = REVISION_DELIVERY_RETRY_DELAYS_MS) {
		if (this.activeJobs.has(revisionId)) return
		void this.run(revisionId, delays).catch(error => {
			const message = error instanceof Error ? error.message : String(error)
			this.log.warn(
				`Corrected-copy delivery failed revision=${revisionId}: ${message.slice(0, 240)}`
			)
		})
	}

	/** Runs the whole retry schedule; resolves true once every recipient was sent. */
	async run(revisionId: string, delays: readonly number[] = REVISION_DELIVERY_RETRY_DELAYS_MS) {
		if (this.activeJobs.has(revisionId)) return false
		this.activeJobs.add(revisionId)
		const sent = new Set<string>()
		try {
			for (const delay of delays) {
				if (delay > 0) await sleep(delay)
				const outcome = await this.deliverOnce(revisionId, sent)
				if (outcome !== "retry") return outcome === "done"
			}
			this.log.warn(`Corrected-copy notice not fully sent (revision ${revisionId})`)
			return false
		} finally {
			this.activeJobs.delete(revisionId)
		}
	}

	/** One attempt. `sent` holds lower-cased addresses already mailed in this job. */
	async deliverOnce(revisionId: string, sent: Set<string>): Promise<"done" | "retry" | "abort"> {
		const [revision] = await db
			.select()
			.from(notarizedDocumentRevisions)
			.where(eq(notarizedDocumentRevisions.id, revisionId))
			.limit(1)
		if (!revision || revision.status !== "published") return "abort"
		if (revision.deliveredAt) return "done"
		if (!revision.resultAccessId || !revision.resultFileObjectId || !revision.reason) return "abort"

		const [[next], [base]] = await Promise.all([
			db
				.select({
					id: qsignDocumentAccess.id,
					rootAccessId: qsignDocumentAccess.rootAccessId,
					code: qsignDocumentAccess.verificationCode,
					notarizedFileObjectId: qsignDocumentAccess.notarizedFileObjectId,
					primaryQuicksignProjectId: qsignDocumentAccess.primaryQuicksignProjectId,
					passwordHash: qsignDocumentAccess.passwordHash,
				})
				.from(qsignDocumentAccess)
				.where(eq(qsignDocumentAccess.id, revision.resultAccessId))
				.limit(1),
			db
				.select({
					code: qsignDocumentAccess.verificationCode,
					passwordHash: qsignDocumentAccess.passwordHash,
					passwordCiphertext: qsignDocumentAccess.passwordCiphertext,
				})
				.from(qsignDocumentAccess)
				.where(eq(qsignDocumentAccess.id, revision.baseAccessId))
				.limit(1),
		])
		if (!next || !base) return "abort"
		const nextHasPassword = Boolean(next.passwordHash?.trim())
		const baseHadPassword = Boolean(base.passwordHash?.trim() || base.passwordCiphertext?.trim())

		// Every project sharing the package (linked signers too), not only the primary one.
		const projectIds = await projectIdsForQsignDocumentAccess(next)
		const projects = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(inArray(quicksignProjects.id, projectIds))
			.orderBy(asc(quicksignProjects.id))
		const project =
			projects.find(row => row.id === revision.primaryQuicksignProjectId) ?? projects[0]
		if (!project) return "abort"
		const [enp] = await db
			.select({ email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, project.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim() ?? ""
		const principalEmails: string[] = []
		const witnessEmails: string[] = []
		for (const row of projects) {
			const recipients = await resolveDeliveryRecipients(row, enpEmail)
			principalEmails.push(...recipients.principals)
			witnessEmails.push(...recipients.witnesses)
		}
		const full = uniqueEmails([enpEmail, ...principalEmails])
		const witnesses = uniqueEmails(witnessEmails).filter(
			witness => !full.some(email => email.toLowerCase() === witness.toLowerCase())
		)
		const newCode = formatVerificationCode(next.code)
		const previousCode = formatVerificationCode(base.code)
		const verifyUrl = qsignDocumentVerifyUrl(next.code)

		const pdf = await this.files.readStoredFileBuffer(revision.resultFileObjectId).catch(() => null)
		if (!pdf?.length) return "retry"

		let failed = 0
		const certificateLine = certificateCorrectedLineFromDiff(revision.diff)
		const enpKey = enpEmail.toLowerCase()
		const send = async (to: string, includePasswordNote: boolean) => {
			const key = to.toLowerCase()
			if (sent.has(key)) return
			const mail = buildNotarizedRevisionNoticeEmail({
				documentTitle: project.title,
				reason: revision.reason!,
				newCode,
				verifyUrl,
				previousCode,
				includePasswordNote: includePasswordNote && nextHasPassword,
				// Base had a password that could not be carried onto this corrected copy.
				passwordRotated: baseHadPassword && !nextHasPassword,
				recipientIsEnp: Boolean(enpKey) && key === enpKey,
				certificateLine,
			})
			try {
				await this.email.sendNotarizedRevisionNotice(to, { ...mail, pdf })
				sent.add(key)
			} catch (error) {
				failed += 1
				const message = error instanceof Error ? error.message : String(error)
				this.log.warn(`Corrected-copy email failed for ${to}: ${message.slice(0, 200)}`)
			}
		}
		for (const to of full) await send(to, true)
		for (const to of witnesses) await send(to, false)

		// One Messages notice per principal across the package (linked projects included).
		for (const row of projects) {
			let principalUserId: string | null
			try {
				principalUserId = await resolvePrincipalUserId(row)
			} catch (error) {
				failed += 1
				const message = error instanceof Error ? error.message : String(error)
				this.log.warn(`Corrected-copy Messages notice failed: ${message.slice(0, 200)}`)
				continue
			}
			const key = `#messages:${principalUserId ?? `project:${row.id}`}`
			if (sent.has(key)) continue
			try {
				await this.messages.postDocumentRevisionSystemMessage({
					enpUserId: row.enpUserId,
					principalUserId,
					documentTitle: project.title,
					reason: revision.reason,
					newCode,
					previousCode,
					verifyUrl,
					certificateLine,
				})
				sent.add(key)
			} catch (error) {
				failed += 1
				const message = error instanceof Error ? error.message : String(error)
				this.log.warn(`Corrected-copy Messages notice failed: ${message.slice(0, 200)}`)
			}
		}
		if (failed > 0) return "retry"
		await db
			.update(notarizedDocumentRevisions)
			.set({ deliveredAt: new Date() })
			.where(eq(notarizedDocumentRevisions.id, revisionId))
		return "done"
	}
}

function uniqueEmails(emails: Array<string | null | undefined>): string[] {
	const out = new Map<string, string>()
	for (const raw of emails) {
		const email = raw?.trim()
		if (email) out.set(email.toLowerCase(), email)
	}
	return [...out.values()]
}
