import { Inject, Injectable, Logger } from "@nestjs/common"
import { and, eq, inArray } from "drizzle-orm"

import {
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

import { EMAIL_ADAPTER, type EmailAdapter } from "./email-adapter"
import { buildNotarizedPdfDeliveryEmail } from "./notarized-pdf-delivery-email"

/** Background retry schedule (~5 min total); avoids blocking HTTP handlers or sync polls. */
const DELIVERY_RETRY_DELAYS_MS = [
	0, 2_000, 4_000, 8_000, 12_000, 20_000, 30_000, 45_000, 60_000, 90_000, 120_000,
]

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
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
		private readonly notarizedArchive: NotarizedPdfArchiveService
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
		if (row.notarizedPdfEmailedAt) return "done"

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

		const recipients = await this.resolveDeliveryRecipients(row, enp.email)
		if (recipients.principals.length === 0 && recipients.witnesses.length === 0) {
			this.log.debug(
				`Notarized PDF delivery: no principal/witness recipients for project ${projectId}`
			)
			return "abort"
		}

		const token = await this.dc.getAccessToken(enp.email, { allowOrgFallback: false })
		const pdfBytes = await this.dc.fetchNotarizedPdfBytes({
			token,
			projectUuid,
			tryVault: opts.tryVault,
			forceVaultScan: opts.tryVault,
		})
		if (!pdfBytes) return "retry"

		const pdf = await this.notarizedArchive.stampPdfForProject(pdfBytes, projectUuid)

		await this.notarizedArchive.archiveQuicksignProjectPdf(projectId, pdf).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Notarized PDF S3 archive during email job: ${msg.slice(0, 200)}`)
		})

		const enpName = formatEnpName(enp)
		const documentPassword = row.documentPassword?.trim() || undefined

		let sent = 0
		const expected = recipients.principals.length + recipients.witnesses.length

		for (const to of recipients.principals) {
			const mail = buildNotarizedPdfDeliveryEmail({
				documentTitle: row.title,
				enpName,
				documentPassword,
			})
			try {
				await this.email.sendNotarizedPdfDelivery(to, {
					...mail,
					pdf,
				})
				sent += 1
				this.log.log(`Notarized PDF + password emailed to principal ${to} (project ${projectId})`)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Notarized PDF email failed for principal ${to}: ${msg.slice(0, 200)}`)
			}
		}

		for (const to of recipients.witnesses) {
			const mail = buildNotarizedPdfDeliveryEmail({
				documentTitle: row.title,
				enpName,
			})
			try {
				await this.email.sendNotarizedPdfDelivery(to, {
					...mail,
					pdf,
				})
				sent += 1
				this.log.log(`Notarized PDF emailed to witness ${to} (project ${projectId})`)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`Notarized PDF email failed for witness ${to}: ${msg.slice(0, 200)}`)
			}
		}

		if (sent === expected) {
			await db
				.update(quicksignProjects)
				.set({ notarizedPdfEmailedAt: new Date(), updatedAt: new Date() })
				.where(eq(quicksignProjects.id, projectId))
			return "done"
		}

		return "retry"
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

		if (row.appointmentId) {
			const sigRows = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, row.appointmentId),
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

		if (row.appointmentId) {
			const meetingSigners = await db
				.select({
					signerUserId: meetingSignatureRequests.signerUserId,
					signerRole: meetingSignatureRequests.signerRole,
				})
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, row.appointmentId),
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
		}

		return { principals: [...principals.values()], witnesses: [...witnesses.values()] }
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
