import { Inject, Injectable, Logger } from "@nestjs/common"
import { and, eq, inArray, sql } from "drizzle-orm"

import {
	appointmentDocuments,
	appointments,
	enpProfiles,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { isDoconchainProjectCompleted } from "@/services/doconchain/doconchain-project-details"
import { resolvePreferredDoconchainApiCredentialsForEnpUser } from "@/services/doconchain/resolve-doconchain-api-credentials"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import { MessagesService } from "@/modules/v1/messages/messages.service"

import { buildDocumentPasswordNoticeEmail } from "./document-password-notice-email"
import { EMAIL_ADAPTER, type EmailAdapter } from "./email-adapter"
import { buildNotarizedPdfDeliveryEmail } from "./notarized-pdf-delivery-email"

/** Background retry schedule (~5 min total); avoids blocking HTTP handlers or sync polls. */
const DELIVERY_RETRY_DELAYS_MS = [
	0, 2_000, 4_000, 8_000, 12_000, 20_000, 30_000, 45_000, 60_000, 90_000, 120_000,
]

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

	constructor(
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly dc: DoconchainAdapterService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly messages: MessagesService
	) {}

	/** Fire-and-forget with idempotent background retries (safe to call from meeting polls). */
	scheduleDeliveryForQuicksignProject(projectId: string): void {
		if (this.activeJobs.has(projectId)) return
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
					tryVault: attempt >= 3,
					checkDoconchainStatus: attempt === 0 || attempt % 4 === 0,
				})
				if (outcome === "done") return
				if (outcome === "abort") return
			}
			this.log.warn(
				`Notarized PDF email not sent after ${DELIVERY_RETRY_DELAYS_MS.length} attempts (project ${projectId})`
			)
		} finally {
			this.activeJobs.delete(projectId)
		}
	}

	private async tryDeliverOnce(
		projectId: string,
		opts: { tryVault: boolean; checkDoconchainStatus: boolean }
	): Promise<"done" | "retry" | "abort"> {
		const [row] = await db
			.select({
				id: quicksignProjects.id,
				enpUserId: quicksignProjects.enpUserId,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				documentPassword: quicksignProjects.documentPassword,
				notarizedPdfEmailedAt: quicksignProjects.notarizedPdfEmailedAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)

		if (!row?.doconchainProjectUuid?.trim()) return "abort"
		if (row.notarizedPdfEmailedAt) {
			// PDF emails already sent (possibly before the Quanby Legal DM feature existed, or in a
			// prior run). Ensure the password DM is posted idempotently so REN/IEN threads aren't missed.
			await this.postDocumentPasswordDm(row)
			return "done"
		}

		const projectUuid = row.doconchainProjectUuid.trim()
		const enp = await this.loadEnpRow(row.enpUserId)
		if (!enp?.email) return "abort"

		const signingComplete = await this.isSigningComplete(
			row,
			enp.email,
			projectUuid,
			opts.checkDoconchainStatus
		)
		if (!signingComplete) return "retry"

		// Post the Quanby Legal password DM as soon as signing is complete — independent of the
		// sealed-PDF fetch below (which can lag for REN live meetings). Idempotent via content dedupe.
		await this.postDocumentPasswordDm(row)

		const recipients = await this.resolveDeliveryRecipients(row, enp.email)
		const passwordRecipients = uniqueRecipientEmails([enp.email, ...recipients.principals])
		const witnessOnlyRecipients = recipients.witnesses.filter(
			w => !passwordRecipients.some(p => p.toLowerCase() === w.toLowerCase())
		)

		if (passwordRecipients.length === 0 && witnessOnlyRecipients.length === 0) {
			this.log.warn(
				`Notarized PDF delivery: no ENP/principal/witness recipients for project ${projectId}`
			)
			return "abort"
		}

		const documentPassword = row.documentPassword?.trim() || undefined
		if (!documentPassword) {
			this.log.warn(
				`Notarized PDF delivery: missing document_password for project ${projectId} — password emails skipped`
			)
		}

		const apiCreds = await resolvePreferredDoconchainApiCredentialsForEnpUser(row.enpUserId)
		const token = await this.dc
			.getAccessToken(enp.email, {
				allowOrgFallback: false,
				preferGenerated: true,
				...(apiCreds ?? {}),
			})
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				if (
					/user not found/i.test(msg) ||
					/\b429\b/.test(msg) ||
					/rate limited/i.test(msg) ||
					/cooling down/i.test(msg)
				) {
					this.log.warn(
						`Notarized PDF delivery aborted (DocOnChain token unavailable) project=${projectId}: ${msg.slice(0, 160)}`
					)
					return null
				}
				throw e
			})
		if (!token) return "abort"
		const pdfBytes = await this.dc.fetchNotarizedPdfBytes({
			token,
			projectUuid,
			tryVault: opts.tryVault,
			forceVaultScan: opts.tryVault,
		})
		if (!pdfBytes) return "retry"

		await this.notarizedArchive.archiveQuicksignProjectPdf(projectId, pdfBytes).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF S3 archive during email job: ${msg.slice(0, 200)}`)
		})

		const enpName = formatEnpName(enp)

		let passwordSent = 0
		let pdfSent = 0
		const passwordExpected = documentPassword ? passwordRecipients.length : 0
		const pdfExpected = passwordRecipients.length + witnessOnlyRecipients.length

		if (documentPassword) {
			const passwordMail = buildDocumentPasswordNoticeEmail({
				documentTitle: row.title,
				enpName,
				documentPassword,
			})
			for (const to of passwordRecipients) {
				try {
					await this.email.sendDocumentPasswordNotice(to, passwordMail)
					passwordSent += 1
					this.log.log(`Document password emailed to ${to} (project ${projectId})`)
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`Document password email failed for ${to}: ${msg.slice(0, 200)}`)
				}
			}
		}

		for (const to of passwordRecipients) {
			const mail = buildNotarizedPdfDeliveryEmail({
				documentTitle: row.title,
				enpName,
				documentPassword,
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

		if (passwordSent === passwordExpected && pdfSent === pdfExpected) {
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
		const linked = row.appointmentId?.trim()
		if (linked) return linked

		const fileId = row.documentFileObjectId?.trim()
		if (!fileId) return null

		const [docLink] = await db
			.select({ appointmentId: appointmentDocuments.appointmentId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.fileObjectId, fileId))
			.limit(1)
		if (docLink?.appointmentId?.trim()) return docLink.appointmentId

		const [sigLink] = await db
			.select({ appointmentId: meetingSignatureRequests.appointmentId })
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.documentFileObjectId, fileId))
			.limit(1)
		return sigLink?.appointmentId?.trim() || null
	}

	private async isSigningComplete(
		row: {
			id: string
			enpUserId: string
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
			const apiCreds = await resolvePreferredDoconchainApiCredentialsForEnpUser(row.enpUserId)
			const token = await this.dc.getAccessToken(enpEmail, {
				allowOrgFallback: false,
				preferGenerated: true,
				...(apiCreds ?? {}),
			})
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
		const enpNorm = enpEmail.trim().toLowerCase()
		const principals = new Map<string, string>()
		const witnesses = new Map<string, string>()

		const qsSigners = await db
			.select({ email: quicksignSigners.email, role: quicksignSigners.role })
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, row.id))

		for (const s of qsSigners) {
			const email = s.email.trim()
			if (!email || email.toLowerCase() === enpNorm) continue
			if (s.role === "principal") principals.set(email.toLowerCase(), email)
			else if (s.role === "witness") witnesses.set(email.toLowerCase(), email)
		}

		const appointmentId = await this.resolveLinkedAppointmentId(row)
		if (appointmentId) {
			const meetingSigners = await db
				.select({
					signerUserId: meetingSignatureRequests.signerUserId,
					signerRole: meetingSignatureRequests.signerRole,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId)
					)
				)

			const principalWitness = meetingSigners.filter(
				s => s.signerRole === "principal" || s.signerRole === "witness"
			)
			const userIds = principalWitness.map(s => s.signerUserId)
			if (userIds.length > 0) {
				const userRows = await db
					.select({ id: users.id, email: users.email })
					.from(users)
					.where(inArray(users.id, userIds))
				const roleByUserId = new Map(principalWitness.map(s => [s.signerUserId, s.signerRole]))
				for (const u of userRows) {
					const email = u.email?.trim()
					if (!email || email.toLowerCase() === enpNorm) continue
					const role = roleByUserId.get(u.id)
					if (role === "principal") principals.set(email.toLowerCase(), email)
					else if (role === "witness") witnesses.set(email.toLowerCase(), email)
				}
			}

			if (principals.size === 0) {
				const [clientRow] = await db
					.select({ email: users.email })
					.from(appointments)
					.innerJoin(users, eq(users.id, appointments.clientUserId))
					.where(eq(appointments.id, appointmentId))
					.limit(1)
				const clientEmail = clientRow?.email?.trim()
				if (clientEmail && clientEmail.toLowerCase() !== enpNorm) {
					principals.set(clientEmail.toLowerCase(), clientEmail)
				}
			}
		}

		return { principals: [...principals.values()], witnesses: [...witnesses.values()] }
	}

	/** Idempotently post the Quanby Legal password DM (ENP + principal threads) for a project. */
	private async postDocumentPasswordDm(row: {
		id: string
		enpUserId: string
		title: string
		signingMode: string
		appointmentId: string | null
		documentFileObjectId: string
		documentPassword: string | null
	}): Promise<void> {
		const documentPassword = row.documentPassword?.trim()
		if (!documentPassword) return

		try {
			const principalUserId = await this.resolvePrincipalUserId(row)
			const notarizationMode = await this.resolveNotarizationMode(row)
			const posted = await this.messages.postDocumentPasswordSystemMessage({
				enpUserId: row.enpUserId,
				principalUserId,
				documentTitle: row.title,
				documentPassword,
				notarizationMode,
				isPreSigned: row.signingMode === "pre_signed",
			})
			if (posted) {
				this.log.log(
					`Document password posted to Messages for project ${row.id} (ENP + principal, ${notarizationMode ?? "IEN"})`
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(
				`Document password Messages post failed for project ${row.id}: ${msg.slice(0, 200)}`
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
		const appointmentId = await this.resolveLinkedAppointmentId(row)
		if (appointmentId) {
			// Prefer the document principal signer (covers proxy / multi-party meetings).
			const [principalSigner] = await db
				.select({ signerUserId: meetingSignatureRequests.signerUserId })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId),
						eq(meetingSignatureRequests.signerRole, "principal")
					)
				)
				.limit(1)
			if (principalSigner?.signerUserId?.trim()) return principalSigner.signerUserId

			const [appt] = await db
				.select({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (appt?.clientUserId?.trim()) return appt.clientUserId
		} else {
			// Signature rows without a file→appointment document link (rare race).
			const [principalByFile] = await db
				.select({ signerUserId: meetingSignatureRequests.signerUserId })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.documentFileObjectId, row.documentFileObjectId),
						eq(meetingSignatureRequests.signerRole, "principal")
					)
				)
				.limit(1)
			if (principalByFile?.signerUserId?.trim()) return principalByFile.signerUserId
		}

		const principalSigners = await db
			.select({ email: quicksignSigners.email })
			.from(quicksignSigners)
			.where(and(eq(quicksignSigners.projectId, row.id), eq(quicksignSigners.role, "principal")))

		for (const signer of principalSigners) {
			const email = signer.email.trim().toLowerCase()
			if (!email) continue
			const [user] = await db
				.select({ id: users.id })
				.from(users)
				.where(sql`lower(${users.email}) = ${email}`)
				.limit(1)
			if (user?.id) return user.id
		}

		return null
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
