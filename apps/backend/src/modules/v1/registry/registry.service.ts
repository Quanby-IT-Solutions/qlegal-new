import { ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, count, desc, eq, gte, inArray, like, lt } from "drizzle-orm"

import type {
	BulkScSyncResult,
	CreateRegistryAct,
	FinalizeSessionDraftInput,
	RegistryAct,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	enpProfiles,
	fileObjects,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	users,
} from "@repo/db/schema"
import { db } from "@/common/database/database.client"
import { doconchainOrgEmailFallback, env } from "@/config/env.config"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { ScRegistryAdapterService } from "@/services/sc-registry/sc-registry-adapter.service"

const ACT_TYPES: RegistryAct["actType"][] = [
	"deed_of_sale",
	"affidavit",
	"special_power_of_attorney",
	"general_power_of_attorney",
	"acknowledgment",
	"jurat",
	"oath",
	"certification",
	"protest",
	"deposition",
	"other",
]

function isActType(v: string): v is RegistryAct["actType"] {
	return (ACT_TYPES as string[]).includes(v)
}

function mapNotarizationLabelToActType(label: string): RegistryAct["actType"] {
	const snake = label.trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
	if (isActType(snake)) return snake
	const lower = label.toLowerCase()
	if (lower.includes("deed") && lower.includes("sale")) return "deed_of_sale"
	if (lower.includes("affidavit")) return "affidavit"
	if (lower.includes("special") && lower.includes("power")) return "special_power_of_attorney"
	if (lower.includes("general") && lower.includes("power")) return "general_power_of_attorney"
	if (lower.includes("acknowledgment")) return "acknowledgment"
	if (lower.includes("jurat")) return "jurat"
	if (lower.includes("oath")) return "oath"
	if (lower.includes("certif")) return "certification"
	if (lower.includes("protest")) return "protest"
	if (lower.includes("deposition")) return "deposition"
	return "other"
}

function parsePartiesLine(line: string): { name: string; role: string }[] {
	return line
		.split(/\s*&\s+/g)
		.map(part => part.trim())
		.filter(Boolean)
		.map(chunk => {
			const m = chunk.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
			if (m?.[1] && m[2]) return { name: m[1].trim(), role: m[2].trim() }
			return { name: chunk, role: "Party" }
		})
}

function toIso(d: Date | null | undefined): string | null {
	if (!d) return null
	return d.toISOString()
}

function fileLabelFromS3Key(key: string): string {
	const base = key.split("/").pop() ?? key
	try {
		return decodeURIComponent(base)
	} catch {
		return base
	}
}

function parseFeesFromDescription(description: string | null): number | null {
	if (!description) return null
	const m = description.match(/Fees:\s*PHP\s*(\d+)/i)
	if (!m?.[1]) return null
	const n = Number.parseInt(m[1], 10)
	return Number.isFinite(n) ? n : null
}

const DOCONCHAIN_PROJECT_LINE =
	/Doc\s*On\s*Chain\s+project\s*:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

/** Meeting-sync acts prefix the first description line — used when the DocOnChain line is missing/outdated. */
const QLEGAL_FILE_PREFIX = /^qlegal-file:([^\s\r\n]+)/m

function parseDoconchainProjectUuidFromDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const m = description.match(DOCONCHAIN_PROJECT_LINE)
	const raw = m?.[1]?.trim().toLowerCase()
	return raw || null
}

function parseFileObjectIdFromRegistryDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const m = description.match(QLEGAL_FILE_PREFIX)
	return m?.[1]?.trim() || null
}

function collectRegistryFallbackFileIds(rows: (typeof registryActs.$inferSelect)[]): string[] {
	const ids: string[] = []
	for (const row of rows) {
		if (parseDoconchainProjectUuidFromDescription(row.description)) continue
		const fid = parseFileObjectIdFromRegistryDescription(row.description)
		if (fid) ids.push(fid)
	}
	return ids
}

async function quicksignDoconchainByFileIds(
	enpUserId: string,
	fileIds: string[]
): Promise<Map<string, string>> {
	const uniq = [...new Set(fileIds.filter(Boolean))]
	if (uniq.length === 0) return new Map()
	const qpRows = await db
		.select({
			fileId: quicksignProjects.documentFileObjectId,
			dc: quicksignProjects.doconchainProjectUuid,
			createdAt: quicksignProjects.createdAt,
		})
		.from(quicksignProjects)
		.where(and(eq(quicksignProjects.enpUserId, enpUserId), inArray(quicksignProjects.documentFileObjectId, uniq)))

	const best = new Map<string, string>()
	const sorted = [...qpRows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
	for (const r of sorted) {
		const u = r.dc?.trim()
		if (!u) continue
		if (!best.has(r.fileId)) best.set(r.fileId, u)
	}
	return best
}

function formatEnpPartyName(row: {
	prefix: string | null
	firstName: string
	lastName: string
	suffix: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	return parts.join(" ").trim() || "Notary"
}

function rowToAct(
	row: typeof registryActs.$inferSelect,
	doconchainFallbackByFileId: Map<string, string>
): RegistryAct {
	const parties = row.parties as { name: string; role: string }[]
	const fromDesc = parseDoconchainProjectUuidFromDescription(row.description)
	const fileId = parseFileObjectIdFromRegistryDescription(row.description)
	const fromQs = fileId ? (doconchainFallbackByFileId.get(fileId)?.trim().toLowerCase() ?? null) : null

	return {
		id: row.id,
		enpId: row.enpUserId,
		actNumber: row.actNumber,
		actType: row.actType,
		title: row.title,
		parties,
		executedAt: row.executedAt.toISOString(),
		documentUrl: row.documentUrl ?? null,
		doconchainProjectUuid: fromDesc ?? fromQs,
		scStatus: row.scStatus,
		scSubmittedAt: toIso(row.scSubmittedAt),
		scSyncedAt: toIso(row.scSyncedAt),
		scRejectionReason: row.scRejectionReason ?? null,
		scExternalRef: row.scExternalRef ?? null,
		appointmentId: row.appointmentId ?? null,
		bookNo: row.bookNo ?? null,
		pageNo: row.pageNo ?? null,
		feePhp: row.feePhp ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}
}

@Injectable()
export class RegistryService {
	private readonly log = new Logger(RegistryService.name)

	constructor(
		private readonly scRegistry: ScRegistryAdapterService,
		private readonly dc: DoconchainAdapterService
	) {}

	async userHasEnpProfile(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return Boolean(row)
	}

	/**
	 * Registry rows are only for instruments that finished the full meeting signing chain:
	 * plotting confirmed, every QuickSign signer row signed, ENP seal (`completedAt`), and
	 * — when `meeting_signature_requests` exists — every in-meeting request marked signed.
	 * Mere uploads or draft / partial projects never create acts.
	 */
	private async isMeetingDocumentFullyExecutedForRegistry(
		appointmentId: string,
		documentFileObjectId: string,
		project: typeof quicksignProjects.$inferSelect,
		signers: (typeof quicksignSigners.$inferSelect)[],
		enpEmailNorm: string
	): Promise<boolean> {
		if (signers.length === 0) return false
		if (!project.plotCompletedAt) return false
		if (!signers.every(s => s.signedAt != null)) return false

		const enpOnSignerLedger = enpEmailNorm
			? signers.some(s => s.email.trim().toLowerCase() === enpEmailNorm)
			: false
		if (!enpOnSignerLedger && !project.completedAt) return false

		try {
			const internal = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, appointmentId),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
					)
				)
			if (internal.length > 0) {
				return internal.every(r => r.status === "signed")
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`meeting_signature_requests read in registry sync: ${msg.slice(0, 200)}`)
		}
		return true
	}

	private resolveExecutedAt(
		project: typeof quicksignProjects.$inferSelect,
		signers: (typeof quicksignSigners.$inferSelect)[]
	): Date {
		let best = project.completedAt ?? null
		for (const s of signers) {
			if (!s.signedAt) continue
			if (!best || s.signedAt > best) best = s.signedAt
		}
		return best ?? new Date()
	}

	private doconchainTokenEmailsForRegistry(enpEmail: string | null | undefined): string[] {
		const emails: string[] = []
		const trimmed = enpEmail?.trim()
		if (trimmed) emails.push(trimmed)
		const orgFb = doconchainOrgEmailFallback()?.trim()
		if (orgFb && !emails.some(x => x.toLowerCase() === orgFb.toLowerCase())) emails.push(orgFb)
		return emails
	}

	/** Same resolution tiers as in-meeting `listMeetingDocumentSigners` (vault + project GET). */
	private async resolveNotarizedPdfUrlForMeetingProject(
		projectUuid: string,
		tokenEmails: string[],
	): Promise<string | null> {
		const baseUrl = env.DOCONCHAIN_API_URL ?? ""
		const pdfBudgetMs = 12_000
		for (const tokenEmail of tokenEmails) {
			let token: string
			try {
				token = await this.dc.getAccessToken(tokenEmail, { allowMock: true })
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.debug(`registry vault token (${tokenEmail.slice(0, 3)}…): ${msg.slice(0, 120)}`)
				continue
			}
			if (!token || token.startsWith("mock_dc_token_")) continue

			const fastUrl = await Promise.race([
				this.dc.fetchSignedPdfUrlFromProjectFast({ token, projectUuid }),
				new Promise<string | undefined>(resolve => {
					setTimeout(() => resolve(undefined), pdfBudgetMs)
				}),
			])
			if (fastUrl?.trim()) return fastUrl.trim()

			const direct = await this.dc.tryFetchSealedPdfUrlFromProjectGet(token, baseUrl, projectUuid)
			if (direct?.trim()) return direct.trim()

			const vault = await this.dc.resolveVaultNotarizedPdf({ token, projectUuid })
			if (vault.outcome === "ok" && vault.signedPdfUrl?.trim()) return vault.signedPdfUrl.trim()

			const legacy = await this.dc.fetchVaultItemForProject({ token, projectUuid })
			if (legacy?.signedPdfUrl?.trim()) return legacy.signedPdfUrl.trim()
		}
		return null
	}

	/**
	 * After an ENP ends a meeting, register each **fully completed signed** QuickSign document
	 * (not mere uploads): plotting done, every signer signed, ENP seal when not on the signer ledger.
	 * Acts are numbered in **signing completion order** (last signature time, then upload order).
	 */
	async syncActsFromEndedMeeting(args: { appointmentId: string; enpUserId: string }): Promise<{ created: number }> {
		let created = 0
		try {
			const [appt] = await db.select().from(appointments).where(eq(appointments.id, args.appointmentId)).limit(1)
			if (!appt || appt.enpUserId !== args.enpUserId) return { created: 0 }

			const [enpEmailRow] = await db.select({ email: users.email }).from(users).where(eq(users.id, args.enpUserId)).limit(1)
			const enpEmailNorm = enpEmailRow?.email?.trim().toLowerCase() ?? ""
			const tokenEmails = this.doconchainTokenEmailsForRegistry(enpEmailRow?.email)

			const [enpProf] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, args.enpUserId)).limit(1)
			const enpDisplayName = enpProf ? formatEnpPartyName(enpProf) : "Notary"

			const docLinks = await db
				.select()
				.from(appointmentDocuments)
				.where(eq(appointmentDocuments.appointmentId, args.appointmentId))
				.orderBy(asc(appointmentDocuments.createdAt))

			type RegistrySyncCandidate = {
				link: (typeof docLinks)[number]
				project: typeof quicksignProjects.$inferSelect
				signers: (typeof quicksignSigners.$inferSelect)[]
				titleBase: string
				executedAt: Date
				actType: RegistryAct["actType"]
				feePhp: number | null
				parties: { name: string; role: string }[]
				dedupePrefix: string
				doconchainProjectUuid: string
			}

			const candidates: RegistrySyncCandidate[] = []

			for (const link of docLinks) {
				const dedupePrefix = `qlegal-file:${link.fileObjectId}`

				const [project] = await db
					.select()
					.from(quicksignProjects)
					.where(
						and(
							eq(quicksignProjects.enpUserId, args.enpUserId),
							eq(quicksignProjects.documentFileObjectId, link.fileObjectId)
						)
					)
					.orderBy(desc(quicksignProjects.createdAt))
					.limit(1)

				if (!project?.doconchainProjectUuid) continue

				const signers = await db
					.select()
					.from(quicksignSigners)
					.where(eq(quicksignSigners.projectId, project.id))
					.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

				if (
					!(await this.isMeetingDocumentFullyExecutedForRegistry(
						args.appointmentId,
						link.fileObjectId,
						project,
						signers,
						enpEmailNorm
					))
				) {
					continue
				}

				const [fileRow] = await db.select().from(fileObjects).where(eq(fileObjects.id, link.fileObjectId)).limit(1)
				const titleBase = fileRow ? fileLabelFromS3Key(fileRow.s3Key) : project.title
				const actType = mapNotarizationLabelToActType(project.title)
				const feePhp = parseFeesFromDescription(project.description)

				const parties: { name: string; role: string }[] = signers.map(s => ({
					name: `${s.firstName} ${s.lastName}`.trim(),
					role:
						enpEmailNorm && s.email.trim().toLowerCase() === enpEmailNorm ? "Notary" : "Principal",
				}))
				if (!parties.some(p => p.role === "Notary")) {
					parties.push({ name: enpDisplayName, role: "Notary" })
				}

				candidates.push({
					link,
					project,
					signers,
					titleBase,
					executedAt: this.resolveExecutedAt(project, signers),
					actType,
					feePhp,
					parties,
					dedupePrefix,
					doconchainProjectUuid: project.doconchainProjectUuid,
				})
			}

			candidates.sort((a, b) => {
				const bySeal = a.executedAt.getTime() - b.executedAt.getTime()
				if (bySeal !== 0) return bySeal
				return a.link.createdAt.getTime() - b.link.createdAt.getTime()
			})

			for (const candidate of candidates) {
				const dedupePrefix = candidate.dedupePrefix
				const [existingDup] = await db
					.select({ id: registryActs.id, documentUrl: registryActs.documentUrl })
					.from(registryActs)
					.where(and(eq(registryActs.appointmentId, args.appointmentId), like(registryActs.description, `${dedupePrefix}%`)))
					.limit(1)

				const documentUrl = await this.resolveNotarizedPdfUrlForMeetingProject(
					candidate.doconchainProjectUuid,
					tokenEmails
				)

				if (existingDup) {
					if (!existingDup.documentUrl?.trim() && documentUrl) {
						await db
							.update(registryActs)
							.set({ documentUrl, updatedAt: new Date() })
							.where(eq(registryActs.id, existingDup.id))
						this.log.log(
							`syncActsFromEndedMeeting backfilled document_url act=${existingDup.id} appointment=${args.appointmentId}`,
						)
					}
					continue
				}

				const actNumber = await this.nextActNumber(args.enpUserId)
				const now = new Date()
				const descBody = `DocOnChain project: ${candidate.doconchainProjectUuid}`
				await db.insert(registryActs).values({
					enpUserId: args.enpUserId,
					appointmentId: args.appointmentId,
					actNumber,
					actType: candidate.actType,
					title: candidate.titleBase,
					parties: candidate.parties,
					executedAt: candidate.executedAt,
					documentUrl,
					bookNo: null,
					pageNo: null,
					feePhp: candidate.feePhp,
					description: `${dedupePrefix}\n${descBody}`,
					scStatus: "draft",
					scSubmittedAt: null,
					scSyncedAt: null,
					scRejectionReason: null,
					scExternalRef: null,
					createdAt: now,
					updatedAt: now,
				})
				created++
				this.log.log(
					`syncActsFromEndedMeeting act=${actNumber} appointment=${args.appointmentId} file=${candidate.link.fileObjectId} documentUrl=${documentUrl ? "present" : "pending"}`,
				)
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(`syncActsFromEndedMeeting failed: ${msg.slice(0, 400)}`)
		}
		return { created }
	}

	async findAllForEnp(enpUserId: string): Promise<RegistryAct[]> {
		const rows = await db
			.select()
			.from(registryActs)
			.where(eq(registryActs.enpUserId, enpUserId))
			.orderBy(desc(registryActs.createdAt))
		const dcMap = await quicksignDoconchainByFileIds(enpUserId, collectRegistryFallbackFileIds(rows))
		return rows.map(r => rowToAct(r, dcMap))
	}

	async findOneForEnp(enpUserId: string, id: string): Promise<RegistryAct> {
		const [row] = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.id, id), eq(registryActs.enpUserId, enpUserId)))
			.limit(1)
		if (!row) throw new NotFoundException(`Registry act ${id} not found`)
		const dcMap = await quicksignDoconchainByFileIds(enpUserId, collectRegistryFallbackFileIds([row]))
		return rowToAct(row, dcMap)
	}

	/**
	 * Re-queries DocOnChain vault (`GET …/vault/items/{projectUuid}`) and persists `document_url`
	 * when the project is completed and a downloadable URL is present — fixes rows created while
	 * the vault was still pending.
	 */
	async refreshNotarizedPdfFromVault(enpUserId: string, actId: string): Promise<RegistryAct> {
		const [row] = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.id, actId), eq(registryActs.enpUserId, enpUserId)))
			.limit(1)
		if (!row) throw new NotFoundException(`Registry act ${actId} not found`)

		const dcMap = await quicksignDoconchainByFileIds(enpUserId, collectRegistryFallbackFileIds([row]))
		const projectUuid = rowToAct(row, dcMap).doconchainProjectUuid
		if (!projectUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This registry entry has no DocOnChain project linked. Fetching the notarized PDF is only available for acts created from a completed meeting session.",
			})
		}

		const [enpEmailRow] = await db.select({ email: users.email }).from(users).where(eq(users.id, enpUserId)).limit(1)
		const email = enpEmailRow?.email?.trim()
		if (!email) {
			throw new ORPCError("BAD_REQUEST", { message: "Account email is required to authenticate with DocOnChain." })
		}

		let token: string
		try {
			token = await this.dc.getAccessToken(email, { allowMock: true })
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`DocOnChain token for registry vault refresh: ${msg.slice(0, 200)}`)
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not authenticate with DocOnChain. Check DOCONCHAIN_API_URL and API credentials.",
			})
		}

		if (token.startsWith("mock_dc_token_")) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"DocOnChain is not configured (mock token). Set DOCONCHAIN_API_URL and client credentials (or DOCONCHAIN_API_TOKEN) to fetch vault documents.",
			})
		}

		let vaultOutcome = await this.dc.resolveVaultNotarizedPdf({ token, projectUuid })
		if (vaultOutcome.outcome === "unauthorized") {
			this.dc.clearTokenCacheForEmail(email)
			const orgFb = doconchainOrgEmailFallback()?.trim()
			if (orgFb) this.dc.clearTokenCacheForEmail(orgFb)
			try {
				token = await this.dc.getAccessToken(email, { allowMock: true })
			} catch {
				/* keep prior token for error path */
			}
			if (!token.startsWith("mock_dc_token_")) {
				vaultOutcome = await this.dc.resolveVaultNotarizedPdf({ token, projectUuid })
			}
		}
		if (vaultOutcome.outcome !== "ok") {
			switch (vaultOutcome.outcome) {
				case "unauthorized":
					throw new ORPCError("UNAUTHORIZED", {
						message: vaultOutcome.detail,
					})
				case "still_sealing":
					throw new HttpException(
						{
							success: false,
							error: {
								code: "VAULT_STILL_PROCESSING",
								message: vaultOutcome.detail,
							},
						},
						425
					)
				case "stored_uuid_mismatches_vault_project":
					throw new ORPCError("BAD_REQUEST", {
						message: vaultOutcome.detail,
					})
				case "ready_but_no_download_url":
					throw new ORPCError("BAD_REQUEST", {
						message: `${vaultOutcome.detail} (payload keys: ${vaultOutcome.keySample})`,
					})
				case "vault_item_not_found":
					throw new ORPCError("BAD_REQUEST", {
						message: vaultOutcome.detail,
					})
				default:
					throw new ORPCError("BAD_REQUEST", {
						message: "DocOnChain vault did not return a notarized PDF for this project.",
					})
			}
		}

		const url = vaultOutcome.signedPdfUrl.trim()
		if (!url) {
			throw new ORPCError("BAD_REQUEST", {
				message: "DocOnChain vault did not return a notarized PDF URL.",
			})
		}

		const now = new Date()
		await db
			.update(registryActs)
			.set({ documentUrl: url, updatedAt: now })
			.where(eq(registryActs.id, actId))

		return this.findOneForEnp(enpUserId, actId)
	}

	private async nextActNumber(enpUserId: string): Promise<string> {
		const year = new Date().getFullYear()
		const start = new Date(year, 0, 1)
		const end = new Date(year + 1, 0, 1)
		const [r] = await db
			.select({ c: count() })
			.from(registryActs)
			.where(
				and(eq(registryActs.enpUserId, enpUserId), gte(registryActs.createdAt, start), lt(registryActs.createdAt, end))
			)
		const n = (r?.c ?? 0) + 1
		return `ACT-${year}-${String(n).padStart(3, "0")}`
	}

	async create(enpUserId: string, data: CreateRegistryAct): Promise<RegistryAct> {
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: null,
				actNumber,
				actType: data.actType,
				title: data.title,
				parties: data.parties,
				executedAt: new Date(data.executedAt),
				documentUrl: data.documentUrl ?? null,
				bookNo: null,
				pageNo: null,
				feePhp: null,
				description: null,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to create registry act")
		return rowToAct(row, new Map())
	}

	private async resolveAppointmentId(
		enpUserId: string,
		appointmentId: string | undefined
	): Promise<string | null> {
		if (!appointmentId?.trim()) return null
		const [appt] = await db
			.select({ id: appointments.id, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId.trim()))
			.limit(1)
		if (!appt) return null
		if (appt.enpUserId !== enpUserId) {
			throw new ForbiddenException("Appointment does not belong to this notary")
		}
		return appt.id
	}

	async finalizeSessionDraft(enpUserId: string, input: FinalizeSessionDraftInput): Promise<RegistryAct> {
		const linkedAppointmentId = await this.resolveAppointmentId(enpUserId, input.appointmentId)
		const actType = mapNotarizationLabelToActType(input.draft.notarizationType)
		const parties = parsePartiesLine(input.draft.parties)
		const feeNum = Number.parseInt(input.draft.fee, 10)
		const feePhp = Number.isFinite(feeNum) ? feeNum : null
		const now = new Date()
		const actNumber = await this.nextActNumber(enpUserId)
		const desc = input.draft.description?.trim() || null

		const [row] = await db
			.insert(registryActs)
			.values({
				enpUserId,
				appointmentId: linkedAppointmentId,
				actNumber,
				actType,
				title: input.draft.documentTitle,
				parties,
				executedAt: now,
				documentUrl: null,
				bookNo: input.draft.bookNo.trim(),
				pageNo: input.draft.pageNo.trim(),
				feePhp,
				description: desc,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new NotFoundException("Failed to finalize draft")
		return rowToAct(row, new Map())
	}

	async bulkScSync(enpUserId: string, actIds: string[]): Promise<BulkScSyncResult> {
		if (actIds.length === 0) {
			return { submitted: 0, failed: 0, results: [] }
		}

		const rows = await db
			.select()
			.from(registryActs)
			.where(and(eq(registryActs.enpUserId, enpUserId), inArray(registryActs.id, actIds)))

		const byId = new Map(rows.map(r => [r.id, r]))
		const now = new Date()

		const results = await Promise.all(
			actIds.map(async actId => {
				const row = byId.get(actId)
				if (!row) return { actId, success: false, error: `Act ${actId} not found` } as const

				if (row.scStatus === "sync_failed") {
					return { actId, success: false, error: "SC API connection timeout" } as const
				}

				const submit = await this.scRegistry.submitAct({
					externalActId: row.id,
					actNumber: row.actNumber,
					actType: row.actType,
					title: row.title,
					parties: row.parties as { name: string; role: string }[],
					executedAtIso: row.executedAt.toISOString(),
					bookNo: row.bookNo,
					pageNo: row.pageNo,
					feePhp: row.feePhp,
					description: row.description,
				})

				if (!submit.ok) {
					await db
						.update(registryActs)
						.set({
							scStatus: "sync_failed",
							scRejectionReason: submit.error ?? "SC registry rejected submission",
							updatedAt: now,
						})
						.where(eq(registryActs.id, actId))
					return { actId, success: false, error: submit.error ?? "SC sync failed" } as const
				}

				await db
					.update(registryActs)
					.set({
						scStatus: "pending_review",
						scSubmittedAt: now,
						scExternalRef: submit.externalReference ?? null,
						scRejectionReason: null,
						updatedAt: now,
					})
					.where(eq(registryActs.id, actId))

				return { actId, success: true, error: null } as const
			})
		)

		return {
			submitted: results.filter(r => r.success).length,
			failed: results.filter(r => !r.success).length,
			results: [...results],
		}
	}
}
