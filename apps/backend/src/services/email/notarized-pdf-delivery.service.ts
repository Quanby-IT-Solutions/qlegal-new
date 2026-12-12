import { Inject, Injectable, Logger } from "@nestjs/common"
import { and, eq } from "drizzle-orm"

import {
	appointments,
	enpProfiles,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { isDoconchainProjectCompleted } from "@/services/doconchain/doconchain-project-details"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import { MessagesService } from "@/modules/v1/messages/messages.service"
import {
	findQsignDocumentAccessForProject,
	qsignDocumentVerifyUrl,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"

import { EMAIL_ADAPTER, type EmailAdapter } from "./email-adapter"
import { buildNotarizedPdfDeliveryEmail } from "./notarized-pdf-delivery-email"
import {
	resolveDeliveryRecipients,
	resolveLinkedAppointmentId,
	resolvePrincipalUserId,
} from "./notarized-pdf-recipients"

/** Background retry schedule (~30 min total); sealed PDF often lags DocOnChain completion. */
const DELIVERY_RETRY_DELAYS_MS = [
	0, 2_000, 4_000, 8_000, 15_000, 30_000, 45_000, 60_000, 90_000, 120_000, 180_000, 240_000,
	300_000, 420_000, 600_000,
]

/** After a full attempt window fails, wait before accepting another schedule call. */
const DELIVERY_RESCHEDULE_COOLDOWN_MS = 60_000

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function uniqueRecipientEmails(emails: Array<string | null | undefined>): string[] {
	const out = new Map<string, string>()
	for (const raw of emails) {
		const email = raw?.trim()
		if (!email) continue
		out.set(email.toLowerCase(), email)
	}
	return [...out.values()]
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "Electronic Notary Public"
}

@Injectable()
export class NotarizedPdfDeliveryService {
	private readonly log = new Logger(NotarizedPdfDeliveryService.name)
	/** One background job per project until success or schedule exhausted. */
	private readonly activeJobs = new Set<string>()
	/** Prevents immediate re-queue loops right after a failed attempt window. */
	private readonly recentExhaustionAt = new Map<string, number>()

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly dc: DoconchainAdapterService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly messages: MessagesService
	) {}

	/** Fire-and-forget with idempotent background retries (safe to call from meeting polls). */
	scheduleDeliveryForQuicksignProject(projectId: string): void {
		if (this.activeJobs.has(projectId)) return
		const exhaustedAt = this.recentExhaustionAt.get(projectId)
		if (exhaustedAt && Date.now() - exhaustedAt < DELIVERY_RESCHEDULE_COOLDOWN_MS) return
		void this.runDeliveryJob(projectId).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF delivery job failed project=${projectId}: ${msg.slice(0, 280)}`)
		})
	}

	private async runDeliveryJob(projectId: string): Promise<void> {
		if (this.activeJobs.has(projectId)) return
		this.activeJobs.add(projectId)
		try {
			for (let attempt = 0; attempt < DELIVERY_RETRY_DELAYS_MS.length; attempt += 1) {
				const delay = DELIVERY_RETRY_DELAYS_MS[attempt] ?? 0
				if (delay > 0) await sleep(delay)

				const outcome = await this.tryDeliverOnce(projectId, {
					checkDoconchainStatus: attempt === 0 || attempt % 4 === 0,
				})
				if (outcome === "done") {
					this.recentExhaustionAt.delete(projectId)
					return
				}
				if (outcome === "abort") {
					this.recentExhaustionAt.delete(projectId)
					return
				}
			}
			this.recentExhaustionAt.set(projectId, Date.now())
			this.log.warn(
				`Notarized PDF email not sent after ${DELIVERY_RETRY_DELAYS_MS.length} attempts (project ${projectId}); will accept reschedule after cooldown`
			)
		} finally {
			this.activeJobs.delete(projectId)
		}
	}

	private async tryDeliverOnce(
		projectId: string,
		opts: { checkDoconchainStatus: boolean }
	): Promise<"done" | "retry" | "abort"> {
		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				signingProvider: quicksignProjects.signingProvider,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)

		if (!row) return "abort"
		const qsign = row.signingProvider === "qsign"
		if (!qsign && !row.doconchainProjectUuid?.trim()) return "abort"
		const verifyUrl = qsign ? await this.qsignVerifyUrl(projectId) : null
		if (row.notarizedPdfEmailedAt) {
			// PDF emails already sent (possibly before the Quanby Legal DM feature existed, or in a
			// prior run). Ensure the document-ready DM is posted idempotently so REN/IEN threads aren't missed.
			await this.postDocumentReadyDm(row)
			return "done"
		}

		const projectUuid = row.doconchainProjectUuid?.trim() ?? ""
		const enp = await this.loadEnpRow(row.enpUserId)
		if (!enp?.email) return "abort"

		const signingComplete = await this.isSigningComplete(
			row,
			enp.email,
			projectUuid,
			qsign ? false : opts.checkDoconchainStatus
		)
		if (!signingComplete) return "retry"

		// Post the Quanby Legal document-ready DM as soon as signing is complete — independent of the
		// sealed-PDF fetch below (which can lag for REN live meetings). Idempotent via project dedupe.
		await this.postDocumentReadyDm(row)

		const recipients = await this.resolveDeliveryRecipients(row, enp.email)
		const pdfRecipients = uniqueRecipientEmails([enp.email, ...recipients.principals])
		const witnessOnlyRecipients = recipients.witnesses.filter(
			w => !pdfRecipients.some(p => p.toLowerCase() === w.toLowerCase())
		)

		if (pdfRecipients.length === 0 && witnessOnlyRecipients.length === 0) {
			this.log.warn(
				`Notarized PDF delivery: no ENP/principal/witness recipients for project ${projectId}`
			)
			return "abort"
		}

		const pdfBytes = await this.notarizedArchive.readStoredNotarizedPdf(projectId)
		if (!pdfBytes) return "retry"

		const enpName = formatEnpName(enp)

		let pdfSent = 0
		const pdfExpected = pdfRecipients.length + witnessOnlyRecipients.length

		for (const to of pdfRecipients) {
			const mail = buildNotarizedPdfDeliveryEmail({
				documentTitle: row.title,
				enpName,
				...(verifyUrl ? { verifyUrl } : {}),
			})
			try {
				await this.email.sendNotarizedPdfDelivery(to, {
					...mail,
					pdf: pdfBytes,
				})
				pdfSent += 1
				this.log.log(`Notarized PDF emailed to ${to} (project ${projectId})`)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Notarized PDF email failed for ${to}: ${msg.slice(0, 200)}`)
			}
		}

		for (const to of witnessOnlyRecipients) {
			const mail = buildNotarizedPdfDeliveryEmail({
				documentTitle: row.title,
				enpName,
			})
			try {
				await this.email.sendNotarizedPdfDelivery(to, {
					...mail,
					pdf: pdfBytes,
				})
				pdfSent += 1
				this.log.log(`Notarized PDF emailed to witness ${to} (project ${projectId})`)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Notarized PDF email failed for witness ${to}: ${msg.slice(0, 200)}`)
			}
		}

		if (pdfSent === pdfExpected) {
			await db
				.update(quicksignProjects)
				.set({ notarizedPdfEmailedAt: new Date(), updatedAt: new Date() })
				.where(eq(quicksignProjects.id, projectId))
			return "done"
		}

		return "retry"
	}

	/**
	 * Meeting instruments intentionally leave quicksign_projects.appointment_id null
	 * (multiple docs per appointment). Resolve via appointment_documents / meeting signatures.
	 */
	private async resolveLinkedAppointmentId(row: {
		appointmentId: string | null
		documentFileObjectId: string
	}): Promise<string | null> {
		return resolveLinkedAppointmentId(row)
	}

	private async isSigningComplete(
		row: {
			id: string
			status: string
			appointmentId: string | null
			documentFileObjectId: string
		},
		enpEmail: string,
		projectUuid: string,
		checkDoconchainStatus: boolean
	): Promise<boolean> {
		if (row.status === "completed") return true

		const appointmentId = await this.resolveLinkedAppointmentId(row)
		if (appointmentId) {
			const sigRows = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
					)
				)
			if (sigRows.length > 0 && sigRows.every(r => r.status === "signed")) return true
		}

		const qsSigners = await db
			.select({ signedAt: quicksignSigners.signedAt })
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, row.id))
		if (qsSigners.length > 0 && qsSigners.every(s => s.signedAt !== null)) return true

		if (!checkDoconchainStatus) return false

		try {
			const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
			const details = await this.dc.getProjectDetails({ token, projectUuid })
			return Boolean(details && isDoconchainProjectCompleted(details))
		} catch {
			return false
		}
	}

	private async resolveDeliveryRecipients(
		row: {
			id: string
			enpUserId: string
			appointmentId: string | null
			documentFileObjectId: string
		},
		enpEmail: string
	): Promise<{ principals: string[]; witnesses: string[] }> {
		return resolveDeliveryRecipients(row, enpEmail)
	}

	/** Public verify URL for a qsign-sealed project, when an access row exists. */
	private async qsignVerifyUrl(projectId: string): Promise<string | null> {
		const access = await findQsignDocumentAccessForProject(projectId)
		if (!access) return null
		return qsignDocumentVerifyUrl(access.verificationCode)
	}

	/** Idempotently post the Quanby Legal document-ready DM (ENP + principal threads). */
	private async postDocumentReadyDm(row: {
		id: string
		enpUserId: string
		title: string
		signingMode: string
		appointmentId: string | null
		documentFileObjectId: string
	}): Promise<void> {
		try {
			const principalUserId = await this.resolvePrincipalUserId(row)
			const notarizationMode = await this.resolveNotarizationMode(row)
			const posted = await this.messages.postDocumentReadySystemMessage({
				enpUserId: row.enpUserId,
				principalUserId,
				documentTitle: row.title,
				notarizationMode,
				isPreSigned: row.signingMode === "pre_signed",
				projectId: row.id,
			})
			if (posted) {
				this.log.log(
					`Document-ready notice posted to Messages for project ${row.id} (ENP + principal, ${notarizationMode ?? "IEN"})`
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`Document-ready Messages post failed for project ${row.id}: ${msg.slice(0, 200)}`
			)
		}
	}

	/** REN when the linked appointment is remote/hybrid; otherwise IEN (in-person / standalone). */
	private async resolveNotarizationMode(row: {
		appointmentId: string | null
		documentFileObjectId: string
	}): Promise<"REN" | "IEN"> {
		const appointmentId = await this.resolveLinkedAppointmentId(row)
		if (!appointmentId) return "IEN"
		const [appt] = await db
			.select({ sessionMode: appointments.sessionMode })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		return appt?.sessionMode === "in_person" ? "IEN" : "REN"
	}

	private async resolvePrincipalUserId(row: {
		id: string
		appointmentId: string | null
		documentFileObjectId: string
	}): Promise<string | null> {
		return resolvePrincipalUserId(row)
	}

	private async loadEnpRow(enpUserId: string) {
		const [row] = await db
			.select({
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		return row
	}
}
