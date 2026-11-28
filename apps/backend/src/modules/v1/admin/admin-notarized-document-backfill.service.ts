import { Injectable, Logger, NotFoundException } from "@nestjs/common"
import { and, desc, eq, ilike, isNotNull, or } from "drizzle-orm"

import type {
	AdminBackfillNotarizedDocumentResult,
	AdminBackfillNotarizedDocumentsBatchInput,
	AdminBackfillNotarizedDocumentsBatchResult,
	AdminListNotarizedDocumentsInput,
	AdminListNotarizedDocumentsResult,
	AdminNotarizedDocumentReadiness,
	AdminNotarizedDocumentRow,
} from "@repo/contracts"
import {
	auditEvents,
	enpProfiles,
	fileObjects,
	quicksignProjects,
	registryActs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"

const MEETING_DC_DEDUPE_PREFIX = "qlegal-dc:"
const MEETING_DC_CODE_PREFIX = "qlegal-dc-code:"
const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"
const MEETING_SIGNING_MODE_PREFIX = "qlegal-mode:"

function parseDoconchainDocumentCode(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const part of description.includes("|") ? description.split("|") : [description]) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_DC_CODE_PREFIX)) {
			return segment.slice(MEETING_DC_CODE_PREFIX.length).trim() || null
		}
	}
	return null
}

function parseDoconchainProjectUuid(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const part of description.includes("|") ? description.split("|") : [description]) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_DC_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_DC_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

function parseDocumentFileObjectId(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	for (const part of description.includes("|") ? description.split("|") : [description]) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

function parseSigningMode(
	description: string | null | undefined
): "live" | "pre_signed" | null {
	if (!description?.trim()) return null
	for (const part of description.includes("|") ? description.split("|") : [description]) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_SIGNING_MODE_PREFIX)) {
			const mode = segment.slice(MEETING_SIGNING_MODE_PREFIX.length).trim()
			if (mode === "live" || mode === "pre_signed") return mode
		}
	}
	return null
}

function registryActDescription(
	doconchainProjectUuid: string,
	fileObjectId: string,
	doconchainDocumentCode?: string | null,
	signingMode?: "live" | "pre_signed" | null
): string {
	const parts = [
		`${MEETING_DC_DEDUPE_PREFIX}${doconchainProjectUuid.trim()}`,
		`${MEETING_FILE_DEDUPE_PREFIX}${fileObjectId}`,
	]
	const code = doconchainDocumentCode?.trim()
	if (code) parts.push(`${MEETING_DC_CODE_PREFIX}${code}`)
	if (signingMode === "pre_signed" || signingMode === "live") {
		parts.push(`${MEETING_SIGNING_MODE_PREFIX}${signingMode}`)
	}
	return parts.join("|")
}

function mergeDocumentCodeIntoDescription(
	description: string | null | undefined,
	documentCode: string,
	fallback: { projectUuid: string; fileObjectId: string | null; signingMode: "live" | "pre_signed" }
): string {
	const code = documentCode.trim()
	if (!code) return description?.trim() ?? ""
	const projectUuid =
		parseDoconchainProjectUuid(description) ?? fallback.projectUuid.trim()
	const fileObjectId =
		parseDocumentFileObjectId(description) ?? fallback.fileObjectId?.trim() ?? null
	const signingMode = parseSigningMode(description) ?? fallback.signingMode
	if (projectUuid && fileObjectId) {
		return registryActDescription(projectUuid, fileObjectId, code, signingMode)
	}
	const withoutCode = (description ?? "")
		.split("|")
		.map(s => s.trim())
		.filter(Boolean)
		.filter(s => !s.startsWith(MEETING_DC_CODE_PREFIX))
	withoutCode.push(`${MEETING_DC_CODE_PREFIX}${code}`)
	return withoutCode.join("|")
}

function readinessOf(hasCode: boolean, hasArchive: boolean): AdminNotarizedDocumentReadiness {
	if (hasCode && hasArchive) return "ready"
	if (!hasCode && !hasArchive) return "needs_both"
	if (!hasCode) return "needs_code"
	return "needs_archive"
}

function formatEnpName(row: {
	prefix: string | null
	firstName: string | null
	lastName: string | null
	suffix: string | null
	userName: string | null
}): string {
	const parts = [row.prefix, row.firstName, row.lastName, row.suffix].filter(Boolean)
	const named = parts.join(" ").trim()
	return named || row.userName?.trim() || "Electronic Notary Public"
}

@Injectable()
export class AdminNotarizedDocumentBackfillService {
	private readonly log = new Logger(AdminNotarizedDocumentBackfillService.name)

	constructor(
		private readonly dc: DoconchainAdapterService,
		private readonly archive: NotarizedPdfArchiveService
	) {}

	async list(input: AdminListNotarizedDocumentsInput): Promise<AdminListNotarizedDocumentsResult> {
		const rows = await this.loadCandidateRows()
		const q = input.q?.trim().toLowerCase()
		const filtered = rows.filter(row => {
			if (input.readiness !== "all" && row.readiness !== input.readiness) return false
			if (!q) return true
			return (
				row.title.toLowerCase().includes(q) ||
				row.actNumber?.toLowerCase().includes(q) ||
				row.enpName.toLowerCase().includes(q) ||
				row.enpEmail?.toLowerCase().includes(q) ||
				row.documentCode?.toLowerCase().includes(q) ||
				row.doconchainProjectUuid.toLowerCase().includes(q) ||
				row.quicksignProjectId.toLowerCase().includes(q)
			)
		})

		const counts = {
			all: rows.length,
			ready: 0,
			needs_code: 0,
			needs_archive: 0,
			needs_both: 0,
		}
		for (const row of rows) counts[row.readiness] += 1

		return {
			items: filtered.slice(input.offset, input.offset + input.limit),
			total: filtered.length,
			limit: input.limit,
			offset: input.offset,
			counts,
		}
	}

	async backfillOne(
		quicksignProjectId: string,
		actorUserId: string
	): Promise<AdminBackfillNotarizedDocumentResult> {
		const before = await this.loadRowByProjectId(quicksignProjectId)
		if (!before) throw new NotFoundException("Notarized DocOnChain project not found")

		let archived = false
		let codeFetched = false
		const notes: string[] = []

		if (!before.hasArchivedPdf) {
			const fileId = await this.archive.archiveQuicksignProjectPdf(quicksignProjectId, undefined, {
				bypassDownloadGap: true,
			})
			archived = Boolean(fileId)
			notes.push(archived ? "Archived sealed PDF." : "Could not archive sealed PDF from DocOnChain.")
		} else {
			notes.push("Sealed PDF already archived.")
		}

		if (!before.hasDocumentCode) {
			const code = await this.fetchAndPersistDocumentCode(before)
			codeFetched = Boolean(code)
			notes.push(
				codeFetched
					? `Stored document code ${code}.`
					: "Could not fetch vault document code from DocOnChain."
			)
		} else {
			notes.push("Document code already stored.")
		}

		await db.insert(auditEvents).values({
			actorUserId,
			subOrgId: null,
			eventType: "admin_notarized_document_backfill",
			targetTable: "quicksign_projects",
			targetId: quicksignProjectId,
			payload: {
				archived,
				codeFetched,
				beforeReadiness: before.readiness,
			},
		})

		const row = (await this.loadRowByProjectId(quicksignProjectId)) ?? before
		return {
			ok: true,
			row,
			archived,
			codeFetched,
			message: notes.join(" "),
		}
	}

	async backfillBatch(
		input: AdminBackfillNotarizedDocumentsBatchInput,
		actorUserId: string
	): Promise<AdminBackfillNotarizedDocumentsBatchResult> {
		const listed = await this.list({
			limit: input.limit,
			offset: 0,
			readiness:
				input.readiness === "incomplete"
					? "all"
					: (input.readiness as AdminNotarizedDocumentReadiness),
		})
		const targets = listed.items.filter(row =>
			input.readiness === "incomplete" ? row.readiness !== "ready" : row.readiness === input.readiness
		)

		const results: AdminBackfillNotarizedDocumentsBatchResult["results"] = []
		let succeeded = 0
		let failed = 0

		for (const target of targets) {
			try {
				const result = await this.backfillOne(target.quicksignProjectId, actorUserId)
				results.push({
					quicksignProjectId: target.quicksignProjectId,
					ok: true,
					message: result.message,
					readiness: result.row.readiness,
				})
				succeeded += 1
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Backfill failed for ${target.quicksignProjectId.slice(0, 8)}…: ${message.slice(0, 180)}`
				)
				results.push({
					quicksignProjectId: target.quicksignProjectId,
					ok: false,
					message,
					readiness: target.readiness,
				})
				failed += 1
			}
		}

		return {
			ok: true,
			processed: results.length,
			succeeded,
			failed,
			results,
		}
	}

	private async loadCandidateRows(): Promise<AdminNotarizedDocumentRow[]> {
		const projects = await db
			.select({
				quicksignProjectId: quicksignProjects.id,
				title: quicksignProjects.title,
				status: quicksignProjects.status,
				completedAt: quicksignProjects.completedAt,
				enpUserId: quicksignProjects.enpUserId,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				signingMode: quicksignProjects.signingMode,
				qsDescription: quicksignProjects.description,
				sha256: fileObjects.sha256,
				enpEmail: users.email,
				userName: users.name,
				prefix: enpProfiles.prefix,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				suffix: enpProfiles.suffix,
			})
			.from(quicksignProjects)
			.innerJoin(users, eq(users.id, quicksignProjects.enpUserId))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, quicksignProjects.enpUserId))
			.leftJoin(fileObjects, eq(fileObjects.id, quicksignProjects.notarizedFileObjectId))
			.where(
				and(
					isNotNull(quicksignProjects.doconchainProjectUuid),
					or(
						eq(quicksignProjects.status, "completed"),
						isNotNull(quicksignProjects.notarizedFileObjectId)
					)
				)
			)
			.orderBy(desc(quicksignProjects.completedAt), desc(quicksignProjects.createdAt))

		if (projects.length === 0) return []

		const acts = await db
			.select({
				id: registryActs.id,
				actNumber: registryActs.actNumber,
				description: registryActs.description,
				enpUserId: registryActs.enpUserId,
			})
			.from(registryActs)
			.where(ilike(registryActs.description, `%${MEETING_DC_DEDUPE_PREFIX}%`))

		const actByProjectUuid = new Map<
			string,
			{ id: string; actNumber: string; description: string | null }
		>()
		for (const act of acts) {
			const uuid = parseDoconchainProjectUuid(act.description)
			if (!uuid) continue
			if (!actByProjectUuid.has(uuid)) {
				actByProjectUuid.set(uuid, {
					id: act.id,
					actNumber: act.actNumber,
					description: act.description,
				})
			}
		}

		return projects
			.filter(p => Boolean(p.doconchainProjectUuid?.trim()))
			.map(p => {
				const projectUuid = p.doconchainProjectUuid!.trim()
				const act = actByProjectUuid.get(projectUuid) ?? null
				const documentCode =
					parseDoconchainDocumentCode(act?.description) ??
					parseDoconchainDocumentCode(p.qsDescription)
				const hasArchivedPdf = Boolean(p.notarizedFileObjectId)
				const hasDocumentCode = Boolean(documentCode)
				return {
					quicksignProjectId: p.quicksignProjectId,
					title: p.title,
					status: p.status,
					completedAt: p.completedAt?.toISOString() ?? null,
					enpUserId: p.enpUserId,
					enpName: formatEnpName(p),
					enpEmail: p.enpEmail?.trim() || null,
					doconchainProjectUuid: projectUuid,
					actId: act?.id ?? null,
					actNumber: act?.actNumber ?? null,
					documentCode,
					notarizedFileObjectId: p.notarizedFileObjectId,
					sha256: p.sha256 ?? null,
					hasArchivedPdf,
					hasDocumentCode,
					readiness: readinessOf(hasDocumentCode, hasArchivedPdf),
				} satisfies AdminNotarizedDocumentRow
			})
	}

	private async loadRowByProjectId(
		quicksignProjectId: string
	): Promise<AdminNotarizedDocumentRow | null> {
		const rows = await this.loadCandidateRows()
		return rows.find(r => r.quicksignProjectId === quicksignProjectId) ?? null
	}

	private async fetchAndPersistDocumentCode(
		row: AdminNotarizedDocumentRow
	): Promise<string | null> {
		const email = row.enpEmail?.trim()
		if (!email) return null

		const token = await this.dc.getAccessToken(email, { allowOrgFallback: true })
		const code = await this.dc.fetchVaultDocumentCode({
			token,
			projectUuid: row.doconchainProjectUuid,
		})
		if (!code?.trim()) return null

		const now = new Date()
		if (row.actId) {
			const [act] = await db
				.select({
					description: registryActs.description,
				})
				.from(registryActs)
				.where(eq(registryActs.id, row.actId))
				.limit(1)
			const [qs] = await db
				.select({
					documentFileObjectId: quicksignProjects.documentFileObjectId,
					signingMode: quicksignProjects.signingMode,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.id, row.quicksignProjectId))
				.limit(1)
			await db
				.update(registryActs)
				.set({
					description: mergeDocumentCodeIntoDescription(act?.description, code, {
						projectUuid: row.doconchainProjectUuid,
						fileObjectId: qs?.documentFileObjectId ?? null,
						signingMode: qs?.signingMode === "pre_signed" ? "pre_signed" : "live",
					}),
					updatedAt: now,
				})
				.where(eq(registryActs.id, row.actId))
		}

		const [qs] = await db
			.select({ description: quicksignProjects.description })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, row.quicksignProjectId))
			.limit(1)
		await db
			.update(quicksignProjects)
			.set({
				description: mergeDocumentCodeIntoDescription(qs?.description, code, {
					projectUuid: row.doconchainProjectUuid,
					fileObjectId: null,
					signingMode: "live",
				}),
				updatedAt: now,
			})
			.where(eq(quicksignProjects.id, row.quicksignProjectId))

		return code.trim()
	}
}
